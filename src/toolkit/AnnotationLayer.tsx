"use client";

// Pen and text drawn over a stage, as a teacher would on a whiteboard.
// Positions are stored as fractions of the stage size, so drawings stay in
// place when the window or projector resolution changes. Nothing is saved.
//
// Text: tap an empty spot to write. In text mode a written text can be
// tapped to select it (a frame appears with buttons to edit, resize, recolour,
// copy and delete) and dragged to move it. Double-tap edits it.

import { useEffect, useRef, useState, type PointerEvent } from "react";
import styles from "./AnnotationLayer.module.css";

export type DrawTool = "none" | "pen" | "text";

export type Annotation =
  | { kind: "stroke"; color: string; points: [number, number][] }
  | { kind: "text"; color: string; x: number; y: number; text: string; size?: number };

/** Preset pen colours, each with its Persian name (the name is the label, never colour alone). */
export const PEN_SWATCHES: { color: string; name: string }[] = [
  { color: "#e5484d", name: "قرمز" },
  { color: "#f76b15", name: "نارنجی" },
  { color: "#d4a000", name: "زرد" },
  { color: "#30a46c", name: "سبز" },
  { color: "#0090ff", name: "آبی" },
  { color: "#4f46e5", name: "نیلی" },
  { color: "#8e4ec6", name: "بنفش" },
  { color: "#0f172a", name: "سیاه" },
];

export const PEN_COLORS = PEN_SWATCHES.map((s) => s.color);

/** Text size in rem; the − / + buttons step through these. */
const SIZES = [0.9, 1.1, 1.35, 1.7, 2.2, 2.8];
const DEFAULT_SIZE = 1.35;

interface AnnotationLayerProps {
  tool: DrawTool;
  color: string;
  items: Annotation[];
  onAdd: (a: Annotation) => void;
  /** Replaces the whole list (move, edit, resize, copy, delete of texts). */
  onChange?: (items: Annotation[]) => void;
}

type Draft = { x: number; y: number; text: string; size: number; color: string; index?: number };

