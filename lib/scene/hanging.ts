// CLOTH THAT HANGS IN FOLDS (2027-01-02, Alik: "more texture, more falling"): a curtain along a wall or a
// rod, the same curtain gathered at a tie, a stage's skirt. What a photographed curtain has and a sine wave
// has not:
// - no two folds are alike: tight, deep ones crowd together and broad, shallow ones lie between them;
// - a fold is an S, not a wave: the cloth turns back on itself at its flanks, so it is never seen through;
// - it is stitched at the top and free at the foot: folds open, drift and run into one another as they fall;
// - a hollow is dark. No light in the room knows that (a shadow map is far too coarse for a fold), so every
//   point carries its own SHADE, and a front face's hollow is the back face's crest.
//
// Pure: no three. The viewer stitches the grid (components/scene/scene-geometry.ts clothGeometry).
// Self-checked: npm run check:scene-hanging.
import type { Point } from "@/lib/studio/hall";
import type { CurtainStyle } from "@/lib/catalog/symbols";
import { vec3, type Vec3 } from "./types";

/** How a hanging cloth is gathered: the curtain's own styles, and a stage's skirt. */
export type HangStyle = CurtainStyle | "skirt";

interface Gather {
  /** The middle width of a fold, and how far it swings either side of its line, mm. */
  pitchMm: number;
  deepMm: number;
  /** How unlike one another the folds are (0 = all alike). */
  uneven: number;
  /** What the heading does to the cloth over its top `headMm`: sewn into narrow pleats with flat cloth
   *  between them, or ruched small; absent = the folds start as they fall. */
  head?: "pinch" | "ruche";
  headMm?: number;
  /** How dark the deepest hollow is (0 = not at all). */
  hollow: number;
}
export const GATHERS: Record<HangStyle, Gather> = {
  waves: { pitchMm: 165, deepMm: 50, uneven: 1, hollow: 0.78 },
  pinch: { pitchMm: 125, deepMm: 44, uneven: 0.16, head: "pinch", headMm: 130, hollow: 0.7 },
  sheer: { pitchMm: 135, deepMm: 30, uneven: 0.85, hollow: 0.3 },
  swag: { pitchMm: 190, deepMm: 54, uneven: 0.8, hollow: 0.7 },
  ruffle: { pitchMm: 74, deepMm: 24, uneven: 0.34, head: "ruche", headMm: 90, hollow: 0.62 },
  skirt: { pitchMm: 105, deepMm: 24, uneven: 0.22, head: "pinch", headMm: 60, hollow: 0.66 },
};

/** Points round one fold: enough for a smooth S close by. */
const ROUND = 10;
/** …and on a cloth longer than this, where nobody stands close to all of it. */
const ROUND_LONG = 8;
const LONG_MM = 45000;
/** The cloth's grid, top row first, and each point's shade (1 = open to the room) as seen from either side
 *  of its path: what is a hollow from the left is a crest from the right. */
export interface ClothGrid {
  rows: Vec3[][];
  left: number[][];
  right: number[][];
}

