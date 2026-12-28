// A קאנט — a band of fabric hung round a table's edge over its cloth (bug round 2026-11-21 §7.1;
// Ravid: "a product like a cloth, just an outline with height and colour"). Category `table-edges`:
// an item ON a table (like a runner, never the table's cloth — it is worn WITH the cloth), along the
// sides it runs on (`Placement.edgeSides`; absent = every side, DECIDE 14), `dropMm` deep
// (`MapAppearance.kant`, default 15 cm). ONE geometry for the plan, the room and the quote: the
// table's sides in its own frame.
import type { Point } from "../design-document/types";
import type { Border } from "./border";

export const KANT_CATEGORY = "table-edges";
export const KANT_DROP_MM = 150;
/** The plan's band: drawn over the cloth's whole 9 cm fall past the top, so it reads at a room's
 *  zoom (a 4 cm band was a hairline under the table's own edge). */
export const KANT_PLAN_BAND_MM = 90;
/** In the room it hangs this far outside the top's edge, over the cloth. */
export const KANT_OUT_MM = 12;
/** …and this thick. */
export const KANT_THICK_MM = 6;

export interface KantSpec {
  dropMm?: number;
}

export function kantDropOf(appearance: { kant?: Record<string, unknown> } | undefined): number {
  const d = Number(appearance?.kant?.dropMm);
  return d > 0 ? d : KANT_DROP_MM;
}

/** What a table is, for its sides: a round one (⌀), a box (W × D), or the outline it is drawn with. */
export interface KantTable {
  diameterMm?: number;
  widthMm?: number;
  depthMm?: number;
  outline?: Point[];
  /** A BLOCK's outline (EVE-160, lib/design-document/block-kant.ts): the side each segment of
   *  `outline` belongs to (`kantSideRuns`) — an arc sampled into many short segments is ONE side, a
   *  straight side cut where two tables meet is one side. Absent = every segment is a side of its own
   *  (a lone table's drawn outline, as before). */
  sideOf?: number[];
}

/** The table's outline in its own frame, and whether it is ONE side all round (a round table). */
export function tableSides(t: KantTable): { points: Point[]; round: boolean } {
  if (t.outline && t.outline.length >= 3) return { points: t.outline, round: false };
  if (t.diameterMm && t.diameterMm > 0) {
    const r = t.diameterMm / 2;
    const n = 48;
    return { points: Array.from({ length: n }, (_, i) => ({ x: r * Math.cos((i / n) * 2 * Math.PI), y: r * Math.sin((i / n) * 2 * Math.PI) })), round: true };
  }
  const w = (t.widthMm ?? 0) / 2;
  const d = (t.depthMm ?? 0) / 2;
  return {
    points: [
      { x: -w, y: -d },
      { x: w, y: -d },
      { x: w, y: d },
      { x: -w, y: d },
    ],
    round: false,
  };
}

/** A table's footprint as the sides a קאנט reads: a circle by its ⌀, a box by W × D, any other drawn
 *  outline by its points. `footprint` is lib/studio/footprint.ts's, typed loosely so this pure module
 *  needs none of it. */
export function kantTableOf(f: { kind: string; diameterMm?: number; widthMm?: number; depthMm?: number }, outline?: Point[]): KantTable {
  if (f.kind === "circle" && f.diameterMm) return { diameterMm: f.diameterMm };
  if (f.kind === "rect") return { widthMm: f.widthMm, depthMm: f.depthMm };
  return outline && outline.length >= 3 ? { outline } : { widthMm: f.widthMm, depthMm: f.depthMm };
}

/** How many sides a table has for a קאנט to choose from (a round one: one). */
export function sideCount(t: KantTable): number {
  const s = tableSides(t);
  if (s.round) return 1;
  if (t.sideOf && t.sideOf.length === s.points.length) return Math.max(0, ...t.sideOf) + 1;
  return s.points.length;
}

