import { describe, expect, it } from "vitest";
import { playIndex, runProgress } from "./playback";

describe("playback", () => {
  // The crash in «نشانم بده»: the first frame of a new run came with a time a
  // little before the run's start, f went just below 0 and shape −1 (undefined) was drawn.
  it("never goes below 0 on a frame from before the start", () => {
    expect(runProgress(995, 1000, 2000)).toBe(0);
    expect(playIndex(runProgress(995, 1000, 2000), 8)).toBe(0);
  });

  it("runs 0 … 1 and stops at 1", () => {
    expect(runProgress(2000, 1000, 2000)).toBe(0.5);
    expect(runProgress(9000, 1000, 2000)).toBe(1);
    expect(runProgress(1000, 1000, 0)).toBe(1);
  });

  it("gives a real index for any f", () => {
    for (const f of [-0.01, 0, 0.3, 0.999, 1, 1.2, Number.NaN]) {
      const i = playIndex(f, 5);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(5);
    }
    expect(playIndex(1, 5)).toBe(4);
    expect(playIndex(0.5, 4)).toBe(2);
  });
});
