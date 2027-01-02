// An event's drawing, changed by an AI app (EVE-117 round 2, stage 4 — events:write, studios only):
// place_items, dress_tables, move_items, remove_items, set_item_measures, undo_last_change. Every change goes through
// ./design-change.ts (seal → the studio's reducer → a guarded write → audit); where things land is
// ./design-input.ts. Positions are never invented: a zone and a layout, or points in a zone's frame.
//
// Tables joined into a block, and the parts of a placed composite, are ONE thing here as they are in
// the studio: named by any part, moved, dressed and taken off whole (EVE-224).
//
// Stages, rugs and dance floors are ./tools-stages.ts. What an AI does NOT draw (D4): curtains, drapes,
// sails and LED strips (they hang on a wall or a rail drawn by hand) and aisles. It says so, and the
// person draws them in Eve.
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Action } from "@/lib/design-document/actions";
import type { DesignDocumentContent, DesignTable, Placement, Point, SpreadKind } from "@/lib/design-document/types";
import { nextTableNumber, type GroupRef } from "@/lib/design-document/groups";
import { emptyStructure } from "@/lib/venues/structure";
import type { Product } from "@/lib/catalog/types";
import { anchorOf, CATEGORY_BY_ID, isRunner } from "@/lib/catalog/categories";
import { KANT_CATEGORY } from "@/lib/catalog/kant";
import { bedOf } from "@/lib/catalog/table-bed";
import { EDGE_DEFAULT_MM, EDGE_MAX_MM, GROUP_MAX, GROUP_MIN, SPREAD_KINDS, SPREAD_MAX, cleanSpread, spreadCount } from "@/lib/design-document/scatter";
import { defaultVariantId, resolve } from "@/lib/studio/catalog-resolver";
import { chairRowsCount, chairRowsLayout, cleanRows, FALLBACK_CHAIR } from "@/lib/design-document/chair-rows";
import { cleanSetting } from "@/lib/design-document/setting-clean";
import { isAreaMix, isFlowerArea } from "@/lib/design-document/flower-area";
import { ownHeightOf, ownMeasureActions, ownMeasuresShown, sizeOffered } from "@/lib/design-document/placed-size";
import { applied, changeDesign, undoLastChange, type Planned } from "./design-change";
import { answer, EVENT_ID, liveProduct, lockedIn, PRODUCT_ID, tableName, TABLES, tablesOf, thingsOf, variantOf, WRITE, zoneOf, type TablesInput } from "./design-shared";
import { movedAreaProblem } from "./tools-areas";
import { ITEM_GAP_MM, ITEM_MARGIN_MM, layoutPoints, TABLE_GAP_MM, TABLE_MARGIN_MM, type Occupied } from "./design-input";
import { zoneAt, zoneBoxes, type ZoneBox } from "./event-view";
import { meantAreas } from "@/lib/studio/keep-out";
import { CLEAR_REASON_LABEL, CLEAR_REASONS, type ClearReason } from "@/lib/venues/clear-area";
import { pointInPolygon } from "@/lib/venues/faces";
import type { EventScope } from "./event-read";
import { classifyStack, clipActions, coverIdsOf, hungOver, stackBoxesOf } from "@/app/(app)/studio/moves";
import { memberAt, unitsOf } from "@/app/(app)/studio/dressing-units";
import { hangPointOf, hangTargetsOf, positionHungAt, tableUnderHang } from "@/app/(app)/studio/hang-targets";
import { arrangedStructure } from "@/lib/design-document/features";
import { clipOf, isTableSet } from "@/lib/catalog/composition";
import { tagComposite } from "@/lib/design-document/composites";
import { autoStack, floorStack, landOnTop, type StackRef } from "@/lib/design-document/stacking";
import { pasteInto } from "@/lib/studio/clipboard";
import { defaultSetFor, laysNewTables } from "@/lib/studio/default-set";
import { isRailed } from "@/lib/studio/rail";

type Register = (server: McpServer) => void;
/** Categories an AI does not draw, and why — in the words the person will read. */
const NOT_DRAWN: Record<string, string> = {
  stages: "במות", "stage-decks": "במות", "stage-stairs": "במות", "stage-skirts": "במות", "stage-barriers": "במות", "stage-backdrops": "במות", "stage-ramps": "במות", "stage-surfaces": "במות",
  rugs: "שטיחים", "dance-floors": "רחבות ריקודים", aisles: "שדרות",
};

/** No venue: what a composite is measured in, by itself. */
const NO_VENUE = emptyStructure();

/** An area mix is priced and counted per m² of an area drawn: put down as an item it would be a price per piece. */
const MIX_REFUSAL = (name: string) => `״${name}״ הוא מיקס לאזור פרחים - מציירים איתו אזור ב־draw_flower_area.`;

