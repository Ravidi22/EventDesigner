// npm run check:table-bed-items — what is set down on a table garden stands IN it (EVE-161; bug round
// 2026-11-21, DECIDE 12: "Centrepieces and candlesticks dropped on it stand IN it"). On master they
// stood on the top, through the bed, and a block-mate's item could be drawn under the block's one bed.
//   1. dressingSpots marks an item whose middle is over a bed's outline `inBed`, with the bed's height
//      as built (the row's, else BED_HEIGHT_MM, times its scale) — on a lone table, a round one, on a
//      block's one bed from the member that does not draw it, and on a block-mate's OWN bed (a block
//      laid as one spreads every member's items along all of it); an item only touching the bed, and
//      a flower runner, stay on the top;
//   2. the room stands it AMONG the bed's heads (IN_BED_SHARE of the bed's height): its foot under the
//      bed's median head, so it does not float over the flowers (PR #137 review), and above its
//      foliage, so it is not buried; no contact shadow on the top under the bed; a bed with no height
//      of its own is built to BED_HEIGHT_MM;
//   3. every plan draws it over the bed: paintOrder puts the קאנט, runners and beds of every table
//      under every item, across a block too — and the studio's dressing overlay draws a block in that
//      one order (blockDressingSpots), its one bed over every member's runner.
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { primeCatalog } from "@/lib/catalog/storage";
import { BED_HEIGHT_MM } from "@/lib/catalog/table-bed";
import { type DressingSpot, blockDressingSpots, dressBlockOf, dressingSpots, paintOrder } from "@/components/footprint-shape";
import { SceneCollector, type ItemBuild } from "@/lib/scene/collect";
import { IN_BED_SHARE, tableNodes } from "@/lib/scene/tables";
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
// A flower RUNNER: an arrangement on a long strip, drawn in the runner form (not a cloth's isRunner).
const flowerRunner: Product = { id: "flower-runner", name: "ראנר פרחים", category: "flower-arrangements", layer: "table", dimensions: { widthMm: 1800, depthMm: 300, heightMm: 150 }, categoryFields: {}, styleTags: [], variants: [] };
// A second bed row, of roses, lisianthus and eucalyptus, 25 cm: the mix the review measured.
const roseBed: Product = { ...bed, id: "bed-roses", name: "גינת ורדים", dimensions: { widthMm: 1800, depthMm: 400, heightMm: 250 }, flowers: [{ id: "f1", name: "ורד", qty: 12 }, { id: "f2", name: "ליזיאנתוס", qty: 10 }, { id: "f3", name: "אקליפטוס", qty: 8 }] } as Product;
primeCatalog([rect, round, bed, flatBed, centre, candle, vase, runner, flowerRunner, roseBed]);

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

/** Where the spy saw an item placed (the tables here are not turned), and what its build holds. */
type Placed = { x: number; y: number; z: number; build: ItemBuild };
/** The heads of a built bed (its petals, in the bed's own frame, at its scale) within `r` of a point
 *  on the plan, sorted low to high; all of them without one. */
const headsOf = (bedAt: Placed | undefined, scale = 1, near?: { x: number; y: number }, r = 250) =>
  (bedAt?.build.instanced ?? [])
    .filter((h) => h.material.kind === "petal" && (!near || Math.hypot(bedAt!.x + h.at.at.x * scale - near.x, bedAt!.y + h.at.at.y * scale - near.y) <= r))
    .map((h) => h.at.at.z * scale)
    .sort((a, b) => a - b);
const median = (xs: readonly number[]) => (xs.length ? xs[Math.floor(xs.length / 2)] : NaN);
/** An item in a bed stands AMONG its heads: its foot under the top fifth of the heads round it (within 25
 *  cm — the heads go down the bed's sides too, since 2027-01-02, so the median is half way down it; not floating over the flowers, the review of PR #137) and over 40% of the bed's height, above
 *  its foliage (not buried to its shoulders, as on the top). */
