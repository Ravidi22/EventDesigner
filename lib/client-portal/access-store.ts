// What an event's client may do, as it is kept (event_client_access) and as the filter reads it.
//
// ⚠ A PLAIN module, never "use server": every function takes an organisation id and trusts it. The callers
// prove access first: the studio's in lib/client-portal/access-actions.ts, the client's in ./actions.ts.
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { eventClientAccess, studioSettings } from "@/lib/db/schema";
import type { Product } from "@/lib/catalog/types";
import { type ClientAccess, isOpenFor, NO_ACCESS } from "./access";
import type { ItemRules } from "./filter";

export async function readAccess(organizationId: string, eventId: string): Promise<ClientAccess> {
  const [row] = await db()
    .select({
      openCategories: eventClientAccess.openCategories,
      openItems: eventClientAccess.openItems,
      closedItems: eventClientAccess.closedItems,
      prices: eventClientAccess.prices,
      start: eventClientAccess.start,
    })
    .from(eventClientAccess)
    .where(and(eq(eventClientAccess.eventId, eventId), eq(eventClientAccess.organizationId, organizationId)))
    .limit(1);
  return row ?? NO_ACCESS;
}

/** The studio's default for a new event's client, or null when it never kept one. */
export async function readAccessDefault(organizationId: string): Promise<ClientAccess | null> {
  const [row] = await db().select({ d: studioSettings.clientAccessDefault }).from(studioSettings).where(eq(studioSettings.organizationId, organizationId)).limit(1);
  return row?.d ?? null;
}

type Writer = Pick<ReturnType<typeof db>, "insert" | "select">;

/** The first time an event is shared it takes the studio's default. One already set is left as it is. */
export async function seedAccess(tx: Writer, organizationId: string, eventId: string, userId: string | null): Promise<void> {
  const [row] = await tx.select({ d: studioSettings.clientAccessDefault }).from(studioSettings).where(eq(studioSettings.organizationId, organizationId)).limit(1);
  if (row?.d) await tx.insert(eventClientAccess).values({ eventId, organizationId, ...row.d, updatedBy: userId }).onConflictDoNothing();
}

export async function writeAccess(organizationId: string, eventId: string, access: ClientAccess, userId: string | null): Promise<void> {
  const set = { ...access, updatedBy: userId, updatedAt: new Date() };
  await db()
    .insert(eventClientAccess)
    .values({ eventId, organizationId, ...set })
    .onConflictDoUpdate({ target: eventClientAccess.eventId, set, setWhere: eq(eventClientAccess.organizationId, organizationId) });
}

export const rulesFor = (products: readonly Product[], access: ClientAccess): ItemRules => ({ products, open: (p) => isOpenFor(p, access) });
