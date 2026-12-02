// למי לחזור היום — the people to chase (2026-12-03, the user's claude.ai/design board "Production",
// 1a: "Who to chase is the same alerts, sorted by person"). Pure: the runway's rows, the orders sent
// and the cards still to send (lib/suppliers/to-order.ts) go in; one line per person comes out, with
// the one verb that reaches them. Nothing is stored — a quote unanswered for a week, an order waiting,
// a setup with nobody on it are all read off rows that already exist. Crew confirmations are not
// here: the user chose crew LOAD without a confirmation flow, so a crew line is "nobody assigned".
import type { RunwayRow } from "./runway";
import { daysBetween } from "./runway";

export type ChaseKind = "client" | "supplier" | "crew";
export const CHASE_KIND_LABEL: Record<ChaseKind, string> = { client: "לקוח", supplier: "ספק", crew: "צוות" };

/** A quote is chased once it has waited this long. */
export const QUOTE_WAIT_DAYS = 7;
/** An event this close with nobody on its truck is chased. */
export const CREW_SOON_DAYS = 7;

export type ChaseAction =
  | { kind: "call"; phone?: string }
  | { kind: "remind"; orderId: string }
  | { kind: "send" }
  | { kind: "crew"; eventId: string };

export interface ChaseItem {
  key: string;
  kind: ChaseKind;
  /** Who — the client, the supplier, the event without crew. */
  who: string;
  /** Why, in one line. */
  what: string;
  /** How long it has waited ("9 ימים"), or "באיחור". */
  age?: string;
  late: boolean;
  action: ChaseAction;
  /** For the order: higher waits longer. */
  days: number;
}

export interface ChaseInput {
  rows: readonly RunwayRow[];
  today: string;
  /** The client's phone per event. */
  phoneOf?: (eventId: string) => string | undefined;
  /** Orders sent and not yet answered. */
  waiting?: { id: string; supplierName: string; sentDay: string; events: { label: string; date: string }[]; windowFrom: string }[];
  /** Suppliers whose order is late and not sent yet. */
  unsent?: { supplierName: string; due: string; events: { label: string }[] }[];
  /** The studio's waits (lib/production/setup-rules.ts); absent = the constants above. */
  waits?: { quoteWaitDays?: number; crewSoonDays?: number; supplierWaitDays?: number };
}

const dm = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}`;
const daysWords = (d: number) => (d <= 0 ? "היום" : d === 1 ? "מאתמול" : d === 2 ? "יומיים" : `${d} ימים`);

export function chaseList(input: ChaseInput): ChaseItem[] {
  const { rows, today } = input;
  const quoteWait = input.waits?.quoteWaitDays ?? QUOTE_WAIT_DAYS;
  const crewSoon = input.waits?.crewSoonDays ?? CREW_SOON_DAYS;
  const supplierWait = input.waits?.supplierWaitDays ?? 1;
  const out: ChaseItem[] = [];

  for (const r of rows) {
    const e = r.event;
    if (r.lane === "closed") continue;
    if (r.lane === "proposal" && e.quoteSentAt) {
      const sent = new Date(e.quoteSentAt);
      const day = `${sent.getFullYear()}-${String(sent.getMonth() + 1).padStart(2, "0")}-${String(sent.getDate()).padStart(2, "0")}`;
      const d = daysBetween(day, today);
      if (d >= quoteWait) {
        out.push({ key: `quote:${e.id}`, kind: "client", who: e.clientName, what: `הצעת מחיר נשלחה ב־${dm(day)}, אין תשובה`, age: daysWords(d), late: false, action: { kind: "call", phone: input.phoneOf?.(e.id) }, days: d });
      }
    }
    if (e.paymentLate) {
      out.push({
        key: `pay:${e.id}`,
        kind: "client",
        who: e.clientName,
        what: `תשלום ״${e.paymentLate.label}״ באיחור — ₪${e.paymentLate.amount.toLocaleString("he-IL")}`,
        age: "באיחור",
        late: true,
        action: { kind: "call", phone: input.phoneOf?.(e.id) },
        days: 1000,
      });
    }
    if (r.lane === "production" && !(e.crew?.length) && r.daysUntil !== null && r.daysUntil >= 0 && r.daysUntil <= crewSoon) {
      out.push({
        key: `crew:${e.id}`,
        kind: "crew",
        who: e.clientName,
        what: `אין צוות להקמה של ${dm(e.setupDate ?? e.date)}`,
        age: r.daysUntil === 0 ? "היום" : r.daysUntil === 1 ? "מחר" : `בעוד ${r.daysUntil} ימים`,
        late: r.checkpoints.some((c) => c.id === "crew" && c.late),
        action: { kind: "crew", eventId: e.id },
        days: 500 - r.daysUntil,
      });
    }
  }

  for (const u of input.unsent ?? []) {
    const what = u.events.length === 1 ? `ההזמנה ל${u.events[0].label} עוד לא נשלחה` : `ההזמנה ל־${u.events.length} אירועים עוד לא נשלחה`;
    out.push({ key: `send:${u.supplierName}`, kind: "supplier", who: u.supplierName, what, age: "באיחור", late: true, action: { kind: "send" }, days: 900 - daysBetween(today, u.due) });
  }
  for (const w of input.waiting ?? []) {
    const d = daysBetween(w.sentDay, today);
    if (d < supplierWait) continue; // not waited long enough — not a chase yet
    const forWhat = w.events.length === 1 ? `ל${w.events[0].label}` : `ל־${dm(w.events[0]?.date ?? w.windowFrom)}`;
    out.push({ key: `wait:${w.id}`, kind: "supplier", who: w.supplierName, what: `הזמנה ${forWhat} ממתינה לאישור`, age: daysWords(d), late: false, action: { kind: "remind", orderId: w.id }, days: d });
  }

  return out.sort((a, b) => Number(b.late) - Number(a.late) || b.days - a.days);
}
