// A table's PLACE SETTING in the room (EVE-132): every piece the designer laid on the sketch — the
// charger, the plates, the cutlery, the glasses, the napkin and its ring, the menu — built from its
// own catalog row, at every place of the table. Unlike ./tableware.ts's illustration, this IS the
// design: nothing is fitted or shrunk, each piece stands exactly where the sketch draws it
// (`fromSeat`, turned by `pieceRotation`), one instanced geometry per piece kind however many guests.
//
// A piece's own frame: its middle at the origin, the table top at z 0, its +y toward the diner (the
// sketch draws a piece's front toward the diner, place-setting.ts `pieceRotation`) and +x to the
// diner's right. Pure.
import { MATERIALS, type Material } from "@/lib/catalog/material";
import type { Product } from "@/lib/catalog/types";
import { fromSeat, pieceRotation, type SeatFrame } from "@/lib/design-document/place-setting";
import type { PlaceSetting, SettingPiece } from "@/lib/design-document/types";
import type { InstanceRequest } from "./collect";
import { clothMaterial, glassMaterial, hexOf, materialRefOf } from "./materials";
import { type MaterialRef, type Part, transform, vec3 } from "./types";

type Fold = SettingPiece["fold"];

/** What a piece's row looks like: the row, and its shade's swatch. */
export interface PieceLook {
  product: Product;
  swatch?: string;
}

/** Each category's material when its row names none. */
const DEFAULT_MATERIAL: Record<string, Material> = {
  plates: "ceramic",
  tableware: "glass-clear",
  cutlery: "metal",
  napkins: "linen",
  "napkin-rings": "metal",
  menus: "paper",
  placemats: "rattan",
};

function materialOfPiece(product: Product, fill: string | undefined): MaterialRef {
  const named = product.appearance?.material;
  const m = named && (MATERIALS as string[]).includes(named) ? (named as Material) : DEFAULT_MATERIAL[product.category] ?? "ceramic";
  // Cloth is cloth, whatever its fibre: the room's fabric (a weave, no sheen).
  if (m === "linen" || m === "velvet") return clothMaterial(fill ?? "#f6f3ee");
  return materialRefOf(m, fill);
}

/** A row's turned profile (fractions of radius and height) at its real size. */
function lathe(product: Product, R: number, H: number, material: MaterialRef): Part | null {
  const rv = product.appearance?.revolve;
  if (!rv || rv.length < 2) return null;
  return { shape: "lathe", profile: rv.map((p) => ({ r: p.r * R, z: p.z * H })), at: vec3(0, 0, 0), segments: 32, material };
}

/** A stemmed glass when its row draws no profile: the illustration's water glass at its size. */
function glass(R: number, H: number, material: MaterialRef): Part {
  const k = R / 40;
  const h = H / 185;
  const pts: [number, number][] = [
    [0, 0],
    [34, 0],
    [34, 3],
    [6, 8],
    [5, 70],
    [30, 88],
    [40, 130],
    [38, 185],
    [35, 185],
    [0, 182],
  ];
  return { shape: "lathe", profile: pts.map(([r, z]) => ({ r: r * k, z: z * h })), at: vec3(0, 0, 0), segments: 16, material };
}

/** Cutlery by its kind, lying flat, its head away from the diner (−y). */
function cutlery(style: string | undefined, W: number, L: number, material: MaterialRef): Part[] {
  const box = (w: number, d: number, h: number, y: number): Part => ({ shape: "box", w, d, h, at: vec3(0, y, 0), material });
  if (style === "knife") return [box(W * 0.5, L * 0.45, 6, L * 0.275), box(W * 0.8, L * 0.55, 2, -L * 0.225)];
  if (style === "fork") {
    const tines = [-0.36, -0.12, 0.12, 0.36].map((f) => ({ ...box(W * 0.14, L * 0.12, 2, -L * 0.44), at: vec3(W * f, -L * 0.44, 0) }) as Part);
    return [box(W * 0.45, L * 0.55, 4, L * 0.225), box(W, L * 0.2, 3, -L * 0.28), ...tines];
  }
  if (style === "spoon" || style === "dessert-spoon") {
    return [box(W * 0.3, L * 0.62, 4, L * 0.19), { shape: "cylinder", rTop: W / 2, rBottom: W * 0.35, h: 6, at: vec3(0, -L * 0.3, 0), segments: 20, material }];
  }
  return [box(W, L, 4, 0)];
}

/** How high what stands on this piece stands above the piece's own base. */
function standOn(product: Product, fold: Fold): number {
  const H = product.dimensions.heightMm || 0;
  switch (product.category) {
    case "plates":
    case "placemats":
      return 3; // a plate's floor is thin: what stands on it stands inside its rim
    case "napkins":
      return fold === "ring" ? 44 : fold === "pocket" ? 14 : Math.max(8, Math.min(H, 12));
    default:
      return Math.max(2, H);
  }
}

