// A TABLECLOTH IN THREE PARTS (EVE-130, Ravid 2026-12-15): the TOP over the table, the קונטור — a
// band round the table's edge, `heightMm` deep (8 cm when first turned on) — and the חצאית, from the
// bottom of the קונטור: it turns IN under the edge, `insetMm` inside the table's outline (75 cm when
// first turned on), then falls STRAIGHT to the floor — a column, room under the edge for the chairs
// (Ravid's review of #97, 2026-12-24: "75 cm in, then straight down"). Each part takes its own colour
// and its own surface.
//
// The קונטור and the חצאית are each turned ON per cloth (`on`), and are OFF unless a row or a plan
// turns them on (Ravid, 2026-12-24: "not on all tables — the default is without קונטור and חצאית"):
// an unset cloth is the plain cloth falling straight from the rim, in the top's fabric, as before
// EVE-130. Turning a part off keeps its typed size and look for when it is turned on again.
//
// Kept on the catalog row (MapAppearance.cloth — "this cloth comes with a gold band") and overridden
// per plan (Placement.cloth), FIELD BY FIELD: a plan's contour colour over the row's, the row's
// height still in force. Absent everywhere = the plain cloth: no קונטור, no חצאית.
//
// A part's PICTURE (`textureImage`, an uploaded file — the built-in surfaces are floors, wood and
// marble, so for a FABRIC the picture is the texture) may be the row's or the plan's. A row's is
// vetted by saveProduct and walked by lib/catalog/appearance-files.ts; a plan's is the first file a
// design document names, vetted by writeDrawing / saveSketch through lib/design-document/files.ts
// (only this studio's own uploads survive a save). `files:rebase` and the account erase already
// reach it (they scan every column, and go by the organisation's prefix).
//
// The OLD contour of a cloth (MapAppearance.border / Placement.border, lib/catalog/border.ts — bands
// at the floor, a fringe) is REPLACED by the קונטור (Ravid, 2026-12-20): a cloth that had one wears
// the קונטור ON, in its colour, where the cloth states neither; its second band and fringe are no
// longer drawn on a cloth. A runner keeps its contour — it is no cloth over a table (isRunner).
//
// GATHERED AND FRINGED (2027-01-02, off a real event's tables): the top may be `gathered` — its fabric
// drawn from the middle of the table to the edge in fine folds, in wedges of its colour and `colour2` —
// and a cord with a FRINGE may run round the table's edge (`fringe`, 10 cm deep when first turned on),
// under the קונטור where there is one. Both are off unless a row or a plan turns them on.
//
// Pure. Self-checked: npm run check:cloth.
import { isTexture, type Texture, type TextureImage, TEXTURE_TILE_RANGE } from "./textures";
import { borderOf, type Border } from "./border";
import type { Product } from "./types";

/** The parts, top to floor. */
export type ClothPart = "top" | "contour" | "fringe" | "skirt";
export const CLOTH_PARTS: readonly ClothPart[] = ["top", "contour", "fringe", "skirt"];

export const CLOTH_PART_LABEL: Record<ClothPart, string> = { top: "משטח", contour: "קונטור", fringe: "פרנזים", skirt: "חצאית" };

/** One part's own look. `texture: "plain"` = a flat colour, even where the row has a surface. */
export interface ClothSurface {
  colour?: string;
  texture?: Texture;
  textureImage?: TextureImage;
}

export interface ClothSpec {
  top?: ClothSurface & { gathered?: boolean; colour2?: string };
  contour?: ClothSurface & { on?: boolean; heightMm?: number };
  /** A cord and its strands: a colour alone, no surface. */
  fringe?: { colour?: string; on?: boolean; heightMm?: number };
  skirt?: ClothSurface & { on?: boolean; insetMm?: number };
}

/** The קונטור's depth and the skirt's inset when a part is turned on with no size typed (EVE-130). */
export const CONTOUR_HEIGHT_MM = 80;
export const SKIRT_INSET_MM = 750;
/** A fringe just turned on: how deep, and the old gold of a passementerie cord. */
export const FRINGE_HEIGHT_MM = 100;
export const FRINGE_MAX_MM = 400;
export const FRINGE_TONE = "#b8935a";
/** The most either may be typed — far past any table, a guard against a typed 0 too many. */
export const CONTOUR_MAX_MM = 1200;
export const SKIRT_INSET_MAX_MM = 3000;

const colourOf = (v: unknown): string | undefined => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : undefined);
const mmIn = (v: unknown, max: number): number | undefined => {
  const n = typeof v === "number" ? v : Number.NaN;
  return Number.isFinite(n) ? Math.round(Math.max(0, Math.min(max, n))) : undefined;
};
const textureOf = (v: unknown): Texture | undefined => (v === "plain" || isTexture(v) ? (v as Texture) : undefined);

function imageOf(v: unknown): TextureImage | undefined {
  if (!v || typeof v !== "object") return undefined;
  const r = v as Record<string, unknown>;
  if (typeof r.url !== "string" || !r.url) return undefined;
  const fit = r.fit === "stretch" ? "stretch" : "tile";
  const tile = fit === "tile" ? mmIn(r.tileMm, TEXTURE_TILE_RANGE.max) : undefined;
  return { url: r.url, fit, ...(tile && tile >= TEXTURE_TILE_RANGE.min ? { tileMm: tile } : {}) };
}

