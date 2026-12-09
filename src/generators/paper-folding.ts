// Paper folding (tool 2). Pure TypeScript.
//
// The paper is an S×S square in paper coordinates (x right, y up), lying on a
// grid of unit cells. A fold reflects one side of a line onto the other.
// Folds are only made along symmetry lines of the current folded shape, so
// each fold halves it. Fold lines sit on whole-number coordinates, so a cell
// centre always reflects onto a cell centre.
//
// Holes punched in the folded paper go through every layer; unfolding mirrors
// them back across each fold line, last fold first.

import { mulberry32, randInt, shuffle, type Rng } from "./random";

export type Level = 1 | 2 | 3;
export type Pt = [number, number];
export type Poly = Pt[];

/** v: x = c · h: y = c · d: y − x = c (rising diagonal) · a: x + y = c (falling diagonal) */
export type LineKind = "v" | "h" | "d" | "a";
export interface FoldLine {
  kind: LineKind;
  c: number;
}
/** `moving`: which side of the line is lifted and folded over (sign of `side`). */
export interface Fold {
  line: FoldLine;
  moving: 1 | -1;
}

const EPS = 1e-7;
const R2 = Math.SQRT1_2;
const clean = (v: number) => Math.round(v * 1e6) / 1e6 || 0;

export function lineNormal(l: FoldLine): { n: Pt; o: number } {
  switch (l.kind) {
    case "v":
      return { n: [1, 0], o: l.c };
    case "h":
      return { n: [0, 1], o: l.c };
    case "d":
      return { n: [-R2, R2], o: l.c * R2 };
    case "a":
      return { n: [R2, R2], o: l.c * R2 };
  }
}

/** Signed distance from the line (positive on the normal's side). */
export const side = (p: Pt, l: FoldLine) => {
  const { n, o } = lineNormal(l);
  return n[0] * p[0] + n[1] * p[1] - o;
};

export function reflect(p: Pt, l: FoldLine): Pt {
  const { n } = lineNormal(l);
  const s = side(p, l);
  return [clean(p[0] - 2 * s * n[0]), clean(p[1] - 2 * s * n[1])];
}

export const reflectPoly = (poly: Poly, l: FoldLine): Poly => poly.map((p) => reflect(p, l));

/** Part of a convex polygon on one side of a line (keep = +1: side ≥ 0). */
export function clip(poly: Poly, l: FoldLine, keep: 1 | -1): Poly {
  const out: Poly = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const sa = keep * side(a, l);
    const sb = keep * side(b, l);
    if (sa >= -EPS) out.push(a);
    if ((sa > EPS && sb < -EPS) || (sa < -EPS && sb > EPS)) {
      const t = sa / (sa - sb);
      out.push([clean(a[0] + t * (b[0] - a[0])), clean(a[1] + t * (b[1] - a[1]))]);
    }
  }
  return dedupe(out);
}

/** Intersection of two convex polygons. */
export function intersect(a: Poly, b: Poly): Poly {
  let out = a;
  for (let i = 0; i < b.length && out.length; i++) {
    const p = b[i];
    const q = b[(i + 1) % b.length];
    // Keep the side of edge pq that holds b's interior.
    const inner = centroid(b);
    out = clipByEdge(out, p, q, inner);
  }
  return out;
}

function clipByEdge(poly: Poly, p: Pt, q: Pt, inner: Pt): Poly {
  const f = (r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const sgn = Math.sign(f(inner)) || 1;
  const out: Poly = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const sa = sgn * f(a);
    const sb = sgn * f(b);
    if (sa >= -EPS) out.push(a);
    if ((sa > EPS && sb < -EPS) || (sa < -EPS && sb > EPS)) {
      const t = sa / (sa - sb);
      out.push([clean(a[0] + t * (b[0] - a[0])), clean(a[1] + t * (b[1] - a[1]))]);
    }
  }
  return dedupe(out);
}

function dedupe(poly: Poly): Poly {
  const out: Poly = [];
  for (const p of poly) {
    const last = out[out.length - 1];
    if (!last || Math.abs(last[0] - p[0]) > EPS || Math.abs(last[1] - p[1]) > EPS) out.push(p);
  }
  if (out.length > 1 && Math.abs(out[0][0] - out[out.length - 1][0]) < EPS && Math.abs(out[0][1] - out[out.length - 1][1]) < EPS) out.pop();
  return out;
}

export function area(poly: Poly): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

export function centroid(poly: Poly): Pt {
  let cx = 0;
  let cy = 0;
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const cr = x1 * y2 - x2 * y1;
    a += cr;
    cx += (x1 + x2) * cr;
    cy += (y1 + y2) * cr;
  }
  return [clean(cx / (3 * a)), clean(cy / (3 * a))];
}

const samePoint = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5;

/** Same polygon (same vertices, any order or orientation). */
export const samePoly = (a: Poly, b: Poly) => a.length === b.length && a.every((p) => b.some((q) => samePoint(p, q)));

/** Strictly inside a convex polygon. */
export function inside(p: Pt, poly: Poly): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const cr = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (Math.abs(cr) < EPS) return false;
    const s = Math.sign(cr);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

export const square = (S: number): Poly => [
  [0, 0],
  [S, 0],
  [S, S],
  [0, S],
];

/** The folded shape after a fold: the side that stays. */
export const foldShape = (poly: Poly, f: Fold): Poly => clip(poly, f.line, (-f.moving) as 1 | -1);

/** Shapes before each fold, then the final folded shape (length = folds + 1). `start`: the open paper (default the S×S square). */
export function shapes(S: number, folds: Fold[], start: Poly = square(S)): Poly[] {
  const out = [start];
  for (const f of folds) out.push(foldShape(out[out.length - 1], f));
  return out;
}

/** Lines through the shape's centre (on whole numbers) that are mirror lines of it. */
export function symmetryLines(poly: Poly, kinds: LineKind[] = ["v", "h", "d", "a"]): FoldLine[] {
  const [cx, cy] = centroid(poly);
  const candidates: FoldLine[] = [
    { kind: "v", c: cx },
    { kind: "h", c: cy },
    { kind: "d", c: clean(cy - cx) },
    { kind: "a", c: clean(cx + cy) },
  ];
  return candidates.filter((l) => kinds.includes(l.kind) && Number.isInteger(l.c) && samePoly(reflectPoly(poly, l), poly));
}

