// npm run check:block-kant — a קאנט on a block runs round the block's outline (EVE-160,
// ./block-kant.ts): one band drawn and billed for the whole block, no band down the seams, its sides
// picked on the outline and kept through a reload and a table added; a table alone exactly as before.
import type { DesignTable, Placement, Point } from "./types";
import { emptyDocument } from "./types";
import type { Product } from "@/lib/catalog/types";
import { primeCatalog } from "@/lib/catalog/storage";
import { KANT_LOOK, dressBlockOf, dressingSpots, kantRunIn, kantTableOfTable } from "@/components/footprint-shape";
import { kantRunMm, kantSidePoints, sideCount, tableSides, toggleKantSide } from "@/lib/catalog/kant";
import { apply } from "./actions";
import { measureTotals } from "./measure";
import { measureContext } from "@/lib/outputs/lookup";
import { tableKits } from "@/lib/outputs/table-kits";
import { SceneCollector } from "@/lib/scene/collect";
import { dressingOf } from "@/lib/scene/tables";
import type { BodyNode } from "@/lib/scene/types";
import { kantRuns, loneKantRun } from "./block-kant";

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
  { ...base, id: "long", name: "שולחן 360×120", category: "tables", dimensions: { widthMm: 3600, depthMm: 1200, heightMm: 750 } },
  { ...base, id: "round", name: "עגול 180", category: "tables", dimensions: { widthMm: 1800, depthMm: 1800, diameterMm: 1800, heightMm: 750 } },
  { id: "kant", name: "קאנט לבן", category: "table-edges", layer: "table", priceUnit: "m", unitPrice: 50, dimensions: { widthMm: 1000, depthMm: 50, heightMm: 150 }, categoryFields: {}, styleTags: [], variants: [] },
  { id: "kant-gold", name: "קאנט זהב", category: "table-edges", layer: "table", priceUnit: "m", unitPrice: 60, dimensions: { widthMm: 1000, depthMm: 50, heightMm: 150 }, categoryFields: {}, styleTags: [], variants: [] },
];
primeCatalog(products);

const table = (id: string, variantId: string, x: number, y: number, rotation = 0, groupId?: string): DesignTable => ({
  id,
  type: variantId === "round" ? "round" : "rect",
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
  const d = t.variantId === "round" ? 1800 : 1200;
  if (t.variantId === "round") return Math.hypot(p.x - t.position.x, p.y - t.position.y) < 900 - 1;
  const r = (-(t.rotation ?? 0) * Math.PI) / 180;
  const x = (p.x - t.position.x) * Math.cos(r) - (p.y - t.position.y) * Math.sin(r);
  const y = (p.x - t.position.x) * Math.sin(r) + (p.y - t.position.y) * Math.cos(r);
  return Math.abs(x) < w / 2 - 1 && Math.abs(y) < d / 2 - 1;
};
const ctxOf = (doc: Doc) => measureContext(undefined, doc);
const metres = (doc: Doc) => measureTotals(doc, ctxOf(doc)).get("kant") ?? 0;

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
  doc = apply(doc, { type: "setKantBlockSides", ids: [...run.block!.group], points: kantSidePoints(run.table, next!, run.block!.widthMm, run.block!.depthMm) }) as Doc;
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
  const all = apply(reloaded, { type: "setKantBlockSides", ids: ["k1", "k2"], points: null }) as Doc;
  assert(all.placements.every((p) => p.blockSides === undefined && p.edgeSides === undefined), "every side again leaves no list behind");
  // A hand-made action: points held to the box, junk dropped.
  const junk = apply(reloaded, { type: "setKantBlockSides", ids: ["k1"], points: [{ x: 9, y: -9 }, { x: NaN, y: 0 } as Point] }) as Doc;
  assert(JSON.stringify(junk.placements[0].blockSides) === JSON.stringify([{ x: 1, y: -1 }]), "a stored point is held to the box, and a broken one dropped", junk.placements[0].blockSides);
  // Pulled apart: each runs its own table again.
  const apart = { ...reloaded, tables: [pair[0], { ...pair[1], position: { x: 5000, y: 0 } }] };
  const lone = kantRunIn(apart, apart.placements[0])!;
  assert(!lone.block && lone.shown && near(metres(apart), 14.4, 0.001), "pulled apart: each its own table again, 7.2 m each", { block: !!lone.block, m: metres(apart) });
  // A table picked on alone forgets a block's pick.
  const own = apply(reloaded, { type: "setPlacementEdgeSides", id: "k1", sides: [0] }) as Doc;
  assert(own.placements[0].blockSides === undefined && JSON.stringify(own.placements[0].edgeSides) === "[0]", "a side picked on a lone table drops the block's pick");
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
  const kiss = [table("r1", "round", 0, 0, 0, "g"), table("r2", "round", 1800, 0, 0, "g")];
  const kd = docOf(kiss, [kant("k1", "r1"), kant("k2", "r2")]);
  assert(!kantRunIn(kd, kd.placements[0])!.block && drawn(kd).filter((sp) => sp.p.variantId === "kant").length === 2, "two rounds that only kiss make no outline: each its own band");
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
