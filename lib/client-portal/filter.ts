// THE FILTER every client proposal goes through (EVE-225): what of a drawing a client sent, or a stored
// proposal, may be kept. One pure function for all three doors: the client's save, the client's send, and
// the studio reading a sent one, so a row stored before a rule existed is held to it too.
//
// `npm run check:delta` runs it whole. The merge underneath (lib/design-document/delta.ts) copies only the
// fields of the aspects it applies, and an added table's dressing off the base drawing (added-table.ts).
import type { Product } from "@/lib/catalog/types";
import { addedTable, finite } from "@/lib/design-document/added-table";
import { diffDocuments, mergeChanges, type DocChange, withoutTypedSeated } from "@/lib/design-document/delta";
import { dropStrayReserve } from "@/lib/design-document/groups";
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import { withStudioTables } from "./studio-tables";

/** A client may add at most this many tables in one proposal — a hall, not a stress test. */
const MAX_ADDED_TABLES = 200;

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
 */
export function clientProposal(base: DesignDocumentContent, raw: DesignDocumentContent, rows: readonly Product[], chosen: DesignDocumentContent | undefined, listed: boolean): DesignDocumentContent {
  // A `reserve` flag without `unnumbered` names nothing (isReserveTable): it is not carried in.
  const drawn = readable(raw);
  const sent = dropStrayReserve(withStudioTables(base, listed ? withoutTypedSeated(base, drawn) : drawn, rows));
  // A row with no variants is placed under its own id (defaultVariantId) — both count.
  const theirs = new Set(chosen?.tables.map((t) => t.variantId));
  const types = new Set<string | undefined>(rows.flatMap((p) => [p.id, ...p.variants.map((v) => v.id)].filter((id) => !p.archived || theirs.has(id))));
  // …or a type a TABLE of the drawing already is (an archived row, a table with no row) — never the row of
  // some other item of the drawing.
  for (const t of base.tables) types.add(t.variantId);
  let added = 0;
  const accept = diffDocuments(base, sent)
    .filter((c) => {
      if (c.kind === "group" || c.op === "remove") return true;
      if (!types.has(c.after?.variantId)) return false;
      return c.op !== "add" || ++added <= MAX_ADDED_TABLES;
    })
    .map((c) => c.key);
  return mergeChanges(base, base, sent, { accept }).doc;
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
  if (diffDocuments(kept, stored).some((c) => !onlyRenamed(c))) return true;
  const was = new Set(base.tables.map((t) => t.id));
  const worn = (d: DesignDocumentContent, t: DesignTable) => d.placements.filter((p) => p.tableId === t.id || p.over === t.id).length;
  return stored.tables.some((t) => {
    if (was.has(t.id)) return false;
    const k = kept.tables.find((x) => x.id === t.id);
    return !k || addedTable(base, stored, t).missing || worn(stored, t) !== worn(kept, k);
  });
}
