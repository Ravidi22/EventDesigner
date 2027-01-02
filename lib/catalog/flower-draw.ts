// How an arrangement is LAID OUT from above — which flower goes where — from its spec.
//
// An arrangement on the plan used to be one picture: five leaves and seven identical blooms, for
// a ⌀20 posy and a ⌀90 urn alike. This module builds the picture from what the catalog already
// says about the row: its flower spec (name × stems — lib/catalog/flower-kinds.ts says what each
// name looks like and how big one head is), its shade, its size and its FORM (a dome, a low
// cushion, a wild garden, a cascade, a runner, a cluster of bud vases — MapAppearance.symbolStyle
// for an arrangement, chosen in the appearance editor like a chair's style).
//
// Everything here is real size: a rose head is 76mm whether the arrangement is ⌀30 or ⌀90, so a
// bigger arrangement shows MORE flowers, never bigger ones, and the heads are thinned to what the
// surface has room for. The layout is seeded by the product, so the same arrangement draws the
// same on every table, in the catalog and on paper — and a different one on every product.
//
// Pure: no React, no DOM. components/flower-symbol.tsx turns the items into SVG. The composition is
// memoised per spec object (the spec is cached per product/shade/size upstream), so a plan with
// sixty arrangements lays each product out once. `npm run check:flower-draw`.
import { FLOWER_KIND_BY_ID, type FlowerKindId } from "./flower-kinds";
import { AREA_MIN_MM2, COVER_MAX_SPOTS, coverSpots, evenOrder, polyArea, type CoverShape } from "./flower-cover";
import type { FlowerStructure, PlacedStem, RevolvePoint } from "./types";

export type FlowerForm = "dome" | "cushion" | "garden" | "cascade" | "runner" | "bud" | "single" | "shape";

/** The forms the appearance editor offers. `single` is for a stem on its own (a flower product
 *  from the marketplace dropped on a table) and is never picked. `shape` — the flowers follow the
 *  outline as drawn (./flower-cover.ts) — is what an arrangement drawn as anything but a circle, an
 *  ellipse or a rectangle always IS, and may be picked for those three too (a rectangle of flowers
 *  under a ceiling, an oval bed). */
export const FLOWER_FORMS: FlowerForm[] = ["dome", "cushion", "garden", "cascade", "runner", "bud", "shape"];

export const FLOWER_FORM_LABEL: Record<FlowerForm, string> = {
  dome: "כיפה",
  cushion: "כרית נמוכה",
  garden: "גן פראי",
  cascade: "א־סימטרי / מפל",
  runner: "ראנר",
  bud: "אשכול בקבוקונים",
  single: "פרח בודד",
  shape: "לפי הצורה",
};

export const FLOWER_FORM_HINT: Record<FlowerForm, string> = {
  dome: "עגולה ומלאה; העלים נשפכים מכל הצדדים.",
  cushion: "צפופה עד השפה, כמעט בלי ירק - מרכז שולחן נמוך.",
  garden: "אוורירית ולא סימטרית; ענפים באורכים שונים וכמה פרחים על גבעול ארוך.",
  cascade: "רוב הפרחים בצד אחד, והסידור נשפך לכיוון השני.",
  runner: "לאורך שולחן ארוך: בסיס של ירק ואשכולות פרחים לאורכו.",
  bud: "כמה אגרטלונים קטנים, ובכל אחד פרח או שניים.",
  single: "",
  shape: "הפרחים מכסים את הצורה כפי שצוירה - מלבן, אליפסה, טבעת, קשת, ספירלה, קו, קיר.",
};

export function isFlowerForm(value: unknown): value is FlowerForm {
  return typeof value === "string" && value in FLOWER_FORM_LABEL;
}

/** The form an arrangement takes when its row says nothing: a strip is a runner; up to 30cm tall
 *  it is a low cushion; anything taller is a dome. Height is the catalog's `heightMm`. */
export function defaultFlowerForm(heightMm: number | undefined, w: number, h: number): FlowerForm {
  if (Math.max(w, h) >= Math.min(w, h) * 2.2) return "runner";
  // Neither a strip nor near enough square for a round form to fill it: the flowers follow the box
  // as drawn (a round form in a 3 × 1.5 m rectangle was a circle in its middle).
  if (Math.max(w, h) >= Math.min(w, h) * SHAPE_ASPECT) return "shape";
  return heightMm !== undefined && heightMm > 0 && heightMm <= 300 ? "cushion" : "dome";
}

/** A box longer than this many of its width (and short of a runner's) is covered as drawn. */
export const SHAPE_ASPECT = 1.3;

/** One row of the spec as the drawing reads it: resolved to a kind, with the colour the row pins
 *  (absent = follows the shade, or the kind's own colour) and a head size when a known flower
 *  product carries one. */
export interface DrawLine {
  kind: FlowerKindId;
  qty: number;
  colour?: string;
  headMm?: number;
  /** The flower library's plant this line is (lib/catalog/flower-library), when it is known: the
   *  room draws its model (lib/scene/plant-mesh.ts); the plan draws its kind, as before. */
  plant?: string;
  /** The FlowerLine this is (its id), when it is one of the row's lines — what a structured
   *  arrangement's stems name (lib/catalog/flower-structure.ts). Absent for the default mix. */
  id?: string;
}

/** An item's kind, its line's plant and its line, when it has them — the plan reads the kind, the room
 *  the plant, a template the line. */
const ids = (r: { kind: FlowerKindId; plant?: string; id?: string }): { kind: FlowerKindId; pl?: string; ln?: string } => {
  const o: { kind: FlowerKindId; pl?: string; ln?: string } = { kind: r.kind };
  if (r.plant) o.pl = r.plant;
  if (r.id) o.ln = r.id;
  return o;
};

export interface FlowerDrawSpec {
  form: FlowerForm;
  /** The footprint's box, mm. */
  w: number;
  h: number;
  lines: DrawLine[];
  /** The shade picked for it (its variant's swatch), or the row's fill. Absent = the default blush. */
  shade?: string;
  seed: number;
  /** The arrangement's ENVELOPE seen from the side — the base shape's body ("צללית",
   *  MapAppearance.revolve), fractions of the radius and the height. The plan (seen from above) is
   *  unchanged by it; the room lays the heads on its top, fills it with the mass and dresses its
   *  side (lib/scene/flowers.ts). Absent = the form's own dome. Never a solid. */
  profile?: RevolvePoint[];
  /** Form `shape`: the outlines the flowers follow, in the footprint's frame — one per outline of the
   *  footprint, in footprintOutlines' order (./flower-cover.ts). */
  cover?: CoverShape[];
  /** Form `shape`: at most this many heads however large the shapes (absent = COVER_PLAN_MAX) — past
   *  it the heads grow, so the shape is still covered. A card's thumbnail asks for fewer. */
  coverMax?: number;
  /** Form `shape`: a FLOWER AREA (EVE-211), a garden or a ceiling of many square metres. Its flowers keep
   *  their REAL size: past the budget they spread apart over the foliage, where any other shape's grow
   *  to cover it; and the room builds a level bed with a soft edge (lib/scene/flower-area.ts), not a
   *  hill. Absent = as every arrangement is drawn. */
  area?: true;
  /** A flower area's heads stand this many times their usual distance apart: over 1 for a thin one, under
   *  it for a dense one (lib/design-document/flower-area.ts DENSITY_FACTOR). Absent = 1. */
  areaSpread?: number;
  /** Exactly the stems the spec lists, however much room is left bare (MapAppearance.arrangement
   *  `fullness: "spec"`). Absent = FULL: the spec says the MIX, the size says how many — the heads
   *  are repeated in their own proportions until the surface is covered (the user, 2026-11-13: "the
   *  סידורי פרחים looks empty — I want it more filled"). */
  sparse?: boolean;
  /** The stalks of its spikes and blossom branches stand straight up (ArrangementSpec.branches). The room only. */
  branchesUp?: true;
  /** Strands hanging under a hung piece (a wisteria ceiling), this long at their longest, mm. */
  trailMm?: number;
  /** A runner that falls off its table's end to the floor: which end(s) — `end` is +x as drawn. */
  fall?: "start" | "end" | "both";
  /** A tall covered piece wound as a spiral rather than covered all round: this many turns. */
  spiral?: number;
  /** A STRUCTURED arrangement (MapAppearance.arrangement.structure): its stems, which ARE the drawing —
   *  the plan sees them from above (composeStructure), the room builds each (lib/scene/flowers.ts). Every
   *  field above that lays an automatic layout is then not read. */
  structure?: FlowerStructure;
}

