import type { DesignDocumentContent, DesignTable, PlacedComposite, Placement } from "./types";

// COMPOSITES PLACED AS ONE THING (EVE-125, 2026-12-16; PlacedComposite in ./types.ts).
//
// Placing a composite catalog row is still a paste (lib/catalog/composition.ts), but the pasted parts
// are TAGGED with one placed composite, and the plan remembers the row they came from. Selecting any
// of them selects all of them (./groups.ts expandToGroups), so the composite moves and turns as one;
// the packing list and the quote count it as the composite row, not as its parts; and breaking it
// apart (the reducer's "uncomposite") lets go of the row and leaves ordinary tables and items.
//
// This file is every question the rest of the app asks about that: what is in a composite NOW, which
// one a selection exactly is, what is left of a document once its composites are taken out to be
// counted as themselves, and how a document that lost a composite's last part lets go of it.
//
// Pure: no catalog, no React. `npm run check:composites`.

export interface CompositeRef {
  kind: "table" | "placement";
  id: string;
}

/** A placed composite's row, or undefined. */
export function placedComposite(doc: Pick<DesignDocumentContent, "composites">, id: string | undefined): PlacedComposite | undefined {
  return id ? doc.composites?.find((c) => c.id === id) : undefined;
}

/** What is TAGGED as a composite's own — the things that are selected with it. An item on one of its
 *  tables is not among them: it rides its table (and is selected through it). */
export function taggedOf(doc: Pick<DesignDocumentContent, "tables" | "placements">, id: string): { tables: DesignTable[]; placements: Placement[] } {
  return { tables: doc.tables.filter((t) => t.compositeId === id), placements: doc.placements.filter((p) => p.compositeId === id) };
}

/** Which composite each thing in a document IS part of: its own tag, else — for what rides something —
 *  the tag of what it rides: an item on a table (`tableId`), on a stage's banquette (`perch`), a carpet
 *  laid over a stage (`cover`). One walk, for every reader that splits a document by composite. */
function membership(doc: Pick<DesignDocumentContent, "tables" | "placements">): { table: Map<string, string>; placement: Map<string, string> } {
  const table = new Map<string, string>();
  for (const t of doc.tables) if (t.compositeId) table.set(t.id, t.compositeId);
  const tagged = new Map<string, string>();
  for (const p of doc.placements) if (p.compositeId) tagged.set(p.id, p.compositeId);
  const placement = new Map<string, string>();
  for (const p of doc.placements) {
    const c =
      p.compositeId ??
      (p.tableId !== undefined ? table.get(p.tableId) : undefined) ??
      (p.perch ? tagged.get(p.perch.stageId) : undefined) ??
      (p.cover?.stageId ? tagged.get(p.cover.stageId) : undefined);
    if (c) placement.set(p.id, c);
  }
  return { table, placement };
}

/** Everything that IS this composite now: its tagged tables and items, and what rides them — what the
 *  packing list and the quote count as the composite, and what the inspector says it is made of. */
export function compositeMembers(doc: Pick<DesignDocumentContent, "tables" | "placements">, id: string): { tables: DesignTable[]; placements: Placement[] } {
  const m = membership(doc);
  return { tables: doc.tables.filter((t) => m.table.get(t.id) === id), placements: doc.placements.filter((p) => m.placement.get(p.id) === id) };
}

/** The one composite a selection exactly is — every tagged thing of it and nothing else. What the
 *  inspector needs to show the composite's bar rather than a group's or a handful of things'. */
export function soleCompositeId(doc: Pick<DesignDocumentContent, "tables" | "placements" | "composites">, refs: readonly CompositeRef[]): string | undefined {
  if (refs.length === 0 || !doc.composites?.length) return undefined;
  const tagOf = (r: CompositeRef) => (r.kind === "table" ? doc.tables.find((t) => t.id === r.id) : doc.placements.find((p) => p.id === r.id))?.compositeId;
  const first = tagOf(refs[0]);
  if (!first || !placedComposite(doc, first)) return undefined;
  if (!refs.every((r) => tagOf(r) === first)) return undefined;
  const own = taggedOf(doc, first);
  const ids = new Set(refs.map((r) => `${r.kind}:${r.id}`));
  return ids.size === own.tables.length + own.placements.length ? first : undefined;
}

