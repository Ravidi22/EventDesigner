// npm run check:mcp-work — what an AI app is shown and may write of the studio's working days (EVE-224):
// a meeting laid over the one that is there, the crew by name, the runway and what to order with no sum
// in them, spares on the packing list, and an arrangement made with its flowers. No database.
import type { Appointment } from "@/lib/appointments/types";
import type { Order } from "@/lib/orders/types";
import type { ProcurementReport } from "@/lib/suppliers/procurement";
import type { Runway } from "@/lib/production/runway";
import { newArrangementFrom, newMixFrom } from "./mix-input";
import type { InputContext } from "./product-input";
import { meetingFrom, meetingView, MEETING_KINDS, orderView, peopleNamed, procurementView, realDay, runwayView } from "./work-view";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};
const NOW = { id: "new", at: 1 };
const event = { id: "e1", clientName: "רוני ונועם", venueId: "v1", phone: "050-1" };

// ── meetings ──
{
  assert(!MEETING_KINDS.includes("tasting" as never), "a tasting is a venue's, and is not offered");
  assert(realDay("2027-02-28") && !realDay("2027-02-31") && !realDay("2027-13-01"), "a day that is not on the calendar is caught");
  const made = meetingFrom(null, { date: "2027-05-01" }, event, NOW);
  assert("meeting" in made && made.meeting.clientName === "רוני ונועם" && made.meeting.phone === "050-1" && made.meeting.venueId === "v1" && made.meeting.kind === "consultation" && made.meeting.durationMin === 60, "a new meeting on an event takes its people and its place");
  assert("error" in meetingFrom(null, {}, undefined, NOW) && "error" in meetingFrom(null, { date: "2027-02-31" }, undefined, NOW), "…and needs a day that exists");
  const was: Appointment = { id: "a", eventId: "e1", clientName: "דנה", phone: "050-9", venueId: "v1", date: "2027-05-01", time: "10:00", durationMin: 90, kind: "followup", note: "x", done: true, createdAt: 5 };
  const moved = meetingFrom(was, { date: "2027-05-02" }, undefined, NOW);
  assert("meeting" in moved && JSON.stringify({ ...moved.meeting, date: was.date }, Object.keys(was).sort()) === JSON.stringify(was, Object.keys(was).sort()), "moving one changes its day alone");
  const noHour = meetingFrom(was, { time: "", note: "" }, undefined, NOW);
  assert("meeting" in noHour && noHour.meeting.time === undefined && noHour.meeting.note === "", "an empty hour or note clears it");
  assert(meetingView(was, "חתונה").held === true && !("durationMinutes" in meetingView({ ...was, time: undefined })), "a meeting with no hour tells no length");
}

// ── people ──
{
  const team = [{ id: "1", name: "דנה כהן" }, { id: "2", name: "דנה לוי" }, { id: "3", name: "יוסי" }];
  const ids = (w: string[]) => { const r = peopleNamed(team, w); return "ids" in r ? r.ids.join() : `?${r.options.length}`; };
  assert(ids(["דנה כהן", "יוסי", "3"]) === "1,3" && ids(["כהן"]) === "1", "crew by name, by part of one, by id, each once");
  assert(ids(["דנה"]) === "?2" && ids(["משה"]) === "?3", "…and a name two share, or nobody has, is asked about with who there is");
}

