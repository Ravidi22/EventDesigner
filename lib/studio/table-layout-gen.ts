// Table layouts worked out from a guest count, a room and what must stay clear (EVE-212, spec 2026-12-28
// §3.3). A client starts from one, and an AI app may ask for one. Pure and repeatable: the same input
// gives the same tables in the same order, ids aside. Nothing is stored - when the guest count moves,
// so do the layouts.
//
// What it never does is squeeze: when the tables asked for do not fit at the gap asked for, fewer are
// laid and the layout says how many. Self-checked: `npm run check:layout-gen`.

import { orderedNumbering } from "@/lib/design-document/groups";
import type { DesignTable, Point } from "@/lib/design-document/types";
import type { Footprint } from "./footprint";
import type { KeepOut, KeepOutArea } from "./keep-out";
import { wallGapMm } from "./keep-out";
import { footprintPolygons, insidePolys, polysBox, polysGap, type Box, type Poly } from "./proximity";
import { CHAIR_TUCK_MM, type ChairSize } from "./seating";

/** Laid here, on a pattern; or taken as they stand from the venue's own layout or a saved sketch. */
export type LaidStyle = "grid" | "staggered" | "long-rows";

/** What a kind of table is, apart from where it stands and its number. */
export interface TableSpec {
  /** The catalog row, or whatever else the caller knows it by. */
  key: string;
  table: Omit<DesignTable, "id" | "position" | "number" | "rotation">;
  footprint: Footprint;
  seats: number;
  chair: ChairSize;
}

export interface LayoutCandidate<Style extends string = string> {
  key: string;
  style: Style;
  /** The spec it is laid with; absent for tables taken as they stand. */
  specKey?: string;
  tables: DesignTable[];
  /** Places for guests - the reserve tables' are not among them. */
  seats: number;
  fits: number;
  wanted: number;
  warnings: string[];
}

export interface LayoutRoom {
  keepOut: KeepOut;
  /** The guests, null when nobody typed how many: as many tables as fit are laid. */
  guests: number | null;
  /** Tables beyond the guests' (EVE-175). */
  reserve: number;
  /** How many the event's zones seat by the venue's own word, null when it says nothing. */
  capacity: number | null;
}

/** Between the ends of two tables of one long row: their chairs, and no one passing. */
const ROW_END_AIR_MM = 200;
/** Between a chair and a thing that stands on the floor. */
const THING_AIR_MM = 300;
/** A pattern is tried this many steps along each way before the best is taken. */
const PHASES = 4;
/** Nobody lays more in one go, and a client's draft takes no more (lib/client-portal/filter.ts). */
export const MAX_LAID = 200;

const iso = (n: number) => `⁦${n}⁩`;
const reachOf = (chair: ChairSize): number => Math.max(0, chair.depthMm - CHAIR_TUCK_MM);

const boxOf = (f: Footprint): { w: number; d: number } => {
  const b = polysBox(footprintPolygons(f, { x: 0, y: 0 }));
  return { w: b.maxX - b.minX, d: b.maxY - b.minY };
};
const isRound = (f: Footprint): boolean => f.kind === "circle";
/** Long enough that rows of them read as rows. */
export const isLong = (f: Footprint): boolean => {
  if (isRound(f)) return false;
  const { w, d } = boxOf(f);
  return Math.max(w, d) >= Math.min(w, d) * 1.4;
};

/** The floor a table and its chairs take, a little generous at a rectangle's corners. */
function holdOf(f: Footprint, reach: number, at: Point, rotationDeg: number): Poly {
  const { w, d } = boxOf(f);
  if (isRound(f)) {
    const r = w / 2 + reach;
    return Array.from({ length: 24 }, (_, i) => ({ x: at.x + r * Math.cos((i * Math.PI) / 12), y: at.y + r * Math.sin((i * Math.PI) / 12) }));
  }
  return footprintPolygons({ kind: "rect", widthMm: w + reach * 2, depthMm: d + reach * 2 }, at, rotationDeg)[0];
}

const apart = (a: Box, b: Box, by: number): boolean => a.minX - by > b.maxX || a.maxX + by < b.minX || a.minY - by > b.maxY || a.maxY + by < b.minY;

/** Is `hold` whole inside one region? */
function inside(hold: Poly, regions: readonly Poly[]): boolean {
  return regions.some((r) => hold.every((p) => insidePolys(p, [r])) && !r.some((p) => insidePolys(p, [hold])) && !crosses(hold, r));
}
function crosses(a: Poly, b: Poly): boolean {
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return a.some((p, i) => {
    const q = a[(i + 1) % a.length];
    return b.some((r, j) => {
      const s = b[(j + 1) % b.length];
      return side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0;
    });
  });
}

function clearOf(hold: Poly, areas: readonly KeepOutArea[]): boolean {
  const box = polysBox([hold]);
  return areas.every((a) => {
    const air = a.meant ? 0 : THING_AIR_MM;
    return apart(box, a.box, air) || (air ? polysGap([hold], a.polys).distance >= air : polysGap([hold], a.polys).distance > 0);
  });
}

