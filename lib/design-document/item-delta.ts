// WHAT A CLIENT MAY DO TO THE THINGS ON THE PLAN, as a difference between two drawings (EVE-212, spec
// 2026-12-28 §3.1): an item added, taken away, swapped for another, moved or turned. The half of
// ./delta.ts that is about placements; read only through it (`{ items: true }`).
//
// It knows no catalog. WHICH items may be touched, and that a swap stays inside one category, is the
// portal's filter (lib/client-portal/filter.ts); what is here is that nothing else about an item can be
// carried: a size, a height, a quantity, a vase, a shape or a rail is never copied from a proposal.
//
// Pure, checked with its other half: `npm run check:delta`.
import { carryHung } from "../studio/hang-over";
import { addedTable, isPlace, isTurn } from "./added-table";
import type { DesignDocumentContent, DesignTable, Placement, Point } from "./types";

export const PLACEMENT_ASPECTS = ["variant", "position", "rotation"] as const;
export type PlacementAspect = (typeof PLACEMENT_ASPECTS)[number];

export interface PlacementChange {
  /** `placement:<id>`. */
  key: string;
  kind: "placement";
  op: "add" | "remove" | "edit";
  id: string;
  /** For an edit, in PLACEMENT_ASPECTS order. */
  aspects: PlacementAspect[];
  before?: Placement;
  after?: Placement;
}

export const placementKey = (id: string) => `placement:${id}`;

const MOVE_MM = 10;
const TURN_DEG = 0.5;

function angleGap(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
}

/** An item that stands by itself: not laid along a wall or a rod, not part of a composite or a group, not
 *  a stage, a drawn area, chairs in rows, an aisle, or a carpet cut to what it covers; and not pinned.
 *  Only these are ever a client's to touch. */
export function isLoose(p: Placement): boolean {
  return !p.span && !p.rail && !p.compositeId && !p.groupId && !p.stage && !p.flowerArea && !p.rows && !p.aisle && !p.cover && !p.perch && !p.bench && !p.climb && !p.locked;
}

/** The fields an item the client's screen makes has, and no others. */
const PLAIN_FIELDS: ReadonlySet<string> = new Set(["id", "variantId", "layer", "quantity", "tableId", "over", "position", "rotation", "scale", "mirrored", "order"]);

/** One item as the client's screen adds it. Anything carrying more was not made there. */
export function isPlainItem(p: Placement): boolean {
  if (typeof p.id !== "string" || !p.id || typeof p.variantId !== "string") return false;
  if (p.quantity !== 1 || p.scale !== 1 || !isPlace(p.position) || !isTurn(p.rotation)) return false;
  if (p.layer === "table" ? typeof p.tableId !== "string" || p.over !== undefined : p.tableId !== undefined) return false;
  if (p.over !== undefined && (p.layer !== "ceiling" || typeof p.over !== "string")) return false;
  return Object.keys(p).every((k) => PLAIN_FIELDS.has(k) || (p as unknown as Record<string, unknown>)[k] === undefined);
}

/** What an added table has that the table it is a copy of does not: items the client put on it, and a
 *  chair they chose. Each is judged as an item of its own, never as part of the copy. */
export function extrasOf(base: DesignDocumentContent, proposed: DesignDocumentContent, table: DesignTable): { items: Placement[]; chair?: string } {
  const copy = addedTable(base, proposed, table);
  const brought = new Set(copy.placements.map((p) => p.id));
  const chair = table.chairVariantId !== undefined && copy.table.chairVariantId !== table.chairVariantId && typeof table.chairVariantId === "string" ? table.chairVariantId : undefined;
  return {
    items: proposed.placements.filter((p) => (p.tableId === table.id || p.over === table.id) && !brought.has(p.id) && isPlainItem(p)),
    ...(chair ? { chair } : {}),
  };
}

