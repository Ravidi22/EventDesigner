// The flower areas INSIDE placed composites (EVE-211). Their stems are counted in the mix's own row, with
// every other area of the drawing (lib/outputs/aggregate.ts splitMixes), so two things are worked out
// here, once, for the packing list and for the order (lib/suppliers/demand.ts):
//
//   • how much of a mix belongs to which composite, for the crew to read;
//   • what SPARE COPIES of a composite (a רזרבה typed on its row) add to its mixes.
//
// Pure. Run: npm run check:flower-area-model
import type { CountedComposite } from "./composites";
import { measureTotals, stemAmounts, type MeasureContext } from "./measure";

/** One mix in every placed copy of one composite. */
export interface MixInside {
  productId: string;
  variantId: string;
  /** Placed copies of the composite, the ones without this mix too: a spare copy is an average one. */
  copies: number;
  m2: number;
  /** The same m², each area's density counted (stemAmounts). */
  stems: number;
}

export function mixesInside(composites: readonly CountedComposite[], ctx: MeasureContext, isMix: (variantId: string) => boolean): MixInside[] {
  const copies = new Map<string, number>();
  for (const c of composites) copies.set(c.productId, (copies.get(c.productId) ?? 0) + 1);
  const out = new Map<string, MixInside>();
  for (const c of composites) {
    const placements = c.doc.placements.filter((p) => isMix(p.variantId));
    if (placements.length === 0) continue;
    const doc = { ...c.doc, tables: [], placements };
    const mixCtx = { ...ctx, isAreaMix: isMix };
    const m2 = measureTotals(doc, mixCtx);
    const stems = stemAmounts(doc, mixCtx, m2);
    for (const variantId of new Set(placements.map((p) => p.variantId))) {
      const key = `${c.productId} ${variantId}`;
      const now = out.get(key) ?? { productId: c.productId, variantId, copies: copies.get(c.productId)!, m2: 0, stems: 0 };
      now.m2 = Math.round((now.m2 + (m2.get(variantId) ?? 0)) * 100) / 100;
      now.stems = Math.round((now.stems + (stems.get(variantId) ?? 0)) * 1e6) / 1e6;
      out.set(key, now);
    }
  }
  return [...out.values()];
}

/** What the spare copies of the composites in `inside` add to one mix. */
export function copySpare(inside: readonly Pick<MixInside, "productId" | "copies" | "m2" | "stems">[], spareOf: (productId: string) => number): { m2: number; stems: number } {
  let m2 = 0;
  let stems = 0;
  for (const i of inside) {
    const share = Math.max(0, spareOf(i.productId)) / i.copies;
    m2 += i.m2 * share;
    stems += i.stems * share;
  }
  return { m2: Math.round(m2 * 100) / 100, stems: Math.round(stems * 1e6) / 1e6 };
}
