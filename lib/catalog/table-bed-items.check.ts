// npm run check:table-bed-items — what is set down on a table garden stands IN it (EVE-161; bug round
// 2026-11-21, DECIDE 12: "Centrepieces and candlesticks dropped on it stand IN it"). On master they
// stood on the top, through the bed, and a block-mate's item could be drawn under the block's one bed.
//   1. dressingSpots marks an item whose middle is over a bed's outline `inBed`, with the bed's height
//      (the row's, else BED_HEIGHT_MM) — on a lone table, a round one, and on a block's one bed from
//      the member that does not draw it; an item only touching the bed stays on the top;
//   2. the room stands it on the bed (z = top + bed height), with no contact shadow on the top under
//      the bed, and builds a bed with no height of its own to BED_HEIGHT_MM;
//   3. every plan draws it over the bed: paintOrder puts the קאנט, runners and beds of every table
//      under every item, across a block too.
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { primeCatalog } from "@/lib/catalog/storage";
import { BED_HEIGHT_MM } from "@/lib/catalog/table-bed";
import { type DressingSpot, dressBlockOf, dressingSpots, paintOrder } from "@/components/footprint-shape";
import { SceneCollector, type ItemBuild } from "@/lib/scene/collect";
import { tableNodes } from "@/lib/scene/tables";
import type { NodeTag, Transform } from "@/lib/scene/types";

let failures = 0;
const check = (ok: boolean, msg: string) => {
  if (ok) console.log(`  ok   ${msg}`);
  else {
    failures++;
    console.error(`  FAIL ${msg}`);
  }
};
const near = (a: number | undefined, b: number, eps = 0.5) => a !== undefined && Math.abs(a - b) < eps;

const TABLE_H = 750;
const rect: Product = { id: "tbl-rect", name: "שולחן מלבני 240", category: "tables", layer: "floor", dimensions: { widthMm: 2400, depthMm: 1200, heightMm: TABLE_H }, categoryFields: { seats: 10 }, styleTags: [], variants: [] };
const round: Product = { id: "tbl-round", name: "שולחן עגול 180", category: "tables", layer: "floor", dimensions: { diameterMm: 1800, heightMm: TABLE_H }, categoryFields: { seats: 10 }, styleTags: [], variants: [] };
const bed: Product = { id: "bed", name: "גינת ירק לשולחן", category: "flower-arrangements", layer: "table", dimensions: { widthMm: 1800, depthMm: 400, heightMm: 300 }, categoryFields: {}, styleTags: [], variants: [], priceUnit: "m", appearance: { arrangement: { bed: true } } } as unknown as Product;
// A bed row with no height of its own: the room built it 2 cm high, the items had nothing to stand on.
const flatBed: Product = { ...bed, id: "bed-flat", name: "גינה בלי גובה", dimensions: { widthMm: 1800, depthMm: 400, heightMm: 0 } } as Product;
const centre: Product = { id: "centre", name: "מרכז שולחן ורדים", category: "centerpieces", layer: "table", dimensions: { widthMm: 450, depthMm: 450, heightMm: 350 }, categoryFields: {}, styleTags: [], variants: [] };
const candle: Product = { id: "candle", name: "פמוט זהב", category: "candlesticks", layer: "table", dimensions: { widthMm: 220, depthMm: 220, heightMm: 600 }, categoryFields: {}, styleTags: [], variants: [] };
const vase: Product = { id: "vase", name: "אגרטל זכוכית", category: "vases", layer: "table", dimensions: { widthMm: 200, depthMm: 200, heightMm: 400 }, categoryFields: {}, styleTags: [], variants: [] };
const runner: Product = { id: "runner", name: "ראנר פשתן", category: "tablecloths", layer: "table", dimensions: { widthMm: 3000, depthMm: 400, heightMm: 0 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "rect", content: "none", runner: true } } as unknown as Product;
primeCatalog([rect, round, bed, flatBed, centre, candle, vase, runner]);

const on = (id: string, variantId: string, tableId: string, position = { x: 0, y: 0 }): Placement => ({ id, variantId, layer: "table", quantity: 1, tableId, position, rotation: 0, scale: 1 });
const tbl = (id: string, variantId: string, x: number, y: number, extra: Partial<DesignTable> = {}): DesignTable => ({ id, type: variantId === "tbl-round" ? "round" : "rectangle", number: 1, position: { x, y }, rotation: 0, seats: 10, variantId, ...extra });
const spotOf = (spots: readonly DressingSpot[], id: string) => spots.find((s) => s.p.id === id);

