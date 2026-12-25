// npm run check:dressing — the self-check of ./dressing.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { DesignTable, Placement, Point } from "./types";
import type { Product } from "@/lib/catalog/types";
import { primeCatalog } from "@/lib/catalog/storage";
import { dressBlockOf, dressingSpots } from "@/components/footprint-shape";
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

console.log("dressing: all checks passed");