/** Whether any of these is a tagged part of a placed composite — what the studio asks before grouping
 *  a selection: a composite is one thing already, and a group round it would take its block apart
 *  (`regroupsComposite`, which the reducer refuses). */
export function touchesComposite(doc: Pick<DesignDocumentContent, "tables" | "placements">, refs: readonly CompositeRef[]): boolean {
  return refs.some((r) => !!(r.kind === "table" ? doc.tables.find((t) => t.id === r.id) : doc.placements.find((p) => p.id === r.id))?.compositeId);
}

/** Whether a "group" action would move a composite's part into another group. A table has ONE groupId,
 *  and the block inside a composite is one: Ctrl+G on the composite would give its tables the new id,
 *  pruneGroups would drop the block, and after ״פירוק״ a bar would stay glued to the tables. The one
 *  group a part may still be put in is the one it already says — a pasted composite's block, whose
 *  row the paste creates after its members arrive carrying its id. */
export function regroupsComposite(doc: Pick<DesignDocumentContent, "tables" | "placements">, refs: readonly CompositeRef[], groupId: string): boolean {
  return refs.some((r) => {
    const x = r.kind === "table" ? doc.tables.find((t) => t.id === r.id) : doc.placements.find((p) => p.id === r.id);
    return !!x?.compositeId && x.groupId !== groupId;
  });
}

/** A fresh fragment's things tagged as ONE placed composite: every table, and every item that does not
 *  stand on a table (an item on a table rides it). What a composite dropped off the rail becomes. */
export function tagComposite<C extends { tables: DesignTable[]; placements: Placement[] }>(c: C, id: string): C {
  return {
    ...c,
    tables: c.tables.map((t) => ({ ...t, compositeId: id })),
    placements: c.placements.map((p) => (p.tableId === undefined ? { ...p, compositeId: id } : withoutTag(p))),
  };
}

const withoutTag = <T extends { compositeId?: string }>(x: T): T => {
  if (x.compositeId === undefined) return x;
  const { compositeId: _c, ...rest } = x;
  void _c;
  return rest as T;
};

/** Things that are no part of any composite: every tag let go. What a composite saved off a selection
 *  is made of (a composite is never a part of another — its parts are), and what a fragment pasted
 *  without its composite row carries. */
export function untagged<C extends { tables: DesignTable[]; placements: Placement[] }>(c: C): C {
  if (!c.tables.some((t) => t.compositeId) && !c.placements.some((p) => p.compositeId)) return c;
  return { ...c, tables: c.tables.map(withoutTag), placements: c.placements.map(withoutTag) };
}

/** Drop every placed composite nothing is tagged with any more, and every tag that names no placed
 *  composite. Run after every action (./actions.ts apply): deleting a composite's last part — or the
 *  whole of it — leaves a row counting nothing, which a quote would print as a line. */
export function pruneComposites(doc: DesignDocumentContent): DesignDocumentContent {
  const rows = doc.composites ?? [];
  const used = new Set<string>();
  let stray = false;
  const known = new Set(rows.map((c) => c.id));
  for (const x of [...doc.tables, ...doc.placements]) {
    if (!x.compositeId) continue;
    if (known.has(x.compositeId)) used.add(x.compositeId);
    else stray = true;
  }
  if (!stray && used.size === rows.length) return doc;
  const keep = rows.filter((c) => used.has(c.id));
  const tables = stray ? doc.tables.map((t) => (t.compositeId && !known.has(t.compositeId) ? withoutTag(t) : t)) : doc.tables;
  const placements = stray ? doc.placements.map((p) => (p.compositeId && !known.has(p.compositeId) ? withoutTag(p) : p)) : doc.placements;
  const { composites: _old, ...rest } = doc;
  void _old;
  return { ...rest, tables, placements, ...(keep.length ? { composites: keep } : {}) };
}

