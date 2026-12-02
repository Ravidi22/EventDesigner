// What /production shows of the runway, decided apart from the screen so the pending view and the
// loaded one agree (spec 2026-11-29 §6): which rows a `?venue=` question keeps, the counts the lane
// badges show over them, and the lane the screen opens on.
import type { LaneId, Runway, RunwayRow } from "./runway";

export interface ScopedRunway {
  rows: readonly RunwayRow[];
  counts: Record<LaneId, number>;
  needsAttention: number;
}

/** The whole book, or — `?venue=`, asked when deleting a venue was refused — only what is still on
 *  that property, with every count taken from those rows so the badges and the list agree. */
export function scopeRunway(runway: Runway, venueId?: string): ScopedRunway {
  if (!venueId) return { rows: runway.rows, counts: runway.counts, needsAttention: runway.needsAttention };
  const rows = runway.rows.filter((r) => r.event.venueId === venueId);
  const counts: Record<LaneId, number> = { production: 0, proposal: 0, early: 0, closed: 0 };
  for (const r of rows) counts[r.lane]++;
  return { rows, counts, needsAttention: rows.filter((r) => r.alert).length };
}

const LANE_ORDER: readonly LaneId[] = ["production", "proposal", "early", "closed"];

/** The lane the screen opens on: the first with anything in it, in the filter bar's order — a screen
 *  that opens on "0" looks broken. Nothing anywhere opens on production, whose empty state teaches.
 *  A DEFAULT, applied once when the runway first lands — never tracked, so confirming the last
 *  event in a lane cannot yank the view out from under the click that did it. */
export function openingLane(counts: Record<LaneId, number>): LaneId {
  return LANE_ORDER.find((lane) => counts[lane] > 0) ?? "production";
}

/** The rows a lane (or "needs attention") and a search show — filter only, never a sort: the runway
 *  arrives chronological and stays so (see the note on `Runway.rows`). The bar counts them and the
 *  list draws them, so the two are worked out once, in the screen's outer frame. */
export function visibleRows(rows: readonly RunwayRow[], filter: LaneId | "attention", query: string): readonly RunwayRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    const inFilter = filter === "attention" ? Boolean(r.alert) : r.lane === filter;
    if (!inFilter) return false;
    return !q || `${r.event.clientName} ${r.event.zonesLabel}`.toLowerCase().includes(q);
  });
}
