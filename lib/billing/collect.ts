// לגבייה — who owes the studio, what is next to issue, what is coming in (2026-12-03, the user's
// claude.ai/design board "Billing", 4a).
//
// PURE, like ./rules.ts: an event's documents go in, its row comes out — the document chain (הצעה →
// הזמנה → דרישה/חשבונית → קבלה), what is paid of what, the next amount and when it is due, and the
// ONE next step the row's button takes. Nothing here is stored: paid and late are sums of receipts
// against the order's schedule (`eventLedger`), the same reading as the event drawer and the runway.
import { daysBetween, eventLedger, fromAgorot, toAgorot } from "./rules";
import type { BillingDocument } from "./types";

export interface CollectEvent {
  id: string;
  clientName: string;
  /** The client's phone, for the payment reminder. */
  phone?: string;
  /** ISO yyyy-mm-dd, "" when undated. */
  date: string;
  /** The client said yes (events.confirmedAt). */
  confirmed: boolean;
  /** The issued quote's total, when one went out. */
  quoteTotal?: number;
  documents: BillingDocument[];
}

export type ChainKey = "quote" | "order" | "request" | "invoice" | "receipt";
export interface ChainStep {
  key: ChainKey;
  label: string;
  done: boolean;
  /** "1/2" on the receipt step — receipts against installments — while not all are in. */
  count?: string;
}

/** What the row's one button does. */
export type NextStep = "order" | "request" | "reminder" | "payment";
export const NEXT_LABEL: Record<NextStep, string> = {
  order: "הפקת הזמנה",
  request: "דרישת תשלום",
  reminder: "שליחת תזכורת",
  payment: "רישום תשלום",
};

export type CollectState = "late" | "upcoming" | "unordered";

export interface CollectRow {
  event: CollectEvent;
  state: CollectState;
  chain: ChainStep[];
  /** What the client paid, and of what — the order, else the quote. */
  paid: number;
  total: number;
  /** The next amount owed and its day; absent when nothing is scheduled. */
  due?: { amount: number; date: string; late: boolean; days: number };
  /** Everything still owed (total − paid). */
  outstanding: number;
  /** Everything owed whose day has passed. */
  overdue: number;
  next: NextStep;
  /** A document is next (an order, or the request for the next installment). */
  toIssue: boolean;
}

const live = (d: BillingDocument) => d.status !== "cancelled" && d.status !== "superseded";
const isReceipt = (d: BillingDocument) => d.kind === "receipt" || d.kind === "tax_invoice_receipt";

export function collectRow(e: CollectEvent, today: string): CollectRow | null {
  const docs = e.documents.filter(live);
  const ledger = eventLedger(e.documents, today);
  const order = ledger.order;
  // An event with no order is listed only when the client said yes to a quote: its order is the next
  // document. A quote with no answer is the sales runway's, not a debt.
  if (!order && !(e.confirmed && e.quoteTotal)) return null;
  if (order && (ledger.balance ?? 0) <= 0) return null;

  const receipts = docs.filter(isReceipt);
  const asked = docs.filter((d) => d.kind === "payment_request" || d.kind === "tax_invoice");
  const lastPaid = receipts.reduce((m, d) => Math.max(m, d.issuedAt), 0);
  const askedSince = asked.some((d) => d.issuedAt > lastPaid);
  const list = ledger.installments;
  const open = list.find((i) => i.state !== "paid");
  const paidCount = list.filter((i) => i.state === "paid").length;
  const hasInvoice = docs.some((d) => d.kind === "tax_invoice");

  const chain: ChainStep[] = [
    { key: "quote", label: "הצעה", done: e.quoteTotal !== undefined },
    { key: "order", label: "הזמנה", done: !!order },
    hasInvoice ? { key: "invoice", label: "חשבונית", done: true } : { key: "request", label: "דרישה", done: docs.some((d) => d.kind === "payment_request") },
    { key: "receipt", label: "קבלה", done: receipts.length > 0, count: receipts.length > 0 && list.length > 1 ? `${paidCount}/${list.length}` : undefined },
  ];

  const total = order ? order.totals.gross : (e.quoteTotal ?? 0);
  const outstanding = fromAgorot(toAgorot(total) - toAgorot(ledger.paid));
  const overdue = fromAgorot(list.filter((i) => i.state === "late").reduce((n, i) => n + toAgorot(i.amount) - toAgorot(i.paid), 0));
  const due = open
    ? { amount: fromAgorot(toAgorot(open.amount) - toAgorot(open.paid)), date: open.dueDate, late: open.state === "late", days: daysBetween(today, open.dueDate) }
    : !order && e.date
      ? { amount: total, date: e.date, late: false, days: daysBetween(today, e.date) }
      : undefined;

  const next: NextStep = !order ? "order" : !askedSince ? "request" : due?.late ? "reminder" : "payment";
  return {
    event: e,
    state: !order ? "unordered" : overdue > 0 ? "late" : "upcoming",
    chain,
    paid: ledger.paid,
    total,
    due,
    outstanding,
    overdue,
    next,
    toIssue: next === "order" || next === "request",
  };
}

