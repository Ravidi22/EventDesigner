"use server";
// Events, in Postgres.
//
// Same rules as the catalog's and the venues' actions: every export is a public POST endpoint, so
// every one starts with currentOrg() and scopes every statement by it, and nothing trusts an id it
// was handed. Here that matters more than usual, because an event carries FOREIGN KEYS — a venue and
// its zones — and a foreign key checks that a row EXISTS, never that it belongs to you. Without the
// ownership check below, a caller could attach their event to another studio's property and the
// database would happily agree. assertPlacement() is that check.
//
// WHAT IS *NOT* HERE: which event you currently have open. Like the active venue, that is a
// per-device pointer — it belongs in this browser and stays in lib/events/storage.ts.
import { closureOf } from "@/lib/account/closure";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { afterResponse } from "@/lib/after";
import { db } from "@/lib/db";
import { currentActor, currentOrg } from "@/lib/db/org";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { revalidateEventStage, revalidateEvents } from "@/lib/db/revalidate";
import {
  appointments,
  billingDocuments,
  designDocuments,
  eventClients,
  eventLikedImages,
  events,
  eventZones,
  expenses,
  issuedQuotes,
  users,
  venues,
  zones,
} from "@/lib/db/schema";
import { linksForAppointments, removeFromGoogle } from "@/lib/google/sync";
import type { EventFootprint, EventSummary } from "./types";
import { toEvent, toEvents, toEventRow, toEventZoneRows } from "./db-mapping";
import { forRole, keepHidden } from "./people";
import { cleanSetupDay, type SetupDay } from "./setup-day";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function assertId(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`${field} must be a uuid`);
}

function assertIdList(value: unknown, field: string): asserts value is string[] {
  if (!Array.isArray(value)) throw new Error(`${field} must be an array`);
  for (const v of value) assertId(v, `${field}[]`);
}

/** A calendar day, the app's way: "yyyy-mm-dd", or the empty string / an absent key for "not set
 *  yet" (both spellings reach here — the date field holds "" and a patch simply omits it).
 *
 *  SHAPE ONLY, deliberately. "2026-02-31" passes this and is then refused by Postgres, which is the
 *  right division of labour: a regex that also validated month lengths and leap years would be a
 *  second calendar implementation to keep in step with the first. What this stops is the class of
 *  thing that would otherwise reach a `date` column and produce a five-frames-deep driver error —
 *  "next tuesday", an epoch number, a Date that stringified to "Sun Aug 09 2026". */
function assertDay(value: unknown, field: string): asserts value is string | undefined {
  if (value === undefined || value === "") return;
  if (typeof value !== "string" || !ISO_DATE.test(value)) throw new Error(`${field} must be yyyy-mm-dd`);
}

/** An instant, as the app carries them: epoch milliseconds. Negative is refused rather than clamped —
 *  a quote sent before 1970 is a bug in the caller, not a date to reason about. */
function assertStamp(value: unknown, field: string): asserts value is number | undefined {
  if (value === undefined) return;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    throw new Error(`${field} must be epoch ms`);
}

/** The event fields a caller may set. Everything else about a row — its id, its organisation, when
 *  it was created — is either fixed at creation or the server's to decide. */
export type EventPatch = Omit<Partial<EventSummary>, "id" | "createdAt">;

function assertEvent(value: unknown): asserts value is EventSummary {
  if (!value || typeof value !== "object") throw new Error("event must be an object");
  const e = value as Partial<EventSummary>;
  assertId(e.id, "event.id");
  if (typeof e.clientName !== "string" || e.clientName.trim() === "")
    throw new Error("event.clientName is required");
  assertIdList(e.zoneIds ?? [], "event.zoneIds");
  if (e.venueId !== undefined) assertId(e.venueId, "event.venueId");
  // The two calendar days and the three instants. They were unchecked until the production runway
  // gave the studio three more of them, and unchecked is a worse deal than it looks: every one of
  // these columns is now something a BACKWARD PLAN counts from (lib/production/runway.ts), so a
  // malformed value does not fail loudly at the boundary, it produces a screen full of confidently
  // wrong deadlines.
  assertDay(e.date, "event.date");
  assertDay(e.setupDate, "event.setupDate");
  assertStamp(e.quoteSentAt, "event.quoteSentAt");
  assertStamp(e.confirmedAt, "event.confirmedAt");
  assertStamp(e.lostAt, "event.lostAt");
  // Cleaned on the way into the row (cleanShades, db-mapping.ts); only the shape is refused here.
  if (e.shades !== undefined && !Array.isArray(e.shades)) throw new Error("event.shades must be a list");
  if (e.eventType !== undefined && typeof e.eventType !== "string") throw new Error("event.eventType must be text");
  // The people lists: only the shape is refused here; every row is cleaned on the way into the row
  // (cleanPeople, db-mapping.ts).
  if (e.clients !== undefined && !Array.isArray(e.clients)) throw new Error("event.clients must be a list");
  if (e.contacts !== undefined && !Array.isArray(e.contacts)) throw new Error("event.contacts must be a list");
  if (e.billingAddress !== undefined && typeof e.billingAddress !== "string") throw new Error("event.billingAddress must be text");
  if (typeof e.createdAt !== "number") throw new Error("event.createdAt must be epoch ms");
}

