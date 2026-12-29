// MANY OF ONE THING ON A TABLE (EVE-210, spec docs/superpowers/specs/2026-12-28-table-scatter-design.md).
//
// A designer puts 3, 16 or 24 small things on a table — a "טקילה" (one flower in a little vase), a
// tea light, a bud vase — and wants them in a line, in groups of four, or scattered as if by hand.
// That is ONE placement with `quantity` N and a `spread` (Placement.spread): the N places are DERIVED
// here, every draw, from the table's shape, its place settings, what else stands on it and a SEED —
// never stored. So:
//
//   - every table gets its OWN scatter: the seed is the table's id + the placement's id + the
//     shuffle counter, and a placement carried to another table is a new placement with a new id;
//   - it is STABLE: the same inputs give the same places, so the plan, the room, the printed sheets
//     and a reload all agree, and nothing moves until the table, its setting or its items change;
//   - the quote and the packing list count `quantity`, as they always did.
//
// Pure: no catalog, no React. The caller (components/footprint-shape.tsx `dressingSpots`) measures
// the table, its seats and the item, and hands them in, in the frame the copies are laid in (a lone
// table's own frame, or a block's).
import type { Placement, PlacementSpread, Point, SpreadKind } from "./types";
import { spineOf, type TableBox } from "./dressing";
import { pointAlong, spineLength, spineParam } from "../studio/spine";

/** The most copies a spread lays (the bar's field, the MCP's limit, and the drawing's clamp). */
export const SPREAD_MAX = 48;
/** A group's size: at least two, at most twelve; four unless said. */
export const GROUP_MIN = 2;
export const GROUP_MAX = 12;
export const DEFAULT_GROUP = 4;

export const SPREAD_KINDS: readonly SpreadKind[] = ["line", "groups", "scatter"];
/** The bar's three choices — short, and saying nothing of who chose. */
export const SPREAD_LABEL: Record<SpreadKind, string> = { line: "בשורה", groups: "בקבוצות", scatter: "חופשי" };

/** How far a copy keeps in from the table's edge, beyond its own half-size. */
export const RIM_MM = 30;
/** The space kept between two copies (and between a copy and another item on the table). */
export const GAP_MM = 20;
/** Half the width one diner's place takes along the edge — a place is about 56 cm. */
export const PLACE_HALF_MM = 280;
/** How far a place setting reaches into the table when the table has seats but no setting of its own:
 *  the room's illustrated one (lib/scene/tableware.ts — the charger's far rim at ~33 cm, the glasses
 *  beyond it), rounded. */
export const DEFAULT_REACH_MM = 400;
/** The area a NEW spread keeps to: 20 cm in from the edge (PlacementSpread.edgeMm). */
export const EDGE_DEFAULT_MM = 200;
/** The most an edge may be typed at, whatever the table (a table's own limit is usually less: edgeLimit). */
export const EDGE_MAX_MM = 1000;
/** The narrowest an area is let shrink to, across: 10 cm. */
const AREA_MIN_MM = 100;

/** The deepest edge a top takes before its area would turn inside out: what leaves AREA_MIN_MM across
 *  its narrowest side, in whole cm. */
export function edgeLimit(box: Pick<TableBox, "widthMm" | "depthMm">): number {
  const narrow = Math.min(box.widthMm, box.depthMm);
  return Math.max(0, Math.min(EDGE_MAX_MM, Math.floor((narrow / 2 - AREA_MIN_MM / 2) / 10) * 10));
}

/** The deepest edge THIS top takes — its box's limit (edgeLimit), unless its own outline is narrower
 *  somewhere: an L or a T of tables, whose box is the whole block while an arm is one table wide (review
 *  #197, round 4). The outline's narrowest width is measured straight across from every side, inward;
 *  only a top clearly narrower than its box (2 cm) takes it, so a round, an oval or a rectangle keeps the
 *  limit it always had. So the area is left EVERYWHERE on the top, every arm included. */
export function topEdgeLimit(outlines: readonly Point[][], box: Pick<TableBox, "widthMm" | "depthMm">): number {
  const fromBox = edgeLimit(box);
  const narrow = narrowestAcross(outlines);
  if (!Number.isFinite(narrow)) return fromBox;
  const fromOutline = Math.max(0, Math.floor((narrow / 2 - AREA_MIN_MM / 2) / 10) * 10);
  return fromOutline < fromBox - 20 ? fromOutline : fromBox;
}

const narrowCache = new WeakMap<readonly Point[][], number>();
/** The narrowest the outline is, straight across: from points along every side, inward along its normal,
 *  to the nearest side it meets. Remembered per outline (a spread's top is built once per change). */
function narrowestAcross(outlines: readonly Point[][]): number {
  const hit = narrowCache.get(outlines);
  if (hit !== undefined) return hit;
  const polys = outlines.filter((o) => o.length >= 3);
  let narrow = Infinity;
  for (const poly of polys)
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L < 1) continue;
      let nx = -(b.y - a.y) / L;
      let ny = (b.x - a.x) / L;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (!polys.some((p) => inPolygon({ x: mid.x + nx, y: mid.y + ny }, p))) {
        nx = -nx;
        ny = -ny;
      }
      for (const t of L > 300 ? [0.25, 0.5, 0.75] : [0.5]) {
        const o = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        const d = rayToEdge(o, { x: nx, y: ny }, polys);
        if (d < narrow) narrow = d;
      }
    }
  narrowCache.set(outlines, narrow);
  return narrow;
}

