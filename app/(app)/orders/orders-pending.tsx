"use client";

import { PAGE_GUTTER } from "@/components/page-gutter";
import { Skeleton, SkeletonText } from "@/components/skeleton";
import { fieldLabelClassName } from "@/components/control";

// A supplier's inbox before its orders have arrived (spec 2026-11-29 §6): the screen has no bar, so
// the whole of it is order skeletons in the row's own frame. `loading.tsx` renders it the instant the
// link is clicked; the screen draws the same rows while the read the page started is still out.

/** An order's card — shared with OrderRowSkeleton so the two cannot drift (spec §3.2). */
export const ORDER_ROW_FRAME = "rounded-md border border-border bg-surface px-4 py-3.5";

/** An order before the inbox has arrived, drawn as the one an inbox is FOR — still open: the date and
 *  window, the studio and its phone, the total and the status, two lines of what was ordered, and the
 *  answer bar. Every line sits in an element with the real line's typography, so it is as tall. */
export function OrderRowSkeleton() {
  return (
    <li className={ORDER_ROW_FRAME} aria-hidden data-row-skeleton>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="w-[96px] shrink-0">
          <div className="text-sm font-bold">
            <SkeletonText width="80%" />
          </div>
          {/* The window, "yyyy-mm-dd – yyyy-mm-dd", always wraps in this column: two lines. */}
          <div className="text-[11px]">
            <SkeletonText width="95%" />
          </div>
          <div className="text-[11px]">
            <SkeletonText width="55%" />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold">
            <SkeletonText width="30%" />
          </div>
          <div className="text-[13px]">
            <SkeletonText width="18%" />
          </div>
        </div>
        <span className="text-sm font-semibold">
          <SkeletonText width="3.5rem" />
        </span>
        <Skeleton className="h-[22px] w-12 rounded-pill" />
      </div>
      <div className="mt-3 text-sm">
        {["60%", "45%"].map((w, i) => (
          <div key={i} className="border-b border-border-soft py-1.5 last:border-0">
            <SkeletonText width={w} />
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="min-w-[240px] flex-1">
          <span className={fieldLabelClassName}>
            <SkeletonText width="5rem" />
          </span>
          <Skeleton className="h-10 w-full rounded-md" />
        </div>
        <Skeleton className="h-9 w-16 rounded-pill" />
        <Skeleton className="h-9 w-24 rounded-pill" />
      </div>
    </li>
  );
}

/** The region the orders fill. */
export function OrdersSkeletonRegion() {
  return (
    <ul className="flex flex-col gap-3" aria-hidden>
      {Array.from({ length: 3 }, (_, i) => (
        <OrderRowSkeleton key={i} />
      ))}
    </ul>
  );
}

/** /orders' `loading.tsx` (spec DECIDE 1). */
export function OrdersPending() {
  return (
    <div className={PAGE_GUTTER} inert aria-busy="true">
      <OrdersSkeletonRegion />
      <span className="sr-only">טוען את ההזמנות…</span>
    </div>
  );
}
