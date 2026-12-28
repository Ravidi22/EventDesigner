// npm run check:dressing — the self-check of ./dressing.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { DesignTable, Placement, Point } from "./types";
import type { Product } from "@/lib/catalog/types";
import { primeCatalog } from "@/lib/catalog/storage";
import { canvasSpots, dressBlockOf, dressingSpots, forgetSpreads, holdSpreads, releaseSpreads, spotsHeldWhileLive, spreadEpoch } from "@/components/footprint-shape";
import { apply } from "./actions";
import { arrange, autoLayout, clampToTable, dressingLayout, fromTableFrame, toTableFrame, type ChipBox, type TableBox } from "./dressing";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const close = (a: Point, b: Point) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
const long: TableBox = { widthMm: 2400, depthMm: 1000, round: false };
const round: TableBox = { widthMm: 1800, depthMm: 1800, round: true };
const centre: ChipBox = { id: "c", widthMm: 400, depthMm: 400 };
const candle = (id: string): ChipBox => ({ id, widthMm: 250, depthMm: 250 });

// One item: dead centre, whatever the table.
assert(close(autoLayout(round, [centre]).get("c")!, { x: 0, y: 0 }), "a lone item is centred");

// A long table: candle · centrepiece · candle, symmetric along the long side.
const run = autoLayout(long, [candle("a"), centre, candle("b")]);
assert(close(run.get("c")!, { x: 0, y: 0 }), "the biggest goes in the middle of a run");
assert(Math.abs(run.get("a")!.x + run.get("b")!.x) < 1 && run.get("a")!.y === 0, "the run is symmetric along the long side");

// A round table: the biggest in the middle, the rest ringed round it, all on the table.
const ring = autoLayout(round, [candle("a"), candle("b"), candle("d"), centre]);
assert(close(ring.get("c")!, { x: 0, y: 0 }), "the biggest centres a round table");
for (const id of ["a", "b", "d"]) assert(Math.hypot(ring.get(id)!.x, ring.get(id)!.y) < 900, `${id} stands on the table`);

// Arranging a subset leaves the rest alone.
const moved = arrange("center", long, [candle("a"), centre, candle("b")], run, ["a"]);
assert(close(moved.get("a")!, { x: 0, y: 0 }) && close(moved.get("b")!, run.get("b")!), "center moves only the subset");

// A row keeps the order the items already stood in.
const shuffled = new Map<string, Point>([["a", { x: 500, y: 100 }], ["b", { x: -300, y: -50 }], ["c", { x: 0, y: 0 }]]);
const row = arrange("row", long, [candle("a"), candle("b"), centre], shuffled);
assert(row.get("b")!.x < row.get("c")!.x && row.get("c")!.x < row.get("a")!.x && row.get("a")!.y === 0, "a row keeps their order along the axis");

// Clamped inside: a rectangle by its box, a round by its circle.
assert(close(clampToTable(long, candle("a"), { x: 5000, y: -5000 }), { x: 1200 - 125 - 40, y: -(500 - 125 - 40) }), "clamped into a rectangle");
const r = clampToTable(round, candle("a"), { x: 5000, y: 0 });
assert(r.y === 0 && r.x < 900 && r.x > 600, "clamped into a round");

// The frame round-trips through a turn and a mirror.
const t = { position: { x: 1000, y: 2000 }, rotation: 30, mirrored: true };
const p = { x: 300, y: -120 };
assert(close(toTableFrame(t, fromTableFrame(t, p)), p), "table frame round-trips");
assert(close(fromTableFrame({ position: { x: 0, y: 0 }, rotation: 90 }, { x: 100, y: 0 }), { x: 0, y: 100 }), "a quarter turn carries the dressing round");

