// A table's PLACE SETTING in the room (EVE-132): every piece the designer laid on the sketch — the
// charger, the plates, the cutlery, the glasses, the napkin and its ring, the menu — built from its
// own catalog row, at every place of the table. Unlike ./tableware.ts's illustration, this IS the
// design: nothing is fitted or shrunk, each piece stands exactly where the sketch draws it
// (`fromSeat`, turned by `pieceRotation`), one instanced geometry per piece kind however many guests.
//
// A piece's own frame: its middle at the origin, the table top at z 0, its +y toward the diner (the
// sketch draws a piece's front toward the diner, place-setting.ts `pieceRotation`) and +x to the
// diner's right. Pure.
import { RELIEF_MM, RELIEF_SHARE, glassCountOf, glassSpecOf } from "@/lib/catalog/glass";
import { MATERIALS, type Material } from "@/lib/catalog/material";
import { PATTERN_DARKER, PATTERN_TONE, resolveFinish } from "@/lib/catalog/finish";
import { ROOT } from "@/lib/catalog/part-registry";
import { METAL_HEX, hasChosenPieceDesign, pieceDesignOf, pieceMaterialOf, pieceProfile, type Weave, type GlassForm, type PlateDesign } from "@/lib/catalog/piece-look";
import type { Product } from "@/lib/catalog/types";
import { fromSeat, pieceRotation, type SeatFrame } from "@/lib/design-document/place-setting";
import type { PlaceSetting, SettingPiece } from "@/lib/design-document/types";
import type { InstanceRequest, ItemBuild } from "./collect";
import { clothMaterial, glassMaterial, hexOf, materialRefOf, metalMaterial } from "./materials";
import { WAIST_AT_MM, beadedLine, cutleryParts, drinkingGlass, napkinParts, napkinTop, ringParts, rounded, underneath } from "./table-pieces";
import { type LatheRelief, type MaterialRef, type Part, transform, vec3 } from "./types";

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

function materialOfPiece(product: Product, fill: string | undefined, variantId?: string): MaterialRef {
  const named = pieceMaterialOf(product, variantId);
  const m = named && (MATERIALS as string[]).includes(named) ? (named as Material) : DEFAULT_MATERIAL[product.category] ?? "ceramic";
  // Cloth is cloth, whatever its fibre: the room's fabric (a weave, no sheen).
  if (m === "linen" || m === "velvet") return clothMaterial(fill ?? "#f6f3ee");
  return materialRefOf(m, fill);
}

/** A napkin's cloth by its texture (lib/catalog/napkin.ts): satin catches the light, velvet has a pile,
 *  cotton lies dull; linen is the room's cloth as it always was. */
function napkinCloth(cloth: MaterialRef, weave: Weave): MaterialRef {
  if (weave === "satin") return { ...cloth, shine: "satin" };
  if (weave === "velvet") return { ...cloth, pattern: { kind: "velvet" } };
  return weave === "cotton" ? { ...cloth, shine: "matte" } : cloth;
}

/** The row's own turned profile at its size, when it draws one and chose no design (a supplier's
 *  glass traced off its photograph keeps that shape until a design is chosen for it). */
function ownProfile(product: Product, R: number, H: number): { r: number; z: number }[] | null {
  const rv = product.appearance?.revolve;
  if (hasChosenPieceDesign(product) || !rv || rv.length < 2) return null;
  return rv.map((p) => ({ r: p.r * R, z: p.z * H }));
}

/** A turned part at its real size, its lip pressed or scalloped as asked. */
function turned(profile: { r: number; z: number }[], material: MaterialRef, relief?: LatheRelief, square = false, own = false): Part {
  // A square plate: the same section turned in four flat faces, its corners at R·√2.
  const R = Math.max(...profile.map((q) => q.r));
  const prof = square ? profile.map((q) => ({ r: q.r * Math.SQRT2, z: q.z })) : own ? profile : rounded(profile, R > 60 ? 1 : 2);
  return {
    shape: "lathe",
    profile: prof,
    at: vec3(0, 0, 0),
    segments: square ? 4 : R > 60 ? 44 : 28,
    ...(square ? { phiStartDeg: 45, faceted: true } : {}),
    ...(relief ? { relief } : {}),
    material,
  };
}

