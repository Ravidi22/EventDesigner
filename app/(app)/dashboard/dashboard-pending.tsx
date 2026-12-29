"use client";

import type { BusyHandle } from "@/lib/google/use-busy";
import { Button } from "@/components/button";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { SkeletonText } from "@/components/skeleton";
import { useIsVenue } from "@/components/org-kind-context";
import { usePhone } from "@/lib/ui/use-phone";
import { CalendarCard } from "./calendar-card";
import { PhoneHome } from "./phone-home";

// The dashboard before its rows have arrived — a studio's and a hall's alike (spec 2026-11-29 §6,
// DECIDE 13). The top row is its three tiles at their real frames and spans, the events tile a plain
// inset block (never the gradient — a violet block arriving empty reads as an event); the calendar is
// REAL: its frame, its month and arrows, שבוע/חודש, the weekday row and every date — dates are not
// data — with its summary line a bar and no event chips, since chips that are not events would read
// as events. loading.tsx renders it; both screens draw it while the read the page started is out.

/** The height the three tiles stand at, stretched across their row (measured on both businesses). */
const TILE_MIN = "min-h-[356px]";

function TileFrame({ title, className = "", withButton = false }: { title: string; className?: string; withButton?: boolean }) {
  return (
    <div className={`flex flex-col gap-3.5 rounded-lg card p-5 ${TILE_MIN} ${className}`} aria-hidden data-tile-skeleton>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-h2 text-ink">{title}</h3>
          <p className="mt-0.5 text-xs">
            <SkeletonText width="45%" />
          </p>
        </div>
        {withButton && <span className="h-8 w-8 shrink-0" />}
      </div>
      {["70%", "55%", "62%"].map((w, i) => (
        <p key={i} className="text-sm">
          <SkeletonText width={w} />
        </p>
      ))}
    </div>
  );
}

/** Today's events, today's meetings, the week ahead — in the row's own grid. */
export function DashboardTilesSkeleton() {
  return (
    <div className="mb-6 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
      <div className={`rounded-lg bg-inset motion-safe:animate-pulse ${TILE_MIN}`} aria-hidden data-tile-skeleton />
      <TileFrame title="פגישות היום" withButton />
      <TileFrame title="השבוע הקרוב" className="lg:col-span-2 xl:col-span-1" />
    </div>
  );
}

/** What a hall's calendar calls its events — the loaded screen's toggle and this one read the same word. */
export const VENUE_EVENTS_LABEL = "ערבים";

const noop = () => {};
const NO_BUSY: BusyHandle = { byDate: new Map(), ensureRange: noop };

/** Under the frame while the rows are out: a failed read's line (live), then the tiles' frames and the
 *  real calendar — INERT: a month paged or a layer turned here would be thrown away when the loaded
 *  calendar replaces it, so nothing in it can be pressed. The screens draw it under their own frame
 *  and notice; loading.tsx under DashboardPending's. */
export function DashboardPendingRegion({ onRetry }: { onRetry?: () => void }) {
  // The layer toggle is real here, so it says what the loaded one will.
  const venue = useIsVenue();
  const phone = usePhone();
  return (
    <>
      {onRetry && (
        <p role="alert" className="mb-6 flex items-center gap-3 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink">
          לא ניתן לטעון את לוח הבקרה
          <Button variant="outline" size="sm" className="ms-auto" onClick={onRetry}>
            נסו שוב
          </Button>
        </p>
      )}
      <div inert>
        {phone !== false && (
          <div className="not-print:md:hidden">
            <PhoneHome pending events={[]} appointments={[]} busy={NO_BUSY} onOpenEvent={noop} onOpenAppointment={noop} addItems={() => []} />
          </div>
        )}
        {phone !== true && (
          <div className="contents not-print:max-md:hidden">
            <DashboardTilesSkeleton />
            <CalendarCard pending eventsLabel={venue ? VENUE_EVENTS_LABEL : undefined} events={[]} appointments={[]} busy={NO_BUSY} onOpenEvent={noop} onOpenAppointment={noop} addItems={() => []} />
          </div>
        )}
      </div>
      {!onRetry && <span className="sr-only" role="status">טוען את לוח הבקרה…</span>}
    </>
  );
}

/** /dashboard's loading.tsx: the screens' frame over the pending region (the owner's reminder is not
 *  known yet — it joins when the page does). */
export function DashboardPending() {
  return (
    <div className={PAGE_GUTTER} aria-busy="true">
      <DashboardPendingRegion />
    </div>
  );
}
