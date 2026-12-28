// JOIN POINTS — where a drawing may land exactly on another drawing, and the stretch of that other
// drawing's border between two such points (connected drawings, spec
// docs/superpowers/specs/2026-11-20-connected-drawings-design.md §1–§2; EVE-66, ST-9; EVE-155).
//
// A join target is any outline on a canvas — a walled room, a wall standing in no room, a traced
// zone, a venue feature, a stage, a catalog shape, a front shape's face, the חזית floor line —
// closed or open, its curves EXACT (each bowed side its own cubic, never samples). Its join points,
// strongest first (DECIDE 1): a corner ■, a mark — the middle of a side ◆ or a round shape's quarter
// point ● — and anywhere on a side ·. A point landed on one is recorded as a JoinRef (which outline,
// which side, how far along it in the side's OWN parameter — the chord fraction on a straight side,
// the bezier's on a bowed one), which is what a drawing closes along.
//
// What is a corner and what is a mark is read off the outline by ONE builder (outlineTarget):
//   - a corner where the outline turns by CORNER_DEG or more (a straight-to-straight joint always is;
//     a room's and a wall's nodes are given as corners);
//   - a quarter point ● where two CURVED sides meet smoothly (a circle's and an ellipse's four, a half
//     circle's apex — footprintOutlines builds them so);
//   - a middle ◆ for every RUN between two breaks (a corner, or a smooth joint where a straight side
//     meets a curved one — a rounded corner's tangent points) with no quarter point inside it: a
//     straight side's middle, a bowed side's, a rounded corner's (spec §1);
//   - an outline given as SAMPLES with `smooth` indices (a stage) has its corners where it is not
//     smooth, a middle per run, and — a ring with no corner at all — its quarter points at its
//     extremes along its own axes.
//
// The canvases list their targets through lib/venues/join-targets.ts, lib/studio/sketch-joins.ts and
// lib/catalog/shape-joins.ts, cached per source object; PlanCanvas reads them through a lazy getter
// once per gesture and indexes them (joinIndex) — a pointer move asks the index for the few sides in
// reach and rebuilds nothing (.claude/rules/plan-canvas.md).
//
// Pure, no DOM, self-checked: `npm run check:joins`.
import type { EdgeCurve, Point } from "@/lib/studio/hall";
import { detectFaces, pointInPolygon } from "@/lib/venues/faces";
import { nodeMap, type VenueStructure, type Wall } from "@/lib/venues/structure";
import { clipToWalls, crossesWalls, WALL_TOUCH_MM } from "@/lib/studio/wall-clip";
import { absoluteControlPoints, cubicAt, cubicWindow, selfIntersects, type Cubic } from "@/lib/studio/geometry";

export type JoinMark = "corner" | "middle" | "quarter" | "side";

/** What a target is — read only by the pill's words (joinWords). */
export type JoinKind = "room" | "wall" | "zone" | "feature" | "stage" | "shape" | "face" | "floor" | "thing";

/** A point on a target: on its side `side` (outline[side] → outline[side + 1]), at the side's own
 *  parameter `t` (0 at its start, 1 at its end). */
export interface JoinRef {
  to: string;
  side: number;
  t: number;
  at: Point;
}

/** A middle ◆ or a quarter point ● of a target. */
export interface JoinMarkRef {
  mark: "middle" | "quarter";
  ref: JoinRef;
}

/** An outline another drawing may land on. */
export interface JoinTarget {
  /** The same thing gives the same id every read (a room: its node ids, sorted, joined with "|"). */
  id: string;
  kind: JoinKind;
  /** Its name, when it has one — the pill says "פינה של ורדה". */
  label?: string;
  /** Its vertices, in order. */
  outline: Point[];
  /** Per side, a bowed side's cubic in ABSOLUTE control points [a, c1, c2, b]; null = straight.
   *  Absent = every side straight. */
  curves?: (Cubic | null)[];
  /** Closed: the last vertex joins the first. Open (a wall in no room, the floor line): it does not. */
  closed: boolean;
  /** Indices into `outline` that are corners ■, ascending. */
  corners: number[];
  /** Its middles ◆ and quarter points ●. */
  marks: JoinMarkRef[];
  /** No corner, and quarter points: a circle, an ellipse, a disc — its side is its rim. */
  round?: boolean;
  /** What else it takes besides its corners (a sail's tie takes a thing's corners only). Absent = all. */
  offers?: { marks?: boolean; sides?: boolean };
  /** What it is drawn from — node ids, a feature id. `JoinReach.skip` names one of these. */
  uses?: readonly string[];
  /** |area|, mm² (0 when open) — kept so a pointer move never recomputes it (the tie-break). */
  area: number;
}

export interface JoinHit {
  p: Point;
  ref: JoinRef;
  mark: JoinMark;
}

export type TargetHit = JoinHit & { target: JoinTarget };

/** How far a corner or a mark pulls, and how far a side (mm, at the canvas's zoom); `skip` leaves out
 *  a target by its id or by anything it `uses` (the outline being edited, the corner being dragged). */
export interface JoinReach {
  markMm: number;
  sideMm: number;
  skip?: string;
}

/** DECIDE 1's reach in screen px: a corner or a mark pulls from 10 px, a side from 6. */
export const JOIN_MARK_PX = 10;
export const JOIN_SIDE_PX = 6;

/** Under this many degrees between the side arriving and the side leaving, a vertex is no corner. */
const CORNER_DEG = 2;

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;

export function areaAbs(poly: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s / 2);
}

// ── a target's sides ─────────────────────────────────────────────────────────────────────────────

const sideCount = (t: Pick<JoinTarget, "closed" | "outline">) => (t.closed ? t.outline.length : Math.max(0, t.outline.length - 1));
const endOf = (t: Pick<JoinTarget, "outline">, i: number) => t.outline[(i + 1) % t.outline.length];

