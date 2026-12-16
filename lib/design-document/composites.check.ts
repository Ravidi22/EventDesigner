// npm run check:composites — the self-check of ./composites.ts and of a composite placed as ONE thing
// end to end (EVE-125): the selection, the reducer and its undo, the clipboard, the packing list and
// the quote. Kept beside it so it never ships in the browser bundle (EVE-54).
import type { DesignDocumentContent, DesignTable, Placement } from "./types";
import type { Composition } from "../catalog/types";
import { apply, dispatch, initHistory, undo } from "./actions";
import { expandToGroups } from "./groups";
import { compositeMembers, partsKey, pruneComposites, soleCompositeId, splitComposites, tagComposite, taggedOf } from "./composites";
import { copySelection, pasteInto } from "../studio/clipboard";
import { clipOf, fromSelection } from "../catalog/composition";
import { packingList, type ItemLookup } from "../outputs/aggregate";
import { quoteSections } from "../outputs/quote-sections";
import type { QuoteLookup } from "../outputs/quote";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("  ok  ", m);
};

// ── the catalog: a HEAD TABLE SET — two rectangles pushed into one block, ten chairs round each, a
//    lamp on each, and a bar beside them ──────────────────────────────────────────────────────────
const table = (id: string, x: number, extra: Partial<DesignTable> = {}): DesignTable => ({
  id,
  type: "שולחן מלבן 240×120",
  number: 1,
  position: { x, y: 0 },
  rotation: 0,
  widthMm: 2400,
  depthMm: 1200,
  seats: 10,
  variantId: "tbl-rect",
  chairVariantId: "macao",
  ...extra,
});
const item = (id: string, variantId: string, extra: Partial<Placement> = {}): Placement => ({
  id,
  variantId,
  layer: "floor",
  quantity: 1,
  position: { x: 0, y: 2000 },
  rotation: 0,
  scale: 1,
  ...extra,
});
const recipe: Composition = {
  tables: [table("t1", -1200, { groupId: "g0" }), table("t2", 1200, { groupId: "g0" })],
  placements: [
    item("l1", "lamp", { layer: "table", tableId: "t1", position: { x: 0, y: 0 } }),
    item("l2", "lamp", { layer: "table", tableId: "t2", position: { x: 0, y: 0 } }),
    item("b1", "bar"),
  ],
  groups: [{ id: "g0" }],
};
const price: Record<string, { cat: string; price?: number }> = {
  "tbl-rect": { cat: "tables", price: 100 },
  macao: { cat: "chairs", price: 20 },
  lamp: { cat: "centerpieces", price: 300 },
  bar: { cat: "bars", price: 5000 },
  roses: { cat: "flower-arrangements", price: 80 },
  "head-set": { cat: "composites", price: 9000 },
  "free-set": { cat: "composites" },
};
const compositions: Record<string, Composition> = { "head-set": recipe, "free-set": recipe };
const quoteLookup: QuoteLookup = (id) =>
  price[id] ? { label: id, productId: id, categoryId: price[id].cat, categoryLabel: price[id].cat, categoryOrder: 0, unitPrice: price[id].price, composition: compositions[id] } : undefined;
const itemLookup: ItemLookup = (id) =>
  price[id] ? { productName: id, variantLabel: id, categoryId: price[id].cat, categoryLabel: price[id].cat, categoryOrder: 0, composition: compositions[id] } : undefined;
const chairOf = (t: DesignTable) => t.chairVariantId;

// ── placing it: a paste, tagged as one placed composite (what studio-screen's dropProduct does) ──
let n = 0;
const newId = () => `id${++n}`;
const pasted = pasteInto(clipOf(recipe), { dx: 10000, dy: 5000, firstNumber: 1, newId });
const tagged = { ...tagComposite(pasted, "c1"), composites: [{ id: "c1", productId: "head-set" }] };
assert(tagged.tables.every((t) => t.compositeId === "c1"), "every pasted table is the composite's");
assert(tagged.placements.filter((p) => !p.tableId).every((p) => p.compositeId === "c1"), "…and every item standing on the floor");
assert(tagged.placements.filter((p) => p.tableId).every((p) => p.compositeId === undefined), "an item on a table is NOT tagged — it rides its table");

