// A PART'S OWN SHAPE (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §2, Plan 1 —
// docs/superpowers/plans/2026-12-08-part-shapes-1-turned.md Task 2): what a part of a product's picture
// is reshaped to, by its part key — `MapAppearance.forms`. Absent = the recipe's own shape, to the
// digit. Plan 1 holds the TURNED kind only (lib/catalog/part-registry.ts PartDef.form): a pick from
// the part's gallery, or a side outline drawn with the part opened alone. Plan 2 adds the ROD kind
// (an arm): a gallery pick or a drawn line in the run's CHORD frame, its section, thickness and
// ornament; cut / shell fields join in Plans 3–4.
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
import type { SymbolKind } from "./symbols";
import type { MapAppearance, RevolvePoint } from "./types";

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

/** A part's own shape. Each kind keeps only its own fields (`cleanForms`): turned — `preset`,
 *  `profile`; rod — `preset`, `path` (+ `edgeCurves`), `section`, `thickMm`, `ornament`. */
export interface PartForm {
  /** A gallery pick, by its key in the part's gallery (`turnedGallery`, `rodGallery`). */
  preset?: string;
  /** Turned: a drawn side outline, fractions of the part's own envelope (r 1 = its widest as built, z
   *  0..1 its bottom..top). Wins over `preset`. */
  profile?: RevolvePoint[];
  /** Rod: the line, in the run's CHORD frame (x along built start → built end, y off it, up +, both in
   *  chord lengths); the first point is (0, 0). Wins over `preset`. */
  path?: Point[];
  /** Rod: one per edge of `path` (length path.length − 1); null = straight. Cubic, control points absolute in the chord frame (RodCurve). */
  edgeCurves?: (RodCurve | null)[];
  section?: RodSection;
  /** Rod: diameters in mm at the start and at the end (DECIDE 11). Absent = as built. */
  thickMm?: [number, number];
  ornament?: RodOrnament;
}

/** One tile of a turned part's gallery. */
export interface TurnedPreset {
  key: string;
  label: string;
  points: RevolvePoint[];
}

/** One tile of a rod part's gallery: a line in the chord frame, one curve per edge (null = straight). */
export interface RodPreset {
  key: string;
  label: string;
  path: Point[];
  edgeCurves: (RodCurve | null)[];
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

/** Which gallery each turned part of each product draws from. A turned part with none (a lamp's base,
 *  a vase's body — Plan 6) may still be drawn ("משלכם"). */
const GALLERY: Partial<Record<SymbolKind, Record<PartKey, readonly TurnedPreset[]>>> = {
  candlestick: { base: BASE, neck: NECK, body: BODY, cup: CUP, candles: CANDLE },
  chandelier: { column: BODY, crown: CROWN, bobeches: CUP, candles: CANDLE },
};

// ── The rod gallery: one list of arm lines for both products, each from (0, 0) to (1, 0) in the chord
// frame (x along the arm, y off it, up +). Curves are cubic, control points in the same frame. ──
const xy = (x: number, y: number): Point => ({ x, y });
const bow = (x1: number, y1: number, x2: number, y2: number): RodCurve => ({ c1: xy(x1, y1), c2: xy(x2, y2) });
const ARM: readonly RodPreset[] = [
  { key: "straight", label: "ישר", path: [xy(0, 0), xy(1, 0)], edgeCurves: [null] },
  { key: "s", label: "S", path: [xy(0, 0), xy(0.5, -0.12), xy(1, 0)], edgeCurves: [bow(0.15, -0.22, 0.32, -0.2), bow(0.68, -0.04, 0.88, 0.2)] },
  { key: "c", label: "C", path: [xy(0, 0), xy(1, 0)], edgeCurves: [bow(0.1, -0.45, 0.9, -0.45)] },
  { key: "scroll", label: "מגילה", path: [xy(0, 0), xy(0.14, -0.2), xy(0.3, -0.06), xy(1, 0)], edgeCurves: [bow(0.04, -0.12, 0.14, -0.26), bow(0.14, -0.12, 0.24, -0.04), bow(0.55, -0.1, 0.85, 0.12)] },
  { key: "swan", label: "ברבור", path: [xy(0, 0), xy(0.35, 0.35), xy(1, 0)], edgeCurves: [bow(0, 0.3, 0.15, 0.45), bow(0.6, 0.3, 0.95, 0.2)] },
];

/** Which gallery each rod part of each product draws from. A lamp's arm and the chair's frame (Plan 6)
 *  have none yet. */
const ROD_GALLERY: Partial<Record<SymbolKind, Record<PartKey, readonly RodPreset[]>>> = {
  candlestick: { arms: ARM },
  chandelier: { arms: ARM },
};

/** Whether a product of this kind offers its turned parts a shape — the "צורה" card and part mode.
 *  Plan 1 shapes the candlestick and the chandelier; the lamp and the vase have turned parts too but
 *  wait for Plan 6 (P1), so their parts keep the picture until then. */
export function reshapeable(kind: SymbolKind | undefined): boolean {
  return !!kind && !!GALLERY[kind];
}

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
    if (tile) return { points: tile.path, curves: tile.edgeCurves };
  }
  return null;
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

/**
 * What a stored map may hold: the TURNED and ROD parts the kind has (any style — a form on a part this
 * style does not build is kept and ignored), each keeping only its own kind's fields — turned: a preset
 * of that part's gallery and/or a clean drawn outline (cleanProfile); rod: a preset of its line gallery,
 * a clean drawn line with its curves (cleanRodPath), a section, thicknesses and an ornament; every
 * other key, field and value dropped. Undefined when nothing is left.
 */
export function cleanForms(kind: SymbolKind | undefined, forms: unknown): Record<PartKey, PartForm> | undefined {
  if (!isRecord(forms)) return undefined;
  const out: Record<PartKey, PartForm> = {};
  for (const [key, raw] of Object.entries(forms)) {
    const part = formOf(kind, key);
    if (!isRecord(raw) || (part !== "turned" && part !== "rod")) continue;
    const form: PartForm = {};
    if (part === "turned") {
      if (typeof raw.preset === "string" && turnedGallery(kind, key).some((p) => p.key === raw.preset)) form.preset = raw.preset;
      const profile = cleanProfile(raw.profile);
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

/** "בלוסטר", "משלכם · 11 נקודות", "S · חבל · 14 ← 8 מ״מ" — a part's form in words, for the tree and its
 *  צורה group; null when it has none (or a preset nobody knows). A rod reads shape · section · thickness
 *  (`thickWords`) · ornament, each after the shape only when stated. */
export function formWords(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): string | null {
  if (formOf(kind, key) === "rod") {
    if (!form) return null;
    const shape = form.path?.length ? `משלכם · ${form.path.length} נקודות` : form.preset ? (rodGallery(kind, key).find((p) => p.key === form.preset)?.label ?? null) : null;
    const rest = [
      form.section ? SECTION_LABEL[form.section] : null,
      form.thickMm ? thickWords(form.thickMm) : null,
      form.ornament ? ORNAMENT_LABEL[form.ornament] : null,
    ].filter((w): w is string => !!w);
    if (!shape && !rest.length) return null;
    return [shape ?? "לפי הציור", ...rest].join(" · ");
  }
  if (form?.profile?.length) return `משלכם · ${form.profile.length} נקודות`;
  if (form?.preset) return turnedGallery(kind, key).find((p) => p.key === form.preset)?.label ?? null;
  return null;
}
