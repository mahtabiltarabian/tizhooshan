"use client";

// Boards of the newer speed tasks (generators/speed-tasks.ts), drawn in
// HTML so every tap target is a real button of at least 48 px. Marks pair a
// symbol with a colour: ● chosen, ✓ right, ✗ wrong, ؟ missed.

import { FLAG, type Glyph } from "@/generators/speed";
import type { TaskQuestion } from "@/generators/speed-tasks";
import { fa } from "@/tools/registry";
import { GlyphShape } from "./Pictures";
import { LEFT_NAMES } from "./taskText";
import css from "./speed.module.css";

/** What the child has done so far on a task board. */
export interface TaskState {
  /** Tapped rows (pairs) or cells (letters, strings). */
  taps: number[];
  /** match: the left group linked to each right group, or -1. */
  links: number[];
  /** match: the right group waiting for its pair. */
  sel: number | null;
  /** code: the chosen option. */
  choice: string;
}

export const emptyTask = (q: TaskQuestion): TaskState => ({ taps: [], links: q.type === "match" ? q.right.map(() => -1) : [], sel: q.type === "match" ? 0 : null, choice: "" });

/** The answer to send for grading. */
export function taskResponse(q: TaskQuestion, s: TaskState): unknown {
  if (q.type === "match") return [...s.links];
  if (q.type === "code") return s.choice;
  return [...s.taps].sort((a, b) => a - b);
}

/** Has the child done enough to press «بررسی»? */
export function taskReady(q: TaskQuestion, s: TaskState) {
  if (q.type === "match") return s.links.every((l) => l >= 0);
  if (q.type === "code") return !!s.choice;
  return s.taps.length > 0;
}

/** A short line about progress, under the question. */
export function taskProgress(q: TaskQuestion, s: TaskState): string {
  switch (q.type) {
    case "match":
      return `${fa(s.links.filter((l) => l >= 0).length)} از ${fa(q.right.length)} گروه جفت شده.`;
    case "letters":
      return `${fa(s.taps.length)} از ${fa(q.answer.length)} علامت زدی. برای برداشتن علامت، دوباره بزن.`;
    case "code":
      return s.choice ? "یک گزینه انتخاب شده؛ اگر مطمئنی «بررسی» را بزن." : "یکی از چهار گزینه را انتخاب کن.";
    default:
      return `${fa(s.taps.length)} ${q.type === "pairs" ? "ردیف" : "رقم"} علامت زدی. برای برداشتن علامت، دوباره بزن.`;
  }
}

type Mark = "tapped" | "right" | "wrong" | "missed" | null;
const SYMBOL: Record<Exclude<Mark, null>, string> = { tapped: "●", right: "✓", wrong: "✗", missed: "؟" };
const NAME: Record<Exclude<Mark, null>, string> = { tapped: "علامت زده", right: "درست", wrong: "نادرست", missed: "جاافتاده" };

/** A tap's mark: while answering only «tapped»; after, right / wrong / missed. */
function markOf(tapped: boolean, want: boolean, review: boolean): Mark {
  if (!review) return tapped ? "tapped" : null;
  if (tapped) return want ? "right" : "wrong";
  return want ? "missed" : null;
}

function Badge({ m }: { m: Mark }) {
  if (!m) return null;
  return (
    <span className={css.badge} data-mark={m} aria-label={NAME[m]}>
      {SYMBOL[m]}
    </span>
  );
}

/** One shape as a small picture. */
export function GlyphIcon({ g, size = 30 }: { g: Glyph; size?: number }) {
  return (
    <svg viewBox="-0.45 -0.45 0.9 0.9" width={size} height={size} aria-hidden="true" className={css.glyph}>
      <GlyphShape g={g} />
    </svg>
  );
}

const glyphWord = (g: Glyph) => (g.shape === FLAG ? "پرچم" : ["دایره", "مربع", "مثلث", "ستاره", "به‌علاوه", "لوزی", "حلقه"][g.shape]);

