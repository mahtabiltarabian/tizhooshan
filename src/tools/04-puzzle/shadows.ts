// Shadows for explore and show me: each piece set's own figures, more
// figures than the questions use (the question generator keeps its lists so
// old links and seeds still give the same questions), a fresh random shadow
// made from the pieces, and shadows the child makes and keeps on this device.

import {
  assemble,
  boxOf,
  isSolid,
  normalize,
  placedTris,
  polyTris,
  SIMPLE_SET,
  simpleFigures,
  solveOnce,
  TANGRAM,
  tangramFigures,
  unionOf,
  type PieceKind,
  type Placement,
  type Pt,
} from "@/generators/puzzle";
import { mulberry32 } from "@/generators/random";
import type { Pose } from "./Pictures";

export type SetName = "tangram" | "simple" | "big";

export interface Shadow {
  name: string;
  /** Tris of the shadow, moved to start at cell 0, 0. */
  ids: number[];
  /** One way to build it (for guide lines and «نشانم بده»). */
  solution: Placement[];
  /** Made by the child (kept on this device). */
  custom?: boolean;
}

/** More pieces: 13 of them, 24 squares in all; all corners square or half-square, so many shapes work. */
export const BIG_SET: PieceKind[] = ["bigSquare", "ell", "ell", "domino", "domino", "domino", "midTri", "midTri", "smallTri", "unit", "unit", "half", "half"];

type Fig = { name: string; poly: Pt[] };

/** Tangram figures beyond the seven the questions use (the tests check each with the solver). */
const MORE_TANGRAM: Fig[] = [
  { name: "مستطیل کج", poly: [[0, 2], [2, 0], [6, 4], [4, 6]] },
  { name: "بادبادک", poly: [[2, 0], [4, 2], [4, 4], [2, 6], [0, 4], [0, 2]] },
  { name: "قیف", poly: [[0, 0], [6, 0], [4, 2], [4, 6], [2, 6], [2, 2]] },
];

/** More figures of the simple set (10 squares). */
const MORE_SIMPLE: Fig[] = [
  { name: "حرف T", poly: [[0, 0], [4, 0], [4, 1], [3, 1], [3, 4], [1, 4], [1, 1], [0, 1]] },
  { name: "حرف L", poly: [[0, 0], [2, 0], [2, 3], [4, 3], [4, 4], [0, 4]] },
  { name: "مار", poly: [[0, 0], [3, 0], [3, 1], [4, 1], [4, 3], [1, 3], [1, 2], [0, 2]] },
  { name: "پیکان", poly: [[0, 1], [3, 1], [3, 0], [5, 2], [3, 4], [3, 3], [0, 3]] },
  { name: "نعل اسب", poly: [[0, 0], [4, 0], [4, 4], [3, 4], [3, 1], [1, 1], [1, 4], [0, 4]] },
  { name: "صندلی", poly: [[0, 0], [1, 0], [1, 2], [3, 2], [3, 0], [4, 0], [4, 3], [1, 3], [1, 5], [0, 5]] },
  { name: "برج", poly: [[0, 0], [2, 0], [2, 5], [0, 5]] },
];

/** Figures of the big set (24 squares). */
const BIG_FIGURES: Fig[] = [
  { name: "مستطیل", poly: [[0, 0], [6, 0], [6, 4], [0, 4]] },
  { name: "مستطیل دراز", poly: [[0, 0], [8, 0], [8, 3], [0, 3]] },
  { name: "خانه", poly: [[0, 2], [2, 0], [4, 2], [4, 7], [0, 7]] },
  { name: "حرف T", poly: [[0, 0], [6, 0], [6, 2], [4, 2], [4, 8], [2, 8], [2, 2], [0, 2]] },
  { name: "شش‌ضلعی", poly: [[0, 2], [2, 0], [6, 0], [8, 2], [6, 4], [2, 4]] },
  { name: "پله", poly: [[0, 0], [2, 0], [2, 2], [4, 2], [4, 4], [6, 4], [6, 6], [0, 6]] },
];

export const SET_KINDS: Record<SetName, PieceKind[]> = { tangram: TANGRAM, simple: SIMPLE_SET, big: BIG_SET };

