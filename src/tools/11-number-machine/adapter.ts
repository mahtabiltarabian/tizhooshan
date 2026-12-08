// Tool 11 in practice sessions: grading and three-step hints (the light
// data, types and tag words, is in practice.ts).
// The response is what the panel checks: a number for run, reverse, guess
// and operator questions; the machine the child built for "build"
// ({kind: "machine", rule} or {kind: "op", op}); and for "sort" a number,
// or the index of the chosen option in pass and program questions.
// Practice questions use the tool's default knobs (3 examples, ÷ allowed).

import { aroundBox, buildMistake, inverse, machineMistake, makeMachineQuestion, passesTest, type Level, type Machine, type MachineQuestionType, type Op, type OpForm } from "@/generators/number-machine";
import { isChoice, makeSortQuestion, sortMistake } from "@/generators/sorting";
import type { ToolAdapter } from "@/practice/adapter";
import { fa } from "@/tools/registry";
import { ltr as oneLine } from "@/practice/text";
import { ltr, stepFa } from "./format";
import { answerFa, branchEnds, machineHow, testOfFa } from "./MachineTryPanel";
import { NUMBER_MACHINE_PRACTICE } from "./practice";
import { sortAnswerFa, sortHow } from "./Sorting";

type Type = MachineQuestionType | "sort";

const OPS: readonly Op[] = ["+", "-", "×", "÷"];
const FORMS: readonly OpForm[] = ["lin", "sumTimes", "diffTimes", "prod"];
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** The built machine from JSON, or null when it is not one. */
function asMachine(r: unknown): Machine | null {
  if (!r || typeof r !== "object") return null;
  const m = r as { kind?: unknown; rule?: unknown; op?: unknown };
  if (m.kind === "machine" && Array.isArray(m.rule) && m.rule.length > 0) {
    const ok = m.rule.every((s: { op?: unknown; n?: unknown }) => !!s && OPS.includes(s.op as Op) && num(s.n));
    return ok ? { kind: "machine", rule: m.rule.map((s: { op: Op; n: number }) => ({ op: s.op, n: s.n })) } : null;
  }
  if (m.kind === "op" && m.op && typeof m.op === "object") {
    const o = m.op as Record<string, unknown>;
    if (!FORMS.includes(o.form as OpForm) || (o.r !== 0 && o.r !== 1) || ![o.p, o.q, o.c].every(num)) return null;
    return { kind: "op", op: { form: o.form as OpForm, r: o.r, p: o.p as number, q: o.q as number, c: o.c as number } };
  }
  return null;
}

function grade(type: string, level: number, seed: number, response: unknown): string {
  if (type === "sort") return num(response) ? sortMistake(makeSortQuestion(level as Level, seed), response) : "other";
  const q = makeMachineQuestion(type as MachineQuestionType, level as Level, seed);
  if (q.type === "build") {
    const m = asMachine(response);
    return m ? buildMistake(q, m) : "other";
  }
  return num(response) ? machineMistake(q, response) : "other";
}

const NUDGE: Record<Type, string> = {
  run: "عدد را مرحله به مرحله، از چپ به راست، از ماشین رد کن.",
  reverse: "برای پیدا کردن ورودی، ماشین را برعکس راه بینداز.",
  guess: "قانون باید با همه مثال‌های جدول جور باشد، نه فقط با یکی.",
  build: "قانون باید با همه مثال‌های جدول جور باشد، نه فقط با یکی.",
  operator: "★ فقط یک قانون است؛ عددها را جای a و b در آن بگذار.",
  missing: "جعبه گمشده از دو طرف معلوم می‌شود: از ورودی جلو برو و از خروجی عقب برگرد.",
  cond: "ماشین شرطی اول عدد را می‌سنجد، بعد فقط یکی از دو راه را می‌رود.",
  digits: "جعبه‌های رقمی با رقم‌های عدد کار می‌کنند؛ هر جعبه را جدا حساب کن.",
  sort: "کار را گام‌به‌گام روی کاغذ انجام بده، بی‌عجله.",
};

