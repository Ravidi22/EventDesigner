// WHAT A CLIENT MAY START FROM besides the studio's own sketch (EVE-212, spec 2026-12-28 §3.3, §4.2): the
// hall with no tables in it, or a layout of tables worked out from the guest count, the venue and what
// the studio offered. The layouts are lib/studio/table-layout-gen.ts; what is here is WHICH tables they
// are laid with, and how those are dressed.
//
// Everything a laid table wears is a copy of a table of the studio's drawing (DECIDE 8), so the filter
// every proposal goes through (./filter.ts) keeps it whole. A table nothing in the drawing is like is
// laid bare. Read by three: the client's screen, the studio's card and the AI apps, so they never differ.
//
// Pure but for the primed catalog. Checked: `npm run check:client-start`.
import { tableFootprint, tableSeats } from "@/components/footprint-shape";
import { chairLookOf } from "@/lib/catalog/chairs";
import type { Product } from "@/lib/catalog/types";
import { pruneGroups } from "@/lib/design-document/actions";
import { arrangedStructure } from "@/lib/design-document/features";
import { isLoose } from "@/lib/design-document/item-delta";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import type { EventPlan } from "@/lib/events/plan";
import { resolve } from "@/lib/studio/catalog-resolver";
import { copySelection, ownsItsRail, pasteInto } from "@/lib/studio/clipboard";
import { carryHung } from "@/lib/studio/hang-over";
import { keepOutOf, tablePolys, type KeepOut } from "@/lib/studio/keep-out";
import { generateLayouts, isLong, thinnedLayout, type LaidStyle, type LayoutCandidate, type LayoutRoom, type TableSpec } from "@/lib/studio/table-layout-gen";
import { featureFootprint } from "@/lib/venues/structure";
import { layoutTables } from "@/lib/venues/venue-table";
import type { LayoutStyle, TemplateOffer } from "./access";
import { tableFields } from "./item-edits";

export const LAYOUT_STYLE_LABEL: Record<LayoutStyle, string> = {
  grid: "שורות וטורים",
  staggered: "שחמט",
  "long-rows": "שורות ארוכות",
  venue: "הסידור של המקום",
  saved: "סקיצה שמורה",
};
const LAID: readonly LaidStyle[] = ["grid", "staggered", "long-rows"];

/** The tables of a saved sketch, and nothing else of it. */
export interface SavedTables {
  id: string;
  name: string;
  tables: DesignTable[];
}

export interface StartLayout extends LayoutCandidate<LayoutStyle> {
  /** What its card is called. */
  label: string;
  /** The kind of table it is laid with, when it is laid with one. */
  table?: string;
}

export interface LayoutSource {
  offer: TemplateOffer;
  plan: EventPlan;
  /** The studio's drawing. */
  base: DesignDocumentContent;
  /** The studio's rows: at least its live tables. */
  products: readonly Product[];
  guests: number | null;
  saved: readonly SavedTables[];
  newId: () => string;
}

/** What of a saved sketch's table is taken: what it is, how big and where. Not who sat at it, nor what it
 *  wore: that is another event's. A joined one keeps the word, so the layout can say it was left out. */
export function plainTables(tables: readonly DesignTable[]): DesignTable[] {
  return tables.map(({ id, type, variantId, number, position, rotation, diameterMm, widthMm, depthMm, sizeMm, seats, groupId }) => ({
    id,
    type,
    number,
    position,
    rotation,
    ...(variantId ? { variantId } : {}),
    ...(diameterMm ? { diameterMm } : { widthMm, depthMm }),
    ...(sizeMm ? { sizeMm } : {}),
    ...(seats ? { seats } : {}),
    ...(groupId ? { groupId } : {}),
  }));
}

const liveTables = (products: readonly Product[]) => products.filter((p) => p.category === "tables" && !p.archived);
const namesRow = (p: Product, variantId: string | undefined) => !!variantId && (p.id === variantId || p.variants.some((v) => v.id === variantId));

/** The things a copy of `t` brings: what stands on it and what hangs over it, less what no copy takes
 *  (lib/design-document/added-table.ts). */
function wornBy(base: DesignDocumentContent, t: DesignTable): Placement[] {
  const mixes = new Set(base.placements.filter((p) => p.flowerArea).map((p) => p.variantId));
  return base.placements.filter((p) => (p.tableId === t.id || p.over === t.id) && !p.flowerArea && !mixes.has(p.variantId) && !p.span && (!p.rail || ownsItsRail(p)));
}

/** The most common of a list by what `key` says of each, the first of them on a tie. */
function commonest<T>(list: readonly T[], key: (x: T) => string): T | undefined {
  const by = new Map<string, { first: T; n: number }>();
  for (const x of list) {
    const k = key(x);
    const e = by.get(k);
    if (e) e.n++;
    else by.set(k, { first: x, n: 1 });
  }
  return [...by.values()].sort((a, b) => b.n - a.n)[0]?.first;
}

