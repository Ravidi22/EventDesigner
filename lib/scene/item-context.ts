// What every kind's builder is handed, and the one body every kind falls back to. Its own module
// so ./items.ts (the dispatch and the table kinds), ./floor-kinds.ts and ./overhead.ts can all
// import it without importing each other.
//
// READING A FINISH — the five read modes (lib/catalog/finish.ts; the item editor round, rulings
// R12–R18) and when a recipe uses each:
//
//   mode           what it reads                                  a recipe uses it
//   ────────────── ────────────────────────────────────────────── ───────────────────────────────────
//   resolveFinish  one part off the ROW: its level, its parent's … never itself: finishesFor resolves
//                  up to the root; shade before row, new fields    every part with it once per item
//                  over old; a pattern whole                       (./tables.ts → ctx.finishes)
//   resolveIn      one part off a RECORD (ctx.finishes, or one     BY DEFAULT, for every part it
//                  written by hand) by the same walk               builds: `part(key)` in chairLookOf,
//                                                                  candlestickLookOf, lampLookOf,
//                                                                  vesselLookOf, chandelierLookOf
//   ownFinish      ONE level of the row, no walk (the shade's and  never itself: partFinishesOf (below)
//                  the row's, new over old)                        builds PartFinishes.own with it
//   saidBelowRoot  the own levels walked up the tree with the      for a recipe's documented EXCEPTION,
//                  ROOT left out                                   where the tree would answer
//                                                                  otherwise — `mine(key)` beside
//                                                                  `part(key)`: the row's material is a
//                                                                  lamp's shade OR its base; a cushion
//                                                                  is velvet unless it says; a
//                                                                  chandelier's root is its frame,
//                                                                  never its globes
//   statedFinish   one part's NEW fields alone (the shade's, the   only where the old fields must stay
//                  row's), no walk, no legacy                      out (R17): an old glass rimBand keeps
//                                                                  its colour against an old lamp trim
//                                                                  (./items.ts withGlass `band`)
//
// So: `part()` unless the recipe names an exception, which reads `mine()`; statedFinish only for a
// reading the legacy fields must not reach. A recipe takes both records together, as PartFinishes
// (ctxFinishes, or its kind's <kind>FinishesOf) — never the resolved one alone.
import { dressedIn, materialRefOf } from "./materials";
import type { Material } from "@/lib/catalog/material";
import type { CandleSpec } from "@/lib/catalog/candles";
import { cleanFinish, finishesFor, ownFinish, partKeysOf, resolveIn, type Finish } from "@/lib/catalog/finish";
import { cleanSizes } from "@/lib/catalog/part-sizes";
import { finishFieldsOf } from "@/lib/catalog/part-fields";
import { ROOT, type PartKey } from "@/lib/catalog/part-registry";
import type { SymbolKind } from "@/lib/catalog/symbols";
import type { ChairDesign } from "@/lib/catalog/chair";
import type { GlassSpec } from "@/lib/catalog/glass";
import type { VesselInside } from "./flowers";
import type { LampSpec } from "@/lib/catalog/lamp";
import type { FireSpec } from "@/lib/catalog/fire";
import type { Footprint } from "@/lib/studio/footprint";
import type { Point } from "@/lib/design-document/types";
import { buildHollow, footprintOutlines } from "@/lib/studio/footprint";
import type { MapAppearance, Product, RevolvePoint } from "@/lib/catalog/types";
import type { ChandelierDraw } from "@/lib/catalog/chandelier";
import type { ChuppahDraw } from "@/lib/catalog/chuppah";
import type { CustomStone, Strand } from "@/lib/catalog/stones";
import type { Arrangement } from "@/lib/catalog/arrange";
import type { Resolved } from "@/lib/studio/catalog-resolver";
import type { ChairStyle, DrawStyle } from "@/lib/catalog/symbols";
import type { FlowerDrawSpec } from "@/lib/catalog/flower-draw";
import type { ChairRows, PlacementClimb } from "@/lib/design-document/types";
import type { BenchLayout } from "@/lib/design-document/bench";
import type { RugShape } from "@/lib/studio/rug-shape";
import type { CarpetShape } from "@/lib/studio/cover";
import type { Pergola } from "@/lib/venues/pergola";
import type { Border } from "@/lib/catalog/border";
import type { ItemBuild } from "./collect";
import { LINE_WALL_MM, elementBody } from "./element-body";
import { storedForms } from "./part-forms";
import { type MaterialRef, type NodeTag, type Part, vec3 } from "./types";

