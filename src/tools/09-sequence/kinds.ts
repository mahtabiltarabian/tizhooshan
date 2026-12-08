// What each kind of sequence is, in plain words for 10–12 year olds: the
// rule, the formula, a quick trick, and how to solve one step by step. Used by
// "show me" (rule first, then the solving) and by the try-it type list.

import { diffsOf, letterAt, PRIMES, type SequenceKind, type SequenceQuestion } from "@/generators/sequence";
import { fa } from "@/tools/registry";
import { ltr, numFa, signedFa, stepFa, termFa } from "./Train";

export interface KindInfo {
  /** Name in the type list. */
  name: string;
  /** One sentence: what makes this kind. */
  def: string;
  /** The formula, written left to right. */
  formula: string;
  /** A short trick for spotting or solving it. */
  trick: string;
  /** A tiny worked sample, e.g. "۲، ۵، ۸، ۱۱، …" */
  sample: string;
}

export const KIND_INFO: Record<SequenceKind, KindInfo> = {
  arithmetic: {
    name: "حسابی (هر بار یک عدد ثابت جمع یا کم)",
    def: "هر جمله با یک عدد ثابت (گام) از جمله قبلی بیشتر یا کمتر است.",
    formula: "جمله n‌ام = جمله اول + (n − ۱) × گام",
    trick: "اختلاف دو جمله پشت سر هم را بنویس؛ اگر همه اختلاف‌ها یکی بود، حسابی است.",
    sample: "۲، ۵، ۸، ۱۱، ۱۴ (گام +۳)",
  },
  geometric: {
    name: "هندسی (هر بار ضرب یا تقسیم در یک عدد)",
    def: "هر جمله چند برابر جمله قبلی است (یا بر یک عدد ثابت تقسیم می‌شود).",
    formula: "جمله بعدی = جمله قبلی × نسبت",
    trick: "اگر اختلاف‌ها خیلی زود بزرگ شدند، تقسیم کن: جمله دوم ÷ جمله اول = نسبت.",
    sample: "۳، ۶، ۱۲، ۲۴، ۴۸ (هر بار ×۲)",
  },
  alternate: {
    name: "یکی‌درمیان (دو دنباله درهم)",
    def: "جمله‌های اول، سوم، پنجم، … یک دنباله‌اند و جمله‌های دوم، چهارم، ششم، … یک دنباله دیگر.",
    formula: "دنباله ● = جمله‌های فرد، دنباله ▲ = جمله‌های زوج؛ هر کدام قانون خودش را دارد",
    trick: "اگر عددها بالا و پایین می‌پرند، یکی‌درمیان بخوان و دو ردیف جدا بنویس.",
    sample: "۱، ۲۰، ۳، ۱۷، ۵، ۱۴ (● +۲ و ▲ −۳)",
  },
  second: {
    name: "اختلاف دوم (اختلاف‌ها خودشان رشد می‌کنند)",
    def: "اختلاف‌ها ثابت نیستند، ولی اختلافِ اختلاف‌ها ثابت است.",
    formula: "اختلاف بعدی = اختلاف قبلی + اختلاف دوم؛ جمله بعدی = جمله قبلی + اختلاف بعدی",
    trick: "یک ردیف اختلاف بنویس، زیرش یک ردیف دیگر؛ وقتی ردیف دوم ثابت شد، از پایین به بالا برگرد.",
    sample: "۱، ۲، ۴، ۷، ۱۱ (اختلاف‌ها ۱، ۲، ۳، ۴)",
  },
  additive: {
    name: "جمع دو قبلی (مثل فیبوناچی)",
    def: "هر جمله، جمع دو جمله قبل از خودش است.",
    formula: "جمله بعدی = جمله قبلی + جمله قبل از آن",
    trick: "دو عدد پشت سر هم را جمع کن و با عدد بعدی مقایسه کن.",
    sample: "۱، ۱، ۲، ۳، ۵، ۸، ۱۳",
  },
  triangular: {
    name: "عددهای مثلثی",
    def: "تعداد دانه‌هایی که یک مثلث می‌سازند: ۱، ۱+۲، ۱+۲+۳، …",
    formula: "عدد مثلثی n‌ام = ۱ + ۲ + … + n = n × (n + ۱) ÷ ۲",
    trick: "اختلاف‌ها یکی‌یکی زیاد می‌شوند: +۲، +۳، +۴، …",
    sample: "۱، ۳، ۶، ۱۰، ۱۵، ۲۱",
  },
  powers: {
    name: "مربع و مکعب",
    def: "عددهای پشت سر هم به توان ۲ (مربع) یا به توان ۳ (مکعب).",
    formula: "مربع: n × n = n² ؛ مکعب: n × n × n = n³",
    trick: "ببین هر جمله مربع کدام عدد است: ۴۹ = ۷ × ۷. در مربع‌ها اختلاف‌ها عددهای فردند: ۳، ۵، ۷، …",
    sample: "۱، ۴، ۹، ۱۶، ۲۵ یا ۱، ۸، ۲۷، ۶۴",
  },
  twoOps: {
    name: "دو عمل نوبتی (مثلاً ×۲ بعد +۳)",
    def: "دو عمل به نوبت انجام می‌شوند: اول یکی، بعد دیگری، باز اولی، …",
    formula: "جمله ۲ = جمله ۱ (عمل الف)، جمله ۳ = جمله ۲ (عمل ب)، جمله ۴ = جمله ۳ (عمل الف)، …",
    trick: "روی هر پرش بنویس چه شد (×۲؟ +۳؟)؛ پرش‌های یکی‌درمیان باید شبیه هم باشند.",
    sample: "۱، ۲، ۵، ۱۰، ۱۳، ۲۶ (×۲، +۳، ×۲، +۳، …)",
  },
  primes: {
    name: "عددهای اول",
    def: "عددی اول است که فقط بر ۱ و خودش بخش‌پذیر باشد؛ عددهای اول پشت سر هم بدون جا انداختن.",
    formula: "۲، ۳، ۵، ۷، ۱۱، ۱۳، ۱۷، ۱۹، ۲۳، ۲۹، ۳۱، …",
    trick: "عدد بعدی را امتحان کن: بر ۲، ۳، ۵ یا ۷ بخش‌پذیر است؟ اگر بود، اول نیست؛ برو سراغ بعدی.",
    sample: "۷، ۱۱، ۱۳، ۱۷، ۱۹",
  },
  digits: {
    name: "الگوی رقم‌ها",
    def: "هر جمله همان جمله قبلی است که یک رقم تازه کنارش (سمت راست عدد) نوشته شده.",
    formula: "جمله بعدی = جمله قبلی × ۱۰ + رقم تازه",
    trick: "رقم آخر هر عدد را جدا بنویس؛ رقم‌های آخر خودشان یک الگوی ساده دارند (ثابت، یکی‌یکی بالا یا پایین).",
    sample: "۱، ۱۲، ۱۲۳، ۱۲۳۴ یا ۷، ۷۷، ۷۷۷",
  },
  letters: {
    name: "حرفی (حرف‌های الفبا)",
    def: "به‌جای عدد، حرف‌های الفبای فارسی آمده‌اند؛ هر حرف یک شماره دارد: ا = ۱، ب = ۲، پ = ۳، …",
    formula: "حرف ← شماره‌اش در الفبا؛ قانون را روی شماره‌ها پیدا کن؛ شماره ← حرف",
    trick: "زیر هر حرف شماره‌اش را بنویس؛ بعد مثل یک دنباله عددی حلش کن.",
    sample: "ب، ت، ج، ح (شماره‌ها ۲، ۴، ۶، ۸)",
  },
};

