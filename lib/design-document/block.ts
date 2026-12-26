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
import type { TableBox } from "./dressing";
import { flattenEdge, footprintOutlines, type BuiltOutline, type Footprint } from "../studio/footprint";
import { seatSides, seatsAround, type ChairSize, type Seat } from "../studio/seating";
import { flatRing, inradiusOf, labelAnchor, signedDistance } from "../studio/label-anchor";
import { polysGap } from "../studio/proximity";
import { footprintSpine, pointAlong, spineLength, spineParam } from "../studio/spine";
import { UNION_TESTS_MAX, unionShapes, unionTestsMade } from "../studio/stage-draw";
import { cleanBorder } from "../catalog/border";
import { sameCloth as sameClothSpec } from "../catalog/cloth";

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
  /** Which member each of `footprint`'s parts is, by its place in `pieces`: a member drawn as
   *  several parts gives several (EVE-195). */
  partOf: number[];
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
  const partOf: number[] = [];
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
      partOf.push(pieces.length - 1);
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
    partOf,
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

/** The members as one shape, and where its box centre is in the block's frame. */
export type OneShape = { footprint: Footprint; at: Point };
const outlineCache = new Map<string, OneShape | null>();

/** A cache key for what is drawn in the block's OWN frame, to a thousandth of a mm (and of a degree).
 *  That frame is already centred on the block's box and turned to its facing, so a whole block
 *  dragged or turned gives the same numbers every frame but for the last bits: each frame moves every
 *  member by one step, and the box's centre comes off again, a few 1e-9 mm apart from the frame
 *  before. Keyed on the raw numbers, every frame of a drag missed, and a block that makes NO outline
 *  paid for the retries every frame: a 6×5 grid pushed together by hand, 5 ms a frame on master,
 *  130 to 200 ms on #138's first rounds (its re-check). Rounded, a drag computes once and reuses it. */
const frameKey = (v: unknown) => JSON.stringify(v, (_, n: unknown) => (typeof n === "number" ? Math.round(n * 1000) / 1000 : n));

/** How many blocks each cache keeps: a plan's every block, and the frames of a drag. */
const CACHE_MAX = 300;
/** `make()`'s answer for `key`, kept: a read moves it to the back, and a full cache lets its OLDER
 *  half go. Cleared whole, as it was, the plan's every block paid again on the next frame, all at once
 *  (#138's second re-check). */
function cached<V>(cache: Map<string, V>, key: string, make: () => V): V {
  if (cache.has(key)) {
    const kept = cache.get(key) as V;
    cache.delete(key);
    cache.set(key, kept);
    return kept;
  }
  const made = make();
  if (cache.size >= CACHE_MAX) {
    let drop = cache.size / 2;
    for (const old of cache.keys()) {
      if (drop-- <= 0) break;
      cache.delete(old);
    }
  }
  cache.set(key, made);
  return made;
}

/** The members as one shape, and where its box centre is in the block's frame (a footprint is drawn
 *  about its own box centre; the union's is the block's to within the curves' sampling). */
function oneShape(block: BlockFrame): OneShape | null {
  const f = block.footprint;
  if (f.kind !== "multi") return { footprint: f, at: { x: 0, y: 0 } };
  // Keyed by the members too: the same parts as one member or as several are not the same block.
  return cached(outlineCache, frameKey([f, block.partOf]), () => {
    const kept = f.parts.map((o, i) => ({ ring: flatRing(o), member: block.partOf[i] ?? i })).filter((k) => k.ring.length >= 3);
    const rings = kept.map((k) => k.ring);
    const u = rings.length === 1 ? { outline: rings[0] } : tablesAsOne(rings, kept.map((k) => k.member));
    if (!u || u.outline.length < 3) return null;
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
    return { footprint: square ? { kind: "rect", widthMm: w, depthMm: h } : { kind: "custom", outline: u.outline }, at };
  });
}

