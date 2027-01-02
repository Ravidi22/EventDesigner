// THE FINISH (גימור) — what one part of an item is finished in: its colour, material, shine, pattern,
// relief and whether it is an open frame (2026-11-29, the item editor round; spec docs/superpowers/
// specs/2026-11-29-item-editor-parts-and-finishes-design.md §2.3, DECIDEs 3–7, 24, 26, 29).
//
// Every part of an item (lib/catalog/part-registry.ts — `item` the whole item, a chair's `seat`, a
// lamp's `shade.inside`, a chandelier's `tier:<id>`) may carry one, on the row
// (`MapAppearance.finishes[part]`) and per shade (`shadeFinishes[variantId][part]`). A part with
// nothing of its own is what its PARENT is: resolution walks up the part tree to the root, and at
// every level the shade's answer comes before the row's (DECIDE 24). Colour, material, shine, relief
// and `open` are resolved field by field — a shade may pin the cushion's colour while the row says
// velvet; a pattern is resolved WHOLE — a striped shade's stripes are its own (DECIDE 7).
//
// The OLD fields are read as finishes, UNDER the new ones at every level (the `stairs` →
// `edgeItems` way — the new fields win field by field, the old fill the rest). One level reads, in
// order: the shade's new finish, the row's new finish, then the old fields — the shade's before the
// row's (a half-migrated row's new answers are never overridden by a stale old one):
//   - `pieces[k]` / `shadePieces[v][k]` (lib/catalog/pieces.ts) → part `k`, same key — the old `seat`
//     piece coloured seat AND back; in the tree the back inherits the seat, so `seat → seat` is enough;
//     a candlestick's `shades` reads its old `shade` piece (OLD_PIECE — the one part renamed);
//   - `baseMaterial` (under the first shape's own finish material, `baseShadeFinishes[v]` then
//     `baseFinish`), `shadeMaterials[v]`, `material` (lib/catalog/material.ts) → the root's
//     material, in that order — materialOf(a, v, 0)'s "first shape > shade > product", which is what
//     the chair and table recipes compute today; a part's own material beats all three, because the
//     part's level comes before the root's;
//   - `chair.pattern` + `patternColour` (lib/catalog/chair.ts) → the chair's `seat` pattern (see
//     PATTERN_TONE for the colours it cannot know);
//   - `glass` (lib/catalog/glass.ts) → the root's relief, reaching every part;
//   - a lamp's `trim` and `fringe.colour` (lib/catalog/lamp.ts) → its `trim` and `fringe` colours.
// ./finish-migrate.ts rewrites them as the new fields in one step, every part resolving as before
// (the drawer and the editor migrate before they write, so a row never holds both vocabularies).
//
// `ownFinish` reads ONE level with no walk — for a recipe's own exceptions (a cushion is velvet in the
// seat's colour unless it says otherwise; a fringe falls back to the trim, then the shade).
// `resolveIn` reads a part off a RECORD (finishesFor's — a recipe's `ctx.finishes` — or one written by
// hand) by the same walk and the same fill and tone rules: the one resolver a recipe calls.
//
// A pure model: nothing builds from it yet (the recipes read it in later tasks), so a row that sets
// none of it is built exactly as before. Run: npm run check:finish
import type { MapAppearance } from "./types";
import type { SymbolKind } from "./symbols";
import { isMaterial, type Material } from "./material";
import { glassSpecOf, type GlassSpec } from "./glass";
import { chairDesignOf, type ChairDesign } from "./chair";
import { lampPatch, lampSpecOf } from "./lamp";
import { PIECE_KEYS } from "./pieces";
import { parentOf, partsOf, ROOT, type PartKey } from "./part-registry";

/** מט · סאטן · מבריק — absent = the material's own (DECIDE 6). */
export type Shine = "matte" | "satin" | "gloss";
/** Which way a pattern runs: along a turned part (a drum shade's vertical gores), around it (its
 *  horizontal bands), or an angle in degrees on a flat part (DECIDE 4). */
export type Direction = "along" | "around" | number;

/**
 * A pattern colour: #rrggbb (lowercase), or one of the two words PATTERN_TONE / PATTERN_DARKER — in
 * the type, so whatever draws a pattern must say what it does with them. (The cleaner keeps the
 * words in a stripe's, a check's, a chevron's and a dot pattern's colours, never in a weave's.)
 */
export type PatternColour = `#${string}` | typeof PATTERN_TONE | typeof PATTERN_DARKER;

/** A pattern laid at real size — a 3 cm stripe is 3 cm on a stool and on a 3 m drum — or PLAIN:
 *  the explicit "no pattern here" (controller ruling R20). Plain is a value like any other: a part
 *  that says it stops the walk up the tree (a pattern resolves whole), so a bar chair's skirt can be
 *  plain under a striped seat; it is drawn as no pattern at all (drawnPattern — a surface never
 *  carries it). */
