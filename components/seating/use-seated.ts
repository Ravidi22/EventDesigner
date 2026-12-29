"use client";
// How many of an event's guests sit at each unit of a drawing, for the surfaces that print `n/seats` and
// hold no names: the studio's canvas and the client's sketch (EVE-213, spec §2.4). Null for an event with
// no guest list, and then everything reads the typed numbers, as before.
import { useEffect, useMemo, useState } from "react";
import type { BenchLookup } from "@/lib/design-document/bench";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { fetchSeatedCounts } from "@/lib/seating/actions";
import { seatedByUnit, seatingUnits, unitIndex, withSeated } from "@/lib/seating/units";
import type { SeatedCounts } from "@/lib/seating/view";

const EVERY_MS = 60_000;

export interface Seated {
  /** Unit id (a table's, a block's, a banquette's) → people there. */
  byUnit: ReadonlyMap<string, number>;
  /** People whose table is one of these: what taking them out of the drawing leaves without a table. */
  peopleAt: (ids: Iterable<string>) => number;
  /** The drawing with these counts in place of the typed ones. For drawing only, never saved. */
  drawn: <D extends DesignDocumentContent>(doc: D) => D;
}

export function useSeated(eventId: string | null, doc: DesignDocumentContent, benchOf: BenchLookup): Seated | null {
  const [read, setRead] = useState<{ eventId: string; counts: SeatedCounts } | null>(null);
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      fetchSeatedCounts(eventId).then(
        (counts) => live && setRead((was) => (was?.eventId === eventId && was.counts.revision === counts.revision ? was : { eventId, counts })),
        () => {}, // The next one asks again; meanwhile the last count stands.
      );
    };
    ask();
    const timer = setInterval(ask, EVERY_MS);
    window.addEventListener("focus", ask);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", ask);
    };
  }, [eventId]);

  const counts = read && read.eventId === eventId && read.counts.parties > 0 ? read.counts : null;
  const { tables, placements } = doc;
  return useMemo(() => {
    if (!counts) return null;
    const units = seatingUnits({ ...doc, tables, placements }, benchOf);
    const byUnit = seatedByUnit(Object.entries(counts.byRef).map(([seatAt, count]) => ({ seatAt, count })), unitIndex(units));
    return {
      byUnit,
      peopleAt: (ids) => [...new Set(ids)].reduce((n, id) => n + (counts.byRef[id] ?? 0), 0),
      drawn: (d) => withSeated(d, byUnit, units),
    };
    // The rest of the document says nothing about who sits where.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counts, tables, placements, benchOf]);
}