/** A venue that exists, and zones that are actually ON that venue.
 *
 *  ⚠ CHANGED 2026-10-30: any business's venue, not only this studio's own. Everybody sees the same
 *  venue (lib/venues/access.ts resolveVenueRole), so a designer books the hall its owner drew rather
 *  than a copy of it — the cross-studio booking roadmap §6 left open. What still matters is the
 *  second half: a plan assembled out of rooms from two different sites is one the geometry layer
 *  has no way to draw and no way to report. */
async function assertPlacement(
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
    if (!already) return "המתחם שייך לעסק שנסגר — אי אפשר להוסיף אליו אירועים חדשים";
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

/** Every event this studio has, newest first — the order the dashboard reads in, and the order the
 *  list was in when it lived in this browser.
 *
 *  ⚠ NOT what the production runway reads. That screen is chronological by EVENT DATE rather than by
 *  when a file was opened, it needs facts from five other tables per row, and it is filtered by
 *  venue grant — so it assembles its own set (lib/production/actions.ts) instead of taking this one
 *  and decorating it. Two lists of the same events, answering two different questions. */
export async function fetchEvents(): Promise<EventSummary[]> {
  const { organizationId, role } = await currentActor();
  const database = db();

  // One join-table read for the whole page rather than one per event: the N+1 that turns a season's
  // worth of events into a season's worth of round trips.
  //
  // The zone read names its events with a SUBQUERY rather than with the ids from the first result,
  // which is what lets the two go out together instead of one after the other. Passing the ids in
  // would have made this a waterfall — a second round trip that cannot start until the first lands —
  // and against a hosted database that round trip is the expensive part, not the query.
  const [rows, zoneRows] = await Promise.all([
    database
      .select()
      .from(events)
      .where(eq(events.organizationId, organizationId))
      .orderBy(desc(events.createdAt)),
    database
      .select()
      .from(eventZones)
      .where(
        inArray(
          eventZones.eventId,
          database.select({ id: events.id }).from(events).where(eq(events.organizationId, organizationId)),
        ),
      ),
  ]);

  if (!rows.length) return [];
  // A crew member's browser is sent no ת.ז and no billing details (lib/events/people.ts forRole).
  return toEvents(rows, zoneRows).map((e) => forRole(e, role));
}

/** One event as THIS member may receive it — crew without the ת.ז numbers and billing details. */
export async function fetchEvent(id: string): Promise<EventSummary | null> {
  assertId(id, "id");
  const { organizationId, role } = await currentActor();
  const event = await readEvent(organizationId, id);
  return event && forRole(event, role);
}

/** The stored event, whole — for the writes in this file, which must never write back a copy that
 *  had fields taken out of it for the member asking (patchEvent spreads it under a patch). Not an
 *  action: not exported. */
async function readEvent(organizationId: string, id: string): Promise<EventSummary | null> {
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

/** The event a device currently has open, resolved against what exists.
 *
 *  The id comes from the browser (lib/events/storage.ts), so it can name an event that was archived
 *  on another device, or belonged to a studio this user has left — hence "resolved". Falling back to
 *  the newest event keeps the studio and outputs screens usable on a device that has never picked
 *  one; a studio with no events at all gets null, which those screens already render. */
export async function fetchActiveEvent(id: string | null): Promise<EventSummary | null> {
  if (id) {
    const found = await fetchEvent(id);
    if (found) return found;
  }
  const list = await fetchEvents();
  return list[0] ?? null;
}

/** Create or replace an event, with its zone list, in ONE transaction.
 *
 *  Zones are replaced wholesale for the same reason the venue plan's are: the details form hands
 *  back the selection it is holding, and a selection that got SHORTER cannot be expressed as a
 *  series of adds. Returns the whole list, because every caller re-renders one. */
export async function saveEvent(sent: EventSummary): Promise<EventSummary[] | { error: string }> {
  assertEvent(sent);
  const { organizationId, role } = await currentActor();
  // A crew member was sent the event without its ת.ז numbers and billing details (forRole): what
  // they save gets the stored ones back, so a save never wipes what they were never shown.
  const event = role === "crew" ? keepHidden(sent, await readEvent(organizationId, sent.id), role) : sent;
  const zoneIds = event.zoneIds ?? [];
  const refusal = await assertPlacement(organizationId, event.venueId, zoneIds, event.id);
  if (refusal) return { error: refusal };

  const row = toEventRow(event, organizationId);
  await db().transaction(async (tx) => {
    await tx
      .insert(events)
      .values(row)
      .onConflictDoUpdate({
        target: events.id,
        setWhere: eq(events.organizationId, organizationId),
        // createdAt is deliberately absent: re-saving an event must not move the day it was opened.
        set: {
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
        },
      });
    await tx.delete(eventZones).where(eq(eventZones.eventId, event.id));
    if (zoneIds.length) await tx.insert(eventZones).values(toEventZoneRows(event.id, zoneIds));
  });
  revalidateEvents();
  return fetchEvents();
}

/** The setup day's logistics (lib/events/setup-day.ts) — the one write of `events.setup_day`, so no
 *  whole-event save can carry a stale copy over it. Cleaned on the way in; an empty record clears it. */
export async function saveSetupDay(eventId: string, value: unknown): Promise<SetupDay | null> {
  assertId(eventId, "eventId");
  const organizationId = await currentOrg();
  const setupDay = cleanSetupDay(value);
  const done = await db()
    .update(events)
    .set({ setupDay })
    .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)))
    .returning({ id: events.id });
  if (done.length === 0) throw new Error("event not found");
  revalidateEvents();
  return setupDay;
}