/** The parts of one piece in its own frame (see the header). */
export function piecePartsOf(product: Product, variantId: string, fold?: Fold, swatch?: string): Part[] {
  const fill = hexOf(swatch) ?? hexOf(product.variants?.find((v) => v.id === variantId)?.swatch) ?? hexOf(product.appearance?.style?.fill);
  const material = materialOfPiece(product, fill);
  const d = product.dimensions;
  const R = (d.diameterMm ?? Math.max(d.widthMm ?? 0, d.depthMm ?? 0)) / 2 || 50;
  const W = d.widthMm ?? d.diameterMm ?? 100;
  const L = d.depthMm ?? d.diameterMm ?? 100;
  const H = d.heightMm || 0;
  switch (product.category) {
    case "plates":
      return [lathe(product, R, Math.max(H, 6), material) ?? { shape: "cylinder", rTop: R, rBottom: R * 0.8, h: Math.max(H, 6), at: vec3(0, 0, 0), segments: 32, material }];
    case "tableware":
      return [lathe(product, R, Math.max(H, 60), material.kind === "glass" ? material : glassMaterial()) ?? glass(R, Math.max(H, 60), glassMaterial())];
    case "cutlery":
      return cutlery(product.appearance?.symbolStyle, W, L, material);
    case "napkins":
      // Rolled into a ring it lies across the plate along the diner's line; in a pocket it is a
      // folded sleeve; else a folded square, flat.
      if (fold === "ring") return [{ shape: "cylinder", rTop: 22, rBottom: 22, h: L * 0.9, at: vec3(0, -L * 0.45, 22), tiltDeg: 90, segments: 16, material }];
      if (fold === "pocket") return [{ shape: "box", w: W * 0.9, d: L * 0.7, h: 14, at: vec3(0, 0, 0), material }];
      return [{ shape: "box", w: W, d: L, h: Math.max(8, Math.min(H || 12, 12)), at: vec3(0, 0, 0), material }];
    case "napkin-rings":
      // Standing round the rolled napkin, its hole along the diner's line.
      return [{ shape: "torus", r: R * 0.8, tube: Math.max(3, R * 0.2), at: vec3(0, 0, R), tiltDeg: 90, segments: 20, material }];
    case "menus":
      return [{ shape: "box", w: W, d: L, h: 2, at: vec3(0, 0, 0), material }];
    case "placemats":
      if (d.diameterMm) return [lathe(product, R, 3, material) ?? { shape: "cylinder", rTop: R, rBottom: R, h: 3, at: vec3(0, 0, 0), segments: 40, material }];
      return [{ shape: "box", w: W, d: L, h: 3, at: vec3(0, 0, 0), material }];
    default:
      return [{ shape: "box", w: W, d: L, h: Math.max(H, 2), at: vec3(0, 0, 0), material }];
  }
}

/** One piece at one place: the request, and which piece and place it is (for the checks). */
export type PieceInstance = InstanceRequest & { pieceId: string; place: number };

/**
 * Every piece of `setting` at every place of `frames` (the ring's places, already in the room), on a
 * top `topZ` above the venue floor — each piece kind one geometry (`key`, without a cell: the caller
 * adds one), a piece whose row is gone left out. A piece stacked on another (`on`) stands on it.
 */
export function settingInstances(setting: PlaceSetting, frames: readonly SeatFrame[], topZ: number, look: (variantId: string) => PieceLook | undefined): PieceInstance[] {
  const byId = new Map(setting.pieces.map((p) => [p.id, p]));
  const lift = new Map<string, number>();
  // How high a piece stands above the top: the stack under it, piece by piece.
  const zOf = (p: SettingPiece, depth = 0): number => {
    const known = lift.get(p.id);
    if (known !== undefined) return known;
    const under = p.on ? byId.get(p.on) : undefined;
    const below = under && depth < 8 ? look(under.variantId) : undefined;
    const z = under && below ? zOf(under, depth + 1) + standOn(below.product, under.fold) : 0;
    lift.set(p.id, z);
    return z;
  };
  const kinds = new Map<string, { parts: Part[]; material: MaterialRef; label: string }>();
  const out: PieceInstance[] = [];
  for (const p of setting.pieces) {
    const l = look(p.variantId);
    if (!l) continue;
    const key = `setting:${p.variantId}:${p.fold ?? "flat"}:${l.swatch ?? ""}`;
    let kind = kinds.get(key);
    if (!kind) {
      const parts = piecePartsOf(l.product, p.variantId, p.fold, l.swatch);
      kind = { parts, material: parts[0]?.material ?? glassMaterial(), label: l.product.name };
      kinds.set(key, kind);
    }
    const z = topZ + zOf(p);
    frames.forEach((f, place) => {
      const at = fromSeat(f, p);
      out.push({
        key,
        parts: kind.parts,
        material: kind.material,
        tag: { type: "tableware", label: kind.label },
        castShadow: false,
        at: transform(vec3(at.x, at.y, z), pieceRotation(f, p)),
        pieceId: p.id,
        place,
      });
    });
  }
  return out;
}