/** The side a segment of the outline belongs to. */
const sideOfSegment = (t: KantTable, i: number) => (t.sideOf && t.outline && t.sideOf.length === t.outline.length ? t.sideOf[i] : i);

/** The segments of the outline the chosen sides (absent = all) are made of, by index. */
export function kantSegmentIndices(t: KantTable, edgeSides?: readonly number[]): number[] {
  const { points, round } = tableSides(t);
  const all = points.map((_, i) => i);
  if (round || !edgeSides) return round && edgeSides && !edgeSides.includes(0) ? [] : all;
  return all.filter((i) => edgeSides.includes(sideOfSegment(t, i)));
}

/** The sides chosen (absent = all), as segments of the outline — a round table's one side is every
 *  segment of its circle. */
export function kantSegments(t: KantTable, edgeSides?: readonly number[]): [Point, Point][] {
  const { points } = tableSides(t);
  return kantSegmentIndices(t, edgeSides).map((i) => [points[i], points[(i + 1) % points.length]] as [Point, Point]);
}

/** The metres a קאנט runs — what a row priced by the metre bills. */
export function kantRunMm(t: KantTable, edgeSides?: readonly number[]): number {
  return kantSegments(t, edgeSides).reduce((n, [a, b]) => n + Math.hypot(b.x - a.x, b.y - a.y), 0);
}

/** A strip `from`…`to` mm out from each chosen segment (outward = away from the outline's middle),
 *  one quad per segment, in the table's frame. */
export function kantStrips(t: KantTable, edgeSides: readonly number[] | undefined, from: number, to: number): Point[][] {
  return kantStripsOf(t, kantSegmentIndices(t, edgeSides), from, to);
}

/** The same strips for the given segments of the outline (`kantSegmentIndices`), in their order.
 *
 *  Outward: a lone table's outline away from its middle, as it always was (a table is convex). A
 *  BLOCK's outline (`sideOf`) is often not — the middle of a ח or a U lies in the air between its
 *  arms, and "away from the middle" would hang the inner sides' fabric inside the tables — so there
 *  it is read off the outline's winding instead, which is right for any shape. */
export function kantStripsOf(t: KantTable, segments: readonly number[], from: number, to: number): Point[][] {
  const { points } = tableSides(t);
  const c = points.reduce((m, p) => ({ x: m.x + p.x / points.length, y: m.y + p.y / points.length }), { x: 0, y: 0 });
  const wound = t.sideOf ? Math.sign(signedArea(points)) || 1 : 0;
  return segments.map((i) => {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let n = { x: (b.y - a.y) / len, y: -(b.x - a.x) / len };
    if (wound) n = { x: n.x * wound, y: n.y * wound };
    else {
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if ((mid.x - c.x) * n.x + (mid.y - c.y) * n.y < 0) n = { x: -n.x, y: -n.y };
    }
    const at = (p: Point, k: number) => ({ x: p.x + n.x * k, y: p.y + n.y * k });
    return [at(a, from), at(b, from), at(b, to), at(a, to)];
  });
}

/** The outline's shoelace area: positive for one winding, negative for the other. With the normal
 *  (dy, −dx) of each edge, a positive outline's normals point out of it. */
