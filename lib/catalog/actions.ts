"use server";
// The catalog, in Postgres. This is the first storage seam to cross over, and it is the template
// for the rest.
//
// EVERY EXPORT HERE IS A PUBLIC POST ENDPOINT. Next's own docs are blunt about it: "Server
// Functions are reachable via direct POST requests, not just through your application's UI." So
// every function starts with currentOrg() and scopes every statement by it — not because there are
// two studios today, but because the day there are, the check has to already be in the query rather
// than in a code review. Nothing in this file trusts an id it was handed; ownership is a WHERE
// clause, always.
import { and, eq, or, sql, type SQLWrapper } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentActor, currentOrg } from "@/lib/db/org";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { revalidateCatalog } from "@/lib/db/revalidate";
import { products, productVariants, designDocuments, sketchProposals, sketchTemplates, studioSettings } from "@/lib/db/schema";
import { COMPOSITION_VARIANT_PATHS, DRAWING_VARIANT_PATHS, STAGE_TEMPLATE_VARIANT_PATHS, namesAny } from "./variant-refs";
import { ownedFileUrl, removeReplacedFile } from "@/lib/files/owned";
import { mapAppearanceFiles } from "./appearance-files";
import type { Product } from "./types";
import { catalogShades, type CatalogShade } from "./shades";
import { toProducts, toProductRow, toVariantRows } from "./db-mapping";
import { STANDARD_ITEMS, STANDARD_STAGE_KEYS, STANDARD_STAGE_PART_KEYS } from "./standard/items";
import { installStandardCatalog } from "./standard/install";
import { standardProductId, uuidV5 } from "./standard/id";
import { compositeShell, fromTableDesign } from "./composition";
import { markBuiltIns, builtInKeyOf } from "./standard/built-ins";
import { BUILT_IN_CATEGORY_REFUSAL, BUILT_IN_DELETE_REFUSAL, SUPPLIER_CATEGORY_REFUSAL, isBuiltInCategory, isSupplierCategory } from "./built-in";
import { productProblem } from "./product-values";
import { cleanArrange } from "./arrange";
import { cleanAddedParts } from "./part-registry";
import { cleanForms } from "./part-forms";
import { cleanSizes } from "./part-sizes";
import { cleanCustomStones } from "./stones";
import { SYMBOL_BY_CATEGORY } from "./symbols";

// ── Input guards ───────────────────────────────────────────────────────────────────────────────
//
// Every function below is reachable by a direct POST from anyone, with any body — the arguments are
// NOT guaranteed to be what the type signature claims. Without these, a request carrying no
// arguments at all reaches the query layer as `undefined` and throws a TypeError from somewhere
// deep inside; that is how it was found. These reject early and say what was wrong.
//
// Deliberately hand-written and shallow: enough to keep malformed input out of SQL and out of a
// stack trace, not a full schema validator. When the shapes grow past this, reach for a real one
// (zod) rather than extending this by hand.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertId(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !UUID.test(value)) {
    throw new Error(`${field} must be a uuid`);
  }
}

function assertIdList(value: unknown, field: string): asserts value is string[] {
  if (!Array.isArray(value)) throw new Error(`${field} must be an array`);
  for (const id of value) assertId(id, `${field}[]`);
}

/** The fields a row cannot be built without. Everything else has a default or is nullable. */
function assertProduct(value: unknown): asserts value is Product {
  if (!value || typeof value !== "object") throw new Error("product must be an object");
  const p = value as Partial<Product>;
  assertId(p.id, "product.id");
  if (typeof p.name !== "string" || p.name.trim() === "") throw new Error("product.name is required");
  if (typeof p.category !== "string" || p.category === "") throw new Error("product.category is required");
  if (p.layer !== "table" && p.layer !== "floor" && p.layer !== "ceiling") {
    throw new Error("product.layer must be table | floor | ceiling");
  }
  if (!p.dimensions || typeof p.dimensions.heightMm !== "number") {
    throw new Error("product.dimensions.heightMm is required");
  }
  if (!Array.isArray(p.styleTags)) throw new Error("product.styleTags must be an array");
  if (!Array.isArray(p.variants)) throw new Error("product.variants must be an array");
  for (const v of p.variants) assertId(v?.id, "variant.id");
  if (p.composition !== undefined && p.composition !== null) {
    const c = p.composition;
    if (typeof c !== "object" || !Array.isArray(c.tables) || !Array.isArray(c.placements) || !Array.isArray(c.groups)) {
      throw new Error("product.composition must hold tables, placements and groups");
    }
  }
}

