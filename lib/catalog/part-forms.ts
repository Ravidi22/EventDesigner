// A PART'S OWN SHAPE (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §2, Plan 1 —
// docs/superpowers/plans/2026-12-08-part-shapes-1-turned.md Task 2): what a part of a product's picture
// is reshaped to, by its part key — `MapAppearance.forms`. Absent = the recipe's own shape, to the
// digit. Plan 1 holds the TURNED kind only (lib/catalog/part-registry.ts PartDef.form): a pick from
// the part's gallery, or a side outline drawn with the part opened alone; rod / cut / shell fields
// join in Plans 2–4.
//
// An outline is FRACTIONS of the part's own envelope as built (lib/element/revolve.ts RevolvePoint:
// r 1 = its widest, z 0..1 its bottom..top), so a part whose size changes keeps its shape. The room
// reads it through lib/scene/part-forms.ts withForms. A browser chose what a saved row holds, so it is
// cleaned on save (lib/catalog/actions.ts) and on read (lib/scene/items.ts itemBody): `cleanForms`.
//
// Pure: no React, no three, no price. Run: npm run check:part-forms
import { REVOLVE_PRESETS } from "@/lib/element/revolve";
import { formOf, type PartKey } from "./part-registry";
import type { SymbolKind } from "./symbols";
import type { MapAppearance, RevolvePoint } from "./types";

/** A part's own shape. Plan 1: the turned kind. */
export interface PartForm {
  /** A gallery pick, by its key in the part's gallery (`turnedGallery`). */
  preset?: string;
  /** A drawn side outline, fractions of the part's own envelope (r 1 = its widest as built, z 0..1 its
   *  bottom..top). Wins over `preset`. */
  profile?: RevolvePoint[];
}

/** One tile of a turned part's gallery. */
export interface TurnedPreset {
  key: string;
  label: string;
  points: RevolvePoint[];
}

/** The most points a drawn outline may have (more is dropped, not cut). */
export const PROFILE_MAX_POINTS = 48;
/** The widest a drawn outline may reach: half again the part's widest as built. */
export const PROFILE_MAX_R = 1.5;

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

/**
 * What a stored map may hold: the TURNED parts the kind has (any style — a form on a part this style
 * does not build is kept and ignored), each with a preset of that part's gallery and/or a clean drawn
 * outline (cleanProfile); every other key, field and value dropped. Undefined when nothing is left.
 */
export function cleanForms(kind: SymbolKind | undefined, forms: unknown): Record<PartKey, PartForm> | undefined {
  if (!isRecord(forms)) return undefined;
  const out: Record<PartKey, PartForm> = {};
  for (const [key, raw] of Object.entries(forms)) {
    if (!isRecord(raw) || formOf(kind, key) !== "turned") continue;
    const form: PartForm = {};
    if (typeof raw.preset === "string" && turnedGallery(kind, key).some((p) => p.key === raw.preset)) form.preset = raw.preset;
    const profile = cleanProfile(raw.profile);
    if (profile) form.profile = profile;
    if (form.preset || form.profile) out[key] = form;
  }
  return Object.keys(out).length ? out : undefined;
}

/** "בלוסטר", "משלכם · 11 נקודות" — a part's form in words, for the tree and its צורה group; null when
 *  it has none (or a preset nobody knows). */
export function formWords(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): string | null {
  if (form?.profile?.length) return `משלכם · ${form.profile.length} נקודות`;
  if (form?.preset) return turnedGallery(kind, key).find((p) => p.key === form.preset)?.label ?? null;
  return null;
}

