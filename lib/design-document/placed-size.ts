// WHAT THIS COPY MEASURES (EVE-177, 2026-12-26; Ravid: "when an item placed on the sketch is selected,
// its panel should let the designer change its property fields for THIS placement, height first").
//
// A placed item used to measure itself off its catalog row: every copy stood as tall as the row
// (`dimensions.heightMm`), and only a stretch or resizable row took a size of its own (`sizeMm`). Now
// any copy may take its own HEIGHT (`Placement.heightMm`) and its own WIDTH × DEPTH (`sizeMm`, which
// every reader already read — lib/studio/footprint.ts `takesPlacedSize`), each ABSENT = the row's, as
// `sizeMm` always was. A changed copy is still the SAME catalog row: counted, packed, ordered and quoted
// as it, at its price; a row priced by the metre or the m² bills the copy's own size, as `measure`
// (./measure.ts) has always read `sizeMm`. The catalog row is never written.
//
// This module is the one say on WHICH copies take which (`ownHeightOf`, `ownSizeOf`), the one reader
// of a copy's height (`placedHeightMm`, and `atPlacedHeight` for a builder that reads the row), the
// edits the sketch's fields send (`heightEdit`, `sizeEdit`: whole centimetres, the catalog's own value
// written as no field at all), and the words the crew's sheets print for a changed copy
// (`ownMeasureWords`). Pure: no React, no catalog lookup — the caller hands the row.
import type { DesignTable, Placement } from "./types";
import type { Action } from "./actions";
import type { Product, ResizeSpec } from "../catalog/types";
import { usesDiameter } from "../catalog/types";
import { CATEGORY_BY_ID, anchorOf, isRunner } from "../catalog/categories";
import { bedOf } from "../catalog/table-bed";
import { isAreaMix } from "../catalog/area-mix";
import { catalogBox, clampSize, drawnOnFront, resizeAxes, resizeSpecOf, rowShapeDims } from "../studio/footprint";
import { climbKindOf } from "../studio/climb-item";

/** A copy's own height, mm: whole centimetres from 1 cm to 30 m (a ceiling item's hang range). */
export const PLACED_HEIGHT_MIN_MM = 10;
export const PLACED_HEIGHT_MAX_MM = 30000;

/** A copy's own width × depth on a row with no resize of its own (Product.resize): any whole
 *  centimetre from 1 cm to 100 m. A resizable row keeps its own range and module (clampSize). */
export const FREE_SIZE_SPEC: ResizeSpec = { stepMm: 10, width: { minMm: 10, maxMm: 100000 }, depth: { minMm: 10, maxMm: 100000 } };

/** Categories whose sizes and heights are their tools', never a copy's own ״מידות״: a stage and its
 *  decks (the stage tools' heights and fill), a flight or a ramp (its rise is `climb`, its run derived),
 *  a banquette (its heights are its ״גובה״ group; its length still stretches — it is resizable), a
 *  קאנט (a band round its table's sides), a saved place setting and a composite (never one piece). */
const TOOLS_OWN = new Set(["stages", "stage-decks", "stage-stairs", "stage-ramps", "stage-benches", "table-edges", "place-settings", "composites"]);

/** What a placement is that no ״מידות״ of its own can reach: a stage, a block of chairs (its size is its
 *  rows, its chairs the row's), anything on a rail (a drape, a strip, a sail, a rod). */
const outOfReach = (p: Pick<Placement, "stage" | "rows" | "rail" | "span">) => !!p.stage || !!p.rows || !!p.rail || !!p.span;

/** Whether THIS copy may take a height of its own (Ravid's DECIDE 5): a row the catalog's drawer asks
 *  a height of (`needsHeight`), standing free — never what takes its height from what it covers or
 *  hangs on (a cloth, a runner, a rug, a curtain, an LED strip, a sail), never a row drawn on the
 *  front plane (its face is its height), a table garden (its bed is derived from its table) or a
 *  category whose heights are its tool's (`TOOLS_OWN`). */
export function ownHeightOf(p: Pick<Placement, "stage" | "rows" | "rail" | "span">, product: Product | undefined): boolean {
  if (!product || outOfReach(p)) return false;
  const cat = CATEGORY_BY_ID[product.category];
  if (!cat || cat.needsHeight === false || cat.sizing === "stretch" || TOOLS_OWN.has(cat.id)) return false;
  if (anchorOf(product) !== "free" || isRunner(product)) return false;
  return !drawnOnFront(product) && !bedOf(product.appearance);
}

