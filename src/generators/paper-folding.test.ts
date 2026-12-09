import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  addCutPoint,
  area,
  centroid,
  countPieces,
  cutAway,
  foldPoint,
  pointInPoly,
  samePoly,
  snapToShape,
  splitConvex,
  unfoldPolys,
  type FreeCut,
  type Pt,
  creaseSpots,
  creases,
  facets,
  foldedPoly,
  holeCells,
  inside,
  makePaperQuestion,
  maskKey,
  orderSteps,
  reflect,
  shapes,
  square,
  symmetryLines,
  unfoldPoints,
  unfoldSegments,
  type Fold,
  type Level,
  type PaperQuestionType,
} from "./paper-folding";

const level = fc.constantFrom<Level>(1, 2, 3);
const seed = fc.integer({ min: 0, max: 1_000_000 });

describe("geometry", () => {
  it("a square has four mirror lines; a 2×4 rectangle has two", () => {
    expect(symmetryLines(square(4)).map((l) => l.kind).sort()).toEqual(["a", "d", "h", "v"]);
    const rect = shapes(4, [{ line: { kind: "v", c: 2 }, moving: -1 }]).at(-1)!;
    expect(symmetryLines(rect).map((l) => l.kind).sort()).toEqual(["h", "v"]);
  });

  it("reflects across each kind of line", () => {
    expect(reflect([1, 3], { kind: "v", c: 2 })).toEqual([3, 3]);
    expect(reflect([1, 3], { kind: "h", c: 2 })).toEqual([1, 1]);
    expect(reflect([1, 3], { kind: "d", c: 0 })).toEqual([3, 1]);
    expect(reflect([1, 0], { kind: "a", c: 4 })).toEqual([4, 3]);
  });

  it("folding a square in half twice leaves a quarter", () => {
    const folds: Fold[] = [
      { line: { kind: "v", c: 2 }, moving: -1 },
      { line: { kind: "h", c: 2 }, moving: 1 },
    ];
    const final = shapes(4, folds).at(-1)!;
    expect(area(final)).toBe(4);
    expect(inside([3, 1], final)).toBe(true);
  });

  it("one hole in paper folded twice unfolds into four mirrored holes", () => {
    const folds: Fold[] = [
      { line: { kind: "v", c: 2 }, moving: -1 },
      { line: { kind: "h", c: 2 }, moving: 1 },
    ];
    expect(holeCells(unfoldPoints([[2.5, 0.5]], folds))).toEqual(["1,0", "1,3", "2,0", "2,3"]);
  });
});

describe("holes on a fold line", () => {
  it("a hole on the crease of one fold unfolds to one hole on the crease, not two", () => {
    const folds: Fold[] = [{ line: { kind: "v", c: 2 }, moving: 1 }];
    expect(unfoldPoints([[2, 1.5]], folds)).toEqual([[2, 1.5]]);
    // Next to it, off the line, it still doubles.
    expect(unfoldPoints([[1.5, 1.5]], folds)).toHaveLength(2);
  });

  it("folded twice, a hole on the last crease makes 2 holes; on both creases (the corner), 1", () => {
    const folds: Fold[] = [
      { line: { kind: "v", c: 2 }, moving: 1 },
      { line: { kind: "h", c: 2 }, moving: 1 },
    ];
    expect(unfoldPoints([[0.5, 2]], folds).sort()).toEqual([[0.5, 2], [3.5, 2]]);
    expect(unfoldPoints([[2, 2]], folds)).toEqual([[2, 2]]);
  });

  it("on a diagonal fold, a cell centre on the crease stays one hole", () => {
    const folds: Fold[] = [{ line: { kind: "d", c: 0 }, moving: 1 }];
    expect(unfoldPoints([[1.5, 1.5]], folds)).toEqual([[1.5, 1.5]]);
  });

  it("crease spots lie on the folded edge, never on the sheet's own edge, and unfold to fewer holes", () => {
    expect(creaseSpots(4, [])).toEqual([]);
    const one: Fold[] = [{ line: { kind: "v", c: 2 }, moving: 1 }];
    expect(creaseSpots(4, one)).toEqual([[2, 0.5], [2, 1.5], [2, 2.5], [2, 3.5]]);
    fc.assert(
      fc.property(level, seed, (l, s) => {
        const q = makePaperQuestion("holes", l, s);
        const spots = creaseSpots(q.S, q.folds);
        expect(spots.length).toBeGreaterThan(0);
        for (const p of spots) {
          const open = unfoldPoints([p], q.folds);
          expect(open.length).toBeLessThan(2 ** q.folds.length);
          expect(open.every(([x, y]) => x > 0 && y > 0 && x < q.S && y < q.S)).toBe(true);
          // It is on (at least) one fold line once the paper is folded back up to that fold.
          expect(open.some((o) => q.folds.some((f) => Math.abs(reflect(o, f.line)[0] - o[0]) + Math.abs(reflect(o, f.line)[1] - o[1]) < 1e-6))).toBe(true);
        }
      }),
      { numRuns: 150 },
    );
  });
});

