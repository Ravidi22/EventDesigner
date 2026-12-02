// להזמין — the forecast and the orders as ONE list (2026-12-03, the user's claude.ai/design board
// "Suppliers", 2a: "one card per supplier moves through לשלוח → ממתין → אושר, so the forecast and
// the order are the same object").
//
// Pure: the procurement report (derived from the drawings) and the orders the studio sent go in; out
// come the cards still to send, the sent orders by answer, and each event's progress. Nothing here is
// stored — a line is "sent" because an order to its supplier holds its item over its event's day, the
// same rule the event's readiness reads (lib/production/readiness.ts: order lines whose window covers
// the day). A declined order covers nothing, so its lines come back to לשלוח.
//
// ⚠ COST SIDE (an order line carries the studio's cost), like the rest of lib/suppliers.
import type { Order, OrderLineInput, OrderStatus } from "@/lib/orders/types";
import type { EventRef, OrderLine, ProcurementReport, RentalLine, SupplierGroup } from "./procurement";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Days before an event at which an order not yet sent counts as late. One number for every kind of
 *  supplier: the app holds no supplier lead times, and a week is what a florist or a rental house
 *  asks for. */
export const ORDER_LEAD_DAYS = 7;

export type CardLine = OrderLine | RentalLine;
export const isRental = (l: CardLine): l is RentalLine => "eventId" in l;

/** One supplier's lines that no order holds yet. */
export interface SendCard {
  /** The supplier id, or "" for the lines no supplier is named on. */
  key: string;
  supplierId?: string;
  supplierName: string;
  lines: CardLine[];
  cost: number;
  /** Some line has no cost — the total is a floor. */
  partial: boolean;
  consumable: boolean;
  rented: boolean;
  /** The events these lines are for, by date. */
  events: EventRef[];
  /** The earliest of those dates — what the order is due for. */
  due?: string;
  /** `due` is within ORDER_LEAD_DAYS of today (or past). */
  late: boolean;
  /** An order to this supplier for some of these items was turned down. */
  declined: boolean;
  /** The window the order is sent over: its events' first and last day. */
  windowFrom: string;
  windowTo: string;
}

/** A sent order shown on the list, with the events it is for. */
export interface OrderRow {
  order: Order;
  events: EventRef[];
}

export type Step = "confirmed" | "waiting" | "unsent";

/** One event's suppliers, each at its step — the side list's bar. */
export interface EventProgress {
  event: EventRef;
  /** One per supplier the event needs something from (the unsourced lines count as one), sorted
   *  confirmed → waiting → unsent. */
  steps: Step[];
  /** The same, named: each supplier with this event's share of its cost — the production panel's
   *  list. `key` "" is the lines with no supplier. */
  suppliers: { key: string; name: string; step: Step; cost: number; partial: boolean }[];
  /** An order this event needs is unsent and the event is within the lead time. */
  late: boolean;
}

export interface ToOrder {
  /** The cards with a supplier, late first, then by due date. */
  send: SendCard[];
  /** The lines no supplier is named on — never sendable. */
  unsourced?: SendCard;
  waiting: OrderRow[];
  confirmed: OrderRow[];
  byEvent: EventProgress[];
}

export const isAnswered = (s: OrderStatus) => s === "confirmed" || s === "partial" || s === "delivered";

/** Whole days from `from` to `to`, both `yyyy-mm-dd` — read as calendar days, no timezone. */
export function daysBetween(from: string, to: string): number {
  const at = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.round((at(to) - at(from)) / 86_400_000);
}

const inWindow = (o: Order, date: string) => o.windowFrom <= date && date <= o.windowTo;

/** How an order holds one event's share of an item, if it does — the best answer among the
 *  supplier's orders: an answered one over one still waiting. */
function coverOf(orders: Order[], supplierId: string, variantId: string, date: string): Step | undefined {
  let best: Step | undefined;
  for (const o of orders) {
    if (o.supplierId !== supplierId || o.status === "declined" || !inWindow(o, date)) continue;
    if (!o.lines.some((l) => l.variantId === variantId)) continue;
    if (isAnswered(o.status)) return "confirmed";
    best = "waiting";
  }
  return best;
}

/** One event's share of a line, whatever kind of line it is. */
interface Share {
  eventId: string;
  date: string;
  quantity: number;
  spare?: number;
  cost?: number;
}

function sharesOf(l: CardLine): Share[] {
  if (isRental(l)) return [{ eventId: l.eventId, date: l.date, quantity: l.quantity, cost: l.cost }];
  return l.parts ?? [];
}

