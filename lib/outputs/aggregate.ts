// Pure aggregations over the design document (ADR-4): the packing list and the placement
// legend are just reductions. Both take an injected lookup so this file has no runtime
// dependency on the catalog/alias graph — which keeps the self-check runnable under node.
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { measureTotals, stemAmounts, type MeasureContext, type MeasureUnit } from "@/lib/design-document/measure";
import { copySpare, mixesInside } from "@/lib/design-document/mix-inside";
import { stemAmountWithSpare, wholeStems } from "@/lib/design-document/flower-area";
import { numberedUnits } from "../design-document/groups";
import { splitComposites } from "../design-document/composites";
import type { Composition } from "@/lib/catalog/types";
import { compositeParts } from "./composites";
import { settingTotals } from "@/lib/design-document/setting-count";
import { curtainTieOf, tiesCount } from "@/lib/studio/curtain-tie";
import { ROD_CATEGORY } from "@/lib/studio/rail";

export interface ItemInfo {
  productName: string;
  variantLabel: string; // "product · variant", or just the product name
  categoryId: string;
  categoryLabel: string;
  categoryOrder: number;
  priceUnit?: MeasureUnit; // what this item is counted in; absent = "unit"
  // Per-category multiplier (F-2.5): a chandelier with N arms yields N×qty candles/bulbs.
  armsMultiplier?: { label: string; count: number };
  /** What the multiplier is made of, per placed unit — a flower arrangement's "ורד ×12, פיאוני ×5"
   *  (Product.flowers). The counts sum to armsMultiplier.count; the list is what the florist is
   *  phoned with, so it is carried beside the total rather than folded into it. */
  components?: { label: string; count: number }[];
  /** An AREA MIX (EVE-211, lib/design-document/flower-area.ts): its multiplier is stems per m². */
  areaMix?: true;
  /** The shade's own photo, else the product's — shown beside the item on the kit pages. */
  imageUrl?: string;
  /** A COMPOSITE row's parts (Product.composition): a copy of it placed as one thing on the plan is
   *  packed as this row, with what is in it listed under it (lib/design-document/composites.ts). */
  composition?: Composition;
}

export type ItemLookup = (variantId: string) => ItemInfo | undefined;

/** One line of what a placed composite is made of. */
export interface PackPart {
  label: string;
  quantity: number;
  unit: MeasureUnit;
  /** A flower mix's areas (EVE-211): packed and counted in the mix's OWN row, named here so the crew
   *  knows whose they are. */
  countedApart?: true;
}

export interface PackRow {
  variantId: string;
  label: string;
  /** What the crew has to bring: a count, or the metres/square metres to cut. */
  quantity: number;
  unit: MeasureUnit;
  derived?: { label: string; quantity: number };
  /** The derived quantity broken down by component — each already × quantity, like `derived`. */
  breakdown?: { label: string; quantity: number }[];
  /** A FLOWER AREA mix's row (EVE-211): its m² with each area's density counted, and the stems per m²
   *  of each `breakdown` line (of the whole, where there is none) — what `stemsWithSpare` counts whole
   *  stems from. */
  stems?: { amount: number; perM2: number[] };
  /** A placed COMPOSITE's row (EVE-125): what is in its copies, each already × quantity — what the
   *  crew actually loads. Its parts are not counted again in their own categories. */
  parts?: PackPart[];
  /** How much of a flower mix's row is inside placed composites (EVE-211), by composite: printed as
   *  "מתוכם 32 מ״ר ב״שם״". Counted in `quantity`; `copySpareOf` reads what spare copies add. */
  inside?: { productId: string; label: string; copies: number; m2: number; stems: number }[];
  /** The place settings' own spare of this row (EVE-132: their spare %, rounded up per ring) —
   *  printed beside the count as "+N רזרבה" and loaded with it; the typed רזרבה comes on top. */
  settingSpare?: number;
  /** How many ties hold this row's curtains on their rods (lib/studio/curtain-tie.ts, spec 2026-12-25
   *  DECIDE 10b) — printed "+N קשירות". A field of its own, never `derived`: the spare maths scales
   *  that, and a tie is not a consumable. Never quoted. */
  ties?: number;
  /** The copies of this row placed at measures of their own (EVE-177, lib/design-document/placed-size.ts
   *  ownMeasureWords — "גובה 140 ס״מ", "⁦240×90⁩ ס״מ"), how many copies at each: printed under the
   *  row as "מתוכם". Still the same row, counted in `quantity` with the rest. */
  own?: { label: string; quantity: number }[];
}

