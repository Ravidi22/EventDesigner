// WHAT THE CLIENT'S SCREEN DOES TO AN OPEN ITEM, as actions of the drawing (EVE-212, spec 2026-12-28
// §4.2). It makes only what the filter (./filter.ts) keeps: an item is one plain thing, a cloth is changed
// and never doubled, and a block of tables is dressed as the one table it is.
//
// Pure but for the primed catalog. Checked with the filter: `npm run check:client-openable`.
import { anchorOf } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";
import type { Action, RetypedTable } from "@/lib/design-document/actions";
import { isLoose, isPlainItem } from "@/lib/design-document/item-delta";
import { defaultVariantId } from "@/lib/studio/catalog-resolver";
import type { DesignDocumentContent, DesignTable, Placement, Point } from "@/lib/design-document/types";

/** What a table takes from its catalog row — the studio's own rule (studio-screen tableFields). */
export function tableFields(product: Product): RetypedTable {
  const d = product.dimensions;
  const seats = Number(product.categoryFields?.seats);
  return {
    type: product.name,
    variantId: defaultVariantId(product),
    ...(d.diameterMm ? { diameterMm: d.diameterMm } : { widthMm: d.widthMm ?? 0, depthMm: d.depthMm ?? 0 }),
    ...(seats > 0 ? { seats } : {}),
  };
}

export type RowOf = (variantId: string) => Product | undefined;

/** May the client take hold of this one? What is open, and stands by itself. */
export function isTheirs(p: Placement, rowOf: RowOf, open: ReadonlySet<string>): boolean {
  const row = rowOf(p.variantId);
  return !!row && row.category !== "chairs" && open.has(row.id) && isLoose(p);
}

const isCloth = (p: Product | undefined) => !!p && anchorOf(p) === "table";

/** A table, or every table of the block it is part of. */
export function blockOf(doc: DesignDocumentContent, table: DesignTable): DesignTable[] {
  return table.groupId ? doc.tables.filter((t) => t.groupId === table.groupId) : [table];
}

export const clothOf = (doc: DesignDocumentContent, tableId: string, rowOf: RowOf): Placement | undefined => doc.placements.find((p) => p.tableId === tableId && isCloth(rowOf(p.variantId)));

interface Edit {
  doc: DesignDocumentContent;
  /** The studio's drawing the proposal is made against. */
  base: DesignDocumentContent;
  rowOf: RowOf;
  open: ReadonlySet<string>;
  newId: () => string;
}

/** `p` as another row. The old row's typed size goes with it, but for a carpet's, which is the room's; so
 *  does its typed height. One of a copy the client made is laid anew: a copy is only ever the studio's own
 *  things (added-table.ts). */
export function swapItem({ doc, base, newId }: Edit, p: Placement, to: { variantId: string; product: Product }, stretch: boolean, sameRow: boolean): Action[] {
  if (p.variantId === to.variantId) return [];
  const studios = base.placements.some((x) => x.id === p.id);
  if (!studios && !isPlainItem(p)) {
    const plain: Placement = { id: newId(), variantId: to.variantId, layer: p.layer, quantity: 1, scale: 1, rotation: p.tableId ? 0 : p.rotation, position: p.tableId ? { x: 0, y: 0 } : p.position, ...(p.tableId ? { tableId: p.tableId } : {}), ...(p.over ? { over: p.over } : {}) };
    return doc.placements.some((x) => x.id === p.id) ? [{ type: "removePlacement", id: p.id }, { type: "addPlacement", placement: plain }] : [];
  }
  return [
    { type: "setPlacementVariant", id: p.id, variantId: to.variantId },
    ...(p.sizeMm && !stretch && !sameRow ? [{ type: "resizePlacement" as const, id: p.id, sizeMm: null }] : []),
    ...(p.heightMm !== undefined && !sameRow ? [{ type: "setPlacementHeight" as const, id: p.id, heightMm: null }] : []),
  ];
}

/** Dress `tables` in this cloth: the one each wears changed, and a bare one given it. The studio's own
 *  cloth taken off and another laid is that cloth changed, which is how a proposal can say it. */
