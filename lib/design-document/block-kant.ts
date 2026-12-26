// A קאנט on a BLOCK runs round the block's outline (EVE-160; the bug round's spec, 2026-11-21 §7.1:
// "on a block it runs round the block's outline").
//
// A קאנט is a placement on ONE table (`Placement.tableId`), and alone it runs that table's sides
// (lib/catalog/kant.ts, `Placement.edgeSides`). Pushed together into a block, each member's band
// used to run its own four sides, so the seams between the tables got a band too: fabric down the
// middle of what the guests see as one long table, and metres billed for it. Here a block that makes
// ONE outline (blockOutline, lib/design-document/block.ts) is edged as the one table it is:
//
//   - THE BAND. Every קאנט on the block is one band round the outline when they are all ONE row (a
//     קאנט on one member is enough). The first of them (the first member's, by the members' order;
//     on one table, by id) draws it and bills it; the others are ABSORBED: they draw nothing and bill
//     nothing (`shown: false`), though each stays the placement it was, on its own table, and comes
//     back as its own band the day the tables are pulled apart.
//   - A block carrying TWO rows (a white קאנט on one table, a gold one on the next) is not edged as
//     one: each קאנט runs its own table, exactly as before, as a block not dressed alike keeps each
//     member's cloth (EVE-131, blockClothOf) and bed. Two bands round one outline would lie over each
//     other, and bill the shared sides twice.
//   - ITS SIDES are the outline's (`kantSideRuns`: a straight side cut where two tables meet is one
//     side, an arc sampled into many segments is one side). Picked on the block, they are stored on
//     every placement of the band as `Placement.blockSides`: each side's middle as a share of the
//     outline's box, so they still name the same sides when the outline changes (a third table
//     pushed on keeps the front the front and the far end the far end). Absent = every side.
//     The box is the block's, in the block's frame, which is its FIRST member's facing — and the
//     first member can be taken away, the next facing another way. So each placement keeps the
//     frame its points were taken in against EVERY table of the block (`Placement.blockSidesTurns`),
//     and they are read in the frame most of the tables still say (`frameOfPick`): the outline
//     turned back into it and boxed there (`pickedIn`).
//   - BEFORE BLOCKS HAD SIDES (or picked while the table stood alone): a band whose placements carry
//     no `blockSides` runs the outline's sides that lie along their own tables' chosen sides
//     (`edgeSides`, read on the outline: `kantSidesAlong`), all of them together; one that says
//     nothing runs every side. So an old document's block reads as it looked, less the seams.
//   - A block that makes no one outline (pushed apart, two rounds that only kiss, a hollow square)
//     and a lone table: each קאנט runs its own table, exactly as before.
//
// ONE answer for every surface: the plan and the printed map (dressingSpots), the room
// (lib/scene/tables.ts), the side picker and the panel, and the quote, the packing list and
// procurement (`edgeRunMm`/`absorbed`, lib/design-document/measure.ts). Only a row priced by the
// METRE bills the band once: one sold by the unit counts a piece per קאנט, as before (`absorbedKant`). Pure: the caller hands in how
// it reads a table's shape (`KantLook`), the browser off the catalog, the server off its rows.
import type { DesignDocumentContent, DesignTable, Placement, Point } from "./types";
import { blockFrame, blockPointInRoom, blockShape, RAD } from "./block";
import type { Footprint } from "../studio/footprint";
import { kantRunMm, kantSegments, kantSideMap, kantSidePoints, kantSideRuns, kantSidesAlong, kantSidesAt, sideCount, tableSides, type KantTable } from "../catalog/kant";

/** How the caller reads a table and an item. */
export interface KantLook {
  /** A table's shape in its own frame, at its size (the browser's tableFootprint). */
  footprintOf: (t: DesignTable) => Footprint;
  /** A table's own sides, as a קאנט alone reads them (the browser's kantTableOfTable). */
  tableKant: (t: DesignTable) => KantTable;
  /** A קאנט: its row is `table-edges`, and it is no stage. */
  isKant: (p: Placement) => boolean;
}

