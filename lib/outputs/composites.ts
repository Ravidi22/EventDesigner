// A placed COMPOSITE counted as its catalog row (EVE-125; lib/design-document/composites.ts): what the
// packing list and the quote share — what one is made of, in the amounts they count everything else
// in, and what those parts come to.
//
// Pure, like the aggregations it serves: the catalog arrives through the callers' injected lookups.
// `npm run check:composites` holds it, end to end through the packing list and the quote.
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import type { Composition } from "@/lib/catalog/types";
import { measureTotals, type MeasureContext } from "@/lib/design-document/measure";
import { settingTotals } from "@/lib/design-document/setting-count";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** A catalog composite as a document of its own — what it is made of, standing nowhere. */
export const compositionDoc = (c: Composition): DesignDocumentContent => ({ calibration: { mmPerUnit: 1 }, tables: c.tables, placements: c.placements, groups: c.groups });

/**
 * What a composite is made of, as amounts per catalog row: what measureTotals counts (a stage as its
 * decks, an arrangement with its vase, a rug by its metres…), and each table's chairs as its chair's
 * row (`chairOf`) — counted here because a composite's chairs are part of it, where a loose table's
 * go to the chairs section. Chairs with no row to count them as are returned apart.
 */
export function compositeParts(
  doc: DesignDocumentContent,
  ctx: MeasureContext,
  chairOf?: (table: DesignTable) => string | undefined,
  known?: (variantId: string) => boolean,
): { parts: Map<string, number>; untypedChairs: number } {
  const parts = measureTotals(doc, ctx);
  // Its tables' place settings (EVE-132): the studio's pieces, seats × each — the setting's spare is
  // the loose packing list's, a composite's spare is a whole spare copy (partsWithSpare).
  for (const [v, n] of settingTotals(doc).pieces) parts.set(v, round2((parts.get(v) ?? 0) + n));
  let untypedChairs = 0;
  if (chairOf) {
    for (const t of doc.tables) {
      const seats = t.seats ?? 0;
      if (seats <= 0) continue;
      const chair = chairOf(t);
      if (chair && (!known || known(chair))) parts.set(chair, round2((parts.get(chair) ?? 0) + seats));
      else untypedChairs += seats;
    }
  }
  return { parts, untypedChairs };
}

/** A measure context for things standing in NO room: what reads the venue or the whole drawing (a
 *  wall's length, the walls a stage stands by, a rail or a קאנט read against the plan) is dropped. A
 *  catalog composite and a copy of it on a plan then measure alike — what the quote's "changed since
 *  it was placed" difference is taken in, so the parts nobody changed cancel to the agora. */
export function roomless(ctx: MeasureContext): MeasureContext {
  const { wallLengthMm: _w, wallDistance: _d, railLengthMm: _r, railAreaMm2: _a, edgeRunMm: _e, absorbed: _b, ...rest } = ctx;
  void _w;
  void _d;
  void _r;
  void _a;
  void _e;
  void _b;
  return rest;
}

/** Parts at their prices: the sum of what is priced, `partial` when something in it has no price, and
 *  `priced` when anything does. */
export function pricedParts(parts: ReadonlyMap<string, number>, priceOf: (variantId: string) => number | undefined): { total: number; partial: boolean; priced: boolean } {
  let total = 0;
  let partial = false;
  let priced = false;
  for (const [variantId, amount] of parts) {
    if (amount === 0) continue;
    const price = priceOf(variantId);
    if (price === undefined) partial = true;
    else {
      total += price * amount;
      priced = true;
    }
  }
  return { total: round2(total), partial, priced };
}

/** The difference between two sets of parts — what a changed copy has more (positive) or less
 *  (negative) of than the catalog's composite. */
export function partsDifference(now: ReadonlyMap<string, number>, was: ReadonlyMap<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  for (const id of new Set([...now.keys(), ...was.keys()])) {
    const d = round2((now.get(id) ?? 0) - (was.get(id) ?? 0));
    if (d !== 0) out.set(id, d);
  }
  return out;
}
