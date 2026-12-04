// npm run check:collect — the self-check of ./collect.ts.
import type { BillingDocument, DocumentKind } from "./types";
import { cashFlow, collectRow, collectRows, type CollectEvent } from "./collect";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const TODAY = "2026-12-03";
let n = 0;
const doc = (kind: DocumentKind, issuedAt: number, extra: Partial<BillingDocument> = {}): BillingDocument => ({
  id: `d${++n}`,
  eventId: "e",
  kind,
  series: kind,
  number: n,
  status: "issued",
  issuedAt,
  documentDate: TODAY,
  customer: { name: "x" } as BillingDocument["customer"],
  lines: [],
  totals: { beforeDiscount: 0, discount: 0, net: 0, vat: 0, gross: 0, vatRate: 0.18, currency: "ILS", pricesIncludeVat: true },
  allocationStatus: "n/a",
  note: "",
  contentHash: "",
  ...extra,
});
const order = (gross: number, schedule: { amount: number; dueDate: string }[]) =>
  doc("order", 1, {
    totals: { beforeDiscount: gross, discount: 0, net: gross, vat: 0, gross, vatRate: 0, currency: "ILS", pricesIncludeVat: true },
    schedule: schedule.map((s, i) => ({ id: `s${i}`, label: i ? "יתרה" : "מקדמה", ...s })),
  });
const receipt = (amount: number, at: number) => doc("tax_invoice_receipt", at, { payment: { means: "transfer", amount, date: TODAY } });
const ev = (id: string, documents: BillingDocument[], extra: Partial<CollectEvent> = {}): CollectEvent => ({ id, clientName: id, date: "2026-12-20", confirmed: true, quoteTotal: 1000, documents, ...extra });

// Deposit paid, the rest past due and asked for → late, a reminder.
const late = collectRow(ev("late", [order(1000, [{ amount: 400, dueDate: "2026-11-01" }, { amount: 600, dueDate: "2026-11-30" }]), receipt(400, 2), doc("payment_request", 3)]), TODAY)!;
assert(late.state === "late" && late.overdue === 600 && late.next === "reminder", `late: ${JSON.stringify({ s: late.state, o: late.overdue, n: late.next })}`);
assert(late.due?.amount === 600 && late.due.days === -3, "the next amount is the balance, three days late");
assert(late.chain.map((c) => `${c.label}${c.done ? "+" : "-"}${c.count ?? ""}`).join() === "הצעה+,הזמנה+,דרישה+,קבלה+1/2", `chain: ${late.chain.map((c) => c.label + c.done + (c.count ?? "")).join()}`);

// Paid the deposit, nothing asked since → the next step is the request.
const ask = collectRow(ev("ask", [order(1000, [{ amount: 500, dueDate: "2026-11-01" }, { amount: 500, dueDate: "2026-12-13" }]), doc("payment_request", 2), receipt(500, 3)]), TODAY)!;
assert(ask.state === "upcoming" && ask.next === "request" && ask.toIssue, "asked BEFORE the last payment = not asked for the next one");
// …asked after it → record the payment when it comes.
const wait = collectRow(ev("wait", [...ask.event.documents, doc("payment_request", 4)]), TODAY)!;
assert(wait.next === "payment" && !wait.toIssue, "asked since the last payment, not yet late → payment");

// Confirmed, no order → the order is next; unconfirmed quote → not listed; fully paid → not listed.
assert(collectRow(ev("yes", []), TODAY)?.next === "order", "a yes with no order");
assert(collectRow(ev("maybe", [], { confirmed: false }), TODAY) === null, "an unanswered quote is not a debt");
assert(collectRow(ev("paid", [order(1000, [{ amount: 1000, dueDate: "2026-11-01" }]), receipt(1000, 2)]), TODAY) === null, "nothing owed, no row");

const rows = collectRows([ev("yes", []), ask.event, late.event], TODAY);
assert(rows.map((r) => r.event.id).join() === "late,ask,yes", "late first, then by due day, unordered last");

// Cash flow: the late 600 lands this month as overdue; the 500 in December; the yes on its day;
// the unanswered quote is counted apart; outflows by day, past ones this month.
const flow = cashFlow([late.event, ask.event, ev("yes", [], { date: "2027-01-10" }), ev("maybe", [], { confirmed: false, quoteTotal: 2500 })], [{ amount: 300, date: "2026-11-20" }, { amount: 100, date: "2027-02-01" }], TODAY);
const [dec, jan, feb] = flow.months;
assert(dec.month === "2026-12" && dec.incoming === 1100 && dec.overdue === 600 && dec.outgoing === 300, `December: ${JSON.stringify(dec)}`);
assert(jan.incoming === 1000 && feb.outgoing === 100, "January's order-less yes, February's outflow");
assert(flow.pending.events === 1 && flow.pending.total === 2500, "the unanswered quote is said, not counted");

console.log("collect self-check passed");
