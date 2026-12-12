"use client";

// The showcase event's documents (lib/showcase/event.ts), drawn by the app's own output components
// — the client's sketch, the crew's placement map, the packing list and the client's quote — so a
// headless script can photograph each for the landing page. Fed the way /outputs feeds them
// (app/(app)/outputs/outputs-screen.tsx, quote.tsx), with every database read replaced by a
// constant: the invented studio, client and date below, the fully dressed drawing, the catalog's
// CLIENT prices alone. Nothing of a cost, a supplier or an order is read here (npm run check:costs).
//
// Rendered after mount only: the quote measures itself in the browser, and the dates are formatted
// by the browser's locale — neither belongs in a server render. `data-ready` on the root says the
// sheets are up; the script still waits for fonts and the quote's pagination.
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { EventSummary } from "@/lib/events/types";
import { DEFAULT_SETTINGS as DEFAULT_BUSINESS, type BusinessSettings } from "@/lib/settings/types";
import { DEFAULT_DOC_STYLE } from "@/lib/documents/style";
import { docTheme } from "@/lib/documents/theme";
import { SHOWCASE_CEILING_MM, showcaseInput } from "@/lib/showcase/event";
import { zoneSheets } from "@/lib/outputs/zone-sheets";
import { sheetById, type PlanSheet } from "@/lib/outputs/sheets";
import { kitLetters, seatingSummary, tableKits } from "@/lib/outputs/table-kits";
import { quoteSections } from "@/lib/outputs/quote-sections";
import { measureContext, priceLookup } from "@/lib/outputs/lookup";
import { DEFAULT_LAYOUT, extrasSection, quoteFigures, resolveSections, type QuoteLayout } from "@/lib/quotes/layout";
import { numberedUnits } from "@/lib/design-document/groups";
import { seatCount } from "@/lib/design-document/seat-count";
import { resolve, seatLookups } from "@/lib/studio/catalog-resolver";
import { vesselOf } from "@/lib/catalog/vessel";
import { chairOf, defaultChair } from "@/lib/catalog/chairs";
import { isRunner } from "@/lib/catalog/categories";
import { shadeKey } from "@/lib/catalog/shades";
import { PlacementMap, mapWorld } from "@/app/(app)/outputs/placement-map";
import { PackingList } from "@/app/(app)/outputs/packing-list";
import { CrewFooter, CrewHeader } from "@/app/(app)/outputs/crew-doc";
import { QuoteDocument, type QuotePalette, type QuoteSketch } from "@/app/(app)/outputs/quote-document";
import { TITLES } from "@/app/(app)/outputs/views";

// ── The invented facts every database read is replaced by ───────────────────────────────────────

/** No phone, no email, no address, no logo — an invented studio that cannot be anyone's. */
const STUDIO: BusinessSettings = { ...DEFAULT_BUSINESS, businessName: "סטודיו לדוגמה", docStyle: DEFAULT_DOC_STYLE };

const EVENT: EventSummary = {
  id: "showcase-event",
  clientName: "משפחת לוי",
  phone: "",
  date: "2027-06-17",
  time: "19:30",
  venueId: "showcase-venue",
  zoneIds: ["showcase-hall"],
  zonesLabel: "האולם",
  guests: 150,
  step: 0,
  eventType: "חתונה",
  createdAt: 0,
};

/** The day the sheets say they were printed — fixed, so every capture reads the same. */
const PRINTED = new Date("2027-05-02T12:00:00");
const longDate = (d: Date) => d.toLocaleDateString("he-IL", { day: "numeric", month: "long", year: "numeric" });

// ── Paper (outputs-pending.tsx's TRIM and MARGIN_MM, A4) ────────────────────────────────────────
const A4: [number, number] = [210, 297];
const MARGIN_MM = 16;

/** The quote's sketch sheet (quote.tsx's SKETCH_SHEET): the floor, numbered, chairs and people counts. */
const SKETCH_SHEET: PlanSheet = { id: "quote-sketch", label: "סקיצה", layers: ["floor"], tables: "full", chairs: true, numbers: true };
/** Categories whose colour is not the event's palette (quote.tsx's NOT_PALETTE, the ones this event has). */
const NOT_PALETTE = new Set(["tables", "chairs"]);

const ITEMIZED: QuoteLayout = { ...DEFAULT_LAYOUT, priceMode: "itemized" };

const subscribe = () => () => {};

export function ShowcaseDocuments() {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return mounted ? <Sheets /> : null;
}

function Paper({ doc, children, widthMm, heightMm, pad = true }: { doc: string; children: ReactNode; widthMm: number; heightMm?: number; pad?: boolean }) {
  return (
    <div data-doc={doc} className="bg-white" style={{ width: `${widthMm}mm`, minHeight: heightMm ? `${heightMm}mm` : undefined, padding: pad ? `${MARGIN_MM}mm` : 0 }}>
      {children}
    </div>
  );
}