const inSquare = (p: Pt, S: number) => p[0] > 0 && p[1] > 0 && p[0] < S && p[1] < S;
const dedupePts = (pts: Pt[]) => pts.filter((p, i) => pts.findIndex((q) => samePoint(p, q)) === i);

/**
 * Unfold points punched through the folded paper: mirror across each fold,
 * last first. With `start` (the paper before the first of these folds) a
 * mirror image is kept only where there was paper under the flap, which is
 * what a partial fold needs; full folds give the same either way.
 */
export function unfoldPoints(pts: Pt[], folds: Fold[], start?: Poly): Pt[] {
  const before = start && shapes(0, folds, start);
  let out = dedupePts(pts);
  for (let i = folds.length - 1; i >= 0; i--) {
    const mirrored = out.map((p) => reflect(p, folds[i].line)).filter((p) => !before || within(p, before[i]));
    out = dedupePts([...out, ...mirrored]);
  }
  return out;
}

/** Unfold polygons (cut-away pieces) the same way; with `start`, each mirror image is trimmed to the paper under the flap. */
export function unfoldPolys(polys: Poly[], folds: Fold[], start?: Poly): Poly[] {
  const before = start && shapes(0, folds, start);
  // A hole punched at the edge sticks out of the paper: only the part on the paper counts.
  let out = before ? polys.map((p) => intersect(p, before[folds.length])).filter((p) => p.length > 2 && area(p) > EPS) : polys;
  for (let i = folds.length - 1; i >= 0; i--) {
    const mirrored = out.map((p) => reflectPoly(p, folds[i].line));
    out = [...out, ...(before ? mirrored.map((p) => intersect(p, before[i])).filter((p) => p.length > 2 && area(p) > EPS) : mirrored)];
  }
  return out;
}

/** Unfold cut segments the same way; with `start`, each mirror image is trimmed to the paper under the flap. */
export function unfoldSegments(segs: [Pt, Pt][], folds: Fold[], start?: Poly): [Pt, Pt][] {
  const before = start && shapes(0, folds, start);
  let out = segs;
  for (let i = folds.length - 1; i >= 0; i--) {
    const mirrored = out.map(([a, b]): [Pt, Pt] => [reflect(a, folds[i].line), reflect(b, folds[i].line)]);
    out = [...out, ...(before ? mirrored.map((sg) => clipSegment(sg, before[i])).filter((sg): sg is [Pt, Pt] => !!sg) : mirrored)];
  }
  return out;
}

/**
 * Fold lines as creases on the opened paper (later folds are mirrored by
 * earlier ones). With `from`, the paper is still folded by the first `from`
 * folds and only the creases of the folds after them are shown.
 */
export function creases(S: number, folds: Fold[], from = 0, start?: Poly): [Pt, Pt][] {
  const before = shapes(S, folds, start);
  return folds.flatMap((f, i) => {
    if (i < from) return [];
    const c = chord(f.line, before[i]);
    return c ? unfoldSegments([c], folds.slice(from, i), start && before[from]) : [];
  });
}

export const cellKey = (p: Pt) => `${Math.floor(p[0])},${Math.floor(p[1])}`;
export const cellCenter = (i: number, j: number): Pt => [i + 0.5, j + 0.5];
export const holeCells = (pts: Pt[]) => [...new Set(pts.map(cellKey))].sort();

/** The part of a straight line inside a convex polygon (null if it misses). */
export function chord(l: FoldLine, poly: Poly): [Pt, Pt] | null {
  const pts: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const sa = side(a, l);
    const sb = side(b, l);
    if (Math.abs(sa) < EPS) pts.push(a);
    else if ((sa > 0 && sb < -EPS) || (sa < 0 && sb > EPS)) {
      const t = sa / (sa - sb);
      pts.push([clean(a[0] + t * (b[0] - a[0])), clean(a[1] + t * (b[1] - a[1]))]);
    }
  }
  const uniq = dedupePts(pts);
  return uniq.length >= 2 ? [uniq[0], uniq[uniq.length - 1]] : null;
}

/**
 * Pieces of the S×S paper after cutting along all `segs` (each cut has no
 * width; we rasterise at `res` px per unit and count connected regions).
 */
export function countPieces(S: number, segs: [Pt, Pt][], res = 24): number {
  const W = S * res;
  const blocked = new Uint8Array(W * W);
  const half = 0.9 / res;
  for (const [a, b] of segs) {
    const minX = Math.max(0, Math.floor((Math.min(a[0], b[0]) - half) * res));
    const maxX = Math.min(W - 1, Math.ceil((Math.max(a[0], b[0]) + half) * res));
    const minY = Math.max(0, Math.floor((Math.min(a[1], b[1]) - half) * res));
    const maxY = Math.min(W - 1, Math.ceil((Math.max(a[1], b[1]) + half) * res));
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    for (let v = minY; v <= maxY; v++)
      for (let u = minX; u <= maxX; u++) {
        const px = (u + 0.5) / res;
        const py = (v + 0.5) / res;
        const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len2));
        const qx = a[0] + t * dx - px;
        const qy = a[1] + t * dy - py;
        if (qx * qx + qy * qy < half * half) blocked[v * W + u] = 1;
      }
  }
  const seen = new Uint8Array(W * W);
  const minSize = 0.05 * res * res;
  let pieces = 0;
  const stack: number[] = [];
  for (let start = 0; start < W * W; start++) {
    if (blocked[start] || seen[start]) continue;
    let size = 0;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const k = stack.pop()!;
      size++;
      const u = k % W;
      const v = (k - u) / W;
      for (const [nu, nv] of [
        [u + 1, v],
        [u - 1, v],
        [u, v + 1],
        [u, v - 1],
      ]) {
        if (nu < 0 || nv < 0 || nu >= W || nv >= W) continue;
        const n = nv * W + nu;
        if (!blocked[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    if (size >= minSize) pieces++;
  }
  return pieces;
}

/** Bitmap key of the cut-away area, for telling pictures apart. */
export function maskKey(S: number, polys: Poly[], res = 8): string {
  let key = "";
  for (let v = 0; v < S * res; v++)
    for (let u = 0; u < S * res; u++) {
      const p: Pt = [(u + 0.5) / res, (v + 0.5) / res];
      key += polys.some((poly) => inside(p, poly)) ? "1" : "0";
    }
  return key;
}

// ---------------------------------------------------------------------------
// Free cuts (explore). The child draws a path of straight segments on the
// folded shape, every corner on the half-grid. A path from edge to edge cuts
// the shape in two and one part falls away; a path that starts inside and
// comes back to its start cuts out the loop. The part that falls away is cut
// from every layer, so unfolding mirrors it across each fold (unfoldPolys).

/** Inside or on the edge of any simple polygon (convex or not). */
export function pointInPoly(p: Pt, poly: Poly): boolean {
  if (onBoundary(p, poly)) return true;
  let into = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) into = !into;
  }
  return into;
}

