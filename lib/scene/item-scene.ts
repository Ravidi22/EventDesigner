// A ROOM OF ITS OWN — the scenes the catalog's editors' 3D pane shows (app/(app)/catalog/
// scene-pane.tsx; the element model, spec 2026-11-07-element-model §7 Stage 2): ONE ITEM for the
// shape editor (`itemScene`), a whole ARRANGEMENT for the composite editor (`compositionScene`). The
// studio's own picture: `buildScene` over a small document on an empty plan whose floor is the
// subject and a margin, framed as the /scene tab frames a table (./focus.ts). The shape editor's
// row may be UNSAVED — a draft being drawn — so the builder's resolves see it through
// `withResolved`, over the catalog, for the span of the build and no longer; a composite's parts
// are catalog rows already.
//
// Pure. Run: npm run check:item-scene
import { fireFlameOf, fireSpecOf } from "@/lib/catalog/fire";
import { drawStyleOf } from "@/lib/catalog/symbols";
import { lampSpecOf, mountOf } from "@/lib/catalog/lamp";
import { ROOT } from "@/lib/catalog/part-registry";
import type { Product } from "@/lib/catalog/types";
import { emptyDocument, type DesignDocumentContent, type DesignTable, type Placement } from "@/lib/design-document/types";
import { EMPTY_PLAN, type EventPlan } from "@/lib/events/plan";
import { defaultVariantId, withResolved } from "@/lib/studio/catalog-resolver";
import { footprintBounds, resolveFootprint, type Footprint } from "@/lib/studio/footprint";
import type { Point } from "@/lib/studio/hall";
import { placementFootprint, tableFootprint } from "@/components/footprint-shape";
import { hangHeightOf } from "@/lib/studio/hang";
import { buildScene } from "./build";
import { ceilingUndersideMm } from "./overhead";
import { focusViewpoint, type FocusRef } from "./focus";
import { DEFAULT_SETTINGS, type Scene, type SceneInput, type SceneSettings, type Viewpoint } from "./types";

/** Floor round the item, each side. */
export const ITEM_ROOM_MARGIN_MM = 1500;
export const ITEM_ID = "shape-editor-item";
/** Daylight: a shape is judged by its form, not by its candles. */
export const ITEM_SCENE_SETTINGS: SceneSettings = { ...DEFAULT_SETTINGS, mood: "day" };

/** The pane's photo studio (the supplier gaps round 2): the suppliers photograph glass on black, and a
 *  cream floor in daylight swallows clear glass — so the "studio" mood (a midnight-blue sweep, a strong key
 *  light) over a near-black floor. */
export const ITEM_STUDIO_SETTINGS: SceneSettings = { ...DEFAULT_SETTINGS, mood: "studio" };
export const STUDIO_FLOOR = "#1b2d4b";

/** The room with its ground laid in the studio's midnight blue (`RIGS.studio`'s sweep, light-rig.ts) — nothing else changes. */
export function withStudioFloor(scene: Scene): Scene {
  return { ...scene, nodes: scene.nodes.map((n) => (n.kind === "body" && n.tag.type === "ground" ? { ...n, material: { colour: STUDIO_FLOOR, kind: "matte" } } : n)) };
}

/** Is this row's look mostly clear glass, crystal or acrylic — what the studio backdrop is for? Its
 *  material, the first shape's, a shape's or a piece's — or EVERY shade's (a gold chair with one clear
 *  shade is not a glass piece). Read in both vocabularies: the old fields, and the finishes they are
 *  rewritten as (lib/catalog/finish-migrate.ts — the row's `material` is its root's, a piece's is its
 *  part's, a shade's material is that shade's root's). */
export function isGlassy(product: Product | undefined): boolean {
  const a = product?.appearance;
  if (!a) return false;
  const clear = (m: unknown) => m === "glass-clear" || m === "glass-frosted" || m === "glass-tinted" || m === "glass-smoked" || m === "crystal" || m === "acrylic";
  if (clear(a.material) || clear(a.baseMaterial)) return true;
  if (Object.values(a.finishes ?? {}).some((f) => clear(f?.material))) return true;
  const shades = product?.variants?.filter((v) => !v.archived) ?? [];
  if (shades.length && shades.every((v) => clear(a.shadeMaterials?.[v.id]) || clear(a.shadeFinishes?.[v.id]?.[ROOT]?.material))) return true;
  if (a.parts?.some((p) => clear(p.material))) return true;
  const pieces = a.pieces as Record<string, { material?: unknown }> | undefined;
  if (pieces && Object.values(pieces).some((l) => clear(l?.material))) return true;
  // A chandelier hung with crystal in a metal frame (a gold empire, a gilded Bakara): its material is
  // the frame's, its crystal is the spec's — and clear crystal vanishes against the daylight sky
  // (the supplier audit of 2026-11-25).
  const crystals = (a.chandelier as { crystals?: string } | undefined)?.crystals;
  if (product?.category !== "chandeliers") return false;
  // A cascade of rods, a crystal basket and a spiral ARE crystal by their style (CRYSTAL_STYLES
  // leaves them out of the choice).
  if (a.symbolStyle === "prisms" || a.symbolStyle === "empire" || a.symbolStyle === "spiral") return crystals !== "none";
  return !!crystals && crystals !== "none";
}