function signedArea(points: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

// ── A block's outline as SIDES (EVE-160) ───────────────────────────────────────────────────────
//
// A lone table's outline is its sides, one per segment. A block's outline (the union its tables make,
// curves sampled) is not: a round end is dozens of short segments, and a straight side is cut where
// two tables meet. Its sides are runs of segments — a new side starts at a corner, or where a straight
// stretch meets a curve.

/** The turn at a vertex, in degrees, from which it is a corner. */
const CORNER_DEG = 25;
/** A turn under this is no turn at all: a straight side cut where two tables meet. */
const STRAIGHT_DEG = 0.5;
/** Two segments this many times apart in length, meeting at a slight turn, are a straight side
 *  meeting the curve that leaves it. */
const CURVE_RATIO = 3;
/** A segment shorter than this is a jog, not a side (`kantSideRuns`). A round's sampled segments are
 *  longer: a 60 cm round is 64 segments of 29 mm. */
const JOG_MM = 15;

/** The side each segment of a closed outline belongs to (segment i runs from point i to point i+1).
 *  Side 0 starts at the first corner; an outline with no corner at all is one side. */
export function kantSideRuns(points: readonly Point[]): number[] {
  const n = points.length;
  if (n < 3) return points.map(() => 0);
  const seg = (i: number) => {
    const a = points[(i + n) % n];
    const b = points[(i + 1 + n) % n];
    return { x: b.x - a.x, y: b.y - a.y, len: Math.hypot(b.x - a.x, b.y - a.y) };
  };
  // A jog shorter than JOG_MM (two tables a few millimetres out of line, past the union's snap) is
  // no side of its own: the turn is read across it, from the last real segment before it.
  const real = (i: number) => seg(i).len >= JOG_MM;
  // Vertex i joins segment i-1 (or the last real one before it) to segment i.
  const breaks = points.map((_, i) => {
    if (!real(i)) return false;
    let k = i - 1;
    while (k > i - n && !real(k)) k--;
    const u = seg(k);
    const v = seg(i);
    if (!u.len || !v.len) return false;
    const turn = (Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / (u.len * v.len)))) * 180) / Math.PI;
    if (turn >= CORNER_DEG) return true;
    if (turn < STRAIGHT_DEG) return false;
    return Math.max(u.len, v.len) / Math.min(u.len, v.len) > CURVE_RATIO;
  });
  const first = breaks.indexOf(true);
  if (first < 0) return points.map(() => 0);
  const out = new Array<number>(n).fill(0);
  let side = -1;
  for (let k = 0; k < n; k++) {
    const i = (first + k) % n;
    if (breaks[i]) side++;
    out[i] = side;
  }
  return out;
}

/** A side's segments in the order they run round the outline, by index: from the one whose
 *  predecessor is another side. The last side of a block's outline usually wraps past the outline's
 *  first point (kantSideRuns starts side 0 at the first corner, wherever the points start). */
export function kantSideRing(t: KantTable, side: number): number[] {
  const { points } = tableSides(t);
  const n = points.length;
  const own = kantSegmentIndices(t, [side]);
  if (own.length <= 1 || own.length === n) return own;
  const mine = new Set(own);
  const start = own.find((i) => !mine.has((i - 1 + n) % n)) ?? own[0];
  const out: number[] = [];
  for (let k = 0, i = start; k < own.length && mine.has(i); k++, i = (i + 1) % n) out.push(i);
  return out.length === own.length ? out : own;
}

/** The point halfway along a side (along its segments, not between its ends — an arc's middle is on
 *  the arc). */
function sideMiddle(t: KantTable, side: number): Point | null {
  const { points } = tableSides(t);
  const segs = kantSideRing(t, side).map((i) => [points[i], points[(i + 1) % points.length]] as [Point, Point]);
  const total = segs.reduce((n, [a, b]) => n + Math.hypot(b.x - a.x, b.y - a.y), 0);
  if (!segs.length) return null;
  let left = total / 2;
  for (const [a, b] of segs) {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= l) return { x: a.x + ((b.x - a.x) * left) / (l || 1), y: a.y + ((b.y - a.y) * left) / (l || 1) };
    left -= l;
  }
  return segs[segs.length - 1][1];
}

const round4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** The chosen sides as points stored on the placement (`Placement.blockSides`): each side's middle as
 *  a share of the outline's box, −½…½ across its width and depth about its centre. Stored as shares,
 *  not indices, so they still name the same sides when the block's outline changes: a third table
 *  pushed onto a head table keeps its front the front and its far end the far end. */
