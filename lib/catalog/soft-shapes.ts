// THE UPHOLSTERED SHAPES OF A DESIGN MADE OF PARTS (item-model.ts): a `cushion` — an outline stuffed to a
// thickness, its edge round, its middle swollen — and a `shell` — a padded skin stretched over a few rows
// of points, curved both ways, as a chair's back wraps a sitter. Each is worked out here as a grid of
// points with where the cloth lies on it, measured ALONG the cloth, so a quilting keeps its size round a
// wing and down a seat's front; the room stitches it (lib/scene/model-body.ts).
//
// Centimetres, in the part's own frame. Pure. Run: npm run check:item-model
import type { P2, P3 } from "./item-model";

export interface SoftGrid {
  /** Loops of points, each joined to itself, one above another: a closed skin. */
  rows: P3[][];
  /** Where each point lies on the cloth, cm. */
  laid: P2[][];
  /** The seam round its edge — where a piping runs. */
  rim: P3[];
  /** How far from that seam each cell of its front (a lying cushion's top) lies, cm — between loop j and the next, and
   *  point i and the next; 0 on its other face. */
  inside: number[][];
}
export interface CushionShape {
  outline: P2[];
  thickness: number;
  /** Radius of its edge; absent = half the thickness, a fully round one. */
  rounded?: number;
  /** How far its middle swells over its edge (below 0: a dished seat). */
  crown?: number;
  upright?: true;
}
export interface ShellShape {
  rows: P3[][];
  thickness: number;
  /** How far each face swells in its middle. */
  crown?: number;
}

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: P3): number => Math.hypot(a[0], a[1], a[2]);
const dist = (a: P3, b: P3): number => len(sub(a, b));
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** A smooth curve through `p` at `t` (in points): Catmull-Rom, its ends carried straight on. */
function along<T extends number[]>(p: readonly T[], t: number, closed = false): T {
  const n = p.length;
  const i = closed ? Math.floor(t) : Math.min(n - 2, Math.max(0, Math.floor(t)));
  const u = t - i;
  const at = (k: number): T => {
    if (closed) return p[((k % n) + n) % n];
    if (k < 0) return p[0].map((v, c) => 2 * v - p[1][c]) as T;
    if (k >= n) return p[n - 1].map((v, c) => 2 * v - p[n - 2][c]) as T;
    return p[k];
  };
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)) as T;
}

/** Steps round an edge, from the seam to the flat. */
const EDGE = 4;

// ── cushion ──
const CUSHION_RINGS = [0.78, 0.52, 0.26, 0.01];
export const cushionSteps = (points: number): number => Math.min(64, Math.max(28, points * 4));
/** Loops: both faces' middles, both round edges, the seam twice (the cloth of each face ends there). */
const CUSHION_LOOPS = 2 * (CUSHION_RINGS.length + EDGE + 1);

