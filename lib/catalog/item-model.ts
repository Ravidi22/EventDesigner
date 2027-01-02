// A DESIGN MADE OF PARTS (`MapAppearance.model`, 2026-12-31): the item's whole 3D body as a short list
// of simple solids — turned bodies, boxes, balls, rings, rods, plates, cushions, padded shells — written by an AI app through
// design_product (lib/mcp/tools-models.ts), so a lamp described from its photograph stands in the
// room as that lamp and not as its category's general one. Text, never a file: no upload, no loader,
// and every part is one of the room's own primitives (lib/scene/model-body.ts).
//
// The numbers are CENTIMETRES in the item's own frame: x to the right, y toward the front, z up from
// what it stands on (or its underside, when it hangs), the middle at 0,0. `sizeCm` is the item's size
// when it was designed: a row resized later scales its design with it.
//
// Whatever is stored is read only through `cleanModel` — on save (product-write.ts) and on read.
// Pure. Run: npm run check:item-model
import { MATERIALS, type Material } from "./material";
import { CRAFT_MM, CHASED_STYLES, QUILT_STYLES, SHINES, type ChasedStyle, type CraftPattern, type QuiltStyle, type Shine } from "./finish";
import { pipingOf, softGrid, softTriangles } from "./soft-shapes";
import type { MapAppearance } from "./types";

export type P2 = [number, number];
export type P3 = [number, number, number];

/** Copies of a part: `count` in a row, each `step` further — or `around` the item's middle, or the upright
 *  line at `about`, evenly. */
export type ModelRepeat = { count: number; step: P3 } | { count: number; around: true; about?: P2 };

interface ModelPartBase {
  /** What the designer calls it ("אהיל"): solids of one name are one part in the item editor (model-groups.ts). */
  name?: string;
  /** #rrggbb. Absent = the shade the item is shown in. */
  colour?: string;
  material?: Material;
  shine?: Shine;
  /** Stitched through its padding: seams `size` cm apart; `border`: a padded shape's front alone,
   *  that many cm of its edge left plain. */
  quilt?: { size: number; style?: QuiltStyle; border?: number };
  /** A worn, mottled velvet. */
  brushed?: true;
  /** Its surface worked in relief or rough by nature (finish.ts ChasedStyle); `size`: one repeat of it, cm. */
  relief?: { style: ChasedStyle; size?: number };
  /** Woven open and seen through: a cane back, a cane seat. */
  woven?: "cane";
  /** Lit from inside: a lamp's shade, a bulb. */
  glows?: true;
  /** Where in a glowing part its flame or bulb is: brightest at height `z` (cm, the item's), in `colour`, fading
   *  to the part's own over `reach`. */
  flame?: { z: number; reach: number; colour?: string };
  /** Where its middle stands, z its bottom (a ball's and a ring's: its centre). Absent = 0,0,0. */
  at?: P3;
  /** Turned on the plan, degrees. */
  turn?: number;
  /** At most two, the first inside the second. */
  repeat?: ModelRepeat[];
  /** Sewn to another part by the item editor (model-extras.ts): which, at which edge, how wide or long (cm).
   *  What the item measures never counts it. */
  on?: { part: string; edge: "top" | "bottom"; size: number };
}
export type ModelPart = ModelPartBase &
  (
    | { shape: "turned"; profile: P2[]; flutes?: { count: number; depth: number }; sides?: number }
    | { shape: "box"; size: P3; rounded?: number }
    | { shape: "ball"; radius: number }
    | { shape: "ring"; radius: number; thickness: number }
    | { shape: "rod"; points: P3[]; thickness: number; endThickness?: number; closed?: true; straight?: true }
    | { shape: "plate"; outline: P2[]; thickness: number; upright?: true }
    | { shape: "cushion"; outline: P2[]; thickness: number; rounded?: number; crown?: number; upright?: true; piping?: number }
    | { shape: "shell"; rows: P3[][]; thickness: number; crown?: number; piping?: number }
    /** Strands hanging `length` down from a line round a circle (or `sides` flat ones, as a turned body's) or an outline. */
    | { shape: "fringe"; length: number; radius?: number; sides?: number; outline?: P2[] }
    /** A cloth hanging in folds from the line `from`→`to`, `height` down to `at`'s z. Held back: `tie.width` cm wide,
     *  its middle `along` cm from `from`, at height `z`; then falling open to `foot`, from and to along the line. */
    | { shape: "curtain"; from: P2; to: P2; height: number; tie?: { z: number; along: number; width: number }; foot?: P2; sheer?: true }
  );