/** Patch an event in place — a details edit, an archive, a quote stamp.
 *
 *  The fields are copied across ONE BY ONE rather than spread. `patch` arrives over HTTP from
 *  whoever chose to POST it, and spreading it into .set() would let a caller write any column in the
 *  table, including organization_id — which is the whole tenant boundary. */
export async function patchEvent(id: string, patch: EventPatch): Promise<EventSummary[] | { error: string }> {
  assertId(id, "id");
  if (!patch || typeof patch !== "object") throw new Error("patch must be an object");
  // Scoped by the organisation, so an event belonging to another studio is simply not found here.
  // The STORED event, whole (readEvent, never fetchEvent's copy for the member asking): the patch is
  // spread over it and saved, and a copy with the ת.ז numbers taken out would save them away.
  const current = await readEvent(await currentOrg(), id);
  if (!current) throw new Error("event not found");

  const next: EventSummary = { ...current, ...patch, id, createdAt: current.createdAt };
  if (patch.zoneIds !== undefined) assertIdList(patch.zoneIds, "patch.zoneIds");
  return saveEvent(next);
}

/**
 * Delete an event, and everything that hangs off it.
 *
 * ── WHY A REAL DELETE, WHEN THE CATALOG ARCHIVES ──────────────────────────────────────────────
 *
 * A product is archived rather than deleted because a placement in last spring's plan still points
 * at it: destroying the row would tear a hole in a drawing somebody already showed a client. An
 * event points the other way. Nothing in the app references one that is not ITS OWN — the sketch,
 * the quotes, the meetings, the liked images and the exports are all the event's children, and the
 * database says so with `on delete cascade` on every one of them. So there is no dangling reference
 * to protect and nothing left resolvable by archiving; `events.archived` already exists for the
 * "keep it, hide it" answer, and this is the other one.
 *
 * WHAT GOES WITH IT, all by cascade: the zone list, the client-portal access, every meeting booked
 * against it, every version of the design document, the liked gallery images, the packing spares,
 * the exports and the issued quotes. `expenses.event_id` is `on delete set null` instead — money
 * that left the studio's account is a fact about the studio, not about the event, and it stays on
 * the books unattached rather than disappearing with the file it was spent on.
 *
 * ⚠ THE GOOGLE LINKS ARE READ FIRST, exactly as deleteAppointment reads them (lib/appointments/
 * actions.ts). Deleting an event deletes its meetings, which deletes the rows naming which Google
 * event each one became — and the remote copies would then sit in every connected designer's
 * calendar forever with nothing in this app able to name them. This is the same hazard as a single
 * cancelled meeting's, multiplied by the diary.
 *
 * ⚠ WHAT IT DOES NOT CLEAN UP: uploaded files. The design document's images, the exports and the
 * gallery uploads stay in storage, orphaned. That is the same deal deleteVenue and the catalog's
 * delete already make — this app has no reference counter over `lib/files/`, and inventing one for
 * this path alone would be a half of a feature that quietly deletes a photo two events share.
 *
 * Scoped by organisation and nothing else, like every other write in this file: an event is the
 * studio's, and the venue ladder gates properties, not the diary (see the note in
 * lib/appointments/actions.ts).
 */