/** Inside or on the edge of a convex polygon. */
const inOrOn = (p: Pt, poly: Poly) => inside(p, poly) || onBoundary(p, poly);

/** The half-grid point (multiples of ½) of the shape, edge included, or corner of the shape, nearest to p. */
export function snapToShape(p: Pt, shape: Poly, S: number): Pt {
  let best: Pt = [0, 0];
  let bestD = Infinity;
  for (let v = 0; v <= 2 * S; v++)
    for (let u = 0; u <= 2 * S; u++) {
      const q: Pt = [u / 2, v / 2];
      const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if (d < bestD - EPS && inOrOn(q, shape)) {
        best = q;
        bestD = d;
      }
    }
  // The paper's own corners too (a round sheet has few grid points on its edge).
  for (const q of shape) {
    const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
    if (d < bestD - EPS) {
      best = q;
      bestD = d;
    }
  }
  return best;
}

const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const onSegment = (p: Pt, a: Pt, b: Pt) =>
  Math.abs(cross(a, b, p)) < EPS && p[0] >= Math.min(a[0], b[0]) - EPS && p[0] <= Math.max(a[0], b[0]) + EPS && p[1] >= Math.min(a[1], b[1]) - EPS && p[1] <= Math.max(a[1], b[1]) + EPS;

/** Do segments ab and cd meet anywhere except at the `shared` points? */
export function segmentsMeet(a: Pt, b: Pt, c: Pt, d: Pt, shared: Pt[] = []): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) return true;
  const free = (p: Pt) => !shared.some((q) => samePoint(p, q));
  return (free(a) && onSegment(a, c, d)) || (free(b) && onSegment(b, c, d)) || (free(c) && onSegment(c, a, b)) || (free(d) && onSegment(d, a, b));
}

/** Where a point on the edge of a polygon sits: edge index plus how far along it (0 … <1). */
function edgePos(p: Pt, poly: Poly): number {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (onSegment(p, a, b)) {
      const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len2;
      if (t < 1 - EPS) return i + Math.max(0, t);
    }
  }
  return -1;
}

/** The polygon's corners met walking forward along its edge from position `from` to `to` (both excluded). */
function walk(poly: Poly, from: number, to: number): Pt[] {
  const n = poly.length;
  const span = (to - from + n) % n;
  const out: Pt[] = [];
  // Corners in walking order: the one after `from`'s edge start comes first.
  for (let step = 1; step <= n; step++) {
    const k = (Math.floor(from) + step) % n;
    const d = (k - from + n) % n;
    if (d > EPS && d < span - EPS) out.push(poly[k]);
  }
  return out;
}

/**
 * The two parts of a convex shape cut along `path`, which runs from one edge
 * point to another with every other corner strictly inside. Null if the
 * path is not such a cut.
 */
export function splitConvex(shape: Poly, path: Pt[]): [Poly, Poly] | null {
  if (path.length < 2) return null;
  const first = path[0];
  const last = path[path.length - 1];
  const a = edgePos(first, shape);
  const b = edgePos(last, shape);
  if (a < 0 || b < 0 || samePoint(first, last)) return null;
  if (path.slice(1, -1).some((p) => !inside(p, shape))) return null;
  const one = dedupe([...path, ...walk(shape, b, a)]);
  const two = dedupe([...[...path].reverse(), ...walk(shape, a, b)]);
  if (area(one) < EPS || area(two) < EPS) return null;
  return [one, two];
}

/** A free cut on the folded shape: the path drawn and the part that falls away. */
export interface FreeCut {
  path: Pt[];
  /** The parts the cut makes (one for a closed loop, two for an edge-to-edge cut). */
  parts: Poly[];
  /** Which part falls away. */
  pick: number;
}

/** The part a free cut takes away. */
export const cutAway = (c: FreeCut): Poly => c.parts[c.pick];

export type CutStep =
  | { kind: "start"; path: Pt[] }
  | { kind: "add"; path: Pt[] }
  | { kind: "done"; cut: FreeCut }
  | { kind: "bad"; why: "same" | "edge" | "crossing" | "insideToEdge" | "outside" };

/**
 * Add the corner `p` to a cut path that is being drawn on `shape`. The path
 * is finished when it reaches the edge again (if it started on the edge) or
 * comes back to its start (if it started inside). For an edge-to-edge cut
 * the smaller part falls away (pick can be changed afterwards).
 */
