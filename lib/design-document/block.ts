// A BLOCK of tables — several the designer pushed together and grouped — read as the ONE larger
// table it is, for the chairs that go round it.
//
// The chairs used to go round the block's world-axis BOUNDING BOX: a rectangle, unturned, whatever
// the members were. That is right for two straight rectangles at 0° and wrong for everything else —
// a block turned 30° was seated on a box that did not touch it, two rounds pushed together were
// seated as one rectangle, a mirrored ח lost its open side, and a head table's blocked back got
// chairs because the box knew nothing of the members' blocked sides.
//
// So a block has a FRAME — its first member's facing, which is what refitBlock already treats as the
// block's own axes — and a FOOTPRINT: every member's shape, placed where it stands in that frame
// (through its own turn and mirror), as one `multi` footprint. That is the thing seatsAround already
// knows how to seat: each part's sides in turn, the seams between two members `covered` (a probe
// out from a side lands inside another member — lib/studio/seating.ts seatSides), the members' own
// blocked sides carried across by index. The ring is drawn in the block's frame, so turning the
// block turns its chairs with it, and the printed map and the table detail draw the same ring.
//
// Pure, no DOM, self-checked: `npm run check:block`.
import type { Point } from "./types";
import { flattenEdge, footprintOutlines, type BuiltOutline, type Footprint } from "../studio/footprint";
import { seatSides, seatsAround, type ChairSize, type Seat } from "../studio/seating";
import { flatRing, inradiusOf, labelAnchor, signedDistance } from "../studio/label-anchor";
import { polysGap } from "../studio/proximity";
import { footprintSpine, pointAlong, spineLength, spineParam } from "../studio/spine";
import { unionShapes } from "../studio/stage-draw";

export interface BlockMember {
  id: string;
  /** Its own footprint, in its own frame (tableFootprint). */
  footprint: Footprint;
  position: Point;
  rotation?: number;
  mirrored?: boolean;
  /** The sides of ITS footprint nobody sits at — indices into seatSides(footprint), the same numbers
   *  DesignTable.blockedSides and MapAppearance.blockedSides store. */
  blockedSides?: readonly number[];
}

export interface BlockFrame {
  /** The block's middle in the room: the centre of the box round every member, in the block's frame. */
  centre: Point;
  /** The block's facing, degrees — its first member's. */
  rotation: number;
  /** Its box in its own frame (width along its facing). */
  widthMm: number;
  depthMm: number;
  /** Every member's shape where it stands, in the block's frame: centred on `centre`, before the
   *  turn. One footprint, so it is seated like any other shape. */
  footprint: Footprint;
  /** The sides of `footprint` the members blocked — indices into seatSides(footprint). */
  blocked: number[];
  /** Each member where it stands in the block's frame, centred like `footprint` — what a run along
   *  the block is laid through (blockSkeleton). In the members' order. */
  pieces: BlockPiece[];
}

/** One member of a block, placed in the block's frame. */
export interface BlockPiece {
  /** Its own footprint, in its own frame. */
  footprint: Footprint;
  /** Where its middle stands. */
  at: Point;
  /** Its turn relative to the block's facing, degrees, and its mirror (applied first). */
  turn: number;
  mirrored: boolean;
}

export const RAD = Math.PI / 180;

