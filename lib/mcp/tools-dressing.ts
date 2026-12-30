// How a table is dressed, arranged and copied, by an AI app (EVE-224, events:write, studios only):
// arrange_table (where each thing stands on ONE table) and apply_table_design (one table's whole
// design, or a design saved in the catalog, onto others). dress_tables (./tools-design.ts) puts single
// items on tables. The rules are the studio's own (app/(app)/studio/moves.ts, dressing-units.ts): a
// block of joined tables is one table, and a design lands at the same RELATIVE spot on any size.
//
// Places are read from the table's MIDDLE, in the table's own frame: x along its width, y along its
// depth, cm. A block's frame is the block's.
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { coverIdsOf, dressSurface, unitDressingActions, wearSetActions } from "@/app/(app)/studio/moves";
import { patternUnits, unitOf, unitsOf, type DressUnit } from "@/app/(app)/studio/dressing-units";
import { hangPointOf, positionHungAt } from "@/app/(app)/studio/hang-targets";
import { chipBox } from "@/components/footprint-shape";
import type { Action } from "@/lib/design-document/actions";
import type { Point } from "@/lib/design-document/types";
import { arrange, clampToTable, fromTableFrame, toTableFrame } from "@/lib/design-document/dressing";
import { isTableSet } from "@/lib/catalog/composition";
import { resolve } from "@/lib/studio/catalog-resolver";
import { scopedPattern } from "@/lib/studio/table-patterns";
import { inCm } from "./design-places";
import { applied, changeDesign, type Planned } from "./design-change";
import { answer, EVENT_ID, liveProduct, oneTable, PRODUCT_ID, TABLE, tableName, TABLES, tablesOf, WRITE, type TableInput, type TablesInput } from "./design-shared";
import type { EventScope } from "./event-read";

type Register = (server: McpServer) => void;
const OFFSET = z.number().min(-3000).max(3000);

export const DRESSING_TOOLS = {
  arrange_table: (server) =>
    server.registerTool(
      "arrange_table",
      {
        title: "Arrange what stands on one table",
        description: [
          "Where each item stands on ONE table (or one block of joined tables), and what hangs over it. Either a layout - center, row (along the table), column (across it), ring (round its middle), automatic (back to Eve's own layout) - of everything on it or of itemIds alone; or positions, each item at cm from the table's middle: x along the table's width, y along its depth, as the item's fromMiddleCm in get_event_design reads.",
          "Items are kept on the top. What is not named stays where it is drawn. The cloth, a runner and items laid by a rule (quantity with a layout in dress_tables) keep their own place. To give other tables the same arrangement, follow with apply_table_design.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          table: TABLE,
          layout: z.enum(["center", "row", "column", "ring", "automatic"]).optional(),
          itemIds: z.array(z.string().uuid()).max(100).optional().describe("With a layout: only these items of the table."),
          positions: z.array(z.object({ itemId: z.string().uuid(), xCm: OFFSET, yCm: OFFSET })).min(1).max(100).optional(),
        },
        annotations: { ...WRITE, idempotentHint: true },
      },
      async (input) => answer(await changeDesign(input.eventId, "arrange_table", (scope) => planArrange(scope, input))),
    ),

  apply_table_design: (server) =>
    server.registerTool(
      "apply_table_design",
      {
        title: "Give tables another table's design",
        description: [
          "Puts one table's WHOLE design on other tables: its cloth, everything standing on it where it stands, what hangs over it, its chair and its place setting. From a table of this drawing (fromTable), or from a table design saved in the catalog (designId: a search_catalog product with tableDesign: true).",
          "mode replace makes the tables match it, taking off what they wore; add gives them only what they lack.",
          "Which tables: `tables`, or `pattern` for a rhythm in the room read from fromTable: zigzag, every_other (by number), every_other_row, every_other_column or all, over all tables or only those of the same kind; otherHalf takes the tables the pattern leaves out, so two designs can alternate.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          fromTable: TABLE.optional(),
          designId: PRODUCT_ID.optional().describe("A saved table design's id."),
          mode: z.enum(["replace", "add"]),
          tables: TABLES.optional(),
          pattern: z
            .object({
              rhythm: z.enum(["all", "zigzag", "every_other", "every_other_row", "every_other_column"]),
              sameKindOnly: z.boolean().optional(),
              otherHalf: z.boolean().optional(),
            })
            .optional(),
        },
        annotations: { ...WRITE, destructiveHint: true },
      },
      async (input) => answer(await changeDesign(input.eventId, "apply_table_design", (scope) => planApplyDesign(scope, input))),
    ),
} satisfies Record<string, Register>;

