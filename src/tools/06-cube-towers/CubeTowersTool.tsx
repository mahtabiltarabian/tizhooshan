"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  countCubes,
  emptyTower,
  frontView,
  hiddenCount,
  layerCounts,
  makeTowerQuestion,
  paintedCount,
  sideView,
  topView,
  type Level,
  type Tower,
  type TowerQuestionType,
} from "@/generators/cube-towers";
import { newSeed } from "@/generators/random";
import { Stage, type Look } from "@/engine-3d/Stage";
import { practiceCheck, usePractice } from "@/practice/bridge";
import { setClassroom as applyClassroom, useClassroom } from "@/toolkit/classroom";
import { TeacherGuideButton } from "@/toolkit/TeacherGuide";
import { fa } from "@/tools/registry";
import styles from "@/toolkit/ToolLayout.module.css";
import { CUBE_TOWERS_ADAPTER } from "./adapter";
import { CUBE_TOWERS_GUIDE } from "./guide";
import { PaintScene } from "./PaintScene";
import { HeightGrid, ViewSvg } from "./Pictures";
import { LAYER_COLORS, TowerScene, type ColumnTap } from "./TowerScene";
import { TOWER_TYPE_LABEL, TowerTryPanel, type TowerDisplay } from "./TowerTryPanel";
import { paintWhy } from "./paintText";
import { BASIC_SOLIDS, counts, PARTS, solidName, type Part } from "@/generators/solids";
import { SolidScene } from "./SolidScene";
import { SolidExplorePanel, SolidShowPanel, solidShowStep } from "./SolidPanels";

type Mode = "explore" | "show" | "try";
type ShowPart = "layers" | "paint" | "solids";
type ExplorePart = "tower" | "solid";

const BOARD = 5;
const MIN_BOARD = 3;
const MAX_BOARD = 8;
const MAX_H = 5;
const CAMERA: [number, number, number] = [5.2, 6.4, 7.4];
const TARGET: [number, number, number] = [0, 0.9, 0];
/** Solids float this high above the table, so their bottom can be seen. */
const SOLID_LIFT: [number, number, number] = [0, 0.6, 0];
const VIEW_NAME: Record<Look, string> = { front: "نمای روبرو", side: "نمای کنار", top: "نمای بالا", below: "از زیر", corner: "گوشه" };

/** Half sizes (around TARGET) of a tower scene, so the straight views always show all of it. */
function towerBox(w: number, d: number, height: number): [number, number, number] {
  return [w / 2 + 0.3, Math.max(TARGET[1], height - TARGET[1]) + 0.3, d / 2 + 1.3];
}

/** The same tower on a board of another size; cubes outside the new board are dropped. */
function resized(t: Tower, w: number, d: number): Tower {
  const next = emptyTower(w, d);
  for (let y = 0; y < Math.min(d, t.d); y++) for (let x = 0; x < Math.min(w, t.w); x++) next.h[y][x] = t.h[y][x];
  return next;
}

/** A small starting tower, so the board is not empty on first visit. */
function starter(): Tower {
  const t = emptyTower(BOARD, BOARD);
  t.h[1][1] = 2;
  t.h[1][2] = 1;
  t.h[2][1] = 1;
  return t;
}

/** Sample tower with hidden cubes, for "show me" when the child has not built one. */
const SAMPLE = (() => {
  const q = makeTowerQuestion("count", 2, 1405);
  return q.type === "count" ? q.tower : starter();
})();