/** The envelopes the editor offers as tiles (the none tile is the form's own dome), bottom to top,
 *  each reaching r = 1 — the plan's circle — somewhere. From the high-end pieces the round of
 *  2026-11-09 was built against: a pomander ball on a stand, a flower tower, a blossom tree on its
 *  trunk, a Victorian cone, a low cushion, a fan opening out of a narrow vessel. */
export type FlowerProfileForm = "ball" | "tower" | "tree" | "cone" | "cushion" | "fan";

export const FLOWER_PROFILE_FORMS: FlowerProfileForm[] = ["ball", "tower", "tree", "cone", "cushion", "fan"];

export const FLOWER_PROFILE_LABEL: Record<FlowerProfileForm, string> = {
  ball: "כדור",
  tower: "מגדל",
  tree: "עץ",
  cone: "פירמידה",
  cushion: "כרית",
  fan: "מניפה",
};

export const FLOWER_PROFILES: Record<FlowerProfileForm, RevolvePoint[]> = {
  ball: [
    { r: 0.18, z: 0 },
    { r: 0.62, z: 0.08 },
    { r: 0.9, z: 0.25 },
    { r: 1, z: 0.5 },
    { r: 0.9, z: 0.75 },
    { r: 0.62, z: 0.92 },
    { r: 0.02, z: 1 },
  ],
  tower: [
    { r: 0.75, z: 0 },
    { r: 0.85, z: 0.1 },
    { r: 0.95, z: 0.5 },
    { r: 1, z: 0.85 },
    { r: 0.7, z: 0.96 },
    { r: 0.02, z: 1 },
  ],
  tree: [
    { r: 0.07, z: 0 },
    { r: 0.07, z: 0.42 },
    { r: 0.55, z: 0.5 },
    { r: 0.92, z: 0.62 },
    { r: 1, z: 0.76 },
    { r: 0.82, z: 0.9 },
    { r: 0.45, z: 0.98 },
    { r: 0.02, z: 1 },
  ],
  cone: [
    { r: 1, z: 0 },
    { r: 0.72, z: 0.33 },
    { r: 0.42, z: 0.67 },
    { r: 0.12, z: 0.95 },
    { r: 0.02, z: 1 },
  ],
  cushion: [
    { r: 1, z: 0 },
    { r: 0.98, z: 0.45 },
    { r: 0.85, z: 0.82 },
    { r: 0.5, z: 0.98 },
    { r: 0.02, z: 1 },
  ],
  fan: [
    { r: 0.3, z: 0 },
    { r: 0.55, z: 0.4 },
    { r: 0.9, z: 0.8 },
    { r: 1, z: 0.93 },
    { r: 0.02, z: 1 },
  ],
};

export type Point = { x: number; y: number };

export type FlowerItem =
  /** The foliage mass the flowers sit in, showing in the gaps. */
  | { t: "base"; d: Point[] }
  /** A head or a filler cluster: its centre, radius, colour, turn, and the foreshortening of a
   *  head on the slope of the dome (`sc` across `ang`). `z` orders the paint within its layer. */
  | {
      t: "head" | "fill";
      kind: FlowerKindId;
      /** Its line's library plant (DrawLine.plant); absent = read off its kind. */
      pl?: string;
      /** Its line (DrawLine.id), when it is one of the row's. */
      ln?: string;
      x: number;
      y: number;
      r: number;
      col: string;
      rot: number;
      sc: number;
      ang: number;
      z: number;
      /** Form `shape` only — what the room lifts it by (lib/scene/flower-cover.ts): which outline it
       *  stands on, how deep in it (`d` of that outline's `dep`), the way out, whether it is on the rim
       *  row and how far along the outline. */
      on?: { shape: number; d: number; dep: number; nx: number; ny: number; rim: boolean; u: number; garland: boolean };
      /** A runner's fall (FlowerDrawSpec.fall): how far down it this head hangs, 0 at the table's end
       *  to 1 at the floor; the room hangs it, the plan draws it past the end. */
      fall?: number;
    }
  /** A sprig of greenery from (x,y) along `ang`, `len` long, bowed by `bend`. */
  | { t: "green"; kind: FlowerKindId; pl?: string; ln?: string; x: number; y: number; ang: number; len: number; bend: number; col: string; /** Form `shape`: which outline it grows from. */ sh?: number }
  /** An orchid spray arching out. */
  | { t: "trail"; x: number; y: number; ang: number; len: number; bend: number; col: string; /** Its line's library plant. */ pl?: string; ln?: string }
  /** A stem out to a flower standing proud of the mass (the garden form). */
  | { t: "stem"; x1: number; y1: number; x2: number; y2: number }
  /** A bud vase, seen from above. */
  | { t: "bottle"; x: number; y: number; r: number };

export const TAU = Math.PI * 2;

// ── colour ──────────────────────────────────────────────────────────────────────────────────────

const hex2rgb = (h: string): [number, number, number] => {
  const s = h.replace("#", "");
  const full = s.length === 3 ? s.split("").map((c) => c + c).join("") : s;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
};
const rgb2hex = (a: number[]) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const isHex = (c: string | undefined): c is string => !!c && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim());

export const mix = (a: string, b: string, t: number): string => {
  const A = hex2rgb(a);
  const B = hex2rgb(b);
  return rgb2hex(A.map((v, i) => v + (B[i] - v) * t));
};
export const lighten = (c: string, t: number) => mix(c, "#ffffff", t);
export const darken = (c: string, t: number) => mix(c, "#2b2130", t);
export const luminance = (c: string): number => {
  const [r, g, b] = hex2rgb(c);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};
export const isPale = (c: string) => luminance(c) > 0.86;

/** The colour nothing was told: the blush every arrangement used to be drawn in. */
export const DEFAULT_SHADE = "#E8BCCE";

export interface LineColour {
  col: string;
  /** A second colour some heads of the line take, for a mixed line (a two-tone shade). */
  alt?: string;
}

/**
 * The colour each line is drawn in.
 *
 * A pinned colour wins. A kind with a colour of its own (greens, gypsophila) keeps it. Everything
 * else follows the SHADE — one swatch, from which the lines that follow it take their colours in
 * turn: the swatch itself, a lighter tint of it, a lighter one, white — so a pink arrangement of
 * roses, lisianthus and phlox is pink, pale pink and near-white rather than one flat pink. A pale
 * shade ("לבן") is white, cream and a pale green. Fillers take the gentler end of the same run.
 */