function sidePoint(t: Pick<JoinTarget, "outline" | "curves">, i: number, u: number): Point {
  const c = t.curves?.[i];
  return c ? cubicAt(c, u) : lerp(t.outline[i], endOf(t, i), u);
}

/** The nearest point of segment a→b to p, and how far along it. */
function onSegment(p: Point, a: Point, b: Point): { q: Point; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
  return { q: lerp(a, b, t), t };
}

/** The nearest point of a cubic to p: 24 samples, then a ternary search on the best bracket. */
function onCubic(p: Point, c: Cubic): { q: Point; t: number } {
  const N = 24;
  const d2 = (u: number) => {
    const q = cubicAt(c, u);
    return (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
  };
  let best = 0;
  let bestD = d2(0);
  for (let k = 1; k <= N; k++) {
    const d = d2(k / N);
    if (d < bestD) {
      bestD = d;
      best = k / N;
    }
  }
  let lo = Math.max(0, best - 1 / N);
  let hi = Math.min(1, best + 1 / N);
  for (let k = 0; k < 28; k++) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    if (d2(m1) < d2(m2)) hi = m2;
    else lo = m1;
  }
  const t = (lo + hi) / 2;
  return { q: cubicAt(c, t), t };
}

function nearestOnSide(t: Pick<JoinTarget, "outline" | "curves">, i: number, p: Point): { q: Point; t: number } {
  const c = t.curves?.[i];
  return c ? onCubic(p, c) : onSegment(p, t.outline[i], endOf(t, i));
}

/** The direction a side leaves its start (end 0) or arrives at its end (end 1) — a handle sitting on
 *  its end point answers with the next control point that is not. */
function tangent(t: Pick<JoinTarget, "outline" | "curves">, i: number, end: 0 | 1): Point {
  const c = t.curves?.[i];
  const a = t.outline[i];
  const b = endOf(t, i);
  if (!c) return sub(b, a);
  const tries = end === 0 ? [sub(c[1], c[0]), sub(c[2], c[0]), sub(c[3], c[0])] : [sub(c[3], c[2]), sub(c[3], c[1]), sub(c[3], c[0])];
  return tries.find((v) => Math.hypot(v.x, v.y) > 1e-6) ?? sub(b, a);
}

const turnDeg = (u: Point, v: Point) => {
  const lu = Math.hypot(u.x, u.y);
  const lv = Math.hypot(v.x, v.y);
  if (lu < 1e-9 || lv < 1e-9) return 180;
  return (Math.abs(Math.atan2(cross(u, v), u.x * v.x + u.y * v.y)) * 180) / Math.PI;
};

/** A side's arc length at 33 even steps of its parameter (two entries for a straight side). */
function lengthTable(t: Pick<JoinTarget, "outline" | "curves">, i: number): number[] {
  const c = t.curves?.[i];
  if (!c) return [0, dist(t.outline[i], endOf(t, i))];
  const out = [0];
  let prev = c[0];
  for (let k = 1; k <= 32; k++) {
    const q = cubicAt(c, k / 32);
    out.push(out[k - 1] + dist(prev, q));
    prev = q;
  }
  return out;
}

/** The side's parameter at arc length `l` from its start. */
function paramAt(table: number[], l: number): number {
  const steps = table.length - 1;
  const total = table[steps];
  if (!(total > 0) || l <= 0) return 0;
  if (l >= total) return 1;
  let k = 0;
  while (k < steps - 1 && table[k + 1] < l) k++;
  const span = table[k + 1] - table[k];
  return (k + (span > 0 ? (l - table[k]) / span : 0)) / steps;
}

/** The outline as a polygon — each bowed side cut into 16 chords — for areas and point-in-polygon. */
function flatOf(t: Pick<JoinTarget, "outline" | "curves" | "closed">): Point[] {
  const out: Point[] = [];
  const n = sideCount(t);
  for (let i = 0; i < n; i++) {
    out.push(t.outline[i]);
    const c = t.curves?.[i];
    if (c) for (let k = 1; k < 16; k++) out.push(cubicAt(c, k / 16));
  }
  if (!t.closed && t.outline.length) out.push(t.outline[t.outline.length - 1]);
  return out;
}

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** What a target's sides need for a query, worked out once per target object. */
interface Geo {
  boxes: Box[];
  cornerSet: Set<number>;
  flat: Point[];
}
const geoCache = new WeakMap<JoinTarget, Geo>();
function geoOf(t: JoinTarget): Geo {
  let g = geoCache.get(t);
  if (g) return g;
  const boxes: Box[] = [];
  for (let i = 0; i < sideCount(t); i++) {
    const pts = t.curves?.[i] ?? [t.outline[i], endOf(t, i)];
    boxes.push({ minX: Math.min(...pts.map((p) => p.x)), minY: Math.min(...pts.map((p) => p.y)), maxX: Math.max(...pts.map((p) => p.x)), maxY: Math.max(...pts.map((p) => p.y)) });
  }
  g = { boxes, cornerSet: new Set(t.corners), flat: flatOf(t) };
  geoCache.set(t, g);
  return g;
}

const boxDist = (b: Box, p: Point) => Math.hypot(Math.max(b.minX - p.x, 0, p.x - b.maxX), Math.max(b.minY - p.y, 0, p.y - b.maxY));

// ── building a target ────────────────────────────────────────────────────────────────────────────

export interface OutlineInput {
  id: string;
  kind: JoinKind;
  label?: string;
  outline: readonly Point[];
  /** Per side, its bow as EdgeCurve offsets (lib/studio/hall.ts). */
  edgeCurves?: readonly (EdgeCurve | null | undefined)[];
  /** Absent = closed. */
  closed?: boolean;
  /** Given: exactly these vertices are corners (a room's nodes). */
  corners?: readonly number[];
  /** Given: the outline is SAMPLES and these vertices lie on a curve (a stage's `smooth`). */
  smooth?: readonly number[];
  /** The outline's own frame, degrees — where a ring of samples has its quarter points. */
  frameDeg?: number;
  offers?: JoinTarget["offers"];
  uses?: readonly string[];
}

