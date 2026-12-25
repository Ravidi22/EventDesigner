// Stairs that run on across a seam.
//
// Two stages pushed flush and GROUPED (not merged) are still two stages, each with its own edge
// items — and where both carry a flight along the same line, the plan used to draw two flights with
// a riser-line between them where the stages meet. A crew reads that as two flights. They are one:
// the same treads, continued. So items of the SAME KIND on DIFFERENT stages that stand end to end
// along one line — collinear to within a couple of degrees, their ends within a few centimetres,
// the same depth, the same side of the line — are drawn as ONE run: one polygon, each tread one line
// across the lot, nothing between them.
//
// A DRAWING, and only that. The items stay what they are: the quote and the packing list count each
// stage's own, the grips address each one (app/(app)/studio/canvas-stage.tsx EdgeItemHandles), and a
// merge (lib/design-document/stage.ts tidyEdgeItems) is still what makes them one item. Shapes come
// in ROOM coordinates (stage.ts edgeItemInRoom), so items of two differently turned stages compare.
// Straight items only: a run round a curve is one stage's own, and a ramp carries an arrow.
//
// Pure, no DOM, self-checked: `npm run check:edge-runs`.
import type { Point, StageEdgeKind } from "./types";
import { edgeItemInRoom, edgeItemShape, type DeckLookup, type EdgeItemShape, type StagePlacement } from "./stage";
import { walkingLine, walkingPadMm, type ClimbArrow } from "../venues/climb";

/** One edge item as the room sees it. */
export interface EdgeRunMember {
  stageId: string;
  itemId: string;
  /** In room coordinates (lib/design-document/stage.ts edgeItemInRoom). */
  shape: EdgeItemShape;
  /** The stage says `corners: false` — no corner piece is made of this item's end (stageCorners'
   *  own switch, honoured across stages too). */
  noCorner?: true;
}

/** A stage's edge items as the room sees them, remembered per stage placement object (and per deck
 *  lookup) — a drag frame of something else re-reads nothing. The canvas, the printed map and the
 *  quote all ask here. */
const stageMembers = new WeakMap<StagePlacement, { deckOf: DeckLookup; members: EdgeRunMember[] }>();
export function stageEdgeMembers(p: StagePlacement, deckOf: DeckLookup): EdgeRunMember[] {
  const hit = stageMembers.get(p);
  if (hit && hit.deckOf === deckOf) return hit.members;
  const members = (p.stage.stairs ?? []).flatMap((st): EdgeRunMember[] => {
    const shape = edgeItemShape(p.stage, st, deckOf);
    return shape ? [{ stageId: p.id, itemId: st.id, shape: edgeItemInRoom(p, shape), ...(p.stage.corners === false ? { noCorner: true as const } : {}) }] : [];
  });
  stageMembers.set(p, { deckOf, members });
  return members;
}

/** Several items drawn as one run. */
export interface JoinedRun {
  kind: StageEdgeKind;
  inner: boolean;
  /** In room coordinates: the one rectangle the items make between them. */
  polygon: Point[];
  /** A flight's treads, each one line across the whole run. */
  treads: [Point, Point][];
  /** A flight's walking line, ONE for the run, up its middle — the dot at the foot on the floor,
   *  the arrowhead where it reaches the deck (stage.ts EdgeItemShape.climb). */
  arrow?: ClimbArrow;
  /** Down its middle, end to end. */
  midline: Point[];
  /** A banquette run's sofa sides — every member's own cushions and backrest lines, in room
   *  coordinates (QA BQ-7: they vanished where the run was drawn as one). */
  cushions: Point[][];
  backs: [Point, Point][];
  members: { stageId: string; itemId: string }[];
}

/** Two items join when their lines are within this of parallel… */
export const JOIN_ANGLE_DEG = 2;
/** …their lines this close, and their ends this close (or overlapping by no more than this). */
export const JOIN_GAP_MM = 30;
/** …and they are this close in depth. */
const JOIN_DEPTH_MM = 5;

export const rad = (deg: number) => (deg * Math.PI) / 180;

interface Line {
  m: EdgeRunMember;
  /** The item's edge line: its start, the unit direction along it, its length. */
  p0: Point;
  u: Point;
  L: number;
  /** From the edge to the item's far side. */
  v: Point;
}

