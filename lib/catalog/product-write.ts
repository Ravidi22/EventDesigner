// Writing catalog rows: the bodies of `saveProduct` and `importProducts` (./actions.ts), moved here so
// a second caller can make the same write AND add its own rows in the same transaction (EVE-117: the
// AI tools write an audit row beside the products — lib/mcp/tools.ts).
//
// ⚠ SERVER ONLY, and NOT a "use server" module: exporting these from one would publish `afterWrite`
// as something a browser could try to hand in. They take no organisation id — each asks
// currentOrg()/currentActor() itself, like every action — so a caller cannot point them at another
// business; ./actions.ts wraps them as the public endpoints.
//
// ⚠ AND NEVER CREW (EVE-182, Ravid 2026-12-25): each starts with catalogActor() (lib/team/role-guard.ts),
// so a role that does not edit the catalog is refused by a throw whoever calls — the drawer's save, the
// CSV import, an AI app's tools (whose connection crew is refused anyway, lib/ai-connections/rules.ts).
// The one write crew makes is the stock count alone (saveStockCount in ./actions.ts), not one of these.
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentActor } from "@/lib/db/org";
import { catalogActor } from "@/lib/team/role-guard";
import { revalidateCatalog } from "@/lib/db/revalidate";
import { products, productVariants } from "@/lib/db/schema";
import { keyFromUrl } from "@/lib/files/driver";
import { ownedFileUrl } from "@/lib/files/owned";
import { goneFiles, holdFiles, removeReplacedFile } from "@/lib/files/release";
import type { Database } from "@/lib/audit/write";
import { appearanceFileUrls, mapAppearanceFiles } from "./appearance-files";
import { withCleanSetting } from "./composition";
import { withCleanPieceDesign } from "./piece-look";
import type { MapAppearance, Product } from "./types";
import { toProductRow, toVariantRows, type ProductInsert, type VariantInsert } from "./db-mapping";
import { builtInKeyOf } from "./standard/built-ins";
import { BUILT_IN_CATEGORY_REFUSAL, SUPPLIER_CATEGORY_REFUSAL, isBuiltInCategory, isSupplierCategory } from "./built-in";
import { IMPORT_MAX_ROWS } from "./csv";
import { productProblem } from "./product-values";
import { withStructure } from "./flower-structure";
import { withUsualSize } from "./product-rules";
import { withAreaMix } from "@/lib/design-document/flower-area";
import { switchesMix } from "./area-mix";
import { isPlacedIn } from "./placed";
import { cleanArrange } from "./arrange";
import { cleanAddedParts } from "./part-registry";
import { cleanForms } from "./part-forms";
import { cleanModel } from "./item-model";
import { cleanModelFinishes } from "./model-groups";
import { cleanSizes } from "./part-sizes";
import { cleanCustomStones } from "./stones";
import { SYMBOL_BY_CATEGORY } from "./symbols";

/** Called inside the write's own transaction, after the rows are written: what it adds commits or
 *  rolls back with them. */
export type AfterWrite = (tx: Database) => Promise<void>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertId(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !UUID.test(value)) {
    throw new Error(`${field} must be a uuid`);
  }
}

/** The fields a row cannot be built without. Everything else has a default or is nullable.
 *
 *  Every caller of these writes is reachable by a direct POST from anyone, with any body — the
 *  arguments are NOT guaranteed to be what the type signature claims. Deliberately hand-written and
 *  shallow: enough to keep malformed input out of SQL and out of a stack trace. */
