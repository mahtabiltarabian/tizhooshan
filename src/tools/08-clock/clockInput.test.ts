import { describe, expect, it } from "vitest";
import { angleBetween } from "@/generators/clock";
import { clockFa, halfFa, latinDigits, nearestAngle, parseDecimal, parseWhole, timesForAngle, withHour, withMinute } from "./clockInput";

describe("clock typed input", () => {
  it("reads Persian, Arabic and Latin digits", () => {
    expect(latinDigits("۱۵")).toBe("15");
    expect(latinDigits("٤٥")).toBe("45");
    expect(parseWhole("۰۷")).toBe(7);
    expect(parseWhole("12")).toBe(12);
    expect(parseWhole("۱a")).toBeNull();
    expect(parseWhole("")).toBeNull();
    expect(parseDecimal("۷۵٫۵")).toBe(75.5);
    expect(parseDecimal("90.5")).toBe(90.5);
    expect(parseDecimal("-3")).toBeNull();
  });

  it("writes 12- and 24-hour times", () => {
    expect(clockFa(15 * 60 + 5, true)).toBe("۱۵:۰۵");
    expect(clockFa(15 * 60 + 5, false)).toBe("۳:۰۵");
    expect(clockFa(5, true)).toBe("۰۰:۰۵");
    expect(clockFa(5, false)).toBe("۱۲:۰۵");
    expect(halfFa(9 * 60)).toBe("قبل از ظهر");
    expect(halfFa(21 * 60)).toBe("بعد از ظهر");
  });

  it("sets the hour and the minute", () => {
    expect(withHour(14 * 60 + 20, 9, true)).toBe(9 * 60 + 20);
    expect(withHour(14 * 60 + 20, 24, true)).toBeNull();
    // 12-hour keeps the afternoon.
    expect(withHour(14 * 60 + 20, 5, false)).toBe(17 * 60 + 20);
    expect(withHour(2 * 60, 12, false)).toBe(0);
    expect(withHour(2 * 60, 0, false)).toBeNull();
    expect(withMinute(14 * 60 + 20, 45)).toBe(14 * 60 + 45);
    expect(withMinute(14 * 60 + 20, 60)).toBeNull();
  });

  it("finds every whole-minute time for an angle, and only those", () => {
    expect(timesForAngle(90)).toContain(3 * 60);
    expect(timesForAngle(90)).toContain(9 * 60);
    expect(timesForAngle(0)).toEqual([0]);
    expect(timesForAngle(180)).toContain(6 * 60);
    for (const deg of [0, 30, 45.5, 90, 137.5, 180]) for (const t of timesForAngle(deg)) expect(angleBetween(t)).toBe(deg);
    // Whole minutes give angles in steps of 0.5°, so 45.3° never happens.
    expect(timesForAngle(45.3)).toEqual([]);
  });

  it("offers the closest angle that whole minutes can make", () => {
    const n = nearestAngle(45.3);
    expect(Math.abs(n.angle - 45.3)).toBeLessThanOrEqual(0.5);
    expect(n.times.length).toBeGreaterThan(0);
    expect(nearestAngle(90).angle).toBe(90);
  });
});
