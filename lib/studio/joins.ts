// JOIN POINTS — where a drawing may land exactly on another drawing, and the stretch of that other
// drawing's border between two such points (connected drawings, spec
// docs/superpowers/specs/2026-11-20-connected-drawings-design.md §1–§2; EVE-66, ST-9).
//
// A join target is a CLOSED outline. Its join points, strongest first: a corner ■, the middle of a
// side ◆, anywhere on a side ·. A point landed on one is recorded as a JoinRef — which outline,
// which side, how far along it — which is what a drawing closes along.
//
// This slice (EVE-66) offers the venue's walled ROOMS (detectFaces) as targets, for the studio's
// area tool: a stage started on a wall and clicked back onto the same room closes ALONG the room's
// border instead of with a straight chord. Every other target of spec §1.1 is EVE-155. A bowed wall
// reaches here already sampled (Face.boundary), so the stretch is a polyline; its sampled points
// are handed back as `smooth` so a stage keeps the curve.
//
// Pure, no DOM, self-checked: `npm run check:joins`.
import type { Point } from "@/lib/studio/hall";
import { detectFaces, pointInPolygon } from "@/lib/venues/faces";
import { nodeMap, type VenueStructure } from "@/lib/venues/structure";
import { clipToWalls, crossesWalls, WALL_TOUCH_MM } from "@/lib/studio/wall-clip";
import { selfIntersects } from "@/lib/studio/geometry";

export type JoinMark = "corner" | "middle" | "side";

/** A closed outline another drawing may land on. In this slice: a walled room. */
export interface JoinTarget {
  /** The room's node ids, sorted and joined with "|" — the same room gives the same id every read. */
  id: string;
  /** Closed: Face.boundary as it is, a bowed wall's points included. */
  outline: Point[];
  /** Indices into `outline` that are real corners (wall nodes), ascending. */
  corners: number[];
  /** |area| of `outline`, mm² — kept so a pointer move never recomputes it (snapJoin's tie-break). */
  area: number;
}

/** A point on a target: on its side `side` (outline[side] → outline[side + 1]), `t` of the way along. */
export interface JoinRef {
  to: string;
  side: number;
  t: number;
  at: Point;
}

export interface JoinHit {
  p: Point;
  ref: JoinRef;
  mark: JoinMark;
}

const cache = new WeakMap<VenueStructure, JoinTarget[]>();
const key = (p: Point) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;

/** The venue's walled rooms as join targets. Cached per structure object: the plan hands the same
 *  object until the venue changes, so a pointer move rebuilds nothing. */
export function roomTargets(structure: VenueStructure): JoinTarget[] {
  const hit = cache.get(structure);
  if (hit) return hit;
  const nodes = nodeMap(structure);
  const out = detectFaces(structure).map((face) => {
    const at = new Set(face.nodeIds.map((id) => nodes.get(id)).filter((n) => !!n).map((n) => key(n!)));
    const corners = face.boundary.flatMap((p, i) => (at.has(key(p)) ? [i] : []));
    return { id: [...face.nodeIds].sort().join("|"), outline: face.boundary, corners, area: areaAbs(face.boundary) };
  });
  cache.set(structure, out);
  return out;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** The nearest point of segment a→b to p, and how far along it. */
function onSegment(p: Point, a: Point, b: Point): { q: Point; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
  return { q: lerp(a, b, t), t };
}

export function areaAbs(poly: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s / 2);
}

/** The middle of each run between two consecutive corners, by length along the border. */
function middles(t: JoinTarget): JoinRef[] {
  const n = t.outline.length;
  const out: JoinRef[] = [];
  for (let k = 0; k < t.corners.length; k++) {
    const from = t.corners[k];
    const to = t.corners[(k + 1) % t.corners.length];
    const span = ((to - from + n) % n) || n;
    let total = 0;
    for (let j = 0; j < span; j++) total += dist(t.outline[(from + j) % n], t.outline[(from + j + 1) % n]);
    let left = total / 2;
    for (let j = 0; j < span; j++) {
      const i = (from + j) % n;
      const L = dist(t.outline[i], t.outline[(i + 1) % n]);
      if (left <= L || j === span - 1) {
        const tt = L ? Math.min(1, left / L) : 0;
        out.push({ to: t.id, side: i, t: tt, at: lerp(t.outline[i], t.outline[(i + 1) % n], tt) });
        break;
      }
      left -= L;
    }
  }
  return out;
}

