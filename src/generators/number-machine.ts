// Tool 11: number machine. A machine is a row of steps (+3, ×2, …) that a
// number passes through, input on the left and output on the right; or a
// defined operator a ★ b = r·ab + p·a + q·b + c. Every value along the way is
// a whole number 0 … MAX, so the machine never needs fractions or negatives.
// Each question keeps its answer and the usual slips, so the feedback can say
// which slip a wrong answer was.
//
// Uniqueness: every step is x → ax + b, so a machine is a straight-line rule
// and two examples with different inputs fix it. Any machine of the family
// that fits the examples is therefore the same rule (perhaps written another
// way, like ×2 → +6 and +3 → ×2), and the tool accepts it and says so. For
// operators the family is not settled by the examples alone, so the generator
// enumerates it and keeps only examples that leave exactly one operator.
//
// Beyond the straight-line machine (levels 2 and 3 mostly):
//  - missing: a machine with the number of one box hidden (its sign shown);
//    worked forwards from the input up to the box and backwards from the
//    output down to it. The sign and two known values fix the number.
//  - cond: a machine with a condition ("if even … else …", "if more than
//    k …"); run once, run twice (the output goes back in), or run backwards.
//    Each branch is a one-to-one rule, so backwards there are at most two
//    candidates, and the generator keeps only questions with exactly one.
//  - digits: boxes that work on digits (reverse the digits, add the digits)
//    or square a number, mixed with ordinary steps. Backwards questions say
//    the input had two digits and the generator checks all of 10 … 99.
//  - operators may have squares: a ★ b = a × a − b and the like.

import { mulberry32, pick, randInt, shuffle, type Rng } from "./random";

export type Level = 1 | 2 | 3;
export type MachineQuestionType = "run" | "reverse" | "guess" | "build" | "operator" | "missing" | "cond" | "digits";

/** rev: reverse the digits (۴۰ → ۴); dsum: add up the digits; sq: the number times itself. Their n is 0. */
export type Op = "+" | "-" | "×" | "÷" | "rev" | "dsum" | "sq";
export interface Step {
  op: Op;
  n: number;
}
export type Rule = Step[];

/** Largest value anywhere in a question (the number pad has three digits). */
export const MAX = 999;

export const isMult = (op: Op) => op === "×" || op === "÷";
/** A box that works on the number as a whole (its digits, or its square), not with a number of its own. */
export const isSpecial = (op: Op) => op === "rev" || op === "dsum" || op === "sq";

export const reverseDigits = (x: number) => Number(String(x).split("").reverse().join(""));
export const digitSum = (x: number) => String(x).split("").reduce((t, d) => t + Number(d), 0);

export function applyStep(x: number, s: Step): number {
  switch (s.op) {
    case "+":
      return x + s.n;
    case "-":
      return x - s.n;
    case "×":
      return x * s.n;
    case "÷":
      return s.n === 0 ? NaN : x / s.n;
    case "rev":
      return Number.isInteger(x) && x >= 0 ? reverseDigits(x) : NaN;
    case "dsum":
      return Number.isInteger(x) && x >= 0 ? digitSum(x) : NaN;
    case "sq":
      return x * x;
  }
}

// Digit boxes and squares are never run backwards (no question asks it); they map to themselves only to keep the table whole.
const INVERSE: Record<Op, Op> = { "+": "-", "-": "+", "×": "÷", "÷": "×", rev: "rev", dsum: "dsum", sq: "sq" };
export const inverse = (s: Step): Step => ({ op: INVERSE[s.op], n: s.n });

/** The input and the value after each step. */
export function trace(x: number, rule: Rule): number[] {
  const out = [x];
  for (const s of rule) out.push(applyStep(out[out.length - 1], s));
  return out;
}

export const runRule = (x: number, rule: Rule) => trace(x, rule)[rule.length];

/** The machine run backwards: inverse steps, last step first. */
export const backRule = (rule: Rule): Rule => [...rule].reverse().map(inverse);

const whole = (v: number) => Number.isInteger(v) && v >= 0 && v <= MAX;

/** The trace if every value is a whole number 0 … MAX, otherwise null. */
export function cleanTrace(x: number, rule: Rule): number[] | null {
  const t = trace(x, rule);
  return t.every(whole) ? t : null;
}

/** Equal up to rounding (machines may pass through fractions in explore mode). */
export const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

// ── Operators ────────────────────────────────────────────────────────────

/**
 * a ★ b = r·a·b + p·a + q·b + c. `form` only says how to write it:
 * lin "2a + b", sumTimes "(a + b) × p", diffTimes "(a − b) × p", prod "a × b + a".
 */
export type OpForm = "lin" | "sumTimes" | "diffTimes" | "prod";
export interface OpDef {
  form: OpForm;
  r: 0 | 1;
  p: number;
  q: number;
  c: number;
  /** Squares: s·a·a + t·b·b (written "a × a"); absent means 0. */
  s?: number;
  t?: number;
}

