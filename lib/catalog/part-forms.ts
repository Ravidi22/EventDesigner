// A PART'S OWN SHAPE (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §2, Plan 1 —
// docs/superpowers/plans/2026-12-08-part-shapes-1-turned.md Task 2): what a part of a product's picture
// is reshaped to, by its part key — `MapAppearance.forms`. Absent = the recipe's own shape, to the
// digit. Plan 1 holds the TURNED kind only (lib/catalog/part-registry.ts PartDef.form): a pick from
// the part's gallery, or a side outline drawn with the part opened alone. Plan 2 adds the ROD kind
// (an arm): a gallery pick or a drawn line in the run's CHORD frame, its section, thickness and
// ornament. Plan 4 adds the CUT kind: a chair's seat, back and back fill take an outline (a gallery pick
// or drawn, fractions of the part's envelope), a thickness, an edge and openings; a chandelier's crystal
// and a candlestick's drops take a STRAND (./stones.ts). Plan 5 adds the SHELL kind (a lampshade, arm
// shades, a drum, globes, wind guards, a chair's skirt): a side outline (a tile or drawn, fractions as a
// turned part's), sides, pleats, an open or closed top and bottom, and a wall's thickness.
//
// An outline is FRACTIONS of the part's own envelope as built (lib/element/revolve.ts RevolvePoint:
// r 1 = its widest, z 0..1 its bottom..top), so a part whose size changes keeps its shape. The room
// reads it through lib/scene/part-forms.ts withForms. A browser chose what a saved row holds, so it is
// cleaned on save (lib/catalog/actions.ts) and on read (lib/scene/items.ts itemBody): `cleanForms`.
//
// Pure: no React, no three, no price. Run: npm run check:part-forms
import { REVOLVE_PRESETS } from "@/lib/element/revolve";
import type { Point } from "@/lib/design-document/types";
import { formOf, type PartKey } from "./part-registry";
import { CUT_MAX_POINTS, cleanOutline, cleanStrand, insideOutline, sampledOutline, strandWords, type CustomStone, type Outline, type OutlineFrame, type Strand } from "./stones";
import type { SymbolKind } from "./symbols";
import type { MapAppearance, RevolvePoint } from "./types";

export { CUT_MAX_POINTS };

/** A cubic bend of one edge of a rod line: its two control points are ABSOLUTE in the chord frame (x along
 *  the arm, y off it, in chord lengths) — unlike lib/studio/hall.ts EdgeCurve, which stores offsets from
 *  the edge's own endpoints. A different meaning, so a different type. */
export interface RodCurve {
  c1: Point;
  c2: Point;
}

/** A rod's cross-section: round, square, flat, a twisted rope, or ornate (carved). */
export type RodSection = "round" | "square" | "flat" | "rope" | "ornate";
/** What a rod carries along it. */
export type RodOrnament = "leaves" | "beads";

/** A cut part's edge: straight, rounded, or carved (rounded, with a moulding). */
export type CutEdge = "straight" | "rounded" | "carved";
/** What fills an opening: nothing (a hole), cane, a lattice, fabric. */
export type OpeningFill = "empty" | "cane" | "lattice" | "fabric";
/** An opening in a cut part: a closed outline in the part's own fraction frame (as its `outline`), one
 *  curve per edge, and its fill. */
export interface CutOpening {
  outline: Point[];
  edgeCurves?: (RodCurve | null)[];
  fill: OpeningFill;
}

/** A part's own shape. Each kind keeps only its own fields (`cleanForms`): turned — `preset`,
 *  `profile`; rod — `preset`, `path` (+ `edgeCurves`), `section`, `thickMm`, `ornament`; cut — on a
 *  chair's seat, back and back fill `preset`, `outline` (+ `edgeCurves`), `thicknessMm`, `edge`,
 *  `openings`; on a chandelier's crystal and a candlestick's drops `strand` alone. */
export interface PartForm {
  /** A gallery pick, by its key in the part's gallery (`turnedGallery`, `rodGallery`, `cutGallery`). */
  preset?: string;
  /** Turned: a drawn side outline, fractions of the part's own envelope (r 1 = its widest as built, z
   *  0..1 its bottom..top). Wins over `preset`. */
  profile?: RevolvePoint[];
  /** Rod: the line, in the run's CHORD frame (x along built start → built end, y off it, up +, both in
   *  chord lengths); the first point is (0, 0). Wins over `preset`. */
  path?: Point[];
  /** Rod: one per edge of `path` (length path.length − 1). Cut: one per edge of the CLOSED `outline`
   *  (length outline.length). null = straight. Cubic, control points absolute in the same frame (RodCurve). */
  edgeCurves?: (RodCurve | null)[];
  section?: RodSection;
  /** Rod: diameters in mm at the start and at the end (DECIDE 11). Absent = as built. */
  thickMm?: [number, number];
  ornament?: RodOrnament;
  /** Rod, with the "מעוגל" preset (ROUND_ARM): how far the arm bows off its straight line, as a FRACTION
   *  of its reach — + up, − down (EVE-139). Absent = ROUND_BOW. Read only beside that preset. */
  bow?: number;
  /** Cut: a drawn closed outline, FRACTIONS of the part's envelope (x and y 0..1, (0, 0) its
   *  bottom-start corner as drawn — a seat drawn from above, y 0 its front). Wins over `preset`. */
  outline?: Point[];
  /** Cut: the part's thickness in whole mm (CUT_THICK_MM). Absent = as built. */
  thicknessMm?: number;
  edge?: CutEdge;
  /** Cut: at most OPENINGS_MAX, each inside the outline, no two boxes overlapping. */
  openings?: CutOpening[];
  /** Cut, a stone part (a chandelier's crystal, a candlestick's drops): its stones (./stones.ts). */
  strand?: Strand;
  /** Shell: round (0) or a polygon of 4, 6 or 8 sides. Absent = as built. */
  sides?: ShellSides;
  /** Shell: no pleats, fine (a fluted surface) or wide (deep folds). Absent = as built. */
  pleats?: ShellPleats;
  /** Shell: the top / the bottom left open (true) or closed by a disc (false). Absent = as built. */
  topOpen?: boolean;
  bottomOpen?: boolean;
  /** Shell: the wall's thickness, whole mm (SHELL_WALL_MM). Absent = as built. */
  wallMm?: number;
}

/** A shell's sides: round, or a polygon (plan 2026-12-15 part shapes 5, W10). */
export type ShellSides = 0 | 4 | 6 | 8;
/** A shell's pleats: none, fine (a fluted surface), wide (deep folds you see in the outline). */
export type ShellPleats = "none" | "fine" | "wide";
/** What a shell part offers (W8): its outline, its sides, its pleats, its two ends, its wall. */
export type ShellField = "outline" | "sides" | "pleats" | "ends" | "wall";

/** One tile of a turned part's gallery. */
export interface TurnedPreset {
  key: string;
  label: string;
  points: RevolvePoint[];
}

/** One tile of a shell part's gallery: a unit side outline, and the sides it comes with (מרובע). */
export interface ShellPreset {
  key: string;
  label: string;
  points: RevolvePoint[];
  sides?: ShellSides;
}

/** One tile of a rod part's gallery: a line in the chord frame, one curve per edge (null = straight). */
export interface RodPreset {
  key: string;
  label: string;
  path: Point[];
  edgeCurves: (RodCurve | null)[];
  /** A tile that IS its ornament (a turned leg's beads — plan 2026-12-16 part shapes 7, G15): what the
   *  rod carries along it while the tile is its line; the form's own ornament wins (`rodOrnamentOf`). */
  ornament?: RodOrnament;
}

/** One tile of a cut part's gallery (board S4): a closed outline in the part's fraction frame, one
 *  curve per edge (null = straight), and the openings it comes with (a ladder's slots). */
export interface CutPreset {
  key: string;
  label: string;
  outline: Point[];
  edgeCurves: (RodCurve | null)[];
  openings?: CutOpening[];
}

/** A rod line: points in the chord frame, points[0] = (0, 0); one curve per edge, null = straight. */
export interface RodPath {
  points: Point[];
  curves: (RodCurve | null)[];
}

