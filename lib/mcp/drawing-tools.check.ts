// npm run check:mcp-drawing — the tools that change what is already drawn (EVE-224): tables edited,
// numbered, joined and turned, items edited, one table arranged and its design given to others, the
// venue's fixtures, composites, and a block moved, dressed and taken off as the one table it is. Each
// plan is run on a small room and applied with the studio's own reducer.
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { FIXTURE_PRODUCTS } from "@/lib/scene/fixture";
import { tableNumber } from "@/lib/design-document/groups";
import { emptyStructure, type StructureFeature } from "@/lib/venues/structure";
import type { ResolvedZone } from "@/lib/venues/zone";
import type { Action } from "@/lib/design-document/actions";
import { inCatalog } from "./catalog-scope";
import { summarize } from "./catalog-view";
import { applied, type Planned } from "./design-change";
import { venueView } from "./event-view";
import type { EventScope } from "./event-read";
import { designOf } from "./event-read";
import { planDress, planMove, planPlace, planRemove } from "./tools-design";
import { planApplyDesign, planArrange } from "./tools-dressing";
import { planFixtures } from "./tools-fixtures";
import { planEditItems } from "./tools-items";
import { fitPicture, pointsTo, readTurn } from "./sketch-fit";
import { planSketch, type SketchInput } from "./tools-sketch";
import { planDrawRug, planDrawStage, type DrawStageInput } from "./tools-stages";
import { planEditTables, planGroup, planNumbers, planTurn } from "./tools-tables";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const table = (id: string, number: number, x: number, y: number, over: Partial<DesignTable> = {}): DesignTable => ({ id, number, position: { x, y }, rotation: 0, type: "שולחן עגול 180", variantId: "table-round", diameterMm: 1800, seats: 10, ...over });
const long = (id: string, number: number, x: number, y: number, over: Partial<DesignTable> = {}) => table(id, number, x, y, { type: "שולחן מלבן 240×120", variantId: "table-rect", diameterMm: undefined, widthMm: 2400, depthMm: 1200, seats: 8, ...over });
const item = (id: string, variantId: string, over: Partial<Placement> = {}): Placement => ({ id, variantId, layer: "table", position: { x: 0, y: 0 }, rotation: 0, scale: 1, quantity: 1, ...over });

const variant = (p: Product, id: string, name: string): Product => ({ ...p, variants: [...p.variants, { id, name } as Product["variants"][number]] });
const by = (id: string) => FIXTURE_PRODUCTS.find((p) => p.id === id)!;
const design: Product = {
  ...by("arrangement"), id: "design", name: "עיצוב ורוד", category: "composites", variants: [], appearance: undefined,
  composition: { tables: [], groups: [], frame: { widthMm: 1800, depthMm: 1800, round: true }, placements: [item("d1", "v-arr-blush"), item("d2", "v-candle-gold", { position: { x: 400, y: 0 } })] },
} as unknown as Product;
const composite: Product = {
  ...by("bar-straight"), id: "head-set", name: "שולחן כבוד", category: "composites", variants: [], appearance: undefined,
  composition: { tables: [long("p1", 1, -1200, 0, { groupId: "g" }), long("p2", 1, 1200, 0, { groupId: "g" })], groups: [{ id: "g", number: 1 }], placements: [item("p3", "v-arr-blush", { tableId: "p1", position: { x: 1200, y: 0 } })] },
} as unknown as Product;
const PRODUCTS: Product[] = [
  ...FIXTURE_PRODUCTS.map((p) => (p.id === "arrangement" ? variant(p, "v-arr-white", "לבן") : p)),
  { ...by("vase"), id: "vase-tall", name: "אגרטל גבוה", variants: [{ id: "v-tall", name: "שקוף" }] } as unknown as Product,
  design,
  composite,
];

const room = {
  zone: { id: "h", venueId: "v", name: "אולם", kind: "hall", source: { kind: "polygon", points: [] }, ceilingHeightMm: 6000, createdAt: 0 },
  boundary: [{ x: 0, y: 0 }, { x: 24000, y: 0 }, { x: 24000, y: 16000 }, { x: 0, y: 16000 }], areaM2: 384,
} as unknown as ResolvedZone;
const bar = { id: "bar", kind: "bar", label: "בר המתחם", x: 21000, y: 14000, widthMm: 2000, depthMm: 600, movable: true } as unknown as StructureFeature;
const pillar = { id: "pillar", kind: "column", label: "עמוד", x: 12000, y: 14000, widthMm: 400, depthMm: 400 } as unknown as StructureFeature;

