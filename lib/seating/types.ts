// The guest list's shapes (EVE-213; spec docs/superpowers/specs/2026-12-28-seating-design.md).
//
// A PARTY (רשומה) is one line of the list as the couple thinks of it: "דני ורותי לוי (2)". A GROUP
// (קבוצה) is the couple's category, on one of the event's two SIDES or shared. A party is seated by
// pointing at a seating unit of the designer's CURRENT drawing (`seatAt`, ./units.ts); how many sit at
// a table is always the sum of its parties, never typed.
//
// PURE. Safe in a client component.
import type { SpecialMeal } from "@/lib/hosting/types";

export type SideNo = 1 | 2;

export const MAX_GUESTS = 2000;
export const MAX_GROUPS = 100;
export const MAX_COUNT = 30;
export const MAX_NAME = 120;
export const MAX_GROUP_NAME = 60;
export const MAX_NOTE = 300;
export const MAX_SIDE_NAME = 40;

export interface Guest {
  id: string;
  groupId: string | null;
  name: string;
  /** People in the party. */
  count: number;
  /** A seating-unit reference: a table's id (for a block, any member's) or a banquette's placement id. */
  seatAt: string | null;
  meal: SpecialMeal | null;
  note: string;
  /** "050-1234567", or "" (none, or the reader may not see it: `SeatingView.phones`). */
  phone: string;
  position: number;
}

export interface GuestGroup {
  id: string;
  name: string;
  /** Null = shared ("משותף"). */
  side: SideNo | null;
  position: number;
}

export type SeatingSide = "studio" | "client" | "venue";

/** Every role at the linked hall reads the names, its crew too (spec §4.1): the people who seat the guests
 *  at the door are the hall's crew. `false` here closes it to them, as the studio's own crew is (DECIDE 2),
 *  and takes the link out of their booking. ./access.ts is what refuses. */
export const HALL_CREW_READS_NAMES: boolean = true;

/** The two sides as they print: the event's own names, or "צד א׳" / "צד ב׳" until it names them. */
export function sideName(labels: readonly string[], side: SideNo): string {
  return labels[side - 1]?.trim() || (side === 1 ? "צד א׳" : "צד ב׳");
}

/** What the two sides are offered as, by the event's type. */
export function sideSuggestions(eventType: string | undefined): readonly [string, string] {
  if (/ברית|בר.?מצוו?ה|בת.?מצוו?ה|יום הולדת|בריתה/.test(eventType ?? "")) return ["צד אמא", "צד אבא"];
  return ["צד הכלה", "צד החתן"];
}

/** People, not parties. */
export const people = (guests: readonly Pick<Guest, "count">[]): number => guests.reduce((n, g) => n + g.count, 0);
