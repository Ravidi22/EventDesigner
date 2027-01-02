// A DESIGN MADE OF PARTS, FROM ABOVE (item-model.ts `MapAppearance.model`): what the plan, the card, the
// printed map and every seat round a table draw of a product an AI designed. Alik, 2027-01-02, of a plain
// drum shade the plan drew as a chandelier of eight arms: "the 2D of it is off". The room builds such a row
// from its solids, so the plan looks down at the very same solids — derived on every draw, never stored, so
// a row saved before this is right too, and a part recoloured in the editor is recoloured here.
//
// Each solid is one or two MARKS, lowest first, each in its part's colour; what a higher solid covers is
// dropped, since a printed sheet and anything overhead are drawn in line and would show it through. A wall
// open at its top (a shade) is its rim, with a pale wash of its colour inside: from straight above its
// cloth is edge-on, and a burgundy shade must still read as burgundy.
//
// Nothing here is a price or a cost: the client's sketch reads it. Pure. Run: npm run check:model-plan
import { copyPlaces, MODEL_CATEGORIES, placed, storedModel, type Copy, type ItemModel, type ModelPart, type P2, type P3 } from "./item-model";
import { finishedPart, modelFinish, modelGroups } from "./model-groups";
import { pipingOf } from "./soft-shapes";
import { symbolOf, type SymbolKind } from "./symbols";
import type { Footprint } from "../studio/footprint";
import type { Product } from "./types";

/** How a mark is laid: `solid` filled, `wash` a pale tint of its colour with no line of its own, `line` a
 *  line alone (a thing too thin to have two edges on a plan). */
export type MarkKind = "solid" | "wash" | "line";
export interface PlanMark {
  kind: MarkKind;
  /** An SVG path in centimetres about the item's middle, x right, y to its front. */
  d: string;
  /** #rrggbb; absent = the shade the item is drawn in. */
  colour?: string;
}
export interface PlanDesign {
  /** What the design measures, cm: the drawing is scaled from it to the item as it is now. */
  widthCm: number;
  depthCm: number;
  marks: PlanMark[];
}

/** The most marks a plan draws of one item, and of one chair: chairs stand on it by the hundred. */
export const PLAN_MARKS_MAX = 60;
export const CHAIR_MARKS_MAX = 16;
/** A solid (or a thickness) under this share of the item is finer than a plan's line. */
const FINE = 0.02;

const n2 = (v: number): string => String(Math.round(v * 100) / 100);
const poly = (pts: readonly P2[], open = false): string => "M" + pts.map(([x, y]) => `${n2(x)} ${n2(y)}`).join("L") + (open ? "" : "Z");
/** A circle about `c`; `back` runs the other way round, to cut a hole. */
const circle = ([x, y]: P2, r: number, back = false): string => {
  const s = back ? 0 : 1;
  return `M${n2(x + r)} ${n2(y)}A${n2(r)} ${n2(r)} 0 1 ${s} ${n2(x - r)} ${n2(y)}A${n2(r)} ${n2(r)} 0 1 ${s} ${n2(x + r)} ${n2(y)}Z`;
};
const ngon = ([x, y]: P2, r: number, sides: number, turn: number): P2[] => {
  // `r` is to the middle of a side, one of which faces the front (item-model.ts hull).
  const corner = r / Math.cos(Math.PI / sides);
  return Array.from({ length: sides }, (_, i) => ((90 - 180 / sides - (360 / sides) * i + turn) * Math.PI) / 180).map((a): P2 => [x + corner * Math.cos(a), y + corner * Math.sin(a)]);
};
const ROUND_PTS = 16;
const ringPts = ([x, y]: P2, r: number): P2[] => Array.from({ length: ROUND_PTS }, (_, i) => (i * 2 * Math.PI) / ROUND_PTS).map((a): P2 => [x + r * Math.cos(a), y + r * Math.sin(a)]);

/** A line given a width: down one side of it and back up the other. */
export function bandOf(line: readonly P2[], thick: number, closed = false): { d: string; pts: P2[] } {
  const n = line.length;
  const side = (s: 1 | -1): P2[] =>
    line.map(([x, y], i) => {
      const a = line[closed ? (i + n - 1) % n : Math.max(0, i - 1)];
      const b = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [x - (s * (b[1] - a[1]) * thick) / 2 / l, y + (s * (b[0] - a[0]) * thick) / 2 / l];
    });
  const [left, right] = [side(1), side(-1)];
  const pts = [...left, ...[...right].reverse()];
  return { d: closed ? poly(left) + poly([...right].reverse()) : poly(pts), pts };
}