/** The table of the drawing a new one of this row is copied from: its most common dressed one, else its
 *  most common. A joined table is part of its block and never a model. */
function modelOf(base: DesignDocumentContent, row: Product): DesignTable | undefined {
  const own = base.tables.filter((t) => !t.groupId && namesRow(row, t.variantId));
  const look = (t: DesignTable) => JSON.stringify([t.variantId, t.chairVariantId, t.sizeMm, t.seats, !!t.setting, wornBy(base, t).map((p) => p.variantId).sort()]);
  const dressed = own.filter((t) => wornBy(base, t).length > 0 || t.setting);
  return commonest(dressed.length ? dressed : own, look);
}

/** A model without what is only that one's: where it stands, its number, who sits at it. */
function asSpec(t: DesignTable): TableSpec["table"] {
  const { id: _i, number: _n, position: _p, rotation: _r, seated: _s, locked: _l, groupId: _g, compositeId: _c, unnumbered: _u, reserve: _v, order: _o, mirrored: _m, ...rest } = t;
  void [_i, _n, _p, _r, _s, _l, _g, _c, _u, _v, _o, _m];
  return rest;
}

const sameSize = (a: DesignTable, b: DesignTable) =>
  a.diameterMm === b.diameterMm && a.widthMm === b.widthMm && a.depthMm === b.depthMm && a.sizeMm?.widthMm === b.sizeMm?.widthMm && a.sizeMm?.depthMm === b.sizeMm?.depthMm;

/** The table a laid one is a copy of. */
function sourceOf(base: DesignDocumentContent, products: readonly Product[]): (t: DesignTable) => DesignTable | undefined {
  const rows = liveTables(products);
  const models = new Map<string, DesignTable | undefined>();
  return (t) => {
    const row = rows.find((p) => namesRow(p, t.variantId));
    if (!row) return undefined;
    if (!models.has(row.id)) models.set(row.id, modelOf(base, row));
    const m = models.get(row.id);
    return m && sameSize(m, t) ? m : undefined;
  };
}

/** The rows a layout is laid with: the ones offered, or, when none was, what the drawing has most of. */
function offeredRows({ offer, base, products }: LayoutSource): Product[] {
  const live = liveTables(products);
  const asked = offer.tableIds.map((id) => live.find((p) => p.id === id)).filter((p): p is Product => !!p);
  if (asked.length) return asked;
  const usual = commonest(base.tables.map((t) => live.find((p) => namesRow(p, t.variantId))).filter((p): p is Product => !!p), (p) => p.id);
  return usual ? [usual] : [];
}

function specOf(base: DesignDocumentContent, row: Product): TableSpec {
  const model = modelOf(base, row);
  const table: TableSpec["table"] = model ? asSpec(model) : tableFields(row);
  const whole: DesignTable = { ...table, id: "", number: 1, position: { x: 0, y: 0 }, rotation: 0 };
  return { key: row.id, table, footprint: tableFootprint(whole), seats: whole.seats ?? tableSeats(whole).length, chair: chairLookOf(whole) };
}

/** How many the event's zones seat by the venue's word; null when one of them does not say. */
function capacityOf(plan: EventPlan): number | null {
  const each = plan.zones.map((z) => z.zone.capacity?.seated ?? 0);
  return each.length && each.every((n) => n > 0) ? each.reduce((a, b) => a + b, 0) : null;
}

/** The floor the tables are laid on, as this drawing stands. */
export function startRoom(plan: EventPlan, base: DesignDocumentContent): KeepOut {
  return keepOutOf({ structure: arrangedStructure(plan.structure, base), zones: plan.zones }, base);
}

/** Every layout the studio's offer comes to, in the order it is offered. Empty when the event has no zone
 *  to lay tables in, or nothing to lay. */
