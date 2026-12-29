// npm run check:dressing-units — the self-check of ./dressing-units.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { primeCatalog } from "@/lib/catalog/storage";
import { carriedDressing, unitsOf } from "./dressing-units";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const tbl: Product = { id: "tbl-u", name: "שולחן 240×120", category: "tables", layer: "floor", dimensions: { widthMm: 2400, depthMm: 1200, heightMm: 750 }, categoryFields: { seats: 8 }, styleTags: [], variants: [] };
const garden: Product = { id: "garden-u", name: "גינה", category: "flowers", layer: "table", dimensions: { widthMm: 400, depthMm: 400, heightMm: 250 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "rect", content: "none", arrangement: { bed: {} } } as Product["appearance"] };
primeCatalog([tbl, garden]);

const table = (id: string, number: number, x: number, y: number, groupId: string): DesignTable => ({ id, type: "rect", number, position: { x, y }, rotation: 0, seats: 8, variantId: "tbl-u", groupId });
const bed = (id: string, tableId: string): Placement => ({ id, variantId: "garden-u", layer: "table", quantity: 1, tableId, position: { x: 0, y: 0 }, rotation: 0, scale: 1 });

// A block of two tables dressed with ONE garden each (drawn as one bed along the block), carried onto
// another block of two: each target member gets ITS bed, not just the one the block's drawn spot stood on.
const doc: DesignDocumentContent = {
  calibration: { mmPerUnit: 1 },
  tables: [table("a", 1, 0, 0, "g1"), table("b", 2, 2400, 0, "g1"), table("c", 3, 0, 6000, "g2"), table("d", 4, 2400, 6000, "g2")],
  placements: [bed("ba", "a"), bed("bb", "b")],
  groups: [{ id: "g1", number: 1 }, { id: "g2", number: 2 }],
};
const units = unitsOf(doc);
const from = units.find((u) => u.key === "g:g1")!;
const to = units.find((u) => u.key === "g:g2")!;
const carried = carriedDressing(doc, from, to);
assert((carried.get("c")?.items.length ?? 0) === 1 && (carried.get("d")?.items.length ?? 0) === 1, "carrying a garden-dressed block: each member of the target gets its own bed");
console.log("dressing-units self-check passed");

// A SPREAD (EVE-210) is carried ONCE, as the spread it is — its count and layout — onto the member of
// the target at its own table's spot, never as sixteen copies of sixteen.
{
  primeCatalog([tbl, garden, { id: "tq", name: "טקילה", category: "vases", layer: "table", dimensions: { widthMm: 80, depthMm: 80, heightMm: 150 }, categoryFields: {}, styleTags: [], variants: [] }]);
  const spreadDoc: DesignDocumentContent = {
    ...doc,
    placements: [{ id: "s", variantId: "tq", layer: "table", quantity: 16, tableId: "b", position: { x: 0, y: 0 }, rotation: 0, scale: 1, spread: { kind: "scatter", edgeMm: 150 } }],
  };
  const u = unitsOf(spreadDoc);
  const out = carriedDressing(spreadDoc, u.find((x) => x.key === "g:g1")!, u.find((x) => x.key === "g:g2")!);
  const all = [...out.values()].flatMap((e) => e.items);
  assert(all.length === 1 && all[0].quantity === 16 && all[0].spread?.kind === "scatter" && all[0].spread.edgeMm === 150, "a spread is carried once, with its count, layout and area");
  assert((out.get("d")?.items.length ?? 0) === 1, "…onto the target member at its own table's spot (b → d)");
}
console.log("dressing-units: the spread is carried once");
