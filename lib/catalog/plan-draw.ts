// WHAT THE PLAN DRAWS of a chair's and a lamp's construction (EVE-159). The 3D room builds a chair
// from its style or its bespoke model, its seat shape, its cushion and the colours of its pieces; a
// lamp from its shade's sides, its heads and arms, its wall mount, a bare bulb, an open cage and the
// colour of its shade (lib/scene/chairs.ts, lib/scene/lamps.ts). The plan sees the same thing from
// ABOVE, so it draws what changes the top view and nothing else — and every field it does not draw
// is in a table below with the reason, typed so a new field cannot be left out without one.
//
// One object per row and shade, cached on the row's appearance: the plan draws hundreds of chairs,
// and a memoised symbol (components/item-symbol.tsx, sameDrawProps) keeps its drawing only while what
// it is handed is the same object. Nothing here is a price or a cost: the client's sketch, the
// printed map and the crew card read it too.
import type { MapAppearance, Product } from "./types";
import { CHAIR_MODELS, chairDesignOf, type ChairDesign, type ChairModel } from "./chair";
import type { LampSpec } from "./lamp";
import { lampSpecOf } from "./lamp";
import type { GlassSpec } from "./glass";
import { ownFinish, resolveFinish } from "./finish";
import { CHAIR_STYLES, chairStyleOf, type ChairStyle, type SymbolKind } from "./symbols";

// ── chairs ───────────────────────────────────────────────────────────────────────────────────────

/** The plan's chair drawings — one top view each (components/item-symbol.tsx `chair`). */
export type ChairPicture = "dining" | "chiavari" | "crossback" | "ghost" | "folding" | "armchair" | "stool" | "bench" | "bentwood" | "wishbone" | "bolster" | "pad";

export const CHAIR_PICTURES: readonly ChairPicture[] = ["dining", "chiavari", "crossback", "ghost", "folding", "armchair", "stool", "bench", "bentwood", "wishbone", "bolster", "pad"];

/**
 * Which drawing each STYLE is, seen from above (lib/scene/chairs.ts `chairParts`, the source of truth).
 *
 * The five open backs SHARE the chiavari's: a ring (Venezia), two loops (Chanel), an arched rail on
 * spindles (Napoleon III), a lattice of X's (Ixim) and iron scrolls (Romeo) each stand in the plane of
 * the back, on the same two posts at ±(w/2 − 30 mm) over the same tapered seat — so from above every
 * one is a thin rail between two posts, which is the chiavari's top view. What tells them apart is the
 * pattern INSIDE that plane, edge-on from above; the only difference left is the knob on each post (a
 * chiavari's 64 mm ball, a 24 mm post top), which no plan zoom or photocopy shows. Drawing a ring or
 * loops into the rail would invent a top view the 3D does not have.
 */
export const STYLE_PICTURE: Record<ChairStyle, ChairPicture> = {
  dining: "dining",
  chiavari: "chiavari",
  crossback: "crossback",
  ghost: "ghost",
  folding: "folding",
  armchair: "armchair",
  stool: "stool",
  bench: "bench",
  ring: "chiavari",
  loops: "chiavari",
  napoleon: "chiavari",
  lattice: "chiavari",
  scroll: "chiavari",
  // A round seat with the steamed loop standing behind it — a thin bar, edge-on.
  bentwood: "bentwood",
  // A curved rail wrapping the back half of a square seat, at arm height.
  wishbone: "wishbone",
  // A round cushion lying across the back between two boards.
  bolster: "bolster",
  // A round seat and an oval pad floating across the back.
  pad: "pad",
};

/**
 * Which drawing each bespoke MODEL is (ChairDesign.model). A row with a model is BUILT from the model
 * (chairModelParts), not its style, so the plan follows the model: כיס-אות's ניירובי, ספארי and ביסטרו
 * פריז are filed as bentwood, yet their models stand on a square seat with a thin back rail — a
 * chiavari from above, not the bentwood's round seat. Read off every model's top view rendered from
 * its own triangles (2026-12-26).
 */