/** Each wall's stretches as thin shapes, with their boxes. */
const wallPieces = (walls: readonly Point[][]): { poly: Poly; box: Box }[] => walls.flatMap((line) => line.slice(1).map((q, i) => ({ poly: [line[i], q], box: polysBox([[line[i], q]]) })));

/** The turn the room is built on: its longest side's, so a hall drawn at an angle is laid along itself. */
function roomTurn(regions: readonly Poly[]): number {
  let best = { len: 0, deg: 0 };
  for (const r of regions)
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len > best.len + 1) best = { len, deg: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI };
    });
  const deg = ((best.deg % 90) + 90) % 90;
  return deg > 89.99 ? 0 : deg;
}

/** Where the tables gather: the dance floor, else the first stage, else the middle of the room. */
export function focusOf(keepOut: KeepOut, stages: readonly Point[] = []): Point {
  const middle = (b: Box): Point => ({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 });
  const dance = keepOut.areas.find((a) => a.reason === "dance");
  if (dance) return middle(dance.box);
  return stages[0] ?? middle(polysBox(keepOut.regions));
}

interface Spot extends Point {
  rotation: number;
}

/** Every spot of one pattern at one phase, in the room. */
function pattern(style: LaidStyle, spec: TableSpec, gapMm: number, turned: boolean, phase: Point, frame: { deg: number; box: Box; back: (p: Point) => Point }): Spot[] {
  const box = boxOf(spec.footprint);
  const [w, d] = turned ? [box.d, box.w] : [box.w, box.d];
  const ends = reachOf(spec.chair) * 2 + ROW_END_AIR_MM;
  // A long row runs along the tables' long side.
  const along = w >= d;
  const pitchX = w + (style === "long-rows" && along ? Math.min(gapMm, ends) : gapMm);
  const pitchY = d + (style === "long-rows" && !along ? Math.min(gapMm, ends) : gapMm);
  const { minX, maxX, minY, maxY } = frame.box;
  const nx = Math.floor((maxX - minX) / pitchX) + 2;
  const ny = Math.floor((maxY - minY) / pitchY) + 2;
  const x0 = (minX + maxX) / 2 - ((nx - 1) * pitchX) / 2 + phase.x * pitchX;
  const y0 = (minY + maxY) / 2 - ((ny - 1) * pitchY) / 2 + phase.y * pitchY;
  const out: Spot[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const shift = style === "staggered" && j % 2 ? pitchX / 2 : 0;
      const p = frame.back({ x: x0 + i * pitchX + shift, y: y0 + j * pitchY });
      out.push({ ...p, rotation: Math.round((frame.deg + (turned ? 90 : 0)) * 100) / 100 });
    }
  return out;
}

/** The guests' tables, then the reserve. Null: as many as fit. */
const wantedOf = (guests: number | null, seats: number, reserve: number): number | null => (guests ? Math.ceil(guests / seats) + reserve : null);

/** The tables numbered as the room is read, the reserve ones out of the numbering. */
function numbered(tables: DesignTable[], regions: Point[][], reserve: number): DesignTable[] {
  // The reserve is what is left over: the farthest from where the tables gather, laid last.
  const spare = new Set(tables.slice(Math.max(0, tables.length - reserve)).map((t) => t.id));
  const marked = tables.map((t, i) => ({ ...t, number: i + 1, ...(spare.has(t.id) ? { reserve: true as const, unnumbered: true as const } : {}) }));
  const to = new Map(orderedNumbering({ calibration: { mmPerUnit: 1 }, tables: marked, placements: [] }, {}, regions).map((r) => [r.id, r.number]));
  let next = tables.length - spare.size;
  return marked.map((t) => ({ ...t, number: spare.has(t.id) ? ++next : (to.get(t.id) ?? t.number) }));
}

function warningsOf(c: { fits: number; wanted: number }, room: LayoutRoom): string[] {
  return [
    ...(c.fits < c.wanted ? [`נכנסים ${iso(c.fits)} מתוך ${iso(c.wanted)} שולחנות`] : []),
    ...(room.guests && room.capacity && room.guests > room.capacity ? [`המקום מיועד לישיבה של ${iso(room.capacity)} אורחים`] : []),
  ];
}

/** One layout per style and kind of table, in that order. Nothing for a kind nobody sits at, nor for long
 *  rows of a round table. */
