// A SHAPE'S FILL PATTERN — the geometry (EVE-134; the stored spec is lib/catalog/infill.ts).
//
// Two fills, each laid in the 2D frame of the face it fills — a plan shape's top (plan x, y), a front
// shape's face (x across, y DOWN — the face frame's y = −up) — and read by every drawing of it: the
// 3D room (lib/scene/infill-parts.ts) and the item editor's תוכנית and חזית views.
//
//  - DIAMOND: two families of parallel lines at ±45° to the shape's own axes, every diamond `sizeMm`
//    wide side point to side point, CLIPPED to the outline (each line's spans inside it, even-odd over
//    every piece — a hollow band, an L, an arch all clip by the same rule), and a button at every
//    crossing inside. Held to INFILL_MAX_PARTS runs + buttons by widening the diamonds.
//  - DRIPS: strands hung every `spacingMm` — on a face one per column, from the outline's top edge at
//    that column to its bottom edge (an arch's drips follow the arch); on a plan shape a staggered grid
//    inside the outline. Drops `dropMm` long, one every DROP_PITCH × their length down a strand; an item
//    is held to its stone budget (`dripBudget`) by widening the strands, then cutting them from the bottom.
//
// PURE: no React, no three. Run: npm run check:infill
import type { Point } from "@/lib/studio/hall";
import { flattenEdge, type BuiltOutline } from "@/lib/studio/footprint";

/** The most runs + buttons one shape's diamond lattice is built of. */
export const INFILL_MAX_PARTS = 1500;
/** A strand's drops hang this many drop-lengths apart (top to top). */
export const DROP_PITCH = 1.4;
/** How far a budget may widen the strands, of the typed spacing, before it cuts them shorter. */
const WIDEN_MAX = 1.5;
/** The fewest drops a strand cut by a budget keeps — past that the strands widen instead. */
const MIN_PER_STRAND = 3;

export type Poly = Point[];

/** The pieces of a shape as polygons, curves sampled; a lines-only piece fills nothing. */
export function polygonsOf(pieces: readonly BuiltOutline[], steps = 16): Poly[] {
  return pieces
    .filter((o) => !o.open && o.outline.length >= 3)
    .map((o) => o.outline.flatMap((a, i) => flattenEdge(a, o.outline[(i + 1) % o.outline.length], o.edgeCurves?.[i], steps).slice(0, -1)));
}

/** Whether `p` is inside the polygons — even-odd over all of them (a keyhole band, a multi). */
export function insidePolys(p: Point, polys: readonly Poly[]): boolean {
  let inside = false;
  for (const poly of polys) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const b = poly[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
  }
  return inside;
}

/** The stretches of the line p = a + t·d (d a unit vector) inside the polygons, as [t0, t1] pairs in
 *  order — even-odd over every edge of every polygon, so a line across a notch comes back in two. */
export function lineSpans(polys: readonly Poly[], a: Point, d: Point): [number, number][] {
  // The side of the line a point is on: its distance along the line's normal.
  const nx = -d.y;
  const ny = d.x;
  const side = (p: Point) => (p.x - a.x) * nx + (p.y - a.y) * ny;
  const ts: number[] = [];
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const sp = side(p);
      const sq = side(q);
      // Half-open (> 0 against ≤ 0): a vertex on the line is counted once, a touching corner never.
      if (sp > 0 === sq > 0) continue;
      const f = sp / (sp - sq);
      const x = p.x + (q.x - p.x) * f;
      const y = p.y + (q.y - p.y) * f;
      ts.push((x - a.x) * d.x + (y - a.y) * d.y);
    }
  }
  ts.sort((m, n) => m - n);
  const out: [number, number][] = [];
  for (let k = 0; k + 1 < ts.length; k += 2) if (ts[k + 1] - ts[k] > 1) out.push([ts[k], ts[k + 1]]);
  return out;
}