/** The most points a drawn outline may have (more is dropped, not cut). */
export const PROFILE_MAX_POINTS = 48;
/** The widest a drawn outline may reach: half again the part's widest as built. */
export const PROFILE_MAX_R = 1.5;
/** The most points a drawn rod line may have (more is dropped, not cut). */
export const ROD_MAX_POINTS = 24;
/** Where a rod line may go, in chord lengths: x along the chord, y off it. */
export const ROD_X: readonly [number, number] = [-0.5, 2];
export const ROD_Y: readonly [number, number] = [-1.5, 1.5];
/** An END nearer the start than this (chord lengths) draws no arm — no sweep, every rider on the hub:
 *  refused (`cleanRodPath` keeps no such line, rod-path.ts `movedRodPoint` keeps the end where it was). */
export const ROD_MIN_END = 0.05;
/** The thinnest and the thickest a rod may be drawn, in mm. */
export const ROD_THICK_MM: readonly [number, number] = [2, 60];

/** The thinnest and the thickest a cut part (a chair's seat or back) may be, in whole mm. */
export const CUT_THICK_MM: readonly [number, number] = [5, 200];
/** The most openings a cut part may have (more are dropped). */
export const OPENINGS_MAX = 6;
/** Every edge and every fill, in the order the cut card offers them, and each one's word. */
export const CUT_EDGES: readonly CutEdge[] = ["straight", "rounded", "carved"];
export const EDGE_LABEL: Record<CutEdge, string> = { straight: "ישר", rounded: "מעוגל", carved: "גילוף" };
export const OPENING_FILLS: readonly OpeningFill[] = ["empty", "cane", "lattice", "fabric"];
export const FILL_LABEL: Record<OpeningFill, string> = { empty: "ריק", cane: "קש", lattice: "שבכה", fabric: "בד" };

/** A shell's wall, whole mm: the thinnest and the thickest (W11). */
export const SHELL_WALL_MM: readonly [number, number] = [1, 20];
/** Every side count and every pleat, in the order the shell card offers them (board S4), and each one's
 *  word on the card and in a sentence (the tree, the sheet). */
export const SHELL_SIDES: readonly ShellSides[] = [0, 4, 6, 8];
export const SIDES_LABEL: Record<ShellSides, string> = { 0: "עגול", 4: "4", 6: "6", 8: "8" };
export const SIDES_WORDS: Record<ShellSides, string> = { 0: "עגול", 4: "מרובע", 6: "משושה", 8: "מתומן" };
export const SHELL_PLEATS: readonly ShellPleats[] = ["none", "fine", "wide"];
export const PLEATS_LABEL: Record<ShellPleats, string> = { none: "ללא", fine: "דקים", wide: "רחבים" };

/** Every section, in the order the rod card offers them, and each one's word. */
export const ROD_SECTIONS: readonly RodSection[] = ["round", "square", "flat", "rope", "ornate"];
export const SECTION_LABEL: Record<RodSection, string> = { round: "עגול", square: "מרובע", flat: "שטוח", rope: "חבל", ornate: "מעוטר" };
const ORNAMENTS: readonly RodOrnament[] = ["leaves", "beads"];
export const ORNAMENT_LABEL: Record<RodOrnament, string> = { leaves: "עלים", beads: "חרוזים" };

const pts = (...pairs: [number, number][]): RevolvePoint[] => pairs.map(([r, z]) => ({ r, z }));

// ── The galleries (board S2's tiles): one list per ROLE, each a unit profile bottom to top that
// reaches r = 1 (the part's widest as built) — the element model's presets wherever one fits. ──

const BODY: readonly TurnedPreset[] = [
  { key: "column", label: "עמוד", points: pts([1, 0], [0.8, 0.06], [0.6, 0.1], [0.6, 0.9], [0.8, 0.94], [1, 1]) },
  { key: "baluster", label: "בלוסטר", points: REVOLVE_PRESETS.baluster },
  { key: "pear", label: "אגס", points: pts([0.4, 0], [0.85, 0.15], [1, 0.3], [0.8, 0.5], [0.45, 0.75], [0.35, 0.92], [0.45, 1]) },
  { key: "rings", label: "טבעות", points: pts([0.6, 0], [1, 0.1], [0.6, 0.2], [1, 0.3], [0.6, 0.4], [1, 0.5], [0.6, 0.6], [1, 0.7], [0.6, 0.8], [1, 0.9], [0.6, 1]) },
  { key: "urn", label: "כד", points: REVOLVE_PRESETS.urn },
  { key: "hourglass", label: "שעון חול", points: pts([1, 0], [0.7, 0.2], [0.35, 0.5], [0.7, 0.8], [1, 1]) },
];
const BASE: readonly TurnedPreset[] = [
  { key: "round", label: "עגול", points: pts([1, 0], [1, 0.3], [0.75, 0.75], [0.35, 1]) },
  { key: "bell", label: "פעמון", points: pts([1, 0], [0.95, 0.15], [0.6, 0.4], [0.4, 0.75], [0.3, 1]) },
  { key: "steps", label: "מדרגות", points: pts([1, 0], [1, 0.33], [0.7, 0.33], [0.7, 0.66], [0.42, 0.66], [0.42, 1]) },
  { key: "ring", label: "טבעת", points: pts([0.7, 0], [1, 0.25], [1, 0.5], [0.7, 0.75], [0.45, 0.8], [0.4, 1]) },
];
const NECK: readonly TurnedPreset[] = [
  { key: "ring", label: "טבעת", points: pts([0.6, 0], [1, 0.3], [1, 0.7], [0.6, 1]) },
  { key: "ball", label: "כדור", points: pts([0.3, 0], [0.8, 0.15], [1, 0.5], [0.8, 0.85], [0.3, 1]) },
  { key: "bowl", label: "קערה", points: REVOLVE_PRESETS.bowl },
];
/** A candle's cup and a chandelier's drip pan. */
const CUP: readonly TurnedPreset[] = [
  { key: "cup", label: "כוס", points: pts([0.8, 0], [0.85, 0.1], [1, 1]) },
  { key: "bell", label: "פעמון", points: pts([0.35, 0], [0.5, 0.3], [0.85, 0.7], [1, 1]) },
  { key: "bowl", label: "קערה", points: REVOLVE_PRESETS.bowl },
  { key: "plate", label: "צלחת", points: pts([0.3, 0], [0.5, 0.4], [1, 0.7], [1, 1]) },
];
const CROWN: readonly TurnedPreset[] = [
  { key: "bell", label: "פעמון", points: pts([0.45, 0], [1, 0.45], [0.9, 0.8], [0.35, 1]) },
  { key: "dome", label: "כיפה", points: REVOLVE_PRESETS.dome },
  { key: "plate", label: "צלחת", points: pts([0.4, 0], [1, 0.3], [1, 0.6], [0.2, 1]) },
];
const CANDLE: readonly TurnedPreset[] = [
  { key: "straight", label: "ישר", points: pts([1, 0], [1, 1]) },
  { key: "taper", label: "מחודד", points: pts([1, 0], [0.85, 0.7], [0.4, 1]) },
  // Ribbed: a zig-zag up its side.
  { key: "ribbed", label: "מסולסל", points: pts([1, 0], [0.78, 0.1], [1, 0.2], [0.78, 0.3], [1, 0.4], [0.78, 0.5], [1, 0.6], [0.78, 0.7], [1, 0.8], [0.78, 0.9], [1, 1]) },
];

/** A candlestick's finial (plan 6b, L13): a knop on the axis's top — the first is the one it is added as. */
const FINIAL: readonly TurnedPreset[] = [
  { key: "ball", label: "כדור", points: pts([0.35, 0], [0.35, 0.1], [0.8, 0.22], [1, 0.5], [0.8, 0.8], [0.35, 0.96], [0, 1]) },
  { key: "pear", label: "אגס", points: pts([0.35, 0], [0.55, 0.1], [1, 0.35], [0.85, 0.6], [0.4, 0.85], [0, 1]) },
  { key: "spire", label: "חוד", points: pts([0.6, 0], [1, 0.08], [0.6, 0.18], [0.35, 0.45], [0, 1]) },
  { key: "crown", label: "כתר", points: pts([0.4, 0], [0.55, 0.2], [1, 0.55], [1, 0.72], [0.7, 0.72], [0.6, 0.85], [0, 1]) },
];
export const FINIAL_PRESET = FINIAL[0];

