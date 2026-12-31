// What the event tools read (EVE-117 round 2, stages 2–4): one event of the acting person's business,
// its drawing, the venue it stands in and the business's rows — through the app's own reads, each
// scoped by currentActor() (inside runAsAiConnection, the token's person). And the packing list and
// quote, made by the same pure functions /outputs draws, over THIS business's rows (./catalog-scope.ts).
//
// ⚠ SERVER ONLY.
import { fetchEvent } from "@/lib/events/actions";
import { fetchDocument } from "@/lib/studio/actions";
import { fetchVenueGeometry, fetchVenues } from "@/lib/venues/actions";
import { eventPlan, type EventPlan } from "@/lib/events/plan";
import { emptyDocument, type DesignDocumentContent, type StoredDocument } from "@/lib/design-document/types";
import { ownMeasuresShown } from "@/lib/design-document/placed-size";
import type { EventSummary } from "@/lib/events/types";
import type { Product } from "@/lib/catalog/types";
import { packingList } from "@/lib/outputs/aggregate";
import { itemLookup, measureContext, placeSettingQuote, priceLookup } from "@/lib/outputs/lookup";
import { chairOf, defaultChair } from "@/lib/catalog/chairs";
import { quoteSections } from "@/lib/outputs/quote-sections";
import { zoneSheets } from "@/lib/outputs/zone-sheets";
import { extrasSection, normalizeLayout, quoteFigures, resolveSections, type QuoteLayout } from "@/lib/quotes/layout";
import type { BusinessSettings } from "@/lib/settings/types";
import { resolve, seatLookups } from "@/lib/studio/catalog-resolver";
import { readAllProducts } from "./catalog-read";
import { inCatalog } from "./catalog-scope";
import { countsReader, withSeated } from "@/lib/seating/units";
import type { SeatedCounts } from "@/lib/seating/view";
import { takesVessel, vesselOf } from "@/lib/catalog/vessel";
import { designView, fixtureViews, packingView } from "./event-view";
import { placesOnTables } from "./design-places";

export interface EventScope {
  event: EventSummary;
  /** The drawing as stored (null = never drawn), with its revision. */
  stored: StoredDocument | null;
  doc: DesignDocumentContent;
  plan: EventPlan;
  products: Product[];
}

/** One event of the caller's business and everything a tool reads with it, or null. */
export async function readEventScope(eventId: string): Promise<EventScope | null> {
  const event = await fetchEvent(eventId);
  if (!event) return null;
  const [stored, geometry, products] = await Promise.all([fetchDocument(eventId), fetchVenueGeometry(event.venueId), readAllProducts()]);
  const plan = eventPlan(event, geometry);
  return { event, stored, doc: stored?.content ?? emptyDocument(geometry.mmPerUnit || 1), plan, products };
}

/** Venue id → name, for every venue the business can open. */
export async function venueNames(): Promise<(id: string) => string | undefined> {
  const names = new Map((await fetchVenues()).map((v) => [v.id, v.name]));
  return (id) => names.get(id);
}

/** What is drawn. `counts`: how many of the event's guests sit where (EVE-213), told in place of the numbers
 *  typed on the tables when it has a guest list, as every screen does. */
export function designOf(s: EventScope, counts: SeatedCounts | null = null) {
  return inCatalog(
    s.products,
    () => {
      const fallback = defaultChair();
      const at = counts && counts.parties > 0 ? countsReader()(s.doc, seatLookups.benchOf, counts.byRef) : null;
      const view = designView(at ? withSeated(s.doc, at.byUnit, at.units) : s.doc, s.plan, {
        label: (id) => resolve(id)?.label,
        category: (id) => resolve(id)?.category,
        chairOf: (t) => chairOf(t, fallback),
        measures: (p) => ownMeasuresShown(p, resolve(p.variantId)?.product),
        product: (id) => resolve(id)?.product,
        places: placesOnTables(s.doc),
        vaseOf: (p) => {
          const vase = takesVessel(resolve(p.variantId)?.product) ? vesselOf(p, (v) => resolve(v)?.product) : undefined;
          return vase ? resolve(vase)?.label : undefined;
        },
      });
      const composites = (s.doc.composites ?? []).map((c) => ({ id: c.id, name: resolve(c.productId)?.label ?? "פריט מורכב" }));
      const venueFixtures = fixtureViews(s.doc, s.plan);
      return { ...view, ...(composites.length ? { composites } : {}), ...(venueFixtures.length ? { venueFixtures } : {}) };
    },
    s.event.shades,
  );
}

export function packingOf(s: EventScope, extra: Readonly<Record<string, number>> = {}) {
  return inCatalog(
    s.products,
    () => {
      const fallback = defaultChair();
      return packingView(packingList(s.doc, itemLookup, measureContext(s.plan.structure, s.doc), (t) => chairOf(t, fallback)), extra);
    },
    s.event.shades,
  );
}

/** The quote as /outputs builds it from this drawing and this draft: its sections, lines and figures. */
export function quoteOf(s: EventScope, layoutGiven: QuoteLayout | null, settings: Pick<BusinessSettings, "vatRate" | "pricesIncludeVat" | "quotePlaceSettings">) {
  // Always by area, however the designer arranged it: hide, gift, title and note are said by area keys.
  const layout = { ...normalizeLayout(layoutGiven ?? {}), arrange: "areas" as const };
  return inCatalog(
    s.products,
    () => {
      const fallback = defaultChair();
      const zones = zoneSheets(s.doc, s.plan).flatMap((z) => (z.zone ? [{ id: z.zone.zone.id, name: z.zone.zone.name, doc: z.doc }] : []));
      const raw = quoteSections(s.doc, {
        lookup: priceLookup,
        ctx: measureContext(s.plan.structure, s.doc),
        zones,
        chairOf: (t) => chairOf(t, fallback),
        ...(settings.quotePlaceSettings !== false ? { settings: placeSettingQuote } : {}),
      });
      const extras = extrasSection(layout);
      const all = extras ? [...raw, extras] : raw;
      const keys = new Set(all.flatMap((sec) => sec.lines.map((l) => l.key)));
      const sections = resolveSections(all, layout);
      const figures = quoteFigures(sections, layout, {
        vatRate: settings.vatRate ?? 0.18,
        vatIncluded: settings.pricesIncludeVat ?? true,
        hidden: layout.hidden.filter((k) => keys.has(k)).length,
      });
      return {
        sections: sections.map((sec) => ({
          key: sec.key,
          title: sec.title,
          ...(sec.note ? { note: sec.note } : {}),
          lines: sec.lines.map((l) => ({
            key: l.key,
            item: l.label,
            quantity: l.quantity,
            ...(l.unitPrice !== undefined ? { unitPrice: l.unitPrice } : {}),
            total: l.lineTotal,
            ...(l.gift ? { gift: true } : {}),
            ...(!l.priced ? { unpriced: true } : {}),
          })),
          subtotal: sec.subtotal,
        })),
        figures,
        layout,
      };
    },
    s.event.shades,
  );
}