/** A repeatable random from a whole number: the same curtain hangs the same way on every build. */
function random(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Fold {
  /** Where it starts and how wide it is, as shares of the cloth. */
  at: number;
  wide: number;
  /** Its depth over the middle one's, and how it changes from the top of the fall to its foot. */
  deep: number;
  opens: number;
  /** How far its edge wanders sideways on the way down, in its own widths. */
  drifts: number;
}

/** The folds of a cloth `lengthMm` along: a whole number of them, filling it exactly. Narrow ones crowd
 *  together, as gathered cloth does, and are the deep ones. */
export function foldsOf(lengthMm: number, g: Pick<Gather, "pitchMm" | "uneven">, seed: number): Fold[] {
  const n = Math.max(2, Math.round(lengthMm / g.pitchMm));
  const rnd = random(seed + n * 7919);
  const [p, q] = [rnd() * 6.28, rnd() * 6.28];
  const wide = Array.from({ length: n }, (_, i) => {
    const crowd = 0.6 * Math.sin(i * 0.83 + p) + 0.4 * Math.sin(i * 0.31 + q);
    return Math.exp(g.uneven * (0.75 * crowd + 0.9 * (rnd() - 0.5)));
  });
  const sum = wide.reduce((a, b) => a + b, 0);
  let at = 0;
  return wide.map((w) => {
    const share = w / sum;
    const rel = share * n;
    const fold = { at, wide: share, deep: Math.pow(rel, rel < 1 ? 0.45 : -0.2) * (1 + g.uneven * 0.4 * (rnd() - 0.5)), opens: g.uneven * 1.5 * (rnd() - 0.56), drifts: g.uneven * 0.5 * (rnd() - 0.5) };
    at += share;
    return fold;
  });
}

const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

/** How far out a fold stands at share `u` of its width (1 its crest, -1 its hollow). A broad fold is a flat
 *  face with a narrow crease beside it, a tight one a round pipe: `rel` is its width over the middle one's. */
export function foldTurn(u: number, rel: number): { turn: number; a: number } {
  const crest = Math.max(0.5, Math.min(0.74, 0.5 + 0.2 * (rel - 0.75)));
  const a = u < crest ? (u / crest) * Math.PI : Math.PI + ((u - crest) / (1 - crest)) * Math.PI;
  const sin = Math.sin(a);
  const flat = Math.max(0.5, Math.min(0.9, 0.95 - 0.22 * rel));
  return { turn: sin >= 0 ? Math.pow(Math.max(0, sin), flat) : -Math.pow(-sin, 1.15), a };
}

/** Where `s` mm along a path is, and the way out of it to its left-hand side — turned gradually round a
 *  corner, so a fold goes round it and not through itself. */
export function walk(path: readonly Point[]): { lengthMm: number; at: (s: number) => { p: Point; n: Point } } {
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  const lengthMm = cum[cum.length - 1];
  const point = (s: number): Point => {
    let i = 1;
    while (i < path.length - 1 && cum[i] < s) i++;
    const [a, b] = [path[i - 1], path[i]];
    const f = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  };
  const TURN = Math.min(60, lengthMm / 4);
  return {
    lengthMm,
    at: (s) => {
      const [a, b] = [point(s - TURN), point(s + TURN)];
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { p: point(s), n: { x: -(b.y - a.y) / l, y: (b.x - a.x) / l } };
    },
  };
}

/** The heights a fall is cut at, as shares of it from the top: close together where the heading lets go. */
function levels(headShare: number): number[] {
  const h = Math.min(0.3, headShare);
  const top = h > 0 ? [0, h * 0.45, h, Math.min(0.45, h * 2.2)] : [0, 0.04, 0.14];
  return [...top, ...[0.38, 0.7, 1].filter((t) => t > top[top.length - 1] + 0.06)];
}

export interface HangOptions {
  style?: HangStyle;
  /** The side of its line the cloth stands on (+1 = the path's left-hand side), its back folds just clear of
   *  the line: a curtain before a wall. Absent = either side of its line, as it hangs from a rod. */
  side?: 1 | -1;
}

/** One cloth hung along `path`, `h` mm of it, its foot at z = 0. */
export function hangingCloth(path: readonly Point[], h: number, opts: HangOptions = {}): ClothGrid {
  const g = GATHERS[opts.style ?? "waves"];
  const { lengthMm } = walk(path);
  return foldedCloth({
    path,
    levels: levels((g.headMm ?? 0) / Math.max(1, h)).map((t) => ({ t, z: h * (1 - t), from: 0, to: lengthMm })),
    gather: g,
    headShare: (g.headMm ?? 0) / Math.max(1, h),
    lift: opts.side ? { side: opts.side, mm: opts.style === "skirt" ? 3 : -12 } : undefined,
  });
}

export interface ClothLevel {
  /** How far down the fall it is (0 the top, 1 the foot), and how high. */
  t: number;
  z: number;
  /** The stretch of the path the cloth covers there, mm along it (past an end: on along its line). */
  from: number;
  to: number;
}

/** A cloth in folds between its two edges, level by level. It keeps its folds all the way down, so where it
 *  is drawn in (a tie) they crowd, deepen to `mostMm` and lie dark against one another. */
export function foldedCloth(o: { path: readonly Point[]; levels: readonly ClothLevel[]; gather: Gather; headShare?: number; lift?: { side: 1 | -1; mm: number }; mostMm?: number; seed?: number; round?: number }): ClothGrid {
  const { path, gather: g } = o;
  const line = walk(path);
  const full = Math.max(...o.levels.map((l) => Math.abs(l.to - l.from)), 1);
  const folds = foldsOf(full, g, o.seed ?? Math.round(full + path[0].x * 3 + path[0].y * 5));
  const round = o.round ?? (full > LONG_MM ? ROUND_LONG : ROUND);
  const head = o.headShare ?? 0;
  const out: ClothGrid = { rows: [], left: [], right: [] };
  const last = folds.length * round;
  for (const level of o.levels) {
    const { t, z } = level;
    const width = level.to - level.from;
    const drawn = Math.max(1, full / Math.max(40, Math.abs(width)));
    // How much of the heading is still in the cloth here.
    const sewn = g.head && head > 0 ? 1 - smooth((t - head * 0.45) / (head * 1.8)) : 0;
    const row: Vec3[] = [];
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i <= last; i++) {
      const k = Math.min(folds.length - 1, Math.floor(i / round));
      const u = (i - k * round) / round;
      const [f, next] = [folds[k], folds[k + 1]];
      // Its two edges wander apart or together on the way down; the cloth's own ends stay where they are.
      const lo = f.at + (k ? f.drifts * f.wide * t : 0);
      const hi = f.at + f.wide + (next ? next.drifts * next.wide * t : 0);
      const wide = (hi - lo) * Math.abs(width);
      const { turn: soft, a } = foldTurn(u, f.wide * folds.length);
      const sin = Math.sin(a);
      // The fold is an S: on its way across it turns back a little on itself.
      const back2 = 0.085 * (1 - sewn) * Math.min(1.15, g.deepMm / (wide * 0.3));
      const share = lo + (hi - lo) * (u - back2 * Math.sin(2 * a));
      // Neighbours meet at one depth of change, so a fold that fades does so along its whole width.
      const grown = Math.max(0.12, f.deep * (1 + f.opens * smooth(t * 1.1)));
      const deepest = Math.min(o.mostMm ?? Infinity, g.deepMm * Math.pow(drawn, 0.5)) * grown;
      // Sewn at the top it is a narrow pleat standing out of flat cloth.
      const pleat = g.head === "ruche" ? 0.45 * soft + 0.16 * Math.sin(3 * a + k) : -0.55 + 1.35 * Math.pow(Math.max(0, sin), 5);
      const turn = soft * (1 - sewn) + pleat * sewn;
      const sway = (1 - sewn) * smooth(t * 2) * g.uneven * 9 * Math.sin(share * (full / 900) + t * 1.3 + folds[0].deep * 9);
      const off = deepest * turn + sway;
      const at = line.at(level.from + width * Math.max(0, Math.min(1, share)));
      const d = o.lift ? o.lift.side * (off + deepest + o.lift.mm + g.uneven * 9) : off;
      row.push(vec3(at.p.x + at.n.x * d, at.p.y + at.n.y * d, z));
      // How shut in a point is: by how deep it lies, more in a narrow fold than in a broad one.
      const shut = g.hollow * Math.min(1, (0.55 + (deepest / Math.max(20, wide)) * 1.15) * (1 - sewn * 0.45));
      const open = (turn + 1) / 2;
      const thread = 1 + 0.035 * Math.sin(i * 2.4 + k * 5.1);
      const dark = (v: number) => thread * (1 - shut * Math.pow(1 - Math.max(0, Math.min(1, v)), 1.5));
      const toward = o.lift?.side === -1 ? 1 - open : open;
      left.push(dark(toward));
      right.push(dark(1 - toward));
    }
    out.rows.push(row);
    out.left.push(left);
    out.right.push(right);
  }
  return out;
}

