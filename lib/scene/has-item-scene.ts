// WHICH PRODUCTS HAVE A 3D — a cheap yes/no for the catalog's cards (a "3D" chip only on a row that
// draws something in the one-item room, lib/scene/item-scene.ts). It reads the row and the category
// tables and nothing else: it must NEVER import the scene builder (build.ts, item-scene.ts, or anything
// that reaches them), so the catalog's first load does not carry it. The rule is held to what the
// builder really draws by has-item-scene.check.ts (npm run check:has-item-scene), which is the
// authority — change the rule there, not by guess.
//
// Pure. Run: npm run check:has-item-scene
import { CATEGORY_BY_ID, anchorOf } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";

/** Where the card is shown: the studio's own catalog (every row of it resolves) or the supplier
 *  marketplace (another business's rows — a vessel or an aisle's piece is a row the viewer lacks). */
export type ItemSceneWhere = "catalog" | "market";

/** Does the row's picture stand on other rows of the catalog — a composite's parts, the vessel an
 *  arrangement stands in, the piece an aisle is lined with? */
export function dependsOnRows(product: Product): boolean {
  if (product.composition) return true;
  if (product.category === "place-settings") return true; // its pieces are rows of their own
  const vessel = product.categoryFields?.vessel;
  if (vessel !== undefined && vessel !== "") return true;
  return product.category === "aisles";
}

/** A row with a size: a diameter, or both a width and a depth. */
function isSized(product: Product): boolean {
  const d = product.dimensions;
  return !!d && (!!d.diameterMm || (!!d.widthMm && !!d.depthMm));
}

/** Does this row draw something in its own 3D pane? */
export function hasItemScene(product: Product, where: ItemSceneWhere = "catalog"): boolean {
  if (product.composition) return false; // a composite's room is the arrangement's (compositionScene)
  if (anchorOf(product) === "wall") return false; // a rail: curtains, rods, sails, ceiling drapes, LED strips
  if (product.category === "tablecloths") return false; // a cloth needs a table to hang on
  // A set is one place on a square of cloth (EVE-147) — when it has pieces to lay.
  if (product.category === "place-settings" && !product.appearance?.setting?.pieces?.length) return false;
  if (!CATEGORY_BY_ID[product.category]) return false;
  if (!isSized(product)) return false;
  // An aisle is its lining: with no piece chosen there is nothing to stand up (aisle.ts).
  if (product.category === "aisles" && !product.categoryFields?.piece) return false;
  if (where === "market" && dependsOnRows(product)) return false;
  return true;
}