const within = ([x, y]: P2, shape: readonly P2[]): boolean => {
  let on = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [a, b] = [shape[i], shape[j]];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) on = !on;
  }
  return on;
};

interface Seen {
  kind: MarkKind;
  d: string;
  /** Its outline, for what covers it, and what it covers when it has no hole. */
  pts: P2[];
  covers: boolean;
  /** Its own height over the solid's `at`, where the solid is not all at one. */
  z?: number;
}

/** One copy of a solid from above, in the item's frame; `fine` = what is thinner than a line, cm. */
function seenOf(p: ModelPart, c: Copy, fine: number): Seen[] {
  const at = p.at ?? [0, 0, 0];
  const turn = ((p.turn ?? 0) * Math.PI) / 180;
  /** A point of the part's own frame, where this copy has it. */
  const put = ([x, y]: readonly number[]): P2 => {
    const q = placed([x * Math.cos(turn) - y * Math.sin(turn) + at[0], x * Math.sin(turn) + y * Math.cos(turn) + at[1], 0], c);
    return [q[0], q[1]];
  };
  const mid = put([0, 0]);
  const shape = (pts: P2[]): Seen[] => [{ kind: "solid", d: poly(pts), pts, covers: true }];
  const disc = (r: number): Seen[] => [{ kind: "solid", d: circle(mid, r), pts: ringPts(mid, r), covers: true }];
  /** A flat thing standing up: its width, and how thick it is. */
  const slab = (xs: number[], thick: number): Seen[] => {
    const [a, b] = [Math.min(...xs), Math.max(...xs)];
    return thick < fine ? [{ kind: "line", d: poly([put([a, 0]), put([b, 0])], true), pts: [put([a, 0]), put([b, 0])], covers: false }] : shape([put([a, -thick / 2]), put([b, -thick / 2]), put([b, thick / 2]), put([a, thick / 2])]);
  };
  const lineOf = (points: readonly P3[], thick: number, closed = false): Seen[] => {
    const line = points.map(put);
    if (thick < fine) return [{ kind: "line", d: poly(line, !closed), pts: line, covers: false }];
    const b = bandOf(line, thick, closed);
    return [{ kind: "solid", d: b.d, pts: b.pts, covers: false }];
  };
  switch (p.shape) {
    case "turned": {
      const spin = (p.turn ?? 0) + c.turn;
      const loop = (r: number, back = false): string => (p.sides ? poly(back ? ngon(mid, r, p.sides, spin).reverse() : ngon(mid, r, p.sides, spin)) : circle(mid, r, back));
      const edge = (r: number): P2[] => (p.sides ? ngon(mid, r, p.sides, spin) : ringPts(mid, r));
      const rs = p.profile.map(([r]) => r);
      const [hole, R] = [Math.min(...rs), Math.max(...rs)];
      const high = Math.max(...p.profile.map(([, z]) => z));
      const top = Math.max(...p.profile.filter(([, z]) => z >= high - 1e-6).map(([r]) => r));
      if (hole > R * 0.05) {
        // A wall: its rim, and what it holds washed in its colour.
        return [
          { kind: "wash", d: loop(hole), pts: edge(hole), covers: false },
          R - hole < fine ? { kind: "line", d: loop(R), pts: edge(R), covers: false } : { kind: "solid", d: loop(R) + loop(hole, true), pts: edge(R), covers: false },
        ];
      }
      const own: Seen = { kind: "solid", d: loop(R), pts: edge(R), covers: true };
      // A cone, a vase narrower at its mouth: the edge of its top, inside its outline.
      return top > R * 0.12 && top < R * 0.92 ? [own, { kind: "line", d: loop(top), pts: edge(top), covers: false }] : [own];
    }
    case "box": {
      const [w, d] = [p.size[0] / 2, p.size[1] / 2];
      if (Math.min(w, d) * 2 < fine) return w > d ? lineOf([[-w, 0, 0], [w, 0, 0]], 0) : lineOf([[0, -d, 0], [0, d, 0]], 0);
      return shape([put([-w, -d]), put([w, -d]), put([w, d]), put([-w, d])]);
    }
    case "ball":
      return disc(p.radius);
    case "ring":
      return p.thickness < fine
        ? [{ kind: "line", d: circle(mid, p.radius), pts: ringPts(mid, p.radius), covers: false }]
        : [{ kind: "solid", d: circle(mid, p.radius + p.thickness / 2) + circle(mid, Math.max(0.01, p.radius - p.thickness / 2), true), pts: ringPts(mid, p.radius + p.thickness / 2), covers: false }];
    case "rod": {
      const thick = Math.max(p.thickness, p.endThickness ?? 0);
      const xs = p.points.map(([x]) => x);
      const ys = p.points.map(([, y]) => y);
      const reach = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      // Upright: its own section.
      if (reach < thick) {
        const q = put([xs[0], ys[0]]);
        return [{ kind: "solid", d: circle(q, thick / 2), pts: ringPts(q, thick / 2), covers: true }];
      }
      return lineOf(p.points, p.thickness, p.closed);
    }
    case "plate":
      return p.upright ? slab(p.outline.map(([x]) => x), p.thickness) : shape(p.outline.map(put));
    case "cushion":
      return p.upright ? slab(p.outline.map(([x]) => x), p.thickness) : shape(pipingOf(p).map(put));
    case "shell": {
      // Its bottom, its middle and its top edge, each where it stands: a back leans and wraps, and what of it
      // is under the seat is not seen.
      const rows = [p.rows[0], p.rows[Math.floor(p.rows.length / 2)], p.rows[p.rows.length - 1]];
      return rows.map((row, k) => {
        const b = bandOf(row.map(put), p.thickness);
        return { kind: "solid", d: b.d, pts: b.pts, covers: false, z: Math.max(...row.map((q) => q[2])) + (k - 2) * 0.01 };
      });
    }
    case "curtain": {
      const [a, b] = [put([p.from[0], p.from[1], 0]), put([p.to[0], p.to[1], 0])];
      const band = bandOf([a, b], CURTAIN_BAND);
      return [{ kind: "solid", d: band.d, pts: band.pts, covers: false }];
    }
    case "fringe":
      // It hangs straight down from the edge it is sewn to, so from above it is that edge.
      return [];
  }
}