/** How THIS copy may take a width × depth of its own, or null when it takes none. A resizable row
 *  (`resizeSpecOf`: its own range and module, its handles on the plan) as it always did; any other
 *  free-standing row in whole centimetres (`FREE_SIZE_SPEC`, `free`) — typed only, no handles. A round
 *  row has ONE measurement, its diameter (`uniform`): it grows and never becomes an egg. */
export interface OwnSize {
  axes: { width: boolean; depth: boolean; uniform: boolean };
  spec: ResizeSpec;
  /** No resize of its own: typed in ״מידות״ alone, never stretched by handles. */
  free: boolean;
  catalog: { widthMm: number; depthMm: number };
}

export function ownSizeOf(p: Pick<Placement, "stage" | "rows" | "rail" | "span" | "flowerArea">, product: Product | undefined): OwnSize | null {
  // (A flower area's size is its drawn outline's, EVE-211: the row's own size says nothing of it.)
  if (!product || outOfReach(p) || (p.flowerArea && isAreaMix(product))) return null;
  const cat = CATEGORY_BY_ID[product.category];
  if (!cat || cat.sizing === "stretch" || anchorOf(product) !== "free" || isRunner(product)) return null;
  const catalog = catalogBox(product);
  const spec = resizeSpecOf(product);
  if (spec) {
    const axes = resizeAxes(product);
    return axes ? { axes, spec, free: false, catalog } : null;
  }
  if (TOOLS_OWN.has(cat.id) || climbKindOf(product) || drawnOnFront(product) || bedOf(product.appearance)) return null;
  const uniform = usesDiameter(rowShapeDims(product).shape);
  return { axes: { width: true, depth: !uniform, uniform }, spec: FREE_SIZE_SPEC, free: true, catalog };
}

/** THIS copy's height, mm — its own when it may take one and has one, else its row's. The one reader:
 *  the room, the camera, a platform's top, what blocks a view, a curtain on its side, a pergola's
 *  cover and the printed sheets all ask here. A stray `heightMm` on a row that takes none is not read. */
export function placedHeightMm(p: Pick<Placement, "heightMm" | "stage" | "rows" | "rail" | "span">, product: Product | undefined): number {
  const row = product?.dimensions.heightMm ?? 0;
  return p.heightMm !== undefined && p.heightMm > 0 && ownHeightOf(p, product) ? p.heightMm : row;
}

/** Whether this copy stands at a height of its own (one its row would not give it). */
export function hasOwnHeight(p: Pick<Placement, "heightMm" | "stage" | "rows" | "rail" | "span">, product: Product | undefined): boolean {
  return !!product && placedHeightMm(p, product) !== (product.dimensions.heightMm ?? 0);
}

/** The row as THIS copy stands: the same object when it has no height of its own, else the row at its
 *  height (`dimensions.heightMm`) — what a builder that reads its row's height (the room's recipes,
 *  the element model's parts that are "as tall as the item") is handed, so the copy is built exactly
 *  as the row would be at that height. One object per row and height, so every cache keyed on the
 *  row object keeps working. Never written anywhere: the catalog's row is the caller's, unchanged. */
const AT_HEIGHT = new WeakMap<Product, Map<number, Product>>();
export function atPlacedHeight<P extends Product | undefined>(product: P, p: Pick<Placement, "heightMm" | "stage" | "rows" | "rail" | "span">): P {
  return product ? rowAtHeight(product, placedHeightMm(p, product)) : product;
}

/** The row at height `h`: itself when that is its own height, else one memoised copy per row and
 *  height (`atPlacedHeight`, `atTableHeight`). */
function rowAtHeight<P extends Product>(product: P, h: number): P {
  if (h === (product.dimensions.heightMm ?? 0)) return product;
  let byHeight = AT_HEIGHT.get(product);
  if (!byHeight) AT_HEIGHT.set(product, (byHeight = new Map()));
  let made = byHeight.get(h);
  if (!made) byHeight.set(h, (made = { ...product, dimensions: { ...product.dimensions, heightMm: h } }));
  return made as P;
}

/** A height as stored: whole centimetres, inside the range; null for nothing usable (0, a blank). */
export function cleanPlacedHeight(mm: number | null | undefined): number | null {
  if (mm === null || mm === undefined || !Number.isFinite(mm) || mm <= 0) return null;
  return Math.min(PLACED_HEIGHT_MAX_MM, Math.max(PLACED_HEIGHT_MIN_MM, Math.round(mm / 10) * 10));
}