export const lin = (p: number, q: number, c = 0): OpDef => ({ form: "lin", r: 0, p, q, c });
export const sumTimes = (p: number): OpDef => ({ form: "sumTimes", r: 0, p, q: p, c: 0 });
export const diffTimes = (p: number): OpDef => ({ form: "diffTimes", r: 0, p, q: -p, c: 0 });
export const prod = (p: number, q: number, c: number): OpDef => ({ form: "prod", r: 1, p, q, c });
/** s·a·a + t·b·b + r·a·b + p·a + q·b + c. */
export const squares = (s: number, t: number, r: 0 | 1, p: number, q: number, c = 0): OpDef => ({ form: "lin", r, p, q, c, s, t });

export const opValue = (d: OpDef, a: number, b: number) => (d.s ?? 0) * a * a + (d.t ?? 0) * b * b + d.r * a * b + d.p * a + d.q * b + d.c;

/** Two operators are the same rule when their numbers agree (the form is only how it is written). */
export const sameOp = (x: OpDef, y: OpDef) => x.r === y.r && x.p === y.p && x.q === y.q && x.c === y.c && (x.s ?? 0) === (y.s ?? 0) && (x.t ?? 0) === (y.t ?? 0);

/** The operators a child might guess: r ∈ {0, 1}, p and q −5 … 5, c −10 … 10. */
export const OP_FAMILY: OpDef[] = (() => {
  const out: OpDef[] = [];
  for (const r of [0, 1] as const)
    for (let p = -5; p <= 5; p++)
      for (let q = -5; q <= 5; q++) for (let c = -10; c <= 10; c++) out.push(r ? prod(p, q, c) : lin(p, q, c));
  return out;
})();

// ── Machines and examples ────────────────────────────────────────────────

/** A hidden rule (and also a built answer). */
export type Machine = { kind: "machine"; rule: Rule } | { kind: "op"; op: OpDef };

export interface Example {
  /** One number into a machine, or a and b into an operator. */
  input: number[];
  output: number;
}

export function machineValue(m: Machine, input: number[]): number {
  return m.kind === "machine" ? runRule(input[0], m.rule) : opValue(m.op, input[0], input[1] ?? 0);
}

export const fits = (m: Machine, e: Example) => near(machineValue(m, e.input), e.output);

/** Two machines give the same output for every input (checked on a spread of inputs). */
export function sameFunction(x: Machine, y: Machine): boolean {
  if (x.kind !== y.kind) return false;
  if (x.kind === "op" && y.kind === "op") return sameOp(x.op, y.op);
  for (let i = 0; i <= 40; i++) if (!near(machineValue(x, [i]), machineValue(y, [i]))) return false;
  return true;
}

/** Written the same way, step for step. */
export function sameRule(x: Machine, y: Machine): boolean {
  if (x.kind === "op" && y.kind === "op") return sameOp(x.op, y.op);
  if (x.kind === "machine" && y.kind === "machine") return x.rule.length === y.rule.length && x.rule.every((s, i) => s.op === y.rule[i].op && s.n === y.rule[i].n);
  return false;
}

// ── Questions ────────────────────────────────────────────────────────────

interface Base {
  level: Level;
  seed: number;
}

/** The machine is shown; what comes out? */
export interface RunQuestion extends Base {
  type: "run";
  rule: Rule;
  input: number;
  answer: number;
}

/** The machine is shown and what came out; what went in? */
export interface ReverseQuestion extends Base {
  type: "reverse";
  rule: Rule;
  output: number;
  answer: number;
}

/** A hidden machine and some examples; what comes out for a new input? */
export interface GuessQuestion extends Base {
  type: "guess";
  machine: Machine;
  examples: Example[];
  query: number[];
  answer: number;
}

/** A hidden machine and some examples; build the machine. */
export interface BuildQuestion extends Base {
  type: "build";
  machine: Machine;
  examples: Example[];
  answer: Machine;
}

/**
 * plain: a ★ b. nested: (a ★ b) ★ c. unknown: □ ★ b = c, find □ (the answer is a).
 */
export interface OperatorQuestion extends Base {
  type: "operator";
  op: OpDef;
  variant: "plain" | "nested" | "unknown";
  a: number;
  b: number;
  c: number;
  answer: number;
}

/** The machine is shown with one box's number hidden (its sign shown), and one input with its output; what number is in the box? */
export interface MissingQuestion extends Base {
  type: "missing";
  rule: Rule;
  /** The box whose number is hidden. */
  hide: number;
  input: number;
  output: number;
  answer: number;
}

/** even: "if the number is even"; more: "if the number is more than k". */
export type CondTest = { kind: "even" } | { kind: "more"; k: number };

/**
 * A machine with a condition: if the test holds the number goes through
 * `yes`, otherwise through `no`. once: what comes out? twice: the output goes
 * in again (passes times); what comes out at the end? back: what went in?
 */
export interface CondQuestion extends Base {
  type: "cond";
  test: CondTest;
  yes: Rule;
  no: Rule;
  variant: "once" | "twice" | "back";
  /** How many times the number goes through (once: 1, twice: 2 or 3, back: 1). */
  passes: number;
  input: number;
  output: number;
  answer: number;
}

/** A machine with digit boxes (reverse, add the digits) or a square. run: what comes out? back: which two-digit number went in? */
export interface DigitsQuestion extends Base {
  type: "digits";
  variant: "run" | "back";
  rule: Rule;
  input: number;
  output: number;
  answer: number;
}

