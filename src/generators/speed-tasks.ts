// Tool 21, more speed-and-accuracy tasks (beside speed.ts and mental.ts):
//  - pairs:   rows of two short codes; tap every row whose two codes are identical.
//  - match:   two columns of shape groups; link each group on the right to its exact copy on the left.
//  - letters: a table of letters (or digits); the question says how many copies of the target hide in it; find them all.
//  - strings: two long numbers, one above the other; tap every digit of the lower one that differs.
//  - code:    a key turns shapes into digits; pick the code of a row of shapes from four choices.
// The look-alikes are the point: letters that differ by a dot (ب پ ت ث),
// digits that look alike (۲ ۳، ۷ ۸), two neighbours swapped, a flag turned.
// Higher levels have more items and more look-alikes. Every question has
// exactly one right answer (see speed-tasks.test.ts).

import type { Glyph } from "./speed";
import { FLAG, sameGlyph } from "./speed";
import { mulberry32, pick, randInt, shuffle, type Rng } from "./random";

export type Level = 1 | 2 | 3;
export type TaskType = "pairs" | "match" | "letters" | "strings" | "code";
export const TASK_TYPES: readonly TaskType[] = ["pairs", "match", "letters", "strings", "code"];
export const isTaskType = (t: string): t is TaskType => (TASK_TYPES as readonly string[]).includes(t);

/** How a near copy differs from the real one. */
export type Diff = "same" | "lookalike" | "swap" | "other";

// ── Characters ──