/** The line with only the shares kept — the whole line when every share is kept, so a sum is never
 *  re-added from rounded parts. */
function lineOf(l: CardLine, kept: Share[]): CardLine | null {
  if (kept.length === 0) return null;
  if (isRental(l)) return l;
  const all = l.parts ?? [];
  if (kept.length === all.length) return l;
  const spare = round2(kept.reduce((s, p) => s + (p.spare ?? 0), 0));
  return {
    ...l,
    quantity: round2(kept.reduce((s, p) => s + p.quantity, 0)),
    spare: l.spare && spare > 0 ? { units: spare, rate: l.spare.rate } : undefined,
    cost: l.cost === undefined ? undefined : round2(kept.reduce((s, p) => s + (p.cost ?? 0), 0)),
    parts: kept as OrderLine["parts"],
  };
}

/** Every supplier group of the report, consumables and rentals of one supplier on ONE card. */
function groupsByKey(report: ProcurementReport): Map<string, SupplierGroup<CardLine>> {
  const out = new Map<string, SupplierGroup<CardLine>>();
  for (const g of [...report.order, ...report.rentals] as SupplierGroup<CardLine>[]) {
    const key = g.supplierId ?? "";
    const was = out.get(key);
    out.set(key, was ? { ...was, lines: [...was.lines, ...g.lines] } : { ...g, lines: [...g.lines] });
  }
  return out;
}

export function toOrder(
  report: ProcurementReport,
  orders: Order[],
  today: string,
  options: { eventId?: string; /** The studio's (lib/production/setup-rules.ts); absent = ORDER_LEAD_DAYS. */ leadDays?: number } = {},
): ToOrder {
  const eventById = new Map(report.events.map((e) => [e.eventId, e]));
  const lead = options.leadDays ?? ORDER_LEAD_DAYS;
  const lateBy = (date: string) => daysBetween(today, date) <= lead;
  const groups = groupsByKey(report);

  // ── the cards: what no order holds ─────────────────────────────────────────────────────────────
  const cards: SendCard[] = [];
  // supplier key → event → steps of its shares (for the side list, never filtered by the event).
  const need = new Map<string, Map<string, Step[]>>();
  // supplier key → event → its share of the cost (and whether a share had none).
  const spend = new Map<string, Map<string, { cost: number; partial: boolean }>>();
  const nameOf = new Map<string, string>();

  for (const [key, g] of groups) {
    nameOf.set(key, g.supplierName);
    const lines: CardLine[] = [];
    for (const l of g.lines) {
      const kept: Share[] = [];
      const shares = sharesOf(l);
      for (const s of shares) {
        const step = key ? (coverOf(orders, key, l.variantId, s.date) ?? "unsent") : "unsent";
        const perEvent = need.get(key) ?? new Map<string, Step[]>();
        perEvent.set(s.eventId, [...(perEvent.get(s.eventId) ?? []), step]);
        need.set(key, perEvent);
        const costs = spend.get(key) ?? new Map<string, { cost: number; partial: boolean }>();
        const was = costs.get(s.eventId) ?? { cost: 0, partial: false };
        costs.set(s.eventId, { cost: round2(was.cost + (s.cost ?? 0)), partial: was.partial || s.cost === undefined });
        spend.set(key, costs);
        if (step === "unsent" && (!options.eventId || s.eventId === options.eventId)) kept.push(s);
      }
      // A summed line with no parts (a report from before them) is judged against the whole window.
      if (shares.length === 0) {
        const held = key && orders.some((o) => o.supplierId === key && o.status !== "declined" && o.windowFrom <= report.to && report.from <= o.windowTo && o.lines.some((x) => x.variantId === l.variantId));
        if (!held && !options.eventId) lines.push(l);
        continue;
      }
      const line = lineOf(l, kept);
      if (line) lines.push(line);
    }
    if (lines.length === 0) continue;

    const ids = new Set<string>();
    for (const l of lines) for (const s of sharesOf(l)) ids.add(s.eventId);
    const events = [...ids].map((id) => eventById.get(id)).filter((e): e is EventRef => !!e).sort((a, b) => a.date.localeCompare(b.date));
    const due = events[0]?.date;
    const variantIds = new Set(lines.map((l) => l.variantId));
    cards.push({
      key,
      supplierId: g.supplierId,
      supplierName: g.supplierName,
      lines,
      cost: round2(lines.reduce((s, l) => s + (l.cost ?? 0), 0)),
      partial: lines.some((l) => l.cost === undefined),
      consumable: lines.some((l) => !isRental(l)),
      rented: lines.some(isRental),
      events,
      due,
      late: due !== undefined && lateBy(due),
      declined:
        !!key &&
        orders.some(
          (o) => o.supplierId === key && o.status === "declined" && o.windowFrom <= report.to && report.from <= o.windowTo && o.lines.some((x) => variantIds.has(x.variantId)),
        ),
      windowFrom: due ?? report.from,
      windowTo: events.at(-1)?.date ?? report.to,
    });
  }

  const unsourced = cards.find((c) => c.key === "");
  const send = cards
    .filter((c) => c.key !== "")
    .sort((a, b) => Number(b.late) - Number(a.late) || (a.due ?? "").localeCompare(b.due ?? "") || a.supplierName.localeCompare(b.supplierName, "he"));

  // ── the sent orders over this window ───────────────────────────────────────────────────────────
  const rowOf = (o: Order): OrderRow => {
    const perEvent = need.get(o.supplierId);
    const events = report.events.filter((e) => inWindow(o, e.date) && perEvent?.has(e.eventId));
    return { order: o, events: options.eventId ? events.filter((e) => e.eventId === options.eventId) : events };
  };
  const shown = orders
    .filter((o) => o.status !== "declined" && o.windowFrom <= report.to && report.from <= o.windowTo)
    .map(rowOf)
    // With an event chosen, only the orders that are for it.
    .filter((r) => !options.eventId || r.events.length > 0);
  const waiting = shown.filter((r) => r.order.status === "sent");
  const confirmed = shown.filter((r) => isAnswered(r.order.status));

  // ── each event's progress ─────────────────────────────────────────────────────────────────────
  const RANK: Record<Step, number> = { confirmed: 0, waiting: 1, unsent: 2 };
  const byEvent = report.events.map((event) => {
    const suppliers: EventProgress["suppliers"] = [];
    for (const [key, perEvent] of need) {
      const of = perEvent.get(event.eventId);
      if (!of) continue;
      // A supplier is confirmed for the event only when every share is; unsent while any share is.
      const step: Step = of.includes("unsent") ? "unsent" : of.includes("waiting") ? "waiting" : "confirmed";
      const c = spend.get(key)?.get(event.eventId) ?? { cost: 0, partial: false };
      suppliers.push({ key, name: nameOf.get(key) ?? "", step, cost: c.cost, partial: c.partial });
    }
    suppliers.sort((a, b) => RANK[a.step] - RANK[b.step] || a.name.localeCompare(b.name, "he"));
    const steps = suppliers.map((x) => x.step);
    return { event, steps, suppliers, late: steps.includes("unsent") && lateBy(event.date) };
  });

  return { send, unsourced, waiting, confirmed, byEvent };
}