function surfaceOf(raw: unknown, images: boolean): ClothSurface {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: ClothSurface = {};
  const colour = colourOf(r.colour);
  if (colour) out.colour = colour;
  const texture = textureOf(r.texture);
  if (texture) out.texture = texture;
  const image = images ? imageOf(r.textureImage) : undefined;
  if (image) out.textureImage = image;
  return out;
}

const empty = (o: object): boolean => Object.keys(o).length === 0;

/** Two specs (or parts) that say the same thing — compared by value, keys in any order, because a
 *  placement read off the server is a fresh object on every load. */
export function sameCloth(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return (empty((a as object) ?? {}) && empty((b as object) ?? {})) || false;
  const ka = Object.keys(a as object).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b as object).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => {
    const x = (a as Record<string, unknown>)[k];
    const y = (b as Record<string, unknown>)[k];
    return x && typeof x === "object" ? sameCloth(x, y) : x === y;
  });
}

/**
 * A spec as stored, made safe to build from: colours as #rrggbb, surfaces from the known list,
 * whole millimetres held to their range, empty parts gone. `images` false drops any picture (what
 * is never a file's place). `undefined` when nothing is left. WHOSE file a picture is, is not this
 * function's to know: the server's save keeps only the studio's own (lib/design-document/files.ts). The SAME object comes back when it was already clean, so
 * a memoised drawing handed it twice does not redraw.
 */
export function cleanCloth(raw: unknown, images: boolean): ClothSpec | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const out: ClothSpec = {};
  const top: NonNullable<ClothSpec["top"]> = surfaceOf(r.top, images);
  const rawTop = r.top as Record<string, unknown> | undefined;
  if (typeof rawTop?.gathered === "boolean") top.gathered = rawTop.gathered;
  const colour2 = colourOf(rawTop?.colour2);
  if (colour2) top.colour2 = colour2;
  if (!empty(top)) out.top = top;
  const contour: NonNullable<ClothSpec["contour"]> = surfaceOf(r.contour, images);
  const height = mmIn((r.contour as Record<string, unknown> | undefined)?.heightMm, CONTOUR_MAX_MM);
  if (height !== undefined) contour.heightMm = height;
  const contourOn = (r.contour as Record<string, unknown> | undefined)?.on;
  if (typeof contourOn === "boolean") contour.on = contourOn;
  if (!empty(contour)) out.contour = contour;
  const rawFringe = r.fringe as Record<string, unknown> | undefined;
  const fringe: NonNullable<ClothSpec["fringe"]> = {};
  const fringeColour = colourOf(rawFringe?.colour);
  if (fringeColour) fringe.colour = fringeColour;
  const depth = mmIn(rawFringe?.heightMm, FRINGE_MAX_MM);
  if (depth !== undefined) fringe.heightMm = depth;
  if (typeof rawFringe?.on === "boolean") fringe.on = rawFringe.on;
  if (!empty(fringe)) out.fringe = fringe;
  const skirt: NonNullable<ClothSpec["skirt"]> = surfaceOf(r.skirt, images);
  const inset = mmIn((r.skirt as Record<string, unknown> | undefined)?.insetMm, SKIRT_INSET_MAX_MM);
  if (inset !== undefined) skirt.insetMm = inset;
  const skirtOn = (r.skirt as Record<string, unknown> | undefined)?.on;
  if (typeof skirtOn === "boolean") skirt.on = skirtOn;
  if (!empty(skirt)) out.skirt = skirt;
  if (empty(out)) return undefined;
  return sameCloth(out, raw) ? (raw as ClothSpec) : out;
}

/** What one part of a cloth is drawn and built in. No `texture` and no `image` = a flat colour. */
export interface ClothLook {
  colour: string;
  texture?: Texture;
  image?: TextureImage;
}

/** `on` false = the part is not worn (its size and look kept for when it is turned on). */
export interface ClothView {
  /** `colour2` is the other wedges' tone of a gathered top — its own colour again when none is stated. */
  top: ClothLook & { gathered: boolean; colour2: string };
  contour: ClothLook & { on: boolean; heightMm: number };
  fringe: ClothLook & { on: boolean; heightMm: number };
  skirt: ClothLook & { on: boolean; insetMm: number };
}

/** The cloth's own fabric: its shade's swatch, else its row's fill, else `fallback`; the row's
 *  surface (EVE-133's picture, else its built-in texture). Every part starts from this. */
export function clothFabric(product: Pick<Product, "appearance"> | undefined, swatch: string | undefined, fallback: string): ClothLook {
  const colour = colourOf(swatch) ?? colourOf(product?.appearance?.style?.fill) ?? fallback;
  const a = product?.appearance;
  if (a?.textureImage?.url) return { colour, image: a.textureImage };
  if (a?.texture) return { colour, texture: a.texture };
  return { colour };
}