export function kantSidePoints(t: KantTable, sides: readonly number[], widthMm: number, depthMm: number): Point[] {
  return sides.flatMap((s) => {
    const m = sideMiddle(t, s);
    return m ? [{ x: round4(m.x / (widthMm || 1)), y: round4(m.y / (depthMm || 1)) }] : [];
  });
}

/** Distance from a point to a segment. */
function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + k * dx), p.y - (a.y + k * dy));
}

/** The sides the stored points name on THIS outline: for each, the side nearest it. */
export function kantSidesAt(t: KantTable, points: readonly Point[], widthMm: number, depthMm: number): number[] {
  const { points: ring } = tableSides(t);
  const out = new Set<number>();
  for (const r of points) {
    if (!Number.isFinite(r?.x) || !Number.isFinite(r?.y)) continue;
    const p = { x: r.x * widthMm, y: r.y * depthMm };
    let best = -1;
    let bestD = Infinity;
    ring.forEach((a, i) => {
      const d = toSegment(p, a, ring[(i + 1) % ring.length]);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0) out.add(sideOfSegment(t, best));
  }
  return [...out].sort((a, b) => a - b);
}

// ── Two outlines side for side (EVE-190) ─────────────────────────────────────────────────────────
//
// Where a block's side pick may be carried: onto an outline whose sides come in the same ORDER round
// it, each straight or an arc and running the same way in its block's frame. Not by where each side's
// middle falls in the box (the first cut, PR #140's review): an L with a longer arm, a row with round
// ends and more tables, a T with its stem off the middle are the same sides in another proportion, and
// shares of the box named none of them.

/** How far apart, degrees, two sides may run and still be the same side of two outlines: a block set
 *  a little out of true still answers, a quarter turn does not. */
const SAME_WAY_DEG = 20;
/** A side that turns more than this along its length is an arc (a round end), else straight. */
const ARC_DEG = 30;
/** Two arcs answer when they bend the same way and this near alike. */
const ARC_SLACK_DEG = 45;
/** Two straight sides this many degrees apart or less, next to each other or with a step of at most
 *  STEP_MM between them, are ONE side to the map: a table turned a degree or two in a row draws its
 *  front and its neighbour's as two sides with a jog of a few centimetres (PR #138's outline). Lined
 *  up with #138: it closes the slit of a 240×120 turned 3° into a 6 cm step and keeps it at 3.05°
 *  (PR #140's re-check: a strict 3 left the 3° row unmapped, and its copy ran every side, 12.1 m). */
const NEAR_DEG = 3.05;
const STEP_MM = 100;
/** In the LAST pass, two straights across such a step may run this far apart (EVE-202): #138 closes the
 *  slit of a table turned about its middle while half its depth times the turn's tangent is under its
 *  30 mm mouth, into a step: a 120×60 up to 5.7°, a table 45 deep up to 7.6° (that row maps only to
 *  about 6°: its front's two halves join more than NEAR_DEG apart). At NEAR_DEG a 120×60 row turned 4°
 *  or 5° kept its back as three sides (its back, the step, the other's back), and a copy ran every
 *  side (6.1 m). Next to each other, with no step between, NEAR_DEG still holds. */
const STEP_DEG = 8;

/** A side (or sides read as one) of an outline, as the map compares them. */
interface SideShape {
  sides: number[];
  from: Point;
  to: Point;
  /** Signed turning along it, degrees: an arc's bend. */
  turn: number;
  len: number;
  arc: boolean;
}

const apartDeg = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
const wayOf = (s: SideShape) => (Math.atan2(s.to.y - s.from.y, s.to.x - s.from.x) * 180) / Math.PI;

/** The outline's sides in order round it, one winding for every outline (a box's and a union's alike). */
function sideShapes(t: KantTable): SideShape[] | null {
  const { points, round } = tableSides(t);
  if (round) return null;
  const n = sideCount(t);
  const N = points.length;
  const out: SideShape[] = [];
  for (let side = 0; side < n; side++) {
    const ring = kantSideRing(t, side);
    if (!ring.length) return null;
    const segs = ring.map((i) => [points[i], points[(i + 1) % N]] as const);
    let turn = 0;
    let len = 0;
    segs.forEach(([a, b], k) => {
      len += Math.hypot(b.x - a.x, b.y - a.y);
      if (k === 0) return;
      const [p, q] = segs[k - 1];
      const u = { x: q.x - p.x, y: q.y - p.y };
      const v = { x: b.x - a.x, y: b.y - a.y };
      turn += (Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y) * 180) / Math.PI;
    });
    out.push({ sides: [side], from: segs[0][0], to: segs[segs.length - 1][1], turn, len, arc: Math.abs(turn) > ARC_DEG });
  }
  if (signedArea(points) >= 0) return out;
  return out.reverse().map((s) => ({ ...s, from: s.to, to: s.from, turn: -s.turn }));
}

