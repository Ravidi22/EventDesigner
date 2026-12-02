"use client";

import { ControlBar, FilterChip } from "@/components/control-bar";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { SearchInput } from "@/components/search-input";
import { Select } from "@/components/select";
import { SkeletonText } from "@/components/skeleton";
import { SuppliersRail } from "../suppliers/suppliers-rail";
import { ShopCardSkeleton } from "./shop-card";

// The marketplace's first page before its shops have arrived (spec 2026-11-29 §6): the bar with its
// rail and search drawn (the "Marketplace" board's `data-control-bar`), "הכול" real, the count a bar,
// and the shops as card skeletons in the grid they fill. `loading.tsx` renders it the instant the
// link is clicked; the screen draws the same region while the read is still out.

export const SHOP_GRID = { gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" };

/** The region the shops fill. */
export function MarketplaceSkeletonRegion() {
  return (
    <div className="grid gap-5" style={SHOP_GRID} aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <ShopCardSkeleton key={i} />
      ))}
    </div>
  );
}

const noop = () => {};

/** /marketplace's `loading.tsx`: inert, because it lives for one round trip (spec DECIDE 1). */
export function MarketplacePending() {
  return (
    <div className={PAGE_GUTTER} inert aria-busy="true">
      <ControlBar
        start={
          <>
            <SuppliersRail tab="discover" />
            <SearchInput value="" onChange={noop} placeholder="חיפוש ספק, מוצר או אזור…" aria-label="חיפוש ספק, מוצר או אזור" className="min-w-48 max-w-80 flex-[1_1_224px]" />
            <Select value="" onChange={noop} aria-label="אזור" options={[{ value: "", label: "כל האזורים" }]} className="w-40 shrink-0" disabled />
          </>
        }
        chips={
          <FilterChip active onClick={noop}>
            הכול
          </FilterChip>
        }
        info={
          <span className="text-sm">
            <SkeletonText width="4rem" />
          </span>
        }
      />
      <MarketplaceSkeletonRegion />
      <span className="sr-only">טוען את הספקים…</span>
    </div>
  );
}
