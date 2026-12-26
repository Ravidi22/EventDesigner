// npm run check:price-strip — the self-check of ./price-strip.ts (EVE-182), kept beside it so it never
// ships in the browser bundle.
import type { Product } from "./types";
import { catalogForRole, withoutPrices } from "./price-strip";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

/** Every key anywhere in the value whose name says money — `priceUnit` excepted, which says what a
 *  price is per and carries no figure. */
function moneyKeys(value: unknown, at = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => moneyKeys(v, `${at}[${i}]`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) => [...(/price|cost/i.test(k) && k !== "priceUnit" ? [`${at}.${k}`] : []), ...moneyKeys(v, `${at}.${k}`)]);
}

const row: Product = {
  id: "row-1",
  name: "כיסא טיפאני",
  category: "chairs",
  layer: "floor",
  dimensions: { widthMm: 400, depthMm: 400, heightMm: 900 },
  categoryFields: {},
  styleTags: ["זהב"],
  unitPrice: 18,
  priceUnit: "unit",
  costPrice: 7,
  stockKind: "owned",
  stockQty: 240,
  supplierId: "5d9c0b1e-0f7a-4a7b-9b1e-6f1d2a3b4c5d",
  variants: [
    { id: "v-gold", name: "זהב", unitPrice: 20 },
    { id: "v-white", name: "לבן" },
  ],
};

const bare = withoutPrices(row);
assert(moneyKeys(row).length === 3, "the fixture carries the row's price and cost and a shade's price (the check is not vacuous)");
assert(moneyKeys(bare).length === 0, `no price or cost is left anywhere on the row (left: ${moneyKeys(bare).join(", ") || "none"})`);
assert(!("unitPrice" in bare) && !("costPrice" in bare) && bare.variants.every((v) => !("unitPrice" in v)), "…the keys are GONE, not set to undefined: nothing to serialise");
assert(bare.stockQty === 240 && bare.stockKind === "owned" && bare.supplierId === row.supplierId && bare.priceUnit === "unit", "the stock count, its kind, the supplier and what a price is per stay");
assert(bare.variants.length === 2 && bare.variants[0].name === "זהב" && bare.variants[1].id === "v-white", "every shade stays, named");
assert(row.unitPrice === 18 && row.variants[0].unitPrice === 20, "the row it was handed is not changed");

const list = [row, { ...row, id: "row-2", variants: [] }];
assert(catalogForRole(list, true) === list, "a role that sees the money gets the catalog as it is");
assert(catalogForRole(list, false).every((p) => moneyKeys(p).length === 0), "a role that does not gets every row priceless");
