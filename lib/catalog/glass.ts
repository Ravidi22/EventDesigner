// A glass piece's SURFACE and LIP (2026-11-25, the supplier gaps round 2 — spec §4): Decor's crystal-look
// line is recognised by what is pressed into the glass — vertical ribs (ECHO, celio, Marco Polo),
// cut-crystal diamonds (DIAMOND), hobnail bumps (JIMMY, EPIC) — and by a scalloped or waved lip, a
// gold band at the rim, an iridescent lustre. One field for every turned piece (a vase, a candle
// holder, a glass, a pendant's glass, a pleated lamp shade): `MapAppearance.glass`, the ChandelierSpec
// pattern — ABSENT = smooth, to the digit; `glassPatch` stores only what differs.
import type { MapAppearance } from "./types";
import { isMain } from "../self-check";

export type GlassRelief = "smooth" | "ribbed" | "fluted" | "cut" | "hobnail" | "swirl";
export type GlassRim = "plain" | "scalloped" | "wavy";

export interface GlassSpec {
  relief?: GlassRelief;
  /** How many ribs, lobes or diamonds round it — absent = the relief's own (GLASS_COUNT). */
  count?: number;
  rim?: GlassRim;
  /** A band of colour round the lip (#rrggbb) — the gold rim. */
  rimBand?: string;
  /** An iridescent metallic sheen over the glass (carnival glass). */
  lustre?: boolean;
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
  if (GLASS_RIMS.includes(raw.rim as GlassRim) && raw.rim !== "plain") out.rim = raw.rim as GlassRim;
  if (typeof raw.rimBand === "string" && HEX.test(raw.rimBand)) out.rimBand = raw.rimBand.toLowerCase();
  if (raw.lustre === true) out.lustre = true;
  return Object.keys(out).length ? out : undefined;
}

/** The spec with `patch` applied; a field at its default (smooth, plain, no band) is dropped; a
 *  count equal to the relief's own is dropped. Empty = undefined. */
export function glassPatch(current: GlassSpec | undefined, patch: Partial<GlassSpec>): GlassSpec | undefined {
  const next: GlassSpec = { ...(current ?? {}), ...patch };
  if (!next.relief || next.relief === "smooth") {
    delete next.relief;
    delete next.count;
  } else if (next.count === GLASS_COUNT[next.relief]) delete next.count;
  if (!next.rim || next.rim === "plain") delete next.rim;
  if (!next.rimBand) delete next.rimBand;
  if (!next.lustre) delete next.lustre;
  for (const k of Object.keys(next) as (keyof GlassSpec)[]) if (next[k] === undefined) delete next[k];
  return Object.keys(next).length ? next : undefined;
}

/** The relief's count — the row's, else the relief's own. */
export const glassCountOf = (spec: GlassSpec): number => spec.count ?? (spec.relief && spec.relief !== "smooth" ? GLASS_COUNT[spec.relief] : 24);

// Self-check. Run: npx tsx lib/catalog/glass.ts
if (isMain(import.meta.url)) {
  const assert = (c: boolean, m: string) => {
    if (!c) throw new Error("FAIL: " + m);
  };
  assert(glassSpecOf(undefined) === undefined && glassSpecOf({ glass: { relief: "smooth", rim: "plain" } }) === undefined, "smooth with a plain lip is no spec: the piece as it always was");
  const s = glassSpecOf({ glass: { relief: "ribbed", count: 30, rim: "scalloped", rimBand: "#C9A24A", lustre: true, junk: 1 } })!;
  assert(s.relief === "ribbed" && s.count === 30 && s.rim === "scalloped" && s.rimBand === "#c9a24a" && s.lustre === true, "a ribbed glass with a scalloped gold lip, lustred");
  assert(glassSpecOf({ glass: { count: 1000 } }) === undefined, "an absurd count alone is nothing");
  assert(glassPatch({ relief: "cut" }, { relief: "smooth" }) === undefined, "back to smooth stores nothing");
  assert(glassPatch(undefined, { relief: "ribbed", count: GLASS_COUNT.ribbed })?.count === undefined, "the relief's own count is not stored");
  assert(glassCountOf({ relief: "hobnail" }) === GLASS_COUNT.hobnail && glassCountOf({ relief: "ribbed", count: 40 }) === 40, "the count read");
  console.log("glass self-check passed");
}