export async function deleteEvent(id: string): Promise<EventSummary[] | { error: string }> {
  assertId(id, "id");
  const organizationId = await currentOrg();
  const database = db();

  // An event with billing documents is part of the studio's BOOKS (lib/billing): a tax invoice
  // must be kept seven years, so `billing_documents.event_id` is RESTRICT and the database would
  // refuse this delete with a foreign-key error nobody can act on. Said here instead, as the
  // correction it is — archive, don't delete.
  const [booksRow] = await database
    .select({ id: billingDocuments.id })
    .from(billingDocuments)
    .where(and(eq(billingDocuments.eventId, id), eq(billingDocuments.organizationId, organizationId)))
    .limit(1);
  if (booksRow) {
    return { error: "לאירוע הופקו מסמכי חיוב (הזמנה, חשבונית או קבלה) והם נשמרים בספרים — העבירו אותו לארכיון במקום למחוק." };
  }

  // Both reads BEFORE the delete — see above. The appointment ids are this studio's own by the
  // same scope the delete uses, so a link cannot be read for a meeting belonging to anyone else.
  const booked = await database
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.eventId, id), eq(appointments.organizationId, organizationId)));
  const links = await linksForAppointments(booked.map((a) => a.id), organizationId);

  // The delete and its audit row are one transaction: a delete that cannot be recorded is not made
  // (lib/audit/write.ts; PR #5 review).
  const { userId } = await currentActor();
  const row = await database.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(events)
      .where(and(eq(events.id, id), eq(events.organizationId, organizationId)))
      .returning({ id: events.id, clientName: events.clientName, date: events.eventDate });
    if (!deleted) return null;
    await recordAudit(tx, {
      organizationId,
      actorUserId: userId,
      action: "event.deleted",
      target: { kind: "event", id },
      summary: `מחיקת אירוע: ${deleted.clientName}${deleted.date ? ` · ${deleted.date}` : ""}`,
      people: await peopleOf(tx, [userId]),
    });
    return deleted;
  });
  // Not found and not ours are the same answer, and it throws rather than returning `{ error }`:
  // a screen showing an event it cannot delete is holding a row that no longer exists, which is not
  // a correction the designer can make.
  if (!row) throw new Error("event not found");

  // The diary lives on /dashboard, which revalidateEvents already covers — the meetings that went
  // with the event are on the same screen as the event was.
  revalidateEvents();
  afterResponse(() => removeFromGoogle(links, organizationId));

  return fetchEvents();
}

/** What `deleteEvent` would take with it, counted, for the question asked before it (4c). Read
 *  through the event's own id once the event is proved to be this studio's — every table below is
 *  keyed on it, and the ones without an organisation column (liked images, client access) are
 *  reachable only through an event we have just shown is ours. */
