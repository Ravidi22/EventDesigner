// The event's own writes, PLAIN — never "use server" (CLAUDE.md, backend seam). ./actions.ts wraps
// them for the app; the AI's tools (lib/mcp/tools-event-write.ts) call them with `afterWrite`, so
// their audit row is written in the same transaction as the event (as lib/catalog/product-write.ts).
// Every function takes the organisation it was handed and TRUSTS it: callers pass currentOrg() /
// currentActor(), never an id from a request.
import { closureOf } from "@/lib/account/closure";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, eventZones, venues, zones } from "@/lib/db/schema";
import type { EventSummary } from "./types";
import { toEvent, toEventRow, toEventZoneRows } from "./db-mapping";
import { cleanSetupDay, type SetupDay } from "./setup-day";
import { cleanShades } from "@/lib/catalog/shades";

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
export type AfterEventWrite = (tx: Tx) => Promise<void>;

/** A venue that exists, and zones that are actually ON that venue.
 *
 *  ⚠ CHANGED 2026-10-30: any business's venue, not only this studio's own. Everybody sees the same
 *  venue (lib/venues/access.ts resolveVenueRole), so a designer books the hall its owner drew rather
 *  than a copy of it — the cross-studio booking roadmap §6 left open. What still matters is the
 *  second half: a plan assembled out of rooms from two different sites is one the geometry layer
 *  has no way to draw and no way to report. */
export async function assertPlacement(
  organizationId: string,
  venueId: string | undefined,
  zoneIds: string[],
  eventId: string,
): Promise<string | null> {
  if (!venueId) {
    if (zoneIds.length) throw new Error("zones were given without a venue");
    return null;
  }
  const database = db();
  const [venue] = await database.select({ id: venues.id, owner: venues.organizationId }).from(venues).where(eq(venues.id, venueId)).limit(1);
  if (!venue) throw new Error("venue not found");
  // A closed business's venue keeps the events already standing in it and takes no new one
  // (EVE-22, DECIDE-14) — otherwise it might never stop being used and never be erased.
  if (venue.owner !== organizationId && (await closureOf(venue.owner))) {
    const [already] = await database
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId), eq(events.venueId, venueId)))
      .limit(1);
    // A correction the designer can make — another venue — so it is ANSWERED, not thrown: a thrown
    // message is redacted in production (CLAUDE.md; PR #5 review).
    if (!already) return "המתחם שייך לעסק שנסגר - אי אפשר להוסיף אליו אירועים חדשים";
  }

  if (!zoneIds.length) return null;
  const unique = [...new Set(zoneIds)];
  const found = await database
    .select({ id: zones.id })
    .from(zones)
    .where(
      and(inArray(zones.id, unique), eq(zones.venueId, venueId)),
    );
  if (found.length !== unique.length) throw new Error("zone not found on this venue");
  return null;
}

/** The stored event, whole — for the writes in ./actions.ts and the AI's (lib/mcp), which must never write back a copy that
 *  had fields taken out of it for the member asking (patchEvent spreads it under a patch). Not an
 *  action: this module is PLAIN, never "use server". */
export async function readEvent(organizationId: string, id: string): Promise<EventSummary | null> {
  const database = db();

  // Both reads key off the id we were handed rather than off each other's results, so they go out
  // together. The zone read is scoped by the event's own id and the row below is scoped by the
  // organisation — an event belonging to another studio is simply not found, and its zones are
  // discarded unread.
  const [[row], zoneRows] = await Promise.all([
    database
      .select()
      .from(events)
      .where(and(eq(events.id, id), eq(events.organizationId, organizationId)))
      .limit(1),
    database.select().from(eventZones).where(eq(eventZones.eventId, id)),
  ]);
  if (!row) return null;
  return toEvent(
    row,
    zoneRows.sort((a, b) => a.position - b.position).map((z) => z.zoneId),
  );
}

/** What `keepDesignerOwned` leaves out of an update: the event's status and stamps, the meeting's
 *  step, the palette and the billing address. Each has its own writer in Eve, and a caller that
 *  read the row before an await must not write back what it read (PR #93 review). */
const DESIGNER_OWNED = ["step", "quoteSentAt", "confirmedAt", "lostAt", "archived", "billingAddress", "shades"] as const;
/** The client's yes or no. */
const ANSWER = ["confirmedAt", "lostAt"] as const;

/** The event row and its zone list, in one transaction — the upsert saveEvent has always done. The
 *  caller has already checked the placement (assertPlacement). `afterWrite` runs inside it.
 *
 *  `keepDesignerOwned`: an UPDATE leaves DESIGNER_OWNED as they are in the row, whatever `event`
 *  holds. The AI's update_event uses it: it reads the event, then awaits the venue lookups, so a
 *  whole-row write would put back a confirmation, a loss, an archive or a sent quote made in Eve in
 *  between. A new row (the insert) is written whole either way.
 *
 *  `keepAnswer`: an update leaves the client's answer (confirmed / lost) as it is in the row. The client
 *  writes it too, from their own area (lib/client-portal/approval.ts), so a patch of another field must
 *  not put back the answer it read a moment before.
 *
 *  An id that is another business's writes nothing and THROWS "event not found" before its zone
 *  rows are touched (they are keyed by event id alone), rolling everything back (PR #93 review). */
