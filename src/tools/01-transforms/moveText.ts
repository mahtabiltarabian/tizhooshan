// Moves and slides in words. Plain code (no React): the try panel, the
// worksheet and the adapter (which the server imports too) all use it.

import type { MoveName, Pt } from "@/generators/transforms";
import { fa } from "@/tools/registry";

export const MOVE_NAME: Record<MoveName, string> = {
  mirror: "قرینه در آینه",
  water: "تصویر در آب",
  cw90: "۹۰ درجه ساعتگرد",
  r180: "۱۸۰ درجه (نیم‌دور)",
  ccw90: "۹۰ درجه پادساعتگرد",
};

/** The move as a step in a sentence ("first … then …"). */
export const MOVE_STEP: Record<MoveName, string> = {
  mirror: "در آینه برود",
  water: "در آب برود",
  cw90: "۹۰ درجه ساعتگرد بچرخد",
  r180: "۱۸۰ درجه بچرخد",
  ccw90: "۹۰ درجه پادساعتگرد بچرخد",
};

export const MOVE_WHY: Record<MoveName, string> = {
  mirror: "در آینه، چپ و راست جابه‌جا می‌شود ولی بالا و پایین همان می‌ماند. شکل برعکس می‌شود.",
  water: "در آب، بالا و پایین جابه‌جا می‌شود ولی چپ و راست همان می‌ماند. شکل سر و ته و برعکس می‌شود.",
  cw90: "در چرخش ۹۰ درجه ساعتگرد (مثل عقربه ساعت)، بالای شکل به سمت راست می‌خوابد. شکل فقط می‌خوابد و برعکس نمی‌شود.",
  r180: "در نیم‌دور (۱۸۰ درجه)، بالا پایین می‌شود و راست چپ؛ ولی شکل برعکس نمی‌شود.",
  ccw90: "در چرخش ۹۰ درجه پادساعتگرد (خلاف عقربه ساعت)، بالای شکل به سمت چپ می‌خوابد. شکل فقط می‌خوابد و برعکس نمی‌شود.",
};

export const SHIFT_WHY = "در انتقال، همه خانه‌های شکل به یک اندازه و به یک طرف سُر می‌خورند؛ شکل نه می‌چرخد و نه برعکس می‌شود.";

/** A slide in words, with arrows: «۳ خانه به راست → و ۲ خانه به بالا ↑». */
export function vecText([dx, dy]: Pt, arrows = true): string {
  const parts: string[] = [];
  if (dx) parts.push(`${fa(Math.abs(dx))} خانه به ${dx > 0 ? "راست" : "چپ"}${arrows ? (dx > 0 ? " →" : " ←") : ""}`);
  if (dy) parts.push(`${fa(Math.abs(dy))} خانه به ${dy > 0 ? "بالا" : "پایین"}${arrows ? (dy > 0 ? " ↑" : " ↓") : ""}`);
  return parts.join(" و ");
}

/** A turn in words: «۹۰ درجه ساعتگرد». Positive is clockwise. */
export function turnWords(d: number): string {
  if (d === 0) return "صفر درجه";
  return `${fa(Math.abs(d))} درجه ${d > 0 ? "ساعتگرد" : "پادساعتگرد"}`;
}

/** What a whole turn amounts to, for the sentence under the turn buttons. */
export function turnMeaning(d: number): string {
  const a = Math.abs(d);
  if (a === 0) return "شکل هنوز نچرخیده.";
  if (a === 360) return "یک دور کامل: شکل سر جای اولش برمی‌گردد!";
  if (a === 180) return "نیم‌دور: ساعتگرد یا پادساعتگرد فرقی ندارد.";
  if (a > 180) return `همان ${turnWords(-Math.sign(d) * (360 - a))} است، چون از راه کوتاه‌تر به همان‌جا می‌رسد.`;
  if (a % 90) return "این زاویه ربع‌دور کامل نیست؛ خانه‌ها کج می‌شوند و روی خانه‌های صفحه نمی‌نشینند.";
  return a === 90 ? "یک‌چهارم دور." : "";
}

/** Adds a turn to a total and keeps it within one turn either way (±۳۶۰). */
export function addTurn(total: number, step: number): number {
  const t = total + step;
  return Math.abs(t) > 360 ? t - Math.sign(t) * 360 : t;
}