/** How far from `o` along `u` the nearest side is (Infinity when none). */
function rayToEdge(o: Point, u: Point, polys: readonly Point[][]): number {
  let best = Infinity;
  for (const poly of polys)
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const den = u.x * ey - u.y * ex;
      if (Math.abs(den) < 1e-9) continue;
      const wx = a.x - o.x;
      const wy = a.y - o.y;
      const t = (wx * ey - wy * ex) / den;
      const s = (wx * u.y - wy * u.x) / den;
      if (t > 0.5 && s >= -1e-9 && s <= 1 + 1e-9 && t < best) best = t;
    }
  return best;
}

/** The edge a spread is laid at on a top whose limit is `limitMm` (topEdgeLimit): what it asks, held to
 *  the limit; undefined for a spread that sets none. */
export const edgeOn = (spread: Pick<PlacementSpread, "edgeMm">, limitMm: number): number | undefined =>
  spread.edgeMm === undefined ? undefined : Math.min(spread.edgeMm, limitMm);

/** A stored spread as the drawing may trust it: an unknown kind is no spread; a group size clamped. */
export function cleanSpread(raw: unknown): PlacementSpread | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const kind = SPREAD_KINDS.find((k) => k === r.kind);
  if (!kind) return undefined;
  const out: PlacementSpread = { kind };
  if (kind === "groups") out.groupSize = clampInt(r.groupSize, GROUP_MIN, GROUP_MAX, DEFAULT_GROUP);
  const shuffle = clampInt(r.shuffle, 0, 1_000_000, 0);
  if (shuffle) out.shuffle = shuffle;
  // Whole cm, 0 to EDGE_MAX_MM; 0 is an edge too (the whole top), so it is kept.
  if (typeof r.edgeMm === "number" && Number.isFinite(r.edgeMm)) out.edgeMm = Math.round(Math.max(0, Math.min(EDGE_MAX_MM, r.edgeMm)) / 10) * 10;
  return out;
}

/** How many copies a spread of `quantity` lays. */
export const spreadCount = (quantity: unknown): number => clampInt(quantity, 1, SPREAD_MAX, 1);

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.max(min, Math.min(max, n));
}

/** The groups `count` makes in groups of `size`: whole groups, the last one the rest (10 in 4s = 4, 4, 2). */
export function groupSizes(count: number, size: number): number[] {
  const g = Math.max(1, Math.round(size));
  const out: number[] = [];
  for (let left = Math.max(0, Math.round(count)); left > 0; left -= g) out.push(Math.min(g, left));
  return out;
}

// ── The key of one copy ──────────────────────────────────────────────────────────────────────────
//
// A copy is not a placement: its spot carries the placement and its index (DressingSpot.copy). Where
// a drag hands places back by id, a copy goes by `<placementId>#<index>` — and the reducer FREES the
// spread on the first such key (freeSpread): the N copies become N placements where they stand, the
// first keeping the placement's id, the k-th `<id>~<k>`, so the rest of the drag finds them. Should an
// id of that form already be taken (a spread freed before, one of its copies recoloured and so kept
// when the spread was laid again, review #197), the copies take the next GENERATION,
// `<id>~<g>.<k>`: generations only grow, so the newest is always the one a later frame wants.

export const copyKey = (id: string, index: number): string => `${id}#${index}`;
export function parseCopyKey(key: string): { id: string; index: number } | null {
  const m = /^(.*)#(\d+)$/.exec(key);
  return m ? { id: m[1], index: Number(m[2]) } : null;
}
/** The id the k-th copy of a freed spread takes, in generation `gen` (1 unless ids were taken). */
export const freedId = (id: string, index: number, gen = 1): string => (index === 0 ? id : gen <= 1 ? `${id}~${index}` : `${id}~${gen}.${index}`);

/** The newest generation of freed copies of `id` among `ids`: 0 when it was never freed. */
export function freedGeneration(ids: Iterable<string>, id: string): number {
  const prefix = `${id}~`;
  let gen = 0;
  for (const x of ids) {
    if (!x.startsWith(prefix)) continue;
    const m = /^(\d+)(?:\.(\d+))?$/.exec(x.slice(prefix.length));
    if (m) gen = Math.max(gen, m[2] ? Number(m[1]) : 1);
  }
  return gen;
}

// ── Seeded randomness ────────────────────────────────────────────────────────────────────────────

/** FNV-1a over the seed's characters, then mulberry32: the same seed gives the same sequence. */
export function seededRandom(seed: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The seed of one spread on one table. */
export const spreadSeed = (tableId: string, placementId: string, shuffle = 0): string => `${tableId}|${placementId}|${shuffle}`;

// ── The top it is laid on ────────────────────────────────────────────────────────────────────────

/** A chair round the table, in the layout frame: where it stands and which way the diner looks. */
export interface SpreadSeat {
  x: number;
  y: number;
  facingDeg: number;
}

/** The table top a spread is laid on, in the frame its copies are laid in. */
export interface SpreadTop {
  /** The top's outline — one polygon, or several for a top in pieces — flattened. */
  outlines: Point[][];
  /** Its box: the spine and arms a line runs along, and whether it is long. */
  box: TableBox;
  /** The chairs round it: a place setting stands in front of each, and nothing is spread there. */
  seats: readonly SpreadSeat[];
  /** How far a place reaches in from the edge, mm (0 = keep nothing clear for places). */
  reachMm: number;
  /** The pieces of the setting the table WEARS (EVE-132), each where it stands in its place's own
   *  frame (x to the diner's right, y into the table) and its reach: what a spread with an AREA keeps
   *  clear of in place of the place zones. */
  pieces?: readonly { x: number; y: number; r: number }[];
}

/** Something else on the top, kept clear of: its centre and the radius of its footprint. */
export interface SpreadObstacle {
  at: Point;
  r: number;
}

/** One copy: where it stands in the layout frame, its own extra turn (degrees, scatter only), and
 *  the group it belongs to (groups only, numbered from 0). `tight`: on a spread with an area, a copy
 *  the count pushed out of it or against another copy — the bar says the area is too small. */
export interface CopySpot {
  at: Point;
  turn: number;
  group?: number;
  tight?: true;
}

const RAD = Math.PI / 180;

function inPolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The distance from `p` to the nearest edge (squared distances inside: Math.hypot is slow, and this
 *  runs for every cell of a scatter's grid). */
function edgeDistance(p: Point, polys: readonly Point[][]): number {
  let best = Infinity;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const L2 = dx * dx + dy * dy;
      const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
      const ex = p.x - (a.x + dx * t);
      const ey = p.y - (a.y + dy * t);
      const d2 = ex * ex + ey * ey;
      if (d2 < best) best = d2;
    }
  }
  return Math.sqrt(best);
}