/** A lamp's bulb (plan 2026-12-16 part shapes 7, G15): the glass round its filament, socket (z 0) to tip. */
const BULB: readonly TurnedPreset[] = [
  { key: "edison", label: "אדיסון", points: pts([0.36, 0], [0.42, 0.15], [0.85, 0.4], [1, 0.65], [0.7, 0.9], [0.05, 1]) },
  { key: "globe", label: "כדור", points: pts([0.3, 0], [0.34, 0.1], [0.8, 0.26], [1, 0.52], [0.86, 0.8], [0.45, 0.96], [0, 1]) },
  { key: "candle", label: "נר", points: pts([0.45, 0], [0.5, 0.2], [0.9, 0.42], [1, 0.58], [0.6, 0.85], [0, 1]) },
  { key: "tube", label: "צינור", points: pts([0.6, 0], [1, 0.06], [1, 0.92], [0.6, 1], [0, 1]) },
];

/** A vessel's body (plan 2026-12-16 part shapes 7, G15): the outer lines of the room's own vessels
 *  (lib/scene/items.ts VESSEL_PROFILES — check:scene-product-parts holds them together), r 1 = the widest,
 *  without the closed bottom the recipe adds — laid by the recipe from the floor (or the bottom) to the lip. */
const VESSEL: readonly TurnedPreset[] = [
  { key: "vase", label: "כד", points: pts([0.32, 0], [0.32, 0.04], [0.6, 0.3], [0.86, 0.7], [1, 1]) },
  { key: "trumpet", label: "חצוצרה", points: pts([0.62, 0], [0.62, 0.015], [0.2, 0.04], [0.09, 0.07], [0.07, 0.4], [0.12, 0.43], [0.08, 0.47], [0.3, 0.6], [0.62, 0.8], [1, 1]) },
  { key: "cylinder", label: "גליל", points: pts([1, 0], [1, 1]) },
  { key: "pedestal", label: "רגל גבוהה", points: pts([0.5, 0], [0.5, 0.05], [0.16, 0.16], [0.11, 0.34], [0.22, 0.42], [0.72, 0.62], [0.96, 0.88], [1, 1]) },
  // The urn's line, 0.98 at its widest, read as 1.
  { key: "urn", label: "אמפורה", points: pts([0.429, 0], [0.429, 0.04], [0.367, 0.08], [0.735, 0.26], [1, 0.46], [0.918, 0.64], [0.592, 0.8], [0.51, 0.87], [0.633, 0.96], [0.694, 1]) },
  { key: "bowl", label: "קערה", points: pts([0.45, 0], [0.78, 0.35], [0.96, 0.8], [1, 1]) },
];
/** A vessel's foot (G15): the solid from the bottom up to the inner floor, r 1 = its widest. */
const FOOT: readonly TurnedPreset[] = [
  { key: "disc", label: "דיסק", points: pts([1, 0], [1, 0.1], [0.3, 0.16], [0.26, 1]) },
  { key: "step", label: "מדרגה", points: pts([1, 0], [1, 0.14], [0.72, 0.14], [0.72, 0.3], [0.42, 0.3], [0.36, 1]) },
  { key: "trumpet", label: "חצוצרה", points: pts([1, 0], [0.96, 0.05], [0.62, 0.22], [0.4, 0.5], [0.3, 1]) },
  { key: "knob", label: "כפתור", points: pts([1, 0], [1, 0.08], [0.3, 0.14], [0.26, 0.4], [0.5, 0.52], [0.26, 0.64], [0.28, 1]) },
];

/** A rim's SECTION (plan 2026-12-16 part shapes 7, G13): a ring round a vessel's lip has no line from its
 *  axis, so its tiles are the cut through the ring — u across the band (0 its inside, 1 its outside), z up
 *  (0 its bottom, 1 the lip) — one closed loop, inside-bottom → outside → top → inside. lib/scene/items.ts
 *  withGlass lays it in the band's envelope, following the wall. */
const loop = (pairs: [number, number][]): RevolvePoint[] => {
  const out = pts(...pairs.map(([r, z]): [number, number] => [Math.round(r * 1000) / 1000, Math.round(z * 1000) / 1000]));
  return out.length && (out[0].r !== out[out.length - 1].r || out[0].z !== out[out.length - 1].z) ? [...out, { ...out[0] }] : out;
};
/** A rolled lip: the round bead it is built as. */
const ROLLED = loop(Array.from({ length: 17 }, (_, i): [number, number] => [0.5 + 0.5 * Math.sin((i * Math.PI) / 8), 0.5 - 0.5 * Math.cos((i * Math.PI) / 8)]));
/** Three pearls stacked up the band, each a half ring proud of a flat inside. */
const PEARLS = loop([
  [0, 0],
  ...[0, 1, 2].flatMap((k) => [-90, -60, -30, 0, 30, 60, 90].slice(k ? 1 : 0).map((deg): [number, number] => [0.25 + 0.75 * Math.cos((deg * Math.PI) / 180), (k + 0.5) / 3 + Math.sin((deg * Math.PI) / 180) / 6])),
  [0, 1],
]);
/** Whether part `key` of `kind` is a RING whose tiles are its section (a vase's rim): it takes a tile alone —
 *  no drawn outline, no part mode, which draw a line from the axis (plan 2026-12-16 part shapes 7, G13). */
export const takesSection = (kind: SymbolKind | null | undefined, key: PartKey): boolean => kind === "vase" && key === "rim";
const RIM: readonly TurnedPreset[] = [
  { key: "rolled", label: "מגולגלת", points: ROLLED },
  { key: "flat", label: "שטוחה", points: loop([[0.25, 0], [0.94, 0], [1, 0.06], [1, 0.94], [0.94, 1], [0.25, 1]]) },
  { key: "beads", label: "חרוזים", points: PEARLS },
];

/** Which gallery each turned part of each product draws from. The lamp's (plan 2026-12-16 part shapes 7,
 *  G15): its foot a base's, its stem a body's, its finial a finial's, its bulb a bulb's; a vase's body a
 *  vessel's, its foot a foot's and its rim a rim's SECTION (all three laid by its recipe — recipeLaid). */
const GALLERY: Partial<Record<SymbolKind, Record<PartKey, readonly TurnedPreset[]>>> = {
  candlestick: { base: BASE, neck: NECK, body: BODY, finial: FINIAL, cup: CUP, candles: CANDLE },
  chandelier: { column: BODY, crown: CROWN, bobeches: CUP, candles: CANDLE },
  lamp: { base: BASE, stem: BODY, finial: FINIAL, bulb: BULB },
  vase: { body: VESSEL, foot: FOOT, rim: RIM },
};

// ── The rod gallery: one list of arm lines for both products, each from (0, 0) to (1, 0) in the chord
// frame (x along the arm, y off it, up +). Curves are cubic, control points in the same frame. ──
const xy = (x: number, y: number): Point => ({ x, y });
const bow = (x1: number, y1: number, x2: number, y2: number): RodCurve => ({ c1: xy(x1, y1), c2: xy(x2, y2) });
/** The "מעוגל" arm (EVE-139, Ravid: "the arms of a chandelier or a candlestick can be rounded / curved,
 *  not only straight … with its curve set"): one even arc from start to end that rises `bow` chord
 *  lengths at its middle — a cubic whose handles stand at the thirds, 4/3·bow off the chord, so the
 *  curve's middle is exactly `bow` off it. */
export const ROUND_ARM = "round";
/** The round arm's bow when none is typed: a quarter of its reach, upward. */
export const ROUND_BOW = 0.25;
/** The bow a round arm may take, either way — past 0.6 a cubic arc folds back on itself. */
export const ROUND_BOW_MAX = 0.6;
export const ROUND_BOW_MIN = 0.05;
/** The round arm's line for `bow` (chord lengths, + up). */
export function roundArmPath(bowFrac: number): RodPath {
  const k = Math.round(((4 / 3) * bowFrac) * 1000) / 1000;
  return { points: [xy(0, 0), xy(1, 0)], curves: [bow(0.333, k, 0.667, k)] };
}
/** A stored bow held to its range: whole hundredths, |bow| in [ROUND_BOW_MIN, ROUND_BOW_MAX]; undefined
 *  when it is no number (or rounds to nothing). */
export function cleanBow(v: unknown): number | undefined {
  if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
  const m = Math.min(ROUND_BOW_MAX, Math.max(ROUND_BOW_MIN, Math.abs(v)));
  return Math.round(Math.sign(v) * m * 100) / 100 || undefined;
}

