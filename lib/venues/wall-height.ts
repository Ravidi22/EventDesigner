// HOW HIGH A WALL STANDS, read off the plan: its own typed height, else what it borders — a roofed
// zone, a building — else a garden wall's. The 3D envelope builds every wall by it (lib/scene/
// envelope.ts), and a rod's end or a star's arm asks it whether the wall reaches it
// (lib/studio/rail.ts touchesWall), so the room and the plan answer alike. Pure.
import type { Point } from "@/lib/studio/hall";
import { flattenEdge } from "@/lib/studio/footprint";
import { GARDEN_WALL_MM, KERB_MM, WALL_THICK_MM } from "@/lib/scene/types";
import { pointInPolygon } from "./faces";
import { featureWorldOutline, followsWalls } from "./face-surfaces";
import type { VenueStructure, Wall } from "./structure";
import type { ResolvedZone } from "./zone";

/** A curved wall is cut into chords about this long (spec §3.1: 250 mm). */
const WALL_CHORD_MM = 250;
/** Where along a wall it is asked which zones it borders (fractions of its length). */
const BORDER_PROBES = [0.25, 0.5, 0.75];

/** A wall as a polyline from node a to node b: the chord of a straight wall, ~250 mm chords of a
 *  bowed one (`flattenEdge`, with enough steps for the bow's real length). */
export function wallPolyline(a: Point, b: Point, curve: Wall["curve"]): Point[] {
  if (!curve) return [a, b];
  const rough = flattenEdge(a, b, curve, 16);
  const steps = Math.min(64, Math.max(4, Math.ceil(polylineLength(rough) / WALL_CHORD_MM)));
  return flattenEdge(a, b, curve, steps);
}

export function polylineLength(poly: readonly Point[]): number {
  let len = 0;
  for (let i = 1; i < poly.length; i++) len += Math.hypot(poly[i].x - poly[i - 1].x, poly[i].y - poly[i - 1].y);
  return len;
}

/** The point a fraction `t` along a polyline, the unit direction `u` of the stretch it is on
 *  (toward node b) and that stretch's unit normal `n` (`u` turned a quarter clockwise on the plan). */
export function alongPolyline(poly: readonly Point[], t: number): { p: Point; u: Point; n: Point } {
  const total = polylineLength(poly);
  let target = total * t;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1];
    const b = poly[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-9) continue;
    if (target <= len || i === poly.length - 1) {
      const k = Math.max(0, Math.min(1, target / len));
      const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
      return { p: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, u, n: { x: -u.y, y: u.x } };
    }
    target -= len;
  }
  return { p: poly[0], u: { x: 1, y: 0 }, n: { x: 0, y: 1 } };
}

/** A BUILDING on the plan: a face-filling `structure` (lib/venues/face-surfaces.ts) as the region
 *  it covers, in room mm, and its height. Its sides are the wall graph's walls round it, raised to
 *  its height (wallHeightMm); ./featureBodies gives it a roof and nothing else — extruding it as a
 *  solid as well drew every one of its walls twice, a wall standing in a slab (the user, 2026-10-30:
 *  "the office and kitchen area seem to be double wall"). */
export interface Building {
  id: string;
  boundary: Point[];
  heightMm: number;
}

export function buildingsOf(structure: Pick<VenueStructure, "features">): Building[] {
  return structure.features
    .filter((f) => f.kind === "structure" && followsWalls(f) && f.heightMm > 0)
    .map((f) => ({ id: f.id, boundary: featureWorldOutline(f), heightMm: f.heightMm }))
    .filter((b) => b.boundary.length >= 3);
}

/** Probe points one wall-thickness off a wall (as a polyline), on either side, at a quarter, half
 *  and three quarters along — what decides which regions it borders. */
function wallProbes(poly: readonly Point[]): Point[] {
  if (poly.length < 2 || polylineLength(poly) < 1e-6) return [];
  const probes: Point[] = [];
  for (const t of BORDER_PROBES) {
    const { p, n } = alongPolyline(poly, t);
    probes.push({ x: p.x + n.x * WALL_THICK_MM, y: p.y + n.y * WALL_THICK_MM });
    probes.push({ x: p.x - n.x * WALL_THICK_MM, y: p.y - n.y * WALL_THICK_MM });
  }
  return probes;
}

/** The zones a wall (as a polyline) borders: those whose boundary holds one of its probes. */
export function borderingZones(poly: readonly Point[], zones: readonly ResolvedZone[]): ResolvedZone[] {
  const probes = wallProbes(poly);
  return zones.filter((z) => z.boundary.length >= 3 && probes.some((p) => pointInPolygon(p, z.boundary)));
}

/** The buildings a wall borders, by the same probes. */
export function borderingBuildings(poly: readonly Point[], buildings: readonly Building[]): Building[] {
  const probes = wallProbes(poly);
  return buildings.filter((b) => probes.some((p) => pointInPolygon(p, b.boundary)));
}

/** How high a wall stands: its own typed height first (Wall.heightMm — a half wall, a parapet, a
 *  fence on an edge; it wins over the room either way, and a wall lower than its zone's ceiling just
 *  stops under the roof), else derived: an `edge` kind is a kerb; a `wall` is as tall as the tallest
 *  ROOFED zone (ceilingHeightMm > 0) or BUILDING it borders, and a garden wall when it borders
 *  none — both faces open sky, or outside every zone. */
export function wallHeightMm(wall: Pick<Wall, "kind" | "heightMm">, poly: readonly Point[], zones: readonly ResolvedZone[], buildings: readonly Building[] = []): number {
  if (wall.heightMm !== undefined && wall.heightMm > 0) return wall.heightMm;
  if (wall.kind === "edge") return KERB_MM;
  let tallest = 0;
  for (const z of borderingZones(poly, zones)) tallest = Math.max(tallest, z.zone.ceilingHeightMm || 0);
  for (const b of borderingBuildings(poly, buildings)) tallest = Math.max(tallest, b.heightMm);
  return tallest > 0 ? tallest : GARDEN_WALL_MM;
}
