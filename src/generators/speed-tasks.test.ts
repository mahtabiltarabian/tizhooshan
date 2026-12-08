import { describe, expect, it } from "vitest";
import { sameGlyph } from "./speed";
import { codeDiff, groupDiff, lookAlike, makeTaskQuestion, TASK_TYPES, taskMistake, taskSlips, type Level, type TaskType } from "./speed-tasks";

const LEVELS: Level[] = [1, 2, 3];
const SEEDS = Array.from({ length: 2_000 }, (_, i) => i);

const sameGroup = (a: { shape: number; rot: number; flip: boolean }[], b: typeof a) => a.length === b.length && a.every((g, i) => sameGlyph(g, b[i]));

describe("speed tasks generator", () => {
  it("same seed, same question", () => {
    for (const type of TASK_TYPES) for (const level of LEVELS) expect(makeTaskQuestion(type, level, 42)).toEqual(makeTaskQuestion(type, level, 42));
  });

  it("every question has exactly one right answer (2,000 seeds a level)", () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        // pairs: the right rows are exactly the identical ones, and there are some of each.
        const p = makeTaskQuestion("pairs", level, seed);
        if (p.type !== "pairs") throw new Error();
        const same = p.rows.flatMap(([a, b], i) => (a.join("") === b.join("") ? [i] : []));
        expect(p.answer).toEqual(same);
        expect(same.length).toBeGreaterThanOrEqual(2);
        expect(p.rows.length - same.length).toBeGreaterThanOrEqual(2);
        p.rows.forEach(([a, b], i) => expect(codeDiff(a, b)).toBe(p.diffs[i]));

        // match: every right group has exactly one exact copy on the left; right groups all differ.
        const m = makeTaskQuestion("match", level, seed);
        if (m.type !== "match") throw new Error();
        m.right.forEach((g, r) => {
          const copies = m.left.flatMap((h, l) => (sameGroup(g, h) ? [l] : []));
          expect(copies).toEqual([m.answer[r]]);
        });
        expect(new Set(m.answer).size).toBe(m.right.length);
        expect(m.left.length).toBe(m.right.length + (level - 1));

        // letters: the answer is every cell holding the target.
        const t = makeTaskQuestion("letters", level, seed);
        if (t.type !== "letters") throw new Error();
        expect(t.answer).toEqual(t.cells.flatMap((c, i) => (c === t.target ? [i] : [])));
        expect(t.cells).toHaveLength(t.cols * t.rows);
        expect(t.answer.length).toBeGreaterThanOrEqual(5);
        if (level > 1) expect(t.cells.filter((c) => lookAlike(t.target, c)).length).toBeGreaterThanOrEqual(level === 2 ? 8 : 18);

        // strings: the answer is every place the numbers differ, and the count fits the level.
        const s = makeTaskQuestion("strings", level, seed);
        if (s.type !== "strings") throw new Error();
        expect(s.answer).toEqual(s.top.flatMap((d, i) => (d === s.bottom[i] ? [] : [i])));
        expect(s.answer).toHaveLength(level);
        expect(s.top[0]).not.toBe(0);

        // code: four different choices, exactly one of them the code of the row.
        const c = makeTaskQuestion("code", level, seed);
        if (c.type !== "code") throw new Error();
        const real = c.row.map((g) => String(c.key.find((k) => sameGlyph(k.g, g))!.d)).join("");
        expect(c.answer).toBe(real);
        expect(new Set(c.options).size).toBe(4);
        expect(c.options.filter((o) => o === real)).toHaveLength(1);
        expect(new Set(c.key.map((k) => k.d)).size).toBe(c.key.length);
      }
  }, 240_000);

  it("higher levels hide more look-alikes", () => {
    for (const seed of SEEDS.slice(0, 300)) {
      const m3 = makeTaskQuestion("match", 3, seed);
      if (m3.type !== "match") throw new Error();
      expect(m3.diffs.filter((d) => d !== "same").length).toBe(2);
      m3.left.forEach((g, l) => {
        if (m3.diffs[l] === "same") return;
        expect(m3.right.some((r) => groupDiff(r, g) === m3.diffs[l])).toBe(true);
      });
      const p3 = makeTaskQuestion("pairs", 3, seed);
      if (p3.type !== "pairs") throw new Error();
      for (const d of p3.diffs) expect(["same", "lookalike", "swap"]).toContain(d);
      const s3 = makeTaskQuestion("strings", 3, seed);
      if (s3.type !== "strings") throw new Error();
      const twins: Record<number, number> = { 2: 3, 3: 2, 7: 8, 8: 7, 6: 9, 9: 6 };
      for (const i of s3.answer) expect(twins[s3.top[i]]).toBe(s3.bottom[i]);
    }
  });

  it.each(TASK_TYPES.map((t) => [t]))("%s: grades the answer and every named slip", (type: TaskType) => {
    for (const level of LEVELS)
      for (const seed of SEEDS.slice(0, 400)) {
        const q = makeTaskQuestion(type, level, seed);
        expect(taskMistake(q, q.answer)).toBe("right");
        for (const [tag, v] of taskSlips(q)) expect(taskMistake(q, v)).toBe(tag);
        expect(taskMistake(q, "x")).toBe("other");
      }
  });

  it("taps in any order are the same answer", () => {
    for (const seed of SEEDS.slice(0, 100)) {
      const q = makeTaskQuestion("letters", 2, seed);
      expect(taskMistake(q, [...(q.answer as number[])].reverse())).toBe("right");
    }
  });
});
