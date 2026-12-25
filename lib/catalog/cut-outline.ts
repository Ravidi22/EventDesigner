// A CUT OUTLINE'S EDITS (plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 7; board B4
// "אבן משלכם", board S4's part mode in Task 8): the pure point edits under a closed outline drawn by hand
// — a stone of the studio's own (in mm about its hang point, y up: the stone hangs below, y negative)
// and a chair's seat or back (in FRACTIONS of the part, Task 8). Every function here is frame-agnostic:
// it never clamps, rounds or scales; the store's frame is `cleanOutline`'s (./stones.ts), applied on save.
//
// An outline is stones.ts's `Outline` — its points and one curve per edge (edge i runs from point i to
// point i + 1, the last back to the first), a `RodCurve`'s control points ABSOLUTE in the same frame, as
// Plan 2's rod line (./rod-path.ts). `framedAt` is the one exception to "frame-agnostic": where the HAND
// may put a point of a drawn stone, so what a save keeps is what was drawn. An edit that cannot be made — a point or an edge that is not there,
// a NaN, past CUT_MAX_POINTS, or one that would leave the outline crossing itself or with no area —
// answers the SAME outline object, so a caller can tell "nothing happened" by identity.
//
// Pure: no React, no three, no price. Run: npm run check:cut-outline
import type { Point } from "@/lib/design-document/types";
import { polygonAreaMm2, selfIntersects } from "@/lib/studio/geometry";
import type { RodCurve } from "./part-forms";
import { CUT_MAX_POINTS, STONE_SHAPES, insidePolygon, sampledOutline, type CustomStone, type Outline, type OutlineFrame, type StoneShape } from "./stones";

/** A closed outline under the hand — the same shape as the store's (`Outline`, ./stones.ts). */
export type CutOutline = Outline;

const finite = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y);
const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const add = (a: Point, dx: number, dy: number): Point => ({ x: a.x + dx, y: a.y + dy });
const isIndex = (o: Outline, i: number) => Number.isInteger(i) && i >= 0 && i < o.points.length;

/** A cubic edge's point at t (a → c.c1 → c.c2 → b). */
export function cubicAt(a: Point, c: RodCurve, b: Point, t: number): Point {
  const u = 1 - t;
  const k0 = u * u * u;
  const k1 = 3 * u * u * t;
  const k2 = 3 * u * t * t;
  const k3 = t * t * t;
  return { x: k0 * a.x + k1 * c.c1.x + k2 * c.c2.x + k3 * b.x, y: k0 * a.y + k1 * c.c1.y + k2 * c.c2.y + k3 * b.y };
}

/** A straight edge as a curve: its handles at its thirds — the same line, ready to be bent. */
function thirds(a: Point, b: Point): RodCurve {
  return { c1: lerp(a, b, 1 / 3), c2: lerp(a, b, 2 / 3) };
}

/** Whether an outline is one to keep: 3..CUT_MAX_POINTS finite points, one curve per edge, an area, and
 *  never crossing itself as drawn (the store's own tests, ./stones.ts cleanOutline, without its frame). */
export function soundOutline(o: Outline): boolean {
  const n = o.points.length;
  if (n < 3 || n > CUT_MAX_POINTS || o.curves.length !== n) return false;
  if (!o.points.every(finite) || !o.curves.every((c) => !c || (finite(c.c1) && finite(c.c2)))) return false;
  const poly = sampledOutline(o);
  return polygonAreaMm2(poly) > 1e-9 && !selfIntersects(poly);
}

/** The edit's answer: the new outline when it is sound, else `o` itself (refused). */
function made(o: Outline, points: Point[], curves: (RodCurve | null)[]): Outline {
  const next = { points, curves };
  return soundOutline(next) ? next : o;
}

/** Point `i` moved to p, the handles on either side of it carried with it. */
export function movedPoint(o: Outline, i: number, p: Point): Outline {
  if (!isIndex(o, i) || !finite(p)) return o;
  const n = o.points.length;
  const dx = p.x - o.points[i].x;
  const dy = p.y - o.points[i].y;
  if (!dx && !dy) return o;
  const before = (i - 1 + n) % n;
  const points = o.points.map((q, k) => (k === i ? { x: p.x, y: p.y } : q));
  const curves = o.curves.map((c, e) => {
    if (!c) return c;
    // The edge ending at i (its c2) and the one starting at i (its c1) — one edge both, on a triangle's
    // neighbours never: n ≥ 3, so before ≠ i.
    if (e === before) return { c1: c.c1, c2: add(c.c2, dx, dy) };
    if (e === i) return { c1: add(c.c1, dx, dy), c2: c.c2 };
    return c;
  });
  return made(o, points, curves);
}