/** The block's frame and footprint. Null for no members. */
export function blockFrame(members: readonly BlockMember[]): BlockFrame | null {
  if (members.length === 0) return null;
  const rotation = members[0].rotation ?? 0;
  const cos = Math.cos(rotation * RAD);
  const sin = Math.sin(rotation * RAD);
  // Room → the block's axes (not yet centred), and back.
  const toFrame = (p: Point): Point => ({ x: p.x * cos + p.y * sin, y: -p.x * sin + p.y * cos });
  const toRoom = (p: Point): Point => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos });

  const parts: BuiltOutline[] = [];
  const blocked: number[] = [];
  const pieces: BlockPiece[] = [];
  let sideBase = 0;
  for (const m of members) {
    const turn = ((m.rotation ?? 0) - rotation) * RAD;
    const mc = Math.cos(turn);
    const ms = Math.sin(turn);
    const at = toFrame(m.position);
    pieces.push({ footprint: m.footprint, at, turn: (m.rotation ?? 0) - rotation, mirrored: !!m.mirrored });
    const sx = m.mirrored ? -1 : 1;
    // A member's point in the block's frame: its mirror (across its own width, before its turn — the
    // order MIRROR_TRANSFORM is applied in), its turn relative to the block, then where it stands.
    const vec = (p: Point): Point => ({ x: p.x * sx * mc - p.y * ms, y: p.x * sx * ms + p.y * mc });
    const pt = (p: Point): Point => {
      const v = vec(p);
      return { x: at.x + v.x, y: at.y + v.y };
    };
    for (const o of footprintOutlines(m.footprint)) {
      parts.push({
        outline: o.outline.map(pt),
        // Control arms are offsets from their own endpoints: mirrored and turned, never moved.
        ...(o.edgeCurves ? { edgeCurves: o.edgeCurves.map((c) => (c ? { c1: vec(c.c1), c2: vec(c.c2) } : null)) } : {}),
      });
    }
    // Its blocked sides, as sides of the whole: seatSides lists each part's sides in turn, and a
    // member's own footprint has the same sides in the same order (footprintOutlines → outlineSides
    // walks a rectangle's four edges from its first corner, a round as one loop).
    const n = seatSides(m.footprint).length;
    for (const b of m.blockedSides ?? []) if (Number.isInteger(b) && b >= 0 && b < n) blocked.push(sideBase + b);
    sideBase += n;
  }

  // The box round everything, bowed edges sampled: a round member turned off the block's axes has
  // its extremes between its four corners.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const o of parts) {
    const n = o.outline.length;
    o.outline.forEach((a, i) => {
      for (const q of flattenEdge(a, o.outline[(i + 1) % n], o.edgeCurves?.[i] ?? null, 12)) {
        if (q.x < minX) minX = q.x;
        if (q.x > maxX) maxX = q.x;
        if (q.y < minY) minY = q.y;
        if (q.y > maxY) maxY = q.y;
      }
    });
  }
  const c = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  const centred = parts.map((o) => ({ ...o, outline: o.outline.map((p) => ({ x: p.x - c.x, y: p.y - c.y })) }));
  return {
    centre: toRoom(c),
    rotation,
    widthMm: maxX - minX,
    depthMm: maxY - minY,
    footprint: { kind: "multi", parts: centred },
    blocked,
    pieces: pieces.map((p) => ({ ...p, at: { x: p.at.x - c.x, y: p.at.y - c.y } })),
  };
}

/** The chairs round a block, in its frame — drawn under `translate(centre) rotate(rotation)` — laid
 *  in `chair` (the block's first member's chair; absent = the standard one). */
export function blockSeats(block: BlockFrame, count: number, chair?: ChairSize): Seat[] {
  return seatsAround(block.footprint, count, undefined, block.blocked, chair);
}

// ── The block as ONE shape ─────────────────────────────────────────────────────────────────────
//
// `footprint` is the members side by side — right for the chairs, whose seams it must know. For the
// NUMBER and for a run of items it is wrong: the label point and the spine read a composite's
// LARGEST PART (label-anchor.ts, spine.ts — the counter, not the round end set against it), so a
// head table of two had its number on one half and "פיזור" laid the candles along one half. Read as
// the one outline its members make together, the block is labelled and spread like a table.

type OneShape = { footprint: Footprint; at: Point };
const outlineCache = new Map<string, OneShape | null>();

/** The members as one shape, and where its box centre is in the block's frame (a footprint is drawn
 *  about its own box centre; the union's is the block's to within the curves' sampling). */
