// npm run check:onboarding — the first steps and the sample (EVE-37), without a database:
// the sample's drawing stands inside its zones with nothing on top of anything else, its ids are one per
// business and stable, its date is always ahead, and the steps count as they should.
import { STANDARD_ITEMS, standardProduct } from "@/lib/catalog/standard/items";
import { standardProductId } from "@/lib/catalog/standard/id";
import { orderedNumbering } from "@/lib/design-document/groups";
import { chairRowsCount } from "@/lib/design-document/chair-rows";
import { GARDEN, HALL, SAMPLE_GUESTS, SAMPLE_KEYS, sampleDate, sampleDrawing, sampleEvent, sampleQuote, sampleStructure, sampleVenue, type SampleRows } from "./sample-content";
import { isSampleVenue, sampleIds } from "./sample-id";
import { newSince, progress, STEPS } from "./steps";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
};

const ORG = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
const now = Date.UTC(2026, 11, 25);

// ── ids ──
const ids = sampleIds(ORG);
assert(JSON.stringify(ids) === JSON.stringify(sampleIds(ORG)), "a second press finds the first sample");
assert(new Set([...Object.values(ids), ...Object.values(sampleIds(OTHER))]).size === 8, "every id is its own, and no two businesses share one");
assert(isSampleVenue(ids.venueId, ORG) && !isSampleVenue(ids.venueId, OTHER) && !isSampleVenue(OTHER, ORG), "a sample venue is known by its owner");

// ── the drawing, over the base catalog as it is installed ──
const rows: SampleRows = {};
for (const key of SAMPLE_KEYS) {
  const item = STANDARD_ITEMS.find((i) => i.key === key);
  if (!item) throw new Error(`FAIL: the base catalog still has "${key}"`);
  rows[key] = standardProduct(item, standardProductId(ORG, key));
}
let n = 0;
const drawing = sampleDrawing(rows, () => `id-${++n}`);

interface Box { what: string; x0: number; y0: number; x1: number; y1: number }
const byId = new Map(Object.values(rows).map((p) => [p!.id, p!]));
const box = (what: string, x: number, y: number, w: number, d: number): Box => ({ what, x0: x - w / 2, y0: y - d / 2, x1: x + w / 2, y1: y + d / 2 });
/** A chair pushed back from a table. */
const CHAIR_RING = 600;
const boxes: Box[] = [
  ...drawing.tables.map((t) => box(`table ${t.number}`, t.position.x, t.position.y, (t.diameterMm ?? t.widthMm ?? 0) + 2 * CHAIR_RING, (t.diameterMm ?? t.depthMm ?? 0) + 2 * CHAIR_RING)),
  ...drawing.placements.map((p) => {
    const row = byId.get(p.variantId)!;
    if (p.rows) return box("ceremony", p.position.x, p.position.y, p.rows.perRow * 500 + (p.rows.aisleMm ?? 0), p.rows.rows * 900);
    return box(row.name, p.position.x, p.position.y, row.dimensions.widthMm ?? row.dimensions.diameterMm ?? 0, row.dimensions.depthMm ?? row.dimensions.diameterMm ?? 0);
  }),
];
assert(boxes.length === drawing.tables.length + 7 && boxes.every((b) => b.x1 > b.x0 && b.y1 > b.y0), "every piece is drawn at a real size");
for (const b of boxes) {
  const inHall = b.y0 >= 0 && b.y1 <= HALL.depthMm;
  const inGarden = b.y0 >= GARDEN.topMm && b.y1 <= GARDEN.bottomMm;
  assert(b.x0 >= 0 && b.x1 <= HALL.widthMm && (inHall || inGarden), `${b.what} stands inside one zone`);
}
for (let i = 0; i < boxes.length; i++)
  for (let j = i + 1; j < boxes.length; j++) {
    const [a, b] = [boxes[i], boxes[j]];
    assert(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, `${a.what} and ${b.what} stand apart`);
  }
// Nothing of the garden's stands in a tree or a pot.
for (const f of sampleStructure().features ?? []) {
  if (f.kind !== "plant") continue;
  const tree = box("plant", f.x, f.y, f.widthMm, f.depthMm);
  for (const b of boxes) assert(b.x1 <= tree.x0 || tree.x1 <= b.x0 || b.y1 <= tree.y0 || tree.y1 <= b.y0, `${b.what} is clear of the planting`);
}
const seats = drawing.tables.reduce((s, t) => s + (t.seats ?? 0), 0);
assert(seats >= SAMPLE_GUESTS, `${SAMPLE_GUESTS} guests have a seat (${seats})`);
assert(new Set(drawing.tables.map((t) => t.number)).size === drawing.tables.length, "every table has its own number");
assert(orderedNumbering(drawing).length === 0, "…in the order the studio itself numbers a room");
assert(drawing.tables.every((t) => (t.setting?.pieces.length ?? 0) > 0), "every table is laid");
const ceremony = drawing.placements.find((p) => p.rows)!;
assert(ceremony.quantity === chairRowsCount(ceremony.rows!), "the ceremony's chairs are counted from its rows");

// A studio that archived the round table, or the whole base catalog, still gets a drawing that opens.
assert(sampleDrawing({ ...rows, "table-round-180": undefined }, () => `id-${++n}`).tables.length === 1, "a missing row leaves its pieces out");
assert(sampleDrawing({}, () => "x").tables.length === 0, "no catalog, no pieces, no throw");

// ── the event ──
for (let day = 0; day < 14; day++) {
  const from = now + day * 86_400_000;
  const date = new Date(`${sampleDate(from)}T00:00:00Z`);
  const ahead = (date.getTime() - from) / 86_400_000;
  assert(date.getUTCDay() === 4 && ahead >= 69 && ahead < 78, "a Thursday about ten weeks ahead");
}
const { venue, zones } = sampleVenue(ids, now);
const event = sampleEvent(ids, zones, now);
assert(event.venueId === venue.id && zones.every((z) => event.zoneIds?.includes(z.id)), "the event stands in both zones");
assert(!event.confirmedAt, "a sample is never a confirmed event: procurement would order for it");
assert(!!sampleQuote(() => "x").finalPrice, "the quote opens with a price");

// ── the steps ──
for (const [kind, steps] of Object.entries(STEPS)) {
  assert(steps.length >= 3 && new Set(steps.map((s) => s.id)).size === steps.length, `${kind}: a few steps, each once`);
  assert(steps.every((s) => s.href.startsWith("/") && s.title && s.hint), `${kind}: every step says why and leads somewhere`);
}
assert(progress("studio", {}).next === "venue" && progress("studio", {}).count === 0, "nothing done: the first step is next");
assert(progress("studio", { venue: true, event: true }).next === "catalog", "done out of order, the first one left is next");
assert(progress("supplier", { items: true, publish: true, details: true }).next === null, "all done: nothing is next");
assert(progress("supplier", { items: true, venue: true }).count === 1, "only this kind's own steps are counted");
assert(now - newSince(now).getTime() === 60 * 86_400_000, "a business is new for sixty days");

console.log(`check:onboarding ok — ${drawing.tables.length} tables, ${seats} seats, ${drawing.placements.length} items`);