/** How deep a hanging cloth's folds stand, from above, cm. */
const CURTAIN_BAND = 7;

const spread = (pts: readonly P2[]): number => {
  const [xs, ys] = [pts.map(([x]) => x), pts.map(([, y]) => y)];
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
};

/** The height of a solid's top, for what lies over what (`low` its bottom: a wall's wash lies under all it holds). */
function heightOf(p: ModelPart, c: Copy): { low: number; high: number } {
  const z = (p.at?.[2] ?? 0) + c.move[2];
  const of = (zs: readonly number[]) => ({ low: z + Math.min(...zs), high: z + Math.max(...zs) });
  switch (p.shape) {
    case "turned":
      return of(p.profile.map(([, h]) => h));
    case "box":
      return of([0, p.size[2]]);
    case "ball":
      return of([-p.radius, p.radius]);
    case "ring":
      return of([-p.thickness / 2, p.thickness / 2]);
    case "rod":
      return of(p.points.map((q) => q[2]));
    case "plate":
    case "cushion":
      return of(p.upright ? p.outline.map(([, h]) => h) : [0, p.thickness]);
    case "shell":
      return of(p.rows.flat().map((q) => q[2]));
    case "curtain":
      return of([0, p.height]);
    case "fringe":
      return of([-p.length, 0]);
  }
}

