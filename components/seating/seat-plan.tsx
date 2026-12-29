"use client";
// The drawing the guests are seated on (EVE-213, spec §4.2): the designer's current hall sketch, read
// only, on the studio's own canvas, hosted as the linked hall hosts it (bookings/[id]/sketch). Over it,
// one press-and-drop area per unit, cut to the tables themselves.
import { useCallback, useMemo, useState } from "react";
import { CanvasStage, type SelectionRef } from "@/app/(app)/studio/canvas-stage";
import { FootprintShape, placementFootprint, tableFootprint } from "@/components/footprint-shape";
import { primeCatalog } from "@/lib/catalog/storage";
import { MIRROR_TRANSFORM } from "@/lib/design-document/mirror";
import { eventPlan } from "@/lib/events/plan";
import { withSeated, type SeatingUnit } from "@/lib/seating/units";
import type { SeatingPlan } from "@/lib/seating/view";
import { ALL_PLANES_VISIBLE } from "@/lib/studio/planes";

const NOOP = () => {};
const NO_CLEARANCE = { subjects: [], issues: [] };
const NO_SELECTION: SelectionRef[] = [];

export function SeatPlan({
  plan,
  units,
  seated,
  over,
  choosing,
  onUnit,
}: {
  plan: SeatingPlan;
  units: readonly SeatingUnit[];
  seated: ReadonlyMap<string, number>;
  /** The unit guests are being carried over. */
  over: string | null;
  /** A table is being chosen for guests already picked: every unit is marked as an answer. */
  choosing: boolean;
  onUnit: (unit: SeatingUnit) => void;
}) {
  // Primed before the canvas draws, and again when the designer's drawing was fetched anew.
  const [primed, setPrimed] = useState<SeatingPlan["products"] | null>(null);
  if (primed !== plan.products) {
    primeCatalog(plan.products);
    setPrimed(plan.products);
  }
  const room = useMemo(() => eventPlan({ venueId: plan.venueId ?? undefined, zoneIds: plan.zoneIds }, plan.geometry), [plan]);
  const doc = useMemo(() => withSeated(plan.content, seated, units), [plan.content, seated, units]);
  const spots = useMemo(() => {
    const tables = new Map(plan.content.tables.map((t) => [t.id, t]));
    const placements = new Map(plan.content.placements.map((p) => [p.id, p]));
    return units.map((unit) => {
      const bench = unit.placementId ? placements.get(unit.placementId) : undefined;
      const parts = bench
        ? [{ id: bench.id, at: bench.position, turn: bench.rotation, mirrored: bench.mirrored, footprint: placementFootprint(bench) }]
        : unit.tableIds.flatMap((id) => {
            const t = tables.get(id);
            return t ? [{ id, at: t.position, turn: t.rotation, mirrored: t.mirrored, footprint: tableFootprint(t) }] : [];
          });
      return { unit, parts };
    });
  }, [plan.content, units]);

  const overlay = useCallback(
    () => (
      <g>
        {spots.map(({ unit, parts }) => {
          const people = seated.get(unit.id) ?? 0;
          const hot = over === unit.id;
          return (
            <g
              key={unit.id}
              data-seat-unit={unit.id}
              role="button"
              tabIndex={0}
              aria-label={`${unit.label}, ${people} מתוך ${unit.seats} מקומות`}
              className="group cursor-pointer outline-none [pointer-events:all]"
              onClick={(e) => {
                e.stopPropagation();
                onUnit(unit);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                onUnit(unit);
              }}
            >
              {parts.map((p) => (
                <g key={p.id} transform={`translate(${p.at.x} ${p.at.y})${p.turn ? ` rotate(${p.turn})` : ""}${p.mirrored ? ` ${MIRROR_TRANSFORM}` : ""}`}>
                  <FootprintShape
                    footprint={p.footprint}
                    fill="var(--color-accent)"
                    fillOpacity={hot ? 0.24 : 0}
                    stroke={hot || choosing ? "var(--color-accent)" : "transparent"}
                    strokeWidth={hot ? 4 : 2}
                    strokeDasharray={hot || !choosing ? undefined : "6 5"}
                    vectorEffect="non-scaling-stroke"
                    className="transition-[fill-opacity] group-hover:[fill-opacity:0.12] group-focus-visible:[stroke:var(--color-accent)]"
                  />
                </g>
              ))}
            </g>
          );
        })}
      </g>
    ),
    [spots, seated, over, choosing, onUnit],
  );

  return (
    <CanvasStage
      doc={doc}
      plan={room}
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
      pressOverlay={overlay}
    />
  );
}
