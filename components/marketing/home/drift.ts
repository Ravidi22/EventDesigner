// How the supplier row moves (./supplier-row.tsx). Pure. Run: npm run check:home-page

/** Its pace, px a second: a card passes in about eight. */
export const DRIFT = 38;
/** Seconds it takes to come to its pace, and to come to rest: it never jerks. */
const EASE_S = 0.6;

/** An offset brought back into one lap. A whole lap looks the same, so nobody sees it. */
export const wrapped = (offset: number, lap: number): number => (lap > 0 ? ((offset % lap) + lap) % lap : 0);

/** The row's speed `s` seconds on: toward its pace, or toward rest. */
export function speedAt(speed: number, rest: boolean, s: number): number {
  const by = (DRIFT / EASE_S) * s;
  return rest ? Math.max(0, speed - by) : Math.min(DRIFT, speed + by);
}
