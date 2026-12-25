// STONES AND STRANDS (plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 1; spec
// docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md §2.6, board B4 "אבנים —
// בחירה וציור"): what a chandelier's crystal and a candlestick's drops are strung with. A STRAND is a
// sequence — runs of stones, each of a shape and a REAL size in mm, an end stone, a gap, a colour
// sequence — stored as the part's form (`PartForm.strand`, ./part-forms.ts). A studio may draw a stone
// of its own (`CustomStone`): a closed front outline in mm, a thickness, facets and a hang hole, stored on
// the row (`MapAppearance.stones`) and named by a strand's `customId`.
//
// A browser chose what a saved row holds, so both are cleaned on save (lib/catalog/actions.ts) and on
// read (lib/scene/items.ts itemBody): `cleanStrand`, `cleanCustomStones`. The outline maths here
// (`cleanOutline`, `sampledOutline`, `insideOutline`) is the chair's cut outline's too (part-forms.ts).
//
// Pure: no React, no three, no price. Run: npm run check:stones
import type { Point } from "@/lib/design-document/types";
import { polygonAreaMm2, segmentsCross, selfIntersects } from "@/lib/studio/geometry";
import type { RodCurve } from "./part-forms";

/** A stone's shape (DECIDE 11) — `custom` is one the studio drew, named by `Stone.customId`. */
export type StoneShape = "octagon" | "pear" | "drop" | "prism" | "ball" | "bead" | "square" | "star" | "k9" | "custom";
/** One stone: its shape and its length along the hanging axis, in whole mm. */
export interface Stone {
  shape: StoneShape;
  sizeMm: number;
  /** `custom` only: the id of a `CustomStone` on the row. */
  customId?: string;
}
/** How a strand's stones are coloured. `one` (the default) adds no colour: the stones keep their finish. */
export type ColourSequence =
  | { kind: "one" }
  | { kind: "alternate"; colours: [string, string] }
  /** One per run entry, 1..8. */
  | { kind: "bands"; colours: string[] }
  /** A seeded pick from a palette of 2..6. */
  | { kind: "mix"; colours: string[]; seed: number };
/** A sequence of stones — "6 octagons 14 mm, then a 38 mm pear". */
export interface Strand {
  run: { stone: Stone; count: number }[];
  /** The stone at the end of the strand (a free drop's foot, a garland's middle). */
  end?: Stone;
  /** Between two stones, whole mm. Absent = the layout's default. */
  gapMm?: number;
  colours?: ColourSequence;
}
/** A drawn stone's facets: שטוח · ליטוש · חיתוך. */
export type Facet = "flat" | "polished" | "cut";
/** A stone the studio drew (board B4's "אבן משלכם"). Its outline is mm about its hang point (0, 0), y
 *  up (a stone hangs below it, so y is mostly negative); one curve per edge of the CLOSED outline. */
export interface CustomStone {
  id: string;
  name: string;
  outline: Point[];
  edgeCurves?: (RodCurve | null)[];
  thicknessMm: number;
  facet: Facet;
  /** The workshop's hang hole: at the top, or at both ends (a link through it). */
  hang: "top" | "both";
}

/** A stone's size, mm. */
export const STONE_SIZE_MM: readonly [number, number] = [4, 150];
/** How many of one stone a run may hold. */
export const STONE_COUNT: readonly [number, number] = [1, 40];
/** The most run entries a strand may hold (more are dropped). */
export const STRAND_RUNS_MAX = 8;
/** The gap between two stones, mm. */
export const STRAND_GAP_MM: readonly [number, number] = [0, 30];
/** A drawn stone's thickness, mm. */
export const STONE_THICK_MM: readonly [number, number] = [2, 60];
/** The most points a drawn outline — a stone's or a chair part's — may have (more is dropped, not cut). */
export const CUT_MAX_POINTS = 24;
/** The most drawn stones a row may hold. */
export const CUSTOM_STONES_MAX = 24;
/** What the studio is told when an item already holds CUSTOM_STONES_MAX drawn stones. */
export const CUSTOM_STONES_FULL = `אפשר עד ${CUSTOM_STONES_MAX} אבנים משלכם בפריט`;

/** Every shape, in the picker's order. */
export const STONE_SHAPE_KEYS: readonly StoneShape[] = ["octagon", "pear", "drop", "prism", "ball", "bead", "square", "star", "k9", "custom"];
/** Each shape's word (B4's tiles). */
export const STONE_LABEL: Record<StoneShape, string> = {
  octagon: "מתומן",
  pear: "אגס",
  drop: "טיפה",
  prism: "מנסרה",
  ball: "כדור",
  bead: "חרוז",
  square: "ריבוע",
  star: "כוכב",
  k9: "K9",
  custom: "משלכם",
};

