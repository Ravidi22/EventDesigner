// How high a camera may stand at a point of the plan: under the roof over it, and under whatever hangs
// there. A table is photographed from above it (./viewpoints.ts TABLE_PITCH_DEG), which in a low hall, or
// beside a table with a chandelier of its own, would put the lens in the ceiling or among the crystals.
// Pure, in plan mm; `npm run check:viewpoints` holds it.
import type { Point } from "@/lib/studio/hall";
import type { VenueStructure } from "@/lib/venues/structure";
import type { ResolvedZone } from "@/lib/venues/zone";
import type { DesignDocumentContent, Placement } from "@/lib/design-document/types";
import { flowerAreaIn, resolve } from "@/lib/studio/catalog-resolver";
import { areaHangOf, areaLabelPoint } from "@/lib/studio/flower-area";
import { hangHeightOf } from "@/lib/studio/hang";
import { railOf, starArms } from "@/lib/studio/rail";
import { clothRuns, runLowestMm, starGores } from "@/lib/studio/ceiling-cloth";
import { roofAt, sketchPergolas } from "@/lib/venues/roofs";
import { placementFootprint } from "@/components/footprint-shape";
import { footprintBounds } from "@/lib/studio/footprint";
import { placedHeightMm } from "@/lib/design-document/placed-size";
import { ceilingUndersideMm } from "./overhead";

/** How far under a ceiling, a chandelier or a ceiling cloth the eye stays. */
export const HEADROOM_CLEAR_MM = 300;
/** How far past a hanging piece's rim it still counts as overhead. */
export const HANGING_MARGIN_MM = 400;

export interface ClothSpan {
  centre: Point;
  reachMm: number;
  /** Where on it the eye looks: between its line and its lowest point. */
  zMm: number;
  /** Its lowest point; absent for a sail. */
  underMm?: number;
}

/** Cloth (or a line of light) in the AIR — a swag from point to point, an area of swags, a sail: it is
 *  where its RAIL's points are, never where its placement was first put (an end dragged across the
 *  room leaves `position` behind), and it is looked at between its line and its lowest point, from
 *  far enough back to hold its whole length (seen headless, 2026-11-13: framed as a 50 cm item at its
 *  first centre, a 10 m swag was a band across the lens). Null for any other rail. */
export function clothSpan(p: Placement, structure: VenueStructure): ClothSpan | null {
  const rail = railOf(p);
  if (!rail || (rail.type !== "run" && rail.type !== "canopy" && rail.type !== "sail" && rail.type !== "star")) return null;
  // A star by its centre and its arms' ends (on the walls when it reaches them).
  const pts = rail.type === "run" ? [rail.a, rail.b] : rail.type === "canopy" ? rail.outline : rail.type === "star" ? [rail.centre, ...starArms(rail, structure).map((a) => a.b)] : rail.ties.map((t) => t.p);
  if (pts.length < 2) return null;
  const centre = { x: pts.reduce((n, q) => n + q.x, 0) / pts.length, y: pts.reduce((n, q) => n + q.y, 0) / pts.length };
  const reachMm = Math.max(500, ...pts.map((q) => Math.hypot(q.x - centre.x, q.y - centre.y)));
  if (rail.type === "sail") return { centre, reachMm, zMm: rail.ties.reduce((n, t) => n + t.heightMm, 0) / rail.ties.length };
  const runs = clothRuns(rail, structure);
  if (!runs.length) return { centre, reachMm, zMm: rail.heightMm };
  const top = runs.reduce((n, r) => n + (r.heightMm + (r.heightBMm ?? r.heightMm)) / 2, 0) / runs.length;
  // A closed star's gores sag lower than its straight seams, deepest at each gore's middle.
  const gores = rail.type === "star" && rail.closed ? starGores(rail, structure) : [];
  const low = Math.min(...runs.map(runLowestMm), ...gores.map((g) => (g.heights[0] + g.heights[1] + g.heights[2]) / 3 - g.sagMm));
  return { centre, reachMm, zMm: (top + low) / 2, underMm: low };
}

interface Hanging {
  /** True when `q` is under it. */
  over(q: Point): boolean;
  lowMm: number;
}

const segmentDistance = (q: Point, a: Point, b: Point): number => {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const len2 = d.x * d.x + d.y * d.y;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((q.x - a.x) * d.x + (q.y - a.y) * d.y) / len2)) : 0;
  return Math.hypot(q.x - a.x - d.x * t, q.y - a.y - d.y * t);
};

/** The highest an eye may stand at a point, mm above the floor: HEADROOM_CLEAR_MM under the lowest thing
 *  overhead, Infinity under open sky. */
export function headroomOf(structure: VenueStructure, zones: readonly ResolvedZone[], doc?: DesignDocumentContent): (q: Point) => number {
  const pergolas = sketchPergolas(doc?.placements ?? [], (id) => resolve(id)?.product);
  const roofMm = (q: Point) => roofAt(q, structure, zones, pergolas)?.heightMm ?? null;
  const hanging: Hanging[] = [];
  const disc = (centre: Point, reachMm: number, lowMm: number) => hanging.push({ lowMm, over: (q) => Math.hypot(q.x - centre.x, q.y - centre.y) <= reachMm + HANGING_MARGIN_MM });
  for (const p of doc?.placements ?? []) {
    if (p.layer !== "ceiling") continue;
    const cloth = clothSpan(p, structure);
    if (cloth) {
      const rail = railOf(p);
      const low = cloth.underMm ?? (rail?.type === "sail" ? Math.min(...rail.ties.map((t) => t.heightMm)) : cloth.zMm);
      // One swag is a strip; an area of them, a star or a sail covers what it spans.
      if (rail?.type === "run") hanging.push({ lowMm: low, over: (q) => segmentDistance(q, rail.a, rail.b) <= HANGING_MARGIN_MM * 2 });
      else disc(cloth.centre, cloth.reachMm, low);
      continue;
    }
    // A curtain or a strip of light on its rail or its wall hangs over nobody.
    if (railOf(p) || p.span) continue;
    const product = resolve(p.variantId)?.product;
    const b = footprintBounds(placementFootprint(p));
    const reachMm = (Math.hypot(b.w, b.h) / 2) * (p.scale || 1);
    const area = flowerAreaIn(p);
    if (area) disc(areaLabelPoint(p), reachMm, areaHangOf(p, product, area.heightMm, roofMm).zMm);
    else disc(p.position, reachMm, hangHeightOf(p, product) ?? ceilingUndersideMm(roofMm(p.position), placedHeightMm(p, product)));
  }
  return (q) => Math.min(roofMm(q) ?? Infinity, ...hanging.filter((h) => h.over(q)).map((h) => h.lowMm)) - HEADROOM_CLEAR_MM;
}