export function lineColours(lines: readonly DrawLine[], shade?: string): LineColour[] {
  const c = isHex(shade) ? shade.trim() : DEFAULT_SHADE;
  const pale = isPale(c);
  const heads = pale ? ["#FFFFFF", "#FAF4E6", "#F7F7EE"] : [c, lighten(c, 0.72), lighten(c, 0.38), "#FFFFFF"];
  const anyHead = lines.some((l) => FLOWER_KIND_BY_ID[l.kind].role === "head" && !isHex(l.colour) && !FLOWER_KIND_BY_ID[l.kind].natural);
  const fills = pale ? ["#FFFFFF", "#EEF2E6"] : anyHead ? [lighten(c, 0.45), "#FFFFFF", lighten(c, 0.2)] : [c, lighten(c, 0.5)];
  let h = 0;
  let f = 0;
  return lines.map((l) => {
    const kind = FLOWER_KIND_BY_ID[l.kind];
    if (isHex(l.colour)) return { col: l.colour.trim() };
    if (kind.natural) return { col: kind.natural };
    if (kind.role === "fill") return { col: fills[f++ % fills.length] };
    const col = heads[h++ % heads.length];
    return { col, alt: pale ? undefined : heads[h % heads.length] };
  });
}

// ── the mix when a row has no spec ──────────────────────────────────────────────────────────────

/** Roses, lisianthus, phlox, gypsophila and eucalyptus: what an arrangement with no spec is drawn
 *  as, scaled to its typed stem count when it has one (a ⌀20 posy of "50 stems" is 50 stems). */
export function defaultMix(stems?: number): DrawLine[] {
  const base: DrawLine[] = [
    { kind: "rose", qty: 40 },
    { kind: "lisianthus", qty: 25 },
    { kind: "phlox", qty: 15 },
    { kind: "gyps", qty: 10 },
    { kind: "euca", qty: 20 },
  ];
  if (!stems || stems <= 0) return base;
  const k = stems / 110;
  return base.map((l) => ({ ...l, qty: Math.max(1, Math.round(l.qty * k)) }));
}