console.log("an item set down over a bed is IN it (dressingSpots)");
{
  // A long table, laid out automatically: the two items run down its middle, inside the bed (a band
  // 180 × 40 cm down the middle of a 240 × 120 table).
  const t = tbl("t1", "tbl-rect", 5000, 5000);
  const chips = [on("p-bed", "bed", "t1"), on("p-centre", "centre", "t1"), on("p-candle", "candle", "t1")];
  const spots = dressingSpots(t, chips);
  check(spotOf(spots, "p-bed")?.bed?.heightMm === 300, `the bed spot carries the row's height (got ${spotOf(spots, "p-bed")?.bed?.heightMm})`);
  check(spotOf(spots, "p-centre")?.inBed?.heightMm === 300 && spotOf(spots, "p-centre")?.inBed?.id === "p-bed", "the centrepiece is in the bed, at the bed's height");
  check(spotOf(spots, "p-candle")?.inBed?.heightMm === 300, "the candlestick is in the bed");
  check(spotOf(spots, "p-bed")?.inBed === undefined, "the bed itself is in no bed");

  // Arranged by hand: in when the item's MIDDLE is over the bed, not when it only reaches it.
  const arranged = tbl("t2", "tbl-rect", 0, 0, { arranged: true });
  const placed = [
    on("a-bed", "bed", "t2"),
    on("a-in", "centre", "t2", { x: 600, y: 150 }), // 15 cm off the middle line: the bed is 40 cm wide
    on("a-edge", "centre", "t2", { x: 0, y: 300 }), // its middle 10 cm past the bed's side, its foot over it
    on("a-end", "candle", "t2", { x: 1000, y: 0 }), // past the bed's end (it stops 30 cm short of the table's)
    on("a-vase", "vase", "t2", { x: -600, y: 0 }), // not a centrepiece or a candlestick: stands in it all the same
  ];
  const s2 = dressingSpots(arranged, placed);
  check(!!spotOf(s2, "a-in")?.inBed, "an item whose middle is over the bed is in it");
  check(!spotOf(s2, "a-edge")?.inBed, "an item that only reaches over the bed's side stays on the top");
  check(!spotOf(s2, "a-end")?.inBed, "an item past the bed's end stays on the top");
  check(!!spotOf(s2, "a-vase")?.inBed, "a vase set down in the bed stands in it too (every item set out on the table)");

  // The bed gone, or another table: nothing is stored, the item is back on the top.
  const bare = dressingSpots(arranged, placed.filter((p) => p.variantId !== "bed"));
  check(!spotOf(bare, "a-in")?.inBed, "with the bed removed, the same item stands on the top again");

  // A round table: a disc 40 cm inside the rim.
  const r = tbl("t3", "tbl-round", 0, 0, { arranged: true });
  const sr = dressingSpots(r, [on("r-bed", "bed-flat", "t3"), on("r-centre", "centre", "t3"), on("r-rim", "candle", "t3", { x: 600, y: 0 })]);
  check(spotOf(sr, "r-bed")?.bed?.heightMm === BED_HEIGHT_MM, `a bed row with no height stands BED_HEIGHT_MM (${BED_HEIGHT_MM})`);
  check(spotOf(sr, "r-centre")?.inBed?.heightMm === BED_HEIGHT_MM, "the centrepiece in a round table's bed stands on BED_HEIGHT_MM");
  check(!spotOf(sr, "r-rim")?.inBed, "a candlestick out by the rim of a round table is not in its bed");
}

console.log("a block wears ONE bed, and a block-mate's item stands in it");
{
  const r1 = tbl("r1", "tbl-rect", 0, 3600, { groupId: "row" });
  const r2 = tbl("r2", "tbl-rect", 2400, 3600, { groupId: "row" });
  const tables = [r1, r2];
  const placements = [on("b-bed1", "bed", "r1"), on("b-bed2", "bed", "r2"), on("b-centre", "centre", "r2"), on("b-candle", "candle", "r1")];
  const chipsOf = (id: string) => placements.filter((p) => p.tableId === id);
  const block = dressBlockOf(tables, r2, chipsOf);
  check(!!block, "the two tables make a block");
  const s1 = dressingSpots(r1, chipsOf("r1"), block);
  const s2 = dressingSpots(r2, chipsOf("r2"), block);
  check(!!spotOf(s1, "b-bed1")?.bed && !spotOf(s2, "b-bed2"), "the first member draws the block's one bed, the second none");
  check(spotOf(s2, "b-centre")?.inBed?.heightMm === 300, "the second member's centrepiece stands in the bed the first one draws");
  check(spotOf(s1, "b-candle")?.inBed?.heightMm === 300, "the first member's candlestick stands in it");
  const each = dressingSpots(r2, chipsOf("r2"), block, true);
  check(!spotOf(each, "b-centre")?.inBed, "read back per table (eachBed), no spot claims a bed: those readers stand nothing");

  // Drawn table by table with the SECOND member first (the printed map takes tables in the order
  // their items come in the plan): the bed must still come before every item.
  const flat = paintOrder([...s2, ...s1]);
  const bedAt = flat.findIndex((s) => s.p.id === "b-bed1");
  const itemsAt = flat.flatMap((s, i) => (s.runner ? [] : [i]));
  check(bedAt >= 0 && itemsAt.every((i) => i > bedAt), "paintOrder draws the block's bed under every item of the block, whichever table comes first");
}