/** Families of letters and digits that are easy to mix up. */
export const LOOK_FAMILIES: readonly string[][] = [
  ["ب", "پ", "ت", "ث", "ن"],
  ["ج", "چ", "ح", "خ"],
  ["د", "ذ"],
  ["ر", "ز", "ژ"],
  ["س", "ش"],
  ["ص", "ض"],
  ["ع", "غ"],
  ["ف", "ق"],
  ["ک", "گ"],
  ["۲", "۳"],
  ["۷", "۸"],
  ["۶", "۹"],
];
/** Letters with no look-alike in the families above. */
const PLAIN_LETTERS = ["م", "ل", "ه", "و", "ی", "ط", "ا"];
const DIGITS = ["۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
const LETTERS = [...LOOK_FAMILIES.slice(0, 9).flat(), ...PLAIN_LETTERS];

/** The family of a character, or null. */
const familyOf = (ch: string) => LOOK_FAMILIES.find((f) => f.includes(ch)) ?? null;
export const lookAlike = (a: string, b: string) => a !== b && !!familyOf(a)?.includes(b);

const between = (rng: Rng, lo: number, hi: number) => lo + randInt(rng, hi - lo + 1);

/** How code b differs from code a: same, one look-alike swap, two neighbours swapped, or other. */
export function codeDiff(a: readonly string[], b: readonly string[]): Diff {
  if (a.length !== b.length) return "other";
  const at = a.flatMap((x, i) => (x === b[i] ? [] : [i]));
  if (!at.length) return "same";
  if (at.length === 1) return lookAlike(a[at[0]], b[at[0]]) ? "lookalike" : "other";
  if (at.length === 2 && at[1] === at[0] + 1 && a[at[0]] === b[at[1]] && a[at[1]] === b[at[0]]) return "swap";
  return "other";
}

// ── pairs ──

export interface PairsQuestion {
  type: "pairs";
  level: Level;
  seed: number;
  /** Each row: [right code, left code], one character per cell. */
  rows: [string[], string[]][];
  /** How each left code differs from its right code. */
  diffs: Diff[];
  /** Rows (0-based, top first) whose two codes are identical. */
  answer: number[];
}

const PAIRS: Record<Level, { rows: number; len: number; same: [number, number]; chars: string[] }> = {
  1: { rows: 6, len: 4, same: [2, 4], chars: DIGITS },
  2: { rows: 8, len: 5, same: [3, 5], chars: [...DIGITS, ...LETTERS] },
  3: { rows: 10, len: 6, same: [3, 6], chars: LOOK_FAMILIES.flat() },
};

/** A near copy of a code: one character swapped for a look-alike (or any other), or two neighbours swapped. */
function nearCopy(rng: Rng, code: string[], level: Level, chars: string[]): { copy: string[]; diff: Diff } {
  for (;;) {
    const copy = [...code];
    const kind = level === 1 ? "other" : rng() < 0.6 ? "lookalike" : "swap";
    if (kind === "swap") {
      const i = randInt(rng, code.length - 1);
      if (code[i] === code[i + 1]) continue;
      [copy[i], copy[i + 1]] = [copy[i + 1], copy[i]];
    } else {
      const i = randInt(rng, code.length);
      const fam = familyOf(code[i]);
      if (kind === "lookalike") {
        if (!fam) continue;
        copy[i] = pick(rng, fam.filter((c) => c !== code[i]));
      } else copy[i] = pick(rng, chars.filter((c) => c !== code[i] && !lookAlike(c, code[i])));
    }
    const diff = codeDiff(code, copy);
    if (diff !== "same") return { copy, diff };
  }
}

function makePairs(rng: Rng, level: Level, seed: number): PairsQuestion {
  const { rows: n, len, same, chars } = PAIRS[level];
  const k = between(rng, same[0], same[1]);
  const sameRows = new Set(shuffle(rng, Array.from({ length: n }, (_, i) => i)).slice(0, k));
  const rows: [string[], string[]][] = [];
  const diffs: Diff[] = [];
  for (let i = 0; i < n; i++) {
    // At level 3 every code has look-alikes to trip over; below, any characters.
    const code = Array.from({ length: len }, () => pick(rng, chars));
    if (sameRows.has(i)) {
      rows.push([code, [...code]]);
      diffs.push("same");
    } else {
      const { copy, diff } = nearCopy(rng, code, level, chars);
      rows.push([code, copy]);
      diffs.push(diff);
    }
  }
  return { type: "pairs", level, seed, rows, diffs, answer: [...sameRows].sort((a, b) => a - b) };
}

// ── match ──

export interface MatchQuestion {
  type: "match";
  level: Level;
  seed: number;
  /** Shape groups on the right, numbered ۱، ۲، … from the top. */
  right: Glyph[][];
  /** Shape groups on the left: one exact copy of each right group, plus near copies. */
  left: Glyph[][];
  /** For each left group: the right group it copies exactly, or -1 for a near copy. */
  copyOf: number[];
  /** For each left group: how it differs from the right group it was made from. */
  diffs: Diff[];
  /** For each right group, the index of its exact copy on the left. */
  answer: number[];
}

const MATCH: Record<Level, { n: number; len: number; decoys: number }> = {
  1: { n: 4, len: 3, decoys: 0 },
  2: { n: 5, len: 3, decoys: 1 },
  3: { n: 6, len: 4, decoys: 2 },
};

const simple = (shape: number): Glyph => ({ shape, rot: 0, flip: false });
const sameGroup = (a: Glyph[], b: Glyph[]) => a.length === b.length && a.every((g, i) => sameGlyph(g, b[i]));

/** Shapes for groups: the seven simple ones, and at level 3 also the flag in four turns. */
function groupShapes(level: Level): Glyph[] {
  const out = Array.from({ length: 7 }, (_, i) => simple(i));
  if (level === 3) for (let rot = 0; rot < 4; rot++) out.push({ shape: FLAG, rot, flip: false });
  return out;
}

/** How group b differs from group a. */
export function groupDiff(a: Glyph[], b: Glyph[]): Diff {
  if (a.length !== b.length) return "other";
  const at = a.flatMap((g, i) => (sameGlyph(g, b[i]) ? [] : [i]));
  if (!at.length) return "same";
  if (at.length === 1) return a[at[0]].shape === b[at[0]].shape ? "lookalike" : "other";
  if (at.length === 2 && at[1] === at[0] + 1 && sameGlyph(a[at[0]], b[at[1]]) && sameGlyph(a[at[1]], b[at[0]])) return "swap";
  return "other";
}

function makeMatch(rng: Rng, level: Level, seed: number): MatchQuestion {
  const { n, len, decoys } = MATCH[level];
  const shapes = groupShapes(level);
  for (;;) {
    const right: Glyph[][] = [];
    while (right.length < n) {
      const g = Array.from({ length: len }, () => pick(rng, shapes));
      // No shape twice in a group: a swap then always shows.
      if (new Set(g.map((x) => `${x.shape}.${x.rot}`)).size < len) continue;
      if (level === 3 && !g.some((x) => x.shape === FLAG)) continue;
      if (!right.some((r) => sameGroup(r, g))) right.push(g);
    }
    const near: Glyph[][] = [];
    const nearDiff: Diff[] = [];
    for (let d = 0; d < decoys; d++) {
      const from = right[randInt(rng, n)];
      const copy = from.map((x) => ({ ...x }));
      const flagAt = copy.findIndex((x) => x.shape === FLAG);
      if (level === 3 && d === 0 && flagAt >= 0) copy[flagAt] = { ...copy[flagAt], rot: (copy[flagAt].rot + 1 + randInt(rng, 3)) % 4 };
      else {
        const i = randInt(rng, len - 1);
        [copy[i], copy[i + 1]] = [copy[i + 1], copy[i]];
      }
      near.push(copy);
      nearDiff.push(groupDiff(from, copy));
    }
    // A near copy must not be any right group, nor another near copy.
    if (near.some((g, i) => right.some((r) => sameGroup(r, g)) || near.some((h, j) => j < i && sameGroup(h, g)))) continue;
    const order = shuffle(rng, Array.from({ length: n + decoys }, (_, i) => i));
    const left = order.map((i) => (i < n ? right[i] : near[i - n]));
    const copyOf = order.map((i) => (i < n ? i : -1));
    const diffs = order.map((i) => (i < n ? "same" : nearDiff[i - n]));
    const answer = right.map((_, r) => copyOf.indexOf(r));
    return { type: "match", level, seed, right, left, copyOf, diffs, answer };
  }
}

// ── letters ──

export interface LettersQuestion {
  type: "letters";
  level: Level;
  seed: number;
  cols: number;
  rows: number;
  /** Cells run right to left, top to bottom. */
  cells: string[];
  target: string;
  /** Cells that hold the target. */
  answer: number[];
}

const LETTER_GRID: Record<Level, { cols: number; rows: number; k: [number, number]; look: number }> = {
  1: { cols: 5, rows: 6, k: [5, 7], look: 0 },
  2: { cols: 6, rows: 7, k: [6, 9], look: 8 },
  3: { cols: 7, rows: 8, k: [7, 10], look: 18 },
};

function makeLetters(rng: Rng, level: Level, seed: number): LettersQuestion {
  const { cols, rows, k: kk, look } = LETTER_GRID[level];
  const n = cols * rows;
  const k = between(rng, kk[0], kk[1]);
  let target: string;
  let others: string[];
  let near: string[];
  if (level === 1) {
    // Digits, none of them a look-alike of the target.
    target = pick(rng, ["۱", "۴", "۵"]);
    others = DIGITS.filter((d) => d !== target);
    near = [];
  } else {
    const fams = LOOK_FAMILIES.slice(0, 9).filter((f) => f.length >= (level === 3 ? 3 : 2));
    const fam = pick(rng, fams);
    target = pick(rng, fam);
    near = fam.filter((c) => c !== target);
    others = [...PLAIN_LETTERS, ...LOOK_FAMILIES.slice(0, 9).filter((f) => f !== fam).flat()];
  }
  const fill = [...Array<string>(k).fill(target)];
  for (let i = 0; i < look; i++) fill.push(near[i % near.length]);
  while (fill.length < n) fill.push(pick(rng, others));
  const cells = shuffle(rng, fill);
  const answer = cells.flatMap((c, i) => (c === target ? [i] : []));
  return { type: "letters", level, seed, cols, rows, cells, target, answer };
}

// ── strings ──

export interface StringsQuestion {
  type: "strings";
  level: Level;
  seed: number;
  /** Digits 0 … 9, left to right as written. */
  top: number[];
  bottom: number[];
  /** Positions (from the left, 0-based) where the lower number differs. */
  answer: number[];
}

const STRINGS: Record<Level, { len: number; diffs: number }> = {
  1: { len: 9, diffs: 1 },
  2: { len: 12, diffs: 2 },
  3: { len: 15, diffs: 3 },
};

/** Digits that look alike in Persian: ۲ ۳، ۷ ۸، ۶ ۹. */
const DIGIT_TWIN: Record<number, number> = { 2: 3, 3: 2, 7: 8, 8: 7, 6: 9, 9: 6 };

function makeStrings(rng: Rng, level: Level, seed: number): StringsQuestion {
  const { len, diffs } = STRINGS[level];
  for (;;) {
    // No leading zero, and plenty of look-alike digits to change.
    const top = Array.from({ length: len }, (_, i) => (i === 0 ? 1 + randInt(rng, 9) : randInt(rng, 10)));
    const twins = top.flatMap((d, i) => (d in DIGIT_TWIN && i > 0 ? [i] : []));
    if (level > 1 && twins.length < diffs) continue;
    // Above level 1, every change but maybe one is to a look-alike digit.
    const at = level === 1 ? shuffle(rng, Array.from({ length: len - 1 }, (_, i) => i + 1)).slice(0, diffs) : shuffle(rng, twins).slice(0, diffs);
    const bottom = [...top];
    at.forEach((i, j) => {
      if (level > 1 && (level === 3 || j === 0)) bottom[i] = DIGIT_TWIN[top[i]];
      else bottom[i] = pick(rng, Array.from({ length: 10 }, (_, d) => d).filter((d) => d !== top[i]));
    });
    return { type: "strings", level, seed, top, bottom, answer: [...at].sort((a, b) => a - b) };
  }
}

// ── code ──

export interface CodeQuestion {
  type: "code";
  level: Level;
  seed: number;
  /** The key: each shape and its digit. */
  key: { g: Glyph; d: number }[];
  /** The row of shapes to turn into digits, right to left. */
  row: Glyph[];
  /** Four codes to choose from, each a string of digits written in the order of the row. */
  options: string[];
  /** How each option was made. */
  kinds: Diff[];
  answer: string;
}

const CODE: Record<Level, { key: number; row: number }> = {
  1: { key: 5, row: 4 },
  2: { key: 7, row: 5 },
  3: { key: 9, row: 6 },
};

/** Simple shapes that look alike: circle and ring, square and diamond, star and plus. */
const SHAPE_TWIN: Record<number, number> = { 0: 6, 6: 0, 1: 5, 5: 1, 3: 4, 4: 3 };

function makeCode(rng: Rng, level: Level, seed: number): CodeQuestion {
  const { key: kn, row: rn } = CODE[level];
  for (;;) {
    const glyphs: Glyph[] =
      level === 3
        ? [...shuffle(rng, [0, 1, 2, 3, 4, 5, 6]).slice(0, 5).map(simple), ...[0, 1, 2, 3].map((rot) => ({ shape: FLAG, rot, flip: false }))]
        : level === 2
          ? Array.from({ length: 7 }, (_, i) => simple(i))
          : shuffle(rng, [0, 2, 3, 5, 6]).map(simple);
    const digits = shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, kn);
    const key = shuffle(rng, glyphs.map((g, i) => ({ g, d: digits[i] })));
    const digitOf = (g: Glyph) => key.find((k) => sameGlyph(k.g, g))!.d;
    const rowKeys = Array.from({ length: rn }, () => randInt(rng, kn));
    // No two neighbours alike, so a swap always changes the code.
    if (rowKeys.some((x, i) => i > 0 && x === rowKeys[i - 1])) continue;
    if (level === 3 && rowKeys.filter((x) => key[x].g.shape === FLAG).length < 2) continue;
    const row = rowKeys.map((x) => key[x].g);
    const answer = row.map((g) => String(digitOf(g))).join("");

    // The look-alike misread: a shape read as its twin (a turned flag, a ring for a circle …).
    const twinAt = row.findIndex((g) => (g.shape === FLAG ? true : g.shape in SHAPE_TWIN && key.some((k) => k.g.shape === SHAPE_TWIN[g.shape])));
    if (twinAt < 0) continue;
    const g = row[twinAt];
    const twin: Glyph = g.shape === FLAG ? { shape: FLAG, rot: (g.rot + 1) % 4, flip: false } : simple(SHAPE_TWIN[g.shape]);
    const misread = answer.slice(0, twinAt) + String(digitOf(twin)) + answer.slice(twinAt + 1);
    const s = randInt(rng, rn - 1);
    const swapped = answer.slice(0, s) + answer[s + 1] + answer[s] + answer.slice(s + 2);
    // A careless slip: one digit read from the wrong line of the key.
    const c = randInt(rng, rn);
    const wrongDigit = pick(rng, digits.filter((d) => String(d) !== answer[c]));
    const careless = answer.slice(0, c) + String(wrongDigit) + answer.slice(c + 1);
    const made: [string, Diff][] = [
      [answer, "same"],
      [misread, "lookalike"],
      [swapped, "swap"],
      [careless, "other"],
    ];
    if (new Set(made.map(([o]) => o)).size < 4) continue;
    const order = shuffle(rng, made);
    return { type: "code", level, seed, key, row, options: order.map(([o]) => o), kinds: order.map(([, k]) => k), answer };
  }
}

