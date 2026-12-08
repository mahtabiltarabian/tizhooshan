"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  makeTransformQuestion,
  moveFigure,
  normalize,
  shiftLegs,
  stagedOps,
  SYMBOLS,
  type Figure,
  type Level,
  type MoveName,
  type Op,
  type Pt,
  type TransformQuestionType,
} from "@/generators/transforms";
import { newSeed } from "@/generators/random";
import { practiceCheck, usePractice } from "@/practice/bridge";
import { setClassroom as applyClassroom, useClassroom } from "@/toolkit/classroom";
import { TeacherGuideButton } from "@/toolkit/TeacherGuide";
import { fa } from "@/tools/registry";
import styles from "@/toolkit/ToolLayout.module.css";
import { TRANSFORMS_ADAPTER } from "./adapter";
import { TRANSFORMS_GUIDE } from "./guide";
import { countFrom, progress, TurnIcon } from "./Pictures";
import { motionStates, rectAround, TransformScene, type Rect } from "./Scene";
import { addTurn, turnMeaning, turnWords } from "./moveText";
import ts from "./TransformsTool.module.css";
import { MOVE_NAME, TRANSFORM_TYPE_LABEL, TransformTryPanel, vecText, type SceneSetup } from "./TransformTryPanel";
import { playMs } from "@/toolkit/speed";

type Mode = "explore" | "show" | "try";
type MoveKind = "mirror" | "water" | "rotate" | "shift";
type Brush = "cell" | "letter";

/** One short rule per move, under the controls of "build it yourself". */
const EXPLORE_NOTE: Record<MoveKind, string> = {
  mirror: "قانون آینه: هر خانه به همان فاصله، آن طرف آینه می‌رود؛ چپ و راست عوض می‌شود.",
  water: "قانون آب: هر خانه به همان فاصله، زیر آب می‌رود؛ بالا و پایین عوض می‌شود.",
  rotate: "قانون چرخش: فاصله هر خانه تا نقطه قرمز عوض نمی‌شود؛ شکل فقط دور آن می‌چرخد و برعکس نمی‌شود.",
  shift: "قانون انتقال: همه خانه‌ها به یک اندازه و یک طرف سُر می‌خورند؛ شکل نمی‌چرخد.",
};

const W = 16;
const H = 10;
const BOARD = { x0: 0, y0: 0, x1: W, y1: H };

/** An F-shaped starter, so the board is not empty on first visit. */
const STARTER: Figure = {
  cells: [
    [3.5, 3.5],
    [3.5, 4.5],
    [3.5, 5.5],
    [4.5, 5.5],
    [4.5, 4.5],
  ],
  mark: { at: [3.5, 5.5], symbol: "F", m: [1, 0, 0, 1] },
};

const SHOW_CHOICES: { key: string; label: string; turn?: "cw" | "ccw"; moves: MoveName[] }[] = [
  { key: "mirror", label: "آینه", moves: ["mirror"] },
  { key: "water", label: "آب", moves: ["water"] },
  { key: "cw90", label: "۹۰° ساعتگرد", turn: "cw", moves: ["cw90"] },
  { key: "r180", label: "۱۸۰° (نیم‌دور)", moves: ["r180"] },
  { key: "ccw90", label: "۹۰° پادساعتگرد", turn: "ccw", moves: ["ccw90"] },
  { key: "combo", label: "آینه، بعد ۹۰° ساعتگرد", moves: ["mirror", "cw90"] },
  // A slide has no named move: it is shown in its two parts (see SHOW_SLIDE).
  { key: "shift", label: "انتقال", moves: [] },
];

/** The slide shown in "show me": across, then up. */
const SHOW_SLIDE: Pt = [5, 2];
const SHIFT_WHY =
  "انتقال یعنی سُر دادن. همه خانه‌های شکل به یک اندازه و به یک طرف می‌روند. شکل نمی‌چرخد و برعکس هم نمی‌شود؛ حرف روی شکل همان‌طور می‌ماند. ترفند: یک خانه شکل را انتخاب کن و پرش‌هایش را تا همان خانه در تصویر بشمار. خانه‌ای که از آن راه افتادی را نشمار.";

