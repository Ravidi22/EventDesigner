// The demand of events, as the procurement reduction wants it — assembled from the rows the
// studio already produced by doing the work.
//
// A PLAIN module, not "use server": the two callers are server actions themselves (fetchProcurement
// in ./actions.ts, which reduces a window of events into one order; fetchEventProduction in
// lib/production/actions.ts, which asks what ONE event's day needs), and a demand assembly that was
// an endpoint of its own would be a POST that hands a whole month of drawings to whoever asks.
//
// ⚠ COST SIDE. The item index carries `costPrice`, so this module is under lib/suppliers/ and
// `npm run check:costs` keeps it out of every client-facing surface.
import { KANT_CATEGORY, kantRunMm, type KantTable } from "@/lib/catalog/kant";
import { absorbedKant, kantRunBilledMm, kantRuns, type KantLook } from "@/lib/design-document/block-kant";
import { bedFootprint, bedLengthMm, bedOf } from "@/lib/catalog/table-bed";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/db/org";
import {
  designDocuments,
  events,
  packingSpares,
  productVariants,
  products,
  suppliers,
  venueStructures,
} from "@/lib/db/schema";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";
import { cleanFlowers } from "@/lib/catalog/flowers";
import { flowerLineLabel } from "@/lib/catalog/flower-library";
import { toProducts } from "@/lib/catalog/db-mapping";
import { measureTotals, stemAmounts, type MeasureContext, type MeasureUnit } from "@/lib/design-document/measure";
import { isAreaMix, stemAmountWithSpare, wholeStems } from "@/lib/design-document/flower-area";
import { splitComposites } from "@/lib/design-document/composites";
import { copySpare, mixesInside } from "@/lib/design-document/mix-inside";
import { settingRows } from "@/lib/design-document/setting-count";
import { nearestWall, wallTrack } from "@/lib/studio/anchor";
import { railLengthMm, railOf, sketchRailContext } from "@/lib/studio/rail";
import { clothAreaMm2 } from "@/lib/studio/ceiling-cloth";
import { arrangedStructure } from "@/lib/design-document/features";
import { climbKindOf } from "@/lib/studio/climb-item";
import { vesselOf } from "@/lib/catalog/vessel";
import { deckTypeOf } from "@/lib/design-document/stage";
import { catalogBox, resolveFootprint, footprintBounds, sizedTableFootprint } from "@/lib/studio/footprint";
import { aisleBringsOf } from "@/lib/catalog/aisle";
import type { VenueStructure } from "@/lib/venues/structure";
import { grantedVenueIds } from "@/lib/venues/granted";
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import { surfaceIsCarpet } from "@/lib/design-document/stair-carpet";
import { dayPartOf } from "@/lib/events/day-part";
import { readEveningFrom } from "@/lib/settings/evening";
import type { EventDemand, ProcurementItem, ProcurementLookup } from "./procurement";

/** What an event row has to carry to be reduced. The callers select exactly these. */
export interface DemandEventRow {
  id: string;
  clientName: string;
  eventDate: string | null;
  startTime: string | null;
  venueId: string | null;
  confirmedAt: Date | null;
}

/** The catalog, as the procurement reduction wants to see it — plus the derived consumables.
 *
 *  A 5-arm candlestick is an OWNED fixture that burns five candles per event (F-6.2, the packing
 *  list's `derived` row). The candle has no catalog row of its own, so it has no supplier and no
 *  cost — but leaving it out would mean the one screen whose job is "what do I need to buy" is
 *  silent about the most obviously consumable thing in the business. So it appears as a synthetic
 *  line under "ללא ספק", which is the honest state: a real quantity, an unanswered supplier.
 *
 *  The synthetic key is prefixed rather than a bare uuid so it can never collide with a variant id
 *  and can never be mistaken for one by anything downstream. */
const derivedKey = (variantId: string, field: string) => `derived:${variantId}:${field}`;