/** The design from above: `parts` as they are finished, at the size it was designed. */
export function marksOf(model: ItemModel, parts: readonly ModelPart[], max = PLAN_MARKS_MAX): PlanMark[] {
  const fine = Math.max(model.sizeCm.width, model.sizeCm.depth) * FINE;
  const all = parts.flatMap((p, i) =>
    copyPlaces(p).flatMap((c) => {
      const { low, high } = heightOf(p, c);
      return seenOf(p, c, fine).map((s) => ({ ...s, i, colour: p.colour, tall: high - low, z: s.kind === "wash" ? low : s.z !== undefined ? s.z + (p.at?.[2] ?? 0) + c.move[2] : high, size: spread(s.pts) }));
    }),
  );
  // Lowest first; of two as high, the wider lies under.
  const up = all.filter((m) => m.size >= fine).sort((a, b) => a.z - b.z || b.size - a.size);
  const kept: typeof up = [];
  const covers: P2[][] = [];
  const edges: { size: number; pts: P2[] }[] = [];
  for (const m of [...up].reverse()) {
    if (covers.some((s) => m.pts.every((q) => within(q, s)))) continue;
    // The linings, hems and rims of one wall are one line on a plan.
    if (m.kind !== "wash" && !m.covers) {
      const same = edges.some((e) => Math.abs(e.size - m.size) < fine && e.pts.length === m.pts.length && e.pts.every((q, k) => Math.hypot(q[0] - m.pts[k][0], q[1] - m.pts[k][1]) < fine));
      if (same) continue;
      edges.push({ size: m.size, pts: m.pts });
    }
    if (m.covers) covers.push(m.pts.map(([x, y]): P2 => [x * 1.001, y * 1.001]));
    kept.push(m);
  }
  // One wash where walls stand one in another: the widest of the tall ones, which is the item's own cloth —
  // not its lining's over it, nor the band's round its hem.
  const walls = kept.filter((m) => m.kind === "wash");
  const tallest = Math.max(0, ...walls.map((m) => m.tall));
  const wash = walls.sort((a, b) => Number(b.tall > tallest / 2) - Number(a.tall > tallest / 2) || b.size - a.size);
  const washed = wash.filter((m, k) => !wash.slice(0, k).some((w) => m.pts.every((q) => within(q, w.pts.map(([x, y]): P2 => [x * 1.06, y * 1.06])))));
  const drawn = kept.filter((m) => m.kind !== "wash" || washed.includes(m));
  const big = new Set([...drawn].sort((a, b) => b.size - a.size).slice(0, max));
  const out: (PlanMark & { i: number })[] = [];
  for (const m of drawn.filter((x) => big.has(x)).reverse()) {
    const last = out[out.length - 1];
    // Copies of one solid, one after another, are one path.
    if (last && last.i === m.i && last.kind === m.kind) last.d += m.d;
    else out.push({ i: m.i, kind: m.kind, d: m.d, ...(m.colour ? { colour: m.colour } : {}) });
  }
  return out.map(({ i: _i, ...m }) => m);
}

const drawn = new WeakMap<object, Map<string, PlanDesign>>();
/** What the plan draws of a row an AI designed, in the shade `variantId` — undefined for every other row.
 *  One object per appearance and shade: the plan's symbols are memoised on what they are handed. */
export function planDesignOf(row: Product | undefined, variantId?: string): PlanDesign | undefined {
  const appearance = row?.appearance;
  if (!row || !appearance?.model || appearance.symbol === false || !MODEL_CATEGORIES.has(row.category)) return undefined;
  const model = storedModel(appearance);
  if (!model) return undefined;
  let byShade = drawn.get(appearance);
  if (!byShade) drawn.set(appearance, (byShade = new Map()));
  // A shade's colour is the row's, not the appearance's.
  const key = `${row.category}|${variantId ?? ""}|${row.variants.map((v) => `${v.id}${v.swatch ?? ""}${v.archived ? "-" : ""}`).join()}`;
  const hit = byShade.get(key);
  if (hit) return hit;
  const parts = [...model.parts];
  for (const g of modelGroups(model, row.category)) {
    const f = modelFinish(row, model, g, variantId);
    for (const i of g.parts) parts[i] = finishedPart(model.parts[i], g, f);
  }
  const made: PlanDesign = { widthCm: model.sizeCm.width, depthCm: model.sizeCm.depth, marks: marksOf(model, parts, row.category === "chairs" ? CHAIR_MARKS_MAX : PLAN_MARKS_MAX) };
  byShade.set(key, made);
  return made;
}

/** The picture a row is drawn as on the plan: its category's — and its own design where its category has
 *  none (a backdrop, "אחר") or its outline cannot carry one. */
export function planSymbolOf(product: Product | undefined, footprint: Footprint): SymbolKind | null {
  return planDesignOf(product, product?.id) ? (symbolOf(product, footprint) ?? "design") : symbolOf(product, footprint);
}
