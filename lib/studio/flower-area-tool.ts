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

/** A drawn shape as a new area, at רגיל and the mix's own height; under a ceiling, against it. */
export const newArea = (id: string, variantId: string, layer: AreaSurface, shape: AreaShape): Placement => ({ id, variantId, layer, quantity: 1, rotation: 0, scale: 1, flowerArea: {}, ...areaFields(shape) });