export type Pattern = DrawnPattern | { kind: "plain" };
/** A pattern something is drawn in — every kind but plain. */
export type DrawnPattern =
  | { kind: "stripes"; colours: PatternColour[]; widthsMm: number[]; direction: Direction }
  | { kind: "checks"; colours: [PatternColour, PatternColour]; sizeMm: number }
  | { kind: "chevron"; colours: [PatternColour, PatternColour]; sizeMm: number; direction: Direction }
  | { kind: "dots"; colours: [PatternColour, PatternColour]; dotMm: number; gapMm: number }
  | { kind: "cane" | "boucle"; colour?: PatternColour }
  | { kind: "image"; url: string; tileMm: number; rotationDeg: number }
  | CraftPattern;

/** A CRAFTED surface (2026-12-31, the suppliers' items): how it is made, not only what is printed on it. The shapes
 *  are arithmetic in lib/scene/craft.ts and the viewer gives each its relief, its openings and its light.
 *  - `weave` (קליעה): strands of rattan, bamboo or rope; `sizeMm` is strand to strand, `colour` the strands behind;
 *  - `openwork` (חיתוך במתכת): a motif cut clean through a sheet, so what is lit behind it shows;
 *  - `vitrage` (ויטראז'): coloured panes in lead — ground, petal, scroll, bud, leaf — or plain `tiles`;
 *  - `vines` (ענפים מצוירים): branches painted over the surface, in `colour` — `full`: flowers and leaves on every bit
 *    of it, as blue-and-white porcelain is;
 *  - `worn` (מיושן): the glaze or the lime rubbed through to `colour`, pitted where it is gone;
 *    `colours`: glazes run into one another in broad stains first, as raku is;
 *  - `pleats` (קפלים): knife pleats `sizeMm` wide, up a turned part; `soft`: gathered cloth, each fold its own width;
 *  - `chased` (תבליט): worked in relief — `scrolls` cast or chased leaves and curls, their grooves dark with age;
 *    `hammered` a hammer's dents; `rough` a hewn stone; `pitted` a pale stone full of small dark holes, as travertine is; `cast` garden stone, worn: fine pores, soft stains, paler where it is rubbed;
 *    `acanthus` a running scroll of leaves carved in stone or plaster, a frieze one repeat high; `masks` bearded faces with a garland hung between them, one repeat high; `polished`: its grooves as bright as the rest;
 *  - `grain` (עץ טבעי): one turned piece of wood, its growth rings running round its knots; `across`: lying round the piece;
 *  - `marbled` (זכוכית נוזלית): a film of metal on glass blown out of shape: the room and the lamp inside run through it
 *    in ribbons; `hot` is the lamp's own colour in them;
 *  - `plume` (נוצות): one feather to a repeat, its barbs cut out, the quill up its middle;
 *  - `quilted` (תפרים): padding stitched through, each puff swelling between sunken seams, `sizeMm` seam to seam — in
 *    diamonds, squares or upright channels; `brushed`: in the cloth of `brushed`;
 *  - `brushed` (קטיפה מוברשת): a worn velvet, its pile lying every way in pale veins and darker clouds. */
export type CraftPattern =
  | { kind: "weave"; style: WeaveStyle; sizeMm: number; colour?: PatternColour }
  | { kind: "openwork"; motif: OpenworkMotif; sizeMm: number; glow?: string }
  | { kind: "vitrage"; sizeMm: number; colours: string[]; tiles?: true }
  | { kind: "vines"; sizeMm: number; colour: PatternColour; full?: true }
  | { kind: "worn"; sizeMm: number; colour: PatternColour; colours?: string[] }
  | { kind: "pleats"; sizeMm: number; soft?: true }
  | { kind: "chased"; style: ChasedStyle; sizeMm: number; polished?: true }
  | { kind: "grain"; sizeMm: number; across?: true }
  | { kind: "marbled"; sizeMm: number; hot?: string }
  | { kind: "plume"; sizeMm: number }
  | { kind: "quilted"; style: QuiltStyle; sizeMm: number; brushed?: true }
  | { kind: "brushed"; sizeMm: number };