/** The point of edge `e` nearest q: its t and the distance. A curve is searched on a coarse grid, then
 *  narrowed by a golden-section search round the best cell (as ./rod-path.ts nearestOnPath). */
function nearestOnEdge(o: Outline, e: number, q: Point): { t: number; d: number } {
  const a = o.points[e];
  const b = o.points[(e + 1) % o.points.length];
  const c = o.curves[e];
  if (!c) {
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len2 = vx * vx + vy * vy;
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((q.x - a.x) * vx + (q.y - a.y) * vy) / len2)) : 0;
    const p = lerp(a, b, t);
    return { t, d: Math.hypot(p.x - q.x, p.y - q.y) };
  }
  const at = (s: number) => {
    const p = cubicAt(a, c, b, s);
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  const GRID = 24;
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
  const t = (lo + hi) / 2;
  return { t, d: at(t) };
}

/** Where on the outline q is nearest: its edge, t along it, and the distance (the outline's units). */
export function nearestOnOutline(o: Outline, q: Point): { edge: number; t: number; d: number } {
  let best = { edge: 0, t: 0, d: Infinity };
  for (let e = 0; e < o.points.length; e++) {
    const r = nearestOnEdge(o, e, q);
    if (r.d < best.d) best = { edge: e, ...r };
  }
  return best;
}

/** A point added on edge `edge` where it is nearest p (a click by the edge) — split there by de
 *  Casteljau, so the outline looks the same; refused at CUT_MAX_POINTS, or at one of the edge's ends. */
export function addedPoint(o: Outline, edge: number, p: Point): Outline {
  if (!isIndex(o, edge) || !finite(p) || o.points.length >= CUT_MAX_POINTS) return o;
  const { t } = nearestOnEdge(o, edge, p);
  if (!(t > 1e-6 && t < 1 - 1e-6)) return o;
  const a = o.points[edge];
  const b = o.points[(edge + 1) % o.points.length];
  const c = o.curves[edge];
  let mid: Point;
  let pair: [RodCurve | null, RodCurve | null] = [null, null];
  if (c) {
    const q01 = lerp(a, c.c1, t);
    const q12 = lerp(c.c1, c.c2, t);
    const q23 = lerp(c.c2, b, t);
    const r0 = lerp(q01, q12, t);
    const r1 = lerp(q12, q23, t);
    mid = lerp(r0, r1, t);
    pair = [{ c1: q01, c2: r0 }, { c1: r1, c2: q23 }];
  } else {
    mid = lerp(a, b, t);
  }
  const points = [...o.points.slice(0, edge + 1), mid, ...o.points.slice(edge + 1)];
  const curves = [...o.curves.slice(0, edge), ...pair, ...o.curves.slice(edge + 1)];
  return made(o, points, curves);
}

/** Edge `edge` bent so it passes through p at t (a drag on the edge: t where it was grabbed, the middle by
 *  default) — both handles moved by one offset, from the edge as it is (a straight one from its thirds).
 *  Call it with the outline as the drag STARTED, never the live one, and the edge follows the pointer. */
export function bentEdge(o: Outline, edge: number, p: Point, t = 0.5): Outline {
  if (!isIndex(o, edge) || !finite(p) || !(t > 0.02 && t < 0.98)) return o;
  const a = o.points[edge];
  const b = o.points[(edge + 1) % o.points.length];
  const c = o.curves[edge] ?? thirds(a, b);
  const now = cubicAt(a, c, b, t);
  // Moving both handles by δ moves the point at t by 3t(1 − t)·δ.
  const k = 3 * t * (1 - t);
  const dx = (p.x - now.x) / k;
  const dy = (p.y - now.y) / k;
  const curves = o.curves.map((x, e) => (e === edge ? { c1: add(c.c1, dx, dy), c2: add(c.c2, dx, dy) } : x));
  return made(o, o.points.slice(), curves);
}

/** Point `i` taken out, its two edges joined (the first's c1, the second's c2; straight if both were —
 *  when only one was bent, the straight one's handle at a third of the joined edge). null below 3: an
 *  outline of two points is no shape. */
export function removedPoint(o: Outline, i: number): Outline | null {
  if (!isIndex(o, i)) return o;
  const n = o.points.length;
  if (n <= 3) return null;
  const before = (i - 1 + n) % n;
  const first = o.curves[before];
  const second = o.curves[i];
  let joined: RodCurve | null = null;
  if (first || second) {
    const flat = thirds(o.points[before], o.points[(i + 1) % n]);
    joined = { c1: first?.c1 ?? flat.c1, c2: second?.c2 ?? flat.c2 };
  }
  const points = o.points.filter((_, k) => k !== i);
  // Edge `before` becomes the joined edge; edge i goes. When i is 0 the joined edge is the LAST.
  const curves = o.curves.map((c, e) => (e === before ? joined : c)).filter((_, e) => e !== i);
  return made(o, points, curves);
}