export function cushionGrid(s: CushionShape): SoftGrid {
  const steps = cushionSteps(s.outline.length);
  const line = range(steps).map((i) => along(s.outline, (i / steps) * s.outline.length, true));
  const area = line.reduce((sum, [x, y], i) => sum + x * line[(i + 1) % steps][1] - line[(i + 1) % steps][0] * y, 0);
  const way = area < 0 ? -1 : 1;
  const out = line.map((_, i): P2 => {
    const [a, b] = [line[(i + steps - 1) % steps], line[(i + 1) % steps]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(way * (b[1] - a[1])) / l, (-way * (b[0] - a[0])) / l];
  });
  const middle: P2 = [0, 1].map((k) => (Math.min(...line.map((p) => p[k])) + Math.max(...line.map((p) => p[k]))) / 2) as P2;
  const narrow = Math.min(...line.map((p) => Math.hypot(p[0] - middle[0], p[1] - middle[1])));
  const T = s.thickness;
  const r = Math.min(s.rounded ?? T / 2, T / 2, narrow * 0.6);
  const crown = s.crown ?? 0;
  const place = (x: number, y: number, z: number): P3 => (s.upright ? [x, z - T / 2, y] : [x, y, z]);
  const rows: P3[][] = [];
  const laid: P2[][] = [];
  const loop = (inset: number, share: number, z: number, past: number) => {
    const at = line.map(([x, y], i): P2 => [x - out[i][0] * inset, y - out[i][1] * inset]).map(([x, y]): P2 => [middle[0] + (x - middle[0]) * share, middle[1] + (y - middle[1]) * share]);
    rows.push(at.map(([x, y]) => place(x, y, z)));
    laid.push(at.map(([x, y], i): P2 => [x + out[i][0] * past, y + out[i][1] * past]));
  };
  const wall = T / 2 - r;
  /** One face from its middle out to the seam; `z` takes a height over the seam to its side. */
  const face = (up: 1 | -1) => {
    const z = (h: number) => T / 2 + up * h;
    const made = () => {
      for (const share of [...CUSHION_RINGS].reverse()) loop(r, share, z(T / 2 + (up > 0 || s.upright ? crown * (1 - share * share) ** 2 : 0)), 0);
      for (const k of range(EDGE)) {
        const a = (k / EDGE) * (Math.PI / 2);
        // The cloth runs on past the edge by what it has gone round.
        loop(r * (1 - Math.sin(a)), 1, z(wall + r * Math.cos(a)), r * a - r * Math.sin(a));
      }
      loop(0, 1, z(0), r * (Math.PI / 2 - 1) + wall);
    };
    if (up < 0) return made();
    const from = rows.length;
    made();
    rows.push(...rows.splice(from).reverse());
    laid.push(...laid.splice(from).reverse());
  };
  face(-1);
  face(1);
  // From the middle of the underside to the middle of the top, as the loops were laid.
  const faces = [...[...CUSHION_RINGS].reverse().map((share) => r + (1 - share) * narrow), ...range(EDGE + 1).map((k) => r * (1 - Math.sin((k / EDGE) * (Math.PI / 2))))];
  const depth = [...faces.map(() => 0), ...[...faces].reverse()];
  const inside = range(rows.length - 1).map((j) => line.map(() => Math.min(depth[j], depth[j + 1])));
  return { rows, laid, inside, rim: line.map(([x, y]) => place(x, y, T / 2)) };
}

// ── shell ──
/** Steps across a span of `n` points, its two round edges over and above. */
const spanSteps = (n: number): number => Math.min(28, Math.max(8, (n - 1) * 3));
const shellCols = (s: ShellShape): number => spanSteps(s.rows[0].length) + 2 * EDGE - 1;
const shellRows = (s: ShellShape): number => spanSteps(s.rows.length) + 2 * EDGE - 1;

/** Where a span is cut: round its two edges by the edge's own circle, evenly between. 0–1. */
function cuts(steps: number, edge: number): { t: number; full: number }[] {
  const e = Math.min(edge, 0.3);
  const round = range(EDGE).map((k) => ({ t: e * (1 - Math.cos((k / EDGE) * (Math.PI / 2))), full: Math.sin((k / EDGE) * (Math.PI / 2)) }));
  const flat = range(steps).map((i) => ({ t: e + ((1 - 2 * e) * i) / (steps - 1), full: 1 }));
  return [...round, ...flat, ...round.map(({ t, full }) => ({ t: 1 - t, full })).reverse()];
}