export function generateLayouts(input: LayoutRoom & { styles: readonly LaidStyle[]; tables: readonly TableSpec[]; gapMm: number; stages?: readonly Point[]; newId: () => string }): LayoutCandidate<LaidStyle>[] {
  const { keepOut, styles, tables, gapMm, newId } = input;
  const { regions } = keepOut;
  if (!regions.length) return [];
  const focus = focusOf(keepOut, input.stages);
  const deg = roomTurn(regions);
  const turn = (by: number) => {
    const cos = Math.cos((by * Math.PI) / 180);
    const sin = Math.sin((by * Math.PI) / 180);
    return (p: Point): Point => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos });
  };
  const flat = turn(-deg);
  const frame = { deg, back: turn(deg), box: polysBox(regions.map((r) => r.map(flat))) };
  const walls = wallPieces(keepOut.walls);

  return styles.flatMap((style) =>
    tables.flatMap((spec): LayoutCandidate<LaidStyle>[] => {
      if (spec.seats <= 0 || (style === "long-rows" && !isLong(spec.footprint))) return [];
      const asked = wantedOf(input.guests, spec.seats, input.reserve);
      const wanted = Math.min(MAX_LAID, asked ?? MAX_LAID);
      const reach = reachOf(spec.chair);
      const off = wallGapMm(spec.chair);
      const stands = (s: Spot): boolean => {
        const hold = holdOf(spec.footprint, reach, s, s.rotation);
        if (!inside(hold, regions) || !clearOf(hold, keepOut.areas)) return false;
        const own = footprintPolygons(spec.footprint, s, s.rotation);
        const box = polysBox(own);
        return walls.every((w) => apart(box, w.box, off) || polysGap(own, [w.poly]).distance >= off - 0.5);
      };
      let best: Spot[] = [];
      search: for (let k = 0; k < PHASES * PHASES; k++)
        for (const turned of isLong(spec.footprint) ? [false, true] : [false]) {
          const spots = pattern(style, spec, gapMm, turned, { x: (k % PHASES) / PHASES, y: Math.floor(k / PHASES) / PHASES }, frame).filter(stands);
          if (spots.length > best.length) best = spots;
          // The first pattern that holds them all is taken: the search begins at the one centred in the room.
          if (best.length >= wanted) break search;
        }
      const near = (p: Point) => Math.round(Math.hypot(p.x - focus.x, p.y - focus.y));
      const kept = [...best].sort((a, b) => near(a) - near(b) || a.y - b.y || a.x - b.x).slice(0, wanted);
      if (!kept.length) return [];
      const laid = kept.map((s, i): DesignTable => ({ ...spec.table, id: newId(), number: i + 1, position: { x: Math.round(s.x), y: Math.round(s.y) }, rotation: s.rotation }));
      // Tables that did not fit come off the reserve first: a guest's seat before a spare one.
      const reserve = asked === null ? 0 : Math.max(0, Math.min(input.reserve, laid.length - (asked - input.reserve)));
      const count = { fits: laid.length, wanted: asked ?? laid.length };
      return [{ key: `${style}:${spec.key}`, style, specKey: spec.key, tables: numbered(laid, regions, reserve), seats: (laid.length - reserve) * spec.seats, ...count, warnings: warningsOf(count, input) }];
    }),
  );
}

/** Tables somebody already laid - the venue's own layout, a saved sketch - kept where they stand, less the
 *  ones in floor that is not free in THIS event and less what the guests do not need. How near a wall
 *  they stand is left to whoever laid them. Null when none is left. */
export function thinnedLayout<S extends string>(input: LayoutRoom & { key: string; style: S; tables: readonly DesignTable[]; holdOf: (t: DesignTable) => Poly[]; stages?: readonly Point[]; newId: () => string }): LayoutCandidate<S> | null {
  const { keepOut } = input;
  const { regions } = keepOut;
  if (!regions.length) return null;
  const loose = input.tables.filter((t) => !t.groupId);
  const free = loose.filter((t) => {
    const polys = input.holdOf(t);
    const box = polysBox(polys);
    return polys.every((p) => inside(p, regions)) && keepOut.areas.every((a) => apart(box, a.box, 0) || polysGap(polys, a.polys).distance > 0);
  });
  const focus = focusOf(keepOut, input.stages);
  const near = (t: DesignTable) => Math.round(Math.hypot(t.position.x - focus.x, t.position.y - focus.y));
  const order = [...free].sort((a, b) => near(a) - near(b) || a.position.y - b.position.y || a.position.x - b.position.x).slice(0, MAX_LAID);
  const kept: DesignTable[] = [];
  let seats = 0;
  let spare = 0;
  for (const t of order) {
    if (input.guests && seats >= input.guests) {
      if (spare >= input.reserve) break;
      spare++;
    } else seats += t.seats ?? 0;
    kept.push(t);
  }
  if (!kept.length || !seats) return null;
  const perTable = seats / (kept.length - spare);
  const missing = input.guests ? Math.max(0, Math.ceil((input.guests - seats) / perTable)) + (input.reserve - spare) : 0;
  const count = { fits: kept.length, wanted: kept.length + missing };
  const joined = input.tables.length - loose.length;
  return {
    key: input.key,
    style: input.style,
    tables: numbered(kept.map(({ groupId: _g, reserve: _r, unnumbered: _u, seated: _s, ...t }) => (void [_g, _r, _u, _s], { ...t, id: input.newId() })), regions, spare),
    seats,
    ...count,
    warnings: [...warningsOf(count, input), ...(joined ? ["שולחנות מחוברים לא נכללו"] : [])],
  };
}
