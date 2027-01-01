// What to order, derived from the drawings — the fifth renderer over the design document.
//
// Pure, with an injected lookup, exactly like aggregate.ts and quote.ts: no catalog import at
// runtime, no database, no React, so the self-check at the bottom runs under plain node.
//
// ── THE ONE IDEA IN THIS FILE ──────────────────────────────────────────────────────────────────
//
// "How much do I use per month" is the wrong question for most of a designer's catalog, and asking
// it produces a confidently wrong number. One 30-metre carpet laid at four events in a month is
// 30 metres of ASSET, not 120 metres of purchasing — a monthly sum would tell a studio that owns one
// chuppah to go and buy four. So the reduction is chosen by what KIND of stock an item is
// (Product.stockKind), and the three kinds get three different questions:
//
//   consumable → SUM over the window. It is used up, so the total is the order.
//   owned      → PEAK CONCURRENT demand, against how many are owned. The question is never "how
//                many this month", it is "does the busiest morning or evening exceed what I have".
//   rented     → NEITHER. A rental is brought in for one event and returned, so it is a list of
//                order lines — one per event, per date, per supplier — and summing across events
//                would describe a single enormous delivery that never happens.
//
// ── TWO THINGS THIS REFUSES TO GUESS ───────────────────────────────────────────────────────────
//
// Only events with an issued quote feed the order (`EventDemand.committed`). Everything earlier is
// totalled separately as `potential` and rendered greyed: a first meeting is not a reason to buy
// flowers, and an ordering screen that cannot tell the difference is one that will be ignored after
// the first wasted delivery.
//
// An event with no drawing contributes NOTHING, and that is counted and reported rather than
// silently absorbed (`coverage.undrawn`). A purchase forecast that quietly omits a third of the
// month is worse than no forecast, because it looks complete.
import { PRICE_UNIT_LABEL, type StockKind } from "@/lib/catalog/types";
import type { MeasureUnit } from "@/lib/design-document/measure";
import type { DayPart } from "@/lib/events/day-part";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** What procurement needs to know about one catalog item. */
export interface ProcurementItem {
  label: string; // "מפה · זהב"
  categoryLabel: string;
  stockKind: StockKind;
  supplierId?: string;
  supplierName?: string;
  /** What the PLAN measures this in — units, metres, m². */
  unit: MeasureUnit;
  /** What the SUPPLIER sells it in, when that differs ("גבעולים"). */
  orderUnit?: string;
  /** Order-units per placed unit — 7 stems per centrepiece. Absent = 1. */
  orderFactor?: number;
  /** A flower of an AREA MIX (EVE-211): its stems per m². Its rows are already whole stems
   *  (demand.ts derivedRows), so its orderFactor is absent: stems carried as m² × this would be rounded
   *  on the way (`procurementReport` keeps two decimals) and ordered a fraction off what is packed. */
  stemsPerM2?: number;
  /** פחת — whole percent ordered on top of the count, consumables only (Product.spareRate, else
   *  the category's default). A rule, never a usage figure. Absent = 0. */
  spareRate?: number;
  /** Cost per ORDER unit, always. When there is no separate order unit the two coincide, so this
   *  stays one number with one meaning rather than a column that means something different
   *  depending on a neighbouring field. */
  costPrice?: number;
  /** How many the studio owns. Absent = "not counted", which is a real and different answer from
   *  zero: it makes the item show demand and claim no shortfall. */
  stockQty?: number;
}

export type ProcurementLookup = (variantId: string) => ProcurementItem | undefined;

/** One event's demand — the packing list, already including its spares. */
export interface EventDemand {
  eventId: string;
  label: string;
  /** ISO `yyyy-mm-dd`. Lexicographic order is chronological order, which is why the dates stay
   *  strings all the way through this file rather than becoming Dates and picking up a timezone. */
  date: string;
  /** Which half of that day. What a morning used is free for the evening (lib/events/day-part.ts). */
  part: DayPart;
  /** Has an issued quote. Only these feed the order. */
  committed: boolean;
  /** Has a design document. A false here is what `coverage.undrawn` counts. */
  drawn: boolean;
  /** Measured against the venue's real wall graph. False means a drape fell back to its catalog
   *  width — the quantity is a floor, not a measurement, and the screen has to say so. */
  measured: boolean;
  rows: { variantId: string; quantity: number }[];
}

