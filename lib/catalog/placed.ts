// Whether a catalog row is in use: on a drawing the studio keeps, or in another row of its catalog.
//
// A PLAIN module that trusts the organisation it is handed, never "use server": the action that asks for
// a browser is ./actions.ts isPlacedAnywhere, and the save asks it too (./product-write.ts), which that
// file imports.
import { and, eq, or, sql, type SQLWrapper } from "drizzle-orm";
import type { Database } from "@/lib/audit/write";
import { db } from "@/lib/db";
import { products, designDocuments, sketchProposals, sketchTemplates, studioSettings } from "@/lib/db/schema";
import { APPEARANCE_VARIANT_PATHS, COMPOSITION_VARIANT_PATHS, DRAWING_VARIANT_PATHS, STAGE_TEMPLATE_VARIANT_PATHS, namesAny } from "./variant-refs";

/** Is any of these variants placed, or in use, anywhere in this studio (./actions.ts isPlacedAnywhere says
 *  what is asked and why)? `database`: the transaction asking, when a write waits on the answer. */
export async function isPlacedIn(organizationId: string, variantIds: string[], database: Database = db()): Promise<boolean> {
  if (variantIds.length === 0) return false;
  const one = { one: sql<number>`1` };

  // Bound one parameter per id (`in ($2, $3, …)`) rather than handing Postgres a JS array for
  // `= any(...)`: the driver serialises a bare array as a single scalar, which arrives as the
  // string "656136df-…" and fails with `malformed array literal`. sql.join keeps every id a
  // separate placeholder, so this is still fully parameterised — no interpolation into the text.
  // (namesAny binds them the same way.)
  const idList = sql.join(
    variantIds.map((v) => sql`${v}`),
    sql`, `,
  );
  const drawing = (column: SQLWrapper) => namesAny(column, DRAWING_VARIANT_PATHS, variantIds);

  const [drawn] = await database
    .select(one)
    .from(designDocuments)
    .where(and(eq(designDocuments.organizationId, organizationId), drawing(designDocuments.content)))
    .limit(1);
  if (drawn) return true;

  // A saved sketch is loaded into a plan or begins an event (lib/studio/sketch-actions.ts).
  const [sketch] = await database
    .select(one)
    .from(sketchTemplates)
    .where(and(eq(sketchTemplates.organizationId, organizationId), drawing(sketchTemplates.content)))
    .limit(1);
  if (sketch) return true;

  // A client's proposal is merged into the drawing, and a resolved one is the record of what was agreed.
  const [proposed] = await database
    .select(one)
    .from(sketchProposals)
    .where(and(eq(sketchProposals.organizationId, organizationId), or(drawing(sketchProposals.base), drawing(sketchProposals.content))))
    .limit(1);
  if (proposed) return true;

  // A saved stage is placed again from the stage tool, decks, finishes, banquette dressing and all.
  const [staged] = await database
    .select(one)
    .from(studioSettings)
    .where(
      and(
        eq(studioSettings.organizationId, organizationId),
        sql`${studioSettings.stageTemplates} is not null`,
        namesAny(studioSettings.stageTemplates, STAGE_TEMPLATE_VARIANT_PATHS, variantIds),
      ),
    )
    .limit(1);
  if (staged) return true;

  // …or the vase an arrangement row is made in (lib/catalog/vessel.ts) — deleted, every arrangement
  // would lose its vase on the plan, the packing list and the quote, issued ones included. The same
  // read holds the PIECE an aisle row is lined with (lib/catalog/aisle.ts) — deleted, the aisle would
  // stand bare on every plan and count nothing.
  const [vessel] = await database
    .select(one)
    .from(products)
    .where(and(eq(products.organizationId, organizationId), eq(products.archived, false), sql`(${products.categoryFields} ->> 'vessel' in (${idList}) or ${products.categoryFields} ->> 'piece' in (${idList}))`))
    .limit(1);
  if (vessel) return true;

  // …or a piece of a saved place setting (EVE-132), whose recipe is its appearance — deleted, every
  // table that wears the set again would lay a piece that resolves to nothing.
  const [setPiece] = await database
    .select(one)
    .from(products)
    .where(and(eq(products.organizationId, organizationId), eq(products.archived, false), eq(products.category, "place-settings"), namesAny(products.appearance, APPEARANCE_VARIANT_PATHS, variantIds)))
    .limit(1);
  if (setPiece) return true;

  // …or a part of a composite, which is a design waiting to be placed (isPartOfComposite).
  return isPartOfComposite(variantIds, organizationId, database);
}

/** Is any of these variants a PART of one of this studio's live composites (lib/catalog/
 *  composition.ts) — a table, the chair round it, an item on, over or beside it, a stage's deck, or a
 *  line of the list it was laid out from? A composite is a drawing waiting to be placed, so a part of
 *  one is as much in use as a placed row: deleting it would leave the composite pasting items that
 *  resolve to nothing. */
async function isPartOfComposite(variantIds: string[], organizationId: string, database: Database): Promise<boolean> {
  const [hit] = await database
    .select({ one: sql<number>`1` })
    .from(products)
    .where(
      and(
        eq(products.organizationId, organizationId),
        eq(products.archived, false),
        sql`${products.composition} is not null`,
        namesAny(products.composition, COMPOSITION_VARIANT_PATHS, variantIds),
      ),
    )
    .limit(1);
  return !!hit;
}