export function shellGrid(s: ShellShape): SoftGrid {
  const [R, C] = [s.rows.length, s.rows[0].length];
  const at = (a: number, b: number): P3 => along(s.rows.map((row) => along(row, a * (C - 1))), b * (R - 1));
  const length = (of: (t: number) => P3) => range(16).reduce((sum, i) => sum + dist(of(i / 16), of((i + 1) / 16)), 0);
  const wide = (length((t) => at(t, 0.25)) + length((t) => at(t, 0.5)) + length((t) => at(t, 0.75))) / 3;
  const tall = (length((t) => at(0.25, t)) + length((t) => at(0.5, t)) + length((t) => at(0.75, t))) / 3;
  const half = s.thickness / 2;
  const us = cuts(spanSteps(C), half / Math.max(wide, 0.1));
  const vs = cuts(spanSteps(R), half / Math.max(tall, 0.1));
  const mid = vs.map((v) => us.map((u) => at(u.t, v.t)));
  const normal = us.map((u) => vs.map((v) => {
    const e = 0.01;
    const du = sub(at(Math.min(1, u.t + e), v.t), at(Math.max(0, u.t - e), v.t));
    const dv = sub(at(u.t, Math.min(1, v.t + e)), at(u.t, Math.max(0, v.t - e)));
    const n: P3 = [dv[1] * du[2] - dv[2] * du[1], dv[2] * du[0] - dv[0] * du[2], dv[0] * du[1] - dv[1] * du[0]];
    const l = len(n) || 1;
    return n.map((c) => c / l) as P3;
  }));
  const swell = (t: number) => Math.sin(Math.PI * t) ** 0.8;
  const face = (j: number, side: 1 | -1) =>
    us.map((u, i): P3 => {
      const off = side * (half * u.full * vs[j].full + (s.crown ?? 0) * swell(u.t) * swell(vs[j].t));
      return mid[j][i].map((c, k) => c + normal[i][j][k] * off) as P3;
    });
  // The cloth of a face, along the face itself: across each row from its middle, and up each column from the bottom.
  const centre = Math.floor(us.length / 2);
  const clothOn = (skin: P3[][]): P2[][] => {
    const up = us.map(() => 0);
    return skin.map((row, j) => {
      const run = row.map(() => 0);
      for (let i = centre + 1; i < row.length; i++) run[i] = run[i - 1] + dist(row[i], row[i - 1]);
      for (let i = centre - 1; i >= 0; i--) run[i] = run[i + 1] - dist(row[i], row[i + 1]);
      if (j) row.forEach((q, i) => (up[i] += dist(q, skin[j - 1][i])));
      return run.map((x, i): P2 => [x, up[i]]);
    });
  };
  const [front, back] = ([1, -1] as const).map((side) => vs.map((_, j) => face(j, side)));
  const [onFront, onBack] = [clothOn(front), clothOn(back)];
  const near = (at: { t: number }[], size: number) => range(at.length - 1).map((i) => Math.min(at[i].t, 1 - at[i + 1].t) * size);
  const [nearU, nearV] = [near(us, wide), near(vs, tall)];
  const last = { u: us.length - 1, v: vs.length - 1 };
  return {
    rows: front.map((row, j) => [...row, ...[...back[j]].reverse()]),
    laid: onFront.map((row, j) => [...row, ...[...onBack[j]].reverse()]),
    // Across its front, over the seam, back across the other face, over the seam.
    inside: nearV.map((v) => [...nearU, 0, ...nearU.map(() => 0), 0].map((u) => Math.min(u, v))),
    rim: [...mid[0], ...range(last.v - 1).map((j) => mid[j + 1][last.u]), ...[...mid[last.v]].reverse(), ...range(last.v - 1).map((j) => mid[last.v - 1 - j][0])],
  };
}

// ── both ──
export type SoftShape = ({ shape: "cushion" } & CushionShape) | ({ shape: "shell" } & ShellShape);
const made = new WeakMap<object, SoftGrid>();
/** A part's grid, worked out once. */
export function softGrid(p: SoftShape): SoftGrid {
  let g = made.get(p);
  if (!g) made.set(p, (g = p.shape === "cushion" ? cushionGrid(p) : shellGrid(p)));
  return g;
}
export const PIPING_SECTION = 6;
/** Points of the piping: every other one of a fine rim. */
export const pipingOf = (p: SoftShape): P3[] => softGrid(p).rim.filter((_, i, all) => all.length < 48 || i % 2 === 0);
/** What it costs, its piping counted — from its points alone. */
export function softTriangles(p: SoftShape & { piping?: number }): number {
  const skin = p.shape === "cushion" ? 2 * cushionSteps(p.outline.length) * (CUSHION_LOOPS - 1) : 4 * shellCols(p) * shellRows(p);
  return skin + (p.piping ? 2 * PIPING_SECTION * pipingOf(p).length * 2 : 0);
}
