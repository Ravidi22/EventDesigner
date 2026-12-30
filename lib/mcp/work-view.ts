// What an AI app is shown of the studio's working days (EVE-224): its meetings, the runway, one event's
// production and what to order. PLAIN and pure (`check:mcp-work`): the tools in ./tools-work.ts and
// ./tools-supply.ts hand it what the app's own reads returned.
//
// ⚠ NEVER A COST OR A MARGIN here (DECIDE 7), and never a sum a client owes: what to order says how
// many and from whom, not what it costs. Billing is a person's, on its own screen.
import { APPOINTMENT_KIND_LABEL, APPOINTMENT_KINDS, type Appointment, type AppointmentKind } from "@/lib/appointments/types";
import type { ProcurementReport } from "@/lib/suppliers/procurement";
import { ORDER_STATUS_LABEL, type Order } from "@/lib/orders/types";
import type { EventProduction, LoadInFacts } from "@/lib/production/actions";
import { LANE_LABEL, type LaneId, type Runway, type RunwayRow } from "@/lib/production/runway";
import { fold } from "./names";

// ── meetings ──

/** A studio's kinds. A tasting is a venue's (lib/hosting), and a venue connects no AI app. */
export const MEETING_KINDS = APPOINTMENT_KINDS.filter((k) => k !== "tasting") as [AppointmentKind, ...AppointmentKind[]];

export function meetingView(a: Appointment, eventName?: string) {
  return {
    id: a.id,
    date: a.date,
    ...(a.time ? { time: a.time, durationMinutes: a.durationMin } : {}),
    kind: a.kind,
    kindLabel: APPOINTMENT_KIND_LABEL[a.kind],
    ...(a.clientName.trim() ? { with: a.clientName } : {}),
    ...(a.phone.trim() ? { phone: a.phone } : {}),
    ...(a.eventId ? { eventId: a.eventId, ...(eventName ? { event: eventName } : {}) } : {}),
    ...(a.note.trim() ? { note: a.note } : {}),
    ...(a.done ? { held: true } : {}),
  };
}

export interface MeetingInput {
  date?: string;
  time?: string;
  durationMinutes?: number;
  kind?: AppointmentKind;
  with?: string;
  phone?: string;
  note?: string;
  eventId?: string;
}

