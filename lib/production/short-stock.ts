// What this drawing needs beyond what the studio owns, said WHILE it is being drawn (Ravid, 2026-12-31:
// an item already out at another event must not surprise anyone on the day).
//
// The same sum as the event's readiness (./readiness.ts), on the live drawing: this event's count and
// its spares, with every other CONFIRMED event's in the same part of that day, against the counted
// stock. An item nobody counted claims nothing; a morning's items are free again by evening
// (lib/events/day-part.ts). A warning, never a block.
//
// Pure, and no cost: `npm run check:short-stock`.

/** What the day's other events take, and this event's typed spares: read once (fetchStockElsewhere). */
export interface StockElsewhere {
  spares: { variantId: string; quantity: number }[];
  others: { variantId: string; eventLabel: string; quantity: number }[];
}

export interface ShortItem {
  variantId: string;
  label: string;
  needed: number;
  stock: number;
  missing: number;
  /** Who else has it, most first. */
  others: { eventLabel: string; quantity: number }[];
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function shortStock(
  rows: Iterable<readonly [variantId: string, quantity: number]>,
  elsewhere: StockElsewhere,
  itemOf: (variantId: string) => { label: string; stock?: number } | undefined,
): ShortItem[] {
  const mine = new Map<string, number>();
  const add = (id: string, n: number) => mine.set(id, round2((mine.get(id) ?? 0) + n));
  for (const [id, n] of rows) add(id, n);
  // A spare of something not on the plan is still loaded.
  for (const s of elsewhere.spares) add(s.variantId, s.quantity);

  const out: ShortItem[] = [];
  for (const [variantId, needed] of mine) {
    const item = itemOf(variantId);
    if (item?.stock === undefined || needed <= 0) continue;
    const others = elsewhere.others.filter((o) => o.variantId === variantId).map(({ eventLabel, quantity }) => ({ eventLabel, quantity }));
    const missing = round2(needed + others.reduce((n, o) => n + o.quantity, 0) - item.stock);
    if (missing > 0) out.push({ variantId, label: item.label, needed, stock: item.stock, missing, others: others.sort((a, b) => b.quantity - a.quantity) });
  }
  return out.sort((a, b) => b.missing - a.missing || a.label.localeCompare(b.label, "he"));
}

/** "חסר במלאי: 2 · יש 6, כאן 4, ועוד 4 באירוע של לירון ויואב". */
export function shortWords(s: ShortItem): string {
  const where = s.others.map((o) => `ועוד ${o.quantity} באירוע של ${o.eventLabel}`).join(", ");
  return `חסר במלאי: ${s.missing} · יש ${s.stock}, כאן ${s.needed}${where ? `, ${where}` : ""}`;
}