export function addCutPoint(shape: Poly, path: Pt[], p: Pt): CutStep {
  if (!inOrOn(p, shape)) return { kind: "bad", why: "outside" };
  if (!path.length) return { kind: "start", path: [p] };
  const last = path[path.length - 1];
  if (samePoint(last, p)) return { kind: "bad", why: "same" };
  const startOnEdge = onBoundary(path[0], shape);
  const closing = !startOnEdge && path.length >= 3 && samePoint(p, path[0]);
  // A segment between two edge points that runs along the edge cuts nothing.
  const mid: Pt = [(last[0] + p[0]) / 2, (last[1] + p[1]) / 2];
  if (onBoundary(mid, shape)) return { kind: "bad", why: "edge" };
  for (let i = 0; i + 1 < path.length; i++) {
    const shared = i === path.length - 2 ? [last] : closing && i === 0 ? [path[0]] : [];
    if (segmentsMeet(path[i], path[i + 1], last, p, shared)) return { kind: "bad", why: "crossing" };
  }
  const next = [...path, p];
  if (closing) return { kind: "done", cut: { path: next, parts: [dedupe(path)], pick: 0 } };
  if (onBoundary(p, shape)) {
    if (!startOnEdge) return { kind: "bad", why: "insideToEdge" };
    const parts = splitConvex(shape, next);
    if (!parts) return { kind: "bad", why: "edge" };
    return { kind: "done", cut: { path: next, parts, pick: area(parts[0]) <= area(parts[1]) + EPS ? 0 : 1 } };
  }
  return { kind: "add", path: next };
}

/** Where a point of the open paper ends up once every fold is made. */
export function foldPoint(p: Pt, folds: Fold[]): Pt {
  return folds.reduce((q, f) => (side(q, f.line) * f.moving > EPS ? reflect(q, f.line) : q), p);
}

// ---------------------------------------------------------------------------
// Layers for the 3D animation.

/** One flat panel of paper and, for each fold, whether it was on the moving side. */
export interface Facet {
  /** In paper coordinates (unfolded). */
  poly: Poly;
  moved: boolean[];
}

const applyFolds = (p: Pt, moved: boolean[], folds: Fold[]) => moved.reduce((q, m, j) => (m ? reflect(q, folds[j].line) : q), p);
const undoFolds = (p: Pt, moved: boolean[], folds: Fold[]) => moved.reduceRight((q, m, j) => (m ? reflect(q, folds[j].line) : q), p);

/** Split the paper into the panels that move together; there are 2^folds of them (fewer with partial folds). */
export function facets(S: number, folds: Fold[], start: Poly = square(S)): Facet[] {
  let list: Facet[] = [{ poly: start, moved: [] }];
  folds.forEach((f) => {
    const next: Facet[] = [];
    for (const fa of list) {
      const world = fa.poly.map((p) => applyFolds(p, fa.moved, folds));
      const stay = clip(world, f.line, (-f.moving) as 1 | -1);
      const move = clip(world, f.line, f.moving);
      if (area(stay) > EPS) next.push({ poly: stay.map((p) => undoFolds(p, fa.moved, folds)), moved: [...fa.moved, false] });
      if (area(move) > EPS) next.push({ poly: move.map((p) => undoFolds(p, fa.moved, folds)), moved: [...fa.moved, true] });
    }
    list = next;
  });
  return list;
}

/** Where a panel lies once fully folded (paper coordinates of the table). */
export const foldedPoly = (fa: Facet, folds: Fold[]) => fa.poly.map((p) => applyFolds(p, fa.moved, folds));

// ---------------------------------------------------------------------------
// Random fold sequences.

function randomFolds(rng: Rng, S: number, k: number, kinds: LineKind[], wantDiagonal = false): Fold[] {
  for (let attempt = 0; attempt < 200; attempt++) {
    const folds: Fold[] = [];
    let shape = square(S);
    for (let i = 0; i < k; i++) {
      const lines = symmetryLines(shape, kinds);
      if (!lines.length) break;
      const line = lines[randInt(rng, lines.length)];
      const f: Fold = { line, moving: rng() < 0.5 ? 1 : -1 };
      folds.push(f);
      shape = foldShape(shape, f);
    }
    if (folds.length !== k) continue;
    if (wantDiagonal && !folds.some((f) => f.line.kind === "d" || f.line.kind === "a")) continue;
    return folds;
  }
  throw new Error("no fold sequence");
}

/** Cells of the folded shape where a hole can be punched (inside, never on a fold line). */
export function punchableCells(S: number, folds: Fold[]): Pt[] {
  const final = shapes(S, folds).at(-1)!;
  const out: Pt[] = [];
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const p = cellCenter(i, j);
      if (inside(p, final) && folds.every((f) => Math.abs(side(p, f.line)) > EPS)) out.push(p);
    }
  return out;
}

/** On the edge of a convex polygon (not strictly inside, not outside). */
export function onBoundary(p: Pt, poly: Poly): boolean {
  return poly.some((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const cr = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const dot = (p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]);
    const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    return Math.abs(cr) < EPS && dot > -EPS && dot < len2 + EPS;
  });
}

/**
 * Spots on a fold of the folded shape where a hole can be punched: the middle
 * of a grid edge or a cell centre that lies on a crease. Such a hole goes
 * through the fold itself, so when that fold is opened its two halves meet
 * and make one hole on the crease, not two. Spots on the sheet's own edge are
 * left out (a punch there only bites a notch out of the edge).
 */
export function creaseSpots(S: number, folds: Fold[]): Pt[] {
  if (!folds.length) return [];
  const final = shapes(S, folds).at(-1)!;
  const out: Pt[] = [];
  for (let v = 0; v <= 2 * S; v++)
    for (let u = 0; u <= 2 * S; u++) {
      if (u % 2 === 0 && v % 2 === 0) continue; // grid corners
      const p: Pt = [u / 2, v / 2];
      if (onBoundary(p, final) && unfoldPoints([p], folds).every((q) => inSquare(q, S))) out.push(p);
    }
  return out;
}

/** A small triangle cut off one corner of the folded shape. */
export function cornerCut(shape: Poly, vertex: number, leg = 1): Poly {
  const v = shape[vertex];
  const prev = shape[(vertex + shape.length - 1) % shape.length];
  const next = shape[(vertex + 1) % shape.length];
  const toward = (q: Pt): Pt => {
    const d = Math.hypot(q[0] - v[0], q[1] - v[1]);
    const t = Math.min(leg, d / 2) / d;
    return [clean(v[0] + (q[0] - v[0]) * t), clean(v[1] + (q[1] - v[1]) * t)];
  };
  return [v, toward(next), toward(prev)];
}