/** A composite row's parts with `spare` more copies than the plan holds, as the multiplier math
 *  scales a derived row (F-6.2): each part × (copies + spare) / copies — a piece to a whole piece,
 *  metres and m² to one decimal. What the crew loads for that row, spares included. */
export function partsWithSpare(row: Pick<PackRow, "quantity" | "parts">, spare: number): PackPart[] {
  if (!row.parts) return [];
  const k = row.quantity > 0 ? (row.quantity + spare) / row.quantity : 1;
  return row.parts.map((b) => ({ ...b, quantity: b.unit === "unit" ? Math.round(b.quantity * k) : Math.round(b.quantity * k * 10) / 10 }));
}

/** What the spare copies typed on the composites' rows add to a flower mix's own row, in m² and in stem
 *  m² (EVE-211). Nothing for any other row. */
export const copySpareOf = (row: Pick<PackRow, "inside">, spares: Readonly<Record<string, number>>): { m2: number; stems: number } => copySpare(row.inside ?? [], (id) => spares[id] ?? 0);

/** A row's derived count and its breakdown with `spare` more of the row than the plan holds — candles =
 *  holders × arms (F-6.2). A flower area's stems are whole, rounded up per flower, as they are ordered
 *  (lib/suppliers/demand.ts derivedRows). `copies`: what spare copies of composites bring (copySpareOf). */
export function stemsWithSpare(row: Pick<PackRow, "quantity" | "derived" | "breakdown" | "stems">, spare: number, copies: { m2: number; stems: number } = { m2: 0, stems: 0 }): { derived: number; breakdown?: { label: string; quantity: number }[] } {
  if (row.stems) {
    const amount = stemAmountWithSpare(row.quantity + copies.m2, row.stems.amount + copies.stems, spare);
    const whole = row.stems.perM2.map((per) => wholeStems(amount, per));
    return { derived: whole.reduce((n, q) => n + q, 0), ...(row.breakdown ? { breakdown: row.breakdown.map((b, i) => ({ label: b.label, quantity: whole[i] })) } : {}) };
  }
  const k = (perPlan: number) => Math.round((perPlan / row.quantity) * (row.quantity + spare));
  return { derived: row.derived ? k(row.derived.quantity) : 0, ...(row.breakdown ? { breakdown: row.breakdown.map((b) => ({ label: b.label, quantity: k(b.quantity) })) } : {}) };
}

export interface PackGroup {
  categoryId: string;
  label: string;
  rows: PackRow[];
}

/** The group a table's chairs land in when the studio has no chair in its catalog to count them
 *  as — counted anyway, because a crew short of 240 chairs finds out at the door. */
export const UNTYPED_CHAIRS = "__untyped-chairs";

/** A document split into its composites and the rest, with every AREA MIX's placement (EVE-211) counted in
 *  the rest, inside a composite or not: a mix's stems are summed over the WHOLE drawing and rounded up
 *  once, as they are ordered (lib/suppliers/demand.ts). Listed with each composite's parts they would be
 *  rounded a second time, and packed a stem off what was ordered. The same split where there is none. */
function splitMixes(doc: DesignDocumentContent, split: ReturnType<typeof splitComposites>, isMix: (variantId: string) => boolean): ReturnType<typeof splitComposites> {
  if (!split.composites.some((c) => c.doc.placements.some((p) => isMix(p.variantId)))) return split;
  const loose = new Set(split.rest.placements);
  return {
    // In the drawing's own order, so the sum is the order's to the last digit.
    rest: { ...split.rest, placements: doc.placements.filter((p) => loose.has(p) || isMix(p.variantId)) },
    composites: split.composites.map((c) => ({ ...c, doc: { ...c.doc, placements: c.doc.placements.filter((p) => !isMix(p.variantId)) } })),
  };
}