describe("creases", () => {
  it("folding in half twice leaves one crease across and two half creases", () => {
    const folds: Fold[] = [
      { line: { kind: "v", c: 2 }, moving: -1 },
      { line: { kind: "h", c: 2 }, moving: 1 },
    ];
    const all = creases(4, folds);
    expect(all).toHaveLength(3);
    const len = (s: [[number, number], [number, number]]) => Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]);
    expect(all.map(len).sort()).toEqual([2, 2, 4]);
    // Still folded once: only the second fold's crease shows, on the half that is left.
    const [only, ...rest] = creases(4, folds, 1);
    expect(rest).toHaveLength(0);
    expect([...only].sort((a, b) => a[0] - b[0])).toEqual([[2, 2], [4, 2]]);
  });
});

describe("pieces", () => {
  it("one straight cut across flat paper makes 2 pieces", () => {
    expect(countPieces(4, [[[0, 1.5], [4, 1.5]]])).toBe(2);
  });

  it("folded once, a cut parallel to the fold makes 3 pieces; across the fold, 2", () => {
    const folds: Fold[] = [{ line: { kind: "v", c: 2 }, moving: -1 }];
    expect(countPieces(4, unfoldSegments([[[3, 0], [3, 4]]], folds))).toBe(3);
    expect(countPieces(4, unfoldSegments([[[2, 1.5], [4, 1.5]]], folds))).toBe(2);
  });
});

describe("facets (3D layers)", () => {
  it("cover the paper exactly, 2^k panels, all landing on the folded shape", () => {
    fc.assert(
      fc.property(level, seed, (l, s) => {
        const q = makePaperQuestion("holes", l, s);
        const fs = facets(q.S, q.folds);
        expect(fs).toHaveLength(2 ** q.folds.length);
        expect(fs.reduce((a, f) => a + area(f.poly), 0)).toBeCloseTo(q.S * q.S, 6);
        const final = shapes(q.S, q.folds).at(-1)!;
        for (const f of fs) {
          const folded = foldedPoly(f, q.folds);
          // Folding moves a panel rigidly, and every panel ends up inside the folded shape.
          expect(area(folded)).toBeCloseTo(area(f.poly), 6);
          expect(inside(centroid(folded), final)).toBe(true);
        }
      }),
      { numRuns: 120 },
    );
  });
});

