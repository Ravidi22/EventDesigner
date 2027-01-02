// The design document, the venue and the catalog → the scene. Pure: no React, no three, no DOM —
// `npm run check:scene` (./check.ts) builds the fixture (./fixture.ts) and asserts it. Spec §1.
//
// The order is the order things stand in: the envelope (floors, walls, ceilings — ./envelope.ts),
// the venue's own flights and stages, then the tables with everything on them (./tables.ts), then
// what stands on the floor, then what hangs from the ceiling and along the walls. Heights come
// from ./elevation.ts (a table on a stage stands on the deck, a vase perched on a banquette on
// its top), and every item's body from ./items.ts through the one `itemBody` seam, so a kind drawn
// better tomorrow is drawn better everywhere.
//
// The catalog must be primed before this runs (lib/catalog/storage.ts) — the printed map's rule.
// This module never reads a price: `Resolved.price`, `unitPrice`, the studio's cost and
// `supplierId` are not read anywhere under lib/scene (`check:costs` scans the folder), and the
// check proves the fixture's secret price never reaches the scene.
import { MODEL_CATEGORIES } from "@/lib/catalog/item-model";
import { flowerAreaIn, resolve, aisleOf, chairBlockOf, planRugJoins, withResolved } from "@/lib/studio/catalog-resolver";
import { itemProductOf, itemVariantId } from "@/lib/venues/item";
import { placementFootprint } from "@/components/footprint-shape";
import { catalogBox, type Footprint } from "@/lib/studio/footprint";
import { type SymbolKind, chairStyleOf, curtainStyleOf, symbolOf } from "@/lib/catalog/symbols";
import { DEFAULT_TONE } from "@/components/item-symbol";
import { chairRowsLayout } from "@/lib/design-document/chair-rows";
import { hangHeightOf } from "@/lib/studio/hang";
import { resolveSpan } from "@/lib/studio/anchor";
import { rugShapeOf } from "@/lib/studio/rug-shape";
import type { RugJoin } from "@/lib/studio/rug-join";
import { carpetShape } from "@/lib/studio/cover";
import { pointInPolygon } from "@/lib/venues/faces";
import { footprintPolygons } from "@/lib/studio/proximity";
import type { StructureFeature } from "@/lib/venues/structure";
import { typedHeightAlong } from "@/lib/venues/wall-split";
import { areaHangOf, type FlowerAreaView } from "@/lib/studio/flower-area";
import { areaBudgets, areaNodes } from "./flower-area-nodes";
import type { AreaBudget } from "./flower-area";
import { CURTAIN_FILL, curtainGapHeights, curtainGaps, curtainLines, curtainOf, curtainPieces, curtainRail } from "@/lib/venues/curtain";
import { type RoofAt, isRailed, isRodRow, offsetPath, railLines, railOf, rodPostMm, rodThickMm, rodTopMm, sketchRailContext } from "@/lib/studio/rail";
import type { Placement } from "@/lib/design-document/types";
import type { Point } from "@/lib/studio/hall";
import { type ItemBuild, SceneCollector } from "./collect";
import { VESSEL_CONTACT_MIN_MM, casts } from "./contact";
import { LED_COLOUR, isLedStrip, ledColour, ledLines, ledRail } from "@/lib/venues/led";
import type { RailLine } from "@/lib/studio/rail";
import { SCREEN_FRAME, ledStripBody, screenBody, stripBaseMm } from "./led";
import { envelopeNodes } from "./envelope";
import { RUG_MM, elevationOf, type Elevation } from "./elevation";
import { roomTransform } from "./frame";
import { chairLookOfRow, chairRequest, itemBody, rootDressed, vesselBaseShare, vesselInsideOf, vesselRimShare } from "./items";
import { droopOf } from "./hung-floor";
import { formsRequest, storedForms, storedSizes } from "./part-forms";
import { vesselOf } from "@/lib/catalog/vessel";
import { type ItemContext } from "./item-context";
import { aisleRunnerBody, floorKindBody, rugBody, RUG_BAND_MM } from "./floor-kinds";
import { printBody } from "./rug-print";
import { lightPools } from "./light-plan";
import { danceFloorBody } from "./dance-floor";
import { hexOf } from "./materials";
import { ceilingUndersideMm, curtainBody, hungFlowersBody, tiedBackBody, tiedRodBody } from "./overhead";
import { curtainTieOf, hemMm } from "@/lib/studio/curtain-tie";
import { ceilingDrapeBody, sailBody } from "./overhead";
import { washed } from "./wash";
import { clothView, starStands } from "@/lib/studio/ceiling-cloth";
import { chairSpecOf, itemContextOf, tableNodes, topsOf } from "./tables";
import { sightWalls } from "./sight-walls";
import { stageNodes, venueStageNodes, type StageOpts } from "./stage";
import { type Scene, type SceneInput, WALL_THICK_MM, transform, vec3 } from "./types";
import type { StagePlacement } from "@/lib/design-document/stage";
import { roofHeightAt, sketchPergolas } from "@/lib/venues/roofs";

