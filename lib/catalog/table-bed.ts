// A TABLE GARDEN — "גינת ירק" (bug round 2026-11-21 §7.2; Ravid: "a type of flowers that takes the
// table's shape but smaller, customisable sizes, filled with flowers at some default height"). A
// flowers row with `arrangement.bed` set: set on a table, its outline is DERIVED from the table every
// time it is drawn (like a runner's trim), so a table resized or swapped carries its bed with it.
//   - a long table: a band down its middle, as long as the table less 30 cm at each end, as wide as
//     the table less 40 cm each side for the place settings (never under 20 cm) — or the typed width;
//   - a round one: a disc 40 cm inside the rim (DECIDE 6).
// Its flowers are the row's mix covering that outline (lib/catalog/flower-cover.ts). Billed by the
// row's unit — by the metre, the bed's length (DECIDE 12: its flower lines are per metre of bed).
//
// A BLOCK of tables dressed with the same bed (EVE-67, D4) wears ONE bed along its spine and arms
// (bedAlongRuns) — a drawing only: each member's bed is still its own quote line (bedLengthMm).
//
// What is set down on a bed stands IN it (DECIDE 12, EVE-161): an item whose middle is over a bed's
// outline stands among its heads in the room, at IN_BED_SHARE of its height (DressingSpot.inBed,
// components/footprint-shape.tsx; lib/scene/tables.ts), and every plan draws it over the bed
// (paintOrder). Derived every draw, like the bed: nothing stored.

import type { Point } from "@/lib/design-document/types";
import type { Footprint } from "@/lib/studio/footprint";

/** Room left at each side for the place settings. */
export const BED_SETTING_MM = 400;
/** …and at each end of a long table. */
export const BED_END_MM = 300;
/** The narrowest a bed is drawn. */
export const BED_MIN_MM = 200;
/** A bed's default height (the row's own height wins when it has one). */
export const BED_HEIGHT_MM = 250;

export interface BedSpec {
  widthMm?: number;
}

/** How high a bed stands on the top: the row's own height, else BED_HEIGHT_MM. The room builds the
 *  bed to it and stands what is set down IN the bed among its heads by it (EVE-161), so the two never
 *  disagree. */
export function bedHeightMm(product: { dimensions?: { heightMm?: number } } | undefined): number {
  const h = product?.dimensions?.heightMm;
  return h && h > 0 ? h : BED_HEIGHT_MM;
}

/** The row says it is a bed: `arrangement.bed` set. */
export function bedOf(appearance: { arrangement?: { bed?: BedSpec | boolean } } | undefined): BedSpec | null {
  const b = appearance?.arrangement?.bed;
  return b ? (typeof b === "object" ? b : {}) : null;
}

/** The bed a table of this box (round = ⌀ in `widthMm`) takes, in the table's own frame: a rect
 *  along its long side, or a disc. */
export function bedFootprint(table: { widthMm: number; depthMm: number; round: boolean }, spec: BedSpec): { kind: "rect"; widthMm: number; depthMm: number } | { kind: "circle"; diameterMm: number } {
  if (table.round) return { kind: "circle", diameterMm: Math.max(BED_MIN_MM, Math.min(table.widthMm, table.depthMm) - 2 * BED_SETTING_MM) };
  const L = Math.max(table.widthMm, table.depthMm);
  const D = Math.min(table.widthMm, table.depthMm);
  const across = spec.widthMm && spec.widthMm > 0 ? Math.min(spec.widthMm, D) : Math.max(BED_MIN_MM, D - 2 * BED_SETTING_MM);
  const along = Math.max(BED_MIN_MM, L - 2 * BED_END_MM);
  return table.widthMm >= table.depthMm ? { kind: "rect", widthMm: along, depthMm: across } : { kind: "rect", widthMm: across, depthMm: along };
}

/** A bed's length, mm — what a row priced by the metre bills. */
export function bedLengthMm(f: ReturnType<typeof bedFootprint>): number {
  return f.kind === "circle" ? f.diameterMm : Math.max(f.widthMm, f.depthMm);
}

/** The width of ONE bed along a block (EVE-67, D4): the row's typed width, never wider than the
 *  narrowest member; otherwise the narrowest member less the places at each side, never under 20 cm. */
export function blockBedAcross(memberDepthsMm: readonly number[], spec: BedSpec): number {
  const narrowest = memberDepthsMm.length ? Math.min(...memberDepthsMm) : BED_MIN_MM;
  return spec.widthMm && spec.widthMm > 0 ? Math.min(spec.widthMm, narrowest) : Math.max(BED_MIN_MM, narrowest - 2 * BED_SETTING_MM);
}

const MEET_MM = 1;
/** Closer than this to a straight line is on it (a vertex between collinear segments is no bend). */
const STRAIGHT = 0.02;
/** A mitre sharper than this (1 + cos of the turn under it) is cut square instead of running off. */
const MITRE_MIN = 0.25;

type Pt = Point;
const unit = (a: Pt, b: Pt): Pt => {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
};
const left = (u: Pt): Pt => ({ x: -u.y, y: u.x });
const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;