describe("makePaperQuestion", () => {
  const types: PaperQuestionType[] = ["holes", "holesChoice", "cutChoice", "pieces", "foldedShape", "order"];

  it("is deterministic for a seed", () => {
    for (const t of types) expect(makePaperQuestion(t, 3, 7)).toEqual(makePaperQuestion(t, 3, 7));
  });

  it("holes: answer has (holes × 2^folds) cells, all on the paper, symmetric about the first fold", () => {
    fc.assert(
      fc.property(level, seed, (l, s) => {
        const q = makePaperQuestion("holes", l, s);
        if (q.type !== "holes") throw new Error("type");
        expect(q.answer).toHaveLength(q.punches.length * 2 ** q.folds.length);
        for (const key of q.answer) {
          const [i, j] = key.split(",").map(Number);
          expect(i >= 0 && j >= 0 && i < q.S && j < q.S).toBe(true);
          const m = reflect([i + 0.5, j + 0.5], q.folds[0].line);
          expect(q.answer).toContain(`${Math.floor(m[0])},${Math.floor(m[1])}`);
        }
        if (l === 3) expect(q.folds.some((f) => f.line.kind === "d" || f.line.kind === "a")).toBe(true);
      }),
      { numRuns: 200 },
    );
  });

  it("holesChoice: exactly one option is the true pattern; options differ", () => {
    fc.assert(
      fc.property(level, seed, (l, s) => {
        const q = makePaperQuestion("holesChoice", l, s);
        if (q.type !== "holesChoice") throw new Error("type");
        const truth = holeCells(unfoldPoints(q.punches, q.folds)).join(";");
        const keys = q.options.map((o) => holeCells(o).join(";"));
        expect(keys.filter((k) => k === truth)).toHaveLength(1);
        expect(keys[q.answer]).toBe(truth);
        expect(new Set(keys).size).toBe(keys.length);
        expect(q.options.length).toBe(4);
      }),
      { numRuns: 200 },
    );
  });

  it("cutChoice: four different pictures, one correct", () => {
    fc.assert(
      fc.property(level, seed, (l, s) => {
        const q = makePaperQuestion("cutChoice", l, s);
        if (q.type !== "cutChoice") throw new Error("type");
        const keys = q.options.map((o) => maskKey(q.S, o));
        expect(new Set(keys).size).toBe(4);
        expect(q.mistakes[q.answer]).toBeNull();
      }),
      { numRuns: 150 },
    );
  });

  it("pieces: the answer matches counting the unfolded paper", () => {
    fc.assert(
      fc.property(level, seed, (l, s) => {
        const q = makePaperQuestion("pieces", l, s);
        if (q.type !== "pieces") throw new Error("type");
        expect(q.options[q.answer]).toBe(countPieces(q.S, unfoldSegments([q.segment], q.folds)));
        expect(q.options[q.answer]).toBeGreaterThanOrEqual(2);
        expect(new Set(q.options).size).toBe(q.options.length);
      }),
      { numRuns: 60 },
    );
  });

  it("foldedShape: exactly one option is the folded paper", () => {
    fc.assert(
      fc.property(level, seed, (l, s) => {
        const q = makePaperQuestion("foldedShape", l, s);
        if (q.type !== "foldedShape") throw new Error("type");
        const truth = maskKey(q.S, [shapes(q.S, q.folds).at(-1)!], 4);
        const keys = q.options.map((o) => maskKey(q.S, [o], 4));
        expect(keys.filter((k) => k === truth)).toHaveLength(1);
        expect(keys[q.answer]).toBe(truth);
        expect(q.options.length).toBeGreaterThanOrEqual(3);
      }),
      { numRuns: 150 },
    );
  });

  it("order: level 1 has one fold, levels 2 and 3 have two and three; steps are shown out of order", () => {
    fc.assert(
      fc.property(level, seed, (l, s) => {
        const q = makePaperQuestion("order", l, s);
        if (q.type !== "order") throw new Error("type");
        expect(q.folds).toHaveLength(l);
        const n = orderSteps(q.folds);
        expect([...q.shown].sort()).toEqual(Array.from({ length: n }, (_, i) => i));
        expect(q.shown.some((v, i) => v !== i)).toBe(true);
        if (l === 1) {
          // One fold: put fold → punch → open in order; the hole is off the fold, so it doubles.
          expect(n).toBe(3);
          expect(q.punches).toHaveLength(1);
          expect(unfoldPoints(q.punches, q.folds)).toHaveLength(2);
        } else {
          expect(n).toBe(l);
          expect(q.punches).toEqual([]);
        }
      }),
    );
  });
});