const empty: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [], placements: [] };
let doc = [
  ...tagged.tables.map((t) => ({ type: "addTable" as const, table: t })),
  ...tagged.placements.map((p) => ({ type: "addPlacement" as const, placement: p })),
  ...tagged.groups.map((g) => ({ type: "group" as const, groupId: g.id, refs: tagged.tables.filter((t) => t.groupId === g.id).map((t) => ({ kind: "table" as const, id: t.id })) })),
  {
    type: "composite" as const,
    id: "c1",
    productId: "head-set",
    refs: [...tagged.tables.map((t) => ({ kind: "table" as const, id: t.id })), ...tagged.placements.filter((p) => p.compositeId).map((p) => ({ kind: "placement" as const, id: p.id }))],
  },
].reduce(apply, empty);
// A loose table beside it, with a centrepiece of its own.
doc = apply(apply(doc, { type: "addTable", table: table("loose", 0, { chairVariantId: undefined, seats: 8 }) }), { type: "addPlacement", placement: item("lr", "roses", { layer: "table", tableId: "loose", position: { x: 0, y: 0 } }) });
assert(doc.composites?.length === 1 && doc.composites[0].productId === "head-set", "the document holds ONE placed composite, naming its row");
const [ta, tb] = doc.tables.filter((t) => t.compositeId === "c1");
assert(!!ta.groupId && ta.groupId === tb.groupId, "its two tables are still ONE block inside it");

// ── selecting: one part is the whole of it, block and all ──────────────────────────────────────
const bar = doc.placements.find((p) => p.variantId === "bar")!;
const all = expandToGroups(doc, [{ kind: "placement", id: bar.id }]);
assert(all.length === 3 && all.some((r) => r.id === ta.id) && all.some((r) => r.id === tb.id), "clicking the bar selects both tables too");
assert(expandToGroups(doc, [{ kind: "table", id: tb.id }]).length === 3, "…and clicking one table of the block selects the bar");
assert(expandToGroups(doc, [{ kind: "table", id: "loose" }]).length === 1, "a loose table is left alone");
assert(soleCompositeId(doc, all) === "c1", "the whole selection IS the composite");
assert(soleCompositeId(doc, all.slice(0, 2)) === undefined, "…half of it is not");
assert(soleCompositeId(doc, [...all, { kind: "table", id: "loose" }]) === undefined, "…nor it and something else");

// ── what it is made of now ─────────────────────────────────────────────────────────────────────
const members = compositeMembers(doc, "c1");
assert(members.tables.length === 2 && members.placements.length === 3, "its members: two tables, the bar, and the lamps riding the tables");
assert(taggedOf(doc, "c1").placements.length === 1, "…of which only the bar is tagged");
assert(partsKey(members) === partsKey(recipe), "placed, it is made of exactly what the catalog row is");

// ── the packing list: ONE row of the composite, its parts under it ─────────────────────────────
const packed = packingList(doc, itemLookup, undefined, chairOf);
const row = packed.flatMap((g) => g.rows).find((r) => r.variantId === "head-set");
assert(row?.quantity === 1, "packed as one head-set");
const part = (name: string) => row?.parts?.find((p) => p.label === name)?.quantity;
assert(part("tbl-rect") === 2 && part("lamp") === 2 && part("bar") === 1 && part("macao") === 20, "…with what is in it listed under it, its chairs among them");
const loosePacked = packed.flatMap((g) => g.rows);
assert(loosePacked.find((r) => r.variantId === "tbl-rect")?.quantity === 1, "its tables are not counted again — only the loose one is");
assert(!loosePacked.some((r) => r.variantId === "lamp" || r.variantId === "bar" || r.variantId === "macao"), "nor its lamps, its bar or its chairs");

// ── the quote: ONE line at the row's own price ─────────────────────────────────────────────────
const lines = (d: DesignDocumentContent) => quoteSections(d, { lookup: quoteLookup, chairOf: (t) => t.chairVariantId ?? "macao" }).flatMap((s) => s.lines.map((l) => ({ ...l, section: s.key })));
const quoted = lines(doc);
const line = quoted.find((l) => l.variantId === "head-set");
assert(!!line && line.section === "floor" && line.quantity === 1 && line.unitPrice === 9000 && line.lineTotal === 9000, "quoted as one line on the floor, at its package price");
assert(!!line?.detail && line.detail.includes("20 × macao") && !line.detail.includes("tbl-rect"), "…saying what it includes, its tables aside");
assert(!quoted.some((l) => l.variantId === "lamp" || l.variantId === "bar"), "its lamps and bar are on no other line");
assert(quoted.filter((l) => l.section === "chairs").map((l) => l.quantity).join() === "8", "its 20 chairs are not in the chairs section — only the loose table's 8");
assert(quoted.some((l) => l.variantId === "roses" && l.section.startsWith("kit:")), "the loose table's kit is untouched");

// A row with no package price: what its parts add up to.
const free = { ...doc, composites: [{ id: "c1", productId: "free-set" }] };
const sum = 2 * 100 + 20 * 20 + 2 * 300 + 5000;
assert(lines(free).find((l) => l.variantId === "free-set")?.unitPrice === sum, `no package price — the parts' sum (${sum})`);

