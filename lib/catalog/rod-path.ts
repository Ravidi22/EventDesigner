// THE ROD LINE'S MATHS (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §2, Plan 2 —
// docs/superpowers/plans/2026-12-08-part-shapes-2-rods.md Task 2): an arm's line is a polyline of
// points with an optional cubic bend per edge (RodPath, ./part-forms), in the run's CHORD frame — x along
// built start → built end, y off it (up +), both in chord lengths. This file samples it, edits it (the
// part-mode editor drags points and handles, adds, removes, sharpens) and converts the chord frame to
// the arm's own millimetres. A RodCurve's control points are ABSOLUTE in the chord frame (edge e runs
// points[e] → c1 → c2 → points[e+1]).
//
// Every edit's answer passes through `cleanRodPath` (bounds, 3 decimals, lengths), so a path made here is
// one the store would keep as it is; an edit that cannot be made (point 0, an edge or point that is not
// there, a NaN, past ROD_MAX_POINTS) answers the path unchanged.
//
// Pure: no React, no three, no price. Run: npm run check:rod-path
import type { Point } from "@/lib/design-document/types";
import { ROD_MAX_POINTS, ROD_MIN_END, ROD_X, ROD_Y, cleanRodPath, type RodCurve, type RodPath } from "./part-forms";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const add = (a: Point, dx: number, dy: number): Point => ({ x: a.x + dx, y: a.y + dy });
const isEdge = (p: RodPath, e: number) => Number.isInteger(e) && e >= 0 && e < p.points.length - 1;

/** The path as cleaned from new points and curves — or `p` itself if nothing clean can be made of them. */
function made(p: RodPath, points: Point[], curves: (RodCurve | null)[]): RodPath {
  return cleanRodPath(points, curves) ?? p;
}

/** A cubic Bézier's point at t. */
function cubic(p0: Point, c1: Point, c2: Point, p1: Point, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return { x: a * p0.x + b * c1.x + c * c2.x + d * p1.x, y: a * p0.y + b * c1.y + c * c2.y + d * p1.y };
}

/** A straight edge's curve: its two handles at its thirds — the same line, ready to be bent. */
function thirds(a: Point, b: Point): RodCurve {
  return { c1: lerp(a, b, 1 / 3), c2: lerp(a, b, 2 / 3) };
}

/** The line as a polyline: straight edges as their two ends, curved ones in `steps` pieces. */
export function sampledPath(p: RodPath, steps = 12): Point[] {
  const n = Math.max(1, Math.floor(steps));
  const out: Point[] = [p.points[0]];
  for (let e = 0; e < p.points.length - 1; e++) {
    const a = p.points[e];
    const b = p.points[e + 1];
    const curve = p.curves[e];
    if (curve) for (let k = 1; k < n; k++) out.push(cubic(a, curve.c1, curve.c2, b, k / n));
    out.push(b);
  }
  return out;
}

/** Point `i` moved to (x, y), its two handles carried with it; i = 0 refused (the start is fixed);
 *  clamped to ROD_X/ROD_Y; the END brought within ROD_MIN_END of the start refused (it stays where it was
 *  — a line of no length is no arm). */
export function movedRodPoint(p: RodPath, i: number, x: number, y: number): RodPath {
  if (!Number.isInteger(i) || i <= 0 || i >= p.points.length || !Number.isFinite(x) || !Number.isFinite(y)) return made(p, p.points, p.curves);
  const nx = clamp(x, ROD_X[0], ROD_X[1]);
  const ny = clamp(y, ROD_Y[0], ROD_Y[1]);
  if (i === p.points.length - 1 && Math.hypot(Math.round(nx * 1000) / 1000, Math.round(ny * 1000) / 1000) < ROD_MIN_END) return made(p, p.points, p.curves);
  const dx = nx - p.points[i].x;
  const dy = ny - p.points[i].y;
  const points = p.points.map((q, k) => (k === i ? { x: nx, y: ny } : q));
  const curves = p.curves.map((c, e) => {
    if (!c) return c;
    if (e === i - 1) return { c1: c.c1, c2: add(c.c2, dx, dy) };
    if (e === i) return { c1: add(c.c1, dx, dy), c2: c.c2 };
    return c;
  });
  return made(p, points, curves);
}

/** A handle of edge `e` moved; on a straight edge the curve is made first with its handles at its thirds. */
export function movedHandle(p: RodPath, e: number, which: "c1" | "c2", x: number, y: number): RodPath {
  if (!isEdge(p, e) || !Number.isFinite(x) || !Number.isFinite(y)) return made(p, p.points, p.curves);
  const curve = p.curves[e] ?? thirds(p.points[e], p.points[e + 1]);
  const curves = p.curves.map((c, k) => (k === e ? { ...curve, [which]: { x, y } } : c));
  return made(p, p.points, curves);
}