export type MachineQuestion = RunQuestion | ReverseQuestion | GuessQuestion | BuildQuestion | OperatorQuestion | MissingQuestion | CondQuestion | DigitsQuestion;
export type NumberQuestion = Exclude<MachineQuestion, BuildQuestion>;

/** What kind of answer a question wants. */
export const answerKind = (type: MachineQuestionType): "number" | "machine" => (type === "build" ? "machine" : "number");

/** Knobs of "new example". */
export interface MachineOptions {
  /** How many examples a hidden machine shows (operators need at least 3). */
  examples?: 2 | 3 | 4;
  /** Allow ÷ steps. */
  division?: boolean;
}

/** Steps in a machine at each level (run and reverse; guess and build use two at level 3 too, or an operator). */
export const stepsFor = (level: Level) => level;

const addStep = (rng: Rng, lo: number, hi: number): Step => ({ op: rng() < 0.55 ? "+" : "-", n: lo + randInt(rng, hi - lo + 1) });
const multStep = (rng: Rng, hi: number, division: boolean): Step => ({ op: division && rng() < 0.35 ? "÷" : "×", n: 2 + randInt(rng, hi - 1) });

/**
 * A machine of 1 … 3 steps. Adding and multiplying steps take turns: two
 * adding steps in a row are really one step (+3 then −1 is +2).
 */
function makeRule(rng: Rng, steps: number, division: boolean): Rule {
  if (steps === 1) return [rng() < 0.5 ? addStep(rng, 2, 15) : multStep(rng, 9, division)];
  const multFirst = rng() < 0.5;
  return Array.from({ length: steps }, (_, i) =>
    (i % 2 === 0) === multFirst ? multStep(rng, steps === 2 ? 6 : 5, division) : addStep(rng, 1, steps === 2 ? 12 : 9),
  );
}

/** Largest output and input at each level. */
const CAP: Record<Level, number> = { 1: 150, 2: 200, 3: 400 };
const IN_HI: Record<Level, number> = { 1: 40, 2: 30, 3: 20 };

/** Inputs 1 … hi whose whole trace stays whole, 0 … cap. */
function goodInputs(rule: Rule, hi: number, cap: number) {
  const out: number[] = [];
  for (let x = 1; x <= hi; x++) {
    const t = cleanTrace(x, rule);
    if (t && t[rule.length] <= cap) out.push(x);
  }
  return out;
}

/** A rule with at least `need` good inputs. */
function ruleWithInputs(rng: Rng, level: Level, steps: number, division: boolean, need: number) {
  for (;;) {
    const rule = makeRule(rng, steps, division);
    const inputs = goodInputs(rule, IN_HI[level], CAP[level]);
    if (inputs.length >= need) return { rule, inputs };
  }
}

function runQuestion(rng: Rng, level: Level, seed: number, division: boolean): RunQuestion {
  const { rule, inputs } = ruleWithInputs(rng, level, stepsFor(level), division, 2);
  const input = pick(rng, inputs);
  return { type: "run", level, seed, rule, input, answer: runRule(input, rule) };
}

function reverseQuestion(rng: Rng, level: Level, seed: number, division: boolean): ReverseQuestion {
  for (;;) {
    const { rule, inputs } = ruleWithInputs(rng, level, stepsFor(level), division, 2);
    const answer = pick(rng, inputs);
    const output = runRule(answer, rule);
    // The output should not give the input away.
    if (output === answer) continue;
    return { type: "reverse", level, seed, rule, output, answer };
  }
}

/** Examples of a hidden machine, inputs in increasing order, and a different input to ask about. */
function machineExamples(rng: Rng, level: 1 | 2, division: boolean, count: number) {
  const { rule, inputs } = ruleWithInputs(rng, level, level, division, count + 1);
  const chosen = shuffle(rng, inputs).slice(0, count + 1);
  const query = chosen[count];
  const examples = chosen
    .slice(0, count)
    .sort((x, y) => x - y)
    .map((x) => ({ input: [x], output: runRule(x, rule) }));
  const machine: Machine = { kind: "machine", rule };
  return { machine, examples, query };
}

/** Operators that fit all the examples. */
export const fittingOps = (examples: Example[], family: OpDef[] = OP_FAMILY) => family.filter((d) => examples.every((e) => opValue(d, e.input[0], e.input[1]) === e.output));

/** A hidden operator a child can find: 2a + b, a × b + a, (a + b) × 2 and the like. */
function hiddenOp(rng: Rng): OpDef {
  const k = randInt(rng, 5);
  if (k <= 1) {
    for (;;) {
      const p = 1 + randInt(rng, 4);
      const q = 1 + randInt(rng, 4);
      if (p !== 1 || q !== 1) return lin(p, q);
    }
  }
  if (k === 2) return pick(rng, [lin(2, -1), lin(3, -1), lin(3, -2), lin(2, 1, 1), lin(1, 2, -1)]);
  if (k === 3) return sumTimes(2 + randInt(rng, 3));
  return pick(rng, [prod(1, 0, 0), prod(0, 1, 0), prod(-1, 0, 0), prod(0, 0, 1), prod(0, 0, 2), prod(0, 0, -1), prod(1, 1, 0)]);
}

