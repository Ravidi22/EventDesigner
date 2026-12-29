// A glass piece's SURFACE and LIP (2026-11-25, the supplier gaps round 2 — spec §4): Decor's crystal-look
// line is recognised by what is pressed into the glass — vertical ribs (ECHO, celio, Marco Polo),
// cut-crystal diamonds (DIAMOND), hobnail bumps (JIMMY, EPIC) — and by a scalloped or waved lip, a
// gold band at the rim, an iridescent lustre. One field for every turned piece (a vase, a candle
// holder, a glass, a pendant's glass, a pleated lamp shade): `MapAppearance.glass`, the ChandelierSpec
// pattern — ABSENT = smooth, to the digit; `glassPatch` stores only what differs.
import type { MapAppearance } from "./types";

export type GlassRelief = "smooth" | "ribbed" | "fluted" | "cut" | "hobnail" | "swirl";
export type GlassRim = "plain" | "scalloped" | "wavy";

export interface GlassBand {
  /** Height fraction [0..1] along the turned body where the ring sits. */
  z: number;
  /** Hex colour (#rrggbb) of the metallic band. */
  colour: string;
  /** Optional tube radius in mm. */
  thickMm?: number;
}

export interface GlassBeadRing {
  /** Height fraction [0..1] along the turned body where the beads encircle it. */
  z: number;
  /** Number of domed glass bosses/beads around the circumference. */
  count: number;
  /** Optional bead radius in mm. */
  radiusMm?: number;
}

export interface GlassSpec {
  relief?: GlassRelief;
  /** How many ribs, lobes or diamonds round it — absent = the relief's own (GLASS_COUNT). */
  count?: number;
  /** Optional vertical zone [0..1] where relief applies (forwarded to LatheRelief). */
  zMin?: number;
  zMax?: number;
  /** Optional explicit relief depth in mm (overrides RELIEF_SHARE * R). */
  depthMm?: number;
  rim?: GlassRim;
  /** Optional explicit rim wave/scallop count. */
  rimCount?: number;
  /** Optional explicit rim wave/scallop depth in mm. */
  rimDepthMm?: number;
  /** A band of colour round the lip (#rrggbb) — the gold rim. */
  rimBand?: string;
  /** Optional extra metallic accent collars at height fractions z (e.g. gold stem rings). */
  bands?: GlassBand[];
  /** Optional ring of round glass beads/bosses encircling a waist (e.g. celio urn). */
  beadRing?: GlassBeadRing;
  /** An iridescent metallic sheen over the glass (carnival glass). */
  lustre?: boolean;
  /** Open at both top and bottom (a glass hurricane sleeve or chimney — no base slab). */
  openBottom?: boolean;
  /** Interior cavity floor height fraction [0..1] (stops the hollow above a solid stem/foot). */
  floorZ?: number;
  /** Explicit wall thickness in mm (for crisp thin-walled hurricanes & stemware). */
  wallMm?: number;
  /** A closed glass's inside corner, where its floor meets its wall, rounded to this radius (mm), as a
   *  pressed cylinder's heavy base is (Decor 080/081, Ravid 2026-12-28: "the bottom should be closed").
   *  Absent = a sharp corner, as before. Not with `openBottom`. */
  floorRoundMm?: number;
}

export const GLASS_RELIEFS: GlassRelief[] = ["smooth", "ribbed", "fluted", "cut", "hobnail", "swirl"];
export const GLASS_RELIEF_LABEL: Record<GlassRelief, string> = { smooth: "חלק", ribbed: "פסים", fluted: "חריצים (אונות)", cut: "חריטת יהלום", hobnail: "נקודות", swirl: "ספירלה" };
export const GLASS_RIMS: GlassRim[] = ["plain", "scalloped", "wavy"];
export const GLASS_RIM_LABEL: Record<GlassRim, string> = { plain: "חלקה", scalloped: "משוננת", wavy: "גלית" };
/** Each relief's count round a piece when the row says none. */
export const GLASS_COUNT: Record<Exclude<GlassRelief, "smooth">, number> = { ribbed: 28, fluted: 12, cut: 14, hobnail: 16, swirl: 20 };
/** How deep the relief is pressed, as a share of the piece's widest radius — held to RELIEF_MM.
 *  Seen headless on Decor's ECHO and DIAMOND: at 3.5 % a pressed glass read smooth. */
export const RELIEF_SHARE = 0.07;
export const RELIEF_MM = { min: 2.5, max: 9 };

const HEX = /^#[0-9a-fA-F]{6}$/;