/** Where a diner's line of sight from a seat meets the top's edge — the place's origin (as
 *  lib/design-document/place-setting.ts ringFrames finds it). Null when the line meets no edge. */
function placeOrigin(seat: SpreadSeat, polys: readonly Point[][]): Point | null {
  const u = { x: Math.cos(seat.facingDeg * RAD), y: Math.sin(seat.facingDeg * RAD) };
  let best: number | null = null;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const den = u.x * ey - u.y * ex;
      if (Math.abs(den) < 1e-9) continue;
      const wx = a.x - seat.x;
      const wy = a.y - seat.y;
      const t = (wx * ey - wy * ex) / den;
      const s = (wx * u.y - wy * u.x) / den;
      if (t > 1e-6 && s >= -1e-9 && s <= 1 + 1e-9 && (best === null || t < best)) best = t;
    }
  }
  return best === null ? null : { x: seat.x + u.x * best, y: seat.y + u.y * best };
}

/** The tests a copy's place must pass, each on its own so a crowded top can give one up. */
interface Clearance {
  inside: (p: Point, r: number) => boolean;
  /** The copy's whole footprint on the top — the one rule never given up (review #197, round 4). */
  onTop: (p: Point, r: number) => boolean;
  rim: (p: Point, r: number) => boolean;
  places: (p: Point, r: number) => boolean;
  obstacles: (p: Point, r: number) => boolean;
}

/** The tests a copy's place must pass. With an `edgeMm` (the spread's area, already held to the top's
 *  limit) the PLACES test is the area — the copy wholly that far in from the edge — and the rim the
 *  lesser of the rim and the edge; without one, the rim and the place zones as they always were. */
export function clearanceOf(top: SpreadTop, obstacles: readonly SpreadObstacle[], edgeMm?: number): Clearance {
  const polys = top.outlines.filter((o) => o.length >= 3);
  if (edgeMm !== undefined) {
    const rim = Math.min(RIM_MM, edgeMm);
    return {
      inside: (p) => polys.some((poly) => inPolygon(p, poly)),
      onTop: (p, r) => polys.some((poly) => inPolygon(p, poly)) && edgeDistance(p, polys) >= r - 0.5,
      rim: (p, r) => edgeDistance(p, polys) >= r + rim - 0.5,
      places: (p, r) => edgeDistance(p, polys) >= r + edgeMm - 0.5,
      obstacles: (p, r) => clearOf(obstacles, p, r),
    };
  }
  const places = top.reachMm > 0
    ? top.seats.flatMap((s) => {
        const o = placeOrigin(s, polys);
        if (!o) return [];
        const F = { x: Math.cos(s.facingDeg * RAD), y: Math.sin(s.facingDeg * RAD) };
        return [{ o, F, R: { x: -F.y, y: F.x } }];
      })
    : [];
  return {
    inside: (p) => polys.some((poly) => inPolygon(p, poly)),
    onTop: (p, r) => polys.some((poly) => inPolygon(p, poly)) && edgeDistance(p, polys) >= r - 0.5,
    rim: (p, r) => edgeDistance(p, polys) >= r + RIM_MM - 0.5,
    places: (p, r) =>
      places.every(({ o, F, R }) => {
        const dx = p.x - o.x;
        const dy = p.y - o.y;
        const into = dx * F.x + dy * F.y;
        const across = dx * R.x + dy * R.y;
        return !(into < top.reachMm + r && into > -r && Math.abs(across) < PLACE_HALF_MM + r);
      }),
    obstacles: (p, r) => clearOf(obstacles, p, r),
  };
}

function clearOf(obstacles: readonly SpreadObstacle[], p: Point, r: number): boolean {
  return obstacles.every((o) => {
    const dx = p.x - o.at.x;
    const dy = p.y - o.at.y;
    const need = Math.max(0, r + o.r + GAP_MM - 0.5);
    return dx * dx + dy * dy >= need * need;
  });
}

/** The worn setting's pieces at every place, in the layout frame — what a spread with an area keeps
 *  clear of, since it no longer keeps clear of the whole place. */
function pieceObstacles(top: SpreadTop): SpreadObstacle[] {
  if (!top.pieces?.length) return [];
  const polys = top.outlines.filter((o) => o.length >= 3);
  return top.seats.flatMap((s) => {
    const o = placeOrigin(s, polys);
    if (!o) return [];
    const F = { x: Math.cos(s.facingDeg * RAD), y: Math.sin(s.facingDeg * RAD) };
    const R = { x: -F.y, y: F.x };
    return top.pieces!.map((q) => ({ at: { x: o.x + q.x * R.x + q.y * F.x, y: o.y + q.x * R.y + q.y * F.y }, r: q.r }));
  });
}

/** A copy's radius: a round thing's half-width; a scattered one turned anyhow, its half-diagonal. */
function radiusOf(item: { widthMm: number; depthMm: number }, turned: boolean): number {
  const w = Math.max(1, item.widthMm);
  const d = Math.max(1, item.depthMm);
  const roundish = Math.abs(w - d) <= 0.05 * Math.max(w, d);
  return turned && !roundish ? Math.hypot(w, d) / 2 : Math.max(w, d) / 2;
}

