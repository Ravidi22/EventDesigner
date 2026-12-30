// Who is asking about an event's comments (EVE-212, DECIDE 9): its studio's owner and designers, and
// every client it is shared with, a viewer too. Never the crew, a linked venue or a supplier.
//
// ⚠ A PLAIN module, never "use server". Every action in ./actions.ts starts here. It THROWS for anybody
// else, with one message whether the event exists or not.
import { and, eq, sql } from "drizzle-orm";
import { notClosed } from "@/lib/account/closure";
import { currentSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { currentActor } from "@/lib/db/org";
import { eventClients, events, organizations, venues } from "@/lib/db/schema";
import type { CommentSide } from "./types";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DENIED = "אין לך גישה לתגובות של האירוע הזה";

export interface CommentActor {
  side: CommentSide;
  eventId: string;
  /** The EVENT's studio, whoever is asking. */
  organizationId: string;
  studioName: string;
  /** The event as the studio knows it. */
  clientName: string;
  /** …and as its client does: by its venue. "" before one is chosen. */
  venueName: string;
  /** Null in a script. */
  userId: string | null;
  /** Theirs, to print. */
  name: string;
}

export async function commentActor(eventId: unknown): Promise<CommentActor> {
  if (typeof eventId !== "string" || !UUID_RE.test(eventId)) throw new Error("eventId must be a uuid");
  const session = await currentSession();
  const fields = { organizationId: events.organizationId, clientName: events.clientName, studioName: organizations.name, venueName: sql<string>`coalesce(${venues.name}, '')` };
  if (session?.kind === "client") {
    const [row] = await db()
      .select(fields)
      .from(eventClients)
      .innerJoin(events, eq(events.id, eventClients.eventId))
      .innerJoin(organizations, eq(organizations.id, events.organizationId))
      .leftJoin(venues, eq(venues.id, events.venueId))
      .where(and(eq(eventClients.userId, session.userId), eq(eventClients.eventId, eventId), eq(events.archived, false), notClosed(events.organizationId)))
      .limit(1);
    if (!row) throw new Error(DENIED);
    return { side: "client", eventId, ...row, userId: session.userId, name: session.name || session.email };
  }
  const actor = await currentActor();
  if (actor.organizationKind !== "studio" || actor.role === "crew") throw new Error(DENIED);
  const [row] = await db()
    .select(fields)
    .from(events)
    .innerJoin(organizations, eq(organizations.id, events.organizationId))
    .leftJoin(venues, eq(venues.id, events.venueId))
    .where(and(eq(events.id, eventId), eq(events.organizationId, actor.organizationId)))
    .limit(1);
  if (!row) throw new Error(DENIED);
  return { side: "studio", eventId, ...row, userId: actor.userId, name: session?.name ?? "" };
}
