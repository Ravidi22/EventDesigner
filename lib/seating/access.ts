// Who is asking about an event's guest list, and what they may do to it (EVE-213, spec §4.1, §6).
//
// ⚠ A PLAIN module, never "use server". Every action in ./actions.ts starts here. It THROWS for anybody
// with no business at the event (the message is the same whether the event exists or not), and answers
// with the side the caller stands on otherwise.
//
//   studio  the event is its own. Crew: counts only, never a name, no write (DECIDE 2).
//   client  the event was shared with them (event_clients). A viewer reads.
//   venue   an ACTIVE link whose designer's event this is, from a booking of its own. Reads.
import { and, eq } from "drizzle-orm";
import { closureOf, notClosed } from "@/lib/account/closure";
import { currentSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { currentActor } from "@/lib/db/org";
import { eventClients, eventLinks, events } from "@/lib/db/schema";
import { isUuid } from "./ids";
import type { SeatingSide } from "./types";

/** Every role at the linked hall reads the names, its crew too (spec §4.1): the people who seat the guests
 *  at the door are the hall's crew. `false` here closes it to them, as the studio's own crew is (DECIDE 2). */
const HALL_CREW_READS_NAMES: boolean = true;

export const DENIED = "אין לך גישה לאירוע הזה";

export interface SeatingActor {
  side: SeatingSide;
  eventId: string;
  /** The EVENT's business, whoever is asking: every row is read and written under it. */
  organizationId: string;
  /** Null in a script. */
  userId: string | null;
  /** May read names. */
  names: boolean;
  /** May write, a lock aside. */
  write: boolean;
  /** The studio's owner or designer: lock, unlock, the event's count. */
  manage: boolean;
}

export async function seatingActor(eventId: unknown): Promise<SeatingActor> {
  if (!isUuid(eventId)) throw new Error("eventId must be a uuid");
  const session = await currentSession();
  if (session?.kind === "client") {
    const [row] = await db()
      .select({ organizationId: events.organizationId, role: eventClients.role })
      .from(eventClients)
      .innerJoin(events, eq(events.id, eventClients.eventId))
      .where(and(eq(eventClients.userId, session.userId), eq(eventClients.eventId, eventId), eq(events.archived, false), notClosed(events.organizationId)))
      .limit(1);
    if (!row) throw new Error(DENIED);
    return { side: "client", eventId, organizationId: row.organizationId, userId: session.userId, names: true, write: row.role === "editor", manage: false };
  }
  const actor = await currentActor();
  if (actor.organizationKind === "venue") {
    const [link] = await db()
      .select({ studioOrgId: eventLinks.studioOrgId })
      .from(eventLinks)
      .innerJoin(events, eq(events.id, eventLinks.venueEventId))
      .where(and(eq(eventLinks.studioEventId, eventId), eq(eventLinks.venueOrgId, actor.organizationId), eq(events.organizationId, actor.organizationId), eq(eventLinks.state, "active")))
      .limit(1);
    if (!link?.studioOrgId || (await closureOf(link.studioOrgId))) throw new Error(DENIED);
    return { side: "venue", eventId, organizationId: link.studioOrgId, userId: actor.userId, names: HALL_CREW_READS_NAMES || actor.role !== "crew", write: false, manage: false };
  }
  if (actor.organizationKind !== "studio") throw new Error(DENIED);
  const [row] = await db()
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, actor.organizationId)))
    .limit(1);
  if (!row) throw new Error(DENIED);
  const maker = actor.role !== "crew";
  return { side: "studio", eventId, organizationId: actor.organizationId, userId: actor.userId, names: maker, write: maker, manage: maker };
}

/** …who may read guests' names. */
export async function namesActor(eventId: unknown): Promise<SeatingActor> {
  const actor = await seatingActor(eventId);
  if (!actor.names) throw new Error("אין לך הרשאה לראות את רשימת האורחים");
  return actor;
}

/** …who may write. The lock is checked inside the write's own transaction (./write.ts). */
export async function writingActor(eventId: unknown): Promise<SeatingActor> {
  const actor = await seatingActor(eventId);
  if (!actor.write) throw new Error("אין לך הרשאה לשנות את ההושבה");
  return actor;
}

export async function managingActor(eventId: unknown): Promise<SeatingActor> {
  const actor = await seatingActor(eventId);
  if (!actor.manage) throw new Error("אין לך הרשאה לשנות את זה");
  return actor;
}
