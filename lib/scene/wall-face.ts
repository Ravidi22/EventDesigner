// One straight stretch of wall, round the openings cut through it, as the loops of its ELEVATION
// (EVE-168). The room used to build that stretch as boxes: a full-height jamb either side of a door
// and a separate lintel box over it, butted against the jambs. The lintel's lower corner then sat in
// the middle of the jamb's full-height edge (a T-junction), and the two boxes' end faces stood back
// to back inside the wall. Where two edges that only share a line are rasterised, pixels fall
// between them, and through them showed the jamb's end face, lit from the side: a thin vertical line
// up each side of the wall over every door and window. Here the stretch is ONE face per connected
// piece of wall, so the wall over a door is the same face as the wall beside it and the opening's
// corner is a vertex of that face. The room extrudes it once (a `panel`, components/scene
// scene-geometry.ts), with no face hidden inside it.
//
// Pure: mm, x along the stretch from its start and y UP from the floor (`check:wall-face`).

import type { Point } from "@/lib/studio/hall";

/** An opening through a stretch of wall, in mm along it from its start: open from `lo` to `hi` above
 *  the floor (a door from 0, a window from its sill to its head). */
export interface FaceCut {
  s: number;
  e: number;
  lo: number;
  hi: number;
}

/** Edges closer than this (mm) are one: no wall is built thinner, nor an opening narrower (the boxes
 *  this replaced dropped the same slivers). */
const SLIVER_MM = 1;

/** The breakpoints along one axis: the two ends, and every cut's edges, merged within SLIVER_MM; a
 *  value near an end goes to the end. Sorted. */
function breaks(lo: number, hi: number, values: readonly number[]): number[] {
  const inner = values
    .filter((v) => v > lo + SLIVER_MM - 1e-9 && v < hi - SLIVER_MM + 1e-9)
    .sort((a, b) => a - b);
  const out = [lo];
  for (const v of inner) if (v - out[out.length - 1] >= SLIVER_MM) out.push(v);
  if (hi - out[out.length - 1] < SLIVER_MM && out.length > 1) out.pop();
  out.push(hi);
  return out;
}

/** The grid value `v` was merged into. */
function snap(grid: readonly number[], v: number): number {
  let best = grid[0];
  for (const g of grid) if (Math.abs(g - v) < Math.abs(best - v)) best = g;
  return best;
}

/** The wall left standing on a stretch `len` long and `h` high once `cuts` are taken out: `outer`
 *  loops counter-clockwise (x along, y up), `holes` clockwise, each corner once and no point between
 *  two corners on a straight run. One outer loop per connected piece: a door in a wall no taller
 *  than itself, or a glazed front from floor to ceiling, leaves two. Overlapping cuts are their
 *  union. Nothing left standing: no loops. */
