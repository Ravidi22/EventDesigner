// Who an event's automatic messages go to, and who answers (EVE-233). A PLAIN module, never "use server": it
// takes an organisation id and trusts it.
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { eventClients, events, issuedQuotes, users } from "@/lib/db/schema";
import { mailAddress, mailingsOf } from "@/lib/quotes/email";
import { israelDay, type EventAddresses } from "./rules";

/** The mailings kept beside an issued quote's layout (EVE-64), without the layout. Beside a left join. */
export const mailedColumn = sql<unknown>`${issuedQuotes.layout} -> 'emailed'`;

/** Where and on which day the quote was last mailed. Issued again, it was mailed to nobody yet. */
export function lastMailing(emailed: unknown): { to: string; on: string } | null {
  const last = mailingsOf({ emailed }).at(-1);
  return last ? { to: last.to, on: israelDay(new Date(last.at)) } : null;
}

/** Per event: every address it knows. */
export async function peopleOfEvents(organizationId: string, eventIds: readonly string[]): Promise<Map<string, EventAddresses>> {
  const out = new Map(eventIds.map((id) => [id, { people: [], saved: [], quoteEmail: null } as EventAddresses]));
  if (eventIds.length === 0) return out;
  const own = await db()
    .select({ id: events.id, clients: events.clients, mailed: mailedColumn })
    .from(events)
    .leftJoin(issuedQuotes, eq(issuedQuotes.eventId, events.id))
    .where(and(eq(events.organizationId, organizationId), inArray(events.id, [...eventIds])));
  for (const e of own) {
    const about = out.get(e.id)!;
    about.saved = (e.clients ?? []).map((c) => mailAddress(c.email)).filter((a): a is string => !!a);
    about.quoteEmail = lastMailing(e.mailed)?.to ?? null;
  }
  const rows = await db()
    .select({ eventId: eventClients.eventId, email: users.email, name: users.name, state: users.state, role: eventClients.role })
    .from(eventClients)
    .innerJoin(events, eq(events.id, eventClients.eventId))
    .innerJoin(users, eq(users.id, eventClients.userId))
    .where(and(eq(events.organizationId, organizationId), inArray(eventClients.eventId, [...eventIds]), isNull(users.disabledAt)))
    .orderBy(asc(eventClients.sharedAt));
  for (const r of rows) out.get(r.eventId)?.people.push({ email: r.email, name: r.name, canOpen: r.state === "active", editor: r.role === "editor" });
  return out;
}

/** Where a client's answer goes: the studio's own address (פרטי העסק), else its owner's. */
export async function replyAddress(organizationId: string, studioEmail: string): Promise<string | null> {
  if (/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(studioEmail.trim())) return studioEmail.trim();
  const [owner] = await db()
    .select({ email: users.email })
    .from(users)
    .where(and(eq(users.organizationId, organizationId), eq(users.kind, "studio"), eq(users.role, "owner"), eq(users.state, "active"), isNull(users.disabledAt)))
    .orderBy(asc(users.createdAt))
    .limit(1);
  return owner?.email ?? null;
}