export function assertProduct(value: unknown): asserts value is Product {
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
  if (p.quoteIncludes !== undefined && p.quoteIncludes !== null && typeof p.quoteIncludes !== "string") throw new Error("product.quoteIncludes must be text");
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

function ownedAppearance(appearance: Product["appearance"], organizationId: string, category: string) {
  const owned = mapAppearanceFiles(appearance, (url) => ownedFileUrl(url, organizationId));
  if (!owned || !("forms" in owned || "sizes" in owned || "stones" in owned || "arrange" in owned || "addedParts" in owned || "model" in owned)) return owned;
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
  // Its levels (`arrange`, lib/catalog/arrange.ts) by the row's style, as its sizes.
  const arrange = cleanArrange(kind, typeof owned.symbolStyle === "string" ? owned.symbolStyle : undefined, owned.arrange, stones ?? [], owned);
  if (arrange) next.arrange = arrange;
  else delete next.arrange;
  // Its added parts (`addedParts`, ./part-registry.ts cleanAddedParts) by its kind.
  const added = cleanAddedParts(kind, owned.addedParts);
  if (added) next.addedParts = added;
  else delete next.addedParts;
  // Its design made of parts (`model`, ./item-model.ts): only what reads, never one too heavy for a room.
  const model = cleanModel(owned.model);
  if (model) next.model = model;
  else delete next.model;
  // …and what its parts are finished in (./model-groups.ts): a part it does not have holds none.
  return cleanModelFinishes(next, category);
}

/** The keys of the files a product row names: its photo, each shade's, each picture in its look. */
function keysNamed(imageUrl: string | null | undefined, shadeUrls: readonly (string | null | undefined)[], appearance: MapAppearance | null | undefined): string[] {
  return [imageUrl, ...shadeUrls, ...appearanceFileUrls(appearance ?? undefined)].map(keyFromUrl).filter((k): k is string => !!k);
}

/** The photos and the look a product's row holds, read through `tx`: its shades' photos with them. */
async function filesHeld(tx: Database, organizationId: string, productId: string) {
  const [row] = await tx
    .select({ imageUrl: products.imageUrl, appearance: products.appearance })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.organizationId, organizationId)))
    .limit(1);
  const shades = row
    ? await tx
        .select({ id: productVariants.id, imageUrl: productVariants.imageUrl })
        .from(productVariants)
        .where(and(eq(productVariants.productId, productId), eq(productVariants.organizationId, organizationId)))
    : [];
  return { imageUrl: row?.imageUrl, appearance: row?.appearance, shades };
}

/** The files this save names for the FIRST time that the store no longer holds (EVE-198 follow-up). A copy
 *  built from a list read before another tab replaced the original's photo, and the old file was deleted,
 *  names a key that is gone; no lock can see that, so the store is asked (lib/files/release.ts, THE STALE
 *  LIST). Inside the write's transaction, after `holdFiles`, so the store's answer stands until the commit;
 *  BEFORE the row is held, since it may be asked over the network. A key the row already names is not asked
 *  again: re-saving a row costs no lookup. */
async function newlyNamedGone(tx: Database, organizationId: string, productId: string, row: ProductInsert, variantRows: VariantInsert[]): Promise<ReadonlySet<string>> {
  const named = keysNamed(row.imageUrl, variantRows.map((v) => v.imageUrl), row.appearance);
  if (named.length === 0) return new Set();
  const before = await filesHeld(tx, organizationId, productId);
  const had = new Set(keysNamed(before.imageUrl, before.shades.map((v) => v.imageUrl), before.appearance));
  return goneFiles(named.filter((key) => !had.has(key)));
}

/** Leave the files that are `gone` out of the row, and answer how many that was.
 *
 *  A gone photo, the product's or a shade's, falls back to the one the row holds NOW (a stale save of
 *  the original keeps the photo the other tab gave it), else none. NOW is read here, once the row is held:
 *  read before, a photo another save put there while the store was asked would be written over by the one
 *  it replaced. A gone picture in the look is taken out (the part keeps its colour, ./appearance-files.ts).
 *  The row is saved either way: a picture is not worth failing a save over (lib/files/owned.ts), and the
 *  answer says what was left out. */
async function leaveOutGoneFiles(tx: Database, organizationId: string, productId: string, row: ProductInsert, variantRows: VariantInsert[], gone: ReadonlySet<string>): Promise<{ dropped: number; kept: number }> {
  if (gone.size === 0) return { dropped: 0, kept: 0 };
  const now = await filesHeld(tx, organizationId, productId);
  const dropped = new Set<string>();
  const kept = new Set<string>();
  const dead = (url: string | null | undefined) => {
    const key = keyFromUrl(url);
    return !!key && gone.has(key) ? key : null;
  };
  /** A gone photo's place: the one the row holds now (counted as kept), else none (dropped). */
  const instead = (key: string, current: string | null | undefined) => {
    (current ? kept : dropped).add(key);
    return current ?? null;
  };
  const photo = dead(row.imageUrl);
  if (photo) row.imageUrl = instead(photo, now.imageUrl);
  for (const v of variantRows) {
    const shade = dead(v.imageUrl);
    if (shade) v.imageUrl = instead(shade, now.shades.find((s) => s.id === v.id)?.imageUrl);
  }
  if (row.appearance)
    row.appearance =
      mapAppearanceFiles(row.appearance, (url) => {
        const key = dead(url);
        if (!key) return url;
        dropped.add(key);
        return null;
      }) ?? null;
  for (const key of kept) dropped.delete(key);
  return { dropped: dropped.size, kept: kept.size };
}