/** A rental line names its event, so the supplier knows which day — the order drawer's words. */
export function describeLine(l: CardLine): string {
  return isRental(l) ? `${l.label} — ${l.eventLabel} (${l.date})` : l.label;
}

/** A card's lines as they are sent. */
export function orderLinesOf(card: Pick<SendCard, "lines">): OrderLineInput[] {
  return card.lines.map((l) => ({
    variantId: l.variantId,
    description: describeLine(l),
    quantity: l.quantity,
    unitLabel: l.unitLabel,
    unitCost: l.cost === undefined || l.quantity === 0 ? undefined : round2(l.cost / l.quantity),
  }));
}

/** "היום" / "מאתמול" / "יומיים" / "5 ימים" — how long an order has waited. */
export function waitedWords(sentDay: string, today: string): string {
  const d = Math.max(0, daysBetween(sentDay, today));
  return d === 0 ? "היום" : d === 1 ? "מאתמול" : d === 2 ? "יומיים" : `${d} ימים`;
}

/** The reminder a studio sends a supplier who has not answered — a WhatsApp message, since an
 *  unlinked supplier has no inbox and a linked one reads WhatsApp sooner than an app. */
export function reminderText(order: Order, studioName?: string): string {
  const lines = order.lines.map((l) => `• ${l.description} — ${l.quantity} ${l.unitLabel}`).join("\n");
  // The local day it was sent — at 1am in Israel the UTC date is still yesterday.
  const sent = new Date(order.sentAt);
  const day = `${sent.getDate()}.${sent.getMonth() + 1}`;
  return `שלום, תזכורת להזמנה ששלחנו ב־${day}${studioName ? ` (${studioName})` : ""}:\n${lines}\nנשמח לאישור. תודה!`;
}