function oneShape(block: BlockFrame): OneShape | null {
  const f = block.footprint;
  if (f.kind !== "multi") return { footprint: f, at: { x: 0, y: 0 } };
  const key = JSON.stringify(f);
  if (outlineCache.has(key)) return outlineCache.get(key)!;
  const rings = f.parts.map(flatRing).filter((r) => r.length >= 3);
  const u = rings.length === 1 ? { outline: rings[0] } : unionShapes(rings.map((outline) => ({ outline })), 6);
  let out: OneShape | null = null;
  if (u && u.outline.length >= 3) {
    const xs = u.outline.map((p) => p.x);
    const ys = u.outline.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const w = Math.max(...xs) - minX;
    const h = Math.max(...ys) - minY;
    const at = { x: minX + w / 2, y: minY + h / 2 };
    // Four square corners filling the box: the plain rectangle it is (exact label, exact spine).
    const square =
      u.outline.length === 4 &&
      u.outline.every((p, i) => {
        const q = u.outline[(i + 1) % 4];
        return Math.abs(p.x - q.x) < 2 || Math.abs(p.y - q.y) < 2;
      });
    out = { footprint: square ? { kind: "rect", widthMm: w, depthMm: h } : { kind: "custom", outline: u.outline }, at };
  }
  if (outlineCache.size > 300) outlineCache.clear();
  outlineCache.set(key, out);
  return out;
}

/** The members' outlines as ONE, in the block's frame (curves sampled), drawn about its own box
 *  centre: a rectangle when they make a rectangle, else a hand-drawn outline. Null when they do not
 *  make one piece without a hole — pushed apart, touching at a point (two rounds), or round a void
 *  (a hollow square). */
export function blockOutline(block: BlockFrame): Footprint | null {
  return oneShape(block)?.footprint ?? null;
}

/** Where the block's ONE number goes, in its frame: the visual centre of the outline its members
 *  make together (labelAnchor) — mid-run on top of a ח of three, the middle of a straight head
 *  table. Members that make no single outline: the label point of the member nearest the block's
 *  middle, unless the middle is on a table already. */
