// THE FILTER every client proposal goes through (EVE-225): what of a drawing a client sent, or a stored
// proposal, may be kept. One pure function for all three doors: the client's save, the client's send, and
// the studio reading a sent one, so a row stored before a rule existed is held to it too.
//
// `npm run check:delta` runs it whole. The merge underneath (lib/design-document/delta.ts) copies only the
// fields of the aspects it applies, and an added table's dressing off the base drawing (added-table.ts).
import { anchorOf } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";
import { finite } from "@/lib/design-document/added-table";
import { addedCopy, extrasOf } from "@/lib/design-document/item-delta";
import { diffDocuments, mergeChanges, type DocChange, withoutTypedSeated } from "@/lib/design-document/delta";
import { dropStrayReserve } from "@/lib/design-document/groups";
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import { withStudioTables } from "./studio-tables";

/** A client may add at most this many tables in one proposal — a hall, not a stress test. */
const MAX_ADDED_TABLES = 200;
/** …and this many items, over all its tables and its floor. */
const MAX_ADDED_ITEMS = 300;

/** What of the studio's items this event's client may touch (EVE-212, ./access.ts). */
export interface ItemRules {
  /** The studio's whole catalog, archived rows too. */
  products: readonly Product[];
  open: (product: Product) => boolean;
}

/** Every row by the ids a placement can name it with (a row with no shades is placed under its own). */
export function byVariant(products: readonly Product[]): Map<string, Product> {
  const out = new Map<string, Product>();
  for (const p of products) {
    out.set(p.id, p);
    for (const v of p.variants) out.set(v.id, p);
  }
  return out;
}

/** The one cover of its table, which a table wears one of: never moved, and never a second. */
const isCloth = (p: Product | undefined) => !!p && anchorOf(p) === "table";

/** The rows a change to an item is about: what it is, and what it becomes. */
export function rowsOfChange(c: DocChange, rows: ReadonlyMap<string, Product>): (Product | undefined)[] {
  if (c.kind === "placement") return [...(c.before ? [rows.get(c.before.variantId)] : []), ...(c.after && (c.op === "add" || c.aspects.includes("variant")) ? [rows.get(c.after.variantId)] : [])];
  if (c.kind === "table" && c.aspects.includes("chair")) return [rows.get(c.after?.chairVariantId ?? "")];
  return [];
}

/** The changes that were open when they were sent and are not now: the studio decides them, told so. */
export function closedChanges(changes: readonly DocChange[], { products, open }: ItemRules): string[] {
  const rows = byVariant(products);
  return changes.filter((c) => rowsOfChange(c, rows).some((p) => !p || !open(p))).map((c) => c.key);
}

/** May this change to an item be kept? A chair is a table's, never an item a client sets on the floor. */
function itemKept(c: Extract<DocChange, { kind: "placement" }>, base: DesignDocumentContent, rows: ReadonlyMap<string, Product>, open: ItemRules["open"]): boolean {
  const [was, becomes] = [c.before && rows.get(c.before.variantId), c.after && rows.get(c.after.variantId)];
  const mine = (p: Product | undefined): p is Product => !!p && p.category !== "chairs" && open(p);
  if (c.op === "remove") return mine(was);
  if (c.op === "add") {
    if (!mine(becomes) || becomes.layer !== c.after!.layer) return false;
    // A table that had a cloth has its cloth changed, not another laid on it.
    return !isCloth(becomes) || !base.placements.some((p) => p.tableId === c.after!.tableId && isCloth(rows.get(p.variantId)));
  }
  if (!mine(was)) return false;
  if (c.aspects.includes("variant") && !(mine(becomes) && becomes.category === was.category && isCloth(becomes) === isCloth(was))) return false;
  if (!c.aspects.includes("position")) return true;
  // On a table it may go to another table, and nothing comes off one or goes up on one.
  return !isCloth(was) && (c.before!.tableId === undefined) === (c.after!.tableId === undefined) && (c.after!.over === undefined || c.before!.layer === "ceiling");
}

/** The chairs a client may put round a table: an open row's, or what the drawing's own tables have. */
function withAllowedChairs(base: DesignDocumentContent, sent: DesignDocumentContent, rows: ReadonlyMap<string, Product>, open: ItemRules["open"]): DesignDocumentContent {
  const was = new Map(base.tables.map((t) => [t.id, t]));
  const worn = new Set(base.tables.map((t) => t.chairVariantId));
  const may = (id: unknown) => {
    const p = typeof id === "string" ? rows.get(id) : undefined;
    return !!p && p.category === "chairs" && open(p);
  };
  return {
    ...sent,
    tables: sent.tables.map((t) => {
      const b = was.get(t.id);
      if (b ? b.chairVariantId === t.chairVariantId : worn.has(t.chairVariantId)) return t;
      if (may(t.chairVariantId)) return t;
      const { chairVariantId: _c, ...rest } = t;
      void _c;
      return b?.chairVariantId ? { ...rest, chairVariantId: b.chairVariantId } : rest;
    }),
  };
}

