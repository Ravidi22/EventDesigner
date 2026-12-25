// Trusting reads over the billing documents — PLAIN module, never "use server".
//
// These take an organisation id and trust it, so they may only be called from server code that
// has already decided whose data it is reading (lib/production/actions.ts for the runway). A
// "use server" export with an organisation id parameter would be a public POST endpoint that
// reads any studio's books — the same line lib/scene/reads.ts draws, for the same reason.
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { billingDocuments, events, issuedQuotes } from "@/lib/db/schema";
import { toDocument } from "./db-mapping";
import type { CollectEvent } from "./collect";
import type { BillingDocument } from "./types";

/** Every live event of a business with a quote or a document, with its documents — what לגבייה
 *  (fetchCollections, which has already proved the caller is the business's owner or designer) and
 *  the late-payments sweep (lib/notifications/late-payments.ts, a script) both read rows from. */
export async function collectEventsOf(organizationId: string): Promise<CollectEvent[]> {
  const [eventRows, quoteRows, docRows] = await Promise.all([
    db()
      .select({ id: events.id, clientName: events.clientName, phone: events.phone, eventDate: events.eventDate, confirmedAt: events.confirmedAt })
      .from(events)
      .where(and(eq(events.organizationId, organizationId), eq(events.archived, false), sql`${events.lostAt} is null`)),
    db().select({ eventId: issuedQuotes.eventId, total: issuedQuotes.total }).from(issuedQuotes).where(eq(issuedQuotes.organizationId, organizationId)),
    db().select().from(billingDocuments).where(eq(billingDocuments.organizationId, organizationId)).orderBy(asc(billingDocuments.issuedAt)),
  ]);
  const quoteOf = new Map(quoteRows.map((q) => [q.eventId, Number(q.total) || 0]));
  const docsOf = new Map<string, BillingDocument[]>();
  for (const r of docRows) docsOf.set(r.eventId, [...(docsOf.get(r.eventId) ?? []), toDocument(r)]);
  return eventRows
    .filter((e) => quoteOf.has(e.id) || docsOf.has(e.id))
    .map((e) => ({
      id: e.id,
      clientName: e.clientName,
      phone: e.phone || undefined,
      date: e.eventDate ?? "",
      confirmed: e.confirmedAt !== null,
      quoteTotal: quoteOf.get(e.id),
      documents: docsOf.get(e.id) ?? [],
    }));
}

/** The documents of several events at once, by event. */
export async function documentsForEvents(organizationId: string, eventIds: string[]): Promise<Map<string, BillingDocument[]>> {
  const out = new Map<string, BillingDocument[]>();
  if (eventIds.length === 0) return out;
  const rows = await db()
    .select()
    .from(billingDocuments)
    .where(and(eq(billingDocuments.organizationId, organizationId), inArray(billingDocuments.eventId, eventIds)))
    .orderBy(asc(billingDocuments.issuedAt));
  for (const r of rows) {
    const list = out.get(r.eventId) ?? [];
    list.push(toDocument(r));
    out.set(r.eventId, list);
  }
  return out;
}