/** Examples of a hidden operator that leave exactly one operator of OP_FAMILY. */
function opExamples(rng: Rng, count: number) {
  for (;;) {
    const op = hiddenOp(rng);
    const pairs: [number, number][] = [];
    while (pairs.length < count + 1) {
      const a = 1 + randInt(rng, 9);
      const b = 1 + randInt(rng, 9);
      if (pairs.some(([x, y]) => x === a && y === b)) continue;
      pairs.push([a, b]);
    }
    const examples = pairs.slice(0, count).map(([a, b]) => ({ input: [a, b], output: opValue(op, a, b) }));
    const [qa, qb] = pairs[count];
    const answer = opValue(op, qa, qb);
    if (![...examples.map((e) => e.output), answer].every(whole) || answer > CAP[3]) continue;
    // The question should tell a from b.
    if (qa === qb || pairs.every(([a, b]) => a === b)) continue;
    const fit = fittingOps(examples);
    if (fit.length !== 1 || !sameOp(fit[0], op)) continue;
    return { machine: { kind: "op", op } as Machine, examples, query: [qa, qb], answer };
  }
}

function guessQuestion(rng: Rng, level: Level, seed: number, o: Required<MachineOptions>): GuessQuestion {
  if (level === 3) {
    const { machine, examples, query, answer } = opExamples(rng, Math.max(3, o.examples));
    return { type: "guess", level, seed, machine, examples, query, answer };
  }
  const { machine, examples, query } = machineExamples(rng, level, o.division, o.examples);
  return { type: "guess", level, seed, machine, examples, query: [query], answer: machineValue(machine, [query]) };
}

/** Coefficients a child may write in "a ★ b = □a ± □b". */
export const TEMPLATE_MAX = 20;
export const TEMPLATE_FAMILY: OpDef[] = (() => {
  const out: OpDef[] = [];
  for (let p = 0; p <= TEMPLATE_MAX; p++) for (let q = -TEMPLATE_MAX; q <= TEMPLATE_MAX; q++) out.push(lin(p, q));
  return out;
})();

function buildQuestion(rng: Rng, level: Level, seed: number, o: Required<MachineOptions>): BuildQuestion {
  if (level !== 3) {
    const { machine, examples } = machineExamples(rng, level, o.division, o.examples);
    return { type: "build", level, seed, machine, examples, answer: machine };
  }
  // Level 3: fill in the operator a ★ b = □a ± □b.
  const count = Math.max(3, o.examples);
  for (;;) {
    const p = 1 + randInt(rng, 5);
    const q = (1 + randInt(rng, 5)) * (rng() < 0.35 ? -1 : 1);
    if (p === Math.abs(q) && q > 0 && rng() < 0.7) continue;
    const op = lin(p, q);
    const pairs: [number, number][] = [];
    while (pairs.length < count) {
      const a = 1 + randInt(rng, 9);
      const b = 1 + randInt(rng, 9);
      if (!pairs.some(([x, y]) => x === a && y === b)) pairs.push([a, b]);
    }
    const examples = pairs.map(([a, b]) => ({ input: [a, b], output: opValue(op, a, b) }));
    if (!examples.every((e) => whole(e.output))) continue;
    const fit = fittingOps(examples, TEMPLATE_FAMILY);
    if (fit.length !== 1) continue;
    const machine: Machine = { kind: "op", op };
    return { type: "build", level, seed, machine, examples, answer: machine };
  }
}

/** Operators with squares: a × a − b, a × a + b × b, a × a − a × b, a × a + 2b. */
export const SQUARE_OPS: OpDef[] = [squares(1, 0, 0, 0, -1), squares(1, 1, 0, 0, 0), squares(1, 0, 1, 0, 0), squares(1, 0, 0, 0, 2), squares(1, -1, 0, 0, 0)];

