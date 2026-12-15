// What the AI tools read of the catalog (EVE-117, PR #52 review) — the acting person's business only,
// scoped in SQL, and a READ: never fetchProducts, which loads every row and variant of the business and,
// the first time a studio's catalog is read, ADOPTS its old table designs (a write, adoptTableDesigns).
// That one-time adoption stays the app's: the catalog screen runs it, an AI "read" never does.
//
// ⚠ SERVER ONLY. The business is currentActor()'s — inside runAsAiConnection, the token's person.
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { products, productVariants } from "@/lib/db/schema";
import { currentActor } from "@/lib/db/org";
import { toProducts } from "@/lib/catalog/db-mapping";
import { markBuiltIns } from "@/lib/catalog/standard/built-ins";
import type { Product } from "@/lib/catalog/types";

/** The business's live (not archived) products, in one category when one is named, with their variants. */
export async function readLiveProducts(filter: { category?: string; id?: string } = {}): Promise<Product[]> {
  const { organizationId, organizationKind } = await currentActor();
  const database = db();
  const rows = await database
    .select()
    .from(products)
    .where(
      and(
        eq(products.organizationId, organizationId),
        eq(products.archived, false),
        filter.category ? eq(products.category, filter.category) : undefined,
        filter.id ? eq(products.id, filter.id) : undefined,
      ),
    );
  if (rows.length === 0) return [];
  const variantRows = await database
    .select()
    .from(productVariants)
    .where(and(eq(productVariants.organizationId, organizationId), inArray(productVariants.productId, rows.map((r) => r.id))));
  const list = toProducts(rows, variantRows);
  return organizationKind === "supplier" ? list : markBuiltIns(list, organizationId);
}