// A crescent (an arc band, as a spine): the run goes ROUND the band, in the order the items stood
// along it, and never cuts across the air inside the arc.
const bend: Point[] = [];
for (let k = 0; k <= 12; k++) bend.push({ x: Math.round(1700 * Math.cos(Math.PI + (k * Math.PI) / 12)), y: Math.round(1700 * Math.sin(Math.PI + (k * Math.PI) / 12)) + 800 });
const crescent: TableBox = { widthMm: 4000, depthMm: 2000, round: false, spine: bend };
const onArc = autoLayout(crescent, [candle("a"), centre, candle("b")]);
for (const id of ["a", "b", "c"]) assert(Math.abs(Math.hypot(onArc.get(id)!.x, onArc.get(id)!.y - 800) - 1700) < 20, `${id} is laid on the band of the crescent`);
assert(Math.abs(onArc.get("c")!.x) < 2 && onArc.get("c")!.y < -800, "the centrepiece is at the crescent's apex");
const rowArc = arrange("row", crescent, [candle("a"), candle("b")], new Map([["a", { x: 1200, y: 0 }], ["b", { x: -1200, y: 0 }]]));
assert(rowArc.get("b")!.x < 0 && rowArc.get("a")!.x > 0, "a row round the crescent keeps the order the items stood in along it");

// An arranged table is drawn as it was arranged.
const kept = dressingLayout(true, long, [{ ...candle("a"), position: { x: 700, y: 0 } }]);
assert(close(kept.get("a")!, { x: 700, y: 0 }), "an arranged table keeps its positions");

// A BLOCK is judged by the run through it (EVE-120): an L of two 240×120s is a 3.6 × 3m box — a
// "square" table, whose items went round its middle, in the air inside the elbow — but a 4.8m run.
const ellBox: TableBox = { widthMm: 3600, depthMm: 3000, round: false, spine: [{ x: -1800, y: -900 }, { x: 1200, y: -900 }, { x: 1200, y: 1500 }], arms: [] };
const ellLaid = autoLayout(ellBox, ["a", "b", "c", "d"].map(candle));
assert([...ellLaid.values()].every((p) => p.y === -900 || p.x === 1200), "an L block lays its items along both legs, none in the air of the elbow");
assert([...ellLaid.values()].some((p) => p.y === -900 && p.x < 0) && [...ellLaid.values()].some((p) => p.x === 1200 && p.y > 0), "…reaching down both legs");
// A T: along its arm too, and "בשורה" tidies along both.
const teeBox: TableBox = { widthMm: 2400, depthMm: 3600, round: false, spine: [{ x: 0, y: -1800 }, { x: 0, y: 2400 }], arms: [[{ x: 0, y: 0 }, { x: 1200, y: 0 }]] };
const teeLaid = autoLayout(teeBox, [centre, ...["p", "q", "r", "s", "t"].map(candle)]);
assert([...teeLaid.values()].some((p) => p.y === 0 && p.x > 0), "a T block sets something on its arm");
const teeMid = { x: 0, y: 300 };
const nearest = [...teeLaid.values()].sort((p, q) => Math.hypot(p.x - teeMid.x, p.y - teeMid.y) - Math.hypot(q.x - teeMid.x, q.y - teeMid.y))[0];
assert(close(teeLaid.get("c")!, nearest), "…the biggest nearest the middle of its run");
const teeRow = arrange("row", teeBox, [candle("a"), candle("b"), candle("c")], new Map([["a", { x: 0, y: -1500 }], ["b", { x: 0, y: 2000 }], ["c", { x: 0, y: 1000 }]]));
assert([...teeRow.values()].every((p) => p.x === 0 || p.y === 0), "…and בשורה keeps them on its run and arm");

