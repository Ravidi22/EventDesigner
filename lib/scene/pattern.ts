// A surface's PATTERN as arithmetic (the item editor round; spec docs/superpowers/specs/
// 2026-11-29-item-editor-parts-and-finishes-design.md §6.3): how big one repeat is, the bands a
// stripe is made of, which way it runs, and how a pattern is fitted round a turned part so the seam
// falls between two repeats. Pure — no three, no DOM: the viewer's texture generator
// (components/scene/scene-materials.ts fabricTexture) draws from these numbers, and
// `check:scene-pattern` holds them under Node.
//
// A pattern is laid at REAL size: a 3 cm stripe is 3 cm on a stool and on a 3 m drum, because every
// geometry's UVs are metres (scene-geometry.ts) and a texture repeats MM_PER_M / its repeat.
//
// A pattern's colours may be the finish model's two WORDS (lib/catalog/finish.ts): PATTERN_TONE —
// the surface's own colour — and PATTERN_DARKER — a darker cut of it, today's weave's second colour
// when the row named none. They are resolved HERE, against the surface's base colour, so a texture
// never receives a word (controller ruling R13).
import { isCraft, PATTERN_DARKER, PATTERN_TONE, type CraftPattern, type PatternColour } from "@/lib/catalog/finish";
import { craftRepeat } from "./craft";
import type { MaterialRef, Part, ScenePattern } from "./types";

/** A pattern as a reader takes it: any of the scene's patterns, its lists read-only (so a constant
 *  written `as const` is one too). */
type Frozen<T> = T extends unknown ? { readonly [K in keyof T]: T[K] extends readonly (infer U)[] ? readonly U[] : T[K] } : never;
export type PatternIn = Frozen<ScenePattern>;

/** One repeat of each WEAVE, mm — the old viewer's WEAVE_MM, kept to the millimetre so every woven
 *  row looks as it did; a bouclé's is wider, because its loops are scattered and a short repeat showed
 *  as rows of little marks across a seat. */
export const WEAVE_REPEAT_MM = { cane: 24, boucle: 96, basket: 32 } as const;
/** A split-rattan seat's repeat (types.ts BasketPattern `fine`): sixteen strips. */
export const FINE_BASKET_MM = 76;
/** A lattice's diamond (plan 2026-12-11 part shapes 4, C11), mm across, and its bars' width. */
export const LATTICE_REPEAT_MM = 40;
export const LATTICE_BAR_MM = 6;
/** One repeat of a lamp band's cloth print (types.ts ClothPrintPattern), mm: a linen's threads are
 *  LINEN_THREAD_MM apart (a coarse linen or a burlap, as the photo of Sami 034 shows them). */
export const CLOTH_PRINT_REPEAT_MM = { linen: 128, floral: 256, crinkle: 96, velvet: 240 } as const;
export const LINEN_THREAD_MM = 1.6;
/** A fringe's repeat across, mm (types.ts FringePattern): wide enough that its clumps and its ragged
 *  hem never read as a repeat; its strands are FRINGE_STRAND_MM apart. */
export const FRINGE_REPEAT_MM = 96;
export const FRINGE_STRAND_MM = 1.5;
/** …and of twisted cords (`cords`), each this thick. */
export const CORD_REPEAT_MM = 210;
export const CORD_MM = 6;

/** A bistro twill (types.ts TwillPattern): each light strand floats over TWILL_OVER warps and under as
 *  many, stepped one warp a row, so the weave repeats every TWILL_PERIOD rows along v — the photo of
 *  Kiss 003 (RV1): a wide float, a narrower, a short one, then the next V down the back's middle. */
export const TWILL_OVER = 3;
export const TWILL_PERIOD = 2 * TWILL_OVER;

/** A twill's repeat across, mm: its span rounded up to a whole number of warp pairs, so a warp's
 *  cell ends exactly on both mirror lines (u = 0 and the span's middle). */
export function twillSpan(p: { readonly unitMm: number; readonly spanMm: number }): number {
  const unit = p.unitMm > 0 ? p.unitMm : 1;
  return 2 * unit * Math.max(1, Math.ceil(p.spanMm / (2 * unit)));
}

/** Whether the light strand rides over warp `cell` (0 from the span's left edge) in row `row` (0 from
 *  the repeat's top edge, as the canvas is drawn) of a twill whose span holds `cells` warps: the warp
 *  counted out from the nearer mirror line, plus the row, every TWILL_PERIOD — so going down a row the
 *  float steps one warp IN toward the mirror line, and the diagonals close into a V pointing down the
 *  canvas (toward low v: the canvas is laid with its top at v's high end). */