const ARM: readonly RodPreset[] = [
  { key: "straight", label: "ישר", path: [xy(0, 0), xy(1, 0)], edgeCurves: [null] },
  { key: ROUND_ARM, label: "מעוגל", path: roundArmPath(ROUND_BOW).points, edgeCurves: roundArmPath(ROUND_BOW).curves },
  { key: "s", label: "S", path: [xy(0, 0), xy(0.5, -0.12), xy(1, 0)], edgeCurves: [bow(0.15, -0.22, 0.32, -0.2), bow(0.68, -0.04, 0.88, 0.2)] },
  { key: "c", label: "C", path: [xy(0, 0), xy(1, 0)], edgeCurves: [bow(0.1, -0.45, 0.9, -0.45)] },
  { key: "scroll", label: "מגילה", path: [xy(0, 0), xy(0.14, -0.2), xy(0.3, -0.06), xy(1, 0)], edgeCurves: [bow(0.04, -0.12, 0.14, -0.26), bow(0.14, -0.12, 0.24, -0.04), bow(0.55, -0.1, 0.85, 0.12)] },
  { key: "swan", label: "ברבור", path: [xy(0, 0), xy(0.35, 0.35), xy(1, 0)], edgeCurves: [bow(0, 0.3, 0.15, 0.45), bow(0.6, 0.3, 0.95, 0.2)] },
];
/** A vase's handles (plan 2026-12-16 part shapes 7, G14, G15): from the shoulder (0) up to under the lip (1)
 *  — the chord runs up and IN, so y, "up" off it, is OUT, away from the body. Every tile bows out and ends
 *  on the lip's attachment as built. */
const HANDLE: readonly RodPreset[] = [
  { key: "c", label: "C", path: [xy(0, 0), xy(1, 0)], edgeCurves: [bow(0.05, 0.5, 0.95, 0.5)] },
  { key: "ear", label: "אוזן", path: [xy(0, 0), xy(1, 0)], edgeCurves: [bow(-0.2, 0.62, 0.8, 0.85)] },
  { key: "s", label: "S", path: [xy(0, 0), xy(0.5, 0.2), xy(1, 0)], edgeCurves: [bow(0.1, 0.45, 0.3, 0.4), bow(0.7, 0, 0.85, -0.06)] },
  { key: "loop", label: "לולאה", path: [xy(0, 0), xy(0.5, 0.55), xy(1, 0)], edgeCurves: [bow(-0.1, 0.25, 0.15, 0.6), bow(0.85, 0.5, 1.1, 0.25)] },
];
/** A chair's legs (plan 2026-12-16 part shapes 7, G15): read from the seat down (PartDef.from), so x runs
 *  from the leg's top (0) to its foot (1), which every tile keeps — and y, "up" off a chord that points
 *  down, is OUT, away from the chair. A splay (פישוק, the legs' reach) moves the foot; a tile never does. */
const LEGS: readonly RodPreset[] = [
  { key: "straight", label: "ישרה", path: [xy(0, 0), xy(1, 0)], edgeCurves: [null] },
  // Down from the seat, then the foot sweeps out: the leg lies inside its chord.
  { key: "sabre", label: "סייבר", path: [xy(0, 0), xy(1, 0)], edgeCurves: [bow(0.4, -0.14, 0.85, -0.1)] },
  // A knee out under the seat, an ankle in, the foot turned out.
  { key: "cabriole", label: "קבריולה", path: [xy(0, 0), xy(0.62, -0.02), xy(1, 0)], edgeCurves: [bow(0.08, 0.16, 0.38, 0.12), bow(0.8, -0.09, 0.94, -0.06)] },
  // One curve out, like a blade.
  { key: "sword", label: "חרב", path: [xy(0, 0), xy(1, 0)], edgeCurves: [bow(0.3, 0.12, 0.7, 0.12)] },
  // Straight, with beads turned along it.
  { key: "turned", label: "מסובבת", path: [xy(0, 0), xy(1, 0)], edgeCurves: [null], ornament: "beads" },
];

// ── The shell galleries (board S4, W9): unit side outlines bottom to top, r 1 = the part's widest as
// built. A tile may set the sides too (מרובע). ──
const SHADE: readonly ShellPreset[] = [
  { key: "drum", label: "תוף", points: pts([1, 0], [1, 1]) },
  { key: "cone", label: "חרוט", points: pts([1, 0], [0.6, 1]) },
  { key: "bell", label: "פעמון", points: pts([1, 0], [0.9, 0.1], [0.62, 0.5], [0.52, 1]) },
  { key: "empire", label: "אימפריה", points: pts([1, 0], [0.74, 0.35], [0.55, 0.7], [0.45, 1]) },
  { key: "square", label: "מרובע", points: pts([1, 0], [0.7, 1]), sides: 4 },
];
const GUARD: readonly ShellPreset[] = [
  { key: "cylinder", label: "גליל", points: pts([1, 0], [1, 1]) },
  // Today's tulip (lib/scene/items.ts tulipGlass), its outer line.
  { key: "tulip", label: "צבעוני", points: pts([0.44, 0], [0.44, 0.04], [0.64, 0.12], [0.84, 0.24], [0.9, 0.36], [0.86, 0.5], [0.78, 0.66], [0.76, 0.78], [0.84, 0.9], [1, 1]) },
  { key: "chimney", label: "ארובה", points: pts([0.7, 0], [1, 0.35], [0.75, 0.8], [0.8, 1]) },
  { key: "flare", label: "פעמון הפוך", points: pts([0.55, 0], [0.8, 0.4], [1, 1]) },
];
const GLOBE: readonly ShellPreset[] = [
  // A ball cut level at its fitter (bottom) and its neck (top).
  { key: "ball", label: "כדור", points: pts([0.38, 0], [0.71, 0.08], [0.92, 0.27], [1, 0.5], [0.92, 0.73], [0.71, 0.92], [0.38, 1]) },
  { key: "egg", label: "ביצה", points: pts([0.35, 0], [0.75, 0.08], [0.97, 0.26], [1, 0.42], [0.92, 0.62], [0.7, 0.82], [0.3, 1]) },
  { key: "mushroom", label: "פטרייה", points: pts([1, 0], [1, 0.12], [0.95, 0.45], [0.75, 0.75], [0.4, 0.95], [0.2, 1]) },
  { key: "bell", label: "פעמון", points: pts([1, 0], [0.9, 0.12], [0.6, 0.45], [0.42, 0.8], [0.22, 1]) },
];
/** A skirt's flare from the hem (z 0) up to the seat's edge (z 1, r 1). */
const SKIRT: readonly ShellPreset[] = [
  { key: "straight", label: "ישרה", points: pts([1, 0], [1, 1]) },
  { key: "flared", label: "מתרחבת", points: pts([1.2, 0], [1, 1]) },
  { key: "bell", label: "פעמון", points: pts([1.25, 0], [1.05, 0.4], [1, 1]) },
];

/** Which gallery each shell part of each product draws from — every shell part has one. */
const SHELL_GALLERY: Partial<Record<SymbolKind, Record<PartKey, readonly ShellPreset[]>>> = {
  lamp: { shade: SHADE },
  chandelier: { armShades: SHADE, drum: SHADE, globes: GLOBE },
  candlestick: { guards: GUARD, shades: SHADE },
  chair: { skirt: SKIRT },
};
/** Every shell field, and a skirt's: its flare and its pleats — it follows its seat's edge, has no
 *  ends and is one cloth (W8). */
const SHELL_FIELDS: readonly ShellField[] = ["outline", "sides", "pleats", "ends", "wall"];
const SKIRT_FIELDS: readonly ShellField[] = ["outline", "pleats"];

/** The shell gallery of a part — S4's tiles; [] where the part is no shell. */
export function shellGallery(kind: SymbolKind | undefined, key: PartKey): readonly ShellPreset[] {
  return (kind && SHELL_GALLERY[kind]?.[key]) || [];
}

/** The picture shell part `key` is a shell of — each key is one picture's (a lamp's shade, a chandelier's
 *  drum, a candlestick's guards, a chair's skirt): what a scene, which does not say what it is a picture
 *  of, is read by (lib/scene/pieces.ts shellParts). */
export function shellKindOf(key: PartKey): SymbolKind | undefined {
  return (Object.keys(SHELL_GALLERY) as SymbolKind[]).find((k) => !!SHELL_GALLERY[k]?.[key]);
}

/** The shell key a built piece is part of: the piece itself, or — a lamp's shade built as two faces —
 *  `shade.outside` / `shade.inside` its `shade`. Undefined for a piece of no shell. The editor
 *  (lib/scene/pieces.ts shellParts) and the build sheet read a shade's faces by this one rule. */
export function shellKeyOfPiece(piece: string): PartKey | undefined {
  const key = (piece.startsWith("shade.") ? "shade" : piece) as PartKey;
  return shellKindOf(key) ? key : undefined;
}