/** The categories whose pieces ARE light (DECIDE 2a of the supplier fidelity plan, 2026-12-18): a
 *  chandelier, a lamp or a candlestick is photographed lit, so its 3D dialog opens on the studio
 *  backdrop where its light reads — not on a daylit cream floor, where the mood turns the lamps off. */
export const LIGHTING: ReadonlySet<string> = new Set(["chandeliers", "lamps", "candlesticks"]);
// Category ids are plain strings (CategoryDef.id, lib/catalog/categories.ts — no union to type this
// against), so item-scene.check.ts asserts every id here is a CATEGORY_BY_ID key: a renamed category
// fails the check instead of silently dropping out of the studio default (PR #96 review).

/** Does this row's 3D view open on the dark studio backdrop — glass and crystal, and every light? The
 *  device's own choice (scene-pane.tsx useSceneBackdrop) still wins over it. */
export function opensInStudio(product: Product | undefined): boolean {
  return isGlassy(product) || isLightPiece(product) || isCandleTrough(product);
}
/** A lighting piece, or a stand built from its own photograph as they are (a gilt column): shown as they are. */
function isLightPiece(product: Product | undefined): boolean {
  return !!product && (LIGHTING.has(product.category) || lampSpecOf(product.appearance)?.form === "traced");
}

/** A long trough of stones and candles (lib/catalog/fire.ts). */
function isCandleTrough(product: Product | undefined): boolean {
  if (drawStyleOf(product) !== "fire" || !product) return false;
  const shape = resolveFootprint(product).kind;
  return fireFlameOf(fireSpecOf(product.appearance), shape === "circle" || shape === "ellipse") === "candles";
}

/** A long low piece of many small things, seen as a guest at the table's end sees it: from over its near
 *  end, a little to one side, down its length. Square on, three metres of stones and candles were a white
 *  line across the pane. `L` its length, along x unless `turned`. */
function downItsLength(focus: Viewpoint, L: number, turned: boolean): Viewpoint {
  const at = (along: number, aside: number, z: number) => ({ x: focus.look.x + (turned ? aside : along) * L, y: focus.look.y + (turned ? along : aside) * L, z });
  return { ...focus, fovDeg: 40, eye: at(-0.72, 0.25, 0.3 * L + 60), look: at(-0.24, 0.015, 40) };
}

/** The one-item drawing. A table row is a table (its seats round it, as the room seats every
 *  table); a ceiling row hangs at its row's hang height under open sky; anything else — a table
 *  item too, whose own shape is what is being judged — stands on the floor at the origin. Drawn in
 *  the shade `variantId` — absent = the one a drop would take (defaultVariantId), the pane's. */
export function itemDocument(product: Product, variantId?: string): DesignDocumentContent {
  const doc = emptyDocument();
  const shade = variantId ?? defaultVariantId(product);
  if (product.category === "tables") {
    const d = product.dimensions;
    const seats = Number(product.categoryFields?.seats);
    const table: DesignTable = {
      id: ITEM_ID,
      type: product.name,
      number: 1,
      position: { x: 0, y: 0 },
      rotation: 0,
      variantId: shade,
      ...(d.diameterMm ? { diameterMm: d.diameterMm } : { widthMm: d.widthMm ?? 0, depthMm: d.depthMm ?? 0 }),
      ...(seats > 0 ? { seats } : {}),
    };
    doc.tables.push(table);
    return doc;
  }
  const p: Placement = {
    id: ITEM_ID,
    variantId: shade,
    layer: product.layer === "ceiling" ? "ceiling" : "floor",
    quantity: 1,
    position: { x: 0, y: 0 },
    rotation: 0,
    scale: 1,
  };
  doc.placements.push(p);
  return doc;
}

