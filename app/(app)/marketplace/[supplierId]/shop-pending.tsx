"use client";

import { PAGE_GUTTER } from "@/components/page-gutter";
import { Skeleton, SkeletonText } from "@/components/skeleton";
import { VirtualGrid } from "@/components/virtual-grid";
import { MarketCardSkeleton } from "../market-card";
import { BackToSuppliers, ShopBar } from "./shop-bar";

// A supplier's shop before its rows have arrived (spec 2026-11-29 §5): the back link, the shop's
// header card as a skeleton, the shop's REAL bar fed no rows, and card skeletons in the grid the cards
// will fill. `loading.tsx` renders it the instant the shop is clicked; the shop draws the same parts,
// live, while the read the page started is still out. It reads nothing itself.

/** The header card's frame and its row, shared with the shop so the skeleton stands where it will. */
export const SHOP_HEADER_FRAME = "mb-6 overflow-hidden rounded-lg border border-border bg-surface";
export const SHOP_HEADER_ROW = "flex flex-wrap items-end gap-x-5 gap-y-3 px-5 pb-5";

/** The shop's grid: `repeat(auto-fill, minmax(220px, 1fr))`, gap 16, and a card's height before it is
 *  measured. */
export const SHOP_GRID = { minCellPx: 220, gapPx: 16, estimateRowPx: 352 } as const;

const PLACEHOLDERS = Array.from({ length: 24 }, (_, i) => i);
const noop = () => {};

/** The header before the shop is known: the cover, the avatar's circle, the name and its facts line.
 *  The contact buttons are not drawn — a supplier may have none (spec §3.3). */
export function ShopHeaderSkeleton() {
  return (
    <header className={SHOP_HEADER_FRAME} aria-hidden>
      <Skeleton className="h-36 rounded-none" />
      <div className={SHOP_HEADER_ROW}>
        <span className="-mt-10 h-24 w-24 shrink-0 rounded-full border-4 border-surface bg-inset shadow-lifted motion-safe:animate-pulse" />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl leading-tight">
            <SkeletonText width="40%" />
          </h2>
          <p className="mt-1 text-sm">
            <SkeletonText width="55%" />
          </p>
        </div>
      </div>
    </header>
  );
}

/** Card skeletons in the shop's own template — the region the cards will fill. */
export function ShopSkeletonRegion() {
  return <VirtualGrid items={PLACEHOLDERS} getKey={(i) => `skeleton-${i}`} {...SHOP_GRID} renderItem={() => <MarketCardSkeleton />} />;
}

/** The shop's `loading.tsx`: inert, because it lives for one round trip (spec DECIDE 1). */
export function ShopPending() {
  return (
    <div className={PAGE_GUTTER} inert aria-busy="true">
      <BackToSuppliers />
      <ShopHeaderSkeleton />
      <ShopBar category="" onCategory={noop} notMine={false} onNotMine={noop} sort="name" onSort={noop} />
      <ShopSkeletonRegion />
      <span className="sr-only">טוען את החנות…</span>
    </div>
  );
}
