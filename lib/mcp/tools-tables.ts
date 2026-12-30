// The tables of a drawing, changed by an AI app after they are placed (EVE-224, events:write, studios
// only): edit_tables, number_tables, group_items, turn_items. What each edit comes to is the studio's own
// (app/(app)/studio/moves.ts), so a block is ONE table here as it is there: one number, one seat count,
// one facing. Written through ./design-change.ts like every other change.
//
// Not here: the sides of a table with no chairs (picked on the plan).
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { groupAction, faceActions, mirrorAction, renumberActions, retypeActions, seatActions, tableHeightActions, ungroupActions } from "@/app/(app)/studio/moves";
import { unitsOf } from "@/app/(app)/studio/dressing-units";
import { itemGeometry, type ItemGeometry } from "@/app/(app)/studio/plan-geometry";
import { tableFootprint } from "@/components/footprint-shape";
import type { Action } from "@/lib/design-document/actions";
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import { placedComposite } from "@/lib/design-document/composites";
import { arrangedStructure } from "@/lib/design-document/features";
import { duplicateNumbers, orderedNumbering, spreadSeated, tableNumber, type GroupRef, type Renumbering } from "@/lib/design-document/groups";
import { TABLE_HEIGHT_MAX_MM, TABLE_HEIGHT_MIN_MM } from "@/lib/design-document/placed-size";
import { readCounts } from "@/lib/seating/reads";
import { seatingActor } from "@/lib/seating/access";
import { benchOf, resolve } from "@/lib/studio/catalog-resolver";
import { clampSize, resizeAxes } from "@/lib/studio/footprint";
import { footprintPolygons, polysGap } from "@/lib/studio/proximity";
import { isRailed } from "@/lib/studio/rail";
import { applied, changeDesign, type Planned } from "./design-change";
import { answer, EVENT_ID, liveProduct, lockedIn, oneTable, PRODUCT_ID, TABLE, tableName, TABLES, tablesOf, THINGS, thingsOf, variantOf, WRITE, zoneOf, type TableInput, type TablesInput } from "./design-shared";
import type { EventScope } from "./event-read";
import { refused } from "./tool-kit";

