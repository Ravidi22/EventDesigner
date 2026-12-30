// The SHAPE of a flower area as it is asked for (EVE-211 step 6): why one is refused, and how one given in
// the room becomes a placement's fields. The studio's pen and the AI's tools ask `areaShapeProblem`, so they
// never disagree about what an area may be; what is stored is cleaned by lib/design-document/flower-area.ts.
// Pure: no React, no catalog lookup. Run: npm run check:flower-area-shape
import { areaCrosses, areaTooSmall, AREA_MAX_POINTS } from "@/lib/design-document/flower-area";
import type { Placement, Point } from "@/lib/design-document/types";
import { pointInPolygon } from "@/lib/venues/faces";
import { carpetPolygon, carpetShape } from "./cover";
import { evenInset } from "./footprint";
import type { EdgeCurve } from "./hall";
import { ellipseOutline, layRugOutline } from "./rug-shape";
import { crossesWalls, WALL_TOUCH_MM } from "./wall-clip";

export interface AreaShape {
  outline: Point[];
  edgeCurves?: (EdgeCurve | null)[];
}

export type AreaProblem = "small" | "crossed" | "wall" | "outside";

/** A shape as a placement standing where it was given, for the readers that take one. */
const drawn = (s: AreaShape): Placement => ({ id: "", variantId: "", layer: "floor", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, outline: s.outline, ...(s.edgeCurves?.some(Boolean) ? { edgeCurves: s.edgeCurves } : {}) });

/** A shape's outline in the frame it was given in, its curves sampled. */
export function shapeRing(s: AreaShape): Point[] {
  const p = layRugOutline(drawn(s), s);
  const shape = carpetShape(p);
  return shape ? carpetPolygon(shape).map((q) => ({ x: q.x + p.position.x, y: q.y + p.position.y })) : [...s.outline];
}

function toEdge(p: Point, poly: readonly Point[]): number {
  return poly.reduce((least, a, i) => {
    const b = poly[(i + 1) % poly.length];
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2)) : 0;
    return Math.min(least, Math.hypot(p.x - a.x - (b.x - a.x) * t, p.y - a.y - (b.y - a.y) * t));
  }, Infinity);
}

/** Why a shape may not be an area, or null. `walls`: the room's, in the shape's own frame (touching one is
 *  not crossing it). `zone`: what it has to stay inside, when it was asked for in one. */
export function areaShapeProblem(s: AreaShape, walls: readonly (readonly Point[])[] = [], zone?: readonly Point[]): AreaProblem | null {
  const p = drawn(s);
  if (areaCrosses(p)) return "crossed";
  if (areaTooSmall(p)) return "small";
  const ring = shapeRing(s);
  if (zone && (ring.some((q) => !pointInPolygon(q, [...zone]) && toEdge(q, zone) > WALL_TOUCH_MM) || crossesWalls(ring, [[...zone, zone[0]]]))) return "outside";
  return walls.length && crossesWalls(ring, walls) ? "wall" : null;
}

/** A shape given in the room, mm, as the fields a placement keeps: centred on its own box, standing where it
 *  was given. `mmPerUnit`: the drawing's scale, for its position. */
export function areaFields(s: AreaShape, mmPerUnit = 1): Pick<Placement, "position" | "outline" | "edgeCurves" | "sizeMm"> {
  const { position, outline, edgeCurves, sizeMm } = layRugOutline(drawn(s), s);
  return { position: { x: Math.round(position.x / mmPerUnit), y: Math.round(position.y / mmPerUnit) }, outline, sizeMm, ...(edgeCurves ? { edgeCurves } : {}) };
}

export const rectangleAt = (at: Point, widthMm: number, depthMm: number): AreaShape => ({
  outline: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: at.x + (x * widthMm) / 2, y: at.y + (y * depthMm) / 2 })),
});

export function ellipseAt(at: Point, widthMm: number, depthMm: number): AreaShape {
  const { outline, edgeCurves } = ellipseOutline(widthMm, depthMm);
  return { outline: outline.map((q) => ({ x: at.x + q.x, y: at.y + q.y })), edgeCurves };
}

/** A whole zone, `marginMm` in from its border. Null when the margin leaves nothing. A curved room's border
 *  is many short sides: thinned until it is no more than an area may have. */
export function zoneShape(polygon: readonly Point[], marginMm: number): AreaShape | null {
  const inner = evenInset({ outline: [...polygon] }, marginMm);
  if (!inner || inner.outline.length < 3) return null;
  let outline = shapeRing(inner);
  for (let tol = 2; outline.length > AREA_MAX_POINTS; tol *= 2) {
    let last = -1;
    outline = outline.filter((q, i) => {
      const [a, b] = [outline[(i + outline.length - 1) % outline.length], outline[(i + 1) % outline.length]];
      const off = Math.abs((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
      // Never two in a row: the second was measured against the first.
      if (off > tol || last === i - 1) return true;
      last = i;
      return false;
    });
  }
  return { outline: outline.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y) })) };
}
