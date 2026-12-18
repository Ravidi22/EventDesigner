// A PART'S OWN SIZE (plan docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md Task 1; spec
// docs/superpowers/specs/2026-12-08-part-shapes-design.md §2): what a part of a product's picture is
// sized to, by its part key — `MapAppearance.sizes`. What was TYPED, in mm; absent = as built, to the
// digit. A turned part holds its height and widest diameter as the editor shows it; a rod (an arm) holds
// where the end of its longest run stands, out along its bearing (reach) and up from its start (rise).
// Which fields a key keeps follows its form kind (lib/catalog/part-registry.ts PartDef.form), exactly as
// `cleanForms` does for the shape. A candlestick's candles are the exception (S6): their size stays
// `MapAppearance.candles` (CandleSpec), so `sizes` never holds them there.
//
// A browser chose what a saved row holds, so it is cleaned on save (lib/catalog/actions.ts) and on read:
// `cleanSizes`. Pure: no React, no three, no price. Run: npm run check:part-sizes
import { formOf, fromTopOf, type PartKey } from "./part-registry";
import type { SymbolKind } from "./symbols";
import type { MapAppearance } from "./types";

/** One part's typed size. Each key keeps only the fields of its own kind (`cleanSizes`). */
export interface PartSize {
  /** Turned: the height of the part as the editor shows it (its first stack, as drawn). */
  heightMm?: number;
  /** Turned: its widest diameter as drawn. */
  diameterMm?: number;
  /** Rod: where the END of its longest arm stands, in the arm's frame — out along its bearing… */
  reachMm?: number;
  /** …and up from its start (negative = down). */
  riseMm?: number;
  /** Shell (Plan 5, W12): the ⌀ at its top and at its bottom as drawn (a lampshade's "⌀ 22 → 40"). A
   *  globe takes `diameterMm` (its widest) instead; a skirt its `heightMm` (its length) alone. */
  topDiameterMm?: number;
  bottomDiameterMm?: number;
}

/** What each field may hold, in mm: [lowest, highest]. A height and a rise are heights — whole ס״מ, so
 *  stored to 10 mm; a diameter and a reach keep one decimal of ס״מ, so stored to 1 mm (S5). */
export const SIZE_HEIGHT_MM: readonly [number, number] = [10, 5000];
export const SIZE_DIAMETER_MM: readonly [number, number] = [2, 5000];
export const SIZE_REACH_MM: readonly [number, number] = [10, 5000];
export const SIZE_RISE_MM: readonly [number, number] = [-5000, 5000];

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Whether part `key`'s size lives in another field: a candlestick's candles are CandleSpec's (S6). A
 *  chandelier's candles have no CandleSpec, so they take `sizes` like any turned part. (A candlestick's
 *  wind guards are sized by CandleSpec too — the candle panel's ⌀ and height — so they take no `sizes`:
 *  `sizeFieldsOf`, plan 2026-12-15 part shapes 5, W12.) */
export function sizedByCandleSpec(kind: SymbolKind | undefined, key: PartKey): boolean {
  return kind === "candlestick" && key === "candles";
}

/** A positive number held to `bounds` and rounded to a multiple of `step` mm — undefined unless it is a
 *  finite number above zero (a size that is no size is dropped, never guessed at). */
function positive(raw: unknown, bounds: readonly [number, number], step: number): number | undefined {
  if (!finite(raw) || raw <= 0) return undefined;
  return Math.round(clamp(raw, bounds[0], bounds[1]) / step) * step;
}

/** The fields part `key` takes, on style `style` (the row's `symbolStyle`): a turned part its height and
 *  ⌀, a rod its reach and rise — except a LANTERN's cup, which takes its ⌀ only (ruling R24: a taller cup
 *  lifted the lantern's roof and candle through its glass, which stays), and a CRYSTAL chandelier's arms,
 *  which take none (ruling R23: their ends carry a tier ring that does not scale with them yet — the arms
 *  ran 131 mm past it). A shell (Plan 5, W12) its height and its ⌀ top and bottom — a chandelier's globes
 *  their height and widest ⌀, a chair's skirt its length (height) alone, a candlestick's wind guards none
 *  (the candle panel's guard ⌀ and height). A vase's body none (the item's own size), its rim its
 *  height alone. None for a key of no turned, rod or shell form, nor for a
 *  candlestick's candles (CandleSpec's — S6). The editor offers these fields alone, and `cleanSizes` keeps these alone — on
 *  save and on read, so the room ignores what a row holds beyond them. */
export function sizeFieldsOf(kind: SymbolKind | undefined, key: PartKey, style?: string): (keyof PartSize)[] {
  const part = formOf(kind, key);
  if (sizedByCandleSpec(kind, key)) return [];
  if (part === "rod") {
    if (kind === "chandelier" && style === "crystal") return [];
    // A part read from the top (a chair's legs — plan 2026-12-16 part shapes 7, G8) takes its reach alone,
    // the splay (פישוק): a rise would lift its feet off the floor; its height is the seat's (G9).
    return fromTopOf(kind, key, style) ? ["reachMm"] : ["reachMm", "riseMm"];
  }
  if (part === "shell") {
    if (kind === "candlestick" && key === "guards") return [];
    if (kind === "chair") return ["heightMm"];
    if (kind === "chandelier" && key === "globes") return ["heightMm", "diameterMm"];
    return ["heightMm", "topDiameterMm", "bottomDiameterMm"];
  }
  if (part !== "turned") return [];
  // A vase (plan 2026-12-16 part shapes 7, G13): its body has no size of its own — the item's ⌀ × height IS
  // its size; its rim (a band round the lip) takes its height alone, grown down from the lip; its foot both.
  if (kind === "vase" && key === "body") return [];
  if (kind === "vase" && key === "rim") return ["heightMm"];
  return kind === "candlestick" && style === "lantern" && key === "cup" ? ["diameterMm"] : ["heightMm", "diameterMm"];
}

