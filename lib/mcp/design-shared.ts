// What the tools that change a drawing share (./tools-design.ts, ./tools-areas.ts): their common inputs, a
// live row and its shade, and the zone a call names.
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import { expandToGroups, isUnnumbered, reserveLabels, tableNumber, type GroupRef } from "@/lib/design-document/groups";
import { defaultVariantId } from "@/lib/studio/catalog-resolver";
import type { ChangeOutcome } from "./design-change";
import { zoneAt, zoneBoxes, type ZoneBox } from "./event-view";
import type { EventScope } from "./event-read";
import { json, refused } from "./tool-kit";

export const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;
export const EVENT_ID = z.string().uuid().describe("The event's id from list_events.");
export const PRODUCT_ID = z.string().uuid().describe("A product's id from search_catalog.");

export const answer = (o: ChangeOutcome) => (o.ok ? json(o.answer) : refused(o.refusal));
export const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase("he").replace(/\s+/g, " ").trim();

export function liveProduct(scope: EventScope, id: string): Product | undefined {
  return scope.products.find((p) => p.id === id && !p.archived);
}

/** The shade asked for by name, else the event's default for the row. */
export function variantOf(product: Product, shade: string | undefined): string | { error: string } {
  if (!shade) return defaultVariantId(product);
  const v = product.variants.find((x) => !x.archived && fold(x.name) === fold(shade));
  return v ? v.id : { error: `ל״${product.name}״ אין גוון בשם ״${shade}״. הגוונים: ${product.variants.filter((x) => !x.archived).map((x) => x.name).join(", ") || "אין"}` };
}

/** The zone a call names — or the event's only zone. */
export function zoneOf(scope: EventScope, name: string | undefined): ZoneBox | { error: string } {
  if (!scope.event.venueId) return { error: "לאירוע עוד אין מתחם - קבעו אותו ב־update_event." };
  const all = zoneBoxes(scope.plan.all, scope.plan.mmPerUnit);
  const own = zoneBoxes(scope.plan.zones, scope.plan.mmPerUnit);
  if (!name) {
    if (own.length === 1) return own[0];
    if (all.length === 1) return all[0];
    return { error: `באיזה אזור? ${(own.length ? own : all).map((z) => z.name).join(", ")}` };
  }
  const hit = all.find((z) => fold(z.name) === fold(name)) ?? (all.filter((z) => fold(z.name).includes(fold(name))).length === 1 ? all.find((z) => fold(z.name).includes(fold(name))) : undefined);
  return hit ?? { error: `אין אזור בשם ״${name}״. האזורים: ${all.map((z) => z.name).join(", ") || "אין"}` };
}

// ── which tables, which things ──────────────────────────────────────────────────────────────────

export const TABLES = z
  .object({
    all: z.boolean().optional().describe("Every table on the plan."),
    numbers: z.array(z.number().int().min(0)).max(500).optional().describe("Tables by the number the plan shows."),
    zone: z.string().max(120).optional().describe("Every table standing in this zone (by name)."),
    ids: z.array(z.string().uuid()).max(500).optional().describe("Tables by id, for one with no number (a reserve table, a table out of the numbering)."),
  })
  .describe("Which tables: all, by number, by zone or by id - one of the four. Tables joined into a block share one number and are ONE table: naming it names them all.");
export type TablesInput = z.infer<typeof TABLES>;

/** One table, by its number or its id. */
export const TABLE = z.union([z.number().int().min(0), z.string().uuid()]).describe("A table's number, or its id when it has none.");
export type TableInput = z.infer<typeof TABLE>;

/** Things by table number and by id (a table's or an item's), as get_event_design gives them. */
export const THINGS = {
  tableNumbers: z.array(z.number().int().min(0)).max(500).optional().describe("Tables by the number the plan shows."),
  ids: z.array(z.string().uuid()).max(500).optional().describe("Tables or items by id from get_event_design."),
};

/** The tables that SHOW this number: one, or every table of a block (they carry the block's). */
export const tablesNumbered = (doc: DesignDocumentContent, n: number): DesignTable[] => doc.tables.filter((t) => !isUnnumbered(doc, t) && tableNumber(doc, t) === n);