const round = (p: Point): Point => ({ x: Math.round(p.x), y: Math.round(p.y) });

/** Whether the top is LONG — a run along it rather than a ring round its middle (autoLayout's test). */
function isLong(box: TableBox): boolean {
  if (box.arms?.length) return true;
  const short = Math.max(1, Math.min(box.widthMm, box.depthMm));
  return Math.max(box.widthMm, box.depthMm) / short >= 1.3;
}

// ── Along the runs: a line, or a line of groups ───────────────────────────────────────────────────

/** `n` points along the top's spine and arms, each in its own share of the length left free, after
 *  `inset` of each run is kept clear at its open ends and the stretch beside every obstacle (within
 *  `r` + its radius + the gap) is skipped — so a line steps round a centrepiece rather than through it. */
function alongFree(box: TableBox, n: number, r: number, inset: number, obstacles: readonly SpreadObstacle[]): Point[] {
  const runs = [spineOf(box), ...(box.arms ?? [])];
  const pieces: { run: Point[]; a: number; b: number }[] = [];
  runs.forEach((run, i) => {
    const L = spineLength(run);
    const lo = i === 0 ? L * inset : 0;
    const hi = L * (1 - inset);
    let free: [number, number][] = hi > lo ? [[lo, hi]] : [];
    for (const o of obstacles) {
      const t = spineParam(run, o.at);
      const q = pointAlong(run, t);
      const reach = r + o.r + GAP_MM;
      const d = Math.hypot(q.x - o.at.x, q.y - o.at.y);
      if (d >= reach) continue;
      const w = Math.sqrt(reach * reach - d * d);
      free = free.flatMap(([a, b]): [number, number][] => {
        const out: [number, number][] = [];
        if (t - w > a) out.push([a, Math.min(b, t - w)]);
        if (t + w < b) out.push([Math.max(a, t + w), b]);
        return out.filter(([x, y]) => y > x);
      });
    }
    for (const [a, b] of free) pieces.push({ run, a, b });
  });
  const total = pieces.reduce((s, p) => s + (p.b - p.a), 0);
  if (!(total > 0)) return obstacles.length ? alongFree(box, n, r, inset, []) : [];
  const out: Point[] = [];
  for (let j = 0; j < n; j++) {
    let s = ((j + 0.5) * total) / n;
    let at = pieces[pieces.length - 1];
    for (const piece of pieces) {
      const len = piece.b - piece.a;
      if (s <= len) {
        at = piece;
        break;
      }
      s -= len;
    }
    out.push(round(pointAlong(at.run, Math.min(at.b, at.a + s))));
  }
  return out;
}

/** The insets a line tries, from today's 8% inward, until it is clear of the places at the ends. */
const INSETS = [0.08, 0.12, 0.16, 0.2, 0.24, 0.28, 0.32, 0.36, 0.4, 0.44];
/** With an area the ends are the area's: every inset from none, a hundredth at a time. */
const FINE_INSETS = Array.from({ length: 46 }, (_, i) => i / 100);

/** Of the candidate layouts, the first that breaks no rule — else the one that breaks the fewest.
 *  `faults` is handed the best count so far and may stop counting once it reaches it; Infinity REJECTS
 *  a candidate (a copy off the top), and null is every candidate rejected. */
function firstClear<T>(candidates: T[], faults: (c: T, enough: number) => number): T | null {
  let best: T | null = null;
  let worst = Infinity;
  for (const c of candidates) {
    const f = faults(c, worst);
    if (f === 0) return c;
    if (f < worst) {
      worst = f;
      best = c;
    }
  }
  return best;
}

/** A group of `m` round its own centre: one alone, two side by side, more on a small ring — touching
 *  but for a hair, turned by `turnDeg`. Returns offsets from the group's centre. */
function groupShape(m: number, r: number, turnDeg: number): Point[] {
  if (m <= 1) return [{ x: 0, y: 0 }];
  const gap = Math.max(15, 0.15 * 2 * r);
  const rc = (2 * r + gap) / (2 * Math.sin(Math.PI / m));
  return Array.from({ length: m }, (_, i) => {
    const a = (turnDeg + (360 * i) / m) * RAD;
    return { x: rc * Math.cos(a), y: rc * Math.sin(a) };
  });
}
const groupRadius = (m: number, r: number): number => (m <= 1 ? r : (2 * r + Math.max(15, 0.15 * 2 * r)) / (2 * Math.sin(Math.PI / m)) + r);

// ── The three layouts ────────────────────────────────────────────────────────────────────────────

/** The N places of one spread, in the layout frame. Always exactly `count` (clamped to SPREAD_MAX):
 *  when the top is too crowded to keep every rule, the count wins and the rules give way — first the
 *  gap between copies, then the place settings (or the area); a copy's whole footprint NEVER leaves the
 *  top, in any layout or fallback (a HARD rule: a candidate that breaks it is rejected, review #197
 *  round 4). Copies stand on each other only as the very last resort — the honeycomb squeezed (packSpots)
 *  — and are then marked `tight`, as is every copy of a layout that had to give way to it. */