/** How light every point of a grid is from either side, read off its shape: a point that lies behind its
 *  neighbours (`reach` of them each way) is in a hollow, darkest at `deepMm`. For the cloths that are not
 *  folds let fall: a swag, a roof slung between beams, an arch's drapes. `ways`: folds that run down the
 *  grid are looked for across it ("across"), those that run along its rows down it ("down"). */
export function shadeOf(rows: readonly (readonly Vec3[])[], deepMm: number, o: { reach?: number; hollow?: number; ways?: "across" | "down" } = {}): { left: number[][]; right: number[][] } {
  const { reach = 3, hollow = 0.6, ways } = o;
  const [R, C] = [rows.length, rows[0]?.length ?? 0];
  const pick = (j: number, i: number) => rows[Math.max(0, Math.min(R - 1, j))][Math.max(0, Math.min(C - 1, i))];
  const left: number[][] = [];
  const right: number[][] = [];
  for (let j = 0; j < R; j++) {
    const [l, r]: [number[], number[]] = [[], []];
    for (let i = 0; i < C; i++) {
      const p = rows[j][i];
      const [u0, u1, v0, v1] = [pick(j, i - 1), pick(j, i + 1), pick(j - 1, i), pick(j + 1, i)];
      const [ux, uy, uz, vx, vy, vz] = [u1.x - u0.x, u1.y - u0.y, u1.z - u0.z, v1.x - v0.x, v1.y - v0.y, v1.z - v0.z];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const len = Math.hypot(...n) || 1;
      // Both ways, and only where there are neighbours on both sides: an edge is not a hollow.
      let behind = 0;
      for (const [dj, di] of [[0, 1], [1, 0]]) {
        if (ways && ways !== (dj ? "down" : "across")) continue;
        const k = Math.min(reach, dj ? Math.min(j, R - 1 - j) : Math.min(i, C - 1 - i));
        if (k < 1) continue;
        const [a, b] = [rows[j - dj * k][i - di * k], rows[j + dj * k][i + di * k]];
        behind += (((a.x + b.x) / 2 - p.x) * n[0] + ((a.y + b.y) / 2 - p.y) * n[1] + ((a.z + b.z) / 2 - p.z) * n[2]) / len;
      }
      const dark = (d: number) => 1 - hollow * Math.min(1, Math.max(0, 0.25 + d / deepMm)) ** 1.2;
      l.push(dark(behind));
      r.push(dark(-behind));
    }
    left.push(l);
    right.push(r);
  }
  return { left, right };
}

