"use client";

import { useMemo } from "react";
import { byDayOrder, zoneClashes, type DayPart } from "@/lib/events/day-part";
import type { EventSummary } from "@/lib/events/types";
import type { ColouredZone } from "@/lib/venues/zone-colour";
import type { EventLook } from "./calendar-cards";

/** What colours the calendar's events by where they are held. */
export interface CalendarZones {
  /** Every zone the business's events may stand in, with the colour it wears (lib/venues/zone-colours-read.ts). */
  zones: ColouredZone[];
  /** Morning or evening: a studio reads the hour, a venue owner's booking says its slot. */
  partOf: (e: EventSummary) => DayPart;
  /** The venue on screen. With no zone drawn in it there is nothing to colour by, and the cards keep
   *  the status's ground. */
  venueId: string | null | undefined;
}

/** The look of every event with its zones, its half of the day and its clash, for the grid, the day's
 *  list and the phone alike. */
export function useZoneLook(events: EventSummary[], where: CalendarZones | undefined, lookOf: (e: EventSummary) => EventLook) {
  const byId = useMemo(() => new Map((where?.zones ?? []).map((z) => [z.id, z])), [where?.zones]);
  const coloured = !!where && where.zones.some((z) => z.venueId === where.venueId);
  const clashes = where ? zoneClashes(events, where.partOf, new Set(byId.keys()), (e) => !lookOf(e).struck) : undefined;
  return {
    lookOf: (e: EventSummary): EventLook => {
      const look = lookOf(e);
      if (!where) return look;
      const zones = e.zoneIds.flatMap((id) => byId.get(id) ?? []);
      return { ...look, part: where.partOf(e), zones: coloured || zones.length > 0 ? zones : undefined, clash: clashes?.ids.has(e.id) };
    },
    clashOn: (iso: string) => clashes?.byDate.get(iso),
    inOrder: (list: EventSummary[]) => (where ? [...list].sort(byDayOrder(where.partOf)) : list),
  };
}
