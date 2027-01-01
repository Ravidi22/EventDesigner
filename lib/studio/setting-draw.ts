// What a place setting DRAWS as, seen from above (EVE-132): one flat shape per piece per place, in
// the order they stack, for the sketch (app/(app)/studio/place-setting-layer.tsx) and the crew's
// card. Pure: the caller hands the places (lib/design-document/place-setting.ts) and a way to read a
// row; a piece whose row cannot be read is left out, never drawn as a guess.
import type { Product } from "../catalog/types";
import { pieceDesignOf, pieceMaterialOf, type PieceDesign } from "../catalog/piece-look";
import type { DesignTable, PlaceSetting, SettingPiece } from "../design-document/types";
import { fromSeat, pieceRotation, unitSetting, type SeatFrame } from "../design-document/place-setting";

/** A piece's row as the drawing needs it — the catalog resolver's `product` and `swatch`. */
export interface PieceLook {
  product: Product;
  swatch?: string;
}

export interface PieceShape {
  key: string;
  pieceId: string;
  /** Which place (index into the frames). */
  place: number;
  kind: "circle" | "rect";
  /** Centre, in the frames' frame (the room, for framesInRoom). */
  x: number;
  y: number;
  rotationDeg: number;
  widthMm: number;
  depthMm: number;
  fill?: string;
  category: string;
  /** Which drawing it is (EVE-147): one per row × shade × fold × design — the sketch draws each once
   *  and `<use>`s it at every place. A venue piece and ours share it. */
  lookKey: string;
  look: PieceLookSpec;
}

/** What one distinct drawing is made from (lib/catalog/piece-glyph.ts pieceTopView). `design` null =
 *  a row of no setting category: drawn as its plain shape. */
export interface PieceLookSpec {
  design: PieceDesign | null;
  widthMm: number;
  depthMm: number;
  colour?: string;
  fold?: string;
  material?: string;
  /** A design-less round row (#85): drawn as a circle, as the crew card draws it. */
  round?: true;
}

/** The distinct drawings of `shapes`, by their key. */
export function settingLooks(shapes: readonly PieceShape[]): Map<string, PieceLookSpec> {
  const out = new Map<string, PieceLookSpec>();
  for (const s of shapes) if (!out.has(s.lookKey)) out.set(s.lookKey, s.look);
  return out;
}

/** Bottom to top: a placemat under everything, then plates, the napkin, cutlery, the ring and the
 *  menu, the glasses over all of it. */
const RANK: Record<string, number> = { placemats: 0, plates: 1, napkins: 2, cutlery: 3, "napkin-rings": 4, menus: 5, tableware: 6 };

/** How deep a piece is in its stack: 0 on the table, 1 on something, 2 on something on something. */
function depthOf(p: SettingPiece, byId: Map<string, SettingPiece>): number {
  let d = 0;
  let at = p;
  while (at.on && byId.has(at.on) && d < 8) {
    at = byId.get(at.on)!;
    d++;
  }
  return d;
}

/** One piece's drawing and its key — the same for every place, and for every table that lays the
 *  same row the same way. */
function lookSpecOf(p: SettingPiece, look: PieceLook): { spec: PieceLookSpec; key: string } {
  const d = look.product.dimensions;
  const round = !!d.diameterMm;
  const fill = look.swatch ?? look.product.appearance?.style?.fill;
  const material = pieceMaterialOf(look.product, p.variantId);
  const spec: PieceLookSpec = {
    design: pieceDesignOf(look.product, look.swatch, p.variantId),
    widthMm: round ? d.diameterMm! : d.widthMm || 100,
    depthMm: round ? d.diameterMm! : d.depthMm || 100,
    ...(fill ? { colour: fill } : {}),
    ...(p.fold ? { fold: p.fold } : {}),
    ...(material ? { material } : {}),
  };
  if (!spec.design && round) spec.round = true;
  return { spec, key: `${p.variantId}|${JSON.stringify(spec)}` };
}

/** Every distinct drawing the settings of a whole plan need, by key — what the canvas defines ONCE in
 *  its <defs> (review of EVE-147: a <defs> per table was 240 copies of the same handful). */
export function settingLookUnion(settings: Iterable<PlaceSetting>, lookOf: (variantId: string) => PieceLook | undefined): Map<string, PieceLookSpec> {
  const out = new Map<string, PieceLookSpec>();
  for (const setting of settings)
    for (const p of setting.pieces) {
      const look = lookOf(p.variantId);
      if (!look) continue;
      const { spec, key } = lookSpecOf(p, look);
      if (!out.has(key)) out.set(key, spec);
    }
  return out;
}