export function outlineTarget(input: OutlineInput): JoinTarget {
  const outline = input.outline.map((p) => ({ x: p.x, y: p.y }));
  const n = outline.length;
  const closed = input.closed !== false && n >= 3;
  const sides = closed ? n : Math.max(0, n - 1);
  const curves = input.edgeCurves?.some(Boolean)
    ? Array.from({ length: sides }, (_, i): Cubic | null => {
        const e = input.edgeCurves?.[i];
        if (!e) return null;
        const a = outline[i];
        const b = outline[(i + 1) % n];
        const { c1, c2 } = absoluteControlPoints(a, b, e);
        return [a, c1, c2, b];
      })
    : undefined;
  const shape = { outline, curves, closed };
  const curved = (i: number) => !!curves?.[((i % sides) + sides) % sides];
  const isEnd = (k: number) => !closed && (k === 0 || k === n - 1);

  let corners: number[];
  const quarters: number[] = [];
  const breaks = new Set<number>();
  const smooth = input.smooth ? new Set(input.smooth) : null;
  if (input.corners) {
    corners = [...new Set(input.corners)].filter((k) => k >= 0 && k < n).sort((a, b) => a - b);
    corners.forEach((k) => breaks.add(k));
  } else if (smooth) {
    corners = outline.flatMap((_, k) => (isEnd(k) || !smooth.has(k) ? [k] : []));
    corners.forEach((k) => breaks.add(k));
  } else {
    corners = [];
    for (let k = 0; k < n; k++) {
      if (isEnd(k)) {
        corners.push(k);
        breaks.add(k);
        continue;
      }
      if (!closed && (k === 0 || k >= n - 1)) continue;
      const prev = (k - 1 + n) % n;
      if (!curved(prev) && !curved(k)) {
        corners.push(k);
        breaks.add(k);
        continue;
      }
      if (turnDeg(tangent(shape, prev, 1), tangent(shape, k, 0)) >= CORNER_DEG) {
        corners.push(k);
        breaks.add(k);
      } else if (curved(prev) && curved(k)) quarters.push(k);
      else breaks.add(k); // a straight side meeting a curved one smoothly: a run ends here, unmarked
    }
  }

  const marks: JoinMarkRef[] = [];
  const quarterSet = new Set(quarters);
  const ref = (side: number, t: number): JoinRef => ({ to: input.id, side, t, at: sidePoint(shape, side, t) });
  const middleOf = (from: number, count: number) => {
    const tables = Array.from({ length: count }, (_, j) => lengthTable(shape, (from + j) % n));
    const total = tables.reduce((s, tb) => s + tb[tb.length - 1], 0);
    let left = total / 2;
    for (let j = 0; j < count; j++) {
      const L = tables[j][tables[j].length - 1];
      if (left <= L || j === count - 1) {
        marks.push({ mark: "middle", ref: ref((from + j) % n, paramAt(tables[j], left)) });
        return;
      }
      left -= L;
    }
  };
  const breakList = [...breaks].sort((a, b) => a - b);
  if (sides > 0) {
    if (!breakList.length) {
      // A closed loop with no corner and no straight side: a round thing. Its quarter points are its
      // marks; a ring of SAMPLES takes them at its extremes along its own axes.
      if (!quarters.length && smooth && closed) {
        const f = ((input.frameDeg ?? 0) * Math.PI) / 180;
        const u = { x: Math.cos(f), y: Math.sin(f) };
        const v = { x: -Math.sin(f), y: Math.cos(f) };
        for (const d of [u, { x: -u.x, y: -u.y }, v, { x: -v.x, y: -v.y }]) {
          let best = 0;
          for (let k = 1; k < n; k++) if (outline[k].x * d.x + outline[k].y * d.y > outline[best].x * d.x + outline[best].y * d.y) best = k;
          if (!quarterSet.has(best)) {
            quarterSet.add(best);
            quarters.push(best);
          }
        }
      }
    } else {
      const runs = closed ? breakList.length : breakList.length - 1;
      for (let r = 0; r < runs; r++) {
        const from = breakList[r];
        const to = r + 1 < breakList.length ? breakList[r + 1] : breakList[0] + n;
        const count = to - from;
        if (count <= 0) continue;
        let quarterInside = false;
        for (let k = from + 1; k < to; k++) if (quarterSet.has(k % n)) quarterInside = true;
        if (!quarterInside) middleOf(from, count);
      }
    }
  }
  for (const k of [...quarters].sort((a, b) => a - b)) marks.push({ mark: "quarter", ref: { to: input.id, side: k, t: 0, at: outline[k] } });

  const target: JoinTarget = {
    id: input.id,
    kind: input.kind,
    ...(input.label ? { label: input.label } : {}),
    outline,
    ...(curves ? { curves } : {}),
    closed,
    corners,
    marks,
    ...(closed && !corners.length && quarters.length ? { round: true } : {}),
    ...(input.offers ? { offers: input.offers } : {}),
    ...(input.uses ? { uses: input.uses } : {}),
    area: closed ? areaAbs(flatOf(shape)) : 0,
  };
  return target;
}

/** A drawn thing's outlines (footprintOutlines' pieces, in its own frame) as targets, placed at `at`,
 *  turned `rotationDeg` (and mirrored and scaled as a placed item is). One target per piece; a thing
 *  of several pieces names them `<id>#<k>`, and each `uses` the thing's id. */