export function blockLabelPoint(block: BlockFrame): Point {
  const one = oneShape(block);
  if (one) {
    const a = labelAnchor(one.footprint);
    return { x: one.at.x + a.x, y: one.at.y + a.y };
  }
  const parts = block.footprint.kind === "multi" ? block.footprint.parts : [];
  const rings = parts.map(flatRing).filter((r) => r.length >= 3);
  const origin = { x: 0, y: 0 };
  // Well inside a member (not on the point where two rounds kiss): the middle is on a table.
  if (rings.length === 0 || rings.some((r) => signedDistance(0, 0, r) >= 150)) return origin;
  let best = origin;
  let bestD = Infinity;
  for (const r of rings) {
    // Each member's own label point, in the block's frame.
    const xs = r.map((p) => p.x);
    const ys = r.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const own = labelAnchor({ kind: "custom", outline: r });
    const p = { x: cx + own.x, y: cy + own.y };
    const d = Math.hypot(p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// ── A run along the block ──────────────────────────────────────────────────────────────────────
//
// The ridge of one outline (footprintSpine's walk) follows a band that curves GENTLY — an arc, a
// horseshoe. Tables pushed together meet at CORNERS, and there the walk broke (EVE-120, 2026-12-16):
// an L of two 240×120s, a step, a ח of three had their deepest point at an elbow where the ridge
// forks three ways, the walk set off down the diagonal into the outer corner, and פיזור put four
// chandeliers on a metre of diagonal at the elbow of a five-metre table. So a block that is not a
// plain rectangle is walked through its MEMBERS: each table's own spine (a rectangle's long axis),
// joined where two tables meet — where their spines cross when they meet at an angle (the middle of
// an L's elbow, the foot of a T's stem), else halfway between their middles (end to end, a step).
// What pokes past a crossing by no more than the other table's half-depth is cut off: the corner of
// an elbow is not an arm. A round or a square has no long side, so it is a HUB: what joins it runs
// to its middle, and at the end of the run the line goes on through it to its far rim.
//
// That makes a tree. Its longest line is the SPINE; whatever branches off it — the stem of a T, the
// arms of a cross — are its ARMS, and the items are shared with them too (lib/studio/spine.ts
// alongRuns; Ravid, 2026-12-16: on a branching block "every arm"). A rectangle stays its long axis,
// as it always was; members in a ring, or standing apart, fall back to the outline's ridge or the
// box's axis.

/** The line a run of items is laid along in a block, and the runs that branch off it — in the
 *  block's frame. `arms` start where they leave the spine (or another arm) and run out to their end. */
export interface BlockSkeleton {
  spine: Point[];
  arms: Point[][];
}

/** Tables this close count as pushed together. */
const TOUCH_MM = 100;
/** A table at least this much longer than it is deep has a long side to run along (autoLayout's 1.3). */
const DIRECTIONAL = 1.3;
/** An arm shorter than this is a corner, not a place to set anything. */
const MIN_ARM_MM = 300;

const skeletonCache = new Map<string, BlockSkeleton | null>();

/** The block's spine and arms (see above). */
export function blockSkeleton(block: BlockFrame): BlockSkeleton {
  const one = oneShape(block);
  const shift = (at: Point) => (p: Point): Point => ({ x: at.x + p.x, y: at.y + p.y });
  // A plain rectangle — end to end, side by side, a grid — runs along its long axis, as ever.
  if (one?.footprint.kind === "rect") return { spine: footprintSpine(one.footprint).map(shift(one.at)), arms: [] };
  const tree = memberTree(block.pieces);
  if (tree) return tree;
  if (one) return { spine: footprintSpine(one.footprint).map(shift(one.at)), arms: [] };
  return { spine: footprintSpine({ kind: "rect", widthMm: block.widthMm, depthMm: block.depthMm }), arms: [] };
}

/** The block's spine in its frame — the line a run of items is laid along (blockSkeleton). */
export function blockSpine(block: BlockFrame): Point[] {
  return blockSkeleton(block).spine;
}

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const len = (v: Point) => Math.hypot(v.x, v.y);
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;

/** One member as the run reads it: its spine, middle, outline and band depth, in the block's frame. */
interface Placed {
  spine: Point[];
  length: number;
  centre: Point;
  rings: Point[][];
  /** Twice the depth at its deepest point: a 240×120's 120, a round's ⌀. */
  depth: number;
  /** Has a long side (a hub otherwise). */
  directional: boolean;
}

function placePiece(p: BlockPiece): Placed {
  const c = Math.cos(p.turn * RAD);
  const s = Math.sin(p.turn * RAD);
  const sx = p.mirrored ? -1 : 1;
  const tf = (q: Point): Point => ({ x: p.at.x + q.x * sx * c - q.y * s, y: p.at.y + q.x * sx * s + q.y * c });
  const spine = footprintSpine(p.footprint).map(tf);
  const rings = footprintOutlines(p.footprint)
    .map(flatRing)
    .filter((r) => r.length >= 3)
    .map((r) => r.map(tf));
  const largest = [...rings].sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)))[0];
  const depth = largest ? 2 * inradiusOf(largest) : 0;
  const length = spineLength(spine);
  return { spine, length, centre: p.at, rings, depth, directional: depth > 0 && length >= DIRECTIONAL * depth };
}

function ringArea(r: Point[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) a += cross(r[i], r[(i + 1) % r.length]);
  return a / 2;
}

/** Where two touching members join (see above). */
function jointOf(a: Placed, b: Placed): Point {
  const inside = (p: Point) => [...a.rings, ...b.rings].some((r) => signedDistance(p.x, p.y, r) >= -2);
  const mid = { x: (a.centre.x + b.centre.x) / 2, y: (a.centre.y + b.centre.y) / 2 };
  const chord = (m: Placed) => ({ o: m.spine[0], d: sub(m.spine[m.spine.length - 1], m.spine[0]) });
  let p: Point | null = null;
  if (a.directional && b.directional) {
    // Where their spines cross — when they meet at an angle at all (more than ~12° apart).
    const A = chord(a);
    const B = chord(b);
    const den = cross(A.d, B.d);
    if (Math.abs(den) > 0.2 * len(A.d) * len(B.d)) {
      const t = cross(sub(B.o, A.o), B.d) / den;
      p = { x: A.o.x + A.d.x * t, y: A.o.y + A.d.y * t };
    }
  } else if (a.directional !== b.directional) {
    // A hub against a long table: the foot of the hub's middle on that table's spine.
    const D = chord(a.directional ? a : b);
    const h = (a.directional ? b : a).centre;
    const L2 = D.d.x * D.d.x + D.d.y * D.d.y || 1;
    const t = ((h.x - D.o.x) * D.d.x + (h.y - D.o.y) * D.d.y) / L2;
    p = { x: D.o.x + D.d.x * t, y: D.o.y + D.d.y * t };
  }
  return p && inside(p) ? p : mid;
}

