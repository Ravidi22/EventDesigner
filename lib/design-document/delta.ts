// What changed between two drawings of one event, and how to carry a chosen part of it onto a third.
//
// The client side of the product rests on this file (docs/superpowers/specs/2026-10-16-client-side-
// design.md). A client never edits the designer's drawing: they edit a COPY (a sketch proposal), and
// the designer approves the difference. Three jobs, one pair of functions:
//
//   • the PERMISSION FILTER — every client save is re-derived on the server as
//     merge(base, base, proposed, allowed): what the client may not change cannot reach the row,
//     whatever the browser sent, because the merge copies only the fields of the aspects it applies;
//   • the DELTA the designer sees — diffDocuments(base, proposed), drawn as ghosts and arrows;
//   • the APPROVAL — merge(current, base, proposed, ticked): the client's changes carried onto the
//     designer's CURRENT drawing, which may have moved on since the client forked it.
//
// It is a THREE-WAY merge and never a "take the client's document": the designer may have dressed
// three more tables since, and an approval that replaced the drawing would undo that silently.
// Each change is applied aspect by aspect (moved, turned, retyped, seats…), and an aspect the
// designer ALSO changed since the fork is a conflict — reported, and applied only when forced.
//
// Every write goes through the document reducer (./actions.ts apply), so the invariants live in one
// place: a removed table takes its dressing with it and frees what hung over it, a moved table
// carries its hung chandelier (settleHung), an emptied group is pruned.
//
// THE ITEMS ON THE PLAN (EVE-212) are compared only where a caller asks for them (`items: true`), which
// every reader of a proposal does: ./item-delta.ts is that half. Without it the answer is the tables'
// alone, and nothing a client did to an item is carried.
//
// Pure, shared by the server (the filter) and the browser (the review), self-checked:
// `npm run check:delta`.
import type { DesignDocumentContent, DesignGroup, DesignTable, Placement } from "./types";
import { apply, pruneGroups } from "./actions";
import { addedTable } from "./added-table";
import { addedCopy, diffItems, extrasOf, isLoose, itemAspects, itemToAdd, itemToRestore, type PlacementAspect, type PlacementChange, withItemAspect } from "./item-delta";
import { duplicateNumbers, isReserveTable, nextTableNumber, numberedUnits } from "./groups";

/** One thing about a table that a change can be about. Applied in this order — a retype first, so
 *  a size or a seat count chosen after it lands on the new table rather than being reset by it. */
export const TABLE_ASPECTS = ["type", "size", "position", "rotation", "seats", "seated", "number", "numbered", "chair"] as const;
export type TableAspect = (typeof TABLE_ASPECTS)[number];

/** The fields an aspect COPIES when it is applied. Absent in the proposal = absent in the result,
 *  so "back to the catalog's size" travels as well as a new size does. Anything not listed here —
 *  style, chairs, blocked sides, stacking, dressing positions — is never copied from a proposal,
 *  which is the whole of the permission filter's guarantee. */
const ASPECT_FIELDS: Record<TableAspect, (keyof DesignTable)[]> = {
  // A retype is the studio's swap (retypeTable): the shape and the seats come from the new row and
  // the old row's blocked sides and stretch go — so they are copied too, gone or not.
  type: ["type", "variantId", "diameterMm", "widthMm", "depthMm", "blockedSides", "sizeMm", "seats"],
  size: ["sizeMm"],
  position: ["position"],
  rotation: ["rotation", "mirrored"],
  seats: ["seats"],
  seated: ["seated"],
  number: ["number"],
  // A reserve table (EVE-175) is out of the numbering too: the two flags travel as ONE aspect, so a
  // merge can never land "reserve" on a table that still shows a number, or drop it from one that
  // does not.
  numbered: ["unnumbered", "reserve"],
  // Compared only with `items`: whether chairs are the client's to choose is the filter's.
  chair: ["chairVariantId"],
};

/** Under these a move or a turn is a hand resting on the mouse, not a decision. */
const MOVE_MM = 10;
const TURN_DEG = 0.5;

/** `sent` with every table's typed occupancy as `base` has it, a table it adds having none: for an event
 *  with a guest list (EVE-213), where who sits at a table is the list's answer and nobody types it. */