/** What shell part `key` of `kind` offers (W8) — the card, `cleanForms` and check:part-fields read this
 *  one table; [] for a part that is no shell. A copy built of pieces offers less (its outline alone — the
 *  editor reads that off the build, lib/scene/pieces.ts shellParts). */
export function shellFieldsOf(kind: SymbolKind | undefined, key: PartKey): readonly ShellField[] {
  if (!shellGallery(kind, key).length) return [];
  return kind === "chair" ? SKIRT_FIELDS : SHELL_FIELDS;
}

/** The outline a shell part is reshaped to: its drawn profile, else its tile's, else none (as built). */
export function shellProfileOf(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): RevolvePoint[] | null {
  if (form?.profile?.length) return form.profile;
  if (form?.preset) return shellGallery(kind, key).find((p) => p.key === form.preset)?.points ?? null;
  return null;
}

/** The sides a shell is built with: stated, else its tile's, else undefined (as built). */
export function shellSidesOf(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): ShellSides | undefined {
  if (form?.sides !== undefined) return form.sides;
  return form?.preset ? shellGallery(kind, key).find((p) => p.key === form.preset)?.sides : undefined;
}

/** Which gallery each rod part of each product draws from — a lamp's arm too (plan 2026-12-16 part shapes
 *  7, G7). The chair's frame has none. */
const ROD_GALLERY: Partial<Record<SymbolKind, Record<PartKey, readonly RodPreset[]>>> = {
  candlestick: { arms: ARM },
  chandelier: { arms: ARM },
  lamp: { arm: ARM },
  chair: { legs: LEGS },
  vase: { handles: HANDLE },
};

// ── The cut galleries (board S4): closed outlines in the part's FRACTION frame — x and y 0..1, (0, 0)
// the bottom-start corner as drawn — each filling its envelope. A curve is cubic, its control points
// absolute in the same frame; a quarter of a circle or an ellipse uses the usual 0.5523 of its radius. ──
const K = 0.5523;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const fp = (x: number, y: number): Point => ({ x: r3(x), y: r3(y) });
const cv = (x1: number, y1: number, x2: number, y2: number): RodCurve => ({ c1: fp(x1, y1), c2: fp(x2, y2) });
const square = (x0: number, y0: number, x1: number, y1: number): Point[] => [fp(x0, y0), fp(x1, y0), fp(x1, y1), fp(x0, y1)];
/** An ellipse through its four extremes: bottom (cx, y0), end (x1, cy), top (cx, y1), start (x0, cy). */
function ellipse(x0: number, y0: number, x1: number, y1: number, cy = (y0 + y1) / 2): { outline: Point[]; edgeCurves: RodCurve[] } {
  const cx = (x0 + x1) / 2;
  const rx = (x1 - x0) / 2;
  return {
    outline: [fp(cx, y0), fp(x1, cy), fp(cx, y1), fp(x0, cy)],
    edgeCurves: [
      cv(cx + rx * K, y0, x1, cy - (cy - y0) * K),
      cv(x1, cy + (y1 - cy) * K, cx + rx * K, y1),
      cv(cx - rx * K, y1, x0, cy + (y1 - cy) * K),
      cv(x0, cy - (cy - y0) * K, cx - rx * K, y0),
    ],
  };
}
/** A round top over straight sides: the sides rise to `spring`, the arc to 1. */
function arch(spring: number): { outline: Point[]; edgeCurves: (RodCurve | null)[] } {
  const rise = 1 - spring;
  return {
    outline: [fp(0, 0), fp(1, 0), fp(1, spring), fp(0.5, 1), fp(0, spring)],
    edgeCurves: [null, null, cv(1, spring + rise * K, 0.5 + 0.5 * K, 1), cv(0.5 - 0.5 * K, 1, 0, spring + rise * K), null],
  };
}
const RECT = { outline: square(0, 0, 1, 1), edgeCurves: [null, null, null, null] };
const SLOT = (y0: number, y1: number): CutOpening => ({ outline: square(0.12, y0, 0.88, y1), fill: "empty" });

const BACK: readonly CutPreset[] = [
  { key: "rect", label: "מלבן", ...RECT },
  // A tall egg, its widest a little below the middle.
  { key: "medallion", label: "מדליון", ...ellipse(0, 0, 1, 1, 0.45) },
  // A flat top, its sides curving in to a point at the bottom.
  {
    key: "shield",
    label: "מגן",
    outline: [fp(0.5, 0), fp(1, 0.55), fp(1, 1), fp(0, 1), fp(0, 0.55)],
    edgeCurves: [cv(0.8, 0.05, 1, 0.3), null, null, null, cv(0, 0.3, 0.2, 0.05)],
  },
  // A frame with four empty slots between its rungs.
  { key: "ladder", label: "סולם", ...RECT, openings: [SLOT(0.12, 0.26), SLOT(0.32, 0.46), SLOT(0.52, 0.66), SLOT(0.72, 0.86)] },
  { key: "arch", label: "קשת", ...arch(0.6) },
];
const rc = 0.15;
const SEAT: readonly CutPreset[] = [
  { key: "square", label: "ריבוע", ...RECT },
  { key: "round", label: "עגול", ...ellipse(0, 0, 1, 1) },
  // Wider at the front (y 0, the edge one sits at).
  { key: "trapezoid", label: "טרפז", outline: [fp(0, 0), fp(1, 0), fp(0.85, 1), fp(0.15, 1)], edgeCurves: [null, null, null, null] },
  // A square with rounded corners.
  {
    key: "rounded",
    label: "מעוגל",
    outline: [fp(rc, 0), fp(1 - rc, 0), fp(1, rc), fp(1, 1 - rc), fp(1 - rc, 1), fp(rc, 1), fp(0, 1 - rc), fp(0, rc)],
    edgeCurves: [
      null,
      cv(1 - rc + rc * K, 0, 1, rc - rc * K),
      null,
      cv(1, 1 - rc + rc * K, 1 - rc + rc * K, 1),
      null,
      cv(rc - rc * K, 1, 0, 1 - rc + rc * K),
      null,
      cv(0, rc - rc * K, rc - rc * K, 0),
    ],
  },
];

/** The shapes an opening may start as (the cut card's tiles), each in a unit box the editor places and
 *  stretches: a tall ellipse, a rectangle, an arch, a circle. */
export const OPENING_PRESETS: readonly CutPreset[] = [
  { key: "ellipse", label: "אליפסה", ...ellipse(0.2, 0, 0.8, 1) },
  { key: "rect", label: "מלבן", ...RECT },
  { key: "arch", label: "קשת", ...arch(0.5) },
  { key: "circle", label: "עיגול", ...ellipse(0, 0, 1, 1) },
];

/** Which gallery each cut part of each product draws from — a chair's seat, back and back fill (C10).
 *  The cushion follows the seat; a stone part (crystal, drops) is a strand, with no gallery (C3). */
const CUT_GALLERY: Partial<Record<SymbolKind, Record<PartKey, readonly CutPreset[]>>> = {
  chair: { seat: SEAT, back: BACK, backPanel: BACK },
};
/** The stone parts: the cut parts whose form is a strand. */
const STRAND_PARTS: Partial<Record<SymbolKind, readonly PartKey[]>> = {
  chandelier: ["crystal"],
  candlestick: ["drops"],
};

/** The outline gallery of a cut part — S4's tiles; [] where the part has none. */
export function cutGallery(kind: SymbolKind | undefined, key: PartKey): readonly CutPreset[] {
  return (kind && CUT_GALLERY[kind]?.[key]) || [];
}

/** Whether part `key` of `kind` takes a cut OUTLINE (with its thickness, edge and openings) — a chair's
 *  seat, back and back fill. */
export function takesOutline(kind: SymbolKind | undefined, key: PartKey): boolean {
  return cutGallery(kind, key).length > 0;
}

/** Whether part `key` of `kind` takes a STRAND — a chandelier's crystal, a candlestick's drops. */
export function takesStrand(kind: SymbolKind | undefined, key: PartKey): boolean {
  return !!kind && !!STRAND_PARTS[kind]?.includes(key);
}

/** The kinds whose EVERY part is offered a shape (Plan 1's candlestick and chandelier, Plan 4's chair).
 *  A kind NOT listed here is offered part by part — only where a gallery of its own says so (the lamp,
 *  Plan 7: never its trim or fringe). A new kind whose every part should take a shape is added HERE by
 *  hand; nothing derives it (PR #70 review, #8). */
