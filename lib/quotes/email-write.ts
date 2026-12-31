// Sending an issued quote to the client by email (EVE-64).
//
// A PLAIN MODULE, never "use server": it trusts the actor it is handed. The one caller is the route
// app/api/quotes/email, which has checked the session and the role.
//
// THE PDF COMES FROM THE BROWSER, like the shared one (ADR-9: no server renders a page), so what is
// attached is what the sender's screen made. It is held in memory for the one request and never stored.
//
// IT IS RECORDED ON THE ISSUED QUOTE, as `emailed` beside the layout in `issued_quotes.layout`: no
// column of its own, and it goes with the quote when the event is deleted or the business erased.
// `normalizeLayout` drops it, so no screen and no client reads it from a layout; `mailingsOf` does.
// Issuing again replaces the layout, and the record with it: the list says who got THIS quote. The
// audit log keeps that a quote was mailed, never to which address (lib/audit: a person is never named).
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { currentSession } from "@/lib/auth/session";
import { auditText } from "@/lib/audit/render";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/db/org";
import { eventClients, events, issuedQuotes, organizations, studioSettings, users } from "@/lib/db/schema";
import { emailEnabled } from "@/lib/email/config";
import { takeMailQuota } from "@/lib/email/quota";
import { sendEmail } from "@/lib/email/send";
import { quoteEmail } from "@/lib/email/templates";
import { isPdf, MAIL_NOTE_MAX, MAIL_PDF_MAX, mailAddress, mailingsOf, withMailing, type QuoteMailing, type QuoteMailOptions } from "./email";
import { quoteTitle } from "./layout";

/** Mail with text and a file the business chose, to an address it typed, from our domain: capped a day
 *  (lib/email/quota.ts says why). Far over what a studio sends. */
export const QUOTE_MAILS_PER_DAY = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type QuoteMailResult = { emailed: QuoteMailing[] } | { error: string };

/** What the window opens with. The caller has checked that the event is the organisation's. */
export async function quoteMailOptions(organizationId: string, eventId: string): Promise<QuoteMailOptions> {
  const [[event], shared, me] = await Promise.all([
    db().select({ clients: events.clients }).from(events).where(and(eq(events.id, eventId), eq(events.organizationId, organizationId))).limit(1),
    db().select({ email: users.email }).from(eventClients).innerJoin(users, eq(users.id, eventClients.userId)).where(eq(eventClients.eventId, eventId)),
    currentSession().catch(() => null),
  ]);
  const known = [...(event?.clients ?? []).map((c) => c.email), ...shared.map((s) => s.email)];
  return { enabled: emailEnabled(), addresses: [...new Set(known.map(mailAddress).filter((a): a is string => !!a))], replyTo: me?.email ?? "" };
}

export interface QuoteMailInput {
  eventId: unknown;
  to: unknown;
  note: unknown;
  /** The issue the PDF was made from (IssuedQuote.issuedAt). */
  issuedAt: unknown;
  /** Minted once per press-until-it-lands, so a retry is not a second email. */
  attempt: unknown;
  fileName: unknown;
  pdf: Uint8Array;
}