export async function fetchEventFootprint(id: string): Promise<EventFootprint> {
  assertId(id, "id");
  const organizationId = await currentOrg();
  const database = db();
  const [own] = await database
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.id, id), eq(events.organizationId, organizationId)))
    .limit(1);
  if (!own) throw new Error("event not found");

  const count = sql<number>`count(*)::int`;
  const [[drawing], [quotes], [booked], [liked], clientRows, [spent], [books]] = await Promise.all([
    database.select({ n: count }).from(designDocuments).where(eq(designDocuments.eventId, id)),
    database.select({ n: count }).from(issuedQuotes).where(eq(issuedQuotes.eventId, id)),
    database.select({ n: count }).from(appointments).where(and(eq(appointments.eventId, id), eq(appointments.organizationId, organizationId))),
    database.select({ n: count }).from(eventLikedImages).where(eq(eventLikedImages.eventId, id)),
    database
      .select({ name: users.name, email: users.email })
      .from(eventClients)
      .innerJoin(users, eq(users.id, eventClients.userId))
      .where(eq(eventClients.eventId, id)),
    database.select({ n: count }).from(expenses).where(and(eq(expenses.eventId, id), eq(expenses.organizationId, organizationId))),
    database.select({ n: count }).from(billingDocuments).where(and(eq(billingDocuments.eventId, id), eq(billingDocuments.organizationId, organizationId))),
  ]);
  return {
    drawing: (drawing?.n ?? 0) > 0,
    quotes: quotes?.n ?? 0,
    appointments: booked?.n ?? 0,
    likedImages: liked?.n ?? 0,
    clients: clientRows.map((c) => c.name?.trim() || c.email),
    expenses: spent?.n ?? 0,
    billingDocuments: books?.n ?? 0,
  };
}

/** F-1.2: the meeting flow only ever moves the furthest-reached stage FORWARD; revisiting an earlier
 *  one never regresses it.
 *
 *  GREATEST in SQL rather than read-modify-write, so two devices in the same meeting — the laptop
 *  driving and the tablet the client is holding — cannot race one another back down a stage. */
export async function reachStep(id: string, step: number): Promise<EventSummary[]> {
  assertId(id, "id");
  if (!Number.isInteger(step) || step < 0) throw new Error("step must be a non-negative integer");
  const organizationId = await currentOrg();
  await db()
    .update(events)
    .set({ step: sql`greatest(${events.step}, ${step})` })
    .where(and(eq(events.id, id), eq(events.organizationId, organizationId)));
  revalidateEventStage(); // the dashboard alone — /production never reads `step`
  return fetchEvents();
}

// ── The client's answer ────────────────────────────────────────────────────────────────────────
//
// Three actions for two columns, and they are the ONE thing on the production runway that a person
// types. Everything else there is derived from a row the work produced (lib/production/runway.ts);
// "the client said yes" is derivable from nothing, which is exactly why it earns a button.
//
// They return ONE event rather than the whole list, unlike everything above. The runway can hold a
// season of events, and re-reading all of them — with their zones — to report that one of them was
// confirmed is a payload out of all proportion to the change; the screen splices the row it got.

/** What a confirm / lost / reopen did.
 *
 *  `event` is always present, INCLUDING when the change was refused, so the screen can re-render
 *  the row either way without a second read — the same shape and the same reason as InviteResult
 *  (lib/team/types.ts). `error` is a Hebrew line to show; authorization failures and ids that name
 *  nothing still throw, because those are not corrections a designer can make. */
export interface EventOutcome {
  event: EventSummary;
  error?: string;
}

/**
 * The client said yes.
 *
 * ── WHY THIS REFUSES WITHOUT A QUOTE ───────────────────────────────────────────────────────────
 *
 * Said yes to WHAT? A confirmation is an answer, and with no quote out there was no question. The
 * refusal is not pedantry about record-keeping — it is about what this column now drives:
 *
 *   • fetchProcurement reads `confirmed_at` as the commitment to BUY (lib/suppliers/actions.ts).
 *     That read exists because reading `quote_sent_at` as commitment was ordering stock against
 *     events nobody had agreed to; confirming with no price ever quoted would put the same class of
 *     unpriced work back into the purchase order by a different door.
 *   • The runway would show a row contradicting itself — a green "אישור" dot sitting after a red
 *     "הצעה" one that can never turn green, on a screen whose whole premise is that the dots are
 *     the truth about the event.
 *
 * And it is a correction the designer can actually make in one click: /outputs issues the quote and
 * stamps `quoteSentAt` on the way out (app/(app)/outputs/quote.tsx), after which this succeeds. A
 * refusal you cannot act on would be worth arguing about; this one is a two-minute detour through
 * the screen that produces the thing being agreed to.
 *
 * The counter-argument, recorded because it is a real one: clients say yes on the phone before the
 * paperwork, and a system that refuses to record what happened teaches people to lie to it. What
 * makes the refusal safe here is that "send the quote" is not paperwork the designer was skipping —
 * it is the artefact the yes refers to, and the studio wanted it in writing anyway.
 *
 * ⚠ It is a PRODUCT guard, not a security control. A caller can still write the column through
 * patchEvent, exactly as they can stamp quoteSentAt and then confirm. What it protects is the
 * studio's own data from its own fastest path, which is all a guard on your own tenant can be.
 */