/** The piece of a polyline between two distances along it. */
function subLine(line: Point[], t0: number, t1: number): Point[] {
  const out: Point[] = [pointAlong(line, t0)];
  let acc = 0;
  for (let i = 1; i < line.length; i++) {
    acc += len(sub(line[i], line[i - 1]));
    if (acc > t0 && acc < t1) out.push(line[i]);
  }
  out.push(pointAlong(line, t1));
  return out;
}

/** Where a ray from `from` along `dir` leaves the outline. */
function rimAlong(rings: Point[][], from: Point, dir: Point): Point {
  const inAny = (q: Point) => rings.some((r) => signedDistance(q.x, q.y, r) >= 0);
  let lo = 0;
  let hi = 50;
  for (let k = 0; k < 40 && inAny({ x: from.x + dir.x * hi, y: from.y + dir.y * hi }); k++) {
    lo = hi;
    hi *= 1.5;
  }
  for (let k = 0; k < 30; k++) {
    const m = (lo + hi) / 2;
    if (inAny({ x: from.x + dir.x * m, y: from.y + dir.y * m })) lo = m;
    else hi = m;
  }
  return { x: from.x + dir.x * lo, y: from.y + dir.y * lo };
}

/** The tree through the members (see above) — null when they do not make one: one member, members
 *  apart, or members in a ring. */
function memberTree(pieces: readonly BlockPiece[]): BlockSkeleton | null {
  if (pieces.length < 2) return null;
  const key = JSON.stringify(pieces);
  if (skeletonCache.has(key)) return skeletonCache.get(key)!;
  const out = buildTree(pieces.map(placePiece));
  if (skeletonCache.size > 300) skeletonCache.clear();
  skeletonCache.set(key, out);
  return out;
}

