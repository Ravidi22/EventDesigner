// Morning or evening: the half of the day an event takes.
//
// One zone can hold a בר מצווה at ten and a wedding at night, so "is the zone taken" and "is the item
// out" are asked of a PART of a day, never of the day (Ravid, 2026-12-31). The line between them is
// the studio's (`SetupRules.eveningFrom`, 17:00 until it says otherwise). An event with no start time
// counts as evening: that is when most of them are. A venue owner's booking says its slot itself
// (lib/hosting DaySlot), so its "צהריים" is the earlier part whatever its hour.
//
// Pure: `npm run check:day-part`.
import type { DaySlot } from "@/lib/hosting/types";
import type { EventSummary } from "./types";

export type DayPart = "morning" | "evening";

export const DAY_PART_LABEL: Record<DayPart, string> = { morning: "בוקר", evening: "ערב" };

export const DEFAULT_EVENING_FROM = "17:00";

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d/;

/** `time` and `eveningFrom` are "HH:mm" (a Postgres "HH:mm:ss" reads the same). */
export function dayPartOf(time: string | null | undefined, eveningFrom: string = DEFAULT_EVENING_FROM): DayPart {
  if (!time || !CLOCK.test(time)) return "evening";
  return time.slice(0, 5) < (CLOCK.test(eveningFrom) ? eveningFrom.slice(0, 5) : DEFAULT_EVENING_FROM) ? "morning" : "evening";
}

export const slotPart = (slot: DaySlot): DayPart => (slot === "noon" ? "morning" : "evening");

type Placed = Pick<EventSummary, "id" | "date" | "zoneIds" | "archived" | "lostAt">;

export interface ZoneClashes {
  /** Every event that shares a zone, a day and a part of it with another. */
  ids: ReadonlySet<string>;
  /** Per day, the most crowded zone: how many events, and when. */
  byDate: ReadonlyMap<string, { part: DayPart; count: number }>;
}

/** Two live events in one zone in one part of one day. A warning, never a refusal. `counts` leaves out
 *  what no longer holds its date (a booking's lapsed option). `zones`: those an event is held in
 *  (lib/venues/zone-colour.ts withColours); a shared kitchen is no clash. */
export function zoneClashes<E extends Placed>(events: readonly E[], partOf: (e: E) => DayPart, zones: ReadonlySet<string>, counts: (e: E) => boolean = () => true): ZoneClashes {
  const held = new Map<string, E[]>();
  for (const e of events) {
    if (!e.date || e.archived || e.lostAt || !counts(e)) continue;
    for (const z of new Set(e.zoneIds)) {
      if (!zones.has(z)) continue;
      const key = `${e.date}|${partOf(e)}|${z}`;
      held.set(key, [...(held.get(key) ?? []), e]);
    }
  }
  const ids = new Set<string>();
  const byDate = new Map<string, { part: DayPart; count: number }>();
  for (const [key, list] of held) {
    if (list.length < 2) continue;
    const [date, part] = key.split("|") as [string, DayPart];
    for (const e of list) ids.add(e.id);
    if (list.length > (byDate.get(date)?.count ?? 0)) byDate.set(date, { part, count: list.length });
  }
  return { ids, byDate };
}

/** A day's events in the order they happen: by hour, and those with none last in their part. */
export function byDayOrder<E extends Pick<EventSummary, "time">>(partOf: (e: E) => DayPart): (a: E, b: E) => number {
  const key = (e: E) => (partOf(e) === "morning" ? "0" : "1") + (e.time || "99");
  return (a, b) => key(a).localeCompare(key(b));
}