export function packingList(
  doc: DesignDocumentContent,
  lookup: ItemLookup,
  ctx?: MeasureContext,
  /** The chair round a table (lib/catalog/chairs.ts → chairOf). When given, every table's seats are
   *  packed as that chair — they never were: chairs were derived from the seat count on the plan
   *  and counted nowhere, so a 240-seat event packed none. Not part of measureTotals on purpose:
   *  the quote reads that too, and whether a studio bills the chairs (or the venue provides them)
   *  is a pricing question, not a packing one. */
  chairOf?: (table: DesignTable) => string | undefined,
  /** What a copy measures of its own, "" for one at its row's measures (placed-size.ts
   *  ownMeasureWords). When given, a row whose copies differ says so under it (`PackRow.own`);
   *  absent = the list as it always was. */
  ownOf?: (p: Placement) => string,
  /** What a TABLE stands at of its own, "" for one at its row's height (placed-size.ts
   *  ownTableMeasureWords, EVE-203): said under its row as a copy's own measures are. */
  tableOwnOf?: (t: DesignTable) => string,
): PackGroup[] {
  const measureCtx: MeasureContext = ctx ?? { unitOf: (id) => lookup(id)?.priceUnit ?? "unit" };
  // A composite placed as ONE thing (lib/design-document/composites.ts) is packed as its row, its
  // parts listed under it; everything else as it always was. A copy whose row is gone from the
  // catalog is packed as its parts.
  const isMix = (id: string) => !!lookup(id)?.areaMix;
  const whole = splitComposites(doc, (productId) => !!lookup(productId)?.composition);
  const split = splitMixes(doc, whole, isMix);
  const inside = mixesInside(whole.composites, measureCtx, isMix);
  const totals = measureTotals(split.rest, measureCtx);
  // …and what its flower areas' stems are counted from, by density (EVE-211).
  const stems = stemAmounts(split.rest, { ...measureCtx, isAreaMix: isMix }, totals);
  // Every place setting's studio pieces, seats × each, beside the chairs — never the venue's.
  const settings = settingTotals(split.rest);
  for (const [v, n] of settings.pieces) totals.set(v, (totals.get(v) ?? 0) + n);
  // Ties on the hired curtains (only on a rod, only on cloth — curtainTieOf): one, or two for both
  // sides, per copy. The venue's curtains are never packed, so neither are their ties.
  const ties = new Map<string, number>();
  for (const p of split.rest.placements) {
    const tie = curtainTieOf(p, p.rail, lookup(p.variantId)?.categoryId === ROD_CATEGORY);
    if (tie) ties.set(p.variantId, (ties.get(p.variantId) ?? 0) + tiesCount(tie) * Math.max(1, p.quantity));
  }
  // The copies at measures of their own, by row and by what they measure — counted in copies.
  const own = new Map<string, Map<string, number>>();
  if (ownOf) {
    for (const p of split.rest.placements) {
      const words = ownOf(p);
      if (!words) continue;
      const byWords = own.get(p.variantId) ?? new Map<string, number>();
      byWords.set(words, (byWords.get(words) ?? 0) + p.quantity);
      own.set(p.variantId, byWords);
    }
  }
  if (tableOwnOf) {
    for (const t of split.rest.tables) {
      const words = t.variantId ? tableOwnOf(t) : "";
      if (!words || !t.variantId) continue;
      const byWords = own.get(t.variantId) ?? new Map<string, number>();
      byWords.set(words, (byWords.get(words) ?? 0) + 1);
      own.set(t.variantId, byWords);
    }
  }
  let untyped = 0;
  if (chairOf) {
    for (const t of split.rest.tables) {
      const seats = t.seats ?? 0;
      if (seats <= 0) continue;
      const chair = chairOf(t);
      if (chair && lookup(chair)) totals.set(chair, (totals.get(chair) ?? 0) + seats);
      else untyped += seats;
    }
  }

  const composites = new Map<string, { count: number; parts: Map<string, number>; untypedChairs: number }>();
  for (const c of split.composites) {
    const now = compositeParts(c.doc, measureCtx, chairOf, (v) => !!lookup(v));
    const row = composites.get(c.productId) ?? { count: 0, parts: new Map<string, number>(), untypedChairs: 0 };
    row.count += 1;
    for (const [v, q] of now.parts) row.parts.set(v, Math.round(((row.parts.get(v) ?? 0) + q) * 100) / 100);
    row.untypedChairs += now.untypedChairs;
    composites.set(c.productId, row);
  }

  const groups = new Map<string, PackGroup & { order: number }>();
  for (const [productId, c] of composites) {
    const info = lookup(productId)!;
    const parts: PackPart[] = [...c.parts]
      .flatMap(([v, quantity]): (PackPart & { order: number })[] => {
        const part = lookup(v);
        return part && quantity > 0 ? [{ label: part.variantLabel, quantity, unit: part.priceUnit ?? ("unit" as const), order: part.categoryOrder }] : [];
      })
      // …and its flower areas, named but not counted again: they are in the mix's own row.
      .concat(inside.filter((i) => i.productId === productId).map((i) => ({ label: lookup(i.variantId)!.variantLabel, quantity: i.m2, unit: "m2" as const, order: lookup(i.variantId)!.categoryOrder, countedApart: true as const })))
      .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "he"))
      .map(({ order: _o, ...rest }) => {
        void _o;
        return rest;
      });
    if (c.untypedChairs > 0) parts.push({ label: "כיסאות - אין כיסא בקטלוג", quantity: c.untypedChairs, unit: "unit" });
    const g = groups.get(info.categoryId) ?? { categoryId: info.categoryId, label: info.categoryLabel, rows: [], order: info.categoryOrder };
    g.rows.push({ variantId: productId, label: info.variantLabel, quantity: c.count, unit: "unit", ...(parts.length ? { parts } : {}) });
    groups.set(info.categoryId, g);
  }
  for (const [variantId, quantity] of totals) {
    const info = lookup(variantId);
    if (!info) continue;
    const spare = settings.spares.get(variantId);
    const tied = ties.get(variantId);
    const row: PackRow = { variantId, label: info.variantLabel, quantity, unit: info.priceUnit ?? "unit", ...(spare ? { settingSpare: spare } : {}), ...(tied ? { ties: tied } : {}) };
    const mine = own.get(variantId);
    if (mine) row.own = [...mine].map(([label, n]) => ({ label, quantity: n })).sort((a, b) => a.label.localeCompare(b.label, "he"));
    if (info.armsMultiplier) {
      row.derived = { label: info.armsMultiplier.label, quantity: info.armsMultiplier.count * quantity };
      if (info.components?.length) {
        row.breakdown = info.components.map((c) => ({ label: c.label, quantity: c.count * quantity }));
      }
      if (info.areaMix) {
        row.stems = { amount: stems.get(variantId) ?? quantity, perM2: info.components?.length ? info.components.map((c) => c.count) : [info.armsMultiplier.count] };
        const counted = stemsWithSpare(row, 0);
        row.derived.quantity = counted.derived;
        if (counted.breakdown) row.breakdown = counted.breakdown;
      }
    }
    const belongs = inside.filter((i) => i.variantId === variantId);
    if (belongs.length) row.inside = belongs.map(({ variantId: _v, ...i }) => (void _v, { ...i, label: lookup(i.productId)!.variantLabel })).sort((a, b) => a.label.localeCompare(b.label, "he"));
    const g = groups.get(info.categoryId) ?? {
      categoryId: info.categoryId,
      label: info.categoryLabel,
      rows: [],
      order: info.categoryOrder,
    };
    g.rows.push(row);
    groups.set(info.categoryId, g);
  }

  if (untyped > 0) {
    groups.set(UNTYPED_CHAIRS, {
      categoryId: UNTYPED_CHAIRS,
      label: "כיסאות",
      rows: [{ variantId: UNTYPED_CHAIRS, label: "כיסאות - אין כיסא בקטלוג", quantity: untyped, unit: "unit" }],
      order: -1,
    });
  }
  return [...groups.values()]
    .sort((a, b) => a.order - b.order)
    .map(({ categoryId, label, rows }) => ({
      categoryId,
      label,
      rows: rows.sort((a, b) => a.label.localeCompare(b.label, "he")),
    }));
}