/** Words for the extra try types. */
export const EXTRA_INFO: Record<"mixed" | "all" | "cycle" | "nth", KindInfo> = {
  mixed: {
    name: "به ترتیب سطح",
    def: "سطح ۱ حسابی و حرفی، سطح ۲ هندسی و یکی‌درمیان، سطح ۳ اختلاف دوم و جمع دو قبلی.",
    formula: "اول اختلاف‌ها را بنویس؛ ثابت نبود؟ نسبت، یکی‌درمیان یا اختلاف دوم را امتحان کن",
    trick: "همیشه با اختلاف‌ها شروع کن؛ بیشتر دنباله‌ها همان‌جا لو می‌روند.",
    sample: "هر بار یک نوع",
  },
  all: {
    name: "همه انواع (قاطی، مثل آزمون)",
    def: "هر نوعی ممکن است بیاید: حسابی، هندسی، مربع، عدد اول، دو عمل نوبتی، الگوی رقم‌ها، …",
    formula: "۱. اختلاف‌ها ۲. نسبت‌ها ۳. یکی‌درمیان ۴. اختلاف دوم ۵. عددهای آشنا (مربع، اول، مثلثی)",
    trick: "این پنج قدم را به ترتیب امتحان کن؛ اولی که با همه جمله‌ها جور شد، قانون است.",
    sample: "هر بار یک نوع",
  },
  cycle: {
    name: "تکرار و باقیمانده",
    def: "چند خانه پشت سر هم تکرار می‌شوند (یک دور).",
    formula: "خانه N: N را بر طول دور تقسیم کن؛ باقیمانده جای خانه در دور است (باقیمانده ۰ = خانه آخر دور)",
    trick: "همه خانه‌ها را نشمار؛ فقط باقیمانده مهم است.",
    sample: "● ▲ ■ ● ▲ ■ …",
  },
  nth: {
    name: "جمله nام",
    def: "در یک دنباله حسابی، جمله خیلی دور را بدون نوشتن همه جمله‌ها پیدا کن.",
    formula: "جمله n‌ام = جمله اول + (n − ۱) × گام",
    trick: "از جمله اول تا جمله n‌ام، n − ۱ جهش است، نه n جهش.",
    sample: "۳، ۷، ۱۱، … جمله ۲۰ = ۳ + ۱۹ × ۴ = ۷۹",
  },
};