export function spreadSpots(
  top: SpreadTop,
  item: { widthMm: number; depthMm: number },
  count: number,
  spread: PlacementSpread,
  seed: string,
  obstacles: readonly SpreadObstacle[] = [],
): CopySpot[] {
  const n = spreadCount(count);
  const rand = seededRandom(seed);
  const edge = spread.edgeMm === undefined ? undefined : edgeOn(spread, topEdgeLimit(top.outlines, top.box));
  const r = radiusOf(item, spread.kind === "scatter");
  if (edge === undefined) {
    // A spread from before the area: laid as it was while the top has room (check:scatter holds a
    // fingerprint); crowded, by the same fallbacks as one with an area (spec DECIDE 29).
    const clear = clearanceOf(top, obstacles);
    const spots =
      spread.kind === "line"
        ? lineSpots(top, item, n, clear, obstacles, INSETS)
        : spread.kind === "groups"
          ? groupSpots(top, item, n, spread.groupSize ?? DEFAULT_GROUP, rand, clear, obstacles, INSETS, 0)
          : scatterSpots(top, item, n, rand, clear);
    return markOverlaps(spots, r);
  }
  // With an area: kept the edge in from the rim all round, clear of the setting's own pieces rather
  // than of whole places — and a run along the table tries every inset, so its ends come out as far as
  // the area lets them.
  const all = [...obstacles, ...pieceObstacles(top)];
  const clear = clearanceOf(top, all, edge);
  const spots =
    spread.kind === "line"
      ? lineSpots(top, item, n, clear, all, FINE_INSETS)
      : spread.kind === "groups"
        ? groupSpots(top, item, n, spread.groupSize ?? DEFAULT_GROUP, rand, clear, all, FINE_INSETS, edge)
        : scatterSpots(top, item, n, rand, clear);
  return markTight(spots, r, clear);
}

/** Every copy the count pushed out of the area, or against another copy (closer than the gap, across
 *  groups; ON it, in any group) — what the bar's "צפוף" note reads. A copy already marked stays so. */
function markTight(spots: CopySpot[], r: number, clear: Clearance): CopySpot[] {
  const apart = 2 * r + GAP_MM - 1;
  const touching = 2 * r - 1;
  // A millimetre to spare: places are rounded to whole millimetres after they are tested.
  const tight = spots.map((s) => !!s.tight || !clear.inside(s.at, r) || !clear.places(s.at, r - 1));
  for (let i = 0; i < spots.length; i++)
    for (let j = i + 1; j < spots.length; j++) {
      const a = spots[i];
      const b = spots[j];
      const d = Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y);
      if (d < touching || ((a.group === undefined || a.group !== b.group) && d < apart)) tight[i] = tight[j] = true;
    }
  return spots.map((s, i) => (tight[i] && !s.tight ? { ...s, tight: true as const } : s));
}

/** A spread with no area: only copies ON each other are marked (the last resort's squeeze). */
function markOverlaps(spots: CopySpot[], r: number): CopySpot[] {
  const touching = 2 * r - 1;
  const tight = spots.map((s) => !!s.tight);
  for (let i = 0; i < spots.length; i++)
    for (let j = i + 1; j < spots.length; j++)
      if (Math.hypot(spots[i].at.x - spots[j].at.x, spots[i].at.y - spots[j].at.y) < touching) tight[i] = tight[j] = true;
  return tight.some((t, i) => t && !spots[i].tight) ? spots.map((s, i) => (tight[i] && !s.tight ? { ...s, tight: true as const } : s)) : spots;
}

/** Whether every copy's whole footprint is on the top. */
const allOnTop = (spots: readonly { at: Point }[], r: number, clear: Clearance): boolean => spots.every((s) => clear.onTop(s.at, r));

/** The last resort, every copy marked: the honeycomb (packSpots), which keeps every copy on the top. */
const packed = (top: SpreadTop, r: number, n: number, clear: Clearance, rand: () => number, turned: boolean, size = 0): CopySpot[] =>
  packSpots(top, r, n, clear).map((at, i) => ({ at, turn: turned ? Math.round(rand() * 360) % 360 : 0, ...(size ? { group: Math.floor(i / size) } : {}), tight: true as const }));

/** Whether the count did not fit the area (any copy `tight`). */
export const spreadIsTight = (spots: readonly Pick<CopySpot, "tight">[]): boolean => spots.some((s) => s.tight);

function lineSpots(top: SpreadTop, item: { widthMm: number; depthMm: number }, n: number, clear: Clearance, obstacles: readonly SpreadObstacle[], insets: readonly number[]): CopySpot[] {
  const r = radiusOf(item, false);
  // A copy off the top rejects the line outright (Infinity); the rest are faults to be weighed.
  const fault = (p: Point) => (!clear.onTop(p, r) ? Infinity : (clear.inside(p, r) ? 0 : 4) + (clear.rim(p, r) ? 0 : 2) + (clear.obstacles(p, r) ? 0 : 2) + (clear.places(p, r) ? 0 : 1));
  // A copy on the one before it is far worse than a copy on a place: a line of sixteen across a round
  // is pulled in only as far as it stays a line of things, not a heap (and a heap is never laid: below).
  const crowded = (c: Point[]) => c.reduce((s, p, i) => s + (i > 0 && Math.hypot(p.x - c[i - 1].x, p.y - c[i - 1].y) < 2 * r - 0.5 ? 20 : 0), 0);
  const pts = firstClear(
    insets.map((inset) => alongFree(top.box, n, r, inset, obstacles)),
    (c) => (c.length !== n ? Infinity : c.reduce((s, p) => s + fault(p), 0) + crowded(c)),
  );
  const line = pts?.map((at) => ({ at, turn: 0 }));
  // No line of them stays on the top without copies on each other: the honeycomb, marked.
  return line && !overlaps(line, r) ? line : packed(top, r, n, clear, () => 0, false);
}