/** A curtain hangs this far off the wall's face into the room. */
const CURTAIN_OFF_WALL_MM = 60;
/** The venue's flights and ramps, which have no catalog row to colour them. */
const VENUE_CLIMB_TONE = "#faf9fd";

export function buildScene(input: SceneInput): Scene {
  const out = new SceneCollector();
  // What stands on what first: a venue's planter under a sketch stage stands on its deck too.
  const elevation = elevationOf(input.doc, input.structure);
  const { roofedMm } = envelopeNodes(input, out, elevation.floorUnder);
  // What a hanging thing hangs from — and a rod that follows the ceiling (lib/venues/roofs.ts): the roofed zone it is in, else the
  // building, else the venue's pergola, else a hired one in this sketch — never "the tallest ceiling
  // anywhere on the plan", which gave a chandelier on the open terrace a chain to the hall's roof.
  const roofOf = roofHeightAt(input.structure, input.plan.all, sketchPergolas(input.doc.placements, (v) => resolve(v)?.product));
  for (const f of input.structure.features) {
    if (f.kind === "stage") venueStageNodes(f, out, stageOpts(input));
    else if (f.kind === "curtain") venueCurtain(input, out, f, roofOf);
    else venueClimb(input, out, f);
  }
  // The venue's own LED (spec 2026-11-07 §7.3): a strip along its rail, a screen on what is under it.
  for (const f of input.structure.features) {
    if (f.kind === "led") venueLed(input, out, f);
    else if (f.kind === "screen") venueScreen(out, f, elevation);
  }
  const tables = new Map(input.doc.tables.map((t) => [t.id, t]));
  tableNodes(input, out, (tableId) => {
    const t = tables.get(tableId);
    return t ? elevation.floorUnder(topsOf(t)) : 0;
  });
  const areas = areasOf(input);
  for (const p of input.doc.placements) {
    if (p.tableId || p.layer === "table") continue; // on a table: tables.ts drew it
    const area = areas.get(p.id);
    if (area) {
      flowerArea(out, p, area, elevation, roofOf);
      continue;
    }
    // An LED strip rides a rail as a drape does, and is built as light, not cloth (./led.ts).
    if (isLedStrip(resolve(p.variantId)?.product)) {
      ledStrip(input, out, p);
      continue;
    }
    if (isRailed(p) && ceilingCloth(input, out, p, roofOf)) continue; // a sail or a ceiling drape
    if (isRailed(p)) curtain(input, out, p, roofOf);
    else if (p.perch) perched(input, out, p, elevation);
    else if (p.layer === "ceiling") ceilingPlacement(input, out, p, roofOf(p.position));
    else floorPlacement(input, out, p, elevation, roofOf(p.position));
  }
  // The venue's own catalog items (lib/venues/item.ts): each built from the copy it keeps, exactly as
  // a placement of that row would be — the copy resolving over the catalog for this one call only.
  for (const f of input.structure.features) {
    if (f.kind !== "item") continue;
    const product = itemProductOf(f);
    if (!product) continue;
    withResolved([product], () => {
      const p: Placement = { id: f.id, variantId: itemVariantId(product), layer: product.layer, quantity: 1, position: { x: f.x, y: f.y }, rotation: f.rotationDeg ?? 0, scale: 1 };
      if (p.layer === "ceiling") ceilingPlacement(input, out, p, roofOf(p.position));
      else floorPlacement(input, out, p, elevation, roofOf(p.position));
    });
  }
  return { nodes: out.nodes(), bounds: input.plan.bounds, roofedMm, walls: sightWalls(input.structure, input.plan.all), pools: lightPools(input.doc), stats: out.stats() };
}

/** The scene's drawn FLOWER AREAS (EVE-211), each with its share of what they may draw together. */
function areasOf(input: SceneInput): Map<string, { view: FlowerAreaView; budget: AreaBudget }> {
  const found = input.doc.placements.flatMap((p) => {
    if (p.layer === "table") return [];
    const view = flowerAreaIn(p);
    return view ? [{ id: p.id, view }] : [];
  });
  const budgets = areaBudgets(found.map((f) => f.view), !!input.phone);
  return new Map(found.map((f, i) => [f.id, { view: f.view, budget: budgets[i] }]));
}

/** One area: a garden on whatever floor is under it, or a layer against the ceiling. */
function flowerArea(out: SceneCollector, p: Placement, { view, budget }: { view: FlowerAreaView; budget: AreaBudget }, elevation: Elevation, roofOf: RoofAt): void {
  const tag = { type: "flowers" as const, id: p.id, label: view.name };
  if (p.layer === "ceiling") {
    const { zMm, roofMm } = areaHangOf(p, resolve(p.variantId)?.product, view.heightMm, roofOf);
    out.add(areaNodes(view, tag, roomTransform(p, zMm), budget, { roofAt: roofOf, roofMm }));
    return;
  }
  const z = elevation.floorUnder(footprintPolygons(view.footprint, p.position, p.rotation ?? 0, !!p.mirrored, p.scale || 1), p.id);
  out.add(areaNodes(view, tag, roomTransform(p, z), budget));
}

/** What every stage is built with: the room's walls (which edges hug one), who is looking, the
 *  studio's default chair for its banquettes — in its look, as the chairs round the tables wear it —
 *  and the railing rule. */
