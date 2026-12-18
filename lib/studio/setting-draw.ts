// What a place setting DRAWS as, seen from above (EVE-132): one flat shape per piece per place, in
// the order they stack, for the sketch (app/(app)/studio/place-setting-layer.tsx) and the crew's
// card. Pure: the caller hands the places (lib/design-document/place-setting.ts) and a way to read a
// row; a piece whose row cannot be read is left out, never drawn as a guess.
import type { Product } from "../catalog/types";
import type { PlaceSetting, SettingPiece } from "../design-document/types";
import { fromSeat, pieceRotation, type SeatFrame } from "../design-document/place-setting";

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

/** Every piece of `setting` at every place, in the order to draw them. */
export function settingShapes(setting: PlaceSetting, frames: readonly SeatFrame[], lookOf: (variantId: string) => PieceLook | undefined): PieceShape[] {
  if (!setting.pieces.length || !frames.length) return [];
  const byId = new Map(setting.pieces.map((p) => [p.id, p]));
  const pieces = setting.pieces
    .map((p, i) => ({ p, i, look: lookOf(p.variantId) }))
    .filter((e): e is { p: SettingPiece; i: number; look: PieceLook } => !!e.look)
    .sort((a, b) => (RANK[a.look.product.category] ?? 3) - (RANK[b.look.product.category] ?? 3) || depthOf(a.p, byId) - depthOf(b.p, byId) || a.i - b.i);
  const out: PieceShape[] = [];
  frames.forEach((f, place) => {
    for (const { p, look } of pieces) {
      const d = look.product.dimensions;
      const round = !!d.diameterMm;
      const at = fromSeat(f, { x: p.x, y: p.y });
      out.push({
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
