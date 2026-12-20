// The tapered SKIRT of a tablecloth in the room (EVE-130, lib/catalog/cloth.ts): from the bottom of
// the קונטור at the cloth's rim it slopes INWARD to a floor line `insetMm` inside the TABLE's outline
// (not the rim's) — for every shape, round, long, oval or a block's outline — so the chairs slide in
// under the edge.
//
// - The floor line is `evenInset` (lib/studio/footprint.ts) — the contour's own even offset, which
//   gives up (null) before a loop turns inside out or closes on nothing (its 2%-of-the-area rule).
//   `skirtInsetFor` holds the inset to the deepest one that still has a floor line: a small table's
//   skirt is clamped, never crossed through its middle (Ravid: "clamp the inset when the shape is
//   smaller than it"). No margin of our own past that rule: a ⌀180 keeps its whole 75 cm.
// - Each rim point falls to its NEAREST point on the floor line. Rim and floor line are both offsets
//   of the table's outline, so the nearest point moves along the floor line as the rim point moves
//   along the rim — no seam jumps; the rim points round a corner fan onto its corner.
// - The slope is an EASE-OUT, not a straight cone (`skirtEase`): the skirt tucks in under the edge
//   and meets the floor upright, as fabric settles. Measured at seat height (450) on a 120-deep table
//   (the inset clamped to ~57cm): a straight cone is ~13cm inside the edge, so a chair tucked 11cm
//   (CHAIR_TUCK_MM) clears it by ~1cm with the folds — any deeper chair or a cushion goes through;
//   the ease is ~27cm inside (~15cm clear). The floor line is exactly where Ravid set it either way.
//
// Pure: no three. The viewer stitches the surface (components/scene/scene-geometry.ts drapeGeometry);
// what a check needs is here. Self-checked: npm run check:scene-cloth.
import type { Point } from "@/lib/studio/hall";
import { evenInset, flattenEdge, type BuiltOutline } from "@/lib/studio/footprint";

/** The share of the way in from the rim to the floor line at `t` (0 at the top of the skirt, 1 at
 *  the floor): quadratic ease-out — in fast under the edge, upright at the floor. */
export const skirtEase = (t: number): number => {
  const u = Math.max(0, Math.min(1, t));
  return 1 - (1 - u) * (1 - u);
};

/** The deepest inset, at most `wantMm`, that still leaves the outline a floor line (whole mm). */
export function skirtInsetFor(outline: BuiltOutline, wantMm: number): number {
  const want = Math.max(0, Math.round(wantMm));
  if (want === 0 || evenInset(outline, want)) return want;
  let lo = 0;
  let hi = want;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (evenInset(outline, mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** A closed outline as points, its curves flattened. */
export function loopOf(o: BuiltOutline): Point[] {
  const n = o.outline.length;
  return o.outline.flatMap((a, i) => flattenEdge(a, o.outline[(i + 1) % n], o.edgeCurves?.[i]).slice(0, -1));
}

/** The skirt's floor line under one piece of a table's outline: its points, or null for a straight
 *  skirt (inset 0, or nothing left inside). The inset is clamped by `skirtInsetFor`. */
export function skirtFoot(piece: BuiltOutline, insetMm: number): { insetMm: number; foot: Point[] } | null {
  const inset = skirtInsetFor(piece, insetMm);
  if (inset <= 0) return null;
  const o = evenInset(piece, inset);
  if (!o) return null;
  const foot = loopOf(o);
  return foot.length >= 3 ? { insetMm: inset, foot } : null;
}

/** The point of the closed loop nearest `p`. */
export function nearestOnLoop(p: Point, loop: readonly Point[]): Point {
  let best = loop[0];
  let bestD = Infinity;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

/** Where the skirt that leaves the rim at `rim` (its floor point `foot`) passes at `t` down it —
 *  before the folds the viewer adds. */
export function skirtAt(rim: Point, foot: Point, t: number): Point {
  const k = skirtEase(t);
  return { x: rim.x + (foot.x - rim.x) * k, y: rim.y + (foot.y - rim.y) * k };
}