/** What a stored map may hold: the TURNED and ROD parts the kind has (any style), each keeping only the
 *  fields it takes on `style` (`sizeFieldsOf`) — turned: height, ⌀; rod: reach, rise; a lantern's cup
 *  its ⌀ alone, a crystal chandelier's arms nothing — each finite, positive where it must be, clamped to its bounds and rounded; every other
 *  key, field and value dropped, a candlestick's candles too (`sizedByCandleSpec`). Undefined when
 *  nothing is left. */
export function cleanSizes(kind: SymbolKind | undefined, raw: unknown, style?: string): Record<PartKey, PartSize> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<PartKey, PartSize> = {};
  for (const [key, value] of Object.entries(raw)) {
    const fields = sizeFieldsOf(kind, key, style);
    if (!isRecord(value) || !fields.length) continue;
    const size: PartSize = {};
    if (fields.includes("heightMm")) {
      const height = positive(value.heightMm, SIZE_HEIGHT_MM, 10);
      if (height !== undefined) size.heightMm = height;
    }
    if (fields.includes("diameterMm")) {
      const diameter = positive(value.diameterMm, SIZE_DIAMETER_MM, 1);
      if (diameter !== undefined) size.diameterMm = diameter;
    }
    if (fields.includes("reachMm")) {
      // A splay (a part read from the top — a chair's legs) may be 0: straight down, splayed legs set
      // upright (plan 2026-12-16 part shapes 7). An arm's reach is 1 cm at least.
      const reach = fromTopOf(kind, key, style) && finite(value.reachMm) && value.reachMm >= 0 && value.reachMm < SIZE_REACH_MM[0] ? Math.round(value.reachMm) : positive(value.reachMm, SIZE_REACH_MM, 1);
      if (reach !== undefined) size.reachMm = reach;
    }
    for (const k of ["topDiameterMm", "bottomDiameterMm"] as const) {
      if (!fields.includes(k)) continue;
      const d = positive(value[k], SIZE_DIAMETER_MM, 1);
      if (d !== undefined) size[k] = d;
    }
    if (fields.includes("riseMm") && finite(value.riseMm)) size.riseMm = Math.round(clamp(value.riseMm, SIZE_RISE_MM[0], SIZE_RISE_MM[1]) / 10) * 10 || 0;
    if (Object.keys(size).length) out[key] = size;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Part `key`'s size on a row, if it has one. */
export function sizeAt(appearance: MapAppearance | undefined, key: PartKey): PartSize | undefined {
  return appearance?.sizes?.[key];
}

/** A new appearance with part `key`'s size set — `null` clears it (back to the part as built), and a
 *  `sizes` left empty is deleted, so a row cleared is byte-equal to one never touched. */
export function patchSize(appearance: MapAppearance, key: PartKey, size: PartSize | null): MapAppearance {
  const sizes = { ...appearance.sizes };
  if (size) sizes[key] = size;
  else delete sizes[key];
  const next: MapAppearance = { ...appearance, sizes };
  if (!Object.keys(sizes).length) delete next.sizes;
  return next;
}

/** An item's outer dimensions in mm, each as far as it is known. */
export interface Dims {
  widthMm?: number;
  depthMm?: number;
  heightMm?: number;
  diameterMm?: number;
}

const cm = (mm: number) => Math.round(mm / 10);

/** "הפריט גדל: קוטר 64 · גובה 63 ס״מ" — what a part's size made of the item, the axes that grew in this
 *  order: קוטר for a round item (its `diameterMm`, else the larger of width and depth), else רוחב · עומק,
 *  then גובה; each in whole ס״מ. Null when nothing grew (an item never shrinks). */
export function growthWords(before: Dims, after: Dims, round: boolean): string | null {
  const across = (d: Dims) => d.diameterMm ?? (d.widthMm !== undefined || d.depthMm !== undefined ? Math.max(d.widthMm ?? 0, d.depthMm ?? 0) : undefined);
  const axes: [string, number | undefined, number | undefined][] = round
    ? [["קוטר", across(before), across(after)]]
    : [["רוחב", before.widthMm, after.widthMm], ["עומק", before.depthMm, after.depthMm]];
  axes.push(["גובה", before.heightMm, after.heightMm]);
  const grew = axes.filter((a): a is [string, number, number] => a[1] !== undefined && a[2] !== undefined && cm(a[2]) > cm(a[1]));
  return grew.length ? `הפריט גדל: ${grew.map(([word, , to]) => `${word} ${cm(to)}`).join(" · ")} ס״מ` : null;
}