/** The runs two or more items make between them — every item that joins nothing is left out. */
export function joinEdgeRuns(items: readonly EdgeRunMember[]): JoinedRun[] {
  const lines: Line[] = items.flatMap((m) => {
    const s = m.shape;
    if (s.polygon.length !== 4 || s.kind === "ramp") return [];
    const [p0, p1, , p3] = s.polygon;
    const L = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    if (L < 1) return [];
    return [{ m, p0, u: { x: (p1.x - p0.x) / L, y: (p1.y - p0.y) / L }, L, v: { x: p3.x - p0.x, y: p3.y - p0.y } }];
  });
  const parent = lines.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const sinTol = Math.sin(rad(JOIN_ANGLE_DEG));
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      const A = lines[i];
      const B = lines[j];
      if (A.m.stageId === B.m.stageId) continue;
      if (A.m.shape.kind !== B.m.shape.kind || A.m.shape.inner !== B.m.shape.inner) continue;
      if (Math.abs(A.m.shape.depthMm - B.m.shape.depthMm) > JOIN_DEPTH_MM) continue;
      // Parallel (either way round)…
      if (Math.abs(A.u.x * B.u.y - A.u.y * B.u.x) > sinTol) continue;
      // …standing out to the same side of the line…
      if (A.v.x * B.v.x + A.v.y * B.v.y <= 0) continue;
      // …on the same line…
      const off = Math.abs((B.p0.x - A.p0.x) * A.u.y - (B.p0.y - A.p0.y) * A.u.x);
      if (off > JOIN_GAP_MM) continue;
      // …and end to end along it.
      const along = (q: Point) => (q.x - A.p0.x) * A.u.x + (q.y - A.p0.y) * A.u.y;
      const e0 = along(B.p0);
      const e1 = along({ x: B.p0.x + B.u.x * B.L, y: B.p0.y + B.u.y * B.L });
      const gap = Math.max(0 - Math.max(e0, e1), Math.min(e0, e1) - A.L);
      if (gap > JOIN_GAP_MM || gap < -JOIN_GAP_MM) continue;
      parent[find(j)] = find(i);
    }
  const groups = new Map<number, Line[]>();
  lines.forEach((l, i) => {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), l]);
  });
  const out: JoinedRun[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const ref = group[0];
    const along = (q: Point) => (q.x - ref.p0.x) * ref.u.x + (q.y - ref.p0.y) * ref.u.y;
    const ends = group.flatMap((l) => [along(l.p0), along({ x: l.p0.x + l.u.x * l.L, y: l.p0.y + l.u.y * l.L })]);
    const lo = Math.min(...ends);
    const hi = Math.max(...ends);
    const at = (s: number, k = 0): Point => ({ x: ref.p0.x + ref.u.x * s + ref.v.x * k, y: ref.p0.y + ref.u.y * s + ref.v.y * k });
    const depth = Math.hypot(ref.v.x, ref.v.y) || 1;
    // Each tread, by how far across the item it lies, drawn once across the whole run.
    const offsets = [...new Set(ref.m.shape.treads.map(([a]) => Math.round(((a.x - ref.p0.x) * ref.v.x + (a.y - ref.p0.y) * ref.v.y) / depth)))].sort((a, b) => a - b);
    // One walking line up the middle of the whole run: `v` points from the edge to the far side, so
    // an outer flight is climbed from the far side (the floor) to the edge, a recessed one from the
    // edge (the floor) to the far side (the deck).
    const pad = walkingPadMm(depth) / depth;
    const mid = (lo + hi) / 2;
    const [foot, top] = ref.m.shape.inner ? [at(mid, pad), at(mid, 1 - pad)] : [at(mid, 1 - pad), at(mid, pad)];
    out.push({
      kind: ref.m.shape.kind,
      inner: ref.m.shape.inner,
      polygon: [at(lo), at(hi), at(hi, 1), at(lo, 1)],
      treads: offsets.map((o) => [at(lo, o / depth), at(hi, o / depth)] as [Point, Point]),
      ...(ref.m.shape.kind === "stairs" ? { arrow: walkingLine(foot, top, hi - lo) } : {}),
      midline: [at(lo, 0.5), at(hi, 0.5)],
      cushions: group.flatMap((l) => l.m.shape.cushions),
      backs: group.flatMap((l) => l.m.shape.backs),
      members: group.map((l) => ({ stageId: l.m.stageId, itemId: l.m.itemId })),
    });
  }
  return out;
}