export function layCloth(edit: Edit, tables: readonly DesignTable[], to: { variantId: string; product: Product }): Action[] {
  const { doc, base, rowOf, open, newId } = edit;
  return tables.flatMap((t): Action[] => {
    const worn = clothOf(doc, t.id, rowOf);
    if (worn) return isTheirs(worn, rowOf, open) ? swapItem(edit, worn, to, false, rowOf(worn.variantId)?.id === to.product.id) : [];
    const was = clothOf(base, t.id, rowOf);
    if (was) return isTheirs(was, rowOf, open) ? [{ type: "addPlacement", placement: { ...was, variantId: to.variantId } }] : [];
    return [{ type: "addPlacement", placement: { id: newId(), variantId: to.variantId, layer: "table", quantity: 1, scale: 1, rotation: 0, tableId: t.id, position: { x: 0, y: 0 } } }];
  });
}

/** The tables that are the same table as this one: its row, or before tables had rows, its name. */
export function tablesLike(doc: DesignDocumentContent, table: DesignTable, rowOf: RowOf): DesignTable[] {
  const kind = (t: DesignTable) => (t.variantId ? rowOf(t.variantId)?.id : undefined) ?? `type:${t.type}`;
  return doc.tables.filter((t) => kind(t) === kind(table));
}

/** "לכל השולחנות כמו זה": each of those tables has this item where it has one of its kind, and is given one
 *  where it has none. A block counts as one table: its own first member takes it. */
export function likeOnEvery(edit: Edit, p: Placement, product: Product): Action[] {
  const { doc, rowOf, open, newId } = edit;
  const table = doc.tables.find((t) => t.id === p.tableId);
  if (!table) return [];
  const to = { variantId: p.variantId, product };
  const others = tablesLike(doc, table, rowOf).filter((t) => t.id !== table.id && !(t.groupId && t.groupId === table.groupId));
  if (isCloth(product)) return layCloth(edit, others, to);
  const done = new Set<string>();
  return others.flatMap((t): Action[] => {
    if (t.groupId && done.has(t.groupId)) return [];
    if (t.groupId) done.add(t.groupId);
    const ids = new Set(blockOf(doc, t).map((x) => x.id));
    const kin = doc.placements.filter((x) => x.tableId !== undefined && ids.has(x.tableId) && rowOf(x.variantId)?.category === product.category && isTheirs(x, rowOf, open) && !isCloth(rowOf(x.variantId)));
    if (kin.length) return kin.flatMap((x) => swapItem(edit, x, to, false, rowOf(x.variantId)?.id === product.id));
    return [{ type: "addPlacement", placement: { id: newId(), variantId: p.variantId, layer: "table", quantity: 1, scale: 1, rotation: 0, tableId: t.id, position: { x: 0, y: 0 } } }];
  });
}

/** A new item where it was let go. `table`: what is under that point. Null = it cannot stand there. */
export function placeItem(edit: Edit, to: { variantId: string; product: Product }, at: Point, table: DesignTable | undefined, hangAt: (item: Placement, p: Point) => Point): { actions: Action[]; id: string | null } | null {
  const { layer } = to.product;
  if (layer === "table") {
    if (!table) return null;
    if (isCloth(to.product)) return { actions: layCloth(edit, blockOf(edit.doc, table), to), id: null };
    const id = edit.newId();
    return { id, actions: [{ type: "addPlacement", placement: { id, variantId: to.variantId, layer, quantity: 1, scale: 1, rotation: 0, tableId: table.id, position: { x: 0, y: 0 } } }] };
  }
  const id = edit.newId();
  const plain: Placement = { id, variantId: to.variantId, layer, quantity: 1, scale: 1, rotation: 0, position: at };
  if (layer !== "ceiling" || !table) return { id, actions: [{ type: "addPlacement", placement: plain }] };
  return { id, actions: [{ type: "addPlacement", placement: { ...plain, position: hangAt(plain, table.position), over: table.id } }] };
}
