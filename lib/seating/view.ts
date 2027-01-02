// What the seating screen is handed (EVE-213): the list, and apart from it the drawing it is seated on.
// The two move on their own clocks, so each is fetched when ITS stamp moves (`SeatingStamp`).
//
// PURE types. Safe in a client component.
import type { HallSketch } from "@/lib/event-links/types";
import type { Guest, GuestGroup, SeatingSide } from "./types";

export interface SeatingList {
  revision: number;
  sideLabels: string[];
  /** ISO, or null while the client may still edit. */
  lockedAt: string | null;
  groups: GuestGroup[];
  /** In list order: by category, then as entered. */
  guests: Guest[];
}

export interface SeatingView {
  eventId: string;
  side: SeatingSide;
  /** The person may write, a lock aside: false for a client who only views, and for the venue. */
  mayWrite: boolean;
  /** Phone numbers are in the list for this person. */
  phones: boolean;
  /** May lock, unlock and set the event's guest count: the studio's owner and designers. */
  canManage: boolean;
  event: {
    title: string;
    date: string;
    eventType?: string;
    /** The event's own guest count. */
    guests: number;
    /** A linked venue holds that count, so it is never set from the list (DECIDE 11). */
    linked: boolean;
    /** The linked venue closed its final count. A hint; it locks nothing (DECIDE 7). */
    finalClosed: boolean;
  };
  list: SeatingList;
}

/** …and may write NOW: the lock is the client's, never the studio's. */
export function canEditSeating(view: Pick<SeatingView, "side" | "mayWrite" | "list">): boolean {
  return view.mayWrite && !(view.side === "client" && view.list.lockedAt);
}

export type SeatingPlan = HallSketch;

/** What an open screen polls: cheap, and enough to know which half to fetch again. */
export interface SeatingStamp {
  revision: number;
  /** ISO of the designer's drawing, or null before one. */
  drawingAt: string | null;
}

/** For the surfaces that print `n/seats` and must not hold a name (the studio's canvas, the crew, the
 *  event drawer, the client's sketch). */
export interface SeatedCounts {
  revision: number;
  people: number;
  parties: number;
  /** Of `people`, the ones whose table is in the drawing. */
  seated: number;
  lockedAt: string | null;
  /** Seat reference → people there. A reference the drawing no longer has is among them. */
  byRef: Record<string, number>;
}

export type SeatingError = { error: string };
