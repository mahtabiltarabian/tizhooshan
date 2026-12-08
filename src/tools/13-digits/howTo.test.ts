import { describe, expect, it } from "vitest";
import { answerKind, makeDigitsQuestion, type DigitsQuestionType, type Level } from "@/generators/digits";
import { isMore } from "@/generators/digits";
import { DIGITS_TYPE_LABEL, digitsPrompt } from "./DigitsTryPanel";
import { EXAMPLE, EXPLORE_TODO, SHOW_HELP, todoFor } from "./howTo";
import { moreRules } from "./MoreText";

const TYPES = Object.keys(DIGITS_TYPE_LABEL) as DigitsQuestionType[];

// Reviewer: «نامفهوم است». Every question on screen says what to do, has a
// short example, and keeps puzzle rules in a list instead of one long sentence.
describe("tool 13 says what to do", () => {
  it("every type, level and kind of answer has a what-to-do sentence and an example, in Persian digits", () => {
    for (const type of TYPES)
      for (const level of [1, 2, 3] as Level[])
        for (const seed of [1, 7, 42, 99, 1313]) {
          const q = makeDigitsQuestion(type, level, seed);
          const todo = todoFor(q, answerKind(q));
          expect(todo.length).toBeGreaterThan(20);
          expect(todo).not.toMatch(/[0-9]/);
          expect(EXAMPLE[type].startsWith("مثال:")).toBe(true);
          expect(EXAMPLE[type]).not.toMatch(/[0-9]/);
          const screen = digitsPrompt(q);
          expect(screen).not.toMatch(/[0-9]/);
          // On screen a puzzle's rules are a list; on paper they stay in the question.
          if (q.type === "crypt" || q.type === "signs") {
            expect(isMore(q) && moreRules(q).length).toBeGreaterThanOrEqual(2);
            expect(screen.length).toBeLessThan(digitsPrompt(q, true).length);
          }
        }
  });

  it("explanation panels are short: a rule and a trick of a few sentences", () => {
    for (const h of Object.values(SHOW_HELP)) {
      expect(h.rule.length).toBeLessThanOrEqual(160);
      expect(h.trick.length).toBeLessThanOrEqual(170);
      for (const t of [h.rule, h.trick, h.more ?? ""]) expect(t).not.toMatch(/[0-9]/);
    }
    for (const t of Object.values(EXPLORE_TODO)) expect(t).not.toMatch(/[0-9]/);
  });
});