/** The things of a list that are things, each id once. A change is judged and applied by its table's id,
 *  so two entries under one id would be judged as one and applied as the other. */
function oncePerId<T extends { id: string }>(list: readonly T[]): T[] {
  const seen = new Set<string>();
  return list.filter((x) => {
    const id: unknown = (x as T | null)?.id;
    if (typeof id !== "string" || !id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** The parts of `raw` that can be read as a drawing at all. */
function readable(raw: DesignDocumentContent): DesignDocumentContent {
  const groups = Array.isArray(raw.groups) ? oncePerId(raw.groups).filter((g) => g.number === undefined || (finite(g.number) && g.number >= 0 && g.number <= 1e6)) : undefined;
  const { groups: _g, ...rest } = raw;
  void _g;
  return { ...rest, tables: oncePerId(raw.tables), placements: oncePerId(raw.placements), ...(groups ? { groups } : {}) };
}

/**
 * What of `raw` a client may keep, carried onto `base`: every table change the delta knows, minus a table
 * of a type that is not one of the studio's own.
 *
 * `rows`: the studio's `tables` rows, archived ones too. `chosen`: the proposal as it is stored — a type the
 * studio archived since the client chose it stays theirs. It only ever un-archives one of `rows`, so a
 * stored drawing nobody filtered can vouch for no other kind of thing.
 *
 * `listed`: the event has a guest list (EVE-213, lib/seating/listed.ts), so how many sit at a
 * table is the list's answer. A typed number is not carried in, nor one stored before there was a list.
 *
 * `rules`: the items open to this client. Absent = none, and only the tables are theirs.
 */
export function clientProposal(base: DesignDocumentContent, raw: DesignDocumentContent, rows: readonly Product[], chosen: DesignDocumentContent | undefined, listed: boolean, rules?: ItemRules): DesignDocumentContent {
  // A `reserve` flag without `unnumbered` names nothing (isReserveTable): it is not carried in.
  const drawn = readable(raw);
  const mine = rules ? byVariant(rules.products) : new Map<string, Product>();
  const open = rules?.open ?? (() => false);
  const items = !!rules;
  const held = dropStrayReserve(withStudioTables(base, listed ? withoutTypedSeated(base, drawn) : drawn, rows));
  const sent = rules ? withAllowedChairs(base, held, mine, open) : held;
  // A row with no variants is placed under its own id (defaultVariantId) — both count.
  const theirs = new Set(chosen?.tables.map((t) => t.variantId));
  const types = new Set<string | undefined>(rows.flatMap((p) => [p.id, ...p.variants.map((v) => v.id)].filter((id) => !p.archived || theirs.has(id))));
  // …or a type a TABLE of the drawing already is (an archived row, a table with no row) — never the row of
  // some other item of the drawing.
  for (const t of base.tables) types.add(t.variantId);
  let added = 0;
  let addedItems = 0;
  const covered = new Set<string>();
  const accept = diffDocuments(base, sent, { items })
    .filter((c) => {
      if (c.kind === "placement") {
        if (!itemKept(c, base, mine, open)) return false;
        if (c.op !== "add") return true;
        if (isCloth(mine.get(c.after!.variantId))) {
          if (covered.has(c.after!.tableId!)) return false;
          covered.add(c.after!.tableId!);
        }
        return ++addedItems <= MAX_ADDED_ITEMS;
      }
      if (c.kind === "group" || c.op === "remove") return true;
      if (!types.has(c.after?.variantId)) return false;
      return c.op !== "add" || ++added <= MAX_ADDED_TABLES;
    })
    .map((c) => c.key);
  return mergeChanges(base, base, sent, { accept, items }).doc;
}

/** The same table by another name: the studio renamed its row since, and the filter gave it the new one. */
const onlyRenamed = (c: DocChange): boolean =>
  c.kind === "table" &&
  c.op === "edit" &&
  c.aspects.every((a) => a === "type") &&
  (["variantId", "diameterMm", "widthMm", "depthMm"] as const).every((f) => c.before?.[f] === c.after?.[f]);

/** Did the filter leave behind anything the client would notice? Asked when a stored draft is sent, and
 *  when the studio opens a sent one. */
export function leftBehind(base: DesignDocumentContent, stored: DesignDocumentContent, kept: DesignDocumentContent): boolean {
  if (diffDocuments(kept, stored, { items: true }).some((c) => !onlyRenamed(c))) return true;
  const was = new Set(base.tables.map((t) => t.id));
  const worn = (d: DesignDocumentContent, t: DesignTable) => d.placements.filter((p) => p.tableId === t.id || p.over === t.id).length;
  return stored.tables.some((t) => {
    if (was.has(t.id)) return false;
    const k = kept.tables.find((x) => x.id === t.id);
    return !k || addedCopy(base, stored, t, extrasOf(base, stored, t)).missing || k.chairVariantId !== t.chairVariantId || worn(stored, t) !== worn(kept, k);
  });
}