/** What the sketch's height field writes for a typed height (mm), or null for "the catalog's": a blank,
 *  the reset, or the row's own height typed back — absent means the catalog's, so a later edit of the
 *  row still reaches this copy. Null too for a copy that takes no height. */
export function heightEdit(p: Pick<Placement, "stage" | "rows" | "rail" | "span">, product: Product | undefined, mm: number | null): number | null {
  if (!product || !ownHeightOf(p, product)) return null;
  const h = cleanPlacedHeight(mm);
  return h === null || h === (product.dimensions.heightMm ?? 0) ? null : h;
}

/** A requested width × depth made honest for this copy: a resizable row by its own range and module
 *  (clampSize); any other in whole centimetres inside FREE_SIZE_SPEC, a round one's depth following
 *  its width. */
export function clampPlacedSize(own: OwnSize, product: Product, size: { widthMm: number; depthMm: number }): { widthMm: number; depthMm: number } {
  if (!own.free) return clampSize(product, size);
  const fit = (v: number, r = FREE_SIZE_SPEC.width!) => Math.min(r.maxMm, Math.max(r.minMm, Math.round((Number.isFinite(v) ? v : 0) / 10) * 10));
  const widthMm = fit(size.widthMm);
  if (own.axes.uniform) {
    const { widthMm: w, depthMm: d } = own.catalog;
    return { widthMm, depthMm: Math.round(widthMm * (w ? d / w : 1)) };
  }
  return { widthMm, depthMm: fit(size.depthMm, FREE_SIZE_SPEC.depth) };
}

/** What the sketch's size fields write (Placement.sizeMm), or null for "the catalog's": the reset, a
 *  copy that takes no size, or the row's own box typed back. */
export function sizeEdit(p: Pick<Placement, "stage" | "rows" | "rail" | "span">, product: Product | undefined, size: { widthMm: number; depthMm: number } | null): { widthMm: number; depthMm: number } | null {
  const own = ownSizeOf(p, product);
  if (!size || !own || !product) return null;
  const next = clampPlacedSize(own, product, size);
  return next.widthMm === own.catalog.widthMm && next.depthMm === own.catalog.depthMm ? null : next;
}

/** Whether this copy stands at a width × depth of its own. */
export function hasOwnSize(p: Pick<Placement, "sizeMm" | "stage" | "rows" | "rail" | "span">, product: Product | undefined): boolean {
  const own = ownSizeOf(p, product);
  return !!own && !!p.sizeMm && (p.sizeMm.widthMm !== own.catalog.widthMm || p.sizeMm.depthMm !== own.catalog.depthMm);
}

/** What the printed map writes beside a CHANGED copy — "גובה 1.40 מ׳", in metres as every figure drawn
 *  on a sheet (`formatHang`'s "↓ 3.20 מ׳") — or null for a copy at its row's height. */
export function ownHeightNote(p: Pick<Placement, "heightMm" | "stage" | "rows" | "rail" | "span">, product: Product | undefined): string | null {
  return product && hasOwnHeight(p, product) ? `גובה ${(placedHeightMm(p, product) / 1000).toFixed(2)} מ׳` : null;
}

/** A number pair isolated left-to-right (LRI … PDI): in a Hebrew line "120×60" otherwise prints as
 *  "60×120" (the outputs' formatTables does the same for its ranges). */
const iso = (t: string) => `⁦${t}⁩`;

/** What the crew's sheets print for a CHANGED copy — "גובה 60 ס״מ", "⁦120×60⁩ ס״מ", "⌀⁦80⁩ ס״מ", both
 *  joined, height first — or "" for a copy at its row's measures. Its own measures only: a copy that
 *  is the catalog's says nothing. Centimetres, as every height and size typed in the app. */
export function ownMeasureWords(p: Placement, product: Product | undefined): string {
  if (!product) return "";
  const words: string[] = [];
  if (hasOwnHeight(p, product)) words.push(`גובה ${Math.round(placedHeightMm(p, product) / 10)} ס״מ`);
  // (A drawn outline — a flower area, EVE-211 — is no size of the row's: its m² say it.)
  const own = p.outline ? null : ownSizeOf(p, product);
  if (own && p.sizeMm && hasOwnSize(p, product)) {
    const cm = (mm: number) => Math.round(mm / 10);
    words.push(own.axes.uniform ? `⌀${iso(String(cm(p.sizeMm.widthMm)))} ס״מ` : `${iso(`${cm(p.sizeMm.widthMm)}×${cm(p.sizeMm.depthMm)}`)} ס״מ`);
  }
  return words.join(" · ");
}

