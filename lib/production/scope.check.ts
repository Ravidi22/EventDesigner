// npm run check:production-scope — the self-check of ./scope.ts (EVE-54: beside it, never in the bundle).
import { openingLane, scopeRunway, visibleRows } from "./scope";
import type { Runway, RunwayRow } from "./runway";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const row = (id: string, lane: RunwayRow["lane"], venueId: string | null, alert?: string): RunwayRow =>
  ({ event: { id, venueId }, lane, alert: alert ?? null }) as unknown as RunwayRow;

const runway = {
  rows: [row("a", "production", "v1"), row("b", "proposal", "v1", "late"), row("c", "proposal", "v2", "late"), row("d", "closed", "v2")],
  counts: { production: 1, proposal: 2, early: 0, closed: 1 },
  needsAttention: 2,
  collisions: [],
} as unknown as Runway;

// The whole book: the server's own counts, untouched.
const all = scopeRunway(runway);
assert(all.rows === runway.rows, "no venue: the runway's rows as they are");
assert(all.counts === runway.counts && all.needsAttention === 2, "no venue: the runway's own counts");

// "What is still on this property" — every count taken from the scoped rows, so the badges and the list agree.
const v2 = scopeRunway(runway, "v2");
assert(v2.rows.map((r) => r.event.id).join() === "c,d", "a venue keeps only its rows");
assert(JSON.stringify(v2.counts) === JSON.stringify({ production: 0, proposal: 1, early: 0, closed: 1 }), "a venue's lane counts");
assert(v2.needsAttention === 1, "a venue's attention count");

// The lane the screen opens on: the first that has anything, in the filter bar's order — never an empty one.
assert(openingLane({ production: 3, proposal: 1, early: 0, closed: 0 }) === "production", "the paid work first");
assert(openingLane({ production: 0, proposal: 0, early: 2, closed: 5 }) === "early", "an empty production lane is skipped");
assert(openingLane({ production: 0, proposal: 0, early: 0, closed: 0 }) === "production", "nothing anywhere: production, whose empty state teaches");

console.log("check:production-scope ok");

// What a lane and a search show: the lane's rows (or every row with an alert), matched on the client
// and the zones, in the runway's own order.
{
  const named = [
    { event: { id: "1", clientName: "כהן", zonesLabel: "אולם" }, lane: "proposal", alert: null },
    { event: { id: "2", clientName: "לוי", zonesLabel: "גן" }, lane: "proposal", alert: "late" },
    { event: { id: "3", clientName: "כהן", zonesLabel: "גן" }, lane: "closed", alert: "late" },
  ] as unknown as RunwayRow[];
  const ids = (rs: readonly RunwayRow[]) => rs.map((r) => r.event.id).join(",");
  assert(ids(visibleRows(named, "proposal", "")) === "1,2", "a lane: its rows, in order");
  assert(ids(visibleRows(named, "attention", "")) === "2,3", "attention: every row with an alert, any lane");
  assert(ids(visibleRows(named, "proposal", " כהן ")) === "1", "a search on the client's name, trimmed");
  assert(ids(visibleRows(named, "attention", "גן")) === "2,3", "a search on the zones");
}
console.log("production-scope: ok (visibleRows)");