/** Why this row cannot be put on the floor by an AI, or null. */
function floorRefusal(p: Product): string | null {
  if (p.composition && (isTableSet(p.composition) || p.composition.frame)) return `״${p.name}״ הוא עיצוב שולחן - שמים אותו על שולחנות ב־apply_table_design.`;
  if (p.category === "composites" && !p.composition) return `ב״${p.name}״ אין רכיבים להניח.`;
  if (isAreaMix(p)) return MIX_REFUSAL(p.name);
  if (NOT_DRAWN[p.category]) return `${NOT_DRAWN[p.category]} משרטטים ב־Eve, לא דרך החיבור.`;
  const cat = CATEGORY_BY_ID[p.category];
  if (cat?.anchor === "wall") return `״${p.name}״ נתלה על קיר או על מוט - משרטטים אותו ב־Eve.`;
  if (p.layer === "table" || anchorOf(p) === "table") return `״${p.name}״ הוא פריט על שולחן - השתמשו ב־dress_tables.`;
  return null;
}

/** A catalog row's footprint by product or variant id, mm (600 × 600 when it has none). */
function sizeOf(scope: Pick<EventScope, "products">, id: string): { w: number; h: number } {
  const p = scope.products.find((x) => x.id === id || x.variants.some((v) => v.id === id));
  const d = p?.dimensions;
  return { w: d?.diameterMm || d?.widthMm || 600, h: d?.diameterMm || d?.depthMm || 600 };
}

const CHAIR_SHADE = z.string().max(80).optional().describe("A shade of that chair, by name. Omit = its first.");

/** The chair a call names, in the shade it names. */
function chairOf(scope: EventScope, id: string, shade?: string): { variantId: string; name: string } | { error: string } {
  const chair = liveProduct(scope, id);
  if (!chair || chair.category !== "chairs") return { error: "הכיסא צריך להיות מוצר פעיל בקטגוריית כיסאות." };
  const variantId = variantOf(chair, shade);
  return typeof variantId === "string" ? { variantId, name: chair.name } : variantId;
}

/** Everything standing on the floor, as boxes in mm, each with the id of what it is — what a new or
 *  moved item must keep clear of. Never a flower area: it lies under everything (EVE-211), and tables
 *  stand in a garden. What lies UNDER other things says so: what stands on it goes through `inTheWay`. */
export function floorBoxes(scope: Pick<EventScope, "doc" | "products">): FloorBox[] {
  const mmPer = scope.doc.calibration?.mmPerUnit || 1;
  const tables = scope.doc.tables.map((t) => {
    const w = t.sizeMm?.widthMm ?? t.diameterMm ?? t.widthMm ?? 1800;
    const d = t.sizeMm?.depthMm ?? t.diameterMm ?? t.depthMm ?? 1800;
    return { id: t.id, x: t.position.x * mmPer, y: t.position.y * mmPer, widthMm: w, depthMm: d };
  });
  const items = scope.doc.placements
    .filter((p) => p.layer === "floor" && !p.tableId && !p.perch && !isFlowerArea(p, resolve(p.variantId)?.product))
    .map((p) => {
      const s = sizeOf(scope, p.variantId);
      const w = p.sizeMm?.widthMm ?? s.w;
      const d = p.sizeMm?.depthMm ?? s.h;
      const under = p.stage ? ("stage" as const) : RUGS.includes(resolve(p.variantId)?.product.category ?? "") ? ("rug" as const) : undefined;
      return { id: p.id, x: p.position.x * mmPer, y: p.position.y * mmPer, widthMm: w, depthMm: d, ...(under ? { under } : {}) };
    });
  return [...tables, ...items];
}

/** What is laid on the floor and walked on. */
export const RUGS: readonly string[] = ["rugs", "dance-floors"];

export type FloorBox = Occupied & { id: string; under?: "rug" | "stage" };
/** The boxes a thing has to keep clear of. A carpet or a dance floor is never one: the room stands on
 *  it. A stage is one for a layout Eve makes, and not for a point somebody named: tables stand on stages. */
export const inTheWay = (boxes: readonly FloorBox[], named: boolean): FloorBox[] => boxes.filter((b) => b.under !== "rug" && !(named && b.under === "stage"));

/** Room for a table's chairs beside an area kept free of tables. */
const CHAIRS_MM = 450;
/** The areas meant to stay free of tables (lib/studio/keep-out.ts), as boxes: what a layout of tables goes
 *  round. A point the person named is theirs to choose. */
