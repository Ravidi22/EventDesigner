// A chair's construction beyond its style (2026-11-25, the supplier gaps — spec §3 and §7): the
// cushion on its seat (round 1); its seat height (a bar chair), seat shape, skirt, legs and the
// fabric's pattern (round 5).
//
// `MapAppearance.chair`, the ChandelierSpec pattern: ABSENT = the chair its style always drew, to
// the digit; `chairDesignPatch` stores only what differs from the answers below. The cushion's
// colour and material are the `cushion` PIECE's (lib/catalog/pieces.ts); the cushion is there only
// when the design asks for one.
import type { MapAppearance, Product } from "./types";

export type ChairCushion = "none" | "seat" | "seat-back";
export type ChairSeat = "square" | "round";
export type ChairSkirt = "none" | "straight" | "scalloped";
export type ChairLegs = "straight" | "cross";
/** A fabric's or a weave's pattern on the seat (and an upholstered back): stripes, cane mesh, a
 *  chevron weave, bouclé's loops — built in the room as the surface's own pattern. */
export type ChairPattern = "plain" | "stripes" | "cane" | "chevron" | "boucle";
/** A seat's welt piping: in the frame's contrasting colour (the default) or in the cover's own. */
export type ChairPiping = "contrast" | "self";
/** Specific chair silhouette / structural recipe beyond the generic ChairStyle (2026-12 QA pass).
 *  Absent = the generic ChairStyle builder, keeping existing scenes & checks 100% untouched. */
export type ChairModel =
  | "chiavari"
  | "chiavari-cane"
  | "wash"
  | "ixim"
  | "napoleon"
  | "venezia"
  | "chanel"
  | "vienna"
  | "diamond"
  | "art-deco"
  | "australian"
  | "bistro-paris"
  | "nairobi"
  | "safari"
  | "cross-light"
  | "viking"
  | "vegas"
  | "belmond"
  | "madonna"
  | "romeo"
  | "saint-tropez"
  | "bamboo-folding"
  | "versailles";

export interface ChairDesign {
  cushion?: ChairCushion;
  /** The seat's height above the floor, mm — absent = the style's (45 cm, or half a low chair's
   *  height); a bar chair's is 75 cm, a counter chair's 65. */
  seatMm?: number;
  seat?: ChairSeat;
  skirt?: ChairSkirt;
  legs?: ChairLegs;
  pattern?: ChairPattern;
  /** The pattern's second colour (#rrggbb): the stripes, the chevron's dark — absent = a darker cut. */
  patternColour?: string;
  /** The back's frame FILLED with a panel in the seat's material and weave (the hard pass of
   *  2026-11-26 — כיס-אות's cane-backed chiavaris, the oval cane ovals of וינה and ניירובי): a disc
   *  inside a ring or a bentwood loop, a board between posts. Absent = the open frame. */
  backPanel?: boolean;
  /** Bespoke structural model recipe (optional; absent = generic ChairStyle geometry). */
  model?: ChairModel;
  /** The seat's welt piping: "self" = in the cover's own fabric. Absent (or "contrast", dropped as the
   *  default) = the frame's contrasting colour. Read by the saint-tropez recipe (QA cycle 4, KB-1 S10). */
  piping?: ChairPiping;
}

export const CHAIR_MODELS: readonly ChairModel[] = [
  "chiavari",
  "chiavari-cane",
  "wash",
  "ixim",
  "napoleon",
  "venezia",
  "chanel",
  "vienna",
  "diamond",
  "art-deco",
  "australian",
  "bistro-paris",
  "nairobi",
  "safari",
  "cross-light",
  "viking",
  "vegas",
  "belmond",
  "madonna",
  "romeo",
  "saint-tropez",
  "bamboo-folding",
  "versailles",
];