/** How a shape is built (C5) — its width and depth as fractions of its size (its length along the
 *  hanging axis); null = its own (a custom stone: its outline's width, its `thicknessMm`). */
export interface StoneShapeDef {
  width: number | null;
  depth: number | null;
  /** panel: a front outline pushed back by its depth; cylinder, sphere: of `segments`; blob: seeded. */
  build: "panel" | "cylinder" | "sphere" | "blob";
  /** A panel's facets (a custom stone's are its own). */
  facet?: Facet;
  segments?: number;
  /** A star's points and inner radius (of its outer). */
  points?: number;
  innerRadius?: number;
  blob?: { detail: number; rough: number; squash: number };
}

/** The shapes table (plan Task 1; read by lib/scene/stone-parts.ts):
 *  - octagon: a regular octagon, flat top and bottom; pear: point up, round bottom; drop: a slim
 *    teardrop, point up; square: upright; star: 5 points.
 *  - prism: a 6-sided cylinder as long as the size; ball 8 segments; bead 6 (today's bead).
 *  - k9: a seeded irregular blob. */
export const STONE_SHAPES: Record<StoneShape, StoneShapeDef> = {
  octagon: { width: 1, depth: 0.5, build: "panel", facet: "cut" },
  pear: { width: 0.62, depth: 0.38, build: "panel", facet: "cut" },
  drop: { width: 0.5, depth: 0.35, build: "panel", facet: "cut" },
  prism: { width: 0.22, depth: 0.22, build: "cylinder", segments: 6 },
  ball: { width: 1, depth: 1, build: "sphere", segments: 8 },
  bead: { width: 1, depth: 1, build: "sphere", segments: 6 },
  square: { width: 1, depth: 0.45, build: "panel", facet: "cut" },
  star: { width: 1, depth: 0.4, build: "panel", facet: "cut", points: 5, innerRadius: 0.45 },
  k9: { width: 0.85, depth: 0.85, build: "blob", blob: { detail: 1, rough: 0.3, squash: 1.2 } },
  custom: { width: null, depth: null, build: "panel" },
};

const FACETS: readonly Facet[] = ["flat", "polished", "cut"];
const HEX = /^#[0-9a-fA-F]{6}$/;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A positive number held to `bounds`, whole — undefined unless finite and above zero. */
function whole(raw: unknown, bounds: readonly [number, number]): number | undefined {
  if (!finite(raw) || raw <= 0) return undefined;
  return Math.round(clamp(raw, bounds[0], bounds[1]));
}

/** One stone as it may be stored: a known shape, a size of 4–150 whole mm; a `custom` one naming a stone
 *  of the row's, else read as an octagon of its size (what the room builds for it) — undefined when it is
 *  no stone. */
function cleanStone(raw: unknown, custom: readonly CustomStone[]): Stone | undefined {
  if (!isRecord(raw)) return undefined;
  const shape = STONE_SHAPE_KEYS.find((s) => s === raw.shape);
  const sizeMm = whole(raw.sizeMm, STONE_SIZE_MM);
  if (!shape || sizeMm === undefined) return undefined;
  if (shape !== "custom") return { shape, sizeMm };
  const id = raw.customId;
  return typeof id === "string" && custom.some((c) => c.id === id) ? { shape, sizeMm, customId: id } : { shape: "octagon", sizeMm };
}

/** `#rrggbb` colours in lower case — null when any is not one, or the count is outside [min, max] (a
 *  list longer than `keep` keeps its first `keep`). */
function hexes(raw: unknown, min: number, max: number, keep = max): string[] | null {
  if (!Array.isArray(raw) || raw.length < min || raw.length > max) return null;
  const out: string[] = [];
  for (const c of raw.slice(0, keep)) {
    if (typeof c !== "string" || !HEX.test(c)) return null;
    out.push(c.toLowerCase());
  }
  return out;
}

/** A colour sequence as it may be stored; anything that is not one reads `one`. Alternate is exactly two
 *  colours; bands 1–8 (more keep the first 8); a mix 2–6 (more keep the first 6) and a whole seed. */