export interface ItemModel {
  sizeCm: { width: number; depth: number; height: number };
  /** #rrggbb: the product's first shade when it was designed. The parts in this colour ARE the shade, and
   *  take the one the item is shown in (model-groups.ts modelFinish). */
  shade?: string;
  parts: ModelPart[];
}

export const MODEL_PARTS_MAX = 150;
/** What one item may cost the room, its copies counted: solids, and triangles as `trianglesOf` counts. */
export const MODEL_SOLIDS_MAX = 800;
export const MODEL_TRIANGLES_MAX = 30_000;
/** Cut stones - a chandelier's prisms and beads - are one shape drawn many times (lib/scene/gems.ts), so they are counted
 *  by themselves. */
export const MODEL_STONES_MAX = 2400;
/** A chair stands in the room by the hundred. */
export const CHAIR_TRIANGLES_MAX = 12_000;
export const modelTrianglesMax = (category: string): number => (category === "chairs" ? CHAIR_TRIANGLES_MAX : MODEL_TRIANGLES_MAX);
export const MODEL_POINTS_MAX = 60;
export const SHELL_ROWS_MAX = 12;
export const SHELL_ACROSS_MAX = 13;
export const MODEL_NAME_MAX = 40;
const REACH_CM = 3000;

/** The categories whose 3D is one body standing (or hanging) by itself — and the chairs, whose design
 *  every seat round a table is built in too (lib/scene/chairs.ts chairLookOfRow). Not a table, a cloth
 *  or a stage: the room builds those from the drawing. Not flowers: they are drawn from their stems. */
export const MODEL_CATEGORIES: ReadonlySet<string> = new Set(["chairs", "lamps", "candlesticks", "vases", "chandeliers", "columns", "fountains", "arches", "gates", "sofas", "bars", "chuppahs", "backdrops", "trees", "centerpieces", "game-tables", "other"]);

const HEX = /^#[0-9a-f]{6}$/i;
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 1000) / 1000 : null);
/** A field that may be left out: undefined when it is, null when it is wrong. */
const maybe = (v: unknown, lo: number, hi: number): number | null | undefined => (v === undefined ? undefined : num(v, lo, hi));
const tuple = (v: unknown, n: number, lo = -REACH_CM): number[] | null => {
  if (!Array.isArray(v) || v.length !== n) return null;
  const out = v.map((x) => num(x, lo, REACH_CM));
  return out.every((x) => x !== null) ? (out as number[]) : null;
};
const tuples = (v: unknown, n: number, min: number): number[][] | null => {
  if (!Array.isArray(v) || v.length < min || v.length > MODEL_POINTS_MAX) return null;
  const out = v.map((x) => tuple(x, n));
  return out.every((x) => x !== null) ? (out as number[][]) : null;
};

function cleanRepeat(v: unknown): ModelRepeat[] | null {
  if (!Array.isArray(v) || v.length > 2) return null;
  const out: ModelRepeat[] = [];
  for (const raw of v) {
    const r = obj(raw);
    const count = num(r?.count, 1, 200);
    if (!r || count === null) return null;
    const step = r.around === true ? null : tuple(r.step, 3);
    if (r.around !== true && !step) return null;
    const about = step || r.about === undefined ? undefined : tuple(r.about, 2);
    if (about === null) return null;
    out.push(step ? { count: Math.round(count), step: step as P3 } : { count: Math.round(count), around: true, ...(about && (about[0] || about[1]) ? { about: about as P2 } : {}) });
  }
  return out;
}