/** The whole catalog for this studio, archived items included — the caller filters.
 *
 *  Two trips (spec 2026-11-29 §4.1): who is asking, then ONE batch of three reads side by side — the
 *  settings row (for the legacy table designs below), the products, and their variants by
 *  organisation. They used to go one after another, four trips the page waited for in a row; the
 *  variants needed the products' ids only to be filtered by them, and every variant carries its
 *  organisation already. Only a studio that still has legacy designs to adopt pays a third trip, once.
 *
 *  Two queries and an in-memory join, rather than one query with a LEFT JOIN: a join would repeat
 *  every product row once per variant and make the driver hand back a result set several times the
 *  size, which then has to be de-duplicated anyway. */
export async function fetchProducts(): Promise<Product[]> {
  const { organizationId, organizationKind } = await currentActor();
  const database = db();
  const readCatalog = () =>
    Promise.all([
      database.select().from(products).where(eq(products.organizationId, organizationId)),
      database.select().from(productVariants).where(eq(productVariants.organizationId, organizationId)),
    ]);

  const [[settings], catalog] = await Promise.all([
    database.select({ designs: studioSettings.tableDesigns }).from(studioSettings).where(eq(studioSettings.organizationId, organizationId)).limit(1),
    readCatalog(),
  ]);
  let [rows, variantRows] = catalog;
  if (settings?.designs) {
    await adoptTableDesigns(organizationId, settings.designs);
    [rows, variantRows] = await readCatalog();
  }
  if (rows.length === 0) return [];

  // Which rows are the studio's built-ins is derived from their ids (./standard/built-ins.ts), never
  // stored. A supplier has no kit: what it sells in those categories is ordinary stock.
  const list = toProducts(rows, variantRows);
  return organizationKind === "supplier" ? list : markBuiltIns(list, organizationId);
}

/** The studio's saved table designs from before they were catalog rows (studio_settings.table_designs)
 *  adopted as the TABLE SETS they are now (lib/catalog/composition.ts fromTableDesign) — once, the
 *  first time this studio's catalog is read, and then the setting is emptied. Ids are UUIDv5 over the
 *  design's own id, and the insert does nothing on a conflict, so two reads racing each other (or a
 *  second run after a failure between the two writes) add nothing twice. Handed the setting the
 *  catalog read already fetched; called only when it is not empty. */
async function adoptTableDesigns(organizationId: string, stored: NonNullable<typeof studioSettings.$inferSelect.tableDesigns>): Promise<void> {
  const designs = stored.filter((d) => d && typeof d.id === "string" && typeof d.name === "string" && Array.isArray(d.items) && d.items.length > 0);
  const rows = designs.map((d) => {
    const composition = fromTableDesign(d, (i) => uuidV5(`table-design/${d.id}/${i}`, organizationId));
    // A design with a frame measures the table it was dressed on; one without, the spread of its items.
    const reach = (axis: "x" | "y") => Math.max(...d.items.map((it) => Math.abs(it.position[axis]))) * 2 + 400;
    const product: Product = {
      id: uuidV5(`table-design/${d.id}`, organizationId),
      name: d.name,
      styleTags: [],
      ...compositeShell(composition.frame?.widthMm ?? reach("x"), composition.frame?.depthMm ?? reach("y")),
      layer: "table",
      composition,
    };
    return toProductRow(product, organizationId);
  });
  await db().transaction(async (tx) => {
    if (rows.length) await tx.insert(products).values(rows).onConflictDoNothing();
    await tx.update(studioSettings).set({ tableDesigns: null, updatedAt: new Date() }).where(eq(studioSettings.organizationId, organizationId));
  });
}