export const QUILT_STYLES = ["diamonds", "squares", "channels"] as const;
export type QuiltStyle = (typeof QUILT_STYLES)[number];
export const CHASED_STYLES = ["scrolls", "hammered", "rough", "pitted", "cast", "acanthus", "masks"] as const;
export type ChasedStyle = (typeof CHASED_STYLES)[number];
/** The most glazes that run together on one worn pot. */
export const WORN_COLOURS_MAX = 4;
export const WEAVE_STYLES = ["wicker", "open", "hex", "herringbone", "brick", "rope", "braid"] as const;
export type WeaveStyle = (typeof WEAVE_STYLES)[number];
export const OPENWORK_MOTIFS = ["paisley", "ogee", "leaves", "stars", "fret", "dots", "arabesque"] as const;
export type OpenworkMotif = (typeof OPENWORK_MOTIFS)[number];
/** A leaded lamp's glass, in order: ground, petal, scroll, bud, leaf. */
export const VITRAGE_COLOURS = ["#f3dfae", "#fdf6e6", "#d9952f", "#b3202c", "#6f8a4a"];
/** What each crafted surface measures when the row doesn't say, and the least and most it may, mm. */
export const CRAFT_MM: Record<CraftPattern["kind"], { min: number; max: number; usual: number }> = {
  weave: { min: 3, max: 200, usual: 10 },
  openwork: { min: 30, max: 1000, usual: 160 },
  vitrage: { min: 60, max: 1500, usual: 300 },
  vines: { min: 60, max: 1500, usual: 320 },
  worn: { min: 40, max: 1500, usual: 240 },
  pleats: { min: 4, max: 120, usual: 16 },
  chased: { min: 20, max: 600, usual: 90 },
  grain: { min: 60, max: 1500, usual: 260 },
  marbled: { min: 60, max: 3000, usual: 500 },
  plume: { min: 20, max: 400, usual: 60 },
  quilted: { min: 15, max: 400, usual: 60 },
  brushed: { min: 100, max: 1000, usual: 300 },
};
const CRAFTS = Object.keys(CRAFT_MM) as CraftPattern["kind"][];
export const isCraft = (p: { kind: string } | undefined): p is CraftPattern => !!p && (CRAFTS as string[]).includes(p.kind);

/** The pattern a surface is drawn in: `p` — or nothing, for plain (and for none). */
export const drawnPattern = (p: Pattern | undefined): DrawnPattern | undefined => (p && p.kind !== "plain" ? p : undefined);

export interface Finish {
  /** #rrggbb, lowercase. */
  colour?: string;
  material?: Material;
  shine?: Shine;
  pattern?: Pattern;
  /** A glass or crystal body's relief, lip, gold band and lustre — the row-level GlassSpec, now per part. */
  relief?: GlassSpec;
  /** Built as an OPEN frame of ribs and rings (a wire cage, a bamboo pendant) — read on shade-like
   *  parts only, as PieceLook.open was. */
  open?: true;
  /** A solid wood's FINISH, drawn into its grain (supplier 3D QA cycle 4, K1): limed, brushed, washed,
   *  tortoise or figured. Read only where the part is built in solid timber (a chair's wood —
   *  lib/scene/materials.ts dressedIn); absent = the timber as it always was. Per part and per shade,
   *  so one shade of a row may be limed while its black and white shades are not. */
  grain?: Grain;
}

/** The finishes a solid wood is drawn in (components/scene/timber-grain.ts draws each). */
export const GRAINS = ["limed", "brushed", "washed", "tortoise", "figured"] as const;
export type Grain = (typeof GRAINS)[number];
const isGrain = (v: unknown): v is Grain => (GRAINS as readonly unknown[]).includes(v);

/**
 * A pattern colour that means "THIS PART'S OWN COLOUR": the part's resolved finish colour, else the
 * tone the item is built in (the shown shade's swatch). The legacy chair read writes it first in a
 * stripe or a chevron, because the old weave was drawn on the seat in whatever colour the seat was.
 * `resolveFinish` puts the part's colour in its place when the part has one; when it is still here
 * the room reads it as the colour the surface is built in (lib/scene/pattern.ts patternColour). Kept
 * by cleanFinish, so a pattern rewritten from the old fields survives a save.
 */
export const PATTERN_TONE = "tone";
/** A pattern colour that means "a darker cut of the part's colour" — the old weave's second colour
 *  when the row named none (`ChairDesign.patternColour` absent). Never resolved here: the room
 *  darkens the colour it builds the surface in (lib/scene/pattern.ts darkerOf), exactly as it always
 *  did. */
export const PATTERN_DARKER = "darker";

/** Stripes take two to six colours (DECIDE 4). */
export const STRIPE_COLOURS = { min: 2, max: 6 };
/** A stripe's width, mm. */
export const STRIPE_MM = { min: 2, max: 500 };
/** A fabric photo's repeat, mm — never so small a texture turns to sub-pixel noise. */
export const PATTERN_TILE_MM = { min: 20, max: 5000 };
/** The old chair weave's stripe and chevron sizes, mm. */
export const LEGACY_STRIPE_MM = 45;
export const LEGACY_CHEVRON_MM = 60;

export const SHINES: Shine[] = ["matte", "satin", "gloss"];
export const SHINE_LABEL: Record<Shine, string> = { matte: "מט", satin: "סאטן", gloss: "מבריק" };

const HEX = /^#[0-9a-fA-F]{6}$/;
const URL_OK = /^(https?:\/\/|\/)\S+$/;