const WHOLE: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["candlestick", "chandelier", "chair"]);
/** Whether a product of this kind offers part `key` a shape — the "צורה" card and part mode (with no key:
 *  whether it offers any part one). Plan 1 shapes the candlestick and the chandelier; Plan 4 the chair's
 *  cut parts (its seat, back and back fill — `CUT_GALLERY`); Plan 5 every shell part (`SHELL_GALLERY`);
 *  Plan 7 the LAMP part by part — its shade, and every part with a gallery of its own (its base, stem,
 *  finial, bulb and arm), never its trim or fringe. The card still shows only where the build has the
 *  part as a stack, a run or a shell (the editor reads that off its own view). */
export function reshapeable(kind: SymbolKind | undefined, key?: PartKey): boolean {
  if (!kind) return false;
  if (WHOLE.has(kind)) return true;
  if (key === undefined) return !!SHELL_GALLERY[kind] || !!GALLERY[kind] || !!ROD_GALLERY[kind];
  return shellGallery(kind, key).length > 0 || turnedGallery(kind, key).length > 0 || rodGallery(kind, key).length > 0;
}

/** The parts a kind's RECIPE lays from their forms and sizes (plan 2026-12-16 part shapes 7, G12): a vase's
 *  body, foot and rim are laid in their own envelopes by lib/scene/items.ts vaseBody, then built as a vessel
 *  (its floor, its lip, its inside, its relief) — never reshaped or sized by withForms' passes, which would
 *  turn a split foot twice and leave the inside where the outside was. */
const RECIPE_LAID: Partial<Record<SymbolKind, readonly PartKey[]>> = { vase: ["body", "foot", "rim"] };
/** Whether part `key` of `kind` is laid by its recipe, not by a pass (RECIPE_LAID). */
export const recipeLaid = (kind: SymbolKind | null | undefined, key: PartKey): boolean => !!kind && !!RECIPE_LAID[kind]?.includes(key);

/** The turned gallery of a part — S2's tiles; [] where the part has none. */
export function turnedGallery(kind: SymbolKind | undefined, key: PartKey): readonly TurnedPreset[] {
  return (kind && GALLERY[kind]?.[key]) || [];
}

/** The line gallery of a rod part — the tiles of its צורה card; [] where the part has none. */
export function rodGallery(kind: SymbolKind | undefined, key: PartKey): readonly RodPreset[] {
  return (kind && ROD_GALLERY[kind]?.[key]) || [];
}

/** The line a rod part is reshaped to: its drawn path (with its curves, straight where it has none),
 *  else its preset's, else none — the arm as built. */
export function rodPathOf(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): RodPath | null {
  if (form?.path && form.path.length >= 2) {
    const curves = form.edgeCurves?.length === form.path.length - 1 ? form.edgeCurves : form.path.slice(1).map(() => null);
    return { points: form.path, curves };
  }
  if (form?.preset) {
    const tile = rodGallery(kind, key).find((p) => p.key === form.preset);
    if (tile?.key === ROUND_ARM) return roundArmPath(form.bow ?? ROUND_BOW);
    if (tile) return { points: tile.path, curves: tile.edgeCurves };
  }
  return null;
}

/** What a rod part carries along it: its form's ornament, else — while a gallery tile is its line (no
 *  drawn path) — the tile's own (a turned leg's beads). */
export function rodOrnamentOf(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): RodOrnament | undefined {
  if (form?.ornament) return form.ornament;
  if (!form?.preset || (form.path && form.path.length >= 2)) return undefined;
  return rodGallery(kind, key).find((p) => p.key === form.preset)?.ornament;
}

/** The outline a part is reshaped to: its drawn profile, else its preset's, else none. */
export function turnedProfileOf(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): RevolvePoint[] | null {
  if (form?.profile?.length) return form.profile;
  if (form?.preset) return turnedGallery(kind, key).find((p) => p.key === form.preset)?.points ?? null;
  return null;
}

/** Part `key`'s form on a row, if it has one. */
export function formAt(appearance: MapAppearance | undefined, key: PartKey): PartForm | undefined {
  return appearance?.forms?.[key];
}

/** A new appearance with part `key`'s form set — `null` clears it (back to the recipe's shape), and a
 *  `forms` left empty is deleted, so a row cleared is byte-equal to one never touched. */
export function patchForm(appearance: MapAppearance, key: PartKey, form: PartForm | null): MapAppearance {
  const forms = { ...appearance.forms };
  if (form) forms[key] = form;
  else delete forms[key];
  const next: MapAppearance = { ...appearance, forms };
  if (!Object.keys(forms).length) delete next.forms;
  return next;
}

const round = (v: number) => Math.round(v * 1000) / 1000;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** A drawn outline as it may be stored — 2 to PROFILE_MAX_POINTS points, every number finite, r held
 *  to [0, PROFILE_MAX_R], z to [0, 1], bottom to top with the first at 0 and the last at 1 — else
 *  null (dropped: a payload no editor made is not guessed at). */
function cleanProfile(raw: unknown): RevolvePoint[] | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > PROFILE_MAX_POINTS) return null;
  const out: RevolvePoint[] = [];
  for (const p of raw) {
    if (!isRecord(p) || typeof p.r !== "number" || typeof p.z !== "number" || !Number.isFinite(p.r) || !Number.isFinite(p.z)) return null;
    out.push({ r: round(clamp(p.r, 0, PROFILE_MAX_R)), z: round(clamp(p.z, 0, 1)) });
  }
  out.sort((a, b) => a.z - b.z);
  out[0] = { ...out[0], z: 0 };
  out[out.length - 1] = { ...out[out.length - 1], z: 1 };
  return out;
}

/** The narrowest a drawn point stands off the axis — a needle, never a hole through the part. */
export const PROFILE_MIN_R = 0.02;

/** An outline as part mode edits it: clean (cleanProfile), each r at least PROFILE_MIN_R. The shape
 *  editor's own helpers (lib/element/revolve.ts) hold r to 1 — the plan's rim — and a part may be
 *  drawn up to PROFILE_MAX_R of the stack it replaces. */
function editable(points: readonly RevolvePoint[]): RevolvePoint[] {
  const pts = cleanProfile(points) ?? [
    { r: 1, z: 0 },
    { r: 1, z: 1 },
  ];
  return pts.map((p) => ({ r: Math.max(PROFILE_MIN_R, p.r), z: p.z }));
}

/** Point `i` moved to (r, z): held between its neighbours' heights, the first and last only sideways,
 *  r to [PROFILE_MIN_R, PROFILE_MAX_R]. */
export function movedFormPoint(points: readonly RevolvePoint[], i: number, r: number, z: number): RevolvePoint[] {
  const pts = editable(points);
  if (i < 0 || i >= pts.length || !Number.isFinite(r) || !Number.isFinite(z)) return pts;
  const last = pts.length - 1;
  const zz = i === 0 ? 0 : i === last ? 1 : clamp(z, pts[i - 1].z, pts[i + 1].z);
  pts[i] = { r: round(clamp(r, PROFILE_MIN_R, PROFILE_MAX_R)), z: round(zz) };
  return pts;
}

/** A point added at (r, z) — strictly between the ends, never past PROFILE_MAX_POINTS. */
export function addedFormPoint(points: readonly RevolvePoint[], r: number, z: number): RevolvePoint[] {
  const pts = editable(points);
  if (pts.length >= PROFILE_MAX_POINTS || !Number.isFinite(r) || !Number.isFinite(z)) return pts;
  return editable([...pts, { r: clamp(r, PROFILE_MIN_R, PROFILE_MAX_R), z: clamp(z, 0.001, 0.999) }]);
}