export async function emailQuote(actor: Actor, input: QuoteMailInput): Promise<QuoteMailResult> {
  const { organizationId } = actor;
  const { eventId, issuedAt, attempt, pdf } = input;
  if (typeof eventId !== "string" || !UUID.test(eventId)) throw new Error("eventId must be a uuid");
  if (typeof issuedAt !== "number" || !Number.isFinite(issuedAt)) throw new Error("issuedAt must be a time");
  if (typeof attempt !== "string" || !UUID.test(attempt)) throw new Error("attempt must be a uuid");
  if (!isPdf(pdf)) throw new Error("the file must be a pdf");
  if (pdf.byteLength > MAIL_PDF_MAX) return { error: "הקובץ גדול מדי למייל. אפשר להוריד אותו ולשלוח בדרך אחרת." };
  const to = mailAddress(input.to);
  if (!to) return { error: "כתובת אימייל לא תקינה" };
  const note = typeof input.note === "string" ? input.note.trim().slice(0, MAIL_NOTE_MAX) : "";

  const [row] = await db()
    .select({ clientName: events.clientName, eventType: events.eventType, issuedAt: issuedQuotes.issuedAt, version: issuedQuotes.documentVersion, layout: issuedQuotes.layout, business: studioSettings.businessName, organization: organizations.name })
    .from(events)
    .innerJoin(organizations, eq(organizations.id, events.organizationId))
    .leftJoin(studioSettings, eq(studioSettings.organizationId, events.organizationId))
    .leftJoin(issuedQuotes, and(eq(issuedQuotes.eventId, events.id), eq(issuedQuotes.organizationId, organizationId)))
    .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)))
    .limit(1);
  if (!row) throw new Error("event not found");
  // Only a quote that was issued, and the very one the PDF shows: issued again elsewhere, its price may differ.
  if (!row.issuedAt || row.issuedAt.getTime() !== issuedAt) return { error: "ההצעה עודכנה ממקום אחר. רעננו את הדף ושלחו שוב." };
  if (!emailEnabled()) return { error: "שליחת מיילים לא מוגדרת בשרת" };
  if (!(await takeMailQuota("quote", organizationId, QUOTE_MAILS_PER_DAY))) return { error: "נשלחו היום יותר מדי הצעות במייל. אפשר לשתף את ה-PDF, או לנסות שוב מחר." };

  const studioName = row.business?.trim() || row.organization.trim();
  const me = await currentSession().catch(() => null);
  const fileName = typeof input.fileName === "string" && /^[\p{L}\p{N} -]{1,150}\.pdf$/u.test(input.fileName) ? input.fileName : "הצעת מחיר.pdf";
  // The same press with the same content is the same email to the provider (24 hours).
  const once = createHash("sha256").update(JSON.stringify([organizationId, eventId, attempt, to, note])).update(pdf).digest("hex");
  const sent = await sendEmail({
    to,
    ...quoteEmail({ studioName, title: quoteTitle(row.eventType), clientName: row.clientName, note }),
    fromName: studioName || "Eve",
    replyTo: me?.email,
    attachments: [{ filename: fileName, content: pdf }],
    idempotencyKey: `quote-${once}`,
  });
  if (!sent.ok) {
    console.error("[quote email]", sent.error);
    return { error: "לא התקבל אישור שהמייל נשלח. אפשר לנסות שוב מכאן, או לשתף את ה-PDF." };
  }

  // It is out. Whatever happens now is not a failed send, and must not invite a second one.
  const mailing = { to, at: Date.now() };
  try {
    await db().transaction(async (tx) => {
      const own = and(eq(issuedQuotes.eventId, eventId), eq(issuedQuotes.organizationId, organizationId));
      const [now] = await tx.select({ issuedAt: issuedQuotes.issuedAt, layout: issuedQuotes.layout }).from(issuedQuotes).where(own).for("update").limit(1);
      // Issued again while the mail was on its way: the new quote was not mailed to anybody.
      if (now?.layout && now.issuedAt.getTime() === issuedAt) {
        await tx.update(issuedQuotes).set({ layout: sql`jsonb_set(${issuedQuotes.layout}, '{emailed}', ${JSON.stringify(withMailing(mailingsOf(now.layout), mailing))}::jsonb)` }).where(own);
      }
      await recordAudit(tx, {
        organizationId,
        actorUserId: actor.userId,
        action: "quote.emailed",
        target: { kind: "event", id: eventId },
        summary: `הצעת מחיר נשלחה במייל · ${auditText(row.clientName)} · גרסה ${row.version}`,
        people: await peopleOf(tx, [actor.userId]),
      });
    });
  } catch (e) {
    console.error("[quote email] sent but not recorded", e);
  }
  return { emailed: withMailing(mailingsOf(row.layout), mailing) };
}