// A block dressed with the SAME garden wears ONE bed along its spine (EVE-67, D4); with a member bare
// or in another bed, each member keeps its own.
{
  const tbl: Product = { id: "tbl-bed", name: "שולחן 240×120", category: "tables", layer: "floor", dimensions: { widthMm: 2400, depthMm: 1200, heightMm: 750 }, categoryFields: { seats: 8 }, styleTags: [], variants: [] };
  const garden = (id: string): Product => ({ id, name: "גינה", category: "flowers", layer: "table", dimensions: { widthMm: 400, depthMm: 400, heightMm: 250 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "rect", content: "none", arrangement: { bed: {} } } as Product["appearance"] });
  primeCatalog([tbl, garden("garden-a"), garden("garden-b")]);
  const tables: DesignTable[] = [
    { id: "a", type: "rect", number: 1, position: { x: 0, y: 0 }, rotation: 0, seats: 8, variantId: "tbl-bed", groupId: "g" },
    { id: "b", type: "rect", number: 2, position: { x: 2400, y: 0 }, rotation: 0, seats: 8, variantId: "tbl-bed", groupId: "g" },
  ];
  const on = (id: string, variantId: string, tableId: string): Placement => ({ id, variantId, layer: "table", quantity: 1, tableId, position: { x: 0, y: 0 }, rotation: 0, scale: 1 });
  const spotsFor = (chips: Record<string, Placement[]>) => {
    const chipsOf = (id: string) => chips[id] ?? [];
    return tables.map((t) => dressingSpots(t, chipsOf(t.id), dressBlockOf(tables, t, chipsOf)));
  };
  const [first, second] = spotsFor({ a: [on("ba", "garden-a", "a")], b: [on("bb", "garden-a", "b")] });
  assert(first.length === 1 && second.length === 0, "the same bed on every member: the first draws one, the others none");
  const one = first[0];
  assert(close(one.at, { x: 1200, y: 0 }) && one.footprint?.kind === "multi" && one.footprint.parts.length === 1, "…one bed along the block, in the block's middle");
  const each = tables.map((t) => dressingSpots(t, t.id === "a" ? [on("ba", "garden-a", "a")] : [on("bb", "garden-a", "b")], dressBlockOf(tables, t, (id) => (id === "a" ? [on("ba", "garden-a", "a")] : [on("bb", "garden-a", "b")])), true));
  assert(each[0].length === 1 && each[1].length === 1 && close(each[0][0].at, { x: 0, y: 0 }) && close(each[1][0].at, { x: 2400, y: 0 }), "eachBed: every table's bed is its own, at its own table (what carrying and arranging read)");
  const [mixA, mixB] = spotsFor({ a: [on("ba", "garden-a", "a")], b: [] });
  assert(mixA.length === 1 && close(mixA[0].at, { x: 0, y: 0 }) && mixA[0].footprint?.kind === "rect" && mixB.length === 0, "mixed beds fall back: a bare member means each keeps its own (here, the one that has a bed)");
  const [difA, difB] = spotsFor({ a: [on("ba", "garden-a", "a")], b: [on("bb", "garden-b", "b")] });
  assert(difA.length === 1 && difB.length === 1 && difA[0].footprint?.kind === "rect" && difB[0].footprint?.kind === "rect", "…and two different beds: each its own");
}

