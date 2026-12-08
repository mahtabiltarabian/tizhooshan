// Tool 9: sequences. A rule builds the terms and a question hides one of them
// (the last, or one in the middle; never the first). Besides the plain rule
// families there are squares and cubes, triangular numbers, primes, two
// operations taking turns (×2, +3, ×2, +3, …) and digit patterns (1, 12, 123, …). Every question is checked
// against all the rule families the tool teaches, so the hidden term has only
// one answer. Letter sequences use places in the Persian alphabet (ا = 1 …
// ی = 32). Each question keeps the usual slips, so the feedback can say which
// slip a wrong answer was.

import { mulberry32, pick, randInt, type Rng } from "./random";

export type Level = 1 | 2 | 3;
export type SequenceKind =
  | "arithmetic"
  | "geometric"
  | "alternate"
  | "second"
  | "additive"
  | "triangular"
  | "powers"
  | "twoOps"
  | "primes"
  | "digits"
  | "letters";
export const SEQUENCE_KINDS: SequenceKind[] = ["arithmetic", "geometric", "alternate", "second", "additive", "triangular", "powers", "twoOps", "primes", "digits", "letters"];
/**
 * "mixed" follows the levels of the plan: 1 arithmetic, 2 geometric or alternating, 3 second-order or additive.
 * "all" picks any family at any level.
 */
export type SequenceQuestionType = SequenceKind | "mixed" | "all";
/** auto: last at level 1, sometimes in the middle above; any: anywhere but the first term; last; mid. */
export type BlankChoice = "auto" | "any" | "last" | "mid";

export interface SequenceOptions {
  blank?: BlankChoice;
  /** Larger numbers. Letter sequences ignore it. */
  big?: boolean;
}