/** Overdue first (the longest late first), then by the day the next money is due. */
export function collectRows(events: CollectEvent[], today: string): CollectRow[] {
  const RANK: Record<CollectState, number> = { late: 0, upcoming: 1, unordered: 2 };
  return events
    .map((e) => collectRow(e, today))
    .filter((r): r is CollectRow => r !== null)
    .sort((a, b) => RANK[a.state] - RANK[b.state] || (a.due?.date ?? "9999").localeCompare(b.due?.date ?? "9999") || a.event.clientName.localeCompare(b.event.clientName, "he"));
}

// ── The cash flow ───────────────────────────────────────────────────────────────────────────────

/** Money owed OUT: a supplier order still open, or an expense not yet paid — on its day. */
export interface Outflow {
  amount: number;
  /** ISO yyyy-mm-dd. A day already past lands in the current month: it is owed now. */
  date: string;
}

export interface FlowMonth {
  /** "yyyy-mm" */
  month: string;
  incoming: number;
  outgoing: number;
  /** Of `incoming`, how much was due before today. */
  overdue: number;
}

export interface CashFlow {
  months: FlowMonth[];
  /** Quotes out with no answer from the client — what is NOT counted, said beside the figures. */
  pending: { events: number; total: number };
}

const monthOf = (iso: string) => iso.slice(0, 7);
function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The coming `count` months: in = every installment still owed on its due day (an event confirmed
 *  with no order yet, its quote on the event's day); out = the open supplier orders and unpaid
 *  expenses. Anything due before today is owed THIS month. */
export function cashFlow(events: CollectEvent[], outflows: Outflow[], today: string, count = 4): CashFlow {
  const first = monthOf(today);
  const months: FlowMonth[] = Array.from({ length: count }, (_, i) => ({ month: addMonths(first, i), incoming: 0, outgoing: 0, overdue: 0 }));
  const at = (iso: string) => months.find((m) => m.month === (iso < today ? first : monthOf(iso)));
  let pendingEvents = 0;
  let pendingTotal = 0;

  for (const e of events) {
    const ledger = eventLedger(e.documents, today);
    if (!ledger.order) {
      if (e.quoteTotal && !e.confirmed) {
        pendingEvents++;
        pendingTotal += e.quoteTotal;
      } else if (e.quoteTotal && e.confirmed && e.date) {
        const m = at(e.date);
        if (m) m.incoming = fromAgorot(toAgorot(m.incoming) + toAgorot(e.quoteTotal));
      }
      continue;
    }
    for (const i of ledger.installments) {
      const left = toAgorot(i.amount) - toAgorot(i.paid);
      if (left <= 0) continue;
      const m = at(i.dueDate);
      if (!m) continue;
      m.incoming = fromAgorot(toAgorot(m.incoming) + left);
      if (i.dueDate < today) m.overdue = fromAgorot(toAgorot(m.overdue) + left);
    }
  }
  for (const o of outflows) {
    const m = at(o.date);
    if (m) m.outgoing = fromAgorot(toAgorot(m.outgoing) + toAgorot(o.amount));
  }
  return { months, pending: { events: pendingEvents, total: fromAgorot(toAgorot(pendingTotal)) } };
}

/** The reminder sent to a client whose payment is late — a WhatsApp message. Never guesses gender. */
export function paymentReminder(row: CollectRow, studioName?: string): string {
  const d = row.due;
  const amount = d ? d.amount : row.outstanding;
  const day = d ? d.date.split("-").reverse().slice(0, 2).map(Number).join(".") : "";
  return `שלום ${row.event.clientName},\nתזכורת לתשלום של ₪${amount.toLocaleString("he-IL")}${day ? ` שמועדו ${day}` : ""}${studioName ? ` — ${studioName}` : ""}.\nתודה!`;
}
