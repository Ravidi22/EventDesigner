// A catalog row as a role WITHOUT the money is handed it (EVE-182, Ravid 2026-12-25: crew sees no
// price, anywhere). PURE, no I/O: the server actions that answer with rows (fetchProducts, and every
// write that answers with the fresh catalog through it) ask it once, by the caller's role, so no page
// and no POST hands a crew member the client's price or the studio's cost.
//
// What goes: `unitPrice` (what the client pays, the row's and each shade's) and `costPrice` (what the
// studio pays). What stays: `priceUnit` (what a price would be PER, no figure), the stock kind and
// count, the supplier's id, the order unit. A composite's or a set's price is derived from its parts'
// rows, so it is gone with them.
//
// Held by its self-check: npm run check:price-strip
import type { Product } from "./types";

/** The row with no price or cost on it, its shades' prices gone with it. */
export function withoutPrices(p: Product): Product {
  const { unitPrice: _price, costPrice: _cost, ...rest } = p;
  return { ...rest, variants: p.variants.map(({ unitPrice: _shade, ...v }) => v) };
}

/** The catalog as this role may be handed it: whole for a role that sees the money, priceless for one
 *  that does not (ROLE_CAPABILITIES[role].money). */
export function catalogForRole(list: Product[], seesMoney: boolean): Product[] {
  return seesMoney ? list : list.map(withoutPrices);
}
