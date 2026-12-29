// Which event a screen shows, and how much of its film plays. PURE: ./seen.ts keeps the count on this device.

/** How a screen opens. `film`: the whole thing, thread to light (~8 s). `lights`: the finished room, and its
 *  lights rise (~2 s): a door used every morning must not be a show every morning. */
export type Opening = "film" | "lights";

/** The first event is the house's own (event 01): it opens every device's first visit and every second one
 *  after it, and the others take turns in between. */
export function eventFor(visit: number, events: number): number {
  if (events < 2 || visit % 2 === 0) return 0;
  return 1 + (((visit - 1) / 2) % (events - 1));
}

/** A film plays whole once per event and scene on a device. */
export function openingFor(seen: readonly string[], event: string, scene: string): Opening {
  return seen.includes(`${event}/${scene}`) ? "lights" : "film";
}

// --- The first steps' room -----------------------------------------------------------------------------
// The home page's hall gets built as the business does its first steps. There are four pictures of it:
export const LEVELS = ["drawn", "draped", "dressed", "lit"] as const;
export type Level = 0 | 1 | 2 | 3;

/** How far the hall is built after `count` of `total` steps. The card leaves with the last step, so the last
 *  picture belongs to the one before it. */
export function levelFor(count: number, total: number): Level {
  if (count <= 0 || total < 2) return 0;
  return Math.min(3, Math.max(1, Math.round((count / (total - 1)) * 3))) as Level;
}

/** Where the hall starts from when the card opens: what this device last saw, never more than is built now,
 *  and one picture back when it has seen nothing, so the newest work is always watched arriving. */
export function levelBefore(stored: string | null, now: Level): Level {
  const n = stored === null ? NaN : Number(stored);
  const from = Number.isInteger(n) && n >= 0 && n <= 3 ? n : now - 1;
  return Math.max(0, Math.min(from, now)) as Level;
}
