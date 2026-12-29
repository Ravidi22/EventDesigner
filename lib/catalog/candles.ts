// A candlestick's candles, its wind guards, the heights of its arms and its crystal (bug round
// 2026-11-21 §5.3; Ravid: "פמוטים must be more customisable — candle type thick/thin, height/width
// with defaults, a הידורית and not only wax, with a wind guard or not, how many arms"; his four
// photographs: acrylic rods at stepped heights in tall glass tubes, crystal five-arm pieces in
// straight hurricanes, a crystal seven-light in tulip glasses hung with drops).
//
// `MapAppearance.candles`, the ChandelierSpec pattern: ABSENT = the drawing it always was, to the
// digit (candleLook answers null and every recipe keeps its sizes); candlePatch stores only what
// differs from the answers below. The plan exaggerates a candle so it is seen; the room builds the
// real millimetres given here (the skill's decision 4).
import type { MapAppearance } from "./types";

export type CandleKind = "taper" | "pillar" | "hadorit" | "led" | "floating";
export type CandleGuard = "none" | "cylinder" | "tulip";
export type CandleHeights = "equal" | "centre" | "ends" | "stepped" | "typed";
export type CandleDrops = "none" | "some" | "full";
export type ArmShape = "straight" | "s" | "curve";

export interface CandleTierSpec {
  /** Number of arms in this ring. */
  count: number;
  /** Radial reach as a fraction of the piece's radius R (0..1). */
  reachShare: number;
  /** Height of the bobeche/cup as a fraction of bodyH (or piece height h). */
  zShare: number;
  /** Height where the arm leaves the central stem as a fraction of bodyH. */
  hubShare?: number;
  /** Rotation offset in degrees (e.g. half a step so upper arms stagger between lower arms). */
  offsetDeg?: number;
  /** How far the curved arm dips below the hub before sweeping up (fraction of reach). */
  dipShare?: number;
}

export interface CandleSpec {
  kind?: CandleKind;
  /** The candle's own size, mm — absent = the kind's (CANDLE_SIZE). */
  diameterMm?: number;
  heightMm?: number;
  guard?: CandleGuard;
  guardDiameterMm?: number;
  guardHeightMm?: number;
  /** The heights of the ARMS or RODS the candles stand on (DECIDE 11) — the candles stay one size. */
  heights?: CandleHeights;
  /** One height per arm or rod, mm above the floor, in the layout's order — read when `typed`. */
  stepHeightsMm?: number[];
  drops?: CandleDrops;
  armShape?: ArmShape;
  /** The row's height is the HOLDER's, without its candle (a supplier's figure — the supplier gaps
   *  round 6): a turned holder is built the whole height and its candle stands above it. Absent = the
   *  holder is 0.78 of the height and the candle the rest, as before. */
  holderOnly?: boolean;
  /** A small shade over every candle (the hard pass of 2026-11-26 — Sami's crystal candelabra with
   *  אהילונים): a truncated cone in the row's `shade` piece's colour and material, else lit cream cloth.
   *  Absent = the candles bare. */
  shades?: boolean;
  /** A SET of holders — a candle on every turned shape the row draws (the supplier gaps round 6: a
   *  set of three glass holders, each with its candle); absent = added shapes are built beside the
   *  picture, as before (a turned finial, a ball, a drip pan grows no flame). */
  holderSet?: boolean;
  /** Empty glass/crystal holder or candelabrum — no wax candles standing in the cups (guards & bobeches still drawn). */
  bare?: boolean;
  /** Hollow turned cup/votive holder (e.g. a ribbed glass votive cup). */
  hollow?: boolean;
  /** Flared crystal bobeche saucer cups under each candle / guard. */
  bobeche?: boolean;
  /** Multi-row layout for rods on a base (e.g. 2×3 staggered crystal rods). */
  layout?: "row" | "grid2x3";
  /** Optional multi-colour taper palette (e.g. MIAMI 13-arm fan candelabra). */
  taperPalette?: string[];
  /** Explicit ring tiers for multi-tier crystal candelabras on a turned baluster stem. */
  tiers?: CandleTierSpec[];
  /** Height fraction [0..1] of the turned stem when building a candelabrum with arms (absent = 0.78). */
  stemShare?: number;
  /** Whether to place a central crowning cup/guard on top of the stem (default: odd arm count). */
  crown?: boolean;
  /** A tiered piece's bobeche — the crystal pan under each cup — across, mm. Absent = sized off its
   *  guard, as before. */
  bobecheMm?: number;
  /** `drops: "full"` on a tiered piece: how many strands hang from each bobeche, spaced round its RIM
   *  (Decor NEW YORK 9, Ravid 2026-12-28: "the hanging stones are not like this"). Absent = six close
   *  under the cup, as before. */
  dropsPer?: number;
  /** With `dropsPer`: every second strand is this share (0..1) of the strand's length — the stones from
   *  its top that fit, then its end stone (long and short in turn, as photographed). Absent = all long. */
  shortShare?: number;
}

