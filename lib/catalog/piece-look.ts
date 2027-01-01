// A SETTING PIECE'S DESIGN (EVE-147, spec docs/superpowers/specs/2026-12-18-table-setting-pieces-design.md
// §2): the few choices that make a plate THAT plate — its role, its rim, its band, its pattern, its
// finish — and the pictures every surface takes from them: the side profile a plate or a glass is
// turned from, and the outline a fork or a knife is cut from (the same outline on the plan and as the
// 3D extrude). One description, every picture derived; nothing is drawn twice by hand.
//
// Stored as `MapAppearance.piece` — only what was chosen. ABSENT (or a value this module does not
// know) = derived from what the row already says (its size, its name, its colour, its material), so
// every row keeps its look until it is edited. Pure: no scene, no React, no suppliers.
import type { Point } from "../design-document/types";
import type { Product } from "./types";
import { cleanFinish, resolveFinish, type Finish } from "./finish";
import { ROOT } from "./part-registry";

export type PieceKind = "plate" | "glass" | "cutlery" | "napkin" | "ring" | "menu" | "placemat";

const KIND_OF: Record<string, PieceKind> = {
  plates: "plate",
  tableware: "glass",
  cutlery: "cutlery",
  napkins: "napkin",
  "napkin-rings": "ring",
  menus: "menu",
  placemats: "placemat",
};

/** Which kind of piece a row of this category is; null = not a setting piece. */
export function pieceKindOf(category: string | undefined): PieceKind | null {
  return (category && KIND_OF[category]) || null;
}

// ── the choices ─────────────────────────────────────────────────────────────────────────────────────

export const PLATE_ROLES = ["charger", "dinner", "side", "dessert", "bowl"] as const;
export const PLATE_SHAPES = ["round", "square"] as const;
export const PLATE_RIMS = ["plain", "scalloped", "beaded", "wide"] as const;
export const BANDS = ["none", "gold", "silver", "black"] as const;
export const PLATE_PATTERNS = ["none", "marble", "lines", "floral", "image"] as const;
export const SURFACES = ["gloss", "satin", "matte"] as const;
export const GLASS_FORMS = ["water", "wine", "flute", "coupe", "tumbler", "highball"] as const;
export const GLASS_BANDS = ["none", "gold", "silver"] as const;
export const CUTLERY_PIECES = ["fork", "knife", "spoon", "dessert-spoon", "dessert-fork", "butter-knife"] as const;
export const CUTLERY_LINES = ["classic", "modern", "bistro"] as const;
export const METALS = ["silver", "gold", "black", "rose-gold"] as const;
export const SHINES = ["gloss", "matte"] as const;
export const HEMS = ["plain", "stitched", "fringe"] as const;
export const WEAVES = ["linen", "cotton", "satin", "velvet"] as const;
export const RING_FORMS = ["band", "beaded", "knot", "leaf"] as const;
export const MENU_BORDERS = ["none", "gold", "silver"] as const;
export const MENU_STANDS = ["flat", "standing"] as const;
export const MAT_FORMS = ["round", "oval", "rect"] as const;
export const MAT_WEAVES = ["rattan", "linen", "leather"] as const;

export type PlateRole = (typeof PLATE_ROLES)[number];
export type PlateShape = (typeof PLATE_SHAPES)[number];
export type PlateRim = (typeof PLATE_RIMS)[number];
export type Band = (typeof BANDS)[number];
export type PlatePattern = (typeof PLATE_PATTERNS)[number];
export type Surface = (typeof SURFACES)[number];
export type GlassForm = (typeof GLASS_FORMS)[number];
export type GlassBand = (typeof GLASS_BANDS)[number];
export type CutleryPiece = (typeof CUTLERY_PIECES)[number];
export type CutleryLine = (typeof CUTLERY_LINES)[number];
export type MetalFinish = (typeof METALS)[number];
export type Shine = (typeof SHINES)[number];
export type Hem = (typeof HEMS)[number];
export type Weave = (typeof WEAVES)[number];
export type RingForm = (typeof RING_FORMS)[number];
export type MenuBorder = (typeof MENU_BORDERS)[number];
export type MenuStand = (typeof MENU_STANDS)[number];
export type MatForm = (typeof MAT_FORMS)[number];
export type MatWeave = (typeof MAT_WEAVES)[number];

