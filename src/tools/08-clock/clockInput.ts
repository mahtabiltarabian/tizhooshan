// Typed input for the clock's explore panel: digits in Persian or Latin, a
// 12- or 24-hour reading, and the whole-minute times that make a given angle
// between the hands.

import { angleBetween } from "@/generators/clock";
import { fa } from "@/tools/registry";

/** A day in minutes: explore keeps morning and afternoon apart for the 24-hour reading. */
export const DAY = 1440;
export const wrapDay = (t: number) => ((Math.round(t) % DAY) + DAY) % DAY;

/** Persian (۰–۹) and Arabic (٠–٩) digits to Latin; the Persian decimal sign "٫" to ".". */
export function latinDigits(s: string): string {
  return s
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[٫,،/]/g, ".")
    .trim();
}

/** A whole number typed in any digits, or null. */
export function parseWhole(s: string): number | null {
  const t = latinDigits(s);
  if (!/^\d{1,4}$/.test(t)) return null;
  return Number(t);
}

/** A number with at most one decimal place ("۷۵٫۵"), or null. */
export function parseDecimal(s: string): number | null {
  const t = latinDigits(s);
  if (!/^\d{1,4}(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/** "۱۵:۰۵" (24-hour) or "۳:۰۵" (12-hour) for minutes since midnight. */
export function clockFa(t: number, h24: boolean): string {
  const w = wrapDay(t);
  const h = Math.floor(w / 60);
  const m = fa(String(w % 60).padStart(2, "0"));
  if (h24) return `${fa(String(h).padStart(2, "0"))}:${m}`;
  return `${fa(h % 12 || 12)}:${m}`;
}

/** "قبل از ظهر" before noon, "بعد از ظهر" after it (for the 12-hour reading). */
export const halfFa = (t: number) => (wrapDay(t) < 720 ? "قبل از ظهر" : "بعد از ظهر");

/**
 * Sets the hour on a clock showing `t` (minutes since midnight). A 24-hour hour
 * is 0 … 23; a 12-hour hour is 1 … 12 and keeps morning or afternoon. Null when
 * the hour is out of range.
 */
export function withHour(t: number, hour: number, h24: boolean): number | null {
  const m = wrapDay(t) % 60;
  if (h24) return hour >= 0 && hour <= 23 ? hour * 60 + m : null;
  if (hour < 1 || hour > 12) return null;
  const pm = wrapDay(t) >= 720 ? 720 : 0;
  return pm + (hour % 12) * 60 + m;
}

export function withMinute(t: number, minute: number): number | null {
  if (minute < 0 || minute > 59) return null;
  const w = wrapDay(t);
  return w - (w % 60) + minute;
}

/** Every whole-minute time on the 12-hour dial (0 … 719) whose hands make exactly `deg`. */
export function timesForAngle(deg: number): number[] {
  const out: number[] = [];
  for (let t = 0; t < 720; t++) if (Math.abs(angleBetween(t) - deg) < 1e-9) out.push(t);
  return out;
}

/** The whole-minute angle closest to `deg` (0 … 180), with its times. */
export function nearestAngle(deg: number): { angle: number; times: number[] } {
  let best = -1;
  let gap = Infinity;
  for (let t = 0; t < 720; t++) {
    const a = angleBetween(t);
    const g = Math.abs(a - deg);
    if (g < gap - 1e-9 || (Math.abs(g - gap) < 1e-9 && a < best)) {
      gap = g;
      best = a;
    }
  }
  return { angle: best, times: timesForAngle(best) };
}
