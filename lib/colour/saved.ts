// The two lists of the colour picker (EVE-142), as data — PURE, no React, no DB:
//   - the business's SAVED shades (`studio_settings.saved_colours`, written by ./actions.ts), and
//   - this device's RECENT shades (./storage.ts).
// Both are cleaned here, so the server action and the device store refuse the same garbage.

import { normaliseHex } from "./convert";

export interface SavedColour {
  hex: string;
  name?: string;
}

export const SAVED_MAX = 40;
export const SAVED_NAME_MAX = 30;
export const RECENT_MAX = 12;

/** A saved list as a browser might have sent it, made safe: an array of `{ hex, name? }`, every hex
 *  `#rrggbb`, every name trimmed to ≤30 characters (an empty one dropped), one entry per hex (the
 *  first kept), at most 40. Anything else in the input is ignored rather than refused — the list is
 *  the studio's own, and losing a bad entry is kinder than losing the save. */
export function cleanSavedColours(input: unknown): SavedColour[] {
  if (!Array.isArray(input)) return [];
  const out: SavedColour[] = [];
  const seen = new Set<string>();
  for (const item of input) {
    if (out.length >= SAVED_MAX) break;
    if (!item || typeof item !== "object") continue;
    const hex = normaliseHex((item as { hex?: unknown }).hex as string);
    if (!hex || seen.has(hex)) continue;
    seen.add(hex);
    const rawName = (item as { name?: unknown }).name;
    const name = typeof rawName === "string" ? rawName.replace(/\s+/g, " ").trim().slice(0, SAVED_NAME_MAX).trim() : "";
    out.push(name ? { hex, name } : { hex });
  }
  return out;
}

/** The saved list with ONE colour added at its end (EVE-142 review: the server applies one change to
 *  the list it holds, so a browser's stale or empty copy can never overwrite the studio's list). A
 *  colour already saved, a full list or a hex that is no colour: the list as it was. */
export function withSaved(list: readonly SavedColour[], entry: unknown): SavedColour[] {
  const [one] = cleanSavedColours([entry]);
  if (!one || list.length >= SAVED_MAX || list.some((s) => s.hex === one.hex)) return [...list];
  return [...list, one];
}

/** The saved list without `hex` (normalised); the list as it was when it holds no such colour. */
export function withoutSaved(list: readonly SavedColour[], hex: unknown): SavedColour[] {
  const h = normaliseHex(typeof hex === "string" ? hex : null);
  return h ? list.filter((s) => s.hex !== h) : [...list];
}

/** The recent list with `hex` put first: most recent first, no repeats, at most `max`. A hex that is
 *  not a colour leaves the list as it was (the same array). */
export function recentWith(list: readonly string[], hex: string, max = RECENT_MAX): string[] {
  const h = normaliseHex(hex);
  if (!h) return list as string[];
  if (list[0] === h) return list as string[];
  return [h, ...list.filter((x) => x !== h)].slice(0, max);
}

/** A stored recent list, cleaned: hexes only, normalised, no repeats, at most RECENT_MAX. */
export function cleanRecent(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out: string[] = [];
  for (const x of input) {
    const h = normaliseHex(typeof x === "string" ? x : null);
    if (h && !out.includes(h)) out.push(h);
    if (out.length >= RECENT_MAX) break;
  }
  return out;
}