// ── All ──

export type TaskQuestion = PairsQuestion | MatchQuestion | LettersQuestion | StringsQuestion | CodeQuestion;

export function makeTaskQuestion(type: TaskType, level: Level, seed: number): TaskQuestion {
  const rng = mulberry32(seed * 131 + level * 17 + TASK_TYPES.indexOf(type) * 7919 + 3);
  switch (type) {
    case "pairs":
      return makePairs(rng, level, seed);
    case "match":
      return makeMatch(rng, level, seed);
    case "letters":
      return makeLetters(rng, level, seed);
    case "strings":
      return makeStrings(rng, level, seed);
    case "code":
      return makeCode(rng, level, seed);
  }
}

// ── Grading ──

/** Slip tags of these tasks (the speed tool also has "missed", "careless" and "other"). */
export type TaskTag = "right" | "lookalike" | "swapped" | "missed" | "careless" | "other";

const intList = (r: unknown): r is number[] => Array.isArray(r) && r.every((x) => Number.isInteger(x));

/** Taps on cells or rows against the right set: which look-alike was tapped, or what was missed. */
function gradeTaps(want: number[], response: unknown, size: number, kindOf: (i: number) => Diff): TaskTag {
  if (!intList(response)) return "other";
  const tapped = new Set(response.filter((i) => i >= 0 && i < size));
  const wantSet = new Set(want);
  const extra = [...tapped].filter((i) => !wantSet.has(i));
  const missed = want.filter((i) => !tapped.has(i));
  if (!extra.length && !missed.length) return "right";
  const kinds = extra.map(kindOf);
  if (kinds.includes("lookalike")) return "lookalike";
  if (kinds.includes("swap")) return "swapped";
  if (extra.length) return "careless";
  return "missed";
}