/** The item index, and — per variant id — the derived consumable keys a placement of it fans out
 *  to. Returned together so the demand assembly below and the index can never disagree about
 *  which synthetic rows exist. Exported for the self-checks only. */
export function buildItemIndex(
  catalog: Product[],
  supplierNames: Map<string, string>,
): { index: Map<string, ProcurementItem>; derived: Map<string, string[]> } {
  const index = new Map<string, ProcurementItem>();
  const derived = new Map<string, string[]>();

  for (const product of catalog) {
    const cat = CATEGORY_BY_ID[product.category];
    const categoryLabel = cat?.label ?? product.category;
    const base = {
      categoryLabel,
      stockKind: product.stockKind ?? ("owned" as const),
      supplierId: product.supplierId,
      supplierName: product.supplierId ? supplierNames.get(product.supplierId) : undefined,
      unit: (product.priceUnit ?? "unit") as MeasureUnit,
      orderUnit: product.orderUnit,
      orderFactor: product.orderFactor,
      // פחת: the row's own, else the category's (cut flowers 10%). Meaningful on a consumable only;
      // orderQuantity ignores it on anything else.
      spareRate: product.spareRate ?? cat?.defaultSpareRate,
      costPrice: product.costPrice,
      stockQty: product.stockQty,
    };

    // A placement references a VARIANT, except when the product has none — then the product's own
    // id is the variant id (defaultVariantId). Both keys resolve, exactly as everywhere else.
    index.set(product.id, { ...base, label: product.name });
    for (const v of product.variants) {
      index.set(v.id, { ...base, label: `${product.name} · ${v.name}` });
    }

    // The derived consumable, if this category has a count multiplier with a stated yield.
    const field = cat?.fields.find((f) => f.suffix);
    if (!field?.suffix) continue;
    const ids = [product.id, ...product.variants.map((v) => v.id)];
    const flowers = cat?.flowers ? cleanFlowers(product.flowers) : undefined;

    if (flowers) {
      // A flower spec fans out per FLOWER, not as one "stems" line: the florist is phoned for roses
      // and peonies. Under the arrangement's own supplier, who is the one selling them — and with no
      // cost of their own, because the arrangement's line above already carries what it costs; a
      // cost per rose would price the same flowers twice.
      for (const id of ids) {
        derived.set(
          id,
          flowers.map((f) => {
            const key = derivedKey(id, `flower:${f.id}`);
            index.set(key, {
              // The flower as the spec reads it — variety and stem length too. A label only: the
              // length picks no supplier's product (spec 2026-12-15-flower-library, DECIDE 11).
              label: `${flowerLineLabel(f)} · ${product.name}`,
              categoryLabel,
              stockKind: "consumable",
              supplierId: base.supplierId,
              supplierName: base.supplierName,
              unit: "unit",
              orderUnit: field.suffix,
              ...(isAreaMix(product) ? { stemsPerM2: f.qty } : { orderFactor: f.qty }),
              // The stems lose what the arrangement loses.
              spareRate: base.spareRate,
            });
            return key;
          }),
        );
      }
      continue;
    }

    const count = Number(product.categoryFields?.[field.key] ?? 0);
    if (count > 0) {
      for (const id of ids) {
        const key = derivedKey(id, field.key);
        index.set(key, {
          label: `${field.suffix} · ${product.name}`,
          categoryLabel,
          stockKind: "consumable",
          unit: "unit",
          ...(isAreaMix(product) ? { stemsPerM2: count } : { orderFactor: count }),
        });
        derived.set(id, [key]);
      }
    }
  }

  return { index, derived };
}

/** The rows of one event with their count-multipliers fanned out into consumable rows of their own
 *  (candles off candlesticks, one row per flower off an arrangement with a spec). An AREA MIX's flowers
 *  are counted from its density-weighted m² (EVE-211) and carried as WHOLE stems, rounded up per flower: the
 *  number the packing list prints (lib/outputs/aggregate.ts stemsWithSpare). The פחת goes on top of it,
 *  as on every flower. */
