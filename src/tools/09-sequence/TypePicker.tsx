"use client";

// The try-it type list as a drop-down, with the chosen kind explained first:
// what it is, its formula, a trick, and a few worked examples, before the
// practice question.

import { useState } from "react";
import { makeSequenceQuestion, type Level } from "@/generators/sequence";
import { fa } from "@/tools/registry";
import { infoOf, solveSteps } from "./kinds";
import type { SeqTryType } from "./SequenceTryPanel";
import { SEQ_TYPE_LABEL } from "./SequenceTryPanel";
import { termFa } from "./Train";
import css from "./Sequence.module.css";

/** Seeds of the worked examples: fixed, so the explanation does not jump about. */
const EXAMPLE_SEEDS = [3, 11, 27];

export function TypePicker({ type, level, onType }: { type: SeqTryType; level: Level; onType: (t: SeqTryType) => void }) {
  // Opens for a newly chosen kind; the pupil can fold it away to practise.
  const [open, setOpen] = useState(true);
  const info = infoOf(type);
  const examples =
    type === "cycle" || type === "nth" || type === "mixed" || type === "all"
      ? []
      : EXAMPLE_SEEDS.map((seed, k) => makeSequenceQuestion(type, Math.min(3, k + 1) as Level, seed, { blank: "last" }));
  const [worked, setWorked] = useState<number | null>(null);

  return (
    <div data-practice-hide>
      <label className={css.pickLabel}>
        نوع الگو
        <select
          className={css.pick}
          value={type}
          onChange={(e) => {
            onType(e.target.value as SeqTryType);
            setOpen(true);
            setWorked(null);
          }}
        >
          {(Object.keys(SEQ_TYPE_LABEL) as SeqTryType[]).map((t) => (
            <option key={t} value={t}>
              {SEQ_TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </label>

      <details className={css.intro} open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>{open ? "▾" : "◂"} این الگو چیست؟ (قانون، فرمول و نمونه)</summary>
        <p>
          <b>۱. قانون:</b> {info.def}
        </p>
        <p>
          <b>۲. فرمول:</b> <span className={css.formula}>{info.formula}</span>
        </p>
        <p>
          <b>ترفند:</b> {info.trick}
        </p>
        {examples.length > 0 ? (
          <>
            <p>
              <b>۳. نمونه‌ها</b> (روی هر کدام بزن تا حلش را ببینی):
            </p>
            <ul className={css.examples}>
              {examples.map((q, k) => (
                <li key={k}>
                  <button aria-expanded={worked === k} onClick={() => setWorked(worked === k ? null : k)}>
                    {worked === k ? "▾ " : "◂ "}
                    {q.terms.map((v, j) => (j === q.blank ? "؟" : termFa(v, q.letters))).join("، ")}
                  </button>
                  {worked === k && (
                    <ol className={css.steps}>
                      {solveSteps(q).map((s, j) => (
                        <li key={j}>{s}</li>
                      ))}
                    </ol>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>
            <b>نمونه:</b> {info.sample}
          </p>
        )}
        <p className={css.introNext}>۴. حالا خودت تمرین کن: پرسش سطح {fa(level)} پایین همین‌جاست ↓</p>
      </details>
    </div>
  );
}