function cleanColours(raw: unknown): ColourSequence {
  const one: ColourSequence = { kind: "one" };
  if (!isRecord(raw)) return one;
  const many = Array.isArray(raw.colours) ? raw.colours.length : 0;
  switch (raw.kind) {
    case "alternate": {
      const c = hexes(raw.colours, 2, 2);
      return c ? { kind: "alternate", colours: [c[0], c[1]] } : one;
    }
    case "bands": {
      const c = hexes(raw.colours, 1, Math.max(many, 1), 8);
      return c ? { kind: "bands", colours: c } : one;
    }
    case "mix": {
      const c = hexes(raw.colours, 2, Math.max(many, 2), 6);
      return c ? { kind: "mix", colours: c, seed: finite(raw.seed) ? Math.round(raw.seed) : 0 } : one;
    }
    default:
      return one;
  }
}

/** A strand as it may be stored: its first 8 good run entries (a stone and a count of 1–40, whole), an
 *  end stone, a gap of 0–30 whole mm, a colour sequence (a bad one reads `one`). A `customId` must name
 *  one of `custom` (the row's own stones, cleaned) — else the stone reads as an octagon. Undefined when
 *  no run entry is left. */
export function cleanStrand(raw: unknown, custom: readonly CustomStone[]): Strand | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.run)) return undefined;
  const run: Strand["run"] = [];
  for (const entry of raw.run) {
    if (run.length >= STRAND_RUNS_MAX) break;
    if (!isRecord(entry)) continue;
    const stone = cleanStone(entry.stone, custom);
    const count = whole(entry.count, STONE_COUNT);
    if (stone && count !== undefined) run.push({ stone, count });
  }
  if (!run.length) return undefined;
  const out: Strand = { run };
  const end = cleanStone(raw.end, custom);
  if (end) out.end = end;
  if (finite(raw.gapMm) && raw.gapMm >= 0) out.gapMm = Math.round(clamp(raw.gapMm, STRAND_GAP_MM[0], STRAND_GAP_MM[1]));
  if ("colours" in raw && raw.colours !== undefined) out.colours = cleanColours(raw.colours);
  return out;
}

// ── outlines: closed, a curve per edge, never crossing itself ─────────────────────────────────────

/** A closed outline: its points and one curve per edge (edge i runs from point i to point i + 1, the
 *  last back to the first); null = straight. */
export interface Outline {
  points: Point[];
  curves: (RodCurve | null)[];
}
/** Where an outline's points may stand, and to how many decimals. */
export interface OutlineFrame {
  x: readonly [number, number];
  y: readonly [number, number];
  decimals: number;
}

const EDGE_STEPS = 12;

function framedPoint(raw: unknown, f: OutlineFrame): Point | null {
  if (!isRecord(raw) || !finite(raw.x) || !finite(raw.y)) return null;
  const k = 10 ** f.decimals;
  return { x: Math.round(clamp(raw.x, f.x[0], f.x[1]) * k) / k, y: Math.round(clamp(raw.y, f.y[0], f.y[1]) * k) / k };
}

/** The outline as drawn, every curved edge sampled in 12 steps — a polygon (its last point is not the
 *  first again). */
export function sampledOutline(o: Outline): Point[] {
  const n = o.points.length;
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = o.points[i];
    const b = o.points[(i + 1) % n];
    out.push(a);
    const c = o.curves[i];
    if (!c) continue;
    for (let s = 1; s < EDGE_STEPS; s++) {
      const t = s / EDGE_STEPS;
      const u = 1 - t;
      out.push({
        x: u * u * u * a.x + 3 * u * u * t * c.c1.x + 3 * u * t * t * c.c2.x + t * t * t * b.x,
        y: u * u * u * a.y + 3 * u * u * t * c.c1.y + 3 * u * t * t * c.c2.y + t * t * t * b.y,
      });
    }
  }
  return out;
}

/** An outline as it may be stored: 3..CUT_MAX_POINTS finite points held to the frame (more is DROPPED,
 *  not cut — half an outline is no shape), its curves one per edge with their control points held to the
 *  same frame (the wrong length: every edge straight; a curve that is no curve: straight), with an area
 *  and never crossing itself as drawn — else null. */
export function cleanOutline(points: unknown, curves: unknown, f: OutlineFrame): Outline | null {
  if (!Array.isArray(points) || points.length < 3 || points.length > CUT_MAX_POINTS) return null;
  const out: Point[] = [];
  for (const p of points) {
    const q = framedPoint(p, f);
    if (!q) return null;
    out.push(q);
  }
  const kept: (RodCurve | null)[] = Array.isArray(curves) && curves.length === out.length
    ? curves.map((c) => {
        const c1 = isRecord(c) ? framedPoint(c.c1, f) : null;
        const c2 = isRecord(c) ? framedPoint(c.c2, f) : null;
        return c1 && c2 ? { c1, c2 } : null;
      })
    : out.map(() => null);
  const o = { points: out, curves: kept };
  const poly = sampledOutline(o);
  // The crossing test and the area are the studio's (lib/studio/geometry.ts), one copy of each.
  if (polygonAreaMm2(poly) < 1e-9 || selfIntersects(poly)) return null;
  return o;
}