function standsAmong(items: ReadonlyMap<string, Placed>, itemId: string, bedId: string, bedMm: number, label: string, scale = 1) {
  const item = items.get(itemId);
  const heads = item ? headsOf(items.get(bedId), scale, item) : [];
  const foot = (item?.z ?? NaN) - TABLE_H;
  const head = heads[Math.floor(heads.length * 0.8)] ?? NaN;
  check(heads.length > 0 && foot < head && foot > 0.4 * bedMm, `${label}: its foot ${Math.round(foot)} mm up, under the top heads round it ${Math.round(head)} (of ${heads.length}) and over the foliage (${Math.round(0.4 * bedMm)})`);
}

console.log("the room stands it among the bed's heads");
{
  // A spy on the collector: where each item is placed, what its build holds, and every contact.
  const items = new Map<string, Placed>();
  const contacts: number[] = [];
  class Spy extends SceneCollector {
    override item(id: string, tag: NodeTag, build: ItemBuild, at: Transform, extra?: Parameters<SceneCollector["item"]>[4]) {
      items.set(id, { x: at.at.x, y: at.at.y, z: at.at.z, build });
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
  standsAmong(items, "p-centre", "p-bed", 300, "the centrepiece in a 30 cm bed down a long table");
  standsAmong(items, "p-candle", "p-bed", 300, "the candlestick in it");
  check(near(items.get("p-centre")?.z, TABLE_H + IN_BED_SHARE * 300), `…at IN_BED_SHARE of the bed's height (z ${items.get("p-centre")?.z})`);
  check(near(items.get("p-bed")?.z, TABLE_H), "the bed itself stands on the top");
  standsAmong(items, "q-centre", "q-bed", BED_HEIGHT_MM, "the centrepiece in a round table's bed with no height of its own (BED_HEIGHT_MM)");
  check(near(items.get("q-rim")?.z, TABLE_H), "the candlestick by the rim stands on the top");
  // A contact on the top for the candlestick by the rim only: none under the bed for the items in it.
  const onTop = contacts.filter((z) => near(z, TABLE_H));
  check(onTop.length === 1, `one contact shadow on a top (the rim candlestick's), none under the bed (got ${onTop.length})`);
  // The flat bed is BUILT to BED_HEIGHT_MM: its highest flower or leaf stands near that, not at 2 cm.
  const flatTop = Math.max(...(items.get("q-bed")?.build.instanced.map((h) => h.at.at.z) ?? [0]));
  check(flatTop > BED_HEIGHT_MM * 0.6 && flatTop < BED_HEIGHT_MM * 1.6, `a bed with no height is built ${BED_HEIGHT_MM} high (its highest piece at ${Math.round(flatTop)} mm)`);
}

console.log("a 25 cm bed of roses: the item's foot hides among the heads (the review's measure)");
{
  const items = new Map<string, Placed>();
  class Spy extends SceneCollector {
    override item(id: string, tag: NodeTag, build: ItemBuild, at: Transform, extra?: Parameters<SceneCollector["item"]>[4]) {
      items.set(id, { x: at.at.x, y: at.at.y, z: at.at.z, build });
      super.item(id, tag, build, at, extra);
    }
  }
  const doc: DesignDocumentContent = {
    calibration: { mmPerUnit: 1 },
    tables: [tbl("m1", "tbl-rect", 0, 0)],
    placements: [on("m-bed", "bed-roses", "m1"), on("m-centre", "centre", "m1"), on("m-candle", "candle", "m1")],
  };
  tableNodes({ doc, author: true }, new Spy(), () => 0);
  const heads = headsOf(items.get("m-bed"));
  check(heads.length > 50 && heads[0] > -30 && heads[heads.length - 1] > 190 && heads[heads.length - 1] <= 250, `the bed's heads stand ${Math.round(heads[0])}-${Math.round(heads[heads.length - 1])} mm, median ${Math.round(median(heads))}`);
  standsAmong(items, "m-centre", "m-bed", 250, "the centrepiece");
  standsAmong(items, "m-candle", "m-bed", 250, "the candlestick");
}

console.log("on a block laid as one, an item over a block-mate's OWN bed stands in it (the review's repros)");
{
  // A2: r1 and r2 grouped and laid out automatically, only r1 wearing a bed; r2's three items spread
  // along the whole block, one of them into r1's bed.
  const bedOfMember = (at: { x: number; y: number }, cx: number) => Math.abs(at.x - cx) <= 900 && Math.abs(at.y - 3600) <= 200;
  const r1 = tbl("r1", "tbl-rect", 0, 3600, { groupId: "row" });
  const r2 = tbl("r2", "tbl-rect", 2400, 3600, { groupId: "row" });
  const a2 = [on("a2-bed1", "bed", "r1"), on("a2-c2", "centre", "r2"), on("a2-k2", "candle", "r2"), on("a2-k2b", "candle", "r2")];
  const chipsA2 = (id: string) => a2.filter((p) => p.tableId === id);
  const s2 = dressingSpots(r2, chipsA2("r2"), dressBlockOf([r1, r2], r2, chipsA2));
  const overR1 = s2.filter((sp) => sp.p.variantId !== "bed" && bedOfMember(sp.at, 0));
  check(overR1.length > 0, `A2: an item of r2 is laid over r1's bed (${s2.map((sp) => `${sp.p.id}@${Math.round(sp.at.x)}`).join(", ")})`);
  check(overR1.every((sp) => sp.inBed?.id === "a2-bed1" && sp.inBed.heightMm === 300), "A2: …and stands in it");
  check(s2.filter((sp) => !bedOfMember(sp.at, 0)).every((sp) => !sp.inBed), "A2: what is laid off it stands on the top");
  const items = new Map<string, Placed>();
  class Spy extends SceneCollector {
    override item(id: string, tag: NodeTag, build: ItemBuild, at: Transform, extra?: Parameters<SceneCollector["item"]>[4]) {
      items.set(id, { x: at.at.x, y: at.at.y, z: at.at.z, build });
      super.item(id, tag, build, at, extra);
    }
  }
  tableNodes({ doc: { calibration: { mmPerUnit: 1 }, tables: [r1, r2], placements: a2 }, author: true }, new Spy(), () => 0);
  for (const sp of overR1) standsAmong(items, sp.p.id, "a2-bed1", 300, `A2: in the room, ${sp.p.id} in r1's flowers`);

  // A: r1 and r2 wearing DIFFERENT bed rows — each its own bed — and three items each.
  const a = [on("a-bed1", "bed", "r1"), on("a-bed2", "bed-roses", "r2"), on("a-c1", "centre", "r1"), on("a-k1", "candle", "r1"), on("a-k1b", "candle", "r1"), on("a-c2", "centre", "r2"), on("a-k2", "candle", "r2"), on("a-k2b", "candle", "r2")];
  const chipsA = (id: string) => a.filter((p) => p.tableId === id);
  const blockA = dressBlockOf([r1, r2], r1, chipsA);
  const spotsA = [r1, r2].flatMap((t) => dressingSpots(t, chipsA(t.id), blockA)).filter((sp) => !sp.bed);
  const expected = (sp: DressingSpot) => (bedOfMember(sp.at, 0) ? { id: "a-bed1", heightMm: 300 } : bedOfMember(sp.at, 2400) ? { id: "a-bed2", heightMm: 250 } : undefined);
  const crossed = spotsA.filter((sp) => expected(sp) && sp.p.tableId !== (expected(sp)!.id === "a-bed1" ? "r1" : "r2"));
  check(crossed.length > 0, `A: items land over the OTHER member's bed (${crossed.map((sp) => `${sp.p.id}@${Math.round(sp.at.x)}`).join(", ")})`);
  check(
    spotsA.every((sp) => (expected(sp) ? sp.inBed?.id === expected(sp)!.id && sp.inBed.heightMm === expected(sp)!.heightMm : !sp.inBed)),
    `A: every item stands in the bed it is over, its own table's or the other's, at that bed's height (${spotsA.map((sp) => `${sp.p.id}:${sp.inBed?.id ?? "top"}`).join(", ")})`,
  );
  const each = [r1, r2].flatMap((t) => dressingSpots(t, chipsA(t.id), blockA, true));
  check(each.every((sp) => !sp.inBed), "A: read back per table (eachBed), none claims a bed");
}

console.log("a flower runner lies on the top; a scaled bed lifts by its scaled height");
{
  const t = tbl("f1", "tbl-rect", 0, 0, { arranged: true });
  const placed = [on("f-bed", "bed", "f1"), on("f-runner", "flower-runner", "f1"), { ...on("f-scaled", "bed", "f1"), scale: 1.2 }];
  const spots = dressingSpots(t, placed.slice(0, 2));
  check(!spotOf(spots, "f-runner")?.inBed, "a flower runner laid down the bed is not lifted into it (its fall is measured from the top)");
  const scaledSpots = dressingSpots(t, [placed[2], on("f-centre", "centre", "f1")]);
  check(spotOf(scaledSpots, "f-centre")?.inBed?.heightMm === 360, `in a bed scaled 1.2, an item stands on 1.2 x its height (got ${spotOf(scaledSpots, "f-centre")?.inBed?.heightMm})`);
  const items = new Map<string, Placed>();
  class Spy extends SceneCollector {
    override item(id: string, tag: NodeTag, build: ItemBuild, at: Transform, extra?: Parameters<SceneCollector["item"]>[4]) {
      items.set(id, { x: at.at.x, y: at.at.y, z: at.at.z, build });
      super.item(id, tag, build, at, extra);
    }
  }
  tableNodes({ doc: { calibration: { mmPerUnit: 1 }, tables: [t], placements: [placed[2], on("f-centre", "centre", "f1")] }, author: true }, new Spy(), () => 0);
  standsAmong(items, "f-centre", "f-scaled", 360, "…and among the scaled bed's heads in the room", 1.2);
  const runnerRoom = new Map<string, Placed>();
  class RunnerSpy extends SceneCollector {
    override item(id: string, tag: NodeTag, build: ItemBuild, at: Transform, extra?: Parameters<SceneCollector["item"]>[4]) {
      runnerRoom.set(id, { x: at.at.x, y: at.at.y, z: at.at.z, build });
      super.item(id, tag, build, at, extra);
    }
  }
  tableNodes({ doc: { calibration: { mmPerUnit: 1 }, tables: [t], placements: placed.slice(0, 2) }, author: true }, new RunnerSpy(), () => 0);
  check(near(runnerRoom.get("f-runner")?.z, TABLE_H), `…and lies on the top in the room (z ${runnerRoom.get("f-runner")?.z})`);
}

console.log("the dressing overlay draws a block in one order: its one bed over every runner");
{
  // The review's probe: a runner on every member, the block's one bed (drawn by r1), r2's centrepiece.
  // Drawn member by member it went r1's runner, the bed, r2's runner (over the bed), the centrepiece.
  const r1 = tbl("r1", "tbl-rect", 0, 3600, { groupId: "row" });
  const r2 = tbl("r2", "tbl-rect", 2400, 3600, { groupId: "row" });
  const placements = [on("o-run1", "runner", "r1"), on("o-bed1", "bed", "r1"), on("o-run2", "runner", "r2"), on("o-bed2", "bed", "r2"), on("o-c2", "centre", "r2")];
  const chipsOf = (id: string) => placements.filter((p) => p.tableId === id);
  const members = [r1, r2].map((table) => ({ table, chips: chipsOf(table.id) }));
  const order = blockDressingSpots(members, dressBlockOf([r1, r2], r1, chipsOf)).map((x) => x.spot.p.id);
  check(order.join() === "o-run1,o-run2,o-bed1,o-c2", `every runner, then the block's one bed, then the items (got ${order.join(", ")})`);
}

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\ncheck:table-bed-items ok");