function groupSpots(
  top: SpreadTop,
  item: { widthMm: number; depthMm: number },
  n: number,
  size: number,
  rand: () => number,
  clear: Clearance,
  obstacles: readonly SpreadObstacle[],
  insets: readonly number[],
  /** The area's edge (0 for a spread without one): the ring is drawn in by it. */
  edge: number,
): CopySpot[] {
  const r = radiusOf(item, false);
  const sizes = groupSizes(n, Math.max(GROUP_MIN, Math.min(GROUP_MAX, size)));
  const k = sizes.length;
  // Each group's own turn, from the seed: groups of four on two tables are not stamped alike.
  const turns = sizes.map(() => Math.round(rand() * 360));
  const shapes = sizes.map((m, i) => groupShape(m, r, turns[i]));
  const outer = Math.max(...sizes.map((m) => groupRadius(m, r)));
  const lay = (centres: Point[]): CopySpot[] =>
    centres.flatMap((c, g) => shapes[g].map((o) => ({ at: round({ x: c.x + o.x, y: c.y + o.y }), turn: 0, group: g })));
  // A copy's own place first; then every pair of copies from DIFFERENT groups, measured copy to copy
  // (review #197: a test on the group centres let two groups of four interleave): closer than the gap
  // is the gap given up (1); copies ON each other are worse than every copy off its place (20): the
  // count wins, then the gap gives way, then the places, and only then may groups meet.
  const apart = 2 * r + GAP_MM - 0.5;
  const touching = 2 * r - 0.5;
  const faults = (spots: CopySpot[], enough = Infinity): number => {
    let f = 0;
    for (let i = 0; i < spots.length && f < enough; i++)
      for (let j = i + 1; j < spots.length; j++) {
        if (spots[i].group === spots[j].group) continue;
        const d = Math.hypot(spots[i].at.x - spots[j].at.x, spots[i].at.y - spots[j].at.y);
        if (d < touching) f += 20;
        else if (d < apart) f += 1;
      }
    for (let i = 0; i < spots.length && f < enough; i++) {
      const s = spots[i];
      // A copy off the top rejects the layout outright (review #197, round 4).
      if (!clear.onTop(s.at, r)) return Infinity;
      f += (clear.inside(s.at, r) ? 0 : 8) + (clear.rim(s.at, r) ? 0 : 4) + (clear.places(s.at, r) ? 0 : 2) + (clear.obstacles(s.at, r) ? 0 : 2);
    }
    return f;
  };
  const best = isLong(top.box)
    ? // Along the table: the groups in a run, as a line of single things would be.
      firstClear(
        insets.map((inset) => lay(alongFree(top.box, k, outer, inset, obstacles))),
        (c, enough) => (c.length !== n ? Infinity : faults(c, enough)),
      )
    : ringGroups();
  return best && !overlaps(best, r) ? best : crowdedGroups(top, item, n, sizes, shapes, outer, rand, clear);

  function ringGroups(): CopySpot[] | null {
    // A round or a square: one group in the middle; more on a ring round it, as far out as the places
    // allow, the first at an angle of the seed's — and, where that ring puts a group on a place, the
    // ring TURNED (a square's four places leave its corners free) before it is drawn in; then a ring of
    // one fewer round a group in the middle; all in the middle only as the last resort.
    const mid = top.box.spine ? pointAlong(top.box.spine, spineLength(top.box.spine) / 2) : { x: 0, y: 0 };
    const start = rand() * 360;
    const half = Math.min(top.box.widthMm, top.box.depthMm) / 2;
    const sx = top.box.widthMm >= top.box.depthMm ? top.box.widthMm / top.box.depthMm : 1;
    const sy = top.box.depthMm > top.box.widthMm ? top.box.depthMm / top.box.widthMm : 1;
    const ring = (m: number, R: number, a0: number): Point[] =>
      Array.from({ length: m }, (_, i) => {
        const a = (a0 + (360 * i) / m) * RAD;
        return { x: mid.x + R * sx * Math.cos(a), y: mid.y + R * sy * Math.sin(a) };
      });
    // The ring is turned in steps of at most 15°, at least six to a turn of its own symmetry.
    const TURNS = Math.max(6, Math.ceil(360 / k / 15));
    const candidates: (() => CopySpot[])[] = [];
    if (k === 1) candidates.push(() => lay([mid]));
    for (let s = 1; s >= 0.05; s -= 0.075) {
      const R = (half - edge - outer) * s;
      if (R <= 0) continue;
      for (let t = 0; t < TURNS; t++) {
        const a0 = start + (t * 360) / k / TURNS;
        candidates.push(() => lay(ring(k, R, a0)));
        if (k >= 3) candidates.push(() => lay([mid, ...ring(k - 1, R, a0)]));
      }
    }
    if (k > 1) candidates.push(() => lay(Array.from({ length: k }, () => mid)));
    return firstClear(candidates, (c, enough) => faults(c(), enough))?.() ?? null;
  }
}

/** How many pairs of copies stand ON each other (closer than two radii). */
function overlaps(spots: readonly CopySpot[], r: number): number {
  const touching = 2 * r - 0.5;
  let n = 0;
  for (let i = 0; i < spots.length; i++)
    for (let j = i + 1; j < spots.length; j++) {
      const dx = spots[i].at.x - spots[j].at.x;
      const dy = spots[i].at.y - spots[j].at.y;
      if (dx * dx + dy * dy < touching * touching) n++;
    }
  return n;
}

/** Groups on a top too crowded for a ring or a run of them (review #197: groups of two down a 180 ×
 *  90 at 32, a 180 round at 48) — the groups as discs placed by the scatter's spacing; else the copies
 *  one by one, scattered, marked; else the honeycomb, marked. The first whose copies are all on the top
 *  and none on another (round 4: a disc's middle on the top is not its copies on it — 24 of 12 cm in
 *  twelves on a 150 round put copies 17 cm past the rim). */
