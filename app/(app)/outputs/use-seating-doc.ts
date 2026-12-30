"use client";
// What the הושבה document prints (EVE-213, spec §4.5): the event's guest list over the drawing this
// screen has open. A crew member gets the same tables with their counts and no names (DECIDE 2).
import { useCallback, useEffect, useMemo, useState } from "react";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { fetchGuestList, fetchSeatedCounts } from "@/lib/seating/actions";
import { countsSheet, entranceList, seatingSheet, type EntranceList, type SeatingSheet } from "@/lib/seating/sheets";
import type { SortBy } from "@/lib/seating/sort";
import { seatedByUnit, seatingTotals, seatingUnits, unitIndex, unitsInOrder, type SeatingUnit } from "@/lib/seating/units";
import { seatLookups } from "@/lib/studio/catalog-resolver";

export interface SeatingDoc {
  /** In the order the sheets print them. */
  units: SeatingUnit[];
  sheet: SeatingSheet;
  /** Null for a crew member. */
  entrance: ((by: SortBy) => EntranceList) | null;
  people: number;
  waiting: number;
  /** The list's, for a file made of these pages. */
  revision: number;
}

type Read = { eventId: string; guests: Awaited<ReturnType<typeof fetchGuestList>> | null; counts: Awaited<ReturnType<typeof fetchSeatedCounts>> | null; failed?: boolean };

/** `null` while it is read, "failed" when it could not be. `doc` is null until the drawing and the catalog are in. */
export function useSeatingDoc(eventId: string | undefined, names: boolean, doc: DesignDocumentContent | null): { doc: SeatingDoc | "failed" | null; again: () => void } {
  const [read, setRead] = useState<Read | null>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    const list = names ? fetchGuestList(eventId).then((guests) => ({ eventId, guests, counts: null })) : fetchSeatedCounts(eventId).then((counts) => ({ eventId, guests: null, counts }));
    list.then(
      (r) => live && setRead(r),
      () => live && setRead({ eventId, guests: null, counts: null, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [eventId, names, asked]);
  const made = useMemo(() => {
    if (!read || !doc || read.eventId !== eventId) return null;
    if (read.failed) return "failed" as const;
    const units = seatingUnits(doc, seatLookups.benchOf);
    const index = unitIndex(units);
    const parties = read.guests?.guests ?? Object.entries(read.counts?.byRef ?? {}).map(([seatAt, count]) => ({ seatAt, count }));
    const seated = seatedByUnit(parties, index);
    const totals = seatingTotals(parties, index);
    const people = read.counts?.people ?? totals.people;
    const list = read.guests;
    return {
      units: unitsInOrder(units, seated),
      sheet: list ? seatingSheet(list.guests, list.groups, units) : countsSheet(units, seated, people),
      entrance: list ? (by: SortBy) => entranceList(list.guests, units, by) : null,
      people,
      waiting: people - totals.seated,
      revision: (read.guests ?? read.counts)?.revision ?? 0,
    };
  }, [read, doc, eventId]);
  return { doc: made, again: useCallback(() => setAsked((n) => n + 1), []) };
}
