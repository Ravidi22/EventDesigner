import type { Product } from "@/lib/catalog/types";
import { SUPPLIER_ITEMS } from "@/lib/marketing/supplier-items";
import { productOf } from "./data/suppliers/build";
import { SAMI } from "./data/suppliers/sami";

/** What a room is built from, and no more: no spec text, no tags, no stock. */
export function homeProducts(): Record<string, Product> {
  return Object.fromEntries(
    SUPPLIER_ITEMS.map(({ key, name }) => {
      const def = SAMI.products.find((p) => String(p.key) === key);
      if (!def) throw new Error(`no product ${key}`);
      const p = productOf(SAMI, def);
      const seen = { id: `home-${key}`, name, category: p.category, layer: p.layer, dimensions: p.dimensions, categoryFields: p.categoryFields, styleTags: [], variants: p.variants.slice(0, 1), appearance: p.appearance };
      return [key, JSON.parse(JSON.stringify(seen)) as Product];
    }),
  );
}