describe("free cuts", () => {
  const half: Fold[] = [{ line: { kind: "v", c: 2 }, moving: 1 }]; // right half over the left
  const strip = shapes(4, half).at(-1)!; // [0,2] × [0,4]

  /** Draw a path corner by corner; returns the finished cut or the last step. */
  const draw = (shape: Pt[], pts: Pt[]) => {
    let path: Pt[] = [];
    let step: ReturnType<typeof addCutPoint> | null = null;
    for (const p of pts) {
      step = addCutPoint(shape, path, p);
      if (step.kind === "start" || step.kind === "add") path = step.path;
    }
    return step!;
  };

  it("a V cut from the fold edge falls away and unfolds into a diamond", () => {
    const step = draw(strip, [
      [2, 1],
      [1, 2],
      [2, 3],
    ]);
    if (step.kind !== "done") throw new Error(step.kind);
    const piece = cutAway(step.cut);
    expect(area(piece)).toBe(1);
    expect(samePoly(piece, [[2, 1], [1, 2], [2, 3]])).toBe(true);
    const open = unfoldPolys([piece], half);
    expect(open).toHaveLength(2);
    expect(samePoly(open[1], [[2, 1], [3, 2], [2, 3]])).toBe(true);
  });

  it("the two parts of an edge-to-edge cut make up the whole shape", () => {
    const parts = splitConvex(strip, [
      [0, 1],
      [1, 1.5],
      [2, 0.5],
    ])!;
    expect(parts).not.toBeNull();
    expect(area(parts[0]) + area(parts[1])).toBeCloseTo(area(strip), 9);
  });

  it("a loop drawn inside comes back to its start and cuts out the loop", () => {
    const step = draw(strip, [
      [0.5, 0.5],
      [1.5, 0.5],
      [1.5, 1.5],
      [0.5, 0.5],
    ]);
    if (step.kind !== "done") throw new Error(step.kind);
    expect(area(cutAway(step.cut))).toBe(0.5);
  });

  it("refuses cuts along the edge, crossing themselves, from inside to the edge, or off the paper", () => {
    expect(addCutPoint(strip, [[0, 0]], [0, 2])).toEqual({ kind: "bad", why: "edge" });
    expect(addCutPoint(strip, [[0.5, 0.5]], [0, 1])).toEqual({ kind: "bad", why: "insideToEdge" });
    expect(addCutPoint(strip, [[0.5, 0.5]], [3, 1])).toEqual({ kind: "bad", why: "outside" });
    const zigzag: Pt[] = [
      [0.5, 0.5],
      [1.5, 1.5],
      [1.5, 0.5],
    ];
    expect(addCutPoint(strip, zigzag, [0.5, 1.5])).toEqual({ kind: "bad", why: "crossing" });
    // Going straight back along the last segment.
    expect(addCutPoint(strip, zigzag.slice(0, 2), [1, 1])).toEqual({ kind: "bad", why: "crossing" });
  });

  it("snaps to the nearest half-grid point on the folded paper", () => {
    expect(snapToShape([0.7, 1.2], strip, 4)).toEqual([0.5, 1]);
    expect(snapToShape([3.4, 1.1], strip, 4)).toEqual([2, 1]);
  });

  it("unfolding mirrors a cut across each fold: an open point is gone exactly when its folded spot is cut", () => {
    let made = 0;
    const rnd = fc.tuple(fc.integer({ min: 0, max: 999 }), fc.integer({ min: 0, max: 999 })).map(([x, y]): [number, number] => [x / 125, y / 125]);
    fc.assert(
      fc.property(level, seed, fc.array(rnd, { minLength: 2, maxLength: 8 }), (l, s, raw) => {
        const q = makePaperQuestion("holes", l, s);
        const final = shapes(q.S, q.folds).at(-1)!;
        // Start and end on the edge of the folded paper (a point on an edge, snapped), corners in between anywhere.
        const onEdge = ([x, y]: [number, number]): Pt => {
          const k = Math.floor(x) % final.length;
          const a = final[k];
          const b = final[(k + 1) % final.length];
          const t = y / 8;
          return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
        };
        const corners: Pt[] = [onEdge(raw[0]), ...raw.slice(1, -1).map(([x, y]): Pt => [(x * q.S) / 8, (y * q.S) / 8]), onEdge(raw[raw.length - 1])];
        let path: Pt[] = [];
        let cut: FreeCut | null = null;
        for (const c of corners) {
          const step = addCutPoint(final, path, snapToShape(c, final, q.S));
          if (step.kind === "start" || step.kind === "add") path = step.path;
          if (step.kind === "done") {
            cut = step.cut;
            break;
          }
        }
        if (!cut) return;
        made++;
        const piece = cutAway(cut);
        expect(area(piece)).toBeGreaterThan(0);
        expect(area(piece)).toBeLessThanOrEqual(area(final) + 1e-9);
        const open = unfoldPolys([piece], q.folds);
        expect(open).toHaveLength(2 ** q.folds.length);
        for (let i = 0; i < 4 * q.S; i++)
          for (let j = 0; j < 4 * q.S; j++) {
            const p: Pt = [i / 4 + 0.0137, j / 4 + 0.0291];
            expect(open.some((poly) => pointInPoly(p, poly))).toBe(pointInPoly(foldPoint(p, q.folds), piece));
          }
      }),
      { numRuns: 150 },
    );
    // Most random paths make a real cut, so the check above is not empty.
    expect(made).toBeGreaterThan(40);
  });
});