// ---------------------------------------------------------------------------
// Any paper, any fold, a punch anywhere (explore).

const TOL = 1e-5;

/** Inside or on the edge of a convex polygon, with room for rounding. */
export function within(p: Pt, poly: Poly, tol = TOL): boolean {
  if (poly.length < 3) return false;
  let a2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a2 += x1 * y2 - x2 * y1;
  }
  const o = Math.sign(a2) || 1;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-12) continue;
    const d = (o * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))) / len;
    if (d < -tol) return false;
  }
  return true;
}

/** Part of segment ab inside a convex polygon (Cyrus–Beck), or null. */
export function clipSegment([a, b]: [Pt, Pt], poly: Poly): [Pt, Pt] | null {
  let a2 = 0;
  for (let i = 0; i < poly.length; i++) a2 += poly[i][0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * poly[i][1];
  const p = a2 < 0 ? [...poly].reverse() : poly;
  let t0 = 0;
  let t1 = 1;
  const d: Pt = [b[0] - a[0], b[1] - a[1]];
  for (let i = 0; i < p.length; i++) {
    const e0 = p[i];
    const e1 = p[(i + 1) % p.length];
    const n: Pt = [-(e1[1] - e0[1]), e1[0] - e0[0]]; // inward for CCW
    const num = n[0] * (a[0] - e0[0]) + n[1] * (a[1] - e0[1]);
    const den = n[0] * d[0] + n[1] * d[1];
    if (Math.abs(den) < 1e-12) {
      if (num < -1e-9) return null;
      continue;
    }
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1 + 1e-9) return null;
  }
  if (t1 - t0 < 1e-6) return null;
  return [
    [clean(a[0] + d[0] * t0), clean(a[1] + d[1] * t0)],
    [clean(a[0] + d[0] * t1), clean(a[1] + d[1] * t1)],
  ];
}

export type PaperKind = "square" | "rect" | "triangle" | "circle";
export const PAPER_KINDS: PaperKind[] = ["square", "rect", "triangle", "circle"];
const CIRCLE_SIDES = 32;

/**
 * The open paper on the S×S board: the whole square, a strip half as tall,
 * a right-angled triangle standing on its long side, or a round sheet (a
 * 32-sided polygon). All are centred, so their mirror lines sit on the grid.
 */
export function paperShape(kind: PaperKind, S: number): Poly {
  switch (kind) {
    case "square":
      return square(S);
    case "rect":
      return [
        [0, S / 4],
        [S, S / 4],
        [S, (3 * S) / 4],
        [0, (3 * S) / 4],
      ];
    case "triangle":
      return [
        [0, S / 4],
        [S, S / 4],
        [S / 2, (3 * S) / 4],
      ];
    case "circle":
      return Array.from({ length: CIRCLE_SIDES }, (_, i): Pt => {
        const t = (2 * Math.PI * i) / CIRCLE_SIDES;
        return [clean(S / 2 + (S / 2) * Math.cos(t)), clean(S / 2 + (S / 2) * Math.sin(t))];
      });
  }
}

/** The line through two points, if it is one of the four kinds. */
function lineThrough(a: Pt, b: Pt): FoldLine | null {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (Math.abs(dx) < 1e-6) return { kind: "v", c: clean(a[0]) };
  if (Math.abs(dy) < 1e-6) return { kind: "h", c: clean(a[1]) };
  if (Math.abs(dx - dy) < 1e-6) return { kind: "d", c: clean(a[1] - a[0]) };
  if (Math.abs(dx + dy) < 1e-6) return { kind: "a", c: clean(a[0] + a[1]) };
  return null;
}

/**
 * A partial fold: the flap is the smaller part and lands wholly on the paper
 * that stays, so the folded paper is the part that stays (as with a full
 * fold), but only where the flap lies are there two layers.
 */
export function flapFits(shape: Poly, f: Fold): boolean {
  const flap = clip(shape, f.line, f.moving);
  const stay = clip(shape, f.line, (-f.moving) as 1 | -1);
  if (flap.length < 3 || stay.length < 3 || area(flap) < EPS) return false;
  return reflectPoly(flap, f.line).every((p) => within(p, stay));
}

/** Folds that turn over only part of the paper: a strip a quarter wide at an edge, or a corner. */
export function partialFolds(shape: Poly): Fold[] {
  const out: Fold[] = [];
  const whole = area(shape);
  const add = (line: FoldLine | null, moving: 1 | -1) => {
    if (!line || !Number.isInteger(line.c)) return;
    if (out.some((o) => o.line.kind === line.kind && Math.abs(o.line.c - line.c) < 1e-6 && o.moving === moving)) return;
    const f: Fold = { line, moving };
    if (flapFits(shape, f) && area(clip(shape, line, moving)) < whole / 2 - 1e-6) out.push(f);
  };
  const xs = shape.map((p) => p[0]);
  const ys = shape.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  add({ kind: "v", c: clean(x1 - (x1 - x0) / 4) }, 1);
  add({ kind: "v", c: clean(x0 + (x1 - x0) / 4) }, -1);
  add({ kind: "h", c: clean(y1 - (y1 - y0) / 4) }, 1);
  add({ kind: "h", c: clean(y0 + (y1 - y0) / 4) }, -1);
  // Corners with a right angle or sharper: fold the tip over, the legs half the shorter edge.
  const n = shape.length;
  shape.forEach((v, i) => {
    const prev = shape[(i + n - 1) % n];
    const next = shape[(i + 1) % n];
    const l1 = Math.hypot(prev[0] - v[0], prev[1] - v[1]);
    const l2 = Math.hypot(next[0] - v[0], next[1] - v[1]);
    if (l1 < EPS || l2 < EPS) return;
    const cos = ((prev[0] - v[0]) * (next[0] - v[0]) + (prev[1] - v[1]) * (next[1] - v[1])) / (l1 * l2);
    if (cos < -1e-6) return; // blunter than a right angle
    const L = Math.min(l1, l2) / 2;
    const p1: Pt = [clean(v[0] + ((prev[0] - v[0]) * L) / l1), clean(v[1] + ((prev[1] - v[1]) * L) / l1)];
    const p2: Pt = [clean(v[0] + ((next[0] - v[0]) * L) / l2), clean(v[1] + ((next[1] - v[1]) * L) / l2)];
    const line = lineThrough(p1, p2);
    if (line) add(line, side(v, line) > 0 ? 1 : -1);
  });
  return out;
}