// A head table of two (its block shows 1), and six rounds in two rows.
const DOC = {
  calibration: { mmPerUnit: 1 },
  tables: [
    long("a", 1, 4000, 2000, { groupId: "g1" }), long("b", 7, 6400, 2000, { groupId: "g1" }),
    table("t2", 2, 3000, 7000), table("t3", 3, 8000, 7000), table("t4", 4, 13000, 7000),
    table("t5", 5, 3000, 12000), table("t6", 6, 8000, 12000),
  ],
  groups: [{ id: "g1", number: 1 }],
  placements: [
    item("cloth", "v-cloth-plum", { tableId: "t2" }), item("arr", "v-arr-blush", { tableId: "t2" }), item("candle", "v-candle-gold", { tableId: "t2" }),
    item("chand", "v-chand-gold", { layer: "ceiling", position: { x: 18000, y: 3000 } }),
    item("sofa", "sofa", { layer: "floor", position: { x: 18000, y: 8000 } }),
    item("chair", "v-chair-ivory", { layer: "floor", position: { x: 18000, y: 12000 } }),
  ],
  exceptions: [],
} as unknown as DesignDocumentContent;

const scope = (doc = DOC): EventScope =>
  ({ event: { id: "e", venueId: "v", clientName: "נועה", zoneIds: ["h"] }, stored: null, doc, products: PRODUCTS, plan: { zones: [room], all: [room], mmPerUnit: 1, layoutTables: [], structure: { ...emptyStructure(), features: [bar, pillar] } } }) as unknown as EventScope;

/** A plan, and the drawing after it. */
function run(plan: (s: EventScope) => Planned, doc = DOC) {
  const s = scope(doc);
  const r = inCatalog(PRODUCTS, () => plan(s) as never) as Planned;
  if ("error" in r) return { error: r.error as string, doc, answer: {} as Record<string, unknown> };
  return { error: "", doc: inCatalog(PRODUCTS, () => applied(doc, r.actions) as never) as DesignDocumentContent, answer: r.answer };
}
const good = (r: ReturnType<typeof run>, what: string) => {
  assert(r.error === "", `${what}${r.error ? ` (refused: ${r.error})` : ""}`);
  return r.doc;
};
const refusedWith = (r: ReturnType<typeof run>, what: string) => assert(r.error !== "" && /[א-ת]/.test(r.error), what);
const T = (d: DesignDocumentContent, id: string) => d.tables.find((t) => t.id === id)!;
const P = (d: DesignDocumentContent, id: string) => d.placements.find((p) => p.id === id)!;
const on = (d: DesignDocumentContent, id: string) => d.placements.filter((p) => p.tableId === id);

// ── what is read ──
{
  const view = designOf(scope());
  assert(view.tables.filter((t) => t.number === 1).length === 2 && !view.tables.some((t) => t.number === 7), "a joined table reads the number its block shows, never the one hidden under it");
  assert(view.tables.find((t) => t.id === "t2")!.items.every((i) => "fromMiddleCm" in i || i.id === "cloth"), "what stands on a table says where, from its middle");
  assert(view.venueFixtures?.length === 1 && view.venueFixtures[0].fixtureId === "bar", "only the venue's movable fixtures are listed as such");
}

// ── tables ──
{
  const d = good(run((s) => planEditTables(s, { tables: { numbers: [1] }, changes: { seats: 20 } })), "a block's seats are set for the whole block");
  assert((T(d, "a").seats ?? 0) + (T(d, "b").seats ?? 0) === 20, "…and shared out between its tables");
  const e = good(run((s) => planEditTables(s, { tables: { numbers: [2] }, changes: { productId: "table-rect", heightCm: 90, colour: "#aabbcc" } })), "a table is swapped, raised and coloured in one call");
  assert(T(e, "t2").variantId === "table-rect" && T(e, "t2").heightMm === 900 && T(e, "t2").number === 2 && on(e, "t2").length === 3 && !T(e, "t2").diameterMm, "…keeping its number and everything on it, with the new row's size");
  const r = good(run((s) => planEditTables(s, { tables: { numbers: [6] }, changes: { reserve: true } })), "a table is made a reserve table");
  refusedWith(run((s) => planEditTables(s, { tables: { numbers: [6] }, changes: { seats: 4 } }), r), "…and no longer answers to a number");
  refusedWith(run((s) => planEditTables(s, { tables: { numbers: [2] }, changes: { productId: "sofa" } })), "a table is swapped for a table only");
  refusedWith(run((s) => planEditTables(s, { tables: { numbers: [2, 99] }, changes: { seats: 4 } })), "one table that is not there: nothing changes");
  refusedWith(run((s) => planEditTables(s, { tables: { all: true, numbers: [2] }, changes: { seats: 4 } })), "two ways of naming tables at once: refused");
}
{
  const d = good(run((s) => planNumbers(s, { numbers: [{ table: 2, number: 3 }, { table: 3, number: 2 }] })), "two tables swap numbers");
  assert(T(d, "t2").number === 3 && T(d, "t3").number === 2, "…both of them");
  refusedWith(run((s) => planNumbers(s, { numbers: [{ table: 2, number: 3 }] })), "a number another table keeps is refused");
  const b = good(run((s) => planNumbers(s, { numbers: [{ table: 1, number: 9 }] })), "a block takes a number");
  assert(tableNumber(b, T(b, "a")) === 9 && tableNumber(b, T(b, "b")) === 9, "…as one table");
  const o = good(run((s) => planNumbers(s, { inOrder: { corner: "bottom-left" } })), "the room is numbered in order");
  assert(new Set(o.tables.map((t) => tableNumber(o, t))).size === 6, "…each table its own number, the block one");
}
{
  const j = good(run((s) => planGroup(s, { action: "join", tableNumbers: [3, 4] })), "two tables are joined");
  assert(!!T(j, "t3").groupId && T(j, "t3").groupId === T(j, "t4").groupId && tableNumber(j, T(j, "t4")) === 3, "…into one, with the lower number");
  const u = good(run((s) => planGroup(s, { action: "split", tableNumbers: [1] })), "a block is taken apart");
  assert(!T(u, "a").groupId && !T(u, "b").groupId && T(u, "a").number !== T(u, "b").number, "…into tables with a number each");
  refusedWith(run((s) => planGroup(s, { action: "join", tableNumbers: [3], ids: ["arr"] })), "what stands on a table is not joined to another");
  refusedWith(run((s) => planGroup(s, { action: "split", tableNumbers: [3] })), "a lone table is not taken apart");
}
{
  const d = good(run((s) => planTurn(s, { tableNumbers: [1], toDegrees: 90 })), "a block is turned");
  assert(T(d, "a").rotation === 90 && T(d, "b").rotation === 90 && Math.abs(T(d, "a").position.x - T(d, "b").position.x) <= 1 && Math.abs(Math.abs(T(d, "a").position.y - T(d, "b").position.y) - 2400) <= 1, "…as one body about its middle");
  const m = good(run((s) => planTurn(s, { ids: ["sofa"], mirror: "side_to_side" })), "an item is mirrored");
  assert(P(m, "sofa").position.x === 18000, "…on its own spot");
}