// ---------------------------------------------------------------------------
// Any paper, partial folds, a punch anywhere, holes with cuts, transparent paper.

import {
  cellTriangle,
  flapFits,
  foldMark,
  fullFolds,
  holeDisc,
  isPaperAt,
  marksKey,
  paperShape,
  partialFolds,
  snapPunch,
  visibleHoles,
  within,
  cornerCut,
  PAPER_KINDS,
  type Poly,
  type PaperKind,
} from "./paper-folding";

/** Every open point keeps its paper exactly when its folded spot is not punched or cut: the physical truth. */
function checkOpenMatchesFolded(S: number, start: Poly, folds: Fold[], punches: Pt[], cuts: Poly[]) {
  const gone = unfoldPolys([...punches.map((p) => holeDisc(p)), ...cuts], folds, start);
  const foldedGone = [...punches.map((p) => holeDisc(p)), ...cuts];
  let checked = 0;
  for (let i = 0; i < 8 * S; i++)
    for (let j = 0; j < 8 * S; j++) {
      const p: Pt = [i / 8 + 0.0137, j / 8 + 0.0291];
      if (!within(p, start, 0)) continue;
      const q = foldPoint(p, folds);
      const physical = !foldedGone.some((poly) => pointInPoly(q, poly));
      expect(isPaperAt(p, start, gone), `at ${p}`).toBe(physical);
      checked++;
    }
  expect(checked).toBeGreaterThan(10);
}

describe("paper shapes", () => {
  it("square, strip, triangle and round sheet have the mirror lines you expect", () => {
    const kinds = (k: PaperKind) => symmetryLines(paperShape(k, 4)).map((l) => l.kind).sort();
    expect(kinds("square")).toEqual(["a", "d", "h", "v"]);
    expect(kinds("rect")).toEqual(["h", "v"]);
    expect(kinds("triangle")).toEqual(["v"]);
    expect(kinds("circle")).toEqual(["a", "d", "h", "v"]);
  });

  it("a round sheet folds in half, then in quarters, then in eighths", () => {
    let shape = paperShape("circle", 4);
    const folds: Fold[] = [];
    for (let n = 0; n < 3; n++) {
      const options = fullFolds(shape);
      expect(options.length).toBeGreaterThan(0);
      folds.push(options[0]);
      shape = shapes(4, folds, paperShape("circle", 4)).at(-1)!;
    }
    expect(area(shape) * 8).toBeCloseTo(area(paperShape("circle", 4)), 6);
  });

  it("the triangle folds in half, then the half folds along its own mirror line", () => {
    const start = paperShape("triangle", 4);
    const half = shapes(4, [fullFolds(start)[0]], start).at(-1)!;
    expect(symmetryLines(half).length).toBe(1);
  });
});

