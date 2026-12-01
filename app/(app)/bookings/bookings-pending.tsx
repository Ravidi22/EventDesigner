"use client";

import { IconButton } from "@/components/icon-button";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { PageTabs } from "@/components/page-tabs";
import { SearchInput } from "@/components/search-input";
import { Skeleton, SkeletonText } from "@/components/skeleton";

// /bookings before its evenings have arrived (spec 2026-11-29 §6): the screen's REAL bar — the tab
// labels, the search — with a bar where each count goes, over one month heading and row skeletons
// in the row's own frame. `loading.tsx` renders it the instant the link is clicked; the screen draws
// the same parts while the read the page started is still out. It reads nothing itself.

export type BookingsFilter = "open" | "booked" | "held" | "lost" | "all";

export const BOOKINGS_FILTERS: { id: BookingsFilter; label: string }[] = [
  { id: "all", label: "הכל" },
  { id: "open", label: "פניות ואופציות" },
  { id: "booked", label: "הוזמנו" },
  { id: "held", label: "התקיימו" },
  { id: "lost", label: "לא נסגרו" },
];

/** An evening's card — shared with BookingRowSkeleton so the two cannot drift (spec §3.2). */
export const BOOKING_ROW_FRAME = "rounded-md border border-border bg-surface px-4 py-3.5";

/** The screen's bar: the tabs, the search, how many evenings are shown. With no evenings yet each
 *  tab's count is a bar. Shared by the screen and its pending view. */
export function BookingsBar({
  filter,
  onFilter,
  counts,
  query,
  onQuery,
  shown,
}: {
  filter: BookingsFilter;
  onFilter: (next: BookingsFilter) => void;
  /** Absent while pending. */
  counts?: Record<BookingsFilter, number>;
  query: string;
  onQuery: (q: string) => void;
  shown?: number;
}) {
  return (
    <div className="mb-4 flex shrink-0 flex-wrap items-center gap-3">
      <PageTabs
        label="מה מוצג ברשימה"
        value={filter}
        options={BOOKINGS_FILTERS.map((f) => ({ ...f, count: counts?.[f.id] }))}
        onChange={onFilter}
        pendingCounts={!counts}
      />
      <SearchInput className="min-w-56 flex-1" value={query} onChange={onQuery} placeholder="חיפוש לפי לקוח או אולם…" aria-label="חיפוש אירועים" />
      <span className="nums shrink-0 text-sm text-muted" aria-live="polite">
        {shown === undefined ? <SkeletonText width="4rem" /> : `${shown} אירועים`}
      </span>
    </div>
  );
}

/** An evening before the list has arrived: the date and how far off it is, the divider, the name and
 *  its facts line, the status chip's room, the "…" room. Every line sits in an element with the real
 *  line's typography, so it is as tall. */
export function BookingRowSkeleton() {
  return (
    <li aria-hidden data-row-skeleton>
      <div className={BOOKING_ROW_FRAME}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="w-[104px] shrink-0">
            <div className="text-sm leading-tight font-bold">
              <SkeletonText width="70%" />
            </div>
            <div className="mt-0.5 text-[11px] leading-tight">
              <SkeletonText width="60%" />
            </div>
          </div>
          <span className="h-9 w-px shrink-0 bg-border-soft" />
          <div className="min-w-[180px] flex-1">
            <div className="text-sm">
              <SkeletonText width="30%" />
            </div>
            <div className="mt-0.5 text-[13px]">
              <SkeletonText width="45%" />
            </div>
          </div>
          <Skeleton className="h-[27px] w-[72px] shrink-0 rounded-pill" />
          <div className="invisible -me-1 shrink-0">
            <IconButton label="" tabIndex={-1}>
              <span className="block h-4 w-4" />
            </IconButton>
          </div>
        </div>
      </div>
    </li>
  );
}

/** One month heading and four row skeletons — the region the evenings fill. */
export function BookingsSkeletonRegion() {
  return (
    <section aria-hidden>
      <h2 className="flex items-baseline gap-2 py-2 text-caption font-bold">
        <span>
          <SkeletonText width="6rem" />
        </span>
      </h2>
      <ul className="flex flex-col gap-2.5 pb-4">
        {Array.from({ length: 4 }, (_, i) => (
          <BookingRowSkeleton key={i} />
        ))}
      </ul>
    </section>
  );
}

const noop = () => {};

/** /bookings' `loading.tsx`: inert, because it lives for one round trip (spec DECIDE 1). */
export function BookingsPending() {
  return (
    <div className={`flex h-full flex-col ${PAGE_GUTTER}`} inert aria-busy="true">
      <BookingsBar filter="all" onFilter={noop} query="" onQuery={noop} />
      <div className="min-h-0 flex-1 overflow-hidden">
        <BookingsSkeletonRegion />
      </div>
      <span className="sr-only">טוען את האירועים…</span>
    </div>
  );
}
