"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/button";
import { IconButton } from "@/components/icon-button";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { PageTabs } from "@/components/page-tabs";
import { Skeleton, SkeletonText } from "@/components/skeleton";

// /menus before its dishes and packages have arrived (spec 2026-11-29 §6): the screen's REAL bar —
// the tabs and the new-dish button — with a bar where each count goes, over course headings and dish
// card skeletons (or package card skeletons, on that tab). `loading.tsx` renders it the instant the
// link is clicked; the screen draws the same parts while the read the page started is still out.

export type MenusTab = "dishes" | "packages";

/** The cards' frames — shared with the skeletons below so the two cannot drift (spec §3.2). */
export const DISH_CARD_FRAME = "relative flex flex-col rounded-lg border border-border bg-surface p-2";
export const PACKAGE_CARD_FRAME = "relative flex flex-col rounded-lg border border-border bg-surface p-4";

/** The screen's bar: the two tabs, "הצג ארכיון (n)" when there is an archive, the new-item button.
 *  With no menu yet the counts are bars and the archive toggle is not drawn (it may not exist, §3.3).
 *  Shared by the screen and its pending view. */
export function MenusBar({
  tab,
  onTab,
  counts,
  archive,
  onNew,
}: {
  tab: MenusTab;
  onTab: (tab: MenusTab) => void;
  /** Absent while pending. */
  counts?: Record<MenusTab, number>;
  archive?: { count: number; showing: boolean; onToggle: () => void };
  onNew: () => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <PageTabs
        label="תפריטים"
        value={tab}
        options={[
          { id: "dishes", label: "מנות", count: counts?.dishes },
          { id: "packages", label: "חבילות", count: counts?.packages },
        ]}
        onChange={onTab}
        pendingCounts={!counts}
      />
      {archive && archive.count > 0 && (
        <button type="button" onClick={archive.onToggle} className="text-sm font-medium text-accent transition-colors hover:text-accent-hover">
          {archive.showing ? "הסתר ארכיון" : `הצג ארכיון (${archive.count})`}
        </button>
      )}
      <Button size="sm" className="ms-auto" onClick={onNew}>
        <Plus className="h-4 w-4" strokeWidth={2.5} />
        {tab === "dishes" ? "מנה חדשה" : "חבילה חדשה"}
      </Button>
    </div>
  );
}

/** The room the "…" takes: the same IconButton the Menu draws, never seen and never focused. */
function MenuRoom() {
  return (
    <div className="invisible -me-1 shrink-0">
      <IconButton label="" tabIndex={-1}>
        <span className="block h-4 w-4" />
      </IconButton>
    </div>
  );
}

/** A dish before the menu has arrived: the photo, the name beside the "…", one line of description —
 *  the common card, without tags (spec DECIDE 2). */
export function DishCardSkeleton() {
  return (
    <div className={DISH_CARD_FRAME} aria-hidden data-card-skeleton>
      <Skeleton className="mb-2 aspect-[4/3] w-full rounded-md" />
      <div className="flex items-start justify-between gap-1 px-1">
        <h3 className="min-w-0 flex-1 font-display text-base leading-tight">
          <SkeletonText width="60%" />
        </h3>
        <MenuRoom />
      </div>
      <p className="mt-1 px-1 text-sm">
        <SkeletonText width="75%" />
      </p>
    </div>
  );
}

/** A package before the menu has arrived: its name and description beside the "…", the courses' room,
 *  the price footer. */
export function PackageCardSkeleton() {
  return (
    <div className={PACKAGE_CARD_FRAME} aria-hidden data-card-skeleton>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base leading-tight">
            <SkeletonText width="35%" />
          </h3>
          <p className="mt-0.5 text-sm">
            <SkeletonText width="55%" />
          </p>
        </div>
        <MenuRoom />
      </div>
      <div className="mt-3" />
      <div className="-mx-4 mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-border px-4 pt-3">
        <span className="text-lg font-bold">
          <SkeletonText width="4rem" />
        </span>
        <span className="text-xs">
          <SkeletonText width="2.5rem" />
        </span>
      </div>
    </div>
  );
}

const DISH_TEMPLATE = { gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" };

/** The region the menu fills: two courses of dish cards, or the packages' two columns. */
export function MenusSkeletonRegion({ tab }: { tab: MenusTab }) {
  if (tab === "packages") {
    return (
      <div className="grid gap-4 lg:grid-cols-2" aria-hidden>
        <PackageCardSkeleton />
        <PackageCardSkeleton />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      {[0, 1].map((course) => (
        <section key={course}>
          <div className="mb-2 flex items-baseline gap-2">
            <h2 className="text-caption font-bold">
              <SkeletonText width="5rem" />
            </h2>
          </div>
          <div className="grid gap-4" style={DISH_TEMPLATE}>
            {Array.from({ length: 4 }, (_, i) => (
              <DishCardSkeleton key={i} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const noop = () => {};

/** /menus' `loading.tsx`: inert, because it lives for one round trip (spec DECIDE 1). */
export function MenusPending() {
  return (
    <div className={PAGE_GUTTER} inert aria-busy="true">
      <MenusBar tab="dishes" onTab={noop} onNew={noop} />
      <MenusSkeletonRegion tab="dishes" />
      <span className="sr-only">טוען את התפריט…</span>
    </div>
  );
}
