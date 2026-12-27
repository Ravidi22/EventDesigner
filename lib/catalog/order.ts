import type { Product } from "./types";

// The catalog's order (spec 2026-11-29 §4.2). There was none: the read had no ORDER BY, so the cards
// came in whatever order Postgres returned them. Newest first by default — what a designer just
// added is what they are looking for — and four other sorts the bar offers, remembered per device.
//
// Pure, so the catalog page and the studio's rail sort the same way (the rail inside each department).

export type CatalogSort = "newest" | "updated" | "name" | "price-asc" | "price-desc";

export const CATALOG_SORTS: readonly { id: CatalogSort; label: string }[] = [
  { id: "newest", label: "חדש ביותר" },
  { id: "updated", label: "עודכן לאחרונה" },
  { id: "name", label: "א–ת" },
  { id: "price-asc", label: "מחיר ↑" },
  { id: "price-desc", label: "מחיר ↓" },
];

export const CATALOG_SORT_IDS: readonly CatalogSort[] = CATALOG_SORTS.map((s) => s.id);

/** The sort a screen SHOWS and sorts by, for the one this device remembers (EVE-192). A role that
 *  reads priceless rows (crew, EVE-182) is not offered the price sorts, but a device a designer also
 *  uses may remember one: shown and sorted as newest, the default, so the bar's Select and the list
 *  agree. The remembered choice is left as it is, for the designer's next visit. */
export function shownSort(sort: CatalogSort, priced: boolean): CatalogSort {
  return !priced && sort.startsWith("price") ? "newest" : sort;
}

const byName = (a: Product, b: Product) => a.name.localeCompare(b.name, "he");

/** Latest first; a row with no stamp yet (just saved on this screen, before the server's list came
 *  back) counts as the latest of all. */
const latestFirst = (a: string | undefined, b: string | undefined) => {
  if (a === b) return 0;
  if (a === undefined) return -1;
  if (b === undefined) return 1;
  return a < b ? 1 : -1;
};

/** A new list in `sort`'s order; ties go by name (the standard library was installed in one instant).
 *  `priceOf` is the price the CARD shows — a composite's is its parts' sum — and a row with none goes
 *  last whichever way the price runs. Price units (per item, per metre, per m²) are compared by the
 *  number alone, as the cards show them (DECIDE 8). */
export function sortProducts(list: readonly Product[], sort: CatalogSort, priceOf: (p: Product) => number | undefined): Product[] {
  const out = [...list];
  switch (sort) {
    case "newest":
      return out.sort((a, b) => latestFirst(a.createdAt, b.createdAt) || byName(a, b));
    case "updated":
      return out.sort((a, b) => latestFirst(a.updatedAt, b.updatedAt) || byName(a, b));
    case "name":
      return out.sort(byName);
    case "price-asc":
    case "price-desc": {
      const dir = sort === "price-asc" ? 1 : -1;
      return out.sort((a, b) => {
        const pa = priceOf(a);
        const pb = priceOf(b);
        if (pa === undefined || pb === undefined) return pa === pb ? byName(a, b) : pa === undefined ? 1 : -1;
        return (pa - pb) * dir || byName(a, b);
      });
    }
  }
}