export const CANDLE_KINDS: CandleKind[] = ["taper", "pillar", "hadorit", "led", "floating"];
export const CANDLE_KIND_LABEL: Record<CandleKind, string> = { taper: "נר דק", pillar: "נר עבה", hadorit: "הידורית", led: "נר LED", floating: "נר צף" };
/** Each kind's real size, mm (⌀ × height). */
export const CANDLE_SIZE: Record<CandleKind, { d: number; h: number }> = {
  taper: { d: 22, h: 250 },
  pillar: { d: 70, h: 150 },
  hadorit: { d: 60, h: 90 },
  led: { d: 70, h: 120 },
  floating: { d: 60, h: 30 },
};

export const CANDLE_GUARDS: CandleGuard[] = ["none", "cylinder", "tulip"];
export const CANDLE_GUARD_LABEL: Record<CandleGuard, string> = { none: "בלי מגן רוח", cylinder: "גליל זכוכית", tulip: "טוליפ" };
export const GUARD_SIZE: Record<Exclude<CandleGuard, "none">, { d: number; h: number }> = { cylinder: { d: 90, h: 300 }, tulip: { d: 120, h: 250 } };

export const CANDLE_HEIGHTS: CandleHeights[] = ["equal", "centre", "ends", "stepped", "typed"];
export const CANDLE_HEIGHTS_LABEL: Record<CandleHeights, string> = { equal: "שווים", centre: "המרכז גבוה", ends: "הקצוות גבוהים", stepped: "מדורג", typed: "לכל קנה" };
export const CANDLE_DROPS_LABEL: Record<CandleDrops, string> = { none: "בלי", some: "מעט", full: "מלא" };
export const ARM_SHAPE_LABEL: Record<ArmShape, string> = { straight: "ישרה", s: "S", curve: "מעוגלת" };

const isKind = (v: unknown): v is CandleKind => typeof v === "string" && (CANDLE_KINDS as string[]).includes(v);
const isGuard = (v: unknown): v is CandleGuard => typeof v === "string" && (CANDLE_GUARDS as string[]).includes(v);

/** The row's candle spec, or undefined when it has none (the old drawing). */
export function candleSpecOf(appearance: Pick<MapAppearance, "candles"> | undefined): CandleSpec | undefined {
  const c = appearance?.candles as CandleSpec | undefined;
  return c && typeof c === "object" && Object.keys(c).length ? c : undefined;
}

/** What one candle is in the room: its kind and real size, and its guard (none = no glass). */
export interface CandleLook {
  kind: CandleKind;
  dMm: number;
  hMm: number;
  guard: CandleGuard;
  guardDMm: number;
  guardHMm: number;
}

/** The fields that say something of the CANDLE itself — its kind, size and guard. The arms' layout
 *  (heights, drops, their shape), the holder's height, the shades over the candles and a set of
 *  holders are the piece's, not the candle's. */
const CANDLE_OWN: readonly (keyof CandleSpec)[] = ["kind", "diameterMm", "heightMm", "guard", "guardDiameterMm", "guardHeightMm"];

/** The look a spec asks for — null unless it says something of the candle itself (CANDLE_OWN): each
 *  recipe keeps its own candles, sized to fill its height, when only the arms, the holder, the shades
 *  or the set are said (PR #8 review: switching on אהילונים turned every candle into a 25 cm taper).
 *  `sleeves`: the style is "שרוולי זכוכית", whose guard is a cylinder unless the spec says otherwise. */
export function candleLook(spec: CandleSpec | undefined, sleeves = false): CandleLook | null {
  if (!spec || !CANDLE_OWN.some((k) => spec[k] !== undefined && spec[k] !== null)) return null;
  const kind = isKind(spec.kind) ? spec.kind : "taper";
  const guard = isGuard(spec.guard) ? spec.guard : sleeves ? "cylinder" : "none";
  const g = guard === "none" ? { d: 0, h: 0 } : GUARD_SIZE[guard];
  return {
    kind,
    dMm: spec.diameterMm && spec.diameterMm > 0 ? spec.diameterMm : CANDLE_SIZE[kind].d,
    hMm: spec.heightMm && spec.heightMm > 0 ? spec.heightMm : CANDLE_SIZE[kind].h,
    guard,
    guardDMm: guard !== "none" && spec.guardDiameterMm && spec.guardDiameterMm > 0 ? spec.guardDiameterMm : g.d,
    guardHMm: guard !== "none" && spec.guardHeightMm && spec.guardHeightMm > 0 ? spec.guardHeightMm : g.h,
  };
}