/** One part as it may be stored, or null when something it needs is missing or out of range. */
export function cleanPart(raw: unknown): ModelPart | null {
  const p = obj(raw);
  if (!p) return null;
  const base: ModelPartBase = {};
  // A name is a key too (model-groups.ts): one line, and no dot, which a part's key reads as a slot's.
  const name = typeof p.name === "string" ? p.name.replace(/[.\p{C}\s]+/gu, " ").trim().slice(0, MODEL_NAME_MAX).trim() : "";
  if (name) base.name = name;
  if (typeof p.colour === "string") {
    if (!HEX.test(p.colour)) return null;
    base.colour = p.colour.toLowerCase();
  }
  if (p.material !== undefined) {
    const m = MATERIALS.find((x) => x === p.material);
    if (!m) return null;
    base.material = m;
  }
  if (p.shine !== undefined) {
    const shine = SHINES.find((x) => x === p.shine);
    if (!shine) return null;
    base.shine = shine;
  }
  if (p.quilt !== undefined) {
    const q = obj(p.quilt);
    const size = num(q?.size, CRAFT_MM.quilted.min / 10, CRAFT_MM.quilted.max / 10);
    const style = QUILT_STYLES.find((x) => x === q?.style);
    const border = maybe(q?.border, 0, 50);
    if (size === null || border === null || (q?.style !== undefined && !style)) return null;
    base.quilt = { size, ...(style ? { style } : {}), ...(border ? { border } : {}) };
  }
  if (p.relief !== undefined) {
    const r = obj(p.relief);
    const style = CHASED_STYLES.find((x) => x === r?.style);
    const size = maybe(r?.size, CRAFT_MM.chased.min / 10, CRAFT_MM.chased.max / 10);
    if (!style || size === null) return null;
    base.relief = { style, ...(size ? { size } : {}) };
  }
  if (p.woven !== undefined) {
    if (p.woven !== "cane") return null;
    base.woven = "cane";
  }
  if (p.brushed === true) base.brushed = true;
  if (p.glows === true) base.glows = true;
  if (p.flame !== undefined) {
    const f = obj(p.flame);
    const [z, reach] = [num(f?.z, -REACH_CM, REACH_CM), num(f?.reach, 0.5, REACH_CM)];
    if (z === null || reach === null || (f?.colour !== undefined && (typeof f.colour !== "string" || !HEX.test(f.colour)))) return null;
    if (base.glows) base.flame = { z, reach, ...(typeof f?.colour === "string" ? { colour: f.colour.toLowerCase() } : {}) };
  }
  if (p.at !== undefined) {
    const at = tuple(p.at, 3);
    if (!at) return null;
    base.at = at as P3;
  }
  if (p.turn !== undefined) {
    const turn = num(p.turn, -360, 360);
    if (turn === null) return null;
    if (turn) base.turn = turn;
  }
  if (p.repeat !== undefined) {
    const repeat = cleanRepeat(p.repeat);
    if (!repeat) return null;
    if (repeat.length) base.repeat = repeat;
  }
  const on = obj(p.on);
  const sewn = on && typeof on.part === "string" ? { part: on.part.slice(0, MODEL_NAME_MAX), edge: on.edge === "top" ? ("top" as const) : ("bottom" as const), size: num(on.size, 0.1, 200) } : null;
  if (sewn && sewn.size !== null) base.on = { ...sewn, size: sewn.size };
  switch (p.shape) {
    case "turned": {
      const profile = tuples(p.profile, 2, 2);
      if (!profile || profile.some(([r]) => r < 0) || !profile.some(([r]) => r > 0)) return null;
      const sides = p.sides === undefined ? undefined : num(p.sides, 3, 12);
      const f = p.flutes === undefined ? undefined : obj(p.flutes);
      const count = num(f?.count, 3, 80);
      const depth = num(f?.depth, 0.02, 20);
      if (sides === null || f === null || (f && (count === null || depth === null))) return null;
      return { ...base, shape: "turned", profile: profile as P2[], ...(f ? { flutes: { count: Math.round(count!), depth: depth! } } : {}), ...(sides && !f ? { sides: Math.round(sides) } : {}) };
    }
    case "box": {
      const size = tuple(p.size, 3, 0.02);
      const rounded = p.rounded === undefined ? undefined : num(p.rounded, 0, 50);
      if (!size || rounded === null) return null;
      return { ...base, shape: "box", size: size as P3, ...(rounded ? { rounded } : {}) };
    }
    case "ball": {
      const radius = num(p.radius, 0.02, REACH_CM);
      return radius === null ? null : { ...base, shape: "ball", radius };
    }
    case "ring": {
      const radius = num(p.radius, 0.05, REACH_CM);
      const thickness = num(p.thickness, 0.02, 200);
      return radius === null || thickness === null ? null : { ...base, shape: "ring", radius, thickness };
    }
    case "rod": {
      const points = tuples(p.points, 3, 2);
      const thickness = num(p.thickness, 0.02, 200);
      const end = p.endThickness === undefined ? undefined : num(p.endThickness, 0.02, 200);
      if (!points || thickness === null || end === null) return null;
      const closed = p.closed === true && points.length >= 3;
      return { ...base, shape: "rod", points: points as P3[], thickness, ...(end !== undefined && !closed ? { endThickness: end } : {}), ...(closed ? { closed: true } : {}), ...(p.straight === true ? { straight: true } : {}) };
    }
    case "plate": {
      const outline = tuples(p.outline, 2, 3);
      const thickness = num(p.thickness, 0.02, REACH_CM);
      return !outline || thickness === null ? null : { ...base, shape: "plate", outline: outline as P2[], thickness, ...(p.upright === true ? { upright: true } : {}) };
    }
    case "cushion": {
      const outline = tuples(p.outline, 2, 3);
      const thickness = num(p.thickness, 0.3, 200);
      const [rounded, crown, piping] = [maybe(p.rounded, 0, 100), maybe(p.crown, -20, 50), maybe(p.piping, 0.1, 10)];
      if (!outline || thickness === null || rounded === null || crown === null || piping === null) return null;
      return { ...base, shape: "cushion", outline: outline as P2[], thickness, ...(rounded !== undefined ? { rounded } : {}), ...(crown ? { crown } : {}), ...(p.upright === true ? { upright: true } : {}), ...(piping ? { piping } : {}) };
    }
    case "shell": {
      const given = Array.isArray(p.rows) && p.rows.length >= 2 && p.rows.length <= SHELL_ROWS_MAX ? p.rows : [];
      const rows = given.map((r) => tuples(r, 3, 3));
      const thickness = num(p.thickness, 0.3, 100);
      const [crown, piping] = [maybe(p.crown, 0, 30), maybe(p.piping, 0.1, 10)];
      if (!rows.length || rows.some((r) => !r || r.length > SHELL_ACROSS_MAX || r.length !== rows[0]?.length) || thickness === null || crown === null || piping === null) return null;
      return { ...base, shape: "shell", rows: rows as P3[][], thickness, ...(crown ? { crown } : {}), ...(piping ? { piping } : {}) };
    }
    case "fringe": {
      const length = num(p.length, 0.5, 200);
      const radius = maybe(p.radius, 0.5, REACH_CM);
      const sides = maybe(p.sides, 3, 12);
      const outline = p.outline === undefined ? undefined : tuples(p.outline, 2, 3);
      if (length === null || radius === null || sides === null || outline === null || !radius === !outline) return null;
      return { ...base, shape: "fringe", length, ...(radius ? { radius, ...(sides ? { sides: Math.round(sides) } : {}) } : { outline: outline as P2[] }) };
    }
    case "curtain": {
      const [from, to] = [tuple(p.from, 2), tuple(p.to, 2)];
      const height = num(p.height, 5, REACH_CM);
      const foot = p.foot === undefined ? undefined : tuple(p.foot, 2);
      const t = p.tie === undefined ? undefined : obj(p.tie);
      const tie = t ? { z: num(t.z, 0, REACH_CM), along: num(t.along, -REACH_CM, REACH_CM), width: num(t.width, 1, 200) } : undefined;
      if (!from || !to || height === null || foot === null || t === null || Math.hypot(to[0] - from[0], to[1] - from[1]) < 5) return null;
      if (foot && foot[1] - foot[0] < 1) return null;
      if (tie && (tie.z === null || tie.along === null || tie.width === null || tie.z >= height)) return null;
      return { ...base, shape: "curtain", from: from as P2, to: to as P2, height, ...(tie ? { tie: tie as { z: number; along: number; width: number } } : {}), ...(foot ? { foot: foot as P2 } : {}), ...(p.sheer === true ? { sheer: true as const } : {}) };
    }
    default:
      return null;
  }
}

