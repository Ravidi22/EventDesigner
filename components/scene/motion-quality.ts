// While the camera moves, a machine that cannot keep up draws the room with fewer pixels, and draws it
// whole again the moment the camera rests (2026-12-30, Alik: "when movement it's blurred or something").
// A machine that keeps up never goes soft: the step is taken from its own frames, one at a time, and one
// that bought nothing is given back (a phone saving its battery shows 30 frames a second whatever it draws).
// Pixels alone: no shape changes under a moving eye, and nothing compiles. No three here.

/** The share of the full pixel ratio drawn while moving, by how far the machine has stepped. */
export const MOTION_SHARES = [1, 0.7, 0.5] as const;
/** A picture is never drawn with fewer pixels than this for each of the page's own. */
export const MOTION_FLOOR = 0.6;
/** A moving frame longer than this (under 40 a second) is worth a softer picture. */
export const SOFTEN_MS = 25;
/** Moving time judged at once, and the fewest frames in it. */
export const JUDGE_MS = 250;
export const JUDGE_FRAMES = 4;
/** A step must take at least this share off a frame to be kept. */
const WORTH = 0.1;
/** Longer than this is a stall (a tab put away, a compile), not a frame. */
const STALL_MS = 2000;

export interface MotionQuality {
  /** The pixel ratio for a moving frame. `most`: the deepest step allowed (a tour stops at the first). */
  ratio(full: number, most?: number): number;
  /** Told each moving frame's time. */
  frame(ms: number, most?: number): void;
  /** The camera rested: a half-judged stretch is forgotten, the step is kept for the next move. */
  rest(): void;
}

export function motionQuality(): MotionQuality {
  let step = 0;
  let ceiling = MOTION_SHARES.length - 1;
  /** The average before the last step, while that step is still on trial. */
  let before = 0;
  let sum = 0;
  let count = 0;
  let longest = 0;
  const clear = () => {
    sum = count = longest = 0;
  };
  return {
    ratio(full, most = ceiling) {
      const share = MOTION_SHARES[Math.min(step, most)];
      return share === 1 ? full : Math.min(full, Math.max(MOTION_FLOOR, full * share));
    },
    frame(ms, most = ceiling) {
      if (!(ms > 0) || ms > STALL_MS) return;
      sum += ms;
      count++;
      longest = Math.max(longest, ms);
      if (sum < JUDGE_MS || count < JUDGE_FRAMES) return;
      // Its longest frame left out: one hitch (the drawing buffer made anew) is not a slow machine.
      const average = (sum - longest) / (count - 1);
      clear();
      if (before > 0 && average > before * (1 - WORTH)) {
        step--;
        ceiling = step;
        before = 0;
        return;
      }
      before = 0;
      if (average > SOFTEN_MS && step < Math.min(ceiling, most)) {
        before = average;
        step++;
      }
    },
    rest: clear,
  };
}
