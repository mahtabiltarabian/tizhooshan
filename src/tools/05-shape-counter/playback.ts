// Playback of the shapes one at a time: f runs 0 … 1 over the list.

/**
 * How far a run is at frame time `now` (0 … 1). The first animation frame can
 * carry a time from just before the run started; that counts as 0, never as a
 * little below it.
 */
export const runProgress = (now: number, start: number, ms: number) => (ms > 0 ? Math.min(1, Math.max(0, (now - start) / ms)) : 1);

/** Which of n shapes is shown at f (0 … 1): always a real index when n > 0. */
export const playIndex = (f: number, n: number) => (Number.isFinite(f) ? Math.max(0, Math.min(n - 1, Math.floor(f * n))) : Math.max(0, n - 1));