/** A hanging cloth cut at its heights, top first: how high, and from where to where it reaches along its line, cm. */
export function curtainLevels(p: Extract<ModelPart, { shape: "curtain" }>): { z: number; from: number; to: number }[] {
  const wide = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1]);
  const foot = p.foot ?? [0, wide];
  if (!p.tie) return [0, 0.05, 0.16, 0.4, 0.7, 1].map((t) => ({ z: p.height * (1 - t), from: foot[0] * t, to: wide + (foot[1] - wide) * t }));
  const { z, along, width } = p.tie;
  const held = [along - width / 2, along + width / 2];
  const at = (h: number, q: number, a: readonly number[]) => ({ z: h, from: held[0] + (a[0] - held[0]) * q, to: held[1] + (a[1] - held[1]) * q });
  return [
    ...[1, 0.94, 0.84, 0.7, 0.55, 0.4, 0.26, 0.14, 0.06, 0.02].map((q) => at(z + (p.height - z) * q, q ** 1.3, [0, wide])),
    ...[0, 0.06, 0.18, 0.4, 0.7, 1].map((q) => at(z * (1 - q), q ** 0.7, foot)),
  ];
}
/** Folds of a hanging cloth, cm, and points round one (lib/scene/hanging.ts). */
export const CURTAIN_FOLD = 14;

/** The line a fringe hangs from, closed: its first point is its last. */
export function fringeLine(p: Extract<ModelPart, { shape: "fringe" }>): P2[] {
  const line = p.outline ?? (() => {
    const r = p.radius!;
    const count = p.sides ?? Math.max(24, roundSteps(r));
    // A sided body's radius is to the middle of a side.
    const corner = p.sides ? r / Math.cos(Math.PI / p.sides) : r;
    return Array.from({ length: count }, (_, i) => ((90 - 180 / count - (360 / count) * i) * Math.PI) / 180).map((a): P2 => [corner * Math.cos(a), corner * Math.sin(a)]);
  })();
  return [...line, line[0]];
}
/** A fold of a fringe, cm: its strands stand in soft waves. */
export const FRINGE_FOLD = 4.4;

