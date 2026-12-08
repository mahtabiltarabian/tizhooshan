// Glossy, three-dimensional emblem for each of the five chapters: a raised
// tile with depth, a soft shadow and a light shine, holding one picture.
// Decorative: the chapter name is always written next to it.

import { useId } from "react";
import type { ChapterId } from "./catalog";

/** [light, mid, deep] tile colours and the picture's ink, per chapter. */
const LOOK: Record<ChapterId, { top: string; mid: string; deep: string; ink: string; glow: string }> = {
  visual: { top: "#a5b4fc", mid: "#6366f1", deep: "#3730a3", ink: "#ffffff", glow: "#c7d2fe" },
  computational: { top: "#fcd34d", mid: "#f59e0b", deep: "#b45309", ink: "#ffffff", glow: "#fde68a" },
  logical: { top: "#d8b4fe", mid: "#a855f7", deep: "#6b21a8", ink: "#ffffff", glow: "#e9d5ff" },
  speed: { top: "#fda4af", mid: "#f43f5e", deep: "#9f1239", ink: "#ffffff", glow: "#fecdd3" },
  creative: { top: "#6ee7b7", mid: "#10b981", deep: "#047857", ink: "#ffffff", glow: "#a7f3d0" },
};

function Picture({ id, ink, deep }: { id: ChapterId; ink: string; deep: string }) {
  switch (id) {
    case "visual": // An isometric cube with an eye of light on its face.
      return (
        <g>
          <path d="M50 22l22 12v25L50 71 28 59V34z" fill={ink} opacity="0.18" />
          <path d="M50 22l22 12-22 12-22-12z" fill={ink} />
          <path d="M28 34l22 12v25L28 59z" fill={ink} opacity="0.75" />
          <path d="M72 34L50 46v25l22-12z" fill={ink} opacity="0.5" />
          <path d="M50 22v-6M50 77v6M20 30l-5-3M80 30l5-3" stroke={ink} strokeWidth="3" strokeLinecap="round" opacity="0.7" />
          <ellipse cx="50" cy="34" rx="7" ry="3.6" fill={deep} />
          <circle cx="50" cy="34" r="2.2" fill={ink} />
        </g>
      );
    case "computational": // Number tiles with operation signs.
      return (
        <g fontFamily="Vazirmatn, sans-serif" fontWeight="800" textAnchor="middle">
          <rect x="22" y="24" width="26" height="26" rx="7" fill={ink} />
          <rect x="52" y="24" width="26" height="26" rx="7" fill={ink} opacity="0.8" />
          <rect x="22" y="54" width="26" height="26" rx="7" fill={ink} opacity="0.8" />
          <rect x="52" y="54" width="26" height="26" rx="7" fill={ink} />
          <text x="35" y="44" fontSize="18" fill={deep}>۷</text>
          <text x="65" y="45" fontSize="20" fill={deep}>+</text>
          <text x="35" y="75" fontSize="20" fill={deep}>×</text>
          <text x="65" y="74" fontSize="18" fill={deep}>۳</text>
        </g>
      );
    case "logical": // A light bulb with a check mark: an idea that is right.
      return (
        <g>
          <path d="M50 18a20 20 0 0 1 12 36c-3 2.5-4 5-4 8H42c0-3-1-5.5-4-8a20 20 0 0 1 12-36z" fill={ink} />
          <rect x="41" y="65" width="18" height="6" rx="2" fill={ink} opacity="0.8" />
          <rect x="43" y="73" width="14" height="6" rx="3" fill={ink} opacity="0.65" />
          <path d="M41 39l6 6 12-13" fill="none" stroke={deep} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M22 26l-5-4M78 26l5-4M18 44h-6M82 44h6" stroke={ink} strokeWidth="3" strokeLinecap="round" opacity="0.7" />
        </g>
      );
    case "speed": // A stopwatch with a lightning bolt.
      return (
        <g>
          <rect x="44" y="14" width="12" height="7" rx="2" fill={ink} />
          <path d="M70 26l5-5" stroke={ink} strokeWidth="4" strokeLinecap="round" />
          <circle cx="50" cy="52" r="27" fill={ink} />
          <circle cx="50" cy="52" r="21" fill="none" stroke={deep} strokeWidth="2" strokeDasharray="2 5.2" opacity="0.6" />
          <path d="M54 34L40 56h10l-4 15 15-22H51z" fill={deep} />
        </g>
      );
    case "creative": // A brush painting a sparkle and stars.
      return (
        <g>
          <path d="M30 70c6-2 10-8 18-16l6 6c-8 8-14 12-16 18-2 6-12 4-8-8z" fill={ink} />
          <path d="M50 52l20-22a4 4 0 0 1 6 6L56 58z" fill={ink} opacity="0.8" />
          <path d="M68 52l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill={ink} />
          <path d="M32 26l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill={ink} opacity="0.85" />
          <circle cx="56" cy="22" r="3" fill={ink} opacity="0.7" />
        </g>
      );
  }
}

export function ChapterEmblem({ id, size = 96 }: { id: ChapterId; size?: number }) {
  const uid = useId().replace(/:/g, "");
  const c = LOOK[id];
  return (
    <svg width={size} height={size} viewBox="0 0 100 108" aria-hidden style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={`face${uid}`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor={c.top} />
          <stop offset="0.55" stopColor={c.mid} />
          <stop offset="1" stopColor={c.deep} />
        </linearGradient>
        <linearGradient id={`shine${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`shadow${uid}`}>
          <stop offset="0" stopColor="#0f172a" stopOpacity="0.28" />
          <stop offset="1" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Ground shadow, then the tile's side (depth), then its face. */}
      <ellipse cx="50" cy="101" rx="40" ry="6" fill={`url(#shadow${uid})`} />
      <rect x="6" y="12" width="88" height="86" rx="24" fill={c.deep} />
      <rect x="6" y="4" width="88" height="86" rx="24" fill={`url(#face${uid})`} />
      <rect x="6" y="4" width="88" height="86" rx="24" fill="none" stroke={c.glow} strokeOpacity="0.6" strokeWidth="1.5" />
      <path d="M14 30C14 15 20 10 34 10h32c14 0 20 5 20 20-12-6-60-6-72 0z" fill={`url(#shine${uid})`} />
      <g transform="translate(0 -4)">
        <Picture id={id} ink={c.ink} deep={c.deep} />
      </g>
    </svg>
  );
}
