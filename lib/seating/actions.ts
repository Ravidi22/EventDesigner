"use server";
// An event's guest list and who sits where (EVE-213; docs/superpowers/specs/2026-12-28-seating-design.md).
//
// Every export is a public POST endpoint. Each starts from an actor (./access.ts), which throws for
// anyone with no business at the event; every id is then read again under THIS event, so a guest, a
// category or a table of another event finds nothing. Every write is ./write.ts `writeList`.
//
// A client writes here DIRECTLY, with no approval: seating moves no table and prices nothing, so it is
// not a proposal (spec §1). The studio ends that with the lock.
//
// ⚠ GUESTS' NAMES never go into a notification, an audit line or an error message.
import { createHash } from "node:crypto";
import { and, asc, eq, inArray, max, sql } from "drizzle-orm";
import { recordAudit, peopleOf } from "@/lib/audit/write";
import { auditText, personToken } from "@/lib/audit/render";
import { csvField } from "@/lib/csv-cell";
import { db } from "@/lib/db";
import { forgetWindow, spendWindow } from "@/lib/db/spend-window";
import { eventLinks, eventSeating, events, guestGroups, guests, users } from "@/lib/db/schema";
import { designerHallSketch, linkRowOf } from "@/lib/event-links/reads";
import { requireVenueActor } from "@/lib/hosting/guard";
import { patchEvent } from "@/lib/events/actions";
import { eventClientRecipients, notify, studioRecipients } from "@/lib/notifications/write";
import { managingActor, namesActor, seatingActor, writingActor, type SeatingActor } from "./access";
import { assignGroups, assignSides, tooManyGroups } from "./import-plan";
import { checked, countOf, groupNameOf, idList, idOf, importRowsOf, mealOf, nameOf, noteOf, phoneOf, Refused, sideLabelsOf, sideOf } from "./input";
import { readCounts, readEventFacts, readList, readStamp, readUnits } from "./reads";
import type { SpecialMeal } from "@/lib/hosting/types";
import { guestRows, mealsOf } from "./sheets";
import { foldName, foldText } from "./sort";
import { MAX_GROUPS, MAX_GUESTS, people } from "./types";
import { fitParties, seatedByUnit, unitIndex } from "./units";
import type { SeatedCounts, SeatingError, SeatingList, SeatingPlan, SeatingStamp, SeatingView } from "./view";
import { LOCKED, type Tx, withoutValues, writeList } from "./write";

type Written = { revision: number };
type GuestFacts = { name: string; count: number; groupId: string | null; meal?: string | null; note?: string; phone?: string };
const GONE = "הרשומה כבר לא קיימת";
const FULL_OF_GROUPS = `רשימה יכולה להכיל עד ${MAX_GROUPS} קבוצות`;
const NO_GROUP = "הקבוצה כבר לא קיימת";

const mineOf = (a: SeatingActor) => and(eq(guests.eventId, a.eventId), eq(guests.organizationId, a.organizationId));
const groupsOf = (a: SeatingActor) => and(eq(guestGroups.eventId, a.eventId), eq(guestGroups.organizationId, a.organizationId));

// ── reading ─────────────────────────────────────────────────────────────────────────────────────

export async function fetchSeating(eventId: string): Promise<SeatingView> {
  const actor = await namesActor(eventId);
  const [event, list] = await Promise.all([readEventFacts(actor), readList(actor)]);
  return { eventId: actor.eventId, side: actor.side, mayWrite: actor.write, phones: actor.phones, canManage: actor.manage, event, list };
}

/** The designer's event behind one of the venue's own bookings, while the link is active. */
async function linkedEvent(venueEventId: unknown): Promise<string | null> {
  const venue = await requireVenueActor();
  const link = await linkRowOf(idOf(venueEventId, "venueEventId"));
  return link && link.venueOrgId === venue.organizationId && link.state === "active" ? link.studioEventId : null;
}