/** A run with the vertices that lie on a straight line dropped: its stretches are single segments. */
function straightened(run: readonly Pt[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < run.length; i++) {
    if (out.length && Math.hypot(run[i].x - out[out.length - 1].x, run[i].y - out[out.length - 1].y) < MEET_MM) continue;
    if (out.length >= 1 && i + 1 < run.length) {
      const u0 = unit(out[out.length - 1], run[i]);
      const u1 = unit(run[i], run[i + 1]);
      if (Math.abs(u0.x * u1.y - u0.y * u1.x) <= STRAIGHT && dot(u0, u1) > 0) continue;
    }
    out.push(run[i]);
  }
  return out;
}

/** What the end `pt` of a run meets: nothing (free), another run's segment between its vertices
 *  (the segment's direction), or another run's vertex or end. */
function meeting(pt: Pt, runs: readonly (readonly Pt[])[], ri: number): "free" | "vertex" | Pt {
  let along: Pt | null = null;
  for (let oi = 0; oi < runs.length; oi++) {
    if (oi === ri) continue;
    const other = runs[oi];
    for (let i = 0; i < other.length; i++) {
      if (Math.hypot(other[i].x - pt.x, other[i].y - pt.y) <= MEET_MM) return "vertex";
      if (i + 1 < other.length && !along) {
        const a = other[i];
        const b = other[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2)) : 0;
        if (Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy)) <= MEET_MM) along = unit(a, b);
      }
    }
  }
  return along ?? "free";
}

/** ONE bed along a block's runs (its spine and arms, lib/design-document/block.ts blockSkeleton), in
 *  the runs' own frame: `acrossMm` wide, a rectangle per bend-to-bend stretch of every run, as a multi.
 *  The parts ABUT and never overlap, so the plan strokes no seam and the flowers are not doubled:
 *  a straight stretch is ONE part however many vertices lie on it; two stretches of a bend meet on
 *  their mitre; an arm leaving another run starts on that run's bed EDGE. A run's FREE ends — meeting
 *  no other run — are pulled in by BED_END_MM, as a table's bed stops short of its ends. (An arm that
 *  leaves from another run's very end or bend starts at its centre line and overlaps there.) */
export function bedAlongRuns(runs: readonly (readonly Point[])[], acrossMm: number): Footprint {
  const half = acrossMm / 2;
  const simple = runs.map(straightened);
  const parts: { outline: Point[] }[] = [];
  simple.forEach((run, ri) => {
    if (run.length < 2) return;
    const last = run.length - 2;
    for (let i = 0; i <= last; i++) {
      const a = run[i];
      const b = run[i + 1];
      const u = unit(a, b);
      const n = left(u);
      const at = (c: Pt, v: number, k: number) => ({ x: c.x + n.x * v + u.x * k, y: c.y + n.y * v + u.y * k });
      const butt = (pt: Pt, k: number): [Pt, Pt] => [at(pt, half, k), at(pt, -half, k)];
      // The corners of a bend, shared with the neighbouring stretch: on the line bisecting the turn.
      const mitre = (v: Pt, n0: Pt, n1: Pt): [Pt, Pt] => {
        const d = 1 + dot(n0, n1);
        if (d < MITRE_MIN) return butt(v, 0);
        const m = { x: ((n0.x + n1.x) * half) / d, y: ((n0.y + n1.y) * half) / d };
        return [{ x: v.x + m.x, y: v.y + m.y }, { x: v.x - m.x, y: v.y - m.y }];
      };
      // The corners of a run's own end: pulled in when free, on another stretch's bed edge when it
      // leaves the middle of one (cut parallel to it), square on a point otherwise.
      const runEnd = (pt: Pt, sign: 1 | -1): [Pt, Pt] => {
        const hit = meeting(pt, simple, ri);
        if (hit === "free") return butt(pt, sign * BED_END_MM);
        if (hit === "vertex") return butt(pt, 0);
        const nw = left(hit);
        const d = { x: u.x * sign, y: u.y * sign };
        const side = dot(d, nw);
        if (Math.abs(side) < 0.05) return butt(pt, 0);
        const corner = (sg: number): Pt => {
          const t = (half * Math.sign(side) - sg * half * dot(n, nw)) / side;
          return { x: pt.x + d.x * t + n.x * sg * half, y: pt.y + d.y * t + n.y * sg * half };
        };
        return [corner(1), corner(-1)];
      };
      const [s1, s2] = i > 0 ? mitre(a, left(unit(run[i - 1], a)), n) : runEnd(a, 1);
      const [e1, e2] = i < last ? mitre(b, n, left(unit(b, run[i + 2]))) : runEnd(b, -1);
      if (dot({ x: e1.x - s1.x, y: e1.y - s1.y }, u) < MEET_MM || dot({ x: e2.x - s2.x, y: e2.y - s2.y }, u) < MEET_MM) continue;
      parts.push({ outline: [s1, e1, e2, s2] });
    }
  });
  return { kind: "multi", parts };
}
