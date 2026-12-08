"use client";

// Tool 21: speed and accuracy (هوش سرعتی). Explore: find the copies with no
// clock. Show me: the row-by-row scan, comparing each shape with the target.
// Try it: timed questions; the clock counts up and never runs out.
// Mental arithmetic ("mental") is the fourth question type: a card of six
// sums; show me works through each with a shortcut. Five more tasks
// (speed-tasks.ts: pairs, match, letters, strings, code) are drawn in HTML
// (TaskBoards.tsx). A timed set strings 5 or 10 questions together and
// ends with a summary: right, wrong, time and accuracy.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Board } from "@/engine-2d/Board";
import { newSeed } from "@/generators/random";
import { countSlips, makeSpeedQuestion, relation, sameGlyph, speedMistake, type Level, type SpeedQuestion, type SpeedQuestionType, type SpeedTag } from "@/generators/speed";
import { itemsRight, makeMentalQuestion, mentalMistake, MENTAL_ITEMS, type MentalTag } from "@/generators/mental";
import { isTaskType, makeTaskQuestion, taskMistake, TASK_TYPES, type TaskTag, type TaskType } from "@/generators/speed-tasks";
import { practiceCheck, usePractice } from "@/practice/bridge";
import { setClassroom as applyClassroom, useClassroom } from "@/toolkit/classroom";
import { NumberPad } from "@/toolkit/NumberPad";
import { TeacherGuideButton } from "@/toolkit/TeacherGuide";
import { fa } from "@/tools/registry";
import styles from "@/toolkit/ToolLayout.module.css";
import panel from "@/toolkit/TryPanel.module.css";
import { SPEED_ADAPTER } from "./adapter";
import { SPEED_GUIDE } from "./guide";
import { GlyphGrid, TargetCard, type CellMark } from "./Pictures";
import { MentalCard, mentalView } from "./MentalCard";
import { itemText, ltr, MENTAL_FEEDBACK, MENTAL_LEVEL_NOTE, slipOf, worked } from "./mentalText";
import { SPEED_TYPE_LABEL } from "./practice";
import { emptyTask, TaskBoard, taskProgress, taskReady, taskResponse, type TaskState } from "./TaskBoards";
import { TASK_EXAMPLE, TASK_LEVEL_NOTE, taskFeedback, taskTodo } from "./taskText";
import css from "./speed.module.css";

type Mode = "explore" | "show" | "try";
type ToolType = SpeedQuestionType | "mental" | TaskType;
type Answer = unknown;
type GridType = SpeedQuestionType;
const gridType = (t: ToolType): GridType => (t === "count" || t === "differ" ? t : "find");

/** The question picker: three groups, then the kinds in the group. */
const GROUPS: { label: string; types: ToolType[] }[] = [
  { label: "جست‌وجو", types: ["find", "count", "differ", "letters"] },
  { label: "مقایسه", types: ["pairs", "match", "strings"] },
  { label: "رمز و حساب", types: ["code", "mental"] },
];
const groupOf = (t: ToolType) => GROUPS.findIndex((g) => g.types.includes(t));

/** A timed set: how many questions, and the kinds a mixed set cycles through. */
type SetLen = 0 | 5 | 10;
const MIX: ToolType[] = ["find", "pairs", "letters", "strings", "count", "match", "code", "differ"];
interface SetEntry {
  type: ToolType;
  ok: boolean;
  ms: number;
}

/** Explore: the shape grid, or one of the newer tasks, with no clock. */
type ExKind = "grid" | TaskType;
const isType = (t: string): t is ToolType => t in SPEED_TYPE_LABEL;
const emptyCard = () => Array<number | null>(MENTAL_ITEMS).fill(null);

const viewOf = (q: Pick<SpeedQuestion, "cols" | "rows">): [number, number, number, number] => [-0.2, -1.6, q.cols + 0.4, q.rows + 1.8];

const seconds = (ms: number) => fa(Math.round(ms / 100) / 10);

