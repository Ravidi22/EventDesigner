// A PART'S SIZE TYPED IN THE ITEM EDITOR — the pure half of the editor's מידות door (plan
// docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md Task 5): what part `key` is typed to, and the
// draft one typed size makes — the size written, and the item GROWN to fit it in the same draft (S4,
// rulings R12 and R19: ./part-fit.ts, one round at the row's own dimensions, by what THIS edit added
// over the draft before it), with the words that say so. The modal
// (app/(app)/catalog/appearance-modal.tsx) hands the result to ONE `hist.set`.
//
// A candlestick's candles are the exception (S6): their size is the CandleSpec's (./candles.ts), and the
// door writes it RAW (ruling R13) — the typed field as typed, the other from the candle as BUILT, read in
// CandleSpec's terms (the whole candle, ruling R20), so typing one never moves the other and a size
// equal to the kind's default (a 25 cm taper) is kept. It never grows the item (R1). Pure: no React, no three, no price. Run: npm run check:part-size-edit
import type { CandleSpec } from "./candles";
import { CANDLE_SIZE, candleLook, candleSpecOf, wholeCandleMm } from "./candles";
import { fitDimensions } from "./part-fit";
import { fromTopOf, type PartKey } from "./part-registry";
import { legHeightEdit } from "./chair";
import { cleanSizes, growthWords, patchSize, SIZE_REACH_MM, sizeAt, sizedByCandleSpec, type PartSize } from "./part-sizes";
import { vesselHeightEdit } from "./vessel-edit";
import { vesselFootShare } from "@/lib/scene/items";
import { defaultVariantId } from "@/lib/studio/catalog-resolver";
import { lookOf, patchedPart, squareSide } from "./shape-list";
import type { SymbolKind } from "./symbols";
import { usesDiameter, type MapAppearance, type Product, type ShapePart } from "./types";
import { resolveContent, roundSizeMm } from "@/lib/studio/footprint";

/** The editor's draft: the row, and its shapes (the first is the base) — the item editor's `Draft`. */
export interface PartDraft {
  look: Product;
  shapes: ShapePart[];
}

/** What a list of shapes is written back as (the editor's `withShapes`: a front face's height, the seat
 *  sides that follow their shapes). Plain replacement by default. */
export type Reshape = (d: PartDraft, shapes: ShapePart[]) => PartDraft;
const plainReshape: Reshape = (d, shapes) => ({ ...d, shapes });

/** The row as it would be saved from this draft — what the plan draws and the room builds. */
export const previewOf = (d: PartDraft): Product => (d.shapes.length ? { ...d.look, ...lookOf(d.look, d.shapes) } : d.look);

/** What part `key` is typed to: its `sizes`, or a candlestick candle's CandleSpec read as
 *  { heightMm, diameterMm } (S6 — one number, two doors). */
export function partSizeOf(appearance: MapAppearance | undefined, kind: SymbolKind | undefined, key: PartKey): PartSize | undefined {
  if (!sizedByCandleSpec(kind, key)) return sizeAt(appearance, key);
  const spec = candleSpecOf(appearance);
  const size: PartSize = {};
  if (spec?.heightMm) size.heightMm = spec.heightMm;
  if (spec?.diameterMm) size.diameterMm = spec.diameterMm;
  return Object.keys(size).length ? size : undefined;
}

/** A candlestick's candle as built, in CandleSpec's terms (mm — ruling R20): the numbers the door shows
 *  and fills the untyped field from, so a ⌀ typed alone keeps the candle's height and a height alone
 *  its ⌀. A spec that states the candle (candleLook) is built at its own whole candle — its height and
 *  ⌀, whatever share of it is wax (a הידורית's 0.4, a floating candle's 0.5). The recipe's own candle
 *  (no candle stated) is read off the room's envelope — the wax over its cup — as the WHOLE candle that
 *  builds that wax (wholeCandleMm: wax + cup), never the wax stack alone, which stored as the whole
 *  candle rebuilt it 12% shorter. Unreported, its spec's kind's own size (CANDLE_SIZE, a taper when it
 *  names none). The kind is never read or written here: typing a size keeps the kind the row has. */
export function candleBuiltOf(spec: CandleSpec | undefined, envelope?: { h: number; r: number }): { heightMm: number; diameterMm: number } {
  const look = candleLook(spec);
  if (look) return { heightMm: look.hMm, diameterMm: look.dMm };
  if (envelope && envelope.h > 0 && envelope.r > 0) return { heightMm: wholeCandleMm(envelope.h), diameterMm: 2 * envelope.r };
  const own = (spec?.kind && CANDLE_SIZE[spec.kind]) || CANDLE_SIZE.taper;
  return { heightMm: own.h, diameterMm: own.d };
}