/** A cloth laid over two beams, from `a` (its first beam, end to end) to `b` (the one across, the same way
 *  round), sagging `sagMm` in every one of its `waves`, gathered so its folds run from beam to beam, and
 *  falling `hemMm` outside each. Heights are `z` at the beams. */
export function slungCloth(o: { a: readonly [Point, Point]; b: readonly [Point, Point]; z: number; sagMm: number; waves?: number; hemMm?: number; pitchMm?: number; deepMm?: number; outMm?: number }): { rows: Vec3[][]; shade: { left: number[][]; right: number[][] } } {
  const { a, b, z, sagMm, waves = 1, hemMm = 0, pitchMm = 180, deepMm = 24, outMm = 24 } = o;
  const mix = (p: Point, q: Point, t: number): Point => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const wide = Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y);
  const folds = foldsOf(wide, { pitchMm, uneven: 0.6 }, 5);
  const ROUND_SLUNG = 8;
  const along = Array.from({ length: folds.length * ROUND_SLUNG + 1 }, (_, i) => {
    const k = Math.min(folds.length - 1, Math.floor(i / ROUND_SLUNG));
    const u = (i - k * ROUND_SLUNG) / ROUND_SLUNG;
    return { u: folds[k].at + folds[k].wide * u, turn: foldTurn(u, folds[k].wide * folds.length).turn * folds[k].deep, sway: folds[k].opens };
  });
  const rows: Vec3[][] = [];
  const level = (t: number, drop: number, out: number, swing: number, lift: number) =>
    rows.push(
      along.map(({ u, turn, sway }) => {
        const [p, q] = [mix(a[0], a[1], u), mix(b[0], b[1], u)];
        const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        const [dx, dy] = [(q.x - p.x) / len, (q.y - p.y) / len];
        const s = t * len + out + swing * turn;
        return vec3(p.x + dx * s, p.y + dy * s, z - drop * (1 + (lift ? 0 : 0.05 * sway)) + lift * turn);
      }),
    );
  const HEM = [1, 0.55, 0.2];
  if (hemMm > 0) for (const k of HEM) level(0, hemMm * k, -outMm, -deepMm * 0.9 * (0.4 + 0.6 * k), 0);
  const PER = waves > 1 ? 8 : 14;
  for (let j = 0; j <= waves * PER; j++) {
    const s = (j % PER) / PER;
    level(j / (waves * PER), sagMm * 4 * s * (1 - s), 0, 0, deepMm * (0.3 + 0.7 * Math.sin(Math.PI * s)));
  }
  if (hemMm > 0) for (const k of [...HEM].reverse()) level(1, hemMm * k, outMm, deepMm * 0.9 * (0.4 + 0.6 * k), 0);
  return { rows, shade: shadeOf(rows, deepMm * 1.3, { reach: 3, ways: "across", hollow: 0.34 }) };
}