/** The whole candle (CandleSpec.heightMm) whose wax stands `waxMm` tall above its cup, as the room
 *  builds a taper or a pillar (lib/scene/items.ts candleAs: its cup min(25, 0.12·h), its wax the rest) —
 *  the item editor's candle door reads a recipe's own candle in CandleSpec's terms with it (ruling R20),
 *  so a ⌀ typed alone rebuilds the wax as high as it stood. */
export function wholeCandleMm(waxMm: number): number {
  return waxMm >= 25 / 0.12 - 25 ? waxMm + 25 : waxMm / 0.88;
}

/** A candlestick style's own wind guard when its spec says none — what the candle panel shows and "+ חלק"
 *  turns off against: a "שרוולי זכוכית" or rods candle stands in a glass. */
export function styleGuard(style: string | undefined): CandleGuard {
  return style === "sleeves" || style === "rods" ? "cylinder" : "none";
}
/** A candlestick style's own crystal drops when its spec says none: a tiered candelabrum hangs some
 *  (lib/scene/items.ts candleTiers: `drops ?? "some"`). */
export function styleDrops(style: string | undefined): CandleDrops {
  return style === "tiered" ? "some" : "none";
}

/** The spec with `patch` applied — a field given as undefined/null is cleared, a size equal to its
 *  kind's or its guard's default is not stored; nothing left = undefined. `drops: "none"` is dropped as
 *  the default only where the style's own drops are none (`styleDrops`): on a tiered piece, which hangs
 *  some unasked, an explicit "none" IS stored and turns them off (PR #62 review: it used to be dropped,
 *  and the drops stayed). Without a style, as before. */
export function candlePatch(cur: CandleSpec | undefined, patch: { [K in keyof CandleSpec]?: CandleSpec[K] | null }, style?: string): CandleSpec | undefined {
  const next: CandleSpec = { ...cur };
  for (const [k, v] of Object.entries(patch) as [keyof CandleSpec, unknown][]) {
    if (v === null || v === undefined) delete next[k];
    else (next as Record<string, unknown>)[k] = v;
  }
  const kind = isKind(next.kind) ? next.kind : "taper";
  if (next.diameterMm === CANDLE_SIZE[kind].d) delete next.diameterMm;
  if (next.heightMm === CANDLE_SIZE[kind].h) delete next.heightMm;
  if (isGuard(next.guard) && next.guard !== "none") {
    if (next.guardDiameterMm === GUARD_SIZE[next.guard].d) delete next.guardDiameterMm;
    if (next.guardHeightMm === GUARD_SIZE[next.guard].h) delete next.guardHeightMm;
  } else {
    delete next.guardDiameterMm;
    delete next.guardHeightMm;
  }
  if (next.heights !== "typed") delete next.stepHeightsMm;
  if (next.heights === "equal") delete next.heights;
  if (next.drops === "none" && styleDrops(style) === "none") delete next.drops;
  if (next.armShape === "straight") delete next.armShape;
  if (!next.holderOnly) delete next.holderOnly;
  if (!next.shades) delete next.shades;
  if (!next.holderSet) delete next.holderSet;
  if (!next.bare) delete next.bare;
  if (!next.hollow) delete next.hollow;
  if (!next.bobeche) delete next.bobeche;
  if (next.layout === "row") delete next.layout;
  return Object.keys(next).length ? next : undefined;
}

/** How high each of `n` arms or rods stands (mm above the floor), in the layout's order along it:
 *  `low` the default height, `rise` how much higher the highest goes. `equal` = all at `low`. */
export function armLevels(n: number, heights: CandleHeights | undefined, low: number, rise: number, typed?: readonly number[]): number[] {
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1; // −1 … 1 along the piece
    switch (heights) {
      case "centre":
        return low + rise * (1 - Math.abs(t));
      case "ends":
        return low + rise * Math.abs(t);
      case "stepped":
        return low + rise * (n === 1 ? 1 : i / (n - 1));
      case "typed":
        return typed?.[i] && typed[i] > 0 ? typed[i] : low;
      default:
        return low;
    }
  });
}
