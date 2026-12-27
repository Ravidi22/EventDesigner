// npm run check:block-kant — a קאנט on a block runs round the block's outline (EVE-160,
// ./block-kant.ts): one band drawn and billed for the whole block, no band down the seams, its sides
// picked on the outline and kept through a reload and a table added; a table alone exactly as before.
import type { DesignTable, Placement, Point } from "./types";
import { emptyDocument } from "./types";
import type { Product } from "@/lib/catalog/types";
import { primeCatalog } from "@/lib/catalog/storage";
import { KANT_LOOK, blockSpotsEach, dressBlockOf, dressingSpots, kantRunIn, kantTableOfTable } from "@/components/footprint-shape";
import { kantRunMm, kantSegments, kantSideMap, kantSidePoints, kantSideRuns, sideCount, tableSides, toggleKantSide, type KantTable } from "@/lib/catalog/kant";
import { apply, initHistory, type History } from "./actions";
import { measureTotals } from "./measure";
import { measureContext } from "@/lib/outputs/lookup";
import { tableKits } from "@/lib/outputs/table-kits";
import { SceneCollector } from "@/lib/scene/collect";
import { dressingOf } from "@/lib/scene/tables";
import type { BodyNode } from "@/lib/scene/types";
import { carryKantPick, kantBandDelete, kantRuns, loneKantRun, type KantRun } from "./block-kant";
import { noTidy, sketchEdits } from "@/lib/studio/sketch-history";
import { serverMeasureContext } from "@/lib/suppliers/demand";
import { copySelection, pasteInto } from "@/lib/studio/clipboard";
import { carriedDressing, unitsOf } from "@/app/(app)/studio/dressing-units";

let failed = 0;
const assert = (ok: boolean, what: string, detail?: unknown) => {
  if (ok) console.log(`  ok   ${what}`);
  else {
    failed++;
    console.error(`  FAIL ${what}${detail === undefined ? "" : ` - ${JSON.stringify(detail)}`}`);
  }
};
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;

// ── the catalog: tables, and a קאנט priced by the metre ─────────────────────────────────────────
const base = { layer: "floor" as const, categoryFields: { seats: 8 }, styleTags: [], variants: [] };
const products: Product[] = [
  { ...base, id: "rect", name: "שולחן 240×120", category: "tables", dimensions: { widthMm: 2400, depthMm: 1200, heightMm: 750 } },
  { ...base, id: "rect60", name: "שולחן 120×60", category: "tables", dimensions: { widthMm: 1200, depthMm: 600, heightMm: 750 } },
  { ...base, id: "rect180x60", name: "שולחן 180×60", category: "tables", dimensions: { widthMm: 1800, depthMm: 600, heightMm: 750 } },
  { ...base, id: "long", name: "שולחן 360×120", category: "tables", dimensions: { widthMm: 3600, depthMm: 1200, heightMm: 750 } },
  { ...base, id: "round", name: "עגול 180", category: "tables", dimensions: { widthMm: 1800, depthMm: 1800, diameterMm: 1800, heightMm: 750 } },
  { ...base, id: "round120", name: "עגול 120", category: "tables", dimensions: { widthMm: 1200, depthMm: 1200, diameterMm: 1200, heightMm: 750 } },
  // …and two a centimetre or so deeper than the 240×120 (EVE-188: a pair of mismatched tables).
  { ...base, id: "rect1215", name: "שולחן 240×121.5", category: "tables", dimensions: { widthMm: 2400, depthMm: 1215, heightMm: 750 } },
  { ...base, id: "rect1220", name: "שולחן 240×122", category: "tables", dimensions: { widthMm: 2400, depthMm: 1220, heightMm: 750 } },
  { id: "kant", name: "קאנט לבן", category: "table-edges", layer: "table", priceUnit: "m", unitPrice: 50, dimensions: { widthMm: 1000, depthMm: 50, heightMm: 150 }, categoryFields: {}, styleTags: [], variants: [] },
  { id: "kant-gold", name: "קאנט זהב", category: "table-edges", layer: "table", priceUnit: "m", unitPrice: 60, dimensions: { widthMm: 1000, depthMm: 50, heightMm: 150 }, categoryFields: {}, styleTags: [], variants: [] },
  // …and one sold by the piece: a קאנט per table, whatever its sides.
  { id: "kant-unit", name: "קאנט ליחידה", category: "table-edges", layer: "table", priceUnit: "unit", unitPrice: 300, dimensions: { widthMm: 1000, depthMm: 50, heightMm: 150 }, categoryFields: {}, styleTags: [], variants: [] },
];
primeCatalog(products);

const table = (id: string, variantId: string, x: number, y: number, rotation = 0, groupId?: string): DesignTable => ({
  id,
  type: variantId.startsWith("round") ? "round" : "rect",
  number: 1,
  position: { x, y },
  rotation,
  seats: 8,
  variantId,
  ...(groupId ? { groupId } : {}),
});
const kant = (id: string, tableId: string, extra: Partial<Placement> = {}): Placement => ({ id, variantId: "kant", layer: "table", quantity: 1, tableId, position: { x: 0, y: 0 }, rotation: 0, scale: 1, ...extra });
/** A document as the studio saves one: every block's group listed (`pruneGroups` keeps the two in step). */
const docOf = (tables: DesignTable[], placements: Placement[]) => ({ ...emptyDocument(), tables, placements, groups: [...new Set(tables.flatMap((t) => (t.groupId ? [t.groupId] : [])))].map((id) => ({ id })) });
type Doc = ReturnType<typeof docOf>;

/** What the plan draws: every table's spots, as the canvas and the printed map lay them. */
const drawn = (doc: Doc) => {
  const chipsOf = (id: string) => doc.placements.filter((p) => p.tableId === id);
  return doc.tables.flatMap((t) => dressingSpots(t, chipsOf(t.id), dressBlockOf(doc.tables, t, chipsOf)).map((sp) => ({ ...sp, tableId: t.id })));
};
/** A spot's strips in the room. */
const stripsInRoom = (sp: ReturnType<typeof drawn>[number]): Point[][] => {
  const parts = sp.footprint?.kind === "multi" ? sp.footprint.parts.map((q) => q.outline) : [];
  const c = Math.cos((sp.rotation * Math.PI) / 180);
  const s = Math.sin((sp.rotation * Math.PI) / 180);
  return parts.map((ring) => ring.map((q) => ({ x: sp.at.x + q.x * c - q.y * s, y: sp.at.y + q.x * s + q.y * c })));
};
const mid = (ring: Point[]) => ({ x: ring.reduce((n, q) => n + q.x, 0) / ring.length, y: ring.reduce((n, q) => n + q.y, 0) / ring.length });
/** Inside a table's top (a box of w × d about its centre, turned). */
const onTop = (t: DesignTable, p: Point) => {
  const w = t.variantId === "long" ? 3600 : t.variantId === "round" ? 1800 : 2400;
  const d = t.variantId === "round" ? 1800 : t.variantId === "rect1215" ? 1215 : t.variantId === "rect1220" ? 1220 : 1200;
  if (t.variantId === "round") return Math.hypot(p.x - t.position.x, p.y - t.position.y) < 900 - 1;
  const r = (-(t.rotation ?? 0) * Math.PI) / 180;
  const x = (p.x - t.position.x) * Math.cos(r) - (p.y - t.position.y) * Math.sin(r);
  const y = (p.x - t.position.x) * Math.sin(r) + (p.y - t.position.y) * Math.cos(r);
  return Math.abs(x) < w / 2 - 1 && Math.abs(y) < d / 2 - 1;
};
const ctxOf = (doc: Doc) => measureContext(undefined, doc);
const metres = (doc: Doc) => measureTotals(doc, ctxOf(doc)).get("kant") ?? 0;

/** A point of a run's frame in the room, to the mm. */
const roomOf = (r: KantRun, q: Point): Point => {
  const c = Math.cos((r.rotation * Math.PI) / 180);
  const s = Math.sin((r.rotation * Math.PI) / 180);
  return { x: Math.round(r.centre.x + q.x * c - q.y * s), y: Math.round(r.centre.y + q.x * s + q.y * c) };
};
const everySide = (r: KantRun) => Array.from({ length: sideCount(r.table) }, (_, i) => i);
/** The side of a run's outline that lies, all of it, along y = `y` in the room. */
const sideAtY = (r: KantRun, y: number) => everySide(r).find((i) => kantSegments(r.table, [i]).every(([a, b]) => near(roomOf(r, a).y, y) && near(roomOf(r, b).y, y)));
/** The side of an outline (in its own frame) that lies, all of it, along y = `y`. */
const sideAtYOf = (t: KantTable, y: number) => Array.from({ length: sideCount(t) }, (_, i) => i).find((i) => kantSegments(t, [i]).every(([a, b]) => near(a.y, y) && near(b.y, y)))!;
/** Every segment the run's band is on lies along y = `y` in the room. */
const onlyAtY = (r: KantRun, y: number) => kantSegments(r.table, r.sides).every(([a, b]) => near(roomOf(r, a).y, y) && near(roomOf(r, b).y, y));
/** Sides picked on the block, as the studio's picker writes them (studio-screen's setKantSides). */
const pick = (doc: Doc, id: string, sides: number[]): Doc => {
  const run = kantRunIn(doc, doc.placements.find((p) => p.id === id)!)!;
  return apply(doc, { type: "setKantBlockSides", ids: [...run.block!.group], points: kantSidePoints(run.table, sides, run.block!.widthMm, run.block!.depthMm), frame: run.rotation }) as Doc;
};
/** A table deleted, and what is on it. */
const without = (doc: Doc, tableId: string): Doc => ({ ...doc, tables: doc.tables.filter((t) => t.id !== tableId), placements: doc.placements.filter((p) => p.tableId !== tableId) });
const runOf = (doc: Doc, id: string) => kantRunIn(doc, doc.placements.find((p) => p.id === id)!)!;