export interface LegendEntry {
  tableNumbers: number[];
  items: string[];
}

// Group tables that carry the same set of table-layer items → the map's "שולחן ← ערכת עיצוב".
//
// Over NUMBERED UNITS, not over tables: four tables the designer pushed together are one table on
// this list, carrying one number and the dressing of all four between them. Walking doc.tables
// directly would print that number four times and send the crew looking for four table 4s.
export function placementLegend(
  doc: DesignDocumentContent,
  productName: (variantId: string) => string | undefined,
): LegendEntry[] {
  const itemsOn = (tableIds: string[]): string[] => {
    const ids = new Set(tableIds);
    const counts = new Map<string, number>();
    for (const p of doc.placements) {
      if (p.layer !== "table" || !p.tableId || !ids.has(p.tableId)) continue;
      const name = productName(p.variantId);
      if (name) counts.set(name, (counts.get(name) ?? 0) + p.quantity);
    }
    return [...counts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "he"))
      .map(([name, q]) => (q > 1 ? `${name} ×${q}` : name));
  };

  const bySignature = new Map<string, LegendEntry>();
  for (const unit of numberedUnits(doc)) {
    const items = itemsOn(unit.tableIds);
    const sig = items.join("|");
    const entry = bySignature.get(sig) ?? { tableNumbers: [], items };
    entry.tableNumbers.push(unit.number);
    bySignature.set(sig, entry);
  }

  return [...bySignature.values()]
    .map((e) => ({ ...e, tableNumbers: e.tableNumbers.sort((a, b) => a - b) }))
    .sort((a, b) => a.tableNumbers[0] - b.tableNumbers[0]);
}