export function withoutTypedSeated(base: DesignDocumentContent, sent: DesignDocumentContent): DesignDocumentContent {
  const was = new Map(base.tables.map((t) => [t.id, t.seated]));
  return {
    ...sent,
    tables: sent.tables.map((t) => {
      if (was.get(t.id) === t.seated) return t;
      const { seated: _typed, ...rest } = t;
      const seated = was.get(t.id);
      return seated === undefined ? rest : { ...rest, seated };
    }),
  };
}

export interface TableChange {
  /** `table:<id>` — stable across re-diffs, so a review's ticks survive the preview re-rendering. */
  key: string;
  kind: "table";
  op: "add" | "remove" | "edit";
  id: string;
  /** For an edit: which aspects changed, in TABLE_ASPECTS order. Empty for a remove, and for an add but
   *  "chair": chairs of the client's own choice round a table they add. */
  aspects: TableAspect[];
  /** The table in the base drawing (edit, remove). */
  before?: DesignTable;
  /** The table in the proposal (add, edit). */
  after?: DesignTable;
}

/** A block's shared number (DesignGroup.number) — the one thing about a group a client may change. */
export interface GroupChange {
  key: string;
  kind: "group";
  op: "edit";
  id: string;
  aspects: ["number"];
  before: DesignGroup;
  after: DesignGroup;
}

export type { PlacementAspect, PlacementChange } from "./item-delta";
export type DocChange = TableChange | GroupChange | PlacementChange;

export type ConflictReason =
  /** The designer has removed the table this change is about. */
  | "removed"
  /** The designer has changed this same aspect since the client forked the drawing. */
  | "changed"
  /** A remove of a table the designer has edited since — removing it would discard their work. */
  | "edited-since"
  /** The number is shown by another table on the merged plan. */
  | "number-taken"
  /** An added table is a copy of one the drawing no longer has as it was copied. */
  | "copy-changed"
  /** The item, or what it was swapped for, is not open to the client any more. */
  | "closed";

export interface Conflict {
  key: string;
  aspect?: TableAspect | PlacementAspect | "number";
  reason: ConflictReason;
  /** For "copy-changed": the number the dropped table showed, to name it by. Absent = it showed none. */
  number?: number;
}

export interface MergeResult {
  doc: DesignDocumentContent;
  /** What was NOT carried over, and why. A forced key never appears here for "changed"/"edited-since". */
  conflicts: Conflict[];
  /** The keys that changed something in the result. A change already true of the current drawing
   *  (both sides made it) is applied and listed: there is nothing left for anybody to decide. */
  applied: string[];
  /** Added tables whose number was taken by the time they were merged, and the number they got. */
  renumbered: { key: string; from: number; to: number }[];
}

const tableKey = (id: string) => `table:${id}`;
const groupKey = (id: string) => `group:${id}`;

function angleGap(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined || a === null || b === null) return false;
  if (typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b as object).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Does this aspect read the same on both tables? Positions and turns within their tolerance. */
function sameAspect(aspect: TableAspect, a: DesignTable, b: DesignTable): boolean {
  switch (aspect) {
    case "position":
      return Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y) < MOVE_MM;
    case "rotation":
      return angleGap(a.rotation, b.rotation) < TURN_DEG && !!a.mirrored === !!b.mirrored;
    case "type":
      // Detected on WHICH table it is, not on its dimensions — those follow the type.
      return a.type === b.type && (a.variantId ?? null) === (b.variantId ?? null);
    case "numbered":
      // Reserve as the plan reads it (isReserveTable): a stray `reserve` on a numbered table is no
      // change, or a client's save cleaned of it (dropStrayReserve) would show one nobody made.
      return !!a.unnumbered === !!b.unnumbered && isReserveTable(a) === isReserveTable(b);
    default:
      return ASPECT_FIELDS[aspect].every((f) => sameValue(a[f], b[f]));
  }
}

function changedAspects(a: DesignTable, b: DesignTable, items = false): TableAspect[] {
  return TABLE_ASPECTS.filter((x) => (x !== "chair" || items) && !sameAspect(x, a, b));
}

/** `to` with this aspect's fields taken from `from` — present or absent, exactly as `from` has them. */
function withAspect(to: DesignTable, from: DesignTable, aspect: TableAspect): DesignTable {
  const next: Record<string, unknown> = { ...to };
  for (const f of ASPECT_FIELDS[aspect]) {
    if (from[f] === undefined) delete next[f];
    else next[f] = from[f];
  }
  return next as unknown as DesignTable;
}