/** Everything a kind's builder may need, resolved by the caller once per item. Sizes are the
 *  item's own (its footprint's box and the row's height) — the placement's drawing scale is in
 *  its transform, never here. */
export interface ItemContext {
  product: Product | undefined;
  resolved: Resolved | undefined;
  /** In the item's own frame, centred. */
  footprint: Footprint;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  /** The resolved colour: swatch → row fill → the material's tone → the kind's DEFAULT_TONE. */
  tone: string;
  /** What the item is made of — the ROOT's material as the finish model resolves it (./tables.ts
   *  contextFor: the shade's and the row's new finish, then the first shape's, the shade's and the row's
   *  old fields — lib/catalog/finish.ts). Absent = every recipe's own guess, as before. */
  material?: Material;
  /** A candlestick's candles, guards, arm heights and crystal (lib/catalog/candles.ts). Absent = the
   *  candles it always built. */
  candles?: CandleSpec;
  /** A fire trough's stones, body and guard (lib/catalog/fire.ts). Absent = its defaults. */
  fire?: FireSpec;
  /** Every part's FINISH — colour, material, shine, pattern, relief — resolved up the part tree, the
   *  shade's over the row's (lib/catalog/finish.ts finishesFor; the old `pieces` are read there as
   *  finishes). Read through `ctxFinishes` (below, with what each part says itself) by every converted
   *  picture — the chairs, the lamps, the chandeliers and the candlesticks, the vessels — and by a
   *  turned glass's relief (./items.ts withGlass). Absent = nothing set anywhere. */
  finishes?: Record<PartKey, Finish>;
  /** A lamp's sides, fringe, trim, pleats, heads, wall mount, stack, bare bulb (lib/catalog/lamp.ts). */
  lamp?: LampSpec;
  /** A turned glass piece's relief, lip, band and lustre (lib/catalog/glass.ts). Absent = smooth. */
  glass?: GlassSpec;
  /** A chair's cushion (lib/catalog/chair.ts). Absent = the chair its style always drew. */
  chair?: ChairDesign;
  /** symbolCount: arms, bulbs, candles. */
  count: number;
  chairStyle?: ChairStyle;
  drawStyle?: DrawStyle;
  flowers?: FlowerDrawSpec;
  /** How high above the floor the item's own foot stands — a table's top under what is on it: how
   *  far a flower runner's fall hangs (lib/scene/flowers.ts). Absent = unknown (a table's height). */
  standMm?: number;
  /** How far the table's edge is from the item's middle, along the item's long side each way: where a
   *  runner's fall goes over (./tables.ts). Absent = at the runner's own ends. */
  edgesMm?: { start: number; end: number };
  /** The vessel an arrangement stands in, from its mouth down (lib/scene/items.ts vesselInsideOf): where
   *  a structured arrangement's stems go, seen through it when it is glass. Absent = none. */
  vessel?: VesselInside;
  climb?: PlacementClimb & { heightMm: number };
  bench?: BenchLayout;
  author: boolean;
  /** What the instanced parts (flower heads, a chair) are tagged as; absent = the kind's own tag,
   *  labelled with the row's name. */
  tag?: NodeTag;
  /** A block of chairs in rows (Placement.rows): the chair kind lays every chair of the block. */
  rows?: ChairRows;
  /** A rug with curved sides or rounded corners (Placement.bows / corners): the slab, border and
   *  fringe follow them. */
  rug?: RugShape;
  /** A carpet laid to an OUTLINE (Placement.outline — over a surface or a stage, lib/studio/cover.ts):
   *  the slab is that outline extruded with its holes cut, the weave or contour laid along it. Wins
   *  over `rug`. */
  carpet?: CarpetShape;
  /** One of a JOIN's rugs (EVE-128, lib/studio/rug-join.ts): its slab only — no weave, contour or
   *  fringe of its own; the LEAD member also lays the join's weave or contour along `outline` (the
   *  union, in this rug's own frame). */
  joined?: { lead: boolean; outline?: Point[]; border?: Border; narrowMm?: number };
  /** A rug's or a runner's contour (lib/catalog/border.ts, borderOf — this plan's, else its row's):
   *  its bands laid on top in their colours, its fringe in the fringe's. Absent = the woven band. */
  border?: Border;
  /** A ceiling item: how far above the item's TOP the ceiling is (a chain that long rises from
   *  it); absent = open sky, no chain. */
  chainMm?: number;
  /** A VENUE's pergola (StructureFeature.pergola, lib/venues/pergola.ts): its spec, which a catalog
   *  row says through its post field and drawing style instead. Absent = read off the row. */
  pergola?: Pergola;
  /** A chandelier's tiers and crystal (MapAppearance.chandelier, lib/catalog/chandelier.ts) and its
   *  silhouette (the base's body). Absent = the style's own. */
  chandelier?: ChandelierDraw;
  /** A chuppah's posts, roof and flowers (MapAppearance.chuppah, lib/catalog/chuppah.ts) and its roof's
   *  section (the base's body). Absent = the chuppah it always was. */
  chuppah?: ChuppahDraw;
  /** The first shape's side profile (lib/element/adapter.ts baseProfileOf — fractions of the radius
   *  and the height): what the kind's recipe reads as its own outline (lib/catalog/body-profiles.ts).
   *  Absent = none, and the recipe builds what it always did. */
  profile?: RevolvePoint[];
  /** The STRAND its crystal is strung with (plan 2026-12-11 part shapes 4, DECIDE 28): a chandelier's
   *  `crystal` form's, a candlestick's `drops` form's — set by ./items.ts itemBody from the cleaned forms.
   *  The recipe hangs real stones where lib/catalog/strand-layout.ts lays them. Absent = today's beads. */
  strand?: Strand;
  /** The row's drawn stones the strand names (cleaned, lib/catalog/stones.ts cleanCustomStones). */
  customStones?: CustomStone[];
  /** סידור (plan 2026-12-16 part shapes 6): the row's levels, cleaned by the style built
   *  (lib/catalog/arrange.ts cleanArrange) — set by ./items.ts itemBody. The recipe lays its arm tiers,
   *  an empire's rings, a cascade's bands and a candlestick's arms from them. Absent = the style's own,
   *  and a bespoke model is built (./overhead.ts chandelierPicture). */
  arrange?: Record<string, Arrangement>;
  /** "+ חלק" (plan 2026-12-16 part shapes 6b): the parts the row adds that no switch builds, cleaned
   *  (lib/catalog/part-registry.ts cleanAddedParts) — set by ./items.ts itemBody. A candlestick stands
   *  its `finial` on the turned axis. Absent = the style's own parts. */
  added?: readonly string[];
  /** The item editor's OWN view (plan 2026-12-16 part shapes 7, G1 b; ./item-scene.ts itemScene's
   *  `seams`): a recipe that builds a part inside its parent's one lathe (a traced lamp's stem) builds
   *  it apart, so the editor can pick it, show its card and reshape it. Never set for a room, part-fit or
   *  `check:item-parity` — the split costs a crease in the shading at the seam. Absent = split only where
   *  the row asks (`wants`). */
  seams?: true;
}