function operatorQuestion(rng: Rng, level: Level, seed: number): OperatorQuestion {
  const small = () => 2 + randInt(rng, 8);
  for (;;) {
    if (level === 1) {
      const p = 1 + randInt(rng, 4);
      const q = 1 + randInt(rng, 4);
      const [a, b] = [small(), small()];
      if (p === q || a === b) continue;
      const op = lin(p, q);
      return { type: "operator", level, seed, op, variant: "plain", a, b, c: 0, answer: opValue(op, a, b) };
    }
    if (level === 2) {
      const k = randInt(rng, 5);
      const op =
        k === 0
          ? sumTimes(2 + randInt(rng, 4))
          : k === 1
            ? diffTimes(2 + randInt(rng, 4))
            : k === 2
              ? pick(rng, [prod(1, 0, 0), prod(0, -1, 0), prod(0, 1, 0)])
              : k === 3
                ? prod(0, 0, pick(rng, [1, 2, 3, -1, -2]))
                : pick(rng, SQUARE_OPS);
      const [a, b] = [small(), small()];
      if (a === b) continue;
      const answer = opValue(op, a, b);
      if (!whole(answer) || answer === 0) continue;
      return { type: "operator", level, seed, op, variant: "plain", a, b, c: 0, answer };
    }
    // Level 3: two operators in a row (some with squares), or the operator backwards.
    const p = 1 + randInt(rng, 3);
    const q = 1 + randInt(rng, 3);
    if (p === q) continue;
    const sq = rng() < 0.4;
    const op = sq ? pick(rng, SQUARE_OPS) : lin(p, q);
    if (sq || rng() < 0.5) {
      const [a, b, c] = [1 + randInt(rng, 6), 1 + randInt(rng, 6), 1 + randInt(rng, 6)];
      const inner = opValue(op, a, b);
      const answer = opValue(op, inner, c);
      // a ★ (b ★ c) must differ, so the brackets matter; every value is whole.
      if (!whole(inner) || !whole(answer) || answer === 0 || answer === opValue(op, a, opValue(op, b, c))) continue;
      // With squares: a × a must be more than 2 × a somewhere, so squaring and doubling differ.
      if (op.s && (a === 2 || inner === 2)) continue;
      return { type: "operator", level, seed, op, variant: "nested", a, b, c, answer };
    }
    const bigP = lin(2 + randInt(rng, 3), q);
    const a = 2 + randInt(rng, 11);
    const b = 1 + randInt(rng, 9);
    return { type: "operator", level, seed, op: bigP, variant: "unknown", a, b, c: opValue(bigP, a, b), answer: a };
  }
}

// ── Missing box ──────────────────────────────────────────────────────────

/** The number a box with this sign must have to take u to w (null if none: not whole, or a do-nothing box). */
export function boxNumber(op: Op, u: number, w: number): number | null {
  const n = op === "+" ? w - u : op === "-" ? u - w : op === "×" ? (u === 0 ? NaN : w / u) : op === "÷" ? (w === 0 ? NaN : u / w) : NaN;
  if (!Number.isInteger(n)) return null;
  return n >= (isMult(op) ? 2 : 1) ? n : null;
}

/** Values next to the hidden box: u going in (from the input, forwards) and w coming out (from the output, backwards). */
export function aroundBox(q: Pick<MissingQuestion, "rule" | "hide" | "input" | "output">): { u: number; w: number } {
  const u = runRule(q.input, q.rule.slice(0, q.hide));
  const w = runRule(q.output, backRule(q.rule.slice(q.hide + 1)));
  return { u, w };
}

function missingQuestion(rng: Rng, level: Level, seed: number, division: boolean): MissingQuestion {
  const steps = level === 1 ? 2 : 3;
  for (;;) {
    const { rule, inputs } = ruleWithInputs(rng, level, steps, division, 2);
    // Level 1 and 2 hide any box (level 2 mostly the middle one); level 3 always a × or ÷ box.
    const mults = rule.map((s, i) => (isMult(s.op) ? i : -1)).filter((i) => i >= 0);
    const hide = level === 3 ? pick(rng, mults) : level === 2 && rng() < 0.6 ? 1 : randInt(rng, steps);
    const input = pick(rng, inputs);
    const output = runRule(input, rule);
    const q = { rule, hide, input, output };
    const { u, w } = aroundBox(q);
    if (boxNumber(rule[hide].op, u, w) !== rule[hide].n || u === w) continue;
    // No zero along the way (a box that takes 0 to 0 says nothing about its number).
    if (trace(input, rule).some((v) => v === 0)) continue;
    return { type: "missing", level, seed, ...q, answer: rule[hide].n };
  }
}

// ── Machines with a condition ────────────────────────────────────────────

export const passesTest = (t: CondTest, x: number) => (t.kind === "even" ? x % 2 === 0 : x > t.k);

/** One pass through a machine with a condition (NaN where a value is not whole). */
export function condRun(q: Pick<CondQuestion, "test" | "yes" | "no">, x: number): number {
  const t = cleanTrace(x, passesTest(q.test, x) ? q.yes : q.no);
  return t ? t[t.length - 1] : NaN;
}

/** The values after each pass: [input, after pass 1, …]. */
export function condTrace(q: Pick<CondQuestion, "test" | "yes" | "no">, x: number, passes: number): number[] {
  const out = [x];
  for (let i = 0; i < passes; i++) out.push(condRun(q, out[i]));
  return out;
}

/** Every whole number 0 … MAX that comes out as `y` after one pass: each branch run backwards gives at most one. */
export function condInputs(q: Pick<CondQuestion, "test" | "yes" | "no">, y: number): number[] {
  const out: number[] = [];
  for (const [rule, want] of [
    [q.yes, true],
    [q.no, false],
  ] as const) {
    const x = runRule(y, backRule(rule));
    if (!whole(x) || passesTest(q.test, x) !== want) continue;
    if (cleanTrace(x, rule) && !out.includes(x)) out.push(x);
  }
  return out.sort((a, b) => a - b);
}

/** A branch: one step at level 1, one or two after. */
function branch(rng: Rng, level: Level, kind: "half" | "grow" | "any"): Rule {
  if (kind === "half") return level === 1 || rng() < 0.4 ? [{ op: "÷", n: 2 }] : [{ op: "÷", n: 2 }, addStep(rng, 1, 9)];
  if (kind === "grow") return level === 1 || rng() < 0.4 ? [rng() < 0.5 ? { op: "×", n: 3 } : addStep(rng, 3, 9)] : [{ op: "×", n: 2 + randInt(rng, 2) }, { op: "+", n: 1 + randInt(rng, 5) }];
  return makeRule(rng, level === 1 ? 1 : 1 + randInt(rng, 2), false);
}

