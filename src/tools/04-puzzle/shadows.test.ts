import { afterEach, describe, expect, it, vi } from "vitest";
import { areaOf, boxOf, normalize, placedTris, simpleFigures, tangramFigures, unionOf, type PieceKind } from "@/generators/puzzle";
import { poseOf } from "./Pictures";
import { BIG_SET, loadMyShadows, MAX_H, MAX_W, randomShadow, SET_KINDS, setShadows, shadowFromPoses, storeMyShadows, type SetName } from "./shadows";
import { trayPoses, VIEW } from "./layout";
import { posePt } from "./Pictures";
import { PIECES } from "@/generators/puzzle";

const SETS: SetName[] = ["tangram", "simple", "big"];
const key = (ids: number[]) => [...ids].sort((a, b) => a - b).join();

describe("shadows of each set", () => {
  it("has more shadows than the questions use, each built exactly by its own solution", () => {
    expect(setShadows("tangram").length).toBeGreaterThan(tangramFigures().length);
    expect(setShadows("simple").length).toBeGreaterThan(simpleFigures().length);
    expect(setShadows("big").length).toBeGreaterThanOrEqual(6);
    for (const set of SETS)
      for (const s of setShadows(set)) {
        expect(key(unionOf(s.solution))).toBe(key(s.ids));
        expect(s.solution.map((p) => p.kind).sort()).toEqual([...SET_KINDS[set]].sort());
        const [x0, y0, x1, y1] = boxOf(s.ids);
        expect(x1 - x0).toBeLessThanOrEqual(MAX_W);
        expect(y1 - y0).toBeLessThanOrEqual(MAX_H);
      }
  });

  it("keeps the question figures first, so #show=puzzle-n links point at the same shadow", () => {
    expect(setShadows("tangram").slice(0, tangramFigures().length).map((s) => s.name)).toEqual(tangramFigures().map((f) => f.name));
    expect(setShadows("simple").slice(0, simpleFigures().length).map((s) => s.name)).toEqual(simpleFigures().map((f) => f.name));
  });

  it("names each shadow of a set once", () => {
    for (const set of SETS) expect(new Set(setShadows(set).map((s) => s.name)).size).toBe(setShadows(set).length);
  });

  it("lays the 13 pieces of the big set in the tray, inside the board", () => {
    const area = BIG_SET.reduce((s, k) => s + areaOf(k), 0);
    expect(area).toBe(96); // 24 squares
    const tray = trayPoses(BIG_SET.map((kind) => ({ kind })));
    const ys = tray.flatMap((pose, i) => PIECES[BIG_SET[i]].poly.map((v) => posePt(pose, v)[1]));
    expect(Math.max(...ys)).toBeLessThanOrEqual(VIEW[3] - 0.5);
  });
});

describe("a fresh random shadow", () => {
  it("uses every piece once and fits the board", () => {
    for (const set of SETS)
      for (let seed = 1; seed <= 8; seed++) {
        const s = randomShadow(set, seed)!;
        expect(s).not.toBeNull();
        expect(s.solution.map((p) => p.kind).sort()).toEqual([...SET_KINDS[set]].sort());
        expect(key(unionOf(s.solution))).toBe(key(s.ids));
      }
  });
});

describe("the child's own shadow", () => {
  const kinds: PieceKind[] = ["midTri", "midTri", "unit"];
  // Two mid triangles make a 2×2 square; a unit square beside it.
  const placed = [
    { kind: "midTri" as const, k: 0, flip: false, x: 14, y: 4 },
    { kind: "midTri" as const, k: 2, flip: false, x: 16, y: 6 },
    { kind: "unit" as const, k: 0, flip: false, x: 16, y: 4 },
  ];
  const poses = placed.map(poseOf);

  it("is made from pieces that touch, square on the lattice", () => {
    const c = shadowFromPoses(kinds, poses);
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.ids).toEqual(normalize(placed.flatMap(placedTris)).tris);
    expect(key(unionOf(c.solution))).toBe(key(c.ids));
  });

  it("is refused when pieces lie on top of each other, apart, or crooked", () => {
    expect(shadowFromPoses(kinds, [poses[0], poses[0], poses[2]]).ok).toBe(false);
    expect(shadowFromPoses(kinds, [poses[0], poses[1], { ...poses[2], x: 1 }]).ok).toBe(false);
    expect(shadowFromPoses(kinds, [poses[0], poses[1], { ...poses[2], a: 45 }]).ok).toBe(false);
  });
});

describe("keeping shadows on this device", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("saves and loads, and skips broken entries", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
    const s = setShadows("simple")[0];
    expect(storeMyShadows([{ set: "simple", name: "سایه من ۱", ids: s.ids, solution: s.solution }])).toBe(true);
    expect(loadMyShadows()).toHaveLength(1);
    store.set([...store.keys()][0], JSON.stringify([{ nope: 1 }, { set: "simple", name: "x", ids: [], solution: [] }]));
    expect(loadMyShadows()).toHaveLength(1);
  });

  it("does not throw when storage is blocked", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(loadMyShadows()).toEqual([]);
    expect(storeMyShadows([])).toBe(false);
  });
});
