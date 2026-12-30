// npm run check:client-start - what a client may start from (./layouts.ts, EVE-212, spec 2026-12-28 §3.3,
// §4.4): every start is a drawing the portal's own filter keeps whole, and the studio decides it whole.
import { primeCatalog } from "@/lib/catalog/storage";
import type { Product } from "@/lib/catalog/types";
import { changeRows, diffDocuments, mergeChanges, splitsLayout } from "@/lib/design-document/delta";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { EMPTY_PLAN, type EventPlan } from "@/lib/events/plan";
import { describeRow } from "@/lib/proposals/describe";
import type { StructureFeature } from "@/lib/venues/structure";
import { isOpenFor, NO_ACCESS, type TemplateOffer } from "./access";
import { clientProposal, leftBehind } from "./filter";
import { emptyHall, lacksLongTable, plainTables, startLayouts, withStartLayout, type LayoutSource } from "./layouts";

const assert = (ok: unknown, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log("  ok   " + what);
};
const row = (id: string, name: string, category: string, layer: Product["layer"], more: Partial<Product> = {}): Product =>
  ({ id, name, category, layer, dimensions: { widthMm: 500, depthMm: 500 }, categoryFields: {}, styleTags: [], variants: [{ id: `${id}-v`, name: "" }], ...more }) as unknown as Product;
const ROWS: Product[] = [
  row("round", "עגול 180", "tables", "table", { dimensions: { diameterMm: 1800 }, categoryFields: { seats: 12 } } as unknown as Partial<Product>),
  row("knight", "אבירים 240", "tables", "table", { dimensions: { widthMm: 2400, depthMm: 1000 }, categoryFields: { seats: 10 } } as unknown as Partial<Product>),
  row("vase", "אגרטל", "centerpieces", "table"),
  row("gold", "כיסא זהב", "chairs", "floor"),
  row("sofa", "ספה", "sofas", "floor"),
  row("bar", "בר", "bars", "floor"),
  row("lamp", "נברשת", "chandeliers", "ceiling"),
];
primeCatalog(ROWS);
const T = (n: number, x: number, y: number, more: Partial<DesignTable> = {}): DesignTable => ({ id: `t${n}`, type: "עגול 180", variantId: "round-v", number: n, position: { x, y }, rotation: 0, diameterMm: 1800, seats: 10, chairVariantId: "gold-v", ...more });
const P = (id: string, variantId: string, layer: Placement["layer"], x: number, y: number, more: Partial<Placement> = {}): Placement => ({ id, variantId, layer, quantity: 1, position: { x, y }, rotation: 0, scale: 1, ...more });
const base: DesignDocumentContent = {
  calibration: { mmPerUnit: 1 },
  tables: [T(1, 4000, 4000, { seated: 9, locked: true }), T(2, 8000, 4000), T(3, 12000, 4000, { chairVariantId: undefined }), T(4, 16000, 4000, { groupId: "g" }), T(5, 17800, 4000, { groupId: "g" })],
  groups: [{ id: "g", number: 4 }],
  placements: [
    P("v1", "vase-v", "table", 300, 0, { tableId: "t1", heightMm: 300 }),
    P("v2", "vase-v", "table", 300, 0, { tableId: "t2", heightMm: 300 }),
    P("l1", "lamp-v", "ceiling", 4000, 4000, { over: "t1" }),
    P("l2", "lamp-v", "ceiling", 8000, 4000, { over: "t2" }),
    P("s", "sofa-v", "floor", 24000, 14000),
    P("b", "bar-v", "floor", 26000, 14000),
  ],
};
const hall = [{ x: 0, y: 0 }, { x: 28000, y: 0 }, { x: 28000, y: 18000 }, { x: 0, y: 18000 }];
const feature = (id: string, x: number, number: number): StructureFeature => ({ id, kind: "table", label: "", x, y: 9000, widthMm: 1800, depthMm: 1800, shape: "circle", table: { name: "עגול 180", number, seats: 12 } }) as unknown as StructureFeature;
const plan: EventPlan = { ...EMPTY_PLAN, access: "granted", zones: [{ zone: { id: "z", capacity: { seated: 300 } }, boundary: hall }] as unknown as EventPlan["zones"], layoutTables: [5000, 9000, 13000].map((x, i) => feature(`f${i}`, x, i + 1)) };
let n = 0;
const newId = () => `new${++n}`;
const offer: TemplateOffer = { styles: ["grid", "staggered", "long-rows", "venue", "saved"], tableIds: ["round", "knight"], gapMm: 1500, reserve: 1, savedSketchIds: ["s1"] };
const saved = [{ id: "s1", name: "חתונת קיץ", tables: plainTables([T(1, 6000, 9000, { seated: 3 }), T(2, 10000, 9000), T(3, 14000, 9000, { variantId: "gone" })]) }, { id: "s2", name: "לא הוצעה", tables: plainTables([T(1, 6000, 9000)]) }];
const src: LayoutSource = { offer, plan, base, products: ROWS, guests: 120, saved, newId };