// ── a head table of two: ONE band round the pair, none down the seam ───────────────────────────
console.log("- a head table of two 240×120s -");
const pair = [table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 2400, 0, 0, "g")];
{
  const doc = docOf(pair, [kant("k1", "a")]);
  const spots = drawn(doc).filter((sp) => sp.p.variantId === "kant");
  assert(spots.length === 1, "one band is drawn", spots.length);
  const strips = spots.flatMap(stripsInRoom);
  const over = strips.filter((ring) => pair.some((t) => onTop(t, mid(ring))));
  assert(strips.length > 0 && over.length === 0, "…and none of it lies over a table top (no band down the seam)", over.length);
  const ctx = ctxOf(doc);
  assert(near(ctx.edgeRunMm!(doc.placements[0])!, 12000), "billed by the outline: 4.8 + 4.8 + 1.2 + 1.2 = 12 m (alone each, 7.2)", ctx.edgeRunMm!(doc.placements[0]));
  const run = kantRunIn(doc, doc.placements[0])!;
  assert(!!run.block && sideCount(run.table) === 4 && !run.table.sideOf, "its sides are the outline's: the four of a rectangle", sideCount(run.table));
  // The room builds the same band.
  const out = new SceneCollector();
  const chipsOf = (id: string) => doc.placements.filter((p) => p.tableId === id);
  for (const t of doc.tables) dressingOf(doc, t, chipsOf, 750, true, out);
  const bodies = out.nodes().filter((n): n is BodyNode => n.kind === "body" && n.id === "k1");
  assert(bodies.length === 1, "the room builds one band", bodies.length);
  const at = bodies[0]?.instances[0]?.at;
  const roomStrips = (bodies[0]?.parts ?? []).flatMap((part) => ("outline" in part && part.outline && "outline" in part.outline ? [part.outline.outline as Point[]] : [])).map((ring) => ring.map((q) => ({ x: (at?.x ?? 0) + q.x, y: (at?.y ?? 0) + q.y })));
  assert(roomStrips.length > 0 && roomStrips.every((ring) => !pair.some((t) => onTop(t, mid(ring)))), "…round the outline, none of it over a table top", roomStrips.length);
  assert(!!at && near(at.x, 1200) && near(at.y, 0), "…about the block's middle", at);
}

// ── an old document: a קאנט on EACH member ─────────────────────────────────────────────────────
console.log("- an old block, a קאנט on each member -");
{
  const doc = docOf(pair, [kant("k1", "a"), kant("k2", "b")]);
  assert(drawn(doc).filter((sp) => sp.p.variantId === "kant").length === 1, "the two are one band on the plan");
  assert(near(metres(doc), 12, 0.001), "…billed once round the outline: 12 m, not 14.4", metres(doc));
  const ctx = ctxOf(doc);
  const kit = tableKits(doc, undefined, ctx.absorbed).find((k) => k.units.some((u) => u.tableIds.includes("a")));
  assert(kit?.items.find((i) => i.variantId === "kant")?.quantity === 1, "…and the crew's card carries it once", kit?.items);
  const front = docOf(pair, [kant("k1", "a", { edgeSides: [0] }), kant("k2", "b", { edgeSides: [0] })]);
  const run = kantRunIn(front, front.placements[0])!;
  assert(JSON.stringify(run.sides) === "[0]" && near(metres(front), 4.8, 0.001), "each picked on its front alone: the block's front, 4.8 m", { sides: run.sides, m: metres(front) });
  const ends = docOf(pair, [kant("k1", "a", { edgeSides: [1] })]);
  // A's right end is the seam now: nothing of it on the outline, so the band runs every side.
  assert(kantRunIn(ends, ends.placements[0])!.sides === undefined, "a side that is a seam now names nothing, and the band runs every side");
  // Two rows on one block: not edged as one (two bands round one outline would overlap, and bill the
  // shared sides twice); each its own table, as a block not dressed alike keeps each member's cloth.
  const two = docOf(pair, [kant("k1", "a"), { ...kant("k2", "b"), variantId: "kant-gold" }]);
  const twoRuns = two.placements.map((p) => kantRunIn(two, p)!);
  assert(drawn(two).filter((sp) => sp.p.variantId.startsWith("kant")).length === 2 && twoRuns.every((r) => !r.block && r.shown), "two different rows: each runs its own table, as before");
  const twoCtx = ctxOf(two);
  assert(near(twoCtx.edgeRunMm!(two.placements[0])! + twoCtx.edgeRunMm!(two.placements[1])!, 14400), "…billed as before, 7.2 m each, never twice round the outline", two.placements.map((p) => twoCtx.edgeRunMm!(p)));
}

// ── sides picked on the block: stored as shares, kept through a reload and a third table ────────
console.log("- sides picked on the block -");
{
  let doc: Doc = docOf(pair, [kant("k1", "a"), kant("k2", "b")]);
  let run = kantRunIn(doc, doc.placements[0])!;
  const next = toggleKantSide(run.table, run.sides, 1); // the right end off
  doc = apply(doc, { type: "setKantBlockSides", ids: [...run.block!.group], points: kantSidePoints(run.table, next!, run.block!.widthMm, run.block!.depthMm), frame: run.rotation }) as Doc;
  assert(doc.placements.every((p) => p.blockSides?.length === 3), "written to every קאנט of the band", doc.placements.map((p) => p.blockSides));
  assert(near(metres(doc), 10.8, 0.001), "the right end off: 10.8 m", metres(doc));
  const reloaded = JSON.parse(JSON.stringify(doc)) as Doc;
  run = kantRunIn(reloaded, reloaded.placements[0])!;
  assert(JSON.stringify(run.sides) === "[0,2,3]", "…and after a reload, the same sides", run.sides);
  // A third table pushed onto the right end: the front is still the front, the far end still off.
  const three = { ...reloaded, tables: [...reloaded.tables, table("c", "rect", 4800, 0, 0, "g")] };
  run = kantRunIn(three, three.placements[0])!;
  assert(JSON.stringify(run.sides) === "[0,2,3]" && near(metres(three), 7.2 + 7.2 + 1.2, 0.001), "a third table pushed on: front, back and the left end, 15.6 m", { sides: run.sides, m: metres(three) });
  // Every side again: neither list is left.
  const all = apply(reloaded, { type: "setKantBlockSides", ids: ["k1", "k2"], points: null, frame: 0 }) as Doc;
  assert(all.placements.every((p) => p.blockSides === undefined && p.blockSidesTurns === undefined && p.edgeSides === undefined), "every side again leaves no list behind");
  // A hand-made action: points held to the box, junk dropped.
  const junk = apply(reloaded, { type: "setKantBlockSides", ids: ["k1"], points: [{ x: 9, y: -9 }, { x: NaN, y: 0 } as Point], frame: 0 }) as Doc;
  assert(JSON.stringify(junk.placements[0].blockSides) === JSON.stringify([{ x: 1, y: -1 }]), "a stored point is held to the box, and a broken one dropped", junk.placements[0].blockSides);
  // Pulled apart: each runs its own table again.
  const apart = { ...reloaded, tables: [pair[0], { ...pair[1], position: { x: 5000, y: 0 } }] };
  const lone = kantRunIn(apart, apart.placements[0])!;
  assert(!lone.block && lone.shown && near(metres(apart), 14.4, 0.001), "pulled apart: each its own table again, 7.2 m each", { block: !!lone.block, m: metres(apart) });
  // A table picked on alone forgets a block's pick.
  const own = apply(reloaded, { type: "setPlacementEdgeSides", id: "k1", sides: [0] }) as Doc;
  // A placement that names no side, beside one that names its front: it runs every side, so the band does.
  const mixed = docOf(pair, [kant("k1", "a", { edgeSides: [0] }), kant("k2", "b")]);
  assert(runOf(mixed, "k1").sides === undefined && near(metres(mixed), 12, 0.001), "a קאנט that names no side, beside one that does: every side, 12 m", { sides: runOf(mixed, "k1").sides, m: metres(mixed) });
  assert(own.placements[0].blockSides === undefined && own.placements[0].blockSidesTurns === undefined && JSON.stringify(own.placements[0].edgeSides) === "[0]", "a side picked on a lone table drops the block's pick");
}