export function AnnotationLayer({ tool, color, items, onAdd, onChange }: AnnotationLayerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState<[number, number][] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const drag = useRef<{ index: number; dx: number; dy: number } | null>(null);

  // Leaving text mode, or the list shrinking under us, drops the selection.
  const sel = tool === "text" && selected !== null && items[selected]?.kind === "text" ? selected : null;

  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };

  const replace = (index: number, a: Annotation | null) => {
    if (!onChange) return;
    const next = items.slice();
    if (a) next[index] = a;
    else next.splice(index, 1);
    onChange(next);
  };

  const commitText = () => {
    if (!draft) return;
    const text = draft.text.trim();
    const a: Annotation = { kind: "text", color: draft.color, x: draft.x, y: draft.y, text, size: draft.size };
    if (draft.index !== undefined) {
      replace(draft.index, text ? a : null);
      setSelected(text ? draft.index : null);
    } else if (text) {
      onAdd(a);
    }
    setDraft(null);
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (tool === "pen") {
      e.currentTarget.setPointerCapture(e.pointerId);
      setCurrent([at(e)]);
    } else if (tool === "text") {
      // Without this the browser moves focus to the page right after the
      // input appears, which closed it straight away (the old bug).
      e.preventDefault();
      if (draft) return commitText();
      if (sel !== null) return setSelected(null);
      const [x, y] = at(e);
      setDraft({ x, y, text: "", size: DEFAULT_SIZE, color });
    }
  };

  const move = (e: PointerEvent) => {
    if (current) setCurrent([...current, at(e)]);
    const d = drag.current;
    if (!d) return;
    const a = items[d.index];
    if (a?.kind !== "text") return;
    const [x, y] = at(e);
    const nx = Math.min(1, Math.max(0, x - d.dx));
    const ny = Math.min(1, Math.max(0, y - d.dy));
    if (Math.abs(nx - a.x) + Math.abs(ny - a.y) > 0.002) replace(d.index, { ...a, x: nx, y: ny });
  };

  const up = () => {
    if (current && current.length > 1) onAdd({ kind: "stroke", color, points: current });
    setCurrent(null);
    drag.current = null;
  };

  const edit = (index: number) => {
    const a = items[index];
    if (a?.kind !== "text") return;
    setSelected(null);
    setDraft({ x: a.x, y: a.y, text: a.text, size: a.size ?? DEFAULT_SIZE, color: a.color, index });
  };

  const resize = (index: number, step: 1 | -1) => {
    const a = items[index];
    if (a?.kind !== "text") return;
    const now = a.size ?? DEFAULT_SIZE;
    const i = SIZES.findIndex((s) => s >= now - 0.01);
    const next = SIZES[Math.min(SIZES.length - 1, Math.max(0, (i < 0 ? 2 : i) + step))];
    replace(index, { ...a, size: next });
  };

  const copy = (index: number) => {
    const a = items[index];
    if (a?.kind !== "text" || !onChange) return;
    onChange([...items, { ...a, x: Math.min(1, a.x + 0.03), y: Math.min(1, a.y + 0.06) }]);
    setSelected(items.length);
  };

  const remove = (index: number) => {
    replace(index, null);
    setSelected(null);
  };

  // Keyboard: Delete removes the selected text, Enter edits it, Escape drops the selection.
  useEffect(() => {
    if (sel === null) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "Delete" || e.key === "Backspace") remove(sel);
      else if (e.key === "Enter") edit(sel);
      else if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const strokes = [...items.filter((a) => a.kind === "stroke"), ...(current ? [{ kind: "stroke" as const, color, points: current }] : [])];
  const editable = tool === "text" && !!onChange;

  return (
    <div
      ref={ref}
      className={`${styles.layer} ${tool !== "none" ? styles.active : ""} ${tool === "text" ? styles.textMode : ""}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
        {strokes.map((s, i) => (
          <polyline
            key={i}
            points={s.points.map(([x, y]) => `${x * 1000},${y * 1000}`).join(" ")}
            fill="none"
            stroke={s.color}
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {items.map((a, i) => {
        if (a.kind !== "text" || draft?.index === i) return null;
        const isSel = sel === i;
        return (
          <span
            key={i}
            className={`${styles.text} ${editable ? styles.pickable : ""} ${isSel ? styles.selected : ""}`}
            style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%`, color: a.color, fontSize: `${a.size ?? DEFAULT_SIZE}rem` }}
            onPointerDown={
              editable
                ? (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    ref.current?.setPointerCapture(e.pointerId);
                    const [x, y] = at(e);
                    drag.current = { index: i, dx: x - a.x, dy: y - a.y };
                    setSelected(i);
                  }
                : undefined
            }
            onDoubleClick={editable ? () => edit(i) : undefined}
          >
            {a.text}
            {isSel && (
              <span className={styles.menu} role="toolbar" aria-label="کار با متن" onPointerDown={(e) => e.stopPropagation()}>
                <button type="button" onClick={() => edit(i)} title="ویرایش متن">
                  ✎<small>ویرایش</small>
                </button>
                <button type="button" onClick={() => resize(i, -1)} title="کوچک‌تر">
                  −<small>کوچک</small>
                </button>
                <button type="button" onClick={() => resize(i, 1)} title="بزرگ‌تر">
                  +<small>بزرگ</small>
                </button>
                <button type="button" onClick={() => replace(i, { ...a, color })} title="رنگ قلم را به این متن بده" disabled={a.color === color}>
                  <i style={{ background: color }} aria-hidden />
                  <small>رنگ</small>
                </button>
                <button type="button" onClick={() => copy(i)} title="کپی">
                  ⧉<small>کپی</small>
                </button>
                <button type="button" onClick={() => remove(i)} title="حذف">
                  ✕<small>حذف</small>
                </button>
              </span>
            )}
          </span>
        );
      })}
      {draft && (
        <input
          className={styles.input}
          style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%`, color: draft.color, fontSize: `${draft.size}rem` }}
          autoFocus
          value={draft.text}
          aria-label="متن"
          placeholder="بنویس و Enter بزن"
          onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitText();
            if (e.key === "Escape") setDraft(null);
          }}
          onBlur={commitText}
          onPointerDown={(e) => e.stopPropagation()}
        />
      )}
    </div>
  );
}

/** Paint annotations onto a 2D canvas of size w×h (used when saving an image). */
export function paintAnnotations(ctx: CanvasRenderingContext2D, items: Annotation[], w: number, h: number, scale: number) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const a of items) {
    if (a.kind === "stroke") {
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 5 * scale;
      ctx.beginPath();
      a.points.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
      ctx.stroke();
    } else {
      ctx.fillStyle = a.color;
      ctx.font = `700 ${(a.size ?? DEFAULT_SIZE) * 18 * scale}px Vazirmatn, sans-serif`;
      ctx.direction = "rtl";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(a.text, a.x * w, a.y * h);
    }
  }
}