/** One repeat of a relief that names none, cm: a leaf is the size of a hand, a stone's holes are small. */
const RELIEF_CM: Record<ChasedStyle, number> = { scrolls: CRAFT_MM.chased.usual / 10, hammered: 12, rough: 20, pitted: 24, cast: 60, acanthus: 30, masks: 70 };
/** What a part's surface is worked in, when it says: its weave, its relief, its quilting, its worn pile. */
export const workedIn = (p: ModelPart): CraftPattern | { kind: "cane" } | undefined =>
  p.woven ? { kind: p.woven } : p.relief ? { kind: "chased", style: p.relief.style, sizeMm: (p.relief.size ?? RELIEF_CM[p.relief.style]) * 10 } : p.quilt ? { kind: "quilted", style: p.quilt.style ?? "diamonds", sizeMm: p.quilt.size * 10, ...(p.brushed ? { brushed: true } : {}) } : p.brushed ? { kind: "brushed", sizeMm: CRAFT_MM.brushed.usual } : undefined;

// ── what it costs ──
/** Steps round a turned body, a ball, a rod's section: enough for its size to read as round. */
export const roundSteps = (radiusCm: number): number => (radiusCm < 1 ? 10 : radiusCm < 3 ? 16 : radiusCm < 10 ? 32 : 48);
export const rodSteps = (thicknessCm: number): number => (thicknessCm < 0.4 ? 4 : thicknessCm < 1.5 ? 8 : 12);
export const ringSteps = (radiusCm: number): number => (radiusCm < 3 ? 24 : radiusCm < 10 ? 40 : 64);
/** Rows along a rod: a curve through its points is sampled three times a point (scene-geometry.ts tubeGeometry). */
export const rodRows = (p: Extract<ModelPart, { shape: "rod" }>): number => (p.straight || p.points.length < 3 ? p.points.length : p.points.length * 3);
const RING_SECTION = 12;
/** Steps of one fold (scene-geometry.ts pleated), at most. */
const FRINGE_FOLD_STEPS = 5;
/** Steps round a fluted body (scene-geometry.ts reliefLathe): ten a flute, at most 320. */
const fluteSteps = (count: number): number => Math.min(320, Math.max(24, count * 10));

/** One carved face and its garland (components/scene/craft-mask.ts MASK_COLS × MASK_ROWS), at most. */
const CARVED_TRIANGLES = 2 * 186 * 155;
/** What carved faces may cost beside the rest of the item: one body of two heads, which no few-pointed part could stand in for. */
const CARVED_MAX = 2 * CARVED_TRIANGLES;

const STONE_CM = 4;
/** A small piece of cut crystal: a thin upright box is a prism hanging in a chandelier, a small ball a bead. */
export const stoneOf = (p: ModelPart): "prism" | "bead" | "drop" | undefined => {
  if (p.material !== "crystal" || p.glows || p.relief) return undefined;
  if (p.shape === "ball") return p.radius * 2 <= STONE_CM ? "bead" : undefined;
  if (p.shape === "box") return Math.max(p.size[0], p.size[1]) <= STONE_CM && p.size[2] >= 2 * Math.max(p.size[0], p.size[1]) ? "prism" : undefined;
  if (p.shape !== "turned") return undefined;
  // A pear drop: a small turned stone that comes to a point at both its ends.
  const wide = 2 * Math.max(...p.profile.map(([r]) => r)), zs = p.profile.map(([, z]) => z);
  return wide <= STONE_CM && Math.max(...zs) - Math.min(...zs) >= 1.5 * wide && p.profile[0][0] === 0 && p.profile[p.profile.length - 1][0] === 0 ? "drop" : undefined;
};

export const copiesOf = (p: ModelPart): number => (p.repeat ?? []).reduce((n, r) => n * r.count, 1);

