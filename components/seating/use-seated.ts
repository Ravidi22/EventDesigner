"use client";
// How many of an event's guests sit at each unit of a drawing, for the surfaces that print `n/seats` and
// hold no names: the studio's canvas and the client's sketch (EVE-213, spec §2.4). Null for an event with
// no guest list, and then everything reads the typed numbers, as before.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { BenchLookup } from "@/lib/design-document/bench";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { fetchSeatedCounts } from "@/lib/seating/actions";
import { countsReader, withSeated } from "@/lib/seating/units";
import type { SeatedCounts } from "@/lib/seating/view";

const EVERY_MS = 60_000;
/** How long a question waits for the count as it is now, before the last one read will do. */
const FRESH_MS = 2_500;

export interface Seated {
  /** Unit id (a table's, a block's, a banquette's) → people there. */
  byUnit: ReadonlyMap<string, number>;
  /** People whose table is one of these: what taking them out of the drawing leaves without a table. */
  peopleAt: (ids: Iterable<string>) => number;
  /** The drawing with these counts in place of the typed ones. For drawing only, never saved. */
  drawn: <D extends DesignDocumentContent>(doc: D) => D;
  /** The same for ANOTHER drawing of this event (a client's proposal merged in), whose tables may not
   *  be this one's. */
  drawnIn: <D extends DesignDocumentContent>(other: D) => D;
  /** `peopleAt` as it is this moment: the couple may be seating while a table is being deleted. */
  peopleAtNow: (ids: Iterable<string>) => Promise<number>;
}

const at = (counts: SeatedCounts, ids: Iterable<string>) => [...new Set(ids)].reduce((n, id) => n + (counts.byRef[id] ?? 0), 0);

/** The SAME object while nothing it says changed, so a drag on the canvas does not redraw what reads it. */
export function useSeated(eventId: string | null, doc: DesignDocumentContent, benchOf: BenchLookup): Seated | null {
  const [read, setRead] = useState<{ eventId: string; counts: SeatedCounts } | null>(null);
  const take = useCallback((id: string, counts: SeatedCounts) => setRead((was) => (was?.eventId === id && was.counts.revision === counts.revision ? was : { eventId: id, counts })), []);
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      fetchSeatedCounts(eventId).then(
        (counts) => live && take(eventId, counts),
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
  }, [eventId, take]);

  const counts = read && read.eventId === eventId && read.counts.parties > 0 ? read.counts : null;
  const { tables, placements } = doc;
  const [reader] = useState(countsReader);
  const answer = useMemo(
    () => (counts ? reader({ ...doc, tables, placements }, benchOf, counts.byRef) : null),
    // The rest of the document says nothing about who sits where.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [counts, tables, placements, benchOf, reader],
  );
  return useMemo(() => {
    if (!counts || !answer || !eventId) return null;
    return {
      byUnit: answer.byUnit,
      peopleAt: (ids) => at(counts, ids),
      drawn: (d) => withSeated(d, answer.byUnit, answer.units),
      drawnIn: (d) => {
        const own = countsReader()(d, benchOf, counts.byRef);
        return withSeated(d, own.byUnit, own.units);
      },
      peopleAtNow: async (ids) => {
        const late = new Promise<null>((done) => setTimeout(() => done(null), FRESH_MS));
        const fresh = await Promise.race([fetchSeatedCounts(eventId).catch(() => null), late]);
        if (!fresh) return at(counts, ids);
        take(eventId, fresh);
        return at(fresh, ids);
      },
    };
  }, [counts, answer, eventId, benchOf, take]);
}