export function startLayouts(src: LayoutSource): StartLayout[] {
  const { offer, plan, base, products, newId } = src;
  const room: LayoutRoom = { keepOut: startRoom(plan, base), guests: src.guests, reserve: offer.reserve, capacity: capacityOf(plan) };
  const stages = base.placements.filter((p) => p.stage).map((p) => p.position).concat(plan.structure.features.filter((f) => f.kind === "stage").map((f) => ({ x: f.x, y: f.y })));
  const rows = offeredRows(src);
  const specs = rows.map((r) => specOf(base, r));
  const nameOf = new Map(rows.map((r) => [r.id, r.name]));
  const live = liveTables(products);
  const from = sourceOf(base, products);
  /** Tables somebody laid: each the studio's own row, dressed like the drawing's when it is the same one. */
  const stood = (key: string, style: "venue" | "saved", label: string, tables: readonly DesignTable[]): StartLayout[] => {
    const known = tables.filter((t) => live.some((p) => namesRow(p, t.variantId)));
    const c = thinnedLayout({
      ...room,
      key,
      style,
      stages,
      newId,
      holdOf: tablePolys,
      tables: known.map((t) => {
        const m = from(t);
        return m ? { ...asSpec(m), id: t.id, number: t.number, position: t.position, rotation: t.rotation, ...(t.seats ? { seats: t.seats } : {}), ...(t.groupId ? { groupId: t.groupId } : {}) } : t;
      }),
    });
    if (!c) return [];
    const strange = tables.length - known.length;
    return [{ ...c, label, warnings: [...c.warnings, ...(strange ? ["שולחנות שאינם בקטלוג לא נכללו"] : [])] }];
  };

  return offer.styles.flatMap((style): StartLayout[] => {
    if (style === "venue") return stood("venue", style, LAYOUT_STYLE_LABEL.venue, plainTables(layoutTables(plan.layoutTables, live, { newId, footprintOf: featureFootprint }).tables));
    if (style === "saved") return src.saved.filter((s) => offer.savedSketchIds.includes(s.id)).flatMap((s) => stood(`saved:${s.id}`, style, s.name, plainTables(s.tables)));
    if (!LAID.includes(style)) return [];
    return generateLayouts({ ...room, styles: [style], tables: specs, gapMm: offer.gapMm, stages, newId }).map((c) => ({ ...c, label: LAYOUT_STYLE_LABEL[style], ...(c.specKey ? { table: nameOf.get(c.specKey) } : {}) }));
  });
}

/** Long rows were offered with no table that makes one. */
export const lacksLongTable = (src: LayoutSource): boolean => src.offer.styles.includes("long-rows") && !offeredRows(src).some((r) => isLong(specOf(src.base, r).footprint));

/** The drawing with this layout's tables in place of its own, each dressed as the drawing's. The floor's
 *  items stay where they are. */
export function withStartLayout(base: DesignDocumentContent, layout: Pick<StartLayout, "tables">, products: readonly Product[], newId: () => string): DesignDocumentContent {
  const bare = withoutTables(base);
  const from = sourceOf(base, products);
  const placements = layout.tables.flatMap((t): Placement[] => {
    const m = from(t);
    if (!m) return [];
    const turned = (m.rotation ?? 0) !== (t.rotation ?? 0) || !!m.mirrored !== !!t.mirrored;
    const worn = new Set(wornBy(base, m).map((p) => p.id));
    // The clipboard's own copy of a table, laid where this one stands.
    const [dx, dy] = [t.position.x - m.position.x, t.position.y - m.position.y];
    const clip = copySelection({ ...base, placements: base.placements.filter((p) => worn.has(p.id)) }, [{ kind: "table", id: m.id }], (v) => resolve(v)?.anchor === "wall");
    const copy = pasteInto(clip, { dx, dy, firstNumber: t.number, newId });
    return copy.placements.flatMap((p): Placement[] => {
      const { groupId: _g, compositeId: _c, cover: _v, locked: _l, ...own } = p;
      void [_g, _c, _v, _l];
      if (own.tableId !== undefined) return [{ ...own, tableId: t.id }];
      // A rod over a table is a line in the room: a copy is moved, never turned.
      if (own.rail && turned) return [];
      const over = { ...own, over: t.id };
      return [own.rail ? over : carryHung(over, { position: t.position, rotation: m.rotation, mirrored: m.mirrored }, t)];
    });
  });
  return pruneGroups({ ...bare, tables: layout.tables, placements: [...bare.placements, ...placements] });
}

/** The drawing with no table in it. What hung over one stays where it hangs. */
function withoutTables(base: DesignDocumentContent): DesignDocumentContent {
  return pruneGroups({
    ...base,
    tables: [],
    placements: base.placements.flatMap((p): Placement[] => {
      if (p.tableId !== undefined) return [];
      const { over, ...rest } = p;
      return [over === undefined ? p : rest];
    }),
  });
}

/** The hall to start from: no tables, and nothing on the floor that is the client's to take away. What is
 *  not theirs stays, and so does what hangs from the ceiling. */
export function emptyHall(base: DesignDocumentContent, isOpen: (product: Product) => boolean): DesignDocumentContent {
  const bare = withoutTables(base);
  return {
    ...bare,
    placements: bare.placements.filter((p) => {
      const row = resolve(p.variantId)?.product;
      return !(p.layer === "floor" && row && row.category !== "chairs" && isLoose(p) && isOpen(row));
    }),
  };
}