export interface DiffOptions {
  /** The items and the tables' chairs too (EVE-212). */
  items?: boolean;
  /** As in MergeOptions. */
  restore?: boolean;
}

/**
 * Every change from `base` to `proposed`, keyed by what it is about. Tables first in the proposal's
 * order (adds and edits), then the items, then the tables removed in the base's order, then block
 * numbers. A merge applies them in this order: an item moved off a table goes before the table does.
 */
export function diffDocuments(base: DesignDocumentContent, proposed: DesignDocumentContent, { items = false, restore = false }: DiffOptions = {}): DocChange[] {
  const out: DocChange[] = [];
  const was = new Map(base.tables.map((t) => [t.id, t]));
  const now = new Map(proposed.tables.map((t) => [t.id, t]));
  for (const t of proposed.tables) {
    const b = was.get(t.id);
    if (!b) {
      out.push({ key: tableKey(t.id), kind: "table", op: "add", id: t.id, aspects: items && !restore && extrasOf(base, proposed, t).chair ? ["chair"] : [], after: t });
      continue;
    }
    const aspects = changedAspects(b, t, items);
    if (aspects.length) out.push({ key: tableKey(t.id), kind: "table", op: "edit", id: t.id, aspects, before: b, after: t });
  }
  if (items) out.push(...diffItems(base, proposed, restore));
  for (const t of base.tables) {
    if (!now.has(t.id)) out.push({ key: tableKey(t.id), kind: "table", op: "remove", id: t.id, aspects: [], before: t });
  }
  const groupsNow = new Map((proposed.groups ?? []).map((g) => [g.id, g]));
  for (const g of base.groups ?? []) {
    const p = groupsNow.get(g.id);
    if (p && (p.number ?? null) !== (g.number ?? null)) {
      out.push({ key: groupKey(g.id), kind: "group", op: "edit", id: g.id, aspects: ["number"], before: g, after: p });
    }
  }
  return out;
}

/** What an added table brings with it: its dressing, and anything hung over it — "one more like this
 *  one" is a dressed table, not a bare top. Copies of what a table of `base` wears, never the things as
 *  they were sent (EVE-225, ./added-table.ts), and never a FLOWER AREA (EVE-211). */
export function broughtWith(base: DesignDocumentContent, proposed: DesignDocumentContent, tableId: string): Placement[] {
  const table = proposed.tables.find((t) => t.id === tableId);
  return table ? addedTable(base, proposed, table).placements : [];
}