/** Point `i` taken out — never the first or the last, never below two points. */
export function removedFormPoint(points: readonly RevolvePoint[], i: number): RevolvePoint[] {
  const pts = editable(points);
  if (i <= 0 || i >= pts.length - 1) return pts;
  return pts.filter((_, k) => k !== i);
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** A rod point held to the line's bounds, three decimals — null when it is no point. */
function cleanRodPoint(raw: unknown): Point | null {
  if (!isRecord(raw) || !finite(raw.x) || !finite(raw.y)) return null;
  return { x: round(clamp(raw.x, ROD_X[0], ROD_X[1])), y: round(clamp(raw.y, ROD_Y[0], ROD_Y[1])) };
}

/** A line as it may be stored or edited: 2..ROD_MAX_POINTS finite points, the first set to (0, 0), the
 *  rest clamped to ROD_X/ROD_Y, 3 decimals, the end at least ROD_MIN_END from the start; curves of the
 *  wrong length dropped (every edge straight), one that is no curve straight; else null (dropped, never
 *  cut — a part with no line is drawn as built). */
export function cleanRodPath(points: unknown, curves: unknown): RodPath | null {
  if (!Array.isArray(points) || points.length < 2 || points.length > ROD_MAX_POINTS) return null;
  const out: Point[] = [];
  for (const p of points) {
    const q = cleanRodPoint(p);
    if (!q) return null;
    out.push(q);
  }
  out[0] = { x: 0, y: 0 };
  const end = out[out.length - 1];
  if (Math.hypot(end.x, end.y) < ROD_MIN_END) return null;
  const edges = out.length - 1;
  const kept: (RodCurve | null)[] = Array.isArray(curves) && curves.length === edges
    ? curves.map((c) => {
        const c1 = isRecord(c) ? cleanRodPoint(c.c1) : null;
        const c2 = isRecord(c) ? cleanRodPoint(c.c2) : null;
        return c1 && c2 ? { c1, c2 } : null;
      })
    : out.slice(1).map(() => null);
  return { points: out, curves: kept };
}

/** A rod's two diameters, each held to ROD_THICK_MM and to whole millimetres (DECIDE 11) — null unless exactly two finite numbers. */
function cleanThick(raw: unknown): [number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 2 || !finite(raw[0]) || !finite(raw[1])) return null;
  return [Math.round(clamp(raw[0], ROD_THICK_MM[0], ROD_THICK_MM[1])), Math.round(clamp(raw[1], ROD_THICK_MM[0], ROD_THICK_MM[1]))];
}

/** A cut part's outline frame: fractions of its envelope, three decimals. Curves are held to it too, so
 *  a curved edge (inside its control points' hull) never leaves the envelope. */
const CUT_FRAME: OutlineFrame = { x: [0, 1], y: [0, 1], decimals: 3 };
/** The part's envelope itself — what a cut part with no outline and no preset is. */
const ENVELOPE: Outline = { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], curves: [null, null, null, null] };
/** How many entries of a hostile list are looked at, at most — each costs an outline test. */
const OPENINGS_SCAN = OPENINGS_MAX * 4;

type Box = [number, number, number, number];
const boxOf = (o: Outline): Box => {
  const pts = sampledOutline(o);
  return [Math.min(...pts.map((p) => p.x)), Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y))];
};
const overlaps = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** A cut part's openings as they may be stored: each a clean closed outline (cleanOutline, in the fraction
 *  frame) with a known fill, INSIDE `outer` as drawn (insideOutline — every sampled point, no edge
 *  crossing), its box overlapping no earlier opening's; at most OPENINGS_MAX. Undefined when none is left. */
function cleanOpenings(raw: unknown, outer: Outline): CutOpening[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: CutOpening[] = [];
  const boxes: Box[] = [];
  for (const o of raw.slice(0, OPENINGS_SCAN)) {
    if (out.length >= OPENINGS_MAX) break;
    if (!isRecord(o)) continue;
    const fill = OPENING_FILLS.find((f) => f === o.fill);
    const shape = fill ? cleanOutline(o.outline, o.edgeCurves, CUT_FRAME) : null;
    if (!fill || !shape || !insideOutline(shape, outer)) continue;
    const box = boxOf(shape);
    if (boxes.some((b) => overlaps(b, box))) continue;
    boxes.push(box);
    const opening: CutOpening = { outline: shape.points, fill };
    if (Array.isArray(o.edgeCurves) && o.edgeCurves.length === shape.points.length) opening.edgeCurves = shape.curves;
    out.push(opening);
  }
  return out.length ? out : undefined;
}

/** A cut part's thickness, held to CUT_THICK_MM, whole mm — undefined unless a finite number above 0. */
function cleanCutThick(raw: unknown): number | undefined {
  if (!finite(raw) || raw <= 0) return undefined;
  return Math.round(clamp(raw, CUT_THICK_MM[0], CUT_THICK_MM[1]));
}

/**
 * What a stored map may hold: the TURNED, ROD, CUT and SHELL parts the kind has (any style — a form on a part this
 * style does not build is kept and ignored), each keeping only its own kind's fields — turned: a preset
 * of that part's gallery and/or a clean drawn outline (cleanProfile); rod: a preset of its line gallery,
 * a clean drawn line with its curves (cleanRodPath), a section, thicknesses and an ornament; cut, on a
 * chair's seat, back and back fill (`takesOutline`): a preset of its gallery, a clean closed outline with
 * its curves (cleanOutline), a thickness, an edge and its openings (cleanOpenings — tested against the
 * drawn outline, else the preset's, else the envelope; an explicit empty list kept as "none", distinct
 * from absent); cut, on a stone part (`takesStrand`): a strand
 * (cleanStrand, its `customId`s against `customStones` — the row's own, cleaned); the cushion nothing.
 * Shell (Plan 5): a tile of its gallery, a clean drawn outline, and of the fields it offers (`shellFieldsOf`,
 * W8) a side count of SHELL_SIDES, a pleat, booleans for its two ends and a wall held to SHELL_WALL_MM.
 * Every other key, field and value dropped. Undefined when nothing is left.
 */
export function cleanForms(kind: SymbolKind | undefined, forms: unknown, customStones: readonly CustomStone[] = []): Record<PartKey, PartForm> | undefined {
  if (!isRecord(forms)) return undefined;
  const out: Record<PartKey, PartForm> = {};
  for (const [key, raw] of Object.entries(forms)) {
    const part = formOf(kind, key);
    if (!isRecord(raw) || !part) continue;
    const form: PartForm = {};
    if (part === "shell") {
      const fields = shellFieldsOf(kind, key);
      if (!fields.length) continue;
      if (typeof raw.preset === "string" && shellGallery(kind, key).some((p) => p.key === raw.preset)) form.preset = raw.preset;
      const profile = cleanProfile(raw.profile);
      if (profile) form.profile = profile;
      if (fields.includes("sides")) {
        const sides = SHELL_SIDES.find((n) => n === raw.sides);
        if (sides !== undefined) form.sides = sides;
      }
      if (fields.includes("pleats")) {
        const pleats = SHELL_PLEATS.find((p) => p === raw.pleats);
        if (pleats) form.pleats = pleats;
      }
      if (fields.includes("ends")) {
        if (typeof raw.topOpen === "boolean") form.topOpen = raw.topOpen;
        if (typeof raw.bottomOpen === "boolean") form.bottomOpen = raw.bottomOpen;
      }
      if (fields.includes("wall") && finite(raw.wallMm) && raw.wallMm > 0) form.wallMm = Math.round(clamp(raw.wallMm, SHELL_WALL_MM[0], SHELL_WALL_MM[1]));
    } else if (part === "cut") {
      if (takesStrand(kind, key)) {
        const strand = cleanStrand(raw.strand, customStones);
        if (strand) form.strand = strand;
      } else if (takesOutline(kind, key)) {
        const tile = typeof raw.preset === "string" ? cutGallery(kind, key).find((p) => p.key === raw.preset) : undefined;
        if (tile) form.preset = tile.key;
        const drawn = cleanOutline(raw.outline, raw.edgeCurves, CUT_FRAME);
        if (drawn) {
          form.outline = drawn.points;
          // Curves only mean something beside the outline they bend.
          if (Array.isArray(raw.edgeCurves) && raw.edgeCurves.length === drawn.points.length) form.edgeCurves = drawn.curves;
        }
        const thick = cleanCutThick(raw.thicknessMm);
        if (thick !== undefined) form.thicknessMm = thick;
        const edge = CUT_EDGES.find((e) => e === raw.edge);
        if (edge) form.edge = edge;
        const openings = cleanOpenings(raw.openings, drawn ?? (tile ? { points: tile.outline, curves: tile.edgeCurves } : ENVELOPE));
        if (openings) form.openings = openings;
        // An explicit EMPTY list is kept: it says "no openings" — a ladder whose slots were all taken
        // out — where an absent one takes the preset's own (lib/scene/cut-forms.ts, ruling T5-c).
        else if (Array.isArray(raw.openings) && raw.openings.length === 0) form.openings = [];
      }
    } else if (part === "turned") {
      if (typeof raw.preset === "string" && turnedGallery(kind, key).some((p) => p.key === raw.preset)) form.preset = raw.preset;
      // A ring's section (a vase's rim) is a tile's alone: a drawn outline is a line from the axis.
      const profile = takesSection(kind, key) ? undefined : cleanProfile(raw.profile);
      if (profile) form.profile = profile;
    } else {
      if (typeof raw.preset === "string" && rodGallery(kind, key).some((p) => p.key === raw.preset)) form.preset = raw.preset;
      const line = cleanRodPath(raw.path, raw.edgeCurves);
      if (line) {
        form.path = line.points;
        // Curves only mean something beside the path they bend.
        if (Array.isArray(raw.edgeCurves) && raw.edgeCurves.length === line.curves.length) form.edgeCurves = line.curves;
      }
      const section = ROD_SECTIONS.find((s) => s === raw.section);
      if (section) form.section = section;
      const thick = cleanThick(raw.thickMm);
      if (thick) form.thickMm = thick;
      const ornament = ORNAMENTS.find((o) => o === raw.ornament);
      if (ornament) form.ornament = ornament;
      // A bow means something only on the round arm's own line — never beside a drawn one.
      const bowed = form.preset === ROUND_ARM && !form.path ? cleanBow(raw.bow) : undefined;
      if (bowed !== undefined && bowed !== ROUND_BOW) form.bow = bowed;
    }
    if (Object.keys(form).length) out[key] = form;
  }
  return Object.keys(out).length ? out : undefined;
}

