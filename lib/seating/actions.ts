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
import { spendWindow } from "@/lib/db/spend-window";
import { eventLinks, eventSeating, events, guestGroups, guests, users } from "@/lib/db/schema";
import { designerHallSketch, linkRowOf } from "@/lib/event-links/reads";
import { requireVenueActor } from "@/lib/hosting/guard";
import { patchEvent } from "@/lib/events/actions";
import { eventClientRecipients, notify, studioRecipients } from "@/lib/notifications/write";
import { managingActor, namesActor, seatingActor, writingActor, type SeatingActor } from "./access";
import { assignGroups, assignSides } from "./import-plan";
import { countOf, groupNameOf, idList, idOf, importRowsOf, mealOf, nameOf, noteOf, Refused, sideLabelsOf, sideOf } from "./input";
import { readCounts, readEventFacts, readList, readStamp, readUnits } from "./reads";
import type { SpecialMeal } from "@/lib/hosting/types";
import { guestRows, mealsOf } from "./sheets";
import { foldName, foldText } from "./sort";
import { MAX_GROUPS, MAX_GUESTS, people } from "./types";
import { fitParties, seatedByUnit, unitIndex } from "./units";
import type { SeatedCounts, SeatingError, SeatingList, SeatingPlan, SeatingStamp, SeatingView } from "./view";
import { LOCKED, type Tx, withoutValues, writeList } from "./write";

type Written = { revision: number };
type GuestFacts = { name: string; count: number; groupId: string | null; meal?: string | null; note?: string };
const GONE = "הרשומה כבר לא קיימת";
const NO_GROUP = "הקבוצה כבר לא קיימת";

const mineOf = (a: SeatingActor) => and(eq(guests.eventId, a.eventId), eq(guests.organizationId, a.organizationId));
const groupsOf = (a: SeatingActor) => and(eq(guestGroups.eventId, a.eventId), eq(guestGroups.organizationId, a.organizationId));

// ── reading ─────────────────────────────────────────────────────────────────────────────────────