const hexOf = (v: unknown): `#${string}` | undefined => (typeof v === "string" && HEX.test(v) ? (v.toLowerCase() as `#${string}`) : undefined);
const patternColourOf = (v: unknown): PatternColour | undefined => hexOf(v) ?? (v === PATTERN_TONE || v === PATTERN_DARKER ? v : undefined);
const num = (v: unknown, lo: number, hi: number, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : fallback);
const turnOf = (v: number): number => ((Math.round(v) % 360) + 360) % 360;
const directionOf = (v: unknown): Direction => (v === "along" || v === "around" ? v : typeof v === "number" && Number.isFinite(v) ? turnOf(v) : "along");
/** Two colours both valid, else nothing. */
const pairOf = (v: unknown): [PatternColour, PatternColour] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const [a, b] = [patternColourOf(v[0]), patternColourOf(v[1])];
  return a && b ? [a, b] : undefined;
};

/** One stored pattern, cleaned; undefined when it says nothing that can be drawn. Plain is kept — it
 *  says something: no pattern here, whatever the parent's. */
export function cleanPattern(raw: unknown): Pattern | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  switch (r.kind) {
    case "plain":
      return { kind: "plain" };
    case "stripes": {
      const colours = (Array.isArray(r.colours) ? r.colours : []).map(patternColourOf).filter((c): c is PatternColour => !!c).slice(0, STRIPE_COLOURS.max);
      if (colours.length < STRIPE_COLOURS.min) return undefined;
      const given = Array.isArray(r.widthsMm) ? r.widthsMm : [];
      const widthsMm: number[] = [];
      // A width per colour: a missing one is the one before it (a single width = even stripes).
      for (let i = 0; i < colours.length; i++) widthsMm.push(num(given[i], STRIPE_MM.min, STRIPE_MM.max, widthsMm[i - 1] ?? LEGACY_STRIPE_MM));
      return { kind: "stripes", colours, widthsMm, direction: directionOf(r.direction) };
    }
    case "checks": {
      const colours = pairOf(r.colours);
      return colours ? { kind: "checks", colours, sizeMm: num(r.sizeMm, 2, 1000, 40) } : undefined;
    }
    case "chevron": {
      const colours = pairOf(r.colours);
      return colours ? { kind: "chevron", colours, sizeMm: num(r.sizeMm, 2, 1000, LEGACY_CHEVRON_MM), direction: directionOf(r.direction) } : undefined;
    }
    case "dots": {
      const colours = pairOf(r.colours);
      return colours ? { kind: "dots", colours, dotMm: num(r.dotMm, 2, 300, 8), gapMm: num(r.gapMm, 2, 500, 20) } : undefined;
    }
    case "cane":
    case "boucle": {
      const colour = hexOf(r.colour);
      return { kind: r.kind, ...(colour ? { colour } : {}) };
    }
    case "image": {
      const url = typeof r.url === "string" ? r.url.trim() : "";
      if (!url || url.length > 2048 || !URL_OK.test(url)) return undefined;
      return { kind: "image", url, tileMm: num(r.tileMm, PATTERN_TILE_MM.min, PATTERN_TILE_MM.max, 300), rotationDeg: typeof r.rotationDeg === "number" && Number.isFinite(r.rotationDeg) ? turnOf(r.rotationDeg) : 0 };
    }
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
    case "brushed": {
      const { min, max, usual } = CRAFT_MM[r.kind];
      const sizeMm = num(r.sizeMm, min, max, usual);
      if (r.kind === "weave") {
        const colour = patternColourOf(r.colour);
        return { kind: "weave", style: WEAVE_STYLES.find((w) => w === r.style) ?? "wicker", sizeMm, ...(colour ? { colour } : {}) };
      }
      if (r.kind === "openwork") {
        const glow = hexOf(r.glow);
        return { kind: "openwork", motif: OPENWORK_MOTIFS.find((m) => m === r.motif) ?? "paisley", sizeMm, ...(glow ? { glow } : {}) };
      }
      if (r.kind === "vitrage") {
        const given = Array.isArray(r.colours) ? r.colours : [];
        return { kind: "vitrage", sizeMm, colours: VITRAGE_COLOURS.map((c, i) => hexOf(given[i]) ?? c), ...(r.tiles === true ? { tiles: true as const } : {}) };
      }
      if (r.kind === "vines") return { kind: "vines", sizeMm, colour: patternColourOf(r.colour) ?? "#f3ede0", ...(r.full === true ? { full: true as const } : {}) };
      if (r.kind === "worn") {
        const colours = (Array.isArray(r.colours) ? r.colours : []).flatMap((c) => hexOf(c) ?? []).slice(0, WORN_COLOURS_MAX);
        return { kind: "worn", sizeMm, colour: patternColourOf(r.colour) ?? PATTERN_DARKER, ...(colours.length ? { colours } : {}) };
      }
      if (r.kind === "chased") return { kind: "chased", style: CHASED_STYLES.find((c) => c === r.style) ?? "scrolls", sizeMm, ...(r.polished === true ? { polished: true as const } : {}) };
      if (r.kind === "grain") return { kind: "grain", sizeMm, ...(r.across === true ? { across: true as const } : {}) };
      if (r.kind === "quilted") return { kind: "quilted", style: QUILT_STYLES.find((q) => q === r.style) ?? "diamonds", sizeMm, ...(r.brushed === true ? { brushed: true as const } : {}) };
      if (r.kind === "brushed") return { kind: "brushed", sizeMm };
      if (r.kind === "plume") return { kind: "plume", sizeMm };
      if (r.kind === "marbled") {
        const hot = hexOf(r.hot);
        return { kind: "marbled", sizeMm, ...(hot ? { hot } : {}) };
      }
      return { kind: "pleats", sizeMm, ...(r.soft === true ? { soft: true as const } : {}) };
    }
    default:
      return undefined;
  }
}