/** The distinct shades the catalog's live rows carry — what the event details offer as גווני
 *  האירוע (lib/catalog/shades.ts). Names and swatches only: the form shows chips, never the rows,
 *  and it is safe on a screen the client watches (no prices). */
export async function fetchCatalogShades(): Promise<CatalogShade[]> {
  return catalogShades(await fetchProducts());
}

/** The appearance with every file it names kept only if THIS studio uploaded it — and its parts' own
 *  shapes (`forms`, lib/catalog/part-forms.ts), sizes (`sizes`, lib/catalog/part-sizes.ts) and drawn
 *  stones (`stones`, lib/catalog/stones.ts) cleaned: a browser chose that payload. Cleaned by the
 *  CATEGORY's picture, since a row saved with `symbol: false` may turn its picture back on. The stones
 *  first: a strand's `customId` is kept only if it names one of them. Its levels (`arrange`,
 *  lib/catalog/arrange.ts) by the row's style, as its sizes; its added parts (`addedParts`,
 *  lib/catalog/part-registry.ts cleanAddedParts) by its kind. */
function ownedAppearance(appearance: Product["appearance"], organizationId: string, category: string) {
  const owned = mapAppearanceFiles(appearance, (url) => ownedFileUrl(url, organizationId));
  if (!owned || !("forms" in owned || "sizes" in owned || "stones" in owned || "arrange" in owned || "addedParts" in owned)) return owned;
  const kind = SYMBOL_BY_CATEGORY[category];
  const next = { ...owned };
  const stones = cleanCustomStones(owned.stones);
  if (stones) next.stones = stones;
  else delete next.stones;
  const forms = cleanForms(kind, owned.forms, stones ?? []);
  if (forms) next.forms = forms;
  else delete next.forms;
  // By the row's style too: a lantern's cup keeps its ⌀ alone (ruling R24).
  const sizes = cleanSizes(kind, owned.sizes, typeof owned.symbolStyle === "string" ? owned.symbolStyle : undefined);
  if (sizes) next.sizes = sizes;
  else delete next.sizes;
  const arrange = cleanArrange(kind, typeof owned.symbolStyle === "string" ? owned.symbolStyle : undefined, owned.arrange, stones ?? []);
  if (arrange) next.arrange = arrange;
  else delete next.arrange;
  const added = cleanAddedParts(kind, owned.addedParts);
  if (added) next.addedParts = added;
  else delete next.addedParts;
  return next;
}

/** Create or update one product and its variants, atomically.
 *
 *  The variants are replaced wholesale rather than diffed: the drawer edits the list as a unit, and
 *  a diff would have to guess whether a missing variant was deleted or simply not sent. Deleting
 *  and re-inserting inside ONE transaction means a reader never observes a product with no shades —
 *  and means a failure leaves the previous state intact rather than a half-applied edit.
 *
 *  Answers the fresh catalog, or — for a refusal the designer can act on — `{ error }` with why: Next
 *  redacts a thrown message in production, and the drawer stays open on the draft and says it (QA
 *  2026-11-20, PR-2). A request no form could have sent still throws. */