/** The distance from p to segment ab. */
function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len, 0, 1) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Whether p is strictly inside the polygon (on its edge is not). */
export function insidePolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (toSegment(p, a, b) < 1e-6) return false;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Whether `inner`, as drawn, lies inside `outer` as drawn: every sampled point of it strictly inside
 *  (point-in-polygon), and no edge of it crossing one of `outer` — an opening leaves material all round. */
export function insideOutline(inner: Outline, outer: Outline): boolean {
  const a = sampledOutline(inner);
  const b = sampledOutline(outer);
  if (!a.every((p) => insidePolygon(p, b))) return false;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) if (segmentsCross(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return false;
  }
  return true;
}

/** A drawn stone's outline: mm about its hang point, held to ±150 mm, to 0.1 mm. */
export const STONE_FRAME: OutlineFrame = { x: [-STONE_SIZE_MM[1], STONE_SIZE_MM[1]], y: [-STONE_SIZE_MM[1], STONE_SIZE_MM[1]], decimals: 1 };
/** A drawn stone is at least this high as drawn, mm: the room scales it to its size by its HEIGHT, so a
 *  sliver 0.1 mm high built a stone 21 m wide (I-5 of the final review). */
export const STONE_MIN_HEIGHT_MM = 2;
/** …and at most this many times as wide as it is high, or as high as it is wide. */
export const STONE_ASPECT_MAX = 6;

/** Why a drawn outline cannot be a stone. */
export type StoneProblem = "points" | "crossing" | "thin" | "aspect" | "frame";

/** A drawn stone's outline as it may be stored, or why not: a clean outline (`cleanOutline` in the stone's
 *  frame) RE-ANCHORED so its point 0 — the hang point — is (0, 0), every point and control still inside
 *  STONE_FRAME about it, at least STONE_MIN_HEIGHT_MM high, and within STONE_ASPECT_MAX either way. The
 *  room hangs the stone from (0, 0) and scales it by its height: an outline away from it hung metres off
 *  its strand. */
export function stoneOutline(points: unknown, curves: unknown): { outline: Outline } | { problem: StoneProblem } {
  if (!Array.isArray(points) || points.length < 3 || points.length > CUT_MAX_POINTS) return { problem: "points" };
  const o = cleanOutline(points, curves, STONE_FRAME);
  if (!o) return { problem: "crossing" };
  const { x: dx, y: dy } = o.points[0];
  const k = 10 ** STONE_FRAME.decimals;
  const at = (p: Point): Point => ({ x: Math.round((p.x - dx) * k) / k + 0, y: Math.round((p.y - dy) * k) / k + 0 });
  const hung: Outline = { points: o.points.map(at), curves: o.curves.map((c) => (c ? { c1: at(c.c1), c2: at(c.c2) } : null)) };
  const within = (p: Point) => p.x >= STONE_FRAME.x[0] && p.x <= STONE_FRAME.x[1] && p.y >= STONE_FRAME.y[0] && p.y <= STONE_FRAME.y[1];
  if (!hung.points.every(within) || !hung.curves.every((c) => !c || (within(c.c1) && within(c.c2)))) return { problem: "frame" };
  const poly = sampledOutline(hung);
  const w = Math.max(...poly.map((p) => p.x)) - Math.min(...poly.map((p) => p.x));
  const h = Math.max(...poly.map((p) => p.y)) - Math.min(...poly.map((p) => p.y));
  if (!(h >= STONE_MIN_HEIGHT_MM)) return { problem: "thin" };
  if (!(w > 0) || w > STONE_ASPECT_MAX * h || h > STONE_ASPECT_MAX * w) return { problem: "aspect" };
  return { outline: hung };
}