// A second copy: the same line, ×2.
const copied = copySelection(doc, all, () => false);
assert(copied.composites?.length === 1, "a copy of the whole composite carries it");
const second = pasteInto(copied, { dx: 0, dy: 8000, firstNumber: 9, newId });
assert(second.composites?.[0].id !== "c1" && second.composites?.[0].productId === "head-set", "pasted, it is ANOTHER composite of the same row");
assert(second.tables.every((t) => t.compositeId === second.composites![0].id), "…its parts tagged with the new one");
let two = [
  ...second.tables.map((t) => ({ type: "addTable" as const, table: t })),
  ...second.placements.map((p) => ({ type: "addPlacement" as const, placement: p })),
  ...second.composites!.map((c) => ({
    type: "composite" as const,
    id: c.id,
    productId: c.productId,
    refs: [...second.tables.map((t) => ({ kind: "table" as const, id: t.id })), ...second.placements.filter((p) => p.compositeId).map((p) => ({ kind: "placement" as const, id: p.id }))],
  })),
].reduce(apply, doc);
assert(lines(two).find((l) => l.variantId === "head-set")?.quantity === 2 && lines(two).find((l) => l.variantId === "head-set")?.lineTotal === 18000, "two copies: one line, ×2");
const half = copySelection(doc, [{ kind: "placement", id: bar.id }], () => false);
assert((half.composites ?? []).length === 0 && half.placements.every((p) => !p.compositeId), "half a composite copies as the loose thing it is");

// Changed: a lamp taken off one copy's table — still the row, a lamp cheaper, on a line of its own.
const lampOfSecond = two.placements.find((p) => p.variantId === "lamp" && second.tables.some((t) => t.id === p.tableId))!;
two = apply(two, { type: "removePlacement", id: lampOfSecond.id });
const changed = lines(two).filter((l) => l.variantId === "head-set");
assert(changed.length === 2, "a changed copy is a line of its own");
assert(changed.some((l) => l.unitPrice === 9000) && changed.some((l) => l.unitPrice === 8700), "…at the package price less the lamp (8,700)");
assert(new Set(changed.map((l) => l.key)).size === 2, "…under a key of its own");

// ── breaking it apart ──────────────────────────────────────────────────────────────────────────
let h = dispatch(initHistory(doc), { type: "uncomposite", id: "c1" });
const apart = h.present;
assert(!apart.composites?.length && apart.tables.every((t) => !t.compositeId) && apart.placements.every((p) => !p.compositeId), "״פירוק״: the row goes, and every tag with it");
assert(apart.tables.filter((t) => t.groupId === ta.groupId).length === 2, "…the block inside it stays a block");
assert(expandToGroups(apart, [{ kind: "placement", id: bar.id }]).length === 1, "…and the bar is a thing on its own");
assert(!lines(apart).some((l) => l.variantId === "head-set"), "the quote no longer has the composite's line");
assert(lines(apart).some((l) => l.variantId === "bar") && lines(apart).some((l) => l.variantId === "lamp"), "…its parts are quoted one by one");
const apartPacked = packingList(apart, itemLookup, undefined, chairOf).flatMap((g) => g.rows);
assert(apartPacked.find((r) => r.variantId === "tbl-rect")?.quantity === 3 && apartPacked.find((r) => r.variantId === "macao")?.quantity === 20, "…and packed one by one");
h = undo(h);
assert(h.present.composites?.[0]?.id === "c1" && soleCompositeId(h.present, all) === "c1", "Ctrl+Z puts it back together");

// ── pruned when its parts go ────────────────────────────────────────────────────────────────────
let gone = apply(doc, { type: "removePlacement", id: bar.id });
assert(gone.composites?.length === 1, "one part deleted: still the composite (what is left of it)");
gone = apply(apply(gone, { type: "removeTable", id: ta.id }), { type: "removeTable", id: tb.id });
assert(!gone.composites?.length, "every tagged part deleted: the row goes too");
assert(pruneComposites({ ...empty, tables: [table("x", 0, { compositeId: "ghost" })] }).tables[0].compositeId === undefined, "a tag naming no placed composite is let go");

// ── a row gone from the catalog is counted as its parts ────────────────────────────────────────
const orphan = { ...doc, composites: [{ id: "c1", productId: "deleted-row" }] };
assert(splitComposites(orphan, (id) => !!compositions[id]).composites.length === 0, "a composite whose row is gone is not split out");
assert(lines(orphan).some((l) => l.variantId === "bar"), "…and is quoted as its parts");

// ── saved as a new composite: the parts, never a composite inside one ──────────────────────────
const saved = fromSelection(copySelection(doc, all, () => false), { minX: 7000, minY: 4000, maxX: 13000, maxY: 8000 });
assert([...saved.tables, ...saved.placements].every((x) => !x.compositeId), "a composite saved off the sketch carries no placed composite's tag");

console.log("composites self-check passed");