function Sheets() {
  // The fully dressed hall, the catalog primed (showcaseInput does both).
  const input = useMemo(() => showcaseInput({ dressed: 1, wallsMm: SHOWCASE_CEILING_MM, mood: "evening" }), []);
  const { doc, plan } = input;
  const today = longDate(PRINTED);
  const crewTheme = useMemo(() => docTheme(DEFAULT_DOC_STYLE, { ink: true }), []);

  const zonePlans = useMemo(() => zoneSheets(doc, plan), [doc, plan]);
  const kits = useMemo(() => tableKits(doc, (p) => vesselOf(p, (id) => resolve(id)?.product)), [doc]);
  const letters = useMemo(() => kitLetters(kits), [kits]);

  // ── The quote, derived as quote.tsx derives it, with the default layout ──
  const zones = useMemo(() => zonePlans.flatMap((z) => (z.zone ? [{ id: z.zone.zone.id, name: z.zone.zone.name, doc: z.doc }] : [])), [zonePlans]);
  const raw = useMemo(() => {
    const fallback = defaultChair();
    return quoteSections(doc, { lookup: priceLookup, ctx: measureContext(plan.structure, doc), zones, chairOf: (t) => chairOf(t, fallback) });
  }, [doc, plan.structure, zones]);
  // Itemized: the client's price on every line, so the picture shows what the quote is made of.
  const layout = ITEMIZED;
  const sections = useMemo(() => {
    const extras = extrasSection(layout);
    return resolveSections(extras ? [...raw, extras] : raw, layout);
  }, [raw, layout]);
  const figures = quoteFigures(sections, layout, { vatRate: STUDIO.vatRate, vatIncluded: STUDIO.pricesIncludeVat, hidden: 0 });
  const seating = useMemo(() => ({ tables: numberedUnits(doc).length, seats: seatCount(doc, seatLookups).total }), [doc]);
  // No event shades: the palette is the drawing's own, as quote.tsx falls back to.
  const palette: QuotePalette = useMemo(() => {
    const cloths = new Set<string>();
    const used = new Map<string, { name: string; swatch?: string; n: number }>();
    for (const p of doc.placements) {
      const r = resolve(p.variantId);
      if (!r) continue;
      if (r.product.category === "tablecloths" && !isRunner(r.product)) cloths.add(r.variant?.name || r.product.name);
      if (!r.variant?.swatch || NOT_PALETTE.has(r.product.category)) continue;
      const key = shadeKey(r.variant.name);
      const u = used.get(key) ?? { name: r.variant.name, swatch: r.variant.swatch, n: 0 };
      u.n += p.quantity;
      used.set(key, u);
    }
    return { shades: [...used.values()].sort((a, b) => b.n - a.n).slice(0, 5).map(({ name, swatch }) => ({ name, swatch })), cloths: [...cloths] };
  }, [doc]);

  // The sketch, exactly as the quote draws it on its sketch page.
  const sketchOf = (z: (typeof zonePlans)[number], widthMm: number, heightMm: number) => (
    <PlacementMap
      doc={z.doc}
      plan={{ ...plan, zones: z.zone ? [z.zone] : plan.zones, bounds: z.bounds }}
      sheet={SKETCH_SHEET}
      paper={{ widthMm, heightMm }}
      marginMm={0}
      bare
      colour
      seatCounts
      title=""
    />
  );
  const sketches: QuoteSketch[] = zonePlans
    .filter((z) => z.doc.tables.length > 0 || z.doc.placements.some((p) => p.layer === "floor"))
    .map((z) => {
      const world = mapWorld(z.bounds);
      return { key: z.zone?.zone.id ?? "all", title: "", aspect: world.heightMm / Math.max(1, world.widthMm), render: (w: number, h: number) => sketchOf(z, w, h) };
    });

  // The one zone this event occupies — the hall.
  const z = zonePlans[0];
  const landscape = { widthMm: A4[1], heightMm: A4[0] };
  const sketchW = landscape.widthMm - 2 * MARGIN_MM;
  const sketchH = z ? Math.min(landscape.heightMm - 2 * MARGIN_MM, sketchW * (mapWorld(z.bounds).heightMm / Math.max(1, mapWorld(z.bounds).widthMm))) : 0;
  const hall = sheetById("hall")!;

  return (
    <div data-ready="" className="flex flex-col items-start gap-16 bg-white p-10" dir="rtl">
      {z && (
        <Paper doc="sketch" widthMm={landscape.widthMm} heightMm={landscape.heightMm}>
          <div className="flex h-full items-center justify-center">{sketchOf(z, sketchW, sketchH)}</div>
        </Paper>
      )}

      {z && (
        <Paper doc="map" widthMm={landscape.widthMm} pad={false}>
          <PlacementMap
            doc={z.doc}
            plan={{ ...plan, zones: z.zone ? [z.zone] : plan.zones, bounds: z.bounds }}
            sheet={hall}
            title={z.zone?.zone.name || EVENT.zonesLabel}
            subtitle={EVENT.clientName}
            studio={STUDIO.businessName}
            sheetNumber={1}
            sheetCount={1}
            version={1}
            date={today}
            marginMm={MARGIN_MM}
            theme={crewTheme}
            letters={hall.tables === "full" ? letters : undefined}
            summary={hall.tables === "full" ? seatingSummary(z.doc, seatLookups) || undefined : undefined}
            keyed
            paper={landscape}
          />
        </Paper>
      )}

      <Paper doc="packing" widthMm={A4[0]} heightMm={A4[1]}>
        <div className="flex flex-col" style={{ minHeight: `${A4[1] - 2 * MARGIN_MM}mm` }}>
          <CrewHeader
            t={crewTheme}
            title={TITLES.packing}
            kicker={STUDIO.businessName}
            meta={[
              { label: "אירוע", value: EVENT.clientName },
              { label: "מקום", value: EVENT.zonesLabel },
              { label: "תאריך", value: today },
              { label: "גרסה", value: "1" },
            ]}
          />
          <div className="flex-1">
            <PackingList theme={crewTheme} doc={doc} eventId={null} structure={plan.structure} />
          </div>
          <CrewFooter t={crewTheme} printed={today} studio={STUDIO.businessName} className="mt-8" />
        </div>
      </Paper>

      <div data-doc="quote">
        <QuoteDocument
          settings={STUDIO}
          event={EVENT}
          layout={layout}
          sections={sections}
          figures={figures}
          photosOf={() => []}
          pagePhoto={() => null}
          palette={palette}
          seating={seating}
          sketches={sketches}
          reference={null}
          issuedAt={null}
        />
      </div>
    </div>
  );
}
