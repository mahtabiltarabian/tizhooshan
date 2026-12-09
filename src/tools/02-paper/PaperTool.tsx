"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addCutPoint,
  cornerCut,
  creases,
  cutAway,
  fullFolds,
  holeDisc,
  isFullFold,
  makePaperQuestion,
  onBoundary,
  paperShape,
  partialFolds,
  pointInPoly,
  reflect,
  shapes,
  snapPunch,
  snapToShape,
  unfoldPoints,
  unfoldPolys,
  visibleHoles,
  within,
  type CutStep,
  type Fold,
  type FreeCut,
  type Level,
  type PaperKind,
  type PaperQuestionType,
  type Poly,
  type Pt,
} from "@/generators/paper-folding";
import { newSeed } from "@/generators/random";
import { Stage, type Look } from "@/engine-3d/Stage";
import { practiceCheck, usePractice } from "@/practice/bridge";
import { setClassroom as applyClassroom, useClassroom } from "@/toolkit/classroom";
import { TeacherGuideButton } from "@/toolkit/TeacherGuide";
import { fa } from "@/tools/registry";
import styles from "@/toolkit/ToolLayout.module.css";
import { PAPER_ADAPTER } from "./adapter";
import { PAPER_GUIDE } from "./guide";
import { PaperScene } from "./PaperScene";
import { PaperSvg, type PaperPad } from "./Pictures";
import pictureStyles from "./Pictures.module.css";
import { PAPER_TYPE_LABEL, PaperTryPanel, startsFolded, type PaperDisplay } from "./PaperTryPanel";
import { playMs } from "@/toolkit/speed";

type Mode = "explore" | "show" | "try";
type Tool = "punch" | "corner" | "free";
type FoldMode = "full" | "partial";

const KIND_NAME: Record<PaperKind, string> = { square: "مربع", rect: "مستطیل", triangle: "مثلث", circle: "دایره" };

const CAMERA: [number, number, number] = [0, 6.2, 5.4];
const TARGET: [number, number, number] = [0, 0, 0];
const MAX_FOLDS = 3;

/** Which side goes over which, in words; a partial fold names the strip or corner turned over. */
function foldName(f: Fold, partial = false): string {
  const up = f.moving === 1;
  if (partial)
    switch (f.line.kind) {
      case "v":
        return up ? "لبه راست را تا کن" : "لبه چپ را تا کن";
      case "h":
        return up ? "لبه بالا را تا کن" : "لبه پایین را تا کن";
      case "d":
        return up ? "گوشه بالا‌چپ را تا کن" : "گوشه پایین‌راست را تا کن";
      case "a":
        return up ? "گوشه بالا‌راست را تا کن" : "گوشه پایین‌چپ را تا کن";
    }
  switch (f.line.kind) {
    case "v":
      return up ? "راست روی چپ" : "چپ روی راست";
    case "h":
      return up ? "بالا روی پایین" : "پایین روی بالا";
    case "d":
      return up ? "بالا‌چپ روی پایین‌راست" : "پایین‌راست روی بالا‌چپ";
    case "a":
      return up ? "بالا‌راست روی پایین‌چپ" : "پایین‌چپ روی بالا‌راست";
  }
}

const samePt = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;

/** Why a free-cut corner was refused, in words. */
const CUT_REFUSED: Record<Extract<CutStep, { kind: "bad" }>["why"], string> = {
  same: "",
  edge: "برش روی لبه کاغذ چیزی نمی‌بُرد؛ از روی کاغذ رد شو.",
  crossing: "برش نباید از روی خودش رد شود یا روی خودش برگردد.",
  insideToEdge: "این برش از وسط کاغذ شروع شده؛ باید به همان نقطه شروع (حلقه خط‌چین) برگردد.",
  outside: "بیرون کاغذ نمی‌شود برید.",
};

/** Sample for "show me" when nothing was punched in explore. */
const SAMPLE = (() => {
  const q = makePaperQuestion("holes", 2, 2207);
  return { S: q.S, start: paperShape("square", q.S), folds: q.folds, punches: q.type === "holes" ? q.punches : [], cutVerts: [] as number[], freeCuts: [] as FreeCut[] };
})();

