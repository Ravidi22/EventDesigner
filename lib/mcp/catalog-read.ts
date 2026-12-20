// What the AI tools read of the catalog (EVE-117, PR #52 review) — the acting person's business only,
// scoped in SQL, and a READ: never fetchProducts, which loads every row and variant of the business and,
// the first time a studio's catalog is read, ADOPTS its old table designs (a write, adoptTableDesigns).
// That one-time adoption stays the app's: the catalog screen runs it, an AI "read" never does.
//
// ⚠ SERVER ONLY. The business is currentActor()'s — inside runAsAiConnection, the token's person.
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { products, productVariants } from "@/lib/db/schema";
import { currentActor } from "@/lib/db/org";
import { toProducts } from "@/lib/catalog/db-mapping";
import { markBuiltIns } from "@/lib/catalog/standard/built-ins";
import type { Product } from "@/lib/catalog/types";

/** The business's live (not archived) products, in one category when one is named, with their variants. */
export function readLiveProducts(filter: { category?: string } = {}): Promise<Product[]> {
  return readProducts({ ...filter, archived: false });
}

/** The live products' names and categories only: what list_categories shows as a category's
 *  examples (PR #91 review: it read every row and variant for three names a category). Oldest first. */
export async function readLiveNames(): Promise<{ name: string; category: string }[]> {
  const { organizationId } = await currentActor();
  return db()
    .select({ name: products.name, category: products.category })
    .from(products)
    .where(and(eq(products.organizationId, organizationId), eq(products.archived, false)))
    .orderBy(asc(products.createdAt), asc(products.id));
}

/** ONE of the business's products, archived or not (update_product refuses an archived one by name),
 *  or null — a single-row read instead of the whole catalog (PR #53 review). */
export async function readProduct(id: string): Promise<Product | null> {
  return (await readProducts({ id }))[0] ?? null;
}

async function readProducts(filter: { category?: string; id?: string; archived?: false }): Promise<Product[]> {
  const { organizationId, organizationKind } = await currentActor();
  const database = db();
  const rows = await database
    .select()
    .from(products)
    .where(
      and(
        eq(products.organizationId, organizationId),
        filter.archived === false ? eq(products.archived, false) : undefined,
        filter.category ? eq(products.category, filter.category) : undefined,
        filter.id ? eq(products.id, filter.id) : undefined,
      ),
    )
    // A fixed order, so search_catalog's offset pages the same list on every call (PR #91 review).
    // Without it Postgres returns heap order, and an UPDATE between two pages (the AI's own
    // update_product) moves a row, so a page could skip one and repeat another. Oldest first, by
    // what no edit changes; not the name, since a rename between pages would move the row too.
    .orderBy(asc(products.createdAt), asc(products.id));
  if (rows.length === 0) return [];
  const variantRows = await database
    .select()
    .from(productVariants)
    .where(and(eq(productVariants.organizationId, organizationId), inArray(productVariants.productId, rows.map((r) => r.id))));
  const list = toProducts(rows, variantRows);
  return organizationKind === "supplier" ? list : markBuiltIns(list, organizationId);
}

/** Every product of the business, ARCHIVED INCLUDED — what a drawing's placements resolve against (a
 *  placed row archived since is still on the plan, and still packed). */
export function readAllProducts(): Promise<Product[]> {
  return readProducts({});
}