const carved = (p: ModelPart): boolean => p.shape === "turned" && p.relief?.style === "masks";
/** An item's triangles against its cap: carved faces have an allowance of their own. */
const weightOf = (parts: readonly ModelPart[]): number => total(parts.filter((p) => !carved(p)), trianglesOf) + Math.max(0, total(parts.filter(carved), trianglesOf) - CARVED_MAX);
export function trianglesOf(p: ModelPart): number {
  if (stoneOf(p)) return 0;
  const one = (() => {
    switch (p.shape) {
      case "turned":
        if (p.relief?.style === "masks") return CARVED_TRIANGLES * Math.max(1, Math.round((2 * Math.PI * Math.max(...p.profile.map(([r]) => r))) / (p.relief.size ?? RELIEF_CM.masks)));
        return 2 * (p.profile.length - 1) * (p.flutes ? fluteSteps(p.flutes.count) : (p.sides ?? roundSteps(Math.max(...p.profile.map(([r]) => r)))));
      case "box":
        return p.rounded ? 108 : 12;
      case "ball":
        return roundSteps(p.radius) ** 2;
      case "ring":
        return 2 * RING_SECTION * ringSteps(p.radius);
      case "rod":
        return 2 * rodSteps(Math.max(p.thickness, p.endThickness ?? 0)) * (rodRows(p) + 1);
      case "plate":
        return 4 * p.outline.length;
      case "cushion":
      case "shell":
        return softTriangles(p);
      case "fringe": {
        const line = fringeLine(p);
        const run = line.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]), 0);
        return Math.round((run / FRINGE_FOLD) * FRINGE_FOLD_STEPS * 4);
      }
      case "curtain": {
        const wide = Math.max(Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1]), p.foot ? p.foot[1] - p.foot[0] : 0);
        return 2 * 10 * Math.max(2, Math.round(wide / CURTAIN_FOLD)) * (p.tie ? 15 : 5);
      }
    }
  })();
  return one * copiesOf(p);
}

const stones = (parts: readonly ModelPart[]): number => total(parts.filter(stoneOf), copiesOf);
const solidsOf = (parts: readonly ModelPart[]): number => total(parts.filter((p) => !stoneOf(p)), copiesOf);
const total = (parts: readonly ModelPart[], of: (p: ModelPart) => number): number => parts.reduce((n, p) => n + of(p), 0);

/** A stored model, or undefined when it is not one: a part that does not read is left out, and a model
 *  too heavy for a room is none at all. */
export function cleanModel(raw: unknown): ItemModel | undefined {
  const m = obj(raw);
  const s = obj(m?.sizeCm);
  if (!m || !s || !Array.isArray(m.parts) || m.parts.length > MODEL_PARTS_MAX) return undefined;
  const [width, depth, height] = [s.width, s.depth, s.height].map((v) => num(v, 0.1, REACH_CM));
  if (!width || !depth || !height) return undefined;
  const parts = m.parts.map(cleanPart).filter((p): p is ModelPart => !!p);
  if (!parts.length || solidsOf(parts) > MODEL_SOLIDS_MAX || stones(parts) > MODEL_STONES_MAX || weightOf(parts) > MODEL_TRIANGLES_MAX) return undefined;
  return { sizeCm: { width, depth, height }, ...(typeof m.shade === "string" && HEX.test(m.shade) ? { shade: m.shade.toLowerCase() } : {}), parts };
}

/** Cleaned once a stored model, not once a placement. */
const cleaned = new WeakMap<object, ItemModel | null>();
export function storedModel(appearance: MapAppearance | undefined): ItemModel | null {
  const raw = appearance?.model;
  if (!raw || typeof raw !== "object") return null;
  let m = cleaned.get(raw);
  if (m === undefined) cleaned.set(raw, (m = cleanModel(raw) ?? null));
  return m;
}

