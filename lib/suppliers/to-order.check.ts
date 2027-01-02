// npm run check:to-order — the self-check of ./to-order.ts.
import { procurementReport, type EventDemand, type ProcurementItem } from "./procurement";
import { daysBetween, orderLinesOf, toOrder, waitedWords } from "./to-order";
import type { Order } from "@/lib/orders/types";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const ITEMS: Record<string, ProcurementItem> = {
  roses: { label: "ורד לבן", categoryLabel: "פרחים", stockKind: "consumable", supplierId: "flora", supplierName: "פרחים בשדה", unit: "unit", orderUnit: "גבעולים", orderFactor: 10, costPrice: 2 },
  chairs: { label: "כיסא נפוליאון", categoryLabel: "כיסאות", stockKind: "rented", supplierId: "cohen", supplierName: "השכרות כהן", unit: "unit", costPrice: 8 },
  candles: { label: "נר עמוד", categoryLabel: "נרות", stockKind: "consumable", unit: "unit" },
};

const demands: EventDemand[] = [
  { eventId: "a", label: "כץ", date: "2026-12-07", part: "evening", committed: true, drawn: true, measured: true, rows: [{ variantId: "roses", quantity: 10 }, { variantId: "chairs", quantity: 100 }, { variantId: "candles", quantity: 20 }] },
  { eventId: "b", label: "מזרחי", date: "2026-12-17", part: "evening", committed: true, drawn: true, measured: true, rows: [{ variantId: "roses", quantity: 5 }, { variantId: "chairs", quantity: 50 }] },
];
const report = procurementReport(demands, (id) => ITEMS[id], { from: "2026-12-02", to: "2027-01-01" });
const TODAY = "2026-12-02";

const order = (o: Partial<Order> & Pick<Order, "supplierId" | "status" | "windowFrom" | "windowTo">, variantIds: string[]): Order => ({
  id: `o-${o.supplierId}-${o.status}-${o.windowFrom}`,
  supplierName: o.supplierId,
  linked: false,
  note: "",
  reply: "",
  sentAt: "2026-11-30T10:00:00Z",
  lines: variantIds.map((variantId, i) => ({ id: String(i), variantId, description: variantId, quantity: 1, unitLabel: "" })),
  cost: 0,
  costPartial: false,
  ...o,
});

// Nothing sent: one card per supplier — rentals and consumables of one supplier on one card — and
// the unsourced lines apart.
const none = toOrder(report, [], TODAY);
assert(none.send.length === 2, "two suppliers to send to");
assert(none.unsourced?.lines.length === 1 && none.unsourced.lines[0].label === "נר עמוד", "the candles have no supplier");
assert(none.send[0].supplierId === "cohen" && none.send[0].late, "7.12 is within a week of 2.12 — late, and first");
assert(none.send[1].supplierId === "flora" && none.send[1].late, "the roses are for 7.12 too");
assert(none.send[0].windowFrom === "2026-12-07" && none.send[0].windowTo === "2026-12-17", "an order is sent over its events' days");
const kats = none.byEvent.find((e) => e.event.eventId === "a")!;
assert(kats.steps.join() === "unsent,unsent,unsent" && kats.late, "כץ needs three suppliers (the unsourced counted as one), none sent");

// The roses ordered for 7.12 only: the 17.12 share stays, with its own quantity and cost.
const partial = toOrder(report, [order({ supplierId: "flora", status: "sent", windowFrom: "2026-12-07", windowTo: "2026-12-07" }, ["roses"])], TODAY);
const flora = partial.send.find((c) => c.supplierId === "flora")!;
assert(flora.lines.length === 1 && flora.lines[0].quantity === 50 && flora.lines[0].cost === 100, "only מזרחי's 5 × 10 stems are left to send");
assert(!flora.late && flora.due === "2026-12-17", "…and they are not late");
assert(partial.waiting.length === 1 && partial.waiting[0].events.map((e) => e.eventId).join() === "a", "the sent order shows the event it holds");
assert(partial.byEvent.find((e) => e.event.eventId === "a")!.steps.join() === "waiting,unsent,unsent", "כץ: the florist waiting");
const katzSuppliers = partial.byEvent.find((e) => e.event.eventId === "a")!.suppliers;
assert(katzSuppliers[0].name === "פרחים בשדה" && katzSuppliers[0].cost === 200, `the florist's share of כץ: ${JSON.stringify(katzSuppliers[0])}`);
assert(katzSuppliers.find((x) => x.key === "cohen")!.cost === 800 && katzSuppliers.some((x) => x.key === "" && x.partial), "the chairs' 100 × ₪8, and the unsourced share has no cost");

// Confirmed rentals over both events; a declined florist order brings its lines back with a flag.
const answered = toOrder(
  report,
  [
    order({ supplierId: "cohen", status: "confirmed", windowFrom: "2026-12-07", windowTo: "2026-12-17" }, ["chairs"]),
    order({ supplierId: "flora", status: "declined", windowFrom: "2026-12-07", windowTo: "2026-12-17" }, ["roses"]),
  ],
  TODAY,
);
assert(!answered.send.some((c) => c.supplierId === "cohen"), "the chairs are held — no card");
assert(answered.confirmed.length === 1 && answered.confirmed[0].events.length === 2, "the confirmed order is for both events");
const back = answered.send.find((c) => c.supplierId === "flora")!;
assert(back.declined && back.lines[0].quantity === 150, "a declined order holds nothing — every stem is back, flagged");
assert(answered.byEvent.find((e) => e.event.eventId === "b")!.steps.join() === "confirmed,unsent", "מזרחי: chairs confirmed, roses not");

// One event chosen: only its shares, and only the orders for it.
const onlyB = toOrder(report, [], TODAY, { eventId: "b" });
assert(onlyB.send.every((c) => c.events.every((e) => e.eventId === "b")), "the cards hold מזרחי's lines alone");
assert(onlyB.send.find((c) => c.supplierId === "flora")!.lines[0].quantity === 50, "…at מזרחי's quantity");
assert(onlyB.byEvent.length === 2, "the side list is never filtered");

// The order as sent: unit cost per order unit.
const lines = orderLinesOf(none.send[0]);
assert(lines[0].unitCost === 8 && lines[0].description.includes("כץ"), "a rental line names its event and carries its unit cost");

assert(daysBetween("2026-11-30", "2026-12-02") === 2, "calendar days across a month");
assert(waitedWords("2026-12-01", TODAY) === "מאתמול" && waitedWords("2026-11-30", TODAY) === "יומיים", "waiting words");

console.log("to-order self-check passed");

// A studio that orders three days out: 7.12 is five days from 2.12 — not late yet.
const short = toOrder(report, [], TODAY, { leadDays: 3 });
if (short.send.some((c) => c.late)) throw new Error("FAIL: the studio's lead time is read");
console.log("to-order lead-time check passed");
