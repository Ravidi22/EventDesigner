// Whether a catalog row is an AREA MIX (EVE-211): a flowers row whose stems and price are per m² of a
// drawn flower area (lib/design-document/flower-area.ts, which re-exports both). A file of its own so
// the catalog's own modules (./aisle.ts) can ask it without the drawing's geometry behind it.
import type { Product } from "./types";

/** The one category whose rows fill an area: it alone carries a flower spec (CategoryDef.flowers). */
export const AREA_MIX_CATEGORY = "flower-arrangements";

/** Whether a row fills drawn areas: marked as an area mix, and not an arrangement put together stem by
 *  stem (its flowers are places, not an amount per m²). */
export function isAreaMix(product: Pick<Product, "category" | "appearance"> | undefined): boolean {
  const a = product?.appearance?.arrangement;
  return product?.category === AREA_MIX_CATEGORY && a?.area === true && !a.structure;
}

/** Whether a save turns the stored row into an area mix, or out of one: by its mark or by its category.
 *  Refused for a row in use (./product-write.ts), whose placements would turn from pieces into m². */
export const switchesMix = (stored: { category: string; appearance?: Product["appearance"] | null }, next: { category: string; appearance?: Product["appearance"] | null }): boolean => {
  const mix = (r: typeof stored) => isAreaMix({ category: r.category, appearance: r.appearance ?? undefined });
  return mix(stored) !== mix(next);
};