const RULE: Record<Type, string> = {
  run: "ترتیب مرحله‌ها مهم است: اول مرحله اول، بعد دومی، و همین‌طور تا آخر.",
  reverse: "از آخرین مرحله شروع کن و هر کار را برعکس کن: جمع با تفریق، ضرب با تقسیم.",
  guess: "مثال‌ها را با هم مقایسه کن: اگر خروجی به اندازه ورودی زیاد شود، ماشین فقط جمع یا تفریق دارد؛ اگر بیشتر، ضرب هم دارد.",
  build: "مثال‌ها را با هم مقایسه کن: اگر خروجی به اندازه ورودی زیاد شود، ماشین فقط جمع یا تفریق دارد؛ اگر بیشتر، ضرب هم دارد. ماشینت را روی همه مثال‌ها امتحان کن.",
  operator: "a عدد سمت چپ ★ است و b عدد سمت راست؛ «a × a» یعنی a ضرب در خودش. اگر پرانتز هست، اول داخل آن را حساب کن.",
  missing: "عددی که وارد جعبه می‌شود و عددی که بیرون می‌آید را پیدا کن؛ بعد ببین با علامت جعبه، کدام عدد یکی را به دیگری می‌برد.",
  cond: "هر بار که عددی وارد ماشین می‌شود، دوباره شرط را بسنج. برای پیدا کردن ورودی، هر دو راه را برعکس برو و ببین جواب کدام راه با شرطش جور است.",
  digits: "«مقلوب» رقم‌ها را از آخر به اول می‌نویسد، «جمع رقم‌ها» رقم‌های عدد را با هم جمع می‌کند و «× خودش» عدد را در خودش ضرب می‌کند. هر جعبه روی عددی کار می‌کند که همان لحظه به آن رسیده.",
  sort: "در یک دور، از چپ به راست هر دو جعبه همسایه را مقایسه کن و اگر چپی بزرگ‌تر بود جایشان را عوض کن. در برنامه، دستورهای داخل تکرار را هر بار به همان ترتیب انجام بده.",
};