// ── the block's frame is its FIRST member's, and that member can go ─────────────────────────────
console.log("- picked on a block whose first table faces another way -");
{
  // An L: A stands up the left (turned a quarter, and first), B and C run along the bottom.
  const ell = [table("A", "rect", -600, 1200, 90, "g"), table("B", "rect", 1200, 0, 0, "g"), table("C", "rect", 3600, 0, 0, "g")];
  let doc = docOf(ell, [kant("kA", "A"), kant("kB", "B"), kant("kC", "C")]);
  const r = runOf(doc, "kA");
  const bottom = sideAtY(r, -600);
  assert(!!r.block && r.rotation === 90 && bottom !== undefined, "the L's frame is its first table's, turned a quarter", { rotation: r.rotation, bottom });
  doc = pick(doc, "kA", [bottom!]);
  assert(near(metres(doc), 4.8, 0.001) && doc.placements.every((p) => Object.keys(p.blockSidesTurns ?? {}).length === 3), "only its bottom: 4.8 m, the frame kept on every קאנט against every table", { m: metres(doc), turns: doc.placements.map((p) => p.blockSidesTurns) });
  const gone = without(doc, "A");
  const r2 = runOf(gone, "kB");
  assert(r2.rotation === 0 && onlyAtY(r2, -600) && near(metres(gone), 4.8, 0.001), "the turned first table deleted: still the bottom, 4.8 m (not B+C's far end, 1.2)", { rotation: r2.rotation, sides: r2.sides, m: metres(gone) });

  // A row: A turned round (and first), then B and C.
  const row = [table("A", "rect", 0, 0, 180, "g"), table("B", "rect", 2400, 0, 0, "g"), table("C", "rect", 4800, 0, 0, "g")];
  let rd = docOf(row, [kant("kA", "A"), kant("kB", "B"), kant("kC", "C")]);
  const rr = runOf(rd, "kA");
  const front = sideAtY(rr, -600);
  assert(rr.rotation === 180 && front !== undefined, "the row's frame is its first table's, turned round", rr.rotation);
  rd = pick(rd, "kA", [front!]);
  assert(onlyAtY(runOf(rd, "kA"), -600) && near(metres(rd), 7.2, 0.001), "only its front: 7.2 m", metres(rd));
  // The same points kept against another frame name another side: the frame is part of what a
  // block's runs are remembered by.
  const otherFrame = { ...rd, placements: rd.placements.map((p) => (p.id === "kA" ? { ...p, blockSidesTurns: { A: 180, B: 0, C: 0 } } : p)) };
  assert(onlyAtY(runOf(otherFrame, "kA"), 600), "the same points in a frame turned round: the back", runOf(otherFrame, "kA").sides);
  const rowGone = without(rd, "A");
  assert(onlyAtY(runOf(rowGone, "kB"), -600) && near(metres(rowGone), 4.8, 0.001), "the turned first table deleted: still the front, 4.8 m (not the back)", { sides: runOf(rowGone, "kB").sides, m: metres(rowGone) });
  const reordered = { ...rd, tables: [rd.tables[1], rd.tables[2], rd.tables[0]] };
  const ro = runOf(reordered, "kB");
  assert(ro.rotation === 0 && onlyAtY(ro, -600) && near(metres(reordered), 7.2, 0.001), "the same tables in another order (B first now): still the front", { rotation: ro.rotation, m: metres(reordered) });

  // Pulled apart, and joined again: without A, and then all three in a new block.
  const split = apply(rd, { type: "ungroup", groupId: "g" }) as Doc;
  assert(split.placements.every((p) => !runOf(split, p.id).block), "pulled apart: each its own table");
  const pairAgain = apply(split, { type: "group", refs: [{ kind: "table", id: "B" }, { kind: "table", id: "C" }], groupId: "g2" }) as Doc;
  const pa = runOf(pairAgain, "kB");
  assert(!!pa.block && onlyAtY(pa, -600) && near(ctxOf(pairAgain).edgeRunMm!(pairAgain.placements.find((p) => p.id === "kB")!)!, 4800), "B and C joined again without A: the front, 4.8 m", { sides: pa.sides });
  const allAgain = apply(split, { type: "group", refs: ["A", "B", "C"].map((id) => ({ kind: "table" as const, id })), groupId: "g3" }) as Doc;
  assert(onlyAtY(runOf(allAgain, "kA"), -600) && near(metres(allAgain), 7.2, 0.001), "all three joined again: the front, 7.2 m", metres(allAgain));

  // The band dragged onto another table of the block, the block standing still (block dressing
  // hands a dragged item to the table it is let go over: arrangeOnTables).
  let moved = pick(docOf(row, [kant("kA", "A")]), "kA", [front!]);
  moved = apply(moved, { type: "arrangeOnTables", positions: [{ id: "kA", tableId: "C", position: { x: 0, y: 0 } }] }) as Doc;
  assert(moved.placements[0].tableId === "C" && onlyAtY(runOf(moved, "kA"), -600) && near(metres(moved), 7.2, 0.001), "the band dragged onto another table of the block: still the front, 7.2 m", { sides: runOf(moved, "kA").sides, m: metres(moved) });
  // One table that is not the first turned by itself, while no קאנט stands on the first: pulled
  // apart, B turned round in place, joined again. With a קאנט on B alone, and on B and C.
  const plain = [table("A", "rect", 0, 0, 0, "g"), table("B", "rect", 2400, 0, 0, "g"), table("C", "rect", 4800, 0, 0, "g")];
  for (const on of [["B"], ["B", "C"]]) {
    let d = docOf(plain, on.map((id) => kant(`k${id}`, id)));
    d = pick(d, `k${on[0]}`, [sideAtY(runOf(d, `k${on[0]}`), -600)!]);
    d = apply(d, { type: "ungroup", groupId: "g" }) as Doc;
    d = apply(d, { type: "rotateTable", id: "B", rotation: 180 }) as Doc;
    d = apply(d, { type: "group", refs: ["A", "B", "C"].map((id) => ({ kind: "table" as const, id })), groupId: "g5" }) as Doc;
    const turnedAlone = runOf(d, "kB");
    assert(!!turnedAlone.block && onlyAtY(turnedAlone, -600) && near(metres(d), 7.2, 0.001), `B turned round by itself (a קאנט on ${on.join(" and ")}): still the front, 7.2 m`, { sides: turnedAlone.sides, m: metres(d) });
  }

  // The FIRST table turned by itself: in a block of three the other two outvote it; in a pair a tie
  // goes to the first table, and the pick turns with it, as the block's frame does.
  {
    let d = pick(docOf(plain, [kant("kA", "A"), kant("kB", "B")]), "kA", [0]);
    const frontNow = onlyAtY(runOf(d, "kA"), -600);
    d = apply(d, { type: "rotateTable", id: "A", rotation: 180 }) as Doc;
    assert(frontNow && onlyAtY(runOf(d, "kA"), -600), "the first of three turned round by itself: outvoted, still the front", runOf(d, "kA").sides);
    let two = pick(docOf(pair, [kant("k1", "a")]), "k1", [0]);
    const pairFront = onlyAtY(runOf(two, "k1"), -600);
    two = apply(two, { type: "rotateTable", id: "a", rotation: 180 }) as Doc;
    assert(pairFront && onlyAtY(runOf(two, "k1"), 600), "the first of a pair turned round by itself: a tie, the first table's, so the back (as before)", runOf(two, "k1").sides);
  }
  // The whole block turned round its middle: the pick turns with it.
  const whole = { ...rd, tables: rd.tables.map((t) => ({ ...t, position: { x: 4800 - t.position.x, y: -t.position.y }, rotation: ((t.rotation ?? 0) + 180) % 360 })) };
  assert(onlyAtY(runOf(whole, "kA"), 600) && near(metres(whole), 7.2, 0.001), "the whole block turned round: the picked side turns with it, now along y = +600", runOf(whole, "kA").sides);
  // Copied and pasted, then the copy's first table deleted: the copy keeps the pick (its frame is
  // kept against the COPIES of the tables).
  {
    let k = 0;
    const clip = pasteInto(copySelection(rd, ["A", "B", "C"].map((id) => ({ kind: "table" as const, id })), () => false), { dx: 0, dy: 3000, firstNumber: 9, newId: () => `n${k++}` });
    const both = { ...rd, tables: [...rd.tables, ...clip.tables], placements: [...rd.placements, ...clip.placements], groups: [...(rd.groups ?? []), ...clip.groups] } as Doc;
    const firstCopy = clip.tables.find((t) => t.rotation === 180)!;
    const copyGone = without(both, firstCopy.id);
    const pastedKant = copyGone.placements.find((p) => clip.placements.some((c) => c.id === p.id))!;
    const pr = runOf(copyGone, pastedKant.id);
    assert(!!pr.block && onlyAtY(pr, 2400), "a pasted copy of the block, its turned first table deleted: still its front", pr.sides);
  }

  // Not only quarters: a round turned an eighth first (its facing shows nowhere) on a U. Every side
  // of it, picked alone, is the same side when another table is first, the outline turned back an
  // eighth and boxed again THERE (the box of a turned outline is not centred where it was).
  const uRound = [table("R", "round120", 0, -600, 45, "g"), table("A", "rect", 0, 0, 0, "g"), table("B", "rect", -1800, 1200, 90, "g"), table("C", "rect", 1800, 1200, 90, "g")];
  const ud = docOf(uRound, uRound.map((t) => kant(`k${t.id}`, t.id)));
  const u0 = runOf(ud, "kR");
  const segsIn = (r: KantRun, sides: number[] | undefined) => kantSegments(r.table, sides).map(([a, b]) => [roomOf(r, a), roomOf(r, b)]);
  const sameSegs = (a: Point[][], b: Point[][]) => a.length === b.length && a.every(([p, q]) => b.some(([u, v]) => near(p.x, u.x, 3) && near(p.y, u.y, 3) && near(q.x, v.x, 3) && near(q.y, v.y, 3)));
  const misread = everySide(u0).filter((i) => {
    const picked = pick(ud, "kR", [i]);
    const later = { ...picked, tables: [...picked.tables.slice(1), picked.tables[0]] };
    const u1 = runOf(later, "kA");
    return !sameSegs(segsIn(u0, [i]), segsIn(u1, u1.sides));
  });
  assert(u0.rotation === 45 && sideCount(u0.table) > 10 && misread.length === 0, "a first table turned an eighth: every side of a U picked alone is the same side with another table first", { rotation: u0.rotation, n: sideCount(u0.table), misread });

  // A pick kept before the frame was (no blockSidesTurns): read in the block's frame now, as it was.
  const before = { ...rd, placements: rd.placements.map(({ blockSidesTurns: _t, ...p }) => p) };
  assert(onlyAtY(runOf(before, "kA"), -600), "a pick with no frame kept reads in the block's frame now, as before");
  // Old per-table picks, the tables facing different ways: each table's own front, on the outline.
  const perTable = docOf(row, [kant("kA", "A", { edgeSides: [0] }), kant("kB", "B", { edgeSides: [0] })]);
  const pt = runOf(perTable, "kA");
  assert(pt.sides?.length === 2 && sideAtY(pt, 600) !== undefined && pt.sides.includes(sideAtY(pt, 600)!) && pt.sides.includes(sideAtY(pt, -600)!) && near(metres(perTable), 14.4, 0.001), "picked per table, A turned round: A's own front is the block's back, B's the front, 14.4 m", { sides: pt.sides, m: metres(perTable) });
  const ptGone = without(perTable, "A");
  assert(onlyAtY(runOf(ptGone, "kB"), -600) && near(metres(ptGone), 4.8, 0.001), "…A deleted: B's own front, 4.8 m", metres(ptGone));
}

// ── what a drag across the block writes back ────────────────────────────────────────────────────
console.log("- a drag across a block -");
{
  const doc = docOf(pair, [kant("k1", "a"), kant("k2", "b")]);
  const chipsOf = (id: string) => doc.placements.filter((p) => p.tableId === id);
  const back = blockSpotsEach(
    doc.tables.map((t) => ({ table: t, chips: chipsOf(t.id) })),
    dressBlockOf(doc.tables, doc.tables[0], chipsOf),
  );
  const k1 = back.find((s) => s.sp.p.id === "k1");
  assert(!!k1 && k1.tableId === "a" && k1.sp.local.x === 0 && k1.sp.local.y === 0 && back.some((s) => s.sp.p.id === "k2" && s.tableId === "b"), "every קאנט is read back on its own table, at its own place, never the block's middle", k1?.sp.local);
}