/** Where a קאנט runs, and whether it is the one that draws and bills its band. */
export interface KantRun {
  /** The outline it runs round, in its own frame. */
  table: KantTable;
  /** The sides of `table` it runs on. Absent = every side. */
  sides?: number[];
  /** Where `table`'s frame stands in the room, which way it faces, and whether it is mirrored —
   *  drawn under translate(centre) rotate(rotation). */
  centre: Point;
  rotation: number;
  mirrored: boolean;
  /** False: another קאנט of the same row draws and bills this band (an absorbed one). */
  shown: boolean;
  /** On a block's outline: its box (what `blockSides` are shares of) and every placement of the
   *  band, the one shown first — a side picked is written to all of them. */
  block?: { widthMm: number; depthMm: number; group: readonly string[] };
}

/** A קאנט on a table that is in no block (or in one that makes no one outline): its own sides. */
export function loneKantRun(table: DesignTable, p: Placement, look: Pick<KantLook, "tableKant">): KantRun {
  return { table: look.tableKant(table), sides: p.edgeSides, centre: table.position, rotation: table.rotation ?? 0, mirrored: !!table.mirrored, shown: true };
}

/** The metres a run bills, in mm: its sides' length, and nothing for an absorbed one. */
export function kantRunBilledMm(run: KantRun): number {
  return run.shown ? kantRunMm(run.table, run.sides) : 0;
}

/** Billed, packed and carried on the crew's card as NOTHING (`MeasureContext.absorbed`): an absorbed
 *  קאנט of a row priced by measure — the metres of its band are the first one's, round the block.
 *  A row sold BY THE UNIT is a piece per placement, billed and packed one each as it always was: a
 *  block of two bills two (`unit` is the row's `priceUnit`; absent = by the unit). */
export function absorbedKant(run: KantRun | undefined, unit: string | undefined): boolean {
  return !!run && !run.shown && (unit ?? "unit") !== "unit";
}

/** Per look (the browser's, the server's), the runs by everything they are made of. */
const runsCache = new WeakMap<KantLook, Map<string, Map<string, KantRun> | null>>();

/**
 * Every קאנט on a block's members, by placement id — or null when the members make no ONE outline,
 * and each runs its own table (loneKantRun). `members` in the block's order (the document's, as
 * every surface reads a block: its first member gives the block its facing); `kantsOn` the items on
 * a member (anything not a קאנט is passed over).
 */
export function blockKantRuns(members: readonly DesignTable[], kantsOn: (tableId: string) => readonly Placement[], look: KantLook): Map<string, KantRun> | null {
  if (members.length < 2) return null;
  const kants = members.flatMap((m) => kantsOn(m.id).filter((q) => q.tableId === m.id && look.isKant(q)));
  if (!kants.length) return new Map();
  const footprints = members.map((m) => look.footprintOf(m));
  const key = JSON.stringify([
    members.map((m, i) => [m.id, m.position.x, m.position.y, m.rotation ?? 0, m.mirrored ? 1 : 0, footprints[i]]),
    kants.map((q) => [q.id, q.tableId, q.variantId, q.edgeSides ?? null, q.blockSides ?? null, q.blockSidesTurns ?? null]),
  ]);
  let cache = runsCache.get(look);
  if (!cache) runsCache.set(look, (cache = new Map()));
  if (cache.has(key)) return cache.get(key) ?? null;
  const out = buildRuns(members, footprints, kants, look);
  if (cache.size > 300) cache.clear();
  cache.set(key, out);
  return out;
}

/** A block's ONE outline as a קאנט runs it: in its own frame, about its box's centre (where
 *  blockShape says that stands), and that box — or null when the members make no one outline. */