function firstStep(type: string, level: number, seed: number): string {
  if (type === "sort") {
    const q = makeSortQuestion(level as Level, seed);
    switch (q.variant) {
      case "loop":
        return q.theme === "robot"
          ? `گام اول: یک دور برنامه را انجام بده؛ ربات چند خانه جلو و چند خانه عقب می‌رود؟ از خانه ${fa(q.start)} شروع کن.`
          : `گام اول: دستورهای دور اول را یکی‌یکی روی ${fa(q.start)} انجام بده.`;
      case "pass":
      case "swaps":
        return `گام اول: دو جعبه اول (${fa(q.row[0])} و ${fa(q.row[1])}) را مقایسه کن: جابه‌جا می‌شوند یا نه؟`;
      case "passes":
        return "گام اول: یک دور کامل را انجام بده و ردیف تازه را بنویس؛ بعد ببین مرتب شده یا نه.";
      case "minSwaps":
        return "گام اول: جفت‌هایی را پیدا کن که عدد بزرگ‌تر سمت چپ عدد کوچک‌تر است.";
      case "program":
        return `گام اول: برنامه ۱ را روی ${fa(q.start)} اجرا کن و ببین به ${fa(q.target)} می‌رسد یا نه.`;
    }
  }
  const q = makeMachineQuestion(type as MachineQuestionType, level as Level, seed);
  switch (q.type) {
    case "run":
      return `گام اول: ${fa(q.input)} را به مرحله اول (${ltr(stepFa(q.rule[0]))}) بده.`;
    case "reverse": {
      const last = q.rule[q.rule.length - 1];
      return `گام اول: از خروجی ${fa(q.output)} شروع کن و برعکسِ مرحله آخر را انجام بده: ${ltr(stepFa(inverse(last)))}.`;
    }
    case "guess":
    case "build":
      if (q.machine.kind === "op") return "گام اول: در مثال اول، خروجی را با a + b و با a × b مقایسه کن؛ کدام نزدیک‌تر است؟";
      return q.examples.length > 1
        ? "گام اول: مثال اول و دوم را کنار هم بگذار: ورودی چقدر بیشتر شد و خروجی چقدر؟"
        : "گام اول: ببین خروجی مثال اول از ورودی‌اش چقدر بیشتر یا چند برابر است.";
    case "missing": {
      const before = q.rule.slice(0, q.hide);
      return before.length
        ? `گام اول: ${fa(q.input)} را از ${before.length === 1 ? "جعبه" : `${fa(before.length)} جعبه`} پیش از جعبه گمشده رد کن تا ببینی چه عددی وارد آن می‌شود.`
        : `گام اول: جعبه گمشده اولین جعبه است و ${fa(q.input)} وارد آن می‌شود. حالا از خروجی ${fa(q.output)} عقب برگرد تا ببینی چه عددی از آن بیرون آمده.`;
    }
    case "cond":
      if (q.variant === "back") return `گام اول: ${fa(q.output)} را از راه «${branchEnds(q.test, true)[0]}» برعکس برو و ببین عددی که می‌رسی با شرط جور است یا نه؛ بعد راه دیگر را.`;
      return `گام اول: ${fa(q.input)} ${testOfFa(q.test, q.input)}؛ پس از راه «${branchEnds(q.test, passesTest(q.test, q.input))[0]}» می‌رود.`;
    case "digits":
      return q.variant === "back"
        ? "گام اول: از خروجی شروع کن و برعکسِ جعبه آخر را انجام بده (برعکسِ «مقلوب» خودش است)."
        : `گام اول: ${fa(q.input)} را به جعبه اول (${ltr(stepFa(q.rule[0]))}) بده.`;
    case "operator":
      if (q.variant === "nested") return "گام اول: فقط داخل پرانتز را حساب کن؛ عدد اول جای a و عدد دوم جای b.";
      if (q.variant === "unknown") return "گام اول: □ را جای a بگذار و عدد داده‌شده را جای b؛ حالا یک معادله ساده داری.";
      return "گام اول: در قانون، عدد سمت چپ ★ را جای a و عدد سمت راست را جای b بگذار.";
  }
}

/** The answer when it is one number (a hint must not show it), else null. */
function numberAnswer(type: string, level: number, seed: number): number | null {
  if (type === "sort") {
    const q = makeSortQuestion(level as Level, seed);
    return isChoice(q) ? null : q.answer;
  }
  const q = makeMachineQuestion(type as MachineQuestionType, level as Level, seed);
  return q.type === "build" ? null : q.answer;
}

/** Used when a number of this question's first step happens to equal the answer. */
const PLAIN_STEP: Record<Type, string> = {
  run: "گام اول: ورودی را به مرحله اول بده و جوابش را زیر آن بنویس.",
  reverse: "گام اول: از خروجی شروع کن و برعکسِ مرحله آخر را روی آن انجام بده.",
  guess: "گام اول: مثال اول و دوم را کنار هم بگذار: ورودی چقدر بیشتر شد و خروجی چقدر؟",
  build: "گام اول: مثال اول و دوم را کنار هم بگذار: ورودی چقدر بیشتر شد و خروجی چقدر؟",
  operator: "گام اول: در قانون، عدد سمت چپ ★ را جای a و عدد سمت راست را جای b بگذار.",
  missing: "گام اول: از ورودی تا جعبه گمشده جلو برو.",
  cond: "گام اول: ببین ورودی با شرط ماشین جور است یا نه.",
  digits: "گام اول: فقط جعبه اول را حساب کن و عدد وسط راه را بنویس.",
  sort: "گام اول: فقط اولین کار را انجام بده و نتیجه را بنویس؛ بعد سراغ کار بعدی برو.",
};

const showsNumber = (s: string, v: number) => (s.match(/[۰-۹]+/g) ?? ([] as string[])).includes(fa(Math.abs(v)));

/** The tool's working, with its equations kept on one line (format.ts's ltr() does not join the spaces). */
const keepLines = (s: string) => s.replace(/⁦([^⁩]*)⁩/g, (_, x: string) => oneLine(x));

