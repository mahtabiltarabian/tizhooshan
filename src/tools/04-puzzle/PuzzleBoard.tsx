"use client";

// Pieces you can move on the board. Drag to move; tap to turn (45° or 90°);
// tap twice quickly to flip. The selected piece also has two round handles:
// ↻ turns it (tap for one step, or drag it round the piece to turn it by
// hand) and ⇋ flips it. On letting go a piece snaps to the lattice, so
// pieces meet edge to edge. The board also plays pieces gliding into place.

import { useRef, useSyncExternalStore, type ReactNode } from "react";
import { Board } from "@/engine-2d/Board";
import { PIECES, placedTris, type PieceKind, type Pt } from "@/generators/puzzle";
import { DotGrid, flipPose, INK, PieceG, pieceCentre, posePt, ShapeG, turnPose, type Pose } from "./Pictures";

export interface BoardPiece {
  kind: PieceKind;
  pose: Pose;
  color: string;
  label?: string;
  dashed?: boolean;
  faded?: boolean;
}

export interface BoardTarget {
  ids: number[];
  x: number;
  y: number;
  guides?: Pt[][];
  /** Part left empty and outlined (a gap to fill). */
  hole?: number[];
  fill?: string;
}

interface Props {
  view: [number, number, number, number];
  target?: BoardTarget;
  pieces: BoardPiece[];
  /** Moving is on when this is given. */
  onPose?: (i: number, pose: Pose) => void;
  onSelect?: (i: number) => void;
  selected?: number | null;
  step?: 45 | 90;
  allowFlip?: boolean;
  label: string;
  children?: ReactNode;
}

/** Snap to the lattice: whole cells when square to it, half cells otherwise. */
export function snapPose(pose: Pose): Pose {
  const a = ((Math.round(pose.a / 45) * 45) % 360 + 360) % 360;
  const square = a % 90 === 0;
  const r = square ? 1 : 2;
  return { x: Math.round(pose.x * r) / r, y: Math.round(pose.y * r) / r, a, sx: pose.sx < 0 ? -1 : 1 };
}

/** Tris a piece covers, or null if it is not lying on the lattice. */
export function poseTris(kind: PieceKind, pose: Pose): number[] | null {
  const a = ((Math.round(pose.a) % 360) + 360) % 360;
  if (a % 90 || Math.abs(pose.x - Math.round(pose.x)) > 1e-6 || Math.abs(pose.y - Math.round(pose.y)) > 1e-6) return null;
  return placedTris({ kind, k: a / 90, flip: pose.sx < 0, x: Math.round(pose.x), y: Math.round(pose.y) });
}