export function taskMistake(q: TaskQuestion, response: unknown): TaskTag {
  switch (q.type) {
    case "pairs":
      return gradeTaps(q.answer, response, q.rows.length, (i) => q.diffs[i]);
    case "letters":
      return gradeTaps(q.answer, response, q.cells.length, (i) => (lookAlike(q.target, q.cells[i]) ? "lookalike" : "other"));
    case "strings": {
      if (!intList(response)) return "other";
      const tapped = new Set(response);
      const extra = [...tapped].filter((i) => !q.answer.includes(i));
      const missed = q.answer.filter((i) => !tapped.has(i));
      if (!extra.length && !missed.length) return "right";
      if (extra.length) return "careless";
      // Missing a change to a look-alike digit is the trap of this task.
      return missed.some((i) => DIGIT_TWIN[q.top[i]] === q.bottom[i]) ? "lookalike" : "missed";
    }
    case "match": {
      if (!intList(response) || response.length !== q.right.length) return "other";
      if (response.every((l, r) => l === q.answer[r])) return "right";
      if (response.some((l) => l < 0 || l >= q.left.length)) return "missed";
      const wrong = response.flatMap((l, r) => (l === q.answer[r] ? [] : [q.diffs[l]]));
      if (wrong.includes("lookalike")) return "lookalike";
      if (wrong.includes("swap")) return "swapped";
      return "careless";
    }
    case "code": {
      if (typeof response !== "string") return "other";
      if (response === q.answer) return "right";
      const i = q.options.indexOf(response);
      if (i < 0) return "other";
      const k = q.kinds[i];
      return k === "lookalike" ? "lookalike" : k === "swap" ? "swapped" : "careless";
    }
  }
}