export async function confirmEvent(id: string): Promise<EventOutcome> {
  assertId(id, "id");
  const { organizationId, role } = await currentActor();
  const current = await fetchEvent(id);
  if (!current) throw new Error("event not found");
  if (!current.quoteSentAt) {
    return { event: current, error: "אי אפשר לאשר אירוע לפני שנשלחה הצעת מחיר." };
  }

  const [row] = await db()
    .update(events)
    .set({
      // COALESCE, not now(): confirming twice must not move the date the client said yes.
      //
      // In SQL rather than read-modify-write, for the same reason reachStep uses GREATEST — the
      // laptop and the tablet in one meeting are two requests, and the second one arriving must be
      // a no-op rather than a quiet rewrite of the first. The stamp is also what the "ההצעה נשלחה
      // לפני N ימים" line and every future report count from, so it has to mean the first yes.
      confirmedAt: sql`coalesce(${events.confirmedAt}, now())`,
      // Confirming CLEARS a loss. The two are mutually exclusive answers to one question, and lost
      // wins in laneOf() — so leaving both set would file a booked event under "הסתיים" and nobody
      // would ever produce it. A client who went quiet and came back is a normal week.
      lostAt: null,
    })
    .where(and(eq(events.id, id), eq(events.organizationId, organizationId)))
    .returning();
  if (!row) throw new Error("event not found");

  revalidateEvents();
  // The zone list is untouched by this statement, so the copy read above is still current — one
  // round trip saved over re-reading the join table to answer a question nothing asked.
  return { event: forRole(toEvent(row, current.zoneIds), role) };
}

/**
 * The client said no, or stopped answering.
 *
 * NO PRECONDITION, unlike confirming, and the asymmetry is the point: a lead can evaporate at any
 * stage, including before a price was ever quoted — that is the most common way it happens. There
 * is nothing to refuse and nobody to send anywhere.
 *
 * It deliberately does NOT clear `confirmedAt`. An event that was booked and then fell through is a
 * different and more expensive story than one that never closed — the studio may have spent money
 * on it — and erasing the confirmation would erase the only record of that. Nothing renders wrong
 * as a result: laneOf() reads the loss first and procurement filters on `lost_at IS NULL`, so the
 * event leaves the runway and leaves the purchase order either way. reopenEvent is what clears
 * both, which is precisely why it clears both.
 */
export async function markEventLost(id: string): Promise<EventOutcome> {
  assertId(id, "id");
  const { organizationId, role } = await currentActor();
  const current = await fetchEvent(id);
  if (!current) throw new Error("event not found");

  const [row] = await db()
    .update(events)
    // Idempotent for the same reason as the confirmation: a second click must not move the day the
    // client stopped answering.
    .set({ lostAt: sql`coalesce(${events.lostAt}, now())` })
    .where(and(eq(events.id, id), eq(events.organizationId, organizationId)))
    .returning();
  if (!row) throw new Error("event not found");

  revalidateEvents();
  return { event: forRole(toEvent(row, current.zoneIds), role) };
}

/**
 * Back to open — a client who came back, or a button pressed by mistake.
 *
 * Clears BOTH stamps, which puts the event back wherever its own facts say it belongs: it falls to
 * the proposal lane if a quote is out and to early if not, because laneOf() derives the lane and
 * this is simply the absence of an answer. Landing in "awaiting an answer" rather than back in
 * production is the correct destination even for an event that was previously confirmed — the whole
 * reason it is being reopened is that the answer is in doubt again.
 *
 * Re-creating the event instead is the alternative this exists to prevent: one wedding, two rows,
 * and the drawings and quotes stranded on the first of them.
 */
export async function reopenEvent(id: string): Promise<EventOutcome> {
  assertId(id, "id");
  const { organizationId, role } = await currentActor();
  const current = await fetchEvent(id);
  if (!current) throw new Error("event not found");

  const [row] = await db()
    .update(events)
    .set({ confirmedAt: null, lostAt: null })
    .where(and(eq(events.id, id), eq(events.organizationId, organizationId)))
    .returning();
  if (!row) throw new Error("event not found");

  revalidateEvents();
  return { event: forRole(toEvent(row, current.zoneIds), role) };
}
