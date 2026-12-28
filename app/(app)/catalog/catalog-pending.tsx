"use client";

import { PAGE_GUTTER } from "@/components/page-gutter";
import { usePref } from "@/components/use-pref";
import { VirtualGrid } from "@/components/virtual-grid";
import { CATALOG_SORT_IDS, shownSort } from "@/lib/catalog/order";
import { useRoleCan } from "@/components/studio-role-context";
import { Filters, EMPTY_FILTERS } from "./filters";
import { ProductCardSkeleton } from "./product-card";

// The catalog before its rows have arrived (spec 2026-11-29 §3.1): the catalog's REAL bar, fed no
// rows, over card skeletons in the grid the cards will fill. `loading.tsx` renders it the instant the
// link is clicked; the screen draws the same two parts while the read the page started is still out,
// so the swap from one to the other moves nothing. It reads nothing itself.

const PLACEHOLDERS = Array.from({ length: 24 }, (_, i) => i);
const noop = () => {};

/** Card skeletons in the catalog's own template — the region the cards will fill. */
export function CatalogSkeletonRegion({ layout }: { layout: "grid" | "list" }) {
  return (
    <VirtualGrid
      className="mt-6"
      items={PLACEHOLDERS}
      getKey={(i) => `skeleton-${i}`}
      layout={layout}
      minCellPx={190}
      gapPx={layout === "list" ? 8 : 16}
      estimateRowPx={layout === "list" ? 74 : 355}
      renderItem={() => <ProductCardSkeleton layout={layout} />}
    />
  );
}

/** The catalog's `loading.tsx`: inert, because it lives for one round trip and anything typed into it
 *  would be lost when the page's own copy takes over (spec DECIDE 1). */
export function CatalogPending() {
  const [view] = usePref("catalog.view", "grid", ["grid", "list"] as const);
  const [remembered] = usePref("catalog.sort", "newest", CATALOG_SORT_IDS);
  // As the page's own bar shows it (EVE-192): a price sort is newest to a role with no prices.
  const priced = useRoleCan("money");
  const sort = shownSort(remembered, priced);
  return (
    <div className={PAGE_GUTTER} inert aria-busy="true">
      <Filters
        value={EMPTY_FILTERS}
        onChange={noop}
        products={[]}
        resultCount={0}
        viewMode={view}
        onViewModeChange={noop}
        onAddProduct={noop}
        onAddComposite={noop}
        onImportCsv={noop}
        onExportCsv={noop}
        searchValue=""
        onSearchChange={noop}
        sort={sort}
        onSortChange={noop}
        priced={priced}
        pending
      />
      <CatalogSkeletonRegion layout={view} />
      <span className="sr-only">טוען את הקטלוג…</span>
    </div>
  );
}