/** Edge `e` split at t (0 < t < 1) by de Casteljau — the line looks the same; refused past ROD_MAX_POINTS. */
export function addedRodPoint(p: RodPath, e: number, t: number): RodPath {
  if (!isEdge(p, e) || !(t > 0 && t < 1) || p.points.length >= ROD_MAX_POINTS) return made(p, p.points, p.curves);
  const a = p.points[e];
  const b = p.points[e + 1];
  const curve = p.curves[e];
  let mid: Point;
  let pair: [RodCurve | null, RodCurve | null] = [null, null];
  if (curve) {
    const q01 = lerp(a, curve.c1, t);
    const q12 = lerp(curve.c1, curve.c2, t);
    const q23 = lerp(curve.c2, b, t);
    const r0 = lerp(q01, q12, t);
    const r1 = lerp(q12, q23, t);
    mid = lerp(r0, r1, t);
    pair = [{ c1: q01, c2: r0 }, { c1: r1, c2: q23 }];
  } else {
    mid = lerp(a, b, t);
  }
  const points = [...p.points.slice(0, e + 1), mid, ...p.points.slice(e + 1)];
  const curves = [...p.curves.slice(0, e), ...pair, ...p.curves.slice(e + 1)];
  return made(p, points, curves);
}

/** A middle point taken out, its two edges joined (c1 of the first, c2 of the second; straight if both
 *  were). When only one of them was bent, the straight one's handle sits at a third of the joined edge. */
export function removedRodPoint(p: RodPath, i: number): RodPath {
  if (!Number.isInteger(i) || i <= 0 || i >= p.points.length - 1) return made(p, p.points, p.curves);
  const [first, second] = [p.curves[i - 1], p.curves[i]];
  let joined: RodCurve | null = null;
  if (first || second) {
    const flat = thirds(p.points[i - 1], p.points[i + 1]);
    joined = { c1: first?.c1 ?? flat.c1, c2: second?.c2 ?? flat.c2 };
  }
  const points = p.points.filter((_, k) => k !== i);
  const curves = [...p.curves.slice(0, i - 1), joined, ...p.curves.slice(i + 1)];
  return made(p, points, curves);
}

/** The handles touching point `i` laid onto it — a sharp corner (Alt+click). */
export function sharpenedAt(p: RodPath, i: number): RodPath {
  if (!Number.isInteger(i) || i < 0 || i >= p.points.length) return made(p, p.points, p.curves);
  const at = p.points[i];
  const curves = p.curves.map((c, e) => {
    if (!c) return c;
    if (e === i - 1) return { c1: c.c1, c2: at };
    if (e === i) return { c1: at, c2: c.c2 };
    return c;
  });
  return made(p, p.points, curves);
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Where on the line `q` is nearest: its edge, t, and the distance (chord lengths). A curve is searched
 *  on a coarse grid, then narrowed by a golden-section search around the best cell. */
export function nearestOnPath(p: RodPath, q: Point): { edge: number; t: number; d: number } {
  const GRID = 24;
  let best = { edge: 0, t: 0, d: Infinity };
  for (let e = 0; e < p.points.length - 1; e++) {
    const a = p.points[e];
    const b = p.points[e + 1];
    const curve = p.curves[e];
    let t: number;
    if (!curve) {
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const len2 = vx * vx + vy * vy;
      t = len2 > 0 ? clamp(((q.x - a.x) * vx + (q.y - a.y) * vy) / len2, 0, 1) : 0;
    } else {
      const at = (s: number) => dist(cubic(a, curve.c1, curve.c2, b, s), q);
      let cell = 0;
      let least = Infinity;
      for (let k = 0; k <= GRID; k++) {
        const d = at(k / GRID);
        if (d < least) {
          least = d;
          cell = k;
        }
      }
      let lo = Math.max(0, (cell - 1) / GRID);
      let hi = Math.min(1, (cell + 1) / GRID);
      const phi = (Math.sqrt(5) - 1) / 2;
      for (let k = 0; k < 60; k++) {
        const m1 = hi - phi * (hi - lo);
        const m2 = lo + phi * (hi - lo);
        if (at(m1) < at(m2)) hi = m2;
        else lo = m1;
      }
      t = (lo + hi) / 2;
    }
    const d = dist(curve ? cubic(a, curve.c1, curve.c2, b, t) : lerp(a, b, t), q);
    if (d < best.d) best = { edge: e, t, d };
  }
  return best;
}

/** The chord frame of a run in its ARM frame (mm; x out along its bearing from its start, z up): a chord
 *  (len, rise). The chord frame's x runs along the chord and its y is perpendicular to it, up, one chord
 *  length per unit; `toArm`/`toChord` convert both ways. A zero chord collapses everything to its start. */
export function chordFrame(len: number, rise: number): { toArm(q: Point): { x: number; z: number }; toChord(a: { x: number; z: number }): Point } {
  const l2 = len * len + rise * rise;
  return {
    toArm: (q) => ({ x: q.x * len - q.y * rise, z: q.x * rise + q.y * len }),
    toChord: (a) => (l2 > 0 ? { x: (a.x * len + a.z * rise) / l2, y: (a.z * len - a.x * rise) / l2 } : { x: 0, y: 0 }),
  };
}