export async function fetchSeating(eventId: string): Promise<SeatingView> {
  const actor = await namesActor(eventId);
  const [event, list] = await Promise.all([readEventFacts(actor), readList(actor)]);
  return { eventId: actor.eventId, side: actor.side, mayWrite: actor.write, canManage: actor.manage, event, list };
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
  return `\uFEFF${guestRows(list.guests, list.groups, units, list.sideLabels)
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
 * party already on the list (its count always; a category, a meal and a note only when the line has one);
 * every other line is a new party. Nothing is ever deleted by a paste (DECIDE 5).
 *
 * Sent twice, it lands once: a new line comes with its id. And a new line whose name is on the list by
 * now (two people pasted the same list, side by side) is not added unless the person asked for another
 * of that name (`again`); `already` counts both.
 */
export async function importGuests(eventId: string, rows: unknown): Promise<(Written & { added: number; updated: number; already: number; sidesLost: string[] }) | SeatingError> {
  const actor = await writingActor(eventId);
  const done = await writeList(actor, async (tx, header) => {
    const sent = importRowsOf(rows);
    if (sent.length === 0) throw new Refused("לא נבחרו רשומות לייבוא");
    const present = await tx.select({ id: guests.id, name: guests.name }).from(guests).where(mineOf(actor));
    const ids = new Set(present.map((g) => g.id));
    const names = new Set(present.map((g) => foldName(g.name)));
    const lines = sent.filter((l) => l.update || !((l.id && ids.has(l.id)) || (!l.again && names.has(foldName(l.name)))));
    const already = sent.length - lines.length;
    if (lines.length === 0) return { added: 0, updated: 0, already, sidesLost: [] };
    const have = await tx.select().from(guestGroups).where(groupsOf(actor)).orderBy(asc(guestGroups.position));
    const { labels, sideOf: sideFor, lost } = assignSides(header.sideLabels, lines.map((l) => l.side));
    const placed = lines.map((l) => ({ ...l, sideNo: sideFor(l.side) }));
    const { created, groupOf } = assignGroups(have, placed.map((l) => ({ group: l.group, side: l.sideNo })), labels, () => crypto.randomUUID());
    if (have.length + created.length > MAX_GROUPS) throw new Refused(`רשימה יכולה להכיל עד ${MAX_GROUPS} קבוצות`);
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
      position: first + i,
      createdBy: actor.userId,
    }));
    // In slices: a row is nine parameters, and Postgres takes 65,535 in one statement.
    let added = 0;
    for (let i = 0; i < values.length; i += 500) added += (await tx.insert(guests).values(values.slice(i, i + 500)).onConflictDoNothing().returning({ id: guests.id })).length;
    let updated = 0;
    for (const l of placed) {
      if (!l.update) continue;
      const groupId = groupOf(l.group, l.sideNo);
      const hit = await tx
        .update(guests)
        .set({ ...(l.count === null ? {} : { count: l.count }), ...(groupId ? { groupId } : {}), ...(l.meal ? { meal: l.meal } : {}), ...(l.note ? { note: l.note } : {}), updatedAt: new Date() })
        .where(and(mineOf(actor), eq(guests.id, l.update)))
        .returning({ id: guests.id });
      if (!hit.length) throw new Refused("אחת הרשומות לעדכון נמחקה בינתיים. כדאי להדביק שוב");
      updated += 1;
    }
    return { added, updated, already: already + adding.length - added, sidesLost: lost };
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
  return writeList(actor, async (tx) => {
    const facts = { name: nameOf(guest.name), count: countOf(guest.count), groupId: await ownGroup(tx, actor, guest.groupId), meal: mealOf(guest.meal), note: noteOf(guest.note) };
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
  return writeList(actor, async (tx) => {
    const facts = {
      ...(change.name === undefined ? {} : { name: nameOf(change.name) }),
      ...(change.count === undefined ? {} : { count: countOf(change.count) }),
      ...(change.groupId === undefined ? {} : { groupId: await ownGroup(tx, actor, change.groupId) }),
      ...(change.meal === undefined ? {} : { meal: mealOf(change.meal) }),
      ...(change.note === undefined ? {} : { note: noteOf(change.note) }),
    };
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
  return writeList(actor, async (tx) => {
    const [party] = await tx.select().from(guests).where(and(mineOf(actor), eq(guests.id, id))).limit(1);
    if (!party) throw new Refused(GONE);
    if (typeof take !== "number" || !Number.isInteger(take) || take < 1 || take >= party.count) throw new Refused("אפשר לפצל רק חלק מהאנשים ברשומה");
    await room(tx, actor, 1);
    await tx.update(guests).set({ count: party.count - take, updatedAt: new Date() }).where(and(mineOf(actor), eq(guests.id, id)));
    const added = await tx
      .insert(guests)
      .values({ id: fresh, organizationId: actor.organizationId, eventId: actor.eventId, groupId: party.groupId, name: name === undefined ? party.name : nameOf(name), count: take, meal: party.meal, note: party.note, position: party.position, createdBy: actor.userId })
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

async function freeName(tx: Tx, actor: SeatingActor, value: unknown, id: string) {
  const name = groupNameOf(value);
  const have = await tx.select().from(guestGroups).where(groupsOf(actor)).orderBy(asc(guestGroups.position));
  if (have.some((g) => g.id !== id && foldText(g.name) === foldText(name))) throw new Refused("כבר יש קבוצה בשם הזה");
  return { name, have };
}

/** Add a category, under an id the browser minted. A name is one category's in an event. */
export async function addGroup(eventId: string, group: { id: string; name: string; side: number | null }): Promise<Written | SeatingError> {
  const actor = await writingActor(eventId);
  if (!group || typeof group !== "object") throw new Error("group must be an object");
  const id = idOf(group.id, "group.id");
  const side = sideOf(group.side);
  return writeList(actor, async (tx) => {
    const { name, have } = await freeName(tx, actor, group.name, id);
    // The same add, sent again.
    if (have.some((g) => g.id === id)) return {};
    if (have.length >= MAX_GROUPS) throw new Refused(`רשימה יכולה להכיל עד ${MAX_GROUPS} קבוצות`);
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
  return writeList(actor, async (tx) => {
    const facts = { ...(change.name === undefined ? {} : { name: (await freeName(tx, actor, change.name, id)).name }), ...(change.side === undefined ? {} : { side: sideOf(change.side) }) };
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
  return writeList(actor, async (tx) => {
    await tx.update(eventSeating).set({ sideLabels: sideLabelsOf(labels) }).where(eq(eventSeating.eventId, actor.eventId));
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

/** Of these people, the ones nobody told "the seating is ready" of this event in the last ten minutes:
 *  a button pressed again and again rings once. The key is a digest (lib/db/spend-window.ts). */
async function notToldLately(people: readonly string[], eventId: string): Promise<string[]> {
  const out: string[] = [];
  for (const userId of people) {
    const key = `seating:${createHash("sha256").update(`${eventId}\u0000${userId}`).digest("hex").slice(0, 40)}`;
    if ("ok" in (await spendWindow(key, SEND_AGAIN_SECONDS, 1))) out.push(userId);
  }
  return out;
}

/** "סיימנו": tells the studio, and the linked venue. Nothing changes state: the list stays open until
 *  the studio locks it (DECIDE 7). */
export async function sendSeating(eventId: string): Promise<{ ok: true } | SeatingError> {
  const actor = await writingActor(eventId);
  const counts = await readCounts(actor);
  if (counts.parties === 0) return { error: "אין עדיין אורחים ברשימה" };
  if (counts.lockedAt) return { error: LOCKED };
  const payload = await namesFor(actor);
  await notify(await notToldLately(await studioRecipients(actor.organizationId, actor.userId), actor.eventId), { kind: "seating.sent", organizationId: actor.organizationId, eventId: actor.eventId, payload });
  // The venue's own bell and its own booking: a notification lives on the recipient's side.
  const [link] = await db()
    .select({ bookingId: eventLinks.venueEventId, venueOrgId: eventLinks.venueOrgId, label: events.clientName })
    .from(eventLinks)
    .innerJoin(events, eq(events.id, eventLinks.venueEventId))
    .where(and(eq(eventLinks.studioEventId, actor.eventId), eq(eventLinks.state, "active")))
    .limit(1);
  if (link) await notify(await notToldLately(await studioRecipients(link.venueOrgId), actor.eventId), { kind: "seating.ready", organizationId: link.venueOrgId, eventId: link.bookingId, payload: { eventLabel: link.label } });
  return { ok: true };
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