/** The linked designer's list and drawing for one of the venue's own bookings, or null when nobody is
 *  linked to it. The venue knows its booking, not the designer's event. */
export async function fetchHallSeating(venueEventId: string): Promise<{ view: SeatingView; plan: SeatingPlan | null } | null> {
  const studioEventId = await linkedEvent(venueEventId);
  if (!studioEventId) return null;
  // …and the usual door, which proves the link again from the event's side.
  const [view, plan] = await Promise.all([fetchSeating(studioEventId), fetchSeatingPlan(studioEventId)]);
  return { view, plan };
}

/** What the designer's guest list asks of this booking's kitchen: portions by special meal, and no name.
 *  Beside the venue's own typed counts, never written into them. Null = no linked designer. */
export async function fetchHallMeals(venueEventId: string): Promise<Partial<Record<SpecialMeal, number>> | null> {
  const studioEventId = await linkedEvent(venueEventId);
  return studioEventId ? mealsOf((await readList(await namesActor(studioEventId))).guests) : null;
}

/** The list alone, for a screen whose poll said it moved. */
export async function fetchGuestList(eventId: string): Promise<SeatingList> {
  return readList(await namesActor(eventId));
}

/** The drawing the guests are seated on: the designer's current one as the plain hall sketch (tables and
 *  furniture, no design, no price), the same for all three sides. */
export async function fetchSeatingPlan(eventId: string): Promise<SeatingPlan | null> {
  const actor = await namesActor(eventId);
  return designerHallSketch(actor.organizationId, actor.eventId);
}

/** Null = the person may no longer read this list (the share ended, the link was cut): an open screen
 *  then lets go of the names it holds. An answer and not a throw, because in production a refusal and a
 *  failure look the same to the browser. */
export async function fetchSeatingStamp(eventId: string): Promise<SeatingStamp | null> {
  const actor = await seatingActor(eventId).catch((err: unknown) => {
    if (withoutValues(err) !== err) throw err;
    return null;
  });
  return actor?.names ? readStamp(actor) : null;
}

/** People per table and nothing about them: what the crew may see, and all the drawing surfaces need. */
export async function fetchSeatedCounts(eventId: string): Promise<SeatedCounts> {
  return readCounts(await seatingActor(eventId));
}

/** The list as a spreadsheet's CSV: UTF-8 with its BOM, so Excel reads the Hebrew. */
export async function exportGuestsCsv(eventId: string): Promise<string> {
  const actor = await namesActor(eventId);
  const [list, units] = await Promise.all([readList(actor), readUnits(actor)]);
  return `\uFEFF${guestRows(list.guests, list.groups, units, list.sideLabels, actor.phones)
    .map((r) => r.map(csvField).join(","))
    .join("\r\n")}\r\n`;
}

// ── the list ────────────────────────────────────────────────────────────────────────────────────

async function room(tx: Tx, actor: SeatingActor, more: number): Promise<number> {
  const [row] = await tx.select({ n: sql<number>`count(*)::int`, last: max(guests.position) }).from(guests).where(mineOf(actor));
  if ((row?.n ?? 0) + more > MAX_GUESTS) throw new Refused(`רשימה יכולה להכיל עד ${MAX_GUESTS} רשומות`);
  return (row?.last ?? -1) + 1;
}

async function ownGroup(tx: Tx, actor: SeatingActor, value: unknown): Promise<string | null> {
  if (value === null || value === undefined) return null;
  const id = idOf(value, "groupId");
  const [row] = await tx.select({ id: guestGroups.id }).from(guestGroups).where(and(groupsOf(actor), eq(guestGroups.id, id))).limit(1);
  if (!row) throw new Refused(NO_GROUP);
  return id;
}

