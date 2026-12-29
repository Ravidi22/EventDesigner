"use client";

import { CanvasPendingCard, PendingEndPanel } from "@/components/canvas-pending";
import { CANVAS_PAGE } from "@/components/page-gutter";
import { Skeleton } from "@/components/skeleton";
import { HallsRailPending, hallsSheets } from "./halls-rail";

// /halls before its plan has been read (spec 2026-11-29 §6): the screen's own flush `CANVAS_PAGE` card with its
// three columns — the rail (./halls-rail.tsx HallsRailPending), the canvas a quiet plane with only
// its strip (history, zoom, ruler — PlanCanvas's top-end corner; 232 × 38 measured at 1440) as one
// bar at its place, and the
// end panel as the halls screen's own, open or put away as this device left it. The screen draws
// the same columns inside its card until its first plan arrives.

/** The halls screen's card — the screen and this pending view share it. */
export const HALLS_CARD = "phone-canvas relative flex min-h-96 flex-1 overflow-hidden rounded-lg bg-surface shadow-card lg:min-h-0";

export function HallsPendingColumns() {
  return (
    <CanvasPendingCard label="טוען את תוכנית המתחם…" sheets={hallsSheets(true, false)} rail={<HallsRailPending />} endPanel={<PendingEndPanel screen="halls" />}>
      <Skeleton className="absolute end-4 top-4 h-[38px] w-[232px] rounded-md" />
    </CanvasPendingCard>
  );
}

export function HallsPending() {
  return (
    <div className={CANVAS_PAGE}>
      <section className={HALLS_CARD}>
        <HallsPendingColumns />
      </section>
    </div>
  );
}
