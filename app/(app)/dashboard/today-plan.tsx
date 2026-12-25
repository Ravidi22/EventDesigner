"use client";

import { useEffect, useMemo, useState } from "react";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { EventSummary } from "@/lib/events/types";
import type { VenueGeometry } from "@/lib/venues/types";
import { useCatalog } from "@/lib/catalog/use-catalog";
import { eventPlan } from "@/lib/events/plan";
import { fetchDocument } from "@/lib/studio/actions";
import { resolve } from "@/lib/studio/catalog-resolver";
import { fetchVenueGeometry } from "@/lib/venues/actions";
import { nodeMap, wallPoints } from "@/lib/venues/structure";

// TONIGHT'S HALL, on the hero card (DESIGN.md "The Garden"): the event's own drawing, small and lit —
// the walls in cream, every table in the cloth it wears, a dot of its flowers in the middle. The card
// used to be a third text and two thirds empty green; the designer's work is what belongs there.
//
// A PICTURE, NOT A PLAN. It is not PlacementMap: that is a print, white-filled and to scale with its
// legend, and it brings the whole outputs bundle onto the dashboard. Nothing is measured or read off
// this one, so it is aria-hidden and the card's button already says which event it is. No drawing yet,
// or a read that failed: nothing is drawn, and the card is the card it was.

type Read = { eventId: string; doc: DesignDocumentContent; geometry: VenueGeometry };

export function TodayPlan({ event }: { event: Pick<EventSummary, "id" | "venueId" | "zoneIds"> }) {
  const [read, setRead] = useState<Read | null>(null);
  const { id, venueId } = event;
  useEffect(() => {
    let live = true;
    void Promise.all([fetchDocument(id), fetchVenueGeometry(venueId)])
      .then(([row, geometry]) => {
        if (live && row && row.content.tables.length > 0) setRead({ eventId: id, doc: row.content, geometry });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id, venueId]);
  if (!read || read.eventId !== id) return null;
  return <Drawing doc={read.doc} geometry={read.geometry} event={event} />;
}

const DEFAULT_TABLE_MM = 1800;
const CHAIR_GAP_MM = 330;

function Drawing({ doc, geometry, event }: { doc: DesignDocumentContent; geometry: VenueGeometry; event: Pick<EventSummary, "venueId" | "zoneIds"> }) {
  // For the cloths' and the flowers' shades only. Until it lands the tables are plain cream.
  const catalog = useCatalog();
  const plan = useMemo(() => eventPlan(event, geometry), [event, geometry]);

  const wear = useMemo(() => {
    const cloth = new Map<string, string>();
    const flower = new Map<string, string>();
    if (!catalog.ready) return { cloth, flower };
    for (const p of doc.placements) {
      if (p.layer !== "table" || !p.tableId) continue;
      const r = resolve(p.variantId);
      if (!r?.swatch) continue;
      if (r.anchor === "table") cloth.set(p.tableId, r.swatch);
      else if (!flower.has(p.tableId)) flower.set(p.tableId, r.swatch);
    }
    return { cloth, flower };
  }, [doc, catalog.ready]);

  // Framed on what is drawn: the event's zones, and any table standing outside them.
  const xs = doc.tables.map((t) => t.position.x);
  const ys = doc.tables.map((t) => t.position.y);
  const b = plan.bounds;
  const room = b.widthMm > 0 && b.heightMm > 0;
  const minX = Math.min(...xs.map((x) => x - 1500), ...(room ? [b.minX] : [])) - 300;
  const maxX = Math.max(...xs.map((x) => x + 1500), ...(room ? [b.maxX] : [])) + 300;
  const minY = Math.min(...ys.map((y) => y - 1500), ...(room ? [b.minY] : [])) - 300;
  const maxY = Math.max(...ys.map((y) => y + 1500), ...(room ? [b.maxY] : [])) + 300;

  const nodes = nodeMap(plan.structure);
  const inFrame = (p: { x: number; y: number }) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
  const walls = plan.structure.walls.flatMap((w) => {
    const ends = wallPoints(plan.structure, w, nodes);
    return ends && inFrame(ends.a) && inFrame(ends.b) ? [{ id: w.id, ...ends }] : [];
  });

  return (
    <svg
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
      className="tonight mt-2 max-h-44 w-full text-on-hero"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
    >
      {plan.zones.map((z) => (
        <polygon key={z.zone.id} points={z.boundary.map((p) => `${p.x},${p.y}`).join(" ")} fill="currentColor" fillOpacity={0.07} />
      ))}
      {walls.map((w) => (
        <line key={w.id} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="currentColor" strokeOpacity={0.85} strokeWidth={1.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ))}
      {doc.tables.map((t, i) => {
        const w = t.diameterMm ?? t.widthMm ?? DEFAULT_TABLE_MM;
        const d = t.diameterMm ?? t.depthMm ?? w;
        const round = !!t.diameterMm || !t.widthMm;
        const fill = wear.cloth.get(t.id) ?? "currentColor";
        return (
          <g key={t.id} transform={`translate(${t.position.x} ${t.position.y}) rotate(${t.rotation})`} style={{ animationDelay: `${Math.min(i * 14, 320)}ms` }}>
            {/* The chairs: a dotted ring, which at this size is what a ring of chairs looks like. */}
            {(t.seats ?? 0) > 0 && round && (
              <circle r={w / 2 + CHAIR_GAP_MM} fill="none" stroke="currentColor" strokeOpacity={0.6} strokeWidth={300} strokeDasharray={`300 ${Math.max(60, (Math.PI * (w + 2 * CHAIR_GAP_MM)) / (t.seats ?? 1) - 300)}`} />
            )}
            {/* A hairline round the cloth: a dark one would otherwise sink into the green. */}
            {round ? (
              <circle r={w / 2} fill={fill} stroke="currentColor" strokeOpacity={0.55} strokeWidth={0.75} vectorEffect="non-scaling-stroke" />
            ) : (
              <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={80} fill={fill} stroke="currentColor" strokeOpacity={0.55} strokeWidth={0.75} vectorEffect="non-scaling-stroke" />
            )}
            {wear.flower.has(t.id) && <circle r={Math.min(w, d) * 0.2} fill={wear.flower.get(t.id)} />}
          </g>
        );
      })}
    </svg>
  );
}