type Register = (server: McpServer) => void;
const HEX = z.string().regex(/^#[0-9a-fA-F]{6}$/, "#rrggbb");

export const TABLE_TOOLS = {
  edit_tables: (server) =>
    server.registerTool(
      "edit_tables",
      {
        title: "Edit tables that are on the plan",
        description: [
          "Changes tables already on the event's plan, and only what `changes` names: swaps them for another table of the catalog (they keep their place, number, facing and everything on them; the size and seats become the new row's), their own size or height for this event, how many seats each has, how many are taken, their colour on the plan, and whether they are numbered or kept as reserve tables.",
          "A block of joined tables is one table: its seats are given for the whole block and spread over it.",
          "What stands ON tables goes through dress_tables, their numbers through number_tables, their place through move_items.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          tables: TABLES,
          changes: z
            .object({
              productId: PRODUCT_ID.optional().describe("Another row of the tables category to swap them for."),
              shade: z.string().max(80).optional().describe("A shade of the new row, by name."),
              sizeCm: z
                .object({ width: z.number().int().min(1).max(10_000), depth: z.number().int().min(1).max(10_000).optional() })
                .nullable()
                .optional()
                .describe("Their own size, for a table row whose size may change: held to its range and step. A round table: width is its diameter. null = the catalog's."),
              heightCm: z.number().int().min(TABLE_HEIGHT_MIN_MM / 10).max(TABLE_HEIGHT_MAX_MM / 10).nullable().optional().describe("Their own height, whole cm; null = the catalog's."),
              seats: z.number().int().min(0).max(200).optional().describe("Seats round each table."),
              seated: z.number().int().min(0).max(200).optional().describe("How many of a table's seats are taken: one table at a time, and only while the event has no guest list (with one, the seating says it)."),
              colour: HEX.nullable().optional().describe("The table's fill on the plan, #rrggbb; null = the plan's own. Not the cloth: that is a shade in dress_tables."),
              numbered: z.boolean().optional().describe("false takes them out of the numbering, true puts them back."),
              reserve: z.boolean().optional().describe("true makes them reserve tables (R, out of the numbering and of the seat count), false ordinary ones again."),
            })
            .strict(),
        },
        annotations: { ...WRITE, idempotentHint: true },
      },
      async (input) => {
        if (input.changes.seated !== undefined) {
          // With a guest list the plan shows who is seated, not the number typed: writing it would change nothing seen.
          const counts = await seatingActor(input.eventId).then(readCounts, () => null);
          if (counts && counts.parties > 0) return refused({ error: "לאירוע יש רשימת מוזמנים, ומי שיושב בכל שולחן נקבע בה - השתמשו ב־seat_guests." });
        }
        return answer(await changeDesign(input.eventId, "edit_tables", (scope) => planEditTables(scope, input)));
      },
    ),

  number_tables: (server) =>
    server.registerTool(
      "number_tables",
      {
        title: "Number the tables",
        description:
          "Gives tables their numbers: either `numbers`, each table with the number it takes (two may swap; a number another table keeps is refused; 0 is the head table), or `inOrder`, the whole room renumbered as a person walks it, zone after zone - from a corner, along rows or columns. In order, a head table stays 0, and reserve tables and tables out of the numbering stay without a number. Guests stay seated at their table whatever it is called.",
        inputSchema: {
          eventId: EVENT_ID,
          numbers: z.array(z.object({ table: TABLE, number: z.number().int().min(0).max(9999) })).min(1).max(500).optional(),
          inOrder: z
            .object({
              corner: z.enum(["top-right", "top-left", "bottom-right", "bottom-left"]).optional().describe("Where table 1 is. Default top-right."),
              axis: z.enum(["rows", "columns"]).optional().describe("Default rows."),
              backAndForth: z.boolean().optional().describe("Each row runs against the one before it. Default false."),
              start: z.number().int().min(1).max(9999).optional().describe("The first number. Default 1."),
            })
            .optional(),
        },
        annotations: { ...WRITE, idempotentHint: true },
      },
      async (input) => answer(await changeDesign(input.eventId, "number_tables", (scope) => planNumbers(scope, input))),
    ),

  group_items: (server) =>
    server.registerTool(
      "group_items",
      {
        title: "Join things into one block, or take a block apart",
        description:
          "join: tables (with or without loose items) become ONE block, which moves and turns as one; joined tables are one table - one number (the lowest they had), one ring of chairs, one top to dress - so put them side by side first (move_items). split: takes a block apart, or a placed composite into its parts, which are then counted one by one in the packing list and the quote. Nothing moves either way.",
        inputSchema: { eventId: EVENT_ID, action: z.enum(["join", "split"]), ...THINGS },
        annotations: WRITE,
      },
      async (input) => answer(await changeDesign(input.eventId, "group_items", (scope) => planGroup(scope, input))),
    ),

  turn_items: (server) =>
    server.registerTool(
      "turn_items",
      {
        title: "Turn or mirror things on the plan",
        description:
          "Which way tables and items face: toDegrees (clockwise on the plan, 0 = as the catalog draws it, 90 = a quarter turn), or mirror (side_to_side or top_to_bottom: one thing on its own spot, several about their shared middle). A block or a placed composite turns as one; what stands on a table and hangs over it turns with it; an item standing on a table is turned against the table. Curtains and other things hung on a wall or a rod do not turn. Locked ones are skipped.",
        inputSchema: {
          eventId: EVENT_ID,
          ...THINGS,
          toDegrees: z.number().min(-360).max(360).optional(),
          mirror: z.enum(["side_to_side", "top_to_bottom"]).optional(),
        },
        annotations: WRITE,
      },
      async (input) => answer(await changeDesign(input.eventId, "turn_items", (scope) => planTurn(scope, input))),
    ),
} satisfies Record<string, Register>;

// ── the plans (synchronous, inside inCatalog) ──

const productOf = (t: DesignTable) => (t.variantId ? resolve(t.variantId)?.product : undefined);
const cm = (mm: number | undefined) => (mm ? Math.round(mm / 10) : undefined);

/** Each block once, by the table that comes first. */
const units = (tables: readonly DesignTable[]): DesignTable[] => tables.filter((t, i) => !t.groupId || tables.findIndex((x) => x.groupId === t.groupId) === i);

export interface EditTablesInput {
  tables: TablesInput;
  changes: {
    productId?: string;
    shade?: string;
    sizeCm?: { width: number; depth?: number } | null;
    heightCm?: number | null;
    seats?: number;
    seated?: number;
    colour?: string | null;
    numbered?: boolean;
    reserve?: boolean;
  };
}

export function planEditTables(scope: EventScope, input: EditTablesInput): Planned {
  const picked = tablesOf(scope, input.tables);
  if ("error" in picked) return picked;
  const { changes } = input;
  if (!Object.values(changes).some((v) => v !== undefined)) return { error: "לא נשלח מה לשנות בשולחנות." };
  if (changes.shade && !changes.productId) return { error: "shade הוא הגוון של השולחן החדש - שלחו גם productId." };
  if (changes.reserve === true && changes.numbered === true) return { error: "שולחן רזרבה הוא תמיד בלי מספר - בחרו אחד מהשניים." };
  const ids = picked.map((t) => t.id);
  if (changes.seated !== undefined && units(picked).length > 1) return { error: "כמה יושבים נקבע לכל שולחן בנפרד - שלחו שולחן אחד בכל פעם." };

  // Each step is planned on the drawing as the steps before it left it: a swapped table's height and
  // size are its new row's to say.
  const actions: Action[] = [];
  let doc: DesignDocumentContent = scope.doc;
  const push = (more: Action[]) => {
    actions.push(...more);
    doc = applied(doc, more);
  };
  const now = () => doc.tables.filter((t) => ids.includes(t.id));

  if (changes.productId) {
    const product = liveProduct(scope, changes.productId);
    if (!product || product.category !== "tables") return { error: "מחליפים שולחן רק במוצר פעיל מקטגוריית השולחנות." };
    const variantId = variantOf(product, changes.shade);
    if (typeof variantId !== "string") return variantId;
    push(retypeActions(doc, ids, product).map((a) => (a.type === "retypeTable" ? { ...a, table: { ...a.table, variantId } } : a)));
  }
  if (changes.sizeCm !== undefined) {
    if (picked.some((t) => t.groupId && picked.filter((x) => x.groupId === t.groupId).length > 1)) return { error: "לשולחנות שמחוברים לבלוק לא משנים מידה - מפרקים אותו קודם (group_items)." };
    for (const t of now()) {
      const product = productOf(t);
      const axes = product ? resizeAxes(product) : null;
      if (changes.sizeCm === null) push([{ type: "resizeTable", id: t.id, sizeMm: null }]);
      else if (!product || !axes) return { error: `ל״${product?.name ?? t.type}״ יש מידה אחת, של הקטלוג - החליפו אותו בשולחן אחר (productId).` };
      else push([{ type: "resizeTable", id: t.id, sizeMm: clampSize(product, { widthMm: changes.sizeCm.width * 10, depthMm: (changes.sizeCm.depth ?? cm(t.sizeMm?.depthMm ?? t.depthMm) ?? changes.sizeCm.width) * 10 }) }]);
    }
  }
  if (changes.heightCm !== undefined) {
    const bare = now().find((t) => !productOf(t));
    if (bare) return { error: `״${bare.type}״ אינו שולחן מהקטלוג - אין לו גובה משלו.` };
    push(tableHeightActions(doc, ids, changes.heightCm === null ? null : changes.heightCm * 10));
  }
  if (changes.seats !== undefined) push(seatActions(doc, ids, changes.seats).actions);
  if (changes.seated !== undefined) {
    const t = now()[0];
    push(t.groupId ? spreadSeated(doc, t.groupId, changes.seated).map((x) => ({ type: "setTableSeated", id: x.id, seated: x.seated })) : [{ type: "setTableSeated", id: t.id, seated: changes.seated }]);
  }
  if (changes.colour !== undefined) push([{ type: "patchTableStyles", ids, change: { fill: changes.colour ?? undefined } }]);
  if (changes.reserve !== undefined) push([{ type: "setTablesReserve", tableIds: ids, reserve: changes.reserve }]);
  if (changes.numbered !== undefined) push([{ type: "setTablesNumbered", tableIds: ids, numbered: changes.numbered }]);

  const shown = units(now());
  return {
    actions,
    what: `עריכת ${shown.length === 1 ? "שולחן" : `${shown.length} שולחנות`}`,
    answer: {
      changed: shown.length,
      tables: shown.slice(0, 60).map((t) => {
        const members = t.groupId ? doc.tables.filter((x) => x.groupId === t.groupId) : [t];
        const size = t.sizeMm ?? { widthMm: t.widthMm ?? 0, depthMm: t.depthMm ?? 0 };
        return {
          table: tableName(doc, t),
          row: t.type,
          sizeCm: !t.sizeMm && t.diameterMm ? { diameter: cm(t.diameterMm) } : { width: cm(size.widthMm), depth: cm(size.depthMm) },
          ...(t.heightMm ? { heightCm: cm(t.heightMm) } : {}),
          seats: members.reduce((n, x) => n + (x.seats ?? 0), 0),
          ...(changes.seated !== undefined ? { seated: members.reduce((n, x) => n + (x.seated ?? 0), 0) } : {}),
          ...(members.length > 1 ? { joinedTables: members.length } : {}),
        };
      }),
    },
  };
}

export interface NumbersInput {
  numbers?: { table: TableInput; number: number }[];
  inOrder?: { corner?: "top-right" | "top-left" | "bottom-right" | "bottom-left"; axis?: "rows" | "columns"; backAndForth?: boolean; start?: number };
}

export function planNumbers(scope: EventScope, input: NumbersInput): Planned {
  const { doc } = scope;
  if (!input.numbers === !input.inOrder) return { error: "שלחו numbers או inOrder, אחד מהשניים." };
  let list: Renumbering[];
  if (input.inOrder) {
    const { backAndForth, ...order } = input.inOrder;
    const rooms = scope.plan.zones.filter((z) => z.boundary.length >= 3).map((z) => z.boundary);
    list = orderedNumbering(doc, { ...order, ...(backAndForth !== undefined ? { serpentine: backAndForth } : {}) }, rooms, benchOf);
    if (!list.length) return { error: "השולחנות כבר ממוספרים לפי הסדר הזה." };
  } else {
    list = [];
    for (const { table, number } of input.numbers!) {
      const t = oneTable(doc, table);
      if ("error" in t) return t;
      if (doc.tables.filter((x) => x.id === t.id || (t.groupId && x.groupId === t.groupId)).every((x) => x.unnumbered)) {
        return { error: `השולחן ${tableName(doc, t)} מחוץ למספור - החזירו אותו קודם ב־edit_tables (numbered או reserve).` };
      }
      const unit: Renumbering = t.groupId && doc.groups?.some((g) => g.id === t.groupId) ? { kind: "group", id: t.groupId, number } : { kind: "table", id: t.id, number };
      if (list.some((x) => x.id === unit.id)) return { error: `השולחן ${tableName(doc, t)} מופיע פעמיים.` };
      list.push(unit);
    }
  }
  const actions = renumberActions(doc, list);
  // Two tables of one number are a map the crew cannot read: refused, unless the drawing had them already.
  const had = duplicateNumbers(doc, benchOf);
  const twice = [...duplicateNumbers(applied(doc, actions), benchOf)].filter((n) => n > 0 && !had.has(n));
  if (twice.length) return { error: `המספר ${twice.join(", ")} כבר של שולחן אחר. שלחו מספר גם לשולחן ההוא, או בחרו מספר פנוי.` };
  return { actions, what: `מספור ${list.length === 1 ? "שולחן" : `${list.length} שולחנות`}`, answer: { renumbered: list.length } };
}

export function planGroup(scope: EventScope, input: { action: "join" | "split"; tableNumbers?: number[]; ids?: string[] }): Planned {
  const { doc } = scope;
  const refs = thingsOf(doc, input);
  if ("error" in refs) return refs;
  if (input.action === "split") {
    const of = (r: GroupRef) => (r.kind === "table" ? doc.tables.find((t) => t.id === r.id) : doc.placements.find((p) => p.id === r.id));
    const composites = [...new Set(refs.flatMap((r) => { const c = placedComposite(doc, of(r)?.compositeId); return c ? [c.id] : []; }))];
    // A composite first, its own block kept: taken apart on its own, as ״פירוק״ in the studio.
    if (composites.length) {
      return { actions: composites.map((id) => ({ type: "uncomposite", id })), what: `פירוק ${composites.length} פריטים מורכבים`, answer: { splitComposites: composites.length, partIds: refs.map((r) => r.id) } };
    }
    const groups = [...new Set(refs.flatMap((r) => of(r)?.groupId ?? []))];
    if (!groups.length) return { error: "אין כאן בלוק או פריט מורכב לפרק." };
    const all = unitsOf(doc);
    const actions = groups.flatMap((id) => ungroupActions(doc, all, id));
    const after = applied(doc, actions);
    return {
      actions,
      what: `פירוק ${groups.length} בלוקים`,
      answer: { splitBlocks: groups.length, tables: after.tables.filter((t) => refs.some((r) => r.id === t.id)).map((t) => ({ id: t.id, table: tableName(after, t) })) },
    };
  }

  const onTable = refs.find((r) => r.kind === "placement" && doc.placements.some((p) => p.id === r.id && (p.tableId || p.perch)));
  if (onTable) return { error: `הפריט ${onTable.id} עומד על שולחן והולך איתו - מחברים שולחנות ופריטים חופשיים בלבד.` };
  if (refs.some((r) => lockedIn(doc, r))) return { error: "אחד הפריטים נעול במקומו - שחררו אותו ב־Eve לפני החיבור." };
  const tagged = refs.some((r) => (r.kind === "table" ? doc.tables : doc.placements).some((x) => x.id === r.id && x.compositeId));
  if (tagged) return { error: "פריט מורכב הוא כבר דבר אחד - פרקו אותו קודם (split) כדי לחבר חלק ממנו." };
  if (refs.length < 2) return { error: "לחיבור צריך לפחות שני דברים." };
  const groupIds = new Set([...doc.tables, ...doc.placements].filter((x) => refs.some((r) => r.id === x.id)).map((x) => x.groupId ?? x.id));
  if (groupIds.size === 1) return { error: "הם כבר מחוברים לבלוק אחד." };
  const action = groupAction(doc, refs, crypto.randomUUID());
  const tables = doc.tables.filter((t) => refs.some((r) => r.kind === "table" && r.id === t.id));
  const polys = tables.map((t) => footprintPolygons(tableFootprint(t), t.position, t.rotation ?? 0, t.mirrored));
  const apart = tables.length > 1 && polys.some((a, i) => polys.every((b, j) => j === i || polysGap(a, b).distance > 50));
  return {
    actions: [action],
    what: `חיבור ${refs.length} פריטים לבלוק`,
    answer: {
      joined: refs.length,
      ...(tables.length > 1 && action.number !== undefined ? { table: action.number } : {}),
      ...(apart ? { note: "השולחנות לא צמודים - הם נספרים כשולחן אחד בכל זאת. אפשר להצמיד אותם: split, move_items ואז join." } : {}),
    },
  };
}

export function planTurn(scope: EventScope, input: { tableNumbers?: number[]; ids?: string[]; toDegrees?: number; mirror?: "side_to_side" | "top_to_bottom" }): Planned {
  const { doc } = scope;
  if ((input.toDegrees === undefined) === (input.mirror === undefined)) return { error: "שלחו toDegrees או mirror, אחד מהשניים." };
  const refs = thingsOf(doc, input);
  if ("error" in refs) return refs;
  const skipped = refs.filter((r) => lockedIn(doc, r)).map((r) => r.id);
  const free = refs.filter((r) => !skipped.includes(r.id));
  if (!free.length) return { error: "כל מה שביקשת לסובב נעול.", skipped };
  const placed = (r: GroupRef) => (r.kind === "placement" ? doc.placements.find((p) => p.id === r.id) : undefined);
  const hung = free.find((r) => { const p = placed(r); return !!p && (isRailed(p) || resolve(p.variantId)?.anchor === "wall"); });
  if (hung) return { error: `הפריט ${hung.id} תלוי על קיר או על מוט ופונה לפיו - אין לו סיבוב.` };
  const surface = free.find((r) => { const p = placed(r); return !!p?.tableId && (input.mirror !== undefined || resolve(p.variantId)?.anchor === "table"); });
  if (surface) return { error: input.mirror ? `הפריט ${surface.id} עומד על שולחן והופך איתו - שלחו את השולחן.` : `המפה ${surface.id} מונחת לפי השולחן - סובבו את השולחן.` };

  const property = scope.plan.structure;
  let actions: Action[];
  if (input.mirror) {
    const arranged = arrangedStructure(property, doc);
    const geos = free.map((ref) => itemGeometry(doc, arranged, property, ref)).filter((g): g is ItemGeometry => !!g);
    if (!geos.length) return { error: "אין כאן מה להפוך." };
    actions = [mirrorAction(doc, property, geos, input.mirror === "side_to_side" ? "horizontal" : "vertical")];
  } else actions = faceActions(doc, property, free, input.toDegrees!);
  return { actions, what: `${input.mirror ? "היפוך" : "סיבוב"} ${free.length === 1 ? "פריט" : `${free.length} פריטים`}`, answer: { turned: free.length, ...(skipped.length ? { lockedSkipped: skipped } : {}) } };
}
