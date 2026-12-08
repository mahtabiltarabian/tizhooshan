import { describe, expect, it } from "vitest";
import { cases, makeCountingQuestion, type CountingQuestionType, type Level } from "@/generators/counting";
import { countingPrompt, countingRules } from "./text";

const TYPES: CountingQuestionType[] = ["tree", "arrange", "choose", "handshake", "grid", "pigeonhole", "probability"];
const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7 + 1);

// Reviewer: «مبهم است». Every question says whether order matters, whether
// things can repeat and whether the people (coins, dice) are told apart.
describe("counting questions state their conditions", () => {
  it.each(TYPES.map((t) => [t]))("%s", (type) => {
    for (const level of [1, 2, 3] as Level[])
      for (const seed of SEEDS) {
        const q = makeCountingQuestion(type, level, seed);
        const rules = countingRules(q);
        expect(rules.length).toBeGreaterThanOrEqual(1);
        const all = rules.join(" ");
        expect(all).not.toMatch(/[0-9]/);
        if (q.type === "arrange") {
          expect(all).toContain("ترتیب مهم است");
          expect(all).toMatch(/تکرار/);
          // Ordered and no repeats: the brute-force count agrees.
          expect(cases(q).filter((c) => c.ok).length).toBe(q.answer);
        }
        if (q.type === "choose") {
          expect(all).toContain("ترتیب مهم نیست");
          expect(all).toMatch(/تکرار|حداکثر یک بار/);
        }
        if (q.type === "handshake") expect(all).toContain("یک بار حساب می‌شود");
        if (q.type === "probability") {
          expect(all).toContain("حالت‌های خوب بر تعداد همه حالت‌ها");
          if (q.variant === "coins2" || q.variant === "coins3" || q.variant === "dice2") expect(all).toContain("فرق دارند");
        }
        if (q.type === "grid") expect(all).toContain("فقط به راست");
        // On paper the conditions are part of the question.
        const paper = countingPrompt(q, true);
        for (const r of rules) expect(paper).toContain(r);
        expect(countingPrompt(q)).not.toMatch(/[0-9]/);
      }
  });
});