/** The items a set of runs draws, by stage — what each stage must then leave out of its own drawing.
 *  Keyed by STAGE as well as item: a copied stage keeps its items' ids, so a skip by item id alone
 *  drew the copy's banquette invisibly whenever the original's was in a run (QA EI-14). */
export function joinedItemsByStage(runs: readonly JoinedRun[], corners: readonly AcrossCorner[] = []): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const take = (m: { stageId: string; itemId: string }) => {
    const set = out.get(m.stageId) ?? new Set<string>();
    set.add(m.itemId);
    out.set(m.stageId, set);
  };
  for (const r of runs) r.members.forEach(take);
  // A banquette cut on a mitre is drawn whole by its corner (AcrossCorner.mitred).
  for (const c of corners) c.mitred?.forEach(take);
  return out;
}

// ── A corner across two stages ──────────────────────────────────────────────────────────────────
//
// Two banquettes of DIFFERENT stages whose edge lines meet square at one point turn the corner as one
// stage's own do (stage.ts stageCorners): where the square between their ends is empty (an OUTSIDE
// corner) a corner seat fills it, d1 × d2; where they overlap (an INSIDE corner, the L's inner
// angle) they are cut on the mitre so they meet without standing through each other. A drawing, and
// — for the outside seat on two stages — one more piece of banquette on the quote (measure.ts).

export interface AcrossCorner {
  kind: "outside" | "inside";
  /** Outside: the d1 × d2 corner seat, room coordinates. */
  seat?: Point[];
  /** Inside: each member's polygon cut on the mitre, replacing its own drawing (its sofa sides and
   *  middle line come with it, the middle line trimmed where the mitre cuts it). */
  mitred?: {
    stageId: string;
    itemId: string;
    polygon: Point[];
    midline: Point[];
    cushions: Point[][];
    backs: [Point, Point][];
    /** What the cut did to the member's own rectangle, so a RUN it stands in can be cut the same way
     *  (cutRunsOnMitres): the corner it dropped, the diagonal's far end it took instead, and where its
     *  middle line now starts. */
    drop: Point;
    tip: Point;
    into: Point;
  }[];
  /** What the quote's run adds (outside only): the lesser depth, as stageCorners' banquette corner. */
  depthMm: number;
  members: [{ stageId: string; itemId: string }, { stageId: string; itemId: string }];
}

interface End {
  m: EdgeRunMember;
  /** The end that meets, the direction from it along the item's edge line, its depth vector, its length. */
  c: Point;
  away: Point;
  v: Point;
  L: number;
  atStart: boolean;
}

const endsOf = (m: EdgeRunMember): End[] => {
  const s = m.shape;
  if (s.kind !== "bench" || s.inner || s.polygon.length !== 4) return [];
  const [p0, p1, , p3] = s.polygon;
  const L = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  if (L < 1) return [];
  const u = { x: (p1.x - p0.x) / L, y: (p1.y - p0.y) / L };
  const v = { x: p3.x - p0.x, y: p3.y - p0.y };
  return [
    { m, c: p0, away: u, v, L, atStart: true },
    { m, c: p1, away: { x: -u.x, y: -u.y }, v, L, atStart: false },
  ];
};
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const half = (a: Point): Point => ({ x: a.x / 2, y: a.y / 2 });

/** One member cut on the mitre against `other` (an inside corner): the corner of its end, and the
 *  triangle of the overlap on the other's side of the diagonal, come off — the diagonal runs from the
 *  edge lines' meeting point to the far corner of the square the two depths make. */