/** One stored finish, cleaned: a colour that is no colour, an unknown material, shine or pattern is
 *  dropped. Undefined when nothing is left. */
export function cleanFinish(raw: unknown): Finish | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const f: Finish = {};
  const colour = hexOf(r.colour);
  if (colour) f.colour = colour;
  if (isMaterial(r.material)) f.material = r.material;
  if (SHINES.includes(r.shine as Shine)) f.shine = r.shine as Shine;
  const pattern = cleanPattern(r.pattern);
  if (pattern) f.pattern = pattern;
  const relief = glassSpecOf({ glass: r.relief as MapAppearance["glass"] });
  if (relief) f.relief = relief;
  if (r.open === true) f.open = true;
  if (isGrain(r.grain)) f.grain = r.grain;
  return Object.keys(f).length ? f : undefined;
}

// ── The old fields, read as finishes ─────────────────────────────────────────────────────────────

const isPieceKey = (k: string): boolean => (PIECE_KEYS as string[]).includes(k);
/** The old piece a part was, where its key is not the piece's own: a candlestick's small shades
 *  (CandleSpec.shades) were its `shade` piece; its part is `shades`. Every other part reads the piece
 *  of its own key. */
const OLD_PIECE: Partial<Record<SymbolKind, Record<PartKey, string>>> = { candlestick: { shades: "shade" } };
const oldPieceOf = (kind: SymbolKind | undefined, key: PartKey): string => (kind && OLD_PIECE[kind]?.[key]) || key;
/** The part an old PIECE is read as, for `kind` — oldPieceOf the other way round: a candlestick's
 *  `shade` piece is its part `shades`; every other piece is the part of its own key. */
export function partOfPiece(kind: SymbolKind | undefined, piece: string): PartKey {
  const renamed = kind ? OLD_PIECE[kind] : undefined;
  return (renamed && Object.keys(renamed).find((part) => renamed[part] === piece)) || piece;
}
/** An old piece look (PieceLook): only its colour, material and open frame. */
export const pieceFinish = (raw: unknown): Finish | undefined => {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  return cleanFinish({ colour: r.colour, material: r.material, open: r.open });
};

/** The chair's old weave (`ChairDesign.pattern` + `patternColour`) as the seat's pattern: stripes
 *  and chevron on the seat's own colour (PATTERN_TONE) and the row's pattern colour, else a darker
 *  cut; cane and bouclé as themselves. The one reading — the finish model's and the room's chair
 *  until it reads finishes (lib/scene/items.ts chairLookOf). */
export function chairPatternOf(d: ChairDesign | undefined): Pattern | undefined {
  const own = hexOf(d?.patternColour);
  const second: PatternColour = own ?? PATTERN_DARKER;
  switch (d?.pattern) {
    case "stripes":
      return { kind: "stripes", colours: [PATTERN_TONE, second], widthsMm: [LEGACY_STRIPE_MM, LEGACY_STRIPE_MM], direction: "along" };
    case "chevron":
      return { kind: "chevron", colours: [PATTERN_TONE, second], sizeMm: LEGACY_CHEVRON_MM, direction: "along" };
    case "cane":
    case "boucle":
      return { kind: d.pattern, ...(own ? { colour: own } : {}) };
    default:
      return undefined;
  }
}

/** The chair's old weave, read off the row. */
const legacyChairPattern = (appearance: MapAppearance): Pattern | undefined => chairPatternOf(chairDesignOf(appearance));

