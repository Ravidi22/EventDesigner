// The CRAFTED surfaces of a catalog item, as arithmetic: how a shade is woven, what is cut through a sheet of
// metal, which panes a stained-glass lamp is leaded from, the branches painted on a vase, the folds of a pleated
// cloth. Each gives shapes in millimetres inside ONE repeat, closed at its seams; the viewer paints them
// (components/scene/craft-patterns.ts) and `check:scene-craft` holds them under Node.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three, no DOM.
import type { CraftPattern, OpenworkMotif, QuiltStyle, WeaveStyle } from "@/lib/catalog/finish";

/** A feather's length, in its widths. */
export const PLUME_LONG = 2.6;
/** One repeat, mm. `sizeMm` is what a person would measure: a weave's strand to strand, a motif from one to the
 *  next, a pleat's width. */
export function craftRepeat(p: CraftPattern): { wMm: number; hMm: number } {
  const s = p.sizeMm;
  switch (p.kind) {
    case "weave":
      return WEAVE_CELL[p.style](s);
    case "openwork":
    case "vines":
    case "worn":
    case "chased":
    case "marbled":
      return { wMm: s, hMm: s };
    case "plume":
      return { wMm: s, hMm: s * PLUME_LONG };
    case "quilted": {
      const [w, h] = [s, s * QUILT_TALL[p.style]];
      // Enough puffs that the cloth between them doesn't repeat where the eye sees it.
      return { wMm: w * Math.max(1, Math.round(CLOTH_MM / w)), hMm: h * Math.max(1, Math.round(CLOTH_MM / h)) };
    }
    case "brushed":
      return { wMm: s, hMm: s };
    case "grain":
      return { wMm: s, hMm: s * 1.6 };
    case "vitrage":
      return { wMm: s, hMm: s * (p.tiles ? 1 : 0.9) };
    case "pleats":
      return { wMm: s * 8, hMm: s * 8 };
  }
}

/** A puff's height over its width. */
export const QUILT_TALL: Record<QuiltStyle, number> = { diamonds: 1.5, squares: 1, channels: 3 };
const CLOTH_MM = 300;
/** How high a quilting stands at a point of its puff (`x`, `y` in puffs): 0 in a seam, 1 at the middle. */
export function puffAt(style: QuiltStyle, x: number, y: number): number {
  const over = (t: number) => Math.abs(Math.sin(Math.PI * t));
  const h = style === "channels" ? over(x) : style === "squares" ? over(x) * over(y) : over(x + y) * over(x - y);
  return h ** 0.36;
}

/** A weave's repeat for a strand pitch of `s`. */
export const WEAVE_CELL: Record<WeaveStyle, (s: number) => { wMm: number; hMm: number }> = {
  wicker: (s) => ({ wMm: s * 16, hMm: s * 8 }),
  open: (s) => ({ wMm: s * 4, hMm: s * 4 }),
  hex: (s) => ({ wMm: s * 2, hMm: s * 2 * Math.sqrt(3) }),
  herringbone: (s) => ({ wMm: s * 12, hMm: s * 12 }),
  brick: (s) => ({ wMm: s * 12, hMm: s * 6 }),
  rope: (s) => ({ wMm: s * 8, hMm: s * 6 }),
  braid: (s) => ({ wMm: s * 8, hMm: s * 6 }),
};
/** The weaves with clear openings between their strands: cut out, as cane is. */
export const isOpenWeave = (style: WeaveStyle): boolean => style === "open" || style === "hex" || style === "brick";

/** A deterministic random (mulberry32). */
export function seededBy(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A hole through the sheet: an ellipse, or a leaf pointed at both ends. In units of the repeat (0–1). */
export interface Hole {
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** Radians, its long side (`rx`) from +x. */
  turn: number;
  kind: "dot" | "leaf" | "star" | "moon" | "poly";
}

const TAU = Math.PI * 2;
/** The distance between two points on the closed square. */
const wrapped = (d: number) => {
  const m = Math.abs(d) % 1;
  return Math.min(m, 1 - m);
};
export const apart = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(wrapped(ax - bx), wrapped(ay - by));

/** Dots along a line of points, `step` apart. */
function along(points: readonly [number, number][], step: number, r: number, into: Hole[]): void {
  let left = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const len = Math.hypot(bx - ax, by - ay);
    let at = left;
    for (; at < len; at += step) into.push({ x: ax + ((bx - ax) * at) / len, y: ay + ((by - ay) * at) / len, rx: r, ry: r, turn: 0, kind: "dot" });
    left = at - len;
  }
}