export function twillOver(cell: number, row: number, cells: number): boolean {
  const half = cells / 2;
  const c = ((cell % cells) + cells) % cells;
  const out = c < half ? c : cells - 1 - c;
  return (((out + row) % TWILL_PERIOD) + TWILL_PERIOD) % TWILL_PERIOD < TWILL_OVER;
}

/** `hex` moved `t` of the way toward `toward` — surface-fill.tsx's own mix, so a joint is darkened
 *  the way the plan darkens it. Lowercase out; anything that is no #rrggbb comes back as it was. */
export function tint(hex: string, toward: string, t: number): string {
  const p = (h: string) => (/^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : null);
  const a = p(hex);
  const b = p(toward);
  if (!a || !b) return hex;
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** PATTERN_DARKER's colour: the base 35% of the way to black — the cut the room's weaves have always
 *  used for their second colour when the row named none. */
export const darkerOf = (base: string): string => tint(base, "#000000", 0.35);

/** A pattern colour as a colour: PATTERN_TONE is `base`, PATTERN_DARKER its darker cut, a hex is
 *  itself. */
export function patternColour(c: PatternColour | string, base: string): string {
  if (c === PATTERN_TONE) return base;
  if (c === PATTERN_DARKER) return darkerOf(base);
  return c;
}

/** The two colours of a two-colour weave (cane, basket, lattice): `colour` when the pattern names one, else
 *  the darker cut of the base — today's `weaveColour ?? darker`. */
export const weaveSecond = (p: { readonly colour?: string }, base: string): string => (p.colour ? patternColour(p.colour, base) : darkerOf(base));

/** One repeat of the pattern, mm: the canvas the viewer draws and the size it repeats at. Stripes —
 *  their widths summed, square; checks — two squares each way; a chevron — its size by two thirds of
 *  it (today's 60 × 40); dots — a dot and its gap; the weaves — today's; a photo — its tile. */
export function patternRepeat(p: PatternIn): { wMm: number; hMm: number } {
  switch (p.kind) {
    case "stripes": {
      const w = p.widthsMm.reduce((a, b) => a + b, 0);
      return { wMm: w, hMm: w };
    }
    case "checks":
      return { wMm: 2 * p.sizeMm, hMm: 2 * p.sizeMm };
    case "chevron":
      return { wMm: p.sizeMm, hMm: (p.sizeMm * 2) / 3 };
    case "dots":
      return { wMm: p.dotMm + p.gapMm, hMm: p.dotMm + p.gapMm };
    case "cane": {
      const w = "pitchMm" in p && p.pitchMm ? p.pitchMm * 2 : WEAVE_REPEAT_MM.cane;
      return { wMm: w, hMm: w };
    }
    case "cord":
      return { wMm: p.mm * 6, hMm: p.mm * 6 };
    case "boucle":
    case "basket":
      if (p.kind === "basket" && p.fine) return { wMm: FINE_BASKET_MM, hMm: FINE_BASKET_MM };
      return { wMm: WEAVE_REPEAT_MM[p.kind], hMm: WEAVE_REPEAT_MM[p.kind] };
    case "lattice":
      return { wMm: LATTICE_REPEAT_MM, hMm: LATTICE_REPEAT_MM };
    case "pierced":
      return { wMm: p.pitchMm, hMm: p.pitchMm };
    case "twill":
      return { wMm: twillSpan(p), hMm: p.rowMm * TWILL_PERIOD };
    case "linen":
    case "floral":
    case "crinkle":
    case "velvet":
      return { wMm: CLOTH_PRINT_REPEAT_MM[p.kind], hMm: CLOTH_PRINT_REPEAT_MM[p.kind] };
    case "fringe":
      return { wMm: p.cords ? CORD_REPEAT_MM : FRINGE_REPEAT_MM, hMm: p.lengthMm > 0 ? p.lengthMm : 100 };
    case "image":
      return { wMm: p.tileMm, hMm: p.tileMm };
    case "weave":
    case "openwork":
    case "vitrage":
    case "vines":
    case "worn":
    case "pleats":
    case "chased":
    case "grain":
    case "marbled":
    case "plume":
    case "quilted":
    case "brushed":
      return craftRepeat(p as CraftPattern);
  }
}

/** A stripe pattern's bands across one repeat, in order, each in its colour — the words resolved
 *  against `base` (absent = the words are handed back as they are, for a caller that only measures).
 *  Any other kind has none. */
export function stripeBands(p: PatternIn, base?: string): { colour: string; fromMm: number; toMm: number }[] {
  if (p.kind !== "stripes") return [];
  const out: { colour: string; fromMm: number; toMm: number }[] = [];
  let at = 0;
  p.widthsMm.forEach((w, i) => {
    const c = p.colours[i] ?? p.colours[p.colours.length - 1];
    out.push({ colour: base === undefined ? c : patternColour(c, base), fromMm: at, toMm: at + w });
    at += w;
  });
  return out;
}

/**
 * The angle, degrees, a pattern's texture is turned on its part — the pattern direction rule, the one
 * place that says which of u/v carries a stripe. A texture's stripes are drawn as lines along its v
 * (components/scene/scene-materials.ts fabricTexture), and every part's v runs ALONG it as the item
 * stands (components/scene/scene-geometry.ts, pinned by check:scene-geometry): up a standing turned
 * part, front to back on a horizontal face (a seat's top, a cap, a box's top), along a lying rod. So:
 *   - `along` = 0: the lines run along the part — a drum's gores, front to back on a seat, along a rod;
 *   - `around` = 90: the lines run across — rings round a drum or a rod, side to side on a seat;
 *   - a number: degrees turned from `along`, measured on the face;
 *   - a photo by its own rotation; the weaves, checks and dots have no direction.
 * The same words on every part: the frame is in the UVs, never here.
 */
export function patternAngle(p: PatternIn): number {
  switch (p.kind) {
    case "stripes":
    case "chevron":
      return p.direction === "along" ? 0 : p.direction === "around" ? 90 : p.direction;
    case "image":
      return p.rotationDeg;
    default:
      return 0;
  }
}

/**
 * The pattern fitted round a turned part `circumferenceMm` round: a stripe or a chevron running
 * `along` (vertical gores) scaled so a WHOLE number of repeats (at least one) goes round, so the
 * lathe's seam falls between two repeats. The nearest whole number, so a stripe moves by at most half
 * a repeat's share. Anything else — bands round it, an angle, a photo, the weaves — comes back as it
 * was (the same object). A copy: the stored pattern is never touched (the copy's widths are no longer
 * the literals a constant was written with).
 */
export function fitAround<P extends PatternIn>(p: P, circumferenceMm: number): P {
  if (!(circumferenceMm > 0) || !Number.isFinite(circumferenceMm)) return p;
  const craft = isCraft(p);
  if (!craft && p.kind !== "stripes" && p.kind !== "chevron") return p;
  if (!craft && (p as { direction: unknown }).direction !== "along") return p;
  const repeat = patternRepeat(p).wMm;
  if (!(repeat > 0)) return p;
  const n = Math.max(1, Math.round(circumferenceMm / repeat));
  const k = circumferenceMm / (n * repeat);
  if (k === 1) return p;
  if (p.kind === "stripes") return { ...p, widthsMm: p.widthsMm.map((w) => w * k) } as P;
  return { ...p, sizeMm: (p as { sizeMm: number }).sizeMm * k } as P;
}

/**
 * A surface turned round `profile` (a lathe's, mm — bottom to top) with its pattern fitted round it:
 * the lathe's u runs once round its WIDEST circle (components/scene/scene-geometry.ts latheGeometry),
 * so `fitAround` at 2π·rMax puts the seam between two repeats. The same ref when there is nothing to
 * fit (no pattern, or one fitAround leaves as it is) — a copy otherwise; the stored pattern is never
 * touched.
 */
export function fittedRound(ref: MaterialRef, profile: readonly { r: number }[]): MaterialRef {
  const p = ref.pattern;
  if (!p) return ref;
  const fit = fitAround(p, 2 * Math.PI * Math.max(0, ...profile.map((q) => q.r)));
  return fit === p ? ref : { ...ref, pattern: fit };
}

/**
 * A part with its pattern fitted round it when it is TURNED (a lathe in a surface of its own —
 * fittedRound): the one fitting a lamp's shade, a candlestick's body, a chandelier's column and a
 * vessel's walls all go through. Anything else — a flat part, a part drawn in its body's surface, a
 * surface with nothing to fit — is the same part back; a copy otherwise, the part handed in untouched.
 */
export function fittedPart<P extends Part>(part: P): P {
  if (part.shape !== "lathe" || !part.material?.pattern) return part;
  const material = fittedRound(part.material, part.profile);
  return material === part.material ? part : { ...part, material };
}

/**
 * A part fitted as it is DRAWN: in its own surface (fittedPart), or — a part with none of its own —
 * in `surface`, the build's, which it would otherwise wear unfitted (a holder beside the first, a
 * shape of the element model's, a wall in the build's own stuff): it then carries the fitted surface
 * itself. The same part back when nothing is fitted, so a build with no pattern is untouched.
 */
export function fittedIn<P extends Part>(part: P, surface: MaterialRef): P {
  if (part.material) return fittedPart(part);
  const fitted = fittedPart({ ...part, material: surface });
  return fitted.material === surface ? part : fitted;
}