export function CubeTowersTool() {
  const [mode, setMode] = useState<Mode>("explore");
  const [classroom, setClassroom] = useClassroom();
  const [look, setLook] = useState<Look | null>(null);
  const [lookNonce, setLookNonce] = useState(0);
  const flyTo = (l: Look) => {
    setLook(l);
    setLookNonce((n) => n + 1);
  };
  // Zoom slider under the stage; the mouse wheel and a pinch move it too.
  const [zoom, setZoom] = useState(0.5);

  // Playback value: layers pulled apart, painted cube opened, parts of a solid counted (0..1).
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  // Explore and show-me: faces, edges and vertices of a solid.
  const [explorePart, setExplorePart] = useState<ExplorePart>("tower");
  const [solidIndex, setSolidIndex] = useState(0);
  const [marked, setMarked] = useState<Record<Part, boolean>>({ faces: true, edges: false, vertices: false });
  const solid = BASIC_SOLIDS[solidIndex];
  const solidSteps = PARTS.reduce((a, p) => a + counts(solid)[p], 0);

  // Show part, before the playback below: its speed depends on it.
  const [part, setPart] = useState<ShowPart>("layers");
  // Counting a solid's parts takes about half a second per part.
  const duration = mode === "show" && part === "solids" ? solidSteps * 550 : 1600;

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = Math.min(1, tRef.current + (now - last) / duration);
      last = now;
      setT(next);
      if (next >= 1) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);
  const play = () => {
    if (playing) return setPlaying(false);
    if (t >= 1) setT(0);
    setPlaying(true);
  };

  // Explore
  const [tower, setTower] = useState<Tower>(starter);
  const [remove, setRemove] = useState(false);
  const [showCount, setShowCount] = useState(true);

  // Show me
  const [showHidden, setShowHidden] = useState(true);
  const [paintN, setPaintN] = useState(3);
  const [focus, setFocus] = useState<number | null>(null);
  const showTower = countCubes(tower) ? tower : SAMPLE;

  // Try it
  const [tryType, setTryType] = useState<TowerQuestionType>("count");
  const [tryLevel, setTryLevel] = useState<Level>(1);
  const [seed, setSeed] = useState(1405);
  const [initialPick, setInitialPick] = useState<number | undefined>(undefined);
  const question = useMemo(() => makeTowerQuestion(tryType, tryLevel, seed), [tryType, tryLevel, seed]);
  const [build, setBuild] = useState<Tower>(() => emptyTower(3, 3));
  const [display, setDisplay] = useState<TowerDisplay | null>(null);

  // Practice sessions: the next question of this tool arrives through the address.
  const practice = usePractice(CUBE_TOWERS_ADAPTER, (type, level, sd) => {
    setMode("try");
    if (type in TOWER_TYPE_LABEL) setTryType(type as TowerQuestionType);
    if (level === 1 || level === 2 || level === 3) setTryLevel(level);
    setSeed(sd);
    setInitialPick(undefined);
    setBuild(emptyTower(3, 3));
    setDisplay(null);
    setPlaying(false);
    setT(0);
    flyTo("corner");
  });

  // Shareable links: #try=count&level=2&seed=7(&pick=n), #show=paint, #show=solids&solid=3, #solid=3, #classroom
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    if (params.has("classroom")) applyClassroom(true);
    const tryParam = params.get("try");
    const show = params.get("show");
    const solidParam = Number(params.get("solid"));
    const hasSolid = params.has("solid") && Number.isInteger(solidParam) && solidParam >= 1 && solidParam <= BASIC_SOLIDS.length;
    if (!tryParam && show === null && !hasSolid) return;
    const timer = setTimeout(() => {
      if (hasSolid) setSolidIndex(solidParam - 1);
      if (!tryParam && show === null) {
        setExplorePart("solid");
        return;
      }
      if (tryParam) {
        setMode("try");
        if (tryParam in TOWER_TYPE_LABEL) setTryType(tryParam as TowerQuestionType);
        const lv = Number(params.get("level"));
        if (lv === 1 || lv === 2 || lv === 3) setTryLevel(lv);
        const sd = Number(params.get("seed"));
        if (Number.isInteger(sd) && sd >= 0) setSeed(sd);
        const pk = Number(params.get("pick"));
        if (params.has("pick") && pk >= 1 && pk <= 4) {
          setInitialPick(pk - 1);
          setT(1);
        }
      } else {
        setMode("show");
        if (show === "paint") setPart("paint");
        if (show === "solids") setPart("solids");
        const tt = Number(params.get("t"));
        if (Number.isFinite(tt)) setT(Math.min(1, Math.max(0, tt)));
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const switchMode = (m: Mode) => {
    setMode(m);
    setPlaying(false);
    setT(0);
    flyTo("corner");
  };

  const freshQuestion = (type = tryType, level = tryLevel) => {
    setTryType(type);
    setTryLevel(level);
    setSeed(newSeed());
    setInitialPick(undefined);
    setBuild(emptyTower(3, 3));
    setDisplay(null);
    setPlaying(false);
    setT(0);
    flyTo("corner");
  };

  const onAnswered = useCallback(() => {
    setT(0);
    setPlaying(true);
  }, []);

  // Taps on the 3D scene edit the explore tower or the build answer.
  const editTower = (current: Tower, tap: ColumnTap, maxH: number, removing: boolean): Tower | null => {
    let { x, y } = tap;
    if (removing) {
      if (!current.h[y][x]) return null;
    } else if (tap.side) {
      x += tap.side[0];
      y += tap.side[1];
      if (x < 0 || y < 0 || x >= current.w || y >= current.d) return null;
    }
    const h = current.h[y][x] + (removing ? -1 : 1);
    if (h < 0 || h > maxH) return null;
    const next = { ...current, h: current.h.map((r) => [...r]) };
    next.h[y][x] = h;
    return next;
  };

  const setHeight = (x: number, y: number, h: number) => {
    const next = { ...tower, h: tower.h.map((r) => [...r]) };
    next.h[y][x] = h;
    setTower(next);
  };

  // What the 3D stage shows.
  let scene: React.ReactNode;
  // Solids float a little above the table, so turning the camera below shows their bottom.
  if (mode === "explore" && explorePart === "solid") {
    scene = <SolidScene solid={solid} position={SOLID_LIFT} highlight={marked} labels={{ faces: marked.faces ? Infinity : 0, edges: marked.edges ? Infinity : 0, vertices: marked.vertices ? Infinity : 0 }} />;
  } else if (mode === "show" && part === "solids") {
    const st = solidShowStep(solid, t);
    scene = <SolidScene solid={solid} position={SOLID_LIFT} highlight={st.part ? { [st.part]: true } : {}} labels={st.part ? { [st.part]: st.shown } : {}} />;
  } else if (mode === "try" && display?.scene === "solid") {
    const many = display.solids.length > 1;
    const lab = display.part ? { [display.part]: Infinity } : {};
    const hi = display.part ? { [display.part]: true } : {};
    scene = (
      <>
        {display.solids.map((s, i) => (
          <SolidScene
            key={`${i}-${s.family}-${s.n}-${s.shape ?? ""}`}
            solid={s}
            labels={lab}
            highlight={hi}
            position={many ? [i === 0 ? -1.8 : 1.8, SOLID_LIFT[1], 0] : SOLID_LIFT}
            scale={many ? 1.05 : 1.5}
            caption={display.captions ? solidName(s) : undefined}
          />
        ))}
      </>
    );
  } else if (mode === "explore") {
    scene = (
      <TowerScene
        tower={tower}
        onTap={(tap) => {
          const next = editTower(tower, tap, MAX_H, remove);
          if (next) setTower(next);
        }}
      />
    );
  } else if (mode === "show") {
    scene = part === "layers" ? <TowerScene tower={showTower} explode={t} showHidden={showHidden} /> : <PaintScene n={paintN} explode={t} focus={focus} />;
  } else if (display?.scene === "paint") {
    scene = <PaintScene n={display.n} explode={display.explode ? t : 0} focus={display.focus} />;
  } else if (display?.scene === "tower") {
    scene = (
      <TowerScene
        tower={display.tower}
        explode={display.explode ? t : 0}
        showHidden={display.showHidden}
        ghosts={display.ghosts}
        frame={display.frame}
        onTap={
          question.type === "build"
            ? (tap) => {
                const next = editTower(build, tap, 3, false);
                if (next) setBuild(next);
              }
            : undefined
        }
      />
    );
  }

  const stageLook = mode === "try" && display?.scene === "tower" && display.look ? display.look : look;

  // What must fit in the straight views, and whether the camera may go under the table.
  const solidShown = (mode === "explore" && explorePart === "solid") || (mode === "show" && part === "solids") || (mode === "try" && display?.scene === "solid");
  const shownTower =
    mode === "explore" && explorePart === "tower" ? tower : mode === "show" && part === "layers" ? showTower : mode === "try" && display?.scene === "tower" ? display.tower : null;
  const stretch = mode === "show" || (mode === "try" && display?.scene === "tower" && display.explode) ? 1 + 1.1 * t : 1;
  const fitBox: [number, number, number] = shownTower
    ? towerBox(shownTower.w, shownTower.d, Math.max(1, ...shownTower.h.flat()) * stretch)
    : solidShown
      ? [3.2, 2, 2]
      : [3, 3.4, 3];
  const boardSize = mode === "explore" && explorePart === "tower" ? Math.max(tower.w, tower.d) : BOARD;
  const camera = useMemo<[number, number, number]>(() => {
    const k = Math.max(1, boardSize / BOARD);
    return [CAMERA[0] * k, CAMERA[1] * k, CAMERA[2] * k];
  }, [boardSize]);
  const looks: Look[] = solidShown ? ["front", "side", "top", "below", "corner"] : ["front", "side", "top", "corner"];

  const resizeBoard = (w: number, d: number) => {
    if (w < MIN_BOARD || d < MIN_BOARD || w > MAX_BOARD || d > MAX_BOARD) return;
    setTower(resized(tower, w, d));
    flyTo("corner");
  };

  return (
    <main className={styles.layout}>
      <header className={styles.header}>
        <Link href="/" className={styles.back}>
          → همه ابزارها
        </Link>
        <h1>
          <span className={styles.badge}>{fa(6)}</span> برج مکعب‌ها
        </h1>
        <div className={styles.tabs} role="tablist" aria-label="حالت ابزار">
          <button role="tab" aria-selected={mode === "explore"} onClick={() => switchMode("explore")}>
            کشف: خودت بساز
          </button>
          <button role="tab" aria-selected={mode === "show"} onClick={() => switchMode("show")}>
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
          <TeacherGuideButton guide={CUBE_TOWERS_GUIDE} />
          <Link href={`/tools/cube-towers/worksheet?types=${tryType}&level=${tryLevel}`}>کاربرگ</Link>
        </div>
      </header>

      <section className={styles.stageWrap} aria-label="صحنه سه‌بعدی">
        <Stage
          imageName="cube-tower"
          camera={camera}
          target={TARGET}
          look={stageLook}
          lookNonce={lookNonce}
          fitBox={fitBox}
          flatViews
          below={solidShown}
          zoom={zoom}
          onZoom={setZoom}
        >
          {scene}
        </Stage>
      </section>

      <section className={styles.controls}>
        <div className={styles.viewButtons} role="group" aria-label="بردن دوربین به یک نما">
          {looks.map((l) => (
            <button key={l} onClick={() => flyTo(l)}>
              {VIEW_NAME[l]}
            </button>
          ))}
        </div>
        <label className={styles.slider}>
          <span>بزرگ‌نمایی</span>
          <span aria-hidden>−</span>
          <input type="range" min={0} max={1} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="بزرگ‌نمایی صحنه" />
          <span aria-hidden>+</span>
        </label>
        <p className={styles.note}>
          {solidShown
            ? "جسم کمی بالاتر از میز است: آن را از هر طرف، حتی از زیر، بچرخان یا «از زیر» را بزن تا وجه پایینی را ببینی."
            : "نماها همیشه از طرف لبه تیره صفحه (نوشته «جلو») حساب می‌شوند، هر طور که صحنه را بچرخانی. بزرگ‌نمایی: چرخ ماوس، دو انگشت، یا همین نوار."}
        </p>
        {mode !== "explore" && !(mode === "try" && display?.scene === "solid") && (
          <label className={styles.slider}>
            <button className={styles.playSmall} onClick={play} aria-label={playing ? "توقف" : "پخش"}>
              {playing ? "⏸" : "▶"}
            </button>
            <span>
              {mode === "show" && part === "solids"
                ? "شمردن گام‌به‌گام"
                : (mode === "show" && part === "paint") || (mode === "try" && display?.scene === "paint")
                  ? "باز کردن مکعب"
                  : "جدا کردن لایه‌ها"}
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={t}
              onChange={(e) => {
                setPlaying(false);
                setT(Number(e.target.value));
              }}
              aria-label="میزان باز شدن"
            />
          </label>
        )}
      </section>

      <aside className={styles.side}>
        {mode === "explore" && (
          <div className={styles.row} role="group" aria-label="چه چیزی ببینیم">
            <button className={explorePart === "tower" ? styles.primary : styles.clear} aria-pressed={explorePart === "tower"} onClick={() => setExplorePart("tower")}>
              برج مکعب‌ها
            </button>
            <button className={explorePart === "solid" ? styles.primary : styles.clear} aria-pressed={explorePart === "solid"} onClick={() => setExplorePart("solid")}>
              وجه، یال و رأس
            </button>
          </div>
        )}

        {mode === "explore" && explorePart === "solid" && (
          <SolidExplorePanel index={solidIndex} onIndex={setSolidIndex} marked={marked} onMarked={setMarked} />
        )}

        {mode === "explore" && explorePart === "tower" && (
          <>
            <h2>برج بساز</h2>
            <p className={styles.note}>روی صفحه یا روی یک مکعب بزن تا مکعب اضافه شود. با «برداشتن»، روی مکعب بزن تا برداشته شود.</p>
            <div className={styles.row}>
              <button className={!remove ? styles.primary : styles.clear} aria-pressed={!remove} onClick={() => setRemove(false)}>
                افزودن
              </button>
              <button className={remove ? styles.primary : styles.clear} aria-pressed={remove} onClick={() => setRemove(true)}>
                برداشتن
              </button>
              <button className={styles.clear} onClick={() => setTower(emptyTower(tower.w, tower.d))} disabled={!countCubes(tower)}>
                پاک کن
              </button>
            </div>

            <h2 className={styles.progress}>اندازه صفحه: {fa(tower.w)} × {fa(tower.d)}</h2>
            {(
              [
                ["پهنا (چپ و راست)", "w"],
                ["عمق (جلو و عقب)", "d"],
              ] as const
            ).map(([name, k]) => (
              <div key={k} className={styles.row} role="group" aria-label={name}>
                <button
                  className={styles.clear}
                  onClick={() => (k === "w" ? resizeBoard(tower.w - 1, tower.d) : resizeBoard(tower.w, tower.d - 1))}
                  disabled={tower[k] <= MIN_BOARD}
                  aria-label={`${name}: یکی کمتر`}
                >
                  −
                </button>
                <span className={styles.note}>
                  {name}: {fa(tower[k])}
                </span>
                <button
                  className={styles.clear}
                  onClick={() => (k === "w" ? resizeBoard(tower.w + 1, tower.d) : resizeBoard(tower.w, tower.d + 1))}
                  disabled={tower[k] >= MAX_BOARD}
                  aria-label={`${name}: یکی بیشتر`}
                >
                  +
                </button>
              </div>
            ))}

            <div className={styles.titleRow}>
              <h2>
                تعداد مکعب‌ها: {showCount ? fa(countCubes(tower)) : "؟"}
              </h2>
              <button className={styles.toggle} aria-pressed={showCount} onClick={() => setShowCount((s) => !s)}>
                {showCount ? "پنهان کن" : "نشان بده"}
              </button>
            </div>

            <h2 className={styles.progress}>نماها</h2>
            <div className={styles.rules}>
              <p>
                <strong>جلوی صفحه کجاست؟</strong> لبه‌ای که نوار تیره و نوشته «جلو» دارد. این لبه ثابت است؛ اگر صحنه را بچرخانی، نماها عوض نمی‌شوند.
              </p>
              <p>
                <strong>نمای روبرو:</strong> جلوی صفحه بایست و مستقیم نگاه کن. هر ستون به اندازه بلندترین برجِ همان ستون است.
              </p>
              <p>
                <strong>نمای کنار:</strong> طرف «راست» صفحه بایست و نگاه کن. ردیف جلو در نقاشی سمت چپ است.
              </p>
              <p>
                <strong>نمای بالا:</strong> از بالا نگاه کن؛ هر خانه‌ای که دست‌کم یک مکعب دارد پر است. عددِ توی خانه می‌گوید چند مکعب روی هم است. ردیف جلو پایین نقاشی است.
              </p>
              <p>
                <strong>ترفند:</strong> دکمه‌های «نمای روبرو»، «نمای کنار» و «نمای بالا» زیر صحنه دوربین را درست به همان‌جا می‌برند؛ عکس صحنه را با این نقاشی‌ها مقایسه کن.
              </p>
            </div>
            {/* Two columns, the top view on its own row: drawings stay big enough on an 8 × 8 board. */}
            <div className={styles.views} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
              <figure>
                <ViewSvg pic={{ kind: "cols", heights: frontView(tower) }} size={130} label="نمای روبرو" />
                <figcaption>روبرو (از جلو)</figcaption>
              </figure>
              <figure>
                <ViewSvg pic={{ kind: "cols", heights: sideView(tower) }} size={130} label="نمای کنار" />
                <figcaption>کنار (از راست)</figcaption>
              </figure>
              <figure style={{ gridColumn: "1 / -1" }}>
                <ViewSvg pic={{ kind: "top", cells: topView(tower) }} heights={tower.h} size={200} label="نمای بالا، با تعداد مکعب‌های هر خانه" />
                <figcaption>بالا (جلو پایین است)</figcaption>
              </figure>
            </div>

            <h2 className={styles.progress}>نقشه ارتفاع (از بالا)</h2>
            <p className={styles.note}>روی هر خانه بزن تا یک مکعب روی آن برود (با «برداشتن»، یکی کم شود). ردیف پایین همان ردیف جلوست.</p>
            <HeightGrid tower={tower} maxH={MAX_H} remove={remove} onChange={setHeight} />
          </>
        )}

        {mode === "show" && (
          <>
            <div className={styles.row}>
              <button className={part === "layers" ? styles.primary : styles.clear} aria-pressed={part === "layers"} onClick={() => { setPart("layers"); setT(0); }}>
                لایه‌ها
              </button>
              <button className={part === "paint" ? styles.primary : styles.clear} aria-pressed={part === "paint"} onClick={() => { setPart("paint"); setT(0); }}>
                رنگ کن و ببر
              </button>
              <button className={part === "solids" ? styles.primary : styles.clear} aria-pressed={part === "solids"} onClick={() => { setPart("solids"); setT(0); }}>
                وجه، یال، رأس
              </button>
            </div>

            {part === "solids" ? (
              <SolidShowPanel
                index={solidIndex}
                onIndex={(i) => {
                  setSolidIndex(i);
                  setPlaying(false);
                  setT(0);
                }}
                t={t}
                onStep={(next) => {
                  setPlaying(false);
                  setT(next);
                }}
              />
            ) : part === "layers" ? (
              <>
                <p className={styles.note}>
                  {countCubes(tower) ? "برجی که ساختی" : "یک برج نمونه"}. «▶» را بزن تا لایه‌ها از هم جدا شوند و هر لایه را جدا بشماری.
                </p>
                <ul className={styles.pairs}>
                  {layerCounts(showTower).map((n, z) => (
                    <li key={z}>
                      <span className={styles.chip} style={{ background: LAYER_COLORS[z % LAYER_COLORS.length] }}>
                        {fa(z + 1)}
                      </span>
                      لایه {fa(z + 1)}: {fa(n)} مکعب
                    </li>
                  ))}
                </ul>
                <p className={`${styles.status} ${styles.info}`}>
                  جمع: {layerCounts(showTower).map((n) => fa(n)).join(" + ")} = {fa(countCubes(showTower))} مکعب
                </p>
                <div className={styles.titleRow}>
                  <h2>مکعب‌های پنهان: {fa(hiddenCount(showTower))}</h2>
                  <button className={styles.toggle} aria-pressed={showHidden} onClick={() => setShowHidden((s) => !s)}>
                    {showHidden ? "راه‌راه: روشن" : "راه‌راه: خاموش"}
                  </button>
                </div>
                <p className={styles.note}>
                  مکعب پنهان از هیچ طرف دیده نمی‌شود، ولی چون مکعب‌ها روی هوا نمی‌ایستند، زیر مکعب‌های دیگر باید باشد. با راه‌راه نشانشان داده‌ایم.
                </p>
              </>
            ) : (
              <>
                <div className={styles.chipsRow} role="radiogroup" aria-label="اندازه مکعب بزرگ">
                  {[2, 3, 4].map((n) => (
                    <button key={n} role="radio" aria-checked={paintN === n} onClick={() => { setPaintN(n); setFocus(null); }}>
                      {fa(n)}×{fa(n)}×{fa(n)}
                    </button>
                  ))}
                </div>
                <p className={styles.note}>مکعب بزرگ را از بیرون رنگ کرده‌ایم. «▶» را بزن تا به مکعب‌های کوچک بریده شود؛ روی هر دسته بزن تا فقط همان‌ها را ببینی.</p>
                <ul className={styles.paintList}>
                  {[3, 2, 1, 0].map((k) => (
                    <li key={k}>
                      <button aria-pressed={focus === k} onClick={() => setFocus(focus === k ? null : k)}>
                        <strong>{k === 0 ? "بدون رنگ" : `${fa(k)} وجه رنگی`}</strong>
                        <span>{fa(paintedCount(paintN, k))} مکعب</span>
                        {paintN > 1 && <small>{paintWhy(paintN, k)}</small>}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className={`${styles.status} ${styles.info}`}>
                  جمع: {[3, 2, 1, 0].map((k) => fa(paintedCount(paintN, k))).join(" + ")} = {fa(paintN ** 3)} = {fa(paintN)}×{fa(paintN)}×{fa(paintN)}
                </p>
              </>
            )}
          </>
        )}

        {mode === "try" && (
          <TowerTryPanel
            key={`${tryType}-${tryLevel}-${seed}`}
            question={question}
            type={tryType}
            level={tryLevel}
            initialPick={initialPick}
            build={build}
            onBuild={setBuild}
            onType={(ty) => freshQuestion(ty, tryLevel)}
            onLevel={(l) => freshQuestion(tryType, l)}
            onNew={() => freshQuestion()}
            onAnswered={onAnswered}
            onDisplay={setDisplay}
            exam={practice.exam}
            onCheck={(r) => void practiceCheck(CUBE_TOWERS_ADAPTER, r)}
          />
        )}
      </aside>
    </main>
  );
}