function crowdedGroups(
  top: SpreadTop,
  item: { widthMm: number; depthMm: number },
  n: number,
  sizes: number[],
  shapes: Point[][],
  outer: number,
  rand: () => number,
  clear: Clearance,
): CopySpot[] {
  const r = radiusOf(item, false);
  const size = sizes[0] ?? 1;
  const asDiscs = (): CopySpot[] => {
    const discs = scatterSpots(top, { widthMm: 2 * outer, depthMm: 2 * outer }, sizes.length, rand, clear);
    return discs.flatMap((c, g) => shapes[g].map((o) => ({ at: round({ x: c.at.x + o.x, y: c.at.y + o.y }), turn: 0, group: g })));
  };
  const one = (): CopySpot[] =>
    scatterSpots(top, { widthMm: 2 * r, depthMm: 2 * r }, n, rand, clear).map((s, i) => ({ at: s.at, turn: 0, group: Math.floor(i / size), tight: true as const }));
  for (const t of [asDiscs, one]) {
    const spots = t();
    if (spots.length === n && allOnTop(spots, r, clear) && !overlaps(spots, r)) return spots;
  }
  return packed(top, r, n, clear, rand, false, size);
}

/** `n` places in a honeycomb over the top — the LAST RESORT, which always gives `n` and keeps every
 *  copy's whole footprint on the top: the widest spacing that holds them (the gap, half of it, none —
 *  no copy on another), the cells that keep the most rules first, then the ones nearest the middle; and
 *  when not even touching holds `n`, closer still, copies on each other (the caller marks them). */
function packSpots(top: SpreadTop, r: number, n: number, clear: Clearance): Point[] {
  const polys = top.outlines.filter((o) => o.length >= 3);
  const xs = polys.flatMap((p) => p.map((q) => q.x));
  const ys = polys.flatMap((p) => p.map((q) => q.y));
  if (!xs.length) return Array.from({ length: n }, () => ({ x: 0, y: 0 }));
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  let last: { p: Point; rank: number }[] = [];
  for (const s of [2 * r + GAP_MM, 2 * r + GAP_MM / 2, 2 * r, 1.6 * r, 1.2 * r, 0.8 * r, 0.4 * r, 0.2 * r]) {
    if (!(s > 0.5)) continue;
    const rowH = (s * Math.sqrt(3)) / 2;
    const cells: { p: Point; rank: number }[] = [];
    for (let j = Math.floor((minY - cy) / rowH); cy + j * rowH <= maxY; j++)
      for (let i = Math.floor((minX - cx) / s) - 1; cx + i * s <= maxX; i++) {
        const p = round({ x: cx + i * s + (Math.abs(j) % 2 ? s / 2 : 0), y: cy + j * rowH });
        if (!clear.onTop(p, r)) continue;
        const rank = (clear.rim(p, r) ? 0 : 1) + (clear.places(p, r) ? 0 : 2) + (clear.obstacles(p, r) ? 0 : 4);
        cells.push({ p, rank: rank * 1e9 + Math.hypot(p.x - cx, p.y - cy) });
      }
    if (cells.length >= n) return cells.sort((a, b) => a.rank - b.rank).slice(0, n).map((c) => c.p);
    if (cells.length) last = cells;
  }
  // A top barely bigger than the thing: its few places again and again; smaller than it, the point
  // deepest inside (the nearest to on the top there is).
  if (last.length) return Array.from({ length: n }, (_, i) => last[i % last.length].p);
  let deepest = { x: cx, y: cy };
  let depth = -Infinity;
  const step = Math.max(1, Math.max(maxX - minX, maxY - minY) / 40);
  for (let y = minY; y <= maxY; y += step)
    for (let x = minX; x <= maxX; x += step) {
      const p = { x, y };
      if (!clear.inside(p, r)) continue;
      const d = edgeDistance(p, polys);
      if (d > depth) {
        depth = d;
        deepest = round(p);
      }
    }
  return Array.from({ length: n }, () => deepest);
}

/** Scattered "as if by hand": each copy the best of a few random candidates on the clear part of the
 *  top — the one farthest from the copies already down — so they spread over the top without falling
 *  into a grid; each turned anyhow. A top too crowded gives up the gap, then the places; never the top
 *  itself — a copy's whole footprint stays on it, and copies that would stand on each other are packed
 *  in the honeycomb instead.
 *
 *  The top is read ONCE (review #197, the cost of a scatter): a grid over it, each cell marked with the
 *  strictest level whose fixed rules (the top, its rim, the places, what else stands there) its middle
 *  keeps. A candidate is drawn from the cells a level allows and nudged within its cell, so no try is
 *  spent off the top, and a level with no cell is passed at once rather than after hundreds of misses. */