/** The empty sheet filled with small dots, except within `clear` of a hole already there or where `solid` says so. */
function fillDots(holes: Hole[], n: number, r: number, clear: number, solid?: (x: number, y: number) => boolean): void {
  const drawn = [...holes];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i + (j % 2 ? 0.5 : 0)) / n;
      const y = j / n;
      if (solid?.(x, y)) continue;
      if (drawn.some((h) => apart(x, y, h.x, h.y) < clear + Math.max(h.rx, h.ry) * 0.8)) continue;
      holes.push({ x, y, rx: r, ry: r, turn: 0, kind: "dot" });
    }
}

/** A curl: a spiral that opens from `r0` to `r1` in `turns`. */
function spiral(cx: number, cy: number, r0: number, r1: number, from: number, turns: number, squash = 1, lean = 0): [number, number][] {
  const n = Math.ceil(Math.abs(turns) * 28);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const a = from + turns * TAU * t;
    const r = r0 + (r1 - r0) * t;
    const [x, y] = [r * Math.cos(a), r * Math.sin(a) * squash];
    return [cx + x * Math.cos(lean) - y * Math.sin(lean), cy + x * Math.sin(lean) + y * Math.cos(lean)] as [number, number];
  });
}

/** What a motif cuts through the sheet, in one square repeat. */
export function openworkHoles(motif: OpenworkMotif): Hole[] {
  const holes: Hole[] = [];
  switch (motif) {
    case "paisley": {
      // A leafy vine that waves across the sheet, a paisley curled in each of its bays, and rows of dots round both
      // (Sami 34960 MARYAN's middle band).
      const vine = (x: number) => 0.5 + 0.2 * Math.sin(x * TAU);
      for (let i = 0; i < 22; i++) {
        const x = i / 22;
        const slope = Math.atan2(0.2 * TAU * Math.cos(x * TAU), 1);
        for (const side of [-1, 1]) {
          const turn = slope + side * 0.75;
          const d = 0.03;
          holes.push({ x: x + Math.cos(turn) * d, y: vine(x) + Math.sin(turn) * d, rx: 0.026, ry: 0.0105, turn, kind: "leaf" });
        }
      }
      for (const [cx, cy, up] of [[0.25, 0.24, 1], [0.75, 0.76, -1]] as const) {
        // The paisley: leaves round a drop, its tail curled over, a spiral of dots inside.
        const ring = spiral(cx, cy, 0.125, 0.06, up > 0 ? -0.2 * TAU : 0.3 * TAU, 1.12, 1.15);
        for (let k = 0; k < ring.length; k += 2) {
          const [x, y] = ring[k];
          const [nx, ny] = ring[Math.min(ring.length - 1, k + 1)];
          holes.push({ x, y, rx: 0.022, ry: 0.0095, turn: Math.atan2(ny - y, nx - x) + 0.5, kind: "leaf" });
        }
        along(spiral(cx, cy, 0.012, 0.045, 0, 1.3), 0.02, 0.0065, holes);
        along(spiral(cx, cy, 0.165, 0.175, 0, 1), 0.021, 0.006, holes);
      }
      fillDots(holes, 26, 0.0062, 0.02);
      return holes;
    }
    case "ogee": {
      // Broad plain bands that cross in ogees, an eye in the middle of each field and the field round it in rows of
      // fine dots (Sami 34961 SOFIA's globe).
      const edge = (x: number, y: number) => {
        // Two waves mirrored on each other, twice round: how far the nearest one is.
        const w = 0.25 + 0.2 * Math.cos(y * TAU);
        const u = Math.abs(((x % 0.999999) + 1) % 1);
        return Math.min(...[-0.5, 0, 0.5, 1].flatMap((c) => [Math.abs(u - (c + 0.25 - w)), Math.abs(u - (c + 0.25 + w))]));
      };
      for (const [cx, cy] of [[0.25, 0], [0.75, 0], [0, 0.5], [0.5, 0.5]] as const) {
        for (const [k, s] of [[0.36, 9], [0.62, 14]] as const)
          for (let i = 0; i < s * 2; i++) {
            const a = (i / (s * 2)) * TAU;
            holes.push({ x: cx + 0.125 * k * Math.cos(a), y: cy + 0.26 * k * Math.sin(a), rx: 0.0085, ry: 0.0085, turn: 0, kind: "dot" });
          }
        holes.push({ x: cx, y: cy, rx: 0.045, ry: 0.013, turn: Math.PI / 2, kind: "leaf" });
      }
      fillDots(holes, 30, 0.0072, 0.013, (x, y) => edge(x, y) < 0.032);
      return holes;
    }
    case "leaves": {
      // Scales of leaves, each row between the two under it (a lantern's dome).
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 6; i++) {
          const x = (i + (j % 2 ? 0.5 : 0)) / 6;
          const y = (j + 0.5) / 8;
          for (const t of [-0.55, 0, 0.55]) holes.push({ x: x + 0.05 * Math.sin(t), y: y + 0.018 - 0.05 * Math.cos(t) + 0.045, rx: 0.036, ry: 0.013, turn: Math.PI / 2 + t, kind: "leaf" });
          holes.push({ x: x + 1 / 12, y, rx: 0.008, ry: 0.008, turn: 0, kind: "dot" });
        }
      return holes;
    }
    case "stars": {
      // A crescent and a star by turns, big and few (Sami 15630's bells).
      for (const [x, y, k, r] of [[0.25, 0.25, "moon", 0.13], [0.75, 0.25, "star", 0.1], [0.75, 0.75, "moon", 0.13], [0.25, 0.75, "star", 0.1]] as const) holes.push({ x, y, rx: r, ry: r, turn: k === "moon" ? 0.5 : -Math.PI / 2, kind: k });
      for (const x of [0, 0.5]) for (const y of [0, 0.25, 0.5, 0.75]) holes.push({ x, y, rx: 0.026, ry: 0.026, turn: 0, kind: "dot" });
      return holes;
    }
    case "fret": {
      // A frieze of rings and the lenses between them: what is left is a lace of thin bars (a wooden lantern's
      // bands, a crown's gallery).
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          const [x, y] = [(i + 0.5) / 2, (j + 0.5) / 2];
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * TAU + TAU / 8;
            holes.push({ x: x + 0.105 * Math.cos(a), y: y + 0.105 * Math.sin(a), rx: 0.088, ry: 0.05, turn: a, kind: "leaf" });
          }
          for (let k = 0; k < 2; k++) holes.push({ x: x + (k ? 0.25 : 0), y: y + (k ? 0 : 0.25), rx: 0.1, ry: 0.052, turn: k ? Math.PI / 2 : 0, kind: "leaf" });
          holes.push({ x: x + 0.25, y: y + 0.25, rx: 0.045, ry: 0.045, turn: 0, kind: "dot" });
        }
      return holes;
    }
    case "arabesque": {
      // One wave of a broad ladder band round the sheet, a wheel in the hollow over it and a disk in the one under it,
      // small wheels along the foot, two rows of lozenges at the very bottom, and the ground all fine dots (Sami 34988's
      // lanterns: four of these round the belly). Canvas y runs down.
      const wave = (x: number) => 0.44 + 0.13 * Math.sin(x * TAU);
      const slope = (x: number) => Math.atan2(0.13 * TAU * Math.cos(x * TAU), 1);
      const band: Hole[] = [];
      for (let i = 0; i < 40; i++) {
        const x = i / 40;
        const a = slope(x) + Math.PI / 2;
        for (const d of [-0.026, 0, 0.026]) band.push({ x: x + Math.cos(a) * d, y: wave(x) + Math.sin(a) * d, rx: d ? 0.0095 : 0.013, ry: d ? 0.0095 : 0.0085, turn: a, kind: "dot" });
      }
      const wheel = (cx: number, cy: number, r: number) => {
        const n = Math.max(9, Math.round(r * 210));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU;
          holes.push({ x: cx + r * 0.84 * Math.cos(a), y: cy + r * 0.84 * Math.sin(a), rx: r * 0.17, ry: 0.0068, turn: a, kind: "leaf" });
        }
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; holes.push({ x: cx + r * 0.36 * Math.cos(a), y: cy + r * 0.36 * Math.sin(a), rx: r * 0.17, ry: 0.0075, turn: a, kind: "leaf" }); }
        holes.push({ x: cx, y: cy, rx: 0.0075, ry: 0.0075, turn: 0, kind: "dot" });
      };
      const disk = (cx: number, cy: number, r: number) => {
        for (let k = 0; k * 0.021 < r; k++) { const n = Math.max(1, k * 6); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; holes.push({ x: cx + k * 0.021 * Math.cos(a), y: cy + k * 0.021 * Math.sin(a), rx: 0.0074, ry: 0.0074, turn: 0, kind: "dot" }); } }
      };
      wheel(0.25, 0.37, 0.085);
      wheel(0.75, 0.15, 0.06);
      disk(0.75, 0.48, 0.08);
      wheel(0.03, 0.66, 0.072);
      wheel(0.55, 0.7, 0.072);
      disk(0.3, 0.72, 0.05);
      for (let i = 0; i < 20; i++) for (const [y, o] of [[0.915, 0], [0.955, 0.5]] as const) holes.push({ x: (i + o) / 20, y, rx: 0.016, ry: 0.0125, turn: Math.PI / 2, kind: "leaf" });
      for (let i = 0; i < 18; i++) holes.push({ x: i / 18, y: 0.035, rx: 0.019, ry: 0.0085, turn: 0, kind: "leaf" });
      const plates = [[0.25, 0.37, 0.085], [0.75, 0.15, 0.06], [0.75, 0.48, 0.08], [0.03, 0.66, 0.072], [0.55, 0.7, 0.072], [0.3, 0.72, 0.05]] as const;
      const solid = (x: number, y: number) => y > 0.875 || y < 0.07 || Math.abs(y - wave(x)) * Math.cos(slope(x)) < 0.05 || plates.some(([cx, cy, r]) => apart(x, y, cx, cy) < r + 0.018);
      fillDots(holes, 30, 0.0072, 0.006, solid);
      return [...holes, ...band];
    }
    case "dots": {
      fillDots(holes, 12, 0.017, 0);
      return holes;
    }
  }
}