export function PuzzleBoard({ view, target, pieces, onPose, onSelect, selected, step = 90, allowFlip = true, label, children }: Props) {
  const drag = useRef<{ i: number; from: Pt; pose: Pose; moved: boolean } | null>(null);
  const lastTap = useRef<{ i: number; at: number; before: Pose } | null>(null);
  // Turning by the ↻ handle: the piece's middle and the pointer's starting angle.
  const twist = useRef<{ i: number; mid: Pt; from: number; pose: Pose; moved: boolean } | null>(null);

  const pointAt = (e: React.PointerEvent<SVGGElement>): Pt => {
    const svg = e.currentTarget.ownerSVGElement;
    const ctm = svg?.getScreenCTM();
    if (!ctm) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [p.x, p.y];
  };

  const down = (i: number, e: React.PointerEvent<SVGGElement>) => {
    if (!onPose) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { i, from: pointAt(e), pose: pieces[i].pose, moved: false };
    onSelect?.(i);
  };
  const move = (e: React.PointerEvent<SVGGElement>) => {
    const d = drag.current;
    if (!d || !onPose) return;
    const [x, y] = pointAt(e);
    const [dx, dy] = [x - d.from[0], y - d.from[1]];
    if (!d.moved && Math.hypot(dx, dy) < 0.15) return;
    d.moved = true;
    onPose(d.i, { ...d.pose, x: d.pose.x + dx, y: d.pose.y + dy });
  };
  const up = (e: React.PointerEvent<SVGGElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !onPose) return;
    const kind = pieces[d.i].kind;
    if (d.moved) {
      const [x, y] = pointAt(e);
      onPose(d.i, snapPose({ ...d.pose, x: d.pose.x + x - d.from[0], y: d.pose.y + y - d.from[1] }));
      return;
    }
    // A tap turns; a second quick tap undoes that turn and flips instead.
    const now = e.timeStamp;
    const t = lastTap.current;
    if (allowFlip && t && t.i === d.i && now - t.at < 350) {
      lastTap.current = null;
      onPose(d.i, snapPose(flipPose(kind, t.before)));
      return;
    }
    lastTap.current = { i: d.i, at: now, before: d.pose };
    onPose(d.i, snapPose(turnPose(kind, d.pose, step)));
  };

  // ↻ handle: drag round the middle to turn by hand (snaps to the step on letting go); a tap turns one step.
  const angleAt = (mid: Pt, p: Pt) => (Math.atan2(p[1] - mid[1], p[0] - mid[0]) * 180) / Math.PI;
  const twistDown = (i: number, e: React.PointerEvent<SVGGElement>) => {
    if (!onPose) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { kind, pose } = pieces[i];
    const mid = posePt(pose, pieceCentre(kind));
    twist.current = { i, mid, from: angleAt(mid, pointAt(e)), pose, moved: false };
  };
  // How far the pointer has gone round the middle, the short way: −180° … 180°.
  const twistBy = (t: { mid: Pt; from: number }, e: React.PointerEvent<SVGGElement>) => ((((angleAt(t.mid, pointAt(e)) - t.from) % 360) + 540) % 360) - 180;
  const twistMove = (e: React.PointerEvent<SVGGElement>) => {
    const t = twist.current;
    if (!t || !onPose) return;
    const by = twistBy(t, e);
    if (!t.moved && Math.abs(by) < 8) return;
    t.moved = true;
    onPose(t.i, turnPose(pieces[t.i].kind, t.pose, by));
  };
  const twistUp = (e: React.PointerEvent<SVGGElement>) => {
    const t = twist.current;
    twist.current = null;
    if (!t || !onPose) return;
    const kind = pieces[t.i].kind;
    const by = t.moved ? Math.round(twistBy(t, e) / step) * step : step;
    onPose(t.i, snapPose(turnPose(kind, t.pose, by)));
  };
  const flipSelected = (i: number) => {
    if (!onPose) return;
    onPose(i, snapPose(flipPose(pieces[i].kind, pieces[i].pose)));
  };

  // The selected piece is drawn last, on top.
  const order = pieces.map((_, i) => i).filter((i) => i !== selected);
  if (selected !== null && selected !== undefined && pieces[selected]) order.push(selected);

  const [vx, vy, vw, vh] = view;
  return (
    <Board view={view} imageName="puzzle" label={label}>
      <DotGrid x0={vx} y0={vy} x1={vx + vw} y1={vy + vh} />
      {target && (
        <>
          <ShapeG ids={target.ids.filter((id) => !target.hole?.includes(id))} x={target.x} y={target.y} fill={target.fill} guides={target.guides} />
          {target.hole && <ShapeG ids={target.hole} x={target.x} y={target.y} fill="#ffffff" stroke="#c0392b" dashed />}
        </>
      )}
      {children}
      {order.map((i) => {
        const p = pieces[i];
        return (
          <g
            key={i}
            onPointerDown={(e) => down(i, e)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => (drag.current = null)}
            style={onPose ? { cursor: "grab", touchAction: "none" } : undefined}
          >
            <PieceG kind={p.kind} pose={p.pose} color={p.color} label={p.label} dashed={p.dashed} faded={p.faded} selected={onPose ? i === selected : false} />
          </g>
        );
      })}
      {onPose && selected !== null && selected !== undefined && pieces[selected] && (
        <Handles
          piece={pieces[selected]}
          view={view}
          allowFlip={allowFlip}
          onTwistDown={(e) => twistDown(selected, e)}
          onTwistMove={twistMove}
          onTwistUp={twistUp}
          onTwistCancel={() => (twist.current = null)}
          onFlip={() => flipSelected(selected)}
        />
      )}
    </Board>
  );
}