/**
 * What a converted picture's look is made from — BOTH records, so neither can be left out:
 *  - `resolved`: every part up its kind's tree to the root, the shade's over the row's
 *    (lib/catalog/finish.ts finishesFor — `ctx.finishes`);
 *  - `own`: what each PART says itself (ownFinish — its own level, never its parent's; the root is
 *    not in it), which every recipe's own exceptions need: the resolved record alone cannot tell a
 *    lamp's shade that inherits the row's ceramic from one that names it, nor a cushion's velvet from
 *    the row's metal.
 * `kind` brands the pair, so a lamp's cannot be handed to a chair. Built only by partFinishesOf.
 */
export interface PartFinishes<K extends SymbolKind = SymbolKind> {
  readonly kind: K;
  resolved: Record<PartKey, Finish>;
  own: Record<PartKey, Finish>;
}

/** A row's finishes for a picture of `kind` in one shade (`variantId`, else the row's own) and draw
 *  style — every part and slot the registry lists for it (lib/catalog/part-registry.ts), and the tier
 *  keys (a chandelier's tier, its stones) stored on the row or in that shade: the list finishesFor
 *  resolves (lib/catalog/finish.ts partKeysOf), the root left out of `own`. `resolved` may be handed
 *  in already resolved (`ctx.finishes`, lib/scene/tables.ts) so it is not resolved twice; a row with
 *  no appearance says nothing of its own. */