function buildTree(ms: Placed[]): BlockSkeleton | null {
  const n = ms.length;
  // Which members touch: a tree of them, n − 1 contacts, every member reached.
  const touching: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (polysGap(ms[i].rings, ms[j].rings).distance <= TOUCH_MM) touching.push([i, j]);
  if (touching.length !== n - 1) return null;
  const reached = new Set([0]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [i, j] of touching) {
      if (reached.has(i) === reached.has(j)) continue;
      reached.add(i);
      reached.add(j);
      grew = true;
    }
  }
  if (reached.size !== n) return null;

  // The graph: nodes are points (merged within a millimetre), edges polylines between them.
  const nodes: Point[] = [];
  const nodeAt = (p: Point): number => {
    const i = nodes.findIndex((q) => len(sub(p, q)) < 1);
    if (i >= 0) return i;
    nodes.push(p);
    return nodes.length - 1;
  };
  const edges: { a: number; b: number; line: Point[]; length: number }[] = [];
  const edge = (line: Point[]) => {
    const a = nodeAt(line[0]);
    const b = nodeAt(line[line.length - 1]);
    const length = spineLength(line);
    if (a !== b && length >= 1) edges.push({ a, b, line, length });
  };

  const joints: { at: Point; other: number }[][] = ms.map(() => []);
  for (const [i, j] of touching) {
    const at = jointOf(ms[i], ms[j]);
    joints[i].push({ at, other: j });
    joints[j].push({ at, other: i });
  }
  ms.forEach((m, i) => {
    const js = joints[i];
    if (!m.directional) {
      // A hub: every joint runs to its middle; at the end of the run, on through it to its far rim.
      for (const j of js) edge([j.at, m.centre]);
      if (js.length === 1) {
        let dir = sub(m.centre, js[0].at);
        if (len(dir) < 1) dir = sub(m.centre, ms[js[0].other].centre);
        const l = len(dir) || 1;
        edge([m.centre, rimAlong(m.rings, m.centre, { x: dir.x / l, y: dir.y / l })]);
      }
      return;
    }
    // A long table: each joint lands on its spine (straight in from where it is), the spine runs
    // between them, and runs on past the outermost only by more than the other table's half-depth.
    const at = js.map((j) => ({ ...j, t: spineParam(m.spine, j.at) })).sort((a, b) => a.t - b.t);
    for (const j of at) edge([j.at, pointAlong(m.spine, j.t)]);
    for (let k = 1; k < at.length; k++) if (at[k].t - at[k - 1].t >= 1) edge(subLine(m.spine, at[k - 1].t, at[k].t));
    const first = at[0];
    const last = at[at.length - 1];
    if (first.t > ms[first.other].depth / 2 + 50) edge(subLine(m.spine, 0, first.t));
    if (m.length - last.t > ms[last.other].depth / 2 + 50) edge(subLine(m.spine, last.t, m.length));
  });
  if (edges.length === 0) return null;

  // A tree has one edge fewer than it has nodes; anything else came round on itself.
  const used = new Set(edges.flatMap((e) => [e.a, e.b]));
  if (edges.length !== used.size - 1) return null;
  const adj = new Map<number, { to: number; e: number }[]>();
  edges.forEach((e, k) => {
    adj.set(e.a, [...(adj.get(e.a) ?? []), { to: e.b, e: k }]);
    adj.set(e.b, [...(adj.get(e.b) ?? []), { to: e.a, e: k }]);
  });
  /** The farthest node from `from` through edges not yet taken, and the edges on the way. */
  const farthest = (from: number, taken: Set<number>): { node: number; dist: number; path: number[] } => {
    let best = { node: from, dist: 0, path: [] as number[] };
    const visit = (at: number, dist: number, path: number[], seen: Set<number>) => {
      if (dist > best.dist) best = { node: at, dist, path };
      for (const { to, e } of adj.get(at) ?? []) {
        if (taken.has(e) || seen.has(to)) continue;
        seen.add(to);
        visit(to, dist + edges[e].length, [...path, e], seen);
      }
    };
    visit(from, 0, [], new Set([from]));
    return best;
  };
  /** The polyline along these edges from `from`. */
  const lineOf = (from: number, path: number[]): Point[] => {
    const pts: Point[] = [nodes[from]];
    let at = from;
    for (const k of path) {
      const e = edges[k];
      const seg = e.a === at ? e.line : [...e.line].reverse();
      at = e.a === at ? e.b : e.a;
      for (const p of seg) if (len(sub(p, pts[pts.length - 1])) >= 1) pts.push(p);
    }
    return pts;
  };

  const none = new Set<number>();
  const u = farthest(edges[0].a, none).node;
  const main = farthest(u, none);
  const taken = new Set(main.path);
  const onRun = new Set([u, ...main.path.flatMap((k) => [edges[k].a, edges[k].b])]);
  const arms: Point[][] = [];
  // Whatever branches off, longest first, each from where it leaves what is already laid.
  while (taken.size < edges.length) {
    let best: { from: number; node: number; dist: number; path: number[] } | null = null;
    for (const from of onRun) {
      const f = farthest(from, taken);
      if (f.path.length && (!best || f.dist > best.dist)) best = { from, ...f };
    }
    if (!best) break;
    for (const k of best.path) {
      taken.add(k);
      onRun.add(edges[k].a);
      onRun.add(edges[k].b);
    }
    if (best.dist >= MIN_ARM_MM) arms.push(lineOf(best.from, best.path));
  }
  const spine = lineOf(u, main.path);
  return spine.length >= 2 ? { spine, arms } : null;
}
