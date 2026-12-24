// Rows ↔ EventSummary. Pure, no I/O, no directive — its own file because a "use server" module may
// only export async functions.
//
// Two translations carry real risk and are the reason this file has comments at all: the date/time
// columns, which must never round-trip through a `Date`, and the zone list, which is a join table on
// one side and an ordered array on the other.
import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { events, eventZones } from "@/lib/db/schema";
import type { EventSummary } from "./types";
import { cleanShades } from "@/lib/catalog/shades";
import { cleanPeople, legacyMirror } from "./people";

export type EventRow = InferSelectModel<typeof events>;
export type EventZoneRow = InferSelectModel<typeof eventZones>;
export type EventInsert = InferInsertModel<typeof events>;
export type EventZoneInsert = InferInsertModel<typeof eventZones>;

/** The most of an event type the row keeps — the AI's tools take no more (PR #93 review). */
export const EVENT_TYPE_MAX = 40;

/** The app treats "no value" as an absent key; the database treats it as NULL. */
const orUndefined = <T>(v: T | null): T | undefined => (v === null ? undefined : v);

/** Postgres `time` is HH:MM:SS; the app writes and shows HH:mm (it comes from `<input type=time>`).
 *  Trimming rather than parsing, deliberately — see the note on dates below. */
const toClock = (v: string | null): string | undefined => (v ? v.slice(0, 5) : undefined);
const toTimeColumn = (v: string | undefined): string | null =>
  v ? (v.length === 5 ? `${v}:00` : v) : null;

export function toEvent(row: EventRow, zoneIds: string[]): EventSummary {
  return {
    id: row.id,
    clientName: row.clientName,
    phone: row.phone,
    contactName: orUndefined(row.contactName),
    contact2Name: orUndefined(row.contact2Name),
    contact2Phone: orUndefined(row.contact2Phone),
    // The people as lists (lib/events/people.ts) — absent on an event saved before them, which
    // `peopleOf` then reads off the four columns above.
    ...(row.clients ? { clients: row.clients } : {}),
    ...(row.contacts ? { contacts: row.contacts } : {}),
    // `date` is a Postgres `date` column and arrives as a plain "yyyy-mm-dd" string, which is
    // exactly what the app stores and what the date field reads and writes. Nothing here constructs
    // a Date, and nothing should: `new Date("2026-08-09")` is parsed as MIDNIGHT UTC, so formatting
    // it anywhere west of Greenwich prints the 8th. A wedding is a calendar day, not an instant, and
    // the string is already the right shape for it.
    date: row.eventDate ?? "", // "" = not set yet; every formatter in the app already reads it so
    time: toClock(row.startTime),
    venueId: orUndefined(row.venueId),
    zoneIds,
    zonesLabel: row.zonesLabel,
    guests: row.guests,
    step: row.step,
    // These two ARE instants — "when was the quote sent", "when was this record created" — and the
    // app carries instants as epoch milliseconds, because it sorts and compares them and never
    // formats them in another timezone.
    quoteSentAt: row.quoteSentAt?.getTime(),
    confirmedAt: row.confirmedAt?.getTime(),
    lostAt: row.lostAt?.getTime(),
    // `setup_date` is a `date` column like `event_date`, so the same rule holds: it arrives as a
    // plain "yyyy-mm-dd" string and stays one. Absent means "loads in on the day".
    setupDate: orUndefined(row.setupDate),
    // Read here, never written by toEventRow: saveSetupDay owns the column (lib/events/setup-day.ts).
    setupDay: row.setupDay ?? undefined,
    // NOT NULL DEFAULT '{}' while the type says `shades?`: an empty palette and no palette are one
    // value, folded back to absent like `archived` below.
    shades: row.shades.length ? row.shades : undefined,
    eventType: row.eventType || undefined,
    billingName: orUndefined(row.billingName),
    billingAddress: orUndefined(row.billingAddress),
    billingNumber: orUndefined(row.billingNumber),
    // The column is NOT NULL DEFAULT false while the type says `archived?: boolean`. Same collapse
    // as the catalog's: absent and false are one value spelled twice, so folding it back keeps the
    // round-trip lossless.
    archived: row.archived || undefined,
    createdAt: row.createdAt.getTime(),
  };
}

export function toEventRow(e: EventSummary, organizationId: string): EventInsert {
  // Saved as lists, the people are cleaned and their single columns written FROM them (legacyMirror),
  // so every reader of the old columns — the venue's booking form, a link's copy on accept — still
  // reads sense. Not saved as lists (an event from before, the venue's own form): the columns as sent.
  const people = e.clients ? cleanPeople({ clients: e.clients, contacts: e.contacts }) : null;
  const mirror = people ? legacyMirror(people) : null;
  return {
    id: e.id,
    organizationId,
    clientName: e.clientName,
    phone: mirror ? mirror.phone : e.phone,
    contactName: (mirror ? mirror.contactName : e.contactName) ?? null,
    contact2Name: (mirror ? mirror.contact2Name : e.contact2Name) ?? null,
    contact2Phone: (mirror ? mirror.contact2Phone : e.contact2Phone) ?? null,
    clients: people ? people.clients : null,
    contacts: people ? people.contacts : null,
    // `|| null` rather than `?? null`: the app's "not set yet" is the empty string, and "" is not a
    // date Postgres will accept.
    eventDate: e.date || null,
    startTime: toTimeColumn(e.time),
    venueId: e.venueId ?? null,
    zonesLabel: e.zonesLabel,
    guests: e.guests,
    step: e.step,
    quoteSentAt: e.quoteSentAt ? new Date(e.quoteSentAt) : null,
    confirmedAt: e.confirmedAt ? new Date(e.confirmedAt) : null,
    lostAt: e.lostAt ? new Date(e.lostAt) : null,
    // `|| null` for the same reason eventDate uses it: "" is the app's "not set" and Postgres will
    // not accept it as a date.
    setupDate: e.setupDate || null,
    shades: cleanShades(e.shades),
    eventType: (e.eventType ?? "").trim().slice(0, EVENT_TYPE_MAX),
    billingName: e.billingName?.trim().slice(0, 200) || null,
    billingAddress: e.billingAddress?.trim().slice(0, 300) || null,
    billingNumber: e.billingNumber?.trim().slice(0, 40) || null,
    archived: e.archived ?? false,
    createdAt: new Date(e.createdAt),
  };
}

/** The zones an event occupies, as rows. `position` is the array index because the ORDER is the
 *  designer's own — the first zone is the one they reached for first, and the quote's header prints
 *  them in that order. A join table without it would hand back whatever the planner chose. */
export function toEventZoneRows(eventId: string, zoneIds: string[]): EventZoneInsert[] {
  return zoneIds.map((zoneId, position) => ({ eventId, zoneId, position }));
}

/** Assemble many events from two flat result sets — one pass over the zone rows, so this stays O(n)
 *  rather than a filter() per event. */
export function toEvents(rows: EventRow[], zoneRows: EventZoneRow[]): EventSummary[] {
  const byEvent = new Map<string, EventZoneRow[]>();
  for (const z of zoneRows) {
    const list = byEvent.get(z.eventId);
    if (list) list.push(z);
    else byEvent.set(z.eventId, [z]);
  }
  return rows.map((r) =>
    toEvent(
      r,
      (byEvent.get(r.id) ?? [])
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((z) => z.zoneId),
    ),
  );
}