function boxOf(polys: readonly Poly[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of polys)
    for (const p of poly) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  return { minX, minY, maxX, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

// ── diamond ─────────────────────────────────────────────────────────────────────────────────────

export interface Lattice {
  /** Each run of piping, start and end, inside the outline. */
  segments: [Point, Point][];
  /** A button at each crossing inside the outline. */
  buttons: Point[];
  /** The diamond's width as laid — the typed one, or wider where that held it to INFILL_MAX_PARTS. */
  sizeMm: number;
}

/** The quilted lattice over the polygons: diamonds `sizeMm` wide, their diagonals along the frame
 *  turned `angleDeg` (the shape's own axes), struck from the middle of the polygons' box. */
export function diamondLattice(polys: readonly Poly[], sizeMm: number, opts: { angleDeg?: number; maxParts?: number } = {}): Lattice {
  const max = opts.maxParts ?? INFILL_MAX_PARTS;
  const live = polys.filter((p) => p.length >= 3);
  if (!live.length || !(sizeMm > 0)) return { segments: [], buttons: [], sizeMm };
  const box = boxOf(live);
  const c = { x: box.cx, y: box.cy };
  const t = ((opts.angleDeg ?? 0) * Math.PI) / 180;
  const e1 = { x: Math.cos(t), y: Math.sin(t) };
  const e2 = { x: -Math.sin(t), y: Math.cos(t) };
  // Family A runs along (e1 − e2), its normal (e1 + e2); family B the other way. Unit vectors.
  const nA = { x: (e1.x + e2.x) * Math.SQRT1_2, y: (e1.y + e2.y) * Math.SQRT1_2 };
  const nB = { x: (e1.x - e2.x) * Math.SQRT1_2, y: (e1.y - e2.y) * Math.SQRT1_2 };
  const dA = nB;
  const dB = { x: -nA.x, y: -nA.y };
  // How far the polygons reach along each normal from the middle.
  const reach = (n: Point) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const poly of live)
      for (const p of poly) {
        const v = (p.x - c.x) * n.x + (p.y - c.y) * n.y;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    return { lo, hi };
  };
  const rA = reach(nA);
  const rB = reach(nB);
  const lay = (size: number): Lattice => {
    // A diamond `size` wide: parallel lines size/√2 apart along their normal.
    const step = size * Math.SQRT1_2;
    const ks = (r: { lo: number; hi: number }) => {
      const out: number[] = [];
      for (let k = Math.ceil(r.lo / step); k <= Math.floor(r.hi / step); k++) out.push(k);
      return out;
    };
    const kA = ks(rA);
    const kB = ks(rB);
    const segments: [Point, Point][] = [];
    const runs = (n: Point, d: Point, k: number) => {
      const a = { x: c.x + n.x * k * step, y: c.y + n.y * k * step };
      for (const [t0, t1] of lineSpans(live, a, d)) segments.push([{ x: a.x + d.x * t0, y: a.y + d.y * t0 }, { x: a.x + d.x * t1, y: a.y + d.y * t1 }]);
    };
    for (const k of kA) runs(nA, dA, k);
    for (const k of kB) runs(nB, dB, k);
    const buttons: Point[] = [];
    if (segments.length <= max)
      for (const i of kA)
        for (const j of kB) {
          const p = { x: c.x + (nA.x * i + nB.x * j) * step, y: c.y + (nA.y * i + nB.y * j) * step };
          if (insidePolys(p, live)) buttons.push(p);
          if (segments.length + buttons.length > max) break;
        }
    return { segments, buttons, sizeMm: size };
  };
  let size = sizeMm;
  for (let tries = 0; tries < 40; tries++) {
    const l = lay(size);
    if (l.segments.length + l.buttons.length <= max) return l;
    size *= 1.25;
  }
  return { segments: [], buttons: [], sizeMm: size };
}

// ── drips ───────────────────────────────────────────────────────────────────────────────────────

/** How many drops `dropMm` long hang on a strand `lengthMm` long — one every DROP_PITCH of their
 *  length, the last one's foot within the strand. */
export function dropsOn(lengthMm: number, dropMm: number): number {
  if (!(dropMm > 0) || lengthMm < dropMm) return 0;
  return Math.floor((lengthMm - dropMm) / (DROP_PITCH * dropMm) + 1e-9) + 1;
}

/** A face's strands (its frame's y DOWN): a column every `spacingMm` across the polygons' box, struck
 *  from its middle, each with the spans of its vertical line inside them — top (smaller y) to bottom. */
export function dripColumns(polys: readonly Poly[], spacingMm: number): { x: number; spans: [number, number][] }[] {
  const live = polys.filter((p) => p.length >= 3);
  if (!live.length || !(spacingMm > 0)) return [];
  const box = boxOf(live);
  const out: { x: number; spans: [number, number][] }[] = [];
  const first = Math.ceil((box.minX - box.cx) / spacingMm);
  const last = Math.floor((box.maxX - box.cx) / spacingMm);
  for (let k = first; k <= last; k++) {
    const x = box.cx + k * spacingMm;
    const spans = lineSpans(live, { x, y: box.minY - 1 }, { x: 0, y: 1 }).map(([a, b]): [number, number] => [box.minY - 1 + a, box.minY - 1 + b]);
    if (spans.length) out.push({ x, spans });
  }
  return out;
}

/** A plan shape's strands: a staggered grid `spacingMm` apart (each row half a step along from the
 *  last), along the frame turned `angleDeg`, struck from the middle of the polygons' box, inside them. */
export function dripGrid(polys: readonly Poly[], spacingMm: number, angleDeg = 0): Point[] {
  const live = polys.filter((p) => p.length >= 3);
  if (!live.length || !(spacingMm > 0)) return [];
  const box = boxOf(live);
  const t = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const reach = Math.hypot(box.maxX - box.minX, box.maxY - box.minY) / 2;
  const n = Math.ceil(reach / spacingMm) + 1;
  const out: Point[] = [];
  for (let j = -n; j <= n; j++) {
    const shift = j % 2 ? spacingMm / 2 : 0;
    for (let i = -n; i <= n; i++) {
      const u = i * spacingMm + shift;
      const v = j * spacingMm;
      const p = { x: box.cx + u * cos - v * sin, y: box.cy + u * sin + v * cos };
      if (insidePolys(p, live)) out.push(p);
    }
  }
  return out;
}

export interface DripLay<T> {
  strands: T[];
  /** The spacing laid — the typed one, or wider. */
  spacingMm: number;
  /** The most drops a strand hangs once cut from the bottom; null = none cut. */
  perStrand: number | null;
  trimmed: boolean;
  /** Drops in all. */
  total: number;
}

/** Strands laid within `cap` drops: `lay(spacing)` lays them, `lengthOf` reads one's length. First the
 *  spacing widens (up to WIDEN_MAX of the typed one, further only while each strand would keep fewer
 *  than MIN_PER_STRAND drops), then every strand is cut from the bottom to the same most drops. */
export function dripBudget<T>(lay: (spacingMm: number) => T[], lengthOf: (s: T) => number, spacingMm: number, dropMm: number, cap: number): DripLay<T> {
  const count = (strands: T[]) => strands.reduce((n, s) => n + dropsOn(lengthOf(s), dropMm), 0);
  // Room for less than one strand's worth: nothing hangs (widening could never help — it would grow
  // the spacing towards Infinity first, review fix).
  if (!(cap >= MIN_PER_STRAND)) return { strands: [], spacingMm, perStrand: 0, trimmed: true, total: 0 };
  let spacing = spacingMm;
  let strands = lay(spacing);
  let total = count(strands);
  // Far too many strands (a 4 m plate of 2 cm drips is ~40 000): jump most of the way in one lay rather
  // than re-laying the whole grid at every 10 % (PR #79 review). A grid's strands fall as 1/spacing²,
  // so √(strands · MIN_PER_STRAND / cap) is about the factor that uncrowds it; take the whole 10 % steps
  // below it, one short, so the walk below still lands on the first spacing that fits.
  if (total > cap && strands.length * MIN_PER_STRAND > cap) {
    const steps = Math.floor(Math.log(Math.sqrt((strands.length * MIN_PER_STRAND) / cap)) / Math.log(1.1)) - 1;
    if (steps > 0) {
      spacing = spacingMm * 1.1 ** steps;
      strands = lay(spacing);
      total = count(strands);
    }
  }
  // Wider up to WIDEN_MAX of the typed spacing — and past it while there are so many strands that each
  // would keep fewer than MIN_PER_STRAND drops (a vast fill of fine drips would otherwise keep none).
  const crowded = () => strands.length * MIN_PER_STRAND > cap;
  while (total > cap && (spacing * 1.1 <= spacingMm * WIDEN_MAX + 1e-9 || crowded()) && strands.length > 0) {
    spacing *= 1.1;
    strands = lay(spacing);
    total = count(strands);
  }
  if (total <= cap) return { strands, spacingMm: spacing, perStrand: null, trimmed: false, total };
  const per = Math.max(0, Math.floor(Math.max(0, cap) / Math.max(1, strands.length)));
  const kept = strands.reduce((n, s) => n + Math.min(per, dropsOn(lengthOf(s), dropMm)), 0);
  return { strands, spacingMm: spacing, perStrand: per, trimmed: true, total: kept };
}

/** The rail a hanging fill's strands start under (mm): the plate on a plan shape, the tube along a
 *  face's top edge — 2 cm. */
export const DRIP_RAIL_MM = 20;

/** One strand on a face (its frame's y DOWN): its column, from under the rail to its span's foot. */
export interface FaceStrand {
  x: number;
  top: number;
  bottom: number;
}

/** A face's drips within `cap` drops — the room's (lib/scene/infill-parts.ts) and the editor's drawing's
 *  ONE layout, so the חזית view shows what is built (PR #79 review). */
export function faceDrips(polys: readonly Poly[], spacingMm: number, dropMm: number, cap: number): DripLay<FaceStrand> {
  const at = (s: number): FaceStrand[] => dripColumns(polys, s).flatMap((col) => col.spans.map(([a, b]) => ({ x: col.x, top: a + DRIP_RAIL_MM, bottom: b })));
  return dripBudget(at, (st) => st.bottom - st.top, spacingMm, dropMm, cap);
}

/** A plan shape's drips within `cap` drops, every strand `lengthMm` long — the room's and the תוכנית
 *  drawing's ONE layout. */
export function planDrips(polys: readonly Poly[], spacingMm: number, dropMm: number, lengthMm: number, cap: number, angleDeg = 0): DripLay<Point> {
  return dripBudget((s) => dripGrid(polys, s, angleDeg), () => lengthMm, spacingMm, dropMm, cap);
}