/** An empty plan whose floor is the item and a margin round it. */
export function itemPlan(product: Product): EventPlan {
  const b = footprintBounds(resolveFootprint(product));
  const hw = b.w / 2 + ITEM_ROOM_MARGIN_MM;
  const hh = b.h / 2 + ITEM_ROOM_MARGIN_MM;
  return { ...EMPTY_PLAN, bounds: { minX: -hw, minY: -hh, maxX: hw, maxY: hh, widthMm: 2 * hw, heightMm: 2 * hh } };
}

/** What the one-item room is built from — a change to anything else (a selection, a hover) builds
 *  nothing. */
export function itemSceneKey(p: Product): string {
  return JSON.stringify([p.name, p.category, p.layer, p.dimensions, p.appearance, p.categoryFields, p.imageUrl, p.variants.map((v) => [v.id, v.swatch, v.archived])]);
}

/** The most a STANDING piece (taller than it is wide) is looked down on in its own pane. */
export const STANDING_PITCH_DEG = 14;
/** …and on a low one that stands on a table: a footed bowl seen from higher is a disc with no foot. */
export const LOW_PITCH_DEG = 20;

/** How many of its own sizes back a SMALL piece is looked at from in its own pane, and the nearest
 *  the eye comes. The sketch's portrait stands 1.7 m back at eye height — right for a table in a
 *  room, and a 30 cm lamp or a candlestick was a dozen pixels in the middle of the pane (seen
 *  headless, 2026-11-13). */
export const CLOSE_UP = { sizes: 1.5, nearestMm: 420 } as const;

/** `focus` brought in toward what it looks at, for a piece `sizeMm` across (its footprint's diagonal
 *  or its height, whichever is more): the same bearing and pitch, the eye `CLOSE_UP.sizes` of the
 *  piece away. `maxPitchDeg` is the most it looks down: a standing lamp seen from a tall person's eyes is a
 *  shade with a stub under it. A piece big enough to fill the portrait is left as it was. */
export function closeUp(focus: Viewpoint, sizeMm: number, maxPitchDeg = 90): Viewpoint {
  const d = { x: focus.eye.x - focus.look.x, y: focus.eye.y - focus.look.y, z: focus.eye.z - focus.look.z };
  const len = Math.hypot(d.x, d.y, d.z);
  const want = Math.max(CLOSE_UP.nearestMm, sizeMm * CLOSE_UP.sizes);
  if (!(len > want)) return focus;
  const k = want / len;
  const flat = Math.hypot(d.x, d.y);
  const rise = Math.min(Math.atan2(d.z, flat), (maxPitchDeg * Math.PI) / 180);
  if (!(flat > 0) || rise === Math.atan2(d.z, flat)) return { ...focus, eye: { x: focus.look.x + d.x * k, y: focus.look.y + d.y * k, z: focus.look.z + d.z * k } };
  const out = (want * Math.cos(rise)) / flat;
  return { ...focus, eye: { x: focus.look.x + d.x * out, y: focus.look.y + d.y * out, z: focus.look.z + want * Math.sin(rise) } };
}

/** The lens a LIT piece is photographed with: long and nearly level, so a lamp keeps its own proportions and
 *  fills the frame as it does in its supplier's picture. A wide lens from above made a tall lamp a big shade
 *  on a stub, small in the middle of the pane (2027-01-01). */
export const PORTRAIT = { fovDeg: 30, fills: 0.8, standingPitchDeg: 5, hangingPitchDeg: -9 } as const;
/** Open shades show what is in them: looked up into, as their photographs are. */
const HELD_HIGH: Readonly<Record<string, number>> = { "cloth-shade": -18, "trio-cluster": -19, "flower-ceiling-chand": -52, "wisteria-hoop": -13, "lotus-petals": -14, "melted-glass": -4, "velora-petals": -2, "woven-shade/wicker-dome": 5 };
const hangingPitch = (product: Product): number => {
  const { form = "", variant = "" } = lampSpecOf(product.appearance) ?? {};
  return HELD_HIGH[`${form}/${variant}`] ?? HELD_HIGH[form] ?? PORTRAIT.hangingPitchDeg;
};
export function portrait(focus: Viewpoint, wMm: number, hMm: number, midZ: number, pitchDeg: number): Viewpoint {
  const half = Math.tan((PORTRAIT.fovDeg * Math.PI) / 360);
  // A long low piece is held by its breadth, as the composed canvas shows it.
  const tall = Math.max(hMm, wMm / 1.45, 60);
  const away = tall / 2 / half / PORTRAIT.fills + wMm / 4;
  const [x, y] = [focus.eye.x - focus.look.x, focus.eye.y - focus.look.y];
  const flat = Math.hypot(x, y) || 1;
  const pitch = (pitchDeg * Math.PI) / 180;
  const out = (away * Math.cos(pitch)) / flat;
  return { ...focus, fovDeg: PORTRAIT.fovDeg, breadth: Math.min(1.6, Math.max(0.5, wMm / (PORTRAIT.fills * 2 * half * away))), look: { ...focus.look, z: midZ }, eye: { x: focus.look.x + x * out, y: focus.look.y + y * out, z: midZ + away * Math.sin(pitch) } };
}