export function piecesTargets(
  id: string,
  kind: JoinKind,
  pieces: readonly { outline: readonly Point[]; edgeCurves?: readonly (EdgeCurve | null)[]; open?: boolean }[],
  at: Point,
  rotationDeg = 0,
  opts: { mirrored?: boolean; scale?: number; label?: string; uses?: readonly string[]; offers?: JoinTarget["offers"] } = {},
): JoinTarget[] {
  const th = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  const k = opts.scale ?? 1;
  const lin = (p: Point): Point => {
    const x = (opts.mirrored ? -p.x : p.x) * k;
    const y = p.y * k;
    return { x: x * cos - y * sin, y: x * sin + y * cos };
  };
  return pieces
    .filter((pc) => pc.outline.length >= 2)
    .map((pc, j) =>
      outlineTarget({
        id: pieces.length > 1 ? `${id}#${j}` : id,
        kind,
        ...(opts.label ? { label: opts.label } : {}),
        outline: pc.outline.map((p) => {
          const q = lin(p);
          return { x: at.x + q.x, y: at.y + q.y };
        }),
        ...(pc.edgeCurves ? { edgeCurves: pc.edgeCurves.map((c) => (c ? { c1: lin(c.c1), c2: lin(c.c2) } : null)) } : {}),
        closed: !pc.open,
        frameDeg: rotationDeg,
        uses: opts.uses ?? [id],
        ...(opts.offers ? { offers: opts.offers } : {}),
      }),
    );
}

// ── the venue's walled rooms ─────────────────────────────────────────────────────────────────────

const roomCache = new WeakMap<VenueStructure, JoinTarget[]>();

/** The venue's walled rooms as join targets: ONE target each (DECIDE 17), its corners the wall nodes,
 *  each side the wall's own curve, turned to the way the room walks it. Cached per structure object:
 *  the plan hands the same object until the venue changes, so a pointer move rebuilds nothing. */
export function roomTargets(structure: VenueStructure): JoinTarget[] {
  const hit = roomCache.get(structure);
  if (hit) return hit;
  const nodes = nodeMap(structure);
  const between = new Map<string, Wall>();
  for (const w of structure.walls) {
    between.set(`${w.a}>${w.b}`, w);
    between.set(`${w.b}>${w.a}`, w);
  }
  const out = detectFaces(structure).map((face) => {
    const ids = face.nodeIds;
    const outline = ids.map((id) => ({ x: nodes.get(id)!.x, y: nodes.get(id)!.y }));
    const edgeCurves = ids.map((id, i) => {
      const w = between.get(`${id}>${ids[(i + 1) % ids.length]}`);
      if (!w?.curve) return null;
      // Stored a → b, c1 an offset from a and c2 from b: walked b → a they trade places.
      return w.a === id ? w.curve : { c1: w.curve.c2, c2: w.curve.c1 };
    });
    return outlineTarget({ id: [...ids].sort().join("|"), kind: "room", outline, edgeCurves, corners: ids.map((_, i) => i), uses: ids });
  });
  roomCache.set(structure, out);
  return out;
}

// ── the index ────────────────────────────────────────────────────────────────────────────────────

/** The targets of one canvas, their sides bucketed in a grid by their boxes (control points in) — what
 *  a pointer move asks, built once per gesture. */
export interface JoinIndex {
  readonly targets: readonly JoinTarget[];
  readonly cell: number;
  readonly grid: Map<string, number[]>;
  /** Flat pairs: entry e is target entries[2e], side entries[2e + 1]. */
  readonly entries: number[];
}

const indexCache = new WeakMap<readonly JoinTarget[], JoinIndex>();
/** A box the grid can hold: a NaN or infinite one (a broken outline) would size the cells to nothing
 *  or walk cells forever. Left out of the index; a plain list still sees it. */
const finiteBox = (b: Box) => Number.isFinite(b.minX) && Number.isFinite(b.minY) && Number.isFinite(b.maxX) && Number.isFinite(b.maxY);

export function joinIndex(targets: readonly JoinTarget[]): JoinIndex {
  const hit = indexCache.get(targets);
  if (hit) return hit;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const t of targets)
    for (const b of geoOf(t).boxes) {
      if (!finiteBox(b)) continue;
      minX = Math.min(minX, b.minX);
      minY = Math.min(minY, b.minY);
      maxX = Math.max(maxX, b.maxX);
      maxY = Math.max(maxY, b.maxY);
    }
  const extent = Number.isFinite(minX) ? Math.max(maxX - minX, maxY - minY) : 0;
  const cell = Math.max(250, extent / 48);
  const grid = new Map<string, number[]>();
  const entries: number[] = [];
  targets.forEach((t, ti) =>
    geoOf(t).boxes.forEach((b, si) => {
      if (!finiteBox(b)) return;
      const e = entries.length / 2;
      entries.push(ti, si);
      for (let cx = Math.floor(b.minX / cell); cx <= Math.floor(b.maxX / cell); cx++)
        for (let cy = Math.floor(b.minY / cell); cy <= Math.floor(b.maxY / cell); cy++) {
          const key = `${cx},${cy}`;
          const list = grid.get(key);
          if (list) list.push(e);
          else grid.set(key, [e]);
        }
    }),
  );
  const index: JoinIndex = { targets, cell, grid, entries };
  indexCache.set(targets, index);
  return index;
}

const isIndex = (x: readonly JoinTarget[] | JoinIndex): x is JoinIndex => !Array.isArray(x) && "grid" in x;