/**
 * A pasted list, as the preview left it: all of it or none. A line with `update` takes its facts into the
 * party already on the list (its count always; a category, a meal, a phone and a note only when the line has one);
 * every other line is a new party. Nothing is ever deleted by a paste (DECIDE 5).
 *
 * Sent twice, it lands once: a new line comes with its id. And a new line whose name is on the list by
 * now (two people pasted the same list, side by side) is not added unless the person asked for another
 * of that name (`again`); `already` counts both, and `skipped` is their ids, for the screen to name.
 */
export async function importGuests(eventId: string, rows: unknown): Promise<(Written & { added: number; updated: number; already: number; skipped: string[]; sidesLost: string[] }) | SeatingError> {
  const actor = await writingActor(eventId);
  const read = checked(() => {
    const sent = importRowsOf(rows);
    if (tooManyGroups(sent, MAX_GROUPS)) throw new Refused(FULL_OF_GROUPS);
    return { sent, keys: new Map(sent.map((l) => [l, foldName(l.name)])) };
  });
  if ("error" in read) return read;
  const { sent, keys } = read;
  const done = await writeList(actor, async (tx, header) => {
    if (sent.length === 0) throw new Refused("לא נבחרו רשומות לייבוא");
    const present = await tx.select({ id: guests.id, name: guests.name }).from(guests).where(mineOf(actor));
    const ids = new Set(present.map((g) => g.id));
    const names = new Set(present.map((g) => foldName(g.name)));
    const lines = sent.filter((l) => l.update || !((l.id && ids.has(l.id)) || (!l.again && names.has(keys.get(l)!))));
    const kept = new Set(lines);
    const skipped = sent.filter((l) => !kept.has(l)).flatMap((l) => l.id ?? []);
    const already = sent.length - lines.length;
    if (lines.length === 0) return { added: 0, updated: 0, already, skipped, sidesLost: [] };
    const have = await tx.select().from(guestGroups).where(groupsOf(actor)).orderBy(asc(guestGroups.position));
    const { labels, sideOf: sideFor, lost } = assignSides(header.sideLabels, lines.map((l) => l.side));
    const placed = lines.map((l) => ({ ...l, sideNo: sideFor(l.side) }));
    const { created, groupOf } = assignGroups(have, placed.map((l) => ({ group: l.group, side: l.sideNo })), labels, () => crypto.randomUUID(), MAX_GROUPS);
    if (have.length + created.length > MAX_GROUPS) throw new Refused(FULL_OF_GROUPS);
    const from = (have[have.length - 1]?.position ?? -1) + 1;
    if (created.length) await tx.insert(guestGroups).values(created.map((g, i) => ({ ...g, organizationId: actor.organizationId, eventId: actor.eventId, position: from + i })));
    if (labels.join("\n") !== header.sideLabels.join("\n")) await tx.update(eventSeating).set({ sideLabels: labels }).where(eq(eventSeating.eventId, actor.eventId));

    const adding = placed.filter((l) => !l.update);
    const first = await room(tx, actor, adding.length);
    const values = adding.map((l, i) => ({
      ...(l.id ? { id: l.id } : {}),
      organizationId: actor.organizationId,
      eventId: actor.eventId,
      groupId: groupOf(l.group, l.sideNo),
      name: l.name,
      count: l.count ?? 1,
      meal: l.meal,
      note: l.note,
      phone: l.phone,
      position: first + i,
      createdBy: actor.userId,
    }));
    // In slices: a row is nine parameters, and Postgres takes 65,535 in one statement.
    let added = 0;
    for (let i = 0; i < values.length; i += 500) added += (await tx.insert(guests).values(values.slice(i, i + 500)).onConflictDoNothing().returning({ id: guests.id })).length;
    // One statement for all of them: a trip to the database each would hold the list for seconds. Two lines
    // for one party are one change, the later line's word over the earlier's.
    const changes = new Map<string, { id: string; count?: number; group_id?: string; meal?: string; note?: string; phone?: string }>();
    for (const l of placed) {
      if (!l.update) continue;
      const groupId = groupOf(l.group, l.sideNo);
      changes.set(l.update, { ...changes.get(l.update), id: l.update, ...(l.count === null ? {} : { count: l.count }), ...(groupId ? { group_id: groupId } : {}), ...(l.meal ? { meal: l.meal } : {}), ...(l.note ? { note: l.note } : {}), ...(l.phone ? { phone: l.phone } : {}) });
    }
    const updated = changes.size;
    if (updated) {
      const said = sql`jsonb_to_recordset(${JSON.stringify([...changes.values()])}::text::jsonb) as said(id uuid, count smallint, group_id uuid, meal text, note text, phone text)`;
      const hit = await tx
        .update(guests)
        .set({ count: sql`coalesce(said.count, ${guests.count})`, groupId: sql`coalesce(said.group_id, ${guests.groupId})`, meal: sql`coalesce(said.meal, ${guests.meal})`, note: sql`coalesce(said.note, ${guests.note})`, phone: sql`coalesce(said.phone, ${guests.phone})`, updatedAt: new Date() })
        .from(said)
        .where(and(mineOf(actor), sql`${guests.id} = said.id`))
        .returning({ id: guests.id });
      if (hit.length !== updated) throw new Refused("אחת הרשומות לעדכון נמחקה בינתיים. כדאי להדביק שוב");
    }
    return { added, updated, already: already + adding.length - added, skipped, sidesLost: lost };
  });
  if (!("error" in done) && done.added > 0) {
    await notify(await studioRecipients(actor.organizationId, actor.userId), { kind: "seating.imported", organizationId: actor.organizationId, eventId: actor.eventId, payload: { ...(await namesFor(actor)), changes: done.added } });
  }
  return done;
}

