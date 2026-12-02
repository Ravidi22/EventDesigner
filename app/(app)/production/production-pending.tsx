"use client";

import { PAGE_GUTTER } from "@/components/page-gutter";
import { SearchInput } from "@/components/search-input";
import { SkeletonText } from "@/components/skeleton";
import type { Runway } from "@/lib/production/runway";
import { LaneFilter, type FilterId } from "./lane-filter";
import { RunwayRowSkeleton } from "./runway-row";

// /production before its runway has arrived (spec 2026-11-29 §6): the screen's REAL bar — the lane
// labels, the search — with a bar where each count goes, over one month heading and row skeletons.
// `loading.tsx` renders it the instant the link is clicked; the screen draws the same parts while the
// read the page started is still out. It reads nothing itself.

/** The screen's bar: the lanes, the search, how many rows are shown. With no runway yet the counts
 *  are bars and no lane is pressed (LaneFilter). Shared by the screen and its pending view. */
export function ProductionBar({
  filter,
  onFilter,
  counts,
  needsAttention,
  query,
  onQuery,
  shown,
}: {
  filter: FilterId | null;
  onFilter: (next: FilterId) => void;
  counts?: Runway["counts"];
  needsAttention?: number;
  query: string;
  onQuery: (q: string) => void;
  /** How many rows the list shows; absent while pending. */
  shown?: number;
}) {
  return (
    <div className="mb-4 flex shrink-0 flex-wrap items-center gap-3">
      <LaneFilter value={filter} counts={counts} needsAttention={needsAttention} onChange={onFilter} />
      {/* The shared component as-is, same bordered white field as every other search box in the
          app. An earlier pass elsewhere gave a search a one-off borderless look and it was
          reverted; there is no reason for this screen to be the place that tries it again. */}
      <SearchInput
        className="min-w-56 flex-1"
        value={query}
        onChange={onQuery}
        placeholder="חיפוש לפי לקוח או אזור…"
        aria-label="חיפוש אירועים ברשימת ההפקה"
      />
      <span className="nums shrink-0 text-sm text-muted" aria-live="polite">
        {shown === undefined ? <SkeletonText width="4rem" /> : `${shown} אירועים`}
      </span>
    </div>
  );
}

/** One month heading and four row skeletons, in the list's own frame — the region the rows fill. */
export function ProductionSkeletonRegion() {
  return (
    <section aria-hidden>
      {/* The bar inside a span: in the heading's flex row a bare inline-block is a flex item with no
          line box, and the heading came out 8px short of the real one. */}
      <h2 className="flex items-baseline gap-2 py-2 text-caption font-bold">
        <span>
          <SkeletonText width="6rem" />
        </span>
      </h2>
      <ul className="flex flex-col gap-2.5 pb-4">
        {Array.from({ length: 4 }, (_, i) => (
          <RunwayRowSkeleton key={i} />
        ))}
      </ul>
    </section>
  );
}

const noop = () => {};

/** /production's `loading.tsx`: inert, because it lives for one round trip (spec DECIDE 1). */
export function ProductionPending() {
  return (
    <div className={`flex h-full flex-col ${PAGE_GUTTER}`} inert aria-busy="true">
      <ProductionBar filter={null} onFilter={noop} query="" onQuery={noop} />
      <div className="min-h-0 flex-1 overflow-hidden">
        <ProductionSkeletonRegion />
      </div>
      <span className="sr-only">טוען את ההפקה…</span>
    </div>
  );
}