export function wallFaceLoops(len: number, h: number, cuts: readonly FaceCut[]): { outer: Point[][]; holes: Point[][] } {
  if (!(len >= SLIVER_MM) || !(h >= SLIVER_MM)) return { outer: [], holes: [] };
  const clipped = cuts
    .map((c) => ({ s: Math.max(0, Math.min(len, c.s)), e: Math.max(0, Math.min(len, c.e)), lo: Math.max(0, Math.min(h, c.lo)), hi: Math.max(0, Math.min(h, c.hi)) }))
    .filter((c) => c.e - c.s >= SLIVER_MM && c.hi - c.lo >= SLIVER_MM);
  const xs = breaks(0, len, clipped.flatMap((c) => [c.s, c.e]));
  const zs = breaks(0, h, clipped.flatMap((c) => [c.lo, c.hi]));
  const grid = clipped.map((c) => ({ s: snap(xs, c.s), e: snap(xs, c.e), lo: snap(zs, c.lo), hi: snap(zs, c.hi) }));
  const nx = xs.length - 1;
  const nz = zs.length - 1;
  // A cell is wall unless its middle is inside an opening.
  const solid = (i: number, j: number): boolean => {
    if (i < 0 || j < 0 || i >= nx || j >= nz) return false;
    const x = (xs[i] + xs[i + 1]) / 2;
    const z = (zs[j] + zs[j + 1]) / 2;
    return !grid.some((c) => x > c.s && x < c.e && z > c.lo && z < c.hi);
  };
  // Every side of a wall cell that faces no wall, directed with the wall on its LEFT, between grid
  // corners (i, j): so a loop round the outside runs counter-clockwise and one round a hole clockwise.
  type Edge = { from: [number, number]; to: [number, number]; used: boolean };
  const edges: Edge[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      if (!solid(i, j)) continue;
      if (!solid(i, j - 1)) edges.push({ from: [i, j], to: [i + 1, j], used: false });
      if (!solid(i + 1, j)) edges.push({ from: [i + 1, j], to: [i + 1, j + 1], used: false });
      if (!solid(i, j + 1)) edges.push({ from: [i + 1, j + 1], to: [i, j + 1], used: false });
      if (!solid(i - 1, j)) edges.push({ from: [i, j + 1], to: [i, j], used: false });
    }
  }
  const key = (p: readonly [number, number]) => p[0] * (nz + 1) + p[1];
  const leaving = new Map<number, Edge[]>();
  for (const e of edges) {
    const k = key(e.from);
    const list = leaving.get(k);
    if (list) list.push(e);
    else leaving.set(k, [e]);
  }
  const dir = (e: Edge): [number, number] => [e.to[0] - e.from[0], e.to[1] - e.from[1]];
  const outer: Point[][] = [];
  const holes: Point[][] = [];
  for (const start of edges) {
    if (start.used) continue;
    const loop: Edge[] = [];
    let e: Edge | undefined = start;
    while (e && !e.used) {
      e.used = true;
      loop.push(e);
      const [dx, dz] = dir(e);
      // Where two cells of wall meet only at a corner, two sides leave it: take the LEFT-most turn,
      // which keeps each piece of wall's loop to itself.
      const next: Edge[] = (leaving.get(key(e.to)) ?? []).filter((n) => !n.used);
      next.sort((p, q) => {
        const [px, pz] = dir(p);
        const [qx, qz] = dir(q);
        return dx * qz - dz * qx - (dx * pz - dz * px);
      });
      e = next[0];
    }
    // Where two openings meet only at a corner the walk passes that corner twice: each pass closes a
    // ring of its own, so no ring touches itself (two windows corner to corner are two holes).
    const rings: [number, number][][] = [];
    const stack: [number, number][] = [];
    const seen = new Map<number, number>();
    for (const edge of loop) {
      const k = key(edge.from);
      const at = seen.get(k);
      if (at !== undefined) {
        const ring = stack.splice(at);
        for (const v of ring) seen.delete(key(v));
        rings.push(ring);
      }
      seen.set(k, stack.length);
      stack.push(edge.from);
    }
    if (stack.length) rings.push(stack);
    for (const ring of rings) {
      // The corners alone: a point between two sides running the same way is dropped.
      const step = (p: readonly [number, number], q: readonly [number, number]) => [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])];
      const pts = ring.filter((v, k) => {
        const [ax, az] = step(ring[(k + ring.length - 1) % ring.length], v);
        const [bx, bz] = step(v, ring[(k + 1) % ring.length]);
        return ax !== bx || az !== bz;
      });
      if (pts.length < 4) continue;
      const out = pts.map(([i, j]) => ({ x: xs[i], y: zs[j] }));
      let area = 0;
      for (let k = 0; k < out.length; k++) {
        const p = out[k];
        const q = out[(k + 1) % out.length];
        area += p.x * q.y - q.x * p.y;
      }
      (area > 0 ? outer : holes).push(out);
    }
  }
  return { outer, holes };
}