function condQuestion(rng: Rng, level: Level, seed: number): CondQuestion {
  for (;;) {
    const even = level === 1 || rng() < 0.6;
    const test: CondTest = even ? { kind: "even" } : { kind: "more", k: 5 * (2 + randInt(rng, 5)) };
    const [yes, no] = even ? [branch(rng, level, "half"), branch(rng, level, "grow")] : [branch(rng, level, "any"), branch(rng, level, "any")];
    if (yes.length === no.length && yes.every((s, i) => s.op === no[i].op && s.n === no[i].n)) continue;
    const variant = level === 1 ? "once" : level === 2 ? (rng() < 0.5 ? "once" : "twice") : rng() < 0.55 ? "back" : "twice";
    const passes = variant === "twice" ? (level === 3 ? 3 : 2) : 1;
    const input = 1 + randInt(rng, even ? 40 : 60);
    const t = condTrace({ test, yes, no }, input, passes);
    if (!t.every((v) => whole(v) && v <= CAP[level])) continue;
    // Both branches are used along the way when running twice, so the condition matters each time.
    if (variant === "twice" && new Set(t.slice(0, -1).map((v) => passesTest(test, v))).size < 2) continue;
    const output = t[passes];
    if (output === input) continue;
    if (variant === "back") {
      const cands = condInputs({ test, yes, no }, output);
      if (cands.length !== 1 || cands[0] !== input) continue;
      return { type: "cond", level, seed, test, yes, no, variant, passes, input, output, answer: input };
    }
    return { type: "cond", level, seed, test, yes, no, variant, passes, input, output, answer: output };
  }
}

// ── Digit machines ───────────────────────────────────────────────────────

const REV: Step = { op: "rev", n: 0 };
const DSUM: Step = { op: "dsum", n: 0 };
const SQ: Step = { op: "sq", n: 0 };

/** Two-digit inputs whose trace is whole, never reverses a number ending in 0 and stays ≤ cap. */
function digitInputs(rule: Rule, cap: number, lo = 10, hi = 99): number[] {
  const out: number[] = [];
  for (let x = lo; x <= hi; x++) {
    const t = cleanTrace(x, rule);
    if (!t || t[rule.length] > cap) continue;
    if (rule.some((s, i) => s.op === "rev" && t[i] % 10 === 0)) continue;
    out.push(x);
  }
  return out;
}

/** Two-digit numbers that come out as `y` (every one is checked). */
export const digitPreimages = (rule: Rule, y: number) => Array.from({ length: 90 }, (_, i) => i + 10).filter((x) => near(runRule(x, rule), y));

function digitRule(rng: Rng, level: Level): Rule {
  const add = () => addStep(rng, 2, 30);
  const k = randInt(rng, 4);
  const pickOf = (rules: Rule[]) => rules[k];
  if (level === 1) return pickOf([[REV, add()], [{ op: "×", n: 2 + randInt(rng, 3) }, DSUM], [add(), REV], [DSUM, { op: "×", n: 2 + randInt(rng, 4) }]]);
  if (level === 2) return pickOf([[REV, add(), DSUM], [DSUM, SQ, add()], [SQ, REV, add()], [{ op: "×", n: 2 + randInt(rng, 2) }, REV, add()]]);
  // Level 3 (backwards): reverse and an ordinary step.
  return pickOf([[REV, add()], [add(), REV], [REV, { op: "×", n: 2 }], [{ op: "×", n: 2 + randInt(rng, 3) }, REV]]);
}

function digitsQuestion(rng: Rng, level: Level, seed: number): DigitsQuestion {
  for (;;) {
    const rule = digitRule(rng, level);
    const inputs = digitInputs(rule, CAP[level]);
    if (inputs.length < 2) continue;
    const input = pick(rng, inputs);
    const output = runRule(input, rule);
    if (output === input) continue;
    if (level < 3) return { type: "digits", level, seed, variant: "run", rule, input, output, answer: output };
    // Backwards: exactly one two-digit number gives this output.
    const pre = digitPreimages(rule, output);
    if (pre.length !== 1 || pre[0] !== input) continue;
    return { type: "digits", level, seed, variant: "back", rule, input, output, answer: input };
  }
}

const DEFAULTS: Required<MachineOptions> = { examples: 3, division: true };

export function makeMachineQuestion(type: MachineQuestionType, level: Level, seed: number, options: MachineOptions = {}): MachineQuestion {
  const o = { ...DEFAULTS, ...options };
  const rng = mulberry32(seed * 11 + level * 131 + type.length * 17 + (o.division ? 0 : 7) + o.examples * 3);
  switch (type) {
    case "run":
      return runQuestion(rng, level, seed, o.division);
    case "reverse":
      return reverseQuestion(rng, level, seed, o.division);
    case "guess":
      return guessQuestion(rng, level, seed, o);
    case "build":
      return buildQuestion(rng, level, seed, o);
    case "operator":
      return operatorQuestion(rng, level, seed);
    case "missing":
      return missingQuestion(rng, level, seed, o.division);
    case "cond":
      return condQuestion(rng, level, seed);
    case "digits":
      return digitsQuestion(rng, level, seed);
  }
}

