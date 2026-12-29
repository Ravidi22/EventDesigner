// Reading an event's guest list. ⚠ A PLAIN module, never "use server": it takes an event and its business
// and trusts them. ./access.ts proved who is asking. Never imported from a client component, nor from
// anything that has no use for a name (`check:guest-boundary`).
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Database } from "@/lib/audit/write";
import { catalogOf, designerDocument } from "@/lib/client-portal/reads";
import { designDocuments, eventHosting, eventLinks, eventSeating, events, guestGroups, guests } from "@/lib/db/schema";
import { benchLookupIn } from "./benches";
import type { Guest, GuestGroup } from "./types";
import { seatingUnits, unitIndex, type SeatingUnit } from "./units";
import type { SeatedCounts, SeatingList, SeatingStamp, SeatingView } from "./view";

/** The event an actor stands in. */
export interface EventRef {
  organizationId: string;
  eventId: string;
}

const toGroup = (r: typeof guestGroups.$inferSelect): GuestGroup => ({ id: r.id, name: r.name, side: r.side, position: r.position });
const toGuest = (r: typeof guests.$inferSelect): Guest => ({ id: r.id, groupId: r.groupId, name: r.name, count: r.count, seatAt: r.seatAt, meal: r.meal, note: r.note, position: r.position });

/** Categories in the couple's order, and the parties in list order: by category, those with none last. */
export async function readList(e: EventRef, database: Database = db()): Promise<SeatingList> {
  const [header] = await database.select().from(eventSeating).where(and(eq(eventSeating.eventId, e.eventId), eq(eventSeating.organizationId, e.organizationId))).limit(1);
  const groupRows = await database.select().from(guestGroups).where(and(eq(guestGroups.eventId, e.eventId), eq(guestGroups.organizationId, e.organizationId))).orderBy(asc(guestGroups.position), asc(guestGroups.createdAt), asc(guestGroups.id));
  const guestRows = await database.select().from(guests).where(and(eq(guests.eventId, e.eventId), eq(guests.organizationId, e.organizationId))).orderBy(asc(guests.position), asc(guests.createdAt), asc(guests.id));
  const rank = new Map(groupRows.map((g, i) => [g.id, i]));
  const at = (g: { groupId: string | null }) => (g.groupId ? (rank.get(g.groupId) ?? groupRows.length) : groupRows.length);
  return {
    revision: header?.revision ?? 0,
    sideLabels: header?.sideLabels ?? [],
    lockedAt: header?.lockedAt?.toISOString() ?? null,
    groups: groupRows.map(toGroup),
    guests: guestRows.map(toGuest).sort((a, b) => at(a) - at(b)),
  };
}

export async function readEventFacts(e: EventRef): Promise<SeatingView["event"]> {
  const [row] = await db()
    .select({ title: events.clientName, date: events.eventDate, eventType: events.eventType, guests: events.guests })
    .from(events)
    .where(and(eq(events.id, e.eventId), eq(events.organizationId, e.organizationId)))
    .limit(1);
  const [link] = await db()
    .select({ closed: eventHosting.finalClosedAt })
    .from(eventLinks)
    .leftJoin(eventHosting, eq(eventHosting.eventId, eventLinks.venueEventId))
    .where(and(eq(eventLinks.studioEventId, e.eventId), eq(eventLinks.state, "active")))
    .limit(1);
  return { title: row?.title ?? "", date: row?.date ?? "", ...(row?.eventType ? { eventType: row.eventType } : {}), guests: row?.guests ?? 0, linked: !!link, finalClosed: !!link?.closed };
}

export async function readStamp(e: EventRef): Promise<SeatingStamp> {
  const [[header], [doc]] = await Promise.all([
    db().select({ revision: eventSeating.revision }).from(eventSeating).where(and(eq(eventSeating.eventId, e.eventId), eq(eventSeating.organizationId, e.organizationId))).limit(1),
    // The version `designerDocument` reads, so the two never disagree about what the drawing is.
    db().select({ at: designDocuments.updatedAt }).from(designDocuments).where(and(eq(designDocuments.eventId, e.eventId), eq(designDocuments.organizationId, e.organizationId))).orderBy(desc(designDocuments.version)).limit(1),
  ]);
  return { revision: header?.revision ?? 0, drawingAt: doc?.at?.toISOString() ?? null };
}

/** People by seat reference: no name, no category, no party. */
export async function readCounts(e: EventRef): Promise<SeatedCounts> {
  const mine = and(eq(guests.eventId, e.eventId), eq(guests.organizationId, e.organizationId));
  const [[header], rows] = await Promise.all([
    db().select({ revision: eventSeating.revision, lockedAt: eventSeating.lockedAt }).from(eventSeating).where(and(eq(eventSeating.eventId, e.eventId), eq(eventSeating.organizationId, e.organizationId))).limit(1),
    db().select({ ref: guests.seatAt, people: sql<number>`sum(${guests.count})::int`, parties: sql<number>`count(*)::int` }).from(guests).where(mine).groupBy(guests.seatAt),
  ]);
  const byRef: Record<string, number> = {};
  for (const r of rows) if (r.ref) byRef[r.ref] = r.people;
  const index = Object.keys(byRef).length ? unitIndex(await readUnits(e)) : null;
  return {
    revision: header?.revision ?? 0,
    lockedAt: header?.lockedAt?.toISOString() ?? null,
    people: rows.reduce((n, r) => n + r.people, 0),
    parties: rows.reduce((n, r) => n + r.parties, 0),
    seated: rows.reduce((n, r) => (r.ref && index?.has(r.ref) ? n + r.people : n), 0),
    byRef,
  };
}

/** THE RULE (spec §2.4): an event has a guest list when it has a party. */
export async function hasGuestList(e: EventRef): Promise<boolean> {
  const [row] = await db().select({ id: guests.id }).from(guests).where(and(eq(guests.eventId, e.eventId), eq(guests.organizationId, e.organizationId))).limit(1);
  return !!row;
}

/** Where people can sit in the designer's CURRENT drawing. The catalog is read only for a drawing with
 *  a numbered banquette: nothing else needs it. */
export async function readUnits(e: EventRef): Promise<SeatingUnit[]> {
  const { content } = await designerDocument(e.organizationId, e.eventId);
  const benches = content.placements.some((p) => p.bench) ? benchLookupIn(await catalogOf(e.organizationId)) : () => null;
  return seatingUnits(content, benches);
}