// ── seeded randomness ───────────────────────────────────────────────────────────────────────────

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seed from a string (a product id), so the same row draws the same everywhere. */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffle<T>(a: T[], rng: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── placing ─────────────────────────────────────────────────────────────────────────────────────

type Disc = { x: number; y: number; r: number };

const headRadius = (l: DrawLine) => (l.headMm ?? FLOWER_KIND_BY_ID[l.kind].headMm) / 2;
const discArea = (r: number, k: number) => Math.PI * (r * k) ** 2;

function fits(p: Point, r: number, placed: readonly Disc[], k: number): boolean {
  for (const q of placed) {
    const dx = p.x - q.x;
    const dy = p.y - q.y;
    const m = (r + q.r) * k;
    if (dx * dx + dy * dy < m * m) return false;
  }
  return true;
}

function place(r: number, placed: readonly Disc[], k: number, sample: (r: number) => Point | null, tries = 60): Point | null {
  for (let i = 0; i < tries; i++) {
    const p = sample(r);
    if (p && fits(p, r, placed, k)) return p;
  }
  return null;
}

/** How long a sprig from (x,y) along `dir` is for its tip to stand `target` from the middle. */
function reachLen(x: number, y: number, dir: number, target: number): number {
  const b = x * Math.cos(dir) + y * Math.sin(dir);
  const c = x * x + y * y - target * target;
  const disc = b * b - c;
  return disc > 0 ? Math.max(target * 0.15, -b + Math.sqrt(disc)) : target * 0.15;
}

/** One entry per head to draw, from the rows' stem counts, shuffled so the kinds mingle. */
function headList<T extends DrawLine>(rows: readonly T[], rng: () => number): T[] {
  const out: T[] = [];
  for (const r of rows) {
    const n = Math.round(r.qty / FLOWER_KIND_BY_ID[r.kind].perHead);
    for (let i = 0; i < n; i++) out.push(r);
  }
  return shuffle(out, rng);
}

/** Keep only as many heads as there is room for, dropping at random so the mix survives. */
function thin<T extends DrawLine>(list: T[], room: number, k: number, rng: () => number): T[] {
  const demand = list.reduce((s, r) => s + discArea(headRadius(r), k), 0);
  if (demand <= room) return list;
  const keep = room / demand;
  return list.filter(() => rng() < keep);
}

/** FULL (FlowerDrawSpec.sparse absent): the list repeated, in its own mix, until it asks for all the
 *  room there is — the spec says which flowers, the surface how many. */
function filled<T extends DrawLine>(list: T[], room: number, k: number, rng: () => number): T[] {
  if (!list.length) return list;
  let demand = list.reduce((s, r) => s + discArea(headRadius(r), k), 0);
  if (demand >= room) return list;
  const out = list.slice();
  while (demand < room && out.length < FULL_MAX_HEADS) {
    const r = list[Math.floor(rng() * list.length)];
    out.push(r);
    demand += discArea(headRadius(r), k);
  }
  return out;
}
/** However big the piece, a round arrangement is laid with at most this many heads. */
const FULL_MAX_HEADS = 900;
/** A bud between the blooms of a full arrangement with no filler of its own: this share of a head. */
const BUD_SHARE = 0.6;

export interface FormSpec {
  /** The flower mass's radius as a fraction of the box's. */
  core: number;
  /** How closely the heads pack (1 = touching). */
  pack: number;
  /** The foreshortening of a head at the rim (1 = none). */
  fore: number;
  /** The foliage mass's radius as a fraction of the box's. */
  base: number;
  /** The greens: how many on a ⌀60, where they start (fractions of R), how far they reach. */
  greens: { n: number; from: [number, number]; reach: [number, number]; even?: boolean };
  /** An uneven, lobed mass. */
  wobble?: number;
  /** The mass shifted along x (a cascade sits off-centre). */
  shift?: number;
  /** Flowers spilling out toward +x. */
  fall?: boolean;
  /** Flowers standing proud of the mass on long stems. */
  reach?: number;
}

export const FORMS: Record<Exclude<FlowerForm, "runner" | "bud" | "single" | "shape">, FormSpec> = {
  dome: { core: 0.84, pack: 0.8, fore: 0.55, base: 0.86, greens: { n: 22, from: [0.62, 0.8], reach: [0.88, 1], even: true } },
  cushion: { core: 0.95, pack: 0.7, fore: 0.85, base: 0.95, greens: { n: 10, from: [0.82, 0.9], reach: [0.97, 1], even: true } },
  garden: { core: 0.66, wobble: 0.2, pack: 1.0, fore: 0.6, base: 0.64, greens: { n: 16, from: [0.3, 0.55], reach: [0.62, 1] }, reach: 3 },
  cascade: { core: 0.5, shift: -0.38, pack: 0.82, fore: 0.55, base: 0.52, fall: true, greens: { n: 16, from: [0.25, 0.45], reach: [0.9, 1] } },
};

type Coloured = DrawLine & LineColour;
const pickColour = (row: Coloured, rng: () => number) => (row.alt && rng() < 0.28 ? row.alt : row.col);
const byRole = (rows: readonly Coloured[], role: string) => rows.filter((r) => FLOWER_KIND_BY_ID[r.kind].role === role);

function composeRound(rows: readonly Coloured[], R: number, F: FormSpec, rng: () => number, full = false): FlowerItem[] {
  const items: FlowerItem[] = [];
  const cx = (F.shift ?? 0) * R;
  const cy = 0;
  const wob = F.wobble ?? 0;
  const ph1 = rng() * TAU;
  const ph2 = rng() * TAU;
  const core = (a: number) => R * F.core * (1 + wob * (0.6 * Math.sin(3 * a + ph1) + 0.4 * Math.sin(5 * a + ph2)));
  const sample = (r: number): Point => {
    const a = rng() * TAU;
    const lim = Math.max(0, core(a) - r * 0.4);
    const d = Math.sqrt(rng()) * lim;
    return { x: cx + d * Math.cos(a), y: cy + d * Math.sin(a) };
  };

  // The foliage the flowers sit in, showing in the gaps: a lumpy edge, never a plate.
  const ph3 = rng() * TAU;
  const bpts: Point[] = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * TAU;
    const rr = ((core(a) * F.base) / F.core) * (1 + 0.035 * Math.sin(11 * a + ph3) + 0.025 * Math.sin(17 * a));
    bpts.push({ x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a) });
  }
  items.push({ t: "base", d: bpts });

  const heads = byRole(rows, "head");
  const fills = byRole(rows, "fill");
  const greens = byRole(rows, "green");
  const trails = byRole(rows, "trail");
  const area = Math.PI * (R * F.core) ** 2;
  const rim = R * F.core * 1.1;
  const fore = (x: number, y: number) => {
    const d = Math.hypot(x - cx, y - cy);
    return { sc: Math.max(F.fore, Math.sqrt(Math.max(0, 1 - (d / rim) ** 2))), ang: Math.atan2(y - cy, x - cx), z: -d };
  };

  // Heads first, never more than the mass has room for. The big ones (hydrangea, peony, lily) are
  // set first; the rest go in mixed, so a small flower is not crowded out by the order.
  const headRoom = area * (fills.length ? 0.8 : 0.97);
  const thinned = thin(headList(heads, rng), headRoom, F.pack, rng);
  const list = (full ? filled(thinned, headRoom * 1.25, F.pack, rng) : thinned).sort((a, b) => Number(headRadius(b) >= 60) - Number(headRadius(a) >= 60));
  const placed: Disc[] = [];
  for (const r of list) {
    const s = headRadius(r);
    const p = place(s, placed, F.pack, sample, full ? 140 : 60);
    if (p) {
      placed.push({ x: p.x, y: p.y, r: s });
      items.push({ t: "head", ...ids(r), x: p.x, y: p.y, r: s, col: pickColour(r, rng), rot: rng() * TAU, ...fore(p.x, p.y) });
    }
  }

  // Then the fillers, into whatever gaps the heads left.
  const used = placed.reduce((s, h) => s + discArea(h.r, F.pack), 0);
  const fillRoom = Math.max(0, area * 0.97 - used);
  const fthin = thin(headList(fills, rng), fillRoom, 0.85, rng);
  const flist = full ? filled(fthin, fillRoom * 1.6, 0.85, rng) : fthin;
  const all = placed.slice();
  for (const r of flist) {
    const s = headRadius(r);
    const p = place(s, all, heads.length ? 0.74 : F.pack, sample, full ? 70 : 40);
    if (!p) continue;
    all.push({ x: p.x, y: p.y, r: s });
    items.push({ t: "fill", ...ids(r), x: p.x, y: p.y, r: s, col: pickColour(r, rng), rot: rng() * TAU, ...fore(p.x, p.y) });
  }
  // FULL, with no filler of its own: buds of its own blooms go into the gaps the heads left, so
  // what shows between two roses is a smaller rose, not the foliage.
  if (full && !fills.length && heads.length) {
    let miss = 0;
    for (let i = 0; i < FULL_MAX_HEADS && miss < 14; i++) {
      const r = heads[i % heads.length];
      const s = headRadius(r) * BUD_SHARE;
      const p = place(s, all, 0.7, sample, 50);
      if (!p) {
        miss++;
        continue;
      }
      all.push({ x: p.x, y: p.y, r: s });
      items.push({ t: "head", ...ids(r), x: p.x, y: p.y, r: s, col: pickColour(r, rng), rot: rng() * TAU, ...fore(p.x, p.y) });
    }
  }

  // A cascade falls toward +x: a tapering run of smaller flowers out of the mass, fillers between.
  if (F.fall && (heads.length || fills.length)) {
    const src = heads.length ? heads : fills;
    const fsrc = fills.length ? fills : src;
    for (let k = 0; k < 9; k++) {
      const t = k / 8;
      const r = src[k % src.length];
      const x = cx + R * F.core * 0.85 + t * R * 0.72;
      const y = R * 0.12 * Math.sin(t * 4.5 + ph1);
      items.push({ t: "head", ...ids(r), x, y, r: headRadius(r) * (1 - 0.4 * t), col: pickColour(r, rng), rot: rng() * TAU, sc: 0.8, ang: 0, z: -R * 3 + k });
      if (k % 2) {
        const f = fsrc[k % fsrc.length];
        items.push({ t: "fill", ...ids(f), x: x - R * 0.05, y: y + (k % 4 === 1 ? 1 : -1) * R * 0.11, r: headRadius(f) * 0.8, col: pickColour(f, rng), rot: rng() * TAU, sc: 1, ang: 0, z: 0 });
      }
    }
  }

  // A garden arrangement has a few flowers out on long stems.
  if (F.reach) {
    const src = heads.length ? heads : fills;
    for (let i = 0; i < F.reach && src.length; i++) {
      const r = src[i % src.length];
      const a = rng() * TAU;
      const d = R * (0.74 + rng() * 0.14);
      const x = cx + d * Math.cos(a);
      const y = cy + d * Math.sin(a);
      items.push({ t: "stem", x1: cx + R * 0.4 * Math.cos(a), y1: cy + R * 0.4 * Math.sin(a), x2: x, y2: y });
      items.push({ t: "head", ...ids(r), x, y, r: headRadius(r) * 0.85, col: pickColour(r, rng), rot: rng() * TAU, sc: 0.8, ang: a, z: -d - R });
    }
  }

  // Greenery under it all, its tips past the flowers. As many sprigs as the rim has room for —
  // the leaves are real size, so a small posy gets a few short sprigs, an urn a ring of long ones.
  const gk: Coloured[] = greens.length ? greens : [{ kind: "euca", qty: 1, col: FLOWER_KIND_BY_ID.euca.natural! }];
  const gq = gk.reduce((s, r) => s + r.qty, 0);
  // An arrangement of greens alone (a greenery ball, a foliage hoop) is all sprigs: twice as many.
  const allGreen = full && !heads.length && !fills.length;
  const gn = Math.max(4, Math.min(allGreen ? 90 : 40, Math.round(F.greens.n * (R / 300) * (greens.length ? 1 : 0.7) * (allGreen ? 2.4 : 1))));
  const kinds: Coloured[] = [];
  for (const r of gk) {
    const n = Math.max(1, Math.round((gn * r.qty) / gq));
    for (let i = 0; i < n; i++) kinds.push(r);
  }
  shuffle(kinds, rng);
  kinds.forEach((g, i) => {
    let a: number;
    if (F.fall) a = i % 3 === 2 ? Math.PI + (rng() - 0.5) * 2.4 : (rng() - 0.5) * 1.1;
    else a = F.greens.even ? (i / kinds.length) * TAU + (rng() - 0.5) * 0.35 : rng() * TAU;
    const [f0, f1] = allGreen ? [0.05, F.greens.from[1]] : F.greens.from;
    const from = R * (f0 + rng() * (f1 - f0));
    const x = cx + from * Math.cos(a);
    const y = cy + from * Math.sin(a);
    // Not straight out from the middle: a sprig leans, and curves.
    const dir = a + (rng() - 0.5) * 1.1;
    const reach = R * (F.greens.reach[0] + rng() * (F.greens.reach[1] - F.greens.reach[0]));
    const len = reachLen(x, y, dir, reach);
    items.push({ t: "green", ...ids(g), x, y, ang: dir, len, bend: len * 0.22 * (rng() * 2 - 1), col: g.col });
  });

  // Orchids arch out over the rim.
  for (const r of trails) {
    const k = Math.max(1, Math.min(4, Math.round(r.qty / 4)));
    for (let i = 0; i < k; i++) {
      const a = F.fall ? (rng() - 0.5) * 0.9 : (i / k) * TAU + rng() * 0.8;
      const from = R * (F.fall ? 0.05 : 0.32);
      const x = cx + from * Math.cos(a);
      const y = cy + from * Math.sin(a);
      const len = reachLen(x, y, a, R * 0.98);
      items.push({ t: "trail", x, y, ang: a, len, bend: len * 0.18 * (rng() < 0.5 ? 1 : -1), col: pickColour(r, rng), ...(r.plant ? { pl: r.plant } : {}), ...(r.id ? { ln: r.id } : {}) });
    }
  }
  return items;
}