export interface OrderLine {
  variantId: string;
  label: string;
  /** In ORDER units — placed quantity × orderFactor, the spare included. */
  quantity: number;
  unitLabel: string;
  /** How much of `quantity` is the פחת, in order units, and the rate it came from — so the screen
   *  can say "+21 (10% פחת)" beside the line. Absent when the item has no rate. */
  spare?: { units: number; rate: number };
  /** quantity × costPrice, when a cost is known. */
  cost?: number;
  /** A consumable's line is a SUM over the window's events; these are its addends, one per event,
   *  in the same order units. What lets /suppliers tell which events a sent order already covers
   *  (lib/suppliers/to-order.ts) — the line alone cannot say. Absent on a rental (one event each). */
  parts?: LinePart[];
}

/** One event's share of a summed consumable line. */
export interface LinePart {
  eventId: string;
  date: string;
  /** Order units, the spare included — `orderQuantity` of that event's placed count. */
  quantity: number;
  /** The spare share of `quantity`, order units. */
  spare?: number;
  cost?: number;
}

/** A committed event in the window — what the order is FOR. */
export interface EventRef {
  eventId: string;
  label: string;
  date: string;
}

export interface RentalLine extends OrderLine {
  eventId: string;
  eventLabel: string;
  date: string;
}

export interface SupplierGroup<L extends OrderLine = OrderLine> {
  /** Absent = items with no supplier set yet, and derived consumables (candles off a candlestick),
   *  which have no catalog row of their own to hang a supplier on. */
  supplierId?: string;
  supplierName: string;
  lines: L[];
  /** Sum of the lines whose cost is known. */
  cost: number;
  /** True when at least one line has no cost — the group total is a floor, and must not be
   *  presented as the price of the delivery. */
  partial: boolean;
}

export interface StockLine {
  variantId: string;
  label: string;
  /** The largest demand in any single morning or evening in the window, in PLACED units. */
  peak: number;
  peakDate: string;
  peakPart: DayPart;
  /** How many events share that peak — what makes the number make sense at a glance. */
  peakEvents: number;
  unitLabel: string;
  stockQty?: number;
  /** peak − stockQty, only when a count exists and the peak exceeds it. */
  shortfall?: number;
}

export interface ProcurementReport {
  from: string;
  to: string;
  coverage: {
    /** Events in the window, whatever their state. */
    events: number;
    /** …of which have an issued quote and therefore feed the order. */
    committed: number;
    /** …of which have no drawing at all and therefore contribute nothing. */
    undrawn: number;
    /** …of which were counted rather than measured, for want of the venue's plan. */
    unmeasured: number;
  };
  order: SupplierGroup[];
  rentals: SupplierGroup<RentalLine>[];
  stock: StockLine[];
  /** The committed events in the window, by date — every one the lines above were summed from. */
  events: EventRef[];
  /** Estimated spend on the committed events. */
  cost: number;
  costPartial: boolean;
  /** Events with no issued quote: what they would cost if every one of them closed. Shown so the
   *  exposure is visible, never added to the order. */
  potential: { events: number; cost: number };
}

const NO_SUPPLIER = "ללא ספק";

/** Order-units for a placed quantity: × the order factor, then the פחת on top for a consumable
 *  (a rental is returned whole, so it takes none). Shared with the event's readiness
 *  (lib/production/readiness.ts) so the order and the day it covers count the same units. */
export function orderQuantity(quantity: number, item: ProcurementItem): number {
  const base = round2(quantity * (item.orderFactor ?? 1));
  const rate = item.stockKind === "consumable" ? (item.spareRate ?? 0) : 0;
  return rate > 0 ? round2(base * (1 + rate / 100)) : base;
}

/** The spare share of an order quantity, for the line's note. */
function spareOf(quantity: number, item: ProcurementItem): OrderLine["spare"] {
  const rate = item.stockKind === "consumable" ? (item.spareRate ?? 0) : 0;
  if (rate <= 0) return undefined;
  const base = round2(quantity * (item.orderFactor ?? 1));
  return { units: round2(orderQuantity(quantity, item) - base), rate };
}