const middlesCache = new WeakMap<JoinTarget, JoinRef[]>();
const middlesOf = (t: JoinTarget) => {
  let m = middlesCache.get(t);
  if (!m) middlesCache.set(t, (m = middles(t)));
  return m;
};

/** Where the pointer lands: the nearest corner within `markMm`, else the nearest side middle within
 *  `markMm`, else the nearest point of a side within `sideMm` (spec DECIDE 1). Where targets share a
 *  point the smallest outline wins (DECIDE 18). Null when nothing is in reach. */
export function snapJoin(raw: Point, targets: readonly JoinTarget[], reach: { markMm: number; sideMm: number }): (JoinHit & { target: JoinTarget }) | null {
  const bySize = targets.length > 1 ? [...targets].sort((a, b) => a.area - b.area) : targets;
  let best: (JoinHit & { target: JoinTarget }) | null = null;
  let bestD = Infinity;
  const consider = (target: JoinTarget, ref: JoinRef, mark: JoinMark, d: number) => {
    if (d < bestD) {
      bestD = d;
      best = { p: ref.at, ref, mark, target };
    }
  };
  for (const target of bySize) {
    for (const i of target.corners) consider(target, { to: target.id, side: i, t: 0, at: target.outline[i] }, "corner", dist(raw, target.outline[i]));
  }
  if (best && bestD <= reach.markMm) return best;
  best = null;
  bestD = Infinity;
  for (const target of bySize) for (const m of middlesOf(target)) consider(target, m, "middle", dist(raw, m.at));
  if (best && bestD <= reach.markMm) return best;
  best = null;
  bestD = Infinity;
  for (const target of bySize) {
    const o = target.outline;
    for (let i = 0; i < o.length; i++) {
      const { q, t } = onSegment(raw, o[i], o[(i + 1) % o.length]);
      consider(target, { to: target.id, side: i, t, at: q }, "side", dist(raw, q));
    }
  }
  return best && bestD <= reach.sideMm ? best : null;
}

/** The point a ref names on its target. */
export function joinPoint(target: JoinTarget, ref: JoinRef): Point {
  const o = target.outline;
  return lerp(o[ref.side], o[(ref.side + 1) % o.length], ref.t);
}

/** The border from a to b, both ends included, walking outline indices up (1) or down (-1), with
 *  which of its points are the target's corners. */
function stretch(target: JoinTarget, a: JoinRef, b: JoinRef, way: 1 | -1): { pts: Point[]; corner: boolean[] } {
  if (way === -1) {
    const r = stretch(target, b, a, 1);
    return { pts: r.pts.reverse(), corner: r.corner.reverse() };
  }
  const n = target.outline.length;
  const pa = a.side + a.t;
  let pb = b.side + b.t;
  if (pb <= pa) pb += n;
  const corners = new Set(target.corners);
  const pts: Point[] = [a.at];
  const corner: boolean[] = [a.t === 0 && corners.has(a.side)];
  for (let k = Math.floor(pa) + 1; k < pb; k++) {
    pts.push(target.outline[k % n]);
    corner.push(corners.has(k % n));
  }
  pts.push(b.at);
  corner.push(b.t === 0 && corners.has(b.side));
  return { pts, corner };
}

/** The exact stretch of the target's border between two refs (both included), walking outline
 *  indices up (way 1) or down (way -1). */
export function borderBetween(target: JoinTarget, a: JoinRef, b: JoinRef, way: 1 | -1): Point[] {
  return stretch(target, a, b, way).pts;
}

/** How far p stands from the target's border. */
function toBorder(target: JoinTarget, p: Point): number {
  const o = target.outline;
  let d = Infinity;
  for (let i = 0; i < o.length; i++) d = Math.min(d, dist(p, onSegment(p, o[i], o[(i + 1) % o.length]).q));
  return d;
}

const runLength = (pts: readonly Point[]) => pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0);

