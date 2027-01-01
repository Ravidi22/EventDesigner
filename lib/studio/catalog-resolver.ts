// Resolve a placement's variantId back to its catalog product/variant, and derive the
// footprint used by the geometry check. Placements reference variants (F-4.2); a product
// with no variants places an implicit default keyed by the product id.
// The index includes ARCHIVED products/variants on purpose (F-4.5) — a design document
// must always resolve, even when the item is hidden from the catalog.
import type { Product, Variant } from "@/lib/catalog/types";
import type { ChairRows, DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { loadProducts, catalogVersion } from "@/lib/catalog/storage";
import { CATEGORY_BY_ID, anchorOf, type Sizing } from "@/lib/catalog/categories";
import type { Anchor } from "@/lib/catalog/categories";
import { variantPrice } from "@/lib/catalog/format";
import { shadeLabel } from "@/lib/catalog/napkin";
import { withUsualSize } from "@/lib/catalog/product-rules";
import { shadeVariant } from "@/lib/catalog/shades";
import { tableAreaMm2 } from "./geometry";
import { catalogBox, footprintBounds, resolveFootprint, sizedFootprint } from "./footprint";
import { rugJoins, type JoinMember, type RugJoin } from "./rug-join";
import { borderOf, type Border } from "@/lib/catalog/border";
import { clothPlanLook, clothViewOf } from "@/lib/catalog/cloth";
import { deckTypeOf, type DeckLookup } from "@/lib/design-document/stage";
import type { BenchLookup } from "@/lib/design-document/bench";
import type { SeatLookups } from "@/lib/design-document/seat-count";
import { SOFA_CATEGORY, sofaSeatsOf, type SofaLookup } from "@/lib/catalog/sofa";
import { isRailed } from "./rail";
import { FLOOR_COVER } from "./collide";
import { isAreaMix } from "@/lib/catalog/area-mix";
import { flowerAreaOf, type FlowerAreaView } from "./flower-area";
import { AISLE_CATEGORY, AISLE_PIECE_FIELD, aisleLayout, aisleRowBox, aisleSpecOf, canBeAislePiece, mergedAisle, type AisleLayout, type AislePlacement, type AisleSpec } from "@/lib/catalog/aisle";

export interface Resolved {
  product: Product;
  variant?: Variant;
  label: string;
  category: string;
  price?: number;
  footprintMm2: number; // 0 for items that don't consume table area (e.g. tablecloths)
  /** How this item behaves on the plan — lifted off its category so the canvas can ask one
   *  question of one object instead of walking product → category itself at every node. */
  anchor: Anchor;
  sizing: Sizing;
  /** The shade's actual colour, when the designer gave it one (F-4.2). */
  swatch?: string;
  /** WHAT KIND OF SOLID THING this is, for the studio's no-overlap rule (lib/studio/collide.ts) —
   *  or undefined for anything that rule must not touch. Lifted off the category for the same
   *  reason `anchor` and `sizing` are: the canvas asks one question of one object. */
  solid?: string;
}

/** The key every TABLE on the plan is solid under (canvas-stage boxes each DesignTable with it). */
export const TABLE_SOLID = "table";

/** The categories whose key has to match another name for the same thing: the two that match a
 *  venue FeatureKind, so that the house staging and a hired deck are the same kind of thing as far
 *  as the floor is concerned, and a table row, which matches the key the plan's tables are boxed
 *  under — a table carried off the rail as "tables" was pushed off no table it was let go on. Every
 *  other category is its own key, under its own name. */
const SOLID_BY_CATEGORY: Record<string, string> = { stages: "stage", "stage-decks": "stage", bars: "bar", tables: TABLE_SOLID };

/**
 * What KIND of solid thing this is on the floor — the key lib/studio/collide.ts's one list of pairs
 * that may overlap (MAY_OVERLAP) is read by — or undefined for what does not stand on the floor.
 *
 * Three exemptions: a RUG is laid under things (sizing "stretch" — see holdKind), anything anchored
 * to a table or hanging from the ceiling is not standing on the floor at all, and a drape belongs to
 * a wall. Everything else that stands on the floor is a solid of its category's kind, and holds
 * against every other solid but the pairs collide.ts lists — a חופה on a stage, an aisle between its
 * chairs. This answer is also the "stacked on purpose" kind of the clearance halos (proximity.ts),
 * which is why a rug is not given a kind here.
 */
export function solidKind(product: Product): string | undefined {
  const cat = CATEGORY_BY_ID[product.category];
  if (product.layer !== "floor") return undefined;
  // A flower area (EVE-211) is ground: tables and chairs stand in a garden.
  if (isAreaMix(product)) return undefined;
  if (anchorOf(product) !== "free" || cat?.sizing === "stretch") return undefined;
  return SOLID_BY_CATEGORY[product.category] ?? product.category;
}

/** The kind the drag's HOLD reads (collide.ts): solidKind, and a rug or a dance floor — a floor row
 *  stretched over the floor — as FLOOR_COVER, which overlaps everything but a wall. */
export function holdKind(product: Product): string | undefined {
  // A composite lands as its parts, pasted about the point — its box is no thing on the floor.
  if (product.composition) return undefined;
  const solid = solidKind(product);
  if (solid) return solid;
  const cat = CATEGORY_BY_ID[product.category];
  return product.layer === "floor" && (cat?.sizing === "stretch" || isAreaMix(product)) && anchorOf(product) === "free" ? FLOOR_COVER : undefined;
}

/** The hold's kind for a catalog row by its category and layer alone — a venue's copy of a row
 *  (lib/venues/item.ts), which is no Product of this catalog. */
export function holdKindOf(category: string, layer: string): string | undefined {
  const cat = CATEGORY_BY_ID[category];
  if (layer !== "floor" || !cat || cat.anchor === "wall" || cat.anchor === "table") return undefined;
  if (cat.sizing === "stretch") return FLOOR_COVER;
  return SOLID_BY_CATEGORY[category] ?? category;
}

/** A placement as a drawn FLOWER AREA (EVE-211, ./flower-area.ts), or null for anything else: in its
 *  shade's colour, else its row's. The plan, the maps and the room all ask here. */
export function flowerAreaIn(p: Placement): FlowerAreaView | null {
  if (!p.flowerArea || p.tableId || p.perch) return null;
  const r = resolve(p.variantId);
  return flowerAreaOf(p, r?.product, r?.swatch ?? r?.product.appearance?.style?.fill);
}

/** How a loose floor thing lies in the floor's stack (lib/design-document/stacking.ts): under what stands,
 *  as a rug and a garden do, or among it. */
export const lies = (p: Placement): "carpet" | "item" => (resolve(p.variantId)?.sizing === "stretch" || flowerAreaIn(p) ? "carpet" : "item");

/** A stage's decks, as the fill sees them, out of the primed catalog (lib/design-document/stage.ts). */
export const deckOf: DeckLookup = (variantId) => {
  const r = resolve(variantId);
  return r ? deckTypeOf(variantId, r.product) : undefined;
};

/** Which placements are STANDALONE banquettes (lib/design-document/bench.ts): a `stage-benches` row
 *  standing free — not a stage, not perched on one, not on a table — and the box it is drawn at, the
 *  size it was stretched to or the catalog's. The one definition every surface reads (the canvas,
 *  the printed map, the seating readout, the packing list), so none can disagree about what is one. */
export const benchOf: BenchLookup = (p) => {
  if (p.stage || p.perch || p.tableId) return null;
  const r = resolve(p.variantId);
  if (!r || r.product.category !== "stage-benches") return null;
  // …and the shape it is drawn as, so a crescent or a ח banquette is laid along its band
  // (benchLayoutFor) rather than across its box.
  return { ...(p.sizeMm ?? catalogBox(r.product)), footprint: sizedFootprint(r.product, p.sizeMm) };
};

/** Which placements are SOFAS standing on the plan (lib/catalog/sofa.ts), and how many sit on each: a
 *  `sofas` row not on a table, a stage or a banquette — its row's seat count, else the cushions it is
 *  drawn with at its size on the plan. The one definition the seating readout and the bar read. */
export const sofaOf: SofaLookup = (p) => {
  if (p.stage || p.perch || p.tableId) return null;
  const r = resolve(p.variantId);
  if (!r || r.product.category !== SOFA_CATEGORY) return null;
  return sofaSeatsOf(r.product, p.sizeMm ?? catalogBox(r.product));
};

/** The catalog as the seat count asks it (lib/design-document/seat-count.ts) — every surface that
 *  says how many sit in a drawing passes this, so the studio, the sheets and the quote agree. */
export const seatLookups: SeatLookups = { deckOf, benchOf, sofaOf };

/** Which placements are BLOCKS OF CHAIRS IN ROWS (Placement.rows, lib/design-document/chair-rows.ts):
 *  a `chairs` row standing on the floor — not on a table, a stage or a banquette — with rows set. And
 *  the chair it is made of and that chair's own box, which every chair in it is laid at. The one
 *  definition the footprint, the canvas, the printed map and the bar all read. */
export function chairBlockOf(p: Placement): { spec: ChairRows; product: Product; chair: { widthMm: number; depthMm: number } } | null {
  if (!p.rows || p.stage || p.perch || p.tableId || isRailed(p)) return null;
  const r = resolve(p.variantId);
  if (!r || r.product.category !== "chairs") return null;
  return { spec: p.rows, product: r.product, chair: catalogBox(r.product) };
}

/** AN AISLE as every surface reads it (lib/catalog/aisle.ts): its row, the spec in force (the row's
 *  under the placement's own), the PIECE that lines it — resolved, or absent when none is chosen or the
 *  one named is gone — the box it is laid in, and the layout. `pieces` are the lining as PLACEMENTS of
 *  the piece's own row in the aisle's frame: what the plan draws and the room builds each spot with. */
export interface AisleView {
  product: Product;
  spec: AisleSpec;
  pieceId?: string;
  piece?: Resolved;
  box: { widthMm: number; depthMm: number };
  layout: AisleLayout;
  pieces: Placement[];
}

/** An `aisles` row as an aisle: at `size` (a placement's stretch) or its own, with `own` (a
 *  placement's answers) over the row's. Null for any other row. */
export function aisleViewOf(product: Product | undefined, size?: { widthMm: number; depthMm: number }, own?: AislePlacement, idPrefix = "aisle"): AisleView | null {
  if (!product || product.category !== AISLE_CATEGORY) return null;
  const spec = mergedAisle(aisleSpecOf(product), own);
  const named = own?.piece ?? product.categoryFields[AISLE_PIECE_FIELD];
  const found = typeof named === "string" && named ? resolve(named) : undefined;
  const piece = found && canBeAislePiece(found.product) ? found : undefined;
  const box = size ?? aisleRowBox(product);
  const layout = aisleLayout(box, piece ? catalogBox(piece.product) : null, spec);
  const pieceId = piece ? (named as string) : undefined;
  const pieces: Placement[] = pieceId
    ? layout.spots.map((s, i) => ({ id: `${idPrefix}~${i}`, variantId: pieceId, layer: "floor" as const, quantity: 1, position: { x: s.x, y: s.y }, rotation: s.rotation, scale: 1 }))
    : [];
  return { product, spec, pieceId, piece, box, layout, pieces };
}

// One view per placement object while the catalog stands still — a pan redraws no aisle.
const aisleViews = new WeakMap<Placement, { version: number; view: AisleView | null }>();

/** Which placements are AISLES (an `aisles` row standing on the floor), and each one's view. The one
 *  definition the canvas, the print, the room, the bar and the counts all read. */
export function aisleOf(p: Placement): AisleView | null {
  if (p.stage || p.perch || p.tableId || p.rows || isRailed(p)) return null;
  // A draft resolving over the catalog (withResolved) is never cached: it was never saved.
  const hit = overlay ? undefined : aisleViews.get(p);
  if (hit && hit.version === catalogVersion) return hit.view;
  const product = resolve(p.variantId)?.product;
  const view = product?.category === AISLE_CATEGORY ? aisleViewOf(product, p.sizeMm, p.aisle, p.id) : null;
  if (!overlay) aisleViews.set(p, { version: catalogVersion, view });
  return view;
}

/** What an aisle BRINGS beside itself, for the counts (MeasureContext.aisleOf): N of its piece — and,
 *  when that piece stands in a vessel, N of the vessel. */
export function aisleBrings(p: Placement, vesselOf?: (piece: Placement) => string | undefined): { variantId: string; count: number }[] | undefined {
  const view = aisleOf(p);
  if (!view?.pieceId || view.pieces.length === 0) return undefined;
  const out = [{ variantId: view.pieceId, count: view.pieces.length }];
  const vessel = vesselOf?.(view.pieces[0]);
  if (vessel) out.push({ variantId: vessel, count: view.pieces.length });
  return out;
}

// The open event's shades (EventSummary.shades), primed by the studio when its event resolves —
// the same synchronous-cache shape as the catalog above, and for the same reason: a drop decides
// its variant mid-gesture and cannot wait on a read. Client-only in practice: nothing on the server
// primes it, so there it is always empty and changes nothing.
let eventShades: readonly string[] = [];

/** The studio's open event changed: its palette is what every default below prefers now. */
export function primeEventShades(shades: readonly string[] | undefined): void {
  eventShades = shades ?? [];
}

/** The shades primed now, so a caller that primes for one call can put them back (catalog-scope.ts). */
export function primedEventShades(): readonly string[] {
  return eventShades;
}

/** The shade an item lands in when nobody picked one: the first of the open event's shades it
 *  stocks (lib/catalog/shades.ts), else its first variant, as it always was. */
export function defaultVariantId(product: Product): string {
  return shadeVariant(product.variants, eventShades)?.id ?? product.variants[0]?.id ?? product.id;
}

/** A product's first variant, whatever the open event's shades — the STRUCTURAL id a stage stores
 *  and is looked up by: a deck it may be built from, the studio's stairs/skirt/banquette rows, a
 *  surface. defaultVariantId is for what the designer DROPS; here a shade-matched pick would make a
 *  deck product that stocks a variant named like an event shade a different id per event, so a
 *  stage's stored `surfaceVariant` matched no option and its chosen decks read as gone. */
export function firstVariantId(product: Product): string {
  return product.variants[0]?.id ?? product.id;
}

function footprint(product: Product): number {
  // Tablecloths cover the table rather than sit on it — they don't consume area (F-5.4).
  if (product.category === "tablecloths") return 0;
  const d = product.dimensions;
  if (d.diameterMm) return Math.PI * (d.diameterMm / 2) ** 2;
  if (d.widthMm && d.depthMm) return d.widthMm * d.depthMm;
  return 0;
}

// Rebuilt lazily whenever the catalog changes (storage bumps catalogVersion on write).
let index = new Map<string, Resolved>();
let builtVersion = -1;

/** A product's entries in the index: its own id (the implicit default), then every variant. */
function entriesOf(row: Product): [string, Resolved][] {
  const product = withUsualSize(row);
  const cat = CATEGORY_BY_ID[product.category];
  const base = {
    product,
    category: product.category,
    footprintMm2: footprint(product),
    anchor: anchorOf(product), // a runner is an item on the table, not its cloth (isRunner)
    sizing: cat?.sizing ?? ("fixed" as Sizing),
    solid: solidKind(product),
  };
  return [
    [product.id, { ...base, label: product.name, price: product.unitPrice }],
    ...product.variants.map((variant): [string, Resolved] => [
      variant.id,
      {
        ...base,
        variant,
        label: shadeLabel(product, variant),
        price: variantPrice(product, variant),
        swatch: variant.swatch,
      },
    ]),
  ];
}

function ensureIndex(): Map<string, Resolved> {
  if (builtVersion === catalogVersion && index.size > 0) return index;
  index = new Map();
  for (const product of loadProducts()) for (const [id, r] of entriesOf(product)) index.set(id, r);
  builtVersion = catalogVersion;
  return index;
}

// Rows resolving OVER the catalog for the span of one synchronous call (withResolved): a draft the
// shape editor is previewing in 3D before it is saved. Never written into the cache — priming it
// would bump catalogVersion and empty every canvas cache keyed on it, for a row nobody has saved.
let overlay: Map<string, Resolved> | null = null;

/** `fn` with `products` resolving as if they were in the catalog, over the real rows (a draft of a
 *  saved row wins over the saved row). Synchronous on purpose: the overlay is lifted before this
 *  returns, so nothing rendered later can see a row that was never saved. */
export function withResolved<T>(products: readonly Product[], fn: () => T): T {
  const prev = overlay;
  const next = new Map(prev ?? []);
  for (const product of products) for (const [id, r] of entriesOf(product)) next.set(id, r);
  overlay = next;
  try {
    return fn();
  } finally {
    overlay = prev;
  }
}

// Set only inside withOnlyResolved: resolve() reads the overlay and NOTHING else.
let exclusive = false;

export function resolve(variantId: string): Resolved | undefined {
  if (exclusive) return overlay?.get(variantId);
  return overlay?.get(variantId) ?? ensureIndex().get(variantId);
}

/** `fn` with `products` as the ONLY rows that resolve — no fallback to the cache — for a SERVER caller
 *  (lib/mcp/catalog-scope.ts): the module is shared by every request in the process, and a row of
 *  another business must never resolve. Synchronous, like withResolved. */
export function withOnlyResolved<T>(products: readonly Product[], fn: () => T): T {
  const was = exclusive;
  exclusive = true;
  try {
    return withResolved(products, fn);
  } finally {
    exclusive = was;
  }
}

/** A placement as a rug JOIN sees it (lib/studio/rug-join.ts, EVE-128) — the ONE rule the plan, the
 *  map and the room share: a stretch rug (DECIDE 5 — not a dance floor; a carpet laid on a stage is
 *  refused by the join itself), its size as drawn (its own, else its row's footprint, else the
 *  canvas's 2×1.4m), and its contour on this plan. Null for anything that may not join. */
export function rugJoinMember(p: Placement): JoinMember | null {
  const r = resolve(p.variantId);
  if (r?.product.category !== "rugs" || r.sizing !== "stretch") return null;
  const border = borderOf(p, r.product);
  if (p.sizeMm) return { size: p.sizeMm, ...(border ? { border } : {}) };
  const b = footprintBounds(resolveFootprint(r.product));
  return { size: { widthMm: b.w || 2000, depthMm: b.h || 1400 }, ...(border ? { border } : {}) };
}

/** A table's cover as the PLAN draws it (ClothDrape), the ONE rule the sketch, the printed map and a
 *  composite's drawing share: the TOP's colour over the table and its drop, and the קונטור as a hem in
 *  the drop when it looks different (lib/catalog/cloth.ts clothPlanLook, EVE-130). `fallback` is the
 *  colour of a cloth with no swatch and no fill. Undefined for no cover. */
export function clothDraw(cover: Placement | undefined, fallback: string): { colour: string; border?: Border } | undefined {
  if (!cover) return undefined;
  const r = resolve(cover.variantId);
  return clothPlanLook(clothViewOf(cover, r?.product, r?.swatch, fallback));
}

// The plan's joins, once per placements array while the catalog stands still.
const planJoins = new WeakMap<readonly Placement[], { version: number; joins: Map<string, RugJoin> }>();

/** Every rug join on this plan, by member id — what the canvas, the placement map and the 3D room all
 *  draw. A draft resolving over the catalog (withResolved) is asked afresh and never kept. */
export function planRugJoins(placements: readonly Placement[]): Map<string, RugJoin> {
  if (overlay) return rugJoins(placements, rugJoinMember, null);
  const hit = planJoins.get(placements);
  if (hit && hit.version === catalogVersion) return hit.joins;
  const joins = rugJoins(placements, rugJoinMember, catalogVersion);
  planJoins.set(placements, { version: catalogVersion, joins });
  return joins;
}

/** The cover a table is wearing — one per table by definition, since a cover IS the table's
 *  surface (CategoryDef.anchor === "table"). */
export function coverOn(doc: DesignDocumentContent, tableId: string): Placement | undefined {
  return doc.placements.find(
    (p) => p.layer === "table" && p.tableId === tableId && resolve(p.variantId)?.anchor === "table",
  );
}

/** Every shade of the product this variant belongs to — what a colour picker offers, and what a
 *  bulk re-colour has to replace on the tables it reaches. */
export function shadesOf(variantId: string): { id: string; name: string; swatch?: string }[] {
  const product = resolve(variantId)?.product;
  if (!product) return [];
  return product.variants.filter((v) => !v.archived).map((v) => ({ id: v.id, name: v.name, swatch: v.swatch }));
}

// Fraction of a table's area consumed by the items placed on it (F-5.4: table-area only —
// no passage checks in phase 1). >1 means overflow.
export function tableUtilization(doc: DesignDocumentContent, table: DesignTable): number {
  const area = tableAreaMm2(table);
  if (area === 0) return 0;
  let used = 0;
  for (const p of doc.placements) {
    if (p.layer !== "table" || p.tableId !== table.id) continue;
    used += (resolve(p.variantId)?.footprintMm2 ?? 0) * p.quantity;
  }
  return used / area;
}