/** The CandleSpec the door writes (R13): every other field untouched; a typed field as typed and the
 *  untyped one from the candle as BUILT — never folded to the kind's default, so neither moves the other.
 *  `null`, or a stored field left out of `size` (its box emptied), clears BOTH — the candle is a pair:
 *  one size stated alone would let the recipe take the kind's default for the other. Undefined when
 *  nothing is left. */
export function candleSized(cur: CandleSpec | undefined, size: PartSize | null, built: { heightMm: number; diameterMm: number }): CandleSpec | undefined {
  const next: CandleSpec = { ...cur };
  const emptied = !size || (cur?.heightMm !== undefined && size.heightMm === undefined) || (cur?.diameterMm !== undefined && size.diameterMm === undefined);
  if (emptied) {
    delete next.heightMm;
    delete next.diameterMm;
  } else {
    next.heightMm = Math.round(size.heightMm ?? built.heightMm);
    next.diameterMm = Math.round(size.diameterMm ?? built.diameterMm);
  }
  return Object.keys(next).length ? next : undefined;
}

/** The draft grown to `fit` (./part-fit.ts): the item's height, and the first shape sized as the item's
 *  quick bar sizes it (the editor's setBase) — a round base its diameter, a square its side, anything
 *  else width × depth. A front base's face IS the item's height and its depth a thickness: only the
 *  height. A field already at the grown size is not written. */
export function grownTo(d: PartDraft, fit: Product["dimensions"], reshape: Reshape = plainReshape): PartDraft {
  const look = { ...d.look, dimensions: { ...d.look.dimensions, heightMm: fit.heightMm } };
  const base = d.shapes[0];
  if (!base || base.plane === "front") return { ...d, look };
  const p: Partial<ShapePart> = {};
  if (usesDiameter(base.shape)) {
    if (fit.diameterMm && fit.diameterMm !== roundSizeMm(base.shape, base)) p.diameterMm = fit.diameterMm;
  } else if (base.shape === "square") {
    if (fit.widthMm && fit.widthMm !== squareSide(base)) p.widthMm = fit.widthMm;
  } else {
    if (fit.widthMm && fit.widthMm !== base.widthMm) p.widthMm = fit.widthMm;
    if (fit.depthMm && fit.depthMm !== base.depthMm) p.depthMm = fit.depthMm;
  }
  return Object.keys(p).length ? reshape({ ...d, look }, d.shapes.map((x, i) => (i === 0 ? patchedPart(x, p) : x))) : { ...d, look };
}

/** The row's appearance as every edit of the editor writes it (lookPatched): its shape and content stated. */
export function statedOf(d: PartDraft): MapAppearance {
  const shape = d.look.appearance?.shape ?? (d.look.dimensions.diameterMm ? "circle" : "rect");
  return { shape, content: d.look.appearance?.content ?? resolveContent(d.look).mode, ...d.look.appearance };
}

/** The draft with part `key`'s size written and NOTHING grown — a live frame of a drag (growth is
 *  never computed on one: the release goes through `sizedDraft` from the draft the drag began on). */
export function withSize(d: PartDraft, key: PartKey, size: PartSize | null): PartDraft {
  return { ...d, look: { ...d.look, appearance: patchSize(statedOf(d), key, size) } };
}

/** The draft with the chair's seat at `seatMm` and its height moved by the same Δ (plan 2026-12-16 part
 *  shapes 7, G9 — ./chair.ts legHeightEdit): the legs' "גובה המושב", ONE history step. Null when the seat
 *  would not move. */
export function seatDraft(d: PartDraft, seatMm: number): PartDraft | null {
  const edit = legHeightEdit({ appearance: statedOf(d), dimensions: previewOf(d).dimensions }, seatMm);
  if (!edit) return null;
  return { ...d, look: { ...d.look, appearance: edit.appearance, dimensions: { ...d.look.dimensions, heightMm: edit.dimensions.heightMm } } };
}

/** An arm's size from its END dragged or typed in part mode (ruling R22): the reach and rise of `end`
 *  (the arm frame, mm), held as `cleanSizes` holds them — a reach to 1 mm and at least 1 cm, a rise to
 *  whole cm — over what else the size says. A `splay` (a chair's legs, read from the top: plan
 *  2026-12-16 part shapes 7) is its reach alone, 0 or more — the foot stays on the floor. */