/** An added table read as the copy alone, what the client put on it aside. */
export function addedCopy(base: DesignDocumentContent, proposed: DesignDocumentContent, table: DesignTable, extras: { items: Placement[]; chair?: string }) {
  if (!extras.items.length && !extras.chair) return addedTable(base, proposed, table);
  const aside = new Set(extras.items.map((p) => p.id));
  const { chairVariantId, ...bare } = table;
  return addedTable(base, { ...proposed, placements: proposed.placements.filter((p) => !aside.has(p.id)) }, extras.chair ? bare : { ...bare, ...(chairVariantId ? { chairVariantId } : {}) });
}

const tableOf = (doc: DesignDocumentContent, id: string | undefined) => (id === undefined ? undefined : doc.tables.find((t) => t.id === id));

/** `p` where it would be in `to` if nobody had touched it: carried by the table it hangs over, and left
 *  hanging where it is when that table is gone. */
function carried(p: Placement, from: DesignDocumentContent, to: DesignDocumentContent): Placement {
  const was = tableOf(from, p.over);
  const now = tableOf(to, p.over);
  if (was && now) return carryHung(p, was, now);
  if (p.over !== undefined && !now) {
    const { over: _gone, ...rest } = p;
    void _gone;
    return rest;
  }
  return p;
}

/** What differs about an item between two drawings, what its table did to it aside. Where it stands ON a
 *  table, and which way it is turned there, is the studio's. */
export function itemAspects(a: Placement, inA: DesignDocumentContent, b: Placement, inB: DesignDocumentContent): PlacementAspect[] {
  const was = carried(a, inA, inB);
  const out: PlacementAspect[] = [];
  if (a.variantId !== b.variantId) out.push("variant");
  if (was.tableId !== b.tableId || was.over !== b.over || (b.tableId === undefined && Math.hypot(was.position.x - b.position.x, was.position.y - b.position.y) >= MOVE_MM)) out.push("position");
  if (b.tableId === undefined && (angleGap(was.rotation, b.rotation) >= TURN_DEG || !!was.mirrored !== !!b.mirrored)) out.push("rotation");
  return out;
}

/** Every change to an item from `base` to `proposed`. `restore`: `proposed` is the studio's own drawing. */
export function diffItems(base: DesignDocumentContent, proposed: DesignDocumentContent, restore: boolean): PlacementChange[] {
  const out: PlacementChange[] = [];
  const was = new Map(base.placements.map((p) => [p.id, p]));
  const now = new Set(proposed.placements.map((p) => p.id));
  const tablesWere = new Set(base.tables.map((t) => t.id));
  const tablesNow = new Set(proposed.tables.map((t) => t.id));
  // What an added table brings is the table's; what was put on it since is not.
  const own = new Set<string>();
  if (!restore) for (const t of proposed.tables) if (!tablesWere.has(t.id)) for (const p of extrasOf(base, proposed, t).items) own.add(p.id);
  for (const p of proposed.placements) {
    const b = was.get(p.id);
    if (b) {
      if (!isLoose(b) || !isPlace(p.position) || !isTurn(p.rotation) || typeof p.variantId !== "string") continue;
      const aspects = itemAspects(b, base, p, proposed);
      if (aspects.length) out.push({ key: placementKey(p.id), kind: "placement", op: "edit", id: p.id, aspects, before: b, after: p });
      continue;
    }
    const on = p.tableId ?? p.over;
    const onAdded = on !== undefined && tablesNow.has(on) && !tablesWere.has(on);
    if (on !== undefined && !tablesNow.has(on)) continue;
    if (onAdded ? own.has(p.id) : restore ? isLoose(p) : isPlainItem(p)) out.push({ key: placementKey(p.id), kind: "placement", op: "add", id: p.id, aspects: [], after: p });
  }
  for (const p of base.placements) {
    // A table taken away takes what stood on it: one change, the table's.
    if (now.has(p.id) || !isLoose(p) || (p.tableId !== undefined && !tablesNow.has(p.tableId))) continue;
    out.push({ key: placementKey(p.id), kind: "placement", op: "remove", id: p.id, aspects: [], before: p });
  }
  return out;
}