/** What the row's OLD fields say of one part. */
function legacyRow(appearance: MapAppearance, kind: SymbolKind | undefined, key: PartKey): Finish | undefined {
  const old = oldPieceOf(kind, key);
  const f: Finish = { ...(isPieceKey(old) ? pieceFinish(appearance.pieces?.[old]) : undefined) };
  if (key === ROOT) {
    if (isMaterial(appearance.material)) f.material = appearance.material;
    const relief = glassSpecOf(appearance);
    if (relief) f.relief = relief;
  }
  if (kind === "chair" && key === "seat") {
    const pattern = legacyChairPattern(appearance);
    if (pattern) f.pattern = pattern;
  }
  if (kind === "lamp" && (key === "trim" || key === "fringe")) {
    const lamp = lampSpecOf(appearance);
    const colour = key === "trim" ? lamp?.trim : lamp?.fringe?.colour;
    if (colour) f.colour = colour;
  }
  return Object.keys(f).length ? f : undefined;
}

/** What the FIRST SHAPE says of the root: its material — the most specific of the three old
 *  materials (materialOf's shape index 0), so read ahead of the shade's. The shape's own FINISH (the
 *  editor's finish card writes `baseFinish` / `baseShadeFinishes` where it wrote `baseMaterial`, Plan 2
 *  task 12) is read first — the shade's, then the row's — and the old `baseMaterial` under it: a bar
 *  whose first shape is finished in marble is built in marble, as one whose shape said marble the old
 *  way was. Only the material: the shape's colour, shine and pattern stay its own. */
function legacyShape(appearance: MapAppearance, key: PartKey, variantId?: string): Finish | undefined {
  if (key !== ROOT) return undefined;
  const material =
    (variantId ? cleanFinish(appearance.baseShadeFinishes?.[variantId])?.material : undefined) ??
    cleanFinish(appearance.baseFinish)?.material ??
    (isMaterial(appearance.baseMaterial) ? appearance.baseMaterial : undefined);
  return material ? { material } : undefined;
}

/** What one shade's OLD fields say of one part. */
function legacyShade(appearance: MapAppearance, kind: SymbolKind | undefined, key: PartKey, variantId: string): Finish | undefined {
  const old = oldPieceOf(kind, key);
  const f: Finish = { ...(isPieceKey(old) ? pieceFinish(appearance.shadePieces?.[variantId]?.[old]) : undefined) };
  if (key === ROOT) {
    const m = appearance.shadeMaterials?.[variantId];
    if (isMaterial(m)) f.material = m;
  }
  return Object.keys(f).length ? f : undefined;
}

// ── Resolution ───────────────────────────────────────────────────────────────────────────────────

/** Fill what `into` has not set yet from `from` — field by field, a pattern whole. */
export function fillFrom(into: Finish, from: Finish | undefined): void {
  if (!from) return;
  if (into.colour === undefined && from.colour !== undefined) into.colour = from.colour;
  if (into.material === undefined && from.material !== undefined) into.material = from.material;
  if (into.shine === undefined && from.shine !== undefined) into.shine = from.shine;
  if (into.pattern === undefined && from.pattern !== undefined) into.pattern = from.pattern;
  if (into.relief === undefined && from.relief !== undefined) into.relief = from.relief;
  if (into.open === undefined && from.open) into.open = true;
  if (into.grain === undefined && from.grain !== undefined) into.grain = from.grain;
}

/** A pattern with PATTERN_TONE replaced by `colour` (a copy; the stored one is never touched). */
export function withTone(p: Pattern, colour: `#${string}`): Pattern {
  if (p.kind === "stripes") return p.colours.includes(PATTERN_TONE) ? { ...p, colours: p.colours.map((c) => (c === PATTERN_TONE ? colour : c)) } : p;
  if (p.kind === "checks" || p.kind === "chevron" || p.kind === "dots") {
    if (!p.colours.includes(PATTERN_TONE)) return p;
    const [a, b] = p.colours.map((c) => (c === PATTERN_TONE ? colour : c));
    return { ...p, colours: [a, b] } as Pattern;
  }
  if ((p.kind === "weave" || p.kind === "vines" || p.kind === "worn") && p.colour === PATTERN_TONE) return { ...p, colour };
  return p;
}

/** Deeper than any part tree goes (tier:x.stones → crystal → item is three). */
const MAX_DEPTH = 16;

/** Fill `out` from ONE level of the tree: the shade's new finish, the row's new finish, then the old
 *  fields — the first shape's, the shade's, the row's. */
function fillLevel(out: Finish, appearance: MapAppearance, kind: SymbolKind | undefined, level: PartKey, variantId: string | undefined): void {
  if (variantId) fillFrom(out, cleanFinish(appearance.shadeFinishes?.[variantId]?.[level]));
  fillFrom(out, cleanFinish(appearance.finishes?.[level]));
  fillFrom(out, legacyShape(appearance, level, variantId));
  if (variantId) fillFrom(out, legacyShade(appearance, kind, level, variantId));
  fillFrom(out, legacyRow(appearance, kind, level));
}

/** "The part's own colour", where the part has one; else left for the recipe's tone. */
function settleTone(out: Finish): Finish {
  if (out.pattern && out.colour) out.pattern = withTone(out.pattern, out.colour as `#${string}`);
  return out;
}

