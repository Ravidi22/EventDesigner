// Placed items, changed by an AI app after they are placed (EVE-224, events:write, studios only):
// edit_items. Another shade, another product in its place, how high it hangs and over which table, the
// vase an arrangement stands in, chair rows, front and back. What each edit comes to is the studio's own
// (app/(app)/studio/moves.ts). An item's height and size are set_item_measures' (./tools-design.ts), a
// flower area's everything set_flower_area's (./tools-areas.ts).
//
// Not here: stages and rugs (./tools-stages.ts), and curtains, their rods and aisles (D4).
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { chairRowsAction, restackAction, swapActions, swapClass, unswappable } from "@/app/(app)/studio/moves";
import { unitOf, unitsOf } from "@/app/(app)/studio/dressing-units";
import { positionHungAt } from "@/app/(app)/studio/hang-targets";
import type { Action } from "@/lib/design-document/actions";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { chairRowsCount, cleanRows } from "@/lib/design-document/chair-rows";
import { nextTableNumber } from "@/lib/design-document/groups";
import { isAreaMix, isFlowerArea } from "@/lib/design-document/flower-area";
import { isVessel, takesVessel, vesselOf } from "@/lib/catalog/vessel";
import { benchOf, resolve, sofaOf } from "@/lib/studio/catalog-resolver";
import { HANG_MAX_MM } from "@/lib/studio/hang";
import { isRailed } from "@/lib/studio/rail";
import { applied, changeDesign, type Planned } from "./design-change";
import { answer, EVENT_ID, liveProduct, oneTable, PRODUCT_ID, TABLE, tableName, variantOf, WRITE, type TableInput } from "./design-shared";
import type { EventScope } from "./event-read";

type Register = (server: McpServer) => void;

export const ITEM_TOOLS = {
  edit_items: (server) =>
    server.registerTool(
      "edit_items",
      {
        title: "Edit items that are on the plan",
        description: [
          "Changes placed items (by id from get_event_design, loose or standing on a table), and only what each names: shade; productId, another product of the same kind in its place (it keeps its spot; the shade and the sizes become the new product's); hangCm, how high a ceiling item hangs; overTable, the table a ceiling item hangs over (it moves above the table's middle and follows the table from then on); vase, the vessel an arrangement stands in; countsAsSeats, whether a sofa is counted as seating; chairRows, for a chairs row; bring, to the front of what overlaps it or to the back.",
          "Height and width x depth go through set_item_measures, a flower area through set_flower_area, place through move_items, facing through turn_items. All or none; locked items are skipped.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          items: z
            .array(
              z
                .object({
                  itemId: z.string().uuid().describe("An item's id from get_event_design."),
                  productId: PRODUCT_ID.optional().describe("Another product to put in its place."),
                  shade: z.string().max(80).optional().describe("A shade by name: of the new product when productId is given, else of its own."),
                  hangCm: z.number().int().min(1).max(HANG_MAX_MM / 10).nullable().optional().describe("Ceiling items: its underside above the floor, whole cm; null = the catalog's."),
                  overTable: TABLE.optional().describe("Ceiling items: the table to hang it over, by number or id."),
                  vase: z
                    .object({ productId: PRODUCT_ID, shade: z.string().max(80).optional() })
                    .nullable()
                    .optional()
                    .describe("Arrangements only: a product of the vases category; null = it stands in no vase here. The vase is packed and quoted with it."),
                  vaseAsInCatalog: z.literal(true).optional().describe("Arrangements only: back to the vase its own catalog row names."),
                  countsAsSeats: z.boolean().optional(),
                  chairRows: z
                    .object({ rows: z.number().int().min(1).max(60), perRow: z.number().int().min(1).max(60), aisleCm: z.number().min(0).max(600).optional() })
                    .nullable()
                    .optional()
                    .describe("Chairs only: a ceremony block of rows; the front row stays where it is. null = one chair."),
                  bring: z.enum(["front", "back"]).optional(),
                })
                .strict(),
            )
            .min(1)
            .max(200),
        },
        annotations: WRITE,
      },
      async (input) => answer(await changeDesign(input.eventId, "edit_items", (scope) => planEditItems(scope, input))),
    ),
} satisfies Record<string, Register>;

export interface EditItemsInput {
  items: {
    itemId: string;
    productId?: string;
    shade?: string;
    hangCm?: number | null;
    overTable?: TableInput;
    vase?: { productId: string; shade?: string } | null;
    vaseAsInCatalog?: true;
    countsAsSeats?: boolean;
    chairRows?: { rows: number; perRow: number; aisleCm?: number } | null;
    bring?: "front" | "back";
  }[];
}