/** One part: the plan's field over the row's over `base` — a stated surface (or "plain") replaces
 *  the one beneath it whole, never mixes with it. */
function lookOf(own: ClothSurface | undefined, row: ClothSurface | undefined, base: ClothLook): ClothLook {
  const colour = own?.colour ?? row?.colour ?? base.colour;
  const surfaced = (s: ClothSurface | undefined) => !!(s && (s.texture || s.textureImage?.url));
  const from = surfaced(own) ? own! : surfaced(row) ? row! : undefined;
  if (!from) return { colour, ...(base.image ? { image: base.image } : {}), ...(base.texture ? { texture: base.texture } : {}) };
  if (from.textureImage?.url) return { colour, image: from.textureImage };
  if (from.texture && from.texture !== "plain") return { colour, texture: from.texture };
  return { colour };
}

/**
 * The parts THIS cloth is drawn and built in. `placement` absent = the row's (a card, the
 * appearance editor). `swatch` is the shade's (Resolved.swatch), `fallback` the colour of a cloth with
 * neither swatch nor fill.
 */
export function clothViewOf(
  placement: { cloth?: ClothSpec; border?: Border | null } | undefined,
  product: Pick<Product, "appearance" | "category"> | undefined,
  swatch: string | undefined,
  fallback: string,
): ClothView {
  const base = clothFabric(product, swatch, fallback);
  const row = cleanCloth(product?.appearance?.cloth, true);
  const own = cleanCloth(placement?.cloth, true);
  // A cloth with the OLD contour wears the קונטור, in that contour's colour, flat — where neither
  // the plan nor the row states one.
  const legacy = borderOf(placement, product as Product | undefined);
  const contourBase: ClothLook = legacy && !own?.contour?.colour && !row?.contour?.colour ? { colour: colourOf(legacy.colour) ?? base.colour } : base;
  const top = lookOf(own?.top, row?.top, base);
  return {
    top: { ...top, gathered: own?.top?.gathered ?? row?.top?.gathered ?? false, colour2: own?.top?.colour2 ?? row?.top?.colour2 ?? top.colour },
    fringe: { colour: own?.fringe?.colour ?? row?.fringe?.colour ?? FRINGE_TONE, on: own?.fringe?.on ?? row?.fringe?.on ?? false, heightMm: own?.fringe?.heightMm ?? row?.fringe?.heightMm ?? FRINGE_HEIGHT_MM },
    contour: {
      ...lookOf(own?.contour, row?.contour, contourBase),
      on: own?.contour?.on ?? row?.contour?.on ?? !!legacy,
      heightMm: own?.contour?.heightMm ?? row?.contour?.heightMm ?? CONTOUR_HEIGHT_MM,
    },
    skirt: { ...lookOf(own?.skirt, row?.skirt, base), on: own?.skirt?.on ?? row?.skirt?.on ?? false, insetMm: own?.skirt?.insetMm ?? row?.skirt?.insetMm ?? SKIRT_INSET_MM },
  };
}

/** The sizes the room builds: the קונטור's depth, the skirt's inset — 0 for a part not worn. */
export function clothBuildSizes(view: ClothView): { contourMm: number; insetMm: number } {
  return { contourMm: view.contour.on ? view.contour.heightMm : 0, insetMm: view.skirt.on ? view.skirt.insetMm : 0 };
}

/** Two looks that draw the same. */
export function sameLook(a: ClothLook, b: ClothLook): boolean {
  return a.colour === b.colour && a.texture === b.texture && a.image?.url === b.image?.url && a.image?.fit === b.image?.fit && a.image?.tileMm === b.image?.tileMm;
}

/** The cloth on the PLAN, from above: the top's colour over the table and its drop, and — when the
 *  קונטור is not the top's own look — the קונטור as a hem in the drop's strip (ClothDrape squeezes it
 *  into that strip, lib/catalog/border.ts clothHem). No second band, no fringe: those were the old
 *  contour's, which the קונטור replaces. */
export function clothPlanLook(view: ClothView): { colour: string; border?: Border } {
  if (!view.contour.on || sameLook(view.top, view.contour) || view.contour.heightMm <= 0) return { colour: view.top.colour };
  return { colour: view.top.colour, border: { widthMm: view.contour.heightMm, colour: view.contour.colour, fringe: false } };
}

/** A patch to one part of a spec: a value sets the field, `null` takes it back to what is beneath (a
 *  plan's: the row's; a row's: the cloth's own fabric and the defaults). Returns the cleaned spec,
 *  `undefined` when nothing is left. */
export function patchCloth(spec: ClothSpec | undefined, part: ClothPart, patch: Record<string, unknown>): ClothSpec | undefined {
  const next: Record<string, Record<string, unknown>> = { ...((spec ?? {}) as Record<string, Record<string, unknown>>) };
  const p: Record<string, unknown> = { ...(next[part] ?? {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete p[k];
    else if (v !== undefined) p[k] = v;
  }
  // A surface replaces the other kind: a built-in texture takes the picture away and back.
  if (patch.texture) delete p.textureImage;
  if (patch.textureImage) delete p.texture;
  next[part] = p;
  return cleanCloth(next, true);
}