// ── Slips ────────────────────────────────────────────────────────────────

export type MachineTag =
  | "right"
  /** Ran the steps in the wrong order (or built them so). */
  | "order"
  /** Left out the last step. */
  | "stopEarly"
  /** One step: read + as × or × as +. */
  | "wrongOp"
  /** Reverse machine: ran it forwards on the output. */
  | "noInvert"
  /** Reverse machine: went from the last step back but did not undo the steps. */
  | "sameOps"
  /** Reverse machine: undid the steps but in the forward order. */
  | "keepOrder"
  /** Guess: took the difference of one example as the rule. */
  | "addOnly"
  /** Guess: took the ratio of one example as the rule. */
  | "timesOnly"
  /** Guess: continued the outputs like a sequence. */
  | "sequence"
  /** Operator: swapped a and b. */
  | "swapped"
  /** Operator: dropped the numbers in front of a and b. */
  | "noCoef"
  /** Operator: multiplied before the bracket. */
  | "precedence"
  /** Operator: (a ★ b) ★ c worked as a ★ (b ★ c). */
  | "nestOrder"
  /** Operator backwards: subtracted but did not divide. */
  | "noDivide"
  /** Build: the machine fits some examples but not all. */
  | "fitsSome"
  /** Missing box: gave a value next to the box, not the box's number. */
  | "gaveValue"
  /** Condition: took the other branch (the test read wrongly). */
  | "wrongBranch"
  /** Operator with squares: a × a worked as 2 × a. */
  | "doubled"
  | "other";

/** The steps of a rule taken in another order: order[i] is the step done i-th. */
export const reorder = (rule: Rule, order: number[]): Rule => order.map((i) => rule[i]);

/** A single pair of steps swapped: their places (0-based, i < j), or null. */
export function swappedPair(order: number[]): [number, number] | null {
  const moved = order.flatMap((k, i) => (k === i ? [] : [i]));
  return moved.length === 2 && order[moved[0]] === moved[1] ? [moved[0], moved[1]] : null;
}

/**
 * Every wrong order of n steps, in the order they are checked: backwards
 * first (the usual slip), then one pair swapped, then any other reorder.
 */
export function wrongOrders(n: number): number[][] {
  const all: number[][] = [];
  const grow = (prefix: number[]) => {
    if (prefix.length === n) {
      if (prefix.some((k, i) => k !== i)) all.push(prefix);
      return;
    }
    for (let k = 0; k < n; k++) if (!prefix.includes(k)) grow([...prefix, k]);
  };
  grow([]);
  const rank = (o: number[]) => (o.every((k, i) => k === n - 1 - i) ? 0 : swappedPair(o) ? 1 : 2);
  return all.sort((x, y) => rank(x) - rank(y));
}

/** The wrong order of the steps that gives this answer to a run question, if any. */
export function orderUsed(q: RunQuestion, value: number): number[] | null {
  if (value === q.answer || q.rule.length < 2) return null;
  return wrongOrders(q.rule.length).find((o) => near(runRule(q.input, reorder(q.rule, o)), value)) ?? null;
}