/** What a save says when it left out files that were gone (leaveOutGoneFiles): the row is saved. A
 *  photo dropped is "not saved"; one replaced by the row's current photo says that photo stayed. */
export function photosLeftOutNote(name: string, { dropped, kept }: { dropped: number; kept: number }): string {
  const lines: string[] = [];
  if (dropped === 1) lines.push(`תמונה אחת של ״${name}״ לא נשמרה, כי כבר נמחקה (הוחלפה בינתיים בחלון אחר או בסטודיו).`);
  else if (dropped > 1) lines.push(`${dropped} תמונות של ״${name}״ לא נשמרו, כי כבר נמחקו (הוחלפו בינתיים בחלון אחר או בסטודיו).`);
  if (kept === 1) lines.push(`תמונה אחת של ״${name}״ כבר נמחקה (הוחלפה בינתיים בחלון אחר או בסטודיו), ולכן נשארה התמונה הנוכחית.`);
  else if (kept > 1) lines.push(`${kept} תמונות של ״${name}״ כבר נמחקו (הוחלפו בינתיים בחלון אחר או בסטודיו), ולכן נשארו התמונות הנוכחיות.`);
  return [...lines, "כל השאר נשמר."].join(" ");
}

/** The answer when `unchangedSince` no longer holds: someone saved the row after the caller read it. */
export const PRODUCT_CHANGED_REFUSAL = "המוצר השתנה מאז שנקרא (אולי נשמר בינתיים ב־Eve). קראו אותו שוב ונסו שוב.";

/** The answer to a save that would turn a row in use into a flower-area mix, or back. */
export const AREA_MIX_PLACED_REFUSAL = "הפריט כבר בשימוש בסקיצה או בפריט אחר, ולכן אי אפשר להפוך אותו למיקס לאזור פרחים או להפסיק להיות כזה. שכפלו אותו ושנו את העותק.";

class ProductChangedMeanwhile extends Error {}
class AreaMixPlaced extends Error {}

/** Create or update one product and its variants, atomically — `saveProduct`'s write (./actions.ts
 *  documents it). `{ error }` for a refusal the person can act on; a request no form could have sent
 *  throws. `unchangedSince` (the row's updatedAt as the caller read it) makes it an OPTIMISTIC write:
 *  if the row was saved since, nothing is written and the answer is PRODUCT_CHANGED_REFUSAL — an AI's
 *  read-modify-write must not silently undo a person's save in the drawer (PR #53 review).
 *  `keepStock` leaves an EXISTING row's stock count as the database holds it (EVE-192, saveProduct's
 *  `stockChanged`): crew counts the shelf on its own, and a drawer left open must not write its old
 *  count back. A new row is inserted with its count either way. A file the row names for the first
 *  time that the store no longer holds is left out and the row saved without it (leaveOutGoneFiles);
 *  `note` then says so, for the screen to show. */