function composeRunner(rows: readonly Coloured[], L: number, D: number, rng: () => number, full = false, fall?: FlowerDrawSpec["fall"]): FlowerItem[] {
  const items: FlowerItem[] = [];
  const half = (x: number) => D * 0.3 * Math.sqrt(Math.max(0, 1 - ((2 * x) / L) ** 4));
  const top: Point[] = [];
  const bottom: Point[] = [];
  for (let i = 0; i <= 40; i++) {
    const x = (-L / 2) * 0.97 + (i / 40) * L * 0.97;
    top.push({ x, y: -half(x) });
    bottom.unshift({ x, y: half(x) });
  }
  items.push({ t: "base", d: top.concat(bottom) });

  const greens = byRole(rows, "green");
  const gk: Coloured[] = greens.length
    ? greens
    : [
        { kind: "euca", qty: 1, col: FLOWER_KIND_BY_ID.euca.natural! },
        { kind: "ruscus", qty: 1, col: FLOWER_KIND_BY_ID.ruscus.natural! },
      ];
  const step = D * 0.3;
  let gi = 0;
  for (let x = -L / 2 + D * 0.35; x <= L / 2 - D * 0.35; x += step) {
    for (const side of [1, -1]) {
      const g = gk[gi++ % gk.length];
      const y0 = side * D * 0.06;
      const ang = (rng() < 0.5 ? 0 : Math.PI) + side * (0.5 + rng() * 0.55);
      const maxLen = (D * 0.5 - Math.abs(y0)) / Math.max(0.3, Math.abs(Math.sin(ang)));
      const len = Math.min(maxLen * 0.98, D * (0.34 + rng() * 0.16));
      items.push({ t: "green", ...ids(g), x: x + (rng() - 0.5) * step * 0.4, y: y0, ang, len, bend: len * 0.15 * (rng() * 2 - 1), col: g.col });
    }
  }
  for (const s of [1, -1]) items.push({ t: "green", ...ids(gk[0]), x: s * (L / 2 - D * 0.5), y: 0, ang: s > 0 ? 0 : Math.PI, len: D * 0.48, bend: D * 0.04, col: gk[0].col });

  const heads = byRole(rows, "head");
  const fills = byRole(rows, "fill");
  const trails = byRole(rows, "trail");
  // FULL: the clusters stand shoulder to shoulder down the strip, one flowered run.
  const k = Math.max(2, Math.round(L / (D * (full ? 0.72 : 1.7))));
  const cr = D * (full ? 0.4 : 0.34);
  const centres = Array.from({ length: k }, (_, i) => -L / 2 + (L * (i + 0.5)) / k);
  const clusterRoom = k * Math.PI * cr * cr * 0.85;
  const rthin = thin(headList(heads, rng), clusterRoom, 0.8, rng);
  const list = (full ? filled(rthin, clusterRoom * 1.2, 0.8, rng) : rthin).sort((a, b) => headRadius(b) - headRadius(a));
  const placed: Disc[] = [];
  list.forEach((r, i) => {
    const xc = centres[i % k];
    const s = headRadius(r);
    const p = place(s, placed, 0.8, (rr) => {
      const a = rng() * TAU;
      const d = Math.sqrt(rng()) * Math.max(0, cr - rr * 0.4);
      return { x: xc + d * Math.cos(a), y: d * Math.sin(a) };
    });
    if (!p) return;
    placed.push({ x: p.x, y: p.y, r: s });
    items.push({ t: "head", ...ids(r), x: p.x, y: p.y, r: s, col: pickColour(r, rng), rot: rng() * TAU, sc: 1, ang: 0, z: rng() });
  });
  const band = (L - D * 0.7) * D * 0.52;
  const rfthin = thin(headList(fills, rng), band * 0.5, 0.85, rng);
  const flist = full ? filled(rfthin, band * 0.5, 0.85, rng) : rfthin;
  for (const r of flist) {
    const s = headRadius(r);
    const p = place(s, placed, 0.74, () => ({ x: (rng() - 0.5) * (L - D * 0.7), y: (rng() - 0.5) * 2 * D * 0.26 }), 40);
    if (!p) continue;
    placed.push({ x: p.x, y: p.y, r: s });
    items.push({ t: "fill", ...ids(r), x: p.x, y: p.y, r: s, col: pickColour(r, rng), rot: rng() * TAU, sc: 1, ang: 0, z: rng() });
  }
  for (const r of trails) {
    centres.forEach((xc, i) => {
      const a = (i % 2 ? 1 : -1) * (0.9 + rng() * 0.5);
      items.push({ t: "trail", x: xc, y: 0, ang: a, len: ((D * 0.5) / Math.abs(Math.sin(a))) * 0.9, bend: D * 0.08, col: pickColour(r, rng), ...(r.plant ? { pl: r.plant } : {}), ...(r.id ? { ln: r.id } : {}) });
    });
  }
  // THE FALL: the runner goes over its table's end and down to the floor. From above that is a short
  // spill past the end (a fall is seen end on); each head knows how far down it hangs (`fall`), and
  // the room hangs it there (lib/scene/flowers.ts).
  const src = heads.length ? heads : fills;
  if (fall && src.length) {
    const ends = fall === "both" ? [1, -1] : [fall === "end" ? 1 : -1];
    const rb = src.reduce((s, r) => s + headRadius(r), 0) / src.length;
    for (const side of ends) {
      for (let j = 0; j < FALL_ROWS; j++) {
        const t = j / (FALL_ROWS - 1);
        // As wide as the runner where it leaves the table, narrowing as it hangs, spreading again
        // where it lies on the floor — heads shoulder to shoulder all the way down.
        const wide = D * (t > FALL_FLOOR ? 0.85 : 0.62 - 0.26 * (t / FALL_FLOOR));
        const across = Math.max(2, Math.round(wide / (rb * 1.5)));
        for (let i = 0; i < across; i++) {
          const r = src[(j * 3 + i) % src.length];
          const y = (i / (across - 1) - 0.5) * wide + (rng() - 0.5) * rb * 0.5;
          const x = side * (L / 2 + D * FALL_SPILL * (0.1 + 0.9 * t)) + (rng() - 0.5) * rb * 0.3;
          items.push({ t: "head", ...ids(r), x, y, r: headRadius(r) * (1 - 0.15 * t), col: pickColour(r, rng), rot: rng() * TAU, sc: 0.72, ang: side > 0 ? 0 : Math.PI, z: 2 - t, fall: t });
        }
      }
    }
  }
  return items;
}

/** A runner's fall: this many rows of heads down it, and how far past the runner's end the plan
 *  draws it, as a share of the runner's depth. */
const FALL_ROWS = 22;
export const FALL_SPILL = 0.6;
/** Past this share of the fall the heads lie on the floor. */
export const FALL_FLOOR = 0.86;