export const MODEL_PICTURE: Record<ChairModel, ChairPicture> = {
  chiavari: "chiavari",
  "chiavari-cane": "chiavari",
  wash: "chiavari",
  ixim: "chiavari",
  napoleon: "chiavari",
  venezia: "chiavari",
  chanel: "chiavari",
  vienna: "chiavari",
  diamond: "chiavari",
  "art-deco": "chiavari",
  nairobi: "chiavari",
  safari: "chiavari",
  "bistro-paris": "chiavari",
  // A chiavari's rail behind a ROUND seat (ROUND_SEAT_MODELS).
  romeo: "chiavari",
  australian: "bentwood",
  // Its X is the plan's mark for a cross back, as the style's is; from above the model is the
  // crossback's band over a square seat.
  "cross-light": "crossback",
  // An upholstered back curving round the seat — the dining chair's, not the X its style names.
  vegas: "dining",
  viking: "wishbone",
  belmond: "pad",
  "saint-tropez": "pad",
  madonna: "bolster",
  "bamboo-folding": "folding",
  versailles: "folding",
};

/** The models whose own build stands on a ROUND seat, read off their top views. A model builds its own
 *  seat and never reads ChairDesign.seat, so for a row with a model this — not the field — is its seat. */
export const ROUND_SEAT_MODELS: ReadonlySet<ChairModel> = new Set<ChairModel>(["australian", "belmond", "saint-tropez", "romeo"]);

/** The drawings whose seat the room lays with its squared `seat` (lib/scene/chairs.ts), which a round
 *  seat turns into a disc. The rest lay their own: slats, a box, a round seat already. */
export const ROUNDABLE: ReadonlySet<ChairPicture> = new Set<ChairPicture>(["dining", "chiavari", "crossback", "ghost", "wishbone", "bolster"]);

/** What ChairDesign field the plan draws, and why the rest are not. */
export const CHAIR_DESIGN_ON_PLAN: Record<keyof ChairDesign, true | string> = {
  model: true,
  seat: true,
  cushion: true,
  seatMm: "a seat's height; the plan is a top view and shows no heights",
  skirt: "hangs straight down from the seat's edge, so from above it is the seat's own outline",
  legs: "folding legs stand under the seat, hidden from above",
  pattern: "a fabric's weave inside the seat, finer than a plan's line and lost in black and white",
  patternColour: "the pattern's second colour (see pattern)",
  backPanel: "fills the back's frame, which stands edge-on from above",
};

/** What the plan draws of one chair beyond its style — undefined when the style alone says it all. */
export interface ChairDraw {
  /** The model's drawing, where it is not the style's. */
  picture?: ChairPicture;
  /** A round seat (ChairDesign.seat) on a drawing whose seat is otherwise squared. */
  round?: true;
  /** A cushion on the seat (ChairDesign.cushion): drawn as a pad in the cushion's colour. */
  cushion?: true;
  /** The pieces' own colours (#rrggbb), where a piece states one (lib/catalog/finish.ts). Absent = the
   *  item's tone, as before. Never on the black-and-white sheet. */
  seat?: string;
  back?: string;
  frame?: string;
  cushionColour?: string;
}

const drawCache = new WeakMap<object, Map<string, ChairDraw | LampDraw | null>>();
/** One answer per appearance and shade, the same object every time (a memo holds on identity). */
function cached<T extends ChairDraw | LampDraw>(appearance: MapAppearance, variantId: string | undefined, kind: string, build: () => T | undefined): T | undefined {
  let byShade = drawCache.get(appearance);
  if (!byShade) drawCache.set(appearance, (byShade = new Map()));
  const key = `${kind}|${variantId ?? ""}`;
  if (!byShade.has(key)) byShade.set(key, build() ?? null);
  return (byShade.get(key) as T | null) ?? undefined;
}

/** The chair's drawing: the model's picture, else its style's. */
export const chairPictureOf = (style: ChairStyle | undefined, draw?: ChairDraw): ChairPicture => draw?.picture ?? STYLE_PICTURE[style ?? "dining"];