/** Full folds of a shape: each mirror line, either side over. */
export const fullFolds = (shape: Poly): Fold[] => symmetryLines(shape).flatMap((line) => [1, -1].map((moving) => ({ line, moving: moving as 1 | -1 })));

/** Is `f` a full fold of `shape` (the two halves match)? */
export const isFullFold = (shape: Poly, f: Fold) => symmetryLines(shape).some((l) => l.kind === f.line.kind && Math.abs(l.c - f.line.c) < 1e-6);

/** A punched hole's radius, in grid cells. */
export const HOLE_R = 0.27;

/**
 * Where a punch lands: the nearest half-grid point (cell centres, the middle
 * of grid edges, grid corners) or corner of the paper, edge included, so a
 * hole can go anywhere: the middle, a corner, an open edge or a folded edge.
 */
export const snapPunch = (p: Pt, shape: Poly, S: number): Pt => snapToShape(p, shape, S);

/** A punched hole as a 24-sided polygon, so it can be folded open and trimmed like a cut piece. */
export const holeDisc = ([x, y]: Pt, r = HOLE_R): Poly =>
  Array.from({ length: 24 }, (_, i): Pt => [clean(x + r * Math.cos((i * Math.PI) / 12)), clean(y + r * Math.sin((i * Math.PI) / 12))]);

/** Is there paper at p on the open sheet `start`, once the pieces `gone` (holes and cuts) are taken out? */
export const isPaperAt = (p: Pt, start: Poly, gone: Poly[]): boolean => within(p, start, 0) && !gone.some((poly) => pointInPoly(p, poly) && !onBoundary(p, poly));

/** Sample points spread over a hole (a little inside its rim): the centre and three rings. */
const HOLE_SAMPLES: Pt[] = [
  [0, 0],
  ...[0.3, 0.6, 0.9].flatMap((f) => Array.from({ length: 16 }, (_, i): Pt => [f * HOLE_R * Math.cos((i * Math.PI) / 8), f * HOLE_R * Math.sin((i * Math.PI) / 8)])),
];

/**
 * Holes still to be seen after the cuts: some part of the hole is on the paper
 * and outside every piece cut away. A hole wholly inside a cut-away piece goes
 * with it; one that half sticks out of the cut (or out of an open edge) still
 * leaves a notch and counts, the same as a half hole on an open edge.
 */
export const visibleHoles = (holes: Pt[], removed: Poly[], start: Poly): Pt[] =>
  holes.filter(
    (h) => within(h, start) && HOLE_SAMPLES.some(([dx, dy]) => isPaperAt([h[0] + dx, h[1] + dy], start, removed)),
  );

/** How many layers of paper lie at a point of the folded paper (inside a panel, not on its edge). */
export function layersAt(p: Pt, S: number, folds: Fold[], start: Poly = square(S)): number {
  return facets(S, folds, start).filter((fa) => {
    const q = foldedPoly(fa, folds);
    return inside(p, q);
  }).length;
}

// ---------------------------------------------------------------------------
// Transparent paper: marks drawn on a clear sheet show through every layer.

/** A half-cell triangle in cell (i, j) with its right angle at corner k (0 bottom-left, 1 bottom-right, 2 top-right, 3 top-left). */
export function cellTriangle(i: number, j: number, k: number): Poly {
  const c: Pt[] = [
    [i, j],
    [i + 1, j],
    [i + 1, j + 1],
    [i, j + 1],
  ];
  return [c[k % 4], c[(k + 1) % 4], c[(k + 3) % 4]];
}

const markCell = (m: Poly): Pt => [Math.floor(Math.min(...m.map((p) => p[0])) + EPS) + 0.5, Math.floor(Math.min(...m.map((p) => p[1])) + EPS) + 0.5];

/**
 * Where a mark on the open sheet lies once every fold is made, or null if a
 * fold line cuts through it. A mark on the flap turns over with it, so it is
 * mirrored; with `slide` it is moved across without turning (a mistake).
 */
export function foldMark(m: Poly, folds: Fold[], slide = false): Poly | null {
  let cur = m;
  for (const f of folds) {
    const sides = cur.map((p) => side(p, f.line) * f.moving);
    if (sides.some((v) => v > EPS) && sides.some((v) => v < -EPS)) return null;
    if (!sides.some((v) => v > EPS)) continue;
    if (!slide) cur = reflectPoly(cur, f.line);
    else {
      const c = markCell(cur);
      const r = reflect(c, f.line);
      cur = cur.map(([x, y]): Pt => [clean(x + r[0] - c[0]), clean(y + r[1] - c[1])]);
    }
  }
  return cur;
}

/** Marks key: which half-cell triangles are inked, order ignored. */
export const marksKey = (ms: Poly[]) =>
  ms
    .map((m) => m.map(([x, y]) => `${clean(x)},${clean(y)}`).sort().join("|"))
    .sort()
    .join(";");

/** A mark mirrored inside its own cell, across a line like the fold's (for the "flipped the wrong marks" mistake). */
function flipInCell(m: Poly, l: FoldLine): Poly {
  const [cx, cy] = markCell(m);
  const local: FoldLine = l.kind === "v" ? { kind: "v", c: cx } : l.kind === "h" ? { kind: "h", c: cy } : l.kind === "d" ? { kind: "d", c: clean(cy - cx) } : { kind: "a", c: clean(cx + cy) };
  return reflectPoly(m, local);
}

// ---------------------------------------------------------------------------
// Questions.

export type PaperQuestionType = "holes" | "holesChoice" | "cutChoice" | "pieces" | "foldedShape" | "order" | "transparent";
export type PaperMistake = "missingFold" | "wrongAxis" | "shifted" | "otherSide" | "otherCorner" | "offByOne" | "notMirrored" | "missingLayer" | "flipWrong";