function stageOpts(input: SceneInput): StageOpts {
  const { style, widthMm, depthMm, heightMm, tone, look, forms, sizes } = chairSpecOf({});
  return { structure: input.structure, author: input.author, chair: { style, widthMm, depthMm, heightMm, tone, ...(look ? { look } : {}), ...(forms ? { forms } : {}), ...(sizes ? { sizes } : {}) }, railingAboveMm: input.railingAboveMm ?? null };
}

/** What a member of `join` lays (ItemContext.joined): the first member, the union's outline in its own
 *  frame — turned back and moved by its own place — the join's contour, and its narrowest arm. */
export function joinedFor(join: RugJoin, p: Placement): NonNullable<ItemContext["joined"]> {
  if (join.members[0] !== p.id) return { lead: false };
  const t = (-(p.rotation || 0) * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  // Into the lead's own frame — back across its mirror too, which its transform puts on again (EVE-184).
  const m = p.mirrored ? -1 : 1;
  const outline = join.outline.map((q) => {
    const dx = q.x - p.position.x;
    const dy = q.y - p.position.y;
    return { x: m * (dx * c - dy * s), y: dx * s + dy * c };
  });
  return { lead: true, outline, narrowMm: join.narrowMm, ...(join.border ? { border: join.border } : {}) };
}

/** A placement's catalog row, picture kind and item context — the one way every kind is asked. */

function contextOf(input: SceneInput, p: Placement, footprint?: Footprint) {
  const resolved = resolve(p.variantId);
  const product = resolved?.product;
  const fp: Footprint =
    footprint ??
    (resolved?.sizing === "stretch" && product ? { kind: "rect", ...(p.sizeMm ?? catalogBox(product)) } : placementFootprint(p));
  const kind = symbolOf(product, fp);
  const ctx = itemContextOf(p, product, resolved, fp, input.author);
  if (input.seams) ctx.seams = true;
  return { resolved, product, footprint: fp, kind, ctx };
}

function tagOf(kind: string | null, p: Placement, label: string | undefined) {
  return { type: kind === "flowers" ? ("flowers" as const) : ("item" as const), id: p.id, label };
}

function floorPlacement(input: SceneInput, out: SceneCollector, p: Placement, elevation: Elevation, roofedMm: number | null = null): void {
  if (p.stage) {
    // A stage stands on the venue floor: its own outline is not a platform under itself.
    stageNodes(p as StagePlacement, out, stageOpts(input));
    return;
  }
  /** The floor under this placement drawn at `fp`: what most of it stands on. */
  const floorOf = (fp: Footprint) => elevation.floorUnder(footprintPolygons(fp, p.position, p.rotation ?? 0, !!p.mirrored, p.scale || 1), p.id);
  const block = p.rows ? chairBlockOf(p) : null;
  if (block) {
    const z = floorOf(placementFootprint(p));
    const layout = chairRowsLayout(block.spec, block.chair);
    const r = resolve(p.variantId);
    const tone = hexOf(r?.swatch) ?? hexOf(block.product.appearance?.style?.fill) ?? DEFAULT_TONE.chair;
    const style = chairStyleOf(block.product) ?? "dining";
    const h = block.product.dimensions.heightMm || 900;
    const at = roomTransform(p, z);
    // ONE chair — its look resolved and its parts built once for the whole block; only where each
    // stands differs. Every chair faces the block's front (+y, row 1): a chair body's front is +y already.
    // Shaped, sized and cut as the row placed alone is (./part-forms.ts formsRequest, G10).
    const chair = formsRequest(chairRequest(style, block.chair.widthMm, block.chair.depthMm, h, chairLookOfRow(block.product, r?.variant?.id, tone), transform(vec3(0, 0, 0), 0), { type: "chair", id: p.id }), "chair", { forms: storedForms("chair", block.product.appearance).forms, sizes: storedSizes("chair", block.product.appearance, style) });
    for (const c of layout.chairs) {
      out.instance({ ...chair, at: transform(vec3(c.x, c.y, 0), 0) }, at);
      out.contact(block.chair.widthMm, block.chair.depthMm, at, { x: c.x, y: c.y });
    }
    return;
  }
  // AN AISLE (lib/catalog/aisle.ts) is its runner and the piece that lines it at every spot — each one
  // built as its own row is, standing where the plan draws it and on whatever floor is under it there.
  const aisle = aisleOf(p);
  if (aisle) {
    const run = aisle.layout.runner;
    if (run) out.item(`${p.id}~runner`, { type: "item", id: p.id, label: aisle.product.name }, aisleRunnerBody(run), roomTransform(p, floorOf(placementFootprint(p))));
    const turn = ((p.rotation ?? 0) * Math.PI) / 180;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    for (const piece of aisle.pieces) {
      const { x, y } = piece.position;
      floorPlacement(input, out, { ...piece, position: { x: p.position.x + x * cos - y * sin, y: p.position.y + x * sin + y * cos }, rotation: (p.rotation ?? 0) + piece.rotation }, elevation, roofedMm);
    }
    return;
  }
  const { product, kind, ctx, footprint } = contextOf(input, p);
  if (product?.category === "rugs" || product?.category === "dance-floors") {
    // Where the elevation laid it (./elevation.ts rugBase): on what the plan paints it over — under a
    // stage painted over it, on the floor beneath (EVE-124). A rug the document does not hold (a
    // venue's own catalog rug) lies on whatever is under its centre.
    const carpet = carpetShape(p);
    const z = elevation.rugBase(p.id) ?? elevation.floorZ(p.position);
    // A dance floor lies the same way, as its gloss panels (./dance-floor.ts).
    // One of a JOIN's rugs (EVE-128, lib/studio/rug-join.ts): its plain slab; the first member also
    // lays the join's weave or contour along the union, in its own frame.
    const join = product.category === "rugs" ? planRugJoins(input.doc.placements).get(p.id) : undefined;
    const laid = { ...ctx, rug: rugShapeOf(p), ...(carpet ? { carpet } : {}), ...(join ? { joined: joinedFor(join, p) } : {}) };
    out.item(p.id, { type: "item", id: p.id, label: product.name }, rootDressed(kind, laid, product.category === "dance-floors" ? danceFloorBody(laid) : rugBody(laid)), roomTransform(p, Math.max(0, z)));
    // Its PRINT (EVE-129, ./rug-print.ts): a film on its top, cut to its shape — above its border
    // bands, as the plan draws the picture over the contour.
    const film = product.category === "rugs" ? printBody(p, { widthMm: ctx.widthMm, depthMm: ctx.depthMm }, roomTransform(p, Math.max(0, z)), RUG_MM + RUG_BAND_MM) : null;
    // A printed film casts nothing: a decal 1.5 mm over the rug, its own shadow would lie under it, and
    // casting would cost a depth program of its own (three cuts a cut-out picture in the shadow map
    // too) — the shader compiles are what make the room slow.
    if (film) out.body(`${p.id}~print`, { type: "item", id: p.id, label: product.name }, film.material, film.parts, [film.at], { castShadow: false });
    return;
  }
  const z = floorOf(footprint);
  // A chuppah hung with no posts rides on cables to the ceiling over it (lib/venues/roofs.ts).
  if (kind === "chuppah" && roofedMm && roofedMm > z + ctx.heightMm) ctx.chainMm = roofedMm - z - ctx.heightMm;
  // An arrangement standing on the floor IN A VESSEL (lib/catalog/vessel.ts) — an urn, or a PLINTH it
  // is set on: the vessel first, the flowers raised to where it holds them, as on a table (./tables.ts
  // dressingOf). Before 2026-11-13 the floor path built the flowers alone, on the floor.
  let lift = 0;
  let stands = { kind, ctx, footprint };
  if (kind === "flowers" || kind === "centerpiece") {
    const vaseId = vesselOf(p, (id) => resolve(id)?.product);
    const vase = vaseId ? contextOf(input, { id: `${p.id}:vase`, variantId: vaseId, layer: "floor", quantity: 1, position: p.position, rotation: p.rotation, scale: 1 }) : null;
    if (vase?.product) {
      stands = { kind: vase.kind, ctx: vase.ctx, footprint: vase.footprint };
      out.item(`${p.id}:vase`, { type: "item", id: p.id, label: vase.product.name }, itemBody(vase.kind, vase.ctx), roomTransform(p, z));
      lift = vesselRimShare(vase.product, vase.ctx.resolved?.variant?.id) * (vase.product.dimensions.heightMm || 0);
      // …and a structured arrangement's stems go into its mouth (seen through glass).
      const inside = vesselInsideOf(vase.ctx);
      if (inside) ctx.vessel = inside;
      // …and what falls off it (a runner's fall) hangs that far, to the floor.
      if (lift > 0) ctx.standMm = lift;
    }
  }
  // Its contact shadow on what it stands on (./contact.ts) — once, under the vessel when it has one.
  // A saved table setting is a square of cloth lying flat: its plates lay their own.
  if (casts(kind) && product?.category !== "place-settings") contactOf(out, stands.kind, stands.ctx, stands.footprint, roomTransform(p, z));
  out.item(p.id, tagOf(kind, p, product?.name), itemBody(kind, ctx), roomTransform(p, z + lift));
}

/** A thing's contact on what it stands on: its footprint's, a vessel's under its FOOT alone — and a clear one
 *  none: light passes it, and the dark patch showed through its own bottom. */
function contactOf(out: SceneCollector, kind: SymbolKind | null, ctx: ItemContext, footprint: Footprint, at: ReturnType<typeof transform>): void {
  if (kind === "vase" && vesselInsideOf(ctx)?.glass) return;
  if (kind === "vase") out.contactUnder(footprint, at, vesselBaseShare(ctx.product, ctx.widthMm, ctx.depthMm, ctx.heightMm), VESSEL_CONTACT_MIN_MM);
  // A tree stands on its trunk, its crown in the air: under the whole of it the floor looked burnt. A
  // clipped or a potted one stands on its planter, a cypress on its own leaves.
  else if (kind === "tree") out.contactUnder(footprint, at, TREE_FOOT[ctx.drawStyle ?? ""] ?? 0.3);
  else out.contactUnder(footprint, at);
}
const TREE_FOOT: Record<string, number> = { topiary: 0.6, potted: 0.56, cypress: 0.8 };

/** A design item standing on a banquette: where the plan spreads it along the strip, on its top. */
function perched(input: SceneInput, out: SceneCollector, p: Placement, elevation: Elevation): void {
  const perch = elevation.perchOf(p);
  if (!perch) return; // its banquette is gone: the plan draws nothing either
  const { product, kind, ctx, footprint } = contextOf(input, p);
  const at = transform(vec3(perch.at.x, perch.at.y, perch.zMm), p.rotation ?? 0, p.mirrored, p.scale);
  if (casts(kind)) contactOf(out, kind, ctx, footprint, at);
  out.item(p.id, tagOf(kind, p, product?.name), itemBody(kind, ctx), at);
}

function ceilingPlacement(input: SceneInput, out: SceneCollector, p: Placement, roofedMm: number | null): void {
  const { product, kind, ctx } = contextOf(input, p);
  // Its underside: the plan's hang height, else a guest's clearance under the ceiling. Spec §3.5.
  const z = hangHeightOf(p, product) ?? ceilingUndersideMm(roofedMm, ctx.heightMm);
  // The chain reaches from the item's top to the ceiling; open sky hangs from nothing.
  const top = z + ctx.heightMm;
  if (roofedMm && roofedMm > top) ctx.chainMm = roofedMm - top;
  // A centrepiece designed of parts is that design (itemBody), not a cloud of flowers.
  const flowers = (kind === "flowers" || kind === "centerpiece") && !(product && MODEL_CATEGORIES.has(product.category) && product.appearance?.model);
  let build = flowers ? hungFlowersBody(ctx) : itemBody(kind, ctx);
  // A drooped arm never hangs below the hang height (./hung-floor.ts): the item hangs that much higher,
  // and its chain is that much shorter.
  const lift = flowers ? 0 : droopOf(build);
  if (lift > 0 && ctx.chainMm !== undefined) {
    ctx.chainMm = Math.max(0, ctx.chainMm - lift);
    build = itemBody(kind, ctx);
  }
  out.item(p.id, tagOf(kind, p, product?.name), build, roomTransform(p, z + lift));
}

/** A curtain on its RAIL (lib/studio/rail.ts — the canvas's own reading), as a pleated ribbon in the
 *  row's style and drop. On a WALL: along the wall a hand off its room face (round the bow of a curved
 *  one), from the room's ceiling — or the wall's own typed height when lower (Wall.heightMm) — or the
 *  row's height under open sky. On a SIDE: a hand off the thing's face on the side it hangs, from the
 *  thing's height. On a ROD: under the rod at its height, the rod on its posts. */
/** A SAIL or a CEILING DRAPE (lib/studio/ceiling-cloth.ts — the canvas's own reading of its rail): a
 *  sagging sheet on its ties and its own poles, or a swag per run, in the row's shade. False when the
 *  placement is not one (a curtain, an LED strip), for the caller to go on. */
function ceilingCloth(input: SceneInput, out: SceneCollector, p: Placement, roofAt: RoofAt): boolean {
  const rail = railOf(p);
  const resolved = resolve(p.variantId);
  const view = rail ? clothView(resolved?.product.category, rail, sketchRailContext(input.doc, input.structure, input.structure, (v) => resolve(v)?.product)) : null;
  if (!view) return false;
  const product = resolved?.product;
  const colour = hexOf(resolved?.swatch) ?? hexOf(product?.appearance?.style?.fill) ?? (view.kind === "sail" ? "#f4f1ea" : "#f3ede2");
  const tag = { type: "item" as const, id: p.id, label: product?.name };
  const lit = (b: ItemBuild) => (input.settings.upLights ? washed(b) : b);
  if (view.kind === "sail") {
    if (view.sheet) out.item(p.id, tag, lit(sailBody(view.sheet, colour)), transform(vec3(0, 0, 0), 0));
  } else if (view.runs.length) {
    // A star's rosette sits where its arms meet, at the centre's height; outdoors its open-sky ends
    // stand on posts and its unroofed centre on a pole (starStands).
    const rosette = view.rosette ? { ...view.rosette, zMm: view.runs[0].heightMm } : undefined;
    const stands = rail?.type === "star" ? starStands(rail, input.structure, roofAt, input.plan.all) : undefined;
    out.item(p.id, tag, lit(ceilingDrapeBody(view.runs, colour, rosette, stands, view.tent?.gores, view.tails)), transform(vec3(0, 0, 0), 0));
  }
  return true;
}

function curtain(input: SceneInput, out: SceneCollector, p: Placement, roofAt: RoofAt): void {
  const lit = (b: ItemBuild, path: Point[]) => (input.settings.upLights ? washed(b, path) : b);
  const rail = railOf(p);
  const line = rail ? railLines(rail, sketchRailContext(input.doc, input.structure, input.structure, (v) => resolve(v)?.product, input.plan.all))[0] : undefined;
  if (!rail || !line) return;
  const resolved = resolve(p.variantId);
  const product = resolved?.product;
  const colour = hexOf(resolved?.swatch) ?? hexOf(product?.appearance?.style?.fill) ?? "#f3ede2";
  // A rod's own thickness (and its posts'), and a BARE ROD — the built-in מוט וילון with no cloth on
  // it yet (lib/studio/rail.ts isRodRow): the rod and its posts alone, in its row's shade.
  const bare = isRodRow(product);
  const opts = {
    style: curtainStyleOf(product),
    dropMm: p.dropMm,
    posts: line.posts,
    ...(rail.type === "rod" ? { rodMm: rodThickMm(rail), postMm: rodPostMm(rail), brackets: line.brackets, hangers: line.hangers, roofAt } : {}),
    ...(bare ? { bare: true, rodColour: hexOf(resolved?.swatch) ?? hexOf(product?.appearance?.style?.fill) } : {}),
  };
  const tag = { type: "item" as const, id: p.id };
  if (line.wall) {
    const track = line.wall.track;
    // The wall at the run's middle — out on the bow of a curved wall — and its normal there.
    const { p: mid, n } = track.at((line.wall.t0 + line.wall.t1) / 2);
    const off = WALL_THICK_MM / 2 + CURTAIN_OFF_WALL_MM;
    // Which side is the room: the side a zone lies on; the wall's centre line when neither does.
    const zoneAt = (q: Point) => input.plan.all.find((z) => z.boundary.length >= 3 && pointInPolygon(q, z.boundary));
    const plus = { x: mid.x + n.x * off, y: mid.y + n.y * off };
    const minus = { x: mid.x - n.x * off, y: mid.y - n.y * off };
    const zonePlus = zoneAt(plus);
    const zoneMinus = zoneAt(minus);
    const sign = zonePlus ? 1 : zoneMinus ? -1 : 0;
    const zone = (zonePlus ?? zoneMinus)?.zone;
    // Along the wall itself, a hand off its room face — round the bow on a curved one.
    const path = track.path(line.wall.t0, line.wall.t1, off * sign);
    const topMm = wallCurtainTop(zone?.ceilingHeightMm, wallTypedHeight(input, line.wall.wallId)) ?? (product?.dimensions.heightMm || 3000);
    const side = sideOf(path, n, sign);
    out.item(p.id, { type: "item", id: p.id, label: product?.name }, lit(curtainBody(path, topMm, colour, tag, { ...opts, side }), path), transform(vec3(0, 0, 0), 0));
    return;
  }
  // A side's cloth stands a hand off the thing's face, on the side it hangs; a rod's under it.
  const path = line.hang ? offsetPath(line.path, CURTAIN_OFF_WALL_MM * line.hang) : line.path;
  // A rod that follows the ceiling reads its height off the roof over it (rodTopMm).
  const lineTop = rail.type === "rod" ? rodTopMm(rail, roofAt) : line.topMm;
  const topMm = lineTop && lineTop > 0 ? lineTop : product?.dimensions.heightMm || 3000;
  // Tied on its rod (lib/studio/curtain-tie.ts — a rod, cloth): gathered at its height.
  const tie = curtainTieOf(p, rail, bare);
  const body = tie ? tiedRodBody(path, topMm, hemMm(topMm, p.dropMm), tie, colour, tag, opts) : curtainBody(path, topMm, colour, tag, { ...opts, side: line.hang ? (line.hang > 0 ? 1 : -1) : undefined });
  out.item(p.id, { type: "item", id: p.id, label: product?.name }, lit(body, path), transform(vec3(0, 0, 0), 0));
}

/** The side of `path` the room is on, a curtain's wall being behind it: `sign` along the wall's normal `n`. */
function sideOf(path: Point[], n: Point, sign: number): 1 | -1 | undefined {
  if (!sign) return undefined;
  const [a, z] = [path[0], path[path.length - 1]];
  return (-(z.y - a.y) * n.x + (z.x - a.x) * n.y) * sign >= 0 ? 1 : -1;
}

/** A WALL's own typed height (Wall.heightMm), when it has one. */
function wallTypedHeight(input: SceneInput, wallId: string): number | undefined {
  // Read through a split (lib/venues/wall-split.ts): a drape on an old wall id keeps its top.
  return typedHeightAlong(input.structure, wallId);
}

/** Where a curtain on a wall hangs from: the LOWER of the room's ceiling and the wall's own typed
 *  height — a curtain is never taller than the wall it hangs on, nor than the room. Open sky (a
 *  ceiling of 0) and no typed height: undefined, the caller's own fallback. */
export function wallCurtainTop(ceilingMm: number | undefined, wallMm: number | undefined): number | undefined {
  const tops = [ceilingMm && ceilingMm > 0 ? ceilingMm : undefined, wallMm && wallMm > 0 ? wallMm : undefined].filter((v): v is number => v !== undefined);
  return tops.length ? Math.min(...tops) : undefined;
}

/** The venue's own curtain (a feature of kind `curtain`, lib/venues/curtain.ts): the same body a
 *  hired drape gets, in its cloth, style and drop. On a WALL: along its stretch on the side it hangs,
 *  from the ceiling of the zone on that side — or the wall's own typed height when lower — its own
 *  height under open sky, else 3 m, in the pieces its doors leave it. On a side or a rod, as a hired
 *  drape is. */
function venueCurtain(input: SceneInput, out: SceneCollector, f: StructureFeature, roofAt: RoofAt): void {
  const lit = (b: ItemBuild, path: Point[]) => (input.settings.upLights ? washed(b, path) : b);
  const colour = hexOf(f.style?.fill) ?? CURTAIN_FILL;
  const tag = { type: "feature" as const, id: f.id, label: f.label };
  const look = { style: f.curtain?.style, dropMm: f.curtain?.dropMm };
  const c = curtainOf(f);
  const opts = { ...look, side: c?.side };
  if (!c) {
    // On a side or a rod (curtainLines reads the rail against the venue's own features).
    const rail = curtainRail(f);
    const rod = rail?.type === "rod" ? rail : null;
    curtainLines(input.structure, f, { zones: input.plan.all, roofAt }).forEach((line, i) => {
      const path = line.hang ? offsetPath(line.path, CURTAIN_OFF_WALL_MM * line.hang) : line.path;
      const lineTop = rod ? rodTopMm(rod, roofAt) : line.topMm;
      const topMm = lineTop && lineTop > 0 ? lineTop : f.heightMm > 0 ? f.heightMm : 3000;
      const mounts = rod ? { rodMm: rodThickMm(rod), postMm: rodPostMm(rod), brackets: line.brackets, hangers: line.hangers, roofAt } : {};
      const all = { ...look, side: line.hang ? (line.hang > 0 ? (1 as const) : (-1 as const)) : undefined, posts: line.posts, ...mounts };
      const tie = curtainTieOf(f.curtain, rail);
      out.item(`feature:${f.id}:${i}`, tag, lit(tie ? tiedRodBody(path, topMm, hemMm(topMm, opts.dropMm), tie, colour, tag, all) : curtainBody(path, topMm, colour, tag, all), path), transform(vec3(0, 0, 0), 0));
    });
    return;
  }
  const span = resolveSpan(input.structure, c);
  if (!span) return;
  const off = (WALL_THICK_MM / 2 + CURTAIN_OFF_WALL_MM) * c.side;
  const at = span.track.at((span.t0 + span.t1) / 2);
  const mid = { x: at.p.x + at.n.x * off, y: at.p.y + at.n.y * off };
  const zone = input.plan.all.find((z) => z.boundary.length >= 3 && pointInPolygon(mid, z.boundary))?.zone;
  const topMm = wallCurtainTop(zone?.ceilingHeightMm, wallTypedHeight(input, c.wallId)) ?? (f.heightMm > 0 ? f.heightMm : 3000);
  // In the pieces its doors leave it (curtainPieces): a doorway stays bare in the room too. Each
  // piece along the wall itself, round the bow of a curved one.
  const pieces = curtainPieces(input.structure, f);
  pieces.forEach((pc, i) => {
    const path = span.track.path(pc.t0, pc.t1, off);
    out.item(`feature:${f.id}:${i}`, tag, lit(curtainBody(path, topMm, colour, tag, opts), path), transform(vec3(0, 0, 0), 0));
  });
  // What an opening's gap holds (curtainGaps — spec 2026-12-21-curtain-at-openings §3): a HEADER, the
  // cloth carried across above the opening from the rod down to its clear box; a TIED curtain, drawn
  // to both sides above it and held back. Either way the rod runs on across the gap; a parted gap is
  // bare.
  const bottomMm = opts.dropMm && opts.dropMm > 0 && opts.dropMm < topMm ? topMm - opts.dropMm : 0;
  curtainGaps(input.structure, f).forEach((g) => {
    if (g.mode === "parted") return;
    const path = span.track.path(g.t0, g.t1, off);
    const { clearMm, tieMm } = curtainGapHeights(g, topMm);
    const key = `feature:${f.id}:gap:${g.id}`;
    if (g.mode === "header") {
      const dropMm = Math.min(topMm - clearMm, topMm - bottomMm);
      out.item(key, tag, lit(curtainBody(path, topMm, colour, tag, dropMm >= HEADER_MIN_MM ? { ...opts, dropMm } : { ...opts, bare: true }), path), transform(vec3(0, 0, 0), 0));
      return;
    }
    // Cloth stands beside an end only where a piece does: a gap clipped at the curtain's end (or by a
    // piece too short to hang) gathers no cloth past it (PR #100 review).
    const beside = [pieces.some((pc) => pc.t1 === g.t0), pieces.some((pc) => pc.t0 === g.t1)] as const;
    out.item(key, tag, lit(tiedBackBody(path, c.side, topMm, clearMm, tieMm, colour, tag, { ...opts, bottomMm, beside }), path), transform(vec3(0, 0, 0), 0));
  });
}

/** A header shallower than this is no header — the rod alone runs across. */
const HEADER_MIN_MM = 40;

/** A strip's lines in the room, each at the height its light runs (./led.ts): on a WALL a hand off the
 *  wall's face on its side, at the rail's typed height (0 = the floor line; absent = just under the
 *  wall's top — the room's ceiling or the wall's own typed height, as a curtain's); on a SIDE just
 *  proud of the thing's face, just under its top (a deck's edge, a counter's); a RUN where drawn. */
function stripLines(input: SceneInput, lines: RailLine[], wallHeightMm: number | undefined): { path: Point[]; z: number }[] {
  return lines.map((line) => {
    if (line.wall) {
      const off = (WALL_THICK_MM / 2 + 6) * (line.hang || 1);
      const path = line.wall.track.path(line.wall.t0, line.wall.t1, off);
      if (wallHeightMm !== undefined) return { path, z: stripBaseMm(wallHeightMm, false) };
      const { p: mid, n } = line.wall.track.at((line.wall.t0 + line.wall.t1) / 2);
      const q = { x: mid.x + n.x * off * 2, y: mid.y + n.y * off * 2 };
      const zone = input.plan.all.find((z) => z.boundary.length >= 3 && pointInPolygon(q, z.boundary))?.zone;
      const top = wallCurtainTop(zone?.ceilingHeightMm, wallTypedHeight(input, line.wall.wallId)) ?? 2400;
      return { path, z: stripBaseMm(top, true) };
    }
    if (line.side) return { path: line.hang ? offsetPath(line.path, 8 * line.hang) : line.path, z: stripBaseMm(line.topMm ?? 0, true) };
    return { path: line.path, z: stripBaseMm(line.topMm ?? 0, false) };
  });
}

/** A hired LED strip on its rail (spec §7.1), glowing in its shade. */
function ledStrip(input: SceneInput, out: SceneCollector, p: Placement): void {
  const rail = railOf(p);
  if (!rail) return;
  const lines = railLines(rail, sketchRailContext(input.doc, input.structure, input.structure, (v) => resolve(v)?.product));
  const resolved = resolve(p.variantId);
  const colour = hexOf(resolved?.swatch) ?? hexOf(resolved?.product.appearance?.style?.fill) ?? LED_COLOUR;
  const tag = { type: "item" as const, id: p.id, label: resolved?.product.name };
  stripLines(input, lines, rail.type === "wall" ? rail.heightMm : undefined).forEach((s, i) => out.item(i ? `${p.id}:${i}` : p.id, tag, ledStripBody(s.path, s.z, colour), transform(vec3(0, 0, 0), 0)));
}

/** The venue's own strip (a feature of kind `led`, lib/venues/led.ts) — the hired strip's body. */
function venueLed(input: SceneInput, out: SceneCollector, f: StructureFeature): void {
  const rail = ledRail(f);
  const tag = { type: "feature" as const, id: f.id, label: f.label };
  const colour = hexOf(ledColour(f)) ?? LED_COLOUR;
  stripLines(input, ledLines(input.structure, f), rail?.type === "wall" ? rail.heightMm : undefined).forEach((s, i) =>
    out.item(`feature:${f.id}:${i}`, tag, ledStripBody(s.path, s.z, colour), transform(vec3(0, 0, 0), 0)),
  );
}

/** The venue's own screen (a feature of kind `screen`): the catalog screen's body standing on what is
 *  under it, its front (+y) turned with it. */
function venueScreen(out: SceneCollector, f: StructureFeature, elevation: Elevation): void {
  const footprint: Footprint = { kind: "rect", widthMm: f.widthMm, depthMm: f.depthMm };
  const z = elevation.floorUnder(footprintPolygons(footprint, { x: f.x, y: f.y }, f.rotationDeg ?? 0, false, 1));
  const build = screenBody({ widthMm: f.widthMm, depthMm: f.depthMm, heightMm: f.heightMm, tone: hexOf(f.style?.fill) ?? SCREEN_FRAME });
  out.item(`feature:${f.id}`, { type: "feature", id: f.id, label: f.label }, build, roomTransform({ position: { x: f.x, y: f.y }, rotation: f.rotationDeg ?? 0 }, z));
}

/** The venue's own flight or ramp (a feature of kind `stairs`/`ramp`): the same body a rented one
 *  gets (./floor-kinds.ts), from the feature's size and the height it climbs. */
function venueClimb(input: SceneInput, out: SceneCollector, f: StructureFeature): void {
  if (f.kind !== "stairs" && f.kind !== "ramp") return;
  const footprint: Footprint = { kind: "rect", widthMm: f.widthMm, depthMm: f.depthMm };
  const ctx: ItemContext = {
    product: undefined,
    resolved: undefined,
    footprint,
    widthMm: f.widthMm,
    depthMm: f.depthMm,
    heightMm: f.heightMm,
    tone: hexOf(f.style?.fill) ?? VENUE_CLIMB_TONE,
    count: 1,
    climb: { heightMm: f.heightMm, reversed: f.climb?.reversed, risers: f.climb?.risers },
    author: input.author,
  };
  out.item(`feature:${f.id}`, { type: "feature", id: f.id, label: f.label }, floorKindBody(f.kind, ctx), roomTransform({ position: { x: f.x, y: f.y }, rotation: f.rotationDeg ?? 0 }));
}