export async function writeProduct(input: Product, afterWrite?: AfterWrite, opts: { unchangedSince?: string; keepStock?: boolean } = {}): Promise<{ ok: true; note?: string } | { error: string }> {
  assertProduct(input);
  // A STRUCTURED arrangement (./flower-structure.ts): its stems cleaned against its lines, and what they
  // say written over what was sent — each line's count, the stem total, the size (DECIDEs 6, 16). Here,
  // not in saveProduct, so the AI tools' writes derive them too.
  // …and any place setting it carries (EVE-132) — a saved set's recipe, a table design's setting —
  // cleaned the same way the studio cleans one it reads out of the catalog.
  // …and a setting piece's design (EVE-147): only the fields and values its kind knows.
  // …and a flower-area mix (EVE-211): priced per m², whatever was sent.
  const product = withAreaMix(withCleanPieceDesign(withCleanSetting(withUsualSize(withStructure(input)))));
  const { organizationId } = await catalogActor();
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
  // stored, and replacing one deletes the object it replaced once no other row names it. Without the
  // second, every re-upload would leave an orphan on a bill nobody is watching.
  row.imageUrl = ownedFileUrl(product.imageUrl, organizationId);
  // …and the pictures inside the look (a fabric photo, a texture) are files too, held in the jsonb
  // where no column says so: one this studio did not upload is dropped, the part keeps its colour
  // (./appearance-files.ts).
  row.appearance = ownedAppearance(product.appearance, organizationId, product.category) ?? null;

  // Read BEFORE the write: an upsert answers with the new row, so the old URL has to be fetched
  // while it is still the current one.
  const [existing] = await db()
    .select({ imageUrl: products.imageUrl, category: products.category, appearance: products.appearance })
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

  // Compared to the millisecond: a JS date carries no more, and the column's own default (now()) does.
  const since = opts.unchangedSince ? new Date(opts.unchangedSince) : null;
  if (since && Number.isNaN(since.getTime())) throw new Error("unchangedSince must be a date");
  let leftOut = { dropped: 0, kept: 0 };
  // The photo this save takes the place of: as read above, or as it is once the row is held.
  let replaced = existing?.imageUrl;
  try {
    await db().transaction(async (tx) => {
      // The row may name a file another row names too (a שכפול keeps its original's photos): a delete
      // of that file waits for this write and then sees it (lib/files/release.ts, EVE-198).
      await holdFiles(tx, organizationId);
      // …and one already deleted, by a copy built from a list read before the delete: left out. The store is
      // asked before the row is held (it may be a network call), and what stands in its place read after.
      const gone = await newlyNamedGone(tx, organizationId, product.id, row, variantRows);
      // A row in use never turns into an area mix, nor out of one, by the switch or by its category
      // (EVE-211): its placements would turn from pieces into m² on every quote and order. The drawer asks
      // first; this holds for whoever writes. Asked of the row as it is NOW, held until this commits, so two
      // saves at once cannot slip past each other. NO KEY: the id does not change, so a row being written
      // elsewhere that points at this one does not wait.
      if (existing) {
        const [stored] = await tx
          .select({ category: products.category, appearance: products.appearance, imageUrl: products.imageUrl })
          .from(products)
          .where(and(eq(products.id, product.id), eq(products.organizationId, organizationId)))
          .for("no key update");
        if (stored) replaced = stored.imageUrl;
        if (stored && switchesMix(stored, row)) {
          const shades = await tx
            .select({ id: productVariants.id })
            .from(productVariants)
            .where(and(eq(productVariants.productId, product.id), eq(productVariants.organizationId, organizationId)));
          if (await isPlacedIn(organizationId, [product.id, ...shades.map((v) => v.id)], tx)) throw new AreaMixPlaced();
        }
      }
      leftOut = await leaveOutGoneFiles(tx, organizationId, product.id, row, variantRows, gone);
      // The UPDATE's columns: the row, less its stock count when this save did not change it (EVE-192).
      const { stockQty: _stock, ...rowButStock } = row;
      void _stock;
      const updated = opts.keepStock ? rowButStock : row;
      const written = await tx
        .insert(products)
        .values(row)
        .onConflictDoUpdate({
          target: products.id,
          // Scoped: an UPDATE that omitted this would let a crafted id edit another studio's row.
          setWhere: since
            ? and(eq(products.organizationId, organizationId), sql`date_trunc('milliseconds', ${products.updatedAt}) = ${since.toISOString()}::timestamptz`)
            : eq(products.organizationId, organizationId),
          set: { ...updated, updatedAt: new Date() },
        })
        .returning({ id: products.id });
      // An id that is ANOTHER organisation's row: the scoped upsert updated nothing — and the shades
      // below used to be written under that id anyway, attached to a row this studio does not own, with
      // a success reported (QA PR-13). Refused before a shade is touched; the transaction rolls back.
      // With `unchangedSince`, the row being saved meanwhile also updates nothing.
      if (written.length === 0) {
        if (since && existing) throw new ProductChangedMeanwhile();
        throw new Error("product id belongs to another organisation");
      }

      await tx
        .delete(productVariants)
        .where(
          and(
            eq(productVariants.productId, product.id),
            eq(productVariants.organizationId, organizationId),
          ),
        );
      if (variantRows.length) await tx.insert(productVariants).values(variantRows);
      if (afterWrite) await afterWrite(tx);
    });
  } catch (error) {
    if (error instanceof ProductChangedMeanwhile) return { error: PRODUCT_CHANGED_REFUSAL };
    if (error instanceof AreaMixPlaced) return { error: AREA_MIX_PLACED_REFUSAL };
    throw error;
  }

  // Outside the transaction on purpose: deleting an object in a bucket cannot be rolled back, so
  // doing it inside would risk destroying a file for a save that then failed (and the delete waits
  // for the files lock this transaction held). Kept while any row still names it: a copy's photo is
  // the original's file (lib/files/release.ts, EVE-198).
  await removeReplacedFile(replaced, row.imageUrl, organizationId);

  revalidateCatalog();
  return leftOut.dropped || leftOut.kept ? { ok: true, note: photosLeftOutNote(product.name, leftOut) } : { ok: true };
}

/** Bulk create — `importProducts`'s write (F-4.4). One transaction: a half-imported file is worse
 *  than a rejected one, because the designer cannot tell which half landed. */