// ── Tables pushed together a little out of true (EVE-188) ───────────────────────────────────────
//
// The union reads two lines within 6 mm as one (two tables pushed flush never meet exactly). That
// left two holes, both on the commonest slip there is — B a centimetre out of line, a degree off, or
// a centimetre deeper than A:
// - NO outline at all for 7–12 mm out of line (and a size apart, and a turn under ~1°): the short
//   step where the ends meet was taken for a seam (its middle within 6 mm of the other's corner) and
//   dropped, so the loop never closed. 0–6 mm snapped, 13 mm and more was a step; the band was a band
//   per table, the seams billed, and the cloth a cloth per table.
// - A V-NOTCH for a turn of a degree or two: B's end crossing A's end leaves a slit 2 cm wide and
//   58 cm deep, and everything laid round the outline ran into it — a קאנט billed 13.22 m round two
//   240×120s (the outline is 12.08), its strips drawn over the other table's top, a slit in the cloth.
//
// So: the 6 mm union is asked first, and its answer is the outline whenever it gives one, but for
// its slits: every slit narrower than 30 mm is closed (closeNotches) on EVERY union, the plain 6 mm
// one included (#138's review swept master: 25,712 of its 25,721 outlines came out identical, and
// the 9 that changed were near-miss turns whose slit is closed now; `check:block` pins 30). Only
// where it makes NONE is it asked again, and only where that can help (worthAsking: the members one
// chain within 6.5 mm, a wall among them) — reading a seam as a seam only where a piece runs ALONG
// another's edge (unionShapes' `strictSeams`), first at 1 mm (two walls a degree apart are no
// longer one line), then at 6 mm (tables a few mm apart AND out of line) — and last with the slits
// between the tables filled in (slitFillers: a leg turned so that it touches at one point), when
// there are no more than FILL_MAX of them. Tables that stand apart stay apart: the retries join what
// touches or overlaps, never what is 7 mm away.
//
// A SLIT is narrow, deep and straight-walled, between two tables: a CORNER of the outline within
// NOTCH_MOUTH_MM of a wall further round, cutting off a pocket at least NOTCH_DEPTH times as deep as
// that, whose two sides lie along two WALLS — straight sides of two members, each between two
// corners. A step or a jog is not deep; a round's cusp has no wall on its curved side (the sampled
// steps of a curve meet at a few degrees, never at a corner); a table drawn with a slot of its own
// keeps it (one member holds both sides).

/** A slit narrower than this at its mouth is closed. 30 mm is five times the union's snap; it is a
 *  240×120 turned 3° about its middle (2° leaves 2 cm), and about 2 px on a whole-hall view. Any gap
 *  a designer means is wider: a 10° turn leaves 10 cm. */
const NOTCH_MOUTH_MM = 30;
/** A slit is at least this many times as deep as its mouth. */
const NOTCH_DEPTH = 3;
/** A corner turns at least this much (a sampled curve turns a few degrees a step). */
const CORNER_DEG = 25;

/** The most slit fillers the last retry is asked with. Each filled union runs over the members AND
 *  the fillers: a 6×5 pushed together by hand makes 86 to 89 for its 30 tables, and its three filled
 *  unions were 84% of a first frame 3 to 5 times master's (#138's second re-check). Big grids are
 *  what such a round almost never helps: over 8,304 hand-pushed grids from 2×1 to 6×5 (#138), a
 *  round of more than 48 made an outline 3 times in 92 (two 5×4s, one 6×5), and every outline
 *  that a round of 48 or fewer made (the largest: 45, a 4×4; 44, a 2×8) is kept. A count of the
 *  geometry, so the same block always gets the same answer. */
const FILL_MAX = 48;

/** How many unions `tablesAsOne` has asked for, all told: check:block counts them. */
let unionsAsked = 0;
export const blockUnionCount = () => unionsAsked;

/** The members' rings as one (see above); `memberOf[i]` is ring i's member. */
function tablesAsOne(rings: Point[][], memberOf: readonly number[]): { outline: Point[] } | null {
  // A corner that is no number makes no outline (EVE-201): a block of such rings asks for nothing.
  if (!rings.every((r) => r.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)))) return null;
  // Every union this block asks shares ONE cap (EVE-201): a retry gets only the tests the unions
  // before it left, so a block costs at most UNION_TESTS_MAX however many times it asks.
  const cap = unionTestsMade() + UNION_TESTS_MAX;
  const union = (shapes: { outline: Point[] }[], snap: number, opts?: { strictSeams?: boolean; holesUnderMm?: number }) => {
    const left = cap - unionTestsMade();
    return left > 0 ? (unionsAsked++, unionShapes(shapes, snap, { ...opts, maxTests: left })) : null;
  };
  const again = (shapes: { outline: Point[] }[]) => union(shapes, 1, { strictSeams: true }) ?? union(shapes, 6, { strictSeams: true });
  const shapes = rings.map((outline) => ({ outline }));
  const walls = wallsOf(rings, memberOf);
  const spent = () => unionTestsMade() >= cap;
  // The first union may drop slit-wide holes (EVE-199): such an answer is kept aside and the retries
  // run as they would without it, so every outline the retries make is the one they made before.
  const first = union(shapes, 6, { holesUnderMm: NOTCH_MOUTH_MM });
  let u = first && !first.holes ? first : null;
  if (!u && !spent() && worthAsking(rings, walls)) {
    u = again(shapes);
    if (!u && !spent()) {
      const fill = slitFillers(rings, walls);
      if (fill.length && fill.length <= FILL_MAX) {
        const filled = [...shapes, ...fill.map((outline) => ({ outline }))];
        u = union(filled, 6) ?? again(filled);
      }
    }
  }
  if (u) return { outline: closeNotches(u.outline, walls) };
  if (!first) return null;
  // Only where nothing else joined them: the outline round the holes, if closing its slits leaves no
  // narrow deep pocket open (a block pushed together by hand often keeps one, metres of it).
  const closed = closeNotches(first.outline, walls);
  return slitsIn(closed, null).length ? null : { outline: closed };
}