interface Base {
  seed: number;
  level: Level;
  S: number;
  folds: Fold[];
}

export type PaperQuestion =
  | (Base & { type: "holes"; punches: Pt[]; answer: string[] })
  | (Base & { type: "holesChoice"; punches: Pt[]; options: Pt[][]; mistakes: (PaperMistake | null)[]; answer: number })
  | (Base & { type: "cutChoice"; cut: Poly; options: Poly[][]; mistakes: (PaperMistake | null)[]; answer: number })
  | (Base & { type: "pieces"; segment: [Pt, Pt]; options: number[]; mistakes: (PaperMistake | null)[]; answer: number })
  | (Base & { type: "foldedShape"; options: Poly[]; mistakes: (PaperMistake | null)[]; answer: number })
  /**
   * `shown[n]`: which step the n-th picture is. With two or more folds the
   * steps are the folds. With one fold there is nothing to put in order, so
   * the steps are the whole job instead (ORDER_ONE_FOLD): fold, punch
   * `punches` in the folded paper, open it. `punches` is empty otherwise.
   */
  | (Base & { type: "order"; shown: number[]; punches: Pt[] })
  /** A clear sheet with `marks` (half-cell triangles) is folded; which picture is what you see from above? */
  | (Base & { type: "transparent"; marks: Poly[]; options: Poly[][]; mistakes: (PaperMistake | null)[]; answer: number });

/** The steps of a one-fold "order" question, in the right order. */
export const ORDER_ONE_FOLD = ["fold", "punch", "open"] as const;

/** How many pictures an "order" question puts in order. */
export const orderSteps = (folds: Fold[]) => (folds.length === 1 ? ORDER_ONE_FOLD.length : folds.length);

const SETUP: Record<Level, { S: number; k: number; kinds: LineKind[]; diagonal: boolean; holes: [number, number] }> = {
  1: { S: 4, k: 1, kinds: ["v", "h"], diagonal: false, holes: [1, 1] },
  2: { S: 4, k: 2, kinds: ["v", "h"], diagonal: false, holes: [1, 2] },
  3: { S: 8, k: 3, kinds: ["v", "h", "d", "a"], diagonal: true, holes: [1, 2] },
};

/** The perpendicular mirror line through the square's centre (a typical mix-up). */
export function perpendicular(l: FoldLine, S: number): FoldLine {
  switch (l.kind) {
    case "v":
      return { kind: "h", c: S / 2 };
    case "h":
      return { kind: "v", c: S / 2 };
    case "d":
      return { kind: "a", c: S };
    case "a":
      return { kind: "d", c: 0 };
  }
}

const ptsKey = (pts: Pt[]) => holeCells(pts).join(";");

function choose<T>(rng: Rng, correct: T, candidates: { value: T; mistake: PaperMistake }[], key: (v: T) => string) {
  const chosen: { value: T; mistake: PaperMistake | null }[] = [{ value: correct, mistake: null }];
  const keys = new Set([key(correct)]);
  for (const c of candidates) {
    if (chosen.length === 4) break;
    const k = key(c.value);
    if (!keys.has(k)) {
      keys.add(k);
      chosen.push(c);
    }
  }
  const order = shuffle(rng, chosen.map((_, i) => i));
  return { options: order.map((i) => chosen[i].value), mistakes: order.map((i) => chosen[i].mistake), answer: order.indexOf(0) };
}

const TRANSPARENT: Record<Level, { k: number; kinds: LineKind[]; diagonal: boolean; marks: number }> = {
  1: { k: 1, kinds: ["v", "h"], diagonal: false, marks: 3 },
  2: { k: 2, kinds: ["v", "h"], diagonal: false, marks: 3 },
  3: { k: 2, kinds: ["v", "h", "d", "a"], diagonal: true, marks: 4 },
};

/** Fold a clear sheet with marks on it: what shows from above. */
function makeTransparent(level: Level, seed: number, rng: Rng): PaperQuestion {
  const S = 4;
  const setup = TRANSPARENT[level];
  for (let attempt = 0; attempt < 400; attempt++) {
    const folds = randomFolds(rng, S, setup.k, setup.kinds, setup.diagonal);
    const cells = shuffle(
      rng,
      Array.from({ length: S * S }, (_, n) => [n % S, Math.floor(n / S)] as Pt),
    );
    const marks: Poly[] = [];
    const seen: Poly[] = [];
    for (const [i, j] of cells) {
      if (marks.length === setup.marks) break;
      const m = cellTriangle(i, j, randInt(rng, 4));
      const f = foldMark(m, folds);
      // Not cut by a fold, and not landing in a cell another mark already shows in.
      if (!f || seen.some((o) => samePoint(markCell(o), markCell(f)))) continue;
      marks.push(m);
      seen.push(f);
    }
    if (marks.length < setup.marks) continue;
    const moved = marks.map((m, n) => !samePoly(m, seen[n]));
    // Some marks turn over and some stay, or there is nothing to see.
    if (!moved.some(Boolean) || moved.every(Boolean)) continue;
    const last = folds[folds.length - 1].line;
    const slid = marks.map((m) => foldMark(m, folds, true)!);
    const candidates: { value: Poly[]; mistake: PaperMistake }[] = [
      { value: slid, mistake: "notMirrored" },
      { value: seen.filter((_, n) => !moved[n]), mistake: "missingLayer" },
      { value: seen.map((m, n) => (moved[n] ? m : flipInCell(m, last))), mistake: "flipWrong" },
      { value: seen.map((m) => flipInCell(m, last)), mistake: "flipWrong" },
      { value: seen.map((m, n) => (moved[n] ? slid[n] : flipInCell(m, last))), mistake: "notMirrored" },
    ];
    // A wrong picture must still lie on the folded paper (a slid mark can stick out past a slanted edge).
    const final = shapes(S, folds).at(-1)!;
    const onPaper = candidates.filter((c) => c.value.every((m) => m.every((p) => within(p, final))));
    const picked = choose(rng, seen, onPaper, marksKey);
    if (picked.options.length < 4) continue;
    return { type: "transparent", seed, level, S, folds, marks, ...picked };
  }
  throw new Error("no transparent question");
}