const solved = (figs: Fig[], kinds: PieceKind[]): Shadow[] =>
  figs.flatMap((f) => {
    const ids = normalize(polyTris(f.poly)).tris;
    const solution = solveOnce(ids, kinds, true);
    return solution ? [{ name: f.name, ids, solution }] : [];
  });

const memo = new Map<SetName, Shadow[]>();
/** The ready-made shadows of a set: the question figures first (so #show=puzzle-2 links still point at the same one), then the extra ones. */
export function setShadows(set: SetName): Shadow[] {
  let out = memo.get(set);
  if (!out) {
    const base = set === "tangram" ? tangramFigures() : set === "simple" ? simpleFigures() : [];
    const more = set === "tangram" ? MORE_TANGRAM : set === "simple" ? MORE_SIMPLE : BIG_FIGURES;
    out = solved([...base, ...more], SET_KINDS[set]);
    memo.set(set, out);
  }
  return out;
}

/** Largest shadow the right half of the board holds, in cells. */
export const MAX_W = 11;
export const MAX_H = 11;

const fits = (ids: number[]) => {
  const [x0, y0, x1, y1] = boxOf(ids);
  return x1 - x0 <= MAX_W && y1 - y0 <= MAX_H;
};

/** Placements moved together so their union starts at cell 0, 0. */
function normalized(ps: Placement[]): { ids: number[]; solution: Placement[] } {
  const { tris, shift } = normalize(unionOf(ps));
  return { ids: tris, solution: ps.map((p) => ({ ...p, x: p.x + shift[0], y: p.y + shift[1] })) };
}

/** A new shadow made from all the pieces of a set, put together at random edge to edge. */
export function randomShadow(set: SetName, seed: number): Shadow | null {
  const rng = mulberry32(seed);
  for (let i = 0; i < 6; i++) {
    const ps = assemble(rng, SET_KINDS[set], true);
    if (!ps) continue;
    const s = normalized(ps);
    if (fits(s.ids)) return { name: "سایه تازه", ...s };
  }
  return null;
}

export type ShadowCheck = { ok: true; ids: number[]; solution: Placement[] } | { ok: false; why: string };

/** Can the pieces as they lie become a new shadow? All of them, square on the lattice, not on top of each other, one solid piece. */
export function shadowFromPoses(kinds: PieceKind[], poses: Pose[]): ShadowCheck {
  const ps: Placement[] = [];
  for (let i = 0; i < kinds.length; i++) {
    const p = poses[i];
    const a = ((Math.round(p.a) % 360) + 360) % 360;
    if (a % 90 || Math.abs(p.x - Math.round(p.x)) > 1e-6 || Math.abs(p.y - Math.round(p.y)) > 1e-6)
      return { ok: false, why: "یک قطعه کج مانده؛ اول آن را صاف کن (چرخش ۹۰ درجه)." };
    ps.push({ kind: kinds[i], k: a / 90, flip: p.sx < 0, x: Math.round(p.x), y: Math.round(p.y) });
  }
  const all = ps.flatMap(placedTris);
  if (new Set(all).size !== all.length) return { ok: false, why: "دو قطعه روی هم افتاده‌اند؛ سایه باید از قطعه‌هایی ساخته شود که روی هم نیستند." };
  const s = normalized(ps);
  if (!isSolid(s.ids)) return { ok: false, why: "همه قطعه‌ها باید با یک ضلع به هم چسبیده باشند و وسطشان جای خالی نماند." };
  if (!fits(s.ids)) return { ok: false, why: "این شکل برای صفحه بزرگ است؛ پهنا و بلندی‌اش باید حداکثر ۱۱ خانه باشد." };
  return { ok: true, ...s };
}

// ── Kept on this device ──

const KEY = "tizhooshan.puzzle.myShadows.v1";

export interface SavedShadow {
  set: SetName;
  name: string;
  ids: number[];
  solution: Placement[];
}

const isSaved = (x: unknown): x is SavedShadow => {
  const s = x as SavedShadow;
  return !!s && typeof s.name === "string" && (s.set === "tangram" || s.set === "simple" || s.set === "big") && Array.isArray(s.ids) && Array.isArray(s.solution);
};

/** The child's shadows; an empty list when storage is off or broken. */
export function loadMyShadows(): SavedShadow[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(isSaved) : [];
  } catch {
    return [];
  }
}

/** Saves the list; false when the browser does not let us (private window, storage full). */
export function storeMyShadows(list: SavedShadow[]): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}
