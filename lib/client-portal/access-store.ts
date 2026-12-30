// What an event's client may do, as it is kept (event_client_access) and as the filter reads it.
//
// ⚠ A PLAIN module, never "use server": every function takes an organisation id and trusts it. The callers
// prove access first: the studio's in lib/client-portal/access-actions.ts, the client's in ./actions.ts.
import { and, eq } from "drizzle-orm";
import { appNameOf } from "@/lib/ai-connections/audit";
import { auditText } from "@/lib/audit/render";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { actingAiConnection } from "@/lib/auth/acting-person";
import { db } from "@/lib/db";
import { eventClientAccess, events, studioSettings } from "@/lib/db/schema";
import type { Product } from "@/lib/catalog/types";
import { type ClientAccess, type ClientPrices, isOpenFor, NO_ACCESS } from "./access";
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

const PRICES_WORD: Record<ClientPrices, string> = { off: "בלי מחירים", quote: "הצעת המחיר", items: "הצעת המחיר ומחירי הפריטים" };

/** Written as an AI connection (lib/mcp/tools-client.ts), it leaves one audit row in the same transaction:
 *  what a client may see of money is a decision somebody took. */
export async function writeAccess(organizationId: string, eventId: string, access: ClientAccess, userId: string | null, before: ClientAccess): Promise<void> {
  const set = { ...access, updatedBy: userId, updatedAt: new Date() };
  await db().transaction(async (tx) => {
    await tx
      .insert(eventClientAccess)
      .values({ eventId, organizationId, ...set })
      .onConflictDoUpdate({ target: eventClientAccess.eventId, set, setWhere: eq(eventClientAccess.organizationId, organizationId) });
    const ai = actingAiConnection();
    if (!ai) return;
    const [event] = await tx.select({ label: events.clientName }).from(events).where(and(eq(events.id, eventId), eq(events.organizationId, organizationId))).limit(1);
    const app = await appNameOf(tx, ai.clientId);
    const prices = access.prices === before.prices ? "" : `, ומה שהם רואים ממחירים: ${PRICES_WORD[before.prices]} ← ${PRICES_WORD[access.prices]}`;
    await recordAudit(tx, {
      organizationId,
      actorUserId: userId,
      action: "ai.client_access_changed",
      target: { kind: "event", id: eventId },
      summary: `דרך ${app}: עודכן מה הלקוחות יכולים לשנות בסקיצה של ״${auditText(event?.label ?? "")}״${prices}`,
      people: userId ? await peopleOf(tx, [userId]) : {},
      details: { clientId: ai.clientId, app, eventId, before, after: access },
    });
  });
}

export const rulesFor = (products: readonly Product[], access: ClientAccess): ItemRules => ({ products, open: (p) => isOpenFor(p, access) });
