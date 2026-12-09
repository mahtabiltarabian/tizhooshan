"use client";

// Folding paper in 3D. The paper is split into panels that move together
// (facets); each fold turns the moving panels 180° about the fold line. The
// turning axis sits a little above everything already folded, so a flap
// always lands on top, in the right layer order. Front of the paper is cream,
// back is light blue, so folds are easy to follow.
//
// The sheet's face is one picture (a canvas texture in paper coordinates)
// shared by every panel: the grid, ink marks, and the holes and cut-away
// pieces punched out of it (see-through, with a dark rim). So a hole is real
// empty space, a hole on a fold line is split between the two panels, and a
// hole inside a cut-away piece simply is part of the gap.

import { useEffect, useMemo } from "react";
import { BackSide, BufferGeometry, CanvasTexture, DoubleSide, FrontSide, Matrix4, Shape, ShapeGeometry, SRGBColorSpace, Vector3 } from "three";
import {
  clipSegment,
  facets as makeFacets,
  holeDisc,
  lineNormal,
  square,
  type Fold,
  type Poly,
  type Pt,
} from "@/generators/paper-folding";

const FRONT = "#fffaf0";
const BACK = "#cfe0ff";
const CLEAR = "#bfe3ff";
const INK = "#0f172a";
const CUT = "#e5484d";
const LIFT = 0.03;

interface PaperSceneProps {
  S: number;
  folds: Fold[];
  /** 0 = flat and open, 1 = every fold made. */
  f: number;
  /** The open paper (default the S×S square). */
  start?: Poly;
  /** Hole centres in unfolded paper coordinates. */
  holes?: Pt[];
  /** Cut-away pieces (or exact hole shapes) in unfolded paper coordinates. */
  removed?: Poly[];
  /** Straight cuts in unfolded paper coordinates. */
  cutLines?: [Pt, Pt][];
  /** Ink marks on the sheet (both faces). */
  inks?: Poly[];
  /** Transparent paper: you see through it. */
  clear?: boolean;
  grid?: boolean;
}

const ccw = (poly: Poly): Poly => {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    s += x1 * y2 - x2 * y1;
  }
  return s < 0 ? [...poly].reverse() : poly;
};

/** ShapeGeometry uses the paper coordinates as texture coordinates, so one sheet picture fits every panel. */
const shapeGeometry = (poly: Poly) => {
  const p = ccw(poly);
  const shape = new Shape();
  shape.moveTo(p[0][0], p[0][1]);
  for (const q of p.slice(1)) shape.lineTo(q[0], q[1]);
  shape.closePath();
  return new ShapeGeometry(shape);
};

/** Edges of a panel that are the sheet's own edge (fold lines inside the paper are not drawn: they would give folds away). */
function outerEdges(poly: Poly, start: Poly): BufferGeometry {
  const onEdge = ([x, y]: Pt) =>
    start.some((a, i) => {
      const b = start[(i + 1) % start.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const cr = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / len;
      const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (len * len);
      return Math.abs(cr) < 1e-5 && t > -1e-6 && t < 1 + 1e-6;
    });
  const pts: Vector3[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    if (onEdge([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) && onEdge(a) && onEdge(b)) pts.push(new Vector3(a[0], a[1], 0), new Vector3(b[0], b[1], 0));
  });
  return new BufferGeometry().setFromPoints(pts);
}

/** The sheet's face: paper where there is paper, see-through where a hole or cut is, grid and ink on top. */
function sheetTexture(S: number, start: Poly, gone: Poly[], inks: Poly[], grid: boolean, clear: boolean): CanvasTexture {
  const N = S > 4 ? 1024 : 512;
  const k = N / S;
  const canvas = document.createElement("canvas");
  canvas.width = N;
  canvas.height = N;
  const ctx = canvas.getContext("2d")!;
  const path = (poly: Poly) => {
    ctx.beginPath();
    poly.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, (S - y) * k) : ctx.moveTo(x * k, (S - y) * k)));
    ctx.closePath();
  };
  ctx.fillStyle = clear ? "rgba(255,255,255,0.4)" : "#ffffff";
  path(start);
  ctx.fill();
  ctx.globalCompositeOperation = "source-atop";
  if (grid) {
    ctx.strokeStyle = clear ? "rgba(120,140,170,0.55)" : "#d8cdb8";
    ctx.lineWidth = Math.max(1.5, k * 0.025);
    for (let i = 1; i < S; i++) {
      ctx.beginPath();
      ctx.moveTo(i * k, 0);
      ctx.lineTo(i * k, N);
      ctx.moveTo(0, i * k);
      ctx.lineTo(N, i * k);
      ctx.stroke();
    }
  }
  // Ink is solid even on clear paper.
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = INK;
  for (const m of inks) {
    path(m);
    ctx.fill();
  }
  // Punch and cut: take the paper away...
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000";
  for (const g of gone) {
    path(g);
    ctx.fill();
  }
  // ...and darken the paper's new edge, only where paper is left.
  ctx.globalCompositeOperation = "source-atop";
  ctx.strokeStyle = INK;
  ctx.lineWidth = k * 0.07;
  for (const g of gone) {
    path(g);
    ctx.stroke();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.repeat.set(1 / S, 1 / S);
  tex.anisotropy = 4;
  return tex;
}