/** Add a party, under an id the browser minted: the same add sent twice is one party. Where it sits is
 *  `seatGuests`' alone. */
export async function addGuest(eventId: string, guest: { id: string } & GuestFacts): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  if (!guest || typeof guest !== "object") throw new Error("guest must be an object");
  const id = idOf(guest.id, "guest.id");
  const read = checked(() => ({ name: nameOf(guest.name), count: countOf(guest.count), meal: mealOf(guest.meal), note: noteOf(guest.note), phone: phoneOf(guest.phone) }));
  if ("error" in read) return read;
  return writeList(actor, async (tx) => {
    const facts = { ...read, groupId: await ownGroup(tx, actor, guest.groupId) };
    const position = await room(tx, actor, 1);
    const added = await tx.insert(guests).values({ id, ...facts, organizationId: actor.organizationId, eventId: actor.eventId, position, createdBy: actor.userId }).onConflictDoNothing().returning({ id: guests.id });
    if (added.length) return {};
    const [mine] = await tx.select({ id: guests.id }).from(guests).where(and(mineOf(actor), eq(guests.id, id))).limit(1);
    // The id is a guest of another event: nobody's screen sends that.
    if (!mine) throw new Error("this guest is not on this event's list");
    return {};
  });
}

/** Change a party: only the fields sent, so two people correcting one line keep both corrections. One
 *  that was deleted, or whose list was cleared, is NOT brought back. */
export async function saveGuest(eventId: string, guestId: string, change: Partial<GuestFacts>): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  const id = idOf(guestId, "guestId");
  if (!change || typeof change !== "object") throw new Error("change must be an object");
  const read = checked(() => ({
    ...(change.name === undefined ? {} : { name: nameOf(change.name) }),
    ...(change.count === undefined ? {} : { count: countOf(change.count) }),
    ...(change.meal === undefined ? {} : { meal: mealOf(change.meal) }),
    ...(change.note === undefined ? {} : { note: noteOf(change.note) }),
    ...(change.phone === undefined ? {} : { phone: phoneOf(change.phone) }),
  }));
  if ("error" in read) return { error: read.error };
  return writeList(actor, async (tx) => {
    const facts = { ...read, ...(change.groupId === undefined ? {} : { groupId: await ownGroup(tx, actor, change.groupId) }) };
    const changed = await tx.update(guests).set({ ...facts, updatedAt: new Date() }).where(and(mineOf(actor), eq(guests.id, id))).returning({ id: guests.id });
    if (!changed.length) throw new Refused(GONE);
    return {};
  });
}