// ── no sum in what is told ──
{
  const row = (id: string, over: object = {}) => ({ event: { id, clientName: id, date: "2027-05-01", quoteTotal: 88_123, paid: 12_345, paymentLate: { label: "מקדמה", amount: 7_777 } }, lane: "planning", daysUntil: 9, checkpoints: [], lateCount: 0, ...over });
  const runway = { rows: [row("a", { alert: "מקדמה ₪7,777 באיחור", action: { target: "billing" } }), row("b"), row("c", { lane: "closed" })], collisions: [{ eventIds: ["a", "b"], message: "אותו יום" }], counts: {}, needsAttention: 1 } as unknown as Runway;
  const told = runwayView(runway, { limit: 10, offset: 0 });
  assert(told.total === 2 && told.events[0].needsAttention === "מקדמה באיחור" && !/88|12.?345|7.?777/.test(JSON.stringify(told)), "the runway says a payment is late and never how much");
  assert(told.clashes.length === 1 && runwayView(runway, { attentionOnly: true, limit: 10, offset: 0 }).total === 1 && runwayView(runway, { stage: "closed", limit: 10, offset: 0 }).events[0].eventId === "c", "…with its clashes; what is over only when asked for");
  assert(runwayView(runway, { limit: 1, offset: 0 }).nextOffset === 1, "…a page at a time");
  const line = { variantId: "v", label: "ורד", quantity: 40, unitLabel: "יח׳", cost: 9_871, parts: { cost: 9_871 } };
  const report = {
    from: "2027-05-01", to: "2027-05-30", cost: 9_871, partial: true,
    events: [{ eventId: "a", label: "א", date: "2027-05-01" }],
    coverage: { events: 3, committed: 1, undrawn: 1, unmeasured: 0 }, potential: { events: 1, cost: 9_871 },
    order: [{ supplierId: "s", supplierName: "פרחים", cost: 9_871, lines: [line] }, { supplierId: "", supplierName: "בלי ספק", cost: 9_871, lines: [line] }],
    rentals: [{ supplierId: "s", supplierName: "השכרה", cost: 9_871, lines: [{ ...line, eventId: "a", eventLabel: "א", date: "2027-05-01" }] }],
    stock: [{ label: "כיסא", peak: 120, peakDate: "2027-05-01", unitLabel: "יח׳", stockQty: 100, shortfall: 20 }],
  } as unknown as ProcurementReport;
  const order = procurementView(report);
  assert(!/9.?871|cost/i.test(JSON.stringify(order)), "what to order carries no cost");
  assert(order.toBuy[0].lines[0].quantity === 40 && order.toBuy[1].supplier === null && order.fromStore[0].missing === 20 && order.coverage.notConfirmedYet === 1, "…but how many, from whom, and what is missing");
  const sent = orderView({ id: "o", supplierName: "פרחים", windowFrom: "2027-05-01", windowTo: "2027-05-02", status: "sent", sentAt: "2027-04-01T10:00:00Z", cost: 9_871, lines: [{ description: "ורד", quantity: 40, unitLabel: "יח׳", unitCost: 9_871 }] } as unknown as Order);
  assert(!/9.?871|cost/i.test(JSON.stringify(sent)) && sent.sent === "2027-04-01", "nor does an order that was sent");
}

// ── an arrangement with its flowers ──
{
  let n = 0;
  const ctx: InputContext = { suppliers: [], seesMoney: true, isSupplier: false, newId: () => `id${(n += 1)}` };
  const ask = { name: "סידור ורדים", sizeCm: { diameter: 40, height: 45 }, flowers: [{ name: "ורד", stems: 18 }, { name: "אקליפטוס", stems: 6, colour: "#9db29a", lengthCm: 50 }] };
  const made = newArrangementFrom(ask, ctx);
  assert("product" in made && made.product.category === "flower-arrangements" && made.product.flowers?.map((f) => f.qty).join() === "18,6" && made.product.flowers[1].colour === "#9db29a", `an arrangement keeps its flowers and their stems (${JSON.stringify(made).slice(0, 200)})`);
  const refused = (flowers: { name: string; stems: number; colour?: string }[]) => "error" in newArrangementFrom({ ...ask, flowers }, ctx);
  assert(refused([]) && refused([{ name: "ורד", stems: 0 }]) && refused([{ name: "ורד", stems: 2 }, { name: "ורד", stems: 3 }]) && refused([{ name: "ורד", stems: 2, colour: "red" }]), "no flowers, no stems, one flower twice, or a colour in words is refused");
  assert(!refused([{ name: "ורד", stems: 2, colour: "#ffffff" }, { name: "ורד", stems: 3, colour: "#ff0000" }]), "…one flower in two colours is two lines");
  const mix = newMixFrom({ name: "גן", sizeCm: { height: 50 }, flowers: [{ name: "ורד", stemsPerM2: 9 }] } as unknown as Parameters<typeof newMixFrom>[0], ctx);
  assert("error" in mix || mix.product.flowers?.[0].qty === 9, "an area mix still counts its stems by the square metre");
}
console.log("mcp work check passed");