export function partFinishesOf<K extends SymbolKind>(appearance: MapAppearance | undefined, kind: K, variantId?: string, resolved?: Record<PartKey, Finish>, style?: string): PartFinishes<K> {
  const own: Record<PartKey, Finish> = {};
  for (const key of partKeysOf(appearance, kind, variantId, style)) {
    if (key === ROOT) continue;
    const f = ownFinish(appearance, kind, key, variantId);
    if (Object.keys(f).length) own[key] = f;
  }
  return { kind, resolved: resolved ?? finishesFor(appearance, kind, variantId, style), own };
}

/** An item's finishes as its context carries them: `ctx.finishes`, and the own levels read off the
 *  same row in the same shade (a context with no row says nothing of its own). */
export const ctxFinishes = <K extends SymbolKind>(ctx: ItemContext, kind: K): PartFinishes<K> =>
  partFinishesOf(ctx.product?.appearance, kind, ctx.resolved?.variant?.id ?? ctx.product?.id, ctx.finishes ?? {}, ctx.drawStyle);

/** `f` as a picture of `kind`'s finishes — undefined when it is another kind's, or absent (the recipe
 *  then reads its own): the dispatch hands the finishes it read once on to the recipe it calls. */
export const finishesAs = <K extends SymbolKind>(f: PartFinishes | undefined, kind: K): PartFinishes<K> | undefined => (f?.kind === kind ? (f as PartFinishes<K>) : undefined);

/** What part `key` — and its parents BELOW the root — say themselves: the own levels walked up the
 *  tree with the root left out, by the model's one walk (lib/catalog/finish.ts resolveIn). Read where
 *  a recipe's own rule stands in for the root's: the row's material is a lamp's shade OR its base,
 *  never both; a chandelier's root is its frame, never its globes. */
export function saidBelowRoot(finishes: PartFinishes, key: PartKey, style?: string): Finish {
  const own: Record<PartKey, Finish> = { ...finishes.own };
  delete own[ROOT];
  return resolveIn(own, finishes.kind, key, style);
}

/** Whether the row asks something of part `key` of a picture of `kind` (plan 2026-12-16 part shapes 7,
 *  G1 a): a finish of its OWN that says a field the part takes — on the row or in ANY shade, so every
 *  shade builds the part alike — a form, or a size (each as its cleaner keeps it). A recipe that builds the part inside its parent's one
 *  lathe (a traced lamp's stem) splits it out only then, or in the editor's own view (`ctx.seams`). */
export function wants(ctx: ItemContext, kind: SymbolKind, key: PartKey): boolean {
  const a = ctx.product?.appearance;
  if (!a) return false;
  // Only a field the part takes asks anything of it (lib/catalog/part-fields.ts): an `open` stored on a
  // stem builds nothing, so it splits nothing.
  const fields = finishFieldsOf(kind, ctx.drawStyle, key);
  const says = (raw: unknown) => {
    const f = cleanFinish(raw);
    return !!f && fields.some((field) => f[field] !== undefined);
  };
  if (says(a.finishes?.[key]) || Object.values(a.shadeFinishes ?? {}).some((shade) => says(shade?.[key]))) return true;
  return wantsShape(ctx, kind, key);
}