/** What the plan draws of a chair row in the shade `variantId` (its own id, or a shade's). */
export function chairDrawOf(row: Product | undefined, variantId?: string): ChairDraw | undefined {
  const appearance = row?.appearance;
  if (!row || row.category !== "chairs" || !appearance) return undefined;
  return cached(appearance, variantId, "chair", () => {
    const design = chairDesignOf(appearance);
    const style = chairStyleOf(row) ?? "dining";
    const out: ChairDraw = {};
    const model = design?.model ? MODEL_PICTURE[design.model] : undefined;
    if (model && model !== STYLE_PICTURE[style]) out.picture = model;
    const round = design?.model ? ROUND_SEAT_MODELS.has(design.model) : design?.seat === "round";
    if (round && ROUNDABLE.has(model ?? STYLE_PICTURE[style])) out.round = true;
    if (design?.cushion && design.cushion !== "none") out.cushion = true;
    // Each piece's colour as the room reads it: the seat, back and frame up the part tree (the back is
    // the seat's unless it says); the cushion its OWN, else the seat's (lib/scene/chairs.ts chairLookOf).
    const colour = (key: "seat" | "back" | "frame") => resolveFinish(appearance, "chair", key, variantId).colour;
    const seat = colour("seat");
    const back = colour("back");
    const frame = colour("frame");
    const cushion = ownFinish(appearance, "chair", "cushion", variantId).colour;
    if (seat) out.seat = seat;
    if (back && back !== seat) out.back = back;
    if (frame) out.frame = frame;
    if (out.cushion && cushion) out.cushionColour = cushion;
    return Object.keys(out).length ? out : undefined;
  });
}

// ── lamps ────────────────────────────────────────────────────────────────────────────────────────

/** What the plan draws of one lamp beyond its style — undefined when the style alone says it all. */
export interface LampDraw {
  /** A shade of 4, 6 or 8 flat faces (LampSpec.sides): its rims are that polygon. */
  sides?: 4 | 6 | 8;
  /** Two heads or more, each a smaller shade on its own arm round the stem. */
  heads?: number;
  /** One arm out to the side, or an arc over: the foot at one end, the shade at the other. */
  arms?: "side" | "arc";
  /** A wall lamp: its backplate at the back (−y), the shade out in front on its arm. */
  wall?: true;
  /** No shade: the bulb on its socket, over the foot. */
  bare?: true;
  /** The shade an open frame of ribs and rings (a wire cage): drawn unfilled, its bulb seen. */
  open?: true;
  /** The shade's own colour and the base's (#rrggbb), where they state one. Never in black and white. */
  shade?: string;
  base?: string;
}

/** Every LampSpec field: drawn on the plan, or the reason it is not. */
export const LAMP_SPEC_ON_PLAN: Record<keyof LampSpec, true | string> = {
  sides: true,
  heads: true,
  arms: true,
  mount: true,
  bare: true,
  mountMm: "a wall lamp's hanging height; the plan shows no heights",
  stack: "a totem's shades stand one above another, so from above the top one hides the rest: one shade",
  base: "a tripod's three legs lean in under the shade (95% of its radius), hidden from above",
  form: "a bespoke 3D build (81 of Sami's 170 lamps) that builds its own shade, heads and metals and reads some fields its own way (a bulb wall's heads are a row of bulbs on a rail), so its flags and colours are not its top view: the plan keeps its style's shade, and the wall plate of a wall form (every one is built against the wall behind it)",
  variant: "a bespoke form's own variant (see form)",
  fringe: "hangs straight down from the shade's rim, so from above it is the rim",
  fringe2: "a second fringe (see fringe)",
  trim: "a band of colour a centimetre or two at the rims, a line's width on the plan",
  pleats: "pleats a few millimetres deep in the shade's wall, finer than a plan's line",
  pleatDepth: "how deep the pleats are (see pleats)",
  bands: "bands round the shade's side, edge-on from above",
  ribs: "piping down the shade's side, edge-on from above",
  scallop: "a scalloped hem a few centimetres deep, finer than a plan's line",
  collar: "a collar at the shade's top, inside its outline from above",
  glow: "the light inside the shade, which the plan already draws as its warm middle",
  plinth: "a foot under the stem, hidden under the shade",
  neck: "a socket between the base and the shade, hidden under the shade",
  handles: "an urn's handles on the base, hidden under the shade",
  baseRelief: "the base's surface, hidden under the shade",
  shadeKind: "the shade's surface (origami, feathers, smocking, slats), finer than a plan's line",
  armStyle: "how the arms are shaped, finer than a plan's line",
  cageStyle: "how an open cage is woven (an open shade is drawn as one)",
  dense: "how tightly prisms hang, finer than a plan's line",
  noTail: "a finial under a cascade, hidden from above",
  innerShade: "a shade inside a cage, seen through it as the light the plan draws in its middle",
  accentColour: "a second colour on small hardware, a line's width on the plan",
  diffuser: "a disc closing the shade's bottom, hidden from above",
};