function unitLabelOf(item: ProcurementItem): string {
  // An explicit order unit wins: the florist sells stems whatever the plan counts. Otherwise the
  // label follows the price unit, minus its leading preposition — "למטר" is how a PRICE reads, but
  // a quantity reads "14 מטר".
  if (item.orderUnit) return item.orderUnit;
  return item.unit === "unit" ? "יחידות" : item.unit === "m" ? "מטר" : 'מ"ר';
}

/** Collect lines into supplier groups, sorted by supplier then by label. */
function group<L extends OrderLine>(
  entries: { item: ProcurementItem; line: L }[],
): SupplierGroup<L>[] {
  const groups = new Map<string, SupplierGroup<L>>();
  for (const { item, line } of entries) {
    const key = item.supplierId ?? "";
    const g = groups.get(key) ?? {
      supplierId: item.supplierId,
      supplierName: item.supplierName ?? NO_SUPPLIER,
      lines: [] as L[],
      cost: 0,
      partial: false,
    };
    g.lines.push(line);
    if (line.cost === undefined) g.partial = true;
    else g.cost = round2(g.cost + line.cost);
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, lines: g.lines.sort((a, b) => a.label.localeCompare(b.label, "he")) }))
    // Unsourced rows sink to the bottom: they are the ones needing a decision, not a phone call.
    .sort((a, b) =>
      a.supplierId === b.supplierId
        ? 0
        : !a.supplierId
          ? 1
          : !b.supplierId
            ? -1
            : a.supplierName.localeCompare(b.supplierName, "he"),
    );
}