function clearBoxes(scope: EventScope): Occupied[] {
  return meantAreas(arrangedStructure(scope.plan.structure, scope.doc), scope.doc).map(({ box: b }) => ({
    x: (b.minX + b.maxX) / 2,
    y: (b.minY + b.maxY) / 2,
    widthMm: b.maxX - b.minX,
    depthMm: b.maxY - b.minY,
    gapMm: CHAIRS_MM,
  }));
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
          "Puts catalog items on the event's plan, in a zone of its venue: tables (with their seats and chair), chairs in ceremony rows, bars, chuppahs, arches, lounge furniture, plants, columns, backdrops - and ceiling items (a chandelier over the dance floor), and composites (a saved arrangement of tables and items: it lands whole, as one thing).",
          "Layouts: grid (fills the zone, centred, kept clear of the walls and of what stands there), row (one row across the zone, at rowYCm or the middle), center (the zone's middle), at (one point per item, cm from the zone's top-left corner - the frame get_event_design's atCm reads in).",
          "Tables laid by grid, row or center go round the areas kept free of tables. clearAreas marks such areas for this event (a dance floor, a service passage, an emergency exit), alone or with products.",
          "All or none: when they do not all fit, nothing is placed and the answer says how many would. Before a change the drawing as it was is kept as a version (undo_last_change puts it back).",
          "Not drawn by you: stages (draw_stage), rugs and dance floors (draw_rug), and curtains, drapes, sails, LED strips and aisles, which the person draws in Eve. Items ON tables go through dress_tables, a saved table design through apply_table_design.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          productId: PRODUCT_ID.optional().describe("What to place; left out only when the call marks clearAreas alone."),
          shade: z.string().max(80).optional().describe("A shade of the product, by name."),
          count: z.number().int().min(1).max(200).optional().describe("How many (for chair rows: how many blocks). Needed with productId."),
          zone: z.string().max(120).optional().describe("A zone of the event's venue, by name (optional when the event stands in one zone)."),
          layout: z.enum(["grid", "row", "center", "at"]).optional().describe("Needed with productId."),
          at: z.array(z.object({ xCm: z.number().min(0).max(100_000), yCm: z.number().min(0).max(100_000) })).max(200).optional(),
          rowYCm: z.number().min(0).max(100_000).optional(),
          gapCm: z.number().min(0).max(2000).optional().describe("Space between two of them, edge to edge (tables: without their chairs). Defaults: tables 150, other items 50."),
          seats: z.number().int().min(0).max(60).optional().describe("A table's seats, when not the row's own."),
          chair: PRODUCT_ID.optional().describe("The chair round each new table (a chairs row)."),
          chairShade: CHAIR_SHADE,
          chairRows: z.object({ rows: z.number().int().min(1).max(60), perRow: z.number().int().min(1).max(60), aisleCm: z.number().min(0).max(600).optional() }).optional().describe("For a chairs row: a ceremony block of rows."),
          clearAreas: z
            .array(z.object({ reason: z.enum(CLEAR_REASONS), atCm: z.object({ x: z.number().min(0).max(100_000), y: z.number().min(0).max(100_000) }), widthCm: z.number().min(50).max(20_000), depthCm: z.number().min(50).max(20_000) }))
            .min(1)
            .max(20)
            .optional()
            .describe("Areas of the floor with NO tables, in this event only: atCm is the area's middle in the zone's frame. Drawn hatched on the sketch and the crew's map; never counted or priced."),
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
          "Which tables: all, by number, by zone or by id. Tables joined into a block are ONE table: each wears its own cloth, chair and place setting, and the block gets one of everything else, at its middle.",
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
          chairShade: CHAIR_SHADE,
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
          "Moves tables (by number, or by id when a table has none) or loose items (by id from get_event_design) to a point in a zone - cm from the zone's top-left corner. What stands on a table moves with it. A block of joined tables and a placed composite move whole, and atCm is the middle of all of it. A ceiling item moved over a table hangs over that table from then on. Locked ones are not moved.",
        inputSchema: {
          eventId: EVENT_ID,
          moves: z
            .array(
              z.object({
                tableNumber: z.number().int().min(0).optional(),
                itemId: z.string().uuid().optional().describe("A loose item's id, or a table's."),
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
          "Takes tables (by number, or by id when a table has none - what stands on one goes with it; what hangs over it stays) or items (by id from get_event_design) off the event's plan. A block of joined tables, and a placed composite, goes whole (group_items takes one apart first). Locked ones stay. The drawing as it was is kept as a version: undo_last_change puts it back. The catalog is never touched.",
        inputSchema: {
          eventId: EVENT_ID,
          tableNumbers: z.array(z.number().int().min(0)).max(500).optional(),
          itemIds: z.array(z.string().uuid()).max(500).optional().describe("Items' ids, or tables'."),
          clearAreaIds: z.array(z.string().min(1).max(80)).max(200).optional().describe("Areas marked as having no tables, by their id in get_event_design's clearAreas."),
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

export interface PlaceInput {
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
  chairShade?: string;
  chairRows?: { rows: number; perRow: number; aisleCm?: number };
}

/** What a call may hold: things to place, areas to keep free of tables, or both. */
type PlaceCall = Partial<Pick<PlaceInput, "productId" | "count" | "layout">> &
  Omit<PlaceInput, "productId" | "count" | "layout"> & { clearAreas?: { reason: ClearReason; atCm: Point; widthCm: number; depthCm: number }[] };
/** What a change just put on the floor, seen: on top of what it lands on, and what already stands on
 *  it still on top of it — a table on a stage is not drawn under the stage, whichever came first. The
 *  studio's own rule for a new thing (`landNew`). Returns what to add to the change, or nothing. */
export function onTop(scope: EventScope, actions: readonly Action[], refs: StackRef[]): Action[] {
  const doc = applied(scope.doc, actions);
  const stack = floorStack(doc, classifyStack);
  const assign = landOnTop(stack, stackBoxesOf(doc, scope.plan.structure, stack), refs);
  return assign.length ? [{ type: "restack", assign }] : [];
}

/** The same for what was moved: the studio's settle of a drag, which touches only what now stands on
 *  something it did not stand on before. */
function settled(scope: EventScope, actions: readonly Action[], refs: StackRef[]): Action[] {
  const boxes = (d: DesignDocumentContent) => { const s = floorStack(d, classifyStack); return { s, b: stackBoxesOf(d, scope.plan.structure, s) }; };
  const now = boxes(applied(scope.doc, actions));
  const assign = autoStack(now.s, now.b, refs, boxes(scope.doc).b);
  return assign.length ? [{ type: "restack", assign }] : [];
}

/** As many as lib/studio/actions.ts saves. */
const MAX_CLEAR = 200;

/** The clear areas and the items of one call: all of it or nothing. The areas first, so tables laid with
 *  them go round them. */
export function planPlace(scope: EventScope, input: PlaceCall): Planned {
  const marked = input.clearAreas ? planClear(scope, input.zone, input.clearAreas) : null;
  if (marked && "error" in marked) return marked;
  const { productId, count, layout } = input;
  if (productId === undefined) return marked && count === undefined && layout === undefined ? marked : { error: "חסר מה להניח: productId עם count ו־layout, או clearAreas לבדם." };
  if (count === undefined || layout === undefined) return { error: "עם productId צריך גם count וגם layout." };
  const placed = planItems(marked ? { ...scope, doc: applied(scope.doc, marked.actions) } : scope, { ...input, productId, count, layout });
  if (!marked || "error" in placed) return placed;
  return { actions: [...marked.actions, ...placed.actions], what: `${marked.what}, ${placed.what}`, answer: { ...placed.answer, ...marked.answer } };
}

function planClear(scope: EventScope, zoneName: string | undefined, areas: NonNullable<PlaceCall["clearAreas"]>): Exclude<Planned, { error: string }> | { error: string } {
  const zone = zoneOf(scope, zoneName);
  if ("error" in zone) return zone;
  if ((scope.doc.clearAreas?.length ?? 0) + areas.length > MAX_CLEAR) return { error: `בסקיצה אחת אפשר לסמן עד ${MAX_CLEAR} שטחים בלי שולחנות.` };
  const made = areas.map((a) => {
    const [x, y, w, d] = [zone.minX + a.atCm.x * 10, zone.minY + a.atCm.y * 10, a.widthCm * 5, a.depthCm * 5];
    return { id: crypto.randomUUID() as string, reason: a.reason, middle: { x, y }, outline: [{ x: x - w, y: y - d }, { x: x + w, y: y - d }, { x: x + w, y: y + d }, { x: x - w, y: y + d }] };
  });
  const out = made.find((a) => !pointInPolygon(a.middle, zone.polygon));
  if (out) return { error: `אמצע השטח ״${CLEAR_REASON_LABEL[out.reason]}״ יוצא מהאזור ״${zone.name}״.` };
  return {
    actions: made.map((a) => ({ type: "setClearArea", area: { id: a.id, reason: a.reason, outline: a.outline.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })) } })),
    what: made.length === 1 ? `שטח בלי שולחנות (${CLEAR_REASON_LABEL[made[0].reason]})` : `${made.length} שטחים בלי שולחנות`,
    answer: { clearAreas: made.map((a) => ({ id: a.id, reason: a.reason, label: CLEAR_REASON_LABEL[a.reason] })), zone: zone.name },
  };
}

/** New tables of this drawing, each as one dropped in the studio: its row's size and seats, and the
 *  studio's default set when the drawing lays its new tables. */
export function tableMaker(scope: EventScope): (product: Product, t: { variantId: string; number: number; position: Point; rotation?: number; seats?: number }) => DesignTable {
  const setFor = laysNewTables(scope.doc) ? defaultSetFor(scope.products, () => crypto.randomUUID(), defaultVariantId) : undefined;
  return (product, t) => {
    const d = product.dimensions;
    const seats = t.seats ?? (Number(product.categoryFields?.seats) > 0 ? Number(product.categoryFields?.seats) : undefined);
    const table: DesignTable = {
      id: crypto.randomUUID(),
      number: t.number,
      position: t.position,
      rotation: t.rotation ?? 0,
      type: product.name,
      variantId: t.variantId,
      ...(d.diameterMm ? { diameterMm: d.diameterMm } : { widthMm: d.widthMm || 600, depthMm: d.depthMm || 600 }),
      ...(seats ? { seats } : {}),
    };
    const setting = setFor?.(table);
    if (setting) table.setting = setting;
    return table;
  };
}

function planItems(scope: EventScope, input: PlaceInput): Planned {
  const product = liveProduct(scope, input.productId);
  if (!product) return { error: "אין מוצר פעיל עם המזהה הזה - חפשו אותו ב־search_catalog." };
  const why = floorRefusal(product);
  if (why) return { error: why };
  const variant = variantOf(product, input.shade);
  if (typeof variant !== "string") return variant;
  const zone = zoneOf(scope, input.zone);
  if ("error" in zone) return zone;
  const isTable = product.category === "tables";
  if (product.composition) return input.chairRows || input.seats !== undefined || input.chair || input.shade ? { error: `״${product.name}״ מונח כמו שנשמר - בלי גוון, מקומות, כיסא או שורות.` } : placeComposite(scope, input, product, zone);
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
    occupied: ceiling ? [] : [...inTheWay(floorBoxes(scope), input.layout === "at"), ...(isTable && input.layout !== "at" ? clearBoxes(scope) : [])],
  });
  if ("error" in laid) return laid;

  const mmPer = scope.doc.calibration?.mmPerUnit || 1;
  const toDoc = (p: Point): Point => ({ x: Math.round(p.x / mmPer), y: Math.round(p.y / mmPer) });
  const actions: Action[] = [];
  if (isTable) {
    const numbers = nextNumbers(scope.doc, laid.points.length);
    const make = tableMaker(scope);
    const made = laid.points.map((p, i) => make(product, { variantId: variant, number: numbers[i], position: toDoc(p), ...(input.seats !== undefined ? { seats: input.seats } : {}) }));
    const ids = made.map((t) => t.id);
    actions.push(...made.map((table) => ({ type: "addTable" as const, table })));
    if (input.chair) {
      const chair = chairOf(scope, input.chair, input.chairShade);
      if ("error" in chair) return chair;
      actions.push({ type: "setTableChair", ids, variantId: chair.variantId });
    }
    actions.push(...onTop(scope, actions, ids.map((id) => ({ kind: "table", id }))));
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
  actions.push(...onTop(scope, actions, ids.map((id) => ({ kind: "placement", id }))));
  return { actions, what: `${laid.points.length} × ״${product.name}״`, answer: { placed: laid.points.length, itemIds: ids, zone: zone.name } };
}

/** A composite put down whole, `count` times: its parts pasted about each point, as dropping it from the
 *  studio's rail does, tagged as ONE placed composite (lib/design-document/composites.ts). */
function placeComposite(scope: EventScope, input: PlaceInput, product: Product, zone: ZoneBox): Planned {
  const clip = clipOf(product.composition!);
  if (!clip.tables.length && !clip.placements.length) return { error: `ב״${product.name}״ אין רכיבים להניח.` };
  const mmPer = scope.doc.calibration?.mmPerUnit || 1;
  // Its middle is its origin (composition.ts), so the farther side of each axis sets the size.
  const alone = { ...scope.doc, tables: clip.tables, placements: clip.placements, groups: clip.groups, composites: [] };
  const boxes = [...stackBoxesOf(alone, NO_VENUE, floorStack(alone, classifyStack)).values()];
  const half = (at: "x" | "y", size: "widthMm" | "depthMm") => Math.max(300, ...boxes.map((b) => Math.abs(b[at]) + b[size] / 2));
  const laid = layoutPoints({
    count: input.count,
    layout: input.layout,
    zone,
    widthMm: 2 * half("x", "widthMm") * mmPer,
    depthMm: 2 * half("y", "depthMm") * mmPer,
    gapMm: input.gapCm !== undefined ? input.gapCm * 10 : TABLE_GAP_MM,
    marginMm: TABLE_MARGIN_MM,
    at: input.at,
    rowYCm: input.rowYCm,
    occupied: [...inTheWay(floorBoxes(scope), input.layout === "at"), ...(clip.tables.length && input.layout !== "at" ? clearBoxes(scope) : [])],
  });
  if ("error" in laid) return laid;

  const actions: Action[] = [];
  const ids: string[] = [];
  let doc = scope.doc;
  for (const p of laid.points) {
    const id = crypto.randomUUID();
    const fresh = tagComposite(pasteInto(clip, { dx: Math.round(p.x / mmPer), dy: Math.round(p.y / mmPer), firstNumber: nextTableNumber(doc), newId: () => crypto.randomUUID() }), id);
    const put = clipActions({ ...fresh, composites: [{ id, productId: product.id }] });
    const before = doc;
    // On top of what it lands on, like anything new in the studio.
    const all: Action[] = [
      ...put,
      ...onTop({ ...scope, doc: before }, put, [
        ...fresh.tables.map((t) => ({ kind: "table" as const, id: t.id })),
        ...fresh.placements.filter((x) => !x.tableId).map((x) => ({ kind: "placement" as const, id: x.id })),
      ]),
    ];
    doc = applied(before, all);
    actions.push(...all);
    ids.push(id);
  }
  const numbers = [...new Set(doc.tables.filter((t) => t.compositeId && ids.includes(t.compositeId)).map((t) => tableName(doc, t)))];
  return { actions, what: `${ids.length} × ״${product.name}״`, answer: { placed: ids.length, composites: ids, ...(numbers.length ? { tables: numbers } : {}), zone: zone.name } };
}

export interface DressInput {
  tables: TablesInput;
  items?: DressItemInput[];
  chair?: string;
  chairShade?: string;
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

export function planDress(scope: EventScope, input: DressInput): Planned {
  const picked = tablesOf(scope, input.tables);
  if ("error" in picked) return picked;
  if (!input.items?.length && !input.chair && !input.placeSetting && !input.clearFirst) return { error: "לא נשלח מה לשים על השולחנות." };
  const { doc } = scope;
  const ids = picked.map((t) => t.id);
  const units = unitsOf(doc).filter((u) => u.ids.some((id) => ids.includes(id)));
  const actions: Action[] = [];
  const names: string[] = [];

  if (input.clearFirst) {
    const wanted = new Set(ids);
    for (const p of scope.doc.placements) if (p.tableId && wanted.has(p.tableId) && p.layer === "table" && !p.locked) actions.push({ type: "removePlacement", id: p.id });
  }

  // Every cloth (product and shade ids), so a table already dressed in another cloth is recoloured
  // rather than given a second one — the studio's coverIds.
  const coverIds = coverIdsOf(scope.products);
  for (const it of input.items ?? []) {
    const product = liveProduct(scope, it.productId);
    if (!product) return { error: `אין מוצר פעיל עם המזהה ${it.productId}.` };
    if (product.composition || product.category === "composites") return { error: `״${product.name}״ הוא ${product.composition && isTableSet(product.composition) ? "עיצוב שולחן - שמים אותו ב־apply_table_design" : "פריט מורכב - מניחים אותו ב־place_items"}.` };
    if (isAreaMix(product)) return { error: MIX_REFUSAL(product.name) };
    const variant = variantOf(product, it.shade);
    if (typeof variant !== "string") return variant;
    names.push(product.name);
    if (product.layer === "ceiling" && CATEGORY_BY_ID[product.category]?.anchor !== "wall") {
      actions.push({
        type: "hangOverTables",
        mode: "add",
        // Once over a block, at its middle, linked to the table of it that is there.
        hangs: units
          .filter((u) => !hungOver(doc, u).some((p) => p.variantId === variant))
          .map((u) => {
            const item = { id: "", variantId: variant, layer: "ceiling" as const, quantity: it.quantity ?? 1, position: u.frame.position, rotation: 0, scale: 1 };
            return { tableId: memberAt(doc, u, u.frame.position)!.id, items: [{ ...item, position: positionHungAt(item, u.frame.position) }] };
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
    const replaces = anchorOf(product) === "table" ? coverIds : [product.id, ...product.variants.map((v) => v.id)];
    // A cloth on every table of a block; anything else once, on the table of it that wears it, else the
    // one at its middle.
    const wears = (id: string) => doc.placements.some((p) => p.layer === "table" && p.tableId === id && replaces.includes(p.variantId));
    const tableIds = anchorOf(product) === "table" ? ids : units.flatMap((u) => (u.ids.some(wears) ? u.ids.filter(wears) : [memberAt(doc, u, u.frame.position)!.id]));
    actions.push({ type: "applyToTables", tableIds, placement, replaces });
  }

  if (input.chair) {
    const chair = chairOf(scope, input.chair, input.chairShade);
    if ("error" in chair) return chair;
    actions.push({ type: "setTableChair", ids, variantId: chair.variantId });
    names.push(chair.name);
  }
  if (input.placeSetting) {
    const set = liveProduct(scope, input.placeSetting);
    const recipe = set?.category === "place-settings" ? cleanSetting(set.appearance?.setting) : undefined;
    if (!set || !recipe) return { error: "סט כלי השולחן צריך להיות מוצר פעיל בקטגוריית סטי כלי שולחן, עם חלקים." };
    actions.push({ type: "setTableSetting", ids, setting: { ...recipe, fromId: set.id } });
    names.push(set.name);
  }
  return { actions, what: `הלבשת ${units.length} שולחנות${names.length ? ` (${names.join(", ")})` : ""}`, answer: { tables: units.length, dressedWith: names } };
}

export interface MoveInput {
  moves: { tableNumber?: number; itemId?: string; zone?: string; atCm: { x: number; y: number } }[];
}

/** Everything one move carries, and the box it takes on the floor, mm. */
export function planMove(scope: EventScope, input: MoveInput): Planned {
  const { doc } = scope;
  const mmPer = doc.calibration?.mmPerUnit || 1;
  const moves: { kind: "table" | "placement"; id: string; position: Point }[] = [];
  const skipped: (string | number)[] = [];
  const stack = floorStack(doc, classifyStack);
  const turned = stackBoxesOf(doc, scope.plan.structure, stack);
  const boxes = floorBoxes(scope);

  // What each move names, whole: a block or a placed composite with every part of it.
  const things: { m: MoveInput["moves"][number]; refs: GroupRef[] }[] = [];
  const named = new Set<string>();
  for (const m of input.moves) {
    if ((m.tableNumber === undefined) === (m.itemId === undefined)) return { error: "בכל הזזה - tableNumber או itemId, אחד מהם." };
    const on = m.itemId ? doc.placements.find((p) => p.id === m.itemId) : undefined;
    if (on?.tableId) return { error: `״${resolve(on.variantId)?.product.name ?? m.itemId}״ עומד על שולחן - את מקומו שם קובעים ב־arrange_table.` };
    if (on?.perch) return { error: `״${resolve(on.variantId)?.product.name ?? m.itemId}״ עומד על בנקט - מזיזים אותו ב־Eve.` };
    const refs = thingsOf(doc, m.tableNumber !== undefined ? { tableNumbers: [m.tableNumber] } : { ids: [m.itemId!] });
    if ("error" in refs) return { error: m.tableNumber !== undefined ? `אין שולחן ${m.tableNumber} בשרטוט.` : `אין פריט חופשי ${m.itemId} בשרטוט.` };
    if (refs.some((r) => named.has(r.id))) return { error: "אותו דבר מוזז פעמיים באותה קריאה." };
    for (const r of refs) named.add(r.id);
    things.push({ m, refs });
  }

  // A move lands as place_items' "at" does (PR #94 review): the whole footprint inside the zone and
  // clear of what stands there - not only its centre. What this call moves does not block another
  // of its moves (two tables can swap); where an earlier move of the call landed does.
  const landed: Occupied[] = [];
  const hungAlone: string[] = [];
  for (const { m, refs } of things) {
    if (refs.some((r) => lockedIn(doc, r))) {
      skipped.push(m.tableNumber ?? m.itemId!);
      continue;
    }
    const at = (r: GroupRef) => (r.kind === "table" ? doc.tables.find((t) => t.id === r.id) : doc.placements.find((p) => p.id === r.id))!.position;
    const item = refs.length === 1 && refs[0].kind === "placement" ? doc.placements.find((p) => p.id === refs[0].id) : undefined;
    // The box of several is their turned boxes' together; one thing keeps the box it is placed by.
    const many = refs.length > 1 ? refs.flatMap((r) => turned.get(`${r.kind}:${r.id}`) ?? []) : [];
    const own = refs.length === 1 ? boxes.find((b) => b.id === refs[0].id) : undefined;
    const minX = Math.min(...many.map((b) => b.x - b.widthMm / 2));
    const maxX = Math.max(...many.map((b) => b.x + b.widthMm / 2));
    const minY = Math.min(...many.map((b) => b.y - b.depthMm / 2));
    const maxY = Math.max(...many.map((b) => b.y + b.depthMm / 2));
    const middle = many.length ? { x: (minX + maxX) / 2, y: (minY + maxY) / 2 } : at(refs[0]);
    const zone = zoneOf(scope, m.zone ?? zoneAt({ x: middle.x * mmPer, y: middle.y * mmPer }, [], zoneBoxes(scope.plan.all, scope.plan.mmPerUnit))?.name);
    if ("error" in zone) return zone;
    // A flower area is held by its own outline, as when it was drawn, and nothing on the floor stops it.
    if (item && isFlowerArea(item, resolve(item.variantId)?.product)) {
      const position = { x: Math.round((zone.minX + m.atCm.x * 10) / mmPer), y: Math.round((zone.minY + m.atCm.y * 10) / mmPer) };
      const problem = movedAreaProblem(scope, item, position, zone);
      if (problem) return { error: problem };
      moves.push({ kind: "placement", id: item.id, position });
      continue;
    }
    const s = sizeOf(scope, item?.variantId ?? "");
    const size = many.length ? { widthMm: (maxX - minX) * mmPer, depthMm: (maxY - minY) * mmPer } : (own ?? { widthMm: s.w, depthMm: s.h });
    const onFloor = !!own || many.length > 0;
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
      occupied: onFloor && own?.under !== "rug" ? [...inTheWay(boxes, own?.under !== "stage").filter((b) => !named.has(b.id)), ...landed] : [],
    });
    if ("error" in laid) return { error: laid.error };
    const mm = laid.points[0];
    if (onFloor) landed.push({ x: mm.x, y: mm.y, widthMm: size.widthMm, depthMm: size.depthMm });
    const dx = mm.x / mmPer - middle.x;
    const dy = mm.y / mmPer - middle.y;
    for (const r of refs) moves.push({ kind: r.kind, id: r.id, position: { x: Math.round(at(r).x + dx), y: Math.round(at(r).y + dy) } });
    if (item?.layer === "ceiling" && !isRailed(item)) hungAlone.push(item.id);
  }
  if (!moves.length) return { error: "כל מה שביקשת להזיז נעול.", skipped };
  const actions: Action[] = [{ type: "moveMany", moves }];
  // A ceiling item let go over a table hangs over it, and one taken away from its table lets it go.
  if (hungAlone.length) {
    const after = applied(doc, actions);
    const targets = hangTargetsOf(after, arrangedStructure(scope.plan.structure, after));
    for (const id of hungAlone) {
      const p = after.placements.find((x) => x.id === id)!;
      const over = tableUnderHang(after, targets, hangPointOf(p));
      if ((p.over ?? null) !== over) actions.push({ type: "setPlacementOver", id, over });
    }
  }
  actions.push(...settled(scope, actions, moves.map((m) => ({ kind: m.kind, id: m.id }))));
  const count = things.length - skipped.length;
  return { actions, what: `הזזת ${count} פריטים`, answer: { moved: count, ...(skipped.length ? { lockedSkipped: skipped } : {}) } };
}

export function planRemove(scope: Pick<EventScope, "doc">, input: { tableNumbers?: number[]; itemIds?: string[]; clearAreaIds?: string[] }): Planned {
  const { doc } = scope;
  const named: { called: string; which: { tableNumbers?: number[]; ids?: string[] } }[] = [
    ...(input.tableNumbers ?? []).map((n) => ({ called: `שולחן ${n}`, which: { tableNumbers: [n] } })),
    ...(input.itemIds ?? []).map((id) => ({ called: id, which: { ids: [id] } })),
  ];
  const refs = new Map<string, GroupRef>();
  const freed: Action[] = [];
  const skipped: string[] = [];
  const missing: string[] = [];
  for (const { called, which } of named) {
    // What stands on a table is itself alone; anything else goes with its block or its composite.
    const found = thingsOf(doc, which);
    if ("error" in found) missing.push(called);
    else if (found.some((r) => lockedIn(doc, r))) skipped.push(called);
    else for (const r of found) refs.set(`${r.kind}:${r.id}`, r);
  }
  for (const id of input.clearAreaIds ?? []) {
    if (scope.doc.clearAreas?.some((a) => a.id === id)) freed.push({ type: "removeClearArea", id });
    else missing.push(id);
  }
  if (missing.length) return { error: `לא נמצאו בשרטוט: ${missing.join(", ")}` };
  if (!refs.size && !freed.length) return { error: skipped.length ? "כל מה שביקשת להסיר נעול." : "לא נבחר מה להסיר." };
  // Items first: one standing on a table that goes too is gone with it.
  const gone = [...refs.values()].sort((a, b) => Number(a.kind === "table") - Number(b.kind === "table"));
  const actions = [...gone.map((r): Action => (r.kind === "table" ? { type: "removeTable", id: r.id } : { type: "removePlacement", id: r.id })), ...freed];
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
