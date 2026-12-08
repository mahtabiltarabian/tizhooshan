// Words for the newer speed tasks (generators/speed-tasks.ts): what to do,
// a short example, the three hints, the worked answer and the feedback.
// Plain code, no React: the adapter (and so the server) uses it too.

import { FLAG, type Glyph } from "@/generators/speed";
import { lookAlike, LOOK_FAMILIES, type TaskQuestion, type TaskTag, type TaskType } from "@/generators/speed-tasks";
import { fa } from "@/tools/registry";

/** Left-column groups in «جفت‌کردن» are named by letters, right-column ones by numbers. */
export const LEFT_NAMES = ["الف", "ب", "پ", "ت", "ث", "ج", "چ", "ح"];

const SHAPE_NAME = ["دایره", "مربع", "مثلث", "ستاره", "به‌علاوه", "لوزی", "حلقه", "پرچم"];
const FLAG_WAY = ["رو به بالا", "رو به راست", "رو به پایین", "رو به چپ"];
export const glyphName = (g: Glyph) => (g.shape === FLAG ? `پرچمِ ${FLAG_WAY[g.rot]}` : SHAPE_NAME[g.shape]);

const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join("، ")} و ${xs[xs.length - 1]}`);
const q = (s: string) => `«${s}»`;

/** One sentence: what to do. */
export function taskTodo(t: TaskQuestion): string {
  switch (t.type) {
    case "pairs":
      return "روی هر ردیفی بزن که دو کدش درست مثل هم است (همان نویسه‌ها، به همان ترتیب).";
    case "match":
      return "اول یک گروه از ستون راست را بزن، بعد جفتِ درست مثل آن را در ستون چپ بزن. همه گروه‌های راست را جفت کن.";
    case "letters":
      return `در این جدول ${fa(t.answer.length)} تا ${q(t.target)} هست. روی همه‌شان بزن.`;
    case "strings":
      return "دو عدد باید یکی باشند، اما چند رقمِ عدد پایینی فرق دارد. روی هر رقمِ پایینی که با رقم بالایش فرق دارد بزن.";
    case "code":
      return "با جدول رمز، به جای هر شکل رقمش را بگذار و رمزِ درستِ ردیف را از میان چهار گزینه انتخاب کن.";
  }
}

/** A short worked example (not the question itself). */
export const TASK_EXAMPLE: Record<TaskType, string> = {
  pairs: "مثال: «ب۳ک» و «ب۳ک» یکسان‌اند؛ «ب۳ک» و «پ۳ک» نه (نقطه فرق دارد)؛ «ب۳ک» و «۳بک» هم نه (جابه‌جا).",
  match: "مثال: «دایره، مربع، مثلث» فقط با «دایره، مربع، مثلث» جفت است، نه با «مربع، دایره، مثلث».",
  letters: "مثال: اگر هدف «ب» باشد، «پ» و «ت» و «ن» حساب نیستند؛ فقط حرفی که یک نقطه زیرش دارد.",
  strings: "مثال: در ۴۷۲ و ۴۷۳ فقط رقم سوم فرق دارد؛ پس فقط روی ۳ می‌زنی.",
  code: "مثال: اگر ○ = ۴ و △ = ۷ باشد، رمزِ «○ △ ○» می‌شود ۴، ۷، ۴.",
};

/** Level notes: what the look-alikes are at each level. */
export const TASK_LEVEL_NOTE: Record<TaskType, Record<1 | 2 | 3, string>> = {
  pairs: {
    1: "سطح ۱: شش ردیف رقم؛ در ردیف‌های نایکسان یک رقم عوض شده.",
    2: "سطح ۲: هشت ردیف حرف و رقم؛ حرفِ هم‌شکل (ب و پ) یا جابه‌جایی.",
    3: "سطح ۳: ده ردیف، همه پر از حرف‌ها و رقم‌های هم‌شکل.",
  },
  match: {
    1: "سطح ۱: چهار گروه سه‌شکلی؛ هر گروه چپ جفت یکی از راستی‌هاست.",
    2: "سطح ۲: پنج گروه، و یک گروهِ گول‌زن در چپ (دو شکلش جابه‌جاست).",
    3: "سطح ۳: شش گروه چهارشکلی با پرچم، و دو گروه گول‌زن (پرچم چرخیده، جابه‌جایی).",
  },
  letters: {
    1: "سطح ۱: جدول رقم‌ها؛ رقم هدف را پیدا کن.",
    2: "سطح ۲: جدول حرف‌ها، با چند حرفِ هم‌شکلِ هدف.",
    3: "سطح ۳: جدول بزرگ‌تر، پر از حرف‌های هم‌شکل.",
  },
  strings: {
    1: "سطح ۱: دو عدد نُه‌رقمی، یک فرق.",
    2: "سطح ۲: دو عدد دوازده‌رقمی، دو فرق (یکی با رقمِ هم‌شکل).",
    3: "سطح ۳: دو عدد پانزده‌رقمی، سه فرق، همه با رقم‌های هم‌شکل (۲ و ۳، ۷ و ۸، ۶ و ۹).",
  },
  code: {
    1: "سطح ۱: پنج شکل در جدول، ردیف چهارتایی.",
    2: "سطح ۲: هفت شکل، با شکل‌های شبیه (دایره و حلقه، مربع و لوزی).",
    3: "سطح ۳: نُه شکل، با چهار پرچم که فقط جهتشان فرق دارد.",
  },
};

// ── Hints ──

export const TASK_NUDGE: Record<TaskType, string> = {
  pairs: "هر ردیف را نویسه به نویسه، از راست به چپ، مقایسه کن؛ به شکل کلی بسنده نکن.",
  match: "از گروه ۱ شروع کن و اول فقط به شکل اولش نگاه کن؛ در ستون چپ فقط گروه‌هایی را که با همان شکل شروع می‌شوند بررسی کن.",
  letters: "ردیف به ردیف، از راست به چپ جلو برو و هیچ ردیفی را جا نینداز.",
  strings: "دو عدد را سه‌رقم سه‌رقم مقایسه کن، از چپ به راست؛ هر دسته را جدا نگاه کن.",
  code: "برای هر شکلِ ردیف، اول آن را در جدول پیدا کن و بعد رقمش را بخوان؛ یکی‌یکی، از راست.",
};

export function taskRule(t: TaskQuestion): string {
  switch (t.type) {
    case "pairs":
      return t.level === 1 ? "دو کد فقط وقتی یکسان‌اند که همه رقم‌ها یکی باشند." : "دو کد فقط وقتی یکسان‌اند که همه نویسه‌ها و ترتیبشان یکی باشد. مراقب نقطه‌ها (ب، پ، ت) و جابه‌جا شدن دو نویسه کنار هم باش.";
    case "match":
      return t.level === 3 ? "جفت درست همه شکل‌ها را به همان ترتیب و همان جهت دارد. گروهی که دو شکلش جابه‌جاست یا پرچمش چرخیده، جفت نیست." : "جفت درست همه شکل‌ها را به همان ترتیب دارد. گروهی که دو شکلش جابه‌جاست، جفت نیست.";
    case "letters": {
      if (t.level === 1) return `فقط رقم ${t.target} حساب است.`;
      const fam = LOOK_FAMILIES.find((f) => f.includes(t.target))!.filter((c) => c !== t.target);
      return `${q(t.target)} را از روی نقطه‌هایش بشناس: چند نقطه دارد و بالا یا پایین؟ حرف‌های شبیهش (${and(fam.map(q))}) حساب نیستند.`;
    }
    case "strings":
      return t.level === 1 ? "رقم به رقم پیش برو؛ هر جا رقم پایینی با بالایی یکی نبود، رویش بزن." : "رقم‌های هم‌شکل را با دقت نگاه کن: ۲ و ۳، ۷ و ۸، ۶ و ۹.";
    case "code":
      return t.level === 3 ? "پرچم‌ها فقط در جهت فرق دارند: جهت هر پرچم را با جدول مقایسه کن (بازوی کوتاه به کدام طرف است؟)." : "شکل‌های شبیه را از هم جدا کن: دایره و حلقه، مربع و لوزی، ستاره و به‌علاوه. ترتیب رقم‌ها همان ترتیب شکل‌هاست.";
  }
}

/** Copies of the target in one row of the letter table. */
export const lettersInRow = (t: Extract<TaskQuestion, { type: "letters" }>, row: number) => t.cells.slice(row * t.cols, (row + 1) * t.cols).filter((c) => c === t.target).length;

export function taskFirstStep(t: TaskQuestion): string {
  switch (t.type) {
    case "pairs": {
      const [a, b] = t.rows[0];
      const at = a.findIndex((c, i) => c !== b[i]);
      return at < 0 ? "گام اول: ردیف اول یکسان است. ردیف دوم را هم نویسه به نویسه بررسی کن." : `گام اول: ردیف اول یکسان نیست؛ نویسه ${fa(at + 1)} از راست را در دو طرف نگاه کن. ردیف بعد را هم همین‌طور.`;
    }
    case "match": {
      const l = t.answer[0];
      return `گام اول: جفتِ گروه ۱ در نیمه ${l < t.left.length / 2 ? "بالایی" : "پایینی"} ستون چپ است. شکل اولش ${glyphName(t.right[0][0])} است.`;
    }
    case "letters": {
      const n = lettersInRow(t, 0);
      return n === 0 ? `گام اول: در ردیف اول هیچ ${q(t.target)} نیست؛ برو سراغ ردیف دوم.` : `گام اول: در ردیف اول ${fa(n)} تا ${q(t.target)} هست؛ پیدایشان کن و برو ردیف بعد.`;
    }
    case "strings": {
      const inFirst = t.answer.filter((i) => i < 3).length;
      return inFirst ? "گام اول: در سه رقم اول (از چپ) یک فرق هست؛ رقم به رقم نگاه کن." : "گام اول: سه رقم اول (از چپ) یکی‌اند؛ برو سراغ سه رقم بعد.";
    }
    case "code":
      return `گام اول: شکل اول ردیف (از راست) ${glyphName(t.row[0])} است؛ آن را در جدول پیدا کن و رقمش را بخوان.`;
  }
}

// ── Solution (report card) and feedback ──

const rowsFa = (xs: number[]) => and(xs.map((i) => fa(i + 1)));
const digitsRtl = (s: string) => s.split("").map(fa).join("، ");

export function taskSolution(t: TaskQuestion): string {
  switch (t.type) {
    case "pairs": {
      const kinds = t.diffs.filter((d) => d !== "same");
      const why = kinds.includes("swap") && kinds.includes("lookalike") ? "یک نویسه با نویسه هم‌شکل عوض شده یا دو نویسه کنار هم جابه‌جا شده‌اند" : kinds.includes("swap") ? "دو نویسه کنار هم جابه‌جا شده‌اند" : kinds.includes("lookalike") ? "یک نویسه با نویسه هم‌شکل عوض شده" : "یک رقم عوض شده";
      return `جواب: ردیف‌های ${rowsFa(t.answer)} یکسان‌اند (از بالا). در ردیف‌های دیگر ${why}.`;
    }
    case "match": {
      const pairs = t.answer.map((l, r) => `${fa(r + 1)} با ${LEFT_NAMES[l]}`);
      const decoys = t.copyOf.flatMap((c, l) => (c < 0 ? [LEFT_NAMES[l]] : []));
      const tail = decoys.length ? ` گروه ${and(decoys)} جفت هیچ‌کدام نیست (${t.level === 3 ? "پرچم چرخیده یا دو شکل جابه‌جا" : "دو شکل جابه‌جا"}).` : "";
      return `جواب: ${pairs.join("، ")}.${tail}`;
    }
    case "letters": {
      const head = `جواب: ${fa(t.answer.length)} تا ${q(t.target)}.`;
      const rows = ` ردیف به ردیف از بالا: ${Array.from({ length: t.rows }, (_, r) => fa(lettersInRow(t, r))).join("، ")}.`;
      const look = t.level > 1 ? ` حرف‌های هم‌شکل حساب نیستند.` : "";
      return `${head}${look}${rows}`;
    }
    case "strings": {
      const parts = t.answer.map((i) => `رقم ${fa(i + 1)} از چپ (${fa(t.bottom[i])} به جای ${fa(t.top[i])})`);
      return `جواب: ${and(parts)}.`;
    }
    case "code":
      return `جواب: رقم‌ها از راست: ${digitsRtl(t.answer)}. ${t.row.map((g) => `${glyphName(g)} ${fa(t.key.find((k) => k.g.shape === g.shape && k.g.rot === g.rot && k.g.flip === g.flip)!.d)}`).join("، ")}.`;
  }
}

/** Feedback after «بررسی», in one or two sentences. */
export function taskFeedback(t: TaskQuestion, tag: TaskTag, seconds: string): { tone: "good" | "turned" | "bad"; text: string } {
  const time = `در ${seconds} ثانیه`;
  switch (tag) {
    case "right":
      return { tone: "good", text: `درست است، ${time}!` };
    case "lookalike":
      return {
        tone: "turned",
        text:
          t.type === "strings"
            ? `نزدیک بود! یک رقمِ هم‌شکل (مثل ۲ و ۳) را ندیدی؛ جای جاافتاده با «؟» نشان داده شده.`
            : t.type === "code"
              ? "نزدیک بود! یک شکل را با شکلِ شبیهش اشتباه خواندی. آن را دوباره در جدول پیدا کن."
              : `نزدیک بود! ${t.type === "match" ? "گروهی را جفت کردی که یک شکلش فرق دارد (پرچم چرخیده)" : "نویسه‌ای را با نویسه هم‌شکلش یکی گرفتی"}؛ علامت ✗ رویش است.`,
      };
    case "swapped":
      return { tone: "turned", text: t.type === "code" ? "نزدیک بود! دو رقم را جابه‌جا نوشتی؛ ترتیب رقم‌ها همان ترتیب شکل‌هاست." : "نزدیک بود! جابه‌جا شدن دو نویسه یا شکلِ کنار هم را ندیدی؛ علامت ✗ رویش است." };
    case "missed":
      return { tone: "turned", text: "خوب بود، ولی چند تا جا افتاد (علامت «؟»). ردیف به ردیف بگرد." };
    case "careless":
      return { tone: "turned", text: t.type === "code" ? "یک رقم را از خط اشتباهِ جدول خواندی؛ عجله نکن." : "روی چیزی زدی که اصلاً همان نیست؛ عجله نکن. علامت ✗ رویش است." };
    default:
      return { tone: "bad", text: `جواب درست روی صفحه است. ${t.type === "match" ? "جفت‌های درست با عدد و حرفشان نشان داده شده‌اند." : ""}` };
  }
}

/** Does the letter `c` look like the target (for marking a wrong tap)? */
export const isLookAlike = lookAlike;