export interface PlateDesign {
  kind: "plate";
  role: PlateRole;
  shape: PlateShape;
  rim: PlateRim;
  band: Band;
  pattern: PlatePattern;
  /** The designer's own picture for `pattern: "image"` — an upload through lib/files/. */
  patternImage?: string;
  finish: Surface;
}
export interface GlassDesign {
  kind: "glass";
  form: GlassForm;
  band: GlassBand;
}
export interface CutleryDesign {
  kind: "cutlery";
  piece: CutleryPiece;
  line: CutleryLine;
  finish: MetalFinish;
  shine: Shine;
}
export interface NapkinDesign {
  kind: "napkin";
  hem: Hem;
  weave: Weave;
}
export interface RingDesign {
  kind: "ring";
  form: RingForm;
}
export interface MenuDesign {
  kind: "menu";
  border: MenuBorder;
  stand: MenuStand;
}
export interface PlacematDesign {
  kind: "placemat";
  form: MatForm;
  weave: MatWeave;
}
export type PieceDesign = PlateDesign | GlassDesign | CutleryDesign | NapkinDesign | RingDesign | MenuDesign | PlacematDesign;

/** Each kind's fields and the values each may take — what the cleaner keeps (key order = the form's). */
const FIELDS: Record<PieceKind, Record<string, readonly string[]>> = {
  plate: { role: PLATE_ROLES, shape: PLATE_SHAPES, rim: PLATE_RIMS, band: BANDS, pattern: PLATE_PATTERNS, finish: SURFACES },
  glass: { form: GLASS_FORMS, band: GLASS_BANDS },
  cutlery: { piece: CUTLERY_PIECES, line: CUTLERY_LINES, finish: METALS, shine: SHINES },
  napkin: { hem: HEMS, weave: WEAVES },
  ring: { form: RING_FORMS },
  menu: { border: MENU_BORDERS, stand: MENU_STANDS },
  placemat: { form: MAT_FORMS, weave: MAT_WEAVES },
};

/** The fields a kind's form offers, in order, with their values. */
export function pieceFields(kind: PieceKind): Record<string, readonly string[]> {
  return FIELDS[kind];
}

// ── metal finishes ──────────────────────────────────────────────────────────────────────────────────

/** Each finish's colour — lib/catalog/material.ts METAL_FINISHES, by name. */
export const METAL_HEX: Record<MetalFinish, string> = { silver: "#c0c4c8", gold: "#c9a24a", black: "#2b2b2e", "rose-gold": "#c99a86" };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The finish nearest a colour; undefined for no colour. */
export function metalOf(hex: string | undefined): MetalFinish | undefined {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return undefined;
  const [r, g, b] = rgb(hex);
  let best: MetalFinish | undefined;
  let dist = Infinity;
  for (const m of METALS) {
    const [R, G, B] = rgb(METAL_HEX[m]);
    const d = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2;
    if (d < dist) {
      dist = d;
      best = m;
    }
  }
  // A shade far from every metal (a wooden or a white handle) is no metal: the finish stands (#85).
  return dist <= METAL_REACH ** 2 ? best : undefined;
}

/** How far (RGB distance) a shade may be from a metal and still read as it: pure black (75 from the
 *  black metal) is; a white (102 from silver) or a wood brown (100 from gold) is not. */
const METAL_REACH = 85;

/** What a piece is made of: the item's finish (the new vocabulary the item editor writes, the old
 *  `material` read under it — lib/catalog/finish.ts resolveFinish), in the shade `variantId`. */
export function pieceMaterialOf(product: Product, variantId?: string): string | undefined {
  return resolveFinish(product.appearance, undefined, ROOT, variantId).material ?? product.appearance?.material;
}

// ── cleaning ────────────────────────────────────────────────────────────────────────────────────────