console.log("on one table: the bed over the runner, the items over both");
{
  const t = tbl("t4", "tbl-rect", 0, 0);
  const spots = dressingSpots(t, [on("o-centre", "centre", "t4"), on("o-bed", "bed", "t4"), on("o-runner", "runner", "t4")]);
  const ids = spots.map((s) => s.p.id);
  check(ids.indexOf("o-runner") < ids.indexOf("o-bed") && ids.indexOf("o-bed") < ids.indexOf("o-centre"), `dressingSpots lists runner, bed, item (got ${ids.join(", ")})`);
  check(paintOrder(spots).map((s) => s.p.id).join() === ids.join(), "…which is already its paint order");
}

console.log("the room stands it on the bed");
{
  // A spy on the collector: where each item is placed, what its build holds, and every contact.
  const items = new Map<string, { z: number; build: ItemBuild }>();
  const contacts: number[] = [];
  class Spy extends SceneCollector {
    override item(id: string, tag: NodeTag, build: ItemBuild, at: Transform, extra?: Parameters<SceneCollector["item"]>[4]) {
      items.set(id, { z: at.at.z, build });
      super.item(id, tag, build, at, extra);
    }
    override contact(w: number, d: number, at: Transform, c?: { x: number; y: number }) {
      contacts.push(at.at.z);
      super.contact(w, d, at, c);
    }
  }
  const doc: DesignDocumentContent = {
    calibration: { mmPerUnit: 1 },
    tables: [tbl("t1", "tbl-rect", 5000, 5000), tbl("t2", "tbl-round", 9000, 5000, { arranged: true })],
    placements: [
      on("p-bed", "bed", "t1"),
      on("p-centre", "centre", "t1"),
      on("p-candle", "candle", "t1"),
      on("q-bed", "bed-flat", "t2"),
      on("q-centre", "centre", "t2"),
      on("q-rim", "candle", "t2", { x: 600, y: 0 }),
    ],
  };
  tableNodes({ doc, author: true }, new Spy(), () => 0);
  check(near(items.get("p-centre")?.z, TABLE_H + 300), `the centrepiece stands on the bed: z ${items.get("p-centre")?.z} = top ${TABLE_H} + bed 300`);
  check(near(items.get("p-candle")?.z, TABLE_H + 300), `the candlestick stands on the bed: z ${items.get("p-candle")?.z}`);
  check(near(items.get("p-bed")?.z, TABLE_H), "the bed itself stands on the top");
  check(near(items.get("q-centre")?.z, TABLE_H + BED_HEIGHT_MM), `in a bed with no height of its own: z ${items.get("q-centre")?.z} = top + BED_HEIGHT_MM`);
  check(near(items.get("q-rim")?.z, TABLE_H), "the candlestick by the rim stands on the top");
  // A contact on the top for the candlestick by the rim only: none under the bed for the items in it.
  const onTop = contacts.filter((z) => near(z, TABLE_H));
  check(onTop.length === 1, `one contact shadow on a top (the rim candlestick's), none under the bed (got ${onTop.length})`);
  // The flat bed is BUILT to BED_HEIGHT_MM: its highest flower or leaf stands near that, not at 2 cm.
  const flatTop = Math.max(...(items.get("q-bed")?.build.instanced.map((r) => r.at.at.z) ?? [0]));
  check(flatTop > BED_HEIGHT_MM * 0.6 && flatTop < BED_HEIGHT_MM * 1.6, `a bed with no height is built ${BED_HEIGHT_MM} high (its highest piece at ${Math.round(flatTop)} mm)`);
}

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\ncheck:table-bed-items ok");