function derivedRows(
  rows: readonly { variantId: string; quantity: number }[],
  from: { planned: ReadonlyMap<string, number>; stems: ReadonlyMap<string, number>; derivedOf: ReadonlyMap<string, string[]>; itemOf: ProcurementLookup },
): { variantId: string; quantity: number }[] {
  const out: { variantId: string; quantity: number }[] = [...rows];
  for (const row of rows) {
    for (const key of from.derivedOf.get(row.variantId) ?? []) {
      const perM2 = from.itemOf(key)?.stemsPerM2;
      if (perM2) {
        const planned = from.planned.get(row.variantId) ?? 0;
        const amount = stemAmountWithSpare(planned, from.stems.get(row.variantId) ?? planned, row.quantity - planned);
        out.push({ variantId: key, quantity: wholeStems(amount, perM2) });
      } else out.push({ variantId: key, quantity: row.quantity });
    }
  }
  return out;
}

/** What one event needs: its drawing measured, its spares, and what those fan out into. `doc` absent = no
 *  drawing yet, so its spares alone. Exported for its self-check. */
export function demandRows(
  doc: DesignDocumentContent | undefined,
  structure: VenueStructure | undefined,
  spares: readonly { variantId: string; quantity: number }[],
  from: { byVariant: Map<string, Product>; derivedOf: ReadonlyMap<string, string[]>; itemOf: ProcurementLookup },
): { variantId: string; quantity: number }[] {
  const rows: { variantId: string; quantity: number }[] = [];
  let planned: Map<string, number> = new Map();
  let stems: Map<string, number> = planned;
  if (doc) {
    const ctx = serverMeasureContext(from.byVariant, structure, doc);
    const totals = measureTotals(doc, ctx);
    planned = new Map(totals);
    stems = stemAmounts(doc, ctx, planned);
    // The place settings' studio pieces, their spares included — what the packing list loads
    // (EVE-132); the venue's pieces are never bought.
    for (const { variantId, quantity } of settingRows(doc)) totals.set(variantId, (totals.get(variantId) ?? 0) + quantity);
    // A spare copy of a composite brings its flower areas with it (EVE-211), as the packing list says.
    const isMix = (v: string) => isAreaMix(from.byVariant.get(v));
    const inside = mixesInside(splitComposites(doc, (id) => !!from.byVariant.get(id)?.composition).composites, ctx, isMix);
    for (const variantId of new Set(inside.map((i) => i.variantId))) {
      const more = copySpare(inside.filter((i) => i.variantId === variantId), (id) => spares.find((s) => s.variantId === id)?.quantity ?? 0);
      if (!(more.m2 > 0)) continue;
      const was = planned.get(variantId) ?? 0;
      planned.set(variantId, was + more.m2);
      stems.set(variantId, (stems.get(variantId) ?? was) + more.stems);
      totals.set(variantId, (totals.get(variantId) ?? 0) + more.m2);
    }
    for (const [variantId, quantity] of totals) rows.push({ variantId, quantity });
  }

  // Spares are what the crew brings on top of the plan, and they get bought too.
  for (const spare of spares) {
    const existing = rows.find((r) => r.variantId === spare.variantId);
    if (existing) existing.quantity += spare.quantity;
    else rows.push({ variantId: spare.variantId, quantity: spare.quantity });
  }

  // Fan the count-multipliers out into their own consumable rows (candles off candlesticks, one
  // row per flower off an arrangement with a spec).
  return derivedRows(rows, { planned, stems, derivedOf: from.derivedOf, itemOf: from.itemOf });
}

/** A MeasureContext built from product ROWS rather than the browser's primed catalog cache
 *  (lib/studio/catalog-resolver.ts is client-only). Same three questions, same fallbacks. Exported
 *  for its self-check only (lib/design-document/block-kant.check.ts): this module is plain, never
 *  an action. */
