"use client";
// The quote's floor-plan pages, one per zone with something in it: what stands on the floor, numbered,
// with chairs and each table's people count, in the studio's colours, and no measurements, which are the
// crew's. The quote screen and the client portal's quote (EVE-212) draw the same ones.
import type { EventPlan } from "@/lib/events/plan";
import type { PlanSheet } from "@/lib/outputs/sheets";
import type { ZoneSheet } from "@/lib/outputs/zone-sheets";
import { PlacementMap, mapWorld } from "./placement-map";
import type { QuoteSketch } from "./quote-document";

const SKETCH_SHEET: PlanSheet = { id: "quote-sketch", label: "סקיצה", layers: ["floor"], tables: "full", chairs: true, numbers: true };

/** `reserve`: a reserve table's name over the whole event, so a zone's drawing holding one of two still
 *  says R2 (EVE-175). */
export function quoteSketches(zonePlans: readonly ZoneSheet[], plan: EventPlan, reserve: ReadonlyMap<string, string>): QuoteSketch[] {
  const shown = zonePlans.filter((z) => z.doc.tables.length > 0 || z.doc.placements.some((p) => p.layer === "floor"));
  return shown.map((z) => {
    const world = mapWorld(z.bounds);
    return {
      key: z.zone?.zone.id ?? "all",
      title: shown.length > 1 ? (z.zone?.zone.name ?? "") : "",
      aspect: world.heightMm / Math.max(1, world.widthMm),
      render: (widthMm: number, h: number) => (
        <PlacementMap
          doc={z.doc}
          plan={{ ...plan, zones: z.zone ? [z.zone] : plan.zones, bounds: z.bounds }}
          sheet={SKETCH_SHEET}
          paper={{ widthMm, heightMm: h }}
          marginMm={0}
          bare
          colour
          seatCounts
          title=""
          reserve={reserve}
        />
      ),
    };
  });
}