/** How closely a covered shape's heads stand (1 = petal to petal) — and closer on a FACE, which is
 *  looked at square on, with nothing but its board behind the heads. */
export const COVER_PACK = 0.84;
const FACE_PACK = 0.72;
/** A covered shape on the PLAN is drawn with at most this many heads (every one is SVG, on every
 *  table of the room); the room's own faces take COVER_MAX_SPOTS (instances). */
export const COVER_PLAN_MAX = 700;

/**
 * FLOWERS THAT FOLLOW A SHAPE (./flower-cover.ts): every outline covered — a rim row along it and a
 * honeycomb inside — in the spec's own mix, repeated as far as the shape goes. A band thinner than a
 * head, or lines only, is a garland. Greens alone are a foliage garland, all sprigs.
 */
const covers = new WeakMap<FlowerDrawSpec, Map<number, FlowerItem[]>>();

/** The spec's own flowers covering OTHER outlines than its footprint's — the face of a shape drawn on
 *  the front plane (a flower wall, an arch), which the plan never sees. `salt` tells the faces of one
 *  row apart. Memoised per spec and salt. */
export function composeCover(spec: FlowerDrawSpec, shapes: readonly CoverShape[], salt: number): FlowerItem[] {
  let bySalt = covers.get(spec);
  if (!bySalt) covers.set(spec, (bySalt = new Map()));
  const hit = bySalt.get(salt);
  if (hit) return hit;
  const lines = spec.lines.length ? spec.lines : defaultMix();
  const colours = lineColours(lines, spec.shade);
  const seed = (spec.seed + Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  const items = composeShape(lines.map((l, i) => ({ ...l, ...colours[i] })), shapes, seed, mulberry32(seed), COVER_MAX_SPOTS, FACE_PACK);
  bySalt.set(salt, items);
  return items;
}

/** A flower area is laid out with at most this many heads, spread evenly: more could never be drawn (the
 *  room's 12,000 instances, a near and a far one for each — lib/scene/flower-area.ts). */
export const AREA_MAX_HEADS = 6000;

/** A flower area laid out: its foliage, and its flowers a CLUSTER at a time (a head, the small flower
 *  in the hollow beside it, a sprig), in evenOrder — the first n are n spread evenly over the area. */
export interface AreaLayout {
  base: FlowerItem[];
  clusters: FlowerItem[][];
}
const areas = new WeakMap<FlowerDrawSpec, AreaLayout>();

/** An area's outlines: the shapes it covers, or its own box where it has none. */
export const areaShapes = (spec: FlowerDrawSpec): readonly CoverShape[] => (spec.cover?.length ? spec.cover : [boxShape(spec.w, spec.h)]).filter((s) => !s.open && Math.abs(polyArea(s.poly)) >= AREA_MIN_MM2);

/** The layout every surface takes its share of: the plan's flowers are some of the room's, each at the
 *  same place. Memoised per spec object. */
export function composeArea(spec: FlowerDrawSpec): AreaLayout {
  const hit = areas.get(spec);
  if (hit) return hit;
  const lines = spec.lines.length ? spec.lines : defaultMix();
  const colours = lineColours(lines, spec.shade);
  const starts: number[] = [];
  const items = composeShape(lines.map((l, i) => ({ ...l, ...colours[i] })), areaShapes(spec), spec.seed, mulberry32(spec.seed), AREA_MAX_HEADS, COVER_PACK * (spec.areaSpread ?? 1), starts);
  const clusters = starts.map((from, i) => items.slice(from, starts[i + 1] ?? items.length)).filter((c) => c.length);
  const layout = {
    base: items.slice(0, starts[0] ?? items.length),
    clusters: evenOrder(clusters.map((c) => ({ x: (c[0] as { x: number }).x, y: (c[0] as { y: number }).y }))).map((i) => clusters[i]),
  };
  areas.set(spec, layout);
  return layout;
}

const isFlower = (it: FlowerItem): boolean => it.t === "head" || it.t === "fill";

/** The plan's share of a flower area: at most `max` flowers, spread evenly. */
function areaOnPlan(spec: FlowerDrawSpec, max: number): FlowerItem[] {
  const { base, clusters } = composeArea(spec);
  const items = [...base];
  let left = max;
  for (const c of clusters) {
    left -= Math.max(1, c.filter(isFlower).length);
    if (left < 0) break;
    items.push(...c);
  }
  return items;
}

/** What shows between an area's flowers on the plan: their own colour in shade, with a little leaf in it.
 *  Leaves alone made a pink garden grey, since pink and green seen from far away cancel out. A mix of greens
 *  alone keeps the leaves. */
export function areaGround(spec: FlowerDrawSpec, leaf: string): string {
  const heads = composeArea(spec).clusters.flat().filter((it): it is Extract<FlowerItem, { t: "head" | "fill" }> => isFlower(it));
  let weight = 0;
  const sum = [0, 0, 0];
  for (const h of heads) {
    const w = h.r * h.r;
    weight += w;
    hex2rgb(h.col).forEach((v, i) => (sum[i] += v * w));
  }
  if (!weight) return leaf;
  // A colour laid over itself: deeper and of the same hue, as petals shade petals.
  return mix(rgb2hex(sum.map((v) => (v / weight) ** 2 / 255)), leaf, 0.15);
}

/** What fills the plan between the flowers it has room to draw: one tile of the area's own flowers at their
 *  real size and spacing, repeating in both directions. Null when the plan draws every flower. */
export const AREA_TILE_SIDE = 12;
export function areaTile(spec: FlowerDrawSpec, max = COVER_PLAN_MAX): { w: number; h: number; dots: { x: number; y: number; r: number; col: string }[] } | null {
  const { clusters } = composeArea(spec);
  if (clusters.reduce((n, c) => n + c.filter(isFlower).length, 0) <= max) return null;
  const heads = clusters.slice(0, AREA_TILE_SIDE ** 2).flatMap((c) => c.filter((it): it is Extract<FlowerItem, { t: "head" | "fill" }> => it.t === "head"));
  if (!heads.length) return null;
  const step = (heads.reduce((s, it) => s + it.r, 0) / heads.length) * 2 * COVER_PACK * (spec.areaSpread ?? 1);
  const [w, h] = [step * AREA_TILE_SIDE, step * AREA_TILE_SIDE * 0.866];
  const dots = Array.from({ length: AREA_TILE_SIDE ** 2 }, (_, i) => {
    const it = heads[i % heads.length];
    const row = Math.floor(i / AREA_TILE_SIDE);
    return { x: ((i % AREA_TILE_SIDE) + (row % 2) / 2 + 0.12 * Math.sin(it.rot * 7)) * step, y: (row + 0.12 * Math.cos(it.rot * 5)) * step * 0.866, r: it.r, col: it.col };
  });
  // One over the tile's edge is drawn at the other edge too.
  const over = (v: number, r: number, side: number) => [0, ...(v < r ? [side] : []), ...(v > side - r ? [-side] : [])];
  return { w, h, dots: dots.flatMap((d) => over(d.x, d.r, w).flatMap((dx) => over(d.y, d.r, h).map((dy) => ({ ...d, x: d.x + dx, y: d.y + dy })))) };
}

/** `starts` = laid as a FLOWER AREA (FlowerDrawSpec.area): real sizes whatever the spacing, level but for
 *  its rim, no small flower the mix does not name; and it is handed the index each spot's items start at. */
function composeShape(rows: readonly Coloured[], shapes: readonly CoverShape[], seed: number, rng: () => number, max: number, pack = COVER_PACK, starts?: number[]): FlowerItem[] {
  const items: FlowerItem[] = [];
  for (const s of shapes) if (!s.open && s.poly.length >= 3) items.push({ t: "base", d: s.poly });
  const heads = byRole(rows, "head");
  const fills = byRole(rows, "fill");
  const greens = byRole(rows, "green");
  const trails = byRole(rows, "trail");
  const src = heads.length ? heads : fills;
  const list = src.length ? headList(src, rng) : [];
  const rbar = list.length ? list.reduce((s, r) => s + headRadius(r), 0) / list.length : 42;
  const step0 = rbar * 2 * pack;
  const lay = coverSpots(shapes, { step: step0, inset: rbar * 0.55, seed, max });
  // Past the budget the spacing grew: the heads grow with it, so the shape is still covered.
  const grow = starts ? 1 : lay.step / step0;
  const gk: Coloured[] = greens.length ? greens : [{ kind: "euca", qty: 1, col: FLOWER_KIND_BY_ID.euca.natural! }];
  const sprig = (x: number, y: number, ang: number, len: number, sh: number) => {
    const g = gk[Math.floor(rng() * gk.length)];
    items.push({ t: "green", ...ids(g), x, y, ang, len, bend: len * 0.22 * (rng() * 2 - 1), col: g.col, sh });
  };
  lay.spots.forEach((p, i) => {
    starts?.push(items.length);
    const dep = Math.max(lay.depth[p.shape], rbar * grow * 0.9);
    const out = Math.atan2(p.ny, p.nx);
    // A garland has two sides: its sprigs go out of both in turn.
    const garland = lay.depth[p.shape] < rbar * grow * 0.5;
    const side = garland && i % 2 ? Math.PI : 0;
    const on = { shape: p.shape, d: p.d, dep, nx: p.nx, ny: p.ny, rim: p.rim, u: p.u, garland };
    if (list.length) {
      const r = list[i % list.length];
      const t = Math.min(1, p.d / (starts ? Math.min(dep, rbar * 3) : dep));
      const sc = garland ? 1 : Math.max(0.62, Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)));
      items.push({ t: "head", ...ids(r), x: p.x, y: p.y, r: headRadius(r) * grow, col: pickColour(r, rng), rot: rng() * TAU, sc, ang: out, z: p.d, on });
      // Something smaller in the hollow between this head and its neighbours.
      if (garland ? i % 2 === 0 : !p.rim) {
        const fl = fills.length && heads.length ? fills[i % fills.length] : null;
        const fx = garland ? p.x - p.ny * lay.step * 0.5 : p.x + lay.step * 0.5;
        const fy = garland ? p.y + p.nx * lay.step * 0.5 : p.y + lay.step * 0.29 * (i % 2 ? 1 : -1);
        if (fl || !starts) items.push({ t: "fill", ...(fl ? ids(fl) : { kind: "filler" as FlowerKindId }), x: fx, y: fy, r: (fl ? Math.min(headRadius(fl), rbar * 0.6) : rbar * 0.42) * grow, col: fl ? pickColour(fl, rng) : lighten(r.col, 0.45), rot: rng() * TAU, sc: 1, ang: out, z: p.d - 1, on });
      }
    }
    // Greens: out past the rim every third head; all over a shape of greens alone.
    const len = rbar * grow * (1.5 + rng() * 0.9);
    if (!list.length) {
      sprig(p.x, p.y, p.rim ? out + side + (rng() - 0.5) * 1.5 : rng() * TAU, len * 1.25, p.shape);
      if (p.rim) sprig(p.x, p.y, out + side + Math.PI + (rng() - 0.5) * 1.2, len, p.shape);
    } else if (p.rim && i % 3 === 0) sprig(p.x, p.y, out + side + (rng() - 0.5) * 1.2, len, p.shape);
    if (trails.length && p.rim && i % 7 === 3) {
      const r = trails[i % trails.length];
      items.push({ t: "trail", x: p.x, y: p.y, ang: out + side, len: rbar * grow * 3.2, bend: rbar * 0.6 * (rng() < 0.5 ? 1 : -1), col: pickColour(r, rng), ...(r.plant ? { pl: r.plant } : {}), ...(r.id ? { ln: r.id } : {}) });
    }
  });
  return items;
}

