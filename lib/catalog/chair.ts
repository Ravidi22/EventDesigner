// A chair's construction beyond its style (2026-11-25, the supplier gaps — spec §3 and §7): the
// cushion on its seat (round 1); its seat height (a bar chair), seat shape, skirt, legs and the
// fabric's pattern (round 5).
//
// `MapAppearance.chair`, the ChandelierSpec pattern: ABSENT = the chair its style always drew, to
// the digit; `chairDesignPatch` stores only what differs from the answers below. The cushion's
// colour and material are the `cushion` PIECE's (lib/catalog/pieces.ts); the cushion is there only
// when the design asks for one.
import type { MapAppearance } from "./types";
import { isMain } from "../self-check";

export type ChairCushion = "none" | "seat" | "seat-back";
export type ChairSeat = "square" | "round";
export type ChairSkirt = "none" | "straight" | "scalloped";
export type ChairLegs = "straight" | "cross";
/** A fabric's or a weave's pattern on the seat (and an upholstered back): stripes, cane mesh, a
 *  chevron weave, bouclé's loops — built in the room as the surface's own pattern. */
export type ChairPattern = "plain" | "stripes" | "cane" | "chevron" | "boucle";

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
}

export const CHAIR_CUSHIONS: ChairCushion[] = ["none", "seat", "seat-back"];
export const CHAIR_CUSHION_LABEL: Record<ChairCushion, string> = { none: "בלי כרית", seat: "כרית מושב", "seat-back": "מושב וגב" };
export const CHAIR_SEATS: ChairSeat[] = ["square", "round"];
export const CHAIR_SEAT_LABEL: Record<ChairSeat, string> = { square: "מרובע", round: "עגול" };
export const CHAIR_SKIRTS: ChairSkirt[] = ["none", "straight", "scalloped"];
export const CHAIR_SKIRT_LABEL: Record<ChairSkirt, string> = { none: "בלי חצאית", straight: "ישרה", scalloped: "מסולסלת" };
export const CHAIR_LEGS: ChairLegs[] = ["straight", "cross"];
export const CHAIR_LEGS_LABEL: Record<ChairLegs, string> = { straight: "ישרות", cross: "מוצלבות (מתקפל)" };
export const CHAIR_PATTERNS: ChairPattern[] = ["plain", "stripes", "cane", "chevron", "boucle"];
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
  return Object.keys(out).length ? out : undefined;
}

/** Which cushion a chair wears: the design's, else none. */
export const cushionOf = (design: ChairDesign | undefined): ChairCushion => design?.cushion ?? "none";

/** The design with `patch` applied; every default dropped. Empty = undefined. */
export function chairDesignPatch(current: ChairDesign | undefined, patch: Partial<ChairDesign>): ChairDesign | undefined {
  return chairDesignOf({ chair: { ...(current ?? {}), ...patch } as MapAppearance["chair"] });
}

/** A key of everything in the design that changes the chair's geometry or surface (instancing). */
export const chairDesignKey = (d: ChairDesign | undefined): string =>
  d ? [d.cushion ?? "", d.seatMm ?? "", d.seat ?? "", d.skirt ?? "", d.legs ?? "", d.pattern ?? "", d.patternColour ?? "", d.backPanel ? "p" : ""].join("/") : "";

// Self-check. Run: npm run check:chair
if (isMain(import.meta.url)) {
  const assert = (c: boolean, m: string) => {
    if (!c) throw new Error("FAIL: " + m);
  };
  assert(chairDesignOf(undefined) === undefined && chairDesignOf({ chair: { cushion: "pillow", seat: "square", skirt: "none", legs: "straight", pattern: "plain" } }) === undefined, "nothing, or only defaults, is no design");
  assert(chairDesignOf({ chair: { cushion: "seat-back" } })?.cushion === "seat-back", "a cushion on the seat and the back");
  assert(cushionOf(undefined) === "none" && cushionOf({ cushion: "seat" }) === "seat", "a cushion only when the design asks for one");
  assert(chairDesignPatch({ cushion: "seat" }, { cushion: "none" }) === undefined, "back to none stores nothing");
  const bar = chairDesignOf({ chair: { seatMm: BAR_SEAT_MM, seat: "round", skirt: "scalloped", legs: "cross", pattern: "stripes", patternColour: "#E8B23A" } })!;
  assert(bar.seatMm === 750 && bar.seat === "round" && bar.skirt === "scalloped" && bar.legs === "cross" && bar.pattern === "stripes" && bar.patternColour === "#e8b23a", "a bar chair, round seat, scalloped skirt, folding legs, striped");
  assert(chairDesignOf({ chair: { seatMm: 5000 } }) === undefined && chairDesignOf({ chair: { patternColour: "#ffffff" } }) === undefined, "an absurd seat and a pattern colour with no pattern are nothing");
  assert(chairDesignKey(undefined) === "" && chairDesignKey(bar) !== chairDesignKey({ ...bar, seat: undefined }), "the key tells designs apart");
  assert(chairDesignOf({ chair: { backPanel: true } })?.backPanel === true && chairDesignOf({ chair: { backPanel: false } }) === undefined && chairDesignKey({ backPanel: true }) !== chairDesignKey({}), "a filled back is kept, an open one is nothing, and the key tells them apart");
  console.log("chair self-check passed");
}