/** The handles touching point `i` laid onto it — a sharp corner (Alt+click). */
export function sharpenedAt(o: Outline, i: number): Outline {
  if (!isIndex(o, i)) return o;
  const n = o.points.length;
  const at = o.points[i];
  const before = (i - 1 + n) % n;
  if (!o.curves[before] && !o.curves[i]) return o;
  const curves = o.curves.map((c, e) => {
    if (!c) return c;
    if (e === before) return { c1: c.c1, c2: at };
    if (e === i) return { c1: at, c2: c.c2 };
    return c;
  });
  return made(o, o.points.slice(), curves);
}

/** Whether p is inside the outline as drawn (strictly: on its edge is not) — where a double-click opens an
 *  opening (Task 8). The polygon test is stones.ts's, one copy. */
export function pointInOutline(o: Outline, p: Point): boolean {
  if (!finite(p) || o.points.length < 3) return false;
  return insidePolygon(p, sampledOutline(o));
}

/** The outline's box as drawn (curves sampled). */
export function outlineBox(o: Outline): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of sampledOutline(o)) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, maxX, minY, maxY };
}

/** Whether two outlines are the same drawing, point for point and curve for curve (a drag that ended where
 *  it began). */
export function sameOutline(a: Outline, b: Outline): boolean {
  if (a === b) return true;
  const pt = (p: Point, q: Point) => Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9;
  return (
    a.points.length === b.points.length &&
    a.curves.length === b.curves.length &&
    a.points.every((p, i) => pt(p, b.points[i])) &&
    a.curves.every((c, i) => {
      const d = b.curves[i];
      return !c || !d ? !c && !d : pt(c.c1, d.c1) && pt(c.c2, d.c2);
    })
  );
}

/** Where the hand may put point `i` (null: a handle or a new point — anything but point 0) of a DRAWN
 *  STONE so the outline stays inside `f` ABOUT ITS POINT 0 (./stones.ts STONE_FRAME: a save hangs the
 *  stone from point 0 and keeps it only inside the frame round it — ruling T7-4): any other point held to
 *  point 0 ± the frame; point 0 itself held where every other point stays inside the frame round it. */
export function framedAt(o: Outline, i: number | null, p: Point, f: OutlineFrame): Point {
  const clamp = (v: number, lo: number, hi: number) => (lo > hi ? v : Math.min(hi, Math.max(lo, v)));
  if (!finite(p) || !o.points.length) return p;
  if (i !== 0) {
    const a = o.points[0];
    return { x: clamp(p.x, a.x + f.x[0], a.x + f.x[1]), y: clamp(p.y, a.y + f.y[0], a.y + f.y[1]) };
  }
  const rest = o.points.slice(1);
  if (!rest.length) return p;
  return {
    x: clamp(p.x, Math.max(...rest.map((q) => q.x - f.x[1])), Math.min(...rest.map((q) => q.x - f.x[0]))),
    y: clamp(p.y, Math.max(...rest.map((q) => q.y - f.y[1])), Math.min(...rest.map((q) => q.y - f.y[0]))),
  };
}

/** The outline moved so its point 0 — a stone's hang point — is at (0, 0). */
export function hungFromFirst(o: Outline): Outline {
  const { x, y } = o.points[0];
  if (!x && !y) return o;
  return {
    points: o.points.map((p) => add(p, -x, -y)),
    curves: o.curves.map((c) => (c ? { c1: add(c.c1, -x, -y), c2: add(c.c2, -x, -y) } : null)),
  };
}

// ── the outline a drawing starts from (B4: "the tile last picked", a pear when none) ──────────────

/** A shape's front in B4's 26-unit glyph box (y DOWN, its top-centre at x 13 — that point FIRST, the hang
 *  point): points and a curve per edge. Round edges are quarter circles as cubics (k = 0.5523). */