/** A roof of cloth inside any outline about its own middle: it hangs over the rim by `hemMm`, and sags to
 *  its middle in folds that run in from the rim. */
export function domedCloth(outline: readonly Point[], z: number, sagMm: number, hemMm: number): { rows: Vec3[][]; shade: { left: number[][]; right: number[][] } } {
  const line = walk([...outline, outline[0]]);
  const folds = Math.max(8, Math.round(line.lengthMm / 300));
  const cols = folds * 8;
  const ring = Array.from({ length: cols + 1 }, (_, i) => ({ p: line.at(((i % cols) / cols) * line.lengthMm).p, turn: Math.sin((i / 8) * Math.PI * 2) }));
  const middle = { x: outline.reduce((s, p) => s + p.x, 0) / outline.length, y: outline.reduce((s, p) => s + p.y, 0) / outline.length };
  const rows: Vec3[][] = [];
  const at = (k: number, drop: number, lift: number) => rows.push(ring.map(({ p, turn }) => vec3(middle.x + (p.x - middle.x) * k, middle.y + (p.y - middle.y) * k, z - drop + lift * turn)));
  if (hemMm > 0) for (const k of [1, 0.5]) rows.push(ring.map(({ p, turn }) => vec3(middle.x + (p.x - middle.x) * (1.008 + 0.012 * turn * k), middle.y + (p.y - middle.y) * (1.008 + 0.012 * turn * k), z - hemMm * k)));
  for (let j = 0; j <= 10; j++) {
    const k = 1 - j / 10;
    at(Math.max(0.01, k), sagMm * (1 - k * k), 24 * Math.min(1, k * 1.6) * Math.min(1, (1 - k) * 4 + 0.25));
  }
  return { rows, shade: shadeOf(rows, 30, { ways: "across", hollow: 0.34 }) };
}