/** A rod's two thicknesses in words — "8 מ״מ" when they are one, else START ← END, "14 ← 8 מ״מ", held
 *  in a right-to-left ISOLATE (RLI … PDI). An arrow is never mirrored: "→" in a Hebrew line pointed back at
 *  the start (a taper read as thickening), and even "←" turned round after a Latin word ("C · 14←8": the
 *  C makes the numbers left-to-right) — inside the isolate the pair always reads right to left, start
 *  first, the arrow pointing at the end. The tree (`formWords`) and the rod card say it this one way. */
export function thickWords(thickMm: readonly [number, number]): string {
  return thickMm[0] === thickMm[1] ? `${thickMm[0]} מ״מ` : `\u2067${thickMm[0]} ← ${thickMm[1]} מ״מ\u2069`;
}

/** A round arm's bow in words: "25% למעלה", "10% למטה" — the share of its reach it bows, and which way. */
export function bowWords(b: number): string {
  return `${Math.round(Math.abs(b) * 100)}% ${b < 0 ? "למטה" : "למעלה"}`;
}

/** How `formWords` is read. `sheet`: the manufacturing drawing's words (lib/build-sheet/derive.ts, ruling
 *  T9-a) — a cut part in full (its thickness, each opening's fill) and a strand in `strandWords`, its
 *  drawn stones named from `custom` (the row's own). Absent: the tree's and the card's short words. */
export interface FormWordsOptions {
  sheet?: boolean;
  custom?: readonly CustomStone[];
}

/** "בלוסטר", "משלכם · 11 נקודות", "S · חבל · 14 ← 8 מ״מ" — a part's form in words, for the tree and its
 *  צורה group; null when it has none (or a preset nobody knows). A rod reads shape · section · thickness
 *  (`thickWords`) · ornament, each after the shape only when stated. On the sheet (`options.sheet`) a cut
 *  part reads in full (`cutWords`) and a strand as `strandWords`; the tree has no words for a strand. */
export function formWords(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, options: FormWordsOptions = {}): string | null {
  if (options.sheet && form?.strand && takesStrand(kind, key)) return strandWords(form.strand, options.custom ?? []);
  if (formOf(kind, key) === "rod") {
    if (!form) return null;
    const label = form.preset ? (rodGallery(kind, key).find((p) => p.key === form.preset)?.label ?? null) : null;
    const shape = form.path?.length ? `משלכם · ${form.path.length} נקודות` : label && form.preset === ROUND_ARM ? `${label} ${bowWords(form.bow ?? ROUND_BOW)}` : label;
    const rest = [
      form.section ? SECTION_LABEL[form.section] : null,
      form.thickMm ? thickWords(form.thickMm) : null,
      form.ornament ? ORNAMENT_LABEL[form.ornament] : null,
    ].filter((w): w is string => !!w);
    if (!shape && !rest.length) return null;
    return [shape ?? "לפי הציור", ...rest].join(" · ");
  }
  if (takesOutline(kind, key)) return cutWords(kind, key, form, !!options.sheet);
  if (formOf(kind, key) === "shell") return shellWords(kind, key, form);
  if (form?.profile?.length) return `משלכם · ${form.profile.length} נקודות`;
  if (form?.preset) return turnedGallery(kind, key).find((p) => p.key === form.preset)?.label ?? null;
  return null;
}

/** A shell in words (W18): its outline — a tile's name, or "משלכם · N נקודות" — then each field stated:
 *  "פעמון · משושה · קפלים דקים · דופן 3 מ״מ · סגור למטה". "כפי שנבנה" stands for an outline not stated.
 *  Null with no form. */
function shellWords(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): string | null {
  if (!form) return null;
  const tile = form.preset ? shellGallery(kind, key).find((p) => p.key === form.preset) : undefined;
  const shape = form.profile?.length ? `משלכם · ${form.profile.length} נקודות` : (tile?.label ?? null);
  // A tile that brings its own sides (מרובע) already says them.
  const sides = form.sides !== undefined && form.sides !== tile?.sides ? form.sides : undefined;
  const rest = [
    sides !== undefined ? SIDES_WORDS[sides] : null,
    form.pleats ? (form.pleats === "none" ? "ללא קפלים" : `קפלים ${PLEATS_LABEL[form.pleats]}`) : null,
    form.wallMm !== undefined ? `דופן ${form.wallMm} מ״מ` : null,
    form.topOpen !== undefined ? (form.topOpen ? "פתוח למעלה" : "סגור למעלה") : null,
    form.bottomOpen !== undefined ? (form.bottomOpen ? "פתוח למטה" : "סגור למטה") : null,
  ].filter((w): w is string => !!w);
  if (!shape && !rest.length) return null;
  return [shape ?? "כפי שנבנה", ...rest].join(" · ");
}

/** A chair's seat or back in words (board S4): its shape — a tile's name, or "משלכם · N נקודות" — its
 *  edge when not straight, and its openings ("פתח אחד", "3 פתחים"); "כפי שנבנה" stands for a shape not
 *  yet stated. Null with no form. On the SHEET (ruling T9-a) its stated thickness joins, in ס״מ ("עובי 4
 *  ס״מ", one decimal when not whole), and the openings say their fills: "פתח: קש", "2 פתחים: קש",
 *  "3 פתחים: קש ×2, ריק" (each fill once, in the order met, "×N" in an isolate when it repeats). */
function cutWords(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, sheet: boolean): string | null {
  if (!form) return null;
  const tile = form.preset ? cutGallery(kind, key).find((p) => p.key === form.preset) : undefined;
  const drawn = (form.outline?.length ?? 0) >= 3;
  const shape = drawn ? `משלכם · ${form.outline!.length} נקודות` : (tile?.label ?? null);
  const openings = form.openings ?? (drawn ? undefined : tile?.openings) ?? [];
  const n = openings.length;
  const edge = form.edge && form.edge !== "straight" ? EDGE_LABEL[form.edge] : null;
  const rest = sheet
    ? [edge, form.thicknessMm !== undefined ? `עובי ${Math.round(form.thicknessMm) / 10} ס״מ` : null, n ? openingWords(openings) : null]
    : [edge, n === 1 ? "פתח אחד" : n > 1 ? `${n} פתחים` : null];
  const said = rest.filter((w): w is string => !!w);
  if (!shape && !said.length && form.thicknessMm === undefined) return null;
  return [shape ?? "כפי שנבנה", ...said].join(" · ");
}

/** A cut part's openings with their fills, for the sheet: "פתח: קש", "2 פתחים: קש", "3 פתחים: קש ×2, ריק". */
function openingWords(openings: readonly CutOpening[]): string {
  const byFill = new Map<OpeningFill, number>();
  for (const o of openings) byFill.set(o.fill, (byFill.get(o.fill) ?? 0) + 1);
  const head = openings.length === 1 ? "פתח" : `${openings.length} פתחים`;
  if (byFill.size === 1) return `${head}: ${FILL_LABEL[openings[0].fill]}`;
  return `${head}: ${[...byFill].map(([f, k]) => (k > 1 ? `${FILL_LABEL[f]} \u2066×${k}\u2069` : FILL_LABEL[f])).join(", ")}`;
}
