// npm run check:catalog-order — the self-check of ./order.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Product } from "./types";
import { CATALOG_SORTS, CATALOG_SORT_IDS, shownSort, sortProducts } from "./order";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const row = (name: string, extra: Partial<Product> = {}): Product => ({
  id: name,
  name,
  category: "chairs",
  layer: "floor",
  dimensions: { heightMm: 900 },
  categoryFields: {},
  styleTags: [],
  variants: [],
  ...extra,
});
const names = (list: Product[]) => list.map((p) => p.name).join(",");
const price = (p: Product) => p.unitPrice;

assert(CATALOG_SORTS.map((s) => s.label).join(" · ") === "חדש ביותר · עודכן לאחרונה · א–ת · מחיר ↑ · מחיר ↓", "the five sorts, in order, worded as the spec has them");
assert(CATALOG_SORT_IDS[0] === "newest", "newest is the first and the default");

// Made long ago, but edited after the fresh one was made.
const old = row("ישן", { createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-11-25T00:00:00.000Z" });
const fresh = row("חדש", { createdAt: "2026-11-20T00:00:00.000Z", updatedAt: "2026-11-20T00:00:00.000Z" });
assert(names(sortProducts([old, fresh], "newest", price)) === "חדש,ישן", "newest: the latest created first");

const draft = row("טיוטה");
assert(sortProducts([old, fresh, draft], "newest", price)[0].name === "טיוטה", "a row with no date yet (just saved here) is the newest");

const sameA = row("בר", { createdAt: "2026-05-05T00:00:00.000Z" });
const sameB = row("אגרטל", { createdAt: "2026-05-05T00:00:00.000Z" });
assert(names(sortProducts([sameA, sameB], "newest", price)) === "אגרטל,בר", "the standard library was installed in one instant: ties go by name");

assert(names(sortProducts([fresh, old], "updated", price)) === "ישן,חדש", "updated: the latest touched first");

assert(names(sortProducts([row("תוף"), row("אגרטל"), row("מפה")], "name", price)) === "אגרטל,מפה,תוף", "א–ת in Hebrew order");

const ten = row("עשר", { unitPrice: 10 });
const twenty = row("עשרים", { unitPrice: 20 });
const none = row("בלי מחיר");
assert(names(sortProducts([twenty, none, ten], "price-asc", price)) === "עשר,עשרים,בלי מחיר", "price ↑, an unpriced row last");
assert(names(sortProducts([ten, none, twenty], "price-desc", price)) === "עשרים,עשר,בלי מחיר", "price ↓, an unpriced row still last");

const composite = row("מורכב");
const byParts = (p: Product) => (p.name === "מורכב" ? 15 : p.unitPrice);
assert(names(sortProducts([twenty, composite, ten], "price-asc", byParts)) === "עשר,מורכב,עשרים", "a composite sorts by the price the card shows, its parts' sum");

const input = [twenty, ten];
sortProducts(input, "price-asc", price);
assert(input[0] === twenty, "the list handed in is not reordered");

// A device shared by a designer and crew (EVE-192): the remembered sort may be a price sort, which a
// role reading priceless rows is not offered. What it is SHOWN, and what the list is sorted by, is newest.
assert(shownSort("price-asc", false) === "newest" && shownSort("price-desc", false) === "newest", "a price sort without prices is shown as newest");
assert(CATALOG_SORT_IDS.filter((s) => !s.startsWith("price")).every((s) => shownSort(s, false) === s), "…and every other sort is kept as it is");
assert(CATALOG_SORT_IDS.every((s) => shownSort(s, true) === s), "with prices, every remembered sort is kept, the price sorts too");

console.log("check:catalog-order ok");