export function serverMeasureContext(byVariant: Map<string, Product>, structure?: VenueStructure, doc?: DesignDocumentContent): MeasureContext {
  // A קאנט on a block is one band round the block's outline (lib/design-document/block-kant.ts,
  // EVE-160), the outline read off the product ROWS as the browser reads it off the catalog. A table
  // alone keeps the stored-size reading it always had here.
  const ownKant = (t: DesignTable): KantTable => (t.diameterMm ? { diameterMm: t.diameterMm } : { widthMm: t.widthMm, depthMm: t.depthMm });
  const look: KantLook = {
    footprintOf: (t) => {
      const product = t.variantId ? byVariant.get(t.variantId) : undefined;
      if (product) return sizedTableFootprint(product, t.sizeMm);
      if (t.footprint) return t.footprint;
      return t.diameterMm ? { kind: "circle", diameterMm: t.diameterMm } : { kind: "rect", widthMm: t.widthMm ?? 0, depthMm: t.depthMm ?? 0 };
    },
    tableKant: ownKant,
    isKant: (p) => !p.stage && byVariant.get(p.variantId)?.category === KANT_CATEGORY,
  };
  const runs = (d: DesignDocumentContent) => kantRuns(d, look);
  // A drape on a side or a rod (lib/studio/rail.ts), against the whole document and the venue as
  // this event arranged it — read off the product ROWS, as everything here is.
  const railCtx = structure && doc ? sketchRailContext(doc, structure, arrangedStructure(structure, doc), (v) => byVariant.get(v)) : null;
  return {
    railLengthMm: railCtx ? (p) => {
      const rail = railOf(p);
      return rail ? railLengthMm(rail, railCtx) : undefined;
    } : undefined,
    // A sail's polygon as it hangs (lib/studio/ceiling-cloth.ts), read off the product ROWS.
    railAreaMm2: railCtx ? (p) => {
      const rail = railOf(p);
      return rail ? clothAreaMm2(rail, railCtx) : undefined;
    } : undefined,
    // The rod a curtain on a free-standing rod is ordered as: the studio's first rod row.
    rodOf: () => {
      for (const [variantId, p] of byVariant) if (p.category === "curtain-rods" && !p.archived) return variantId;
      return undefined;
    },
    isRod: (variantId) => byVariant.get(variantId)?.category === "curtain-rods",
    // A קאנט: the sides of its table it runs on — the table read off its own stored size here (the
    // catalog's drawn outlines are the browser's).
    edgeRunMm: doc
      ? (p) => {
          const product = byVariant.get(p.variantId);
          const t = p.tableId ? doc.tables.find((x) => x.id === p.tableId) : undefined;
          if (!product || !t) return undefined;
          if (product.category === KANT_CATEGORY) {
            const run = runs(doc).get(p.id);
            return run ? kantRunBilledMm(run) : kantRunMm(ownKant(t), p.edgeSides);
          }
          // …and a table garden's bed, off the table's stored size (lib/catalog/table-bed.ts).
          const spec = bedOf(product.appearance);
          if (!spec) return undefined;
          const round = !!t.diameterMm;
          const w = t.diameterMm ?? t.widthMm ?? 0;
          return bedLengthMm(bedFootprint({ widthMm: w, depthMm: t.diameterMm ?? t.depthMm ?? w, round }, spec));
        }
      : undefined,
    // …by the metre; a קאנט sold by the unit is a piece per placement (absorbedKant).
    absorbed: doc ? (p) => absorbedKant(runs(doc).get(p.id), byVariant.get(p.variantId)?.priceUnit) : undefined,
    isAreaMix: (variantId) => isAreaMix(byVariant.get(variantId)),
    unitOf: (variantId) => (byVariant.get(variantId)?.priceUnit ?? "unit") as MeasureUnit,
    // A stage's rug surface runs down its flights (lib/design-document/stair-carpet.ts, EVE-126).
    isCarpet: (variantId) => surfaceIsCarpet(byVariant.get(variantId)),
    // Along the wall — a drape round a bowed wall covers the arc, not the chord.
    wallLengthMm: structure ? (wallId) => wallTrack(structure, wallId)?.lengthMm : undefined,
    footprintMm: (variantId) => {
      const product = byVariant.get(variantId);
      if (!product) return undefined;
      const b = footprintBounds(resolveFootprint(product));
      return { widthMm: b.w, depthMm: b.h };
    },
    // A stage counts as its decks (lib/design-document/stage.ts) — laid by the same lookup the
    // studio draws them with, so the quote bills the build the designer saw.
    deckOf: (variantId) => {
      const product = byVariant.get(variantId);
      return product ? deckTypeOf(variantId, product) : undefined;
    },
    stagePart: (kind) => {
      const category = ({ stairs: "stage-stairs", bench: "stage-benches", barrier: "stage-barriers", backdrop: "stage-backdrops", ramp: "stage-ramps", skirt: "stage-skirts", chair: "chairs" })[kind];
      for (const [variantId, p] of byVariant) if (p.category === category && !p.archived) return variantId;
      return undefined;
    },
    wallDistance: structure ? (p) => nearestWall(structure, p)?.distanceMm ?? Infinity : undefined,
    climbOf: (variantId) => climbKindOf(byVariant.get(variantId)),
    // An arrangement's vase is stock on the day it stands in (lib/catalog/vessel.ts).
    vesselOf: (p) => vesselOf(p, (id) => byVariant.get(id)),
    // An aisle orders N of the piece that lines it — its flowers fan out stem by stem like any
    // arrangement's — and N of that piece's vase (lib/catalog/aisle.ts).
    aisleOf: (p) => {
      const lined = aisleBringsOf(p, (id) => byVariant.get(id), catalogBox);
      if (!lined) return undefined;
      const vessel = vesselOf({ variantId: lined.variantId }, (id) => byVariant.get(id));
      return vessel ? [lined, { variantId: vessel, count: lined.count }] : [lined];
    },
  };
}