// ── items ──
{
  const d = good(run((s) => planEditItems(s, { items: [{ itemId: "arr", shade: "לבן", vase: { productId: "vase-tall" } }, { itemId: "chand", hangCm: 320, overTable: 1 }] })), "an arrangement is recoloured and stood in a vase, a chandelier hung over a table");
  assert(P(d, "arr").variantId === "v-arr-white" && P(d, "arr").vessel === "v-tall", "…the vase kept as its own row, so it is packed");
  assert(P(d, "chand").hangHeightMm === 3200 && P(d, "chand").over === "a" && Math.abs(P(d, "chand").position.x - 5200) <= 1, "…over the middle of the block");
  const c = good(run((s) => planEditItems(s, { items: [{ itemId: "chair", chairRows: { rows: 4, perRow: 10 } }, { itemId: "sofa", countsAsSeats: false }] })), "a chair becomes rows, a sofa stops counting");
  assert(P(c, "chair").quantity === 40 && P(c, "sofa").notSeating === true, "…forty chairs, and no seats on the sofa");
  const w = good(run((s) => planEditItems(s, { items: [{ itemId: "candle", productId: "lamp" }] })), "an item is swapped for another of its kind");
  assert(P(w, "candle").variantId === "lamp" && P(w, "candle").tableId === "t2", "…on the same table");
  refusedWith(run((s) => planEditItems(s, { items: [{ itemId: "candle", productId: "sofa" }] })), "a candlestick never becomes a sofa");
  refusedWith(run((s) => planEditItems(s, { items: [{ itemId: "sofa", hangCm: 200 }] })), "what stands on the floor has no hang height");
  refusedWith(run((s) => planEditItems(s, { items: [{ itemId: "candle", vase: { productId: "vase-tall" } }] })), "only an arrangement stands in a vase");
  refusedWith(run((s) => planEditItems(s, { items: [{ itemId: "arr", vase: { productId: "lamp" } }] })), "…and only a vase is one");
}