const layouts = startLayouts(src);
assert(layouts.map((l) => l.key).join(" ") === "grid:round grid:knight staggered:round staggered:knight long-rows:knight venue saved:s1", `every style offered, and only a saved sketch that was: ${layouts.map((l) => l.key).join(" ")}`);
const grid = layouts[0];
assert(grid.fits === 13 && grid.tables[0].seats === 10 && grid.tables[0].chairVariantId === "gold-v" && grid.table === "עגול 180", "tables laid as the drawing has them: its places and its chairs");
assert(grid.tables.every((t) => t.seated === undefined && !t.locked) && grid.tables.filter((t) => t.reserve).length === 1, "…nobody seated, none pinned, one in reserve");
assert(layouts.find((l) => l.style === "saved")!.warnings.includes("שולחנות שאינם בקטלוג לא נכללו"), "a table of a row the studio no longer has is left out, and said");
assert(saved[0].tables.every((t) => t.seated === undefined), "of a saved sketch's table, nothing about who sat there");

const tables = ROWS.filter((p) => p.category === "tables");
const access = { ...NO_ACCESS, openCategories: ["sofas"] };
for (const rules of [undefined, { products: ROWS, open: (p: Product) => isOpenFor(p, access) }])
  for (const l of layouts) {
    const draft = withStartLayout(base, l, ROWS, newId);
    const kept = clientProposal(base, draft, tables, draft, false, rules);
    if (leftBehind(base, draft, kept)) throw new Error(`FAIL: the filter took something of ${l.key}`);
    const numbers = (d: DesignDocumentContent) => d.tables.map((t) => `${t.id}:${t.number}`).sort().join();
    if (numbers(kept) !== numbers(draft)) throw new Error(`FAIL: ${l.key} was numbered again: ${numbers(kept)} / ${numbers(draft)}`);
    const worn = (d: DesignDocumentContent) => d.placements.filter((p) => p.tableId || p.over).length;
    if (worn(kept) !== worn(draft)) throw new Error(`FAIL: the dressing of ${l.key}`);
    if (l.table === "עגול 180" && worn(draft) !== l.tables.length * 2) throw new Error("FAIL: every round is dressed as the drawing's are");
    if (l.table === "אבירים 240" && worn(draft) !== 0) throw new Error("FAIL: a table the drawing has none of is bare");
    const rows = changeRows(diffDocuments(base, kept, { items: true }), base);
    if (rows.length !== 1 || rows[0].layout?.from !== 5 || rows[0].layout.to !== l.fits) throw new Error(`FAIL: ${l.key} is one decision: ${rows.length}`);
    const merged = mergeChanges(base, base, kept, { items: true });
    if (merged.conflicts.length || merged.renumbered.length || merged.doc.tables.length !== l.fits) throw new Error(`FAIL: approving ${l.key}`);
    if (!merged.doc.placements.some((p) => p.id === "b") || (merged.doc.groups ?? []).length) throw new Error("FAIL: the floor stays, the old block does not");
  }
assert(true, "every layout goes through the filter whole, numbers and dressing too, is one row, and merges clean");

{
  const draft = withStartLayout(base, grid, ROWS, newId);
  const changes = diffDocuments(base, draft, { items: true });
  const words = describeRow(changeRows(changes, base)[0], base, draft, (v) => ROWS.find((p) => p.variants[0].id === v)?.name);
  assert(words.title === "פריסה חדשה של השולחנות" && words.detail.includes("13") && words.detail.includes("במקום") && words.detail.includes("אגרטל"), `said in one line: ${words.detail}`);
  const keys = changes.map((c) => c.key);
  assert(splitsLayout(changes, base, keys.slice(0, 3), keys.slice(3)) && !splitsLayout(changes, base, keys, []) && !splitsLayout(changes, base, [], keys), "half of it cannot be approved");
  const moved = { ...base, tables: base.tables.map((t) => ({ ...t, position: { x: t.position.x + 500, y: t.position.y } })) };
  assert(!splitsLayout(diffDocuments(base, moved, { items: true }), base, ["table:t1"], ["table:t2"]), "ordinary changes are still answered one by one");
}
{
  const isOpen = (p: Product) => isOpenFor(p, access);
  const draft = emptyHall(base, isOpen);
  const kept = clientProposal(base, draft, tables, draft, false, { products: ROWS, open: isOpen });
  assert(draft.tables.length === 0 && draft.placements.map((p) => p.id).sort().join() === "b,l1,l2", "an empty hall: no tables, the open sofa gone, the closed bar and what hangs stay");
  assert(!leftBehind(base, draft, kept) && kept.placements.length === 3 && kept.tables.length === 0, "…and the filter keeps it so");
}
assert(lacksLongTable({ ...src, offer: { ...offer, tableIds: ["round"] } }) && !lacksLongTable(src), "long rows with no long table is said");
assert(startLayouts({ ...src, offer: { ...offer, styles: ["grid"], tableIds: [] } }).map((l) => l.key).join() === "grid:round", "with no table chosen, the drawing's own kind");
assert(startLayouts({ ...src, plan: { ...plan, zones: [] } }).length === 0, "no zone, no layouts");
{
  const many = startLayouts({ ...src, guests: 2000, offer: { ...offer, styles: ["grid"], tableIds: ["round"], gapMm: 1200, reserve: 0 } })[0];
  const t0 = performance.now();
  const draft = withStartLayout(base, many, ROWS, newId);
  const t1 = performance.now();
  clientProposal(base, draft, tables, draft, false);
  console.log(`  ${many.fits} of ${many.wanted} tables: drafted in ${Math.round(t1 - t0)}ms, filtered in ${Math.round(performance.now() - t1)}ms`);
  assert(many.warnings.length === 2, "too many guests: said twice, for the floor and for the room");
}
console.log("client-start ok");