export async function writeEvent(organizationId: string, event: EventSummary, afterWrite?: AfterEventWrite, opts: { keepDesignerOwned?: boolean; keepAnswer?: boolean } = {}): Promise<void> {
  const zoneIds = event.zoneIds ?? [];
  const row = toEventRow(event, organizationId);
  await db().transaction(async (tx) => {
    const written = await tx
      .insert(events)
      .values(row)
      .onConflictDoUpdate({
        target: events.id,
        setWhere: eq(events.organizationId, organizationId),
        // createdAt is deliberately absent: re-saving an event must not move the day it was opened.
        set: without(opts.keepDesignerOwned ? DESIGNER_OWNED : opts.keepAnswer ? ANSWER : [], {
          clientName: row.clientName,
          phone: row.phone,
          contactName: row.contactName,
          contact2Name: row.contact2Name,
          contact2Phone: row.contact2Phone,
          // The people lists, only when the save carries them: a save from a form that knows nothing
          // of them (the venue's booking form) must not null a designer event's lists. Same for the
          // address the details form now edits — the order writes it too (lib/billing), and a save
          // that does not name it leaves the order's.
          ...(event.clients !== undefined ? { clients: row.clients, contacts: row.contacts } : {}),
          ...(event.billingAddress !== undefined ? { billingAddress: row.billingAddress } : {}),
          eventDate: row.eventDate,
          startTime: row.startTime,
          // The load-in day is a details field like the event date, and it has to be listed here or
          // a patch that sets it would be accepted, revalidated, and silently dropped — a column
          // missing from this list is invisible on the way in and only shows up as "the truck day I
          // typed did not stick".
          setupDate: row.setupDate,
          // Same rule as setupDate: a details field missing from this list is silently dropped.
          shades: row.shades,
          // Same rule again: the quote's title reads it, so a dropped patch is a wrong quote.
          eventType: row.eventType,
          venueId: row.venueId,
          zonesLabel: row.zonesLabel,
          guests: row.guests,
          step: row.step,
          quoteSentAt: row.quoteSentAt,
          // ⚠ THE CLIENT'S ANSWER GOES THROUGH HERE TOO, and it is the one pair on this list that a
          // form should never send. confirmEvent/markEventLost/reopenEvent below own these columns:
          // they are idempotent, they resolve the two against each other, and they are single
          // statements that two devices in one meeting cannot race. This path is a whole-row
          // overwrite, so a screen holding an event it loaded BEFORE a confirmation would un-confirm
          // it on the next unrelated save. They stay writable because clearing a stamp has to be
          // expressible — `{ confirmedAt: undefined }` is how an event returns to open, and
          // db:verify asserts exactly that round trip — but every caller in the app patches the one
          // field it changed (lib/events/use-events.ts), which is what keeps the hazard theoretical.
          confirmedAt: row.confirmedAt,
          lostAt: row.lostAt,
          archived: row.archived,
        }),
      })
      .returning({ id: events.id });
    if (written.length === 0) throw new Error("event not found");
    await tx.delete(eventZones).where(eq(eventZones.eventId, event.id));
    if (zoneIds.length) await tx.insert(eventZones).values(toEventZoneRows(event.id, zoneIds));
    if (afterWrite) await afterWrite(tx);
  });
}

/** The business's live events on one day, id and name only — the AI's same-day check. */
export async function readEventsOn(organizationId: string, date: string): Promise<{ id: string; clientName: string; date: string }[]> {
  const rows = await db()
    .select({ id: events.id, clientName: events.clientName, date: events.eventDate })
    .from(events)
    .where(and(eq(events.organizationId, organizationId), eq(events.eventDate, date), eq(events.archived, false)));
  return rows.map((r) => ({ id: r.id, clientName: r.clientName, date: r.date ?? date }));
}

/** The update's columns, less the ones to be kept as they are. */
function without<T extends Record<string, unknown>>(kept: readonly string[], set: T): Partial<T> {
  const out: Partial<T> = { ...set };
  for (const k of kept) delete out[k];
  return out;
}

/** The setup day's logistics — the one write of `events.setup_day`. Cleaned on the way in; an empty
 *  record clears it. Throws "event not found" for an event outside the organisation. */
export async function writeSetupDay(organizationId: string, eventId: string, value: unknown, afterWrite?: AfterEventWrite): Promise<SetupDay | null> {
  const setupDay = cleanSetupDay(value);
  await db().transaction(async (tx) => {
    const done = await tx
      .update(events)
      .set({ setupDay })
      .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)))
      .returning({ id: events.id });
    if (done.length === 0) throw new Error("event not found");
    if (afterWrite) await afterWrite(tx);
  });
  return setupDay;
}

/** The event's palette (גווני האירוע) — one column, cleaned on the way in; an empty list clears it.
 *  Its own write, so a pick made in the drawer or the studio never carries a stale copy of the rest of
 *  the event over a change made meanwhile. Throws "event not found" outside the organisation. */
export async function writeEventShades(organizationId: string, eventId: string, value: unknown, afterWrite?: AfterEventWrite): Promise<string[]> {
  const shades = cleanShades(value);
  await db().transaction(async (tx) => {
    const done = await tx
      .update(events)
      .set({ shades })
      .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)))
      .returning({ id: events.id });
    if (done.length === 0) throw new Error("event not found");
    if (afterWrite) await afterWrite(tx);
  });
  return shades;
}
