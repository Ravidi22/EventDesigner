// An event's drawing, changed by an AI app (EVE-117 round 2, stage 4 — events:write, studios only):
// place_items, dress_tables, move_items, remove_items, set_item_measures, undo_last_change. Every change goes through
// ./design-change.ts (seal → the studio's reducer → a guarded write → audit); where things land is
// ./design-input.ts. Positions are never invented: a zone and a layout, or points in a zone's frame.
//
// What an AI does NOT draw (D4): stages and their parts, rugs and dance floors, curtains, drapes,
// sails and LED strips (they hang on a wall or a rail drawn by hand), aisles and composites. It says
// so, and the person draws them in Eve.
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Action } from "@/lib/design-document/actions";
import type { DesignDocumentContent, DesignTable, Placement, Point, SpreadKind } from "@/lib/design-document/types";
import { nextTableNumber } from "@/lib/design-document/groups";
import type { Product } from "@/lib/catalog/types";
import { anchorOf, CATEGORY_BY_ID, isRunner } from "@/lib/catalog/categories";
import { KANT_CATEGORY } from "@/lib/catalog/kant";
import { bedOf } from "@/lib/catalog/table-bed";
import { EDGE_DEFAULT_MM, EDGE_MAX_MM, GROUP_MAX, GROUP_MIN, SPREAD_KINDS, SPREAD_MAX, cleanSpread, spreadCount } from "@/lib/design-document/scatter";
import { defaultVariantId, resolve } from "@/lib/studio/catalog-resolver";
import { chairRowsCount, chairRowsLayout, cleanRows, FALLBACK_CHAIR } from "@/lib/design-document/chair-rows";
import { cleanSetting } from "@/lib/design-document/setting-clean";
import { ownHeightOf, ownMeasureActions, ownMeasuresShown, sizeOffered } from "@/lib/design-document/placed-size";
import { applied, changeDesign, undoLastChange, type ChangeOutcome, type Planned } from "./design-change";
import { ITEM_GAP_MM, ITEM_MARGIN_MM, layoutPoints, pickTables, TABLE_GAP_MM, TABLE_MARGIN_MM, type Occupied } from "./design-input";
import { designView, zoneAt, zoneBoxes, type ZoneBox } from "./event-view";
import type { EventScope } from "./event-read";
import { json, refused } from "./tool-kit";

type Register = (server: McpServer) => void;
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;
const EVENT_ID = z.string().uuid().describe("The event's id from list_events.");
const PRODUCT_ID = z.string().uuid().describe("A product's id from search_catalog.");
const TABLES = z
  .object({
    all: z.boolean().optional().describe("Every table on the plan."),
    numbers: z.array(z.number().int().min(0)).max(500).optional().describe("Tables by their number."),
    zone: z.string().max(120).optional().describe("Every table standing in this zone (by name)."),
  })
  .describe("Which tables: all, by number, or by zone.");

const answer = (o: ChangeOutcome) => (o.ok ? json(o.answer) : refused(o.refusal));
const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase("he").replace(/\s+/g, " ").trim();

/** Categories an AI does not draw, and why — in the words the person will read. */
const NOT_DRAWN: Record<string, string> = {
  stages: "במות", "stage-decks": "במות", "stage-stairs": "במות", "stage-skirts": "במות", "stage-barriers": "במות", "stage-backdrops": "במות", "stage-ramps": "במות", "stage-surfaces": "במות",
  rugs: "שטיחים", "dance-floors": "רחבות ריקודים", aisles: "שדרות", composites: "פריטים מורכבים",
};

function liveProduct(scope: EventScope, id: string): Product | undefined {
  return scope.products.find((p) => p.id === id && !p.archived);
}

/** The shade asked for by name, else the event's default for the row. */
function variantOf(product: Product, shade: string | undefined): string | { error: string } {
  if (!shade) return defaultVariantId(product);
  const v = product.variants.find((x) => !x.archived && fold(x.name) === fold(shade));
  return v ? v.id : { error: `ל״${product.name}״ אין גוון בשם ״${shade}״. הגוונים: ${product.variants.filter((x) => !x.archived).map((x) => x.name).join(", ") || "אין"}` };
}