export const CHAIR_CUSHIONS: ChairCushion[] = ["none", "seat", "seat-back"];
export const CHAIR_CUSHION_LABEL: Record<ChairCushion, string> = { none: "בלי כרית", seat: "כרית מושב", "seat-back": "מושב וגב" };
export const CHAIR_SEATS: ChairSeat[] = ["square", "round"];
export const CHAIR_SEAT_LABEL: Record<ChairSeat, string> = { square: "מרובע", round: "עגול" };
export const CHAIR_SKIRTS: ChairSkirt[] = ["none", "straight", "scalloped"];
export const CHAIR_SKIRT_LABEL: Record<ChairSkirt, string> = { none: "בלי חצאית", straight: "ישרה", scalloped: "מסולסלת" };
export const CHAIR_LEGS: ChairLegs[] = ["straight", "cross"];
export const CHAIR_LEGS_LABEL: Record<ChairLegs, string> = { straight: "ישרות", cross: "מוצלבות (מתקפל)" };
export const CHAIR_PATTERNS: ChairPattern[] = ["plain", "stripes", "cane", "chevron", "boucle"];
export const CHAIR_PIPINGS: ChairPiping[] = ["contrast", "self"];
export const CHAIR_PATTERN_LABEL: Record<ChairPattern, string> = { plain: "חלק", stripes: "פסים", cane: "רשת קש", chevron: "שברון", boucle: "בוקלה" };
/** A bar chair's seat and a counter chair's, mm. */
export const BAR_SEAT_MM = 750;
export const COUNTER_SEAT_MM = 650;

const HEX = /^#[0-9a-fA-F]{6}$/;
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

/** The row's chair design, cleaned; undefined when it says nothing. */
export function chairDesignOf(appearance: Pick<MapAppearance, "chair"> | undefined): ChairDesign | undefined {
  const raw = appearance?.chair as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== "object") return undefined;
  const out: ChairDesign = {};
  if (oneOf(CHAIR_CUSHIONS, raw.cushion) && raw.cushion !== "none") out.cushion = raw.cushion;
  if (typeof raw.seatMm === "number" && raw.seatMm >= 200 && raw.seatMm <= 1000) out.seatMm = Math.round(raw.seatMm);
  if (raw.seat === "round") out.seat = "round";
  if (oneOf(CHAIR_SKIRTS, raw.skirt) && raw.skirt !== "none") out.skirt = raw.skirt;
  if (raw.legs === "cross") out.legs = "cross";
  if (oneOf(CHAIR_PATTERNS, raw.pattern) && raw.pattern !== "plain") out.pattern = raw.pattern;
  if (out.pattern && typeof raw.patternColour === "string" && HEX.test(raw.patternColour)) out.patternColour = raw.patternColour.toLowerCase();
  if (raw.backPanel === true) out.backPanel = true;
  if (oneOf(CHAIR_MODELS, raw.model)) out.model = raw.model;
  if (oneOf(CHAIR_PIPINGS, raw.piping) && raw.piping !== "contrast") out.piping = raw.piping;
  return Object.keys(out).length ? out : undefined;
}

/** Which cushion a chair wears: the design's, else none. */
export const cushionOf = (design: ChairDesign | undefined): ChairCushion => design?.cushion ?? "none";

/** The design with `patch` applied; every default dropped. Empty = undefined. */
export function chairDesignPatch(current: ChairDesign | undefined, patch: Partial<ChairDesign>): ChairDesign | undefined {
  return chairDesignOf({ chair: { ...(current ?? {}), ...patch } as MapAppearance["chair"] });
}

/** A dining chair's seat (mm): where a chair with no seat height of its own sits — or at half its height
 *  when that is lower. */
export const DINING_SEAT_MM = 450;
/** A seat of its own height stands at least this far under the chair's top (mm): room for a back. */
export const SEAT_UNDER_TOP_MM = 120;
/** The bounds of a seat's own height (mm), as `chairDesignOf` keeps it. */
export const SEAT_MM: readonly [number, number] = [200, 1000];

