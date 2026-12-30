"use client";
// The drawing the guests are seated on (EVE-213, spec §4.2): the designer's current hall sketch, read
// only, on the studio's own canvas, hosted as the linked hall hosts it (bookings/[id]/sketch). Over it,
// one press-and-drop area per unit, cut to the tables themselves.
//
// BY KEYBOARD it is ONE Tab stop, as the studio's דפוס map is (EVE-166, lib/studio/pattern-map-keys.ts):
// the arrows walk the tables in reading order, and Enter or Space presses the one in focus.
import { memo, useCallback, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { CanvasStage, type SelectionRef } from "@/app/(app)/studio/canvas-stage";
import { blockLabelRoom, FootprintShape, placementFootprint, tableBlock, tableFootprint, tableLabelPoint } from "@/components/footprint-shape";
import type { CanvasLayerContext } from "@/components/plan-canvas";
import { primeCatalogToo } from "@/lib/catalog/storage";
import { MIRROR_TRANSFORM } from "@/lib/design-document/mirror";
import { eventPlan } from "@/lib/events/plan";
import { withSeated, type SeatingUnit } from "@/lib/seating/units";
import type { SeatingPlan } from "@/lib/seating/view";
import { footprintBounds, type Footprint } from "@/lib/studio/footprint";
import { mapKeyMove, mapRows } from "@/lib/studio/pattern-map-keys";
import { ALL_PLANES_VISIBLE } from "@/lib/studio/planes";
import { useIsOver, type OverUnit } from "./use-seat-drag";

const NOOP = () => {};
const NO_CLEARANCE = { subjects: [], issues: [] };
const NO_SELECTION: SelectionRef[] = [];

interface Part {
  id: string;
  at: { x: number; y: number };
  turn: number;
  mirrored?: boolean;
  footprint: Footprint;
}

export const SeatPlan = memo(function SeatPlan({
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
  /** The unit guests are being carried over: read by the units alone. */
  over: OverUnit;
  /** A table is being chosen for guests already picked: every unit is marked as an answer. */
  choosing: boolean;
  onUnit: (unit: SeatingUnit) => void;
}) {
  // Primed before the canvas draws, and again when the designer's drawing was fetched anew.
  const [primed, setPrimed] = useState<SeatingPlan["products"] | null>(null);
  if (primed !== plan.products) {
    primeCatalogToo(plan.products);
    setPrimed(plan.products);
  }
  const room = useMemo(() => eventPlan({ venueId: plan.venueId ?? undefined, zoneIds: plan.zoneIds }, plan.geometry), [plan]);
  const doc = useMemo(() => withSeated(plan.content, seated, units), [plan.content, seated, units]);
  const spots = useMemo(() => {
    const tables = new Map(plan.content.tables.map((t) => [t.id, t]));
    const placements = new Map(plan.content.placements.map((p) => [p.id, p]));
    return units.map((unit) => {
      const bench = unit.placementId ? placements.get(unit.placementId) : undefined;
      const parts: Part[] = bench
        ? [{ id: bench.id, at: bench.position, turn: bench.rotation, mirrored: bench.mirrored, footprint: placementFootprint(bench) }]
        : unit.tableIds.flatMap((id) => {
            const t = tables.get(id);
            return t ? [{ id, at: t.position, turn: t.rotation, mirrored: t.mirrored, footprint: tableFootprint(t) }] : [];
          });
      // The letter that tells this table with no number from the others (units.ts), over its count.
      const members = unit.mark && !bench ? unit.tableIds.flatMap((id) => tables.get(id) ?? []) : [];
      const block = members.length > 1 ? tableBlock(members) : null;
      return { unit, parts, letterAt: block ? blockLabelRoom(block) : members[0] ? tableLabelPoint(members[0]) : null };
    });
  }, [plan.content, units]);

  // The walk, and the one unit Tab stops at: the last one in focus, else the first in reading order.
  const rows = useMemo(
    () =>
      mapRows(
        spots
          .filter((s) => s.parts.length > 0)
          .map(({ unit, parts }) => ({
            id: unit.id,
            position: { x: parts.reduce((n, p) => n + p.at.x, 0) / parts.length, y: parts.reduce((n, p) => n + p.at.y, 0) / parts.length },
            sizeMm: Math.max(...parts.map((p) => Math.max(footprintBounds(p.footprint).w, footprintBounds(p.footprint).h))),
          })),
      ),
    [spots],
  );
  const [active, setActive] = useState<string | null>(null);
  const flat = rows.flat();
  const stop = flat.some((s) => s.id === active) ? active : (flat[0]?.id ?? null);
  const goal = useRef<number | null>(null);
  const onKey = useCallback(
    (e: KeyboardEvent<SVGGElement>, unit: SeatingUnit) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!e.repeat) onUnit(unit);
        return;
      }
      const move = mapKeyMove(rows, unit.id, e.key, goal.current);
      if (move === null) return;
      e.preventDefault();
      goal.current = move.goalX;
      if (move.to === unit.id) return;
      setActive(move.to);
      e.currentTarget.parentElement?.querySelector<SVGGElement>(`[data-seat-unit="${CSS.escape(move.to)}"]`)?.focus();
    },
    [rows, onUnit],
  );
  const leave = useCallback((e: FocusEvent<SVGGElement>) => {
    if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) goal.current = null;
  }, []);

  const overlay = useCallback(
    (ctx: CanvasLayerContext) => (
      <g role="group" aria-label="השולחנות על התוכנית. החיצים עוברים ביניהם" onBlur={leave}>
        {spots.map(({ unit, parts }) => (
          <UnitSpot key={unit.id} unit={unit} parts={parts} people={seated.get(unit.id) ?? 0} over={over} choosing={choosing} stop={unit.id === stop} onUnit={onUnit} onKey={onKey} onFocus={setActive} />
        ))}
        {spots.map(({ unit, letterAt }) =>
          letterAt ? (
            <text key={unit.id} aria-hidden x={letterAt.x} y={letterAt.y - ctx.mm(11)} fontSize={ctx.mm(14)} textAnchor="middle" dominantBaseline="central" fontWeight={600} fill="var(--color-ink)" pointerEvents="none">
              {unit.mark}
            </text>
          ) : null,
        )}
      </g>
    ),
    [spots, seated, over, choosing, stop, onUnit, onKey, leave],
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
});

const UnitSpot = memo(function UnitSpot({
  unit,
  parts,
  people,
  over,
  choosing,
  stop,
  onUnit,
  onKey,
  onFocus,
}: {
  unit: SeatingUnit;
  parts: readonly Part[];
  people: number;
  over: OverUnit;
  choosing: boolean;
  /** The one Tab reaches. */
  stop: boolean;
  onUnit: (unit: SeatingUnit) => void;
  onKey: (e: KeyboardEvent<SVGGElement>, unit: SeatingUnit) => void;
  onFocus: (id: string) => void;
}) {
  const hot = useIsOver(over, unit.id);
  return (
    <g
      data-seat-unit={unit.id}
      role="button"
      tabIndex={stop ? 0 : -1}
      aria-label={`${unit.label}, ${people} מתוך ${unit.seats} מקומות`}
      className="group cursor-pointer outline-none [pointer-events:all]"
      onClick={(e) => {
        e.stopPropagation();
        onUnit(unit);
      }}
      onKeyDown={(e) => onKey(e, unit)}
      onFocus={() => onFocus(unit.id)}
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
            className="transition-[fill-opacity] group-hover:[fill-opacity:0.12] group-focus-visible:[stroke-width:4px] group-focus-visible:[stroke:var(--color-accent)]"
          />
        </g>
      ))}
    </g>
  );
});