// ── one table arranged, and its design given to others ──
{
  const r = run((s) => planArrange(s, { table: 2, positions: [{ itemId: "arr", xCm: -40, yCm: 0 }] }));
  const d = good(r, "one thing is put at its place on a table");
  const items = (r.answer.items as { itemId: string; fromMiddleCm: { x: number; y: number } }[]).filter((i) => i.itemId === "arr");
  assert(items[0].fromMiddleCm.x === -40 && items[0].fromMiddleCm.y === 0, "…and reads back there");
  const before = designOf(scope()).tables.find((t) => t.id === "t2")!.items.find((i) => i.id === "candle") as unknown as { fromMiddleCm: { x: number } };
  const after = designOf(scope(d)).tables.find((t) => t.id === "t2")!.items.find((i) => i.id === "candle") as unknown as { fromMiddleCm: { x: number } };
  assert(before.fromMiddleCm.x === after.fromMiddleCm.x, "…while what was not named stays where it was drawn");
  const off = run((s) => planArrange(s, { table: 2, positions: [{ itemId: "arr", xCm: 500, yCm: 0 }] }));
  assert(off.error === "" && Math.abs((off.answer.items as { itemId: string; fromMiddleCm: { x: number } }[]).find((i) => i.itemId === "arr")!.fromMiddleCm.x) <= 90, "a place off the table is kept on its top");
  good(run((s) => planArrange(s, { table: 2, layout: "row" })), "a table is laid in a row");
  assert(!T(good(run((s) => planArrange(s, { table: 2, layout: "automatic" }), d), "…and back to the automatic layout"), "t2").arranged, "…by Eve's own rule again");
  refusedWith(run((s) => planArrange(s, { table: 2, positions: [{ itemId: "cloth", xCm: 0, yCm: 0 }] })), "a cloth has no place of its own");
  refusedWith(run((s) => planArrange(s, { table: 3, positions: [{ itemId: "arr", xCm: 0, yCm: 0 }] })), "an item of another table is refused");

  const g = good(run((s) => planApplyDesign(s, { fromTable: 2, mode: "replace", tables: { numbers: [1, 3] } }), d), "a table's design goes on a round and on a block");
  assert(on(g, "t3").length === 3, "the round wears all of it");
  assert([...on(g, "a"), ...on(g, "b")].filter((p) => p.variantId === "v-cloth-plum").length === 2 && [...on(g, "a"), ...on(g, "b")].filter((p) => p.variantId === "v-arr-blush").length === 1, "the block wears a cloth on each half and ONE centrepiece");
  const z = good(run((s) => planApplyDesign(s, { fromTable: 2, mode: "replace", pattern: { rhythm: "every_other" } })), "…or by a rhythm in the room");
  const dressed = z.tables.filter((t) => t.id !== "t2" && on(z, t.id).length > 0).length;
  assert(dressed > 0 && dressed < 6, "…some of the tables, not all");
  assert(on(good(run((s) => planApplyDesign(s, { designId: "design", mode: "replace", tables: { numbers: [4] } })), "a saved design goes on a table"), "t4").length === 2, "…with both its pieces");
  refusedWith(run((s) => planApplyDesign(s, { designId: "head-set", mode: "replace", tables: { all: true } })), "a composite is no table design");
}

// ── a block and a composite as ONE thing ──
{
  // A chair is chosen in its shade, as a cloth is.
  const white = { ...by("chair"), id: "chair-two", variants: [{ id: "v-chair-black", name: "שחור" }, { id: "v-chair-white", name: "לבן" }] } as unknown as Product;
  const seated = (chairShade?: string) => inCatalog([...PRODUCTS, white], () => planDress({ ...scope(DOC), products: [...PRODUCTS, white] } as EventScope, { tables: { numbers: [2] }, chair: "chair-two", ...(chairShade ? { chairShade } : {}) }));
  const chairSet = (x: Planned) => ("error" in x ? undefined : (x.actions as Action[]).find((q) => q.type === "setTableChair")) as { variantId?: string } | undefined;
  assert(chairSet(seated("לבן"))?.variantId === "v-chair-white" && chairSet(seated())?.variantId === "v-chair-black" && "error" in seated("סגול"), "a table gets its chair in the shade that was named, and a shade the chair has not is refused");
  const d = good(run((s) => planDress(s, { tables: { all: true }, items: [{ productId: "arrangement" }, { productId: "cloth" }, { productId: "chandelier" }] })), "the room is dressed");
  const block = [...on(d, "a"), ...on(d, "b")];
  assert(block.filter((p) => p.variantId === "v-arr-blush").length === 1 && block.filter((p) => p.variantId === "v-cloth-plum").length === 2, "a block gets one centrepiece and a cloth on each table");
  assert(d.placements.filter((p) => p.layer === "ceiling" && (p.over === "a" || p.over === "b")).length === 1, "…and one chandelier");
  const m = good(run((s) => planMove(s, { moves: [{ tableNumber: 1, atCm: { x: 1500, y: 300 } }] })), "a block is moved by its number");
  assert(T(m, "b").position.x - T(m, "a").position.x === 2400 && Math.abs((T(m, "a").position.x + T(m, "b").position.x) / 2 - 15000) <= 1, "…whole, its middle at the point");
  assert(P(good(run((s) => planMove(s, { moves: [{ itemId: "chand", atCm: { x: 800, y: 700 } }] })), "a chandelier is moved over a table"), "chand").over === "t3", "…and hangs over it");
  refusedWith(run((s) => planMove(s, { moves: [{ tableNumber: 1, atCm: { x: 300, y: 700 } }] })), "a block is not moved onto another table");
  assert(good(run((s) => planRemove(s, { tableNumbers: [1] })), "a block is taken off").tables.length === 5, "…both its tables");

  const r = run((s) => planPlace(s, { productId: "head-set", count: 1, layout: "at", at: [{ xCm: 1900, yCm: 500 }] }));
  const c = good(r, "a composite is put down whole");
  const cid = c.composites?.[0]?.id;
  const parts = c.tables.filter((t) => t.compositeId === cid);
  assert(!!cid && parts.length === 2 && c.placements.filter((p) => parts.some((t) => t.id === p.tableId)).length === 1 && tableNumber(c, parts[0]) === 7, "…its tables one block with the next free number, its centrepiece on it");
  const cm = good(run((s) => planMove(s, { moves: [{ itemId: parts[0].id, atCm: { x: 1500, y: 300 } }] }), c), "it is moved by any part");
  assert(cm.tables.filter((t) => t.compositeId === cid).every((t) => t.position.y === 3000), "…whole");
  const split = good(run((s) => planGroup(s, { action: "split", ids: [parts[0].id] }), c), "it is taken apart");
  assert(!split.composites?.length && split.tables.length === 9, "…into the things it is made of");
  refusedWith(run((s) => planPlace(s, { productId: "design", count: 1, layout: "center" })), "a table design is not put on the floor");
  refusedWith(run((s) => planPlace(s, { productId: "head-set", count: 9, layout: "grid" })), "more than fit: none are placed");
}

