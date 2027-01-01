// The one door the CLIENT price goes to the client portal through (EVE-212, spec 2026-12-28 §3.2): each
// open item's list price, what a proposal would change at list price, and the issued quote as its
// designer laid it out. PURE. Nothing leaves here while the event's `prices` is "off", and what the
// STUDIO pays is not read here at all (npm run check:costs).
import { chairOf, defaultChair } from "@/lib/catalog/chairs";
import type { PriceUnit, Product } from "@/lib/catalog/types";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { measureContext, placeSettingQuote, priceLookup } from "@/lib/outputs/lookup";
import { quoteSections, type QuoteSection } from "@/lib/outputs/quote-sections";
import type { ZoneSheet } from "@/lib/outputs/zone-sheets";
import { DEFAULT_LAYOUT, discountShown, extrasSection, quoteFigures, resolveSections, type QuoteFigures, type QuoteLayout, type ResolvedSection } from "@/lib/quotes/layout";
import type { VenueStructure } from "@/lib/venues/structure";
import { isOpenFor, type ClientAccess } from "./access";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface ClientPrice {
  price: number;
  unit?: PriceUnit;
}

/** What each open item costs the client, by the id it is placed under. {} unless item prices are on. */
export function clientPrices(products: readonly Product[], access: ClientAccess): Record<string, ClientPrice> {
  const out: Record<string, ClientPrice> = {};
  if (access.prices !== "items") return out;
  for (const p of products) {
    if (!isOpenFor(p, access)) continue;
    const add = (id: string, price: number | undefined) => {
      if (price !== undefined) out[id] = { price, ...(p.priceUnit && p.priceUnit !== "unit" ? { unit: p.priceUnit } : {}) };
    };
    if (p.variants.length === 0) add(p.id, p.unitPrice);
    else for (const v of p.variants) add(v.id, v.unitPrice ?? p.unitPrice);
  }
  return out;
}

/** What the quote would list for this drawing, under its own switch for the table sets (QuoteLayout.sets). ⚠ Reads the catalog in scope: call it inside `inCatalog`. */
export function listedSections(doc: DesignDocumentContent, structure: VenueStructure, zones: readonly ZoneSheet[], placeSettings: boolean, sets: boolean | null = null): QuoteSection[] {
  const fallback = defaultChair();
  return quoteSections(doc, {
    lookup: priceLookup,
    ctx: measureContext(structure, doc),
    zones: zones.flatMap((z) => (z.zone ? [{ id: z.zone.zone.id, name: z.zone.zone.name, doc: z.doc }] : [])),
    chairOf: (t) => chairOf(t, fallback),
    ...placeSettingQuote(doc, sets, placeSettings),
  });
}

export interface PriceEstimate {
  /** The proposal's list price less its base's. */
  change: number;
  /** Something it adds has no price in the catalog, so the figure is short of it. */
  partial: boolean;
  vatIncluded: boolean;
}

/** What a proposal would change at list price: before any agreed price or discount, never a total. Counted
 *  as the quote counts, chairs and vases with what brings them. ⚠ Inside `inCatalog`. */
export function estimatedChange(base: DesignDocumentContent, content: DesignDocumentContent, structure: VenueStructure, opts: { placeSettings: boolean; sets?: boolean | null; vatIncluded: boolean }): PriceEstimate {
  // Both under the designer's drawing's rule: what the client drew on it is the same event.
  const listed = (doc: DesignDocumentContent) => listedSections(base.tables.length ? { ...doc, defaultSets: base.defaultSets } : doc, structure, [], opts.placeSettings, opts.sets).flatMap((s) => s.lines);
  const [before, after] = [listed(base), listed(content)];
  const sum = (lines: typeof before) => lines.reduce((n, l) => n + (l.priced ? l.lineTotal : 0), 0);
  const known = new Map<string, number>();
  for (const l of before) if (!l.priced || l.partial) known.set(l.variantId, (known.get(l.variantId) ?? 0) + l.quantity);
  const now = new Map<string, number>();
  for (const l of after) if (!l.priced || l.partial) now.set(l.variantId, (now.get(l.variantId) ?? 0) + l.quantity);
  return { change: round2(sum(after) - sum(before)), partial: [...now].some(([id, n]) => n > (known.get(id) ?? 0)), vatIncluded: opts.vatIncluded };
}

/** The issued quote as the client reads it: the designer's order, titles, notes and gifts, and only the
 *  prices its price mode prints. `issued.total` is what was sent: when today's catalog no longer adds up to
 *  it, the quote is shown by its total alone rather than with lines nobody was sent. */
export function quoteAsSent(
  raw: QuoteSection[],
  issued: { layout: QuoteLayout | null; total: number },
  tax: { vatRate: number; vatIncluded: boolean },
): { layout: QuoteLayout; sections: ResolvedSection[]; figures: QuoteFigures } {
  const stored = issued.layout ?? DEFAULT_LAYOUT;
  const extras = extrasSection(stored);
  // The words that were sent, never the catalog's of today (QuoteLayout.sentIncludes).
  const all = extras ? [...raw, extras] : raw;
  const sent = stored.sentIncludes;
  const sections = sent ? resolveSections(all.map((s) => ({ ...s, lines: s.lines.map(({ includes: _now, ...l }) => l) })), { ...stored, includes: sent }) : resolveSections(all, stored);
  let figures = quoteFigures(sections, stored, tax);
  let layout = stored;
  if (Math.abs(figures.total - issued.total) > 0.005) {
    const r = Math.max(0, tax.vatRate);
    layout = { ...stored, priceMode: "total", showDiscount: false };
    figures = quoteFigures([], { ...layout, finalPrice: tax.vatIncluded ? issued.total : round2(issued.total / (1 + r)) }, tax);
    figures = { ...figures, total: issued.total, net: round2(issued.total - figures.vat) };
  }
  const areas = layout.priceMode !== "total";
  const lines = layout.priceMode === "itemized";
  const discount = discountShown(layout, figures);
  return {
    // What the designer left out, and the typed price behind the figures, are not the client's to read.
    layout: { ...layout, finalPrice: null, hidden: [], gifts: [], photos: {}, extras: [], titles: {}, notes: {}, order: [], includes: {}, sentIncludes: null },
    sections: sections.map((s) => ({
      ...s,
      defaultTitle: s.title,
      subtotal: areas ? s.subtotal : 0,
      lines: s.lines.map((given) => {
        // Which area lines it stands for is the designer's tools' business.
        const l = { ...given, keys: [] };
        if (lines) return l;
        const { unitPrice: _unit, partial: _partial, ...rest } = l;
        return { ...rest, lineTotal: 0, priced: true };
      }),
    })),
    figures: { ...figures, unpriced: 0, hidden: 0, ...(discount ? {} : { catalogSum: 0, discount: 0 }) },
  };
}
