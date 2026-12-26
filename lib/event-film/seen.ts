// What this DEVICE has already been shown: per-device position, like the open venue, never studio data
// (CLAUDE.md, "What is still localStorage"). A blocked store means the film plays again, nothing more.
import { loadPref, savePref } from "@/lib/ui/storage";

const SEEN = "film-seen";
const visitKey = (scene: string) => `film-visits:${scene}`;

export const filmsSeen = (): string[] => (loadPref(SEEN) ?? "").split(",").filter(Boolean);

export function rememberFilm(event: string, scene: string): void {
  const seen = filmsSeen();
  const id = `${event}/${scene}`;
  if (!seen.includes(id)) savePref(SEEN, [...seen, id].join(","));
}

/** This visit's number (0 the first time), counted once for each opening of the screen. */
export function countVisit(scene: string): number {
  const n = Number(loadPref(visitKey(scene)));
  const visit = Number.isInteger(n) && n > 0 ? n : 0;
  savePref(visitKey(scene), String(visit + 1));
  return visit;
}

/** How far the first steps' hall was built when this device last showed it (./rotation.ts, `levelBefore`). */
export const levelSeen = (): string | null => loadPref("film-level");
export const rememberLevel = (level: number): void => savePref("film-level", String(level));