/** The (target, sides) in reach of `p` — every side of every target for a plain list. */
function candidates(src: readonly JoinTarget[] | JoinIndex, p: Point, r: number): { ti: number; t: JoinTarget; sides: number[] | null }[] {
  if (!isIndex(src)) return src.map((t, ti) => ({ ti, t, sides: null }));
  // An unbounded reach (or a NaN pointer) would walk cells forever: every side of every target.
  if (!Number.isFinite(r) || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return src.targets.map((t, ti) => ({ ti, t, sides: null }));
  const seen = new Map<number, Set<number>>();
  const { cell, grid, entries } = src;
  for (let cx = Math.floor((p.x - r) / cell); cx <= Math.floor((p.x + r) / cell); cx++)
    for (let cy = Math.floor((p.y - r) / cell); cy <= Math.floor((p.y + r) / cell); cy++) {
      const list = grid.get(`${cx},${cy}`);
      if (!list) continue;
      for (const e of list) {
        const ti = entries[2 * e];
        let s = seen.get(ti);
        if (!s) seen.set(ti, (s = new Set()));
        s.add(entries[2 * e + 1]);
      }
    }
  return [...seen].map(([ti, s]) => ({ ti, t: src.targets[ti], sides: [...s] }));
}

/** Where the pointer lands: the nearest corner within `markMm`, else the nearest mark (a middle, a
 *  quarter point) within `markMm`, else the nearest point of a side within `sideMm` (DECIDE 1). Where
 *  targets share a point the smallest outline wins (DECIDE 18; an open one loses to a closed one).
 *  A plain list and its index answer alike. Null when nothing is in reach. */
export function snapJoin(raw: Point, targets: readonly JoinTarget[] | JoinIndex, reach: JoinReach): TargetHit | null {
  const r = Math.max(reach.markMm, reach.sideMm);
  const list = candidates(targets, raw, r).flatMap(({ ti, t, sides }) => {
    if (reach.skip !== undefined && (t.id === reach.skip || t.uses?.includes(reach.skip))) return [];
    const g = geoOf(t);
    const near = (sides ?? g.boxes.map((_, i) => i)).filter((i) => boxDist(g.boxes[i], raw) <= r);
    return near.length ? [{ ti, t, g, near }] : [];
  });
  let best: TargetHit | null = null;
  let key: [number, number, number, number] = [Infinity, Infinity, Infinity, Infinity];
  const consider = (t: JoinTarget, ti: number, idx: number, ref: JoinRef, mark: JoinMark, d: number) => {
    const k: [number, number, number, number] = [d, t.closed ? t.area : Infinity, ti, idx];
    const better = d < key[0] - 1e-6 || (Math.abs(d - key[0]) <= 1e-6 && (k[1] < key[1] || (k[1] === key[1] && (k[2] < key[2] || (k[2] === key[2] && k[3] < key[3])))));
    if (!better) return;
    key = k;
    best = { p: ref.at, ref, mark, target: t };
  };
  for (const { ti, t, g, near } of list) {
    const n = t.outline.length;
    for (const i of near)
      for (const v of [i, (i + 1) % n]) {
        if (!g.cornerSet.has(v)) continue;
        const side = !t.closed && v === n - 1 ? v - 1 : v;
        consider(t, ti, v, { to: t.id, side, t: side === v ? 0 : 1, at: t.outline[v] }, "corner", dist(raw, t.outline[v]));
      }
  }
  if (best && key[0] <= reach.markMm) return best;
  best = null;
  key = [Infinity, Infinity, Infinity, Infinity];
  for (const { ti, t, near } of list) {
    if (t.offers?.marks === false) continue;
    const sides = new Set(near);
    t.marks.forEach((m, k) => {
      if (sides.has(m.ref.side) || (m.mark === "quarter" && sides.has((m.ref.side - 1 + t.outline.length) % t.outline.length))) consider(t, ti, k, m.ref, m.mark, dist(raw, m.ref.at));
    });
  }
  if (best && key[0] <= reach.markMm) return best;
  best = null;
  key = [Infinity, Infinity, Infinity, Infinity];
  for (const { ti, t, near } of list) {
    if (t.offers?.sides === false) continue;
    for (const i of near) {
      const { q, t: u } = nearestOnSide(t, i, raw);
      consider(t, ti, i, { to: t.id, side: i, t: u, at: q }, "side", dist(raw, q));
    }
  }
  return best && key[0] <= reach.sideMm ? best : null;
}

/** The point a ref names on its target. */
export function joinPoint(target: Pick<JoinTarget, "outline" | "curves">, ref: Pick<JoinRef, "side" | "t">): Point {
  return sidePoint(target, ref.side, ref.t);
}

// ── the stretch between two refs ─────────────────────────────────────────────────────────────────

interface Stretch {
  points: Point[];
  /** Per piece (points[i] → points[i + 1]), its cubic in absolute control points, or null. */
  cubics: (Cubic | null)[];
  /** Per point: is it one of the target's corners. */
  corner: boolean[];
}

function stretch(target: JoinTarget, a: JoinRef, b: JoinRef, way: 1 | -1): Stretch {
  const n = target.outline.length;
  const pa = a.side + a.t;
  let pb = b.side + b.t;
  if (way === -1 || (!target.closed && pb < pa)) {
    if (way === 1 || target.closed || pb > pa) {
      const r = stretch(target, b, a, 1);
      return { points: r.points.reverse(), cubics: r.cubics.reverse().map((c) => (c ? ([c[3], c[2], c[1], c[0]] as Cubic) : null)), corner: r.corner.reverse() };
    }
  }
  if (target.closed && pb <= pa) pb += n;
  const corners = geoOf(target).cornerSet;
  const isCornerAt = (pos: number) => Math.abs(pos - Math.round(pos)) < 1e-9 && corners.has(((Math.round(pos) % n) + n) % n);
  const points: Point[] = [a.at];
  const cubics: (Cubic | null)[] = [];
  const corner: boolean[] = [isCornerAt(pa)];
  for (let j = Math.floor(pa); j < pb; j++) {
    const lo = Math.max(pa, j);
    const hi = Math.min(pb, j + 1);
    if (hi - lo < 1e-12) continue;
    const side = j % n;
    const c = target.curves?.[side];
    const end = hi === pb ? b.at : sidePoint(target, side, hi - j);
    cubics.push(c ? cubicWindow(c, lo - j, hi - j) : null);
    points.push(end);
    corner.push(isCornerAt(hi));
  }
  return { points, cubics, corner };
}

/** The exact stretch of the target's border between two refs (both included), walking its sides up
 *  (way 1) or down (way -1): its points and, per piece, its curve as EdgeCurve offsets — the end
 *  sides cut by cubicWindow, so a bowed side keeps its curve. */
export function borderBetween(target: JoinTarget, a: JoinRef, b: JoinRef, way: 1 | -1): { points: Point[]; curves: (EdgeCurve | null)[] } {
  const s = stretch(target, a, b, way);
  return {
    points: s.points,
    curves: s.cubics.map((c, i) => (c ? { c1: sub(c[1], s.points[i]), c2: sub(c[2], s.points[i + 1]) } : null)),
  };
}

/** A stretch cut into chords — 12 to a curved piece, as the faces sample a bowed wall — with which of
 *  its points are corners. */
function flatStretch(s: Stretch): { pts: Point[]; corner: boolean[] } {
  const pts: Point[] = [s.points[0]];
  const corner: boolean[] = [s.corner[0]];
  s.cubics.forEach((c, i) => {
    if (c)
      for (let k = 1; k < 12; k++) {
        pts.push(cubicAt(c, k / 12));
        corner.push(false);
      }
    pts.push(s.points[i + 1]);
    corner.push(s.corner[i + 1]);
  });
  return { pts, corner };
}

/** How far p stands from the target's border. */
function toBorder(target: JoinTarget, p: Point): number {
  let d = Infinity;
  for (let i = 0; i < sideCount(target); i++) d = Math.min(d, dist(p, nearestOnSide(target, i, p).q));
  return d;
}

const runLength = (pts: readonly Point[]) => pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0);