/** A pane of coloured glass: its outline in units of the repeat (0–1 each way), and which colour it takes. */
export interface Pane {
  points: [number, number][];
  colour: number;
}

/** A smooth closed outline through `points`. */
function smooth(points: readonly [number, number][], per = 5): [number, number][] {
  const n = points.length;
  const at = (i: number) => points[((i % n) + n) % n];
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++)
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const f = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  return out;
}

/** The floral band of a leaded lamp (Sami 15631): grid panes of the ground, then a lily of five petals with a red
 *  heart, held between two amber scrolls, a red bud over it. Later panes lie over earlier ones. Colours: 0 ground,
 *  1 petal, 2 scroll, 3 bud, 4 leaf. */
export function vitragePanes(tiles = false): Pane[] {
  const out: Pane[] = [];
  if (tiles) {
    // Plain panes in courses, a small dark lozenge where every other pair of them meets.
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) out.push({ colour: (i + j * 3) % 5 === 4 ? 1 : 0, points: [[i / 4, j / 4], [(i + 1) / 4, j / 4], [(i + 1) / 4, (j + 1) / 4], [i / 4, (j + 1) / 4]] });
    return out;
  }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) out.push({ colour: 0, points: [[i / 6, j / 5], [(i + 1) / 6, j / 5], [(i + 1) / 6, (j + 1) / 5], [i / 6, (j + 1) / 5]] });
  const mirror = (p: readonly [number, number][]) => p.map(([x, y]) => [1 - x, y] as [number, number]);
  // The scrolls: two ribbons from the foot, out and up, each ending in a curl. Canvas y runs down.
  const ribbon = (line: readonly [number, number][], w: number): Pane[] => {
    const parts: Pane[] = [];
    const side = line.map(([x, y], i) => {
      const [ax, ay] = line[Math.max(0, i - 1)];
      const [bx, by] = line[Math.min(line.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      return [[x - ((by - ay) / l) * w, y + ((bx - ax) / l) * w], [x + ((by - ay) / l) * w, y - ((bx - ax) / l) * w]] as [[number, number], [number, number]];
    });
    for (let i = 0; i + 2 < line.length; i += 2) parts.push({ colour: 2, points: [side[i][0], side[i + 1][0], side[i + 2][0], side[i + 2][1], side[i + 1][1], side[i][1]] });
    return parts;
  };
  const curl: [number, number][] = [[0.5, 0.97], [0.36, 0.95], [0.22, 0.86], [0.14, 0.7], [0.13, 0.5], [0.2, 0.33], [0.31, 0.25], [0.4, 0.31], [0.4, 0.42], [0.33, 0.47], [0.27, 0.43]];
  for (const p of ribbon(curl, 0.034)) out.push(p, { ...p, points: mirror(p.points) });
  const outer: [number, number][] = [[0.13, 0.6], [0.06, 0.45], [0, 0.4]];
  for (const p of ribbon(outer, 0.03)) out.push(p, { ...p, points: mirror(p.points) });
  // The lily.
  const petal = (a: number, len: number, w: number): [number, number][] => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return smooth([[0, 0], [len * 0.45, w], [len * 0.82, w * 0.72], [len, 0], [len * 0.82, -w * 0.72], [len * 0.45, -w]]).map(([u, v]) => [0.5 + u * c - v * s, 0.7 + (u * s + v * c) * 1.1]);
  };
  for (const [a, len, w] of [[Math.PI + 0.12, 0.2, 0.042], [-0.12, 0.2, 0.042], [-Math.PI * 0.8, 0.27, 0.052], [-Math.PI * 0.2, 0.27, 0.052], [-Math.PI / 2, 0.3, 0.06]] as const) out.push({ colour: 1, points: petal(a, len, w) });
  for (const p of [[[0.5, 0.72], [0.42, 0.79], [0.44, 0.88], [0.5, 0.84]], [[0.5, 0.72], [0.58, 0.79], [0.56, 0.88], [0.5, 0.84]]] as [number, number][][]) out.push({ colour: 4, points: p });
  out.push({ colour: 3, points: smooth([[0.5, 0.05], [0.55, 0.17], [0.53, 0.33], [0.5, 0.38], [0.47, 0.33], [0.45, 0.17]]) });
  for (const x of [0.03, 0.97]) out.push({ colour: 3, points: smooth([[x, 0.62], [x + 0.035, 0.72], [x, 0.86], [x - 0.035, 0.72]]) });
  return out;
}