type Match = (a: SideShape, b: SideShape) => boolean;

const answers: Match = (a, b) =>
  a.arc === b.arc && apartDeg(wayOf(a), wayOf(b)) <= SAME_WAY_DEG && (!a.arc || (Math.sign(a.turn) === Math.sign(b.turn) && Math.abs(a.turn - b.turn) <= ARC_SLACK_DEG));

const chord = (s: SideShape) => Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y);
/** The last pass's match (PR #140's re-check): `answers`, or an END of each, one round and one
 *  straight, running the same way: a row's round end onto a plain row's end, a stadium's arc onto a
 *  row's end and back. Master carried these by where the sides lay in the box; refusing them ran the
 *  copy every side, 2.5 to 6 times the metres. A chord of a mm or less runs no way at all. */
const endFor: Match = (a, b) => answers(a, b) || (a.arc !== b.arc && chord(a) > 1 && chord(b) > 1 && apartDeg(wayOf(a), wayOf(b)) <= SAME_WAY_DEG);

/** More than one turn of `to`'s list meets `from`'s: the pass found the two outlines alike in more
 *  ways than one, and no looser pass may then pick one of them (PR #140's second re-check). */
const SEVERAL = "several";

/** The one turn of `to`'s list that meets `from`'s side for side, null for none, SEVERAL for more. */
function turnOnto(from: readonly SideShape[], to: readonly SideShape[], match: Match): number | null | typeof SEVERAL {
  const n = from.length;
  if (n !== to.length) return null;
  const turns = Array.from({ length: n }, (_, r) => r).filter((r) => from.every((s, i) => match(s, to[(i + r) % n])));
  return turns.length === 1 ? turns[0] : turns.length ? SEVERAL : null;
}

/** How far round, degrees, two straight sides turn for an arc between them to be their CORNER in the
 *  last pass: a round set into an L's or a T's inner corner, or over a row's outer corner, turns the
 *  outline a quarter. A round END turns it half round, and is an end (`endFor`). */
const CORNER_TURN_DEG = [45, 135] as const;

/** The list with near-collinear straight sides read as one (NEAR_DEG, STEP_MM), still in order round.
 *  With `ends` (the last pass), also:
 *  - a straight side, an arc and a straight side whose two straights run NEAR_DEG or less apart: a
 *    table's end with a round over it (its middle 10 mm in, or kissing), the end on either side of
 *    the round. One straight end there, from the first's start to the last's end. The two
 *    straights' lines may stand any distance apart: a Z (a 30 cm step) with a round over each of its
 *    two steps reads as a row, and its front carries onto a plain row's front as master carried it
 *    (by where the sides lay). Held to STEP_MM, as a step with no round is, that copy ran every side,
 *    12 m against 4.8 (PR #140's second re-check);
 *  - an arc between two straights that turn a corner (CORNER_TURN_DEG) is part of that corner, and is
 *    dropped: a round in an L's inner corner, or over a row's outer corner, leaves the plain shape's
 *    sides. Its own sides answer nothing, and are answered by nothing.
 *  With `wide` too (a pass after that one, EVE-202), the straights on either side of a step may run
 *  STEP_DEG apart, and the step may be a short curve: #138's closed slit can leave its mouth and its
 *  step as ONE side, two short pieces turning a quarter. */