// ── money: by the metre the band once, by the unit a piece each ─────────────────────────────────
console.log("- billed by the unit, and by procurement -");
{
  const units = docOf(pair, [{ ...kant("k1", "a"), variantId: "kant-unit" }, { ...kant("k2", "b"), variantId: "kant-unit" }]);
  assert(drawn(units).filter((sp) => sp.p.variantId === "kant-unit").length === 1, "a קאנט sold by the unit: still ONE band drawn round the block");
  assert(measureTotals(units, ctxOf(units)).get("kant-unit") === 2, "…but billed a piece per קאנט, 2, as before", measureTotals(units, ctxOf(units)).get("kant-unit"));
  const kit = tableKits(units, undefined, ctxOf(units).absorbed).find((k) => k.units.some((u) => u.tableIds.includes("a")));
  assert(kit?.items.find((i) => i.variantId === "kant-unit")?.quantity === 2, "…and the crew's card carries both", kit?.items);
  // Procurement measures off the product ROWS (lib/suppliers/demand.ts): the same band, once.
  const byVariant = new Map(products.map((p) => [p.id, p]));
  // (As the studio saves them: with their stored size, what the server reads a lone table by.)
  const metred = docOf(pair.map((t) => ({ ...t, widthMm: 2400, depthMm: 1200 })), [kant("k1", "a"), kant("k2", "b")]);
  assert(near(measureTotals(metred, serverMeasureContext(byVariant, undefined, metred)).get("kant") ?? 0, 12, 0.001), "procurement buys the band once round the outline: 12 m, not 14.4", measureTotals(metred, serverMeasureContext(byVariant, undefined, metred)).get("kant"));
  assert(measureTotals(units, serverMeasureContext(byVariant, undefined, units)).get("kant-unit") === 2, "…and a piece per קאנט sold by the unit, 2");
}

// ── shapes that are not a rectangle ──────────────────────────────────────────────────────────────
console.log("- an L, a U, a round end -");
{
  const ell = [table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 1800, 600, 90, "g")];
  const doc = docOf(ell, [kant("k1", "a")]);
  const run = kantRunIn(doc, doc.placements[0])!;
  assert(sideCount(run.table) === 6, "an L has six sides", sideCount(run.table));
  assert(near(kantRunMm(run.table, undefined), 12000, 2), "…and runs its perimeter, 12 m", kantRunMm(run.table, undefined));
  const strips = drawn(doc).filter((sp) => sp.p.id === "k1").flatMap(stripsInRoom);
  assert(strips.length > 0 && strips.every((ring) => !ell.some((t) => onTop(t, mid(ring)))), "…every strip outside the tables, the inside corner too");

  const u = [table("a", "long", 0, 0, 0, "g"), table("b", "rect", -1200, 1800, 90, "g"), table("c", "rect", 1200, 1800, 90, "g")];
  const ud = docOf(u, [kant("k1", "a")]);
  const ur = kantRunIn(ud, ud.placements[0])!;
  // 3.6 across the bottom, 3.6 up each outer side, 1.2 across each arm's top, 2.4 down each arm's
  // inside, 1.2 across the inside of the bottom: 19.2 m.
  assert(sideCount(ur.table) === 8 && near(kantRunMm(ur.table, undefined), 19200, 2), "a U has eight sides and runs 19.2 m", { n: sideCount(ur.table), mm: kantRunMm(ur.table, undefined) });
  const us = drawn(ud).filter((sp) => sp.p.id === "k1").flatMap(stripsInRoom);
  assert(us.every((ring) => !u.some((t) => onTop(t, mid(ring)))), "…its inner sides hang outside the arms, not inside them");

  const dEnd = [table("a", "rect", 0, 0, 0, "g"), table("r", "round", 1200, 0, 0, "g")];
  const dd = docOf(dEnd, [kant("k1", "a")]);
  const dr = kantRunIn(dd, dd.placements[0])!;
  const ring = tableSides(dr.table).points;
  const far = ring.reduce((best, q, i) => (q.x > ring[best].x ? i : best), 0);
  const arcSide = dr.table.sideOf![far];
  const arcSegments = dr.table.sideOf!.filter((s) => s === arcSide).length;
  assert(!!dr.block && arcSegments > 10, "a round pushed onto the end: its arc is ONE side, not dozens", arcSegments);
  // A half-round end as deep as the table: the straight sides run into the arc without a corner,
  // and still front, arc, back and far end are four sides (the length jump at the slight turn).
  const half = [table("a", "rect", 0, 0, 0, "g"), table("r", "round120", 1200, 0, 0, "g")];
  const hd = docOf(half, [kant("k1", "a")]);
  const hr = kantRunIn(hd, hd.placements[0])!;
  const hRing = tableSides(hr.table).points;
  const hFar = hRing.reduce((best, q, i) => (q.x > hRing[best].x ? i : best), 0);
  assert(!!hr.block && sideCount(hr.table) === 4 && hr.table.sideOf!.filter((s) => s === hr.table.sideOf![hFar]).length > 10, "a half-round end its own depth: four sides, the arc ONE of them", { n: sideCount(hr.table) });
  const kiss = [table("r1", "round", 0, 0, 0, "g"), table("r2", "round", 1800, 0, 0, "g")];
  const kd = docOf(kiss, [kant("k1", "r1"), kant("k2", "r2")]);
  assert(!kantRunIn(kd, kd.placements[0])!.block && drawn(kd).filter((sp) => sp.p.variantId === "kant").length === 2, "two rounds that only kiss make no outline: each its own band");
}