const SHOW_WHY: Record<MoveName, string> = {
  mirror:
    "آینه: هر خانه همان قدر که تا آینه فاصله دارد، آن طرف آینه می‌رود. چپ و راست جابه‌جا می‌شود، ولی بالا و پایین نه. حرف برعکس می‌شود، مثل وقتی جلوی آینه دست راستت را بالا می‌بری. ترفند: خانه‌ای که به آینه چسبیده، در تصویر هم به آینه می‌چسبد.",
  water:
    "آب: هر خانه همان قدر که تا لب آب فاصله دارد، زیر آب می‌رود. بالا و پایین جابه‌جا می‌شود، ولی چپ و راست نه. حرف سر و ته و برعکس می‌شود، مثل عکس درخت در دریاچه. ترفند: بالاترین خانه شکل، در آب پایین‌ترین خانه می‌شود.",
  cw90:
    "چرخش ۹۰ درجه ساعتگرد: شکل مثل عقربه ساعت، یک‌چهارم دور می‌زند. بالای شکل به سمت راست می‌خوابد. شکل برعکس نمی‌شود، فقط می‌خوابد. ترفند: کاغذ را در دستت به سمت راست بخوابان.",
  r180: "نیم‌دور (۱۸۰ درجه): شکل دو بار ۹۰ درجه می‌چرخد. بالا پایین می‌شود و راست چپ؛ ولی شکل برعکس نمی‌شود. ترفند: نیم‌دور ساعتگرد و نیم‌دور پادساعتگرد یک جواب دارند.",
  ccw90:
    "چرخش ۹۰ درجه پادساعتگرد: شکل خلاف عقربه ساعت، یک‌چهارم دور می‌زند. بالای شکل به سمت چپ می‌خوابد. شکل برعکس نمی‌شود. ترفند: کاغذ را در دستت به سمت چپ بخوابان.",
};

/** Angles the turn buttons add, in degrees. */
const TURN_STEPS = [45, 90, 180];