export async function saveProduct(product: Product): Promise<{ products: Product[] } | { error: string }> {
  assertProduct(product);
  const organizationId = await currentOrg();
  // The numbers a row cannot be stored with (./product-values.ts): a stock count of 2.5 or a פחת of
  // 7.5 (integer columns), a negative or absurd size, a price that is no price. The column would
  // refuse them with an error nobody is shown (QA PR-2, PR-9).
  const problem = productProblem(product);
  if (problem) return { error: problem };
  const row = toProductRow(product, organizationId);
  // Every image the row names — each shade's as well as the product's (QA PR-12: a shade's image went
  // to the outputs and the client portal unchecked) — must be one this studio uploaded.
  const variantRows = toVariantRows(product, organizationId).map((v) => ({ ...v, imageUrl: ownedFileUrl(v.imageUrl, organizationId) }));
  // A composite names this studio's own rows (lib/catalog/composition.ts): another studio could
  // place nothing it is made of, so it is never published, whatever the request says.
  if (row.composition) row.visibility = "private";

  // The product photograph is an uploaded object now, not a URL somebody typed, so it gets the two
  // guarantees every such column needs (lib/files/owned.ts): only a URL this studio uploaded may be
  // stored, and replacing one deletes the object it replaced. Without the second, every re-upload
  // would leave an orphan on a bill nobody is watching.
  row.imageUrl = ownedFileUrl(product.imageUrl, organizationId);
  // …and the pictures inside the look (a fabric photo, a texture) are files too, held in the jsonb
  // where no column says so: one this studio did not upload is dropped, the part keeps its colour
  // (./appearance-files.ts).
  row.appearance = ownedAppearance(product.appearance, organizationId, product.category) ?? null;

  // Read BEFORE the write: an upsert answers with the new row, so the old URL has to be fetched
  // while it is still the current one.
  const [existing] = await db()
    .select({ imageUrl: products.imageUrl, category: products.category })
    .from(products)
    .where(and(eq(products.id, product.id), eq(products.organizationId, organizationId)))
    .limit(1);

  // The built-in kit (./built-in.ts): a studio never makes a NEW row in a built-in-only category —
  // its one built-in is the category (the forms never offer it; this is a request that skipped
  // them). A built-in itself stays in its own category and is never archived: hidden, it would be
  // gone from the rail and the catalog with no way to make another.
  if (builtInKeyOf(organizationId, product.id)) {
    if (existing) row.category = existing.category;
    row.archived = false;
  } else if (!existing && (isBuiltInCategory(row.category) || isSupplierCategory(row.category)) && (await currentActor()).organizationKind !== "supplier") {
    // …and a supplier's category (a cut stem) takes no studio row at all — a studio's flowers are
    // its arrangements, and a stem reaches it as a spec line. Answered, not thrown (QA PR-8): a copy
    // of an old stem row reached here, and the screen could say only "השמירה נכשלה".
    return { error: isSupplierCategory(row.category) ? SUPPLIER_CATEGORY_REFUSAL : BUILT_IN_CATEGORY_REFUSAL };
  }

  await db().transaction(async (tx) => {
    const written = await tx
      .insert(products)
      .values(row)
      .onConflictDoUpdate({
        target: products.id,
        // Scoped: an UPDATE that omitted this would let a crafted id edit another studio's row.
        setWhere: eq(products.organizationId, organizationId),
        set: { ...row, updatedAt: new Date() },
      })
      .returning({ id: products.id });
    // An id that is ANOTHER organisation's row: the scoped upsert updated nothing — and the shades
    // below used to be written under that id anyway, attached to a row this studio does not own, with
    // a success reported (QA PR-13). Refused before a shade is touched; the transaction rolls back.
    if (written.length === 0) throw new Error("product id belongs to another organisation");

    await tx
      .delete(productVariants)
      .where(
        and(
          eq(productVariants.productId, product.id),
          eq(productVariants.organizationId, organizationId),
        ),
      );
    if (variantRows.length) await tx.insert(productVariants).values(variantRows);
  });

  // Outside the transaction on purpose: deleting an object in a bucket cannot be rolled back, so
  // doing it inside would risk destroying a file for a save that then failed.
  await removeReplacedFile(existing?.imageUrl, row.imageUrl, organizationId);

  revalidateCatalog();
  return { products: await fetchProducts() };
}