function asOne(list: readonly SideShape[], ends = false, wide = false): SideShape[] {
  let out = [...list];
  const near = (a: SideShape, b: SideShape, deg = NEAR_DEG) => !a.arc && !b.arc && apartDeg(wayOf(a), wayOf(b)) <= deg;
  const corner = (a: SideShape, b: SideShape, c: SideShape) => {
    const turned = apartDeg(wayOf(a), wayOf(c));
    return b.arc && !a.arc && !c.arc && turned >= CORNER_TURN_DEG[0] && turned <= CORNER_TURN_DEG[1];
  };
  for (let changed = true; changed && out.length > 2; ) {
    changed = false;
    const n = out.length;
    for (let i = 0; i < n && !changed; i++) {
      const [a, b, c] = [out[i], out[(i + 1) % n], out[(i + 2) % n]];
      const turned = [...out.slice(i), ...out.slice(0, i)];
      if (ends && n > 3 && corner(a, b, c)) {
        out = [a, ...turned.slice(2)];
        changed = true;
        continue;
      }
      const k = near(a, b) ? 2 : n > 3 && (wide || !b.arc) && b.len <= STEP_MM && near(a, c, wide ? STEP_DEG : NEAR_DEG) ? 3 : ends && n > 3 && b.arc && near(a, c) ? 3 : 0;
      if (!k) continue;
      const joined = turned.slice(0, k);
      out = [
        { sides: joined.flatMap((x) => x.sides), from: joined[0].from, to: joined[k - 1].to, turn: 0, len: joined.reduce((m, x) => m + x.len, 0), arc: false },
        ...turned.slice(k),
      ];
      changed = true;
    }
  }
  return out;
}

/** Each side of outline `from` as the sides of `to` it answers, side by side in the same ORDER round
 *  the two (`SideShape`: straight or an arc, the way it runs in its block's frame): the one turn of
 *  `to`'s list of sides that meets `from`'s. Any proportions answer (an L onto an L with a longer arm,
 *  a row with round ends onto a longer one, a T onto a T whose stem is off its middle); a mirrored L,
 *  an L in a frame turned a quarter, a U and a T, a Z and an S do not, nor a row and an L. Failing
 *  that, near-collinear straight sides are read as one on both (`asOne`), so a row with a table turned
 *  a degree or two answers a straight row: its front, both fronts and the step between. Failing that
 *  too, a round END answers a straight one (`endFor`, a straight side, an arc and a straight side read
 *  as one end): a row with round ends onto a plain row and back, front onto front, arc onto end; and a
 *  round in a corner is part of the corner (an L with a round in its inner corner answers a plain L).
 *  Last, straights across a step read as one up to STEP_DEG apart (EVE-202: a narrow row whose slit
 *  #138 closed at 4° or 5°).
 *  Null when none meets, and when a pass finds more than one turn (SEVERAL: no looser pass then
 *  chooses). Every side of `to` is answered, in order, but a corner's round (EVE-190: where a block's
 *  pick may go); a side of `from` that is a corner's round answers nothing (`[]`). */
export function kantSideMap(from: KantTable, to: KantTable): number[][] | null {
  const a = sideShapes(from);
  const b = sideShapes(to);
  if (!a || !b || a.length < 2) return null;
  const passes: [readonly SideShape[], readonly SideShape[], Match][] = [
    [a, b, answers],
    [asOne(a), asOne(b), answers],
    [asOne(a, true), asOne(b, true), endFor],
    [asOne(a, true, true), asOne(b, true, true), endFor],
  ];
  for (const [s, t, match] of passes) {
    const r = turnOnto(s, t, match);
    // Alike in several ways: a looser pass must not choose one (PR #140's second re-check).
    if (r === SEVERAL) return null;
    if (r === null) continue;
    const out: number[][] = Array.from({ length: a.length }, () => []);
    s.forEach((x, i) => {
      for (const id of x.sides) out[id] = [...t[(i + r) % t.length].sides].sort((p, q) => p - q);
    });
    return out;
  }
  return null;
}