// MANY OF ONE THING (EVE-210): a spread's copies come out of dressingSpots — every reader's seam —
// N of them, on the top, off the centrepiece, the same on every call, different on another table; a
// drag that hands back a copy's key frees the spread, and nothing else does.
{
  const tbl: Product = { id: "tbl-round", name: "עגול 180", category: "tables", layer: "floor", dimensions: { widthMm: 1800, depthMm: 1800, heightMm: 750 }, categoryFields: { seats: 10 }, styleTags: [], variants: [], appearance: { shape: "circle" } as Product["appearance"] };
  const vase: Product = { id: "tequila", name: "טקילה", category: "vases", layer: "table", dimensions: { widthMm: 80, depthMm: 80, heightMm: 150 }, categoryFields: {}, styleTags: [], variants: [] };
  const big: Product = { id: "centre", name: "מרכז", category: "centerpieces", layer: "table", dimensions: { widthMm: 400, depthMm: 400, heightMm: 500 }, categoryFields: {}, styleTags: [], variants: [] };
  primeCatalog([tbl, vase, big]);
  const table = (id: string, x: number): DesignTable => ({ id, type: "round", number: 1, position: { x, y: 0 }, rotation: 0, seats: 10, variantId: "tbl-round", diameterMm: 1800 });
  const spreadOn = (id: string, tableId: string, kind: "line" | "groups" | "scatter", quantity = 16): Placement => ({ id, variantId: "tequila", layer: "table", tableId, quantity, position: { x: 0, y: 0 }, rotation: 0, scale: 1, spread: { kind, ...(kind === "groups" ? { groupSize: 4 } : {}) } });
  const mid: Placement = { id: "mid", variantId: "centre", layer: "table", tableId: "t1", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1 };
  const t1 = table("t1", 0);
  const t2 = table("t2", 4000);
  for (const kind of ["line", "groups", "scatter"] as const) {
    const n = kind === "line" ? 4 : 16;
    const spots = dressingSpots(t1, [mid, spreadOn("s1", "t1", kind, n)]);
    const copies = spots.filter((sp) => sp.copy);
    assert(copies.length === n && copies.every((sp, i) => sp.p.id === "s1" && sp.copy!.index === i && sp.copy!.of === n), `${kind}: ${n} copies of the one placement`);
    assert(copies.every((sp) => Math.hypot(sp.local.x, sp.local.y) < 900 - 40), `${kind}: every copy on the top`);
    assert(copies.every((sp) => Math.hypot(sp.local.x, sp.local.y) >= 200 + 40 + 19), `${kind}: none on the centrepiece, which keeps the middle`);
    assert(close(spots.find((sp) => sp.p.id === "mid")!.local, { x: 0, y: 0 }), `${kind}: the centrepiece is laid as before`);
    const again = dressingSpots(t1, [mid, spreadOn("s1", "t1", kind, n)]).filter((sp) => sp.copy);
    assert(JSON.stringify(again.map((sp) => sp.local)) === JSON.stringify(copies.map((sp) => sp.local)), `${kind}: the same places on every call`);
  }
  const a = dressingSpots(t1, [spreadOn("s1", "t1", "scatter")]).filter((sp) => sp.copy);
  const b = dressingSpots(t2, [spreadOn("s2", "t2", "scatter")]).filter((sp) => sp.copy);
  assert(a.filter((sp, i) => Math.hypot(sp.local.x - b[i].local.x, sp.local.y - b[i].local.y) > 30).length >= 12, "two tables, two scatters");
  // The reducer: a drag of copy 3 frees the spread into 16 placements where they stood.
  const doc = { tables: [t1], placements: [mid, spreadOn("s1", "t1", "scatter")] } as unknown as import("./types").DesignDocumentContent;
  const spots = dressingSpots(t1, doc.placements);
  const positions = spots.map((sp) => ({ id: sp.copy ? `s1#${sp.copy.index}` : sp.p.id, position: sp.copy?.index === 3 ? { x: 123, y: 45 } : sp.local, ...(sp.copy ? { turn: sp.copy.turn } : {}) }));
  const freed = apply(doc, { type: "arrangeDressing", tableId: "t1", positions });
  const vases = freed.placements.filter((q) => q.variantId === "tequila");
  assert(vases.length === 16 && vases.every((q) => q.quantity === 1 && !q.spread) && freed.tables[0].arranged === true, "a copy dragged: sixteen placements of one, the table arranged by hand");
  assert(vases.find((q) => q.id === "s1~3")?.position.x === 123 && vases.find((q) => q.id === "s1")!.position.x === Math.round(spots.find((sp) => sp.copy?.index === 0)!.local.x), "…each where it stood, the dragged one where it was let go");
  // …each keeping the turn it was drawn with: the freed table looks as it did, but for the one held.
  const redrawn = dressingSpots({ ...t1, arranged: true }, freed.placements).filter((sp) => sp.p.variantId === "tequila");
  const turnOf = (sp: { rotation: number }) => ((Math.round(sp.rotation) % 360) + 360) % 360;
  assert(spots.filter((sp) => sp.copy).every((sp) => turnOf(sp) === turnOf(redrawn.find((r) => r.p.id === (sp.copy!.index ? `s1~${sp.copy!.index}` : "s1"))!)), "…and each keeps its own turn");
  assert(new Set(redrawn.map(turnOf)).size > 4, "…which are many turns, not one");
  // Review #197 (4): freed once, a copy recoloured (so kept when the spread was laid again), freed
  // again — the new copies never take an id that is already there, on the first frame or a later one.
  {
    const kept = { ...freed.placements.find((q) => q.id === "s1~3")!, variantId: "tequila-red", position: { x: 77, y: 77 } };
    const again = { tables: [{ ...t1, arranged: true }], placements: [mid, kept, spreadOn("s1", "t1", "scatter")] } as unknown as import("./types").DesignDocumentContent;
    const keys = dressingSpots(again.tables[0], again.placements).filter((sp) => sp.copy).map((sp) => ({ id: `s1#${sp.copy!.index}`, position: sp.local, turn: sp.copy!.turn }));
    const frame1 = apply(again, { type: "arrangeDressing", tableId: "t1", positions: keys.map((k) => (k.id === "s1#3" ? { ...k, position: { x: 200, y: 0 } } : k)) });
    const ids1 = frame1.placements.map((q) => q.id);
    assert(new Set(ids1).size === ids1.length && ids1.length === 2 + 16, `freed again beside a kept copy: no id twice (${ids1.join()})`);
    const red = frame1.placements.find((q) => q.id === "s1~3")!;
    assert(red.variantId === "tequila-red" && red.position.x === 77, "…the kept copy is left as it was");
    assert(frame1.placements.find((q) => q.id === "s1~2.3")?.position.x === 200, "…and the held copy is the new one, in the next generation");
    const frame2 = apply(frame1, { type: "arrangeDressing", tableId: "t1", positions: keys.map((k) => (k.id === "s1#3" ? { ...k, position: { x: 250, y: 10 } } : k)) });
    const ids2 = frame2.placements.map((q) => q.id);
    assert(new Set(ids2).size === ids2.length && ids2.length === 18 && frame2.placements.find((q) => q.id === "s1~2.3")?.position.x === 250 && frame2.placements.find((q) => q.id === "s1~3")?.position.x === 77, "…and a later frame of the same drag moves the new copy, never the kept one");
  }
  const quiet = apply(doc, { type: "arrangeDressing", tableId: "t1", positions: [{ id: "mid", position: { x: 50, y: 0 } }, { id: "s1", position: { x: 9, y: 9 } }] });
  assert(quiet.placements.find((q) => q.id === "s1")?.spread?.kind === "scatter" && quiet.placements.find((q) => q.id === "s1")!.position.x === 0, "a drag of something else leaves the spread whole, its place unwritten");
  const set = apply(doc, { type: "setPlacementSpread", id: "s1", quantity: 99, spread: { kind: "groups", groupSize: 40 } });
  const s1 = set.placements.find((q) => q.id === "s1")!;
  assert(s1.quantity === 48 && s1.spread?.kind === "groups" && s1.spread.groupSize === 12, "setPlacementSpread holds the count to 48 and a group to 12");
  // The area (EVE-210) rides with the spread: set, applied to other tables, and held to whole cm.
  const edged = apply(doc, { type: "setPlacementSpread", id: "s1", quantity: 12, spread: { kind: "scatter", edgeMm: 204 } });
  assert(edged.placements.find((q) => q.id === "s1")?.spread?.edgeMm === 200, "setPlacementSpread keeps the area's edge, in whole cm");
  {
    const src = edged.placements.find((q) => q.id === "s1")!;
    const { id: _i, tableId: _t, ...placement } = src;
    void _i; void _t;
    const two = { ...edged, tables: [...edged.tables, { ...t1, id: "t2", position: { x: 5000, y: 0 } }] };
    const sent = apply(two, { type: "applyToTables", tableIds: ["t2"], placement });
    assert(sent.placements.some((q) => q.tableId === "t2" && q.spread?.edgeMm === 200 && q.quantity === 12), "…and applied to another table, the spread takes its area with it");
  }
  // Review #197 (3): while a drag is live the spread is HELD — a centrepiece dragged across a scattered
  // table does not re-lay it every frame — and on release it lays itself clear of where it was let go.
  {
    const arrangedT1 = { ...t1, arranged: true };
    const at = (x: number) => ({ ...mid, position: { x, y: 0 } });
    const copiesWith = (x: number) => dressingSpots(arrangedT1, [at(x), spreadOn("s1", "t1", "scatter")]).filter((sp) => sp.copy).map((sp) => sp.local);
    const still = copiesWith(0);
    holdSpreads(true);
    const held = [100, 200, 300].map((x) => spotsHeldWhileLive(() => copiesWith(x)));
    // Only the canvas's own drawing is served a held spread: the room, a sheet, the bar read it as it is.
    const elsewhere = copiesWith(300);
    // …and that read, laid afresh, leaves the held answer in place: the plan's next frame is still held.
    const nextFrame = spotsHeldWhileLive(() => copiesWith(300));
    holdSpreads(false);
    const let_go = copiesWith(300);
    assert(held.every((c) => JSON.stringify(c) === JSON.stringify(still)), "held: the copies stay put while the centrepiece is dragged");
    assert(JSON.stringify(elsewhere) !== JSON.stringify(still) && elsewhere.every((p) => Math.hypot(p.x - 300, p.y) >= 200 + 40 + 20 - 1), "…on the canvas only: read for the room or a sheet mid-drag, the spread is laid as it is");
    assert(JSON.stringify(nextFrame) === JSON.stringify(still), "…and that read leaves the hold alone: the plan's next frame is still the held spread");
    assert(JSON.stringify(let_go) !== JSON.stringify(still) && let_go.every((p) => Math.hypot(p.x - 300, p.y) >= 200 + 40 + 20 - 1), "…and, let go, lay themselves clear of where it stopped");
    const tableAdded = dressingSpots(arrangedT1, [at(300), { ...mid, id: "mid2", position: { x: -300, y: 0 } }, spreadOn("s1", "t1", "scatter")]);
    holdSpreads(true);
    const heldButNew = spotsHeldWhileLive(() => dressingSpots(arrangedT1, [at(300), spreadOn("s1", "t1", "groups")])).filter((sp) => sp.copy);
    holdSpreads(false);
    assert(tableAdded.filter((sp) => sp.copy).length === 16 && heldButNew.length === 16 && JSON.stringify(heldButNew.map((sp) => sp.local)) !== JSON.stringify(let_go), "…but a hold keeps only a spread whose layout and items are the same: a new layout lays itself at once");
  }
  // The re-check of #197 (blocking): a held answer never outlives the drag. The release changes nothing in
  // the document (endDrag hands back the same history), so the canvas's per-table memo kept the held
  // copies — the plan drew them round where the centrepiece had been, and a reload drew them elsewhere.
  {
    const arrangedT1 = { ...t1, arranged: true };
    const chipsAt = (x: number): Placement[] => [{ ...mid, position: { x, y: 0 } }, spreadOn("s1", "t1", "scatter")];
    const copies = (spots: ReturnType<typeof dressingSpots>) => JSON.stringify(spots.filter((sp) => sp.copy).map((sp) => [sp.local.x, sp.local.y]));
    forgetSpreads();
    const start = spotsHeldWhileLive(() => canvasSpots(arrangedT1, chipsAt(0)));
    holdSpreads(true);
    let last = chipsAt(0);
    for (const x of [100, 200, 300]) {
      last = chipsAt(x);
      spotsHeldWhileLive(() => canvasSpots(arrangedT1, last));
    }
    assert(!releaseSpreads(), "while the gesture is live nothing is released");
    holdSpreads(false);
    const epoch0 = spreadEpoch();
    assert(releaseSpreads() && spreadEpoch() === epoch0 + 1 && !releaseSpreads(), "once it ends, the spreads' epoch moves on — once — and the canvas draws again");
    // The draw that follows: the same table object, the same chips the last frame drew.
    const drawn = spotsHeldWhileLive(() => canvasSpots(arrangedT1, last));
    forgetSpreads();
    const fresh = dressingSpots({ ...arrangedT1 }, last);
    assert(copies(drawn) === copies(fresh) && copies(drawn) !== copies(start), "after the drag the canvas draws the spread exactly as a fresh lay of the final document (a reload, a sheet) does");
  }
  const off = apply(set, { type: "setPlacementSpread", id: "s1", quantity: 2, spread: null });
  assert(!off.placements.find((q) => q.id === "s1")!.spread && off.placements.find((q) => q.id === "s1")!.quantity === 2, "…and null makes it one thing again");
}

