// Where the tour's card stands beside what it talks about. PURE, in physical pixels of the window: the thing
// it points at is measured with getBoundingClientRect, which knows no RTL.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const EDGE = 12;
const GAP = 22;

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** The card with the character on it (`size` is both together), beside `lit` and never over it while there is
 *  any side it fits on. Nothing lit: the middle of the window. Too little room everywhere: the side that
 *  covers the least of it. */
export function placeCard(lit: Box | null, size: { w: number; h: number }, win: { w: number; h: number }): { x: number; y: number } {
  const fit = (x: number, y: number) => ({
    x: Math.max(EDGE, Math.min(win.w - size.w - EDGE, x)),
    y: Math.max(EDGE, Math.min(win.h - size.h - EDGE, y)),
  });
  if (!lit) return fit((win.w - size.w) / 2, (win.h - size.h) / 2);
  const midX = lit.x + lit.w / 2 - size.w / 2;
  const midY = lit.y + lit.h / 2 - size.h / 2;
  // The left first: what is pointed at is mostly on the right of a Hebrew screen, and the drawing it is about
  // is on the left of it.
  const tries = [fit(lit.x - GAP - size.w, midY), fit(lit.x + lit.w + GAP, midY), fit(midX, lit.y + lit.h + GAP), fit(midX, lit.y - GAP - size.h)];
  let best = tries[0];
  let least = Infinity;
  for (const t of tries) {
    const over = overlap({ ...t, ...size }, lit);
    if (over < least) {
      least = over;
      best = t;
    }
  }
  return best;
}