/** One placed composite taken out of a document to be counted as itself. */
export interface CountedComposite {
  id: string;
  productId: string;
  /** What it is made of now, as a document of its own: its tables, the items tagged with it and what
   *  rides them, and the groups (a block of its tables) they are in. */
  doc: DesignDocumentContent;
}

/**
 * A document with its composites taken OUT, each as a document of what it is now — for the outputs
 * that count a placed composite as its composite row (the packing list, the quote). `counted` says
 * which rows can be: one whose row is gone from the catalog cannot, and is left in `rest` to be counted
 * as its parts, as every composite was before EVE-125.
 *
 * `rest` keeps everything else exactly — the venue's features, the exceptions, the groups (a group whose
 * tables all went is a group of nothing, which every reader of groups already skips).
 */
export function splitComposites(doc: DesignDocumentContent, counted: (productId: string) => boolean): { rest: DesignDocumentContent; composites: CountedComposite[] } {
  const rows = (doc.composites ?? []).filter((c) => counted(c.productId));
  if (rows.length === 0) return { rest: doc, composites: [] };
  const live = new Set(rows.map((c) => c.id));
  const m = membership(doc);
  const tableIn = (t: DesignTable) => {
    const c = m.table.get(t.id);
    return c && live.has(c) ? c : undefined;
  };
  const placementIn = (p: Placement) => {
    const c = m.placement.get(p.id);
    return c && live.has(c) ? c : undefined;
  };
  const composites: CountedComposite[] = rows.map((row) => {
    const tables = doc.tables.filter((t) => tableIn(t) === row.id);
    const placements = doc.placements.filter((p) => placementIn(p) === row.id);
    const groupIds = new Set([...tables, ...placements].map((x) => x.groupId).filter((g): g is string => !!g));
    return {
      id: row.id,
      productId: row.productId,
      doc: { calibration: doc.calibration, tables, placements, ...(groupIds.size ? { groups: (doc.groups ?? []).filter((g) => groupIds.has(g.id)) } : {}) },
    };
  });
  const rest: DesignDocumentContent = {
    ...doc,
    tables: doc.tables.filter((t) => !tableIn(t)),
    placements: doc.placements.filter((p) => !placementIn(p)),
  };
  const left = (doc.composites ?? []).filter((c) => !live.has(c.id));
  if (left.length) rest.composites = left;
  else delete rest.composites;
  return { rest, composites };
}

/** An AREA's outline and density (EVE-211) are what it is, m² and stems: part of the key. Nothing for any
 *  other placement, whose key stays what it was. */
function areaKey(p: Placement): string {
  if (!p.flowerArea) return "";
  const at = (q: { x: number; y: number } | undefined) => (q ? `${Math.round(q.x)},${Math.round(q.y)}` : "");
  return `:area ${p.flowerArea.density ?? ""} ${(p.outline ?? []).map(at).join(" ")} ${(p.edgeCurves ?? []).map((c) => (c ? `${at(c.c1)}/${at(c.c2)}` : "-")).join(" ")}`;
}

/** What a set of tables and items is made of, as a key two sets can be compared by: each catalog row
 *  and how many, what an arrangement stands in, how big a stretched thing was made, and each table's
 *  chair × its seats. Where they stand, how they face and their ids aside. The inspector's "changed
 *  since it was placed" — a copy whose candle was taken off its table is no longer the catalog's. */
export function partsKey(c: { tables: readonly DesignTable[]; placements: readonly Placement[] }): string {
  const keys = [
    ...c.tables.map((t) => `t:${t.variantId ?? t.type}:${t.widthMm ?? ""}x${t.depthMm ?? ""}x${t.diameterMm ?? ""}:${t.chairVariantId ?? ""}*${t.seats ?? 0}`),
    ...c.placements.map(
      (p) => `p:${p.variantId}*${p.quantity}:${p.vessel === undefined ? "" : (p.vessel ?? "none")}:${p.sizeMm ? `${p.sizeMm.widthMm}x${p.sizeMm.depthMm}` : ""}:${p.stage ? JSON.stringify(p.stage) : ""}${areaKey(p)}`,
    ),
  ];
  return keys.sort().join("|");
}