/** The svg id of a look — the same in the canvas's <defs> and in every table's <use>, worked out by
 *  each from the key alone (FNV-1a, so any key is a safe id). */
export function lookDomId(prefix: string, key: string): string {
  // Two 32-bit FNV-1a passes from different starts (#85): a 64-bit name, so two looks never share one.
  let h = 0x811c9dc5;
  let g = 0x2b6a1c37;
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    h = Math.imul(h ^ c, 0x01000193);
    g = Math.imul(g ^ c, 0x01000193) ^ (g >>> 13);
  }
  return `${prefix}-l${(h >>> 0).toString(36)}${(g >>> 0).toString(36)}${key.length.toString(36)}`;
}

/** Every piece of `setting` at every place, in the order to draw them. */
export function settingShapes(setting: PlaceSetting, frames: readonly SeatFrame[], lookOf: (variantId: string) => PieceLook | undefined): PieceShape[] {
  if (!setting.pieces.length || !frames.length) return [];
  const byId = new Map(setting.pieces.map((p) => [p.id, p]));
  const pieces = setting.pieces
    .map((p, i) => ({ p, i, look: lookOf(p.variantId) }))
    .filter((e): e is { p: SettingPiece; i: number; look: PieceLook } => !!e.look)
    .sort((a, b) => (RANK[a.look.product.category] ?? 3) - (RANK[b.look.product.category] ?? 3) || depthOf(a.p, byId) - depthOf(b.p, byId) || a.i - b.i);
  // Each piece's drawing, worked out once — not once per place.
  const drawn = new Map(pieces.map(({ p, look }) => [p.id, lookSpecOf(p, look)] as const));
  const out: PieceShape[] = [];
  frames.forEach((f, place) => {
    for (const { p, look } of pieces) {
      const d = look.product.dimensions;
      const round = !!d.diameterMm;
      const at = fromSeat(f, { x: p.x, y: p.y });
      const { spec, key } = drawn.get(p.id)!;
      out.push({
        lookKey: key,
        look: spec,
        key: `${place}:${p.id}`,
        pieceId: p.id,
        place,
        kind: round ? "circle" : "rect",
        x: at.x,
        y: at.y,
        rotationDeg: pieceRotation(f, p),
        widthMm: round ? d.diameterMm! : (d.widthMm ?? 100),
        depthMm: round ? d.diameterMm! : (d.depthMm ?? 100),
        fill: look.swatch ?? look.product.appearance?.style?.fill,
        category: look.product.category,
      });
    }
  });
  return out;
}

/** A block's setting as the sketch lays it: the setting (unitSetting), its places in the room, and
 *  the tables it is written to. */
export interface BlockSettingView {
  setting: PlaceSetting;
  frames: SeatFrame[];
  ids: string[];
}

/** Each block's setting view remembered under its FIRST member, as the block's cloth is
 *  (canvas-stage.tsx cachedBlockCloth): laid again only when one of its tables is a new object, or
 *  its seats, its chair or the catalog changed — so a drag frame hands every other block's memo'd
 *  layer the same view and re-renders none of it (plan-canvas rule; review, EVE-132). `lay` places
 *  the ring; null = the block wears no setting. */
export function blockSettingCache<Chair>(lay: (members: readonly DesignTable[], seats: number, chair: Chair) => SeatFrame[]) {
  const cache = new WeakMap<DesignTable, { version: number; members: readonly DesignTable[]; seats: number; chair: Chair; view: BlockSettingView | null }>();
  const same = (a: readonly DesignTable[], b: readonly DesignTable[]) => a === b || (a.length === b.length && a.every((x, i) => x === b[i]));
  return (members: readonly DesignTable[], seats: number, chair: Chair, version: number): BlockSettingView | null => {
    const first = members[0];
    if (!first) return null;
    const hit = cache.get(first);
    if (hit && hit.version === version && hit.seats === seats && hit.chair === chair && same(hit.members, members)) return hit.view;
    const ids = members.map((t) => t.id);
    const setting = unitSetting(members, ids)?.setting;
    const view = setting && seats > 0 ? { setting, ids, frames: lay(members, seats, chair) } : null;
    cache.set(first, { version, members: [...members], seats, chair, view });
    return view;
  };
}