export const infoOf = (t: SequenceKind | keyof typeof EXTRA_INFO): KindInfo => (t in KIND_INFO ? KIND_INFO[t as SequenceKind] : EXTRA_INFO[t as keyof typeof EXTRA_INFO]);

const list = (xs: number[]) => xs.map((v) => ltr(signedFa(v))).join("، ");

/**
 * Solving a question step by step: what to write down first, what it shows,
 * and the last step that gives the answer. The gap is shown as "؟".
 */
export function solveSteps(q: SequenceQuestion): string[] {
  const t = q.terms;
  const i = q.blank;
  const x = q.answer;
  const r = q.rule;
  const shown = t.map((v, k) => (k === i ? "؟" : termFa(v, q.letters))).join("، ");
  const out: string[] = [`دنباله را بخوان: ${shown}.`];
  const known = (k: number) => k !== i && k >= 0 && k < t.length;
  if (q.letters) out.push(`شماره حرف‌ها در الفبا: ${t.map((v, k) => (k === i ? "؟" : fa(v))).join("، ")}.`);
  switch (r.kind) {
    case "step":
      if (r.op === "+") {
        out.push(`اختلاف دو جمله پشت سر هم همیشه ${ltr(signedFa(r.by))} است؛ پس دنباله حسابی است و گامش ${ltr(signedFa(r.by))}.`);
        out.push(`با فرمول: جمله ${fa(i + 1)}‌ام = ${ltr(`${numFa(t[0])} + (${fa(i + 1)} − ۱) × ${numFa(r.by)} = ${numFa(x)}`)}.`);
      } else {
        out.push(`اختلاف‌ها ثابت نیستند، ولی هر جمله ${r.op === "×" ? `${fa(r.by)} برابر جمله قبلی است` : `جمله قبلی تقسیم بر ${fa(r.by)} است`}؛ پس دنباله هندسی است.`);
        out.push(known(i - 1) ? `جای خالی: ${ltr(`${fa(t[i - 1])} ${r.op} ${fa(r.by)} = ${fa(x)}`)}.` : `جای خالی: ${ltr(`${fa(t[i + 1])} ${r.op === "×" ? "÷" : "×"} ${fa(r.by)} = ${fa(x)}`)}.`);
      }
      break;
    case "grow": {
      const d = diffsOf(t);
      if (q.type === "triangular") {
        const o = r.first - 1;
        out.push(`اختلاف‌ها ${list(d)} هستند: هر بار یکی بیشتر. این‌ها عددهای مثلثی‌اند.`);
        out.push(`جمله ${fa(i + 1)}‌ام عدد مثلثی شماره ${fa(o + i)} است: ${ltr(`${fa(o + i)} × ${fa(o + i + 1)} ÷ ۲ = ${fa(x)}`)}.`);
      } else {
        out.push(`ردیف اختلاف‌ها: ${list(d)}؛ ثابت نیستند.`);
        out.push(`ردیف اختلاف دوم: همیشه ${ltr(signedFa(r.growth))}. پس هر اختلاف ${fa(Math.abs(r.growth))} تا ${r.growth > 0 ? "بیشتر" : "کمتر"} از قبلی است.`);
        out.push(known(i - 1) ? `جای خالی: ${ltr(`${numFa(t[i - 1])} ${d[i - 1] < 0 ? "−" : "+"} ${fa(Math.abs(d[i - 1]))} = ${numFa(x)}`)}.` : `جای خالی: ${ltr(`${numFa(t[i + 1])} − ${numFa(d[i])} = ${numFa(x)}`)}.`);
      }
      break;
    }
    case "sum2":
      out.push("اختلاف‌ها ثابت نیستند؛ دو جمله پشت سر هم را جمع کن: جمعشان جمله بعدی است.");
      out.push(i >= 2 ? `جای خالی: ${ltr(`${fa(t[i - 2])} + ${fa(t[i - 1])} = ${fa(x)}`)}.` : `جای خالی: ${ltr(`${fa(t[i + 1])} − ${fa(t[i - 1])} = ${fa(x)}`)}.`);
      break;
    case "alt": {
      const own = i % 2 === 0 ? r.a : r.b;
      out.push(`یکی‌درمیان بخوان. ● (جمله‌های فرد): گام ${ltr(stepFa(r.a.op, r.a.by))}؛ ▲ (جمله‌های زوج): گام ${ltr(stepFa(r.b.op, r.b.by))}.`);
      out.push(`جای خالی جمله ${fa(i + 1)}‌ام است، پس مال دنباله ${i % 2 === 0 ? "●" : "▲"} است.`);
      out.push(
        known(i - 2)
          ? `جای خالی: ${ltr(`${numFa(t[i - 2])} ${own.op === "+" ? (own.by < 0 ? "−" : "+") : own.op} ${fa(Math.abs(own.by))} = ${numFa(x)}`)}${q.letters ? ` ← «${letterAt(x)}»` : ""}.`
          : `یک گام به عقب از جمله ${fa(i + 3)}‌ام: ${ltr(`${numFa(t[i + 2])} ${own.op === "+" ? (own.by < 0 ? "+" : "−") : "÷"} ${fa(Math.abs(own.by))} = ${numFa(x)}`)}${q.letters ? ` ← «${letterAt(x)}»` : ""}.`,
      );
      break;
    }
    case "power": {
      const sym = r.p === 2 ? "²" : "³";
      const k0 = t.findIndex((_, k) => k !== i);
      out.push(`هر جمله ${r.p === 2 ? "مربع" : "مکعب"} یک عدد است: ${t.flatMap((v, k) => (k === i ? [] : [`${fa(v)} = ${fa(r.from + k)}${sym}`])).slice(0, 3).join("، ")}، …`);
      out.push(`عددها پشت سر هم‌اند (${fa(r.from + k0)}، ${fa(r.from + k0 + 1)}، …). پس جای خالی ${fa(r.from + i)}${sym} است: ${ltr(Array(r.p).fill(fa(r.from + i)).join(" × ") + ` = ${fa(x)}`)}.`);
      break;
    }
    case "primes": {
      out.push("اختلاف‌ها و نسبت‌ها قانون ثابتی ندارند؛ همه جمله‌ها عدد اول‌اند (فقط بر ۱ و خودشان بخش‌پذیر).");
      const prev = t[i - 1];
      const skipped: string[] = [];
      for (let v = prev + 1; v < x; v++) {
        const div = PRIMES.find((p) => p * p <= v && v % p === 0);
        if (div) skipped.push(`${fa(v)} (بر ${fa(div)} بخش‌پذیر)`);
      }
      out.push(`بعد از ${fa(prev)} عددها را امتحان کن: ${skipped.length ? `${skipped.join("، ")} اول نیستند؛ ` : ""}${fa(x)} اول است.`);
      break;
    }
    case "ops": {
      out.push(`روی هر پرش بنویس چه شد: ${t
        .slice(1)
        .map((_, k) => ltr(stepFa((k % 2 === 0 ? r.a : r.b).op, (k % 2 === 0 ? r.a : r.b).by)))
        .map((s, k) => (k === i - 1 || k === i ? "؟" : s))
        .join("، ")}.`);
      out.push(`دو عمل نوبتی‌اند: ${ltr(stepFa(r.a.op, r.a.by))} و ${ltr(stepFa(r.b.op, r.b.by))}.`);
      const s = (i - 1) % 2 === 0 ? r.a : r.b;
      out.push(`پرش به جای خالی نوبت ${ltr(stepFa(s.op, s.by))} است: ${ltr(`${numFa(t[i - 1])} ${s.op === "+" ? (s.by < 0 ? "−" : "+") : s.op} ${fa(Math.abs(s.by))} = ${numFa(x)}`)}.`);
      break;
    }
    case "append": {
      const digs = t.map((_, k) => r.first + k * r.step);
      out.push(`هر عدد، عدد قبلی است با یک رقم بیشتر. رقم‌های تازه: ${digs.map((d, k) => (k === i ? "؟" : fa(d))).join("، ")}.`);
      out.push(r.step === 0 ? `رقم تازه همیشه ${fa(r.first)} است.` : `رقم تازه هر بار ${fa(Math.abs(r.step))} تا ${r.step > 0 ? "بیشتر" : "کمتر"} می‌شود؛ پس رقم جای خالی ${fa(digs[i])} است.`);
      out.push(`جای خالی: ${fa(digs[i])} را کنار ${fa(t[i - 1])} بنویس: ${ltr(`${fa(t[i - 1])} × ۱۰ + ${fa(digs[i])} = ${fa(x)}`)}.`);
      break;
    }
  }
  out.push(`جواب: ${q.letters ? `«${letterAt(x)}»` : numFa(x)}. حالا آن را در دنباله بگذار و ببین با همه جمله‌ها جور است.`);
  return out;
}