/** Why a drawn stone was not kept, in words — what the drawing dialog says instead of saving. */
export function stoneProblemWords(problem: StoneProblem): string {
  switch (problem) {
    case "points":
      return `לקו המתאר צריכות להיות ${num(3)} עד ${num(CUT_MAX_POINTS)} נקודות`;
    case "crossing":
      return "קו המתאר חוצה את עצמו או שאין לו שטח. יש לתקן אותו לפני השמירה";
    case "thin":
      return `האבן נמוכה מדי: גובהה לפחות ${num(STONE_MIN_HEIGHT_MM)} מ״מ`;
    case "aspect":
      return `האבן צרה או רחבה מדי: רוחבה וגובהה עד פי ${num(STONE_ASPECT_MAX)} זה מזה`;
    case "frame":
      return `האבן גדולה מדי: עד ${num(STONE_SIZE_MM[1])} מ״מ מנקודת התלייה לכל צד`;
  }
}

/** The row's drawn stones as they may be stored: at most 24 (of the first 96 sent), each with an id (1–64 characters, the
 *  first of a repeated id kept), a name (trimmed, at most 40 characters; blank reads "משלכם"), a clean outline hung from its
 *  point 0, not a sliver (`stoneOutline`, in mm), a thickness of 2–60 whole mm; facets and hang one of theirs (else B4's defaults ליטוש ·
 *  למעלה); curves only beside an outline of their length. A stone missing any of the first four is
 *  dropped. Undefined when none is left. */
export function cleanCustomStones(raw: unknown): CustomStone[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: CustomStone[] = [];
  // At most four times as many looked at as kept: each costs an outline test, and a hostile list is long.
  for (const s of raw.slice(0, CUSTOM_STONES_MAX * 4)) {
    if (out.length >= CUSTOM_STONES_MAX) break;
    if (!isRecord(s) || typeof s.id !== "string" || !s.id || s.id.length > 64 || typeof s.name !== "string") continue;
    const id = s.id;
    if (out.some((o) => o.id === id)) continue;
    const kept = stoneOutline(s.outline, s.edgeCurves);
    const outline = "outline" in kept ? kept.outline : null;
    const thicknessMm = whole(s.thicknessMm, STONE_THICK_MM);
    if (!outline || thicknessMm === undefined) continue;
    const stone: CustomStone = {
      id,
      name: s.name.trim().slice(0, 40) || STONE_LABEL.custom,
      outline: outline.points,
      thicknessMm,
      facet: FACETS.find((f) => f === s.facet) ?? "polished",
      hang: s.hang === "both" ? "both" : "top",
    };
    if (Array.isArray(s.edgeCurves) && s.edgeCurves.length === outline.points.length) stone.edgeCurves = outline.curves;
    out.push(stone);
  }
  return out.length ? out : undefined;
}

/** A number (or "×6") in a LEFT-TO-RIGHT isolate (LRI … PDI): in the Hebrew line it stays one unit, "×6"
 *  never turned into "6×". */
const num = (v: string | number) => `\u2066${v}\u2069`;

/** The drawn stone a stone names, if the row holds it. */
const drawnOf = (s: Stone, custom: readonly CustomStone[]) => (s.shape === "custom" ? custom.find((c) => c.id === s.customId) : undefined);

/** A stone in words: a shape's word and its size ("מתומן 14"); a DRAWN stone by its name alone (B4's chip
 *  "עלה 30" — the designer's name says what it is, and its size was drawn, not typed). A drawn stone the
 *  row no longer holds is named as it is built: an octagon of its size. */
function stoneWords(s: Stone, custom: readonly CustomStone[]): string {
  const drawn = drawnOf(s, custom);
  if (drawn) return drawn.name;
  return `${STONE_LABEL[s.shape === "custom" ? "octagon" : s.shape]} ${num(s.sizeMm)}`;
}

/** "מתומן 14 מ״מ ×6 ← עלה 30 ← אגס 38 בסוף" — a strand in words (board B4's line): each run entry its
 *  stone in words (`stoneWords`; the unit once, after the first when it is sized), "×N" when it repeats;
 *  then the end stone, "בסוף". Every number in an isolate (`num`). The entries are joined by "←", which in
 *  a right-to-left line points ONWARD, from the first stone to the next (ruling T6-a, as `thickWords`'
 *  "14 ← 8"): B4 drew "→", which in the Hebrew line pointed back at the first. */
export function strandWords(s: Strand, custom: readonly CustomStone[]): string {
  const runs = s.run.map((r, i) => `${stoneWords(r.stone, custom)}${i === 0 && !drawnOf(r.stone, custom) ? " מ״מ" : ""}${r.count > 1 ? ` ${num(`×${r.count}`)}` : ""}`);
  if (s.end) runs.push(`${stoneWords(s.end, custom)} בסוף`);
  return runs.join(" ← ");
}