/** Wrong answers with a known cause, in the order they are checked. */
export function slips(q: NumberQuestion): [MachineTag, number][] {
  const out: [MachineTag, number][] = [];
  const add = (tag: MachineTag, v: number) => {
    if (whole(v)) out.push([tag, v]);
  };
  switch (q.type) {
    case "run": {
      const t = trace(q.input, q.rule);
      if (q.rule.length === 1) {
        const s = q.rule[0];
        if (s.op === "+") add("wrongOp", q.input * s.n);
        if (s.op === "×") add("wrongOp", q.input + s.n);
      } else {
        for (const order of wrongOrders(q.rule.length)) add("order", runRule(q.input, reorder(q.rule, order)));
        add("stopEarly", t[q.rule.length - 1]);
      }
      break;
    }
    case "reverse":
      add("noInvert", runRule(q.output, q.rule));
      if (q.rule.length > 1) {
        add("sameOps", runRule(q.output, [...q.rule].reverse()));
        add("keepOrder", runRule(q.output, q.rule.map(inverse)));
      }
      break;
    case "guess": {
      if (q.machine.kind === "machine") {
        const [e1] = q.examples;
        const x = q.query[0];
        add("addOnly", x + e1.output - e1.input[0]);
        if (e1.input[0] > 0 && e1.output % e1.input[0] === 0) add("timesOnly", (x * e1.output) / e1.input[0]);
        const n = q.examples.length;
        if (n >= 2) add("sequence", 2 * q.examples[n - 1].output - q.examples[n - 2].output);
      } else {
        add("swapped", opValue(q.machine.op, q.query[1], q.query[0]));
      }
      break;
    }
    case "missing": {
      const { u, w } = aroundBox(q);
      const s = q.rule[q.hide];
      add("gaveValue", w);
      add("gaveValue", u);
      // The boxes after the hidden one run forwards on the output, not backwards.
      const fwd = boxNumber(s.op, u, runRule(q.output, q.rule.slice(q.hide + 1)));
      if (fwd !== null) add("noInvert", fwd);
      break;
    }
    case "cond": {
      const other = (x: number) => {
        const t = cleanTrace(x, passesTest(q.test, x) ? q.no : q.yes);
        return t ? t[t.length - 1] : NaN;
      };
      if (q.variant === "back") {
        add("noInvert", condRun(q, q.output));
        // The other branch backwards.
        const wrong = runRule(q.output, backRule(passesTest(q.test, q.answer) ? q.no : q.yes));
        add("wrongBranch", wrong);
        break;
      }
      // The first pass through the other branch, the rest right.
      const first = other(q.input);
      add("wrongBranch", whole(first) ? condTrace(q, first, q.passes - 1)[q.passes - 1] : NaN);
      if (q.passes > 1) add("stopEarly", condTrace(q, q.input, q.passes)[q.passes - 1]);
      break;
    }
    case "digits": {
      if (q.variant === "back") {
        add("noInvert", runRule(q.output, q.rule));
        break;
      }
      // Stopping a box early is named first: with digit boxes it can match a reordering by chance.
      add("stopEarly", trace(q.input, q.rule)[q.rule.length - 1]);
      for (const order of wrongOrders(q.rule.length)) add("order", runRule(q.input, reorder(q.rule, order)));
      break;
    }
    case "operator": {
      const { op, a, b, c } = q;
      // a × a read as 2 × a (and b × b as 2 × b).
      const dbl: OpDef | null = op.s || op.t ? { ...op, s: 0, t: 0, p: op.p + 2 * (op.s ?? 0), q: op.q + 2 * (op.t ?? 0) } : null;
      if (dbl && q.variant === "plain") add("doubled", opValue(dbl, a, b));
      if (dbl && q.variant === "nested") add("doubled", opValue(dbl, opValue(dbl, a, b), c));
      if (q.variant === "plain") {
        if (op.form === "sumTimes") add("precedence", a + b * op.p);
        else if (op.form === "diffTimes") add("precedence", a - b * op.p);
        add("swapped", opValue(op, b, a));
        if (op.form === "lin" && !dbl) add("noCoef", a + Math.sign(op.q) * b);
      } else if (q.variant === "nested") {
        add("nestOrder", opValue(op, a, opValue(op, b, c)));
        add("stopEarly", opValue(op, a, b));
        add("swapped", opValue(op, c, opValue(op, a, b)));
      } else {
        add("noDivide", c - op.q * b);
        const s = (c - op.p * b) / op.q;
        add("swapped", s);
      }
      break;
    }
  }
  return out;
}

/** Which slip an answer is, if any. */
export function machineMistake(q: NumberQuestion, value: number): MachineTag {
  if (value === q.answer) return "right";
  for (const [tag, v] of slips(q)) if (v !== q.answer && v === value) return tag;
  return "other";
}

/** Which slip a built machine is, if any. Any machine that fits every example is right. */
export function buildMistake(q: BuildQuestion, m: Machine): MachineTag {
  if (q.examples.every((e) => fits(m, e))) return "right";
  if (m.kind === "machine" && q.machine.kind === "machine") {
    const rev: Machine = { kind: "machine", rule: [...q.machine.rule].reverse() };
    if (m.rule.length > 1 && sameRule(m, rev)) return "order";
  }
  if (m.kind === "op" && q.machine.kind === "op" && m.op.p === q.machine.op.q && m.op.q === q.machine.op.p) return "swapped";
  if (q.examples.some((e) => fits(m, e))) return "fitsSome";
  return "other";
}

// ── Links ────────────────────────────────────────────────────────────────

const LETTER: Record<Op, string> = { "+": "a", "-": "s", "×": "m", "÷": "d", rev: "r", dsum: "g", sq: "q" };
const OP_OF: Record<string, Op> = { a: "+", s: "-", m: "×", d: "÷", r: "rev", g: "dsum", q: "sq" };

/** "m2.a3" for ×2 → +3; "o2_-1" for a ★ b = 2a − b. */
export function encodeMachine(m: Machine): string {
  if (m.kind === "op") return `o${m.op.p}_${m.op.q}`;
  return m.rule.map((s) => `${LETTER[s.op]}${s.n}`).join(".");
}

export function decodeMachine(s: string): Machine | null {
  const o = /^o(-?\d+)_(-?\d+)$/.exec(s);
  if (o) return { kind: "op", op: lin(Number(o[1]), Number(o[2])) };
  const rule = decodeRule(s);
  return rule ? { kind: "machine", rule } : null;
}

export function decodeRule(s: string): Rule | null {
  const parts = s.split(".");
  if (!parts.length || parts.length > 4) return null;
  const rule: Rule = [];
  for (const p of parts) {
    const m = /^([asmdrgq])(\d{1,3})$/.exec(p);
    if (!m) return null;
    rule.push({ op: OP_OF[m[1]], n: Number(m[2]) });
  }
  return rule;
}