/** The 32 letters of the Persian alphabet, in school order. */
export const ALPHABET = ["ا", "ب", "پ", "ت", "ث", "ج", "چ", "ح", "خ", "د", "ذ", "ر", "ز", "ژ", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ک", "گ", "ل", "م", "ن", "و", "ه", "ی"];
/** Letter at a place 1 … 32. */
export const letterAt = (p: number) => ALPHABET[p - 1] ?? "؟";

export type Op = "+" | "×" | "÷";
/** One strand of a rule: start, then the same step each time ("+" may step down). */
export interface Strand {
  start: number;
  op: Op;
  by: number;
}

export type Rule =
  | ({ kind: "step" } & Strand)
  /** Differences first, first + growth, first + 2·growth, … */
  | { kind: "grow"; start: number; first: number; growth: number }
  /** Each term is the sum of the two before it. */
  | { kind: "sum2"; a: number; b: number }
  /** Two strands woven together: a at places 1, 3, 5, …; b at places 2, 4, 6, … */
  | { kind: "alt"; a: Strand; b: Strand }
  /** (from)^p, (from + 1)^p, … : squares (p = 2) or cubes (p = 3). */
  | { kind: "power"; from: number; p: 2 | 3 }
  /** Prime numbers in a row, from the prime at place `from` (2 is place 0). */
  | { kind: "primes"; from: number }
  /** Two operations taking turns: a from term 1 to 2, b from 2 to 3, a again, … */
  | { kind: "ops"; start: number; a: OpStep; b: OpStep }
  /** Digit patterns: each term is the one before with one more digit written after it; the digits go first, first + step, … */
  | { kind: "append"; first: number; step: number };

export interface OpStep {
  op: Op;
  by: number;
}

/** Primes below 10 000. */
export const PRIMES: number[] = (() => {
  const N = 10_000;
  const sieve = new Uint8Array(N);
  const out: number[] = [];
  for (let i = 2; i < N; i++) {
    if (sieve[i]) continue;
    out.push(i);
    for (let j = i * i; j < N; j += i) sieve[j] = 1;
  }
  return out;
})();
/** Place of each prime in PRIMES. */
const PRIME_AT = new Map(PRIMES.map((v, k) => [v, k]));
export const isPrime = (v: number) => PRIME_AT.has(v);

export const applyOp = (v: number, op: Op, by: number) => (op === "+" ? v + by : op === "×" ? v * by : v / by);

/** The first n terms of a rule. */
export function termsOf(rule: Rule, n: number): number[] {
  const t: number[] = [];
  for (let k = 0; k < n; k++) {
    switch (rule.kind) {
      case "step":
        t.push(k ? applyOp(t[k - 1], rule.op, rule.by) : rule.start);
        break;
      case "grow":
        t.push(k ? t[k - 1] + rule.first + (k - 1) * rule.growth : rule.start);
        break;
      case "sum2":
        t.push(k === 0 ? rule.a : k === 1 ? rule.b : t[k - 1] + t[k - 2]);
        break;
      case "alt": {
        const s = k % 2 === 0 ? rule.a : rule.b;
        t.push(k < 2 ? s.start : applyOp(t[k - 2], s.op, s.by));
        break;
      }
      case "power":
        t.push((rule.from + k) ** rule.p);
        break;
      case "primes":
        t.push(PRIMES[rule.from + k] ?? NaN);
        break;
      case "ops": {
        const s = (k - 1) % 2 === 0 ? rule.a : rule.b;
        t.push(k ? applyOp(t[k - 1], s.op, s.by) : rule.start);
        break;
      }
      case "append":
        t.push(k ? t[k - 1] * 10 + rule.first + k * rule.step : rule.first);
        break;
    }
  }
  return t;
}

export const diffsOf = (s: number[]) => s.slice(1).map((v, k) => v - s[k]);
export const strandsOf = <T>(s: T[]): [T[], T[]] => [s.filter((_, k) => k % 2 === 0), s.filter((_, k) => k % 2 === 1)];

// ── Families: does a whole sequence follow one? ─────────────────────────────

const allSame = (s: number[]) => s.every((v) => v === s[0]);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

export const isArithmetic = (s: number[]) => s.length >= 2 && allSame(diffsOf(s));
export function isGeometric(s: number[]) {
  if (s.length < 2 || s.some((v) => v === 0)) return false;
  const r = s[1] / s[0];
  return r > 0 && !near(r, 1) && s.every((v, k) => k === 0 || near(v, s[k - 1] * r));
}
export const isSecondOrder = (s: number[]) => s.length >= 3 && allSame(diffsOf(diffsOf(s)));
export const isAdditive = (s: number[]) => s.length >= 3 && s.every((v, k) => k < 2 || v === s[k - 1] + s[k - 2]);
/** Both strands arithmetic or geometric, with at least four terms each. */
export const isAlternate = (s: number[]) => s.length >= 8 && strandsOf(s).every((x) => isArithmetic(x) || isGeometric(x));

/** Consecutive squares or cubes of whole numbers from 1 up. */
export function powerOf(s: number[]): { from: number; p: 2 | 3 } | null {
  for (const p of [2, 3] as const) {
    const from = Math.round(s[0] ** (1 / p));
    if (from >= 1 && s.every((v, k) => v === (from + k) ** p)) return { from, p };
  }
  return null;
}
export const isPowers = (s: number[]) => s.length >= 4 && powerOf(s) !== null;

/** Primes with none skipped. */
export const isPrimes = (s: number[]) => s.length >= 4 && s.every((v, k) => isPrime(v) && (k === 0 || PRIME_AT.get(v) === PRIME_AT.get(s[k - 1])! + 1));

/** The one step (+d or ×r) every pair fits, if any: both when both fit. */
function stepsFitting(pairs: [number, number][]): OpStep[] {
  const out: OpStep[] = [];
  if (!pairs.length) return out;
  const d = pairs[0][1] - pairs[0][0];
  if (pairs.every(([a, b]) => b - a === d)) out.push({ op: "+", by: d });
  if (pairs.every(([a]) => a !== 0)) {
    const r = pairs[0][1] / pairs[0][0];
    if (Number.isInteger(r) && r > 1 && pairs.every(([a, b]) => near(b / a, r))) out.push({ op: "×", by: r });
  }
  return out;
}
const pairsOf = (s: number[], parity: number) => s.slice(1).flatMap((v, k): [number, number][] => (k % 2 === parity ? [[s[k], v]] : []));
/** Two operations taking turns, each seen at least twice. */
export const isTwoOps = (s: number[]) => s.length >= 5 && stepsFitting(pairsOf(s, 0)).length > 0 && stepsFitting(pairsOf(s, 1)).length > 0;

/** One digit written after the other: 3, 34, 345, … or 7, 77, 777, … */
export function appendOf(s: number[]): { first: number; step: number } | null {
  const first = s[0];
  if (!Number.isInteger(first) || first < 1 || first > 9 || s.length < 2) return null;
  const step = s[1] - 10 * first - first;
  for (let k = 1; k < s.length; k++) {
    const digit = s[k] - 10 * s[k - 1];
    if (digit < 0 || digit > 9 || digit !== first + k * step) return null;
  }
  return { first, step };
}
export const isDigits = (s: number[]) => s.length >= 4 && appendOf(s) !== null;

// ── What would each family put in the gap? ──────────────────────────────────

type Gap = (number | null)[];
const knownAt = (g: Gap) => g.flatMap((v, k) => (v === null ? [] : [k]));

function predictArithmetic(g: Gap, i: number) {
  const ks = knownAt(g);
  if (ks.length < 2) return null;
  const [p, q] = [ks[0], ks[ks.length - 1]];
  return g[p]! + ((i - p) * (g[q]! - g[p]!)) / (q - p);
}

function predictGeometric(g: Gap, i: number) {
  for (let p = 0; p + 1 < g.length; p++)
    if (g[p] !== null && g[p + 1] !== null && g[p] !== 0) return g[p]! * (g[p + 1]! / g[p]!) ** (i - p);
  return null;
}

/** Through the first three known terms (a constant second difference); needs a fourth to check. */
function predictSecondOrder(g: Gap, i: number) {
  const ks = knownAt(g);
  if (ks.length < 4) return null;
  const [a, b, c] = ks;
  const l = (x: number, y: number, z: number) => ((i - y) * (i - z)) / ((x - y) * (x - z));
  return g[a]! * l(a, b, c) + g[b]! * l(b, a, c) + g[c]! * l(c, a, b);
}

function predictAdditive(g: Gap, i: number) {
  if (i >= 2) return g[i - 1]! + g[i - 2]!;
  if (i + 2 < g.length) return g[i + 2]! - g[i + 1]!;
  return null;
}

/** The gap's own strand, read as arithmetic and as geometric; needs three known terms in it. */
function predictAlternate(g: Gap, i: number) {
  if (g.length < 8) return [];
  const own = strandsOf(g)[i % 2];
  if (own.filter((v) => v !== null).length < 3) return [];
  const j = Math.floor(i / 2);
  return [predictArithmetic(own, j), predictGeometric(own, j)];
}

/** The gap as the next or earlier square or cube of the first known term. */
function predictPowers(g: Gap, i: number) {
  const k = knownAt(g)[0];
  const out: number[] = [];
  for (const p of [2, 3]) {
    const r = Math.round(g[k]! ** (1 / p));
    if (r ** p === g[k] && r + i - k >= 1) out.push((r + i - k) ** p);
  }
  return out;
}

function predictPrimes(g: Gap, i: number) {
  const k = knownAt(g)[0];
  const j = PRIME_AT.get(g[k]!);
  return j === undefined ? null : (PRIMES[j + i - k] ?? null);
}

/** The step into the gap, read from the other known pairs that take the same turn; each turn must be seen twice. */
function predictTwoOps(g: Gap, i: number) {
  const known = (parity: number) => g.slice(1).flatMap((v, k): [number, number][] => (k % 2 === parity && v !== null && g[k] !== null ? [[g[k]!, v]] : []));
  if (known(0).length < 2 || known(1).length < 2) return [];
  return stepsFitting(known((i - 1) % 2)).map((s) => applyOp(g[i - 1]!, s.op, s.by));
}

function predictDigits(g: Gap, i: number) {
  const first = g[0];
  const k = knownAt(g).find((x) => x > 0);
  if (first === null || k === undefined) return null;
  const step = ((g[k]! % 10) - first) / k;
  if (!Number.isInteger(step)) return null;
  return termsOf({ kind: "append", first, step }, i + 1)[i];
}

/**
 * Every whole number that some family puts in the gap and that fits all the
 * other terms. A sound question has exactly one.
 */
export function candidates(terms: number[], blank: number): number[] {
  const g: Gap = terms.map((v, k) => (k === blank ? null : v));
  const tries: [number | null, (s: number[]) => boolean][] = [
    [predictArithmetic(g, blank), isArithmetic],
    [predictGeometric(g, blank), isGeometric],
    [predictSecondOrder(g, blank), isSecondOrder],
    [predictAdditive(g, blank), isAdditive],
    ...predictAlternate(g, blank).map((x): [number | null, (s: number[]) => boolean] => [x, isAlternate]),
    ...predictPowers(g, blank).map((x): [number | null, (s: number[]) => boolean] => [x, isPowers]),
    [predictPrimes(g, blank), isPrimes],
    ...predictTwoOps(g, blank).map((x): [number | null, (s: number[]) => boolean] => [x, isTwoOps]),
    [predictDigits(g, blank), isDigits],
  ];
  const out = new Set<number>();
  for (const [x, fits] of tries) {
    if (x === null || !Number.isFinite(x) || !near(x, Math.round(x))) continue;
    const v = Math.round(x);
    if (fits(terms.map((t, k) => (k === blank ? v : t)))) out.add(v);
  }
  return [...out].sort((a, b) => a - b);
}

// ── Questions ───────────────────────────────────────────────────────────────

export interface SequenceQuestion {
  type: SequenceKind;
  level: Level;
  seed: number;
  rule: Rule;
  /** Terms are places in the alphabet, shown as letters. */
  letters: boolean;
  terms: number[];
  /** Index of the hidden term (never 0). */
  blank: number;
  answer: number;
}

/** Largest term allowed, by level; the number pad takes four digits (five for digit patterns). */
const CAP: Record<Level, [number, number]> = { 1: [200, 999], 2: [1000, 5000], 3: [3000, 9999] };
export const DIGITS_CAP = 99_999;

const between = (rng: Rng, lo: number, hi: number) => lo + randInt(rng, hi - lo + 1);

interface Draft {
  rule: Rule;
  n: number;
  letters?: boolean;
}

function arithmetic(rng: Rng, level: Level, big: boolean): Draft {
  const n = level === 1 ? 5 : 6;
  const [dLo, dHi] = level === 1 ? (big ? [5, 25] : [2, 9]) : level === 2 ? (big ? [11, 45] : [3, 15]) : big ? [13, 99] : [7, 35];
  const d = between(rng, dLo, dHi);
  const down = level > 1 && rng() < (level === 2 ? 0.35 : 0.5);
  if (down) return { n, rule: { kind: "step", start: between(rng, 1, big ? 100 : 30) + (n - 1) * d, op: "+", by: -d } };
  const [sLo, sHi] = level === 1 ? (big ? [10, 99] : [1, 20]) : big ? [50, 300] : [5, level === 2 ? 60 : 150];
  const start = between(rng, sLo, sHi);
  return { n, rule: { kind: "step", start, op: "+", by: d } };
}

function geometric(rng: Rng, level: Level, big: boolean): Draft {
  const n = level === 3 ? 6 : 5;
  const down = level > 1 && rng() < (level === 2 ? 0.3 : 0.5);
  const by = level === 1 ? pick(rng, [2, 3]) : level === 2 ? pick(rng, down ? [2, 3] : [2, 3, 4, 5]) : pick(rng, down ? [2, 3] : [2, 3, 4]);
  const small = between(rng, 1, big ? 20 : level === 1 ? 5 : 6);
  // Going down, the smallest term is picked and the start worked out, so every term is whole.
  if (down) return { n, rule: { kind: "step", start: small * by ** (n - 1), op: "÷", by } };
  return { n, rule: { kind: "step", start: small, op: "×", by } };
}

function alternate(rng: Rng, level: Level, big: boolean, letters = false): Draft {
  const m = big ? 5 : 1;
  let a: Strand;
  let b: Strand;
  if (letters) {
    // One strand up from the start of the alphabet, one down from the end.
    a = { start: between(rng, 1, 8), op: "+", by: between(rng, 1, 3) };
    b = { start: between(rng, 25, 32), op: "+", by: -between(rng, 1, 2) };
  } else if (level === 1) {
    const da = between(rng, 1, 4);
    a = { start: between(rng, 1, 9) * m, op: "+", by: da * m };
    b = { start: between(rng, 10, 30) * m, op: "+", by: between(rng, 2, 6) * m };
  } else if (level === 2) {
    const db = between(rng, 1, 6) * m;
    a = { start: between(rng, 1, 15) * m, op: "+", by: between(rng, 2, 6) * m };
    b = { start: between(rng, 1, 20) * m + 3 * db, op: "+", by: -db };
  } else if (rng() < 0.5) {
    // One strand multiplies, the other adds or takes away.
    const r = pick(rng, [2, 3]);
    const g: Strand = { start: between(rng, 1, r === 2 ? 4 : 2) * m, op: "×", by: r };
    const d = between(rng, 2, 9) * m;
    const s: Strand = rng() < 0.5 ? { start: between(rng, 1, 30) * m, op: "+", by: d } : { start: between(rng, 1, 30) * m + 3 * d, op: "+", by: -d };
    [a, b] = rng() < 0.5 ? [g, s] : [s, g];
  } else {
    const db = between(rng, 2, 9) * m;
    a = { start: between(rng, 1, 40) * m, op: "+", by: between(rng, 3, 9) * m };
    b = { start: between(rng, 1, 40) * m + 3 * db, op: "+", by: -db };
  }
  return { n: 8, letters, rule: { kind: "alt", a, b } };
}

function second(rng: Rng, level: Level, big: boolean): Draft {
  const m = big ? 10 : 1;
  if (level === 1) return { n: 6, rule: { kind: "grow", start: between(rng, 1, 10) * m, first: between(rng, 1, 3), growth: 1 } };
  if (level === 2) return { n: 6, rule: { kind: "grow", start: between(rng, 1, 20) * m, first: between(rng, 1, 5), growth: between(rng, 2, 3) } };
  // The differences may start below zero: the terms dip, then rise.
  const first = pick(rng, [-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6]);
  return { n: 6, rule: { kind: "grow", start: between(rng, 1, 30) * m, first, growth: between(rng, 2, 5) } };
}

function additive(rng: Rng, level: Level, big: boolean): Draft {
  const [lo, hi] = level === 1 ? (big ? [5, 30] : [1, 6]) : level === 2 ? (big ? [10, 60] : [1, 12]) : big ? [20, 99] : [2, 20];
  return { n: level === 3 ? 7 : 6, rule: { kind: "sum2", a: between(rng, lo, hi), b: between(rng, lo, hi) } };
}

function letterDraft(rng: Rng, level: Level): Draft {
  if (level === 1) {
    const by = between(rng, 1, 3);
    return { n: 5, letters: true, rule: { kind: "step", start: between(rng, 1, 32 - 4 * by), op: "+", by } };
  }
  if (level === 2) {
    const by = between(rng, 2, 4);
    const start = between(rng, 1, 32 - 5 * by);
    return rng() < 0.35 ? { n: 6, letters: true, rule: { kind: "step", start: start + 5 * by, op: "+", by: -by } } : { n: 6, letters: true, rule: { kind: "step", start, op: "+", by } };
  }
  if (rng() < 0.5) return { n: 6, letters: true, rule: { kind: "grow", start: between(rng, 1, 10), first: between(rng, 1, 2), growth: 1 } };
  return alternate(rng, level, false, true);
}

function triangular(rng: Rng, level: Level, big: boolean): Draft {
  // Triangle numbers: 1, 3, 6, 10, …; the nth is 1 + 2 + … + n. From the oth on.
  const [lo, hi] = level === 1 ? (big ? [4, 12] : [1, 3]) : level === 2 ? (big ? [10, 30] : [1, 10]) : big ? [20, 120] : [4, 70];
  const o = between(rng, lo, hi);
  return { n: level === 1 ? 5 : 6, rule: { kind: "grow", start: (o * (o + 1)) / 2, first: o + 1, growth: 1 } };
}

function powers(rng: Rng, level: Level, big: boolean): Draft {
  const cubes = level === 3 ? rng() < 0.6 : level === 2 ? rng() < 0.35 : false;
  if (cubes) return { n: 5, rule: { kind: "power", from: between(rng, 1, big ? 17 : level === 2 ? 2 : 10), p: 3 } };
  const [lo, hi] = level === 1 ? (big ? [5, 26] : [1, 6]) : level === 2 ? (big ? [10, 60] : [1, 25]) : big ? [20, 90] : [8, 45];
  return { n: level === 1 ? 5 : 6, rule: { kind: "power", from: between(rng, lo, hi), p: 2 } };
}

function primes(rng: Rng, level: Level, big: boolean): Draft {
  const [lo, hi] = level === 1 ? (big ? [10, 60] : [0, 4]) : level === 2 ? (big ? [40, 300] : [0, 15]) : big ? [100, 1100] : [5, 60];
  return { n: level === 1 ? 5 : 6, rule: { kind: "primes", from: between(rng, lo, hi) } };
}

function twoOps(rng: Rng, level: Level, big: boolean): Draft {
  const m = big ? 5 : 1;
  let a: OpStep;
  let b: OpStep;
  if (level === 1) {
    a = { op: "×", by: 2 };
    b = { op: "+", by: between(rng, 1, 4) * m };
  } else if (level === 2) {
    a = { op: "×", by: pick(rng, [2, 3]) };
    b = { op: "+", by: (rng() < 0.3 ? -1 : 1) * between(rng, 1, 6) * m };
  } else if (rng() < 0.3) {
    // Up one amount, down a smaller one: +7, −3, +7, −3, …
    const up = between(rng, 4, 12) * m;
    a = { op: "+", by: up };
    b = { op: "+", by: -between(rng, 1, up / m - 1) * m };
  } else {
    a = { op: "×", by: pick(rng, [2, 3, 4]) };
    b = { op: "+", by: (rng() < 0.4 ? -1 : 1) * between(rng, 1, 9) * m };
  }
  if (level > 1 && rng() < 0.5) [a, b] = [b, a];
  return { n: 7, rule: { kind: "ops", start: between(rng, 1, level === 1 ? 6 : 12) * m, a, b } };
}

function digits(rng: Rng, level: Level): Draft {
  const n = 5;
  if (level === 1) return { n, rule: { kind: "append", first: between(rng, 1, 9), step: 0 } };
  const r = rng();
  if (level === 2 || r < 0.4) return r < 0.5 ? { n, rule: { kind: "append", first: between(rng, 1, 5), step: 1 } } : { n, rule: { kind: "append", first: between(rng, 4, 9), step: -1 } };
  return pick(rng, [
    { n, rule: { kind: "append", first: 1, step: 2 } },
    { n, rule: { kind: "append", first: 9, step: -2 } },
    { n, rule: { kind: "append", first: 8, step: -2 } },
  ] as Draft[]);
}

/** In "mixed", the level picks the family. */
function kindFor(rng: Rng, level: Level): SequenceKind {
  if (level === 1) return rng() < 0.7 ? "arithmetic" : "letters";
  if (level === 2) {
    const r = rng();
    return r < 0.4 ? "geometric" : r < 0.8 ? "alternate" : "letters";
  }
  return rng() < 0.5 ? "second" : "additive";
}

function blankIndex(rng: Rng, n: number, level: Level, choice: BlankChoice) {
  if (choice === "any") return 1 + randInt(rng, n - 1);
  const mid = choice === "mid" || (choice === "auto" && rng() < [0, 0.5, 0.7][level - 1]);
  return mid ? 1 + randInt(rng, n - 2) : n - 1;
}

export function makeSequenceQuestion(type: SequenceQuestionType, level: Level, seed: number, opts: SequenceOptions = {}): SequenceQuestion {
  const big = !!opts.big;
  const rng = mulberry32(seed * 7 + level * 101 + type.length * 13 + (big ? 4999 : 0));
  // A separate stream for the gap, so moving the gap keeps the same sequence where it can.
  const gapRng = mulberry32(seed * 31 + level * 17 + 3);
  const kind = type === "mixed" ? kindFor(rng, level) : type === "all" ? pick(rng, SEQUENCE_KINDS) : type;
  const cap = CAP[level][big ? 1 : 0];
  for (;;) {
    const d: Draft =
      kind === "arithmetic"
        ? arithmetic(rng, level, big)
        : kind === "geometric"
          ? geometric(rng, level, big)
          : kind === "alternate"
            ? alternate(rng, level, big)
            : kind === "second"
              ? second(rng, level, big)
              : kind === "additive"
                ? additive(rng, level, big)
                : kind === "triangular"
                  ? triangular(rng, level, big)
                  : kind === "powers"
                    ? powers(rng, level, big)
                    : kind === "primes"
                      ? primes(rng, level, big)
                      : kind === "twoOps"
                        ? twoOps(rng, level, big)
                        : kind === "digits"
                          ? digits(rng, level)
                          : letterDraft(rng, level);
    const letters = !!d.letters;
    const terms = termsOf(d.rule, d.n);
    const [lo, hi] = letters ? [1, 32] : [1, kind === "digits" ? DIGITS_CAP : cap];
    if (terms.some((t) => !Number.isInteger(t) || t < lo || t > hi)) continue;
    // Woven strands that happen to make one plain sequence teach nothing about weaving.
    if ((d.rule.kind === "alt" || d.rule.kind === "ops") && (isArithmetic(terms) || isGeometric(terms) || isSecondOrder(terms) || isAdditive(terms))) continue;
    const blank = blankIndex(gapRng, d.n, level, opts.blank ?? "auto");
    const answer = terms[blank];
    const c = candidates(terms, blank);
    if (c.length !== 1 || c[0] !== answer) continue;
    return { type: kind, level, seed, rule: d.rule, letters, terms, blank, answer };
  }
}

// ── Slips ───────────────────────────────────────────────────────────────────

export type SequenceTag = "right" | "offByOne" | "wrongWay" | "extraStep" | "addFactor" | "wrongStrand" | "double" | "secondOff" | "wrongOp" | "notPrime" | "addDigit" | "sameDiff" | "other";

/** Wrong answers with a known cause, in the order they are checked. */
export function slips(q: SequenceQuestion): [SequenceTag, number][] {
  const t = q.terms;
  const i = q.blank;
  const prev = t[i - 1];
  const r = q.rule;
  const out: [SequenceTag, number][] = [];
  // Letters: counting the start letter too, or missing one.
  if (q.letters) out.push(["offByOne", q.answer - 1], ["offByOne", q.answer + 1]);
  switch (r.kind) {
    case "step":
      if (r.op === "+")
        out.push(
          ["wrongWay", q.answer - 2 * r.by],
          ["extraStep", q.answer + r.by],
        );
      else out.push(["addFactor", r.op === "×" ? prev + r.by : prev - r.by]);
      break;
    case "grow":
      out.push(["secondOff", q.answer + r.growth], ["secondOff", q.answer - r.growth]);
      break;
    case "sum2":
      out.push(["double", 2 * prev]);
      break;
    case "alt": {
      // The neighbour belongs to the other strand; carrying its step on is the slip.
      const other = i % 2 === 0 ? r.b : r.a;
      out.push(["wrongStrand", applyOp(prev, other.op, other.by)]);
      break;
    }
    case "power": {
      // One number too far or too short: (n ± 1)².
      const base = r.from + i;
      out.push(["offByOne", (base + 1) ** r.p], ["offByOne", (base - 1) ** r.p]);
      break;
    }
    case "primes":
      // The next odd number, prime or not (9, 15, 21, …).
      for (let v = prev + 2; v < q.answer; v += 2) if (!isPrime(v)) out.push(["notPrime", v]);
      break;
    case "ops": {
      // The step that took the turn before, used again.
      const other = (i - 1) % 2 === 0 ? r.b : r.a;
      out.push(["wrongOp", applyOp(prev, other.op, other.by)]);
      break;
    }
    case "append":
      // Adding the new digit instead of writing it after the number.
      out.push(["addDigit", prev + r.first + i * r.step]);
      break;
  }
  // Reading it as one plain arithmetic sequence: the last difference again, or halfway between the neighbours.
  if (i >= 2) out.push(["sameDiff", 2 * prev - t[i - 2]]);
  if (i < t.length - 1) out.push(["sameDiff", (prev + t[i + 1]) / 2]);
  return out.filter(([, v]) => Number.isInteger(v));
}

/** Which slip an answer is, if any. */
export function sequenceMistake(q: SequenceQuestion, value: number): SequenceTag {
  if (value === q.answer) return "right";
  for (const [tag, v] of slips(q)) if (v !== q.answer && v === value) return tag;
  return "other";
}