/** Every answer a child might give that the grader names, with its tag (for tests and the tool's feedback). */
export function taskSlips(q: TaskQuestion): [TaskTag, unknown][] {
  switch (q.type) {
    case "pairs": {
      const out: [TaskTag, unknown][] = [["right", q.answer]];
      const la = q.diffs.indexOf("lookalike");
      const sw = q.diffs.indexOf("swap");
      if (la >= 0) out.push(["lookalike", [...q.answer, la]]);
      if (sw >= 0) out.push(["swapped", [...q.answer, sw]]);
      out.push(["missed", q.answer.slice(1)]);
      return out;
    }
    case "letters": {
      const la = q.cells.findIndex((c) => lookAlike(q.target, c));
      const other = q.cells.findIndex((c) => c !== q.target && !lookAlike(q.target, c));
      const out: [TaskTag, unknown][] = [["right", q.answer], ["missed", q.answer.slice(1)]];
      if (la >= 0) out.push(["lookalike", [...q.answer, la]]);
      if (other >= 0) out.push(["careless", [...q.answer, other]]);
      return out;
    }
    case "strings": {
      const same = q.top.findIndex((d, i) => d === q.bottom[i]);
      return [
        ["right", q.answer],
        ["careless", [...q.answer, same]],
      ];
    }
    case "match": {
      const out: [TaskTag, unknown][] = [["right", q.answer]];
      q.diffs.forEach((d, l) => {
        if (d === "same") return;
        // Link the right group this near copy came from to the near copy instead.
        const r = q.right.findIndex((g) => groupDiff(g, q.left[l]) === d);
        if (r >= 0) out.push([d === "swap" ? "swapped" : "lookalike", q.answer.map((x, i) => (i === r ? l : x))]);
      });
      return out;
    }
    case "code":
      return q.options.map((o, i) => [q.kinds[i] === "same" ? "right" : q.kinds[i] === "lookalike" ? "lookalike" : q.kinds[i] === "swap" ? "swapped" : "careless", o]);
  }
}

/** The right answer, in the shape the tool reports it. */
export const taskAnswer = (q: TaskQuestion): unknown => q.answer;