export function SpeedTool() {
  const [mode, setMode] = useState<Mode>("explore");
  const [classroom, setClassroom] = useClassroom();

  // Explore
  const [exLevel, setExLevel] = useState<Level>(2);
  const [exSeed, setExSeed] = useState(21);
  const [exTaps, setExTaps] = useState<number[]>([]);
  const [reveal, setReveal] = useState(false);
  const exQ = useMemo(() => makeSpeedQuestion("find", exLevel, exSeed), [exLevel, exSeed]);
  const [exKind, setExKind] = useState<ExKind>("grid");
  const exT = useMemo(() => (exKind === "grid" ? null : makeTaskQuestion(exKind, exLevel, exSeed)), [exKind, exLevel, exSeed]);
  const [exTsRaw, setExTs] = useState<TaskState | null>(null);
  const exTs = exT ? (exTsRaw ?? emptyTask(exT)) : null;

  // Show me: the scan, one row at a time.
  const [scan, setScan] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setScan((s) => (s >= exQ.rows ? s : s + 1)), 1400);
    return () => clearInterval(t);
  }, [playing, exQ.rows]);
  const scanning = playing && scan < exQ.rows;
  // Show me, mental arithmetic: one sum at a time.
  const [showArea, setShowArea] = useState<"grid" | "mental">("grid");
  const [mStep, setMStep] = useState(0);
  const showMental = useMemo(() => makeMentalQuestion(exLevel, exSeed), [exLevel, exSeed]);

  // Try it
  const [type, setType] = useState<ToolType>("find");
  const [level, setLevel] = useState<Level>(1);
  const [seed, setSeed] = useState(7);
  const [taps, setTaps] = useState<number[]>([]);
  const [count, setCount] = useState("");
  const [checked, setChecked] = useState<Answer | null>(null);
  const [started, setStarted] = useState(0);
  const [took, setTook] = useState(0);
  const [tick, setTick] = useState(0);
  const q = useMemo(() => makeSpeedQuestion(gridType(type), level, seed), [type, level, seed]);
  const mq = useMemo(() => (type === "mental" ? makeMentalQuestion(level, seed) : null), [type, level, seed]);
  const tq = useMemo(() => (isTaskType(type) ? makeTaskQuestion(type, level, seed) : null), [type, level, seed]);
  const [tsRaw, setTs] = useState<TaskState | null>(null);
  const ts = tq ? (tsRaw ?? emptyTask(tq)) : null;
  // Timed set
  const [setLen, setSetLen] = useState<SetLen>(0);
  const [mix, setMix] = useState(false);
  const [log, setLog] = useState<SetEntry[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mVals, setMVals] = useState<(number | null)[]>(emptyCard);
  const [mSel, setMSel] = useState<number | null>(0);

  const fresh = (t: ToolType = type, l = level, s = newSeed()) => {
    setType(t);
    setLevel(l);
    setSeed(s);
    setTaps([]);
    setCount("");
    setMVals(emptyCard());
    setMSel(0);
    setTs(null);
    setChecked(null);
    setStarted(Date.now());
    setTook(0);
  };

  const practice = usePractice(SPEED_ADAPTER, (t, l, s) => {
    setMode("try");
    setSetLen(0);
    fresh(isType(t) ? t : "find", l === 1 || l === 2 || l === 3 ? l : 1, s);
  });

  // The clock counts up while a question is open.
  useEffect(() => {
    if (mode !== "try" || checked !== null) return;
    const t = setInterval(() => setTick(Date.now()), 250);
    return () => clearInterval(t);
  }, [mode, checked]);

  // Shareable links: #try=find&level=2&seed=7, #explore&level=3&seed=4, #show, #classroom
  useEffect(() => {
    const p = new URLSearchParams(window.location.hash.slice(1));
    if (p.has("classroom")) applyClassroom(true);
    const timer = setTimeout(() => {
      const lv = Number(p.get("level"));
      const okLevel = lv === 1 || lv === 2 || lv === 3 ? (lv as Level) : null;
      const sd = Number(p.get("seed"));
      const okSeed = p.has("seed") && Number.isInteger(sd) && sd >= 0 ? sd : null;
      const t = p.get("try");
      if (t !== null) {
        setMode("try");
        fresh(isType(t) ? t : "find", okLevel ?? 1, okSeed ?? 7);
      } else if (p.has("show") || p.has("explore")) {
        setMode(p.has("show") ? "show" : "explore");
        if (p.has("show") && p.has("mental")) setShowArea("mental");
        if (okLevel) setExLevel(okLevel);
        if (okSeed !== null) setExSeed(okSeed);
      }
    }, 0);
    return () => clearTimeout(timer);
    // Read once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchMode = (m: Mode) => {
    setMode(m);
    setPlaying(false);
    setScan(m === "show" ? 0 : exQ.rows);
    setMStep(0);
    if (m === "try") fresh(type, level, seed);
  };

  const gradeOf = (answer: Answer): SpeedTag | MentalTag | TaskTag => (tq ? taskMistake(tq, answer) : mq ? mentalMistake(mq, answer) : speedMistake(q, answer));

  const check = () => {
    const answer: Answer = tq && ts ? taskResponse(tq, ts) : type === "mental" ? [...mVals] : type === "count" ? Number(count) : taps.length === 1 && type === "differ" ? taps[0] : [...taps].sort((a, b) => a - b);
    const ms = Date.now() - started;
    setChecked(answer);
    setTook(ms);
    if (setLen && log.length < setLen) setLog([...log, { type, ok: gradeOf(answer) === "right", ms }]);
    void practiceCheck(SPEED_ADAPTER, answer);
  };

  /** Start a timed set (0: single questions again). */
  const startSet = (len: SetLen, mixed = mix) => {
    setSetLen(len);
    setMix(mixed);
    setLog([]);
    fresh(len && mixed ? MIX[0] : type, level);
  };
  const nextInSet = () => fresh(mix ? MIX[(log.length) % MIX.length] : type, level);
  const setOver = setLen > 0 && log.length >= setLen;

  const tag: SpeedTag | MentalTag | TaskTag | null = checked === null ? null : gradeOf(checked);
  const exam = practice.exam;
  const done = checked !== null;
  const reviewMarks = done && !exam;

  const tryMarks = (i: number): CellMark => {
    if (type === "count") return reviewMarks && sameGlyph(q.grid[i], q.target) ? "found" : null;
    const want = type === "find" ? (q.answer as number[]).includes(i) : q.answer === i;
    const tapped = taps.includes(i);
    if (!reviewMarks) return tapped ? "tapped" : null;
    if (tapped) return want ? "right" : "wrong";
    return want ? "missed" : null;
  };

  const tap = (i: number) => {
    if (done) return;
    if (type === "differ") setTaps([i]);
    else if (type === "find") setTaps(taps.includes(i) ? taps.filter((x) => x !== i) : [...taps, i]);
  };

  const mMarks = mq && done && !exam ? itemsRight(mq, mVals) : null;
  const typeIn = (v: string) => {
    if (mSel === null || done) return;
    setMVals(mVals.map((x, i) => (i === mSel ? (v === "" ? null : Number(v)) : x)));
  };
  const nextEmpty = () => {
    for (let k = 1; k <= MENTAL_ITEMS; k++) {
      const i = ((mSel ?? -1) + k) % MENTAL_ITEMS;
      if (mVals[i] === null) return setMSel(i);
    }
    setMSel(((mSel ?? -1) + 1) % MENTAL_ITEMS);
  };

  let board: React.ReactNode;
  if (mode === "try" && tq && ts) {
    board = <TaskBoard q={tq} s={ts} onChange={done ? undefined : setTs} review={reviewMarks} />;
  } else if (mode === "explore" && exT && exTs) {
    board = <TaskBoard q={exT} s={exTs} onChange={reveal ? undefined : setExTs} review={reveal} />;
  } else if (mode === "try" && mq) {
    board = (
      <Board view={mentalView(MENTAL_ITEMS)} imageName="mental" label="حساب‌های ذهنی">
        <MentalCard q={mq} vals={mVals} selected={done ? null : mSel} onSelect={done ? undefined : setMSel} marks={mMarks} />
      </Board>
    );
  } else if (mode === "show" && showArea === "mental") {
    board = (
      <Board view={mentalView(MENTAL_ITEMS)} imageName="mental" label="حساب ذهنی قدم‌به‌قدم">
        <MentalCard q={showMental} vals={emptyCard()} selected={mStep > 0 ? mStep - 1 : null} reveal={mStep} />
      </Board>
    );
  } else if (mode === "try") {
    board = (
      <Board view={viewOf(q)} imageName="speed" label="شبکه شکل‌ها">
        <text x={q.cols - 0.2} y={-0.65} fontSize={0.42} fontWeight={700} textAnchor="start" direction="rtl">
          {type === "differ" ? "همه شبیه این‌اند جز یکی:" : "هدف:"}
        </text>
        <TargetCard g={q.target} x={type === "differ" ? 1 : 2.2} y={-0.75} />
        <GlyphGrid q={q} marks={tryMarks} onTap={type === "count" ? undefined : tap} label="شکل‌ها" />
      </Board>
    );
  } else {
    const shownRows = mode === "show" ? scan : exQ.rows;
    board = (
      <Board view={viewOf(exQ)} imageName="speed" label="شبکه شکل‌ها">
        <text x={exQ.cols - 0.2} y={-0.65} fontSize={0.42} fontWeight={700} textAnchor="start" direction="rtl">
          هدف:
        </text>
        <TargetCard g={exQ.target} x={2.2} y={-0.75} />
        <GlyphGrid
          q={exQ}
          scanRow={mode === "show" && scan > 0 ? scan - 1 : undefined}
          marks={(i) => {
            const isTarget = sameGlyph(exQ.grid[i], exQ.target);
            if (mode === "show") return isTarget && Math.floor(i / exQ.cols) < shownRows ? "found" : null;
            if (exTaps.includes(i)) return reveal ? (isTarget ? "right" : "wrong") : "tapped";
            return reveal && isTarget ? "missed" : null;
          }}
          onTap={mode === "explore" ? (i) => setExTaps(exTaps.includes(i) ? exTaps.filter((x) => x !== i) : [...exTaps, i]) : undefined}
        />
      </Board>
    );
  }

  const exRight = exTaps.filter((i) => sameGlyph(exQ.grid[i], exQ.target)).length;
  const exTotal = (exQ.answer as number[]).length;
  const elapsed = done ? took : Math.max(0, tick - started);
  const setTotal = log.reduce((t, e) => t + e.ms, 0);
  const scanText =
    mode === "show"
      ? scan === 0
        ? "▶ را بزن: ردیف به ردیف، از راست به چپ، هر شکل را با هدف مقایسه می‌کنیم."
        : scan >= exQ.rows
          ? `تمام شد: ${fa(exTotal)} شکل درست مثل هدف. شکل‌های چرخیده یا آینه‌ای علامت نخوردند.`
          : `ردیف ${fa(scan)}: ${fa(exQ.grid.slice((scan - 1) * exQ.cols, scan * exQ.cols).filter((g) => sameGlyph(g, exQ.target)).length)} شکل درست مثل هدف.`
      : "";

  return (
    <main className={styles.layout}>
      <header className={styles.header}>
        <Link href="/" className={styles.back}>
          → همه ابزارها
        </Link>
        <h1>
          <span className={styles.badge}>{fa(21)}</span> سرعت و دقت
        </h1>
        <div className={styles.tabs} role="tablist" aria-label="حالت ابزار">
          <button role="tab" aria-selected={mode === "explore"} onClick={() => switchMode("explore")}>
            کشف: بدون عجله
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
          <TeacherGuideButton guide={SPEED_GUIDE} />
        </div>
      </header>

      <section className={styles.stageWrap} aria-label="صفحه سرعت و دقت">
        {board}
      </section>

      <section className={styles.controls}>
        {mode === "show" && showArea === "mental" ? (
          <>
            <div className={styles.buttons}>
              <button onClick={() => setMStep(Math.max(0, mStep - 1))} disabled={mStep <= 0}>
                قدم قبل
              </button>
              <button onClick={() => setMStep(Math.min(MENTAL_ITEMS, mStep + 1))} disabled={mStep >= MENTAL_ITEMS}>
                قدم بعد
              </button>
            </div>
            <p className={styles.stepText} style={{ margin: 0 }}>
              {mStep === 0
                ? "«قدم بعد» را بزن: هر حساب را با یک میان‌بُر در ذهن حل می‌کنیم."
                : `${fa(mStep)}. ${ltr(itemText(showMental.items[mStep - 1]))}: ${worked(showMental.items[mStep - 1])}`}
            </p>
          </>
        ) : mode === "show" ? (
          <>
            <div className={styles.buttons}>
              <button
                onClick={() => {
                  if (scan >= exQ.rows) setScan(0);
                  setPlaying(!scanning);
                }}
              >
                {scanning ? "⏸ توقف" : scan >= exQ.rows ? "↺ از اول" : "▶ پخش"}
              </button>
              <button onClick={() => setScan(Math.min(exQ.rows, scan + 1))} disabled={scan >= exQ.rows}>
                ردیف بعد
              </button>
            </div>
            <p className={styles.stepText} style={{ margin: 0 }}>
              {scanText}
            </p>
          </>
        ) : (
          <p className={styles.stepText} style={{ margin: 0 }}>
            {mode === "try" ? (
              <>
                {setLen > 0 && `سؤال ${fa(Math.min(setLen, log.length + (done ? 0 : 1)))} از ${fa(setLen)}؛ `}⏱ {seconds(elapsed)} ثانیه
                {setLen > 0 && ` (کل دور: ${seconds(setTotal + (done ? 0 : elapsed))} ثانیه)`} {done ? "" : "؛ عجله نکن، دقت مهم‌تر است"}
              </>
            ) : exT && exTs ? (
              taskProgress(exT, exTs)
            ) : (
              `${fa(exTaps.length)} شکل را علامت زدی.`
            )}
          </p>
        )}
      </section>

      <aside className={styles.side}>
        {mode === "show" && (
          <div className={panel.chips} role="radiogroup" aria-label="چه چیزی نشان داده شود">
            <button role="radio" aria-checked={showArea === "grid"} onClick={() => (setShowArea("grid"), setScan(0), setPlaying(false))}>
              جست‌وجوی شکل
            </button>
            <button role="radio" aria-checked={showArea === "mental"} onClick={() => (setShowArea("mental"), setMStep(0), setPlaying(false))}>
              حساب ذهنی
            </button>
          </div>
        )}
        {mode === "explore" && (
          <label className={styles.note} style={{ display: "flex", flexDirection: "column", gap: 4, fontWeight: 700 }}>
            چه کاری را تمرین کنی؟
            <select
              value={exKind}
              onChange={(e) => {
                setExKind(e.target.value as ExKind);
                setExTaps([]);
                setExTs(null);
                setReveal(false);
              }}
              style={{ minHeight: 48, fontSize: "1rem", fontFamily: "inherit", borderRadius: 10, padding: "0 8px" }}
            >
              <option value="grid">همه شکل‌های مثل هدف را پیدا کن</option>
              {TASK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {SPEED_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
        )}
        {mode !== "try" && (
          <>
            <div className={panel.chips} role="radiogroup" aria-label="سطح">
              {([1, 2, 3] as Level[]).map((l) => (
                <button
                  key={l}
                  role="radio"
                  aria-checked={exLevel === l}
                  onClick={() => {
                    setExLevel(l);
                    setExTaps([]);
                    setExTs(null);
                    setReveal(false);
                    setScan(mode === "show" ? 0 : exQ.rows);
                    setPlaying(false);
                    setMStep(0);
                  }}
                >
                  سطح {fa(l)}
                </button>
              ))}
            </div>
            <p className={styles.note}>
              {mode === "explore" && exT
                ? TASK_LEVEL_NOTE[exT.type][exLevel]
                : mode === "show" && showArea === "mental"
                  ? MENTAL_LEVEL_NOTE[exLevel]
                  : exLevel === 1
                    ? "سطح ۱: شکل‌های متفاوت."
                    : exLevel === 2
                      ? "سطح ۲: همان شکل، چرخیده؛ فقط جهتِ درست حساب است."
                      : "سطح ۳: چرخیده و آینه‌ای (برعکس)؛ آینه‌ای همان شکل نیست."}
            </p>
          </>
        )}

        {mode === "explore" && (
          <>
            {exT ? (
              <>
                <p className={css.todo}>
                  <b>چه کار باید بکنی؟ </b>
                  {taskTodo(exT)}
                </p>
                <p className={css.example}>{TASK_EXAMPLE[exT.type]}</p>
              </>
            ) : (
              <h2>همه شکل‌هایی را که درست مثل هدف‌اند علامت بزن</h2>
            )}
            <p className={styles.note}>اینجا ساعت نیست. وقتی تمام شد «ببینم» را بزن.</p>
            <div className={styles.row}>
              <button className={styles.toggle} aria-pressed={reveal} onClick={() => setReveal(!reveal)}>
                {reveal ? "✓ " : ""}ببینم
              </button>
              <button
                className={styles.toggle}
                onClick={() => {
                  setExSeed(newSeed());
                  setExTaps([]);
                  setExTs(null);
                  setReveal(false);
                }}
              >
                نمونه تازه
              </button>
            </div>
            {reveal && !exT && (
              <p className={`${styles.status} ${exRight === exTotal && exTaps.length === exTotal ? styles.good : styles.info}`}>
                {fa(exRight)} از {fa(exTotal)} را پیدا کردی{exTaps.length > exRight ? `؛ ${fa(exTaps.length - exRight)} علامت (✗) روی شکل چرخیده یا آینه‌ای یا دیگر است` : ""}. علامت «؟» یعنی جا افتاده.
              </p>
            )}
            {reveal && exT && exTs && (
              <p className={`${styles.status} ${taskMistake(exT, taskResponse(exT, exTs)) === "right" ? styles.good : styles.info}`}>
                {taskMistake(exT, taskResponse(exT, exTs)) === "right" ? "✓ همه درست!" : "علامت‌ها را ببین: ✓ درست، ✗ نادرست، «؟» جاافتاده."}
              </p>
            )}
          </>
        )}

        {mode === "show" && showArea === "mental" && (
          <>
            <h2>حساب ذهنی با میان‌بُر</h2>
            <p className={styles.note}>حساب ذهنی سریع از عجله نمی‌آید، از شکستن عدد به قسمت‌های آسان می‌آید: ده‌تایی‌ها و یکی‌ها جدا، رفتن تا ده بعدی، و عددهای گرد مثل صد.</p>
            <p className={styles.note}>در عبارتی که هم جمع دارد هم ضرب، اول ضرب و تقسیم حساب می‌شود.</p>
            <button
              className={styles.toggle}
              onClick={() => {
                setExSeed(newSeed());
                setMStep(0);
              }}
            >
              نمونه تازه
            </button>
          </>
        )}

        {mode === "show" && showArea === "grid" && (
          <>
            <h2>جست‌وجوی منظم</h2>
            <p className={styles.note}>چشم‌ها اگر بی‌نظم بگردند، چند شکل را دو بار می‌بینند و چند تا را هیچ‌وقت. نوار زرد ردیف به ردیف جلو می‌رود و در هر ردیف فقط شکل‌هایی که درست مثل هدف‌اند علامت ✓ می‌خورند.</p>
            <p className={styles.note}>برای مقایسه، به یک جزء کوچک نگاه کن (مثلاً بازوی کوتاه پرچم): در هدف به کدام طرف است؟</p>
            <p className={styles.note}>همین روش برای همه کارهای سرعتی خوب است: جدول حرف‌ها را ردیف به ردیف بگرد، دو عدد بلند را سه‌رقم سه‌رقم مقایسه کن، و دو کد را نویسه به نویسه.</p>
          </>
        )}

        {mode === "try" && (
          <div className={panel.panel}>
            <details className={css.picker} open={pickerOpen} onToggle={(e) => setPickerOpen((e.target as HTMLDetailsElement).open)} data-practice-hide>
              <summary>
                نوع سؤال: {SPEED_TYPE_LABEL[type]}، سطح {fa(level)}
                {setLen > 0 ? `، دور ${fa(setLen)}تایی${mix ? " (قاطی)" : ""}` : ""} <span className={css.change}>عوض کن</span>
              </summary>
              <div className={css.groups} role="radiogroup" aria-label="دسته پرسش">
                {GROUPS.map((g, i) => (
                  <button key={g.label} role="radio" aria-checked={groupOf(type) === i} onClick={() => groupOf(type) !== i && fresh(g.types[0], level)}>
                    {g.label}
                  </button>
                ))}
              </div>
              <div className={css.subtypes} role="radiogroup" aria-label="نوع پرسش">
                {GROUPS[groupOf(type)].types.map((t) => (
                  <button key={t} role="radio" aria-checked={type === t} onClick={() => (setMix(false), fresh(t, level))}>
                    {SPEED_TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
              <div className={panel.chips} role="radiogroup" aria-label="سطح">
                {([1, 2, 3] as Level[]).map((l) => (
                  <button key={l} role="radio" aria-checked={level === l} onClick={() => fresh(type, l)}>
                    سطح {fa(l)}
                  </button>
                ))}
              </div>
              {tq && <p className={css.example}>{TASK_LEVEL_NOTE[tq.type][level]}</p>}
              <p className={css.example} style={{ fontWeight: 700 }}>
                دور زمان‌دار: چند سؤال پشت سر هم، و در آخر کارنامه (درست، نادرست، زمان، دقت).
              </p>
              <div className={css.setChips} role="radiogroup" aria-label="دور زمان‌دار">
                {([0, 5, 10] as SetLen[]).map((n) => (
                  <button key={n} role="radio" aria-checked={setLen === n} onClick={() => startSet(n)}>
                    {n ? `دور ${fa(n)}تایی` : "تک‌سؤال"}
                  </button>
                ))}
              </div>
              {setLen > 0 && (
                <div className={css.setChips} role="radiogroup" aria-label="نوع‌های دور" style={{ gridTemplateColumns: "1fr 1fr" }}>
                  <button role="radio" aria-checked={!mix} onClick={() => startSet(setLen, false)}>
                    فقط همین نوع
                  </button>
                  <button role="radio" aria-checked={mix} onClick={() => startSet(setLen, true)}>
                    نوع‌های قاطی
                  </button>
                </div>
              )}
            </details>

            {setOver && done ? (
              <SetSummary log={log} onAgain={() => startSet(setLen)} />
            ) : (
              <>
                {tq && ts ? (
                  <>
                    <p className={css.todo}>
                      <b>چه کار باید بکنی؟ </b>
                      {taskTodo(tq)}
                    </p>
                    <p className={css.example}>{TASK_EXAMPLE[tq.type]}</p>
                    {!done && <p className={panel.hint}>{taskProgress(tq, ts)}</p>}
                  </>
                ) : (
                  <p className={css.todo}>
                    <b>چه کار باید بکنی؟ </b>
                    {type === "mental"
                      ? "هر حساب را در ذهن انجام بده و جوابش را بنویس: خانه جواب را بزن، بعد عدد را."
                      : type === "find"
                        ? "روی همه شکل‌هایی بزن که درست مثل هدف‌اند (نه چرخیده، نه آینه‌ای)."
                        : type === "count"
                          ? "بشمار چند شکل درست مثل هدف هست (نه چرخیده، نه آینه‌ای) و عددش را بنویس."
                          : "همه شکل‌ها مثل هم‌اند جز یکی. همان یکی را پیدا کن و رویش بزن."}
                  </p>
                )}

                {type === "count" && <NumberPad value={count} onChange={setCount} disabled={done} />}
                {type === "mental" && !done && (
                  <>
                    <NumberPad value={mSel !== null && mVals[mSel] !== null ? String(mVals[mSel]) : ""} onChange={typeIn} disabled={mSel === null} />
                    <p className={panel.hint}>
                      {fa(mVals.filter((v) => v !== null).length)} از {fa(MENTAL_ITEMS)} جواب نوشته شده.{" "}
                      <button className={panel.secondary} style={{ display: "inline-block", width: "auto", padding: "4px 12px" }} onClick={nextEmpty}>
                        خانه بعد
                      </button>
                    </p>
                  </>
                )}
                {type === "find" && !done && <p className={panel.hint}>{fa(taps.length)} شکل علامت زدی. برای برداشتن علامت، دوباره بزن.</p>}

                {!done && (
                  <button className={panel.secondary} disabled={tq && ts ? !taskReady(tq, ts) : type === "mental" ? mVals.includes(null) : type === "count" ? !count : taps.length === 0} onClick={check}>
                    بررسی
                  </button>
                )}

                {done && !exam && tag && tq && <TaskFeedbackLine fb={taskFeedback(tq, tag as TaskTag, seconds(took))} />}
                {done && !exam && tag && mq && <MentalFeedback q={mq} vals={mVals} tag={tag as MentalTag} took={took} />}
                {done && !exam && tag && !mq && !tq && <Feedback q={q} tag={tag as SpeedTag} took={took} answer={checked as number[] | number} />}

                {setLen > 0 && done ? (
                  <button className={panel.next} onClick={nextInSet}>
                    سؤال بعد ({fa(log.length + 1)} از {fa(setLen)})
                  </button>
                ) : (
                  <button className={panel.next} onClick={() => fresh()}>
                    نمونه تازه
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </aside>
    </main>
  );
}

function TaskFeedbackLine({ fb }: { fb: { tone: "good" | "turned" | "bad"; text: string } }) {
  return (
    <p className={`${panel.feedback} ${panel[fb.tone]}`} role="status" aria-live="polite">
      <span className={panel.icon}>{fb.tone === "good" ? "✓" : fb.tone === "turned" ? "↻" : "✗"}</span> {fb.text}
    </p>
  );
}

/** The end of a timed set: right, wrong, time, accuracy, and each question. */
function SetSummary({ log, onAgain }: { log: SetEntry[]; onAgain: () => void }) {
  const right = log.filter((e) => e.ok).length;
  const total = log.reduce((t, e) => t + e.ms, 0);
  const accuracy = Math.round((100 * right) / log.length);
  const advice =
    accuracy < 70
      ? "دقت از سرعت مهم‌تر است: دور بعد آرام‌تر برو و هر مورد را با دقت مقایسه کن."
      : accuracy < 100
        ? "خوب بود! جاهایی را که ✗ خورده ببین؛ بیشترشان شکل یا نویسه‌ی شبیه بوده‌اند."
        : "عالی! همه درست. دور بعد سطح بالاتر را امتحان کن یا سعی کن زمانت کوتاه‌تر شود.";
  return (
    <section className={css.summary} aria-label="کارنامه دور" role="status">
      <h2 style={{ margin: 0 }}>پایان دور: کارنامه</h2>
      <dl className={css.stats}>
        <div>
          <dt>✓ درست</dt>
          <dd>{fa(right)}</dd>
        </div>
        <div>
          <dt>✗ نادرست</dt>
          <dd>{fa(log.length - right)}</dd>
        </div>
        <div>
          <dt>⏱ زمان کل</dt>
          <dd>{seconds(total)} ثانیه</dd>
        </div>
        <div>
          <dt>دقت</dt>
          <dd>{fa(accuracy)}٪</dd>
        </div>
      </dl>
      <p className={css.example}>به‌طور میانگین {seconds(total / log.length)} ثانیه برای هر سؤال.</p>
      <p className={css.example}>{advice}</p>
      <ol className={css.log}>
        {log.map((e, i) => (
          <li key={i}>
            <span data-ok={e.ok ? "true" : "false"}>{e.ok ? "✓" : "✗"}</span>
            <span>
              {fa(i + 1)}. {SPEED_TYPE_LABEL[e.type]}
            </span>
            <span style={{ marginInlineStart: "auto" }}>{seconds(e.ms)} ثانیه</span>
          </li>
        ))}
      </ol>
      <button className={panel.next} onClick={onAgain}>
        دور تازه
      </button>
    </section>
  );
}

function MentalFeedback({ q, vals, tag, took }: { q: ReturnType<typeof makeMentalQuestion>; vals: (number | null)[]; tag: MentalTag; took: number }) {
  const right = itemsRight(q, vals);
  const n = right.filter(Boolean).length;
  const wrong = q.items.map((it, i) => ({ it, v: vals[i] })).filter((_, i) => !right[i]);
  const tone = tag === "right" ? "good" : tag === "other" ? "bad" : "turned";
  const text =
    tag === "right"
      ? `همه درست، در ${seconds(took)} ثانیه!`
      : `${fa(n)} از ${fa(q.items.length)} درست، در ${seconds(took)} ثانیه. ${tag === "other" ? "راه ذهنی هر حساب نادرست زیر آمده." : MENTAL_FEEDBACK[tag]}`;
  return (
    <>
      <p className={`${panel.feedback} ${panel[tone]}`} role="status" aria-live="polite">
        <span className={panel.icon}>{tone === "good" ? "✓" : tone === "turned" ? "↻" : "✗"}</span> {text}
      </p>
      {wrong.length > 0 && (
        <ul className={panel.hint} style={{ paddingInlineStart: 18 }}>
          {wrong.map(({ it, v }, i) => {
            const slip = slipOf(it, v);
            return (
              <li key={i}>
                {ltr(itemText(it))}: {worked(it)}
                {slip ? ` (${MENTAL_FEEDBACK[slip as Exclude<MentalTag, "right" | "other">]})` : ""}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function Feedback({ q, tag, took, answer }: { q: SpeedQuestion; tag: SpeedTag; took: number; answer: Answer }) {
  const time = `در ${seconds(took)} ثانیه`;
  const total = q.type === "find" ? (q.answer as number[]).length : (q.answer as number);
  let text: string;
  let tone: "good" | "turned" | "bad" = "turned";
  switch (tag) {
    case "right":
      tone = "good";
      text = `درست است، ${time}! ${q.type === "differ" ? "شکل متفاوت را پیدا کردی." : `${fa(total)} شکل درست مثل هدف.`}`;
      break;
    case "mirror":
      text = `نزدیک بود! شکل آینه‌ای (برعکس) هم حساب شد؛ بازوی کوتاهش طرف دیگر است. ${q.type === "count" ? `جواب ${fa(total)} است.` : "علامت ✗ روی آن‌هاست."}`;
      break;
    case "rotated":
      text = `نزدیک بود! شکل چرخیده هم حساب شد؛ فقط جهتِ درست قبول است. ${q.type === "count" ? `جواب ${fa(total)} است.` : "علامت ✗ روی آن‌هاست."}`;
      break;
    case "missed":
      text = `خوب بود، ولی ${fa(total - (answer as number[]).length)} تا جا افتاد (علامت «؟»). ردیف به ردیف بگرد.`;
      break;
    case "careless":
      text = "روی شکلی زدی که اصلاً مثل هدف نیست؛ عجله نکن. علامت ✗ روی آن‌هاست.";
      break;
    case "offByOne":
      text = `یکی ${(answer as number) > total ? "زیاد" : "کم"} شمردی؛ جواب ${fa(total)} است. عدد هر ردیف را جدا بنویس و جمع کن.`;
      break;
    default:
      tone = "bad";
      text = q.type === "differ" ? "این شکل همان هدف است. شکل متفاوت با «؟» نشان داده شده." : q.type === "count" ? `جواب ${fa(total)} است. ${countHint(q)}` : "چند شکل اشتباه و چند شکل جاافتاده دارد؛ علامت‌ها را ببین.";
  }
  const icon = tone === "good" ? "✓" : tone === "turned" ? "↻" : "✗";
  return (
    <p className={`${panel.feedback} ${panel[tone]}`} role="status" aria-live="polite">
      <span className={panel.icon}>{icon}</span> {text}
    </p>
  );
}

/** Where the count went wrong, if a look-alike explains it. */
function countHint(q: SpeedQuestion) {
  const kinds = q.grid.map((g) => relation(g, q.target));
  const mirrors = kinds.filter((k) => k === "mirror").length;
  return mirrors ? `${fa(mirrors)} شکل آینه‌ای هم در شبکه هست؛ آن‌ها حساب نمی‌شوند.` : countSlips(q).length > 1 ? "شکل‌های چرخیده حساب نمی‌شوند." : "";
}
