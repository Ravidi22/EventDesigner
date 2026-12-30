// The guest list (EVE-213): names of people who never signed up for anything, reachable from three
// sides. So the outsider changes with the case: B's studio, a client of B's event, and B's hall, each
// with A's event. The controls are A's owner, A's client and the hall A's event is linked to.
//
// The cases that END something run last, when A's client has been unshared and the hall unlinked: those
// are the studio's.
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  addGroup,
  addGuest,
  applyGuestCount,
  clearGuestList,
  deleteGroup,
  deleteGuests,
  exportGuestsCsv,
  fetchGuestList,
  fetchHallMeals,
  fetchHallSeating,
  fetchSeatedCounts,
  fetchSeating,
  fetchSeatingPlan,
  fetchSeatingStamp,
  importGuests,
  lockSeating,
  moveGuests,
  reorderGroups,
  saveGroup,
  saveGuest,
  seatGuests,
  sendSeating,
  setSideLabels,
  splitGuest,
  unlockSeating,
} from "@/lib/seating/actions";
import type { Cases } from "./types";

const refused = (r: unknown) => r instanceof Error;
/** The list's people now, so a clear is refused for WHO asks and not for a wrong number. */
async function peopleOn(eventId: string): Promise<number> {
  const rows = (await db().execute(sql`select coalesce(sum(count), 0)::int as n from guests where event_id = ${eventId}`)) as unknown as { n: number }[];
  return rows[0]?.n ?? 0;
}

export const SEATING_CASES: Cases = {
  "lib/seating/actions.ts#fetchSeating": { as: "venueB", call: (a) => fetchSeating(a.linkedEventId) },
  // Numbers with no id or name in them: another hall gets nothing at all.
  "lib/seating/actions.ts#fetchHallMeals": { as: "venueB", call: (a) => fetchHallMeals(a.bookingEventId), expect: (r) => r === null },
  "lib/seating/actions.ts#fetchHallSeating": { as: "venueB", call: (a) => fetchHallSeating(a.bookingEventId) },
  "lib/seating/actions.ts#fetchGuestList": { as: "clientB", call: (a) => fetchGuestList(a.eventId) },
  "lib/seating/actions.ts#fetchSeatingPlan": { as: "venueB", call: (a) => fetchSeatingPlan(a.linkedEventId), expect: (r) => !JSON.stringify(r ?? null).includes("סטודיו א") },
  // No id and no name in the answer: an outsider gets a refusal (the stamp's is null), never a number.
  "lib/seating/actions.ts#fetchSeatingStamp": { as: "clientB", call: (a) => fetchSeatingStamp(a.eventId), expect: (r) => r === null },
  "lib/seating/actions.ts#fetchSeatedCounts": { call: (a) => fetchSeatedCounts(a.eventId), expect: refused },
  "lib/seating/actions.ts#exportGuestsCsv": { as: "venueB", call: (a) => exportGuestsCsv(a.linkedEventId) },
  "lib/seating/actions.ts#importGuests": { as: "clientB", call: (a) => importGuests(a.draftEventId, [{ name: "B was here", count: 1, group: null, side: null, meal: null, note: "", update: null }]) },
  "lib/seating/actions.ts#addGuest": { as: "clientB", call: (a) => addGuest(a.draftEventId, { id: crypto.randomUUID(), name: "B was here", count: 4, groupId: null }) },
  "lib/seating/actions.ts#saveGuest": { as: "clientB", call: (a) => saveGuest(a.draftEventId, a.clientGuestId, { name: "B was here", count: 4, groupId: null }) },
  "lib/seating/actions.ts#splitGuest": { call: (a) => splitGuest(a.eventId, a.guestId, 1, crypto.randomUUID()) },
  "lib/seating/actions.ts#moveGuests": { as: "clientB", call: (a) => moveGuests(a.draftEventId, [a.clientGuestId], a.clientGroupId) },
  "lib/seating/actions.ts#seatGuests": { as: "clientB", call: (a) => seatGuests(a.draftEventId, [a.clientGuestId], "t-1") },
  "lib/seating/actions.ts#addGroup": { as: "clientB", call: (a) => addGroup(a.draftEventId, { id: crypto.randomUUID(), name: "B was here too", side: null }) },
  "lib/seating/actions.ts#saveGroup": { as: "clientB", call: (a) => saveGroup(a.draftEventId, a.clientGroupId, { name: "B was here", side: 2 }) },
  "lib/seating/actions.ts#reorderGroups": { call: (a) => reorderGroups(a.eventId, [a.guestGroupId]) },
  "lib/seating/actions.ts#setSideLabels": { as: "clientB", call: (a) => setSideLabels(a.draftEventId, ["B was here"]) },
  "lib/seating/actions.ts#sendSeating": { as: "clientB", call: (a) => sendSeating(a.draftEventId) },
  // An event with nothing else to write: a lock would refuse A's own client in the control.
  "lib/seating/actions.ts#lockSeating": { call: (a) => lockSeating(a.discardEventId) },
  "lib/seating/actions.ts#unlockSeating": { call: (a) => unlockSeating(a.discardEventId) },
  "lib/seating/actions.ts#applyGuestCount": { call: (a) => applyGuestCount(a.eventId) },
  "lib/seating/actions.ts#deleteGuests": { call: (a) => deleteGuests(a.eventId, [a.spareGuestId]) },
  "lib/seating/actions.ts#deleteGroup": { call: (a) => deleteGroup(a.eventId, a.guestGroupId) },
  "lib/seating/actions.ts#clearGuestList": { call: async (a) => clearGuestList(a.eventId, await peopleOn(a.eventId)) },
};