/** Take `take` people of a party into a line of their own, with no table yet: how a family sits at two
 *  tables (DECIDE 4). The new line is `newId`, minted by the browser. */
export async function splitGuest(eventId: string, guestId: string, take: number, newId: string, name?: string): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  const id = idOf(guestId, "guestId");
  const fresh = idOf(newId, "newId");
  const read = checked(() => (name === undefined ? {} : { name: nameOf(name) }));
  if ("error" in read) return { error: read.error };
  return writeList(actor, async (tx) => {
    const [party] = await tx.select().from(guests).where(and(mineOf(actor), eq(guests.id, id))).limit(1);
    if (!party) throw new Refused(GONE);
    if (typeof take !== "number" || !Number.isInteger(take) || take < 1 || take >= party.count) throw new Refused("אפשר לפצל רק חלק מהאנשים ברשומה");
    await room(tx, actor, 1);
    await tx.update(guests).set({ count: party.count - take, updatedAt: new Date() }).where(and(mineOf(actor), eq(guests.id, id)));
    const added = await tx
      .insert(guests)
      .values({ id: fresh, organizationId: actor.organizationId, eventId: actor.eventId, groupId: party.groupId, name: read.name ?? party.name, count: take, meal: party.meal, note: party.note, phone: party.phone, position: party.position, createdBy: actor.userId })
      .onConflictDoNothing()
      .returning({ id: guests.id });
    if (!added.length) throw new Error("this guest is not on this event's list");
    return {};
  });
}

export async function deleteGuests(eventId: string, ids: string[]): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  const list = idList(ids, "ids");
  return writeList(actor, async (tx) => {
    if (list.length) await tx.delete(guests).where(and(mineOf(actor), inArray(guests.id, list)));
    return {};
  });
}

/** Move parties into a category, or out of every one (null). */
export async function moveGuests(eventId: string, ids: string[], groupId: string | null): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  const list = idList(ids, "ids");
  return writeList(actor, async (tx) => {
    const to = await ownGroup(tx, actor, groupId);
    if (list.length) await tx.update(guests).set({ groupId: to, updatedAt: new Date() }).where(and(mineOf(actor), inArray(guests.id, list)));
    return {};
  });
}

/**
 * Seat parties at a table (`seatAt`: a table's id, or a banquette's placement id), or take them off
 * theirs (null). Several parties fill it in list order and the ones that do not fit stay where they were
 * (`left`); ONE party always sits, over the seats if it must.
 */
export async function seatGuests(eventId: string, ids: string[], seatAt: string | null): Promise<(Written & { seated: string[]; left: string[] }) | SeatingError> {
  const actor = await writingActor(eventId);
  const wanted = new Set(idList(ids, "ids"));
  if (seatAt !== null && (typeof seatAt !== "string" || !seatAt || seatAt.length > 100)) throw new Error("seatAt must be a seat reference");
  // The drawing as it is now: a reference it does not have is never written.
  const index = seatAt === null ? null : unitIndex(await readUnits(actor));
  return writeList(actor, async (tx) => {
    const unit = seatAt === null ? null : index?.get(seatAt);
    if (unit === undefined) throw new Refused("השולחן הזה כבר לא בסקיצה");
    const { guests: all } = await readList(actor, tx);
    const parties = all.filter((g) => wanted.has(g.id));
    if (parties.length === 0) throw new Refused("הרשומות האלה כבר לא ברשימה");
    let seated = parties;
    let left: typeof parties = [];
    if (unit && index) {
      const others = seatedByUnit(all.filter((g) => !wanted.has(g.id)), index).get(unit.id) ?? 0;
      ({ fit: seated, rest: left } = fitParties(parties, unit.seats, others));
    }
    const moving = seated.map((g) => g.id);
    if (moving.length) await tx.update(guests).set({ seatAt: unit?.ref ?? null, updatedAt: new Date() }).where(and(mineOf(actor), inArray(guests.id, moving)));
    return { seated: moving, left: left.map((g) => g.id) };
  });
}