/** A thin flat strip along a segment, drawn on both faces. */
function Strip({ seg, width, color, z }: { seg: [Pt, Pt]; width: number; color: string; z: number }) {
  const [a, b] = seg;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return (
    <>
      {[z, -z].map((zz) => (
        <mesh key={zz} position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, zz]} rotation={[0, 0, angle]}>
          <planeGeometry args={[len, width]} />
          <meshBasicMaterial color={color} side={DoubleSide} />
        </mesh>
      ))}
    </>
  );
}

export function PaperScene({ S, folds, f, start, holes = [], removed = [], cutLines = [], inks = [], clear = false, grid = true }: PaperSceneProps) {
  const k = folds.length;
  const sheet = useMemo(() => start ?? square(S), [start, S]);
  const sheetKey = JSON.stringify(sheet);

  // Panels, their geometry, and the height of each fold's turning axis.
  const model = useMemo(() => {
    const paper: Poly = JSON.parse(sheetKey);
    const list = makeFacets(S, folds, paper);
    const axisHeights: number[] = [];
    const heights = list.map(() => 0);
    let top = 0;
    folds.forEach((_, i) => {
      const a = top + LIFT;
      axisHeights.push(a);
      list.forEach((fa, j) => {
        if (fa.moved[i]) heights[j] = 2 * a - heights[j];
      });
      top = Math.max(top, ...heights);
    });
    return {
      axisHeights,
      panels: list.map((fa) => ({
        ...fa,
        geometry: shapeGeometry(fa.poly),
        edges: outerEdges(fa.poly, paper),
        cuts: cutLines.map((s) => clipSegment(s, fa.poly)).filter((s): s is [Pt, Pt] => !!s),
      })),
    };
  }, [S, folds, sheetKey, cutLines]);

  // The sheet's picture: rebuilt only when a hole, cut or mark changes (not on every animation frame).
  const faceKey = JSON.stringify([holes, removed, inks, grid, clear]);
  const texture = useMemo(() => {
    const [h, r, m, g, c] = JSON.parse(faceKey) as [Pt[], Poly[], Poly[], boolean, boolean];
    return sheetTexture(S, JSON.parse(sheetKey), [...r, ...h.map((p) => holeDisc(p))], m, g, c);
  }, [S, sheetKey, faceKey]);

  useEffect(
    () => () =>
      model.panels.forEach((p) => {
        p.geometry.dispose();
        p.edges.dispose();
      }),
    [model],
  );
  useEffect(() => () => texture.dispose(), [texture]);

  // Turn about each fold line, in order, by however far that fold has got.
  const matrixFor = (moved: boolean[]) => {
    const m = new Matrix4();
    folds.forEach((fold, i) => {
      if (!moved[i]) return;
      const theta = Math.min(1, Math.max(0, f * k - i)) * Math.PI;
      if (!theta) return;
      const { n, o } = lineNormal(fold.line);
      // A point on the line, lifted to the axis height; turning direction lifts the moving side up first.
      const point = new Vector3(n[0] * o, n[1] * o, model.axisHeights[i]);
      const axis = new Vector3(n[1], -n[0], 0).multiplyScalar(fold.moving);
      const r = new Matrix4()
        .makeTranslation(point.x, point.y, point.z)
        .multiply(new Matrix4().makeRotationAxis(axis, theta))
        .multiply(new Matrix4().makeTranslation(-point.x, -point.y, -point.z));
      m.premultiply(r);
    });
    return m;
  };

  const scale = 4 / S;
  // Opaque paper: pixels under half alpha are dropped, so holes are truly empty. Clear paper: blended.
  const look = clear ? { transparent: true, depthWrite: false, alphaTest: 0.01 } : { alphaTest: 0.5 };

  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} scale={scale}>
      <group position={[-S / 2, -S / 2, 0]}>
        {model.panels.map((p, i) => (
          <group key={i} matrixAutoUpdate={false} matrix={matrixFor(p.moved)}>
            <mesh geometry={p.geometry} castShadow={!clear}>
              <meshStandardMaterial
                color={clear ? CLEAR : FRONT}
                map={texture}
                emissive={clear ? CLEAR : FRONT}
                emissiveMap={texture}
                emissiveIntensity={0.35}
                roughness={0.85}
                side={FrontSide}
                toneMapped={false}
                {...look}
              />
            </mesh>
            <mesh geometry={p.geometry}>
              <meshStandardMaterial
                color={clear ? CLEAR : BACK}
                map={texture}
                emissive={clear ? CLEAR : BACK}
                emissiveMap={texture}
                emissiveIntensity={0.35}
                roughness={0.85}
                side={BackSide}
                toneMapped={false}
                {...look}
              />
            </mesh>
            <lineSegments geometry={p.edges}>
              <lineBasicMaterial color="#9a8f7c" />
            </lineSegments>
            {p.cuts.map((s, j) => (
              <Strip key={`c${j}`} seg={s} width={0.09} color={CUT} z={0.004} />
            ))}
          </group>
        ))}
      </group>
    </group>
  );
}