/** F-4.5: does anything this studio keeps NAME one of these variant ids — so that deleting the row
 *  would leave it pointing at nothing?
 *
 *  Every place a drawing names a row is listed once, in ./variant-refs.ts: a table's row and its
 *  chair, a placement's row, vase and aisle piece, a stage's decks, pieces and finishes (QA
 *  2026-11-20, PR-1 — this used to read only the placements, so a table, a chair or a deck was
 *  hard-deleted from under every plan). Asked of every drawing the studio keeps — each event's design
 *  documents (every version: a sealed one is what an issued quote was made from), its saved sketches,
 *  a client's proposals (the drawing forked and the one sent back), its saved stages — and of the
 *  catalog's own rows: the vase an arrangement is made in, the piece an aisle is lined with, a
 *  composite's parts.
 *
 *  ⚠ These are the queries that reach INSIDE the jsonb drawings, which the schema notes say are
 *  otherwise only ever read and written whole. They run on a sequential scan today — correct, and
 *  fine at one document per event; the moment a studio has thousands, this wants a GIN index on
 *  `content`, and this is the query that would justify it. Asked in order, and the first answer ends
 *  it: most rows a designer deletes were placed somewhere or nowhere. */
export async function isPlacedAnywhere(variantIds: string[]): Promise<boolean> {
  assertIdList(variantIds, "variantIds");
  if (variantIds.length === 0) return false;
  const organizationId = await currentOrg();
  const database = db();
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

  // …or a part of a composite, which is a design waiting to be placed (isPartOfComposite).
  return isPartOfComposite(variantIds, organizationId);
}

/** Is any of these variants a PART of one of this studio's live composites (lib/catalog/
 *  composition.ts) — a table, the chair round it, an item on, over or beside it, a stage's deck, or a
 *  line of the list it was laid out from? A composite is a drawing waiting to be placed, so a part of
 *  one is as much in use as a placed row: deleting it would leave the composite pasting items that
 *  resolve to nothing. */
async function isPartOfComposite(variantIds: string[], organizationId: string): Promise<boolean> {
  if (variantIds.length === 0) return false;
  const [hit] = await db()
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

/** F-4.5: delete a product, or archive it when it is standing in someone's design.
 *
 *  A design document must never point at nothing, so anything already placed is hidden from the
 *  catalog instead of removed. Returns which of the two happened, so the screen can say so. */
export async function removeProduct(
  id: string,
): Promise<{ products: Product[]; archived: boolean; error?: string }> {
  assertId(id, "id");
  const organizationId = await currentOrg();
  const database = db();

  // A built-in is never deleted — nor archived in its place, which would hide it from the rail and
  // the catalog just the same (./built-in.ts). A user-correctable answer, not a throw: the screen
  // says why.
  if (builtInKeyOf(organizationId, id)) {
    return { products: await fetchProducts(), archived: false, error: BUILT_IN_DELETE_REFUSAL };
  }

  const [row] = await database
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.organizationId, organizationId)))
    .limit(1);
  if (!row) return { products: await fetchProducts(), archived: false };

  const variantRows = await database
    .select({ id: productVariants.id })
    .from(productVariants)
    .where(
      and(
        eq(productVariants.productId, id),
        eq(productVariants.organizationId, organizationId),
      ),
    );

  // The product's own id is a variant id too — it is what a placement references when a product has
  // no shades of its own.
  const placed = await isPlacedAnywhere([id, ...variantRows.map((v) => v.id)]);

  if (placed) {
    await database
      .update(products)
      .set({ archived: true, updatedAt: new Date() })
      .where(and(eq(products.id, id), eq(products.organizationId, organizationId)));
  } else {
    // Variants cascade from the product's own foreign key. The delete and its audit row are one
    // transaction: a delete that cannot be recorded is not made (lib/audit/write.ts; PR #5 review).
    const { userId } = await currentActor();
    await database.transaction(async (tx) => {
      await tx.delete(products).where(and(eq(products.id, id), eq(products.organizationId, organizationId)));
      await recordAudit(tx, {
        organizationId,
        actorUserId: userId,
        action: "product.deleted",
        target: { kind: "product", id },
        summary: `מחיקת פריט מהקטלוג: ${row.name}`,
        people: await peopleOf(tx, [userId]),
      });
    });
  }

  revalidateCatalog();
  return { products: await fetchProducts(), archived: placed };
}