// ── the venue's fixtures ──
{
  const r = run((s) => planFixtures(s, { fixtures: [{ fixtureId: "bar", atCm: { x: 2000, y: 1000 }, toDegrees: 90 }] }));
  const d = good(r, "the venue's bar is moved for this event");
  const now = (r.answer.fixtures as { atCm: { x: number; y: number }; degrees: number }[])[0];
  assert(now.atCm.x === 2000 && now.atCm.y === 1000 && now.degrees === 90 && bar.x === 21000, "…to the point, turned, the venue itself as it was");
  const out = good(run((s) => planFixtures(s, { fixtures: [{ fixtureId: "bar", inRoom: false }] }), d), "it is taken out of the room");
  refusedWith(run((s) => planFixtures(s, { fixtures: [{ fixtureId: "bar", atCm: { x: 2000, y: 1000 } }] }), out), "…and not moved while it is out");
  good(run((s) => planFixtures(s, { fixtures: [{ fixtureId: "bar", inRoom: true }] }), out), "it is brought back");
  assert(!good(run((s) => planFixtures(s, { fixtures: [{ fixtureId: "bar", asInVenue: true }] }), d), "it goes back where the venue has it").features?.length, "…with nothing kept of the move");
  refusedWith(run((s) => planFixtures(s, { fixtures: [{ fixtureId: "pillar", inRoom: false }] })), "a pillar is the building's");
}

