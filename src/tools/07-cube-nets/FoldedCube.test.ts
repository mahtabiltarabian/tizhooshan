import { describe, expect, it } from "vitest";
import { CUBE_NETS, foldNet, pickRoot } from "@/generators/cube-nets";
import { SLOTS } from "@/generators/cube-questions";
import { foldedViews } from "./foldedViews";

describe("after-folding panel", () => {
  it.each(CUBE_NETS.map((n, i) => [i + 1, n] as const))("net %i: the two pictures show all six faces once", (_, cells) => {
    const { front, back } = foldedViews(cells);
    const shown = [...SLOTS.map((s) => front[s].symbol), ...SLOTS.map((s) => back[s].symbol)];
    expect(new Set(shown).size).toBe(6);
  });

  it("the turned-over picture has the face that folds under the cube on top", () => {
    for (const cells of CUBE_NETS) {
      const { faces, back } = foldedViews(cells);
      const root = foldNet(cells, pickRoot(cells)).faces[0].cell;
      const rootIdx = cells.findIndex((c) => c[0] === root[0] && c[1] === root[1]);
      const under = faces.findIndex((f) => f.normal[2] === -1);
      expect(back.top.symbol).toBe(String(under));
      expect(faces[rootIdx].normal).toEqual([0, 0, 1]);
    }
  });
});