export function armEndSize(cur: PartSize | undefined, end: { x: number; z: number }, splay = false): PartSize {
  if (splay) return { ...cur, reachMm: Math.max(0, Math.round(end.x)) };
  return { ...cur, reachMm: Math.max(SIZE_REACH_MM[0], Math.round(end.x)), riseMm: Math.round(end.z / 10) * 10 || 0 };
}

/** `next` (the draft with a vase's foot typed to `size`) with the item's height moved by what the foot's
 *  height moved (G13): the body kept — and the words that say so where it moved. As it was where the height
 *  did not change, or the vase has no foot. */
function footMoved(d: PartDraft, next: PartDraft, app: MapAppearance, size: PartSize | null, shadeId?: string): { draft: PartDraft; words: string | null } {
  const cur = sizeAt(app, "foot")?.heightMm;
  // As the room will read it: whole cm.
  const to = size ? cleanSizes("vase", { foot: size })?.foot?.heightMm : undefined;
  const now = previewOf(d).dimensions.heightMm;
  // In the shade the editor's room is built in (itemScene: the one picked, else the one a drop takes).
  const preview = previewOf(d);
  const share = cur === to ? undefined : vesselFootShare(preview, shadeId ?? defaultVariantId(preview));
  if (share === undefined) return { draft: next, words: null };
  const heightMm = vesselHeightEdit(now, cur, to, share);
  const draft = { ...next, look: { ...next.look, dimensions: { ...next.look.dimensions, heightMm } } };
  return { draft, words: Math.round(heightMm / 10) !== Math.round(now / 10) ? `גובה הפריט השתנה ל־${Math.round(heightMm / 10)} ס״מ: הגוף נשאר בגובהו` : null };
}

/** The draft with part `key` typed to `size` (null = as built), and the item GROWN to fit it in the same
 *  draft, with "הפריט גדל: …" when it grew (S4, R12) — by what this edit added over the draft before it
 *  (R19), so an earlier growth's overhang never grows the item again on an unrelated edit. A candlestick's candles write their CandleSpec
 *  (R13) and never grow the item (R1). Null when the edit changes nothing — no history step. */
export function sizedDraft(
  d: PartDraft,
  key: PartKey,
  size: PartSize | null,
  opts: {
    kind: SymbolKind | undefined;
    /** The shade the room is built in (the editor's 3D view) — what the growth is measured on. */
    shadeId?: string;
    /** A candlestick's candle as built (candleBuiltOf) — R13's untyped field. */
    candle?: { heightMm: number; diameterMm: number };
    reshape?: Reshape;
  },
): { draft: PartDraft; words: string | null } | null {
  const app = statedOf(d);
  if (sizedByCandleSpec(opts.kind, key)) {
    const cur = candleSpecOf(app);
    const candles = candleSized(cur, size, opts.candle ?? candleBuiltOf(cur));
    if (JSON.stringify(candles ?? null) === JSON.stringify(cur ?? null)) return null;
    const appearance: MapAppearance = { ...app, candles: candles as Record<string, unknown> | undefined };
    if (!candles) delete appearance.candles;
    return { draft: { ...d, look: { ...d.look, appearance } }, words: null };
  }
  if (JSON.stringify(size ?? null) === JSON.stringify(sizeAt(app, key) ?? null)) return null;
  const next = withSize(d, key, size);
  // A chair's splay (its legs, read from the top) never grows the item: the box is the seat and what
  // stands on it (plan 2026-12-16 part shapes 7, G9), and a wider box would re-lay a wider seat and push
  // the feet out again. The feet stand past it as a real splayed chair's do.
  if (fromTopOf(opts.kind, key)) return { draft: next, words: null };
  // A vase (plan 2026-12-16 part shapes 7, G13) grows nothing: its body has no size of its own, its rim grows
  // down from the lip, and its foot's ⌀ stands past the box as a splayed chair's feet do — a wider box would
  // re-lay its whole traced line wider, the body with it (R12). Its foot's HEIGHT moves the item's by the
  // same Δ, up or down, in this one step: the body keeps its own height, so flowers stood in it stay on
  // its rim (./vessel-edit.ts vesselHeightEdit).
  if (opts.kind === "vase") return key === "foot" ? footMoved(d, next, app, size, opts.shadeId) : { draft: next, words: null };
  const sized = previewOf(next);
  const fit = fitDimensions(sized, opts.shadeId, previewOf({ ...d, look: { ...d.look, appearance: app } }));
  if (!fit) return { draft: next, words: null };
  const grown = grownTo(next, fit, opts.reshape);
  const base = grown.shapes[0];
  return { draft: grown, words: growthWords(sized.dimensions, previewOf(grown).dimensions, !!base && usesDiameter(base.shape)) };
}