/** How far apart, mm, two members may stand and the retries still join them: the union's 6 mm snap,
 *  and half a mm over. */
const CHAIN_MM = 6.5;

/** Whether asking again can make an outline where the 6 mm union made none (#138's review: a block
 *  that makes NO outline paid for up to six unions on every uncached read, every drag frame — 30
 *  rounds kissing 0.8 s → 2.3 s). The retries join what touches, never what stands apart, and they
 *  help where a WALL meets another member: so every member within CHAIN_MM of another, all of them
 *  one chain, and a member with walls of its own (a straight side between two corners) among two that
 *  touch. Rounds have none: rounds alone, kissing or a hair over each other, are left to the one
 *  union, as before EVE-188. A round against a table's end is asked again (it can be one outline
 *  only that way: a round 5 mm over the end of a 240×120). */
function worthAsking(rings: readonly Point[][], walls: readonly Wall[]): boolean {
  const walled = new Set(walls.map((w) => w.ring));
  if (!walled.size) return false;
  const box = rings.map((r) => {
    const xs = r.map((p) => p.x);
    const ys = r.map((p) => p.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  const root = rings.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  let wallTouches = false;
  for (let i = 0; i < rings.length; i++) {
    for (let j = i + 1; j < rings.length; j++) {
      const [a, b] = [box[i], box[j]];
      if (a.x0 - b.x1 > CHAIN_MM || b.x0 - a.x1 > CHAIN_MM || a.y0 - b.y1 > CHAIN_MM || b.y0 - a.y1 > CHAIN_MM) continue;
      if (polysGap([rings[i]], [rings[j]]).distance > CHAIN_MM) continue;
      root[find(i)] = find(j);
      if (walled.has(i) || walled.has(j)) wallTouches = true;
    }
  }
  return wallTouches && rings.every((_, i) => find(i) === find(0));
}

/** The nearest point of segment ab to p. */
const nearestOn = (p: Point, a: Point, b: Point): Point => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return { x: a.x + t * dx, y: a.y + t * dy };
};
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** How far c stands from the line through a and b. */
const distToLine = (c: Point, a: Point, b: Point) => {
  const l = dist(a, b);
  return l < 1e-9 ? dist(c, a) : Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / l;
};
const toRing = (p: Point, r: readonly Point[]) => r.reduce((n, a, i) => Math.min(n, dist(p, nearestOn(p, a, r[(i + 1) % r.length]))), Infinity);
const insideRing = (p: Point, r: readonly Point[]) => {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if (r[i].y > p.y !== r[j].y > p.y && p.x < ((r[j].x - r[i].x) * (p.y - r[i].y)) / (r[j].y - r[i].y) + r[i].x) inside = !inside;
  }
  return inside;
};
/** Segments ab and cd cross at a point inside both. */
const crosses = (a: Point, b: Point, c: Point, d: Point) => {
  const o = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
/** How far a ring turns at its point i, counter-clockwise positive (the ring wound either way). */
const turnAt = (r: readonly Point[], i: number, sign = 1) => {
  const a = r[(i - 1 + r.length) % r.length];
  const p = r[i];
  const b = r[(i + 1) % r.length];
  const u = { x: p.x - a.x, y: p.y - a.y };
  const v = { x: b.x - p.x, y: b.y - p.y };
  return sign * Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y);
};
const CORNER = (CORNER_DEG * Math.PI) / 180;

/** A member's WALL: a straight side between two of its corners, on its ring `ring`. Keyed by the
 *  MEMBER, not the ring (EVE-195): a member drawn as several parts has a ring for each, and a slot
 *  between two of them is its own, kept as a slot in one part is. */
type Wall = { a: Point; b: Point; member: number; ring: number };
function wallsOf(rings: readonly Point[][], memberOf: readonly number[]): Wall[] {
  return rings.flatMap((r, ring) => r.flatMap((a, i) => {
    const j = (i + 1) % r.length;
    return Math.abs(turnAt(r, i)) >= CORNER && Math.abs(turnAt(r, j)) >= CORNER ? [{ a, b: r[j], member: memberOf[ring], ring }] : [];
  }));
}
/** The member whose wall runs from p to q (each within half a mm of it), or -1. */
const wallUnder = (walls: readonly Wall[], p: Point, q: Point) => walls.find((w) => dist(p, nearestOn(p, w.a, w.b)) <= 0.5 && dist(q, nearestOn(q, w.a, w.b)) <= 0.5)?.member ?? -1;

/** The slits between two members, each as the piece that fills it, for a union that made no
 *  outline: a corner of one member within NOTCH_MOUTH_MM of another's wall, one of the corner's own
 *  walls running into that wall — crossing it, or ending against it (to the union's 6 mm) — at least
 *  NOTCH_DEPTH times the mouth away. Walls side by side never close (a gap, not a slit). */
function slitFillers(rings: readonly Point[][], walls: readonly Wall[]): Point[][] {
  const out: Point[][] = [];
  const sliver = Math.sin(Math.atan(1 / NOTCH_DEPTH));
  for (const side of walls) {
    for (const [c, end] of [[side.a, side.b], [side.b, side.a]]) {
      const ex = end.x - c.x;
      const ey = end.y - c.y;
      const le = Math.hypot(ex, ey);
      for (const f of walls) {
        if (f.member === side.member || insideRing(c, rings[f.ring])) continue;
        const q = nearestOn(c, f.a, f.b);
        const d = dist(c, q);
        const fx = f.b.x - f.a.x;
        const fy = f.b.y - f.a.y;
        const lf = Math.hypot(fx, fy);
        const den = ex * fy - ey * fx;
        if (d < 1 || d > NOTCH_MOUTH_MM || le < NOTCH_DEPTH * d || Math.abs(den) / (le * lf) > sliver) continue;
        // Where the side meets the wall's line: s of the way along the side, t along the wall.
        const s = Math.abs(den) < 1e-12 ? Infinity : ((f.a.x - c.x) * fy - (f.a.y - c.y) * fx) / den;
        const t = Math.abs(den) < 1e-12 ? Infinity : ((f.a.x - c.x) * ey - (f.a.y - c.y) * ex) / den;
        let piece: Point[] | null = null;
        if (s * le >= NOTCH_DEPTH * d && s <= 1 && t >= 0 && t <= 1) piece = [c, q, { x: c.x + s * ex, y: c.y + s * ey }];
        else {
          const q2 = nearestOn(end, f.a, f.b);
          if (dist(end, q2) <= 6 && dist(end, q2) < d) piece = [c, q, q2, end];
        }
        if (!piece) continue;
        const mid = { x: piece.reduce((x, p) => x + p.x, 0) / piece.length, y: piece.reduce((y, p) => y + p.y, 0) / piece.length };
        if (!rings.some((r) => insideRing(mid, r))) out.push(piece);
      }
    }
  }
  return out;
}

type Slit = { d: number; s: number; e: number; q: Point; corner: number };

/** The ring's slits, one for each convex corner that opens one: the narrowest (see above), as the
 *  stretch of the ring it replaces, from s to e (both kept), with [ring[s], q] in between. Forward
 *  (the pocket runs from the corner on to edge j): s = the corner, e = j's end; back (from edge j round
 *  to the corner): s = j's start, e = the corner. With `walls`, a slit's two sides are two straight
 *  sides along two members' walls (what closeNotches closes); with none, any pocket narrower than
 *  NOTCH_MOUTH_MM at its mouth and NOTCH_DEPTH times as deep counts (what is left open, EVE-199). */
function slitsIn(ring: readonly Point[], walls: readonly Wall[] | null): Slit[] {
  const n = ring.length;
  const found: Slit[] = [];
  for (let i = 0; i < n; i++) {
    if (turnAt(ring, i) < CORNER) continue; // only a convex corner opens one (the walls below refuse any other; this keeps a round's points cheap)
    const p = ring[i];
    let best: { d: number; j: number; q: Point; forward: boolean } | null = null;
    for (let j = 0; j < n; j++) {
      if (j === i || (j + 1) % n === i) continue; // its own two edges
      const q = nearestOn(p, ring[j], ring[(j + 1) % n]);
      const d = dist(p, q);
      if (d < 1 || d > NOTCH_MOUTH_MM || (best && d >= best.d)) continue;
      const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      if (insideRing(m, ring) || toRing(m, ring) < 0.5) continue;
      if (ring.some((c, k) => k !== i && (k + 1) % n !== i && k !== j && crosses(p, q, c, ring[(k + 1) % n]))) continue;
      // The pocket: round the ring from the corner to the edge (forward), or from the edge back to it.
      const fwd: Point[] = [];
      for (let k = i; k !== (j + 1) % n; k = (k + 1) % n) fwd.push(ring[k]);
      fwd.push(q);
      const back: Point[] = [q];
      for (let k = (j + 1) % n; k !== (i + 1) % n; k = (k + 1) % n) back.push(ring[k]);
      const forward = ringArea(fwd) < 0;
      const pocket = forward ? fwd : back;
      if (ringArea(pocket) >= 0) continue;
      // Deep, and two straight sides meeting at its deepest point, along two members' walls.
      const apex = pocket.reduce((far, c) => (distToLine(c, p, q) > distToLine(far, p, q) ? c : far), pocket[0]);
      if (distToLine(apex, p, q) < NOTCH_DEPTH * d) continue;
      if (walls) {
        const [from, to] = forward ? [p, q] : [q, p];
        if (pocket.some((c) => Math.min(dist(c, nearestOn(c, from, apex)), dist(c, nearestOn(c, apex, to))) > 1)) continue;
        const one = wallUnder(walls, from, apex);
        const two = wallUnder(walls, apex, to);
        if (one < 0 || two < 0 || one === two) continue;
      }
      best = { d, j, q, forward };
    }
    if (best) found.push({ d: best.d, s: best.forward ? i : best.j, e: best.forward ? (best.j + 1) % n : i, q: best.q, corner: i });
  }
  return found;
}

/** Close every slit left in the outline (see above): its pocket replaced by the line across its
 *  mouth, every one: a row of twenty with every other table turned has nineteen (a cap of 8 left the
 *  rest, #138's review). A pass finds each convex corner's narrowest slit and closes them all at once,
 *  the narrowest first and then every other one whose stretch of the outline shares no point with one
 *  taken; the rest wait for the next pass. One slit a pass, with the whole outline searched again
 *  after each, grew with the cube of the count (64 slits took 554 ms against master's 53; #138's
 *  re-check). Each close takes away a concave point, its pocket's deepest (the count of points need
 *  not fall: a 20-row outline has 99 before and after, the mouth's far end coming in), and the passes
 *  are capped at the outline's own length. An outline with no slit comes back as it was. The outline
 *  runs counter-clockwise (unionShapes), so a pocket outside it runs clockwise. */
function closeNotches(outline: Point[], walls: readonly Wall[]): Point[] {
  let ring = outline;
  for (let pass = 0; pass < outline.length; pass++) {
    const n = ring.length;
    const found = slitsIn(ring, walls);
    if (!found.length) break;
    // The narrowest first, then every slit whose stretch (s to e, both ends included) is apart from
    // every one taken: closing one never moves another's points.
    found.sort((a, b) => a.d - b.d);
    const used = new Uint8Array(n);
    const taken = new Map<number, { e: number; q: Point }>();
    let widest = found[0];
    for (const f of found) {
      let free = true;
      for (let k = f.s; ; k = (k + 1) % n) {
        if (used[k]) free = false;
        if (!free || k === f.e) break;
      }
      if (!free) continue;
      for (let k = f.s; ; k = (k + 1) % n) {
        used[k] = 1;
        if (k === f.e) break;
      }
      taken.set(f.s, { e: f.e, q: f.q });
      widest = f;
    }
    // Round the ring once, from the widest slit's corner: each slit taken is [ring[s], q] and on from
    // its e. That corner first, as one close a pass left it (the outline starts where the last slit
    // closed, the widest), so a kept side's number is the one it had (block-kant picks sides by it).
    const next: Point[] = [];
    let k = widest.corner;
    for (let walked = 0; walked < n; ) {
      const t = taken.get(k);
      if (t) {
        next.push(ring[k], t.q);
        walked += (t.e - k + n) % n;
        k = t.e;
      } else {
        next.push(ring[k]);
        walked++;
        k = (k + 1) % n;
      }
    }
    ring = tidy(next);
  }
  return ring;
}

/** A ring without its repeated points and the corners that are no corner. */
function tidy(r: Point[]): Point[] {
  let out = r.filter((p, i) => dist(p, r[(i + 1) % r.length]) >= 0.5);
  out = out.filter((p, i) => {
    const a = out[(i - 1 + out.length) % out.length];
    const b = out[(i + 1) % out.length];
    const u = { x: p.x - a.x, y: p.y - a.y };
    const w = { x: b.x - p.x, y: b.y - p.y };
    return Math.abs(u.x * w.y - u.y * w.x) / (Math.hypot(u.x, u.y) * Math.hypot(w.x, w.y)) > 1e-4 || u.x * w.x + u.y * w.y < 0;
  });
  return out;
}

/** The members' outlines as ONE, in the block's frame (curves sampled), drawn about its own box
 *  centre: a rectangle when they make a rectangle, else a hand-drawn outline. Null when they do not
 *  make one piece without a hole — pushed apart, touching at a point (two rounds), or round a void
 *  (a hollow square). */
export function blockOutline(block: BlockFrame): Footprint | null {
  return oneShape(block)?.footprint ?? null;
}

/** The members as ONE shape and where its box centre stands in the block's frame — blockOutline with
 *  its place, for what is laid round the outline itself (a קאנט, lib/design-document/block-kant.ts). */
export function blockShape(block: BlockFrame): OneShape | null {
  return oneShape(block);
}

// ── The block's ONE cloth (EVE-131) ────────────────────────────────────────────────────────────
//
// Each table of a block wears a cloth of its own (a cover placement per table — what the packing
// list counts and the quote bills), but DRAWN one per table they met in a seam: each cloth's fall
// spread over the next table's top, a crease where the tops meet, folds and a hem across the middle
// of what the guests see as one long table. Dressed alike, a block is draped as the one table it is:
// one cloth over its one outline, the fall, the folds and the contour only along the OUTER edge.
// Only a drawing — nothing about the covers changes.

/** The fields that make two covers the same cloth: the shade, this plan's own contour, and this
 *  plan's own parts (EVE-130). */
export type ClothLook = { variantId: string; border?: unknown; cloth?: unknown };

/** The block's one cloth, in its frame: the outline its members make together and where that
 *  outline's box centre stands (drawn under `translate(centre) rotate(rotation) translate(at)`).
 *  Null — each table wears its own, as before — unless EVERY member wears a cover, all the same
 *  shade with the same contour, and the members make one outline (blockOutline). */
export function blockCloth(block: BlockFrame, covers: readonly (ClothLook | undefined)[]): OneShape | null {
  if (covers.length < 2 || !sameCloth(covers)) return null;
  return oneShape(block);
}

/** Every member wears a cover, and they are one cloth: one shade, one contour, the same parts. */
export function sameCloth(covers: readonly (ClothLook | undefined)[]): boolean {
  const first = covers[0];
  if (!first) return false;
  return covers.every((c) => !!c && c.variantId === first.variantId && sameContour(c.border, first.border) && sameClothSpec(c.cloth, first.cloth));
}

/** Two covers' own OLD contours (`Placement.border`) draw alike. Absent is the ROW's contour and `null`
 *  is none (lib/catalog/border.ts borderOf) — on a row with a contour those two differ, so they are
 *  never taken for each other. On a cloth the old contour now draws only as the קונטור's COLOUR
 *  (EVE-130, lib/catalog/cloth.ts clothViewOf): its width, second band and fringe draw nothing, so
 *  they never part two cloths (PR #97 review). */
function sameContour(a: unknown, b: unknown): boolean {
  if (a === undefined || b === undefined) return a === b;
  if (a === null || b === null) return a === b;
  return cleanBorder(a)?.colour.trim().toLowerCase() === cleanBorder(b)?.colour.trim().toLowerCase();
}

/** A point of the block's frame (`blockCloth`'s `at`) in the room. */
export function blockPointInRoom(block: BlockFrame, p: Point): Point {
  const c = Math.cos(block.rotation * RAD);
  const s = Math.sin(block.rotation * RAD);
  return { x: block.centre.x + p.x * c - p.y * s, y: block.centre.y + p.x * s + p.y * c };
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
// an L's elbow, the foot of a T's stem), read off each spine's own direction at the point nearest
// the other (so two curved bands meet ON the band, not where their chords cross); else halfway
// between where their spines end (end to end, a step, a seam of two bands), else between their
// middles. What pokes past a joint by less than the other table's half-depth AND an arm's length is
// cut off: the corner of an elbow is not an arm, even an elbow 10cm off flush. A round or a square
// has no long side, so it is a HUB: what joins it runs to its middle, and at the end of the run the
// line goes on through it to its far rim.
//
// Rectangles that make one rectangle — side by side, end to end, their ends in line — are read as
// that ONE rectangle first: a double-width head table is one wide table with a seam, not two runs a
// seam apart. Contacts that still come round on themselves (a ring of tables, a leg that touches
// one table along its end and the next at a corner) keep the longest contacts that make a tree — a
// maximum spanning tree by how much edge two members share — so a corner kiss is the one let go.
//
// That makes a tree. Its longest line is the SPINE; whatever branches off it — the stem of a T, the
// arms of a cross — are its ARMS, and the items are shared with them too (lib/studio/spine.ts
// alongRuns; Ravid, 2026-12-16: on a branching block "every arm"). A rectangle stays its long axis,
// as it always was; members standing apart fall back to the outline's ridge or the box's axis — and
// a fallback is marked (`fromMembers`), because its length says nothing about how long the block is.

/** The line a run of items is laid along in a block, and the runs that branch off it — in the
 *  block's frame. `arms` start where they leave the spine (or another arm) and run out to their end. */
export interface BlockSkeleton {
  spine: Point[];
  arms: Point[][];
  /** The run came through the members. False for a plain rectangle (its long axis — the same thing
   *  its box says) and for a fallback (the outline's ridge, the box's axis), whose length is not the
   *  block's: blockTableBox hands those to the dressing without arms. */
  fromMembers: boolean;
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
  if (one?.footprint.kind === "rect") return { spine: footprintSpine(one.footprint).map(shift(one.at)), arms: [], fromMembers: false };
  const tree = memberTree(block.pieces);
  if (tree) return tree;
  if (one) return { spine: footprintSpine(one.footprint).map(shift(one.at)), arms: [], fromMembers: false };
  return { spine: footprintSpine({ kind: "rect", widthMm: block.widthMm, depthMm: block.depthMm }), arms: [], fromMembers: false };
}

/** A block as the dressing reads it (dressing.ts TableBox), in its frame: its box, its run, and its
 *  arms ONLY when the run came through the members — so a fallback ridge, however it wanders, never
 *  makes a near-square block count as "long" (autoLayout). Every TableBox of a block is built here. */
export function blockTableBox(block: BlockFrame): TableBox {
  const run = blockSkeleton(block);
  return { widthMm: block.widthMm, depthMm: block.depthMm, round: false, spine: run.spine, ...(run.fromMembers ? { arms: run.arms } : {}) };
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

/** The line a spine runs along at distance `t`: that point, and the direction of its segment there —
 *  on a straight table its chord, on a curved band its tangent. */
function lineAt(spine: Point[], t: number): { o: Point; d: Point } {
  let acc = 0;
  let d = sub(spine[spine.length - 1], spine[0]);
  for (let i = 1; i < spine.length; i++) {
    const seg = len(sub(spine[i], spine[i - 1]));
    if (seg < 1e-6) continue;
    d = sub(spine[i], spine[i - 1]);
    if (acc + seg >= t) break;
    acc += seg;
  }
  return { o: pointAlong(spine, t), d };
}

/** Where two touching members join (see above). */
function jointOf(a: Placed, b: Placed): Point {
  const inside = (p: Point) => [...a.rings, ...b.rings].some((r) => signedDistance(p.x, p.y, r) >= -2);
  const mid = { x: (a.centre.x + b.centre.x) / 2, y: (a.centre.y + b.centre.y) / 2 };
  let p: Point | null = null;
  if (a.directional && b.directional) {
    // The points of their spines nearest each other, looked for from each one's ends — where an L, a
    // T, a step or a seam meets.
    let best = { ta: 0, tb: 0, d: Infinity };
    const consider = (ta: number, tb: number) => {
      const d = len(sub(pointAlong(a.spine, ta), pointAlong(b.spine, tb)));
      if (d < best.d) best = { ta, tb, d };
    };
    for (const ta of [0, a.length]) consider(ta, spineParam(b.spine, pointAlong(a.spine, ta)));
    for (const tb of [0, b.length]) consider(spineParam(a.spine, pointAlong(b.spine, tb)), tb);
    const A = lineAt(a.spine, best.ta);
    const B = lineAt(b.spine, best.tb);
    const den = cross(A.d, B.d);
    const atEnd = (m: Placed, t: number) => t < 1 || t > m.length - 1;
    if (atEnd(a, best.ta) && atEnd(b, best.tb)) {
      // End to end, at whatever angle (a step, a chevron, two bands at a seam): halfway between where they end.
      p = { x: (A.o.x + B.o.x) / 2, y: (A.o.y + B.o.y) / 2 };
    } else if (Math.abs(den) > 0.2 * len(A.d) * len(B.d)) {
      // An end against a side, at an angle (more than ~12°: an L, a T): where the two spines, carried on
      // as they run there, cross. Side by side, in line, they join between their middles.
      const t = cross(sub(B.o, A.o), B.d) / den;
      p = { x: A.o.x + A.d.x * t, y: A.o.y + A.d.y * t };
    }
  } else if (a.directional !== b.directional) {
    // A hub against a long table: the foot of the hub's middle on that table's spine, carried on.
    const m = a.directional ? a : b;
    const h = (a.directional ? b : a).centre;
    const D = lineAt(m.spine, spineParam(m.spine, h));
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

/** Two rectangles whose union is one rectangle — side by side or end to end, their ends in line, at
 *  most TOUCH_MM apart — as that one rectangle (in the first one's axes); else null. */
function rectUnion(a: BlockPiece, b: BlockPiece): BlockPiece | null {
  if (a.footprint.kind !== "rect" || b.footprint.kind !== "rect") return null;
  // Turned by a quarter, a rectangle is the same rectangle with its sides swapped.
  const rel = ((((b.turn - a.turn) % 360) + 360) % 360) / 90;
  const quarter = Math.round(rel);
  if (Math.abs(rel - quarter) * 90 > 0.5) return null;
  const swap = quarter % 2 === 1;
  const hb = { x: (swap ? b.footprint.depthMm : b.footprint.widthMm) / 2, y: (swap ? b.footprint.widthMm : b.footprint.depthMm) / 2 };
  const c = Math.cos(a.turn * RAD);
  const s = Math.sin(a.turn * RAD);
  const d = sub(b.at, a.at);
  const bc = { x: d.x * c + d.y * s, y: -d.x * s + d.y * c }; // b's middle in a's axes
  const ax = [-a.footprint.widthMm / 2, a.footprint.widthMm / 2];
  const ay = [-a.footprint.depthMm / 2, a.footprint.depthMm / 2];
  const bx = [bc.x - hb.x, bc.x + hb.x];
  const by = [bc.y - hb.y, bc.y + hb.y];
  const SLACK = 50;
  const inLine = (p: number[], q: number[]) => Math.abs(p[0] - q[0]) <= SLACK && Math.abs(p[1] - q[1]) <= SLACK;
  const abut = (p: number[], q: number[]) => {
    const gap = Math.max(p[0], q[0]) - Math.min(p[1], q[1]);
    return gap >= -SLACK && gap <= TOUCH_MM;
  };
  if (!((inLine(ax, bx) && abut(ay, by)) || (inLine(ay, by) && abut(ax, bx)))) return null;
  const x0 = Math.min(ax[0], bx[0]);
  const x1 = Math.max(ax[1], bx[1]);
  const y0 = Math.min(ay[0], by[0]);
  const y1 = Math.max(ay[1], by[1]);
  const m = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  return {
    footprint: { kind: "rect", widthMm: x1 - x0, depthMm: y1 - y0 },
    at: { x: a.at.x + m.x * c - m.y * s, y: a.at.y + m.x * s + m.y * c },
    turn: a.turn,
    mirrored: false,
  };
}

/** The members with every pair of rectangles that make one rectangle read as it, until none do. */
function mergeRects(pieces: readonly BlockPiece[]): BlockPiece[] {
  const out = [...pieces];
  for (let merged = true; merged; ) {
    merged = false;
    for (let i = 0; i < out.length && !merged; i++)
      for (let j = i + 1; j < out.length && !merged; j++) {
        const u = rectUnion(out[i], out[j]);
        if (!u) continue;
        out[i] = u;
        out.splice(j, 1);
        merged = true;
      }
  }
  return out;
}

/** How much of `a`'s edge lies against `b` (within TOUCH_MM of it, or in it), mm — what a contact weighs. */
function contactLength(a: Placed, b: Placed): number {
  const STEP = 25;
  let n = 0;
  for (const r of a.rings)
    for (let i = 0; i < r.length; i++) {
      const p = r[i];
      const q = r[(i + 1) % r.length];
      const L = len(sub(q, p));
      const k = Math.max(1, Math.ceil(L / STEP));
      for (let s = 0; s < k; s++) {
        const f = (s + 0.5) / k;
        if (b.rings.some((rb) => signedDistance(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f, rb) >= -TOUCH_MM)) n += L / k;
      }
    }
  return Math.round(n / STEP) * STEP;
}

/** The tree through the members (see above) — null when they do not make one: one member, or
 *  members standing apart. */
function memberTree(pieces: readonly BlockPiece[]): BlockSkeleton | null {
  if (pieces.length < 2) return null;
  // The outline's key, and for the same reason (a drag's frames).
  return cached(skeletonCache, frameKey(pieces), () => {
    const merged = mergeRects(pieces).map(placePiece);
    return merged.length === 1 ? { spine: merged[0].spine, arms: [], fromMembers: true } : buildTree(merged);
  });
}

function buildTree(ms: Placed[]): BlockSkeleton | null {
  const n = ms.length;
  // Which members touch — and of those contacts, the longest that make a tree (Kruskal: a ring, or a
  // leg that kisses a second table at a corner, lets its weakest contact go). Every member reached.
  const touching: { i: number; j: number; w: number }[] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (polysGap(ms[i].rings, ms[j].rings).distance <= TOUCH_MM) touching.push({ i, j, w: contactLength(ms[i], ms[j]) });
  const root = ms.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  const contacts: [number, number][] = [];
  for (const { i, j } of [...touching].sort((p, q) => q.w - p.w)) {
    const [ri, rj] = [find(i), find(j)];
    if (ri === rj) continue;
    root[ri] = rj;
    contacts.push([i, j]);
  }
  if (contacts.length !== n - 1) return null;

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
  for (const [i, j] of contacts) {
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
    // between them, and runs on past the outermost only where it pokes past the other table by more
    // than an arm's length — what pokes less is the corner of an elbow, however far off flush.
    const at = js.map((j) => ({ ...j, t: spineParam(m.spine, j.at) })).sort((a, b) => a.t - b.t);
    for (const j of at) edge([j.at, pointAlong(m.spine, j.t)]);
    for (let k = 1; k < at.length; k++) if (at[k].t - at[k - 1].t >= 1) edge(subLine(m.spine, at[k - 1].t, at[k].t));
    const first = at[0];
    const last = at[at.length - 1];
    const stubMin = (o: Placed) => o.depth / 2 + MIN_ARM_MM;
    if (first.t > stubMin(ms[first.other])) edge(subLine(m.spine, 0, first.t));
    if (m.length - last.t > stubMin(ms[last.other])) edge(subLine(m.spine, last.t, m.length));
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
  return spine.length >= 2 ? { spine, arms, fromMembers: true } : null;
}