/** The drawn corners (`drawn[0]` = start.at, the last = end.at) closed ALONG the target's border
 *  from the end back to the start: the way round with the SHORTER run of wall (EVE-66 D2, as changed
 *  in review — a stage is drawn off the wall it stands against, however much of the room it fills),
 *  the smaller area on a tie; the other way when `flip`. The border's own points that are not
 *  corners — a bowed wall's samples — come back as `smooth` indices. Null when no drawn corner has
 *  left the border (D3: corners clicked along a wall are still just corners), or when a ref is not
 *  on THIS target (its side and t index another outline — startTarget carries a start across). */
export function closeAlong(target: JoinTarget, drawn: readonly Point[], start: JoinRef, end: JoinRef, flip: boolean): { outline: Point[]; smooth: number[] } | null {
  if (start.to !== target.id || end.to !== target.id) return null;
  if (drawn.length < 2 || !drawn.some((p) => toBorder(target, p) > WALL_TOUCH_MM)) return null;
  const ways = ([1, -1] as const).map((way) => {
    const s = stretch(target, end, start, way);
    const inner = s.pts.slice(1, -1);
    const outline = [...drawn, ...inner];
    const smooth = s.corner.slice(1, -1).flatMap((c, i) => (c ? [] : [drawn.length + i]));
    return { outline, smooth, run: runLength(s.pts), area: areaAbs(outline) };
  });
  ways.sort((a, b) => (Math.abs(a.run - b.run) > 1 ? a.run - b.run : a.area - b.area));
  const pick = flip ? ways[1] : ways[0];
  return { outline: pick.outline, smooth: pick.smooth };
}

/** Whether the side from the last corner drawn (`drawn`'s last) reaches a join `at` on a room's wall: not
 *  when it passes THROUGH a wall on its way (a partition between them). Judged without the stage's side
 *  (clipToWalls' `inside`): with it, the very wall the side lands on, met at a slant that leans into the
 *  stage, stopped the side a few millimetres short and the join was lost (QA of PR #105). A wall that
 *  only reaches INTO the drawing is the close's to judge (areaRefusal). */
export function reachesJoin(drawn: readonly Point[], at: Point, walls: readonly (readonly Point[])[]): boolean {
  const last = drawn[drawn.length - 1];
  if (!last || !walls.length) return true;
  const stop = clipToWalls(last, at, walls);
  return Math.hypot(stop.x - at.x, stop.y - at.y) <= 1;
}

/** The outline the area tool commits (the studio canvas's finishArea): every side under a millimetre
 *  dropped, `smooth` carried to the points kept. */
export function tidyOutline(raw: readonly Point[], smooth: readonly number[] = []): { outline: Point[]; smooth: number[] } {
  const keep = raw.flatMap((p, i) => {
    const q = raw[(i + 1) % raw.length];
    return Math.hypot(q.x - p.x, q.y - p.y) > 1 ? [i] : [];
  });
  return { outline: keep.map((i) => raw[i]), smooth: smooth.flatMap((i) => (keep.includes(i) ? [keep.indexOf(i)] : [])) };
}

/** Why the area tool refuses an outline it would commit: its sides cross, or it crosses a wall
 *  (crossesWalls — touching is not crossing). Null when it may be made. */
export function areaRefusal(outline: readonly Point[], walls: readonly (readonly Point[])[]): "crossed" | "wall" | null {
  if (selfIntersects(outline)) return "crossed";
  return walls.length && crossesWalls(outline, walls) ? "wall" : null;
}

/** The room a drawing started at `start` belongs to, and the start as a ref on THAT room: of the
 *  rooms whose border passes through the start, the one its second corner stands in — a start on a
 *  wall two rooms share belongs to the room the drawing goes into. Else the room the ref names. The
 *  ref is always projected afresh onto the room returned: `side`/`t` index one outline only, and the
 *  first snap may have picked the other room (the smaller wins a tie). Null when no room has it. */
export function startTarget(targets: readonly JoinTarget[], start: JoinRef, second: Point): { target: JoinTarget; ref: JoinRef } | null {
  const through = targets.filter((t) => toBorder(t, start.at) <= 1);
  const target = through.find((t) => pointInPolygon(second, t.outline)) ?? targets.find((t) => t.id === start.to);
  const ref = target ? snapJoin(start.at, [target], { markMm: 1, sideMm: 1 })?.ref : undefined;
  return target && ref ? { target, ref } : null;
}