/** A painted branch: a stem's line and the leaves and blossoms off it, in units of the repeat. */
export interface Vine {
  stem: [number, number][];
  leaves: { x: number; y: number; len: number; w: number; turn: number }[];
  blossoms: { x: number; y: number; r: number; turn: number }[];
}

/** The branches painted on a vase (Sami 15575): three stems that climb and lean, forked leaves off both sides and a
 *  five-petalled blossom at some of their ends. */
export function vines(): Vine[] {
  const rnd = seededBy(15575);
  return [[0.14, 0.98, 0.34], [0.5, 0.86, -0.3], [0.82, 1.1, 0.26], [0.32, 0.4, -0.2], [0.68, 0.45, 0.22]].map(([x0, y0, lean], b) => {
    const tall = b < 3 ? 0.62 : 0.36;
    const stem = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      return [x0 + lean * t * t + 0.06 * Math.sin(t * 6 + b * 1.7), y0 - tall * t] as [number, number];
    });
    const leaves: Vine["leaves"] = [];
    const blossoms: Vine["blossoms"] = [];
    for (let i = 1; i < 13; i += 2) {
      const [x, y] = stem[i];
      const [px, py] = stem[i - 1];
      const dir = Math.atan2(y - py, x - px);
      for (const side of [-1, 1]) {
        if (rnd() < 0.18) continue;
        const turn = dir + side * (0.7 + rnd() * 0.5);
        const len = (0.075 + rnd() * 0.04) * (1.15 - i / 24);
        leaves.push({ x, y, len, w: len * 0.3, turn });
        if (rnd() < 0.6) leaves.push({ x: x + Math.cos(turn) * len * 0.6, y: y + Math.sin(turn) * len * 0.6, len: len * 0.75, w: len * 0.3, turn: turn + side * 0.9 });
      }
      if (i % 4 === 3) blossoms.push({ x: x + (i % 8 === 3 ? 0.07 : -0.07), y: y - 0.01, r: 0.028, turn: rnd() * TAU });
    }
    leaves.push({ x: stem[12][0], y: stem[12][1], len: 0.07, w: 0.02, turn: -Math.PI / 2 + lean });
    return { stem, leaves, blossoms };
  });
}