/** A metal ring lying at a lip `r` across, its top at `z`. */
function lipBand(r: number, z: number, colour: string, R: number): Part {
  const tube = Math.min(2.4, Math.max(1.1, R * 0.011));
  return { shape: "torus", r: Math.max(tube, r - tube * 0.3), tube, at: vec3(0, 0, Math.max(0, z - tube)), segments: 64, material: metalMaterial(colour) };
}

/** Beads round a flange: as many as fit at `r`, their tops at `z`. */
function beadRing(r: number, z: number, beadR: number, material: MaterialRef, max = 80): Part[] {
  const n = Math.max(12, Math.min(max, Math.floor((2 * Math.PI * r) / (beadR * 2.2))));
  return [beadedLine(n, beadR, (a, o, u) => vec3(Math.cos(a) * (r + o), Math.sin(a) * (r + o), Math.max(beadR, z - beadR) + u), material)];
}

/** The surface a plate is glazed in: its finish's shine, its pattern laid over. */
function plateSurface(design: PlateDesign, base: MaterialRef, R: number): MaterialRef {
  const out: MaterialRef = { ...base, shine: design.finish };
  switch (design.pattern) {
    case "marble":
      return { ...out, texture: "marble" };
    case "lines":
      return { ...out, pattern: { kind: "stripes", colours: [PATTERN_TONE, PATTERN_DARKER], widthsMm: [6, 1.5], direction: "around" } };
    case "floral":
      return { ...out, pattern: { kind: "dots", colours: [PATTERN_TONE, PATTERN_DARKER], dotMm: 5, gapMm: 14 } };
    case "image":
      return design.patternImage ? { ...out, pattern: { kind: "image", url: design.patternImage, tileMm: Math.max(40, 2 * R), rotationDeg: 0 } } : out;
    default:
      return out;
  }
}

/** A glass row's pressed relief (lib/catalog/glass.ts GlassSpec), on its bowl. */
function glassRelief(product: Product, R: number, stemmed: boolean): LatheRelief | undefined {
  const g = glassSpecOf(product.appearance);
  if (!g || (!g.relief && !g.rim)) return undefined;
  const count = glassCountOf(g);
  return {
    ...(g.relief && g.relief !== "smooth" ? { kind: g.relief } : {}),
    count,
    depthMm: g.depthMm ?? Math.min(RELIEF_MM.max, Math.max(RELIEF_MM.min * 0.5, R * RELIEF_SHARE * 0.5)),
    ...(g.rim && g.rim !== "plain" ? { rim: g.rim, rimCount: g.rimCount ?? 12, rimDepthMm: g.rimDepthMm ?? Math.max(1.5, R * 0.05) } : {}),
    zMin: g.zMin ?? (stemmed ? 0.5 : 0.08),
    zMax: g.zMax ?? 0.96,
  };
}

const STEMMED: GlassForm[] = ["water", "wine", "flute", "coupe"];

/** The parts of one piece in its own frame (see the header), built from its design
 *  (lib/catalog/piece-look.ts) — the room and the catalog viewer alike. */