// ── the plans (synchronous, inside inCatalog) ──

export interface ArrangeInput {
  table: TableInput;
  layout?: "center" | "row" | "column" | "ring" | "automatic";
  itemIds?: string[];
  positions?: { itemId: string; xCm: number; yCm: number }[];
}

export function planArrange(scope: EventScope, input: ArrangeInput): Planned {
  const { doc } = scope;
  if (!input.layout === !input.positions) return { error: "שלחו layout או positions, אחד מהשניים." };
  if (input.itemIds && !input.layout) return { error: "itemIds באים עם layout." };
  const t = oneTable(doc, input.table);
  if ("error" in t) return t;
  const units = unitsOf(doc);
  const s = dressSurface(doc, units, t.id);
  if (!s) return { error: `אין שולחן ${input.table} בשרטוט.` };
  const name = tableName(doc, t);

  const actions: Action[] = [];
  if (input.layout === "automatic") {
    if (input.itemIds) return { error: "הסידור האוטומטי הוא של כל השולחן - בלי itemIds." };
    actions.push(...s.members.filter((m) => m.arranged).map((m) => ({ type: "resetDressing" as const, tableId: m.id })));
    if (!actions.length) return { error: `השולחן ${name} כבר בסידור האוטומטי.` };
  } else {
    // A runner lies along the table and a spread's copies keep to their own rule (EVE-210).
    const standing = s.chips.filter((sp) => !sp.runner && !sp.copy);
    const named = input.positions?.map((x) => x.itemId) ?? input.itemIds ?? [];
    for (const id of named) {
      if (standing.some((sp) => sp.p.id === id) || s.hung.some((p) => p.id === id)) continue;
      const on = doc.placements.find((p) => p.id === id);
      if (on?.tableId && s.members.some((m) => m.id === on.tableId)) return { error: `״${resolve(on.variantId)?.product.name ?? id}״ מונח לפי השולחן או לפי הפיזור שלו - אין לו מקום משלו.` };
      return { error: `הפריט ${id} לא עומד על השולחן ${name} ולא תלוי מעליו.` };
    }
    if (new Set(named).size !== named.length) return { error: "אותו פריט מופיע פעמיים." };
    const target = new Map((input.positions ?? []).map((x) => [x.itemId, { x: x.xCm * 10, y: x.yCm * 10 }]));

    const hungNamed = s.hung.filter((p) => named.includes(p.id));
    const chipNamed = standing.filter((sp) => named.includes(sp.p.id));
    if (input.layout) {
      const kind = input.layout;
      // The ceiling when it is what was named, or when nothing stands on the table: the studio's rule.
      if (hungNamed.length && chipNamed.length) return { error: "סדרו בנפרד את מה שעל השולחן ואת מה שתלוי מעליו." };
      if (hungNamed.length || (!standing.length && s.hung.length)) {
        const current = new Map(s.hung.map((p) => [p.id, toTableFrame(s.frame, hangPointOf(p))]));
        const next = arrange(kind, s.box, s.hung.map(chipBox), current, hungNamed.length ? hungNamed.map((p) => p.id) : undefined);
        for (const p of s.hung) target.set(p.id, next.get(p.id)!);
      } else {
        if (!standing.length) return { error: `אין על השולחן ${name} מה לסדר.` };
        const current = new Map(s.chips.map((sp) => [sp.p.id, sp.local]));
        const next = arrange(kind, s.box, standing.map((sp) => sp.box), current, chipNamed.length ? chipNamed.map((sp) => sp.p.id) : undefined);
        for (const sp of standing) target.set(sp.p.id, next.get(sp.p.id) ?? sp.local);
      }
    }
    // Every item is written, so what was not named is held where it was DRAWN and does not jump.
    if (standing.some((sp) => target.has(sp.p.id))) {
      actions.push(s.write(s.chips.map((sp) => ({ id: sp.p.id, local: target.has(sp.p.id) && !sp.copy ? clampToTable(s.box, sp.box, target.get(sp.p.id)!) : sp.local }))));
    }
    const moved = s.hung.filter((p) => target.has(p.id));
    if (moved.length) actions.push({ type: "moveMany", moves: moved.map((p) => ({ kind: "placement" as const, id: p.id, position: positionHungAt(p, fromTableFrame(s.frame, target.get(p.id)!)) })) });
  }

  const after = applied(doc, actions);
  const now = dressSurface(after, unitsOf(after), t.id)!;
  return {
    actions,
    what: `סידור השולחן ${name}`,
    answer: {
      table: name,
      items: [
        ...now.chips.filter((sp) => !sp.copy).map((sp) => ({ itemId: sp.p.id, item: resolve(sp.p.variantId)?.label, fromMiddleCm: inCm(sp.local) })),
        ...now.hung.map((p) => ({ itemId: p.id, item: resolve(p.variantId)?.label, hung: true, fromMiddleCm: inCm(toTableFrame(now.frame, hangPointOf(p))) })),
      ],
    },
  };
}

