// Whether an event has a guest list: yes or no, and how many people, and nothing of what is on it (EVE-213). A module of its own,
// so what asks only this (the filter of a client's proposal) has no way to a name: `check:guest-boundary`.
//
// ⚠ A PLAIN module, never "use server": it takes an event and its business and trusts them.
import { and, eq, sum } from "drizzle-orm";
import { db } from "@/lib/db";
import { guests } from "@/lib/db/schema";

/** THE RULE (spec §2.4): an event has a guest list when it has a party. */
export async function hasGuestList(e: { organizationId: string; eventId: string }): Promise<boolean> {
  const [row] = await db().select({ id: guests.id }).from(guests).where(and(eq(guests.eventId, e.eventId), eq(guests.organizationId, e.organizationId))).limit(1);
  return !!row;
}

/** The people on the list, null with no list: the number of guests goes by the list once there is one. */
export async function guestsListed(e: { organizationId: string; eventId: string }): Promise<number | null> {
  const [row] = await db().select({ n: sum(guests.count) }).from(guests).where(and(eq(guests.eventId, e.eventId), eq(guests.organizationId, e.organizationId)));
  return Number(row?.n) || null;
}
