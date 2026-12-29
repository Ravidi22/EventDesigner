// A copy of a catalog row: the ONE way both "שכפול" buttons build it (EVE-196). The catalog's card
// menu saves it at once; the studio's rail opens it in the drawer as a NEW row, whose id the drawer
// mints at the save (`id` ""). They used to build it apart, and the studio's kept the original's
// stock count, visibility and marketplace source: a row counted 40 made a copy counted 40, so
// procurement counted 80 on the shelf.
//
// Held by its self-check: npm run check:product-copy (which also holds both screens to it).
import type { Product } from "./types";
import { remapShadeKeys } from "./finish";

/** `p` as a NEW row of this business's own, under `id` ("" for one the drawer mints at its save):
 *
 *  - fresh ids for the row and every shade (`newId`), so a copy never aliases the original's
 *    variants: isPlacedAnywhere (./actions.ts) would treat it as already placed because the
 *    original is;
 *  - every shade-keyed map of its appearance re-keyed to the new shade ids (DECIDE 29,
 *    ./finish.ts remapShadeKeys), else the copy's black chair lost its black cushion. A map keyed
 *    by the row's own id (a variantless row's shade) follows `id`; with no id yet it has nothing to
 *    follow and goes. The drawer never writes one (it keys shade finishes by shade), so only a row
 *    written elsewhere carries one;
 *  - private until published (QA PR-14: a supplier's copy used to go public at once), not a
 *    marketplace copy (no source to offer a price from), and NOT counted on the shelf (the count
 *    was the original's);
 *  - neither the built-in nor the default chair, and without dates: all four are derived on read
 *    for the original (./types.ts) and describe IT, so a copy must not carry them (the server
 *    ignores them on a write and derives the copy's own when the list comes back).
 *
 *  Its price, cost, supplier and stock KIND are kept: the copy is bought and owned the same way.
 *  The original is never touched. */
export function productCopy(p: Product, id: string, newId: () => string): Product {
  const variants = p.variants.map((v) => ({ ...v, id: newId() }));
  const shadeIds: Record<string, string> = id ? { [p.id]: id } : {};
  p.variants.forEach((v, i) => (shadeIds[v.id] = variants[i].id));
  const {
    stockQty: _stock,
    visibility: _visibility,
    sourceProductId: _source,
    sourceOrgId: _sourceOrg,
    builtIn: _builtIn,
    defaultChair: _defaultChair,
    createdAt: _created,
    updatedAt: _updated,
    ...kept
  } = p;
  void [_stock, _visibility, _source, _sourceOrg, _builtIn, _defaultChair, _created, _updated];
  return {
    ...kept,
    id,
    name: `${p.name} (עותק)`,
    variants,
    appearance: p.appearance && remapShadeKeys(p.appearance, shadeIds),
  };
}
