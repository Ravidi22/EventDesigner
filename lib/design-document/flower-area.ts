// A DRAWN FLOWER AREA (EVE-211): one outline on the floor or under the ceiling, filled with a catalog
// row's flowers. What makes a placement one is `Placement.flowerArea`; what makes a row one that may
// fill it, `appearance.arrangement.area` (an AREA MIX: its flowers are stems per m², its price per m²).
//
// Its m² are its outline's, read by `measure` (./measure.ts) as any outlined placement's. Its DENSITY
// changes the stems alone, never the m² and never a price (Ravid, 2026-12-29: "the price should be by
// the hand"), so nothing here is read by the quote.
//
// Every reader asks `densityOf`, which takes a stored value for what it may be: a sealed drawing is
// never rewritten, so a bad one in it is read as רגיל for good. `cleanFlowerAreas` cleans what is
// WRITTEN. Pure: no React, no catalog lookup. Run: npm run check:flower-area-model
import { AREA_MIN_MM2 } from "@/lib/catalog/flower-cover";
import type { Product } from "@/lib/catalog/types";
import { carpetAreaMm2 } from "@/lib/studio/cover";
import type { DesignDocumentContent, FlowerArea, Placement } from "./types";

/** Whether a designer is offered an area mix at all. OFF until step 7 of the spec's §12, the studio's own
 *  tool: until something can draw an area, a mix would be a switch that leads nowhere. The model and the
 *  counts below do not ask it. The one place it is read is the catalog drawer's switch. */
export const FLOWER_AREAS_OPEN: boolean = false;

export type FlowerDensity = "light" | "regular" | "dense";

/** What a density does to the mix's stems per m². */
export const DENSITY_FACTOR: Record<FlowerDensity, number> = { light: 0.6, regular: 1, dense: 1.5 };

/** The one category whose rows fill an area: it alone carries a flower spec (CategoryDef.flowers). */
export const AREA_MIX_CATEGORY = "flower-arrangements";

/** Whether a row fills drawn areas: marked as an area mix, and not an arrangement put together stem by
 *  stem (its flowers are places, not an amount per m²). */
export function isAreaMix(product: Pick<Product, "category" | "appearance"> | undefined): boolean {
  const a = product?.appearance?.arrangement;
  return product?.category === AREA_MIX_CATEGORY && a?.area === true && !a.structure;
}

/** Whether a placement is a flower area of this row: marked as one, its row a mix, with an outline to
 *  fill. Anything else marked is drawn and counted as the plain item its row is. */
export const isFlowerArea = (p: Placement, product: Parameters<typeof isAreaMix>[0]): boolean => !!p.flowerArea && isAreaMix(product) && !areaTooSmall(p);

/** An area as it may have been stored, made safe: a known density or none (רגיל). Undefined = no area. */
export function cleanFlowerArea(v: unknown): FlowerArea | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const { density } = v as { density?: unknown };
  return density === "light" || density === "dense" ? { density } : {};
}

/** How dense a placement's flowers are: רגיל for anything that is no area, whose value is unknown, or
 *  whose row is no mix. */
export function densityOf(p: Pick<Placement, "flowerArea">, isMix: boolean): FlowerDensity {
  return isMix ? (cleanFlowerArea(p.flowerArea)?.density ?? "regular") : "regular";
}

/** Whether an outline is too small to be an area, or is no shape at all (its corners on one line). The
 *  pen and the AI's tools refuse one; the cleaning below lets go of the mark. */
export const areaTooSmall = (p: Placement): boolean => {
  const mm2 = carpetAreaMm2(p);
  return mm2 === null || !(mm2 >= AREA_MIN_MM2);
};

/** The drawing with every area in it clean, on its way to the database: a bad density let go of, and
 *  the mark with it where there is no area to fill (the item stays, a plain one). The SAME object when
 *  there was nothing to clean: an older drawing is written exactly as it was. */
export function cleanFlowerAreas<T extends Pick<DesignDocumentContent, "placements">>(content: T): T {
  if (!Array.isArray(content.placements)) return content;
  let changed = false;
  const placements = content.placements.map((p) => {
    if (!p || typeof p !== "object" || !("flowerArea" in p)) return p;
    const clean = areaTooSmall(p) ? undefined : cleanFlowerArea(p.flowerArea);
    if (clean && JSON.stringify(clean) === JSON.stringify(p.flowerArea)) return p;
    changed = true;
    const { flowerArea: _bad, ...rest } = p;
    void _bad;
    return clean ? { ...rest, flowerArea: clean } : rest;
  });
  return changed ? { ...content, placements } : content;
}

// ── stems ──

/** Whole stems of a flower: `amount` m² (density counted) × its stems per m², rounded UP. */
export const wholeStems = (amount: number, perM2: number): number => Math.ceil(amount * perM2 - 1e-6);

/** A mix's density-weighted m² with `spare` more m² than the `planned` ones: the spare is as dense as
 *  the plan is. The packing list and the order both ask here, so they name one number. */
export const stemAmountWithSpare = (planned: number, weighted: number, spare: number): number => (planned > 0 ? (weighted * (planned + spare)) / planned : spare);

// ── the row, on save ──

/** What a save makes of a row that says it is an area mix: priced per m², no table garden, never
 *  standing on a table nor in a vase. The mark is dropped where the row cannot be one. Any other row is
 *  the same object. The drawer and the server's writes (lib/catalog/product-write.ts) both run it. */
export function withAreaMix<P extends Pick<Product, "category" | "appearance" | "layer" | "priceUnit" | "categoryFields">>(p: P): P {
  const arrangement = p.appearance?.arrangement;
  if (!p.appearance || !arrangement || typeof arrangement !== "object" || !("area" in arrangement)) return p;
  const { area: _area, ...rest } = arrangement;
  void _area;
  if (!isAreaMix(p)) {
    const { arrangement: _old, ...look } = p.appearance;
    void _old;
    return { ...p, appearance: Object.keys(rest).length ? { ...look, arrangement: rest } : look };
  }
  const { bed: _bed, ...kept } = rest;
  void _bed;
  const { vessel: _vessel, ...categoryFields } = p.categoryFields ?? {};
  void _vessel;
  return { ...p, priceUnit: "m2", layer: p.layer === "table" ? "floor" : p.layer, categoryFields, appearance: { ...p.appearance, arrangement: { area: true, ...kept } } };
}