// ── its copies, and what it measures ──
/** Where each copy stands: moved by `move`, after the part was turned `turn` about the item's middle. */
export interface Copy {
  turn: number;
  move: P3;
}
const spun = ([x, y, z]: P3, deg: number): P3 => {
  const a = (deg * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
};
export function copyPlaces(p: ModelPart): Copy[] {
  let out: Copy[] = [{ turn: 0, move: [0, 0, 0] }];
  for (const r of p.repeat ?? [])
    out = Array.from({ length: r.count }, (_, i) => i).flatMap((i) =>
      out.map((c) => {
        if ("step" in r) return { turn: c.turn, move: [c.move[0] + r.step[0] * i, c.move[1] + r.step[1] * i, c.move[2] + r.step[2] * i] as P3 };
        const deg = (360 / r.count) * i;
        const [ax, ay] = r.about ?? [0, 0];
        const [mx, my, mz] = spun([c.move[0] - ax, c.move[1] - ay, c.move[2]], deg);
        return { turn: c.turn + deg, move: [mx + ax, my + ay, mz] as P3 };
      }),
    );
  return out;
}
/** A point of the item's frame, as copy `c` has it. */
export const placed = (at: P3, c: Copy): P3 => {
  const [x, y, z] = spun(at, c.turn);
  return [x + c.move[0], y + c.move[1], z + c.move[2]];
};

/** The part's outermost points about its own `at`, before its turn — and how far a surface stands off them. */
function hull(p: ModelPart): { points: P3[]; offXY: number; offZ: number } {
  switch (p.shape) {
    case "turned": {
      const zs = p.profile.map(([, z]) => z);
      const r = Math.max(...p.profile.map(([x]) => x));
      const [lo, hi] = [Math.min(...zs), Math.max(...zs)];
      if (!p.sides) return { points: [[0, 0, lo], [0, 0, hi]], offXY: r, offZ: 0 };
      const corner = r / Math.cos(Math.PI / p.sides);
      const points = Array.from({ length: p.sides }, (_, i) => (90 - 180 / p.sides! - (360 / p.sides!) * i) * (Math.PI / 180)).flatMap((a) => [lo, hi].map((z): P3 => [corner * Math.cos(a), corner * Math.sin(a), z]));
      return { points, offXY: 0, offZ: 0 };
    }
    case "box": {
      const [w, d, h] = p.size;
      return { points: [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [0, h].map((z): P3 => [(x * w) / 2, (y * d) / 2, z]))), offXY: 0, offZ: 0 };
    }
    case "ball":
      return { points: [[0, 0, 0]], offXY: p.radius, offZ: p.radius };
    case "ring":
      return { points: [[0, 0, 0]], offXY: p.radius + p.thickness / 2, offZ: p.thickness / 2 };
    case "rod": {
      const off = Math.max(p.thickness, p.endThickness ?? 0) / 2;
      // A rod that only rises ends flat: its thickness is beside it, never above it.
      const upright = p.points.every(([x, y]) => x === p.points[0][0] && y === p.points[0][1]);
      return { points: p.points, offXY: off, offZ: upright ? 0 : off };
    }
    case "plate":
      return p.upright
        ? { points: p.outline.flatMap(([x, z]) => [-1, 1].map((s): P3 => [x, (s * p.thickness) / 2, z])), offXY: 0, offZ: 0 }
        : { points: p.outline.flatMap(([x, y]) => [0, p.thickness].map((z): P3 => [x, y, z])), offXY: 0, offZ: 0 };
    case "cushion":
    case "shell":
      return { points: softHull(p), offXY: 0, offZ: 0 };
    case "curtain": {
      const wide = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1]), [ux, uy] = [(p.to[0] - p.from[0]) / wide, (p.to[1] - p.from[1]) / wide];
      return { points: curtainLevels(p).flatMap(({ z, from, to }) => [from, to].map((s): P3 => [p.from[0] + ux * s, p.from[1] + uy * s, z])), offXY: 0, offZ: 0 };
    }
    case "fringe":
      return { points: fringeLine(p).flatMap(([x, y]): P3[] => [[x, y, 0], [x, y, -p.length]]), offXY: 0, offZ: 0 };
  }
}

/** A padded part's every point: its skin, and its piping standing off the seam. */
function softHull(p: Extract<ModelPart, { shape: "cushion" | "shell" }>): P3[] {
  const out = softGrid(p).rows.flat();
  const off = (p.piping ?? 0) / 2;
  if (off) for (const [x, y, z] of pipingOf(p)) out.push([x - off, y, z], [x + off, y, z], [x, y - off, z], [x, y + off, z], [x, y, z - off], [x, y, z + off]);
  return out;
}

export interface ModelBox {
  min: P3;
  max: P3;
  /** How far the outermost point stands from the item's upright axis. */
  reach: number;
}
/** The box the parts fill, in cm. */
export function modelBox(parts: readonly ModelPart[]): ModelBox {
  const min: P3 = [Infinity, Infinity, Infinity];
  const max: P3 = [-Infinity, -Infinity, -Infinity];
  let reach = 0;
  for (const p of parts) {
    const { points, offXY, offZ } = hull(p);
    const [ax, ay, az] = p.at ?? [0, 0, 0];
    const own = points.map((q) => spun(q, p.turn ?? 0)).map(([x, y, z]): P3 => [x + ax, y + ay, z + az]);
    for (const c of copyPlaces(p))
      for (const q of own) {
        const at = placed(q, c);
        reach = Math.max(reach, Math.hypot(at[0], at[1]) + offXY);
        at.forEach((v, i) => {
          const off = i === 2 ? offZ : offXY;
          min[i] = Math.min(min[i], v - off);
          max[i] = Math.max(max[i], v + off);
        });
      }
  }
  return { min, max, reach };
}