describe("partial folds", () => {
  const sq = square(4);
  it("a square offers four edge strips and four corners", () => {
    const ps = partialFolds(sq);
    expect(ps).toHaveLength(8);
    for (const f of ps) expect(flapFits(sq, f)).toBe(true);
    expect(ps.filter((f) => f.line.kind === "v" || f.line.kind === "h")).toHaveLength(4);
  });

  it("an edge strip: holes double only where the flap lies", () => {
    const folds: Fold[] = [{ line: { kind: "v", c: 3 }, moving: 1 }];
    expect(shapes(4, folds).at(-1)!.map((p) => p[0]).sort()).toEqual([0, 0, 3, 3]);
    // Under the flap: two layers, two holes.
    expect(unfoldPoints([[2.5, 2]], folds, sq).sort()).toEqual([[2.5, 2], [3.5, 2]]);
    // Away from the flap: one layer, one hole (a full-fold rule would wrongly give two).
    expect(unfoldPoints([[0.5, 2]], folds, sq)).toEqual([[0.5, 2]]);
    expect(unfoldPoints([[0.5, 2]], folds)).toHaveLength(2);
  });

  it("a corner fold: a hole on the folded corner doubles, one far away does not", () => {
    const folds: Fold[] = [{ line: { kind: "a", c: 2 }, moving: -1 }];
    expect(flapFits(sq, folds[0])).toBe(true);
    expect(unfoldPoints([[1.5, 1]], folds, sq).sort()).toEqual([[1, 0.5], [1.5, 1]]);
    expect(unfoldPoints([[3, 3]], folds, sq)).toEqual([[3, 3]]);
    // On the crease itself: one hole.
    expect(unfoldPoints([[1, 1]], folds, sq)).toEqual([[1, 1]]);
  });

  it("a flap bigger than the rest is not a partial fold", () => {
    expect(flapFits(sq, { line: { kind: "v", c: 1 }, moving: 1 })).toBe(false);
    expect(flapFits(sq, { line: { kind: "v", c: 1 }, moving: -1 })).toBe(true);
  });

  it("panels still cover the paper exactly and land on the folded shape", () => {
    const folds: Fold[] = [
      { line: { kind: "v", c: 3 }, moving: 1 },
      { line: { kind: "h", c: 2 }, moving: 1 },
      { line: { kind: "a", c: 2 }, moving: -1 },
    ];
    const before = shapes(4, folds);
    expect(flapFits(before[2], folds[2])).toBe(true);
    const fs = facets(4, folds);
    expect(fs.reduce((a, f) => a + area(f.poly), 0)).toBeCloseTo(16, 6);
    for (const f of fs) expect(within(centroid(foldedPoly(f, folds)), before[3])).toBe(true);
  });
});

/** A random mix of full and partial folds on a random paper. */
const foldPlan = fc.record({
  kind: fc.constantFrom<PaperKind>(...PAPER_KINDS),
  S: fc.constantFrom(4, 8),
  picks: fc.array(fc.nat(50), { minLength: 0, maxLength: 3 }),
  punches: fc.array(fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true })), { minLength: 1, maxLength: 4 }),
  cut: fc.option(fc.nat(40)),
});