/** The answer, named so it reads without the question beside it. */
function answerLine(type: string, level: number, seed: number): { head: string; how: string } {
  if (type === "sort") {
    const q = makeSortQuestion(level as Level, seed);
    const a = sortAnswerFa(q);
    const head =
      q.variant === "loop"
        ? q.theme === "robot"
          ? `جواب: ربات روی خانه ${a} است.`
          : `جواب: در پایان عدد ${a} داریم.`
        : q.variant === "swaps"
          ? `جواب: ${a} جابه‌جایی.`
          : q.variant === "passes"
            ? `جواب: بعد از ${a} دور.`
            : q.variant === "minSwaps"
              ? `جواب: ${a} حرکت.`
              : `جواب: ${a}.`;
    const how = sortHow(q);
    // Many pairs make the tool's line too long for the report card: the count and the reason, without the list.
    if (q.variant === "minSwaps" && keepLines(`${head} ${how}`).length > 300)
      return { head, how: `${fa(q.answer)} جفت هست که عدد بزرگ‌ترش سمت چپ عدد کوچک‌تر است. هر جابه‌جایی دو همسایه فقط یک جفت را درست می‌کند، پس دقیقاً ${fa(q.answer)} حرکت لازم است.` };
    return { head, how };
  }
  const q = makeMachineQuestion(type as MachineQuestionType, level as Level, seed);
  const how = machineHow(q);
  switch (q.type) {
    case "run":
      return { head: `جواب: خروجی ${fa(q.answer)} است.`, how };
    case "reverse":
      return { head: `جواب: ورودی ${fa(q.answer)} بود.`, how };
    case "guess":
      return q.machine.kind === "op"
        ? { head: `جواب: ${ltr(`${fa(q.query[0])} ★ ${fa(q.query[1])} = ${fa(q.answer)}`)}.`, how }
        : { head: `جواب: ${fa(q.query[0])} به ${fa(q.answer)} تبدیل می‌شود.`, how };
    case "build":
      return { head: `جواب: ${q.answer.kind === "op" ? "قانون" : "ماشین"} ${answerFa(q)} (هر ${q.answer.kind === "op" ? "قانونی" : "ماشینی"} که با همه مثال‌ها جور باشد درست است).`, how };
    case "missing": {
      const { u, w } = aroundBox(q);
      return { head: `جواب: در جعبه ${ltr(`${stepFa(q.rule[q.hide])}`)} است (این جعبه ${fa(u)} را به ${fa(w)} می‌برد).`, how };
    }
    case "cond":
      return { head: q.variant === "back" ? `جواب: ورودی ${fa(q.answer)} بود.` : `جواب: در پایان ${fa(q.answer)} بیرون می‌آید.`, how };
    case "digits":
      return { head: q.variant === "back" ? `جواب: ورودی ${fa(q.answer)} بود.` : `جواب: خروجی ${fa(q.answer)} است.`, how };
    case "operator": {
      const lhs = q.variant === "plain" ? `${fa(q.a)} ★ ${fa(q.b)}` : q.variant === "nested" ? `(${fa(q.a)} ★ ${fa(q.b)}) ★ ${fa(q.c)}` : "□";
      return { head: `جواب: ${ltr(`${lhs} = ${fa(q.answer)}`)}.`, how: `${how}.` };
    }
  }
}

/** The answer and the tool's own working; only the answer when that is too long for the report card. */
function solution(type: string, level: number, seed: number): string {
  const { head, how } = answerLine(type, level, seed);
  const full = keepLines(`${head} ${how}`);
  return full.length <= 300 ? full : keepLines(head);
}

export const NUMBER_MACHINE_ADAPTER: ToolAdapter = {
  ...NUMBER_MACHINE_PRACTICE,
  version: "number-machine@2",
  grade,
  hints: (type, level, seed) => {
    const step = firstStep(type, level, seed);
    const answer = numberAnswer(type, level, seed);
    return [NUDGE[type as Type], RULE[type as Type], answer !== null && showsNumber(step, answer) ? PLAIN_STEP[type as Type] : step];
  },
  solution,
};