const RHYTHM = { all: "all", zigzag: "checker", every_other: "alternate", every_other_row: "rows", every_other_column: "columns" } as const;

export interface ApplyDesignInput {
  fromTable?: TableInput;
  designId?: string;
  mode: "replace" | "add";
  tables?: TablesInput;
  pattern?: { rhythm: keyof typeof RHYTHM; sameKindOnly?: boolean; otherHalf?: boolean };
}

export function planApplyDesign(scope: EventScope, input: ApplyDesignInput): Planned {
  const { doc } = scope;
  if ((input.fromTable === undefined) === !input.designId) return { error: "שלחו fromTable או designId, אחד מהשניים." };
  if (!input.tables === !input.pattern) return { error: "על אילו שולחנות? שלחו tables או pattern, אחד מהשניים." };
  if (input.pattern && input.fromTable === undefined) return { error: "דפוס נקרא משולחן מקור - שלחו fromTable, או בחרו שולחנות ב־tables." };
  const units = unitsOf(doc);
  const coverIds = coverIdsOf(scope.products);

  let source: DressUnit | undefined;
  if (input.fromTable !== undefined) {
    const t = oneTable(doc, input.fromTable);
    if ("error" in t) return t;
    source = unitOf(units, t.id);
  }
  let targets: DressUnit[];
  if (input.pattern) {
    const picked = scopedPattern(patternUnits(units), input.pattern.sameKindOnly ? "type" : "all", RHYTHM[input.pattern.rhythm], { sourceId: source!.key, invert: input.pattern.otherHalf });
    const keys = new Set(picked.same);
    targets = units.filter((u) => keys.has(u.key));
  } else {
    const tables = tablesOf(scope, input.tables!);
    if ("error" in tables) return tables;
    targets = units.filter((u) => tables.some((t) => u.ids.includes(t.id)));
  }
  targets = targets.filter((u) => u.key !== source?.key);
  if (!targets.length) return { error: "אין שולחן אחר לתת לו את העיצוב." };
  const names = targets.map((u) => tableName(doc, doc.tables.find((t) => t.id === u.ids[0])!));

  if (source) {
    const { actions } = unitDressingActions(doc, source, targets, input.mode, coverIds);
    if (!actions.length) return { error: "השולחנות האלה כבר בעיצוב הזה." };
    return { actions, what: `עיצוב שולחן ${tableName(doc, doc.tables.find((t) => t.id === source.ids[0])!)} על ${targets.length} שולחנות`, answer: { dressed: targets.length, tables: names } };
  }
  const product = liveProduct(scope, input.designId!);
  if (!product?.composition || !isTableSet(product.composition)) return { error: "אין בקטלוג עיצוב שולחן פעיל עם המזהה הזה (tableDesign ב־search_catalog)." };
  const actions = targets.flatMap((u) => wearSetActions(doc, u, product.composition!, input.mode, coverIds));
  return { actions, what: `העיצוב ״${product.name}״ על ${targets.length} שולחנות`, answer: { dressed: targets.length, tables: names, design: product.name } };
}