export function procurementReport(
  demands: EventDemand[],
  lookup: ProcurementLookup,
  window: { from: string; to: string },
): ProcurementReport {
  const inWindow = demands.filter((d) => d.date >= window.from && d.date <= window.to);
  const committed = inWindow.filter((d) => d.committed);

  // ── consumables: one summed line per variant ─────────────────────────────────────────────────
  const consumed = new Map<string, number>();
  const consumedBy = new Map<string, Map<string, { date: string; placed: number }>>(); // variantId → eventId → placed
  // ── rentals: one line per (event, variant) ───────────────────────────────────────────────────
  const rentalEntries: { item: ProcurementItem; line: RentalLine }[] = [];
  // ── owned: demand per variant per DATE AND HALF, so the peak is a max over them ────────────
  const perSlot = new Map<string, Map<string, number>>(); // variantId → "date|part" → quantity
  const eventsInSlot = new Map<string, Set<string>>(); // "date|part" → eventIds

  for (const d of committed) {
    const slot = `${d.date}|${d.part}`;
    const there = eventsInSlot.get(slot) ?? new Set<string>();
    there.add(d.eventId);
    eventsInSlot.set(slot, there);

    for (const row of d.rows) {
      const item = lookup(row.variantId);
      if (!item) continue;
      if (item.stockKind === "consumable") {
        consumed.set(row.variantId, round2((consumed.get(row.variantId) ?? 0) + row.quantity));
        const byEvent = consumedBy.get(row.variantId) ?? new Map<string, { date: string; placed: number }>();
        const was = byEvent.get(d.eventId);
        byEvent.set(d.eventId, { date: d.date, placed: round2((was?.placed ?? 0) + row.quantity) });
        consumedBy.set(row.variantId, byEvent);
      } else if (item.stockKind === "rented") {
        const quantity = orderQuantity(row.quantity, item);
        rentalEntries.push({
          item,
          line: {
            variantId: row.variantId,
            label: item.label,
            quantity,
            unitLabel: unitLabelOf(item),
            cost: item.costPrice === undefined ? undefined : round2(quantity * item.costPrice),
            eventId: d.eventId,
            eventLabel: d.label,
            date: d.date,
          },
        });
      } else {
        const bySlot = perSlot.get(row.variantId) ?? new Map<string, number>();
        bySlot.set(slot, round2((bySlot.get(slot) ?? 0) + row.quantity));
        perSlot.set(row.variantId, bySlot);
      }
    }
  }

  const orderEntries: { item: ProcurementItem; line: OrderLine }[] = [];
  for (const [variantId, placed] of consumed) {
    const item = lookup(variantId)!;
    const quantity = orderQuantity(placed, item);
    orderEntries.push({
      item,
      line: {
        variantId,
        label: item.label,
        quantity,
        unitLabel: unitLabelOf(item),
        spare: spareOf(placed, item),
        cost: item.costPrice === undefined ? undefined : round2(quantity * item.costPrice),
        parts: [...(consumedBy.get(variantId) ?? [])]
          .map(([eventId, { date, placed: p }]) => {
            const q = orderQuantity(p, item);
            return {
              eventId,
              date,
              quantity: q,
              spare: spareOf(p, item)?.units,
              cost: item.costPrice === undefined ? undefined : round2(q * item.costPrice),
            };
          })
          .sort((a, b) => a.date.localeCompare(b.date)),
      },
    });
  }

  // The peak is taken over the MORNINGS AND EVENINGS of calendar days (Ravid, 2026-12-31: what went out
  // in the morning can go out again that evening), and turnaround is otherwise deliberately not
  // modelled: whether a carpet is back from Thursday's event in time for Friday's depends on load-out
  // times this app does not hold, and inventing them would make the shortfall a guess wearing a
  // number's clothes. Two events at once is the part that is certainly true.
  const stock: StockLine[] = [];
  for (const [variantId, bySlot] of perSlot) {
    const item = lookup(variantId)!;
    let peak = 0;
    let peakSlot = "";
    for (const [slot, quantity] of bySlot) {
      if (quantity > peak) {
        peak = quantity;
        peakSlot = slot;
      }
    }
    const shortfall =
      item.stockQty !== undefined && peak > item.stockQty ? round2(peak - item.stockQty) : undefined;
    stock.push({
      variantId,
      label: item.label,
      peak,
      peakDate: peakSlot.split("|")[0],
      peakPart: peakSlot.endsWith("|morning") ? "morning" : "evening",
      peakEvents: eventsInSlot.get(peakSlot)?.size ?? 0,
      unitLabel: unitLabelOf(item),
      stockQty: item.stockQty,
      shortfall,
    });
  }
  stock.sort((a, b) => (b.shortfall ?? -1) - (a.shortfall ?? -1) || a.label.localeCompare(b.label, "he"));

  const order = group(orderEntries);
  const rentals = group(rentalEntries);

  const cost = round2([...order, ...rentals].reduce((s, g) => s + g.cost, 0));
  const costPartial = [...order, ...rentals].some((g) => g.partial);

  // What the uncommitted half of the window would cost if it all closed.
  //
  // Consumables and rentals ONLY. An owned item is already paid for — counting a carpet the studio
  // has stood on for three years as money it is about to spend would make this number large,
  // meaningless, and worse than absent. What it is for is "if these all sign, what leaves the bank",
  // and for owned stock the answer is nothing (a shortfall is a different question, and the מלאי
  // section is where it is asked).
  let potentialCost = 0;
  for (const d of inWindow) {
    if (d.committed) continue;
    for (const row of d.rows) {
      const item = lookup(row.variantId);
      if (!item?.costPrice || item.stockKind === "owned") continue;
      potentialCost = round2(potentialCost + orderQuantity(row.quantity, item) * item.costPrice);
    }
  }

  return {
    from: window.from,
    to: window.to,
    coverage: {
      events: inWindow.length,
      committed: committed.length,
      undrawn: inWindow.filter((d) => !d.drawn).length,
      unmeasured: inWindow.filter((d) => d.drawn && !d.measured).length,
    },
    order,
    rentals,
    stock,
    events: committed
      .map((d) => ({ eventId: d.eventId, label: d.label, date: d.date }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label, "he")),
    cost,
    costPartial,
    potential: { events: inWindow.length - committed.length, cost: potentialCost },
  };
}

/** The price-unit label, re-exported so a screen rendering a cost field says "עלות למטר" with the
 *  same words the price field uses. */
export const costUnitLabel = (unit: MeasureUnit, orderUnit?: string): string =>
  orderUnit ? `ל${orderUnit}` : PRICE_UNIT_LABEL[unit];