function composeBud(rows: readonly Coloured[], R: number, rng: () => number): FlowerItem[] {
  const items: FlowerItem[] = [];
  const n = Math.max(3, Math.min(9, Math.round((R * R) / (70 * 70))));
  const flowers = rows.filter((r) => FLOWER_KIND_BY_ID[r.kind].role !== "green");
  const greens = byRole(rows, "green");
  const tot = flowers.reduce((s, r) => s + r.qty, 0);
  const pick = (): Coloured => {
    let u = rng() * tot;
    for (const r of flowers) {
      u -= r.qty;
      if (u <= 0) return r;
    }
    return flowers[0];
  };
  const bottles: Disc[] = [];
  for (let i = 0; i < n; i++) {
    const rb = 24 + rng() * 16;
    const p = place(
      rb,
      bottles,
      1.35,
      (r) => {
        const a = rng() * TAU;
        const d = Math.sqrt(rng()) * (R * 0.8 - r);
        return { x: d * Math.cos(a), y: d * Math.sin(a) };
      },
      80,
    );
    if (p) bottles.push({ x: p.x, y: p.y, r: rb });
  }
  bottles.forEach((b, i) => {
    items.push({ t: "bottle", x: b.x, y: b.y, r: b.r });
    const stems = rng() < 0.45 ? 2 : 1;
    for (let s = 0; s < stems && flowers.length; s++) {
      const r = pick();
      const a = rng() * TAU;
      const off = b.r * (0.35 + rng() * 0.5);
      if (FLOWER_KIND_BY_ID[r.kind].role === "trail") {
        items.push({ t: "trail", x: b.x, y: b.y, ang: a, len: Math.min(R * 0.4, reachLen(b.x, b.y, a, R * 0.98)), bend: 10, col: pickColour(r, rng), ...(r.plant ? { pl: r.plant } : {}), ...(r.id ? { ln: r.id } : {}) });
        continue;
      }
      items.push({ t: "head", ...ids(r), x: b.x + off * Math.cos(a), y: b.y + off * Math.sin(a), r: Math.min(headRadius(r) * 0.9, 70), col: pickColour(r, rng), rot: rng() * TAU, sc: 1, ang: 0, z: i + s * 0.1 });
    }
    if (rng() < 0.5) {
      const g = greens.length ? greens[Math.floor(rng() * greens.length)] : { kind: "euca" as FlowerKindId, qty: 1, col: FLOWER_KIND_BY_ID.euca.natural! };
      const a = rng() * TAU;
      items.push({ t: "green", ...ids(g), x: b.x, y: b.y, ang: a, len: Math.min(reachLen(b.x, b.y, a, R * 0.98), b.r * 3), bend: b.r * 0.4 * (rng() * 2 - 1), col: g.col });
    }
  });
  return items;
}