export function TransformsTool() {
  const [mode, setMode] = useState<Mode>("explore");
  const [classroom, setClassroom] = useClassroom();

  // Playback 0 … 1 over the moves, animated between two values.
  const [f, setF] = useState(1);
  const [run, setRun] = useState<{ from: number; to: number; ms: number } | null>(null);
  const fRef = useRef(f);
  useEffect(() => {
    fRef.current = f;
  }, [f]);
  useEffect(() => {
    if (!run) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const a = Math.min(1, (now - start) / playMs(run.ms));
      setF(run.from + (run.to - run.from) * a);
      if (a < 1) frame = requestAnimationFrame(tick);
      else setRun(null);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run]);
  const animate = useCallback((from: number, to: number, steps: number) => {
    // With reduced motion the move is shown done, without playing it.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setRun(null);
      setF(to);
      return;
    }
    setF(from);
    setRun({ from, to, ms: 300 + 1300 * Math.abs(to - from) * Math.max(1, steps) });
  }, []);

  // Explore
  const [figure, setFigure] = useState<Figure>(STARTER);
  const [brush, setBrush] = useState<Brush>("cell");
  const [kind, setKind] = useState<MoveKind>("mirror");
  const [mirrorX, setMirrorX] = useState(8);
  const [waterY, setWaterY] = useState(3);
  const [pivot, setPivot] = useState<Pt>([8, 4]);
  // Turns add up: two clicks of 90° clockwise make 180°. `turns` is what was clicked.
  const [deg, setDegState] = useState(90);
  // The latest total, so quick clicks in a row each add to the one before.
  const degRef = useRef(90);
  const setDeg = (d: number) => {
    degRef.current = d;
    setDegState(d);
  };
  const [turns, setTurns] = useState<number[]>([90]);
  const [shift, setShift] = useState<Pt>([5, 1]);
  const [links, setLinks] = useState(true);

  const exploreOp: Op =
    kind === "mirror"
      ? { kind: "reflect", line: { kind: "v", c: mirrorX } }
      : kind === "water"
        ? { kind: "reflect", line: { kind: "h", c: waterY } }
        : kind === "rotate"
          ? { kind: "rotate", deg, about: pivot }
          : { kind: "shift", by: shift };
  const image = figure.cells.length ? moveFigure(figure, exploreOp) : null;
  // The board grows to hold the figure, its image and everything in between
  // (a turn swings round the turning point), so nothing leaves the view.
  const fit = figure.cells.length ? rectAround([figure, ...motionStates(figure, [exploreOp])], kind === "rotate" ? [pivot] : [], 1) : BOARD;
  const exploreGrid: Rect = { x0: Math.min(BOARD.x0, fit.x0), y0: Math.min(BOARD.y0, fit.y0), x1: Math.max(BOARD.x1, fit.x1), y1: Math.max(BOARD.y1, fit.y1) };
  const offGrid = kind === "rotate" && deg % 90 !== 0;

  /** Turn by one more step (cw positive); the copy turns on from where it was. */
  const turnBy = (step: number) => {
    const prev = degRef.current;
    const next = addTurn(prev, step);
    setTurns((ts) => [...ts, step]);
    setDeg(next);
    // Carry on from the last picture when the turn only grows the same way.
    const from = next !== 0 && Math.sign(prev) === Math.sign(next) && Math.abs(prev) < Math.abs(next) ? prev / next : 0;
    animate(from, 1, Math.max(1, Math.abs(next) / 90));
  };

  const tapCell = (i: number, j: number) => {
    const c: Pt = [i + 0.5, j + 0.5];
    const same = (p: Pt) => p[0] === c[0] && p[1] === c[1];
    const has = figure.cells.some(same);
    if (brush === "letter") {
      if (!has) return;
      if (figure.mark && same(figure.mark.at)) {
        const next = SYMBOLS[(SYMBOLS.indexOf(figure.mark.symbol) + 1) % (SYMBOLS.length + 1)];
        setFigure({ cells: figure.cells, mark: next ? { ...figure.mark, symbol: next } : undefined });
      } else setFigure({ cells: figure.cells, mark: { at: c, symbol: figure.mark?.symbol ?? "F", m: figure.mark?.m ?? [1, 0, 0, 1] } });
      return;
    }
    if (has) {
      const cells = figure.cells.filter((p) => !same(p));
      setFigure({ cells, mark: figure.mark && !same(figure.mark.at) ? figure.mark : undefined });
    } else if (figure.cells.length < 12) setFigure({ ...figure, cells: [...figure.cells, c] });
  };

  // Show me
  const [showKey, setShowKey] = useState("mirror");
  const [reversed, setReversed] = useState(false);
  const chosen = SHOW_CHOICES.find((c) => c.key === showKey)!.moves;
  const showMoves = useMemo(() => (reversed && showKey === "combo" ? [...chosen].reverse() : chosen), [chosen, reversed, showKey]);
  const showFigure = useMemo(() => {
    const base = figure.cells.length ? normalize(figure) : normalize(STARTER);
    return moveFigure(base, { kind: "shift", by: [1, 3] });
  }, [figure]);
  const showSlide = showKey === "shift";
  const showOps = useMemo(() => (showSlide ? shiftLegs(SHOW_SLIDE) : stagedOps(showFigure, showMoves)), [showSlide, showFigure, showMoves]);
  // Which named move each board move belongs to (a turn is a slide, then the turn); a slide's parts are steps of their own.
  const moveOfOp = showOps.map((_, i) => (showSlide ? i : showOps.slice(0, i + 1).filter((o) => o.kind !== "shift").length - (showOps[i].kind === "shift" ? 0 : 1)));
  const { done } = progress(showOps, f);
  const showSteps = showSlide ? showOps.length : showMoves.length;
  const showStep = f > 0 ? Math.min(showSteps - 1, moveOfOp[done]) : -1;

  // Try it
  const [tryType, setTryType] = useState<TransformQuestionType>("mirror");
  const [tryLevel, setTryLevel] = useState<Level>(1);
  const [seed, setSeed] = useState(1811);
  const [initialPick, setInitialPick] = useState<number | undefined>(undefined);
  const question = useMemo(() => makeTransformQuestion(tryType, tryLevel, seed), [tryType, tryLevel, seed]);
  const [scene, setScene] = useState<SceneSetup | null>(null);
  const [painted, setPainted] = useState<string[]>([]);

  // Practice sessions: the next question of this tool arrives through the address.
  const practice = usePractice(TRANSFORMS_ADAPTER, (type, level, sd) => {
    setMode("try");
    if (type in TRANSFORM_TYPE_LABEL) setTryType(type as TransformQuestionType);
    if (level === 1 || level === 2 || level === 3) setTryLevel(level);
    setSeed(sd);
    setInitialPick(undefined);
    setScene(null);
    setPainted([]);
    setRun(null);
    setF(0);
  });

  // Shareable links: #try=mirror&level=2&seed=7(&pick=n), #show=combo, #f=0.5, #classroom
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    if (params.has("classroom")) applyClassroom(true);
    const tryParam = params.get("try");
    const show = params.get("show");
    const timer = setTimeout(() => {
      if (tryParam) {
        setMode("try");
        if (tryParam in TRANSFORM_TYPE_LABEL) setTryType(tryParam as TransformQuestionType);
        const lv = Number(params.get("level"));
        if (lv === 1 || lv === 2 || lv === 3) setTryLevel(lv);
        const sd = Number(params.get("seed"));
        if (Number.isInteger(sd) && sd >= 0) setSeed(sd);
        setF(0);
        const pk = Number(params.get("pick"));
        if (params.has("pick") && pk >= 1 && pk <= 4) {
          setInitialPick(pk - 1);
          setF(1);
        }
      } else if (show !== null) {
        setMode("show");
        if (SHOW_CHOICES.some((c) => c.key === show)) setShowKey(show);
        setF(1);
      }
      const ff = Number(params.get("f"));
      if (params.has("f") && Number.isFinite(ff)) setF(Math.min(1, Math.max(0, ff)));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const switchMode = (m: Mode) => {
    setMode(m);
    setRun(null);
    setF(m === "try" ? 0 : 1);
  };

  const freshQuestion = (type = tryType, level = tryLevel) => {
    setTryType(type);
    setTryLevel(level);
    setSeed(newSeed());
    setInitialPick(undefined);
    setScene(null);
    setPainted([]);
    setRun(null);
    setF(0);
  };

  const { exam } = practice;
  const onAnswered = useCallback(
    (response: number | string[]) => {
      void practiceCheck(TRANSFORMS_ADAPTER, response);
      // In a mock exam the moves are not played until the end.
      if (exam) return;
      animate(0, 1, question.type === "combo" ? question.moves.length : question.type === "shift" ? (question.form === "draw" ? question.ops.length : shiftLegs(question.vec).length) : 1);
    },
    [question, animate, exam],
  );

  const steps =
    mode === "show"
      ? showSteps
      : mode === "try" && scene
        ? question.type === "shift"
          ? scene.ops.length
          : Math.max(1, scene.ops.filter((o) => o.kind !== "shift").length)
        : 1;
  const play = () => {
    if (run) return setRun(null);
    animate(f >= 0.99 ? 0 : f, 1, steps);
  };

  let board: React.ReactNode;
  if (mode === "explore")
    board = (
      <TransformScene
        figure={figure}
        ops={image ? [exploreOp] : []}
        f={f}
        copy={!!image}
        given={[exploreOp]}
        links={links}
        count={kind === "shift" && links && image ? { from: countFrom(figure), legs: shiftLegs(shift).map((o) => (o.kind === "shift" ? o.by : ([0, 0] as Pt))) } : undefined}
        grid={exploreGrid}
        onCell={tapCell}
        imageName="transforms"
        label="صفحه شطرنجی؛ روی خانه‌ها بزن"
      />
    );
  else if (mode === "show")
    board = (
      <TransformScene
        figure={showFigure}
        ops={showOps}
        f={f}
        copy
        guides
        links
        count={showSlide && f > 0 ? { from: countFrom(showFigure), legs: showOps.slice(0, done + 1).map((o) => (o.kind === "shift" ? o.by : ([0, 0] as Pt))) } : undefined}
        imageName="transforms"
      />
    );
  else if (scene)
    board = (
      <TransformScene
        {...scene}
        f={f}
        painted={scene.grid ? painted : undefined}
        onCell={scene.paint ? (i, j) => {
          const key = `${i},${j}`;
          setPainted((ps) => (ps.includes(key) ? ps.filter((k) => k !== key) : [...ps, key]));
        } : undefined}
        imageName="transforms"
      />
    );

  return (
    <main className={styles.layout}>
      <header className={styles.header}>
        <Link href="/" className={styles.back}>
          → همه ابزارها
        </Link>
        <h1>
          <span className={styles.badge}>{fa(1)}</span> تبدیل‌ها: آینه، آب، چرخش، انتقال
        </h1>
        <div className={styles.tabs} role="tablist" aria-label="حالت ابزار">
          <button role="tab" aria-selected={mode === "explore"} onClick={() => switchMode("explore")}>
            کشف: خودت بساز
          </button>
          <button role="tab" aria-selected={mode === "show"} onClick={() => { switchMode("show"); animate(0, 1, showSteps); }}>
            نشانم بده
          </button>
          <button role="tab" aria-selected={mode === "try"} onClick={() => switchMode("try")}>
            امتحان کن
          </button>
        </div>
        <div className={styles.teacher}>
          <button aria-pressed={classroom} onClick={() => setClassroom(!classroom)}>
            {classroom ? "خروج از حالت کلاس" : "حالت کلاس"}
          </button>
          <TeacherGuideButton guide={TRANSFORMS_GUIDE} />
          <Link href={`/tools/transforms/worksheet?types=${tryType}&level=${tryLevel}`}>کاربرگ</Link>
        </div>
      </header>

      <section className={styles.stageWrap} aria-label="صفحه شطرنجی">
        {board}
      </section>

      {/* In a mock exam the moves would show the answer, so there is nothing to play; in practice, not before the answer. */}
      {!(mode === "try" && (exam || (practice.active && !practice.answered))) && (
        <section className={styles.controls}>
          <label className={styles.slider}>
            <button className={styles.playSmall} onClick={play} aria-label={run ? "توقف" : "پخش"}>
              {run ? "⏸" : "▶"}
            </button>
            <span>انجام تبدیل</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={f}
              onChange={(e) => {
                setRun(null);
                setF(Number(e.target.value));
              }}
              aria-label="میزان انجام تبدیل"
            />
          </label>
        </section>
      )}

      <aside className={styles.side}>
        {mode === "explore" && (
          <>
            <h2>۱. شکل بکش</h2>
            <div className={styles.chipsRow} role="radiogroup" aria-label="قلم">
              <button role="radio" aria-checked={brush === "cell"} onClick={() => setBrush("cell")}>
                ■ خانه
              </button>
              <button role="radio" aria-checked={brush === "letter"} onClick={() => setBrush("letter")}>
                F حرف
              </button>
            </div>
            <p className={styles.note}>
              {brush === "cell"
                ? "روی خانه‌های صفحه بزن تا به شکل اضافه یا از آن کم شود."
                : `روی یکی از خانه‌های شکل بزن تا حرف رویش برود؛ دوباره بزنی، حرف عوض می‌شود (${SYMBOLS.join("، ")}، بی‌حرف).`}
            </p>
            <div className={styles.row}>
              <button className={styles.clear} onClick={() => setFigure({ cells: [] })} disabled={!figure.cells.length}>
                پاک کن
              </button>
              <button className={styles.clear} onClick={() => setFigure(STARTER)}>
                شکل نمونه
              </button>
            </div>

            <h2 className={styles.progress}>۲. تبدیل را انتخاب کن</h2>
            <div className={styles.chipsRow} role="radiogroup" aria-label="تبدیل">
              {(
                [
                  ["mirror", "آینه"],
                  ["water", "آب"],
                  ["rotate", "چرخش"],
                  ["shift", "انتقال"],
                ] as [MoveKind, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => {
                    setKind(k);
                    animate(0, 1, 1);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {kind === "mirror" && (
              <SideStepper label={`آینه روی خط ${fa(mirrorX)}`} what="آینه" onLeft={() => setMirrorX((x) => Math.max(1, x - 1))} onRight={() => setMirrorX((x) => Math.min(W - 1, x + 1))} />
            )}
            {kind === "water" && <UpDownStepper label={`لب آب روی خط ${fa(waterY)}`} what="لب آب" onDown={() => setWaterY((y) => Math.max(1, y - 1))} onUp={() => setWaterY((y) => Math.min(H - 1, y + 1))} />}
            {kind === "rotate" && (
              <>
                <p className={styles.note}>هر دکمه، شکل را از همان‌جا که هست باز هم می‌چرخاند؛ چرخش‌ها روی هم جمع می‌شوند.</p>
                {([true, false] as const).map((cw) => (
                  <div key={String(cw)} className={ts.turnRow}>
                    <span className={ts.turnHead}>
                      <TurnIcon cw={cw} /> {cw ? "ساعتگرد (مثل عقربه ساعت)" : "پادساعتگرد (خلاف عقربه ساعت)"}
                    </span>
                    <div className={styles.row}>
                      {TURN_STEPS.map((a) => (
                        <button key={a} className={styles.clear} onClick={() => turnBy(cw ? a : -a)} aria-label={`${fa(a)} درجه دیگر ${cw ? "ساعتگرد" : "پادساعتگرد"} بچرخان`}>
                          {fa(a)}°
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className={`${styles.status} ${styles.info}`} role="status" aria-live="polite">
                  <strong>
                    چرخش کل: {turnWords(deg)} {deg !== 0 && <TurnIcon cw={deg > 0} size={22} />}
                  </strong>
                  {turns.length > 1 && (
                    <div className={ts.turnSum}>
                      {turns.length > 5 && "… + "}
                      {turns.slice(-5).map((t, i) => (
                        <span key={i}>
                          {i > 0 && " + "}
                          {fa(Math.abs(t))}° {t > 0 ? "ساعتگرد" : "پادساعتگرد"}
                        </span>
                      ))}
                    </div>
                  )}
                  {turns.reduce((a, b) => a + b, 0) !== deg && <div>هر دور کامل (۳۶۰ درجه) شکل را سر جایش برمی‌گرداند، برای همین کنار گذاشته شد.</div>}
                  <div>{turnMeaning(deg)}</div>
                </div>
                <label className={ts.turnSlider}>
                  <span>زاویه دلخواه: {turnWords(deg)}</span>
                  <input
                    type="range"
                    min={-360}
                    max={360}
                    step={5}
                    value={deg}
                    onChange={(e) => {
                      const d = Number(e.target.value);
                      setDeg(d);
                      setTurns([d]);
                      setRun(null);
                      setF(1);
                    }}
                    aria-label="زاویه چرخش؛ راست ساعتگرد، چپ پادساعتگرد"
                    aria-valuetext={turnWords(deg)}
                  />
                  <span className={ts.turnEnds} aria-hidden="true">
                    <span>
                      <TurnIcon cw={false} size={20} /> پادساعتگرد
                    </span>
                    <span>
                      ساعتگرد <TurnIcon cw size={20} />
                    </span>
                  </span>
                </label>
                <button
                  className={styles.clear}
                  disabled={deg === 0}
                  onClick={() => {
                    setDeg(0);
                    setTurns([]);
                    setRun(null);
                    setF(1);
                  }}
                >
                  چرخش را صفر کن
                </button>
                <SideStepper label="نقطه قرمز" what="نقطه چرخش" onLeft={() => setPivot(([x, y]) => [Math.max(0, x - 1), y])} onRight={() => setPivot(([x, y]) => [Math.min(W, x + 1), y])} />
                <UpDownStepper label="نقطه قرمز" what="نقطه چرخش" onDown={() => setPivot(([x, y]) => [x, Math.max(0, y - 1)])} onUp={() => setPivot(([x, y]) => [x, Math.min(H, y + 1)])} />
              </>
            )}
            {kind === "shift" && (
              <>
                <SideStepper label={`افقی: ${fa(Math.abs(shift[0]))} خانه ${shift[0] >= 0 ? "به راست" : "به چپ"}`} what="انتقال" onLeft={() => setShift(([x, y]) => [x - 1, y])} onRight={() => setShift(([x, y]) => [x + 1, y])} />
                <UpDownStepper label={`عمودی: ${fa(Math.abs(shift[1]))} خانه ${shift[1] >= 0 ? "به بالا" : "به پایین"}`} what="انتقال" onDown={() => setShift(([x, y]) => [x, y - 1])} onUp={() => setShift(([x, y]) => [x, y + 1])} />
              </>
            )}

            <div className={styles.titleRow}>
              <h2 className={styles.progress}>۳. ببین</h2>
              <button className={styles.toggle} aria-pressed={links} onClick={() => setLinks((l) => !l)}>
                {links ? "خط‌چین‌ها: روشن" : "خط‌چین‌ها: خاموش"}
              </button>
            </div>
            <p className={styles.note}>{EXPLORE_NOTE[kind]}</p>
            <p className={styles.note}>شکل تو زرد و توپر است؛ تصویرش آبی و راه‌راه. «▶» را بزن تا تبدیل آهسته انجام شود. اگر تصویر دور برود، صفحه خودش بزرگ‌تر می‌شود.</p>
            {offGrid && <p className={`${styles.status} ${styles.warn}`}>با این زاویه تصویر کج است؛ برای «تصویر را شکل اصلی کن» زاویه را مضربی از ۹۰ بگذار.</p>}
            <button
              className={styles.clear}
              disabled={!image || offGrid}
              onClick={() => {
                if (image) setFigure(image);
                if (kind === "rotate") {
                  setDeg(90);
                  setTurns([90]);
                }
                setF(0);
              }}
            >
              تصویر را شکل اصلی کن (تبدیل بعدی)
            </button>
          </>
        )}

        {mode === "show" && (
          <>
            <div className={styles.choiceGrid} role="radiogroup" aria-label="تبدیل">
              {SHOW_CHOICES.map((c) => (
                <button
                  key={c.key}
                  role="radio"
                  aria-checked={showKey === c.key}
                  onClick={() => {
                    setShowKey(c.key);
                    animate(0, 1, c.key === "shift" ? shiftLegs(SHOW_SLIDE).length : c.moves.length);
                  }}
                >
                  {c.key === "combo" && reversed ? "۹۰° ساعتگرد، بعد آینه" : c.label} {c.turn && <TurnIcon cw={c.turn === "cw"} size={22} />}
                </button>
              ))}
            </div>
            <p className={styles.note}>{figure.cells.length ? "شکلی که خودت کشیدی" : "یک شکل نمونه"}. خط‌چین‌های آبی هر خانه را به جایش در تصویر وصل می‌کنند.</p>
            <ol className={styles.pairs}>
              {showSlide
                ? showOps.map((o, i) => (
                    <li key={i} aria-current={showStep === i ? "step" : undefined} style={{ fontWeight: showStep === i ? 700 : 400 }}>
                      <span className={styles.chip}>{fa(i + 1)}</span> {o.kind === "shift" ? vecText(o.by) : ""}
                    </li>
                  ))
                : showMoves.map((m, i) => (
                    <li key={i} aria-current={showStep === i ? "step" : undefined} style={{ fontWeight: showStep === i ? 700 : 400 }}>
                      <span className={styles.chip}>{fa(i + 1)}</span> {MOVE_NAME[m]}
                    </li>
                  ))}
            </ol>
            <p className={styles.stepText}>{showSlide ? `${SHIFT_WHY} روی هر خانه‌ای که فلش نارنجی به آن می‌رسد، شماره‌اش نوشته شده: ${vecText(SHOW_SLIDE)}.` : SHOW_WHY[showMoves[Math.max(0, showStep)]]}</p>
            {showKey === "combo" && <p className={`${styles.status} ${styles.info}`}>ترتیب مهم است: با ترتیب برعکس، شکل آخر فرق می‌کند. امتحانش کن!</p>}
            {showKey === "combo" && (
              <button
                className={styles.clear}
                onClick={() => {
                  setReversed((r) => !r);
                  animate(0, 1, 2);
                }}
              >
                ترتیب را برعکس کن
              </button>
            )}
          </>
        )}

        {mode === "try" && (
          <TransformTryPanel
            key={`${tryType}-${tryLevel}-${seed}`}
            question={question}
            type={tryType}
            level={tryLevel}
            initialPick={initialPick}
            painted={painted}
            onClearPaint={() => setPainted([])}
            onType={(ty) => freshQuestion(ty, tryLevel)}
            onLevel={(l) => freshQuestion(tryType, l)}
            onNew={() => freshQuestion()}
            onAnswered={onAnswered}
            onScene={setScene}
            exam={exam}
          />
        )}
      </aside>
    </main>
  );
}

/** Left and right buttons, laid out left and right on the screen whatever the page direction. */
function SideStepper({ label, what, onLeft, onRight }: { label: string; what: string; onLeft: () => void; onRight: () => void }) {
  return (
    <div className={styles.row} style={{ flexDirection: "row-reverse" }}>
      {/* row-reverse in a right-to-left page puts the first button on the left. */}
      <button className={styles.clear} onClick={onLeft} aria-label={`${what} یک خانه به چپ`}>
        چپ ←
      </button>
      {label && <span className={styles.stepperLabel}>{label}</span>}
      <button className={styles.clear} onClick={onRight} aria-label={`${what} یک خانه به راست`}>
        → راست
      </button>
    </div>
  );
}

function UpDownStepper({ label, what, onUp, onDown }: { label: string; what: string; onUp: () => void; onDown: () => void }) {
  return (
    <div className={styles.row}>
      <button className={styles.clear} onClick={onUp} aria-label={`${what} یک خانه بالا`}>
        ↑ بالا
      </button>
      {label && <span className={styles.stepperLabel}>{label}</span>}
      <button className={styles.clear} onClick={onDown} aria-label={`${what} یک خانه پایین`}>
        ↓ پایین
      </button>
    </div>
  );
}