/** Whether the row gives part `key` a shape or a size of its own (`wants` without the finishes). A traced
 *  lamp splits its stem out for a shape on its BASE too: in the editor's view the base is the foot alone,
 *  so a base reshaped in the room must be the foot alone as well. */
export function wantsShape(ctx: ItemContext, kind: SymbolKind, key: PartKey): boolean {
  const a = ctx.product?.appearance;
  if (!a) return false;
  if (a.forms && storedForms(kind, a).forms?.[key]) return true;
  return !!(a.sizes && cleanSizes(kind, a.sizes, ctx.drawStyle)?.[key]);
}

/** Whether a finish says anything a surface is drawn in — its colour, material, shine or pattern. */
export const saysSurface = (f: Finish | undefined): boolean => !!f && (f.colour !== undefined || f.material !== undefined || f.shine !== undefined || f.pattern !== undefined);

export { dressedIn };

/**
 * A part whose recipe builds it in ONE surface of its own (a crystal bead, white wax, a guard's
 * glass, a ring of the frame) in what its finish (`f` — what the part says itself) says: nothing →
 * `ref` itself, the same object; a material → that material in the finish's colour (else the
 * material's own tone); a colour alone → `ref` in that colour, as it was otherwise (cut crystal stays
 * cut crystal, wax stays matte, a hurricane as see-through as it was); its pattern and shine on top.
 */
export function surfaceIn(ref: MaterialRef, f: Finish): MaterialRef {
  if (!saysSurface(f)) return ref;
  const base = f.material ? materialRefOf(f.material, f.colour) : f.colour ? { ...ref, colour: f.colour } : ref;
  return dressedIn(base, f);
}

/** A small shade over a candle — a candlestick's shades, a chandelier's arm shades (a cone) — in what
 *  it says itself (`f`): a material builds it in that stuff, seen from both sides; with none it is a
 *  lit cloth in its colour, else cream (a pattern waits for a lit texture, as a drum's does). */
export function candleShadeIn(f: Finish): MaterialRef {
  return f.material ? dressedIn({ ...materialRefOf(f.material, f.colour), twoSided: true }, f) : { colour: f.colour ?? "#efe7d6", kind: "lit", twoSided: true };
}

/** The ADR-5 fallback: the item's PARTS, each stood up at its own z and height in its own surface
 *  (lib/element — a row with no heights of its own is its footprint extruded to the row's height,
 *  exactly as before), the row's photo on the body when it has one. What an unknown category, a
 *  `symbol === false` row and "other" get. A footprint the row's element does not describe (a
 *  carpet laid to an outline) is extruded as it always was. */
export function fallbackBody(ctx: ItemContext): ItemBuild {
  const material: MaterialRef = ctx.material ? materialRefOf(ctx.material, ctx.tone) : { colour: ctx.tone, kind: "matte" };
  if (ctx.product?.imageUrl) material.image = { url: ctx.product.imageUrl, fit: "stretch" };
  const element = elementBody(ctx.product, ctx.footprint, material, ctx.resolved?.variant?.id);
  if (element) return element;
  // A shape drawn as lines only stands as a thin wall along its lines: the band of a hollow shape
  // whose closing side is open (buildHollow), so the side never drawn is never built.
  const parts: Part[] = footprintOutlines(ctx.footprint)
    .flatMap((o) => (o.open ? buildHollow(o, { bandMm: LINE_WALL_MM, openSides: [o.outline.length - 1] }) : [o]))
    .map((outline) => ({ shape: "extrude", outline, h: Math.max(10, ctx.heightMm), at: vec3(0, 0, 0) }));
  return { parts, material, instanced: [], emitters: [] };
}
