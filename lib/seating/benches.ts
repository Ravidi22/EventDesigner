// Which placements are standalone banquettes, answered from a catalog in hand: the server's twin of
// lib/studio/catalog-resolver.ts `benchOf`, which reads the browser's primed catalog. The two must say
// the same, or a banquette would be a seating unit on the screen and not on the server.
//
// PURE.
import type { Product } from "@/lib/catalog/types";
import type { BenchLookup } from "@/lib/design-document/bench";
import { catalogBox, sizedFootprint } from "@/lib/studio/footprint";

export function benchLookupIn(products: readonly Product[]): BenchLookup {
  const rows = new Map<string, Product>();
  for (const p of products) {
    if (p.category !== "stage-benches") continue;
    rows.set(p.id, p);
    for (const v of p.variants) rows.set(v.id, p);
  }
  return (p) => {
    if (p.stage || p.perch || p.tableId) return null;
    const row = rows.get(p.variantId);
    return row ? { ...(p.sizeMm ?? catalogBox(row)), footprint: sizedFootprint(row, p.sizeMm) } : null;
  };
}