const KQ = 0.5523;
type Glyph = { points: [number, number][]; curves?: ([number, number, number, number] | null)[] };
const circle = (cy: number, r: number): Glyph => {
  const k = r * KQ;
  return {
    points: [[13, cy - r], [13 + r, cy], [13, cy + r], [13 - r, cy]],
    curves: [
      [13 + k, cy - r, 13 + r, cy - k],
      [13 + r, cy + k, 13 + k, cy + r],
      [13 - k, cy + r, 13 - r, cy + k],
      [13 - r, cy - k, 13 - k, cy - r],
    ],
  };
};
/** A teardrop, its point up at (13, 2): to its widest at (13 ± r, cy) on a cubic, then round below. */
const tear = (cy: number, r: number, c1: [number, number], c2: [number, number]): Glyph => {
  const k = r * KQ;
  return {
    points: [[13, 2], [13 + r, cy], [13, cy + r], [13 - r, cy]],
    curves: [
      [c1[0], c1[1], c2[0], c2[1]],
      [13 + r, cy + k, 13 + k, cy + r],
      [13 - k, cy + r, 13 - r, cy + k],
      [26 - c2[0], c2[1], 26 - c1[0], c1[1]],
    ],
  };
};
const GLYPHS: Record<Exclude<StoneShape, "custom">, Glyph> = {
  // B4's glyphs (app/(app)/catalog/editor/stone-picker.tsx STONE_GLYPH) as outlines, a hang point added
  // at the middle of a flat top.
  octagon: { points: [[13, 3], [17, 3], [23, 9], [23, 17], [17, 23], [9, 23], [3, 17], [3, 9], [9, 3]] },
  pear: tear(18, 8, [19, 10], [21, 15]),
  drop: tear(17, 6, [18, 9], [19, 14]),
  prism: { points: [[13, 2], [16, 2], [18, 6], [18, 20], [16, 24], [10, 24], [8, 20], [8, 6], [10, 2]] },
  ball: circle(13, 10),
  bead: circle(13, 6),
  square: { points: [[13, 5], [21, 5], [21, 21], [5, 21], [5, 5]] },
  star: { points: [[13, 2], [16, 9], [23, 9], [17, 14], [19, 22], [13, 18], [7, 22], [9, 14], [3, 9], [10, 9]] },
  // B4's K9 lump, its top corner moved to the middle so it hangs straight.
  k9: { points: [[13, 3], [18, 4], [22, 11], [20, 20], [12, 23], [5, 18], [4, 10], [8, 4]] },
};

/** A glyph fitted to `w` × `h`: its top at y 0, its hang point (the first) at (0, 0), y UP. */
function fittedGlyph(g: Glyph, w: number, h: number): Outline {
  const raw: Outline = {
    points: g.points.map(([x, y]) => ({ x, y })),
    curves: g.points.map((_, e) => {
      const c = g.curves?.[e];
      return c ? { c1: { x: c[0], y: c[1] }, c2: { x: c[2], y: c[3] } } : null;
    }),
  };
  const b = outlineBox(raw);
  const sx = w / (b.maxX - b.minX || 1);
  const sy = h / (b.maxY - b.minY || 1);
  const [x0, y0] = g.points[0];
  const f = (p: Point): Point => ({ x: (p.x - x0) * sx, y: -(p.y - y0) * sy });
  return { points: raw.points.map(f), curves: raw.curves.map((c) => (c ? { c1: f(c.c1), c2: f(c.c2) } : null)) };
}

/** A pointed leaf `w` × `h` mm (board B4's "עלה 30", 18 × 30): pointed at the top and the foot, widest at
 *  its middle, hung from its top. */
export function leafOutline(w: number, h: number): Outline {
  const r = w / 2;
  return {
    points: [{ x: 0, y: 0 }, { x: r, y: -h / 2 }, { x: 0, y: -h }, { x: -r, y: -h / 2 }],
    curves: [
      { c1: { x: 0.6 * r, y: -0.12 * h }, c2: { x: r, y: -0.3 * h } },
      { c1: { x: r, y: -0.72 * h }, c2: { x: 0.44 * r, y: -0.88 * h } },
      { c1: { x: -0.44 * r, y: -0.88 * h }, c2: { x: -r, y: -0.72 * h } },
      { c1: { x: -r, y: -0.3 * h }, c2: { x: -0.6 * r, y: -0.12 * h } },
    ],
  };
}

/** The outline of a shape at `sizeMm` (its height), its width the shape's (STONE_SHAPES), hung from its top
 *  at (0, 0) — a drawn stone's own outline scaled whole to that height (point 0 its hang point). */
export function shapeOutline(shape: StoneShape, sizeMm: number, drawn?: CustomStone): Outline {
  if (shape === "custom" && drawn) {
    const own = hungFromFirst({ points: drawn.outline, curves: drawn.edgeCurves ?? drawn.outline.map(() => null) });
    const b = outlineBox(own);
    const k = sizeMm / (b.maxY - b.minY || 1);
    const s = (p: Point): Point => ({ x: p.x * k, y: p.y * k });
    return { points: own.points.map(s), curves: own.curves.map((c) => (c ? { c1: s(c.c1), c2: s(c.c2) } : null)) };
  }
  const key = shape === "custom" ? "pear" : shape;
  return fittedGlyph(GLYPHS[key], (STONE_SHAPES[key].width ?? 1) * sizeMm, sizeMm);
}