// ── tables read off a picture of a sketch (place_sketch_tables) ──
{
  // A page seen at an angle: room cm → picture, the sums the tool has to undo.
  const seen = (x: number, y: number) => {
    const w = 1 + x * 0.00012 + y * 0.0002;
    return { x: (100 + x * 0.4 + y * 0.05) / w, y: (80 + x * 0.03 + y * 0.45) / w };
  };
  const corners = [[0, 0], [2400, 0], [2400, 1600], [0, 1600]] as const;
  const fit = corners.map(([x, y]) => ({ picture: seen(x, y), roomCm: { x, y } }));
  const pairs = fit.map((f) => ({ picture: f.picture, room: f.roomCm }));
  const near = (a: { x: number; y: number } | null, x: number, y: number) => !!a && Math.hypot(a.x - x, a.y - y) < 1;
  const four = fitPicture(pairs);
  assert("at" in four && near(four.at(seen(1234, 567)), 1234, 567) && four.error < 0.01, "a photo taken at an angle is read back to the centimetre from four corners");
  const turned = fitPicture([{ picture: { x: 10, y: 10 }, room: { x: 2400, y: 1600 } }, { picture: { x: 250, y: 170 }, room: { x: 0, y: 0 } }]);
  assert("at" in turned && near(turned.at({ x: 10, y: 170 }), 2400, 0), "two points fit a sketch drawn the other way round");
  const three = fitPicture([{ picture: { x: 0, y: 0 }, room: { x: 0, y: 0 } }, { picture: { x: 100, y: 0 }, room: { x: 2400, y: 0 } }, { picture: { x: 0, y: 100 }, room: { x: 0, y: 1600 } }]);
  assert("at" in three && near(three.at({ x: 50, y: 50 }), 1200, 800), "three points fit a stretched one");
  assert("problem" in fitPicture([0, 1, 2, 3].map((i) => ({ picture: { x: i, y: i }, room: { x: i * 100, y: i * 100 } }))), "points on one line fit nothing");
  const swapped = [pairs[1], pairs[0], pairs[3], pairs[2]].map((p, i) => ({ picture: p.picture, room: pairs[i].room }));
  const mirror = fitPicture(swapped);
  assert("problem" in mirror && mirror.problem === "mirrored", "corners paired as in a mirror are told");
  assert(readTurn(183, 180) === 0 && readTurn(-87, 180) === 90 && readTurn(133, 180) === 135 && readTurn(92, 90) === 0 && readTurn(177, 180) === 0, "a turn is squared to the room when nearly so, else to the nearest 5");

  const drop = [{ x: 1600, y: -250 }, { x: 1600, y: 250 }, { x: -400, y: 1400 }, { x: -1600, y: 600 }, { x: -1600, y: -600 }, { x: -400, y: -1400 }];
  assert(pointsTo(drop) === 0 && pointsTo(drop.map((p) => ({ x: -p.x, y: -p.y }))) === 180 && pointsTo([{ x: 0, y: -900 }, { x: 900, y: 0 }, { x: -900, y: 0 }]) === -90 && pointsTo([{ x: 0, y: 0 }, { x: 240, y: 0 }, { x: 240, y: 120 }, { x: 0, y: 120 }]) === null, "a drop and a triangle point one way, a long table neither");

  const spot = (x: number, y: number, dx: number, dy: number) => ({ at: seen(x, y), edge: seen(x + dx, y + dy) });
  const empty = { ...DOC, tables: [], groups: [], placements: [] } as DesignDocumentContent;
  const good3: SketchInput = {
    zone: "אולם",
    fit,
    tables: [
      { productId: "table-round", number: 12, seats: 9, ...spot(600, 700, 90, 0) },
      { productId: "table-rect", number: 4, ...spot(1000, 700, 0, 120) },
      { productId: "table-rect", ...spot(1160, 700, 0, 120) },
    ],
  };
  const r = run((s) => planSketch(s, good3), empty);
  const d = good(r, "tables read off a sketch are placed");
  const at = (n: number) => d.tables.find((t) => t.number === n)!;
  assert(Math.hypot(at(12).position.x - 6000, at(12).position.y - 7000) < 20 && at(12).seats === 9, "…where the sketch has them, with its number and seats");
  assert(at(4).rotation === 90 && !!at(13), "…a long table turned as drawn, one with no number after the highest");
  // place_items lays them unturned, where these two would stand on each other: the case this tool was made for.
  refusedWith(run((s) => planPlace(s, { productId: "table-rect", count: 2, zone: "אולם", layout: "at", at: [{ xCm: 1000, yCm: 700 }, { xCm: 1160, yCm: 700 }] }), empty), "…two turned side by side, which place_items refuses");
  // One table of two long ones end to end: both pieces carry its number.
  const pair = run((s) => planSketch(s, { ...good3, tables: [{ productId: "table-rect", number: 5, ...spot(600, 300, 120, 0) }, { productId: "table-rect", number: 5, ...spot(842, 300, 120, 0) }] }), empty);
  const joined = good(pair, "pieces sent with one number are placed");
  assert(joined.tables.length === 2 && !!joined.tables[0].groupId && joined.tables[0].groupId === joined.tables[1].groupId && tableNumber(joined, joined.tables[1]) === 5 && pair.answer.placed === 1, "…as ONE table with that number");
  refusedWith(run((s) => planSketch(s, { ...good3, tables: [{ productId: "table-rect", number: 5, ...spot(600, 300, 120, 0) }, { productId: "table-rect", number: 5, ...spot(1500, 300, 120, 0) }] }), empty), "…but two apart with one number are a mistake");
  const small = run((s) => planSketch(s, { ...good3, tables: [{ productId: "table-round", ...spot(600, 700, 60, 0) }] }), empty);
  good(small, "a table drawn small is placed");
  const [told] = small.answer.tables as { onSketchCm: number; sizeOff?: string }[];
  assert(told.onSketchCm === 120 && !!told.sizeOff, "a table drawn at another size than its row is told");
  const pointed = { ...by("table-rect"), id: "table-drop", name: "שולחן טיפה", variants: [], dimensions: { widthMm: 3200, depthMm: 2800, heightMm: 750 }, appearance: { shape: "custom", outline: drop, content: "none" } } as unknown as Product;
  const withDrop = { ...scope(empty), products: [...PRODUCTS, pointed] } as EventScope;
  const drops = inCatalog(withDrop.products, () => planSketch(withDrop, { ...good3, tables: [{ productId: "table-drop", ...spot(500, 500, 160, 0) }, { productId: "table-drop", ...spot(1200, 500, -160, 0) }, { productId: "table-drop", ...spot(1900, 500, 0, 160) }] }) as never) as Planned;
  assert(!("error" in drops) && (drops.answer.tables as { degrees?: number }[]).map((t) => t.degrees ?? 0).join() === "0,180,90", "a drop-shaped table points where the sketch points it, never backwards");
  const wrong = inCatalog(PRODUCTS, () => planSketch(scope(empty), { ...good3, tables: [...good3.tables, { productId: "table-round", number: 12, ...spot(620, 720, 90, 0) }, { productId: "chair", number: 9, ...spot(2000, 300, 90, 0) }, { productId: "table-round", number: 8, ...spot(2380, 300, 90, 0) }] }) as never) as Planned;
  assert("error" in wrong && (wrong.problems as string[]).length === 3, "every problem is told at once: no such table, outside the zone, one on another");
  refusedWith(run((s) => planSketch(s, { ...good3, tables: [{ productId: "table-round", number: 2, ...spot(1900, 1300, 90, 0) }] })), "a number the plan already has is refused");
  refusedWith(run((s) => planSketch(s, { ...good3, tables: [{ productId: "table-round", number: 30, ...spot(800, 700, 90, 0) }] })), "…and a place where a table stands");

  const walls = { ...emptyStructure(), nodes: [{ id: "n1", x: 24000, y: 16000 }, { id: "n2", x: 0, y: 16000 }], walls: [{ id: "w", a: "n1", b: "n2", kind: "wall" }], entrances: [{ id: "e", wallId: "w", distanceMm: 7000, widthMm: 1800 }], features: [pillar] } as never;
  const v = venueView({ id: "v", name: "מתחם" }, { all: [room], structure: walls, mmPerUnit: 1 });
  assert(v.openings[0]?.kind === "door" && v.openings[0].atCm.x === 1700 && v.openings[0].atCm.y === 1600 && v.features[0].atCm?.x === 1200 && v.zones[0].outlineCm?.length === 4, "get_venue gives the corners, the door and the fixed features a sketch is fitted by");
}

