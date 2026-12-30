// What the studio's flower area tool (EVE-211 step 7) is set to, and what a drawn shape becomes. Pure, over
// the catalog it is handed. Run: npm run check:flower-area-shape
import type { Product } from "@/lib/catalog/types";
import { isAreaMix } from "@/lib/catalog/area-mix";
import type { Placement } from "@/lib/design-document/types";
import { defaultVariantId } from "./catalog-resolver";
import { areaFields, type AreaShape } from "./flower-area-shape";

/** Where an area is drawn: a garden on the floor, or flowers under the ceiling. */
export type AreaSurface = "floor" | "ceiling";

/** The mix a new area is filled with: the one it was started with, else the last one used on this drawing,
 *  else the first in the catalog. Null when the studio has none. */
export function mixForNewArea(catalog: readonly Product[], placements: readonly Pick<Placement, "variantId" | "flowerArea">[], chosenId?: string): { product: Product; variantId: string } | null {
  const mixes = catalog.filter((p) => !p.archived && isAreaMix(p));
  const chosen = mixes.find((p) => p.id === chosenId);
  if (chosen) return { product: chosen, variantId: defaultVariantId(chosen) };
  for (const { variantId } of placements.filter((p) => p.flowerArea).reverse()) {
    const product = mixes.find((p) => p.id === variantId || p.variants.some((v) => v.id === variantId && !v.archived));
    if (product) return { product, variantId };
  }
  return mixes[0] ? { product: mixes[0], variantId: defaultVariantId(mixes[0]) } : null;
}

/** Why the tool is not taken up, in words, or null. `open` is FLOWER_AREAS_OPEN: off, the areas and mixes there
 *  are stay as they are, and no new area is drawn, from a mix's own row neither. Crew draws with the studio's
 *  mixes and makes none, so with none in the catalog it is said before a shape is drawn for nothing. */
export const areaToolRefusal = (open: boolean, canCatalog: boolean, mix: object | null): string | null =>
  !open ? "ציור של אזורי פרחים חדשים לא זמין כרגע" : !canCatalog && !mix ? "אין בקטלוג מיקס לאזור פרחים - בעלי העסק או המעצבים יכולים להוסיף אותו" : null;

/** What the pen's closing does: the shape filled with the mix at once as area `id`, or, with no mix in the
 *  catalog, kept waiting for one to be made. */
export function closedShape(id: string, surface: AreaSurface, shape: AreaShape, mix: { variantId: string } | null): { area: Placement } | { waiting: { surface: AreaSurface; shape: AreaShape } } {
  return mix ? { area: newArea(id, mix.variantId, surface, shape) } : { waiting: { surface, shape } };
}

/** What a row just saved does for a shape that waits: fills it when it is a mix, and leaves it waiting
 *  (null) when it was saved as anything else. */
export const fillWaiting = (id: string, waiting: { surface: AreaSurface; shape: AreaShape }, row: Product): Placement | null =>
  isAreaMix(row) ? newArea(id, defaultVariantId(row), waiting.surface, waiting.shape) : null;

/** A drawn shape as a new area, at רגיל and the mix's own height; under a ceiling, against it. */
export const newArea = (id: string, variantId: string, layer: AreaSurface, shape: AreaShape): Placement => ({ id, variantId, layer, quantity: 1, rotation: 0, scale: 1, flowerArea: {}, ...areaFields(shape) });