export async function writeNewProducts(list: Product[], afterWrite?: AfterWrite): Promise<void> {
  if (!Array.isArray(list)) throw new Error("list must be an array");
  list.forEach(assertProduct);
  if (list.length === 0) return;
  const { organizationId, organizationKind } = await catalogActor();
  // One file's worth, as the import screen holds it: past it the one insert meets Postgres's limit on values.
  if (list.length > IMPORT_MAX_ROWS) throw new Error(`an import takes at most ${IMPORT_MAX_ROWS} rows`);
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
  // A setting piece's design kept to what its kind knows (EVE-147) — the same cleaning a save gets.
  const clean = list.map((p) => withAreaMix(withCleanPieceDesign(p)));
  await db().transaction(async (tx) => {
    await holdFiles(tx, organizationId); // its rows may name files that exist (lib/files/release.ts)
    await tx.insert(products).values(clean.map((p) => ({ ...toProductRow(p, organizationId), imageUrl: ownedFileUrl(p.imageUrl, organizationId), appearance: ownedAppearance(p.appearance, organizationId, p.category) ?? null })));
    const variantRows = clean.flatMap((p) => toVariantRows(p, organizationId)).map((v) => ({ ...v, imageUrl: ownedFileUrl(v.imageUrl, organizationId) }));
    if (variantRows.length) await tx.insert(productVariants).values(variantRows);
    if (afterWrite) await afterWrite(tx);
  });

  revalidateCatalog();
}

/** Set ONE photo — a product's, or one of its shades' — and nothing else (EVE-117 step 5, attach_photo).
 *
 *  Not a whole-row `writeProduct`: a photo arrives after a download and a redraw that take seconds,
 *  and a row read before them and written back whole would undo whatever the designer saved in the
 *  meantime — or the shade photo a second call set (security review, finding 2). So the row is
 *  locked, its current photo read, the one column written and `afterWrite` run, in one transaction;
 *  the photo it replaced is deleted after the commit, unless another row still names it (a shade's too — the whole-row write never did).
 *
 *  `url` must be one of this business's own files (`ownedFileUrl`, and what is stored is what that
 *  hands back): a URL the column would drop is a refusal here, not a success with no photo (finding 9). `null` = the row is gone or archived. */
export async function writePhoto(
  target: { productId: string; shadeId?: string },
  url: string,
  afterWrite?: (tx: Database, row: { productName: string; shadeName?: string }) => Promise<void>,
): Promise<{ productName: string; shadeName?: string } | null> {
  assertId(target.productId, "productId");
  if (target.shadeId !== undefined) assertId(target.shadeId, "shadeId");
  const { organizationId } = await catalogActor();
  // What is STORED is what ownedFileUrl hands back: an absolute local URL comes back relative.
  const stored = ownedFileUrl(url, organizationId);
  if (!stored) throw new Error("the photo is not one of this business's files");

  let previous: string | null = null;
  const written = await db().transaction(async (tx) => {
    const [product] = await tx
      .select({ name: products.name, imageUrl: products.imageUrl, archived: products.archived })
      .from(products)
      .where(and(eq(products.id, target.productId), eq(products.organizationId, organizationId)))
      .limit(1)
      .for("update");
    if (!product || product.archived) return null;
    let shadeName: string | undefined;
    if (target.shadeId) {
      const where = and(eq(productVariants.id, target.shadeId), eq(productVariants.productId, target.productId), eq(productVariants.organizationId, organizationId));
      const [shade] = await tx.select({ name: productVariants.name, imageUrl: productVariants.imageUrl, archived: productVariants.archived }).from(productVariants).where(where).limit(1).for("update");
      if (!shade || shade.archived) return null;
      previous = shade.imageUrl;
      shadeName = shade.name;
      await tx.update(productVariants).set({ imageUrl: stored }).where(where);
      await tx.update(products).set({ updatedAt: new Date() }).where(and(eq(products.id, target.productId), eq(products.organizationId, organizationId)));
    } else {
      previous = product.imageUrl;
      await tx.update(products).set({ imageUrl: stored, updatedAt: new Date() }).where(and(eq(products.id, target.productId), eq(products.organizationId, organizationId)));
    }
    const row = { productName: product.name, ...(shadeName !== undefined ? { shadeName } : {}) };
    if (afterWrite) await afterWrite(tx, row);
    return row;
  });
  if (!written) return null;
  // Kept while another row still names it: a copy's shade, or the original's (lib/files/release.ts).
  await removeReplacedFile(previous, stored, organizationId);
  revalidateCatalog();
  return written;
}
