"use server";
// The studio's side of the automatic client messages (EVE-233): the owner's switches, and one event's stop.
// The sending is ./sweep.ts, which no browser can call.
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentActor, type Actor } from "@/lib/db/org";
import { clientMessageStops, events, issuedQuotes, organizations, studioSettings } from "@/lib/db/schema";
import { cronJobsOn } from "@/lib/cron/door";
import { emailEnabled } from "@/lib/email/config";
import { clientMessageEmail } from "@/lib/email/templates/client-message";
import { sampleIds } from "@/lib/onboarding/sample-id";
import { lastMailing, mailedColumn, peopleOfEvents, replyAddress } from "./reads";
import { MESSAGE_KINDS, addDays, changeRule, cleanRules, isMessageKind, israelDay, plannedMessages, recipients, type ClientMessageKind, type ClientMessageRules } from "./rules";
import { sentMessages } from "./sweep";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ClientMessagesView {
  rules: ClientMessageRules;
  /** This deployment mails, and its daily job is on. Off: switches can be set, and nothing goes out. */
  sending: boolean;
  /** Where a client's answer arrives. */
  replyTo: string | null;
  /** Each message as a client would get it, with sample details. */
  samples: Record<ClientMessageKind, { subject: string; html: string }>;
}

/** Owners and designers of a studio. A hall and a supplier have no such messages. */
async function studioActor(): Promise<Actor> {
  const actor = await currentActor();
  if (actor.organizationKind !== "studio") throw new Error("only a studio has client messages");
  if (actor.role === "crew") throw new Error("not allowed: crew does not see client messages");
  return actor;
}

const running = () => emailEnabled() && cronJobsOn(process.env.CRON_JOBS).includes("client-messages");

export async function fetchClientMessages(): Promise<ClientMessagesView> {
  const { organizationId } = await studioActor();
  const [row] = await db()
    .select({ stored: studioSettings.clientMessages, name: studioSettings.businessName, email: studioSettings.email, orgName: organizations.name })
    .from(organizations)
    .leftJoin(studioSettings, eq(studioSettings.organizationId, organizations.id))
    .where(eq(organizations.id, organizationId))
    .limit(1);
  const rules = cleanRules(row?.stored);
  const today = israelDay(new Date());
  const sample = (kind: ClientMessageKind) => {
    const { subject, html } = clientMessageEmail({
      kind,
      studioName: row?.name?.trim() || row?.orgName || "",
      eventDate: addDays(today, kind === "quote" ? 90 : rules[kind].days),
      quoteSentOn: addDays(today, -rules.quote.days),
      guests: 320,
      url: "https://…",
    });
    return { subject, html };
  };
  return {
    rules,
    sending: running(),
    replyTo: await replyAddress(organizationId, row?.email ?? ""),
    samples: Object.fromEntries(MESSAGE_KINDS.map((k) => [k, sample(k)])) as ClientMessagesView["samples"],
  };
}

/** One message on, off, or on another day. The OWNER's alone: it writes to clients in the business's name. */
export async function setClientMessage(kind: ClientMessageKind, change: { on?: boolean; days?: number }): Promise<ClientMessageRules> {
  if (!isMessageKind(kind)) throw new Error("unknown message");
  const { organizationId, role } = await studioActor();
  if (role !== "owner") throw new Error("not allowed: only the owner turns client messages on or off");
  const sent = change && typeof change === "object" ? change : {};
  return db().transaction(async (tx) => {
    await tx.insert(studioSettings).values({ organizationId }).onConflictDoNothing();
    // Locked: two switches pressed at once are two reads of one record.
    const [row] = await tx.select({ stored: studioSettings.clientMessages }).from(studioSettings).where(eq(studioSettings.organizationId, organizationId)).for("update");
    const next = changeRule(cleanRules(row?.stored), kind, { on: sent.on, days: sent.days }, israelDay(new Date()));
    await tx.update(studioSettings).set({ clientMessages: next, updatedAt: new Date() }).where(eq(studioSettings.organizationId, organizationId));
    return next;
  });
}

export interface EventMessages {
  stopped: boolean;
  /** What will still go, by day. Listed for a stopped event too (`stopped` says that it will not). */
  next: { kind: ClientMessageKind; on: string }[];
  sent: { kind: ClientMessageKind; on: string; email: string }[];
  /** Who the next one goes to. Empty: no address is known, so nothing can be sent. */
  to: string[];
}

/** One event's messages, or null where there is nothing to say: none is on and none was ever sent. */
export async function fetchEventMessages(eventId: string): Promise<EventMessages | null> {
  const { organizationId } = await studioActor();
  const event = await ownEvent(eventId, organizationId);
  if (!event || event.id === sampleIds(organizationId).eventId) return null;
  const [log, about] = await Promise.all([sentMessages(organizationId, [event.id]), peopleOfEvents(organizationId, [event.id])]);
  const quoteSentOn = lastMailing(event.mailed)?.on ?? null;
  const rules = cleanRules(event.stored);
  const planned = plannedMessages({ date: event.date, quoteSentOn, confirmed: !!event.confirmedAt, lost: !!event.lostAt, archived: event.archived, stopped: false }, rules, israelDay(new Date()));
  const next = planned.filter((m) => !log.some((l) => l.kind === m.kind && l.key === m.key)).map((m) => ({ kind: m.kind, on: m.sendOn }));
  const sent = log.map((l) => ({ kind: l.kind, on: israelDay(l.sentAt!), email: l.email }));
  if (!event.stop && next.length === 0 && sent.length === 0) return null;
  const who = about.get(event.id)!;
  return { stopped: !!event.stop, next, sent, to: next.length ? recipients(next[0].kind, who).map((p) => p.email) : [] };
}

/** Stop one event's messages, or let them go again. */
export async function setEventMessagesStopped(eventId: string, stopped: boolean): Promise<EventMessages | null> {
  if (typeof stopped !== "boolean") throw new Error("stopped must be a boolean");
  const { organizationId } = await studioActor();
  const event = await ownEvent(eventId, organizationId);
  if (!event) throw new Error("no such event");
  if (stopped) await db().insert(clientMessageStops).values({ eventId: event.id, organizationId }).onConflictDoNothing();
  else await db().delete(clientMessageStops).where(and(eq(clientMessageStops.eventId, event.id), eq(clientMessageStops.organizationId, organizationId)));
  return fetchEventMessages(event.id);
}

async function ownEvent(eventId: string, organizationId: string) {
  if (typeof eventId !== "string" || !UUID_RE.test(eventId)) throw new Error("eventId must be a uuid");
  const [row] = await db()
    .select({ id: events.id, date: events.eventDate, mailed: mailedColumn, confirmedAt: events.confirmedAt, lostAt: events.lostAt, archived: events.archived, stored: studioSettings.clientMessages, stop: clientMessageStops.eventId })
    .from(events)
    .leftJoin(studioSettings, eq(studioSettings.organizationId, events.organizationId))
    .leftJoin(issuedQuotes, eq(issuedQuotes.eventId, events.id))
    .leftJoin(clientMessageStops, eq(clientMessageStops.eventId, events.id))
    .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)))
    .limit(1);
  return row ?? null;
}