// ── a block's picked sides carried onto other tables (EVE-190) ─────────────────────────────────
// "החלה על שולחנות" (studio-screen's applyItemTo) and a table's whole design carried elsewhere
// (carriedDressing) take a copy of the קאנט through carryKantPick: the pick names sides of ONE
// outline, so it goes only onto a block of the same outline, side for side, re-named there.
console.log("- a block's picked sides carried onto other tables -");
{
  const worn = (p: Placement): Omit<Placement, "id" | "tableId"> => {
    const { id: _i, tableId: _t, groupId: _g, ...rest } = p;
    void _i; void _t; void _g;
    return rest;
  };
  // The source: a head table of two at y = 0, only its side along y = -600 picked.
  const src = [table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 2400, 0, 0, "g")];
  const targets = [
    table("c", "rect", 0, 5000, 0, "h"), table("d", "rect", 2400, 5000, 0, "h"), // the same row
    table("e", "rect", 0, 10000, 0, "i"), table("f", "rect", 2400, 10000, 0, "i"), table("e3", "rect", 4800, 10000, 0, "i"), // a row of three
    table("t1", "rect", 2400, 15000, 180, "j"), table("t2", "rect", 0, 15000, 180, "j"), // a row facing the other way
    table("l1", "rect", 0, 20000, 0, "k"), table("l2", "rect", 1800, 20600, 90, "k"), // an L
    table("solo", "rect", 0, 25000), // a table alone
  ];
  let d = docOf([...src, ...targets], [kant("k1", "a")]);
  d = pick(d, "k1", [sideAtY(runOf(d, "k1"), -600)!]);
  const k1 = d.placements.find((p) => p.id === "k1")!;
  assert(!!k1.blockSides?.length && onlyAtY(runOf(d, "k1"), -600), "the source: its block's front picked", k1.blockSides);
  /** A copy of k1 worn on `tableId`, as the studio's carries write one. */
  const onto = (tableId: string) => {
    const w = carryKantPick(d, KANT_LOOK, k1, worn(k1), tableId);
    const next = { ...d, placements: [...d.placements, { ...w, id: "copy", tableId }] } as Doc;
    return { w, run: runOf(next, "copy"), doc: next };
  };

  const same = onto("c");
  assert(same.run.sides?.length === 1 && onlyAtY(same.run, 4400), "onto the same row: its front, the same side", same.run.sides);
  assert(JSON.stringify(Object.keys(same.w.blockSidesTurns ?? {}).sort()) === JSON.stringify(["c", "d"]), "…its frame kept against the target's own tables, not the source's", same.w.blockSidesTurns);
  const longer = onto("e");
  assert(longer.run.sides?.length === 1 && onlyAtY(longer.run, 9400) && near(ctxOf(longer.doc).edgeRunMm!(longer.doc.placements.find((p) => p.id === "copy")!)!, 7200), "onto a row of three: its front, 7.2 m", longer.run.sides);
  const facing = onto("t1");
  assert(facing.run.sides?.length === 1 && onlyAtY(facing.run, 15600), "onto a row whose tables face the other way: the side its tables face as the source's do", facing.run.sides);

  const ell = onto("l1");
  assert(ell.w.blockSides === undefined && ell.w.blockSidesTurns === undefined, "onto an L: no pick carried (a row's sides name none of an L's)", ell.w.blockSides);
  assert(!!ell.run.block && ell.run.sides === undefined && sideCount(ell.run.table) === 6, "…its band runs every side of the L until they are picked there", ell.run.sides);
  const alone = onto("solo");
  assert(alone.w.blockSides === undefined && alone.w.blockSidesTurns === undefined && !alone.run.block && alone.run.sides === undefined, "onto a table alone: no pick (none to wake up in a block it joins later), every side");
  const inBlock = onto("b");
  assert(JSON.stringify(inBlock.w.blockSides) === JSON.stringify(k1.blockSides) && JSON.stringify(inBlock.w.blockSidesTurns) === JSON.stringify(k1.blockSidesTurns), "onto another table of its own block: the pick as it is");
  const plain = docOf([...src, ...targets], [kant("k1", "a", { edgeSides: [0] })]);
  const plainK = plain.placements[0];
  const perTable = carryKantPick(plain, KANT_LOOK, plainK, worn(plainK), "c");
  assert(JSON.stringify(perTable) === JSON.stringify(worn(plainK)), "a קאנט picked per table (edgeSides, no block pick): carried as before");

  // The source's pick taken in ANOTHER frame: an L whose turned first table went, leaving a row whose
  // pick is still read in the L's frame. The copy names the side the source RUNS, not its raw points.
  const l = [table("A", "rect", -600, 1200, 90, "g"), table("B", "rect", 1200, 0, 0, "g"), table("C", "rect", 3600, 0, 0, "g")];
  let ld = docOf([...l, table("c", "rect", 0, 5000, 0, "h"), table("d", "rect", 2400, 5000, 0, "h")], [kant("kA", "A"), kant("kB", "B"), kant("kC", "C")]);
  ld = pick(ld, "kA", [sideAtY(runOf(ld, "kA"), -600)!]);
  ld = without(ld, "A");
  const kB = ld.placements.find((p) => p.id === "kB")!;
  const wB = carryKantPick(ld, KANT_LOOK, kB, worn(kB), "c");
  const reFramed = runOf({ ...ld, placements: [...ld.placements, { ...wB, id: "copy", tableId: "c" }] } as Doc, "copy");
  assert(onlyAtY(runOf(ld, "kB"), -600) && reFramed.sides?.length === 1 && onlyAtY(reFramed, 4400), "a source picked in another frame: the copy runs the side the source runs", reFramed.sides);

  // Side for side, by the ORDER of the sides round the outline (kantSideMap): each side straight or an
  // arc and the way it runs in the block's frame, the target's list turned to meet the source's. Any
  // proportions answer (the review of PR #140: matched by where each side's middle falls in the box,
  // an L onto a longer-armed L, a round-ended row onto a longer one, a T onto another T ran EVERY
  // side, 4-9 times the metres); a mirrored L, an L in a turned frame, a U and a T, a Z and an S do not.
  const runFor = (tables: DesignTable[]) => runOf(docOf(tables, [kant("kx", tables[0].id)]), "kx");
  const mapOf = (x: KantRun, y: KantRun) => kantSideMap(x.table, y.table);
  /** One side onto one side, every side, none twice, and round the outline in the same order. */
  const sideForSide = (m: number[][] | null) => {
    if (!m || !m.every((to) => to.length === 1)) return false;
    const flat = m.map((to) => to[0]);
    const n = flat.length;
    return new Set(flat).size === n && flat.every((to, i) => flat[(i + 1) % n] === (to + 1) % n);
  };
  const k1Run = runOf(d, "k1");
  assert(sideForSide(mapOf(k1Run, longer.run)) && sideForSide(mapOf(k1Run, facing.run)) && sideForSide(mapOf(k1Run, same.run)), "a row of two onto its own row, a row of three, one facing the other way: side for side, in order", mapOf(k1Run, longer.run));
  const ellA = runFor([table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 1800, 600, 90, "g")]);
  const ellB = runFor([table("a", "long", 0, 0, 0, "g"), table("b", "rect", 2400, 600, 90, "g")]);
  const ellM = runFor([table("a", "rect", 0, 0, 0, "g"), table("b", "rect", -1800, 600, 90, "g")]);
  const ellTurned = runFor([table("b", "rect", 1800, 600, 90, "g"), table("a", "rect", 0, 0, 0, "g")]);
  const u = runFor([table("a", "long", 0, 0, 0, "g"), table("b", "rect", -1200, 1800, 90, "g"), table("c", "rect", 1200, 1800, 90, "g")]);
  const uDeep = runFor([table("a", "long", 0, 0, 0, "g"), table("b", "rect", -1200, 1800, 90, "g"), table("c", "rect", 1200, 1800, 90, "g"), table("b2", "rect", -1200, 4200, 90, "g"), table("c2", "rect", 1200, 4200, 90, "g")]);
  const tee = runFor([table("a", "long", 0, 0, 0, "g"), table("b", "rect", 0, 1800, 90, "g")]);
  const zed = runFor([table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 600, 1800, 90, "g"), table("c", "rect", 1800, 3600, 0, "g")]);
  const ess = runFor([table("a", "rect", 0, 0, 0, "g"), table("b", "rect", -600, 1800, 90, "g"), table("c", "rect", -1800, 3600, 0, "g")]);
  const square = runFor([table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 0, 1200, 0, "g")]);
  const longRow = runFor([table("a", "long", 0, 0, 0, "g"), table("b", "long", 3600, 0, 0, "g"), table("c", "long", 7200, 0, 0, "g")]);
  const turnedRow = runFor([table("a", "rect", 0, 0, 90, "g"), table("b", "rect", 0, 2400, 90, "g")]);
  assert(sideForSide(mapOf(ellA, ellB)) && sideForSide(mapOf(ellB, ellA)), "an L onto a longer-armed L, and back: side for side, in order", mapOf(ellA, ellB));
  assert(JSON.stringify(mapOf(square, longRow)) === "[[0],[1],[2],[3]]" && JSON.stringify(mapOf(turnedRow, longRow)) === "[[0],[1],[2],[3]]", "a square onto a long row, a row of tables turned a quarter onto one that is not: each side onto itself");
  assert(sideForSide(mapOf(u, uDeep)) && sideForSide(mapOf(uDeep, u)) && sideForSide(mapOf(zed, zed)), "a U onto a deeper U, and a Z onto itself: side for side", { u: mapOf(u, uDeep) });
  assert(mapOf(ellA, ellM) === null && mapOf(ellA, ellTurned) === null && mapOf(u, tee) === null && mapOf(tee, u) === null && mapOf(zed, ess) === null, "not an L onto one opening the other way, nor onto an L in a frame turned a quarter, nor a U onto a T, nor a Z onto an S", { m: mapOf(ellA, ellM), t: mapOf(ellA, ellTurned), ut: mapOf(u, tee), zs: mapOf(zed, ess) });

  // What each side is counts as well as the way it runs: a row with round ends is no plain row (its
  // ends are arcs), so a pick made on one stays off the other. And an outline wound the other way
  // round is read the same way round: each side of a box drawn backwards onto the box's own.
  // …but a round END answers a plain end (PR #140's re-check: refused, a pick made on the one ran
  // every side of the other), in a last pass of its own: front onto front, arc onto end.
  const plainRow = runFor([table("a", "long", 0, 0, 0, "g"), table("b", "long", 3600, 0, 0, "g")]);
  const roundRow = runFor([table("a", "long", 0, 0, 0, "g"), table("b", "long", 3600, 0, 0, "g"), table("e1", "round120", -1800, 0, 0, "g"), table("e2", "round120", 5400, 0, 0, "g")]);
  assert(sideCount(roundRow.table) === 4 && sideForSide(mapOf(roundRow, plainRow)) && sideForSide(mapOf(plainRow, roundRow)), "a row with round ends and a plain row: four sides each, side for side (an arc onto an end)", { there: mapOf(roundRow, plainRow), back: mapOf(plainRow, roundRow) });
  const box: KantTable = { widthMm: 2400, depthMm: 1200 };
  const backwards: KantTable = { outline: [...tableSides(box).points].reverse() };
  assert(JSON.stringify(kantSideMap(backwards, box)) === "[[2],[1],[0],[3]]", "a box's outline drawn the other way round onto the box: each side onto itself", kantSideMap(backwards, box));

  // The review's five, carried: a side picked on the source, copied onto the target.
  /** The side of a run nearest, all of it, to y = `y` in the room (a round end's union draws the
   *  straight sides a few mm in). */
  const sideNearY = (r: KantRun, y: number) => everySide(r).find((i) => kantSegments(r.table, [i]).every(([a, b]) => near(roomOf(r, a).y, y, 6) && near(roomOf(r, b).y, y, 6)));
  /** `tables` holds the source block (the קאנט on `from`) and the target; the source's side along
   *  y = `y` is picked, and a copy carried onto `onto`, whose front is along y = `ty`. Whether the copy
   *  runs that front alone, its metres, and the side map. */
  const carried = (tables: DesignTable[], from: string, y: number, onto: string, ty: number) => {
    let cd = docOf(tables, [kant("ks", from)]);
    cd = pick(cd, "ks", [sideNearY(runOf(cd, "ks"), y)!]);
    const ks = cd.placements.find((p) => p.id === "ks")!;
    const next = { ...cd, placements: [...cd.placements, { ...carryKantPick(cd, KANT_LOOK, ks, worn(ks), onto), id: "copy", tableId: onto }] } as Doc;
    const run = runOf(next, "copy");
    const front = sideNearY(run, ty);
    return { front: front !== undefined && JSON.stringify(run.sides) === JSON.stringify([front]), sides: run.sides, mm: ctxOf(next).edgeRunMm!(next.placements.find((p) => p.id === "copy")!)!, map: mapOf(runOf(cd, "ks"), run) };
  };
  const ell21 = [table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 2400, 0, 0, "g"), table("c", "rect", 3000, 1800, 90, "g")];
  const ell13 = [table("p", "rect", 0, 10000, 0, "h"), table("q1", "rect", 600, 11800, 90, "h"), table("q2", "rect", 600, 14200, 90, "h"), table("q3", "rect", 600, 16600, 90, "h")];
  const lc = carried([...ell21, ...ell13], "a", -600, "p", 9400);
  assert(lc.front && near(lc.mm, 2400) && sideForSide(lc.map), "an L of two and one onto an L of one and three: its front alone, 2.4 m (it ran every side, 21.6 m)", lc);
  // Round ends: a 120 round at each end of the row, just over its end (10 mm in: two tables meet
  // where they overlap). The outline narrows where each round meets the row, so it has eight sides.
  const ends = (rows: DesignTable[], half: number, y: number, g: string) => [...rows, table(`${g}e1`, "round120", -half - 590, y, 0, g), table(`${g}e2`, "round120", half + 590, y, 0, g)];
  const rounded = ends([table("a", "rect", 0, 0, 0, "g")], 1200, 0, "g");
  const rr = carried([...rounded, ...ends([table("m1", "rect", -1200, 5000, 0, "h"), table("m2", "rect", 1200, 5000, 0, "h")], 2400, 5000, "h")], "a", -600, "m1", 4400);
  assert(rr.front && near(rr.mm, 4800) && sideForSide(rr.map), "a row with round ends onto a longer one (two tables): its front alone, 4.8 m (it ran every side, 18.6 m)", rr);
  const r3 = carried([...rounded, ...ends([table("m1", "long", -1800, 5000, 0, "h"), table("m2", "long", 1800, 5000, 0, "h")], 3600, 5000, "h")], "a", -600, "m1", 4400);
  assert(r3.front && near(r3.mm, 7200) && sideForSide(r3.map), "…and onto round ends with two 360s: its front alone, 7.2 m (it ran every side, 23.4 m)", r3);
  // Half over the end, the round's arc and the row's sides make one outline of four.
  const stadium = (rows: DesignTable[], half: number, y: number, g: string) => [...rows, table(`${g}e1`, "round120", -half, y, 0, g), table(`${g}e2`, "round120", half, y, 0, g)];
  const st = carried([...stadium([table("a", "rect", 0, 0, 0, "g")], 1200, 0, "g"), ...stadium([table("m1", "long", -1800, 5000, 0, "h"), table("m2", "long", 1800, 5000, 0, "h")], 3600, 5000, "h")], "a", -600, "m1", 4400);
  assert(st.front && st.mm > 7000 && st.mm < 7200 && sideForSide(st.map), "a row whose round ends stand half over it, onto a longer one: its front alone (where the arcs leave it)", st);
  const teeC = [table("a", "long", 0, 0, 0, "g"), table("s", "rect", 0, 1800, 90, "g")];
  const teeOff = [table("t", "long", 0, 10000, 0, "h"), table("s2", "rect", 900, 11800, 90, "h")];
  const to = carried([...teeC, ...teeOff], "a", -600, "t", 9400);
  assert(to.front && near(to.mm, 3600) && sideForSide(to.map), "a T onto a T whose stem is off its middle: its top alone, 3.6 m (it ran every side, 14.4 m)", to);
  const teeLong = [table("t", "long", 0, 10000, 0, "h"), table("s2", "rect", 0, 11800, 90, "h"), table("s3", "rect", 0, 14200, 90, "h")];
  const tl = carried([...teeC, ...teeLong], "a", -600, "t", 9400);
  assert(tl.front && near(tl.mm, 3600) && sideForSide(tl.map), "…and onto a T with a longer stem: its top alone, 3.6 m (it ran every side, 19.2 m)", tl);

  // Round ends onto a plain row and back (PR #140's re-check, every one carried by master: the copy ran
  // every side, 2.5 to 6 times the metres). A round end answers a plain one as an END in a last pass:
  // one of the two an arc, the other straight, running the same way. And an end that reads straight,
  // arc, straight (a round just over the end, or kissing it: the table's end on either side of the
  // round) is one end there.
  /** Carry a pick from `from`'s block onto `onto`'s: the side `pickSide` names on the source, and
   *  whether the copy runs `wantSide` of the target alone. */
  const carriedBy = (tables: DesignTable[], from: string, pickSide: (r: KantRun) => number | undefined, onto: string, wantSide: (r: KantRun) => number | undefined) => {
    let cd = docOf(tables, [kant("ks", from)]);
    const chosen = pickSide(runOf(cd, "ks"));
    cd = pick(cd, "ks", [chosen!]);
    const ks = cd.placements.find((p) => p.id === "ks")!;
    const next = { ...cd, placements: [...cd.placements, { ...carryKantPick(cd, KANT_LOOK, ks, worn(ks), onto), id: "copy", tableId: onto }] } as Doc;
    const run = runOf(next, "copy");
    const want = wantSide(run);
    return { ok: chosen !== undefined && want !== undefined && JSON.stringify(run.sides) === JSON.stringify([want]), sides: run.sides, mm: ctxOf(next).edgeRunMm!(next.placements.find((p) => p.id === "copy")!)!, map: mapOf(runOf(cd, "ks"), run) };
  };
  /** The run's side furthest to the right: the one whose nearest point in the room is furthest right
   *  (a row's end, a round end's arc; never the front, which reaches the end too). */
  const rightEnd = (r: KantRun) => everySide(r).reduce((best, i) => (Math.min(...kantSegments(r.table, [i]).flat().map((q) => roomOf(r, q).x)) > Math.min(...kantSegments(r.table, [best]).flat().map((q) => roomOf(r, q).x)) ? i : best), 0);
  const front = (y: number) => (r: KantRun) => sideNearY(r, y);
  const plainTwo = (y: number, g: string) => [table(`${g}1`, "rect", -1200, y, 0, g), table(`${g}2`, "rect", 1200, y, 0, g)];
  /** A 240 with a 120 round at each end, its middle `over` mm past the end (0: half over it). */
  const roundEnded = (y: number, g: string, over: number, both = true) => [table(`${g}1`, "rect", 0, y, 0, g), table(`${g}r`, "round120", 1200 + over, y, 0, g), ...(both ? [table(`${g}l`, "round120", -1200 - over, y, 0, g)] : [])];
  const towards = [
    ["a stadium (rounds half over each end), its front onto a plain row of two: the row's front, 4.8 m", carriedBy([...roundEnded(0, "s", 0), ...plainTwo(5000, "p")], "s1", front(-600), "p1", front(4400)), 4800],
    ["one round end, its front onto a plain row: the row's front, 4.8 m", carriedBy([...roundEnded(0, "s", 0, false), ...plainTwo(5000, "p")], "s1", front(-600), "p1", front(4400)), 4800],
    ["rounds 10 mm into the ends, the front onto a plain row: the row's front, 4.8 m", carriedBy([...roundEnded(0, "s", 590), ...plainTwo(5000, "p")], "s1", front(-600), "p1", front(4400)), 4800],
    ["rounds that only kiss the ends, the front onto a plain row: the row's front, 4.8 m", carriedBy([...roundEnded(0, "s", 600), ...plainTwo(5000, "p")], "s1", front(-600), "p1", front(4400)), 4800],
    ["a stadium's right arc onto a plain row: the row's right end, 1.2 m", carriedBy([...roundEnded(0, "s", 0), ...plainTwo(5000, "p")], "s1", rightEnd, "p1", rightEnd), 1200],
  ] as const;
  /** Side for side where both have four; where one end reads straight, arc, straight, every side
   *  answered (those three onto the one end, or the one end onto those three). */
  const mapped = (c: { map: number[][] | null }, what: string) => (/10 mm|kiss/.test(what) ? !!c.map && c.map.every((x) => x.length > 0) : sideForSide(c.map));
  for (const [what, c, mm] of towards) assert(c.ok && near(c.mm, mm, 5) && mapped(c, what), what, c);
  // The other way: the target's front is its 240's (2.28 m where a stadium's arcs leave it), its
  // right end the arc (about 2 m: half a 120 round and where it joins the row).
  const fromPlain = [
    ["a plain row of two, its front onto a stadium: the stadium's front alone", carriedBy([...plainTwo(0, "p"), ...roundEnded(5000, "s", 0)], "p1", front(-600), "s1", front(4400)), 2200, 2400],
    ["a plain row's right end onto a stadium: its right arc", carriedBy([...plainTwo(0, "p"), ...roundEnded(5000, "s", 0)], "p1", rightEnd, "s1", rightEnd), 1850, 2050],
    ["a plain row's front onto one whose rounds kiss its ends: the front alone", carriedBy([...plainTwo(0, "p"), ...roundEnded(5000, "s", 600)], "p1", front(-600), "s1", front(4400)), 2390, 2410],
    ["…and onto one whose rounds are 10 mm into its ends: the front alone", carriedBy([...plainTwo(0, "p"), ...roundEnded(5000, "s", 590)], "p1", front(-600), "s1", front(4400)), 2390, 2410],
  ] as const;
  for (const [what, c, lo, hi] of fromPlain) assert(c.ok && c.mm >= lo && c.mm <= hi && mapped(c, what), what, c);
  // A round in a CORNER (PR #140's second re-check: master carried all three by where the sides lay,
  // and the copy ran every side, 3.5 to 4 times the metres). In the last pass an arc between two
  // straights that turn a quarter is part of that corner, so the plain shape answers the rounded one
  // side for side, but for the arc, which answers nothing.
  const ellOf = (y: number, g: string) => [table(`${g}a`, "rect", 0, y, 0, g), table(`${g}b`, "rect", 2400, y, 0, g), table(`${g}c`, "rect", 3000, y + 1800, 90, g)];
  const ellIn = (y: number, g: string) => [...ellOf(y, g), table(`${g}o`, "round120", 2400, y + 600, 0, g)];
  const rowOf = (y: number, g: string) => [table(`${g}a`, "rect", 0, y, 0, g), table(`${g}b`, "rect", 2400, y, 0, g)];
  const rowOut = (y: number, g: string) => [...rowOf(y, g), table(`${g}o`, "round120", 3300, y - 300, 0, g)];
  const teeOf = (y: number, g: string) => [table(`${g}a`, "long", 0, y, 0, g), table(`${g}s`, "rect", 0, y + 1800, 90, g)];
  const teeIn = (y: number, g: string) => [...teeOf(y, g), table(`${g}o`, "round120", 600, y + 600, 0, g)];
  /** One side onto at most one, none twice, and only a corner's round onto none. */
  const butTheRound = (m: number[][] | null) => !!m && m.every((to) => to.length <= 1) && m.filter((to) => !to.length).length <= 1 && new Set(m.flat()).size === m.flat().length;
  const corners = [
    ["an L's top onto an L with a round in its inner corner: its top alone, 4.8 m (every side, 16.5 m)", carriedBy([...ellOf(0, "l"), ...ellIn(10000, "m")], "la", front(-600), "ma", front(9400)), 4800],
    ["…and back, the rounded L's top onto a plain L: its top, 4.8 m", carriedBy([...ellIn(0, "l"), ...ellOf(10000, "m")], "la", front(-600), "ma", front(9400)), 4800],
    ["a row's front onto one with a round over its far outer corner: its front alone, to the round, 3.98 m (every side, 12.6 m)", carriedBy([...rowOf(0, "r"), ...rowOut(10000, "s")], "ra", front(-600), "sa", front(9400)), 3980],
    ["…and back, that front onto a plain row: its front, 4.8 m", carriedBy([...rowOut(0, "r"), ...rowOf(10000, "s")], "ra", front(-600), "sa", front(9400)), 4800],
    ["a T's top onto a T with a round in one inner corner: its top alone, 3.6 m (every side, 14.1 m)", carriedBy([...teeOf(0, "t"), ...teeIn(10000, "u")], "ta", front(-600), "ua", front(9400)), 3600],
    ["…and back, the rounded T's top onto a plain T: its top, 3.6 m", carriedBy([...teeIn(0, "t"), ...teeOf(10000, "u")], "ta", front(-600), "ua", front(9400)), 3600],
  ] as const;
  for (const [what, c, mm] of corners) assert(c.ok && near(c.mm, mm, 10) && butTheRound(c.map), what, c);
  // A Z (a 30 cm step) with a round over each of its two steps reads as a row: its front carries onto a
  // plain row's front, as master carried it. The straight, arc, straight read as one is not held to a
  // step's 10 cm (held, the copy ran every side, 12 m).
  const zRounds = [table("za", "rect", 0, 0, 0, "z"), table("zb", "rect", 2400, 300, 0, "z"), table("zo1", "round120", 1200, -450, 0, "z"), table("zo2", "round120", 1200, 750, 0, "z")];
  const zc = carriedBy([...zRounds, ...rowOf(10000, "s")], "za", front(-600), "sa", front(9400));
  assert(zc.ok && near(zc.mm, 4800, 5), "a Z with a round over each step, A's front onto a plain row: the row's front, 4.8 m", zc);
  {
    // A pick on the corner's round ALONE answers nothing there: the copy is the table's own, loose.
    let cd = docOf([...ellIn(0, "l"), ...ellOf(10000, "m")], [kant("ks", "la")]);
    const r = runOf(cd, "ks");
    const arc = everySide(r).reduce((best, i) => (kantSegments(r.table, [i]).length > kantSegments(r.table, [best]).length ? i : best), 0);
    cd = pick(cd, "ks", [arc]);
    const ks = cd.placements.find((p) => p.id === "ks")!;
    const copy = carryKantPick(cd, KANT_LOOK, ks, worn(ks), "ma");
    assert(kantSegments(r.table, [arc]).length > 3 && copy.blockSides === undefined, "a pick on the round in an L's inner corner alone, onto a plain L: the copy goes loose", { arc, copy: copy.blockSides });
  }
  // …and still not what the re-check confirmed apart: a row with B turned +9° onto one turned −9° (their
  // wedges open opposite ways), an L onto a T whose stem stands 15 cm in from the end (eight sides).
  const rowTurned = (deg: number) => runFor([table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 2400, 0, deg, "g")]);
  const ellFlush = runFor([table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 600, 1800, 90, "g")]);
  const tee15 = runFor([table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 450, 1800, 90, "g")]);
  assert(mapOf(rowTurned(9), rowTurned(-9)) === null && mapOf(rowTurned(-9), rowTurned(9)) === null, "a row turned +9° and one turned −9°: not side for side", mapOf(rowTurned(9), rowTurned(-9)));
  assert(mapOf(ellFlush, tee15) === null && mapOf(tee15, ellFlush) === null, "an L and a T whose stem is 15 cm in from the end: not side for side", { lt: mapOf(ellFlush, tee15) });

  // A row with one table turned a degree or two (PR #138's outline: the two fronts are sides of their
  // own, with a step of a few centimetres between them, 8 or 9 sides where a straight row has 4). Two
  // straight sides under 3 degrees apart, with at most a 10 cm step between them, are ONE side to the
  // map: the straight row's front answers both fronts and the step, its far end the far end. Outlines
  // as #138 draws them, 1 and 2.5 degrees.
  const tilted: KantTable[] = [
    { outline: [{ x: -5.1, y: -600 }, { x: 5.1, y: -599.8 }, { x: 5.5, y: -620.9 }, { x: 2405.1, y: -579 }, { x: 2384.2, y: 620.9 }, { x: -5.1, y: 579.1 }, { x: -5.1, y: 600 }, { x: -2405.1, y: 600 }, { x: -2405.1, y: -600 }], sideOf: [7, 0, 1, 2, 3, 4, 5, 6, 7] },
    { outline: [{ x: -12.5, y: -600 }, { x: 12.5, y: -598.9 }, { x: 14.8, y: -651.8 }, { x: 2412.5, y: -547.1 }, { x: 2360.2, y: 651.8 }, { x: -12.5, y: 548.2 }, { x: -12.5, y: 600 }, { x: -2412.5, y: 600 }, { x: -2412.5, y: -600 }], sideOf: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
  ];
  // …and 3°, the last turn #138 closes into a step (3.05° keeps its slit): a 6 cm step, the two fronts
  // 3° apart (PR #140's re-check: NEAR_DEG was a strict 3, and the copy ran every side, 12.1 m).
  const at3 = [{ x: -14.9, y: -600 }, { x: 14.8, y: -598.4 }, { x: 18.2, y: -662 }, { x: 2414.9, y: -536.4 }, { x: 2352.1, y: 662 }, { x: -14.9, y: 537.9 }, { x: -14.9, y: 600 }, { x: -2414.9, y: 600 }, { x: -2414.9, y: -600 }];
  tilted.push({ outline: at3, sideOf: kantSideRuns(at3) });
  const straight = runFor([table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 2400, 0, 0, "g")]).table;
  /** The sides of `t` whose every segment lies within 80 mm of y = `y`. */
  const along = (t: KantTable, sides: readonly number[], y: number) => kantSegments(t, sides).every(([a, b]) => Math.abs(a.y - y) < 80 && Math.abs(b.y - y) < 80);
  for (const t of tilted) {
    const there = kantSideMap(straight, t);
    const back = kantSideMap(t, straight);
    const front = sideAtYOf(straight, -600);
    assert(!!there && there.every((x) => x.length > 0) && along(t, there[front], -600) && there[front].length >= 2 && !!back && back.every((x) => x.length === 1), "a straight row onto one with a table turned slightly: its front answers both fronts and the step between them, every side mapped", { n: sideCount(t), there, back });
  }
  // …and a row of two 120×60s, the second turned 4° or 5° (EVE-202): #138 closes a 60-deep table's slit
  // into a step of 4 to 6 cm up to about 5.7°, so its fronts and its backs run that far apart. A front
  // carried from a plain row of 120×60s lands on its front, and back: at NEAR_DEG its back stayed three
  // sides (its back, the step, the other's back), no turn met, and the copy ran every side (6.1 m).
  const narrowRow = (y: number, g: string, deg: number) => [table(`${g}a`, "rect60", 0, y, 0, g), table(`${g}b`, "rect60", 1200, y, deg, g)];
  /** Carry the front of `from`'s block (its side along y = `fy`) onto `onto`'s: the copy's metres, and
   *  whether every piece it runs lies within 70 mm of y = `ty` (a front with a step is several sides). */
  const frontCarried = (tables: DesignTable[], from: string, fy: number, onto: string, ty: number) => {
    let cd = docOf(tables, [kant("ks", from)]);
    cd = pick(cd, "ks", [sideNearY(runOf(cd, "ks"), fy)!]);
    const ks = cd.placements.find((p) => p.id === "ks")!;
    const next = { ...cd, placements: [...cd.placements, { ...carryKantPick(cd, KANT_LOOK, ks, worn(ks), onto), id: "copy", tableId: onto }] } as Doc;
    const run = runOf(next, "copy");
    const onFront = kantSegments(run.table, run.sides ?? []).every(([a, b]) => Math.abs(roomOf(run, a).y - ty) < 70 && Math.abs(roomOf(run, b).y - ty) < 70);
    return { onFront: onFront && !!run.sides?.length, sides: run.sides, mm: Math.round(ctxOf(next).edgeRunMm!(next.placements.find((p) => p.id === "copy")!)!) };
  };
  for (const deg of [4, 5, -4, -5, 5.5]) {
    const onto = frontCarried([...narrowRow(0, "p", 0), ...narrowRow(10000, "n", deg)], "pa", -300, "na", 9700);
    const back = frontCarried([...narrowRow(0, "n", deg), ...narrowRow(10000, "p", 0)], "na", -300, "pa", 9700);
    assert(onto.onFront && back.onFront && onto.mm >= 2400 && onto.mm <= 2500 && near(back.mm, 2400, 1), `a row of 120×60s, one turned ${deg}° (its slit closed into a step): a front carried from a plain row lands on its front, and back (${onto.mm}, ${back.mm} mm)`, { onto, back });
  }
  // …and where the closed slit's mouth and step come out as ONE side, two short pieces a quarter apart
  // (kantSideRuns reads them as a curve): a 180×60 turned −3.1°. A curve that short is a step too.
  const longNarrow = (y: number, g: string, deg: number) => [table(`${g}a`, "rect180x60", 0, y, 0, g), table(`${g}b`, "rect180x60", 1800, y, deg, g)];
  const curvedStep = frontCarried([...longNarrow(0, "p", 0), ...longNarrow(10000, "n", -3.1)], "pa", -300, "na", 9700);
  assert(curvedStep.onFront && curvedStep.mm >= 3600 && curvedStep.mm <= 3700, `a row of 180×60s, one turned −3.1° (its mouth and step one side): a front carried from a plain row lands on its front (${curvedStep.mm} mm)`, curvedStep);
  // The studio's whole-design carry (carriedDressing) goes the same way.
  const units = unitsOf(d);
  const unit = (key: string) => units.find((x) => x.key === key)!;
  const carriedTo = (key: string) => [...carriedDressing(d, unit("g:g"), unit(key)).values()].flatMap((x) => x.items).filter((it) => it.variantId === "kant");
  const toRow = carriedTo("g:h");
  const toEll = carriedTo("g:k");
  assert(toRow.length === 1 && JSON.stringify(toRow[0].blockSides) === JSON.stringify(same.w.blockSides), "a whole design onto the same row: the pick, re-named there", toRow.map((x) => x.blockSides));
  assert(toEll.length === 1 && toEll[0].blockSides === undefined && toEll[0].blockSidesTurns === undefined, "a whole design onto an L: no pick", toEll.map((x) => x.blockSides));

  // The reducer has no footprints to compare outlines by: it spreads no pick, and copies one only
  // within its own block.
  const spread = apply(d, { type: "applyToTables", tableIds: ["c", "l1", "solo"], placement: worn(k1) }) as Doc;
  const spreadOn = spread.placements.filter((p) => p.variantId === "kant" && p.id !== "k1");
  assert(spreadOn.length === 3 && spreadOn.every((p) => p.blockSides === undefined && p.blockSidesTurns === undefined), "applyToTables never spreads a block pick", spreadOn.map((p) => p.blockSides));
  const copied = apply(d, { type: "copyDressing", fromTableId: "a", toTableIds: ["b", "c", "l1"], mode: "add" }) as Doc;
  const on = (tableId: string) => copied.placements.find((p) => p.variantId === "kant" && p.tableId === tableId);
  assert(JSON.stringify(on("b")?.blockSides) === JSON.stringify(k1.blockSides) && on("c")?.blockSides === undefined && on("l1")?.blockSides === undefined && on("c")?.blockSidesTurns === undefined, "copyDressing: the pick onto its own block's table, none onto another block", { b: on("b")?.blockSides, c: on("c")?.blockSides, l1: on("l1")?.blockSides });
}

