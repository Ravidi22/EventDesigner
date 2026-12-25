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
//   - BEFORE BLOCKS HAD SIDES (or picked while the table stood alone): a band whose placements carry
//     no `blockSides` runs the outline's sides that lie along their own tables' chosen sides
//     (`edgeSides`, read on the outline: `kantSidesAlong`), all of them together; one that says
//     nothing runs every side. So an old document's block reads as it looked, less the seams.
//   - A block that makes no one outline (pushed apart, two rounds that only kiss, a hollow square)
//     and a lone table: each קאנט runs its own table, exactly as before.
//
// ONE answer for every surface: the plan and the printed map (dressingSpots), the room
// (lib/scene/tables.ts), the side picker and the panel, and the quote, the packing list and
// procurement (`edgeRunMm`/`absorbed`, lib/design-document/measure.ts). Pure: the caller hands in how
// it reads a table's shape (`KantLook`), the browser off the catalog, the server off its rows.
import type { DesignDocumentContent, DesignTable, Placement, Point } from "./types";
import { blockFrame, blockPointInRoom, blockShape, RAD } from "./block";
import type { Footprint } from "../studio/footprint";
import { kantRunMm, kantSegments, kantSideRuns, kantSidesAlong, kantSidesAt, sideCount, type KantTable } from "../catalog/kant";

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

const runsCache = new Map<string, Map<string, KantRun> | null>();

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
    kants.map((q) => [q.id, q.tableId, q.variantId, q.edgeSides ?? null, q.blockSides ?? null]),
  ]);
  if (runsCache.has(key)) return runsCache.get(key) ?? null;
  const out = buildRuns(members, footprints, kants, look);
  if (runsCache.size > 300) runsCache.clear();
  runsCache.set(key, out);
  return out;
}

function buildRuns(members: readonly DesignTable[], footprints: readonly Footprint[], kants: readonly Placement[], look: KantLook): Map<string, KantRun> | null {
  const blk = blockFrame(members.map((m, i) => ({ id: m.id, footprint: footprints[i], position: m.position, rotation: m.rotation ?? 0, mirrored: m.mirrored })));
  const one = blk ? blockShape(blk) : null;
  if (!blk || !one) return null;
  // The outline in its own frame, about its box centre (where blockShape says that stands).
  const f = one.footprint;
  let table: KantTable;
  let widthMm: number;
  let depthMm: number;
  if (f.kind === "rect") {
    // Four square corners: the sides a rectangle has, named as a lone one's are.
    table = { widthMm: f.widthMm, depthMm: f.depthMm };
    widthMm = f.widthMm;
    depthMm = f.depthMm;
  } else if (f.kind === "custom") {
    const outline = f.outline.map((q) => ({ x: q.x - one.at.x, y: q.y - one.at.y }));
    table = { outline, sideOf: kantSideRuns(outline) };
    const xs = outline.map((q) => q.x);
    const ys = outline.map((q) => q.y);
    widthMm = Math.max(...xs) - Math.min(...xs);
    depthMm = Math.max(...ys) - Math.min(...ys);
  } else return null;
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
  const sidesOf = (band: readonly Placement[]): number[] | undefined => {
    // The block's own pick, the first of the band that has one (a table pushed on later, with its
    // own קאנט, does not undo it).
    for (const q of band) {
      if (!Array.isArray(q.blockSides) || !q.blockSides.length) continue;
      const at = kantSidesAt(table, q.blockSides, widthMm, depthMm);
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