/** A day that exists: 2026-02-31 has the right shape and is refused in words, not by the database. */
export function realDay(day: string): boolean {
  const at = new Date(`${day}T12:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day;
}

/** A new meeting, or `current` with only what was named changed. `event`: the one it is about. */
export function meetingFrom(
  current: Appointment | null,
  given: MeetingInput,
  event: { id: string; clientName: string; venueId?: string; phone?: string } | undefined,
  now: { id: string; at: number },
): { meeting: Appointment } | { error: string } {
  const date = given.date ?? current?.date;
  if (!date) return { error: "לפגישה צריך תאריך." };
  if (!realDay(date)) return { error: `אין יום כזה: ${date}.` };
  const time = given.time !== undefined ? given.time || undefined : current?.time;
  const { eventId: _e, venueId: _v, time: _t, ...kept } = current ?? { id: now.id, clientName: "", phone: "", date, durationMin: 60, kind: "consultation" as const, note: "", createdAt: now.at };
  void _e; void _v; void _t;
  // An event named with it gives the meeting its people and its place, as opening one from the event does.
  const eventId = event?.id ?? current?.eventId;
  const venueId = event ? event.venueId : current?.venueId;
  return {
    meeting: {
      ...kept,
      date,
      ...(time ? { time } : {}),
      durationMin: given.durationMinutes ?? kept.durationMin,
      kind: given.kind ?? kept.kind,
      clientName: (given.with ?? (kept.clientName || event?.clientName || "")).trim(),
      phone: (given.phone ?? (kept.phone || event?.phone || "")).trim(),
      note: given.note ?? kept.note,
      ...(eventId ? { eventId } : {}),
      ...(venueId ? { venueId } : {}),
    },
  };
}

// ── the runway ──

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** A payment that is late says so, without how much. */
const alertOf = (r: RunwayRow) => (r.action?.target === "billing" ? `${r.event.paymentLate?.label ?? "תשלום"} באיחור` : r.alert);

function runwayRow(r: RunwayRow) {
  const { event: e } = r;
  return {
    eventId: e.id,
    name: e.clientName,
    date: e.date || null,
    daysUntil: r.daysUntil,
    stage: LANE_LABEL[r.lane],
    ...(r.alert ? { needsAttention: alertOf(r) } : {}),
    steps: r.checkpoints.map((c) => ({ step: c.label, done: c.done, ...(c.dueDate && !c.done ? { due: c.dueDate } : {}), ...(c.late ? { late: true } : {}) })),
    ...(e.crew?.length ? { crew: e.crew.map((p) => p.name) } : {}),
    ...(e.orders ? { orders: e.orders } : {}),
  };
}

export function runwayView(r: Runway, ask: { stage?: LaneId; attentionOnly?: boolean; limit: number; offset: number }) {
  // What is over is asked for by name: nobody chases it, and it is most of a studio's history.
  const rows = r.rows.filter((x) => (ask.stage ? x.lane === ask.stage : x.lane !== "closed") && (!ask.attentionOnly || !!x.alert));
  const page = rows.slice(ask.offset, ask.offset + ask.limit);
  const shown = new Set(page.map((x) => x.event.id));
  return {
    total: rows.length,
    events: page.map(runwayRow),
    clashes: r.collisions.filter((c) => c.eventIds.some((id) => shown.has(id))).map((c) => ({ eventIds: c.eventIds, message: c.message })),
    ...(ask.offset + page.length < rows.length ? { nextOffset: ask.offset + page.length } : {}),
  };
}

const STATE_WORD = { none: "לא הוזמן", sent: "נשלחה הזמנה", confirmed: "הספק אישר", declined: "הספק דחה" } as const;

export function productionView(p: EventProduction, load: LoadInFacts) {
  const { readiness: r, outputs: o } = p;
  const sheet = (s: { documentVersion: number; at: number } | undefined) => (s ? { made: day(s.at), ...(o.currentVersion !== undefined && s.documentVersion !== o.currentVersion ? { drawingChangedSince: true } : {}) } : null);
  return {
    crew: p.crew,
    deliveries: load.deliveries.map((d) => ({
      supplier: d.supplierName,
      ...(d.contactName ? { contact: d.contactName } : {}),
      ...(d.phone ? { phone: d.phone } : {}),
      status: d.statusLabel,
      lines: d.lines.map((l) => ({ item: l.description, quantity: l.quantity, unit: l.unitLabel })),
    })),
    equipment: r
      ? {
          // What is fine is counted and not listed: the answer is read for what is missing.
          enoughInStore: r.summary.ownedOk,
          short: r.owned.filter((x) => x.shortfall).map((x) => ({ item: x.label, needed: x.needed, ...(x.elsewhere ? { otherEventsThatDay: x.elsewhere } : {}), have: x.stockQty, missing: x.shortfall })),
          neverCounted: r.owned.filter((x) => x.stockQty === undefined).map((x) => ({ item: x.label, needed: x.needed })),
          fromSuppliers: r.sourced.map((x) => ({ item: x.label, needed: x.needed, unit: x.unitLabel, ...(x.supplierName ? { supplier: x.supplierName } : {}), ordered: x.ordered, state: STATE_WORD[x.state] })),
          ...(p.measured ? {} : { note: "וילונות נספרו לפי הרוחב שבקטלוג: אין גישה למידות של המתחם." }),
        }
      : null,
    sheets: { packingList: sheet(o.packing), placementMap: sheet(o.map), quote: sheet(o.quote) },
    ...(p.proposalSince ? { clientChangesWaitingSince: day(p.proposalSince) } : {}),
  };
}

// ── what to order, and what was ──

export function procurementView(r: ProcurementReport) {
  const line = (l: { variantId: string; label: string; quantity: number; unitLabel: string; spare?: { units: number } }) => ({ item: l.label, quantity: l.quantity, unit: l.unitLabel, ...(l.spare ? { ofItSpare: l.spare.units } : {}) });
  return {
    from: r.from,
    to: r.to,
    events: r.events.map((e) => ({ eventId: e.eventId, name: e.label, date: e.date })),
    coverage: { eventsInRange: r.coverage.events, confirmed: r.coverage.committed, withoutDrawing: r.coverage.undrawn, countedNotMeasured: r.coverage.unmeasured, notConfirmedYet: r.potential.events },
    toBuy: r.order.map((g) => ({ supplier: g.supplierId ? g.supplierName : null, lines: g.lines.map(line) })),
    toRent: r.rentals.map((g) => ({ supplier: g.supplierId ? g.supplierName : null, lines: g.lines.map((l) => ({ ...line(l), eventId: l.eventId, event: l.eventLabel, date: l.date })) })),
    fromStore: r.stock.map((s) => ({ item: s.label, mostInOneDay: s.peak, onDay: s.peakDate, unit: s.unitLabel, have: s.stockQty ?? null, ...(s.shortfall ? { missing: s.shortfall } : {}) })),
  };
}

export const orderView = (o: Order) => ({
  id: o.id,
  supplier: o.supplierName,
  from: o.windowFrom,
  to: o.windowTo,
  status: ORDER_STATUS_LABEL[o.status],
  sent: o.sentAt.slice(0, 10),
  ...(o.answeredAt ? { answered: o.answeredAt.slice(0, 10) } : {}),
  ...(o.note ? { note: o.note } : {}),
  ...(o.reply ? { supplierReply: o.reply } : {}),
  lines: o.lines.map((l) => ({ item: l.description, quantity: l.quantity, unit: l.unitLabel })),
});

// ── people by name ──

/** The people of the business these words name, each once; a name two people share is asked about. */
export function peopleNamed(team: readonly { id: string; name: string }[], wanted: readonly string[]): { ids: string[] } | { error: string; options: { id: string; name: string }[] } {
  const ids = new Set<string>();
  const options = team.map(({ id, name }) => ({ id, name }));
  for (const w of wanted) {
    const hits = team.filter((m) => m.id === w || fold(m.name) === fold(w));
    const near = hits.length ? hits : team.filter((m) => fold(m.name).split(" ").includes(fold(w)));
    if (near.length !== 1) return { error: near.length ? `יש כמה אנשים בשם ״${w}״. לאיזה מהם הכוונה?` : `אין בצוות ״${w}״.`, options: near.length ? near.map(({ id, name }) => ({ id, name })) : options };
    ids.add(near[0].id);
  }
  return { ids: [...ids] };
}