/** Phones and touch screens get bigger handles: the board is drawn small there. */
const SMALL_SCREEN = "(max-width: 900px), (pointer: coarse)";
function useBigHandles() {
  return useSyncExternalStore(
    (on) => {
      const mq = window.matchMedia(SMALL_SCREEN);
      mq.addEventListener("change", on);
      return () => mq.removeEventListener("change", on);
    },
    () => window.matchMedia(SMALL_SCREEN).matches,
    () => false,
  );
}

interface HandleProps {
  piece: BoardPiece;
  view: [number, number, number, number];
  allowFlip: boolean;
  onTwistDown: (e: React.PointerEvent<SVGGElement>) => void;
  onTwistMove: (e: React.PointerEvent<SVGGElement>) => void;
  onTwistUp: (e: React.PointerEvent<SVGGElement>) => void;
  onTwistCancel: () => void;
  onFlip: () => void;
}

/** Round handles above the selected piece; the buttons under the board do the same from the keyboard. */
function Handles({ piece, view, allowFlip, onTwistDown, onTwistMove, onTwistUp, onTwistCancel, onFlip }: HandleProps) {
  // Handle size in board units (×1.8 where the board is drawn small).
  const k = useBigHandles() ? 1.8 : 1;
  const pts = PIECES[piece.kind].poly.map((v) => posePt(piece.pose, v));
  const mid = posePt(piece.pose, pieceCentre(piece.kind));
  const [vx, vy, vw, vh] = view;
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  // Above the piece, or below it when there is no room at the top.
  const gap = 1.1 * k;
  const above = y0 - gap >= vy + 0.6 * k;
  const y = above ? y0 - gap : Math.min(vy + vh - 0.6 * k, y1 + gap);
  const cx = Math.max(vx + 1.4 * k, Math.min(vx + vw - 1.4 * k, (x0 + x1) / 2));
  const turnX = allowFlip ? cx + 0.75 * k : cx;
  const flipX = cx - 0.75 * k;
  const knob = (x: number, glyph: string) => (
    <>
      {/* A bigger, invisible circle to catch fingers. */}
      <circle cx={x} cy={y} r={0.72 * k} fill="transparent" />
      <circle cx={x} cy={y} r={0.5 * k} fill="#fff" stroke={INK} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
      <text x={x} y={y} fontSize={0.62 * k} fontWeight={700} textAnchor="middle" dominantBaseline="central" fill={INK} style={{ pointerEvents: "none" }}>
        {glyph}
      </text>
    </>
  );
  return (
    <g aria-hidden style={{ userSelect: "none" }}>
      <line x1={mid[0]} y1={mid[1]} x2={turnX} y2={y} stroke={INK} strokeWidth={1.5} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" style={{ pointerEvents: "none" }} />
      <g style={{ cursor: "grab", touchAction: "none" }} onPointerDown={onTwistDown} onPointerMove={onTwistMove} onPointerUp={onTwistUp} onPointerCancel={onTwistCancel}>
        <title>چرخاندن: بزن یا دور قطعه بکش</title>
        {knob(turnX, "↻")}
      </g>
      {allowFlip && (
        <g
          style={{ cursor: "pointer", touchAction: "none" }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onFlip}
        >
          <title>برگرداندن (قرینه)</title>
          {knob(flipX, "⇋")}
        </g>
      )}
    </g>
  );
}