/**
 * One `EventDemand` per event row — its current drawing measured against its venue's real walls,
 * its spares, its derived consumables — plus the item index the demands are read through.
 *
 * Venue access is honoured: a designer who cannot open a property does not get its wall graph, so
 * a drape at that venue falls back to its catalog width. That is a real, quiet mispricing, so the
 * events it happened to are flagged (`measured: false`) and every screen says so.
 */
export async function assembleDemands(
  actor: Actor,
  eventRows: readonly DemandEventRow[],
): Promise<{ demands: EventDemand[]; lookup: ProcurementLookup; byVariant: Map<string, Product> }> {
  const organizationId = actor.organizationId;
  const database = db();

  // The catalog is needed whether or not any event is drawn — an empty report still has to be a
  // valid one — but everything else can be skipped when the window is empty.
  const [productRows, variantRows, supplierRows] = await Promise.all([
    database.select().from(products).where(eq(products.organizationId, organizationId)),
    database.select().from(productVariants).where(eq(productVariants.organizationId, organizationId)),
    database.select().from(suppliers).where(eq(suppliers.organizationId, organizationId)),
  ]);
  const catalog = toProducts(productRows, variantRows);
  const supplierNames = new Map(supplierRows.map((s) => [s.id, s.name]));
  const { index: itemIndex, derived: derivedOf } = buildItemIndex(catalog, supplierNames);
  const lookup = (variantId: string) => itemIndex.get(variantId);

  const byVariant = new Map<string, Product>();
  for (const p of catalog) {
    byVariant.set(p.id, p);
    for (const v of p.variants) byVariant.set(v.id, p);
  }

  if (eventRows.length === 0) return { demands: [], lookup, byVariant };

  const eventIds = eventRows.map((e) => e.id);

  // The CURRENT drawing per event — the highest version, which is the only one the studio is still
  // editing. DISTINCT ON does it in one query; fetching every version and picking in JS would ship
  // every sealed copy of every document in the window.
  const docRows = await database
    .selectDistinctOn([designDocuments.eventId], {
      eventId: designDocuments.eventId,
      content: designDocuments.content,
    })
    .from(designDocuments)
    .where(
      and(eq(designDocuments.organizationId, organizationId), inArray(designDocuments.eventId, eventIds)),
    )
    .orderBy(designDocuments.eventId, desc(designDocuments.version));

  // ⚠ THIS USED TO READ issued_quotes, AND THAT WAS A REAL BUG, not a simplification.
  //
  // `committed` decides what the studio is told to BUY. It was set from "an issued_quotes row
  // exists" — i.e. from a price having left the studio — which is not the same fact as the client
  // agreeing to it, and never was. The comment at the top of procurement.ts argues the point
  // exactly right ("a first meeting is not a reason to buy flowers") and then drew the line one
  // step too early: a sent quote is not a reason to buy flowers either. Until events.confirmed_at
  // existed there was nothing better to read, so this ordered stock against work nobody had booked.
  //
  // It reads the confirmation now. An event with a quote out but no answer stays in `potential`,
  // where the screen renders it greyed and totals it as exposure — which is what it is.
  const [spareRows, eveningFrom] = await Promise.all([
    // packing_spares carries no organizationId — it is a leaf of one event, and the join is what
    // scopes it. Same reason as fetchSpares in lib/outputs/actions.ts.
    database
      .select({
        eventId: packingSpares.eventId,
        variantId: packingSpares.variantId,
        quantity: packingSpares.quantity,
      })
      .from(packingSpares)
      .innerJoin(events, eq(events.id, packingSpares.eventId))
      .where(and(inArray(packingSpares.eventId, eventIds), eq(events.organizationId, organizationId))),
    readEveningFrom(organizationId),
  ]);

  // Wall graphs, for the venues this person may actually open.
  const allowed = await grantedVenueIds(actor);
  const wantedVenues = [...new Set(eventRows.map((e) => e.venueId).filter((v): v is string => !!v))].filter(
    (v) => allowed === null || allowed.includes(v),
  );
  const structureRows = wantedVenues.length
    ? await database
        .select({ venueId: venueStructures.venueId, structure: venueStructures.structure })
        .from(venueStructures)
        // By venue alone: a property's plan is one shared copy, whoever's event stands on it
        // (lib/venues/access.ts resolveVenueRole).
        .where(inArray(venueStructures.venueId, wantedVenues))
    : [];

  const structureByVenue = new Map(structureRows.map((r) => [r.venueId, r.structure]));
  const docByEvent = new Map(docRows.map((r) => [r.eventId, r.content as DesignDocumentContent]));
  const committedEvents = new Set(eventRows.filter((e) => e.confirmedAt).map((e) => e.id));
  const sparesByEvent = new Map<string, { variantId: string; quantity: number }[]>();
  for (const s of spareRows) {
    const list = sparesByEvent.get(s.eventId) ?? [];
    list.push({ variantId: s.variantId, quantity: s.quantity });
    sparesByEvent.set(s.eventId, list);
  }

  const demands: EventDemand[] = eventRows
    // An event with no date cannot be in a window; the SQL filter already excluded nulls, and this
    // narrows the type for the rest of the function.
    .filter((e): e is typeof e & { eventDate: string } => !!e.eventDate)
    .map((e) => {
      const doc = docByEvent.get(e.id);
      const structure = e.venueId ? structureByVenue.get(e.venueId) : undefined;
      const rows = demandRows(doc, structure, sparesByEvent.get(e.id) ?? [], { byVariant, derivedOf, itemOf: lookup });

      // "Measured" only matters where something is measured rather than counted. An event with no
      // stretch items is fully measured whether or not its plan was reachable.
      const stretched = rows.some((r) => (byVariant.get(r.variantId)?.priceUnit ?? "unit") !== "unit");

      return {
        eventId: e.id,
        label: e.clientName,
        date: e.eventDate,
        part: dayPartOf(e.startTime, eveningFrom),
        committed: committedEvents.has(e.id),
        drawn: !!doc,
        measured: !stretched || !!structure,
        rows,
      };
    });

  return { demands, lookup, byVariant };
}