/** How far round a hanging box is looked at from: square on, a lit box is a flat rectangle. */
export const CORNER_TURN_DEG = 28;
const CORNER = (CORNER_TURN_DEG * Math.PI) / 180;
export function fromTheCorner(focus: Viewpoint): Viewpoint {
  const [c, s] = [Math.cos(CORNER), Math.sin(CORNER)];
  const [x, y] = [focus.eye.x - focus.look.x, focus.eye.y - focus.look.y];
  return { ...focus, eye: { ...focus.eye, x: focus.look.x + x * c - y * s, y: focus.look.y + x * s + y * c } };
}

/** The id an UNSAVED row is built under. A new draft's id is "" and, with no shade, so is the variant
 *  id the drawing points it by — which every table reader (tables.ts, footprint-shape.tsx
 *  tableFootprint) takes for "no catalog row": a new table was built as a 160×90 timber rectangle at
 *  75 cm whatever the editor drew (SH-1, QA 2026-11-20). */
export const DRAFT_ITEM_ID = "shape-editor-draft";

/** `scene` with every body whose recipe named its parts marked `keepPieces`: the viewer then builds
 *  each part as a mesh of its own (so a click can say which one) — in THIS scene only; a room built by
 *  buildScene keeps merging by material, which is what keeps it fast. */
export function keepingPieces(scene: Scene): Scene {
  return { ...scene, nodes: scene.nodes.map((n) => (n.kind === "body" && n.parts.some((p) => p.piece !== undefined) ? { ...n, keepPieces: true } : n)) };
}

/** The room and the place to look at it from, for `product` as it stands — in the shade `variantId`
 *  (absent = the pane's own, itemDocument). `seams` is the item editor's OWN view (plan 2026-12-16 part
 *  shapes 7, G1 b): a part a recipe builds inside its parent's one lathe (a traced lamp's stem) is built
 *  apart, to be picked and reshaped — asked by editor/scene-view.tsx's caller alone; every other caller
 *  builds what the room builds. */
export function itemScene(draft: Product, variantId?: string, opts: { seams?: boolean } = {}): { scene: Scene; focus: Viewpoint | null } {
  const product = draft.id ? draft : { ...draft, id: DRAFT_ITEM_ID };
  const doc = itemDocument(product, variantId);
  const plan = itemPlan(product);
  return withResolved([product], () => {
    const scene = keepingPieces(byItself({ doc, plan, structure: plan.structure, settings: ITEM_SCENE_SETTINGS, author: true, railingAboveMm: null, ...(opts.seams ? { seams: true } : {}) }));
    const focus = focusViewpoint({
      doc,
      structure: plan.structure,
      zones: [],
      bounds: scene.bounds,
      selection: [{ kind: product.category === "tables" ? "table" : "placement", id: ITEM_ID }],
    });
    // A small piece standing by itself (a lamp, a vase, a candlestick) is looked at from close by.
    if (!focus || product.category === "tables") return { scene, focus };
    const b = footprintBounds(resolveFootprint(product));
    const high = product.dimensions.heightMm ?? 0;
    if (isCandleTrough(product)) return { scene, focus: downItsLength(focus, Math.max(b.w, b.h), b.h > b.w) };
    if (isLightPiece(product) && high > 0) {
      const hangs = product.layer === "ceiling";
      // A box is seen from its corner, and so is one arm that stands straight out from a wall.
      const box = product.appearance?.shape === "rect" && Math.max(b.w, b.h) < (hangs ? 2.5 : 1.05) * Math.min(b.w, b.h);
      const turned = box || (!!mountOf(lampSpecOf(product.appearance)) && b.h > 0.85 * b.w);
      // Turned, a box is as wide as both its sides show, and its near corner stands closer than its face did.
      const wide = box ? (b.w * Math.cos(CORNER) + b.h * Math.sin(CORNER)) * 1.25 : Math.max(b.w, b.h);
      // A wall lamp whose bulb stands over its own height is framed with the bulb in it.
      const [base, top] = [itemBaseZ(product), itemBaseZ(product) + high];
      const lamps = scene.nodes.flatMap((n) => (n.kind === "emitter" && n.at.z > top ? [n.at.z + n.radiusMm] : []));
      const tall = Math.max(top, ...lamps) - base;
      const view = portrait(focus, wide, tall, base + tall / 2, hangs ? hangingPitch(product) : PORTRAIT.standingPitchDeg);
      return { scene, focus: turned ? fromTheCorner(view) : view };
    }
    if (product.layer === "ceiling") return { scene, focus };
    const tall = (product.dimensions.heightMm ?? 0) > 0.8 * Math.max(b.w, b.h);
    return { scene, focus: closeUp(focus, Math.max(Math.hypot(b.w, b.h), product.dimensions.heightMm ?? 0), tall ? STANDING_PITCH_DEG : product.layer === "table" ? LOW_PITCH_DEG : undefined) };
  });
}