// ── categories and sides ────────────────────────────────────────────────────────────────────────

async function freeName(tx: Tx, actor: SeatingActor, name: string, id: string) {
  const have = await tx.select().from(guestGroups).where(groupsOf(actor)).orderBy(asc(guestGroups.position));
  const key = foldText(name);
  if (have.some((g) => g.id !== id && foldText(g.name) === key)) throw new Refused("כבר יש קבוצה בשם הזה");
  return { have };
}

/** Add a category, under an id the browser minted. A name is one category's in an event. */
export async function addGroup(eventId: string, group: { id: string; name: string; side: number | null }): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  if (!group || typeof group !== "object") throw new Error("group must be an object");
  const id = idOf(group.id, "group.id");
  const side = sideOf(group.side);
  const read = checked(() => ({ name: groupNameOf(group.name) }));
  if ("error" in read) return read;
  const { name } = read;
  return writeList(actor, async (tx) => {
    const { have } = await freeName(tx, actor, name, id);
    // The same add, sent again.
    if (have.some((g) => g.id === id)) return {};
    if (have.length >= MAX_GROUPS) throw new Refused(FULL_OF_GROUPS);
    const added = await tx
      .insert(guestGroups)
      .values({ id, organizationId: actor.organizationId, eventId: actor.eventId, name, side, position: (have[have.length - 1]?.position ?? -1) + 1 })
      .onConflictDoNothing()
      .returning({ id: guestGroups.id });
    if (!added.length) throw new Error("this category is not on this event's list");
    return {};
  });
}

/** Change a category: only what is sent, and never one that was deleted meanwhile. */
export async function saveGroup(eventId: string, groupId: string, change: { name?: string; side?: number | null }): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  const id = idOf(groupId, "groupId");
  if (!change || typeof change !== "object") throw new Error("change must be an object");
  const facts = checked(() => ({ ...(change.name === undefined ? {} : { name: groupNameOf(change.name) }), ...(change.side === undefined ? {} : { side: sideOf(change.side) }) }));
  if ("error" in facts) return { error: facts.error };
  return writeList(actor, async (tx) => {
    if (facts.name !== undefined) await freeName(tx, actor, facts.name, id);
    const mine = and(groupsOf(actor), eq(guestGroups.id, id));
    const hit = Object.keys(facts).length ? await tx.update(guestGroups).set(facts).where(mine).returning({ id: guestGroups.id }) : await tx.select({ id: guestGroups.id }).from(guestGroups).where(mine);
    if (!hit.length) throw new Refused(NO_GROUP);
    return {};
  });
}

/** The category goes; its parties stay on the list, and where they sit, with no category. */
export async function deleteGroup(eventId: string, groupId: string): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  const id = idOf(groupId, "groupId");
  return writeList(actor, async (tx) => {
    await tx.delete(guestGroups).where(and(groupsOf(actor), eq(guestGroups.id, id)));
    return {};
  });
}

/** The categories in this order; one the caller did not know of keeps its place after them. */
export async function reorderGroups(eventId: string, ids: string[]): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  const order = idList(ids, "ids", MAX_GROUPS);
  return writeList(actor, async (tx) => {
    const have = await tx.select({ id: guestGroups.id }).from(guestGroups).where(groupsOf(actor)).orderBy(asc(guestGroups.position));
    const known = new Set(have.map((g) => g.id));
    const next = [...order.filter((id) => known.has(id)), ...have.map((g) => g.id).filter((id) => !order.includes(id))];
    for (const [position, id] of next.entries()) await tx.update(guestGroups).set({ position }).where(and(groupsOf(actor), eq(guestGroups.id, id)));
    return {};
  });
}