/**
 * The finish part `key` is built in, in the shade `variantId` (absent = the row's alone): this part's
 * own level (see fillLevel), then its parent's … up to the root `item`. Each field from the first
 * that sets it; a pattern as a whole. An empty finish = the recipe's own default for every field.
 */
export function resolveFinish(appearance: MapAppearance | undefined, kind: SymbolKind | undefined, key: PartKey, variantId?: string, style?: string): Finish {
  const out: Finish = {};
  if (!appearance) return out;
  walkUp(kind, key, style, (level) => fillLevel(out, appearance, kind, level, variantId));
  return settleTone(out);
}

/** `key`, then its parent … up to the root `item` — the one walk of the part tree. */
function walkUp(kind: SymbolKind | undefined, key: PartKey, style: string | undefined, visit: (level: PartKey) => void): void {
  let level: PartKey | undefined = key;
  for (let depth = 0; level !== undefined && depth < MAX_DEPTH; depth++, level = parentOf(kind, level, style)) visit(level);
}

/**
 * Part `key` read off a RECORD of finishes, part key → finish, by the model's own rules: its entry,
 * its parent's … up to the root's, each field from the first that sets it, a pattern whole, its
 * "tone" settled to the part's colour. A part missing from the record is what its parent is — so a
 * record written by hand ({ seat: …, item: … }) reads up the tree, and finishesFor's record (already
 * resolved) reads back exactly as resolveFinish. What a recipe calls on `ctx.finishes`.
 */
export function resolveIn(record: Record<PartKey, Finish> | undefined, kind: SymbolKind | undefined, key: PartKey, style?: string): Finish {
  const out: Finish = {};
  if (!record) return out;
  walkUp(kind, key, style, (level) => fillFrom(out, record[level]));
  return settleTone(out);
}

/**
 * What part `key` says ITSELF, in the shade `variantId` — its own level only (the shade's and the
 * row's, new over old), never its parent's. For a recipe that keeps an exception of its own instead
 * of the tree's inheritance: a chair's cushion is velvet in the seat's colour unless the cushion
 * says otherwise, a lamp's fringe falls back to the trim, then the shade. `_style` is taken for the
 * same call shape as resolveFinish; one level does not depend on it.
 */
export function ownFinish(appearance: MapAppearance | undefined, kind: SymbolKind | undefined, key: PartKey, variantId?: string, _style?: string): Finish {
  const out: Finish = {};
  if (!appearance) return out;
  fillLevel(out, appearance, kind, key, variantId);
  return settleTone(out);
}

/**
 * What part `key` says ITSELF in the NEW fields alone, in the shade `variantId` — the shade's finish,
 * then the row's — never the old fields read as finishes. For a reading the old fields must stay out
 * of: an old row `glass.rimBand` keeps its own colour against an old lamp `trim` colour, and only a
 * trim finish written as one recolours the band (controller ruling R17).
 */
export function statedFinish(appearance: MapAppearance | undefined, key: PartKey, variantId?: string): Finish {
  const out: Finish = {};
  if (!appearance) return out;
  if (variantId) fillFrom(out, cleanFinish(appearance.shadeFinishes?.[variantId]?.[key]));
  fillFrom(out, cleanFinish(appearance.finishes?.[key]));
  return settleTone(out);
}

const TIER_KEY = /^tier:/;

/**
 * The keys a row's finishes are read for, for a picture of `kind` in `style`, in the shade
 * `variantId`: the root, every part of the kind and every slot — and, for a kind with tiers, every
 * tier key (a tier, a tier's stones) stored on the row or in that shade. The one list: finishesFor
 * resolves these, and a recipe's own levels (lib/scene/item-context.ts partFinishesOf) are read over
 * them, so a tier's stones can say something of their own.
 */
export function partKeysOf(appearance: MapAppearance | undefined, kind: SymbolKind | undefined, variantId?: string, style?: string): PartKey[] {
  const parts = partsOf(kind, style);
  const keys = [ROOT, ...parts.flatMap((p) => [p.key, ...(p.slots ?? []).map((s) => s.key)])];
  if (appearance && parts.some((p) => p.list === "tiers")) {
    const stored = [...Object.keys(appearance.finishes ?? {}), ...Object.keys((variantId && appearance.shadeFinishes?.[variantId]) || {})];
    for (const k of stored) if (TIER_KEY.test(k) && !keys.includes(k)) keys.push(k);
  }
  return keys;
}

/**
 * Every part of `kind` (and every slot, and the root) with anything resolved, in the shade
 * `variantId` — and, for a kind with tiers, every tier key stored on the row or in that shade
 * (partKeysOf). An empty record = nothing set anywhere: the picture it always was.
 */