function mitreOf(a: End, other: End): { polygon: Point[]; midline: Point[]; drop: Point; tip: Point; into: Point } {
  const [p0, p1, p2, p3] = a.m.shape.polygon;
  // Where the diagonal reaches this item's far line: its depth vector, then the other's.
  const tip = plus(plus(a.c, a.v), other.v);
  const polygon = a.atStart ? [p0, p1, p2, tip] : [p0, p1, tip, p3];
  // Its middle line starts where the diagonal crosses it: half the other's depth along.
  const into = plus(plus(a.c, half(a.v)), half(other.v));
  const mid = a.m.shape.midline;
  const far = mid.length === 2 ? (a.atStart ? mid[1] : mid[0]) : plus(plus(a.c, half(a.v)), { x: a.away.x * a.L, y: a.away.y * a.L });
  return { polygon, midline: a.atStart ? [into, far] : [far, into], drop: a.atStart ? p3 : p2, tip, into };
}

/** The corners banquettes of different stages make between them. Pairs of kind "bench", not recessed,
 *  on DIFFERENT stages, their edge lines square (within JOIN_ANGLE_DEG) and an end of each within
 *  JOIN_GAP_MM of the other's, standing on one floor. Stairs never turn a corner across stages. An end
 *  that meets another banquette of its OWN stage is that stage's joint (stageCorners' seat, or a
 *  flush or mitred joint) and is never offered across — a second seat there would be billed twice. A
 *  banquette is mitred at both ends only when it is longer than the two depths that cut it, or the
 *  two diagonals would cross on its far line. */
export function edgeCornersAcross(items: readonly EdgeRunMember[]): AcrossCorner[] {
  const all = items.flatMap((m) => (m.noCorner ? [] : endsOf(m)));
  const sinTol = Math.sin(rad(JOIN_ANGLE_DEG));
  const out: AcrossCorner[] = [];
  const used = new Set<string>();
  const key = (e: End) => `${e.m.stageId}|${e.m.itemId}|${e.atStart ? 0 : 1}`;
  for (const e of all)
    if (all.some((f) => f.m.stageId === e.m.stageId && f.m.itemId !== e.m.itemId && Math.hypot(f.c.x - e.c.x, f.c.y - e.c.y) <= JOIN_GAP_MM)) used.add(key(e));
  /** How far along each banquette's far line an inside mitre has already cut, from its other end. */
  const cutMm = new Map<string, number>();
  const memberKey = (e: End) => `${e.m.stageId}|${e.m.itemId}`;
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const A = all[i];
      const B = all[j];
      if (A.m.stageId === B.m.stageId) continue;
      if (Math.hypot(A.c.x - B.c.x, A.c.y - B.c.y) > JOIN_GAP_MM) continue;
      // Square: the edge lines turn through a right angle.
      if (Math.abs(dot(A.away, B.away)) > sinTol) continue;
      // One floor, climbed the same way (stageCorners' own rule).
      if (Math.abs(A.m.shape.floorMm - B.m.shape.floorMm) > 1 || A.m.shape.outer !== B.m.shape.outer) continue;
      if (used.has(key(A)) || used.has(key(B))) continue;
      // Where each one's body lies against the other's edge line: away from it, the square between
      // the ends is empty; toward it, they stand through each other.
      const a = dot(A.v, B.away);
      const b = dot(B.v, A.away);
      const dA = Math.hypot(A.v.x, A.v.y);
      const dB = Math.hypot(B.v.x, B.v.y);
      const members: AcrossCorner["members"] = [
        { stageId: A.m.stageId, itemId: A.m.itemId },
        { stageId: B.m.stageId, itemId: B.m.itemId },
      ];
      if (a < -1 && b < -1) {
        used.add(key(A));
        used.add(key(B));
        const c = A.c;
        out.push({ kind: "outside", seat: [c, plus(c, A.v), plus(plus(c, A.v), B.v), plus(c, B.v)], depthMm: Math.min(dA, dB), members });
      } else if (a > 1 && b > 1 && A.L > dB + (cutMm.get(memberKey(A)) ?? 0) && B.L > dA + (cutMm.get(memberKey(B)) ?? 0)) {
        used.add(key(A));
        used.add(key(B));
        cutMm.set(memberKey(A), (cutMm.get(memberKey(A)) ?? 0) + dB);
        cutMm.set(memberKey(B), (cutMm.get(memberKey(B)) ?? 0) + dA);
        const ma = mitreOf(A, B);
        const mb = mitreOf(B, A);
        out.push({
          kind: "inside",
          depthMm: 0,
          mitred: [
            { stageId: A.m.stageId, itemId: A.m.itemId, polygon: ma.polygon, midline: ma.midline, cushions: A.m.shape.cushions, backs: A.m.shape.backs, drop: ma.drop, tip: ma.tip, into: ma.into },
            { stageId: B.m.stageId, itemId: B.m.itemId, polygon: mb.polygon, midline: mb.midline, cushions: B.m.shape.cushions, backs: B.m.shape.backs, drop: mb.drop, tip: mb.tip, into: mb.into },
          ],
          members,
        });
      }
    }
  return out;
}