export async function setSideLabels(eventId: string, labels: string[]): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  const read = checked(() => ({ sideLabels: sideLabelsOf(labels) }));
  if ("error" in read) return read;
  return writeList(actor, async (tx) => {
    await tx.update(eventSeating).set(read).where(eq(eventSeating.eventId, actor.eventId));
    return {};
  });
}

// ── the end of it: done, locked, gone ───────────────────────────────────────────────────────────

/** The words a notification carries: who, and which event. Never a guest. */
async function namesFor(actor: SeatingActor): Promise<{ actorName?: string; eventLabel?: string }> {
  const [[who], [event]] = await Promise.all([
    actor.userId ? db().select({ name: users.name }).from(users).where(eq(users.id, actor.userId)).limit(1) : Promise.resolve([]),
    db().select({ label: events.clientName }).from(events).where(eq(events.id, actor.eventId)).limit(1),
  ]);
  return { ...(who?.name ? { actorName: who.name } : {}), ...(event?.label ? { eventLabel: event.label } : {}) };
}

const SEND_AGAIN_SECONDS = 10 * 60;

/** Tell these people, except whoever was told of this event in the last ten minutes: a button pressed again
 *  and again rings once. A notice that did not go out gives its ten minutes back. The key is a digest
 *  (lib/db/spend-window.ts). */
async function tellOnce(people: readonly string[], eventId: string, draft: Parameters<typeof notify>[1]): Promise<"told" | "lately" | "failed"> {
  const fresh: { userId: string; key: string }[] = [];
  for (const userId of people) {
    const key = `seating:${createHash("sha256").update(`${eventId}\u0000${userId}`).digest("hex").slice(0, 40)}`;
    if ("ok" in (await spendWindow(key, SEND_AGAIN_SECONDS, 1))) fresh.push({ userId, key });
  }
  if (fresh.length === 0) return "lately";
  if (await notify(fresh.map((f) => f.userId), draft)) return "told";
  for (const { key } of fresh) await forgetWindow(key);
  return "failed";
}

/** "סיימנו": tells the studio, and the linked venue. Nothing changes state: the list stays open until
 *  the studio locks it (DECIDE 7). `told` is false when the studio heard of it minutes ago; `hall` says
 *  how it went with the linked venue, when there is one. */
export async function sendSeating(eventId: string): Promise<{ ok: true; told: boolean; hall?: "told" | "lately" | "failed" } | SeatingError> {
  const actor = await writingActor(eventId);
  const counts = await readCounts(actor);
  if (counts.parties === 0) return { error: "אין עדיין אורחים ברשימה" };
  if (counts.lockedAt) return { error: LOCKED };
  const payload = await namesFor(actor);
  const studio = await tellOnce(await studioRecipients(actor.organizationId, actor.userId), actor.eventId, { kind: "seating.sent", organizationId: actor.organizationId, eventId: actor.eventId, payload });
  // The venue's own bell and its own booking: a notification lives on the recipient's side.
  const [link] = await db()
    .select({ bookingId: eventLinks.venueEventId, venueOrgId: eventLinks.venueOrgId, label: events.clientName })
    .from(eventLinks)
    .innerJoin(events, eq(events.id, eventLinks.venueEventId))
    .where(and(eq(eventLinks.studioEventId, actor.eventId), eq(eventLinks.state, "active")))
    .limit(1);
  const hall = link && (await tellOnce(await studioRecipients(link.venueOrgId), actor.eventId, { kind: "seating.ready", organizationId: link.venueOrgId, eventId: link.bookingId, payload: { eventLabel: link.label } }));
  if (studio === "failed") return { error: "ההודעה לא נשלחה. כדאי לנסות שוב" };
  return { ok: true, told: studio === "told", ...(hall ? { hall } : {}) };
}

