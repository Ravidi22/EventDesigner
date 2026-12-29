"use client";

import { PendingSurface } from "@/components/event-surface";
import { CanvasPendingCard, PendingEndPanel } from "@/components/canvas-pending";
import { Skeleton } from "@/components/skeleton";
import { CatalogRailPending, studioSheets } from "./catalog-rail";

// /studio before its page has arrived (spec 2026-11-29 §6): the event surface's bar and card, the
// catalog rail with its head real and its rows as bars, the canvas a quiet plane with only its strip
// (history, zoom, ruler — the top-end corner, PlanCanvas) as one bar at its place, and the end
// panel as the studio's own, open or put away as this device left it. Nothing here reads. The strip's
// bar is its measured box on /studio (394 × 42 at 1440 — history, zoom, ruler, tape, figures, 3D).
export function StudioPending() {
  return (
    <PendingSurface active="studio">
      <CanvasPendingCard label="טוען את הסטודיו…" sheets={studioSheets(false)} rail={<CatalogRailPending />} endPanel={<PendingEndPanel screen="studio" title="הסקיצה" />}>
        <Skeleton className="absolute end-4 top-4 h-[42px] w-[394px] rounded-md" />
      </CanvasPendingCard>
    </PendingSurface>
  );
}