/** A member turned to its canonical side: its edge line the strip's other long side, its depth the
 *  other way. The same strip — what a LOOSE banquette needs to join one standing the other way round
 *  (turned 180°), whose "back" faces the opposite way (joinEdgeRuns wants both out to one side). */
export function sameSide(m: EdgeRunMember): EdgeRunMember {
  const [p0, , , p3] = m.shape.polygon;
  if (m.shape.polygon.length !== 4) return m;
  const v = { x: p3.x - p0.x, y: p3.y - p0.y };
  if (v.y > 1e-6 || (Math.abs(v.y) <= 1e-6 && v.x > 0)) return m;
  return flipEdge(m);
}

/** A member with its edge line and far line swapped (its depth the other way): the same strip seen from
 *  its other long side. A loose banquette's back is fixed at its local −y, so at a corner either of its
 *  two long sides may be the one that meets the other piece's. */
function flipEdge(m: EdgeRunMember): EdgeRunMember {
  const [p0, p1, p2, p3] = m.shape.polygon;
  if (m.shape.polygon.length !== 4) return m;
  return { ...m, shape: { ...m.shape, polygon: [p3, p2, p1, p0], lines: [...m.shape.lines].reverse(), base: m.shape.foot, foot: m.shape.base, farLine: [p0, p1] } };
}

/** The area two convex polygons share (Sutherland–Hodgman), mm². */
function sharedAreaMm2(subject: readonly Point[], clip: readonly Point[]): number {
  const shoelace = (q: readonly Point[]) => q.reduce((n, p, i) => n + (p.x * q[(i + 1) % q.length].y - q[(i + 1) % q.length].x * p.y), 0) / 2;
  const orient = shoelace(clip) >= 0 ? 1 : -1;
  let out = [...subject];
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const side = (p: Point) => orient * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
    const next: Point[] = [];
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length];
      const sp = side(p);
      const sq = side(q);
      if (sp >= 0) next.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        next.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      }
    });
    out = next;
  }
  return out.length < 3 ? 0 : Math.abs(shoelace(out));
}

/** The corner squares loose banquettes make, whichever way round each stands: for every pair, the edge
 *  line or the far line of each (four ways) is tried against the other's, and an OUTSIDE square — the
 *  corner the two strips leave empty — is kept. One per pair; a square that would lie over a THIRD
 *  piece (a T: one upright on the joint of a run) is not a corner and is left out; and no END of a piece
 *  holds two (a piece's end that already has a square is not offered to a third). */
function looseCorners(members: readonly EdgeRunMember[]): AcrossCorner[] {
  const out: AcrossCorner[] = [];
  const used = new Set<string>();
  /** Which end of its strip a point stands at: the first (polygon[0], [3]) or the second ([1], [2]). */
  const endKey = (m: EdgeRunMember, c: Point) => {
    const poly = m.shape.polygon;
    const nearest = poly.reduce((best, q, k) => (Math.hypot(q.x - c.x, q.y - c.y) < Math.hypot(poly[best].x - c.x, poly[best].y - c.y) ? k : best), 0);
    return `${m.itemId}|${nearest === 0 || nearest === 3 ? 0 : 1}`;
  };
  for (let i = 0; i < members.length; i++)
    for (let j = i + 1; j < members.length; j++) {
      const sides = (m: EdgeRunMember) => [m, flipEdge(m)];
      let found: AcrossCorner | undefined;
      for (const A of sides(members[i])) {
        for (const B of sides(members[j])) {
          found = edgeCornersAcross([A, B]).find((c) => c.kind === "outside");
          if (found) break;
        }
        if (found) break;
      }
      if (!found?.seat) continue;
      const seat = found.seat;
      if (members.some((m, k) => k !== i && k !== j && sharedAreaMm2(seat, m.shape.polygon) > 1)) continue;
      const keys = [endKey(members[i], seat[0]), endKey(members[j], seat[0])];
      if (keys.some((k) => used.has(k))) continue;
      keys.forEach((k) => used.add(k));
      out.push(found);
    }
  return out;
}