// ── stages and carpets ──
{
  const empty = { ...DOC, tables: [], groups: [], placements: [] } as DesignDocumentContent;
  const rect = (x: number, y: number, widthCm: number, depthCm: number) => ({ kind: "rectangle" as const, atCm: { x, y }, widthCm, depthCm });
  const stage = (parts: DrawStageInput["parts"], over: Partial<DrawStageInput> = {}) => run((s) => planDrawStage(s, { parts, ...over }, { riserMm: 200 }), empty);
  const flat = stage([{ shape: rect(1200, 300, 976, 488), heightCm: 60 }], { front: "bottom", surfaceId: "rug", surfaceShade: "סגול" });
  const p = good(flat, "a straight stage is drawn").placements[0];
  assert(p.position.x === 12000 && p.position.y === 3000 && p.stage?.heightMm === 600 && p.stage.riserMm === 200 && p.stage.surfaceVariant === "v-rug-plum" && p.stage.skirtVariant === "v-skirt-black" && p.variantId === "deck-244x122", "…where it was asked for, at its height, carpeted, with the studio's own skirt and step");
  assert((flat.answer.decks as { count: number }[])[0].count === 16 && flat.answer.areaM2 === 47.63, "…laid in sixteen decks of the catalog");
  const front = p.stage!.outline[p.stage!.front];
  const t = (p.rotation * Math.PI) / 180;
  assert(Math.round(p.position.y + front.x * Math.sin(t) + front.y * Math.cos(t)) === 5440, "…its front to the side the audience is on");

  // The stage of a real event: a low border, two wings, a strip behind them and three round steps down to the floor.
  const many = stage([
    { shape: rect(300, 800, 400, 900), heightCm: 40 },
    { shape: rect(2000, 800, 400, 900), heightCm: 40 },
    { shape: rect(1150, 1350, 2100, 200), heightCm: 60 },
    { shape: { kind: "half_round", atCm: { x: 1150, y: 1250 }, widthCm: 600, bulges: "top" }, heightCm: 20 },
    { shape: { kind: "half_round", atCm: { x: 1150, y: 1250 }, widthCm: 480, bulges: "top" }, heightCm: 40 },
    { shape: { kind: "half_round", atCm: { x: 1150, y: 1250 }, widthCm: 360, bulges: "top" }, heightCm: 60 },
  ]);
  const s = good(many, "a stage of several heights is drawn").placements;
  assert(s.length === 1 && s[0].stage?.heightMm === 200 && (many.answer.heightsCm as number[]).join() === "20,40,60", "…as ONE stage: the lowest its base, the rest levels on it");
  const top = s[0].stage!.levels!.filter((l) => l.heightMm === 600);
  assert(Math.min(...top[0].outline.map((q) => q.y)) - Math.min(...s[0].stage!.outline.map((q) => q.y)) > 0, "…its steps toward the room");
  assert(top.length === 1 && !!top[0].smooth?.length, "…what touches at one height is one level, its round side still round");

  // A wing reaching half over a lower one: the decks of the lower stop where the higher begins.
  const over = stage([{ shape: rect(600, 400, 976, 488), heightCm: 20 }, { shape: rect(600, 888, 976, 488), heightCm: 40 }, { shape: rect(600, 644, 488, 488), heightCm: 60 }]);
  const levels = good(over, "parts that overlap are drawn").placements[0].stage!.levels!;
  assert(levels.length === 2 && (over.answer.decks as { count: number }[]).reduce((n, d) => n + d.count, 0) <= 32, "…and no deck is counted under another");

  const edge = stage([{ shape: rect(100, 300, 400, 300), heightCm: 40 }]);
  refusedWith(edge, "a part outside the zone is refused");
  refusedWith(stage([{ shape: rect(400, 300, 400, 300), heightCm: 40 }, { shape: rect(1600, 300, 400, 300), heightCm: 40 }]), "two that do not touch are two stages");
  refusedWith(stage([{ shape: rect(1200, 300, 976, 488), heightCm: 60 }], { surfaceId: "chair" }), "a chair covers no stage");
  const none = { ...scope(empty), products: PRODUCTS.filter((x) => x.category !== "stage-decks" && x.category !== "stages") } as EventScope;
  const bare = inCatalog(none.products, () => planDrawStage(none, { parts: [{ shape: rect(1200, 300, 976, 488), heightCm: 60 }] }));
  assert("error" in bare, "with no decks in the catalog there is nothing to build it of");

  const round = run((x) => planDrawRug(x, { productId: "rug", shade: "סגול", shape: { kind: "ellipse", atCm: { x: 1200, y: 800 }, widthCm: 640, depthCm: 640 } }), empty);
  const r = good(round, "a round carpet is laid").placements[0];
  assert(r.layer === "floor" && r.variantId === "v-rug-plum" && r.sizeMm?.widthMm === 6400 && r.outline?.length === 4 && Math.abs(Number(round.answer.areaM2) - 32.17) < 0.05, "…to its size, its m² a circle's");
  const plain = good(run((x) => planDrawRug(x, { productId: "rug", shape: rect(1200, 800, 600, 300) }), empty), "a straight one is laid").placements[0];
  assert(!plain.outline && plain.sizeMm?.widthMm === 6000 && plain.sizeMm.depthMm === 3000, "…as the rectangle the studio draws");
  const carved = good(run((x) => planDrawRug(x, { productId: "rug", shape: rect(1200, 800, 300, 300), print: "medallion" }), empty), "Eve's own medallion is laid").placements[0];
  assert(carved.print?.url === "/prints/medallion.webp", "…printed on it");
  refusedWith(run((x) => planDrawRug(x, { productId: "rug", shape: rect(1200, 800, 300, 300), onStage: true }), empty), "a rug for a stage where none stands is refused");
  const whole = run((x) => planDrawRug(x, { productId: "rug", shape: { kind: "zone" } }), empty);
  good(whole, "a whole zone is carpeted");
  // The room stands on its carpet, and a table on a stage when somebody says where.
  const carpeted = { ...empty, placements: good(whole, "…").placements } as DesignDocumentContent;
  const dropped = run((x) => planPlace(x, { productId: "table-round", count: 1, layout: "at", at: [{ xCm: 1200, yCm: 800 }] }), carpeted);
  assert(good(dropped, "a table is placed on the carpet").tables.length === 1, "…where it was asked for");
  assert(good(run((x) => planPlace(x, { productId: "table-round", count: 4, layout: "grid" }), carpeted), "a grid of tables too").tables.length === 4, "…all four");
  const onStage = { ...empty, placements: p ? [p] : [] } as DesignDocumentContent;
  good(run((x) => planPlace(x, { productId: "table-round", count: 1, layout: "at", at: [{ xCm: 1200, yCm: 300 }] }), onStage), "a table stands on a stage at a point that was named");
  // …and is drawn on it, whichever of the two came first.
  const orders = (d: DesignDocumentContent) => ({ table: d.tables[0].order ?? 0, stage: d.placements[0].order ?? 1_000_000 });
  const after = orders(good(run((x) => planPlace(x, { productId: "table-round", count: 1, layout: "at", at: [{ xCm: 1200, yCm: 300 }] }), onStage), "…"));
  assert(after.table > after.stage, "a table placed on a stage is drawn on the stage");
  const under = orders(good(run((x) => planDrawStage(x, { parts: [{ shape: rect(1200, 300, 976, 488), heightCm: 60 }] }, { riserMm: 200 }), { ...empty, tables: [table("t1", 1, 12000, 3000)] } as DesignDocumentContent), "a stage is drawn under a table"));
  assert(under.table > under.stage, "…and the table stays in sight");
  const aside = { ...onStage, tables: [table("t1", 1, 12000, 8000)] } as DesignDocumentContent;
  const carried = orders(good(run((x) => planMove(x, { moves: [{ tableNumber: 1, atCm: { x: 1200, y: 300 } }] }), aside), "a table is moved onto a stage"));
  assert(carried.table > carried.stage, "…and drawn on it");
  const round2 = { ...empty, placements: [r], tables: [table("t1", 1, 2000, 1400)] } as DesignDocumentContent;
  good(run((x) => planMove(x, { moves: [{ itemId: r.id, atCm: { x: 400, y: 400 } }] }), round2), "a carpet is moved past the tables");
  assert(whole.answer.areaM2 === 384, "…wall to wall");
  refusedWith(run((x) => planDrawRug(x, { productId: "sofa", shape: { kind: "zone" } }), empty), "a sofa is no carpet");

  const banana = { ...by("table-rect"), id: "banana", dimensions: { diameterMm: 6500, widthMm: 3250, depthMm: 3250, heightMm: 750 }, appearance: { shape: "arc", arc: { sweepDeg: 90, bandMm: 1000 } } } as unknown as Product;
  const told = summarize(banana, { seesMoney: false }).arc;
  assert(told?.sweepDegrees === 90 && told.bandCm === 100 && !summarize(by("table-rect"), { seesMoney: false }).arc, "a curved table says how much of its ring it is");
}

console.log("drawing tools: ok");