/** How near, mm, a side of the outline must lie to a table's own side to run along it. */
const ALONG_MM = 15;

/** How far apart, as the sine of the angle, two segments may point and still run along each other:
 *  20°, more than an arc's sampling turns between its points, far less than a corner. */
const ALONG_SIN = Math.sin((20 * Math.PI) / 180);

/** Do segments a→b and c→d point the same way (either direction)? */
function parallel(a: Point, b: Point, c: Point, d: Point): boolean {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const vx = d.x - c.x;
  const vy = d.y - c.y;
  const lu = Math.hypot(ux, uy);
  const lv = Math.hypot(vx, vy);
  return lu > 0 && lv > 0 && Math.abs(ux * vy - uy * vx) / (lu * lv) <= ALONG_SIN;
}

/** The sides of this outline that run along any of the given segments (in the outline's frame): a
 *  side is on when a point a quarter, half or three quarters along one of its segments lies on one of
 *  them, pointing its way. What a קאנט picked on ONE table of a block, before blocks had sides of
 *  their own, reads as on the block: the stretches of the outline its table's chosen sides make.
 *
 *  Pointing its way, because a side that is now a SEAM meets the outline at its two ends: the middle
 *  of the block's front lies on the seam's end, and without the angle the seam picked the front. */
export function kantSidesAlong(t: KantTable, along: readonly [Point, Point][]): number[] {
  const { points } = tableSides(t);
  const out = new Set<number>();
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    for (const k of [0.25, 0.5, 0.75]) {
      const p = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      if (along.some(([c, d]) => toSegment(p, c, d) <= ALONG_MM && parallel(a, b, c, d))) {
        out.add(sideOfSegment(t, i));
        break;
      }
    }
  });
  return [...out].sort((a, b) => a - b);
}

/** The contour band of a קאנט on the plan (a `Border`, lib/catalog/border.ts): the outermost
 *  `border.widthMm` of the strip that runs from the table's edge to `outerMm`, along the chosen sides
 *  only — a band wider than the strip is the whole strip, never inside the table. One quad per side. */
export function kantBorderStrips(t: KantTable, edgeSides: readonly number[] | undefined, outerMm: number, border: Border): Point[][] {
  const width = Math.min(Math.max(border.widthMm, 0), outerMm);
  if (!(width > 0)) return [];
  return kantStrips(t, edgeSides, outerMm - width, outerMm);
}

/** A side clicked on the plan (or ticked in the panel): the list of sides the קאנט runs on after it.
 *  Absent = every side; turning one off from "all" lists the rest; turning the LAST one off is refused
 *  (the edgeSides come back as they were — a קאנט with no side is no קאנט); every side on again is
 *  absent. A round table has one side and nothing to toggle. */
export function toggleKantSide(t: KantTable, edgeSides: readonly number[] | undefined, side: number): number[] | undefined {
  const n = sideCount(t);
  const asIs = edgeSides ? [...edgeSides] : undefined;
  if (n <= 1 || !Number.isInteger(side) || side < 0 || side >= n) return asIs;
  const on = edgeSides ?? Array.from({ length: n }, (_, i) => i);
  let next: number[];
  if (on.includes(side)) {
    next = on.filter((s) => s !== side);
    if (next.length === 0) return asIs;
  } else {
    next = [...on, side].sort((a, b) => a - b);
  }
  return next.length === n ? undefined : next;
}

/** Two side lists that say the same (absent = every side, so absent equals only absent). */
export function sameKantSides(a: readonly number[] | undefined, b: readonly number[] | undefined): boolean {
  if (!a || !b) return !a && !b;
  return a.length === b.length && a.every((s, i) => s === b[i]);
}