async function setLock(eventId: string, locked: boolean): Promise<(Written & { lockedAt: string | null }) | SeatingError> {
  const actor = await managingActor(eventId);
  const done = await writeList(actor, async (tx, header) => {
    if (!!header.lockedAt === locked) return { lockedAt: header.lockedAt?.toISOString() ?? null, moved: false };
    const at = locked ? new Date() : null;
    await tx.update(eventSeating).set({ lockedAt: at, lockedBy: locked ? actor.userId : null }).where(eq(eventSeating.eventId, actor.eventId));
    return { lockedAt: at?.toISOString() ?? null, moved: true };
  });
  if ("error" in done) return done;
  if (done.moved) {
    await notify(await eventClientRecipients(actor.eventId), { kind: locked ? "seating.locked" : "seating.unlocked", organizationId: actor.organizationId, eventId: actor.eventId, payload: await studioWords(actor) });
  }
  return { revision: done.revision, lockedAt: done.lockedAt };
}

/** To a client the event is their own, and the one acting is the studio. */
async function studioWords(actor: SeatingActor): Promise<{ eventLabel?: string }> {
  return { eventLabel: (await namesFor(actor)).eventLabel };
}

export async function lockSeating(eventId: string): Promise<(Written & { lockedAt: string | null }) | SeatingError> {
  return setLock(eventId, true);
}

export async function unlockSeating(eventId: string): Promise<(Written & { lockedAt: string | null }) | SeatingError> {
  return setLock(eventId, false);
}

/** Every trace of the list: guests and categories, the names of the sides, the lock. The header ROW stays, so
 *  `revision` only ever rises: set back to zero it could meet the number an open screen holds, and that
 *  screen would keep showing the deleted names. `typed` is the
 *  number of people the person typed to confirm; a list that has moved since is not deleted. */
export async function clearGuestList(eventId: string, typed: number): Promise<{ ok: true } | SeatingError> {
  const actor = await writingActor(eventId);
  const done = await writeList(actor, async (tx) => {
    const list = await readList(actor, tx);
    const total = people(list.guests);
    if (typed !== total) throw new Refused("המספר לא תואם למספר האורחים ברשימה. כדאי לבדוק שוב");
    await tx.delete(guests).where(mineOf(actor));
    await tx.delete(guestGroups).where(groupsOf(actor));
    await tx.update(eventSeating).set({ sideLabels: [], lockedAt: null, lockedBy: null }).where(and(eq(eventSeating.eventId, actor.eventId), eq(eventSeating.organizationId, actor.organizationId)));
    const [event] = await tx.select({ label: events.clientName }).from(events).where(eq(events.id, actor.eventId)).limit(1);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: "seating.cleared",
      target: { kind: "event", id: actor.eventId },
      summary: `רשימת האורחים נמחקה: ${auditText(event?.label ?? "")} · ${total} אורחים${actor.userId ? ` · ${personToken(actor.userId)}` : ""}`,
      people: await peopleOf(tx, [actor.userId]),
      details: { people: total, parties: list.guests.length },
    });
    return {};
  });
  return "error" in done ? done : { ok: true };
}

/** The event's guest count := the list's, when the designer asks (DECIDE 11). A linked event's count is
 *  the venue's, and is never set from here. */
export async function applyGuestCount(eventId: string): Promise<{ guests: number } | SeatingError> {
  const actor = await managingActor(eventId);
  if ((await readEventFacts(actor)).linked) return { error: "מספר המוזמנים באירוע הזה מגיע מהאולם" };
  const { people: total } = await readCounts(actor);
  if (total === 0) return { error: "אין עדיין אורחים ברשימה" };
  const saved = await patchEvent(actor.eventId, { guests: total });
  return "error" in saved ? saved : { guests: total };
}
