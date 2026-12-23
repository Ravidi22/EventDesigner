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
const distToSegment = (p: Point, a: Point, b: Point): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

/** ONE bed along a block's runs (its spine and arms, lib/design-document/block.ts blockSkeleton), in
 *  the runs' own frame: a rectangle `acrossMm` wide for every straight segment, as a multi. A run's
 *  FREE ends — not meeting another run — are pulled in by BED_END_MM, as a table's bed stops short of
 *  its ends; an end that meets another run (an arm's foot on the spine) is not. A bend is filled to a
 *  square corner. A segment that the pull-in eats away is dropped. */
export function bedAlongRuns(runs: readonly (readonly Point[])[], acrossMm: number): Footprint {
  const parts: { outline: Point[] }[] = [];
  const half = acrossMm / 2;
  runs.forEach((run, ri) => {
    if (run.length < 2) return;
    const meets = (pt: Point) =>
      runs.some((other, oi) => {
        if (oi === ri) return false;
        for (let i = 0; i < other.length; i++) {
          if (Math.hypot(other[i].x - pt.x, other[i].y - pt.y) <= MEET_MM) return true;
          if (i + 1 < other.length && distToSegment(pt, other[i], other[i + 1]) <= MEET_MM) return true;
        }
        return false;
      });
    const freeStart = !meets(run[0]);
    const freeEnd = !meets(run[run.length - 1]);
    const last = run.length - 2;
    for (let i = 0; i <= last; i++) {
      const a = run[i];
      const b = run[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < MEET_MM) continue;
      const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
      let from = 0;
      let to = len;
      if (i === 0 && freeStart) from += BED_END_MM;
      if (i === last && freeEnd) to -= BED_END_MM;
      // A bend: carry each segment half a bed past the vertex so the corner is not notched.
      if (i > 0) {
        const p = run[i - 1];
        const lp = Math.hypot(a.x - p.x, a.y - p.y);
        if (lp > 0 && Math.abs((a.x - p.x) / lp * u.y - (a.y - p.y) / lp * u.x) > 0.02) from -= half;
      }
      if (i < last) {
        const q = run[i + 2];
        const lq = Math.hypot(q.x - b.x, q.y - b.y);
        if (lq > 0 && Math.abs(u.x * ((q.y - b.y) / lq) - u.y * ((q.x - b.x) / lq)) > 0.02) to += half;
      }
      if (to - from < MEET_MM) continue;
      const n = { x: -u.y * half, y: u.x * half };
      const s = { x: a.x + u.x * from, y: a.y + u.y * from };
      const e = { x: a.x + u.x * to, y: a.y + u.y * to };
      parts.push({ outline: [{ x: s.x + n.x, y: s.y + n.y }, { x: e.x + n.x, y: e.y + n.y }, { x: e.x - n.x, y: e.y - n.y }, { x: s.x - n.x, y: s.y - n.y }] });
    }
  });
  return { kind: "multi", parts };
}