const PICTURE_URL = /^(https:\/\/|http:\/\/localhost[:/]|\/api\/files\/)[^\s"'<>]{1,2000}$/;

/** A design as a browser sent it, kept to the known fields and values of its category's kind (in the
 *  order sent); undefined when nothing is left — or the category has no pieces. */
export function cleanPieceDesign(category: string | undefined, v: unknown): Record<string, unknown> | undefined {
  const kind = pieceKindOf(category);
  if (!kind || !v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const fields = FIELDS[kind];
  const out: Record<string, unknown> = {};
  for (const [k, value] of Object.entries(v as Record<string, unknown>)) {
    if (k === "patternImage") {
      if (kind === "plate" && typeof value === "string" && PICTURE_URL.test(value)) out[k] = value;
      continue;
    }
    // Own keys only: "constructor" or "__proto__" names a built-in of every object, never a field.
    if (Object.hasOwn(fields, k) && fields[k].includes(value as string)) out[k] = value;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Whether the row CHOSE a design: what the cleaner keeps of its stored piece, never a truthy `{}`. */
export function hasChosenPieceDesign(p: Pick<Product, "category" | "appearance">): boolean {
  return !!cleanPieceDesign(p.category, p.appearance?.piece);
}

/** A row as a browser sent it, its piece design made safe — dropped when nothing of it survives. */
export function withCleanPieceDesign(p: Product): Product {
  if (!p.appearance || !("piece" in p.appearance)) return p;
  const { piece, ...rest } = p.appearance;
  const clean = cleanPieceDesign(p.category, piece);
  return { ...p, appearance: clean ? { ...rest, piece: clean } : rest };
}

// ── derived ─────────────────────────────────────────────────────────────────────────────────────────

const has = (name: string, ...words: string[]) => words.some((w) => name.includes(w));

function derived(kind: PieceKind, product: Product): PieceDesign {
  const d = product.dimensions ?? { heightMm: 0 };
  const name = product.name ?? "";
  const material = pieceMaterialOf(product);
  const fill = product.appearance?.style?.fill;
  switch (kind) {
    case "plate": {
      const D = d.diameterMm ?? Math.max(d.widthMm ?? 0, d.depthMm ?? 0);
      const role: PlateRole = has(name, "קערה", "קערית") ? "bowl" : D >= 300 ? "charger" : D >= 240 ? "dinner" : D >= 190 ? "dessert" : "side";
      const shape: PlateShape = !d.diameterMm && d.widthMm && d.depthMm ? "square" : "round";
      return { kind, role, shape, rim: "plain", band: "none", pattern: "none", finish: material === "stone" ? "matte" : "gloss" };
    }
    case "glass": {
      const H = d.heightMm || 0;
      const form: GlassForm = has(name, "שמפני", "פלוט")
        ? "flute"
        : has(name, "קופ")
          ? "coupe"
          : has(name, "יין")
            ? "wine"
            : has(name, "ויסקי", "טמבלר")
              ? "tumbler"
              : has(name, "היי בול", "הייבול", "קוקטייל")
                ? "highball"
                : H > 0 && H <= 120
                  ? "tumbler"
                  : "water";
      return { kind, form, band: "none" };
    }
    case "cutlery": {
      const style = product.appearance?.symbolStyle;
      const piece: CutleryPiece = (CUTLERY_PIECES as readonly string[]).includes(style ?? "")
        ? (style as CutleryPiece)
        : has(name, "מזלג קינוח", "מזלגון")
          ? "dessert-fork"
          : has(name, "סכין חמאה")
            ? "butter-knife"
            : has(name, "מזלג")
              ? "fork"
              : has(name, "סכין")
                ? "knife"
                : has(name, "כפית")
                  ? "dessert-spoon"
                  : has(name, "כף")
                    ? "spoon"
                    : "fork";
      return { kind, piece, line: "classic", finish: metalOf(fill) ?? "silver", shine: "gloss" };
    }
    case "napkin":
      return { kind, hem: "stitched", weave: material === "velvet" ? "velvet" : "linen" };
    case "ring":
      return { kind, form: has(name, "חרוז") ? "beaded" : has(name, "קשר") ? "knot" : has(name, "עלה", "עלים") ? "leaf" : "band" };
    case "menu":
      return { kind, border: "gold", stand: "flat" };
    case "placemat":
      return {
        kind,
        form: d.diameterMm ? "round" : has(name, "אובל", "אליפס") ? "oval" : "rect",
        weave: material === "leather" ? "leather" : material === "linen" || material === "velvet" ? "linen" : "rattan",
      };
  }
}

/**
 * A row's design: what it stores, cleaned, over what it already says. `swatch` is its shade's colour:
 * on cutlery it decides the metal (DECIDE 5 — "the gold cutlery" is a shade), over the stored finish.
 * Null for a row that is not a setting piece.
 */
export function pieceDesignOf(product: Product, swatch?: string, variantId?: string): PieceDesign | null {
  const kind = pieceKindOf(product.category);
  if (!kind) return null;
  const base = derived(kind, product);
  const stored = cleanPieceDesign(product.category, product.appearance?.piece) ?? {};
  const out = { ...base, ...stored } as PieceDesign;
  if (out.kind === "cutlery") out.finish = metalOf(swatch) ?? out.finish;
  if (out.kind === "plate" && out.pattern !== "image") delete out.patternImage;
  // A napkin's shade says its own texture over the row's.
  if (out.kind === "napkin") out.weave = shadeWeave(product, variantId) ?? out.weave;
  return out;
}

/** A napkin's texture as its SHADE stores it — a finish, so the room, the crew's card and the packing
 *  read it where they read any shade's. */
export const WEAVE_FINISH: Record<Weave, Finish> = {
  linen: { material: "linen" },
  cotton: { material: "linen", shine: "matte" },
  satin: { material: "linen", shine: "satin" },
  velvet: { material: "velvet" },
};

/** The texture a shade names for itself; undefined = it says nothing, and the row's stands. */
function shadeWeave(product: Product, variantId: string | undefined): Weave | undefined {
  const own = variantId ? cleanFinish(product.appearance?.shadeFinishes?.[variantId]?.[ROOT]) : undefined;
  if (!own?.material) return undefined;
  return WEAVES.find((w) => WEAVE_FINISH[w].material === own.material && WEAVE_FINISH[w].shine === own.shine);
}

// ── side profiles (mm, floor to top and back to the axis) ───────────────────────────────────────────

type Prof = { r: number; z: number }[];
const scale = (pts: [number, number][], R: number, H: number): Prof => pts.map(([r, z]) => ({ r: r * R, z: z * H }));

/** A plate's section: its foot, its underside up to the lip, then its face back in — the flange, the
 *  well wall and the well floor — to the axis. Fractions of R and H. */
function plateSection(role: PlateRole, rim: PlateRim): [number, number][] {
  if (role === "charger")
    return [
      [0, 0],
      [0.8, 0],
      [0.86, 0.3],
      [0.97, 0.85],
      [1, 1],
      [0.95, 1],
      [0.86, 0.55],
      [0.8, 0.35],
      [0, 0.35],
    ];
  if (role === "bowl")
    return [
      [0, 0],
      [0.45, 0],
      [0.5, 0.1],
      [0.85, 0.6],
      [1, 1],
      [0.95, 1],
      [0.8, 0.62],
      [0.45, 0.22],
      [0, 0.22],
    ];
  // The well's edge: a wide rim is a narrow well.
  const w = rim === "wide" ? 0.5 : 0.62;
  // A foot ring, a flange that rises in one soft curve and a lip of its own thickness; the well dips from it.
  return [
    [0, 0.06],
    [w - 0.12, 0.06],
    [w - 0.1, 0],
    [w - 0.06, 0],
    [w - 0.04, 0.12],
    [w + 0.08, 0.36],
    [0.86, 0.68],
    [0.97, 0.84],
    [1, 0.92],
    [0.99, 1],
    [0.96, 0.99],
    [0.86, 0.86],
    [w + 0.13, 0.66],
    [w + 0.06, 0.52],
    [w + 0.01, 0.36],
    [w - 0.05, 0.3],
    [0, 0.28],
  ];
}

/** A glass's section by its form: the foot out, the stem, the bowl up to the lip, then the inside
 *  down to its floor at the axis — a glass you can see into. Fractions of R (the widest) and H. */
const GLASS: Record<GlassForm, [number, number][]> = {
  water: [
    [0, 0],
    [0.82, 0],
    [0.82, 0.015],
    [0.12, 0.05],
    [0.09, 0.33],
    [0.45, 0.4],
    [0.88, 0.55],
    [1, 0.75],
    [0.95, 1],
    [0.92, 1],
    [0.96, 0.75],
    [0.84, 0.56],
    [0.4, 0.43],
    [0, 0.42],
  ],
  wine: [
    [0, 0],
    [0.85, 0],
    [0.85, 0.015],
    [0.12, 0.05],
    [0.09, 0.42],
    [0.5, 0.5],
    [0.95, 0.66],
    [1, 0.78],
    [0.85, 1],
    [0.82, 1],
    [0.96, 0.78],
    [0.91, 0.66],
    [0.45, 0.53],
    [0, 0.52],
  ],
  flute: [
    [0, 0],
    [1, 0],
    [1, 0.012],
    [0.12, 0.04],
    [0.09, 0.36],
    [0.5, 0.42],
    [0.75, 0.6],
    [0.78, 0.85],
    [0.74, 1],
    [0.71, 1],
    [0.75, 0.85],
    [0.72, 0.6],
    [0.42, 0.45],
    [0, 0.44],
  ],
  coupe: [
    [0, 0],
    [0.65, 0],
    [0.65, 0.015],
    [0.1, 0.05],
    [0.08, 0.55],
    [0.6, 0.65],
    [0.95, 0.8],
    [1, 1],
    [0.97, 1],
    [0.91, 0.82],
    [0.55, 0.7],
    [0, 0.67],
  ],
  tumbler: [
    [0, 0],
    [0.85, 0],
    [0.86, 0.03],
    [0.95, 0.5],
    [1, 1],
    [0.94, 1],
    [0.89, 0.5],
    [0.8, 0.1],
    [0, 0.1],
  ],
  highball: [
    [0, 0],
    [0.92, 0],
    [0.93, 0.03],
    [0.97, 0.5],
    [1, 1],
    [0.95, 1],
    [0.92, 0.5],
    [0.88, 0.08],
    [0, 0.08],
  ],
};

/** The side profile a piece is turned from, in mm: R its widest radius, H its height. Null for a
 *  piece that is not turned (cutlery, a napkin, a ring, a menu, a rectangular mat). */
export function pieceProfile(design: PieceDesign, dims: { R: number; H: number }): Prof | null {
  const R = Number.isFinite(dims.R) && dims.R > 0 ? dims.R : 0;
  const H = Number.isFinite(dims.H) && dims.H > 0 ? dims.H : 0;
  switch (design.kind) {
    case "plate":
      return scale(plateSection(design.role, design.rim), R, H);
    case "glass":
      return scale(GLASS[design.form], R, H);
    case "placemat":
      return design.form === "round"
        ? scale(
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
            R,
            H,
          )
        : null;
    default:
      return null;
  }
}

// ── cutlery outlines (mm, about the middle, the head toward −y) ─────────────────────────────────────

type UV = [number, number];

/** The handle's right side, from the neck (`v0`, its half width `u0`) down to its end at the axis.
 *  `k` = the handle's reference half width as a share of W (a spoon's bowl is wider than its handle). */
export function cutleryHandle(line: CutleryLine, v0: number, u0: number, k: number): UV[] {
  if (line === "modern") {
    const u = 0.17 * k;
    return [
      [Math.max(u0, u), v0],
      [u, v0 + 0.06],
      [u, 0.49],
      [u * 0.6, 0.5],
      [0, 0.5],
    ];
  }
  if (line === "bistro") {
    const a = 0.22 * k;
    const b = 0.32 * k;
    return [
      [Math.max(u0, a), v0],
      [a, v0 + 0.08],
      [b, 0.4],
      [b * 0.9, 0.47],
      [b * 0.5, 0.495],
      [0, 0.5],
    ];
  }
  // classic: a waisted neck, a handle that widens to a rounded end
  const n = 0.12 * k;
  const w = 0.36 * k;
  return [
    [Math.max(u0, n), v0],
    [n, v0 + 0.06],
    [w * 0.72, 0.22],
    [w, 0.38],
    [w * 0.92, 0.45],
    [w * 0.6, 0.49],
    [0, 0.5],
  ];
}

/** A symmetric outline from its right side (axis to axis), mirrored. */
function mirrored(right: UV[]): UV[] {
  const left = right
    .slice(1, -1)
    .reverse()
    .map(([u, v]): UV => [-u, v]);
  return [...right, ...left];
}

/** A fork's head: `n` tines across the whole width, `len` long. Right side, starting at the axis. */
function forkHead(n: number, len: number): UV[] {
  const t = n === 4 ? 0.16 : 0.22; // a tine's width
  const s = (1 - n * t) / (n - 1); // a gap's
  const out: UV[] = [];
  const g = -0.5 + len; // a gap's floor
  // Each tine's [left, right] edge, left to right across [-0.5, 0.5].
  const tines = Array.from({ length: n }, (_, i) => -0.5 + i * (t + s)).map((a): [number, number] => [a, a + t]);
  const right = tines.filter(([, b]) => b > 1e-9);
  if (n % 2 === 0) out.push([0, g]);
  for (const [a, b] of right) {
    const lo = Math.max(a, 0);
    const mid = (a + b) / 2;
    if (lo > 0) out.push([lo, g]);
    if (mid > 1e-9) out.push([lo, -0.47]);
    out.push([Math.max(mid, 0), -0.5]);
    out.push([b, -0.47]);
    if (b < 0.5 - 1e-9) out.push([b, g]);
  }
  out.push([0.5, -0.5 + len + 0.06], [0.4, -0.5 + len + 0.13]);
  return out;
}

/** A spoon's bowl: an egg, widest a little toward the handle. Right side from the axis tip. */
function spoonBowl(len: number): UV[] {
  const out: UV[] = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI; // 0 at the tip, π at the neck
    const v = -0.5 + (len * (1 - Math.cos(a))) / 2;
    const u = 0.5 * Math.sin(a) * (i < steps / 2 ? 0.96 : 1);
    if (i === steps) break;
    out.push([u, v]);
  }
  return out;
}

/** A knife's (asymmetric) outline: the cutting edge on the −x side (toward the plate when it lies at
 *  the plate's right), the spine curving to the tip on +x. */
function knife(line: CutleryLine, butter: boolean, k: number): UV[] {
  const bladeEnd = butter ? -0.08 : 0.0;
  const hand = cutleryHandle(line, bladeEnd + 0.03, 0.2 * k, k);
  const right: UV[] = butter
    ? [
        [0.0, -0.5],
        [0.3, -0.47],
        [0.42, -0.38],
        [0.42, bladeEnd],
      ]
    : [
        [0.1, -0.5],
        [0.34, -0.44],
        [0.42, -0.3],
        [0.42, bladeEnd],
      ];
  const handRight = hand.slice(0, -1);
  const handLeft = hand
    .slice(0, -1)
    .reverse()
    .map(([u, v]): UV => [-u, v]);
  const left: UV[] = butter
    ? [
        [-0.4, bladeEnd],
        [-0.4, -0.4],
        [-0.25, -0.48],
      ]
    : [
        [-0.42, bladeEnd],
        [-0.42, -0.46],
        [-0.25, -0.49],
      ];
  return [...right, ...handRight, [0, 0.5], ...handLeft, ...left];
}

/** A piece of cutlery's outline, seen from above, in mm about its middle — W across its widest, L
 *  long, its head toward −y (away from the diner). The plan draws it; the room extrudes it. */
export function cutleryOutline(piece: CutleryPiece, line: CutleryLine, W: number, L: number): Point[] {
  const w = Number.isFinite(W) && W > 0 ? W : 25;
  const l = Number.isFinite(L) && L > 0 ? L : 200;
  // The handle is sized by a fork's width, so a spoon's wide bowl does not make a wide handle.
  const k = Math.min(1, 25 / w);
  let uv: UV[];
  switch (piece) {
    case "fork":
    case "dessert-fork": {
      const head = forkHead(piece === "fork" ? 4 : 3, 0.2);
      uv = mirrored([...head, ...cutleryHandle(line, -0.05, 0.12 * k, k)]);
      break;
    }
    case "spoon":
    case "dessert-spoon": {
      const bowl = piece === "spoon" ? 0.34 : 0.3;
      uv = mirrored([...spoonBowl(bowl), ...cutleryHandle(line, -0.5 + bowl + 0.04, 0.1 * k, k)]);
      break;
    }
    case "knife":
    case "butter-knife":
      uv = knife(line, piece === "butter-knife", k);
      break;
  }
  return uv.map(([u, v]) => ({ x: u * w, y: v * l }));
}