// ── a block pushed together a little out of true (EVE-188) ─────────────────────────────────────
// B turned a degree or two, a centimetre out of line, or a centimetre deeper than A. Before: 7–12 mm
// out of line, a size apart or a turn under ~1° made no outline (a band per table, the seams billed:
// 14.4 m), and a 2° turn made a V-notch 58 cm deep that the band ran into (13.22 m, its strips over
// the other table's top).
console.log("- a block pushed together a little out of true (EVE-188) -");
{
  /** Two 240×120s end to end, B turned `deg` about its own middle and `dy` out of line. */
  const nearPair = (deg: number, dy = 0, b = "rect") => [table("a", "rect", 0, 0, 0, "g"), table("b", b, 2400, dy, deg, "g")];
  const band = (tables: DesignTable[]) => {
    const doc = docOf(tables, [kant("k1", "a"), kant("k2", "b")]);
    const strips = drawn(doc).filter((sp) => sp.p.variantId === "kant");
    const over = strips.flatMap(stripsInRoom).filter((ring) => tables.some((t) => onTop(t, mid(ring))));
    return { doc, run: runOf(doc, "k1"), m: metres(doc), bands: strips.length, over: over.length };
  };
  for (const [what, tables, lo, hi] of [
    ["turned 2°", nearPair(2), 12.0, 12.12],
    ["turned −2°", nearPair(-2), 12.0, 12.12],
    ["turned 3°", nearPair(3), 12.0, 12.15],
    ["turned 1°", nearPair(1), 12.0, 12.08],
    ["turned 0.5°", nearPair(0.5), 12.0, 12.05],
    // The outline itself, to the centimetre the quote bills: 12 m and the two steps (and B's deeper end).
    ["7 mm out of line", nearPair(0, 7), 12.005, 12.015],
    ["9 mm out of line", nearPair(0, 9), 12.015, 12.025],
    ["12 mm out of line", nearPair(0, 12), 12.015, 12.025],
    ["121.5 deep beside a 120", nearPair(0, 0, "rect1215"), 12.025, 12.035],
    ["122 deep beside a 120", nearPair(0, 0, "rect1220"), 12.035, 12.045],
  ] as const) {
    const r = band([...tables]);
    assert(!!r.run.block && r.bands === 1, `B ${what}: one band round the pair`, { block: !!r.run.block, bands: r.bands });
    assert(r.m > lo && r.m < hi, `…billed about one outline, ${lo}–${hi} m`, r.m);
    assert(r.over === 0, "…and none of it over a table top", r.over);
  }
  // The room builds the 2° pair's band round the closed outline too, and the crew's card carries it once.
  {
    const { doc } = band(nearPair(2));
    const out = new SceneCollector();
    const chipsOf = (id: string) => doc.placements.filter((p) => p.tableId === id);
    for (const t of doc.tables) dressingOf(doc, t, chipsOf, 750, true, out);
    const bodies = out.nodes().filter((n): n is BodyNode => n.kind === "body" && n.id.startsWith("k"));
    const at = bodies[0]?.instances[0]?.at;
    const roomStrips = (bodies[0]?.parts ?? []).flatMap((part) => ("outline" in part && part.outline && "outline" in part.outline ? [part.outline.outline as Point[]] : [])).map((ring) => ring.map((q) => ({ x: (at?.x ?? 0) + q.x, y: (at?.y ?? 0) + q.y })));
    assert(bodies.length === 1 && roomStrips.length > 0 && roomStrips.every((ring) => !doc.tables.some((t) => onTop(t, mid(ring)))), "the room builds the 2° pair's one band, none of it over a table top", bodies.length);
    const kit = tableKits(doc, undefined, ctxOf(doc).absorbed).find((k) => k.units.some((u) => u.tableIds.includes("a")));
    assert(kit?.items.find((i) => i.variantId === "kant")?.quantity === 1, "…and the crew's card carries it once", kit?.items);
  }
  // Where the repair stops. A deliberate angle keeps its wedge: B turned 10° leaves 10 cm at the mouth,
  // a gap a band runs into, as before. And tables pulled 7 mm APART are two tables, a band each.
  const ten = band(nearPair(10));
  assert(!!ten.run.block && ten.m > 13, "turned 10°: one band, into the wedge and out, as before", ten.m);
  const apart = band([table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 2407, 0, 0, "g")]);
  assert(!apart.run.block && near(apart.m, 14.4, 0.001), "pulled 7 mm apart: each its own band, 7.2 m each", apart.m);
}

