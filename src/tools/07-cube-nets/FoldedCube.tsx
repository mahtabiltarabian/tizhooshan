"use client";

// "After folding": the closed cube drawn twice, so all six faces can be seen
// at once — as the stage shows it (top, right, front), and turned over
// (bottom, back, left). Also names the face that folds underneath and the
// three pairs of opposite faces.

import { foldNet, oppositePairs, pickRoot, type Cell } from "@/generators/cube-nets";
import styles from "@/toolkit/ToolLayout.module.css";
import { FACE_COLORS } from "./FoldingNet";
import { foldedViews } from "./foldedViews";
import { IsoCube } from "./IsoCube";

interface FoldedCubeProps {
  cells: readonly Cell[];
  labels: readonly string[];
  colors?: readonly string[];
}

export function FoldedCube({ cells, labels, colors }: FoldedCubeProps) {
  const fold = foldNet(cells, pickRoot(cells));
  if (!fold.valid) return null;
  // Each face is named by its index in `cells`, then drawn with its label and colour.
  const { faces, front, back } = foldedViews(cells);
  const fill = (s: string) => colors?.[Number(s)] ?? FACE_COLORS[Number(s) % FACE_COLORS.length];
  const text = (s: string) => labels[Number(s)] ?? "";
  const idx = (c: Cell) => cells.findIndex((x) => x[0] === c[0] && x[1] === c[1]);
  const top = idx(fold.faces[0].cell);
  const bottomFace = faces.findIndex((f) => f.normal[2] === -1);
  const pairs = oppositePairs(cells);

  return (
    <div className={styles.rules} aria-live="polite">
      <p>
        <strong>بعد از تا کردن:</strong> هر شش وجه را اینجا ببین.
      </p>
      <div className={styles.views} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
        <figure>
          <IsoCube view={front} size={130} fill={fill} text={text} />
          <figcaption>مثل صحنه: بالا، راست، جلو</figcaption>
        </figure>
        <figure>
          <IsoCube view={back} size={130} fill={fill} text={text} />
          <figcaption>وارونه: زیر، پشت، چپ</figcaption>
        </figure>
      </div>
      <p>
        وجه «{labels[top]}» بالا ماند و وجه «{labels[bottomFace]}» زیر مکعب رفت؛ این دو روبروی هم‌اند.
      </p>
      <p>
        جفت‌های روبرو: {pairs.map(([a, b]) => `«${labels[a]}» و «${labels[b]}»`).join("، ")}
      </p>
    </div>
  );
}