export function piecePartsOf(product: Product, variantId: string | undefined, fold?: Fold, swatch?: string): Part[] {
  const shade = swatch ?? product.variants?.find((v) => v.id === variantId)?.swatch;
  // The item's finish (what the item editor writes) — its colour and shine — under the shade's swatch.
  const said = resolveFinish(product.appearance, undefined, ROOT, variantId);
  const fill = hexOf(shade) ?? hexOf(said.colour) ?? hexOf(product.appearance?.style?.fill);
  const base = materialOfPiece(product, fill, variantId);
  const material: MaterialRef = said.shine ? { ...base, shine: said.shine } : base;
  const design = pieceDesignOf(product, hexOf(shade), variantId);
  const d = product.dimensions ?? { heightMm: 0 };
  const pos = (v: number | undefined) => (v && Number.isFinite(v) && v > 0 ? v : 0);
  const R = (pos(d.diameterMm) || Math.max(pos(d.widthMm), pos(d.depthMm))) / 2 || 50;
  const W = pos(d.widthMm) || pos(d.diameterMm) || 100;
  const L = pos(d.depthMm) || pos(d.diameterMm) || 100;
  const H = pos(d.heightMm);
  switch (design?.kind) {
    case "plate": {
      const h = design.role === "charger" ? Math.min(Math.max(H, 6), 22) : Math.max(H, 8);
      const traced = ownProfile(product, R, h);
      const surface = plateSurface(design, material, R);
      const relief: LatheRelief | undefined =
        design.rim === "scalloped"
          ? { count: design.role === "charger" ? 36 : 24, depthMm: 0, rim: "scalloped", rimCount: design.role === "charger" ? 36 : 24, rimDepthMm: Math.max(2.5, R * 0.025), zMin: 0.98, zMax: 1 }
          : undefined;
      const out: Part[] = [turned(traced ?? pieceProfile(design, { R, H: h })!, surface, relief, design.shape === "square", !!traced), underneath(2 * R, 2 * R)];
      if (design.rim === "beaded" && design.shape === "round") out.push(...beadRing(R * 0.955, h, Math.max(2, Math.min(4.5, R * 0.022)), material.kind === "glass" ? material : surface));
      if (design.band !== "none" && design.shape === "round") out.push(lipBand(R, h, METAL_HEX[design.band], R));
      return out;
    }
    case "glass": {
      const h = Math.max(H, 60);
      const glass = drinkingGlass(material);
      const traced = ownProfile(product, R, h);
      const prof = traced ?? pieceProfile(design, { R, H: h })!;
      const out: Part[] = [turned(prof, glass, glassRelief(product, R, STEMMED.includes(design.form)), false, !!traced)];
      if (design.band !== "none") {
        const lip = Math.max(...prof.filter((q) => q.z >= h - 0.5).map((q) => q.r));
        out.push(lipBand(lip, h, METAL_HEX[design.band], R));
      }
      return out;
    }
    case "cutlery": {
      const made = pieceMaterialOf(product, variantId);
      const metal = !made || made === "metal" || made === "mirror";
      const surface: MaterialRef = metal ? { ...metalMaterial(METAL_HEX[design.finish]), shine: design.shine === "matte" ? "matte" : "gloss" } : material;
      return cutleryParts(design.piece, design.line, W, L, surface);
    }
    case "napkin":
      return [...napkinParts(fold, W, L, H, napkinCloth(material, design.weave), design.hem !== "plain"), underneath(W * (fold === "ring" ? 0.9 : 1), L, 1.2)];
    case "ring":
      return ringParts(design.form, R, H, material);
    case "menu":
      if (design.stand === "standing") return [{ shape: "box", w: W, d: 2, h: L, at: vec3(0, 0, 0), tiltDeg: -12, material }];
      return [{ shape: "box", w: W, d: L, h: 2, at: vec3(0, 0, 0), material }];
    case "placemat": {
      const mat = design.weave === "rattan" ? materialRefOf("rattan", fill) : design.weave === "leather" ? materialRefOf("leather", fill) : clothMaterial(fill ?? "#efe9df");
      if (design.form === "round") return [turned(pieceProfile(design, { R, H: 3 })!, mat)];
      if (design.form === "oval") return [{ ...turned(pieceProfile({ ...design, form: "round" }, { R: W / 2, H: 3 })!, mat), scaleY: L / W } as Part];
      return [{ shape: "box", w: W, d: L, h: 3, at: vec3(0, 0, 0), material: mat }];
    }
    default:
      return [{ shape: "box", w: W, d: L, h: Math.max(H, 2), at: vec3(0, 0, 0), material }];
  }
}

/** A piece as a body of its own (the catalog viewer, a piece set out as dressing): its parts. */
export function pieceBuild(product: Product, variantId?: string, swatch?: string): ItemBuild {
  const parts = piecePartsOf(product, variantId, undefined, swatch);
  return { parts, material: parts[0]?.material ?? glassMaterial(), instanced: [], emitters: [] };
}

/** A SET's 3D (EVE-147): one place on a square of white cloth, the diner at its +y edge — the pieces
 *  as the room lays them (settingInstances), a row that cannot be read left out. */