/** The row's glass spec, cleaned; undefined when it says nothing (smooth, plain lip). */
export function glassSpecOf(appearance: Pick<MapAppearance, "glass"> | undefined): GlassSpec | undefined {
  const raw = appearance?.glass as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== "object") return undefined;
  const out: GlassSpec = {};
  if (GLASS_RELIEFS.includes(raw.relief as GlassRelief) && raw.relief !== "smooth") out.relief = raw.relief as GlassRelief;
  if (typeof raw.count === "number" && raw.count >= 3 && raw.count <= 80) out.count = Math.round(raw.count);
  if (typeof raw.zMin === "number" && raw.zMin >= 0 && raw.zMin <= 1) out.zMin = raw.zMin;
  if (typeof raw.zMax === "number" && raw.zMax >= 0 && raw.zMax <= 1) out.zMax = raw.zMax;
  if (typeof raw.depthMm === "number" && raw.depthMm > 0 && raw.depthMm <= 20) out.depthMm = raw.depthMm;
  if (GLASS_RIMS.includes(raw.rim as GlassRim) && raw.rim !== "plain") out.rim = raw.rim as GlassRim;
  if (typeof raw.rimCount === "number" && raw.rimCount >= 3 && raw.rimCount <= 80) out.rimCount = Math.round(raw.rimCount);
  if (typeof raw.rimDepthMm === "number" && raw.rimDepthMm > 0 && raw.rimDepthMm <= 30) out.rimDepthMm = raw.rimDepthMm;
  if (typeof raw.rimBand === "string" && HEX.test(raw.rimBand)) out.rimBand = raw.rimBand.toLowerCase();
  if (Array.isArray(raw.bands)) {
    const clean = raw.bands
      .filter((b): b is GlassBand => !!b && typeof b === "object" && typeof (b as GlassBand).z === "number" && (b as GlassBand).z >= 0 && (b as GlassBand).z <= 1 && typeof (b as GlassBand).colour === "string" && HEX.test((b as GlassBand).colour))
      .map((b) => ({ z: b.z, colour: b.colour.toLowerCase(), ...(typeof b.thickMm === "number" && b.thickMm > 0 ? { thickMm: b.thickMm } : {}) }));
    if (clean.length) out.bands = clean;
  }
  if (raw.beadRing && typeof raw.beadRing === "object") {
    const br = raw.beadRing as GlassBeadRing;
    if (typeof br.z === "number" && br.z >= 0 && br.z <= 1 && typeof br.count === "number" && br.count >= 3 && br.count <= 48) {
      out.beadRing = { z: br.z, count: Math.round(br.count), ...(typeof br.radiusMm === "number" && br.radiusMm > 0 ? { radiusMm: br.radiusMm } : {}) };
    }
  }
  if (raw.lustre === true) out.lustre = true;
  if (raw.openBottom === true) out.openBottom = true;
  if (typeof raw.floorZ === "number" && raw.floorZ >= 0 && raw.floorZ <= 0.95) out.floorZ = raw.floorZ;
  if (typeof raw.wallMm === "number" && raw.wallMm >= 0.5 && raw.wallMm <= 25) out.wallMm = raw.wallMm;
  if (typeof raw.floorRoundMm === "number" && raw.floorRoundMm > 0 && raw.floorRoundMm <= 60) out.floorRoundMm = raw.floorRoundMm;
  return Object.keys(out).length ? out : undefined;
}

/** The spec with `patch` applied; a field at its default (smooth, plain, no band) is dropped; a
 *  count equal to the relief's own is dropped. Empty = undefined. */
export function glassPatch(current: GlassSpec | undefined, patch: Partial<GlassSpec>): GlassSpec | undefined {
  const next: GlassSpec = { ...(current ?? {}), ...patch };
  if (!next.relief || next.relief === "smooth") {
    delete next.relief;
    delete next.count;
    delete next.zMin;
    delete next.zMax;
    delete next.depthMm;
  } else if (next.count === GLASS_COUNT[next.relief]) delete next.count;
  if (!next.rim || next.rim === "plain") {
    delete next.rim;
    delete next.rimCount;
    delete next.rimDepthMm;
  }
  if (!next.rimBand) delete next.rimBand;
  if (!next.bands?.length) delete next.bands;
  if (!next.beadRing) delete next.beadRing;
  if (!next.lustre) delete next.lustre;
  if (!next.openBottom) delete next.openBottom;
  for (const k of Object.keys(next) as (keyof GlassSpec)[]) if (next[k] === undefined) delete next[k];
  return Object.keys(next).length ? next : undefined;
}

/** The relief's count — the row's, else the relief's own. */
export const glassCountOf = (spec: GlassSpec): number => spec.count ?? (spec.relief && spec.relief !== "smooth" ? GLASS_COUNT[spec.relief] : 24);
