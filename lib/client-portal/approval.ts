// A client's approval of the quote they were sent (EVE-74): the reads and the one write of quote_approvals.
//
// ⚠ A PLAIN module, never "use server": it takes ids and trusts them. ./actions.ts proves first that the
// event is shared with the person approving and that its studio shows them the quote.
//
// The approval is `events.confirmed_at`, exactly as when the studio presses "הלקוח אישר": procurement, the
// runway and the automatic messages read that stamp and nothing here. The row beside it says who, when and to
// which quote.
import { and, desc, eq, sql } from "drizzle-orm";
import { auditText } from "@/lib/audit/render";
import { peopleOf, recordAudit, type Database } from "@/lib/audit/write";
import { db } from "@/lib/db";
import { events, issuedQuotes, quoteApprovals, studioSettings, users } from "@/lib/db/schema";
import { normalizeLayout } from "@/lib/quotes/layout";
import { DEFAULT_SETTINGS } from "@/lib/settings/types";
import { quoteAnswer, type QuoteAnswer, type QuoteApproval } from "./quote-answer";
import type { ClientRole } from "./types";

/** The newest approval of the event's quote. Whether it still stands is `approvalStands`. */
export async function lastApproval(organizationId: string, eventId: string, database: Database = db()): Promise<QuoteApproval | null> {
  const [row] = await database
    .select({ issuedAt: quoteApprovals.issuedAt, at: quoteApprovals.createdAt, total: quoteApprovals.total, name: users.name, email: users.email })
    .from(quoteApprovals)
    .leftJoin(users, eq(users.id, quoteApprovals.approvedBy))
    .where(and(eq(quoteApprovals.eventId, eventId), eq(quoteApprovals.organizationId, organizationId)))
    .orderBy(desc(quoteApprovals.createdAt))
    .limit(1);
  return row ? { issuedAt: row.issuedAt.getTime(), at: row.at.getTime(), total: Number(row.total), by: row.name || row.email || null } : null;
}

/** Where the issued quote stands, for the page that shows it. */
export async function answerOf(event: { id: string; organizationId: string }, issuedAt: number, role: ClientRole, database: Database = db()): Promise<QuoteAnswer> {
  const [[row], approval] = [
    await database
      .select({ date: events.eventDate, confirmedAt: events.confirmedAt, lostAt: events.lostAt, validDays: studioSettings.quoteValidityDays })
      .from(events)
      .leftJoin(studioSettings, eq(studioSettings.organizationId, events.organizationId))
      .where(and(eq(events.id, event.id), eq(events.organizationId, event.organizationId)))
      .limit(1),
    await lastApproval(event.organizationId, event.id, database),
  ];
  if (!row) return { state: "closed" };
  return quoteAnswer({
    now: new Date(),
    issuedAt,
    validDays: row.validDays ?? DEFAULT_SETTINGS.quoteValidityDays,
    eventDate: row.date,
    confirmedAt: row.confirmedAt?.getTime() ?? null,
    lost: !!row.lostAt,
    approval,
    role,
  });
}

/** Approve the quote issued at `issuedAt`. `fresh` is false when it was approved already (the partner's phone,
 *  a second press): nothing is written then. "moved": another quote was sent since the page was read. */
export async function writeApproval(
  event: { id: string; organizationId: string; clientName: string },
  person: { userId: string; role: ClientRole },
  issuedAt: number,
): Promise<{ answer: QuoteAnswer; fresh: boolean } | "moved"> {
  const { organizationId } = event;
  return db().transaction(async (tx) => {
    // The event first: two phones, or the studio's own "הלקוח אישר", wait here for each other. Then the
    // quote, so that none is issued between the look and the yes.
    await tx.select({ id: events.id }).from(events).where(and(eq(events.id, event.id), eq(events.organizationId, organizationId))).for("no key update");
    const [quote] = await tx.select().from(issuedQuotes).where(and(eq(issuedQuotes.eventId, event.id), eq(issuedQuotes.organizationId, organizationId))).for("update").limit(1);
    if (!quote || quote.issuedAt.getTime() !== issuedAt) return "moved";
    const before = await answerOf(event, issuedAt, person.role, tx);
    if (before.state !== "open") return { answer: before, fresh: false };

    // The clock and not now(), which is when this transaction began: a yes the studio recorded while it
    // waited would read as the later one.
    const [approved] = await tx
      .insert(quoteApprovals)
      .values({
        organizationId,
        eventId: event.id,
        approvedBy: person.userId,
        issuedAt: quote.issuedAt,
        documentVersion: quote.documentVersion,
        total: quote.total,
        layout: quote.layout ? normalizeLayout(quote.layout) : null,
        createdAt: sql`date_trunc('milliseconds', clock_timestamp())`,
      })
      .returning({ at: quoteApprovals.createdAt });
    await tx
      .update(events)
      .set({
        confirmedAt: sql`coalesce(${events.confirmedAt}, ${approved.at.toISOString()}::timestamptz)`,
        // It was read, so it was sent, whatever became of the stamp.
        quoteSentAt: sql`coalesce(${events.quoteSentAt}, ${quote.issuedAt.toISOString()}::timestamptz)`,
      })
      .where(and(eq(events.id, event.id), eq(events.organizationId, organizationId)));
    await recordAudit(tx, {
      organizationId,
      actorUserId: person.userId,
      action: "quote.approved",
      target: { kind: "event", id: event.id },
      summary: `הצעת מחיר אושרה באזור הלקוח · ${auditText(event.clientName)} · גרסה ${quote.documentVersion}`,
      people: await peopleOf(tx, [person.userId]),
    });
    return { answer: await answerOf(event, issuedAt, person.role, tx), fresh: true };
  });
}