function buildPlan(plan: { kind: PaperKind; S: number; picks: number[]; punches: [number, number][]; cut: number | null }) {
  const start = paperShape(plan.kind, plan.S);
  const folds: Fold[] = [];
  let shape = start;
  for (const n of plan.picks) {
    const options = [...fullFolds(shape), ...partialFolds(shape)];
    if (!options.length) break;
    const f = options[n % options.length];
    folds.push(f);
    shape = shapes(plan.S, folds, start).at(-1)!;
  }
  const xs = shape.map((p) => p[0]);
  const ys = shape.map((p) => p[1]);
  const punches = plan.punches.map(([u, v]) => snapPunch([Math.min(...xs) + u * (Math.max(...xs) - Math.min(...xs)), Math.min(...ys) + v * (Math.max(...ys) - Math.min(...ys))], shape, plan.S));
  const cuts = plan.cut === null ? [] : [cornerCut(shape, plan.cut % shape.length, plan.S === 8 ? 1.5 : 1)];
  return { start, folds, shape, punches, cuts };
}

describe("a punch anywhere, with cuts too", () => {
  it("punches snap to the half-grid or a corner of the folded paper, edges and fold lines included", () => {
    const folded = shapes(4, [{ line: { kind: "v", c: 2 }, moving: 1 }]).at(-1)!;
    expect(snapPunch([1.9, 1.1], folded, 4)).toEqual([2, 1]); // on the fold
    expect(snapPunch([0.1, 3.9], folded, 4)).toEqual([0, 4]); // a corner of the sheet
    expect(snapPunch([1.2, 0.1], folded, 4)).toEqual([1, 0]); // an open edge
    const round = paperShape("circle", 4);
    const p = snapPunch([3.95, 2.45], round, 4);
    expect(within(p, round)).toBe(true);
  });

  it("a half hole on a fold opens into one whole hole; a quarter hole where two folds meet, into one", () => {
    const folds: Fold[] = [
      { line: { kind: "v", c: 2 }, moving: 1 },
      { line: { kind: "h", c: 2 }, moving: 1 },
    ];
    const sq = square(4);
    expect(unfoldPoints([[2, 2]], folds, sq)).toEqual([[2, 2]]);
    // The quarter disc in the folded corner opens into the full disc.
    const open = unfoldPolys([holeDisc([2, 2])], folds, sq);
    expect(open.reduce((a, p) => a + area(p), 0)).toBeCloseTo(area(holeDisc([2, 2])), 6);
    expect(isPaperAt([2.1, 2.1], sq, open)).toBe(false);
    expect(isPaperAt([1.9, 1.9], sq, open)).toBe(false);
  });

  it("holes and a corner cut together open the right way (bug: the result was garbled)", () => {
    const sq = square(4);
    const folds: Fold[] = [
      { line: { kind: "v", c: 2 }, moving: 1 },
      { line: { kind: "h", c: 2 }, moving: 1 },
    ];
    const final = shapes(4, folds).at(-1)!;
    const cut = cornerCut(final, final.findIndex((p) => p[0] === 0 && p[1] === 0), 1.5);
    const punches: Pt[] = [
      [0.3, 0.3], // wholly inside the cut corner (the leg is 1 here): cut away with it
      [1.5, 1.5],
      [1, 0], // on the cut's edge and the sheet's edge
    ];
    const holes = unfoldPoints(punches, folds, sq);
    const cuts = unfoldPolys([cut], folds, sq);
    // The four holes inside the cut corners are gone with the corners, not drawn on top of them.
    const shown = visibleHoles(holes, cuts, sq);
    expect(shown.some((h) => h[0] === 0.3 && h[1] === 0.3)).toBe(false);
    expect(shown.filter((h) => [0.3, 3.7].includes(h[0]) && [0.3, 3.7].includes(h[1]))).toHaveLength(0);
    expect(shown.filter((h) => [0.5, 1.5, 2.5, 3.5].includes(h[0]) && [0.5, 1.5, 2.5, 3.5].includes(h[1])).sort()).toEqual([
      [1.5, 1.5],
      [1.5, 2.5],
      [2.5, 1.5],
      [2.5, 2.5],
    ]);
    // And the opened picture is the folded one, point for point.
    checkOpenMatchesFolded(4, sq, folds, punches, [cut]);
    // Symmetric about both creases.
    const gone = unfoldPolys([...punches.map((p) => holeDisc(p)), cut], folds, sq);
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 32; j++) {
        const p: Pt = [i / 8 + 0.0137, j / 8 + 0.0291];
        for (const f of folds) expect(isPaperAt(reflect(p, f.line), sq, gone)).toBe(isPaperAt(p, sq, gone));
      }
  });

  it("a hole half inside a cut corner leaves a notch and is counted; one wholly inside goes with the corner", () => {
    const sq = square(4);
    const folds: Fold[] = [
      { line: { kind: "v", c: 2 }, moving: 1 },
      { line: { kind: "h", c: 2 }, moving: 1 },
    ];
    const final = shapes(4, folds).at(-1)!;
    const cut = cornerCut(final, final.findIndex((p) => p[0] === 0 && p[1] === 0), 1);
    const cuts = unfoldPolys([cut], folds, sq);
    // (0.5, 0.5) sits on the cut line x + y = 1: half the hole is left, in all four corners.
    expect(visibleHoles(unfoldPoints([[0.5, 0.5]], folds, sq), cuts, sq)).toHaveLength(4);
    // (0.25, 0.25) is wholly inside the cut corner.
    expect(visibleHoles(unfoldPoints([[0.25, 0.25]], folds, sq), cuts, sq)).toHaveLength(0);
    // Open-edge half holes count too.
    expect(visibleHoles(unfoldPoints([[0, 1.5]], folds, sq), cuts, sq)).toHaveLength(4);
  });

  it("any paper, full and partial folds, punches anywhere and a cut: the open sheet matches the folded one", () => {
    fc.assert(
      fc.property(foldPlan, (plan) => {
        const { start, folds, punches, cuts } = buildPlan(plan);
        checkOpenMatchesFolded(plan.S, start, folds, punches, cuts);
        // Hole centres: each opened hole folds back onto a punch.
        for (const h of unfoldPoints(punches, folds, start)) {
          expect(within(h, start)).toBe(true);
          const q = foldPoint(h, folds);
          expect(punches.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-5)).toBe(true);
        }
      }),
      { numRuns: 120 },
    );
  }, 60_000);
});

