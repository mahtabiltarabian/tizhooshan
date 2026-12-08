import { describe, expect, it } from "vitest";
import { letterAt, makeSequenceQuestion, SEQUENCE_KINDS, type Level } from "@/generators/sequence";
import { fa } from "@/tools/registry";
import { EXTRA_INFO, KIND_INFO, solveSteps } from "./kinds";
import { SEQ_TYPE_LABEL, sequenceHow, type SeqTryType } from "./SequenceTryPanel";

describe("sequence kinds explained", () => {
  it("every try type has its rule, formula and trick", () => {
    for (const t of Object.keys(SEQ_TYPE_LABEL) as SeqTryType[]) {
      const info = t in KIND_INFO ? KIND_INFO[t as keyof typeof KIND_INFO] : EXTRA_INFO[t as keyof typeof EXTRA_INFO];
      expect(info, t).toBeTruthy();
      for (const s of [info.name, info.def, info.formula, info.trick]) expect(s).not.toMatch(/[0-9]/);
    }
  });

  it("solves every kind step by step, ending on the right answer, in Persian digits", () => {
    for (const kind of SEQUENCE_KINDS)
      for (const level of [1, 2, 3] as Level[])
        for (const blank of ["last", "any"] as const)
          for (let seed = 0; seed < 200; seed++) {
            const q = makeSequenceQuestion(kind, level, seed, { blank });
            const steps = solveSteps(q);
            expect(steps.length).toBeGreaterThanOrEqual(3);
            for (const s of steps) {
              expect(s).not.toMatch(/[0-9]/);
              expect(s).not.toMatch(/undefined|NaN/);
            }
            const last = steps[steps.length - 1];
            expect(last).toContain(q.letters ? `«${letterAt(q.answer)}»` : fa(q.answer));
            // The one-line working names the answer too.
            const how = sequenceHow(q);
            expect(how).not.toMatch(/undefined|NaN|[0-9]/);
            if (!q.letters) expect(how).toContain(fa(q.answer));
          }
  }, 60_000);
});