/** Why this row cannot be put on the floor by an AI, or null. */
function floorRefusal(p: Product): string | null {
  if (p.composition || p.category === "composites") return `״${p.name}״ הוא פריט מורכב - מניחים אותו ב־Eve.`;
  if (NOT_DRAWN[p.category]) return `${NOT_DRAWN[p.category]} משרטטים ב־Eve, לא דרך החיבור.`;
  const cat = CATEGORY_BY_ID[p.category];
  if (cat?.anchor === "wall") return `״${p.name}״ נתלה על קיר או על מוט - משרטטים אותו ב־Eve.`;
  if (p.layer === "table" || anchorOf(p) === "table") return `״${p.name}״ הוא פריט על שולחן - השתמשו ב־dress_tables.`;
  return null;
}

/** The zone a call names — or the event's only zone. */
function zoneOf(scope: EventScope, name: string | undefined): ZoneBox | { error: string } {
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

/** A catalog row's footprint by product or variant id, mm (600 × 600 when it has none). */
function sizeOf(scope: EventScope, id: string): { w: number; h: number } {
  const p = scope.products.find((x) => x.id === id || x.variants.some((v) => v.id === id));
  const d = p?.dimensions;
  return { w: d?.diameterMm || d?.widthMm || 600, h: d?.diameterMm || d?.depthMm || 600 };
}

/** Everything standing on the floor, as boxes in mm, each with the id of what it is — what a new or
 *  moved item must keep clear of. */
function floorBoxes(scope: EventScope): (Occupied & { id: string })[] {
  const mmPer = scope.doc.calibration?.mmPerUnit || 1;
  const tables = scope.doc.tables.map((t) => {
    const w = t.sizeMm?.widthMm ?? t.diameterMm ?? t.widthMm ?? 1800;
    const d = t.sizeMm?.depthMm ?? t.diameterMm ?? t.depthMm ?? 1800;
    return { id: t.id, x: t.position.x * mmPer, y: t.position.y * mmPer, widthMm: w, depthMm: d };
  });
  const items = scope.doc.placements
    .filter((p) => p.layer === "floor" && !p.tableId && !p.perch)
    .map((p) => {
      const s = sizeOf(scope, p.variantId);
      const w = p.sizeMm?.widthMm ?? s.w;
      const d = p.sizeMm?.depthMm ?? s.h;
      return { id: p.id, x: p.position.x * mmPer, y: p.position.y * mmPer, widthMm: w, depthMm: d };
    });
  return [...tables, ...items];
}

/** The table numbers the plan shows, as get_event_design reads them, with each table's zone. */
function tableList(scope: EventScope) {
  return designView(scope.doc, scope.plan, { label: () => undefined, category: () => undefined, chairOf: () => undefined }).tables;
}

/** Numbers for `n` new tables, as the studio numbers an added table (nextTableNumber): after the
 *  highest number the plan SHOWS (a block's own, a banquette's held one), never by a table's raw
 *  `number`, which a block member, an unnumbered or a reserve table keeps hidden underneath. */
export function nextNumbers(doc: DesignDocumentContent, n: number): number[] {
  const first = nextTableNumber(doc);
  return Array.from({ length: n }, (_, i) => first + i);
}

export const DESIGN_TOOLS = {
  place_items: (server) =>
    server.registerTool(
      "place_items",
      {
        title: "Place items on an event's drawing",
        description: [
          "Puts catalog items on the event's plan, in a zone of its venue: tables (with their seats and chair), chairs in ceremony rows, bars, chuppahs, arches, lounge furniture, plants, columns, backdrops - and ceiling items (a chandelier over the dance floor).",
          "Layouts: grid (fills the zone, centred, kept clear of the walls and of what stands there), row (one row across the zone, at rowYCm or the middle), center (the zone's middle), at (one point per item, cm from the zone's top-left corner - the frame get_event_design's atCm reads in).",
          "All or none: when they do not all fit, nothing is placed and the answer says how many would. Before a change the drawing as it was is kept as a version (undo_last_change puts it back).",
          "Not drawn by you: stages, rugs, dance floors, curtains, drapes, sails, LED strips, aisles and composites - the person draws those in Eve. Items ON tables go through dress_tables.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          productId: PRODUCT_ID,
          shade: z.string().max(80).optional().describe("A shade of the product, by name."),
          count: z.number().int().min(1).max(200).describe("How many (for chair rows: how many blocks)."),
          zone: z.string().max(120).optional().describe("A zone of the event's venue, by name (optional when the event stands in one zone)."),
          layout: z.enum(["grid", "row", "center", "at"]),
          at: z.array(z.object({ xCm: z.number().min(0).max(100_000), yCm: z.number().min(0).max(100_000) })).max(200).optional(),
          rowYCm: z.number().min(0).max(100_000).optional(),
          gapCm: z.number().min(0).max(2000).optional().describe("Space between two of them, edge to edge (tables: without their chairs). Defaults: tables 150, other items 50."),
          seats: z.number().int().min(0).max(60).optional().describe("A table's seats, when not the row's own."),
          chair: PRODUCT_ID.optional().describe("The chair round each new table (a chairs row)."),
          chairRows: z.object({ rows: z.number().int().min(1).max(60), perRow: z.number().int().min(1).max(60), aisleCm: z.number().min(0).max(600).optional() }).optional().describe("For a chairs row: a ceremony block of rows."),
        },
        annotations: WRITE,
      },
      async (input) => answer(await changeDesign(input.eventId, "place_items", (scope) => planPlace(scope, input))),
    ),

  dress_tables: (server) =>
    server.registerTool(
      "dress_tables",
      {
        title: "Dress tables",
        description: [
          "Dresses tables the way the studio's \"apply to tables\" does: items ON the table (cloth, runner, centrepiece, flowers, candlesticks, vases, plates, napkins) - a table wears ONE cloth, so a cloth replaces the cloth it had; another shade of an item already there is recoloured, not doubled; ceiling items (chandeliers, pendants) are hung OVER each table;",
          "the chair round the tables (a chairs row); and a saved place setting (a place-settings row) laid at every seat. clearFirst takes what stands on those tables off before dressing them.",
          "MANY OF ONE THING on each table (small vases, tea lights, a single flower in a little vase): give the item a quantity (at most 48 with a layout) and a layout - line (evenly along the table's centre line), groups (groupSize at a time, 2-12, default 4; the last group takes the rest) or scatter (spread naturally over the top, as if by hand). With a layout, edgeCm (whole cm, 0-100, default 20) is the AREA the copies keep to: the table's own shape, that far in from its edge (held to what each table leaves; only with a layout). Eve lays the copies itself inside it, clear of the place-setting pieces and of what else stands there, and every table gets its OWN arrangement; the quote and the packing list count the quantity. A table already wearing the item takes the new quantity and layout. Without a layout, quantity is a count on one spot, as before.",
          "Which tables: all, by number, or by zone.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          tables: TABLES,
          items: z
            .array(
              z.object({
                productId: PRODUCT_ID,
                shade: z.string().max(80).optional(),
                quantity: z.number().int().min(1).max(50).optional(),
                layout: z.enum(SPREAD_KINDS as unknown as [SpreadKind, ...SpreadKind[]]).optional(),
                groupSize: z.number().int().min(GROUP_MIN).max(GROUP_MAX).optional(),
                edgeCm: z.number().int().min(0).max(EDGE_MAX_MM / 10).optional(),
              }),
            )
            .max(20)
            .optional(),
          chair: PRODUCT_ID.optional(),
          placeSetting: PRODUCT_ID.optional(),
          clearFirst: z.boolean().optional(),
        },
        annotations: WRITE,
      },
      async (input) => answer(await changeDesign(input.eventId, "dress_tables", (scope) => planDress(scope, input))),
    ),

  move_items: (server) =>
    server.registerTool(
      "move_items",
      {
        title: "Move tables or items",
        description:
          "Moves tables (by number) or loose items (by id from get_event_design) to a point in a zone - cm from the zone's top-left corner. What stands on a table moves with it. Locked ones are not moved.",
        inputSchema: {
          eventId: EVENT_ID,
          moves: z
            .array(
              z.object({
                tableNumber: z.number().int().min(0).optional(),
                itemId: z.string().uuid().optional(),
                zone: z.string().max(120).optional(),
                atCm: z.object({ x: z.number().min(0).max(100_000), y: z.number().min(0).max(100_000) }),
              }),
            )
            .min(1)
            .max(200),
        },
        annotations: WRITE,
      },
      async (input) => answer(await changeDesign(input.eventId, "move_items", (scope) => planMove(scope, input))),
    ),

  remove_items: (server) =>
    server.registerTool(
      "remove_items",
      {
        title: "Remove tables or items from a drawing",
        description:
          "Takes tables (by number - what stands on one goes with it; what hangs over it stays) or items (by id from get_event_design) off the event's plan. Locked ones stay. The drawing as it was is kept as a version: undo_last_change puts it back. The catalog is never touched.",
        inputSchema: {
          eventId: EVENT_ID,
          tableNumbers: z.array(z.number().int().min(0)).max(500).optional(),
          itemIds: z.array(z.string().uuid()).max(500).optional(),
        },
        annotations: { ...WRITE, destructiveHint: true },
      },
      async (input) => answer(await changeDesign(input.eventId, "remove_items", (scope) => planRemove(scope, input))),
    ),

  set_item_measures: (server) =>
    server.registerTool(
      "set_item_measures",
      {
        title: "Set a placed item's own height or size",
        description: [
          "Gives placed items (by id from get_event_design - loose or standing on a table) a height and/or a width x depth of their OWN, for this drawing only, as the item's measures panel in Eve does: the catalog row, its price and its count do not change.",
          "Whole centimetres. heightCm: null puts the catalog's height back; sizeCm: null the catalog's size. A round item has one measurement: width is its diameter. A size is held to the item's own range and step where its row has one.",
          "Not every item takes them: what takes its height from what it covers or hangs on (cloths, runners, rugs, curtains, LED strips), stages and their parts, chair rows and composites are refused. All or none; locked items are skipped.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          items: z
            .array(
              z.object({
                itemId: z.string().uuid().describe("An item's id from get_event_design."),
                heightCm: z.number().int().min(1).max(3000).nullable().optional().describe("Its own height, whole cm; null = the catalog's."),
                sizeCm: z
                  .object({ width: z.number().int().min(1).max(10_000), depth: z.number().int().min(1).max(10_000).optional() })
                  .nullable()
                  .optional()
                  .describe("Its own width x depth, whole cm (a round item: width = its diameter, depth ignored); null = the catalog's."),
              }),
            )
            .min(1)
            .max(200),
        },
        annotations: WRITE,
      },
      async (input) => answer(await changeDesign(input.eventId, "set_item_measures", (scope) => planMeasures(scope, input))),
    ),

  undo_last_change: (server) =>
    server.registerTool(
      "undo_last_change",
      {
        title: "Undo your last change to a drawing",
        description:
          "Puts the event's drawing back as it was before YOUR last change to it - only while nobody has changed it since (otherwise the person goes back to a version in Eve).",
        inputSchema: { eventId: EVENT_ID },
        annotations: WRITE,
      },
      async ({ eventId }) => answer(await undoLastChange(eventId)),
    ),
} satisfies Record<string, Register>;

// ── the plans: what each tool makes of the drawing (synchronous, inside inCatalog) ──

interface PlaceInput {
  productId: string;
  shade?: string;
  count: number;
  zone?: string;
  layout: "grid" | "row" | "center" | "at";
  at?: { xCm: number; yCm: number }[];
  rowYCm?: number;
  gapCm?: number;
  seats?: number;
  chair?: string;
  chairRows?: { rows: number; perRow: number; aisleCm?: number };
}

function planPlace(scope: EventScope, input: PlaceInput): Planned {
  const product = liveProduct(scope, input.productId);
  if (!product) return { error: "אין מוצר פעיל עם המזהה הזה - חפשו אותו ב־search_catalog." };
  const why = floorRefusal(product);
  if (why) return { error: why };
  const variant = variantOf(product, input.shade);
  if (typeof variant !== "string") return variant;
  const zone = zoneOf(scope, input.zone);
  if ("error" in zone) return zone;
  const isTable = product.category === "tables";
  if (input.chairRows && product.category !== "chairs") return { error: "שורות כיסאות - רק לשורת כיסאות מהקטלוג." };
  if ((input.seats !== undefined || input.chair) && !isTable) return { error: "מקומות ישיבה וכיסא - רק לשולחנות." };

  const d = product.dimensions;
  const rows = input.chairRows ? cleanRows({ rows: input.chairRows.rows, perRow: input.chairRows.perRow, ...(input.chairRows.aisleCm ? { aisleMm: input.chairRows.aisleCm * 10 } : {}) }) : undefined;
  const chairSize = { widthMm: d.widthMm || FALLBACK_CHAIR.widthMm, depthMm: d.depthMm || FALLBACK_CHAIR.depthMm };
  const block = rows ? chairRowsLayout(rows, chairSize) : undefined;
  // `||`: a row with no size (0 or none) is laid out AND drawn at 600 × 600 (PR #94 review).
  const widthMm = block?.widthMm || d.diameterMm || d.widthMm || 600;
  const depthMm = block?.depthMm || d.diameterMm || d.depthMm || 600;
  const ceiling = product.layer === "ceiling";
  const laid = layoutPoints({
    count: input.count,
    layout: input.layout,
    zone,
    widthMm,
    depthMm,
    gapMm: input.gapCm !== undefined ? input.gapCm * 10 : isTable ? TABLE_GAP_MM : ITEM_GAP_MM,
    marginMm: isTable ? TABLE_MARGIN_MM : ITEM_MARGIN_MM,
    at: input.at,
    rowYCm: input.rowYCm,
    occupied: ceiling ? [] : floorBoxes(scope),
  });
  if ("error" in laid) return laid;

  const mmPer = scope.doc.calibration?.mmPerUnit || 1;
  const toDoc = (p: Point): Point => ({ x: Math.round(p.x / mmPer), y: Math.round(p.y / mmPer) });
  const actions: Action[] = [];
  if (isTable) {
    const numbers = nextNumbers(scope.doc, laid.points.length);
    const seats = input.seats ?? (Number(product.categoryFields?.seats) > 0 ? Number(product.categoryFields?.seats) : undefined);
    const ids: string[] = [];
    laid.points.forEach((p, i) => {
      const id = crypto.randomUUID();
      ids.push(id);
      const table: DesignTable = {
        id,
        number: numbers[i],
        position: toDoc(p),
        rotation: 0,
        type: product.name,
        variantId: variant,
        ...(d.diameterMm ? { diameterMm: d.diameterMm } : { widthMm, depthMm }),
        ...(seats ? { seats } : {}),
      };
      actions.push({ type: "addTable", table });
    });
    if (input.chair) {
      const chair = liveProduct(scope, input.chair);
      if (!chair || chair.category !== "chairs") return { error: "הכיסא צריך להיות מוצר פעיל בקטגוריית כיסאות." };
      actions.push({ type: "setTableChair", ids, variantId: defaultVariantId(chair) });
    }
    return { actions, what: `${laid.points.length} × ״${product.name}״`, answer: { placed: laid.points.length, tables: numbers, zone: zone.name } };
  }
  const ids: string[] = [];
  for (const p of laid.points) {
    const id = crypto.randomUUID();
    ids.push(id);
    const placement: Placement = {
      id,
      variantId: variant,
      layer: product.layer,
      position: toDoc(p),
      rotation: 0,
      scale: 1,
      quantity: rows ? chairRowsCount(rows) : 1,
      ...(rows ? { rows } : {}),
    };
    actions.push({ type: "addPlacement", placement });
  }
  return { actions, what: `${laid.points.length} × ״${product.name}״`, answer: { placed: laid.points.length, itemIds: ids, zone: zone.name } };
}

interface DressInput {
  tables: { all?: boolean; numbers?: number[]; zone?: string };
  items?: DressItemInput[];
  chair?: string;
  placeSetting?: string;
  clearFirst?: boolean;
}

interface DressItemInput {
  productId: string;
  shade?: string;
  quantity?: number;
  layout?: SpreadKind;
  groupSize?: number;
  /** The area's edge, whole cm (EVE-210) — only with a layout; 20 when a layout is given without it. */
  edgeCm?: number;
}

/** One item as dress_tables sends it to every table: a plain count, or — with a layout — a SPREAD
 *  (EVE-210, lib/design-document/scatter.ts): quantity copies laid by the rule on each table, each
 *  table its own. The studio's "פיזור" writes the same fields. */
/** A spread lays at most SPREAD_MAX copies (the schema allows 50 for a count on one spot): asked for
 *  more with a layout, the call is refused with the limit rather than laying fewer than asked. */
export function spreadLimit(it: Pick<DressItemInput, "quantity" | "layout" | "edgeCm">, name: string): string | null {
  if (it.edgeCm !== undefined && !it.layout) return `edgeCm הוא השטח של פיזור - הוא בא רק עם layout (״${name}״).`;
  if (it.edgeCm !== undefined && (!Number.isInteger(it.edgeCm) || it.edgeCm < 0 || it.edgeCm > EDGE_MAX_MM / 10)) return `edgeCm הוא מספר שלם של ס״מ, 0 עד ${EDGE_MAX_MM / 10}.`;
  return it.layout && (it.quantity ?? 1) > SPREAD_MAX ? `פיזור על שולחן הוא עד ${SPREAD_MAX} - ביקשת ${it.quantity} של ״${name}״.` : null;
}

export function dressPlacement(variantId: string, it: Pick<DressItemInput, "quantity" | "layout" | "groupSize" | "edgeCm">): Omit<Placement, "id" | "tableId"> {
  // A new spread keeps to an area, 20 cm in unless asked otherwise — as the studio's "פיזור" does.
  const spread = it.layout ? cleanSpread({ kind: it.layout, groupSize: it.groupSize, edgeMm: (it.edgeCm ?? EDGE_DEFAULT_MM / 10) * 10 }) : undefined;
  const quantity = spread ? spreadCount(it.quantity ?? 1) : it.quantity ?? 1;
  return { variantId, layer: "table", quantity, position: { x: 0, y: 0 }, rotation: 0, scale: 1, ...(spread ? { spread } : {}) };
}

function planDress(scope: EventScope, input: DressInput): Planned {
  const list = tableList(scope);
  const zone = input.tables.zone ? zoneOf(scope, input.tables.zone) : undefined;
  if (zone && "error" in zone) return zone;
  const picked = pickTables(list, { ...input.tables, zone: zone?.name });
  if (picked.missing.length) return { error: `אין בשרטוט שולחנות במספרים ${picked.missing.join(", ")}.` };
  if (!picked.ids.length) return { error: "לא נבחרו שולחנות - all, numbers או zone." };
  if (!input.items?.length && !input.chair && !input.placeSetting && !input.clearFirst) return { error: "לא נשלח מה לשים על השולחנות." };
  const ids = picked.ids;
  const actions: Action[] = [];
  const names: string[] = [];

  if (input.clearFirst) {
    const wanted = new Set(ids);
    for (const p of scope.doc.placements) if (p.tableId && wanted.has(p.tableId) && p.layer === "table" && !p.locked) actions.push({ type: "removePlacement", id: p.id });
  }

  // Every cloth (product and shade ids), so a table already dressed in another cloth is recoloured
  // rather than given a second one — the studio's coverIds.
  const coverIds = scope.products.filter((p) => anchorOf(p) === "table").flatMap((p) => [p.id, ...p.variants.map((v) => v.id)]);
  for (const it of input.items ?? []) {
    const product = liveProduct(scope, it.productId);
    if (!product) return { error: `אין מוצר פעיל עם המזהה ${it.productId}.` };
    if (product.composition || product.category === "composites") return { error: `״${product.name}״ הוא פריט מורכב - מלבישים אותו ב־Eve.` };
    const variant = variantOf(product, it.shade);
    if (typeof variant !== "string") return variant;
    names.push(product.name);
    if (product.layer === "ceiling" && CATEGORY_BY_ID[product.category]?.anchor !== "wall") {
      actions.push({
        type: "hangOverTables",
        mode: "add",
        hangs: ids.map((tableId) => {
          const t = scope.doc.tables.find((x) => x.id === tableId)!;
          return { tableId, items: [{ variantId: variant, layer: "ceiling" as const, quantity: it.quantity ?? 1, position: t.position, rotation: 0, scale: 1 }] };
        }),
      });
      continue;
    }
    if (product.layer !== "table") return { error: `״${product.name}״ לא עומד על שולחן - מניחים אותו ב־place_items.` };
    const tooMany = spreadLimit(it, product.name);
    if (tooMany) return { error: tooMany };
    const placement = dressPlacement(variant, it);
    // A cloth, a runner, a garden bed or a קאנט lies along the table: one of it, never laid by a rule.
    if (placement.spread && (anchorOf(product) === "table" || isRunner(product) || product.category === KANT_CATEGORY || !!bedOf(product.appearance)))
      return { error: `״${product.name}״ נפרש לאורך השולחן - אין לו layout.` };
    actions.push({
      type: "applyToTables",
      tableIds: ids,
      placement,
      replaces: anchorOf(product) === "table" ? coverIds : product.variants.map((v) => v.id),
    });
  }

  if (input.chair) {
    const chair = liveProduct(scope, input.chair);
    if (!chair || chair.category !== "chairs") return { error: "הכיסא צריך להיות מוצר פעיל בקטגוריית כיסאות." };
    actions.push({ type: "setTableChair", ids, variantId: defaultVariantId(chair) });
    names.push(chair.name);
  }
  if (input.placeSetting) {
    const set = liveProduct(scope, input.placeSetting);
    const recipe = set?.category === "place-settings" ? cleanSetting(set.appearance?.setting) : undefined;
    if (!set || !recipe) return { error: "סט כלי השולחן צריך להיות מוצר פעיל בקטגוריית סטי כלי שולחן, עם חלקים." };
    actions.push({ type: "setTableSetting", ids, setting: { ...recipe, fromId: set.id } });
    names.push(set.name);
  }
  return { actions, what: `הלבשת ${ids.length} שולחנות${names.length ? ` (${names.join(", ")})` : ""}`, answer: { tables: ids.length, dressedWith: names } };
}

interface MoveInput {
  moves: { tableNumber?: number; itemId?: string; zone?: string; atCm: { x: number; y: number } }[];
}

function planMove(scope: EventScope, input: MoveInput): Planned {
  const mmPer = scope.doc.calibration?.mmPerUnit || 1;
  const moves: { kind: "table" | "placement"; id: string; position: Point }[] = [];
  const skipped: string[] = [];
  const thingOf = (m: MoveInput["moves"][number]) => {
    const table = m.tableNumber !== undefined ? scope.doc.tables.find((t) => !t.unnumbered && t.number === m.tableNumber) : undefined;
    const item = m.itemId ? scope.doc.placements.find((p) => p.id === m.itemId && !p.tableId && !p.perch) : undefined;
    return { table, item };
  };
  // A move lands as place_items' "at" does (PR #94 review): the whole footprint inside the zone and
  // clear of what stands there — not only its centre. What this call moves does not block another
  // of its moves (two tables can swap); where an earlier move of the call landed does.
  const boxes = floorBoxes(scope);
  const named = new Set(input.moves.map((m) => { const { table, item } = thingOf(m); return (table ?? item)?.id; }));
  const landed: Occupied[] = [];
  for (const m of input.moves) {
    if ((m.tableNumber === undefined) === (m.itemId === undefined)) return { error: "בכל הזזה - tableNumber או itemId, אחד מהם." };
    const { table, item } = thingOf(m);
    if (!table && !item) return { error: m.tableNumber !== undefined ? `אין שולחן ${m.tableNumber} בשרטוט.` : `אין פריט חופשי ${m.itemId} בשרטוט.` };
    const thing = (table ?? item)!;
    if (thing.locked) {
      skipped.push(table ? `שולחן ${table.number}` : m.itemId!);
      continue;
    }
    const zone = zoneOf(scope, m.zone ?? zoneAt({ x: thing.position.x * mmPer, y: thing.position.y * mmPer }, [], zoneBoxes(scope.plan.all, scope.plan.mmPerUnit))?.name);
    if ("error" in zone) return zone;
    const own = boxes.find((b) => b.id === thing.id);
    const size = own ?? (() => { const s = sizeOf(scope, item?.variantId ?? ""); return { widthMm: s.w, depthMm: s.h }; })();
    const laid = layoutPoints({
      count: 1,
      layout: "at",
      at: [{ xCm: m.atCm.x, yCm: m.atCm.y }],
      zone,
      widthMm: size.widthMm,
      depthMm: size.depthMm,
      gapMm: 0,
      marginMm: 0,
      // A ceiling item keeps clear of nothing on the floor; it still has to hang inside the zone.
      occupied: own ? [...boxes.filter((b) => !named.has(b.id)), ...landed] : [],
    });
    if ("error" in laid) return { error: laid.error };
    const mm = laid.points[0];
    if (own) landed.push({ x: mm.x, y: mm.y, widthMm: size.widthMm, depthMm: size.depthMm });
    moves.push({ kind: table ? "table" : "placement", id: thing.id, position: { x: Math.round(mm.x / mmPer), y: Math.round(mm.y / mmPer) } });
  }
  if (!moves.length) return { error: "כל מה שביקשת להזיז נעול.", skipped };
  return { actions: [{ type: "moveMany", moves }], what: `הזזת ${moves.length} פריטים`, answer: { moved: moves.length, ...(skipped.length ? { lockedSkipped: skipped } : {}) } };
}

function planRemove(scope: EventScope, input: { tableNumbers?: number[]; itemIds?: string[] }): Planned {
  const actions: Action[] = [];
  const skipped: string[] = [];
  const missing: string[] = [];
  for (const n of input.tableNumbers ?? []) {
    const t = scope.doc.tables.find((x) => !x.unnumbered && x.number === n);
    if (!t) missing.push(`שולחן ${n}`);
    else if (t.locked) skipped.push(`שולחן ${n}`);
    else actions.push({ type: "removeTable", id: t.id });
  }
  for (const id of input.itemIds ?? []) {
    const p = scope.doc.placements.find((x) => x.id === id);
    if (!p) missing.push(id);
    else if (p.locked) skipped.push(id);
    else actions.push({ type: "removePlacement", id });
  }
  if (missing.length) return { error: `לא נמצאו בשרטוט: ${missing.join(", ")}` };
  if (!actions.length) return { error: skipped.length ? "כל מה שביקשת להסיר נעול." : "לא נבחר מה להסיר." };
  return { actions, what: `הסרת ${actions.length} פריטים`, answer: { removed: actions.length, ...(skipped.length ? { lockedSkipped: skipped } : {}) } };
}

export interface MeasuresInput {
  items: { itemId: string; heightCm?: number | null; sizeCm?: { width: number; depth?: number } | null }[];
}

/** A copy's own measures, through the studio's own edit (placed-size.ts ownMeasureActions — the ״מידות״
 *  panel's gate, whole centimetres, a resizable row's range and step, a scale folded in): all or none. */
export function planMeasures(scope: Pick<EventScope, "doc">, input: MeasuresInput): Planned {
  const actions: Action[] = [];
  const skipped: string[] = [];
  const done: string[] = [];
  // Each item once: a second edit of one copy would be planned against the copy as it was read.
  const twice = input.items.find((it, i) => input.items.findIndex((x) => x.itemId === it.itemId) !== i);
  if (twice) return { error: `הפריט ${twice.itemId} מופיע פעמיים - שלחו את המידות שלו פעם אחת.` };
  for (const it of input.items) {
    const p = scope.doc.placements.find((x) => x.id === it.itemId);
    if (!p) return { error: `אין בשרטוט פריט ${it.itemId}.` };
    const product = resolve(p.variantId)?.product;
    const name = product?.name ?? "הפריט";
    if (it.heightCm === undefined && it.sizeCm === undefined) return { error: `לא נשלח מה לשנות ב״${name}״ - heightCm או sizeCm.` };
    if (!product) return { error: `״${it.itemId}״ אינו פריט מהקטלוג - את המידות שלו משנים ב־Eve.` };
    if (it.heightCm !== undefined && !ownHeightOf(p, product)) return { error: `ל״${name}״ אין גובה משלו בשרטוט: הגובה שלו של הקטלוג, או של מה שהוא מכסה או תלוי עליו.` };
    const own = it.sizeCm !== undefined ? sizeOffered(p, product) : null;
    if (it.sizeCm !== undefined && !own) return { error: `ל״${name}״ אין רוחב ועומק משלו בשרטוט.` };
    if (p.locked) {
      skipped.push(it.itemId);
      continue;
    }
    // A depth left out keeps the depth it is drawn at; a round item's depth follows its diameter.
    const drawnDepthMm = ownMeasuresShown(p, product).sizeMm?.depthMm ?? own?.catalog.depthMm ?? 0;
    const size = it.sizeCm ? { widthMm: it.sizeCm.width * 10, depthMm: own?.axes.uniform ? it.sizeCm.width * 10 : it.sizeCm.depth !== undefined ? it.sizeCm.depth * 10 : drawnDepthMm } : it.sizeCm;
    actions.push(
      ...ownMeasureActions(p, product, {
        ...(it.heightCm !== undefined ? { heightMm: it.heightCm === null ? null : it.heightCm * 10 } : {}),
        ...(size !== undefined ? { size } : {}),
      }),
    );
    done.push(it.itemId);
  }
  if (!done.length) return { error: "כל מה שביקשת לשנות נעול.", skipped };
  // What each copy stands at now — after the module, the range and whole centimetres had their say.
  const after = applied(scope.doc, actions);
  // null = the catalog's; a measure the item does not take is left out.
  const cm = (mm: number) => Math.round(mm / 10);
  const items = done.map((id) => {
    const p = after.placements.find((x) => x.id === id)!;
    const product = resolve(p.variantId)?.product;
    const m = ownMeasuresShown(p, product);
    return {
      itemId: id,
      ...(ownHeightOf(p, product) ? { heightCm: m.heightMm !== undefined ? cm(m.heightMm) : null } : {}),
      ...(sizeOffered(p, product) ? { sizeCm: m.sizeMm ? (m.uniform ? { diameter: cm(m.sizeMm.widthMm) } : { width: cm(m.sizeMm.widthMm), depth: cm(m.sizeMm.depthMm) }) : null } : {}),
    };
  });
  return { actions, what: `מידות ל־${done.length} פריטים`, answer: { changed: done.length, items, ...(skipped.length ? { lockedSkipped: skipped } : {}) } };
}