/** Is this row one of the base library's (./standard/) — furniture the app installed, rather than
 *  something this studio wrote?
 *
 *  No query: the id of a studio's copy of a base item is derived from (organisation, key), so the
 *  answer is seven hashes and a comparison (./standard/id.ts). That is also why it has to be asked
 *  on the server — minting one needs node:crypto, which is exactly what keeps ./standard/id.ts out
 *  of the browser.
 *
 *  What it is FOR: the base items ship flagged `public`, and public is otherwise a decision the
 *  designer makes about their own design. Nothing in the base library is anyone's design, so the
 *  drawer has no honest question to ask about it. */
export async function isStandardProduct(id: string): Promise<boolean> {
  assertId(id, "id");
  const organizationId = await currentOrg();
  return STANDARD_ITEMS.some((item) => standardProductId(organizationId, item.key) === id);
}

/** The stage tool's decks, stairs and skirt, for a studio that has none — a studio that predates the
 *  "פלטות במה" category opens the tool and would otherwise be told to go and type in a deck.
 *
 *  ONLY those items, never the whole base library: a studio that deleted a standard table on purpose
 *  must not get it back because it drew a stage. Add-only and idempotent (installStandardCatalog):
 *  a row the studio already has — renamed, priced, archived — is left exactly as it is. Scoped by
 *  currentOrg() and takes no arguments, so a POST to it can only ever fill in the caller's own
 *  studio. Returns the fresh catalog, like every other write here. */
export async function installStageBasics(): Promise<Product[]> {
  const organizationId = await currentOrg();
  await installStandardCatalog(organizationId, STANDARD_STAGE_KEYS);
  revalidateCatalog();
  return fetchProducts();
}

/** The parts a stage is finished with — stairs, skirt, banquette, barrier — and nothing else: no
 *  decks, so a studio that builds from its own stages does not suddenly own two more deck sizes.
 *  Add-only and scoped like installStageBasics. */
export async function installStageParts(): Promise<Product[]> {
  const organizationId = await currentOrg();
  await installStandardCatalog(organizationId, STANDARD_STAGE_PART_KEYS);
  revalidateCatalog();
  return fetchProducts();
}

/** Bulk create, for the CSV import (F-4.4). One transaction: a half-imported file is worse than a
 *  rejected one, because the designer cannot tell which half landed. */
export async function importProducts(list: Product[]): Promise<Product[]> {
  if (!Array.isArray(list)) throw new Error("list must be an array");
  list.forEach(assertProduct);
  if (list.length === 0) return fetchProducts();
  const { organizationId, organizationKind } = await currentActor();
  // The import screen refuses these rows by name (lib/catalog/csv.ts parseCsvImport); this is a
  // request that skipped it.
  if (organizationKind !== "supplier" && list.some((p) => isBuiltInCategory(p.category) || isSupplierCategory(p.category))) {
    throw new Error("a built-in or supplier category takes no imported studio row");
  }
  // …and so are the numbers no row may be stored with — a negative size, a fractional count
  // (./product-values.ts; QA PR-9): the import screen refuses such a LINE by name.
  const problem = list.map(productProblem).find((p) => p !== null);
  if (problem) throw new Error(`an imported row cannot be stored: ${problem}`);

  // The rows are written as they came, but an image only if this studio uploaded it (QA PR-12): a
  // sheet names none, a request may name anybody's.
  await db().transaction(async (tx) => {
    await tx.insert(products).values(list.map((p) => ({ ...toProductRow(p, organizationId), imageUrl: ownedFileUrl(p.imageUrl, organizationId), appearance: ownedAppearance(p.appearance, organizationId, p.category) ?? null })));
    const variantRows = list.flatMap((p) => toVariantRows(p, organizationId)).map((v) => ({ ...v, imageUrl: ownedFileUrl(v.imageUrl, organizationId) }));
    if (variantRows.length) await tx.insert(productVariants).values(variantRows);
  });

  revalidateCatalog();
  return fetchProducts();
}