function bandOutline(members: readonly DesignTable[], footprints: readonly Footprint[]) {
  const blk = blockFrame(members.map((m, i) => ({ id: m.id, footprint: footprints[i], position: m.position, rotation: m.rotation ?? 0, mirrored: m.mirrored })));
  const one = blk ? blockShape(blk) : null;
  if (!blk || !one) return null;
  const f = one.footprint;
  if (f.kind === "rect") {
    // Four square corners: the sides a rectangle has, named as a lone one's are.
    return { blk, one, table: { widthMm: f.widthMm, depthMm: f.depthMm } as KantTable, widthMm: f.widthMm, depthMm: f.depthMm };
  }
  if (f.kind !== "custom") return null;
  const outline = f.outline.map((q) => ({ x: q.x - one.at.x, y: q.y - one.at.y }));
  const xs = outline.map((q) => q.x);
  const ys = outline.map((q) => q.y);
  return { blk, one, table: { outline, sideOf: kantSideRuns(outline) } as KantTable, widthMm: Math.max(...xs) - Math.min(...xs), depthMm: Math.max(...ys) - Math.min(...ys) };
}

function buildRuns(members: readonly DesignTable[], footprints: readonly Footprint[], kants: readonly Placement[], look: KantLook): Map<string, KantRun> | null {
  const shape = bandOutline(members, footprints);
  if (!shape) return null;
  const { blk, one, table, widthMm, depthMm } = shape;
  const centre = blockPointInRoom(blk, one.at);
  const order = new Map(members.map((m, i) => [m.id, i]));
  const sorted = [...kants].sort((a, b) => order.get(a.tableId!)! - order.get(b.tableId!)! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // ONE row, one band; two rows, each its own table (the head of this file).
  if (sorted.some((q) => q.variantId !== sorted[0].variantId)) return null;
  const band = sorted;

  // A member's own point (its frame, unmirrored — the plan draws a lone קאנט's band without the
  // table's mirror, so that is where its sides were picked) in the outline's frame.
  const inOutline = (memberIndex: number) => {
    const piece = blk.pieces[memberIndex];
    const c = Math.cos(piece.turn * RAD);
    const s = Math.sin(piece.turn * RAD);
    return (q: Point): Point => ({ x: piece.at.x + q.x * c - q.y * s - one.at.x, y: piece.at.y + q.x * s + q.y * c - one.at.y });
  };
  const n = sideCount(table);
  // The frame a placement's `blockSides` were taken in: what the block's tables still in it say, each
  // its own facing plus its turn kept with the pick (`blockSidesTurns`). The most of them agreeing
  // win, a tie goes to the first table's (votes are counted in the members' order): so one table
  // turned by itself, or the קאנט handed to another table, is outvoted, and a block turned whole
  // turns them all alike. None of them = the block's frame now (a pick from before was kept).
  const frameOfPick = (q: Placement): number => {
    const turns = q.blockSidesTurns;
    if (!turns || typeof turns !== "object") return blk.rotation;
    const votes: { frame: number; n: number }[] = [];
    for (const m of members) {
      const t = Object.prototype.hasOwnProperty.call(turns, m.id) ? turns[m.id] : undefined;
      if (typeof t !== "number" || !Number.isFinite(t)) continue;
      const at = ((((m.rotation ?? 0) + t) % 360) + 360) % 360;
      const same = votes.find((v) => Math.abs(((at - v.frame + 540) % 360) - 180) < 1e-3);
      if (same) same.n++;
      else votes.push({ frame: at, n: 1 });
    }
    return votes.length ? votes.reduce((best, v) => (v.n > best.n ? v : best)).frame : blk.rotation;
  };
  // The sides a placement's `blockSides` name, read in the frame they were taken in.
  const pickedIn = (q: Placement, points: readonly Point[]): number[] => {
    const turn = (((frameOfPick(q) - blk.rotation) % 360) + 360) % 360;
    if (turn < 1e-6 || 360 - turn < 1e-6) return kantSidesAt(table, points, widthMm, depthMm);
    // The outline turned back into that frame, about its box's centre THERE (a box turned a quarter
    // swaps its width and depth); point i is still point i, so every segment keeps its side.
    const c = Math.cos(-turn * RAD);
    const s = Math.sin(-turn * RAD);
    const turned = tableSides(table).points.map((v) => ({ x: v.x * c - v.y * s, y: v.x * s + v.y * c }));
    const xs = turned.map((v) => v.x);
    const ys = turned.map((v) => v.y);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const ring = turned.map((v) => ({ x: v.x - cx, y: v.y - cy }));
    // A rectangle's sides are its four segments, by index; an outline's, its own sideOf.
    const there: KantTable = { outline: ring, ...(table.sideOf ? { sideOf: table.sideOf } : {}) };
    return kantSidesAt(there, points, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  };
  const sidesOf = (band: readonly Placement[]): number[] | undefined => {
    // The block's own pick, the first of the band that has one (a table pushed on later, with its
    // own קאנט, does not undo it).
    for (const q of band) {
      if (!Array.isArray(q.blockSides) || !q.blockSides.length) continue;
      const at = pickedIn(q, q.blockSides);
      if (at.length) return at.length >= n ? undefined : at;
    }
    // Picked per table: the outline's sides along each one's chosen sides, together.
    const on = new Set<number>();
    for (const q of band) {
      if (!Array.isArray(q.edgeSides)) return undefined; // one of them runs every side
      const i = order.get(q.tableId!)!;
      const to = inOutline(i);
      const along = kantSegments(look.tableKant(members[i]), q.edgeSides).map(([a, b]) => [to(a), to(b)] as [Point, Point]);
      for (const s of kantSidesAlong(table, along)) on.add(s);
    }
    // Nothing along them (every side chosen is a seam now): every side, the default (DECIDE 14).
    return on.size === 0 || on.size >= n ? undefined : [...on].sort((a, b) => a - b);
  };

  const out = new Map<string, KantRun>();
  const sides = sidesOf(band);
  const group = band.map((q) => q.id);
  band.forEach((q, i) => out.set(q.id, { table, ...(sides ? { sides } : {}), centre, rotation: blk.rotation, mirrored: false, shown: i === 0, block: { widthMm, depthMm, group } }));
  return out;
}

/** A turn, in whole ten-thousandths of a degree, 0…360 (setKantBlockSides keeps a pick's frame so). */
const turnOf = (deg: number) => {
  const v = Math.round((((deg % 360) + 360) % 360) * 1e4) / 1e4;
  return v === 360 ? 0 : v;
};

/**
 * A copy of the קאנט `source` worn on the table `ontoId` (EVE-190): `worn`, the copy's fields, with
 * the block side pick (`blockSides`, `blockSidesTurns`) it takes there. A pick names sides of ONE
 * outline, so it goes only where it reads the same:
 *
 *   - onto a table of the source's own block: as it is (the band it joins is the one it was picked on);
 *   - onto a block whose outline is the source's side for side (`kantSideMap`: the same sides in the
 *     same order round it, in any proportion: a row of two onto a row of three, an L onto an L with a
 *     longer arm, a T onto a T, a row with round ends onto a plain row, an L with a round in its
 *     corner onto a plain L): the sides the source runs,
 *     named on that outline in its own frame and kept against its tables, as if they had been picked
 *     there;
 *   - anywhere else (a block of another outline, say a row's front onto an L; a table alone; a block
 *     that makes no one outline): none. The copy runs what its own `edgeSides` say, else every side,
 *     until its sides are picked where it is.
 *
 * Every carry that knows the room goes through it: "החלה על שולחנות" (studio-screen's applyItemTo)
 * and a table's whole design carried to other tables (dressing-units.ts carriedDressing).
 */
export function carryKantPick(doc: Pick<DesignDocumentContent, "tables" | "placements">, look: KantLook, source: Placement, worn: Omit<Placement, "id" | "tableId">, ontoId: string): Omit<Placement, "id" | "tableId"> {
  if (!look.isKant(source)) return worn;
  const from = doc.tables.find((t) => t.id === source.tableId);
  const onto = doc.tables.find((t) => t.id === ontoId);
  if (from?.groupId && onto?.groupId === from.groupId) return worn;
  const { blockSides: _sides, blockSidesTurns: _turns, ...loose } = worn;
  void _sides;
  void _turns;
  if (!onto?.groupId) return loose;
  // The sides the source's band runs, when they were picked on its block (not each table's own).
  const run = kantRuns(doc, look).get(source.id);
  if (!run?.block || !run.sides) return loose;
  const band = new Set(run.block.group);
  if (!doc.placements.some((q) => band.has(q.id) && Array.isArray(q.blockSides) && q.blockSides.length > 0)) return loose;
  const members = doc.tables.filter((t) => t.groupId === onto.groupId);
  if (members.length < 2) return loose;
  const there = bandOutline(members, members.map((m) => look.footprintOf(m)));
  if (!there) return loose;
  const map = kantSideMap(run.table, there.table);
  if (!map) return loose;
  const sides = [...new Set(run.sides.flatMap((i) => map[i] ?? []))].sort((a, b) => a - b);
  if (!sides.length) return loose;
  // In the target's frame NOW (its first member's facing), kept against each of its tables:
  // what setKantBlockSides writes when the sides are picked on it.
  const frame = there.blk.rotation;
  return {
    ...loose,
    blockSides: kantSidePoints(there.table, sides, there.widthMm, there.depthMm),
    blockSidesTurns: Object.fromEntries(members.slice(0, 64).map((t) => [t.id, turnOf(frame - (t.rotation ?? 0))])),
  };
}

const docCache = new WeakMap<object, { tables: unknown; placements: unknown; look: KantLook; runs: Map<string, KantRun> }>();

/** Every קאנט on a table of the document, its run — what the quote, the packing list, procurement
 *  and the studio's panel read. Remembered per document (its tables and placements) and look. */
export function kantRuns(doc: Pick<DesignDocumentContent, "tables" | "placements">, look: KantLook): Map<string, KantRun> {
  const hit = docCache.get(doc);
  if (hit && hit.tables === doc.tables && hit.placements === doc.placements && hit.look === look) return hit.runs;
  const on = new Map<string, Placement[]>();
  for (const p of doc.placements) {
    if (p.layer !== "table" || !p.tableId || p.perch || !look.isKant(p)) continue;
    on.set(p.tableId, [...(on.get(p.tableId) ?? []), p]);
  }
  const runs = new Map<string, KantRun>();
  if (on.size) {
    const kantsOn = (id: string) => on.get(id) ?? [];
    const groups = new Map<string, DesignTable[]>();
    for (const t of doc.tables) if (t.groupId) groups.set(t.groupId, [...(groups.get(t.groupId) ?? []), t]);
    const done = new Set<string>();
    for (const members of groups.values()) {
      if (members.length < 2 || !members.some((m) => on.has(m.id))) continue;
      const block = blockKantRuns(members, kantsOn, look);
      if (!block) continue;
      for (const [id, run] of block) runs.set(id, run);
      for (const m of members) done.add(m.id);
    }
    for (const t of doc.tables) {
      if (done.has(t.id)) continue;
      for (const p of on.get(t.id) ?? []) runs.set(p.id, loneKantRun(t, p, look));
    }
  }
  docCache.set(doc, { tables: doc.tables, placements: doc.placements, look, runs });
  return runs;
}

/**
 * What a delete of the placements `ids` takes (EVE-191; Ravid, 2026-12-26: "because it is now grouped
 * table, it makes sense"): `ids`, and for any קאנט among them that is part of a block's band, every
 * other placement of that band. The plan draws ONE band and the designer deletes it; deleting only the
 * placement picked (the carrier) handed the band to the next קאנט of the block, which drew it on, so the
 * band stayed until every one was deleted. The caller removes them all in ONE batch: one Ctrl+Z puts
 * the whole band back.
 *
 * `keep`: a placement of the band left standing (a locked one, one on a table the same delete removes,
 * which goes with its table). One table's קאנט alone is still removed from its own panel, by id.
 * In the order given, each band's others after the first of it; nothing twice.
 */
export function kantBandDelete(doc: Pick<DesignDocumentContent, "tables" | "placements">, look: KantLook, ids: readonly string[], keep: (p: Placement) => boolean = () => false): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };
  const runs = kantRuns(doc, look);
  for (const id of ids) {
    push(id);
    const band = runs.get(id)?.block?.group;
    if (!band || band.length < 2) continue;
    for (const other of band) {
      if (seen.has(other)) continue;
      const q = doc.placements.find((x) => x.id === other);
      if (q && !keep(q)) push(other);
    }
  }
  return out;
}