export function makePaperQuestion(type: PaperQuestionType, level: Level, seed: number): PaperQuestion {
  const rng = mulberry32(seed);
  if (type === "transparent") return makeTransparent(level, seed, rng);
  const setup = SETUP[level];
  const S = setup.S;
  const k = setup.k;
  const folds = randomFolds(rng, S, k, setup.kinds, setup.diagonal);
  const final = shapes(S, folds).at(-1)!;

  if (type === "order") {
    let shown = shuffle(rng, Array.from({ length: orderSteps(folds) }, (_, i) => i));
    while (shown.every((v, i) => v === i)) shown = shuffle(rng, shown);
    const punches = k === 1 ? shuffle(rng, punchableCells(S, folds)).slice(0, 1) : [];
    return { type, seed, level, S, folds, shown, punches };
  }

  if (type === "foldedShape") {
    const candidates: { value: Poly; mistake: PaperMistake }[] = [];
    folds.forEach((_, i) => {
      const flipped = folds.map((f, j) => (j === i ? { ...f, moving: (-f.moving) as 1 | -1 } : f));
      candidates.push({ value: shapes(S, flipped).at(-1)!, mistake: "otherSide" });
    });
    for (let tries = 0; tries < 20; tries++) {
      const other = randomFolds(rng, S, k, setup.kinds);
      candidates.push({ value: shapes(S, other).at(-1)!, mistake: "wrongAxis" });
    }
    return { type, seed, level, S, folds, ...choose(rng, final, candidates, (p) => maskKey(S, [p], 4)) };
  }

  if (type === "pieces") {
    const kinds: LineKind[] = level === 3 ? ["v", "h", "d", "a"] : ["v", "h"];
    for (let attempt = 0; attempt < 200; attempt++) {
      const kind = kinds[randInt(rng, kinds.length)];
      const c = randInt(rng, 4 * S) / 2 - (kind === "d" ? S : 0) + 0.5;
      const line: FoldLine = { kind, c };
      const seg = chord(line, final);
      if (!seg || folds.some((f) => f.line.kind === kind && Math.abs(f.line.c - c) < 1e-6)) continue;
      // Along an edge of the folded paper nothing is cut: the cut must go through the inside.
      if (!inside([(seg[0][0] + seg[1][0]) / 2, (seg[0][1] + seg[1][1]) / 2], final)) continue;
      // The cut must cross the folded shape, not just touch a corner.
      if (Math.hypot(seg[0][0] - seg[1][0], seg[0][1] - seg[1][1]) < 0.9) continue;
      const pieces = countPieces(S, unfoldSegments([seg], folds));
      const special = [{ value: 2 ** k, mistake: "offByOne" as const }, { value: pieces + 1, mistake: "offByOne" as const }, { value: pieces - 1, mistake: "offByOne" as const }, { value: pieces + 2, mistake: "offByOne" as const }].filter((s) => s.value > 0);
      return { type, seed, level, S, folds, segment: seg, ...choose(rng, pieces, special, String) };
    }
    throw new Error("no cut line");
  }

  if (type === "cutChoice") {
    const vertex = randInt(rng, final.length);
    const cut = cornerCut(final, vertex, S === 8 ? 1.5 : 1);
    const correct = unfoldPolys([cut], folds);
    const wrongAxisFolds = folds.map((f, i) => (i === 0 ? { ...f, line: perpendicular(f.line, S) } : f));
    const candidates: { value: Poly[]; mistake: PaperMistake }[] = [
      { value: unfoldPolys([cut], folds.slice(1)), mistake: "missingFold" },
      { value: unfoldPolys([cut], wrongAxisFolds), mistake: "wrongAxis" },
    ];
    for (let v = 0; v < final.length; v++) if (v !== vertex) candidates.push({ value: unfoldPolys([cornerCut(final, v, S === 8 ? 1.5 : 1)], folds), mistake: "otherCorner" });
    return { type, seed, level, S, folds, cut, ...choose(rng, correct, shuffle(rng, candidates), (polys) => maskKey(S, polys.map((p) => intersect(p, square(S))).filter((p) => p.length > 2))) };
  }

  // Holes
  const cells = shuffle(rng, punchableCells(S, folds));
  const n = Math.min(cells.length, setup.holes[0] + randInt(rng, setup.holes[1] - setup.holes[0] + 1));
  const punches = cells.slice(0, Math.max(1, n));
  const unfolded = unfoldPoints(punches, folds);

  if (type === "holes") return { type, seed, level, S, folds, punches, answer: holeCells(unfolded) };

  const candidates: { value: Pt[]; mistake: PaperMistake }[] = [{ value: unfoldPoints(punches, folds.slice(1)), mistake: "missingFold" }];
  // The wrong mirror line for one of the folds.
  folds.forEach((_, i) => {
    const wrong = folds.map((f, j) => (j === i ? { ...f, line: perpendicular(f.line, S) } : f));
    const pts = unfoldPoints(punches, wrong).filter((p) => inSquare(p, S));
    if (pts.length) candidates.push({ value: pts, mistake: "wrongAxis" });
  });
  for (const [dx, dy] of shuffle(rng, [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2]] as Pt[])) {
    const moved = unfolded.map(([x, y]): Pt => [x + dx, y + dy]);
    if (moved.every((p) => inSquare(p, S))) candidates.push({ value: moved, mistake: "shifted" });
  }
  // Holes punched somewhere else on the folded paper.
  for (let i = 0; i < 12; i++) {
    const other = unfoldPoints(shuffle(rng, punchableCells(S, folds)).slice(0, punches.length), folds);
    candidates.push({ value: other, mistake: "shifted" });
  }
  // Last resort: the right holes plus one extra, or one missing.
  candidates.push({ value: unfolded.slice(1), mistake: "missingFold" });
  return { type, seed, level, S, folds, punches, ...choose(rng, unfolded, candidates, ptsKey) };
}