/** Corners of a shape worth cutting: sharper than 170° (a round sheet's many tiny corners are left out). */
const realCorners = (poly: Poly) =>
  poly
    .map((v, i) => {
      const a = poly[(i + poly.length - 1) % poly.length];
      const b = poly[(i + 1) % poly.length];
      const cos = ((a[0] - v[0]) * (b[0] - v[0]) + (a[1] - v[1]) * (b[1] - v[1])) / (Math.hypot(a[0] - v[0], a[1] - v[1]) * Math.hypot(b[0] - v[0], b[1] - v[1]));
      return cos > -0.985 ? i : -1;
    })
    .filter((i) => i >= 0);

/** Short sentences for 10–12 year olds: a rule and a quick trick. */
function Learn({ title, items }: { title: string; items: string[] }) {
  return (
    <div className={pictureStyles.learn}>
      <h3>{title}</h3>
      <ul>
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function PaperTool() {
  const [mode, setMode] = useState<Mode>("explore");
  const [classroom, setClassroom] = useClassroom();
  const [look, setLook] = useState<Look | null>(null);
  const [lookNonce, setLookNonce] = useState(0);
  const flyTo = (l: Look) => {
    setLook(l);
    setLookNonce((n) => n + 1);
  };

  // How far the paper is folded: 0 open … 1 every fold made. Animated between two values.
  const [f, setF] = useState(0);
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

  // Explore
  const [S, setS] = useState<4 | 8>(4);
  const [kind, setKind] = useState<PaperKind>("square");
  const [foldMode, setFoldMode] = useState<FoldMode>("full");
  const [aim, setAim] = useState<Pt | null>(null);
  const [folds, setFolds] = useState<Fold[]>([]);
  const [punches, setPunches] = useState<Pt[]>([]);
  const [cutVerts, setCutVerts] = useState<number[]>([]);
  const [tool, setTool] = useState<Tool>("punch");
  const [reveal, setReveal] = useState(false);
  // Free cuts: finished ones, the one being drawn, the segment under the finger, and a note.
  const [freeCuts, setFreeCuts] = useState<FreeCut[]>([]);
  const [draft, setDraft] = useState<Pt[]>([]);
  const [drag, setDrag] = useState<[Pt, Pt] | null>(null);
  const [cutNote, setCutNote] = useState("");

  const animate = useCallback((from: number, to: number, k: number) => {
    // Reduced motion: no folding film, go straight to the end.
    if (reducedMotion()) {
      setRun(null);
      setF(to);
      return;
    }
    setF(from);
    setRun({ from, to, ms: 250 + 1300 * Math.abs(to - from) * Math.max(1, k) });
  }, []);

  // Try it
  const [tryType, setTryType] = useState<PaperQuestionType>("holes");
  const [tryLevel, setTryLevel] = useState<Level>(1);
  const [seed, setSeed] = useState(2207);
  const [initialPick, setInitialPick] = useState<number | undefined>(undefined);
  const question = useMemo(() => makePaperQuestion(tryType, tryLevel, seed), [tryType, tryLevel, seed]);
  const [display, setDisplay] = useState<PaperDisplay | null>(null);

  // Practice sessions: the next question of this tool arrives through the address.
  const practice = usePractice(PAPER_ADAPTER, (type, level, sd) => {
    const ty = type in PAPER_TYPE_LABEL ? (type as PaperQuestionType) : tryType;
    setMode("try");
    setTryType(ty);
    if (level === 1 || level === 2 || level === 3) setTryLevel(level);
    setSeed(sd);
    setInitialPick(undefined);
    setDisplay(null);
    setRun(null);
    setF(startsFolded(ty) ? 1 : 0);
    flyTo("corner");
  });
  const { exam } = practice;

  // Show me: one fold opened per step.
  const [step, setStep] = useState(0);

  // Shareable links: #try=holes&level=2&seed=7(&pick=n), #show(&step=n), #f=0.5, #classroom
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    if (params.has("classroom")) applyClassroom(true);
    const tryParam = params.get("try");
    const timer = setTimeout(() => {
      if (tryParam) {
        setMode("try");
        const ty = tryParam in PAPER_TYPE_LABEL ? (tryParam as PaperQuestionType) : "holes";
        setTryType(ty);
        const lv = Number(params.get("level"));
        if (lv === 1 || lv === 2 || lv === 3) setTryLevel(lv);
        const sd = Number(params.get("seed"));
        if (Number.isInteger(sd) && sd >= 0) setSeed(sd);
        setF(startsFolded(ty) ? 1 : 0);
        const pk = Number(params.get("pick"));
        if (params.has("pick") && pk >= 1 && pk <= 4) {
          setInitialPick(pk - 1);
          setF(startsFolded(ty) ? 0 : 1);
        }
      } else if (params.has("show")) {
        setMode("show");
        // On arrival the scene is the sample; fold it as far as the step says.
        const sk = SAMPLE.folds.length;
        const raw = Number(params.get("step"));
        const st = Number.isInteger(raw) ? Math.max(0, Math.min(sk, raw)) : 0;
        setStep(st);
        setF(sk ? (sk - st) / sk : 1);
      }
      const ff = Number(params.get("f"));
      if (params.has("f") && Number.isFinite(ff)) setF(Math.min(1, Math.max(0, ff)));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Explore: the paper as folded so far.
  const start = useMemo(() => paperShape(kind, S), [kind, S]);
  const before = shapes(S, folds, start);
  const final = before[before.length - 1];
  const leg = S === 8 ? 1.5 : 1;
  const cuts = [...cutVerts.map((v) => cornerCut(final, v, leg)), ...freeCuts.map(cutAway)];
  const marked = punches.length > 0 || cutVerts.length > 0 || freeCuts.length > 0 || draft.length > 0;
  const canFold = folds.length < MAX_FOLDS && !marked;
  const options = canFold ? (foldMode === "full" ? fullFolds(final) : partialFolds(final)) : [];

  const addFold = (fold: Fold) => {
    const next = [...folds, fold];
    setFolds(next);
    setReveal(false);
    animate((next.length - 1) / next.length, 1, 1);
  };
  const undo = () => {
    setCutNote("");
    if (draft.length) return setDraft(draft.slice(0, -1));
    if (cutVerts.length || punches.length || freeCuts.length) {
      // Take back the newest mark of the tool in hand first.
      if (tool === "free" && freeCuts.length) setFreeCuts(freeCuts.slice(0, -1));
      else if (tool === "corner" && cutVerts.length) setCutVerts(cutVerts.slice(0, -1));
      else if (punches.length) setPunches(punches.slice(0, -1));
      else if (cutVerts.length) setCutVerts(cutVerts.slice(0, -1));
      else setFreeCuts(freeCuts.slice(0, -1));
      return;
    }
    if (!folds.length) return;
    setFolds(folds.slice(0, -1));
    setRun(null);
    setF(1);
  };
  const reset = () => {
    setFolds([]);
    setPunches([]);
    setCutVerts([]);
    setFreeCuts([]);
    setDraft([]);
    setDrag(null);
    setAim(null);
    setCutNote("");
    setReveal(false);
    setRun(null);
    setF(0);
  };
  const tapVertex = (v: number) => setCutVerts(cutVerts.includes(v) ? cutVerts.filter((x) => x !== v) : [...cutVerts, v]);

  // Punch: press anywhere on the folded paper; a ring shows where the hole lands (the nearest half-grid
  // point or corner, so the middle, a corner, an open edge or a folded edge); let go to punch. Again to take it back.
  const aimAt = (p: Pt): Pt | null => {
    const q = snapPunch(p, final, S);
    return Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.8 ? q : null;
  };
  const punchPad: PaperPad = {
    down: (p) => setAim(aimAt(p)),
    move: (p) => setAim(aimAt(p)),
    up: (p) => {
      const q = aimAt(p);
      setAim(null);
      if (!q) return;
      setReveal(false);
      setPunches(punches.some((o) => samePt(o, q)) ? punches.filter((o) => !samePt(o, q)) : [...punches, q]);
    },
    cancel: () => setAim(null),
  };
  const aimWhere = aim && (onBoundary(aim, final) ? (folds.length ? "روی لبه کاغذ: اگر لبه تاشده باشد، باز که کنی یک سوراخ کامل می‌شود؛ اگر لبه باز باشد، یک نیم‌دایره از لبه کنده می‌شود." : "روی لبه کاغذ: یک نیم‌دایره از لبه کنده می‌شود.") : "داخل کاغذ: سوراخ از همه لایه‌های این‌جا رد می‌شود.");

  // Free cut: press and drag a straight segment (or tap corner after corner);
  // every corner snaps to the half-grid on the folded paper.
  const snap = (p: Pt) => snapToShape(p, final, S);
  const cutPad = {
    down: (p: Pt) => {
      const q = snap(p);
      setDrag([draft.length ? draft[draft.length - 1] : q, q]);
    },
    move: (p: Pt) => setDrag((d) => (d ? [d[0], snap(p)] : d)),
    up: (p: Pt) => {
      const to = snap(p);
      // Where the press began (a very quick tap may come before the drag state is drawn).
      const from = drag?.[0] ?? draft.at(-1) ?? to;
      setDrag(null);
      let path = draft;
      if (!path.length) {
        path = [from];
        if (samePt(to, from)) {
          setDraft(path);
          setCutNote(onBoundary(to, final) ? "حالا تا لبه دیگر کاغذ ببر." : "از وسط کاغذ شروع کردی؛ برش را به همین نقطه برگردان تا تکه‌ای جدا شود.");
          return;
        }
      }
      const step = addCutPoint(final, path, to);
      if (step.kind === "add" || step.kind === "start") {
        setDraft(step.path);
        setCutNote(onBoundary(step.path[0], final) ? "ادامه بده تا به لبه کاغذ برسی." : "ادامه بده تا به نقطه شروع (حلقه خط‌چین) برگردی.");
      } else if (step.kind === "done") {
        setDraft([]);
        setFreeCuts([...freeCuts, step.cut]);
        setReveal(false);
        setCutNote("تکه بریده شد و از همه لایه‌ها افتاد. حدس بزن باز که کنی چه می‌بینی.");
      } else {
        setDraft(path);
        if (CUT_REFUSED[step.why]) setCutNote(CUT_REFUSED[step.why]);
      }
    },
    cancel: () => setDrag(null),
  };
  // The opened paper: holes as exact shapes (a partial fold trims them), cut-away pieces, and the holes that are left.
  const openHoleShapes = useMemo(() => unfoldPolys(punches.map((p) => holeDisc(p)), folds, start), [punches, folds, start]);
  const openCuts = useMemo(() => {
    const shape = shapes(S, folds, start).at(-1)!;
    return unfoldPolys([...cutVerts.map((v) => cornerCut(shape, v, S === 8 ? 1.5 : 1)), ...freeCuts.map(cutAway)], folds, start);
  }, [S, folds, start, cutVerts, freeCuts]);
  const sceneRemoved = useMemo(() => [...openCuts, ...openHoleShapes], [openCuts, openHoleShapes]);
  const openHoles = visibleHoles(unfoldPoints(punches, folds, start), openCuts, start);
  const allFull = folds.every((fo, i) => isFullFold(before[i], fo));
  const lastCut = freeCuts.at(-1);
  const swapLast = () => lastCut && setFreeCuts([...freeCuts.slice(0, -1), { ...lastCut, pick: 1 - lastCut.pick }]);
  // Where a cut can bend: the half-grid points on the folded paper, and its corners.
  const bendDots: Pt[] = [];
  if (tool === "free") {
    for (let v = 0; v <= 2 * S; v++) for (let u = 0; u <= 2 * S; u++) if (pointInPoly([u / 2, v / 2], final)) bendDots.push([u / 2, v / 2]);
    for (const q of final) if (!bendDots.some((d) => samePt(d, q))) bendDots.push(q);
  }
  const pickTool = (t: Tool) => {
    setTool(t);
    setDraft([]);
    setDrag(null);
    setAim(null);
    setCutNote("");
  };

  // Show me: the explore paper if it has a hole or a cut, otherwise the sample.
  const ex = punches.length || cutVerts.length || freeCuts.length ? { S, start, folds, punches, cutVerts, freeCuts } : SAMPLE;
  const exBefore = shapes(ex.S, ex.folds, ex.start);
  const exFinal = exBefore[exBefore.length - 1];
  const exCuts = [...ex.cutVerts.map((v) => cornerCut(exFinal, v, ex.S === 8 ? 1.5 : 1)), ...ex.freeCuts.map(cutAway)];
  const K = ex.folds.length;
  const s = Math.min(step, K);
  const showStep = (n: number) => {
    const target = Math.max(0, Math.min(K, n));
    setStep(target);
    if (K) animate(fRef.current, (K - target) / K, 1);
  };
  /** The paper with the last `n` folds opened: hole centres left after the cuts, hole shapes, cut-away pieces. */
  const opened = (n: number) => {
    const o = ex.folds.slice(K - n);
    const at = exBefore[K - n];
    const removedHere = unfoldPolys(exCuts, o, at);
    return { holes: visibleHoles(unfoldPoints(ex.punches, o, at), removedHere, at), shapes: unfoldPolys(ex.punches.map((p) => holeDisc(p)), o, at), removed: removedHere };
  };
  const now = opened(s);
  const lastHoles = s ? opened(s - 1).holes : [];
  // Each hole and its mirror image across the fold just opened (only where the flap was).
  const links: [Pt, Pt][] = s
    ? lastHoles.map((p): [Pt, Pt] => [p, reflect(p, ex.folds[K - s].line)]).filter(([p, q]) => !samePt(p, q) && within(q, exBefore[K - s]))
    : [];
  // Holes on the fold just opened: they stay one hole each.
  const onFold = s ? lastHoles.filter((p) => samePt(p, reflect(p, ex.folds[K - s].line))).length : 0;
  const counts = Array.from({ length: s + 1 }, (_, i) => opened(i).holes.length);
  const exAllFull = ex.folds.every((fo, i) => isFullFold(exBefore[i], fo));
  const exScene = useMemo(() => {
    const removedAll = unfoldPolys(exCuts, ex.folds, ex.start);
    return [...removedAll, ...unfoldPolys(ex.punches.map((p) => holeDisc(p)), ex.folds, ex.start)];
    // exCuts is rebuilt every render from the same inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ex.S, ex.start, ex.folds, ex.punches, ex.cutVerts, ex.freeCuts]);

  const switchMode = (m: Mode) => {
    setMode(m);
    setRun(null);
    if (m === "explore") setF(folds.length ? 1 : 0);
    if (m === "show") {
      setStep(0);
      setF(1);
    }
    if (m === "try") setF(startsFolded(tryType) ? 1 : 0);
    flyTo("corner");
  };

  const freshQuestion = (type = tryType, level = tryLevel) => {
    setTryType(type);
    setTryLevel(level);
    setSeed(newSeed());
    setInitialPick(undefined);
    setDisplay(null);
    setRun(null);
    setF(startsFolded(type) ? 1 : 0);
    flyTo("corner");
  };

  const onAnswered = useCallback(
    (response: number | number[] | string[]) => {
      void practiceCheck(PAPER_ADAPTER, response);
      // In a mock exam the paper is not opened (or folded) until the end.
      if (exam) return;
      const k = question.folds.length;
      if (startsFolded(question.type)) animate(1, 0, k);
      else animate(0, 1, k);
    },
    [question, animate, exam],
  );

  const play = () => {
    if (run) return setRun(null);
    const k = mode === "try" ? question.folds.length : mode === "show" ? K : folds.length;
    animate(f, f >= 0.5 ? 0 : 1, k);
  };

  // What the 3D stage shows.
  let scene: React.ReactNode = null;
  if (mode === "explore") scene = <PaperScene S={S} start={start} folds={folds} f={f} removed={sceneRemoved} />;
  else if (mode === "show") scene = <PaperScene S={ex.S} start={ex.start} folds={ex.folds} f={f} removed={exScene} />;
  else if (display)
    scene = <PaperScene S={display.S} folds={display.folds} f={f} holes={display.holes} removed={display.removed} cutLines={display.cutLines} inks={display.inks} clear={display.clear} />;

  return (
    <main className={styles.layout}>
      <header className={styles.header}>
        <Link href="/" className={styles.back}>
          → همه ابزارها
        </Link>
        <h1>
          <span className={styles.badge}>{fa(2)}</span> کاغذ: تا کن، سوراخ کن، باز کن
        </h1>
        <div className={styles.tabs} role="tablist" aria-label="حالت ابزار">
          <button role="tab" aria-selected={mode === "explore"} onClick={() => switchMode("explore")}>
            کشف: خودت تا کن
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
          <TeacherGuideButton guide={PAPER_GUIDE} />
          <Link href={`/tools/paper/worksheet?types=${tryType}&level=${tryLevel}`}>کاربرگ</Link>
        </div>
      </header>

      <section className={styles.stageWrap} aria-label="صحنه سه‌بعدی">
        <Stage imageName="paper" camera={CAMERA} target={TARGET} look={look} lookNonce={lookNonce}>
          {scene}
        </Stage>
      </section>

      <section className={styles.controls}>
        <div className={styles.viewButtons} role="group" aria-label="بردن دوربین به یک نما">
          <button onClick={() => flyTo("top")}>از بالا</button>
          <button onClick={() => flyTo("corner")}>کج</button>
        </div>
        {/* In a mock exam opening the paper would show the answer; in practice, not before the answer. */}
        {!(mode === "try" && (exam || (practice.active && !practice.answered))) && (
          <label className={styles.slider}>
            <button className={styles.playSmall} onClick={play} aria-label={run ? "توقف" : "پخش"}>
              {run ? "⏸" : "▶"}
            </button>
            <span>باز ↔ تا</span>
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
              aria-label="میزان تا شدن"
            />
          </label>
        )}
      </section>

      <aside className={styles.side}>
        {mode === "explore" && (
          <>
            <div className={styles.titleRow}>
              <h2>کاغذ</h2>
              <div className={styles.chipsRow} role="radiogroup" aria-label="اندازه کاغذ">
                {([4, 8] as const).map((n) => (
                  <button
                    key={n}
                    role="radio"
                    aria-checked={S === n}
                    onClick={() => {
                      setS(n);
                      reset();
                    }}
                  >
                    {fa(n)}×{fa(n)}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.chipsRow} role="radiogroup" aria-label="شکل کاغذ">
              {(Object.keys(KIND_NAME) as PaperKind[]).map((k) => (
                <button
                  key={k}
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => {
                    setKind(k);
                    reset();
                  }}
                >
                  {KIND_NAME[k]}
                </button>
              ))}
            </div>

            <div className={styles.titleRow}>
              <h2 className={styles.progress}>
                ۱. تا کن {folds.length > 0 && `(${fa(folds.length)} تا)`}
              </h2>
              <div className={styles.chipsRow} role="radiogroup" aria-label="نوع تا">
                <button role="radio" aria-checked={foldMode === "full"} onClick={() => setFoldMode("full")}>
                  تای کامل
                </button>
                <button role="radio" aria-checked={foldMode === "partial"} onClick={() => setFoldMode("partial")}>
                  تای ناقص
                </button>
              </div>
            </div>
            {canFold && (
              <p className={styles.note}>
                {foldMode === "full"
                  ? "تای کامل: دو نیمه کاغذ درست روی هم می‌افتند. هر جای کاغذ تاشده دو برابر لایه دارد."
                  : "تای ناقص: فقط یک لبه یا یک گوشه را برمی‌گردانیم. فقط همان‌جا که لبه رویش آمده، دو لایه است."}
              </p>
            )}
            {options.length > 0 ? (
              <div className={styles.foldGrid}>
                {options.map((fold) => (
                  <button key={`${fold.line.kind}${fold.line.c}${fold.moving}`} onClick={() => addFold(fold)} aria-label={foldName(fold, foldMode === "partial")}>
                    <PaperSvg S={S} size={64} sheet={start} shape={final} fold={fold} outline={folds.length > 0} grid={false} />
                    <span>{foldName(fold, foldMode === "partial")}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className={styles.note}>
                {folds.length >= MAX_FOLDS
                  ? `حداکثر ${fa(MAX_FOLDS)} تا.`
                  : marked
                    ? "بعد از سوراخ کردن دیگر تا نمی‌کنیم؛ برای تای بیشتر، «برگرد» را بزن."
                    : foldMode === "full"
                      ? "این شکل دیگر خط تقارنی روی شبکه ندارد. «تای ناقص» را امتحان کن."
                      : "این شکل لبه یا گوشه‌ای ندارد که روی شبکه تا شود. «تای کامل» را امتحان کن."}
              </p>
            )}

            <div className={styles.titleRow}>
              <h2 className={styles.progress}>۲. سوراخ یا برش</h2>
              <div className={styles.chipsRow} role="radiogroup" aria-label="ابزار">
                <button role="radio" aria-checked={tool === "punch"} onClick={() => pickTool("punch")}>
                  ● سوراخ
                </button>
                <button role="radio" aria-checked={tool === "corner"} onClick={() => pickTool("corner")}>
                  ✂ گوشه
                </button>
                <button role="radio" aria-checked={tool === "free"} onClick={() => pickTool("free")}>
                  ✂ برش آزاد
                </button>
              </div>
            </div>
            <p className={styles.note}>
              {tool === "punch"
                ? "هر جای کاغذ تاشده را بزن: وسط، گوشه، لبه باز یا لبه تاشده. حلقه آبی نشان می‌دهد سوراخ کجا می‌افتد. دوباره بزنی، سوراخ پاک می‌شود."
                : tool === "corner"
                  ? "روی یک گوشه کاغذ تاشده بزن تا بریده شود."
                  : "روی کاغذ تاشده خط برش بکش: انگشت را بگذار و بکش؛ رها کن و از همان‌جا ادامه بده (یا نقطه به نقطه بزن). از لبه شروع کن و به لبه برس، یا از وسط شروع کن و به همان نقطه برگرد."}
            </p>
            <PaperSvg
              S={S}
              size={tool === "corner" ? 220 : 260}
              sheet={start}
              shape={final}
              outline={folds.length > 0 || kind !== "square"}
              holes={punches}
              removed={cuts}
              onVertex={tool === "corner" ? tapVertex : undefined}
              vertices={tool === "corner" ? realCorners(final) : undefined}
              pad={tool === "free" ? cutPad : tool === "punch" ? punchPad : undefined}
              aim={tool === "punch" ? aim : null}
              dots={tool === "free" ? bendDots : undefined}
              draft={tool === "free" ? draft : undefined}
              preview={tool === "free" && drag && !samePt(drag[0], drag[1]) ? drag : null}
              label={tool === "free" ? "کاغذ تاشده: خط برش را بکش" : tool === "punch" ? "کاغذ تاشده: هر جا را بزن تا سوراخ شود" : "کاغذ تاشده"}
            />
            {tool === "punch" && aimWhere && (
              <p className={styles.note} role="status" aria-live="polite">
                {aimWhere}
              </p>
            )}
            {tool === "free" && cutNote && (
              <p className={styles.note} role="status" aria-live="polite">
                {cutNote}
              </p>
            )}
            {tool === "free" && lastCut?.parts.length === 2 && !draft.length && (
              <button className={styles.clear} onClick={swapLast}>
                تکه دیگر بیفتد
              </button>
            )}
            <div className={styles.row}>
              <button className={styles.clear} onClick={undo} disabled={!folds.length && !marked}>
                برگرد
              </button>
              <button className={styles.clear} onClick={reset} disabled={!folds.length && !marked}>
                از نو
              </button>
            </div>

            <div className={styles.titleRow}>
              <h2 className={styles.progress}>۳. باز کن: {reveal ? `${fa(openHoles.length)} سوراخ` : "حدس بزن!"}</h2>
              <button
                className={styles.toggle}
                aria-pressed={reveal}
                onClick={() => {
                  const next = !reveal;
                  setReveal(next);
                  if (next && folds.length) animate(fRef.current, 0, folds.length);
                }}
              >
                {reveal ? "پنهان کن" : "باز کن و نشان بده"}
              </button>
            </div>
            {reveal ? (
              <>
                <PaperSvg S={S} size={220} sheet={start} holeShapes={openHoleShapes} removed={openCuts} creases={creases(S, folds, 0, start)} label="کاغذ باز" />
                <p className={styles.note}>
                  {punches.length
                    ? allFull
                      ? `${fa(punches.length)} سوراخ زدی و کاغذ ${fa(2 ** folds.length)} لایه بود. سوراخ‌های روی خط تا یکی می‌مانند${cuts.length ? " و سوراخ‌های داخل تکه بریده با آن تکه می‌افتند" : ""}.`
                      : "تای ناقص داشتی: فقط جاهایی که دو لایه روی هم بود، سوراخ دو تا شد."
                    : "سوراخی نزدی؛ فقط برش‌ها را می‌بینی."}
                </p>
              </>
            ) : (
              <p className={styles.note}>اول روی کاغذ خودت حدس بزن سوراخ‌ها کجا می‌آیند؛ بعد باز کن.</p>
            )}
            <Learn
              title="یاد بگیر"
              items={[
                "قاعده: خط تا مثل آینه است. هر سوراخ و قرینه‌اش تا خط تا یک فاصله دارند.",
                "ترفند: هر تای کامل، سوراخ‌ها را دو برابر می‌کند. ۱ تا ← ۲ سوراخ، ۲ تا ← ۴، ۳ تا ← ۸.",
                "برای باز کردن، از تای آخر شروع کن و یکی‌یکی عقب برو.",
                "سوراخ درست روی خط تا: نصفش در هر لایه است. باز که کنی، یک سوراخ کامل می‌شود، نه دو تا.",
                "تای ناقص: فقط جایی که لبه تاشده آمده دو لایه است. سوراخ همان‌جا دو تا می‌شود و جاهای دیگر یکی.",
                "سوراخ داخل تکه‌ای که بریده‌ای، با همان تکه می‌افتد و دیگر دیده نمی‌شود.",
              ]}
            />
          </>
        )}

        {mode === "show" && (
          <>
            <p className={styles.note}>
              {ex === SAMPLE ? "یک نمونه" : "کاغذی که خودت تا کردی"}: {fa(K)} تا. هر بار یک تا را باز می‌کنیم. خط تا مثل آینه است.
            </p>
            <div className={styles.row}>
              <button className={styles.clear} onClick={() => showStep(s - 1)} disabled={s === 0}>
                → قبلی
              </button>
              <button className={styles.primary} onClick={() => showStep(s + 1)} disabled={s === K}>
                یک تا باز کن ←
              </button>
            </div>
            <p className={styles.stepText}>
              {s === 0
                ? exAllFull
                  ? `کاغذ تاشده با ${fa(ex.punches.length)} سوراخ${exCuts.length ? " و برش" : ""}. ${fa(2 ** K)} لایه روی هم است، پس هر سوراخ از ${fa(2 ** K)} لایه رد شده.`
                  : `کاغذ تاشده با ${fa(ex.punches.length)} سوراخ${exCuts.length ? " و برش" : ""}. تای ناقص دارد، پس همه جا به یک اندازه لایه ندارد.`
                : `تای ${fa(K - s + 1)} باز شد. هر سوراخ آن طرف خط‌چین قرینه شد${onFold ? `. سوراخ روی خط تا یکی ماند: دو نیمه‌اش به هم رسیدند` : ""}. حالا ${fa(now.holes.length)} سوراخ.`}
            </p>
            <PaperSvg
              S={ex.S}
              size={240}
              sheet={ex.start}
              shape={exBefore[K - s]}
              outline
              holeShapes={now.shapes}
              removed={now.removed}
              mirror={s ? ex.folds[K - s].line : undefined}
              links={links}
              creases={creases(ex.S, ex.folds, K - s, ex.start)}
              label={`مرحله ${fa(s)}`}
            />
            <p className={`${styles.status} ${styles.info}`}>
              {counts.map((n) => fa(n)).join(" ← ")} سوراخ
            </p>
            <p className={styles.note}>خط‌چین آبی هر سوراخ را به قرینه‌اش وصل می‌کند. هر دو تا خط تا یک فاصله دارند.</p>
            <Learn
              title="چرا این‌طور می‌شود؟"
              items={[
                "کاغذ تاشده چند لایه روی هم است. سوراخ از همه لایه‌ها رد می‌شود.",
                "وقتی یک تا را باز می‌کنی، لایه بالایی مثل آینه برمی‌گردد. پس سوراخ‌هایش آن طرف خط تا می‌افتند.",
                "ترفند شمردن: در تای کامل، تعداد سوراخ‌ها دو برابر می‌شود؛ منهای سوراخ‌هایی که روی خط تا هستند.",
              ]}
            />
          </>
        )}

        {mode === "try" && (
          <PaperTryPanel
            key={`${tryType}-${tryLevel}-${seed}`}
            question={question}
            type={tryType}
            level={tryLevel}
            initialPick={initialPick}
            onType={(ty) => freshQuestion(ty, tryLevel)}
            onLevel={(l) => freshQuestion(tryType, l)}
            onNew={() => freshQuestion()}
            onAnswered={onAnswered}
            onDisplay={setDisplay}
            exam={exam}
          />
        )}
      </aside>
    </main>
  );
}