/** The height the item's own floor stands at in its room: 0, or for a ceiling row its underside —
 *  exactly where lib/scene/build.ts ceilingPlacement hangs a placement with no hang height of its own
 *  under open sky (itemPlan has no roof). The shape editor's side views (lib/element/elevation.ts)
 *  put their z 0 there, so the boxes stand on the picture. */
export function itemBaseZ(product: Product): number {
  // A wall lamp's foot is its mount height (lib/catalog/lamp.ts) — the side views' room under the
  // drawing puts it there too.
  const mount = mountOf(lampSpecOf(product.appearance));
  if (mount) return mount;
  if (product.layer !== "ceiling") return 0;
  return hangHeightOf({}, product) ?? ceilingUndersideMm(null, product.dimensions.heightMm ?? 0);
}

// ── a composite's arrangement ─────────────────────────────────────────────────────────────────────

/** The box round everything on the floor of `doc` — each table's and each floor placement's
 *  footprint where it stands, turned (a thing on a table is inside its table's). */
function floorBox(doc: DesignDocumentContent): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const take = (at: Point, f: Footprint, rotation: number) => {
    const b = footprintBounds(f);
    const t = (rotation * Math.PI) / 180;
    const w = Math.abs(b.w * Math.cos(t)) + Math.abs(b.h * Math.sin(t));
    const h = Math.abs(b.w * Math.sin(t)) + Math.abs(b.h * Math.cos(t));
    box.minX = Math.min(box.minX, at.x - w / 2);
    box.maxX = Math.max(box.maxX, at.x + w / 2);
    box.minY = Math.min(box.minY, at.y - h / 2);
    box.maxY = Math.max(box.maxY, at.y + h / 2);
  };
  for (const t of doc.tables) take(t.position, tableFootprint(t), t.rotation);
  for (const p of doc.placements) if (!p.tableId && p.layer !== "table") take(p.position, placementFootprint(p), p.rotation);
  return Number.isFinite(box.minX) ? box : null;
}

/** What a composite's room is built from: its pieces, where they stand. */
export function compositionSceneKey(doc: DesignDocumentContent): string {
  return JSON.stringify([doc.tables, doc.placements, doc.groups ?? []]);
}

/** A composite's arrangement in a room of its own: every piece where the editor stands it, on a
 *  floor the size of the lot plus the margin, looked at from a place that frames them all. Null for
 *  an empty arrangement. */
export function compositionScene(doc: DesignDocumentContent): { scene: Scene; focus: Viewpoint | null } | null {
  const b = floorBox(doc);
  if (!b) return null;
  const hw = (b.maxX - b.minX) / 2 + ITEM_ROOM_MARGIN_MM;
  const hh = (b.maxY - b.minY) / 2 + ITEM_ROOM_MARGIN_MM;
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const plan: EventPlan = { ...EMPTY_PLAN, bounds: { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh, widthMm: 2 * hw, heightMm: 2 * hh } };
  const scene = keepingPieces(byItself({ doc, plan, structure: plan.structure, settings: ITEM_SCENE_SETTINGS, author: true, railingAboveMm: null }));
  const selection: FocusRef[] = [
    ...doc.tables.map((t): FocusRef => ({ kind: "table", id: t.id })),
    ...doc.placements.filter((p) => !p.tableId && p.layer !== "table").map((p): FocusRef => ({ kind: "placement", id: p.id })),
  ];
  const focus = focusViewpoint({ doc, structure: plan.structure, zones: [], bounds: scene.bounds, selection });
  return { scene, focus };
}

/** A product's room is not an event's: its light is the studio's or the product day's, as its photograph was
 *  matched under (./light-plan.ts lights events alone). */
function byItself(input: SceneInput): Scene {
  return { ...buildScene(input), pools: undefined };
}
