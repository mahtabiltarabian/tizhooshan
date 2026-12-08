import { describe, expect, it } from "vitest";
import { applyOp, bounds, moveFigure, type Figure } from "@/generators/transforms";
import { addTurn, turnMeaning, turnWords } from "./moveText";
import { motionStates, rectAround } from "./Scene";

const F: Figure = {
  cells: [
    [3.5, 3.5],
    [3.5, 4.5],
    [3.5, 5.5],
    [4.5, 5.5],
  ],
};

describe("turns add up", () => {
  it("two quarter turns clockwise make a half turn", () => {
    expect(addTurn(addTurn(0, 90), 90)).toBe(180);
  });
  it("90° clockwise, then 180° counter-clockwise, is 90° counter-clockwise", () => {
    expect(addTurn(90, -180)).toBe(-90);
    expect(turnWords(addTurn(90, -180))).toBe("۹۰ درجه پادساعتگرد");
  });
  it("stays within one turn either way", () => {
    expect(addTurn(270, 180)).toBe(90);
    expect(addTurn(-270, -180)).toBe(-90);
    expect(addTurn(270, 90)).toBe(360);
  });
  it("says what a long turn amounts to", () => {
    expect(turnMeaning(270)).toContain("۹۰ درجه پادساعتگرد");
    expect(turnMeaning(360)).toContain("دور کامل");
  });
  it("adding the turns one by one ends where one whole turn does", () => {
    const one = moveFigure(moveFigure(F, { kind: "rotate", deg: 90, about: [8, 4] }), { kind: "rotate", deg: 90, about: [8, 4] });
    const whole = moveFigure(F, { kind: "rotate", deg: addTurn(90, 90), about: [8, 4] });
    expect(whole.cells).toEqual(one.cells);
  });
});

describe("turn direction on screen", () => {
  it("a positive (clockwise) turn takes a point left of the centre to above it", () => {
    // Model y is up: left of [0,0] is [-1,0], above is [0,1]. Clockwise on screen: 9 o'clock → 12 o'clock.
    expect(applyOp({ kind: "rotate", deg: 90, about: [0, 0] }, [-1, 0])).toEqual([0, 1]);
  });
});

describe("the board fits the whole motion", () => {
  it("contains every in-between picture of a turn", () => {
    const op = { kind: "rotate" as const, deg: 135, about: [8, 4] as [number, number] };
    const states = motionStates(F, [op]);
    const r = rectAround([F, ...states], [op.about], 1);
    for (const s of states) {
      const b = bounds(s);
      expect(b.minX).toBeGreaterThanOrEqual(r.x0);
      expect(b.maxX).toBeLessThanOrEqual(r.x1);
      expect(b.minY).toBeGreaterThanOrEqual(r.y0);
      expect(b.maxY).toBeLessThanOrEqual(r.y1);
    }
    expect(states.length).toBeGreaterThan(3);
  });
});