/** A stem on its own, filling its box: one head, one sprig along the long side, or one spray. */
function composeSingle(rows: readonly Coloured[], w: number, h: number, rng: () => number): FlowerItem[] {
  const r = rows[0] ?? { kind: "rose" as FlowerKindId, qty: 1, col: DEFAULT_SHADE };
  const role = FLOWER_KIND_BY_ID[r.kind].role;
  const long = Math.max(w, h);
  const ang = w >= h ? 0 : Math.PI / 2;
  if (role === "green") return [{ t: "green", ...ids(r), x: -Math.cos(ang) * long * 0.45, y: -Math.sin(ang) * long * 0.45, ang, len: long * 0.9, bend: long * 0.08, col: r.col }];
  // Every trail carries its line's plant: without it a dendrobium or vanda stem row read as an
  // old orchid row and drew a whole phalaenopsis spray (PR #58 review).
  if (role === "trail") return [{ t: "trail", x: -Math.cos(ang) * long * 0.45, y: -Math.sin(ang) * long * 0.45, ang, len: long * 0.9, bend: -long * 0.12, col: r.col, ...(r.plant ? { pl: r.plant } : {}), ...(r.id ? { ln: r.id } : {}) }];
  return [{ t: "head", ...ids(r), x: 0, y: 0, r: Math.min(w, h) * 0.47, col: r.col, rot: rng() * TAU, sc: 1, ang: 0, z: 0 }];
}

const composed = new WeakMap<FlowerDrawSpec, FlowerItem[]>();

/** The items of an arrangement, laid out. Memoised per spec object. */
export function composeFlowers(spec: FlowerDrawSpec): FlowerItem[] {
  const hit = composed.get(spec);
  if (hit) return hit;
  const rng = mulberry32(spec.seed);
  const lines = spec.lines.length ? spec.lines : defaultMix();
  const colours = lineColours(lines, spec.shade);
  const rows: Coloured[] = lines.map((l, i) => ({ ...l, ...colours[i] }));
  const { w, h } = spec;
  let items: FlowerItem[];
  if (spec.structure) items = composeStructure(spec.structure, rows);
  else if (w <= 0 || h <= 0) items = [];
  else if (spec.form === "single") items = composeSingle(rows, w, h, rng);
  else if (spec.form === "shape" && spec.area) items = areaOnPlan(spec, spec.coverMax ?? COVER_PLAN_MAX);
  else if (spec.form === "shape") items = composeShape(rows, spec.cover?.length ? spec.cover : [boxShape(w, h)], spec.seed, rng, spec.coverMax ?? COVER_PLAN_MAX);
  else if (spec.form === "runner") items = w >= h ? composeRunner(rows, w, h, rng, !spec.sparse, spec.fall) : composeRunner(rows, h, w, rng, !spec.sparse, spec.fall).map(turnQuarter);
  else if (spec.form === "bud") items = composeBud(rows, Math.min(w, h) / 2, rng);
  else items = composeRound(rows, Math.min(w, h) / 2, FORMS[spec.form], rng, !spec.sparse);
  composed.set(spec, items);
  return items;
}

/** The box itself as the shape to cover, when a `shape` spec was handed no outlines. */
const boxShape = (w: number, h: number): CoverShape => ({ poly: [{ x: -w / 2, y: -h / 2 }, { x: w / 2, y: -h / 2 }, { x: w / 2, y: h / 2 }, { x: -w / 2, y: h / 2 }] });

/** A runner laid along y: the layout is built along x and turned a quarter. */
function turnQuarter(it: FlowerItem): FlowerItem {
  const q = Math.PI / 2;
  const turn = (x: number, y: number) => ({ x: -y, y: x });
  switch (it.t) {
    case "base":
      return { t: "base", d: it.d.map((p) => turn(p.x, p.y)) };
    case "stem": {
      const a = turn(it.x1, it.y1);
      const b = turn(it.x2, it.y2);
      return { t: "stem", x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    }
    case "bottle":
      return { ...it, ...turn(it.x, it.y) };
    case "green":
    case "trail":
      return { ...it, ...turn(it.x, it.y), ang: it.ang + q };
    default:
      return { ...it, ...turn(it.x, it.y), ang: it.ang + q };
  }
}

// ── a STRUCTURED arrangement: its stems seen from above (DECIDE 13) ─────────────────────────────

const RAD = Math.PI / 180;

/** Where a stem is `d` mm along itself from where it goes in (`at`): straight along `az`/`tilt`, or —
 *  `bend` set — along a circular arc that leans `bend` degrees further over its whole cut length, in
 *  the same upright plane (the room's stem mesh is bent the same way, lib/scene/flowers.ts). */
export function stemPoint(s: Pick<PlacedStem, "at" | "az" | "tilt" | "cutMm" | "bend">, d: number): [number, number, number] {
  const t0 = s.tilt * RAD;
  const k = s.bend ? (s.bend * RAD) / Math.max(1, s.cutMm) : 0;
  const h = Math.abs(k) < 1e-9 ? d * Math.sin(t0) : (Math.cos(t0) - Math.cos(t0 + k * d)) / k;
  const z = Math.abs(k) < 1e-9 ? d * Math.cos(t0) : (Math.sin(t0 + k * d) - Math.sin(t0)) / k;
  const a = s.az * RAD;
  return [s.at[0] + h * Math.cos(a), s.at[1] + h * Math.sin(a), s.at[2] + z];
}

/** A line's head radius on the plan (its kind's, or a product's own), mm. */
export const lineHeadRadius = (l: Pick<DrawLine, "kind" | "headMm">): number => headRadius(l as DrawLine);

/** A base's outline from above, about its centre. */
export function baseOutline(b: FlowerStructure["base"]): Point[] {
  const a = b.wMm / 2;
  const c = b.dMm / 2;
  if (b.shape === "brick") return [{ x: -a, y: -c }, { x: a, y: -c }, { x: a, y: c }, { x: -a, y: c }];
  return Array.from({ length: 48 }, (_, i) => ({ x: a * Math.cos((i / 48) * TAU), y: c * Math.sin((i / 48) * TAU) }));
}

/**
 * A structured arrangement as the plan draws it: one item per stem, each where the stem puts it — a
 * head at its centre (the stem's end less its radius), foreshortened by how far it leans; a green or
 * an orchid along its way out, as far as it reaches seen from above. The base's outline under them
 * (a vessel draws its own). A stem whose line is gone is not drawn (cleanStructure drops it on save).
 */
function composeStructure(st: FlowerStructure, rows: readonly Coloured[]): FlowerItem[] {
  const items: FlowerItem[] = [];
  if (st.base.kind !== "vessel") items.push({ t: "base", d: baseOutline(st.base) });
  const byId = new Map(rows.filter((r) => r.id).map((r) => [r.id!, r]));
  for (const s of st.stems) {
    const r = byId.get(s.line);
    if (!r) continue;
    const role = FLOWER_KIND_BY_ID[r.kind].role;
    const h = seedOf(s.id);
    const col = r.alt && h % 100 < 28 ? r.alt : r.col;
    const ang = s.az * RAD;
    if (role === "green" || role === "trail") {
      const tip = stemPoint(s, s.cutMm);
      const reach = Math.max(Math.hypot(tip[0] - s.at[0], tip[1] - s.at[1]), s.cutMm * 0.2);
      if (role === "green") items.push({ t: "green", ...ids(r), x: s.at[0], y: s.at[1], ang, len: reach, bend: reach * 0.15 * (h % 2 ? 1 : -1), col });
      else items.push({ t: "trail", x: s.at[0], y: s.at[1], ang, len: reach, bend: reach * 0.15 * (h % 2 ? 1 : -1), col, ...(r.plant ? { pl: r.plant } : {}), ...(r.id ? { ln: r.id } : {}) });
      continue;
    }
    const rad = headRadius(r);
    const c = stemPoint(s, Math.max(0, s.cutMm - rad));
    const lean = s.tilt + (s.bend ?? 0);
    items.push({ t: role === "fill" ? "fill" : "head", ...ids(r), x: c[0], y: c[1], r: rad, col, rot: s.spin * RAD, sc: Math.max(0.3, Math.abs(Math.cos(lean * RAD))), ang, z: c[2] });
  }
  return items;
}