export function planEditItems(scope: EventScope, input: EditItemsInput): Planned {
  const actions: Action[] = [];
  const skipped: string[] = [];
  const done: string[] = [];
  let doc: DesignDocumentContent = scope.doc;
  const push = (more: Action[]) => {
    actions.push(...more);
    doc = applied(doc, more);
  };
  const twice = input.items.find((it, i) => input.items.findIndex((x) => x.itemId === it.itemId) !== i);
  if (twice) return { error: `הפריט ${twice.itemId} מופיע פעמיים - שלחו את כל השינויים שלו יחד.` };

  for (const it of input.items) {
    const { itemId: id, ...asked } = it;
    const p = doc.placements.find((x) => x.id === id);
    if (!p) return { error: doc.tables.some((t) => t.id === id) ? `${id} הוא שולחן - משנים אותו ב־edit_tables.` : `אין בשרטוט פריט ${id}.` };
    if (!Object.values(asked).some((v) => v !== undefined)) return { error: `לא נשלח מה לשנות בפריט ${id}.` };
    const own = resolve(p.variantId)?.product;
    const name = own?.name ?? "הפריט";
    if (isFlowerArea(p, own)) return { error: `״${name}״ הוא אזור פרחים - משנים אותו ב־set_flower_area.` };
    if (p.stage) return { error: `״${name}״ הוא במה - משנים אותה ב־Eve.` };
    if (p.locked) {
      skipped.push(id);
      continue;
    }

    let product = own;
    if (it.productId) {
      const next = liveProduct(scope, it.productId);
      if (!next) return { error: `אין מוצר פעיל עם המזהה ${it.productId}.` };
      // The studio's own swap list: rows that sit where this one sits, never a table, a stage or a composite.
      if (isAreaMix(next) || unswappable(next) || !own || unswappable(own) || swapClass(next) !== swapClass(own)) return { error: `אי אפשר לשים ״${next.name}״ במקום ״${name}״ - הם לא עומדים באותו מקום בשרטוט.` };
      push(swapActions(doc, [id], next, nextTableNumber(doc, benchOf)).actions);
      product = next;
    }
    if (it.shade) {
      if (!product) return { error: `״${id}״ אינו פריט מהקטלוג - אין לו גוונים.` };
      const variantId = variantOf(product, it.shade);
      if (typeof variantId !== "string") return variantId;
      push([{ type: "setPlacementVariant", id, variantId }]);
    }

    const hangs = p.layer === "ceiling" && !isRailed(p) && resolve(p.variantId)?.anchor !== "wall";
    if (it.hangCm !== undefined) {
      if (!hangs) return { error: `״${name}״ לא תלוי מהתקרה - אין לו גובה תלייה.` };
      push([{ type: "setPlacementHang", id, heightMm: it.hangCm === null ? null : it.hangCm * 10 }]);
    }
    if (it.overTable !== undefined) {
      if (!hangs) return { error: `״${name}״ לא תלוי מהתקרה - אי אפשר לתלות אותו מעל שולחן.` };
      const t = oneTable(doc, it.overTable);
      if ("error" in t) return t;
      const unit = unitOf(unitsOf(doc), t.id);
      if (!unit) return { error: `אין שולחן ${it.overTable} בשרטוט.` };
      push([
        { type: "moveMany", moves: [{ kind: "placement", id, position: positionHungAt(doc.placements.find((x) => x.id === id)!, unit.frame.position) }] },
        { type: "setPlacementOver", id, over: t.id },
      ]);
    }
    if (it.vase !== undefined || it.vaseAsInCatalog) {
      if (it.vase !== undefined && it.vaseAsInCatalog) return { error: "vase או vaseAsInCatalog, אחד מהשניים." };
      if (!takesVessel(product)) return { error: `״${name}״ אינו סידור שעומד בכלי.` };
      let vessel: string | null | undefined;
      if (it.vase === null) vessel = null;
      else if (it.vase) {
        const vase = liveProduct(scope, it.vase.productId);
        if (!vase || !isVessel(vase)) return { error: "הכלי צריך להיות מוצר פעיל מקטגוריית האגרטלים." };
        const variantId = variantOf(vase, it.vase.shade);
        if (typeof variantId !== "string") return variantId;
        vessel = variantId;
      }
      push([{ type: "setPlacementVessel", ids: [id], vessel }]);
    }
    if (it.countsAsSeats !== undefined) {
      if (sofaOf(doc.placements.find((x) => x.id === id)!) === null) return { error: `״${name}״ אינו ספה - הוא לא נספר כישיבה.` };
      push([{ type: "setPlacementSeating", ids: [id], counted: it.countsAsSeats }]);
    }
    if (it.chairRows !== undefined) {
      if (product?.category !== "chairs" || p.tableId) return { error: `שורות - רק לכיסא שעומד על הרצפה (״${name}״).` };
      const rows = it.chairRows ? cleanRows({ rows: it.chairRows.rows, perRow: it.chairRows.perRow, ...(it.chairRows.aisleCm ? { aisleMm: it.chairRows.aisleCm * 10 } : {}) }) : null;
      const action = chairRowsAction(doc, id, rows ?? null);
      if (action) push([action]);
    }
    if (it.bring) {
      if (p.tableId || p.layer === "ceiling" || p.perch) return { error: `״${name}״ לא עומד על הרצפה - אין לו חזית ורקע.` };
      const action = restackAction(doc, scope.plan.structure, [{ kind: "placement", id }], it.bring);
      if (action) push([action]);
    }
    done.push(id);
  }
  if (!done.length) return { error: "כל מה שביקשת לשנות נעול.", skipped };

  const items = done.slice(0, 60).map((id) => {
    const p = doc.placements.find((x) => x.id === id)!;
    const over = p.over ? doc.tables.find((t) => t.id === p.over) : undefined;
    const vase = takesVessel(resolve(p.variantId)?.product) ? vesselOf(p, (v) => resolve(v)?.product) : undefined;
    return {
      itemId: id,
      item: resolve(p.variantId)?.label,
      ...(p.hangHeightMm ? { hangCm: Math.round(p.hangHeightMm / 10) } : {}),
      ...(over ? { overTable: tableName(doc, over) } : {}),
      ...(vase ? { vase: resolve(vase)?.label } : {}),
      ...(p.rows ? { chairs: chairRowsCount(p.rows) } : {}),
    };
  });
  return { actions, what: `עריכת ${done.length === 1 ? "פריט" : `${done.length} פריטים`}`, answer: { changed: done.length, items, ...(skipped.length ? { lockedSkipped: skipped } : {}) } };
}