/** Where a measured chair's seat stands, over its height — read off its photograph (lib/scene/chair-models.ts).
 *  A model not here says its own (`seatMm`) or sits at a dining chair's 45 cm. */
const MODEL_SEAT: Partial<Record<ChairModel, number>> = {
  chiavari: 430 / 920,
  wash: 430 / 920,
  "chiavari-cane": 430 / 920,
  ixim: 430 / 920,
  vienna: 430 / 920,
  venezia: 430 / 920,
  chanel: 430 / 920,
  diamond: 436 / 920,
  napoleon: 440 / 920,
  nairobi: 435 / 900,
  safari: 440 / 920,
  "cross-light": 448 / 890,
  australian: 437 / 890,
  vegas: 480 / 900,
  "bamboo-folding": 385 / 850,
  romeo: 465 / 880,
  madonna: 440 / 800,
  versailles: 432 / 800,
  "art-deco": 428 / 900,
  "bistro-paris": 440 / 880,
  "saint-tropez": 440 / 840,
};

/** The height a chair's seat stands at as the recipe lays it (lib/scene/chairs.ts — the one rule): the
 *  design's own (a bar chair's), at most SEAT_UNDER_TOP_MM under the top; else its measured model's; else a
 *  dining chair's, or half the chair's height. The height is read as the recipe reads it, 200 mm at least. */
export function seatZOf(heightMm: number, design: ChairDesign | undefined): number {
  const h = Math.max(200, heightMm);
  if (design?.seatMm) return Math.min(design.seatMm, h - SEAT_UNDER_TOP_MM);
  const measured = design?.model && MODEL_SEAT[design.model];
  return measured ? Math.round(h * measured) : Math.min(DINING_SEAT_MM, h * 0.5);
}

/** A row's seat height as built — the grey value of the legs' "גובה המושב" (plan 2026-12-16 part shapes 7,
 *  G9). */
export function seatHeightOf(product: Pick<Product, "appearance" | "dimensions">): number {
  return seatZOf(product.dimensions.heightMm, chairDesignOf(product.appearance));
}

/**
 * The legs' height IS the seat's (plan 2026-12-16 part shapes 7, G9): the row with its seat at `seatMm`
 * (whole mm, within SEAT_MM) and its height moved by the same Δ, so the feet stay on the floor and
 * everything the recipe lays from the seat — the seat, the back, the top — moves with it. Its height stays
 * SEAT_UNDER_TOP_MM over the seat at least. Deliberately not part-fit's "never shrinks": a chair's box IS
 * its legs plus what stands on them, and a lower seat in the old box would draw a taller back. Null when
 * the seat would not move. ONE edit — the editor sets both in one step.
 */
export function legHeightEdit(product: Pick<Product, "appearance" | "dimensions">, seatMm: number): { appearance: MapAppearance; dimensions: Product["dimensions"] } | null {
  if (!Number.isFinite(seatMm)) return null;
  const target = Math.round(Math.min(SEAT_MM[1], Math.max(SEAT_MM[0], seatMm)));
  const now = seatHeightOf(product);
  const delta = target - now;
  if (Math.abs(delta) < 0.5) return null;
  const heightMm = Math.max(Math.round(product.dimensions.heightMm + delta), target + SEAT_UNDER_TOP_MM);
  const chair = chairDesignPatch(chairDesignOf(product.appearance), { seatMm: target });
  return { appearance: { ...(product.appearance ?? {}), chair } as MapAppearance, dimensions: { ...product.dimensions, heightMm } };
}

/** A key of everything in the design that changes the chair's geometry or surface (instancing). */
export const chairDesignKey = (d: ChairDesign | undefined): string =>
  d ? [d.cushion ?? "", d.seatMm ?? "", d.seat ?? "", d.skirt ?? "", d.legs ?? "", d.pattern ?? "", d.patternColour ?? "", d.backPanel ? "p" : "", ...(d.model ? [d.model] : []), ...(d.piping ? [`piping:${d.piping}`] : [])].join("/") : "";