export function finishesFor(appearance: MapAppearance | undefined, kind: SymbolKind | undefined, variantId?: string, style?: string): Record<PartKey, Finish> {
  const out: Record<PartKey, Finish> = {};
  if (!appearance) return out;
  for (const k of partKeysOf(appearance, kind, variantId, style)) {
    const f = resolveFinish(appearance, kind, k, variantId, style);
    if (Object.keys(f).length) out[k] = f;
  }
  return out;
}

// ── Patches ──────────────────────────────────────────────────────────────────────────────────────

/** `finishes` with one part's finish set, cleaned — `null` (or a finish that cleans to nothing)
 *  clears it. Empty = undefined. */
export function withFinish(map: MapAppearance["finishes"], key: PartKey, finish: Finish | null): MapAppearance["finishes"] {
  const next: NonNullable<MapAppearance["finishes"]> = { ...(map ?? {}) };
  const clean = finish ? cleanFinish(finish) : undefined;
  if (clean) next[key] = clean as unknown as Record<string, unknown>;
  else delete next[key];
  return Object.keys(next).length ? next : undefined;
}

/** Whether the shade has a trim: the old spec's colour, or a trim finish on the row or in a shade —
 *  the room builds one for either (lib/scene/items.ts). The lamp panel's switch, and "+ חלק"'s
 *  (./added-parts.ts). */
export const hasTrim = (a: MapAppearance | undefined): boolean =>
  !!lampSpecOf(a)?.trim || !!a?.finishes?.trim || Object.values(a?.shadeFinishes ?? {}).some((byPart) => !!byPart.trim);

/** The trim switched on — a metal band (its colour and material are the trim part's finish, Plan 2)
 *  — or off: the old spec colour, the row's trim finish and every shade's taken away. */
export function trimPatch(a: MapAppearance | undefined, on: boolean): Partial<MapAppearance> {
  if (on) return hasTrim(a) ? {} : { finishes: withFinish(a?.finishes, "trim", { material: "metal" }) };
  const shadeFinishes = Object.fromEntries(
    Object.entries(a?.shadeFinishes ?? {}).flatMap(([shade, byPart]) => {
      const left = withFinish(byPart, "trim", null);
      return left ? [[shade, left]] : [];
    }),
  );
  return {
    lamp: lampPatch(lampSpecOf(a), { trim: undefined }) as MapAppearance["lamp"],
    finishes: withFinish(a?.finishes, "trim", null),
    shadeFinishes: Object.keys(shadeFinishes).length ? shadeFinishes : undefined,
  };
}

/** `shadeFinishes` with one shade's part set or cleared. Empty = undefined. */
export function withShadeFinish(map: MapAppearance["shadeFinishes"], variantId: string, key: PartKey, finish: Finish | null): MapAppearance["shadeFinishes"] {
  const next: NonNullable<MapAppearance["shadeFinishes"]> = { ...(map ?? {}) };
  const one = withFinish(next[variantId], key, finish);
  if (one) next[variantId] = one;
  else delete next[variantId];
  return Object.keys(next).length ? next : undefined;
}

// ── A copy's shades ──────────────────────────────────────────────────────────────────────────────

/**
 * The appearance of a COPY whose shades were given new ids (`ids`: old variant id → new) — the
 * marketplace's addToCatalog, and "start from" (DECIDE 29): every shade-keyed map re-keyed —
 * `shadeFinishes`, `baseShadeFinishes`, each shape's `shadeFinishes`, and the old `shadePieces` and
 * `shadeMaterials`. A shade id not in `ids` is dropped (it names no shade of the copy); a map left
 * empty is removed. The source is never touched.
 */
export function remapShadeKeys(appearance: MapAppearance, ids: Record<string, string>): MapAppearance {
  const rekey = <T>(map: Record<string, T> | undefined): Record<string, T> | undefined => {
    if (!map || typeof map !== "object") return undefined;
    const out: Record<string, T> = {};
    for (const [from, value] of Object.entries(map)) if (Object.hasOwn(ids, from)) out[ids[from]] = value;
    return Object.keys(out).length ? out : undefined;
  };
  const next: MapAppearance = { ...appearance };
  const set = <K extends "shadeFinishes" | "baseShadeFinishes" | "shadePieces" | "shadeMaterials">(k: K) => {
    if (!(k in next)) return;
    const value = rekey(next[k] as Record<string, unknown> | undefined) as MapAppearance[K];
    if (value) next[k] = value;
    else delete next[k];
  };
  set("shadeFinishes");
  set("baseShadeFinishes");
  set("shadePieces");
  set("shadeMaterials");
  if (next.parts?.some((p) => p.shadeFinishes))
    next.parts = next.parts.map((p) => {
      if (!p.shadeFinishes) return p;
      const { shadeFinishes, ...rest } = p;
      const value = rekey(shadeFinishes);
      return value ? { ...rest, shadeFinishes: value } : rest;
    });
  return next;
}