describe("transparent paper", () => {
  it("a mark on the flap turns over (mirrored); a slide keeps it the same way round", () => {
    const folds: Fold[] = [{ line: { kind: "v", c: 2 }, moving: 1 }];
    const m = cellTriangle(3, 0, 0); // right angle bottom-left of cell (3, 0)
    expect(samePoly(foldMark(m, folds)!, cellTriangle(0, 0, 1))).toBe(true);
    expect(samePoly(foldMark(m, folds, true)!, cellTriangle(0, 0, 0))).toBe(true);
    // A mark that stays is not moved.
    expect(samePoly(foldMark(cellTriangle(1, 2, 3), folds)!, cellTriangle(1, 2, 3))).toBe(true);
  });

  it("questions: the answer is every mark folded point by point; four different pictures", () => {
    fc.assert(
      fc.property(level, seed, (l, s) => {
        const q = makePaperQuestion("transparent", l, s);
        if (q.type !== "transparent") throw new Error("type");
        expect(q).toEqual(makePaperQuestion("transparent", l, s));
        const final = shapes(q.S, q.folds).at(-1)!;
        const truth = q.marks.map((m) => m.map((p) => foldPoint(p, q.folds)));
        expect(marksKey(q.options[q.answer])).toBe(marksKey(truth));
        expect(new Set(q.options.map(marksKey)).size).toBe(4);
        expect(q.mistakes.filter((m) => m === null)).toHaveLength(1);
        for (const opt of q.options) for (const m of opt) for (const p of m) expect(within(p, final)).toBe(true);
        if (l === 3) expect(q.folds.some((f) => f.line.kind === "d" || f.line.kind === "a")).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