function scatterSpots(top: SpreadTop, item: { widthMm: number; depthMm: number }, n: number, rand: () => number, clear: Clearance): CopySpot[] {
  const r = radiusOf(item, true);
  const polys = top.outlines.filter((o) => o.length >= 3);
  const xs = polys.flatMap((p) => p.map((q) => q.x));
  const ys = polys.flatMap((p) => p.map((q) => q.y));
  const minX = xs.length ? Math.min(...xs) : -top.box.widthMm / 2;
  const maxX = xs.length ? Math.max(...xs) : top.box.widthMm / 2;
  const minY = ys.length ? Math.min(...ys) : -top.box.depthMm / 2;
  const maxY = ys.length ? Math.max(...ys) : top.box.depthMm / 2;
  const CANDIDATES = 5;
  const TRIES = 120;
  const spacing = 2 * r + GAP_MM;
  // Rules in the order they are given up: 0 every rule; 1 no gap (they may touch); 2 no places either;
  // 3 only the top (the whole footprint on it — never given up).
  const fixedLevel = (p: Point): number => {
    // A millimetre to spare on the top: a place is rounded to whole millimetres after it is tested.
    if (!clear.onTop(p, r + 1) || !clear.obstacles(p, r - GAP_MM / 2)) return 4;
    const rim = clear.rim(p, r);
    const places = rim && clear.places(p, r);
    if (places && clear.obstacles(p, r)) return 0;
    if (places) return 1;
    return rim ? 2 : 3;
  };
  // About 2500 cells, never finer than 8 mm: the grid only says where a try may land, each try is
  // tested where it lands.
  const cell = Math.max(8, Math.sqrt(((maxX - minX) * (maxY - minY)) / 2500));
  const byLevel: Point[][] = [[], [], [], []];
  for (let y = minY + cell / 2; y < maxY; y += cell)
    for (let x = minX + cell / 2; x < maxX; x += cell) {
      const level = fixedLevel({ x, y });
      if (level < 4) byLevel[level].push({ x, y });
    }
  const cells = byLevel.flat();
  /** How many of `cells` a level may draw from: its own and every stricter level's. */
  const upTo = byLevel.map((_, l) => byLevel.slice(0, l + 1).reduce((s, b) => s + b.length, 0));
  const out: CopySpot[] = [];
  const nearest = (p: Point): number => {
    let d = Infinity;
    for (const c of out) {
      const dx = c.at.x - p.x;
      const dy = c.at.y - p.y;
      d = Math.min(d, dx * dx + dy * dy);
    }
    return Math.sqrt(d);
  };
  const ok = (p: Point, level: number): boolean => {
    if (level < 3) {
      const need = level < 1 ? spacing : 2 * r;
      if (nearest(p) < need - 0.5) return false;
    }
    return fixedLevel(p) <= level;
  };
  let level = 0;
  let missing = false;
  for (let i = 0; i < n; i++) {
    let placed = false;
    for (; level <= 3 && !placed; ) {
      let best: Point | null = null;
      let bestD = -1;
      let found = 0;
      const pool = upTo[level];
      for (let t = 0; pool > 0 && t < TRIES && found < CANDIDATES; t++) {
        const c = cells[Math.floor(rand() * pool)];
        const p = { x: c.x + (rand() - 0.5) * cell, y: c.y + (rand() - 0.5) * cell };
        if (!ok(p, level)) continue;
        found++;
        const d = out.length ? nearest(p) : rand();
        if (d > bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) {
        out.push({ at: round(best), turn: Math.round(rand() * 360) % 360 });
        placed = true;
      } else level++;
    }
    if (!placed) {
      missing = true;
      break;
    }
  }
  // A top so crowded the copies came to stand ON each other, or with no room for one at all (a top
  // smaller than the thing, a top all taken): the honeycomb instead (review #197), marked.
  if (missing || out.length !== n || (level >= 3 && overlaps(out, r)) || !allOnTop(out, r, clear)) return packed(top, r, n, clear, rand, true);
  return out;
}

// ── Freeing a spread by hand ──────────────────────────────────────────────────────────────────────

/** A drag hands back where things stand, by id — and a copy of a spread by `copyKey`. The first such
 *  key FREES its spread (the designer has taken one copy in hand, so the table is arranged by hand
 *  from now on, as any table whose items were dragged): the spread's placement becomes its first
 *  copy, quantity 1, no spread; copies 1…N−1 are added beside it as `freedId(id, k)`, each a copy of
 *  it at the place the drag gave its key. Every copy key — on this frame of the drag and on every
 *  later one, when the spread is already free — is then read as the id of its freed placement. One
 *  reducer step, so it is in the drag's one undo entry. Pure. */
export function freeSpreads<E extends { id: string; position: Point; turn?: number }>(
  placements: readonly Placement[],
  entries: readonly E[],
): { placements: Placement[]; entries: E[] } {
  const keys = entries.map((e) => ({ e, key: parseCopyKey(e.id) }));
  if (!keys.some((k) => k.key)) return { placements: placements as Placement[], entries: entries as E[] };
  const byId = new Map(placements.map((p) => [p.id, p]));
  const freeing = new Map<string, Map<number, { position: Point; turn?: number }>>();
  /** The generation each spread is freed into now, and — for a key whose spread was freed on an earlier
   *  frame of the drag — the newest one there is. */
  const gens = new Map<string, number>();
  const genOf = (id: string, freeingNow: boolean) => {
    let g = gens.get(id);
    if (g === undefined) {
      const newest = freedGeneration(byId.keys(), id);
      g = freeingNow ? newest + 1 : Math.max(1, newest);
      gens.set(id, g);
    }
    return g;
  };
  for (const { e, key } of keys) {
    if (!key) continue;
    const p = byId.get(key.id);
    if (!p?.spread) continue;
    const at = freeing.get(p.id) ?? new Map<number, { position: Point; turn?: number }>();
    at.set(key.index, { position: e.position, turn: e.turn });
    freeing.set(p.id, at);
    genOf(p.id, true);
  }
  let out = placements as Placement[];
  if (freeing.size) {
    out = placements.flatMap((p) => {
      const at = freeing.get(p.id);
      if (!at) return [p];
      const n = spreadCount(p.quantity);
      const { spread: _s, ...plain } = p;
      void _s;
      return Array.from({ length: n }, (_, k) => {
        const pos = at.get(k)?.position ?? at.get(0)?.position ?? p.position;
        // Each copy keeps the turn it was drawn with, so freeing it changes nothing but the one held.
        const turn = at.get(k)?.turn ?? 0;
        const rotation = (((p.rotation ?? 0) + turn) % 360 + 360) % 360;
        return { ...plain, id: freedId(p.id, k, gens.get(p.id)), quantity: 1, position: { x: Math.round(pos.x), y: Math.round(pos.y) }, rotation };
      });
    });
  }
  return { placements: out, entries: keys.map(({ e, key }) => (key ? { ...e, id: freedId(key.id, key.index, genOf(key.id, false)) } : e)) };
}