/** A table and the rest of its block: one table to the person. */
export const wholeTable = (doc: DesignDocumentContent, t: DesignTable): DesignTable[] => (t.groupId ? doc.tables.filter((x) => x.groupId === t.groupId) : [t]);

/** What a table is called in an answer: its number, its reserve name, or its id. */
export function tableName(doc: DesignDocumentContent, t: DesignTable): number | string {
  return reserveLabels(doc).get(t.id) ?? (isUnnumbered(doc, t) ? t.id : tableNumber(doc, t));
}

export function oneTable(doc: DesignDocumentContent, which: TableInput): DesignTable | { error: string } {
  if (typeof which === "string") return doc.tables.find((t) => t.id === which) ?? { error: `אין בשרטוט שולחן ${which}.` };
  return tablesNumbered(doc, which)[0] ?? { error: `אין שולחן ${which} בשרטוט.` };
}

/** The tables a call names, whole blocks, each once and in the drawing's order. */
export function tablesOf(scope: EventScope, which: TablesInput): DesignTable[] | { error: string } {
  const { doc } = scope;
  const asked = [which.all, which.numbers?.length, which.zone, which.ids?.length].filter(Boolean).length;
  if (asked !== 1) return { error: "באילו שולחנות? שלחו אחד מאלה: all, numbers, zone או ids." };
  const found: DesignTable[] = [];
  if (which.all) found.push(...doc.tables);
  else if (which.zone) {
    const zone = zoneOf(scope, which.zone);
    if ("error" in zone) return zone;
    const boxes = zoneBoxes(scope.plan.zones, scope.plan.mmPerUnit);
    const all = zoneBoxes(scope.plan.all, scope.plan.mmPerUnit);
    const mm = doc.calibration?.mmPerUnit || 1;
    found.push(...doc.tables.filter((t) => zoneAt({ x: t.position.x * mm, y: t.position.y * mm }, boxes, all)?.id === zone.id));
  } else {
    const missing: (number | string)[] = [];
    for (const n of which.numbers ?? []) {
      const own = tablesNumbered(doc, n);
      if (own.length) found.push(...own);
      else missing.push(n);
    }
    for (const id of which.ids ?? []) {
      const t = doc.tables.find((x) => x.id === id);
      if (t) found.push(t);
      else missing.push(id);
    }
    if (missing.length) return { error: `אין בשרטוט את השולחנות ${missing.join(", ")}.` };
  }
  const ids = new Set(found.flatMap((t) => wholeTable(doc, t)).map((t) => t.id));
  return ids.size ? doc.tables.filter((t) => ids.has(t.id)) : { error: "לא נמצאו שולחנות כאלה בשרטוט." };
}

/** The things a call names by number and id, each with the block or the placed composite it belongs to:
 *  touching one part is touching all of it, as in the studio. */
export function thingsOf(doc: DesignDocumentContent, which: { tableNumbers?: readonly number[]; ids?: readonly string[] }): GroupRef[] | { error: string } {
  const refs: GroupRef[] = [];
  const missing: (number | string)[] = [];
  for (const n of which.tableNumbers ?? []) {
    const own = tablesNumbered(doc, n);
    if (own.length) refs.push(...own.map((t) => ({ kind: "table" as const, id: t.id })));
    else missing.push(n);
  }
  for (const id of which.ids ?? []) {
    if (doc.tables.some((t) => t.id === id)) refs.push({ kind: "table", id });
    else if (doc.placements.some((p) => p.id === id)) refs.push({ kind: "placement", id });
    else missing.push(id);
  }
  if (missing.length) return { error: `לא נמצאו בשרטוט: ${missing.join(", ")}.` };
  if (!refs.length) return { error: "לא נבחר דבר - שלחו tableNumbers או ids." };
  const seen = new Set<string>();
  return expandToGroups(doc, refs).filter((r) => !seen.has(`${r.kind}:${r.id}`) && !!seen.add(`${r.kind}:${r.id}`));
}

export const lockedIn = (doc: DesignDocumentContent, r: GroupRef): boolean => !!(r.kind === "table" ? doc.tables.find((t) => t.id === r.id) : doc.placements.find((p) => p.id === r.id))?.locked;
