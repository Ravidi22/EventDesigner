"use client";

import type { CategoryDef } from "@/lib/catalog/categories";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { SkeletonText } from "@/components/skeleton";
import { TagToggle } from "@/components/tag-toggle";
import { ControlBar } from "@/components/control-bar";
import { SearchInput } from "@/components/search-input";
import { SuppliersRail } from "../suppliers/suppliers-rail";
import { ShopCardSkeleton } from "./shop-card";

// The marketplace's first page before its shops have arrived (spec 2026-11-29 §6): "כל הספקים" is
// real at once, the other chips join when the data says which categories are on offer (§3.3), the
// count is a bar, and the shops are card skeletons in the grid they fill. `loading.tsx` renders it the
// instant the link is clicked; the screen draws the same parts while the read is still out.

export const SHOP_GRID = { gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" };

/** The chip row: every supplier, the categories on offer, how many shops are shown. */
export function MarketplaceChips({
  category,
  onCategory,
  categories = [],
  shown,
}: {
  category: string;
  onCategory: (id: string) => void;
  /** The categories some shop sells in, the most widely supplied first; none while pending. */
  categories?: readonly CategoryDef[];
  /** How many shops are shown; absent while pending. */
  shown?: number;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <TagToggle active={!category} onClick={() => onCategory("")}>
        כל הספקים
      </TagToggle>
      {categories.map((c) => (
        <TagToggle key={c.id} active={category === c.id} onClick={() => onCategory(category === c.id ? "" : c.id)}>
          {c.label}
        </TagToggle>
      ))}
      <span className="nums ms-auto text-sm text-muted" aria-live="polite">
        {shown === undefined ? <SkeletonText width="4rem" /> : `${shown} ספקים`}
      </span>
    </div>
  );
}

/** גילוי ספקים is /suppliers' third tab (2026-12-03, the "Suppliers" board): the page wears its
 *  rail, and its search in the bar. */
export function MarketplaceBar({ search, onSearch }: { search: string; onSearch: (v: string) => void }) {
  return (
    <ControlBar
      start={
        <>
          <SuppliersRail tab="discover" />
          <SearchInput value={search} onChange={onSearch} placeholder="חיפוש ספק, מוצר או אזור…" aria-label="חיפוש ספק, מוצר או אזור" className="min-w-48 max-w-80 flex-[1_1_224px]" />
        </>
      }
    />
  );
}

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
      <MarketplaceBar search="" onSearch={noop} />
      <MarketplaceChips category="" onCategory={noop} />
      <MarketplaceSkeletonRegion />
      <span className="sr-only">טוען את הספקים…</span>
    </div>
  );
}
