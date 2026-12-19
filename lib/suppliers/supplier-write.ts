// Writing a supplier row: the body of `saveSupplier` (./actions.ts), here so a second caller can make
// the same write AND add its own rows in the same transaction (the AI tools' audit row —
// lib/mcp/tools-catalog.ts), as lib/catalog/product-write.ts does for products.
//
// ⚠ SERVER ONLY, and NOT a "use server" module: `afterWrite` must not be something a browser can hand
// in. It takes no organisation id — currentOrg() decides — so a caller cannot point it elsewhere.
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentOrg } from "@/lib/db/org";
import { suppliers } from "@/lib/db/schema";
import type { AfterWrite } from "@/lib/catalog/product-write";
import { toSupplier, toSupplierRow } from "./db-mapping";
import type { Supplier } from "./types";

/** Insert or update one supplier of the caller's business; `afterWrite` runs in the same transaction. */
export async function writeSupplier(supplier: Supplier, afterWrite?: AfterWrite): Promise<void> {
  const organizationId = await currentOrg();
  const row = toSupplierRow(supplier, organizationId);
  await db().transaction(async (tx) => {
    await tx
      .insert(suppliers)
      .values(row)
      .onConflictDoUpdate({
        target: suppliers.id,
        // Scoped: without this, a crafted id would edit another studio's supplier.
        setWhere: eq(suppliers.organizationId, organizationId),
        set: { ...row, updatedAt: new Date() },
      });
    if (afterWrite) await afterWrite(tx);
  });
}

/** ONE supplier of the caller's business, archived or not, or null. */
export async function readSupplier(id: string): Promise<Supplier | null> {
  const organizationId = await currentOrg();
  const [row] = await db()
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.id, id), eq(suppliers.organizationId, organizationId)))
    .limit(1);
  return row ? toSupplier(row) : null;
}