interface Props {
  q: TaskQuestion;
  s: TaskState;
  /** Undefined once the answer is in. */
  onChange?: (s: TaskState) => void;
  /** Show right / wrong / missed. */
  review: boolean;
}

export function TaskBoard(p: Props) {
  return (
    <div className={css.taskStage} dir="rtl">
      {p.q.type === "pairs" && <PairsBoard {...p} />}
      {p.q.type === "match" && <MatchBoard {...p} />}
      {p.q.type === "letters" && <LettersBoard {...p} />}
      {p.q.type === "strings" && <StringsBoard {...p} />}
      {p.q.type === "code" && <CodeBoard {...p} />}
    </div>
  );
}

const toggle = (xs: number[], i: number) => (xs.includes(i) ? xs.filter((x) => x !== i) : [...xs, i]);

function PairsBoard({ q, s, onChange, review }: Props) {
  if (q.type !== "pairs") return null;
  return (
    <ol className={css.pairs} aria-label="ردیف‌های دو کدی">
      {q.rows.map(([a, b], i) => {
        const want = q.answer.includes(i);
        const m = markOf(s.taps.includes(i), want, review);
        return (
          <li key={i}>
            <button className={css.pairRow} data-mark={m ?? undefined} aria-pressed={s.taps.includes(i)} disabled={!onChange} onClick={() => onChange?.({ ...s, taps: toggle(s.taps, i) })}>
              <span className={css.rowNum}>{fa(i + 1)}</span>
              <span className={css.code}>
                {a.map((c, j) => (
                  <span key={j}>{c}</span>
                ))}
              </span>
              <span className={css.vs} aria-hidden="true">
                |
              </span>
              <span className={css.code}>
                {b.map((c, j) => (
                  <span key={j} data-diff={review && c !== a[j] ? "true" : undefined}>
                    {c}
                  </span>
                ))}
              </span>
              <Badge m={m} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function Group({ g }: { g: Glyph[] }) {
  return (
    <span className={css.group} aria-label={g.map(glyphWord).join("، ")}>
      {g.map((x, i) => (
        <GlyphIcon key={i} g={x} />
      ))}
    </span>
  );
}

function MatchBoard({ q, s, onChange, review }: Props) {
  if (q.type !== "match") return null;
  const linkedTo = (l: number) => s.links.indexOf(l);
  const pickLeft = (l: number) => {
    if (!onChange || s.sel === null) return;
    // A left group belongs to one right group at a time.
    const links = s.links.map((x) => (x === l ? -1 : x));
    links[s.sel] = l;
    const next = links.findIndex((x, r) => x < 0 && r !== s.sel);
    onChange({ ...s, links, sel: next >= 0 ? next : null });
  };
  return (
    <div className={css.match}>
      <div className={css.column} role="group" aria-label="ستون راست">
        <p className={css.colHead}>ستون راست</p>
        {q.right.map((g, r) => {
          const l = s.links[r];
          const m: Mark = review ? (l === q.answer[r] ? "right" : "wrong") : null;
          return (
            <button key={r} className={css.groupBtn} aria-pressed={s.sel === r} data-mark={m ?? undefined} disabled={!onChange} onClick={() => onChange?.({ ...s, sel: r })}>
              <span className={css.rowNum}>{fa(r + 1)}</span>
              <Group g={g} />
              <span className={css.link}>{l >= 0 ? `با ${LEFT_NAMES[l]}` : "…"}</span>
              <Badge m={m} />
              {review && l !== q.answer[r] && <span className={css.fix}>درست: {LEFT_NAMES[q.answer[r]]}</span>}
            </button>
          );
        })}
      </div>
      <div className={css.column} role="group" aria-label="ستون چپ">
        <p className={css.colHead}>ستون چپ</p>
        {q.left.map((g, l) => {
          const r = linkedTo(l);
          const decoy = q.copyOf[l] < 0;
          return (
            <button key={l} className={css.groupBtn} data-linked={r >= 0 ? "true" : undefined} data-decoy={review && decoy ? "true" : undefined} disabled={!onChange || s.sel === null} onClick={() => pickLeft(l)}>
              <span className={css.rowNum}>{LEFT_NAMES[l]}</span>
              <Group g={g} />
              <span className={css.link}>{r >= 0 ? `با ${fa(r + 1)}` : ""}</span>
              {review && decoy && <span className={css.fix}>گول‌زن</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LettersBoard({ q, s, onChange, review }: Props) {
  if (q.type !== "letters") return null;
  return (
    <div className={css.letters} style={{ gridTemplateColumns: `repeat(${q.cols}, minmax(48px, 1fr))` }} role="group" aria-label="جدول">
      {q.cells.map((c, i) => {
        const m = markOf(s.taps.includes(i), c === q.target, review);
        return (
          <button key={i} className={css.cell} data-mark={m ?? undefined} aria-pressed={s.taps.includes(i)} disabled={!onChange} onClick={() => onChange?.({ ...s, taps: toggle(s.taps, i) })}>
            {c}
            <Badge m={m} />
          </button>
        );
      })}
    </div>
  );
}

function StringsBoard({ q, s, onChange, review }: Props) {
  if (q.type !== "strings") return null;
  const groups = Array.from({ length: Math.ceil(q.top.length / 3) }, (_, g) => [g * 3, g * 3 + 1, g * 3 + 2].filter((i) => i < q.top.length));
  return (
    <div className={css.strings} dir="ltr" role="group" aria-label="دو عدد">
      {groups.map((ix, g) => (
        <div key={g} className={css.strGroup}>
          <div className={css.strRow}>
            {ix.map((i) => (
              <span key={i} className={css.digit}>
                {fa(q.top[i])}
              </span>
            ))}
          </div>
          <div className={css.strRow}>
            {ix.map((i) => {
              const m = markOf(s.taps.includes(i), q.answer.includes(i), review);
              return (
                <button key={i} className={css.digit} data-mark={m ?? undefined} aria-pressed={s.taps.includes(i)} aria-label={`رقم ${fa(i + 1)} از چپ: ${fa(q.bottom[i])}`} disabled={!onChange} onClick={() => onChange?.({ ...s, taps: toggle(s.taps, i) })}>
                  {fa(q.bottom[i])}
                  <Badge m={m} />
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function CodeBoard({ q, s, onChange, review }: Props) {
  if (q.type !== "code") return null;
  return (
    <div className={css.codeWrap}>
      <p className={css.colHead}>جدول رمز</p>
      <div className={css.key} role="table" aria-label="جدول رمز">
        {q.key.map((k, i) => (
          <div key={i} className={css.keyCell} role="row">
            <GlyphIcon g={k.g} size={34} />
            <span className={css.keyDigit}>{fa(k.d)}</span>
          </div>
        ))}
      </div>
      <p className={css.colHead}>این ردیف را به رمز برگردان (از راست به چپ):</p>
      <div className={css.codeRow} aria-label={q.row.map(glyphWord).join("، ")}>
        {q.row.map((g, i) => (
          <span key={i} className={css.codeSlot}>
            <GlyphIcon g={g} size={40} />
          </span>
        ))}
      </div>
      <div className={css.options} role="radiogroup" aria-label="گزینه‌ها">
        {q.options.map((o, i) => {
          const chosen = s.choice === o;
          const m: Mark = review ? (o === q.answer ? (chosen ? "right" : "missed") : chosen ? "wrong" : null) : chosen ? "tapped" : null;
          return (
            <button key={o} role="radio" aria-checked={chosen} className={css.option} data-mark={m ?? undefined} disabled={!onChange} onClick={() => onChange?.({ ...s, choice: o })}>
              <span className={css.rowNum}>{["الف", "ب", "پ", "ت"][i]}</span>
              <span className={css.codeRow}>
                {o.split("").map((d, j) => (
                  <span key={j} className={css.codeSlot}>
                    {fa(d)}
                  </span>
                ))}
              </span>
              <Badge m={m} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
