// SIDES AND ANGLES of an outline — what a cutter reads off a part: every side's length, every corner's
// interior angle, and for a curved side its chord and its rise (the bow's height off the chord).
//
// PURE. Run: npm run check:build-sheet
import { flattenEdge } from "@/lib/studio/footprint";
import type { EdgeCurve, Point } from "@/lib/studio/hall";

export interface Side {
  /** The straight distance between the two corners, mm. */
  chordMm: number;
  /** A curved side's length along the curve, mm — absent on a straight one. */
  arcMm?: number;
  /** A curved side's rise: the farthest the curve stands from its chord, mm. */
  riseMm?: number;
}

export interface Corner {
  /** The INTERIOR angle in degrees, 0–360 (a reflex corner is over 180). */
  deg: number;
}

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** Twice the signed area (shoelace) — its sign is the winding. */
function area2(pts: readonly Point[]): number {
  let s = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    s += p.x * q.y - q.x * p.y;
  });
  return s;
}

/** Every side of a closed outline, in order. */
export function sidesOf(outline: readonly Point[], curves?: readonly (EdgeCurve | null | undefined)[]): Side[] {
  return outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const chord = dist(a, b);
    const curve = curves?.[i];
    if (!curve) return { chordMm: chord };
    const pts = flattenEdge(a, b, curve, 24);
    let arc = 0;
    for (let k = 1; k < pts.length; k++) arc += dist(pts[k - 1], pts[k]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    let rise = 0;
    for (const p of pts) rise = Math.max(rise, Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len);
    return rise < 0.5 ? { chordMm: chord } : { chordMm: chord, arcMm: arc, riseMm: rise };
  });
}

/** Interior angles of the corners of a closed outline, in order — a corner between two straight sides
 *  only: a corner a curve leaves or arrives at has no one angle (its tangent is the curve's), so it is
 *  reported as `null`. A straight-through point (180°) is a point, not a corner, and is left out by the
 *  caller (`cornerAngles`). */
function interior(outline: readonly Point[], curves?: readonly (EdgeCurve | null | undefined)[]): (number | null)[] {
  const n = outline.length;
  const ccw = area2(outline) > 0;
  return outline.map((cur, i) => {
    if (curves?.[i] || curves?.[(i + n - 1) % n]) return null;
    const prev = outline[(i + n - 1) % n];
    const next = outline[(i + 1) % n];
    const ax = cur.x - prev.x;
    const ay = cur.y - prev.y;
    const bx = next.x - cur.x;
    const by = next.y - cur.y;
    const turn = (Math.atan2(ax * by - ay * bx, ax * bx + ay * by) * 180) / Math.PI;
    const deg = ccw ? 180 - turn : 180 + turn;
    return Math.round(deg * 10) / 10;
  });
}

/** The corners that ARE corners, in order — straight-through points and curve ends left out. */
export function cornerAngles(outline: readonly Point[], curves?: readonly (EdgeCurve | null | undefined)[]): Corner[] {
  return interior(outline, curves)
    .filter((d): d is number => d !== null && Math.abs(d - 180) > 0.5)
    .map((deg) => ({ deg }));
}

/** An outline that is a rectangle: four straight sides, every corner 90°. Its two sides, else null. */
export function asRectangle(outline: readonly Point[], curves?: readonly (EdgeCurve | null | undefined)[]): { aMm: number; bMm: number } | null {
  const corners = cornerAngles(outline, curves);
  if (corners.length !== 4 || curves?.some(Boolean)) return null;
  if (!corners.every((c) => Math.abs(c.deg - 90) < 0.5)) return null;
  const sides = sidesOf(outline).filter((s) => s.chordMm > 0.5);
  // Collinear points are not corners: join the sides they split.
  const pts = outline.filter((_, i) => {
    const d = interior(outline)[i];
    return d !== null && Math.abs(d - 180) > 0.5;
  });
  if (pts.length !== 4) return sides.length >= 2 ? { aMm: sides[0].chordMm, bMm: sides[1].chordMm } : null;
  return { aMm: dist(pts[0], pts[1]), bMm: dist(pts[1], pts[2]) };
}

/** An outline with its straight-through points taken out — what a drawing labels side by side. */
export function simplified(outline: readonly Point[], curves?: readonly (EdgeCurve | null | undefined)[]): { outline: Point[]; curves: (EdgeCurve | null)[] } {
  const n = outline.length;
  const ang = interior(outline, curves);
  const keep: number[] = [];
  outline.forEach((_, i) => {
    const straight = ang[i] !== null && Math.abs((ang[i] as number) - 180) <= 0.5;
    if (!straight) keep.push(i);
  });
  if (keep.length < 3) return { outline: [...outline], curves: outline.map((_, i) => curves?.[i] ?? null) };
  // A side that runs through removed points keeps the curve of its FIRST edge only when that is the only
  // one it had — a side is straight unless it started on a curve; collinear runs are straight by definition.
  const pts = keep.map((i) => outline[i]);
  const cs = keep.map((i, k) => {
    const nextKept = keep[(k + 1) % keep.length];
    const span = (nextKept - i + n) % n || n;
    return span === 1 ? (curves?.[i] ?? null) : null;
  });
  return { outline: pts, curves: cs };
}