/** The first free place on an ARRANGED table, in its own frame: the middle, then rings round it. Where a
 *  client's item lands there; the studio stands it where it likes after. */
export function freeSpotOn(table: DesignTable, on: readonly Placement[]): Point {
  const w = table.sizeMm?.widthMm ?? table.diameterMm ?? table.widthMm ?? 1200;
  const d = table.sizeMm?.depthMm ?? table.diameterMm ?? table.depthMm ?? 800;
  const clear = 220;
  const free = (at: Point) => on.every((p) => Math.hypot(p.position.x - at.x, p.position.y - at.y) >= clear);
  const spots: Point[] = [{ x: 0, y: 0 }];
  for (const share of [0.3, 0.6]) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      spots.push({ x: Math.round((Math.cos(a) * w * share) / 2), y: Math.round((Math.sin(a) * d * share) / 2) });
    }
  }
  return spots.find(free) ?? spots[0];
}

/** An item a client added, as it goes into `doc`: only what their screen can say about it. Null when the
 *  table it stands on is not there. */
export function itemToAdd(after: Placement, from: DesignDocumentContent, doc: DesignDocumentContent): Placement | null {
  const base = { id: after.id, variantId: after.variantId, layer: after.layer, quantity: 1, scale: 1 };
  if (after.tableId !== undefined) {
    const table = tableOf(doc, after.tableId);
    if (!table) return null;
    return { ...base, tableId: table.id, rotation: 0, position: table.arranged ? freeSpotOn(table, doc.placements.filter((p) => p.tableId === table.id)) : { x: 0, y: 0 } };
  }
  const at = carried(after, from, doc);
  return {
    ...base,
    position: { x: at.position.x, y: at.position.y },
    rotation: at.rotation,
    ...(at.mirrored === true ? { mirrored: true } : {}),
    ...(at.over !== undefined ? { over: at.over } : {}),
  };
}

/** The studio's own item put back, carried by its table if that has moved. */
export function itemToRestore(after: Placement, from: DesignDocumentContent, doc: DesignDocumentContent): Placement | null {
  if (after.tableId !== undefined) return tableOf(doc, after.tableId) ? after : null;
  return carried(after, from, doc);
}

/** `cur` with one aspect of `after` (an item of `proposed`), as it stands in `doc`. Null when it is to
 *  stand on a table that is not there. */
export function withItemAspect(cur: Placement, after: Placement, aspect: PlacementAspect, proposed: DesignDocumentContent, doc: DesignDocumentContent): Placement | null {
  if (aspect === "variant") {
    const next: Placement = { ...cur, variantId: after.variantId };
    // A size or a height typed for the old row goes with it when the client's screen let it go. A new
    // one is never taken.
    if (after.sizeMm === undefined) delete next.sizeMm;
    if (after.heightMm === undefined) delete next.heightMm;
    return next;
  }
  const at = carried(after, proposed, doc);
  if (aspect === "rotation") {
    const { mirrored: _m, ...rest } = cur;
    void _m;
    return { ...rest, rotation: at.rotation, ...(at.mirrored === true ? { mirrored: true } : {}) };
  }
  const { tableId: _t, over: _o, ...rest } = cur;
  void [_t, _o];
  if (after.tableId !== undefined) {
    const table = tableOf(doc, after.tableId);
    if (!table) return null;
    return { ...rest, tableId: table.id, position: table.arranged ? freeSpotOn(table, doc.placements.filter((p) => p.tableId === table.id && p.id !== cur.id)) : { x: 0, y: 0 } };
  }
  return { ...rest, position: { x: at.position.x, y: at.position.y }, ...(at.over !== undefined ? { over: at.over } : {}) };
}
