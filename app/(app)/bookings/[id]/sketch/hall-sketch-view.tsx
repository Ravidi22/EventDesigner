"use client";
// The designer's plain hall sketch, as the venue sees it (lib/event-links/hall-pass.ts): tables and
// their chairs, numbers and seat counts, stages and bars, on the venue's own plan. Read-only — the
// studio's own canvas (CanvasStage over PlanCanvas) with every edit handler a no-op and no plane
// active, the way the client portal hosts it for a viewer. The design pass never reaches this page.
import { useMemo, useState } from "react";
import { CanvasStage, type SelectionRef } from "@/app/(app)/studio/canvas-stage";
import { eventPlan } from "@/lib/events/plan";
import { primeCatalog } from "@/lib/catalog/storage";
import { seatLookups } from "@/lib/studio/catalog-resolver";
import { reserveLine, seatCount } from "@/lib/design-document/seat-count";
import { reserveLabels } from "@/lib/design-document/groups";
import { ALL_PLANES_VISIBLE } from "@/lib/studio/planes";
import { useSeated } from "@/components/seating/use-seated";
import type { HallSketch } from "@/lib/event-links/types";

const NOOP = () => {};
const NO_CLEARANCE = { subjects: [], issues: [] };
const NO_SELECTION: SelectionRef[] = [];

export function HallSketchView({ sketch, eventId }: { sketch: HallSketch; eventId: string }) {
  // Primed before the first child draws, in the initialiser, for the reason useCatalog gives.
  useState(() => {
    primeCatalog(sketch.products);
    return true;
  });
  const plan = useMemo(() => eventPlan({ venueId: sketch.venueId ?? undefined, zoneIds: sketch.zoneIds }, sketch.geometry), [sketch]);
  // With a guest list, each table says how many of ITS guests sit there (EVE-213), as in the studio.
  const people = useSeated(eventId, sketch.content, seatLookups.benchOf);
  const drawn = useMemo(() => (people ? people.drawn(sketch.content) : sketch.content), [people, sketch.content]);
  // Everyone who sits — at the tables, on the banquettes, on the sofas (lib/design-document/seat-count.ts);
  // the reserve tables and their places on a line of their own (EVE-175), out of both counts.
  const count = seatCount(sketch.content, seatLookups);
  const seats = count.total;
  const reserve = reserveLine(count);
  const tables = sketch.content.tables.length - reserveLabels(sketch.content).size;

  return (
    <div className="relative min-h-[70dvh] flex-1 overflow-hidden rounded-lg bg-surface shadow-card">
      <CanvasStage
        doc={drawn}
        plan={plan}
        selection={NO_SELECTION}
        layerVisible={ALL_PLANES_VISIBLE}
        spin="together"
        activeLayer={null}
        focusZoneId={null}
        onSelect={NOOP}
        onSelectMany={NOOP}
        onMoveTable={NOOP}
        onMovePlacement={NOOP}
        onMoveFeature={NOOP}
        onMoveMany={NOOP}
        onRotateMany={NOOP}
        onEndDrag={NOOP}
        onResizePlacement={NOOP}
        onSpanPlacement={NOOP}
        onDropProduct={NOOP}
        clearance={NO_CLEARANCE}
        showClearance={false}
        onToggleClearance={NOOP}
        onResizeTable={NOOP}
        drawArea={false}
        onArea={NOOP}
        onCancelArea={NOOP}
        areaPreview={null}
        onPickFront={NOOP}
        armed={null}
        onPlaceArmed={NOOP}
        onDisarm={NOOP}
        showTableNumbers
      />
      {/* Below `md` it sits under the canvas's zoom bar: side by side they do not fit a phone (EVE-221). */}
      <p className="nums pointer-events-none absolute start-3 top-16 md:top-3 rounded-md border border-border bg-surface px-3 py-1.5 text-xs text-ink-soft shadow-lifted">
        {tables} שולחנות · {seats} מקומות ישיבה
        {reserve && ` · ${reserve}`}
      </p>
    </div>
  );
}