/** How far a design may be from the item's own size, in cm: half a centimetre, or 2 % of a big one. */
const slack = (cm: number): number => Math.max(0.5, cm * 0.02);
const say = (cm: number): string => String(Math.round(cm * 10) / 10);

export interface ModelRead {
  model: ItemModel;
  measuredCm: { width: number; depth: number; height: number };
  solids: number;
  triangles: number;
}
/** What an AI sent, for an item of `sizeCm` — the model to store, or what is wrong with it, in Hebrew,
 *  part by part. The design must BE the size the row says: a lamp of 73 cm measures 73.
 *  `round`: the row is measured by its diameter alone, and what stands in it need not be round — a vase
 *  with two handles is as wide as its diameter and less deep, and three arms reach it without filling its
 *  square. Its wider side, or twice its reach, is the diameter. A row as wide as it is deep may be reached
 *  by its arms in the same way (a candlestick of three). */
export function modelFrom(raw: readonly unknown[], sizeCm: ItemModel["sizeCm"], trianglesMax = MODEL_TRIANGLES_MAX, round = false): ModelRead | { error: string } {
  if (!raw.length) return { error: "אין בעיצוב אף חלק." };
  if (raw.length > MODEL_PARTS_MAX) return { error: `יותר מדי חלקים - עד ${MODEL_PARTS_MAX}. חלק שחוזר נכתב פעם אחת עם repeat.` };
  const parts: ModelPart[] = [];
  for (const [i, r] of raw.entries()) {
    const p = cleanPart(r);
    if (!p) return { error: `חלק ${i + 1} לא תקין: חסר בו שדה, או שמידה בו מחוץ לתחום.` };
    parts.push(p);
  }
  const solids = solidsOf(parts);
  const triangles = weightOf(parts);
  if (solids > MODEL_SOLIDS_MAX) return { error: `העיצוב כבד מדי: ${solids} גופים עם העותקים, מתוך ${MODEL_SOLIDS_MAX}. צמצמו חזרות.` };
  if (stones(parts) > MODEL_STONES_MAX) return { error: `יותר מדי גבישים: ${stones(parts)} עם העותקים, מתוך ${MODEL_STONES_MAX}.` };
  if (triangles > trianglesMax) return { error: `העיצוב כבד מדי: ${triangles} משולשים מתוך ${trianglesMax}. פחות נקודות בקווים ובפרופילים, או פחות עותקים.` };
  // What the designer sewed on hangs past the item, as Eve's own fringe does.
  const bare = parts.filter((p) => !p.on);
  const { min, max, reach } = modelBox(bare.length ? bare : parts);
  const measuredCm = { width: max[0] - min[0], depth: max[1] - min[1], height: max[2] };
  if (min[2] < -slack(sizeCm.height)) return { error: `העיצוב יורד ${say(-min[2])} ס״מ מתחת לרצפה - התחתית היא z = 0.` };
  if (min[2] > slack(sizeCm.height)) return { error: `העיצוב מרחף ${say(min[2])} ס״מ מעל הרצפה - התחתית היא z = 0.` };
  const off = (k: "width" | "depth" | "height"): boolean => Math.abs(measuredCm[k] - sizeCm[k]) > slack(sizeCm[k]);
  const WORD = { width: "הרוחב", depth: "העומק", height: "הגובה" } as const;
  const wider = measuredCm.width >= measuredCm.depth ? "width" : "depth";
  const reaches = (round || sizeCm.width === sizeCm.depth) && Math.abs(2 * reach - sizeCm.width) <= slack(sizeCm.width);
  const wrong = (["width", "depth", "height"] as const).filter((k) => off(k) && (k === "height" || (!reaches && (!round || k === wider))));
  if (wrong.length) return { error: `העיצוב לא במידות המוצר: ${wrong.map((k) => `${round && k !== "height" ? "הקוטר" : WORD[k]} בעיצוב ${say(measuredCm[k])} ס״מ ובקטלוג ${say(sizeCm[k])}`).join(", ")}. תקנו את החלקים, או את מידות המוצר אם הן השגויות.` };
  const middle = [0, 1].some((i) => Math.abs(min[i] + max[i]) / 2 > slack(i ? sizeCm.depth : sizeCm.width));
  if (middle && !reaches) return { error: "העיצוב לא ממורכז - האמצע שלו צריך להיות ב־x = 0, y = 0. פריט שזרועותיו סביב ציר, במספר לא זוגי: הציר הוא האמצע, והרוחב והעומק בקטלוג שווים - פעמיים המרחק מהציר עד קצה הזרוע." };
  return { model: { sizeCm, parts }, measuredCm: { width: +say(measuredCm.width), depth: +say(measuredCm.depth), height: +say(measuredCm.height) }, solids, triangles };
}
