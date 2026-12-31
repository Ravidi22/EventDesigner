// Who an event's automatic messages go to, and who answers (EVE-233). A PLAIN module, never "use server": it
// takes an organisation id and trusts it.
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { eventClients, events, users } from "@/lib/db/schema";
import type { MessagePerson } from "./rules";

/** Per event: the clients it is shared with, and the address its quote was mailed to. */
export async function peopleOfEvents(organizationId: string, eventIds: readonly string[]): Promise<Map<string, { people: MessagePerson[]; quoteEmail: string | null }>> {
  const out = new Map(eventIds.map((id) => [id, { people: [] as MessagePerson[], quoteEmail: null as string | null }]));
  if (eventIds.length === 0) return out;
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