/** The drawn corners (`drawn[0]` = start.at, the last = end.at) closed ALONG the target's border
 *  from the end back to the start: the way round with the SHORTER run of wall (EVE-66 D2, as changed
 *  in review — a stage is drawn off the wall it stands against, however much of the room it fills),
 *  the smaller area on a tie; the other way when `flip`. The border's own points that are not
 *  corners — a bowed wall's chords — come back as `smooth` indices. Null when no drawn corner has
 *  left the border (D3: corners clicked along a wall are still just corners), or when a ref is not
 *  on THIS target (its side and t index another outline — startTarget carries a start across). */
export function closeAlong(target: JoinTarget, drawn: readonly Point[], start: JoinRef, end: JoinRef, flip: boolean): { outline: Point[]; smooth: number[] } | null {
  if (start.to !== target.id || end.to !== target.id || !target.closed) return null;
  if (drawn.length < 2 || !drawn.some((p) => toBorder(target, p) > WALL_TOUCH_MM)) return null;
  const ways = ([1, -1] as const).map((way) => {
    const s = flatStretch(stretch(target, end, start, way));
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
  const through = targets.filter((t) => t.closed && toBorder(t, start.at) <= 1);
  const target = through.find((t) => pointInPolygon(second, geoOf(t).flat)) ?? targets.find((t) => t.id === start.to);
  const ref = target ? snapJoin(start.at, [target], { markMm: 1, sideMm: 1 })?.ref : undefined;
  return target && ref ? { target, ref } : null;
}

/** Where the area tool's next corner lands (DECIDE 18): on the target the drawing STARTED on whenever
 *  that is in reach — the close needs a ref on it — else on any other drawing. */
export function landingOrder<H>(started: H | null, any: H | null): H | null {
  return started ?? any;
}

/** A side hit taken while an angle lock holds (a wall run held to 5° steps): where the held line from
 *  `from` through `through` crosses that side, if it crosses it within `reachMm` of the raw pointer —
 *  so a run held level that ends on a wall stays level. Null for a bowed side or no crossing in reach:
 *  the hit's own point stands. */
export function lockOnto(hit: TargetHit, from: Point, through: Point, raw: Point, reachMm: number): Point | null {
  const t = hit.target;
  const i = hit.ref.side;
  if (hit.mark !== "side" || t.curves?.[i]) return null;
  const a = t.outline[i];
  const b = endOf(t, i);
  const d = sub(through, from);
  const e = sub(b, a);
  const den = cross(d, e);
  if (Math.abs(den) < 1e-9 * (Math.hypot(d.x, d.y) * Math.hypot(e.x, e.y) || 1)) return null;
  const w = sub(a, from);
  const s = cross(w, e) / den;
  const u = cross(w, d) / den;
  if (s <= 0 || u < -1e-9 || u > 1 + 1e-9) return null;
  const q = { x: from.x + d.x * s, y: from.y + d.y * s };
  return dist(q, raw) <= reachMm ? q : null;
}

/** What the pill under the marker says: the mark, and whose it is ("פינה של ורדה"). */
export function joinWords(hit: TargetHit): string {
  const t = hit.target;
  const wallish = t.kind === "room" || t.kind === "wall";
  const word =
    hit.mark === "corner"
      ? "פינה"
      : hit.mark === "middle"
        ? wallish
          ? "אמצע הקיר"
          : "אמצע הצלע"
        : hit.mark === "quarter"
          ? "נקודת רבע"
          : t.kind === "floor"
            ? "על הרצפה"
            : wallish
              ? "על הקיר"
              : t.round
                ? "על ההיקף"
                : "על הצלע";
  return t.label ? `${word} של ${t.label}` : word;
}

// ── closing along what a drawing started on, and growing it (spec §2–§3; EVE-157) ────────────────

/** A closed outline with its curves exact: per side (outline[i] → outline[i + 1], the last back to the
 *  first) its cubic in absolute control points, or null for a straight side. */
export interface CurvedOutline {
  outline: Point[];
  cubics: (Cubic | null)[];
}

/** What a drawing closed along a target makes (closeJoined). */
export interface JoinedClose extends CurvedOutline {
  /** The target the drawing started on and closed along. */
  on: JoinTarget;
  /** The other targets it followed between two clicks in a row on each (a bridge, DECIDE 4), in order. */
  via: JoinTarget[];
  /** Whether the drawn piece stands OUTSIDE what it started on — a terrace off a hall, a bridge
   *  between two circles. Only then is there anything to grow (a zone drawn inside its room is not). */
  outside: boolean;
  /** Why it may not be made (DECIDE 5): its sides cross, a drawn side enters what it joins, or a
   *  piece drawn INSIDE what it started on has a drawn side that leaves it (EVE-207). */
  refusal: "crossed" | "enters" | "leaves" | null;
  /** What an "enters" or a "leaves" is about, for the host's words: the drawing entered (`on`, or one
   *  it bridged), or `on` that a piece inside it leaves. Null otherwise. */
  against: JoinTarget | null;
}

/** A point is ON a border within this much — the landing put it there exactly, give or take rounding. */
const ON_MM = 1;
const boxCache = new WeakMap<JoinTarget, Box>();
/** Its outline's box — so a pointer move asks the exact distance of few targets. The union of its
 *  sides' control-point boxes (a curve stays inside its control points' hull): the sampled outline
 *  cut a bulge's tip short, by more than ON_MM on a big lopsided curve (EVE-207). */
function boxOfTarget(t: JoinTarget) {
  let b = boxCache.get(t);
  if (!b) {
    b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const s of geoOf(t).boxes) {
      b.minX = Math.min(b.minX, s.minX);
      b.minY = Math.min(b.minY, s.minY);
      b.maxX = Math.max(b.maxX, s.maxX);
      b.maxY = Math.max(b.maxY, s.maxY);
    }
    boxCache.set(t, b);
  }
  return b;
}
const onBorder = (t: JoinTarget, p: Point) => {
  const b = boxOfTarget(t);
  if (p.x < b.minX - ON_MM - 1 || p.x > b.maxX + ON_MM + 1 || p.y < b.minY - ON_MM - 1 || p.y > b.maxY + ON_MM + 1) return false;
  return toBorder(t, p) <= ON_MM;
};

/** The closed targets whose border passes through `p` (a drawing's first point), smallest first —
 *  what closeJoined starts from. A host asks once per first point, not per pointer move. */
export function closeTargetsAt(targets: readonly JoinTarget[], p: Point): JoinTarget[] {
  return targets.filter((t) => t.closed && onBorder(t, p)).sort((a, b) => a.area - b.area);
}

/** Whether the drawing so far follows another closed drawing between two clicks in a row (a bridge,
 *  DECIDE 4) — one that is not what it started on. The shape editor's default for "איחוד" (DECIDE 7). */
export function bridgesIn(targets: readonly JoinTarget[], drawn: readonly Point[], starts: readonly JoinTarget[]): boolean {
  for (let i = 1; i + 1 < drawn.length; i++) {
    const p = drawn[i];
    const q = drawn[i + 1];
    if (dist(p, q) <= ON_MM) continue;
    if (targets.some((t) => t.closed && !starts.includes(t) && onBorder(t, p) && onBorder(t, q))) return true;
  }
  return false;
}

/** An SVG path (plan mm) of a closed curved outline — the close's preview. */
export function curvedPath(c: CurvedOutline): string {
  const n = c.outline.length;
  if (!n) return "";
  const f = (p: Point) => `${Math.round(p.x * 10) / 10} ${Math.round(p.y * 10) / 10}`;
  let d = `M ${f(c.outline[0])}`;
  for (let i = 0; i < n; i++) {
    const b = c.outline[(i + 1) % n];
    const cu = c.cubics[i];
    d += cu ? ` C ${f(cu[1])} ${f(cu[2])} ${f(b)}` : ` L ${f(b)}`;
  }
  return d + " Z";
}
const refOn = (t: JoinTarget, p: Point): JoinRef | null => snapJoin(p, [t], { markMm: ON_MM, sideMm: ON_MM })?.ref ?? null;

/** A curved outline cut into chords (`per` to a curved side) — for its area, the crossing test and a
 *  flat writer. `smooth` marks the points that lie on a curve (a stage's and a zone's way of keeping it). */
export function flatCurved(c: CurvedOutline, per = 12): { outline: Point[]; smooth: number[] } {
  const outline: Point[] = [];
  const smooth: number[] = [];
  c.outline.forEach((p, i) => {
    outline.push(p);
    const cu = c.cubics[i];
    if (cu)
      for (let k = 1; k < per; k++) {
        smooth.push(outline.length);
        outline.push(cubicAt(cu, k / per));
      }
  });
  return { outline, smooth };
}

/** Its area, mm² (the curves sampled finely). */
export function curvedArea(c: CurvedOutline): number {
  return areaAbs(flatCurved(c, 48).outline);
}

/** The outline's curves as EdgeCurve offsets — what a feature (asOutline) and a catalog shape store. */
export function curvedEdges(c: CurvedOutline): (EdgeCurve | null)[] {
  return c.cubics.map((cu, i) => (cu ? { c1: sub(cu[1], c.outline[i]), c2: sub(cu[2], c.outline[(i + 1) % c.outline.length]) } : null));
}

/** Points under half a millimetre apart folded into one (the stretch's ends land on the drawn points). */
function tidyCurved(c: CurvedOutline): CurvedOutline {
  const outline: Point[] = [];
  const cubics: (Cubic | null)[] = [];
  c.outline.forEach((p, i) => {
    const prev = outline[outline.length - 1];
    if (prev && dist(prev, p) < 0.5 && !cubics[cubics.length - 1]) {
      cubics[cubics.length - 1] = c.cubics[i];
      return;
    }
    outline.push(p);
    cubics.push(c.cubics[i]);
  });
  while (outline.length > 1 && dist(outline[outline.length - 1], outline[0]) < 0.5 && !cubics[cubics.length - 1]) {
    outline.pop();
    cubics.pop();
  }
  return { outline, cubics };
}

/** The drawn corners (`drawn[0]` and the last on the border of the target they started on) closed
 *  ALONG that target (spec §2), any other target met by two clicks in a row followed along ITS border
 *  between them (a bridge, DECIDE 4). Null when nothing closes: fewer than two corners, the ends not
 *  both on one closed target, or no drawn corner off its border (D3).
 *
 *  - NEW (the default): the stretch that keeps the piece OUTSIDE the target (DECIDE 3) — of the two
 *    ways round, the smaller area. A piece drawn INSIDE it (a zone off a room's wall) takes the
 *    shorter run of border, as the stage tool always has (EVE-66 D2). `flip` (Tab) takes the other way.
 *    A bridge follows each other target's NEAR border (the smaller area again).
 *  - GROW (`grow`, spec §3): the piece and what it joins as ONE outline, spliced, curves kept — the
 *    far way round every target. Only for a piece outside what it started on; `flip` is ignored.
 *
 *  Where targets share the start (DECIDE 18), the smallest that closes wins (`starts`: closeTargetsAt
 *  of the first point, asked once by a host that previews per pointer move). The result carries a
 *  `refusal` rather than being null, so the caller can say why (DECIDE 5). */
export function closeJoined(
  targets: readonly JoinTarget[],
  drawn: readonly Point[],
  opts: { flip?: boolean; grow?: boolean; starts?: readonly JoinTarget[] } = {},
): JoinedClose | null {
  if (drawn.length < 2) return null;
  const first = drawn[0];
  const last = drawn[drawn.length - 1];
  if (dist(first, last) < ON_MM) return null;
  const starts = (opts.starts ?? closeTargetsAt(targets, first)).filter((t) => onBorder(t, last));
  for (const on of starts) {
    const made = closeOn(on, targets, drawn, opts);
    if (made) return made;
  }
  return null;
}

function closeOn(on: JoinTarget, targets: readonly JoinTarget[], drawn: readonly Point[], opts: { flip?: boolean; grow?: boolean }): JoinedClose | null {
  const start = refOn(on, drawn[0]);
  const end = refOn(on, drawn[drawn.length - 1]);
  if (!start || !end) return null;
  const off = drawn.filter((p) => !onBorder(on, p));
  if (!off.length) return null;
  const outside = !pointInPolygon(off[0], geoOf(on).flat);
  if (opts.grow && !outside) return null;
  // The drawn chain, a bridge's stretch in place of the straight side between two clicks on another target.
  const pts: Point[] = [drawn[0]];
  const cubics: (Cubic | null)[] = [];
  const drawnSide: boolean[] = [];
  const via: JoinTarget[] = [];
  for (let i = 0; i + 1 < drawn.length; i++) {
    const p = drawn[i];
    const q = drawn[i + 1];
    const interior = i > 0 && i + 1 < drawn.length - 1;
    const b = interior ? targets.find((t) => t.closed && t.id !== on.id && onBorder(t, p) && onBorder(t, q) && dist(p, q) > ON_MM) : undefined;
    const ra = b ? refOn(b, p) : null;
    const rb = b ? refOn(b, q) : null;
    if (b && ra && rb) {
      const rest = drawn.slice(i + 2);
      const ways = ([1, -1] as const).map((w) => {
        const s = stretch(b, ra, rb, w);
        const area = curvedArea({ outline: [...pts, ...s.points.slice(1), ...rest], cubics: [...cubics, ...s.cubics, ...rest.map(() => null)] });
        return { s, area };
      });
      ways.sort((x, y) => x.area - y.area);
      const s = (opts.grow ? ways[1] : ways[0]).s;
      pts.push(...s.points.slice(1));
      cubics.push(...s.cubics);
      drawnSide.push(...s.cubics.map(() => false));
      via.push(b);
    } else {
      pts.push(q);
      cubics.push(null);
      drawnSide.push(true);
    }
  }
  // The close along `on`, from the end back to the start.
  const ways = ([1, -1] as const).map((w) => {
    const s = stretch(on, end, start, w);
    const c: CurvedOutline = { outline: [...pts, ...s.points.slice(1, -1)], cubics: [...cubics, ...s.cubics] };
    return { c, run: runLength(flatStretch(s).pts), area: curvedArea(c) };
  });
  const byArea = [...ways].sort((x, y) => x.area - y.area);
  const byRun = [...ways].sort((x, y) => (Math.abs(x.run - y.run) > 1 ? x.run - y.run : x.area - y.area));
  const order = outside ? byArea : byRun;
  const pick = opts.grow ? order[1] : opts.flip ? order[1] : order[0];
  const made = tidyCurved(pick.c);
  if (made.outline.length < 3) return null;
  // DECIDE 5: a close whose sides cross is refused, and so is one whose drawn sides go INTO what it
  // joins — the target outside which it was drawn, or a target it bridged — and (EVE-207) one drawn
  // inside what it started on whose drawn sides go out of it and back.
  let refusal: JoinedClose["refusal"] = selfIntersects(flatCurved(made).outline) ? "crossed" : null;
  let against: JoinTarget | null = null;
  if (!refusal) {
    const joined = [...(outside ? [on] : []), ...via];
    for (let i = 0; i < drawnSide.length && !refusal; i++) {
      if (!drawnSide[i]) continue;
      for (const u of [0.25, 0.5, 0.75]) {
        const m = lerp(pts[i], pts[i + 1], u);
        const into = joined.find((t) => pointInPolygon(m, geoOf(t).flat) && toBorder(t, m) > ON_MM);
        const out = !into && !outside && !pointInPolygon(m, geoOf(on).flat) && toBorder(on, m) > ON_MM;
        if (into || out) {
          refusal = into ? "enters" : "leaves";
          against = into ?? on;
          break;
        }
      }
    }
  }
  return { ...made, on, via, outside, refusal, against };
}