/** What the plan draws of a lamp row in the shade `variantId`. */
export function lampDrawOf(row: Product | undefined, variantId?: string): LampDraw | undefined {
  const appearance = row?.appearance;
  if (!row || row.category !== "lamps" || !appearance) return undefined;
  return cached(appearance, variantId, "lamp", () => {
    const spec = lampSpecOf(appearance);
    const out: LampDraw = {};
    if (spec?.mount === "wall") out.wall = true;
    // A bespoke form builds its own (LAMP_SPEC_ON_PLAN.form): nothing of the flags or the finishes is its top view.
    if (spec?.form) return Object.keys(out).length ? out : undefined;
    if (spec?.sides === 4 || spec?.sides === 6 || spec?.sides === 8) out.sides = spec.sides;
    if (spec?.heads && spec.heads > 1) out.heads = spec.heads;
    if (spec?.arms === "side" || spec?.arms === "arc") out.arms = spec.arms;
    if (spec?.bare) out.bare = true;
    const shade = resolveFinish(appearance, "lamp", "shade", variantId);
    if (shade.open) out.open = true;
    if (shade.colour) out.shade = shade.colour;
    const base = resolveFinish(appearance, "lamp", "base", variantId).colour;
    if (base) out.base = base;
    return Object.keys(out).length ? out : undefined;
  });
}

// ── what the plan does not draw at all ───────────────────────────────────────────────────────────

/** Glass relief (MapAppearance.glass): every field dropped from the plan, each with its reason. */
export const GLASS_ON_PLAN: Record<keyof GlassSpec, string> = {
  relief: "ribs, flutes, cut diamonds and hobnails are pressed into a turned piece's WALL, which from above is its rim line; the relief moves that line by millimetres",
  count: "how many ribs or lobes (see relief)",
  zMin: "where on the wall the relief starts (see relief)",
  zMax: "where on the wall the relief ends (see relief)",
  depthMm: "how deep the relief is (see relief)",
  rim: "a scalloped or waved lip a few millimetres deep on a vase or a glass a plan draws a few centimetres across",
  rimCount: "the lip's waves (see rim)",
  rimDepthMm: "the lip's depth (see rim)",
  rimBand: "a gold line at the lip, a line's width on the plan",
  bands: "collars round the stem, hidden under the bowl",
  beadRing: "beads round the waist, inside the outline from above",
  lustre: "a sheen in the room's light; the plan has no light",
  openBottom: "open at the bottom, invisible from above",
  floorZ: "the hollow's floor height; the plan shows no heights",
  wallMm: "the wall's thickness, finer than a plan's line",
};

/** The pieces (lib/catalog/pieces.ts PICTURE_PIECES) of the kinds the plan does not colour, and why. */
export const PIECES_ON_PLAN: Partial<Record<SymbolKind, true | string>> = {
  chair: true,
  lamp: true,
  chandelier: "a chandelier is overhead and drawn in line, never filled (FootprintShape `overhead`): its frame and arms are the ink lines, its glass the tints the plan already draws, so a piece's colour would only colour a hairline",
  candlestick: "a candlestick from above is its candles' dots round a stem in ink, a few centimetres across: a frame's or an arm's colour is a hairline's",
};

/** Every style and model has its drawing (the check holds this: a new one cannot fall back unseen). */
export const chairPicturesComplete = (): boolean => CHAIR_STYLES.every((s) => STYLE_PICTURE[s] !== undefined) && CHAIR_MODELS.every((m) => MODEL_PICTURE[m] !== undefined);
