// The SKIRT of a tablecloth in the room (EVE-130, lib/catalog/cloth.ts): from the bottom of the
// קונטור at the cloth's rim it turns IN under the edge to a line `insetMm` inside the TABLE's outline
// (not the rim's) — for every shape, round, long, oval or a block's outline — and from there falls
// STRAIGHT to the floor, a column: the chairs slide in under the edge (Ravid's review of #97,
// 2026-12-24: "75 cm in, then straight down to the floor").
//
// - The floor line is `evenInset` (lib/studio/footprint.ts) — the contour's own even offset, which
//   gives up (null) before a loop turns inside out or closes on nothing (its 2%-of-the-area rule).
//   `skirtInsetFor` holds the inset to the deepest one that still has a floor line: a small table's
//   skirt is clamped, never crossed through its middle (Ravid: "clamp the inset when the shape is
//   smaller than it"). The floor line must also have ROOM FOR THE FOLDS (`roomMm`: the fold depth +
//   SKIRT_FOLD_CLEAR_MM) — the folds push the column in as well as out, and on a 120-deep table the
//   floor line is a thin loop whose front and back would fold through each other (PR #97 review). The
//   room is asked of the floor line itself (its own inset, its own 2% rule), so a ⌀180, whose ring is
//   15 cm, keeps its whole 75 cm; a 240×120 clamps to 55.5 cm (57.6 with no room).
// - Each rim point falls to its NEAREST point on the floor line. Rim and floor line are both offsets
//   of the table's outline, so the nearest point moves along the floor line as the rim point moves
//   along the rim — no seam jumps; the rim points round a corner fan onto its corner.
// - The turn takes the top SKIRT_TURN_MM of the skirt's height (or all of a shorter skirt), on an
//   EASE-OUT (`skirtEase`): it leaves the rim almost level and arrives upright, so the column below
//   it has no kink. Below the turn the skirt is a straight column at the inset line, folds and all.
//   (The first build was one ease over the whole height — a cone; Ravid wanted the column.)
//
// Pure: no three. The viewer stitches the surface (components/scene/scene-geometry.ts drapeGeometry);
// what a check needs is here. Self-checked: npm run check:scene-cloth.
import type { Point } from "@/lib/studio/hall";
import { evenInset, flattenEdge, type BuiltOutline } from "@/lib/studio/footprint";

/** How much of the skirt's height, from its top, the turn in under the edge takes. */
export const SKIRT_TURN_MM = 150;
/** The gap kept between the deepest inward folds of a skirt's two sides (or past a round's centre). */
export const SKIRT_FOLD_CLEAR_MM = 10;

/** The share of the skirt's height the turn takes, for a skirt `hMm` high. */
export const skirtTurnShare = (hMm: number): number => (hMm > 0 ? Math.min(1, SKIRT_TURN_MM / hMm) : 1);

/** The share of the way in from the rim to the inset line at `t` (0 at the top of the skirt, 1 at
 *  the floor), the turn taking the top `turn` of it: quadratic ease-out over the turn — in fast under
 *  the edge, upright at its end — then 1, the straight column. */
export const skirtEase = (t: number, turn = 1): number => {
  const u = Math.max(0, Math.min(1, turn > 0 ? t / turn : 1));
  return 1 - (1 - u) * (1 - u);
};

/** The deepest inset, at most `wantMm`, that still leaves the outline a floor line with `roomMm` of
 *  its own inside it (whole mm) — 0 when even the outline itself has no such room. */
export function skirtInsetFor(outline: BuiltOutline, wantMm: number, roomMm = 0): number {
  const want = Math.max(0, Math.round(wantMm));
  const fits = (mm: number): boolean => {
    const line = evenInset(outline, mm);
    return !!line && (roomMm <= 0 || !!evenInset(line, roomMm));
  };
  if (want === 0 || fits(want)) return want;
  if (!fits(0)) return 0;
  let lo = 0;
  let hi = want;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid)) lo = mid;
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
 *  skirt (inset 0, or nothing left inside). The inset is clamped by `skirtInsetFor`, with room for
 *  folds `foldMm` deep (+ SKIRT_FOLD_CLEAR_MM). Remembered by outline and sizes — a hall's tables
 *  repeat a handful of footprints, and the clamp's search is ~20 insets (PR #97 review); the answer is
 *  shared, so never change it. */
export function skirtFoot(piece: BuiltOutline, insetMm: number, foldMm = 0): { insetMm: number; foot: Point[] } | null {
  const key = `${insetMm}|${foldMm}|${JSON.stringify(piece)}`;
  const known = feet.get(key);
  if (known !== undefined) return known;
  if (feet.size >= FEET_KEPT) feet.clear();
  const found = footOf(piece, insetMm, foldMm > 0 ? foldMm + SKIRT_FOLD_CLEAR_MM : 0);
  feet.set(key, found);
  return found;
}
const FEET_KEPT = 256;
const feet = new Map<string, { insetMm: number; foot: Point[] } | null>();

function footOf(piece: BuiltOutline, insetMm: number, roomMm: number): { insetMm: number; foot: Point[] } | null {
  const inset = skirtInsetFor(piece, insetMm, roomMm);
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
 *  before the folds the viewer adds. `turn` is `skirtTurnShare` of the skirt's height. */
export function skirtAt(rim: Point, foot: Point, t: number, turn = 1): Point {
  const k = skirtEase(t, turn);
  return { x: rim.x + (foot.x - rim.x) * k, y: rim.y + (foot.y - rim.y) * k };
}