// ── one way to size a copy (EVE-203 item 1, 2026-12-26; Ravid retired ״גודל על התוכנית״) ─────────────
// The drawing scale (`Placement.scale`) and the typed ״מידות״ were two ways to size one copy: a copy
// that takes a typed width × depth no longer offers the scale once it is at 100%. A saved drawing is
// NEVER folded on open — a scale enlarges the whole built object evenly, while a typed size has the
// recipe rebuild at that size (a vase stays its catalog size, fixed parts stay fixed), so a fold would
// change what it shows. A legacy scale stays, visible and resettable, until the designer resets it or
// types a measure: only then is it folded in, explicitly (`ownMeasureActions`, EVE-177's behaviour).

type Reach = Pick<Placement, "stage" | "rows" | "rail" | "span" | "tableId" | "flowerArea">;

/** Whether THIS copy's ״מידות״ offer a width × depth, and how: `ownSizeOf`, but on a table only a FREE
 *  size — a resizable row is stretched by its handles on the floor, never on a top. The panel's gate
 *  and the AI's (`set_item_measures`). */
export function sizeOffered(p: Reach, product: Product | undefined): OwnSize | null {
  const own = ownSizeOf(p, product);
  return own && !(p.tableId && !own.free) ? own : null;
}

/** A copy's box and height with a drawing scale `s` multiplied through, as the fields would store them
 *  (null = the catalog's): what the copy stands at in the room and on the plan. */
function scaledMeasures(p: Placement, product: Product, own: OwnSize, s: number) {
  const box = p.sizeMm ?? own.catalog;
  return {
    sizeMm: sizeEdit(p, product, { widthMm: box.widthMm * s, depthMm: box.depthMm * s }),
    heightMm: heightEdit(p, product, placedHeightMm(p, product) * s),
  };
}

/** What one typed height and/or width × depth sends to the reducer, for ONE copy, as one batch: whole
 *  centimetres, the catalog's own value or null taking the field away (`heightEdit`, `sizeEdit`; a
 *  resizable row's module and range, `clampSize`). A copy still drawn at a scale has it folded in first
 *  — the measure not typed kept at what it is drawn, the scale back to 100% — so the number typed is the
 *  one that stands in the room, on the plan and on the sheets. A field the copy does not take sends
 *  nothing (`ownHeightOf`, `sizeOffered`). The studio's ״מידות״ and the AI's `set_item_measures` both
 *  send exactly this. */
export function ownMeasureActions(p: Placement, product: Product, edit: { heightMm?: number | null; size?: { widthMm: number; depthMm: number } | null }): Action[] {
  const id = p.id;
  const s = p.scale || 1;
  const own = sizeOffered(p, product);
  const takesHeight = ownHeightOf(p, product);
  const actions: Action[] = [];
  if (s !== 1 && own?.free) {
    const was = scaledMeasures(p, product, own, s);
    if (!("size" in edit)) actions.push({ type: "resizePlacement", id, sizeMm: was.sizeMm });
    if (takesHeight && !("heightMm" in edit)) actions.push({ type: "setPlacementHeight", id, heightMm: was.heightMm });
    actions.push({ type: "setPlacementScale", id, scale: 1 });
  }
  if ("heightMm" in edit && takesHeight) actions.push({ type: "setPlacementHeight", id, heightMm: heightEdit(p, product, edit.heightMm ?? null) });
  if ("size" in edit && own) actions.push({ type: "resizePlacement", id, sizeMm: own.free ? sizeEdit(p, product, edit.size ?? null) : edit.size ? clampSize(product, edit.size) : null });
  return actions;
}

/** THIS copy's own measures as it is drawn — present only where they are its own (not the row's): the
 *  height in mm, the width × depth in mm (a round row's `uniform`: one measurement, its ⌀). A scale not
 *  yet folded is multiplied through, as ״מידות״ shows it. What the AI's `get_event_design` reports. */
