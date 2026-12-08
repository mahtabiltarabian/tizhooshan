// The closed cube for the "after folding" panel, drawn twice: as the stage
// camera shows it, and turned over, so all six faces are seen.

import type { Cell } from "@/generators/cube-nets";
import { cubeFaces, viewOf } from "@/generators/cube-questions";

const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Turns the cube over: bottom to top, back to front-right, left to front-left. */
const TURNED_OVER = [0, 1, 0, 1, 0, 0, 0, 0, -1];

/** The cube as the stage shows it and turned over; together the two pictures show every face once. */
export function foldedViews(cells: readonly Cell[]) {
  const faces = cubeFaces({ netIndex: -1, cells, symbols: cells.map((_, i) => String(i)), turns: cells.map(() => 0) });
  return { faces, front: viewOf(faces, IDENTITY), back: viewOf(faces, TURNED_OVER) };
}

