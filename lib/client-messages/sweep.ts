// The daily round of automatic client messages (EVE-233). A PLAIN module, never "use server": it reads every
// studio and mails its clients. app/api/cron/client-messages runs it, behind the timer's secret.
//
// Who is mailed is decided by rules.ts alone. What this file owes is that nobody is mailed twice (the row in
// client_message_log is written first, and is unique), that one failed address stops no other, and that a
// send that failed is tried again the next day (its row is taken back) while its message is still timely.
import { and, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { notClosed } from "@/lib/account/closure";
import { db } from "@/lib/db";
import { clientMessageLog, clientMessageStops, events, issuedQuotes, organizations, studioSettings } from "@/lib/db/schema";
import { emailConfig } from "@/lib/email/config";
import { takeMailQuota } from "@/lib/email/quota";
import { sendEmail, type OutgoingEmail, type SendResult } from "@/lib/email/send";
import { clientMessageEmail } from "@/lib/email/templates/client-message";
import { sampleIds } from "@/lib/onboarding/sample-id";
import { lastMailing, mailedColumn, peopleOfEvents, replyAddress } from "./reads";
import { CLIENT_MESSAGES, cleanRules, israelDay, messagesDue, recipients } from "./rules";

/** The most one studio's clients get in a day. Far above a real day; it bounds a mistake. */
export const DAILY_MAX = 100;

export interface MessageReport {
  studios: number;
  sent: number;
  /** Not sent, tried again tomorrow. */
  failed: number;
}

type Send = (message: OutgoingEmail) => Promise<SendResult>;

export async function sendClientMessages(input: { now: Date; send?: Send; appUrl?: string }): Promise<MessageReport> {
  const send = input.send ?? sendEmail;
  const today = israelDay(input.now);
  const report: MessageReport = { studios: 0, sent: 0, failed: 0 };
  const appUrl = input.appUrl ?? emailConfig()?.appUrl;
  // No mail, no work: a row must not say that something is on its way.
  if (!appUrl) return report;

  const studios = await db()
    .select({ id: organizations.id, orgName: organizations.name, name: studioSettings.businessName, email: studioSettings.email, stored: studioSettings.clientMessages })
    .from(studioSettings)
    .innerJoin(organizations, eq(organizations.id, studioSettings.organizationId))
    .where(and(eq(organizations.kind, "studio"), isNotNull(studioSettings.clientMessages), notClosed(organizations.id)));

  for (const studio of studios) {
    const rules = cleanRules(studio.stored);
    if (!CLIENT_MESSAGES.some((m) => rules[m.kind].on)) continue;
    report.studios++;
    try {
      await studioRound({ studio, rules, today, send, appUrl, report });
    } catch (e) {
      report.failed++;
      console.error("[client messages] studio", studio.id, e);
    }
  }
  return report;
}

async function studioRound(ctx: {
  studio: { id: string; orgName: string; name: string; email: string };
  rules: ReturnType<typeof cleanRules>;
  today: string;
  send: Send;
  appUrl: string;
  report: MessageReport;
}): Promise<void> {
  const { studio, rules, today, send, appUrl, report } = ctx;
  const rows = await db()
    .select({
      id: events.id,
      date: events.eventDate,
      guests: events.guests,
      mailed: mailedColumn,
      confirmedAt: events.confirmedAt,
      stop: clientMessageStops.eventId,
    })
    .from(events)
    .leftJoin(clientMessageStops, eq(clientMessageStops.eventId, events.id))
    .leftJoin(issuedQuotes, eq(issuedQuotes.eventId, events.id))
    .where(and(eq(events.organizationId, studio.id), eq(events.archived, false), isNull(events.lostAt), or(isNotNull(issuedQuotes.eventId), isNotNull(events.confirmedAt))));

  const sample = sampleIds(studio.id).eventId;
  const due = rows
    .filter((e) => e.id !== sample)
    .map((e) => {
      const quoteSentOn = lastMailing(e.mailed)?.on ?? null;
      return { e, quoteSentOn, messages: messagesDue({ date: e.date, quoteSentOn, confirmed: !!e.confirmedAt, lost: false, archived: false, stopped: !!e.stop }, rules, today) };
    })
    .filter((d) => d.messages.length > 0);
  if (due.length === 0) return;

  const [people, replyTo] = await Promise.all([peopleOfEvents(studio.id, due.map((d) => d.e.id)), replyAddress(studio.id, studio.email)]);
  // The message says "answer this mail": without an address that reaches the studio it is not sent.
  if (!replyTo) return;
  const studioName = studio.name.trim() || studio.orgName;

  for (const { e, quoteSentOn, messages } of due) {
    const about = people.get(e.id) ?? { people: [], saved: [], quoteEmail: null };
    for (const m of messages) {
      for (const person of recipients(m.kind, about)) {
        const email = person.email.trim().toLowerCase();
        const [claimed] = await db()
          .insert(clientMessageLog)
          .values({ organizationId: studio.id, eventId: e.id, kind: m.kind, subjectKey: m.key, email })
          .onConflictDoNothing()
          .returning({ id: clientMessageLog.id });
        if (!claimed) continue;
        const release = () => db().delete(clientMessageLog).where(eq(clientMessageLog.id, claimed.id));
        if (!(await takeMailQuota("client-messages", studio.id, DAILY_MAX))) {
          await release();
          report.failed++;
          console.error("[client messages] the day's limit is spent", studio.id);
          return;
        }
        const message = clientMessageEmail({
          kind: m.kind,
          studioName,
          eventDate: e.date,
          quoteSentOn,
          guests: e.guests,
          url: person.canOpen ? `${appUrl}/client/events/${e.id}` : null,
        });
        const result = await send({ to: email, ...message, fromName: studioName, replyTo });
        if (result.ok) {
          await db().update(clientMessageLog).set({ sentAt: new Date() }).where(eq(clientMessageLog.id, claimed.id));
          report.sent++;
        } else {
          await release();
          report.failed++;
          // The provider's words may hold the address: the event's id is enough to find it.
          console.error("[client messages] not sent", m.kind, e.id);
        }
      }
    }
  }
}

/** Kinds sent for these events, newest last: what the drawer lists. */
export async function sentMessages(organizationId: string, eventIds: readonly string[]) {
  if (eventIds.length === 0) return [];
  return db()
    .select({ eventId: clientMessageLog.eventId, kind: clientMessageLog.kind, key: clientMessageLog.subjectKey, email: clientMessageLog.email, sentAt: clientMessageLog.sentAt })
    .from(clientMessageLog)
    .where(and(eq(clientMessageLog.organizationId, organizationId), inArray(clientMessageLog.eventId, [...eventIds]), isNotNull(clientMessageLog.sentAt)))
    .orderBy(clientMessageLog.sentAt);
}