export function ownMeasuresShown(p: Placement, product: Product | undefined): { heightMm?: number; sizeMm?: { widthMm: number; depthMm: number }; uniform?: boolean } {
  if (!product) return {};
  const own = sizeOffered(p, product);
  const s = own?.free ? p.scale || 1 : 1;
  const out: { heightMm?: number; sizeMm?: { widthMm: number; depthMm: number }; uniform?: boolean } = {};
  if (ownHeightOf(p, product) && (hasOwnHeight(p, product) || s !== 1)) out.heightMm = Math.round(placedHeightMm(p, product) * s);
  if (own && ((p.sizeMm && hasOwnSize(p, product)) || s !== 1)) {
    const box = p.sizeMm ?? own.catalog;
    out.sizeMm = { widthMm: Math.round(box.widthMm * s), depthMm: Math.round(box.depthMm * s) };
    if (own.axes.uniform) out.uniform = true;
  }
  return out;
}

// ── A TABLE's own height (EVE-203, 2026-12-26) ────────────────────────────────────────────────────
// A `DesignTable` is not a placement, so it stood at its row's height until now. It may take one of
// its own (`DesignTable.heightMm`) — a bar table at 105, a lounge table at 40 — ABSENT = the row's, as
// a copy's height is. Its top, legs, cloth and skirt, what stands on it and its place settings follow
// it in the room; the crew's map and packing list say it. Still the same row: counted and quoted as
// it. In a block each member keeps its own height (lib/scene/tables.ts); its panel writes them all.

/** A table's height when its row says none, and a row-less table's: the room's default. */
export const TABLE_DEFAULT_HEIGHT_MM = 750;
/** A table's own height, mm: whole centimetres from 10 cm to 2 m. */
export const TABLE_HEIGHT_MIN_MM = 100;
export const TABLE_HEIGHT_MAX_MM = 2000;

/** The height its catalog row gives a table (the default when it says none). */
export function catalogTableHeightMm(product: Product | undefined): number {
  return product?.dimensions.heightMm || TABLE_DEFAULT_HEIGHT_MM;
}

/** THIS table's height, mm — its own when it has one, else its row's. The one reader: the room, the
 *  map and the packing list ask here. Cleaned on READ (`cleanTableHeight`): a document is checked
 *  only for its shape, so a stray 1e9, Infinity, 5 or "1050" stored on a table is held to whole cm in
 *  range, or read as none — never concatenated into a height (#168 review). */
export function tableHeightMm(t: Pick<DesignTable, "heightMm">, product: Product | undefined): number {
  return cleanTableHeight(t.heightMm) ?? catalogTableHeightMm(product);
}

/** Whether this table stands at a height its row would not give it. */
export function hasOwnTableHeight(t: Pick<DesignTable, "heightMm">, product: Product | undefined): boolean {
  return tableHeightMm(t, product) !== catalogTableHeightMm(product);
}

/** A table's height as stored: whole centimetres, inside the range; null for nothing usable (not a
 *  finite number above 0 — a string included). */
export function cleanTableHeight(mm: number | null | undefined): number | null {
  if (typeof mm !== "number" || !Number.isFinite(mm) || mm <= 0) return null;
  return Math.min(TABLE_HEIGHT_MAX_MM, Math.max(TABLE_HEIGHT_MIN_MM, Math.round(mm / 10) * 10));
}

/** What the table's height field writes for a typed height (mm), or null for "the catalog's": a blank,
 *  the reset, or the row's own height typed back — so a later edit of the row still reaches it. */
export function tableHeightEdit(product: Product | undefined, mm: number | null): number | null {
  const h = cleanTableHeight(mm);
  return h === null || h === catalogTableHeightMm(product) ? null : h;
}

/** The row as THIS table stands — what the element model's own body of a table row is built from, so
 *  its parts "as tall as the item" follow. The row itself, untouched, unless the table has a height of
 *  its own — a row that says no height is never handed the 750 default (#168 review). */
export function atTableHeight<P extends Product | undefined>(product: P, t: Pick<DesignTable, "heightMm">): P {
  return product && hasOwnTableHeight(t, product) ? rowAtHeight(product, tableHeightMm(t, product)) : product;
}

/** What the printed map writes beside a table at its own height — "גובה 1.05 מ׳" — or null. */
export function ownTableHeightNote(t: Pick<DesignTable, "heightMm">, product: Product | undefined): string | null {
  return hasOwnTableHeight(t, product) ? `גובה ${(tableHeightMm(t, product) / 1000).toFixed(2)} מ׳` : null;
}

/** What the packing list prints under a table row for a table at its own height — "גובה 105 ס״מ" — or "". */
export function ownTableMeasureWords(t: Pick<DesignTable, "heightMm">, product: Product | undefined): string {
  return hasOwnTableHeight(t, product) ? `גובה ${Math.round(tableHeightMm(t, product) / 10)} ס״מ` : "";
}