export function setBuild(product: Product, look: (variantId: string) => PieceLook | undefined): ItemBuild {
  const cloth = clothMaterial("#f7f5f1");
  const setting = product.appearance?.setting;
  const W = 700;
  const D = 560;
  const parts: Part[] = [{ shape: "box", w: W, d: D, h: CLOTH_MM, at: vec3(0, 0, 0), bevelMm: 2, material: cloth }];
  if (!setting?.pieces.length) return { parts, material: cloth, instanced: [], emitters: [] };
  // The diner sits at +y, looking up the page (−y): the table's edge 40 mm in from the cloth's.
  const frame: SeatFrame = { origin: { x: 0, y: D / 2 - 40 }, angleDeg: -90 };
  const instanced = settingInstances(setting, [frame], CLOTH_MM, look).map(({ pieceId: _p, place: _q, ...req }) => req);
  return { parts, material: cloth, instanced, emitters: [] };
}

const CLOTH_MM = 4;

/** What nothing is laid on: its far forms need not keep a stack's order (components/scene/scene-forms.ts). */
const LOOSE = new Set(["cutlery", "tableware", "napkin-rings"]);

/** How high what stands on this piece stands above the piece's own base. */
function standOn(product: Product, fold: Fold): number {
  const H = product.dimensions.heightMm || 0;
  switch (product.category) {
    case "plates": {
      // On its well's floor: the last point of its section (lib/catalog/piece-look.ts pieceProfile).
      const design = pieceDesignOf(product);
      const h = design?.kind === "plate" && design.role === "charger" ? Math.min(Math.max(H, 6), 22) : Math.max(H, 8);
      // A plate built from its own traced profile (#85): on THAT profile's well — the last point once
      // the section turns back in from the rim — or on its top when it never does.
      const own = ownProfile(product, 100, h);
      if (own) {
        const rim = own.reduce((best, q, i) => (q.r > own[best].r ? i : best), 0);
        return rim < own.length - 1 ? own[own.length - 1].z : Math.max(...own.map((q) => q.z));
      }
      const prof = design ? pieceProfile(design, { R: 100, H: h }) : null;
      return prof ? prof[prof.length - 1].z : 3;
    }
    case "placemats":
      return 3;
    case "napkins":
      return napkinTop(fold, H);
    default:
      return Math.max(2, H);
  }
}

/** A short, stable name for what a piece is built from — its design, its size, its colour and finish
 *  as resolved for this shade, and its own traced profile (#85: every input piecePartsOf reads). */
function designKey(product: Product, variantId: string, swatch?: string): string {
  const d = product.dimensions ?? { heightMm: 0 };
  const a = product.appearance;
  const text = JSON.stringify([pieceDesignOf(product, hexOf(swatch), variantId), d.diameterMm, d.widthMm, d.depthMm, d.heightMm, a?.material, a?.glass, a?.style?.fill, resolveFinish(a, undefined, ROOT, variantId), a?.revolve]);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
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
    let z = under && below ? zOf(under, depth + 1) + standOn(below.product, under.fold) : 0;
    // A ring goes ROUND the napkin drawn through it: its middle on the napkin's, not standing on top.
    const own = below?.product.category === "napkins" && under?.fold === "ring" ? look(p.variantId)?.product : undefined;
    if (own?.category === "napkin-rings") z = Math.max(0, zOf(under!) + WAIST_AT_MM - (own.dimensions.diameterMm || 50) / 2);
    lift.set(p.id, z);
    return z;
  };
  const kinds = new Map<string, { parts: Part[]; material: MaterialRef; label: string }>();
  const out: PieceInstance[] = [];
  for (const p of setting.pieces) {
    const l = look(p.variantId);
    if (!l) continue;
    // The design is in the key: a row edited in the drawer is a new geometry, not the old one reused.
    const key = `setting:${p.variantId}:${p.fold ?? "flat"}:${l.swatch ?? ""}:${designKey(l.product, p.variantId, l.swatch)}`;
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
        tag: { type: "tableware", label: kind.label, ...(LOOSE.has(l.product.category) ? { loose: true } : {}) },
        castShadow: false,
        at: transform(vec3(at.x, at.y, z), pieceRotation(f, p)),
        pieceId: p.id,
        place,
      });
    });
  }
  return out;
}