/** Every mitre cut into ONE drawing of each banquette. A banquette that is part of a straight run
 *  across stages AND meets another stage's at an inside corner has the run's rectangle cut on the same
 *  diagonal (its mitred polygon would otherwise be painted over the run's full one, the removed
 *  triangle still showing). One NOT in a run but mitred at both ends (the middle of a U of three flush
 *  stages) is drawn once, by its first corner, with both cuts — each corner's own copy kept the other
 *  end square, and the two together were the whole rectangle again. */
export function cutRunsOnMitres(runs: readonly JoinedRun[], corners: readonly AcrossCorner[]): { runs: JoinedRun[]; corners: AcrossCorner[] } {
  const cut = runs.map((r) => ({ ...r, polygon: [...r.polygon], midline: [...r.midline] }));
  const inRun = (stageId: string, itemId: string) => cut.find((r) => r.members.some((m) => m.stageId === stageId && m.itemId === itemId));
  const nearest = (pts: Point[], q: Point) => pts.reduce((best, p, i) => (Math.hypot(p.x - q.x, p.y - q.y) < Math.hypot(pts[best].x - q.x, pts[best].y - q.y) ? i : best), 0);
  const near = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y) <= 2 * JOIN_GAP_MM + 1;
  /** One cut into a drawing already made: the corner it drops becomes the diagonal's tip, and the middle
   *  line's end nearest where the cut leaves it moves there — both, or (no such corner) neither. */
  const cutInto = (shape: { polygon: Point[]; midline: Point[] }, m: { drop: Point; tip: Point; into: Point }) => {
    const i = nearest(shape.polygon, m.drop);
    if (!near(shape.polygon[i], m.drop)) return;
    shape.polygon[i] = m.tip;
    if (shape.midline.length === 2) shape.midline[nearest(shape.midline, m.into)] = m.into;
  };
  type Mitred = NonNullable<AcrossCorner["mitred"]>[number];
  const once = new Map<string, Mitred>();
  const drawn: AcrossCorner[] = [];
  for (const c of corners) {
    if (!c.mitred) {
      drawn.push(c);
      continue;
    }
    const free: Mitred[] = [];
    for (const m of c.mitred) {
      const run = inRun(m.stageId, m.itemId);
      if (run) {
        cutInto(run, m);
        continue;
      }
      const k = `${m.stageId}|${m.itemId}`;
      const first = once.get(k);
      if (first) {
        cutInto(first, m);
        continue;
      }
      const own = { ...m, polygon: [...m.polygon], midline: [...m.midline] };
      once.set(k, own);
      free.push(own);
    }
    if (free.length) drawn.push({ ...c, mitred: free });
  }
  return { runs: cut, corners: drawn };
}

/** Everything the joins of a set of banquettes DRAW: the straight runs (cut where one meets another
 *  stage's at an inside corner) and the corners between them. `loose` banquettes join whichever way
 *  round they stand (sameSide for a run; for a corner, either long side of each — looseCorners), and
 *  only an OUTSIDE square is ever theirs — two that overlap stay as they are. Stage banquettes keep both kinds of corner. Pure; the canvas and the printed map both call it. */
export function joinBenches(members: readonly EdgeRunMember[], loose = false): { runs: JoinedRun[]; corners: AcrossCorner[] } {
  if (members.length < 2) return { runs: [], corners: [] };
  const runs = joinEdgeRuns(loose ? members.map(sameSide) : members);
  const corners = loose ? looseCorners(members) : edgeCornersAcross(members);
  return cutRunsOnMitres(runs, corners);
}