/** What stands on a table, in a stable order — compared between two drawings. */
function dressingOf(doc: DesignDocumentContent, tableId: string): Placement[] {
  return doc.placements.filter((p) => p.tableId === tableId).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Put `table` in place of the one with its id, through the reducer — so whatever hangs over it is
 *  carried by the move (settleHung runs after every action). */
function putTable(doc: DesignDocumentContent, table: DesignTable): DesignDocumentContent {
  return apply(doc, { type: "loadDocument", content: { ...doc, tables: doc.tables.map((t) => (t.id === table.id ? table : t)) } });
}

/** …and an item in place of the one with its id. */
function putItem(doc: DesignDocumentContent, item: Placement): DesignDocumentContent {
  return apply(doc, { type: "loadDocument", content: { ...doc, placements: doc.placements.map((p) => (p.id === item.id ? item : p)) } });
}

/** Everything about an item but where it stands, which `itemAspects` reads. */
function whatItIs(p: Placement): Partial<Placement> {
  const { position: _p, rotation: _r, mirrored: _m, order: _o, over: _v, ...rest } = p;
  void [_p, _r, _m, _o, _v];
  return rest;
}

/** The block a table change is about (its table's group, before or after), or null for a lone
 *  table and a block number. A block's member changes travel TOGETHER: ticked, forced and refused as
 *  one — half a head table moved, or removed, leaves a group whose chairs ring a gap. */
export function blockOfChange(c: DocChange): string | null {
  return c.kind === "table" ? ((c.before ?? c.after)?.groupId ?? null) : null;
}

/** What makes many changes one row: a block's members, and the same swap, the same item added or taken
 *  away, or the same chairs, over many tables ("לכל השולחנות כמו זה"). Null = a row of its own. */
function rowOf(c: DocChange): string | null {
  const g = blockOfChange(c);
  if (g) return `${c.kind}:${(c as TableChange).op}:${g}`;
  if (c.kind === "table") return c.op === "edit" && c.aspects.length === 1 && c.aspects[0] === "chair" ? `chair:${c.before?.chairVariantId ?? ""}:${c.after?.chairVariantId ?? ""}` : null;
  if (c.kind !== "placement" || (c.before ?? c.after)?.tableId === undefined) return null;
  if (c.op === "edit" && (c.aspects.length !== 1 || c.aspects[0] !== "variant")) return null;
  return `placement:${c.op}:${c.before?.variantId ?? ""}:${c.after?.variantId ?? ""}`;
}

/** One decision: the changes it is made of, said by the first of them. */
export interface ChangeRow {
  key: string;
  keys: string[];
  change: DocChange;
  /** Every table of the drawing for others (newLayoutOf): how many there were, and how many there are. */
  layout?: { from: number; to: number };
}

/** A NEW LAYOUT (EVE-212, spec 2026-12-28 §4.4): every table of the drawing taken away and others laid.
 *  Derived, never stored, so it is one however the client got there. Taken or left whole: half of one is
 *  two layouts on one floor. The keys of its changes, or null. One table changed for another is only that. */
export function newLayoutOf(changes: readonly DocChange[], base: DesignDocumentContent): string[] | null {
  const tables = changes.filter((c) => c.kind === "table" && c.op !== "edit");
  const gone = tables.filter((c) => c.op === "remove").length;
  return base.tables.length > 1 && gone === base.tables.length && tables.length > gone ? tables.map((c) => c.key) : null;
}

/** Did the answer take part of a new layout and leave the rest? */
export function splitsLayout(changes: readonly DocChange[], base: DesignDocumentContent, accepted: Iterable<string>, rejected: Iterable<string>): boolean {
  const layout = new Set(newLayoutOf(changes, base) ?? []);
  const some = (keys: Iterable<string>) => [...keys].some((k) => layout.has(k));
  return layout.size > 0 && some(accepted) && some(rejected);
}

/** The changes as the designer decides them: one row for a whole new layout, one per block (its members'
 *  changes) or per change made over many tables, one per anything else - in the diff's order, each row
 *  keyed by its first change. `base`: the drawing the changes are from. */
export function changeRows(changes: readonly DocChange[], base: DesignDocumentContent): ChangeRow[] {
  const rows: ChangeRow[] = [];
  const byRow = new Map<string, ChangeRow>();
  const layout = new Set(newLayoutOf(changes, base) ?? []);
  for (const c of changes) {
    const g = layout.has(c.key) ? "layout" : rowOf(c);
    const row = g ? byRow.get(g) : undefined;
    if (row) {
      row.keys.push(c.key);
      continue;
    }
    const fresh: ChangeRow = { key: c.key, keys: [c.key], change: c, ...(g === "layout" ? { layout: { from: base.tables.length, to: layout.size - base.tables.length } } : {}) };
    rows.push(fresh);
    if (g) byRow.set(g, fresh);
  }
  return rows;
}

export interface MergeOptions {
  /** The changes to carry over, by key. Absent = every change in the diff. */
  accept?: Iterable<string>;
  /** Changes to carry over even where the designer changed the same thing since. */
  force?: Iterable<string>;
  /** `proposed` is the STUDIO'S OWN drawing, not a client's (the client's screen undoing a removal): a
   *  table it adds comes back whole, as it is there. Never set for anything a client sent. */
  restore?: boolean;
  /** Carry the changes to items and chairs too (EVE-212). */
  items?: boolean;
  /** Is this row a table's cloth? Asked so an added cloth never lands on a table that wears one. */
  isCloth?: (variantId: string) => boolean;
}

/**
 * Carry the accepted changes from `base → proposed` onto `current`.
 *
 * `current` may be `base` itself — that is the permission filter, and with the same object on both
 * sides no aspect can conflict.
 */
export function mergeChanges(
  current: DesignDocumentContent,
  base: DesignDocumentContent,
  proposed: DesignDocumentContent,
  options: MergeOptions = {},
): MergeResult {
  // A block is decided whole: a tick or a force on any member's change is one on every member's.
  const all = diffDocuments(base, proposed, options);
  const wholeBlocks = (keys: Iterable<string>) => {
    const set = new Set(keys);
    const blocks = new Set(all.filter((c) => set.has(c.key)).map(blockOfChange).filter((g): g is string => !!g));
    for (const c of all) {
      const g = blockOfChange(c);
      if (g && blocks.has(g)) set.add(c.key);
    }
    return set;
  };
  const accept = options.accept ? wholeBlocks(options.accept) : null;
  const force = wholeBlocks(options.force ?? []);
  const first = mergeOnce(current, base, proposed, all, accept, force, options);
  // …and refused whole: a block one member of which conflicts is held back entirely, every member
  // reported, rather than merged in half.
  const split = new Set(
    all
      .filter((c) => first.conflicts.some((x) => x.key === c.key))
      .map(blockOfChange)
      .filter((g): g is string => !!g),
  );
  if (split.size === 0) return first;
  const held = all.filter((c) => split.has(blockOfChange(c) ?? ""));
  const heldKeys = new Set(held.map((c) => c.key));
  const rest = mergeOnce(current, base, proposed, all, new Set([...(accept ?? all.map((c) => c.key))].filter((k) => !heldKeys.has(k))), force, options);
  const reason = (k: string) => first.conflicts.find((x) => x.key === k);
  const blockReason = (g: string) => first.conflicts.find((x) => held.some((c) => c.key === x.key && blockOfChange(c) === g))!;
  return {
    ...rest,
    conflicts: [
      ...rest.conflicts,
      ...held
        .filter((c) => !accept || accept.has(c.key))
        .map((c) => {
          const own = reason(c.key);
          return own ?? { key: c.key, reason: blockReason(blockOfChange(c)!).reason };
        }),
    ],
  };
}

function mergeOnce(
  current: DesignDocumentContent,
  base: DesignDocumentContent,
  proposed: DesignDocumentContent,
  all: DocChange[],
  accept: Set<string> | null,
  force: Set<string>,
  { restore = false, items = false, isCloth }: MergeOptions,
): MergeResult {
  const changes = accept ? all.filter((c) => accept.has(c.key)) : all;

  let doc = current;
  const conflicts: Conflict[] = [];
  const applied: string[] = [];
  const renumbered: MergeResult["renumbered"] = [];
  /** Tables whose number this merge wrote, and what the current drawing had — for the clash pass. */
  const numberedHere = new Map<string, { key: string; previous: number | null }>();
  const currentGroups = new Set((current.groups ?? []).map((g) => g.id));

  const tableIn = (d: DesignDocumentContent, id: string) => d.tables.find((t) => t.id === id);
  // A table on its way out holds no number: a whole new layout is numbered from 1 again. One that is
  // kept after all is seen by the clash pass below.
  const leaving = new Set(changes.filter((c) => c.kind === "table" && c.op === "remove").map((c) => c.id));
  const staying = () => (leaving.size ? pruneGroups({ ...doc, tables: doc.tables.filter((t) => !leaving.has(t.id)) }) : doc);

  for (const c of changes) {
    if (c.kind === "group") {
      const g = doc.groups?.find((x) => x.id === c.id);
      if (!g) {
        conflicts.push({ key: c.key, aspect: "number", reason: "removed" });
        continue;
      }
      if ((g.number ?? null) === (c.after.number ?? null)) {
        applied.push(c.key);
        continue;
      }
      if ((g.number ?? null) !== (c.before.number ?? null) && !force.has(c.key)) {
        conflicts.push({ key: c.key, aspect: "number", reason: "changed" });
        continue;
      }
      if (c.after.number === undefined) continue;
      doc = apply(doc, { type: "renumberGroup", groupId: c.id, number: c.after.number });
      applied.push(c.key);
      continue;
    }

    if (c.kind === "placement") {
      const cur = doc.placements.find((p) => p.id === c.id);
      if (c.op === "add") {
        if (cur) {
          applied.push(c.key); // merged before
          continue;
        }
        const placement = restore ? itemToRestore(c.after!, proposed, doc) : itemToAdd(c.after!, proposed, doc);
        if (!placement) {
          conflicts.push({ key: c.key, reason: "removed" });
          continue;
        }
        const worn = isCloth?.(placement.variantId) ? doc.placements.find((p) => p.tableId === placement.tableId && isCloth(p.variantId)) : undefined;
        if (worn && !force.has(c.key)) {
          conflicts.push({ key: c.key, reason: "changed" });
          continue;
        }
        // Forced over a cloth the studio put on since: that one becomes this, never a second.
        doc = worn ? putItem(doc, { ...worn, variantId: placement.variantId }) : apply(doc, { type: "addPlacement", placement });
        applied.push(c.key);
        continue;
      }
      if (!cur) {
        if (c.op === "remove") applied.push(c.key); // the designer removed it too
        else conflicts.push({ key: c.key, reason: "removed" });
        continue;
      }
      // What the designer did to it since is read off THEIR drawing, not off the one being merged, where
      // a table moved a moment ago has carried it.
      const theirs = current.placements.find((p) => p.id === c.id) ?? cur;
      const since = itemAspects(c.before!, base, theirs, current);
      if (c.op === "remove") {
        if ((since.length > 0 || !isLoose(theirs) || !sameValue(whatItIs(c.before!), whatItIs(theirs))) && !force.has(c.key)) {
          conflicts.push({ key: c.key, reason: "edited-since" });
          continue;
        }
        doc = apply(doc, { type: "removePlacement", id: c.id });
        applied.push(c.key);
        continue;
      }
      let item = cur;
      let took = false;
      for (const aspect of c.aspects) {
        if (!itemAspects(c.after!, proposed, item, doc).includes(aspect)) {
          took = true; // both sides made it
          continue;
        }
        if ((since.includes(aspect) || !isLoose(theirs)) && !force.has(c.key)) {
          conflicts.push({ key: c.key, aspect, reason: "changed" });
          continue;
        }
        const next = withItemAspect(item, c.after!, aspect, proposed, doc);
        if (!next) {
          conflicts.push({ key: c.key, aspect, reason: "removed" });
          continue;
        }
        item = next;
        took = true;
      }
      if (item !== cur) doc = putItem(doc, item);
      if (took) applied.push(c.key);
      continue;
    }

    if (c.op === "add") {
      if (tableIn(doc, c.id)) {
        applied.push(c.key); // merged before: nothing to add twice
        continue;
      }
      // A client's table is one their screen can make: what it carries is the studio's (EVE-225).
      const { table: after, placements: brought } = restore
        ? { table: c.after!, placements: proposed.placements.filter((p) => p.tableId === c.id || p.over === c.id) }
        : items
          ? addedCopy(base, proposed, c.after!, extrasOf(base, proposed, c.after!))
          : addedTable(base, proposed, c.after!);
      // A client cannot make a block or join one. A restored table goes back into its block, if the
      // drawing still has it.
      let table: DesignTable = after.groupId && !currentGroups.has(after.groupId) ? (({ groupId: _g, ...rest }) => (void _g, rest))(after) : after;
      if (c.aspects.includes("chair")) table = withAspect(table, c.after!, "chair");
      if (!table.groupId && !table.unnumbered && table.number > 0 && shownBy(staying(), table.number)) {
        const to = nextTableNumber(doc);
        renumbered.push({ key: c.key, from: table.number, to });
        table = { ...table, number: to };
      }
      doc = apply(doc, { type: "addTable", table });
      const have = new Set(doc.placements.map((p) => p.id));
      for (const p of brought) {
        if (!have.has(p.id)) doc = apply(doc, { type: "addPlacement", placement: p });
        // Hanging free since its table was taken away, it is that table's again.
        else if (restore && p.over === c.id && isLoose(p)) doc = apply(doc, { type: "setPlacementOver", id: p.id, over: c.id });
      }
      if (!table.groupId) numberedHere.set(c.id, { key: c.key, previous: null });
      applied.push(c.key);
      continue;
    }

    if (c.op === "remove") {
      const cur = tableIn(doc, c.id);
      if (!cur) {
        applied.push(c.key); // the designer removed it too
        continue;
      }
      // Edited since = any aspect of the table, OR what stands on it: a table the designer dressed
      // after the client forked carries their work, and removing it would throw that away unseen.
      const redressed = !sameValue(dressingOf(base, c.id), dressingOf(current, c.id));
      // Read off THEIR drawing: half of a block taken away a moment ago has numbered the other half anew.
      if ((changedAspects(c.before!, tableIn(current, c.id) ?? cur).length > 0 || redressed) && !force.has(c.key)) {
        conflicts.push({ key: c.key, reason: "edited-since" });
        continue;
      }
      doc = apply(doc, { type: "removeTable", id: c.id });
      applied.push(c.key);
      continue;
    }

    // An edit, aspect by aspect.
    const cur = tableIn(doc, c.id);
    if (!cur) {
      conflicts.push({ key: c.key, reason: "removed" });
      continue;
    }
    let next = cur;
    let touched = false;
    for (const aspect of c.aspects) {
      if (sameAspect(aspect, next, c.after!)) {
        touched = true; // both sides made it
        continue;
      }
      if (!sameAspect(aspect, c.before!, cur) && !force.has(c.key)) {
        conflicts.push({ key: c.key, aspect, reason: "changed" });
        continue;
      }
      if (aspect === "number" && !next.groupId) numberedHere.set(c.id, { key: c.key, previous: cur.number });
      next = withAspect(next, c.after!, aspect);
      touched = true;
    }
    if (next !== cur) doc = putTable(doc, next);
    if (touched) applied.push(c.key);
  }

  // Never two table 4s. A number this merge wrote that another unit also shows goes back to what
  // the current drawing had (or, for an added table, to the next free one) — repeated, because
  // putting one back can uncover another. Bounded: each pass settles at least one table for good.
  for (let pass = 0; pass <= numberedHere.size; pass++) {
    const twice = duplicateNumbers(doc);
    if (twice.size === 0) break;
    let fixed = false;
    for (const [id, { key, previous }] of numberedHere) {
      const t = tableIn(doc, id);
      if (!t || t.unnumbered || !twice.has(t.number)) continue;
      const to = previous ?? nextTableNumber({ ...doc, tables: doc.tables.filter((x) => x.id !== id) });
      if (previous !== null) conflicts.push({ key, aspect: "number", reason: "number-taken" });
      else renumbered.push({ key, from: t.number, to });
      doc = putTable(doc, { ...t, number: to });
      numberedHere.delete(id);
      fixed = true;
      break;
    }
    if (!fixed) break;
  }

  return { doc, conflicts, applied: applied.filter((k) => !conflicts.some((x) => x.key === k && x.aspect === undefined)), renumbered };
}

/** Does a unit on this plan already show `n`? */
function shownBy(doc: DesignDocumentContent, n: number): boolean {
  return numberedUnits(doc).some((u) => !u.unnumbered && u.number === n);
}

/**
 * A draft forked from `oldBase`, carried onto the designer's newer `newBase` (the client opened the
 * editor after the designer had moved on). What still applies is kept; what the designer has since
 * changed underneath is dropped and returned, so the editor can say which. A copy of a table the designer
 * has since dressed otherwise or removed is among it, whole: the newer drawing cannot say what it wore (EVE-225).
 */
export function rebaseDraft(
  oldBase: DesignDocumentContent,
  draft: DesignDocumentContent,
  newBase: DesignDocumentContent,
  isCloth?: MergeOptions["isCloth"],
): { content: DesignDocumentContent; dropped: Conflict[] } {
  const items = true;
  const all = diffDocuments(oldBase, draft, { items });
  const gone = all.filter((c) => c.kind === "table" && c.op === "add" && addedCopy(newBase, draft, c.after!, extrasOf(oldBase, draft, c.after!)).missing).map((c) => c.key);
  const { doc, conflicts } = mergeChanges(newBase, oldBase, draft, { items, isCloth, accept: all.map((c) => c.key).filter((k) => !gone.includes(k)) });
  const numberOf = (key: string) => {
    const t = draft.tables.find((x) => tableKey(x.id) === key);
    return t && !t.unnumbered ? { number: t.number } : {};
  };
  // Once more against the newer drawing alone, so a copy that stays looks as its table does there.
  return { content: mergeChanges(newBase, newBase, doc, { items }).doc, dropped: [...conflicts, ...gone.map((key): Conflict => ({ key, reason: "copy-changed", ...numberOf(key) }))] };
}
