"use client";

import type { ReactNode } from "react";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { Skeleton, SkeletonText } from "@/components/skeleton";

// /gallery before its presentations have arrived (spec 2026-11-29 §6): the title is real at once; the
// new-presentation button waits for the data — a first run hides it behind the empty state's own
// action (§3.3) — and the cards are skeletons in the grid they fill. `loading.tsx` renders it the
// instant the link is clicked; the screen draws the same parts while the read is still out.

/** A presentation card's frame — shared with PresentationCardSkeleton so the two cannot drift. */
export const PRESENTATION_CARD_FRAME = "flex flex-col overflow-hidden rounded-xl border border-border bg-surface";

export const PRESENTATION_GRID = { gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" };

/** The screen's title row. It keeps the button's height whether or not the button is there, so the
 *  grid does not drop when it arrives with the data. */
export function GalleryTitle({ action }: { action?: ReactNode }) {
  return (
    <div className="mb-7 flex min-h-11 flex-wrap items-center justify-between gap-4">
      <h1 className="font-display text-h2 text-ink">מצגות</h1>
      {action}
    </div>
  );
}

/** A presentation before the list has arrived: the slide-shaped cover, the name and the slide count. */
export function PresentationCardSkeleton() {
  return (
    <div className={PRESENTATION_CARD_FRAME} aria-hidden data-card-skeleton>
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="min-w-0 p-3">
        <h3 className="text-sm font-semibold">
          <SkeletonText width="55%" />
        </h3>
        <p className="mt-0.5 text-xs">
          <SkeletonText width="35%" />
        </p>
      </div>
    </div>
  );
}

/** The region the presentations fill. */
export function GallerySkeletonRegion() {
  return (
    <div className="grid gap-5" style={PRESENTATION_GRID} aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <PresentationCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** /gallery's `loading.tsx`: inert, because it lives for one round trip (spec DECIDE 1). */
export function GalleryPending() {
  return (
    <div className={PAGE_GUTTER} inert aria-busy="true">
      <GalleryTitle />
      <GallerySkeletonRegion />
      <span className="sr-only">טוען את המצגות…</span>
    </div>
  );
}