// ── deleting the band (EVE-191): every קאנט of it at once, ONE undo step ───────────────────────
// The plan draws one band, so a Delete of it takes every קאנט of the band (studio-screen's
// deleteSelection: its picked placements, then `kantBandDelete`'s others, in ONE batch). Deleting only
// the picked one handed the band to the next קאנט, which drew it on until every one was deleted.
console.log("- deleting a block's band -");
{
  const row3 = [table("a", "rect", 0, 0, 0, "g"), table("b", "rect", 2400, 0, 0, "g"), table("c", "rect", 4800, 0, 0, "g"), table("d", "rect", 0, 4000)];
  const doc = docOf(row3, [kant("k1", "a"), kant("k2", "b"), kant("k3", "c"), kant("k4", "d")]);
  const bandsOn = (d: Doc) => drawn(d).filter((sp) => sp.p.variantId === "kant" && sp.tableId !== "d").length;
  assert(bandsOn(doc) === 1 && near(metres(doc), 16.8 + 7.2, 0.001), "a row of three with a קאנט each: one band round it (16.8 m), and the lone table's own", { bands: bandsOn(doc), m: metres(doc) });
  /** The screen's delete, through the screen's history: the picked ids, then the band's others. */
  const deleteBand = (from: Doc, picked: string[], keep?: (q: Placement) => boolean) => {
    let h: History = initHistory(from);
    const edits = sketchEdits({ update: (next) => (h = next(h)), gesture: { current: false }, tidy: noTidy });
    const ids = kantBandDelete(from, KANT_LOOK, picked, keep);
    edits.batch(ids.map((id) => ({ type: "removePlacement" as const, id })));
    return { ids, edits, get h() { return h; } };
  };
  const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

  // Delete on the band (its carrier, k1): every קאנט of it goes, the lone table's stays.
  const del = deleteBand(doc, ["k1"]);
  assert(same(del.ids, ["k1", "k2", "k3"]), "Delete on the band takes all three of its קאנטים", del.ids);
  const after = del.h.present as Doc;
  assert(bandsOn(after) === 0 && !after.placements.some((p) => ["k1", "k2", "k3"].includes(p.id)), "…and no band is left on the block (none handed to the next table)", after.placements.map((p) => p.id));
  assert(after.placements.some((p) => p.id === "k4") && near(metres(after), 7.2, 0.001), "…the lone table keeps its own, 7.2 m", metres(after));
  assert(del.h.past.length === 1, "…as ONE step on the undo stack", del.h.past.length);
  // One Ctrl+Z: the whole band, exactly as it was.
  del.edits.undo();
  assert(del.h.present === doc, "one undo puts the whole band back, the document as it was");
  assert(bandsOn(del.h.present as Doc) === 1 && near(metres(del.h.present as Doc), 16.8 + 7.2, 0.001), "…one band round the row again, 16.8 m");
  assert(del.h.past.length === 0 && del.h.future.length === 1, "…and one redo takes it again", { past: del.h.past.length, future: del.h.future.length });
  del.edits.redo();
  assert(bandsOn(del.h.present as Doc) === 0, "…which it does");

  // An absorbed one picked (from its table's list) is the band too; two of it picked, nothing twice.
  assert(same(deleteBand(doc, ["k3"]).ids, ["k1", "k2", "k3"]), "Delete on an absorbed קאנט of the band takes the whole band");
  const twice = kantBandDelete(doc, KANT_LOOK, ["k2", "k1"]);
  assert(twice.length === 3 && same(twice, ["k1", "k2", "k3"]), "two of the band picked: each once", twice);
  // Left standing: a locked one, and one on a table the same delete removes (it goes with the table).
  const locked = { ...doc, placements: doc.placements.map((p) => (p.id === "k3" ? { ...p, locked: true } : p)) };
  assert(same(kantBandDelete(locked, KANT_LOOK, ["k1"], (q) => !!q.locked), ["k1", "k2"]), "a locked קאנט of the band stays", kantBandDelete(locked, KANT_LOOK, ["k1"], (q) => !!q.locked));
  assert(same(kantBandDelete(doc, KANT_LOOK, ["k1"], (q) => q.tableId === "c"), ["k1", "k2"]), "one on a table the delete removes is left to go with its table");
  // Not a band: the lone table's קאנט, and two rows on one block (each runs its own table).
  assert(same(kantBandDelete(doc, KANT_LOOK, ["k4"]), ["k4"]), "a table alone: its own קאנט only");
  const rows2 = docOf(row3.slice(0, 2), [kant("k1", "a"), kant("k2", "b", { variantId: "kant-gold" })]);
  assert(same(kantBandDelete(rows2, KANT_LOOK, ["k1"]), ["k1"]), "two rows on one block are no band: the white one alone");
  assert(same(kantBandDelete(doc, KANT_LOOK, ["k1", "nope"]), ["k1", "nope", "k2", "k3"]), "anything else picked passes through as it is");

  // One table's קאנט alone (its panel's "הסרת הקאנט מהשולחן הזה בלבד": removePlacement by id): the
  // rest of the band stays, drawn by the next, and one undo puts it back.
  let h: History = initHistory(doc);
  const edits = sketchEdits({ update: (next) => (h = next(h)), gesture: { current: false }, tidy: noTidy });
  edits.act({ type: "removePlacement", id: "k1" });
  const one = h.present as Doc;
  assert(bandsOn(one) === 1 && kantRuns(one, KANT_LOOK).get("k2")?.shown === true, "one table's קאנט alone: the band stays, k2 draws it now");
  edits.undo();
  assert(h.present === doc, "…and one undo puts it back");
}

// ── a table alone: exactly as before ────────────────────────────────────────────────────────────
console.log("- a table alone -");
{
  const t = table("a", "rect", 500, 300, 30);
  const doc = docOf([t], [kant("k1", "a", { edgeSides: [0, 2] })]);
  const run = kantRunIn(doc, doc.placements[0])!;
  const was = loneKantRun(t, doc.placements[0], KANT_LOOK);
  assert(!run.block && run.shown && JSON.stringify(run) === JSON.stringify(was), "its own sides, its own frame");
  assert(near(ctxOf(doc).edgeRunMm!(doc.placements[0])!, kantRunMm(kantTableOfTable(t), [0, 2])), "billed as before: its chosen sides, 4.8 m");
  const sp = drawn(doc).find((s) => s.p.id === "k1")!;
  assert(sp.at.x === 500 && sp.at.y === 300 && sp.rotation === 30 && sp.box.widthMm === 2400, "drawn at its table, turned with it");
  assert(kantRuns(doc, KANT_LOOK) === kantRuns(doc, KANT_LOOK), "the document's runs are worked out once");
}

if (failed) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nblock kant self-check passed");
