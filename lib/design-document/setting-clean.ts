// THE PLACE SETTING's cleaner (EVE-132): a setting as a browser may have sent it, made safe. Pure — no
// geometry, no catalog — so every door a setting comes in by uses it: the catalog's writeProduct
// (withCleanSetting) and a worn set (wearSet). A table a client's proposal adds copies the drawing's own.
import type { PlaceSetting, SettingPiece } from "./types";

const MAX_PIECES = 40;
const MAX_MM = 1500;
const FOLDS = new Set(["flat", "ring", "pocket"]);
const id64 = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
const clampMm = (v: number) => Math.max(-MAX_MM, Math.min(MAX_MM, Math.round(v)));

/** A setting as a browser may have sent it, made safe: pieces with a string id and row, finite
 *  numbers held to ±1.5 m, at most 40 of them, each id once; anything unknown dropped. None left = no setting. */
export function cleanSetting(v: unknown): PlaceSetting | undefined {
  if (!v || typeof v !== "object" || !Array.isArray((v as PlaceSetting).pieces)) return undefined;
  const raw = v as Record<string, unknown> & { pieces: unknown[] };
  const pieces: SettingPiece[] = [];
  const seen = new Set<string>();
  for (const q of raw.pieces) {
    if (pieces.length >= MAX_PIECES) break;
    if (!q || typeof q !== "object") continue;
    const p = q as Record<string, unknown>;
    // A repeated id is dropped: it would be two React keys at one place and one piece to the arrows.
    if (!id64(p.id) || !id64(p.variantId) || seen.has(p.id)) continue;
    const x = Number(p.x);
    const y = Number(p.y);
    const rot = Number(p.rotationDeg ?? 0);
    if (typeof p.x !== "number" || typeof p.y !== "number" || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(rot)) continue;
    seen.add(p.id);
    pieces.push({
      id: p.id,
      variantId: p.variantId,
      x: clampMm(x),
      y: clampMm(y),
      rotationDeg: (((Math.round(rot) % 360) + 360) % 360),
      ...(p.venue === true ? { venue: true } : {}),
      ...(typeof p.fold === "string" && FOLDS.has(p.fold) && p.fold !== "flat" ? { fold: p.fold as SettingPiece["fold"] } : {}),
      ...(id64(p.on) ? { on: p.on } : {}),
    });
  }
  if (!pieces.length) return undefined;
  const ids = new Set(pieces.map((p) => p.id));
  for (const p of pieces) if (p.on && !ids.has(p.on)) delete p.on;
  const spare = raw.spareRate;
  return {
    pieces,
    ...(id64(raw.fromId) ? { fromId: raw.fromId } : {}),
    ...(typeof raw.fromStamp === "string" && /^[0-9a-z]{1,13}$/.test(raw.fromStamp) ? { fromStamp: raw.fromStamp } : {}),
    ...(typeof spare === "number" && Number.isInteger(spare) && spare >= 0 && spare <= 100 ? { spareRate: spare } : {}),
  };
}