// Review #197 (2): a spread on a block is laid over the WHOLE block — and stays so once anything on the
// block is arranged by hand. 24 tea lights scattered along a three-table head table, then one
// candlestick dragged: they used to fall back onto the first table alone.
{
  const head: Product = { id: "tbl-head", name: "מלבן 240×120", category: "tables", layer: "floor", dimensions: { widthMm: 2400, depthMm: 1200, heightMm: 750 }, categoryFields: { seats: 8 }, styleTags: [], variants: [] };
  const tea: Product = { id: "tea", name: "נר", category: "candles", layer: "table", dimensions: { widthMm: 60, depthMm: 60, heightMm: 60 }, categoryFields: {}, styleTags: [], variants: [] };
  const stick: Product = { id: "stick", name: "פמוט", category: "candlesticks", layer: "table", dimensions: { widthMm: 300, depthMm: 300, heightMm: 600 }, categoryFields: {}, styleTags: [], variants: [] };
  primeCatalog([head, tea, stick]);
  const member = (id: string, x: number, arranged = false): DesignTable => ({ id, type: "rect", number: 1, position: { x, y: 0 }, rotation: 0, seats: 8, variantId: "tbl-head", groupId: "head", ...(arranged ? { arranged: true } : {}) });
  const lights: Placement = { id: "lights", variantId: "tea", layer: "table", tableId: "A", quantity: 24, position: { x: 0, y: 0 }, rotation: 0, scale: 1, spread: { kind: "scatter" } };
  const candle = (x: number): Placement => ({ id: "c1", variantId: "stick", layer: "table", tableId: "A", quantity: 1, position: { x, y: 0 }, rotation: 0, scale: 1 });
  const laid = (tables: DesignTable[], chips: Placement[]) => {
    const chipsOf = (id: string) => chips.filter((p) => p.tableId === id);
    return tables.flatMap((t) => dressingSpots(t, chipsOf(t.id), dressBlockOf(tables, t, chipsOf)));
  };
  const over = (spots: ReturnType<typeof laid>, tables: DesignTable[]) => new Set(spots.filter((sp) => sp.copy).map((sp) => tables.find((t) => Math.abs(sp.at.x - t.position.x) < 1200)?.id));
  const auto = [member("A", -2400), member("B", 0), member("C", 2400)];
  const before = laid(auto, [lights, candle(0)]);
  assert(before.filter((sp) => sp.copy).length === 24 && over(before, auto).size === 3, `laid out automatically, a block's 24 tea lights spread over all three tables (${[...over(before, auto)].join()})`);
  const byHand = [member("A", -2400, true), member("B", 0), member("C", 2400)];
  // The drag's first frame arranges the block and moves the candlestick: held, the tea lights stay
  // exactly where they were while the candlestick follows the pointer.
  holdSpreads(true);
  const midDrag = spotsHeldWhileLive(() => laid(byHand, [lights, candle(600)]));
  holdSpreads(false);
  const copiesOf = (spots: ReturnType<typeof laid>) => JSON.stringify(spots.filter((sp) => sp.copy).map((sp) => [Math.round(sp.at.x), Math.round(sp.at.y)]));
  assert(copiesOf(midDrag) === copiesOf(before) && Math.abs(midDrag.find((sp) => sp.p.id === "c1")!.at.x - (-2400 + 600)) < 1, "mid-drag on the block: the tea lights held where they were, the candlestick where the pointer took it");
  const after = laid(byHand, [lights, candle(600)]);
  const copies = after.filter((sp) => sp.copy);
  assert(copies.length === 24 && over(after, byHand).size === 3, `one candlestick moved by hand: still over all three tables (${[...over(after, byHand)].join()})`);
  const stickAt = after.find((sp) => sp.p.id === "c1")!.at;
  assert(Math.abs(stickAt.x - (-2400 + 600)) < 1 && copies.every((sp) => Math.hypot(sp.at.x - stickAt.x, sp.at.y - stickAt.y) >= 150 + 30 + 20 - 1), "…and clear of the candlestick where it was put");
}

console.log("dressing: all checks passed");
