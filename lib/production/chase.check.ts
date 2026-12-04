// npm run check:chase — the self-check of ./chase.ts.
import { buildRow, normalizeOffsets, type EventFacts } from "./runway";
import { chaseList } from "./chase";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const TODAY = "2026-12-03";
const offsets = normalizeOffsets({});
const fact = (f: Partial<EventFacts> & Pick<EventFacts, "id" | "clientName" | "date">): EventFacts => ({ zonesLabel: "", guests: 0, hasZones: true, hasGallery: true, hasDesign: true, ...f });
const at = (iso: string) => new Date(`${iso}T10:00:00`).getTime();

const rows = [
  buildRow(fact({ id: "q", clientName: "אוחיון", date: "2027-01-20", quoteSentAt: at("2026-11-24") }), offsets, TODAY),
  buildRow(fact({ id: "fresh", clientName: "חדש", date: "2027-01-20", quoteSentAt: at("2026-12-01") }), offsets, TODAY),
  buildRow(fact({ id: "c", clientName: "כץ", date: "2026-12-07", quoteSentAt: at("2026-11-01"), confirmedAt: at("2026-11-12") }), offsets, TODAY),
  buildRow(fact({ id: "p", clientName: "לוי", date: "2026-12-30", quoteSentAt: at("2026-11-01"), confirmedAt: at("2026-11-02"), crew: [{ id: "u", name: "אבי" }], paymentLate: { label: "מקדמה", amount: 5000 } }), offsets, TODAY),
];
const list = chaseList({
  rows,
  today: TODAY,
  phoneOf: (id) => (id === "q" ? "050-1" : undefined),
  waiting: [{ id: "o1", supplierName: "בדים ועיצוב גל", sentDay: "2026-12-01", events: [{ label: "כץ", date: "2026-12-07" }], windowFrom: "2026-12-07" }],
  unsent: [{ supplierName: "השכרות כהן", due: "2026-12-07", events: [{ label: "כץ" }] }],
});
const keys = list.map((i) => i.key);
assert(keys.includes("quote:q") && !keys.includes("quote:fresh"), "a quote is chased after a week, not before");
assert(list.find((i) => i.key === "quote:q")!.age === "9 ימים" && list.find((i) => i.key === "quote:q")!.action.kind === "call", "nine days, and a call to the client's phone");
assert(keys.includes("crew:c") && !keys.includes("crew:p"), "a near setup with nobody on it; one with crew is not chased");
assert(keys.includes("pay:p") && keys.includes("send:השכרות כהן") && keys.includes("wait:o1"), "a late payment, an unsent order, a waiting one");
assert(list.find((i) => i.key === "wait:o1")!.age === "יומיים", "waited two days");
assert(list[0].late && list.at(-1)!.late === false, "the late ones first");
// The studio's own waits: a ten-day quote wait leaves the nine-day quote alone, a three-day supplier
// wait the two-day order.
const patient = chaseList({
  rows,
  today: TODAY,
  waiting: [{ id: "o1", supplierName: "בדים ועיצוב גל", sentDay: "2026-12-01", events: [{ label: "כץ", date: "2026-12-07" }], windowFrom: "2026-12-07" }],
  waits: { quoteWaitDays: 10, supplierWaitDays: 3 },
}).map((i) => i.key);
assert(!patient.includes("quote:q") && !patient.includes("wait:o1"), "the studio's waits are read");
console.log("chase self-check passed");
