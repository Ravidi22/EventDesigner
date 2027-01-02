// The carved faces of a garden urn: a bearded head crowned with leaves and two rolls of hair, a bound ribbon falling
// beside it, and a heavy garland strung from one head to the next; leaves at the body's foot, and a small frieze over
// its lip. One repeat of the band as a field of heights, modelled as a sculptor would: the whole head in the round
// first, its features set by measure, then the strands.
//
// Every number is a measure in cm on a body whose repeat is REPEAT cm round, taken off one piece: across from the
// head's middle, up from the beard's tip. Pure: no canvas. ./craft-patterns.ts paints it, ./scene-geometry.ts raises it.

import { HEAD } from "./craft-mask-head";

const REPEAT = 81.7;
/** The highest it stands off the body, cm: the tip of the nose. What the field's 1 means. */
export const MASK_TALL = 8.4 / 26;
const TALL = 8.4;
/** Where the beard's tip and the lip lie, cm up the body's own line from its foot. */
const BEARD = 38.9, LIP = 58;
/** The head and its ribbons were measured where they stand, nearer the camera than the body is. */
const RISE = 0.88;

/** From cm on the body to cm on the head as it was measured: its crown leans back, so it was seen shorter than its face. */
const onHead = (h: number): number => (h < 15 * RISE ? h / RISE : 15 + (h - 15 * RISE) / 0.84);

/** From cm round the body to cm across as seen from in front, where the head was measured: its middle stands nearer, and its sides turn away. */
const across = (x: number): number => x * (1.35 - 0.0026 * x * x);

const bump = (d: number): number => Math.exp(-d * d);
const ease = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** The higher of two, run together over `k` cm. */
const over = (a: number, b: number, k: number): number => (a + b + Math.sqrt((a - b) ** 2 + k * k)) / 2;
/** A round back: 1 at 0, 0 at ±1 and past it. */
const dome = (t: number): number => (t * t < 1 ? Math.sqrt(1 - t * t) : 0);
/** A smooth line through points, read at `at`. */
function through(line: readonly (readonly number[])[], at: number): number {
  const n = line.length;
  if (at <= line[0][0]) return line[0][1];
  for (let i = 1; i < n; i++)
    if (at <= line[i][0]) {
      const [x0, y0] = line[i - 1], [x1, y1] = line[i], w = x1 - x0, t = (at - x0) / w;
      const slope = (j: number) => (j <= 0 || j >= n - 1 ? 0 : (line[j + 1][1] - line[j - 1][1]) / (line[j + 1][0] - line[j - 1][0]));
      const [m0, m1] = [(i === 1 ? (y1 - y0) / w : slope(i - 1)) * w, (i === n - 1 ? (y1 - y0) / w : slope(i)) * w];
      return y0 * (1 + 2 * t) * (1 - t) ** 2 + m0 * t * (1 - t) ** 2 + y1 * t * t * (3 - 2 * t) + m1 * t * t * (t - 1);
    }
  return line[n - 1][1];
}
const chance = (k: number): number => {
  const v = Math.sin(k * 127.1 + 3.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Half the head's width, cm, by the height over the beard's tip, without the leaves that stand out of it. */
const HALF = [[0, 2.4], [0.6, 3.7], [1.8, 5.1], [3, 6.3], [4, 7.1], [5.6, 8], [7.5, 8.8], [9.4, 9.4], [10.2, 9.65], [10.8, 9.45], [12.5, 10.05], [13.2, 9.8], [14.9, 10.3], [15.6, 10], [17.3, 10.4], [17.9, 10.15], [18.9, 10.35], [19.8, 9.95], [21.1, 9.8], [22, 9.1], [23, 8.6], [24.5, 8], [27, 7], [30, 6]];
/** How far its middle line stands out, without the nose: seen from the side. */
const SIDE = [[0, 1.5], [0.7, 2.8], [2, 4.1], [4, 5], [5.4, 5.45], [6.6, 5.75], [8, 5.95], [10.2, 6.05], [13, 6.15], [14.9, 6.6], [17, 6.7], [19, 6.4], [22, 5.4], [25, 4.1], [28, 2.8], [30, 1.6]];
/** What stands on the round of the head, cm, by how far from its middle and how high up it: read off ./craft-mask-head.ts. */
let worked: Float32Array | null = null;
function detail(a: number, v: number): number {
  worked ??= Float32Array.from(atob(HEAD.data), (c) => HEAD.low + (c.charCodeAt(0) / 255) * (HEAD.high - HEAD.low));
  const [x, y] = [Math.min(HEAD.cols - 1.001, a / HEAD.step), Math.min(HEAD.rows - 1.001, Math.max(0, v / HEAD.step))], [i, j] = [Math.floor(x), Math.floor(y)], [p, q] = [x - i, y - j];
  const at = (m: number, n: number) => worked![n * HEAD.cols + m];
  return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q;
}

/** The head's height over the body, cm: `a` from its middle either way, `v` up from the beard's tip. */
function head(x: number, up: number): number {
  // The beard turns under, so seen from in front it is shorter than it is: it was measured from in front.
  const a = Math.abs(x), v = up < 8 ? 8 - (8 - up) / 1.42 : up;
  if (v < -0.9 || v > 31 || a > 11) return 0;
  // The round ends of the beard's locks are its edge.
  const lock = Math.atan2(a, 6.3 - v) / 0.235 + 0.5, k = Math.floor(lock), from = v + (1 - ease(3, 5.4, v)) * (0.5 + 0.35 * chance(k + 30)) * (Math.max(0, Math.cos(Math.PI * (lock - k - 0.5))) ** 0.6 - 0.8);
  if (from < 0) return 0;
  const t = a / through(HALF, from), crown = ease(23.25, 23.45, v), bound = crown * roll(a, v);
  if (t >= 1) return bound;
  // The head in the round: full across the cheeks, turning back to a rim that stands clear of the body.
  const middle = through(SIDE, v), rim = Math.min(middle * 0.45, 2.4) * (1 - ease(21.5, 25.5, v));
  let z = rim + (middle - rim) * (1 - t ** 3.4) ** 0.8 + detail(a, v) * (1 - crown) - (0.35 + 0.4 * ease(0.7, 1.5, a)) * crown - 0.25 * ease(23, 25, v);
  // The small fan between the rolls.
  const high = Math.hypot(a, v - 22.9);
  if (v > 23.3 && a < 2.2) {
    const ray = Math.atan2(a, v - 22.9);
    z += (1 - ease(2.6, 3.2, high)) * (1 - ease(1.1, 1.5, ray)) * ease(0.5, 1, high) * (0.16 + 0.22 * Math.cos(ray * 11));
  }
  return Math.max(0, over(z * (1 - ease(26, 30.5, v)), bound, 0.1));
}

/** The two thick rolls of hair drawn up and back over the head, bound in rounds, each ending over the brow in a ball. */
function roll(a: number, v: number): number {
  const q = (a - 4) / 2;
  if (Math.abs(q) >= 1 || v < 22 || v > 31) return 0;
  // A stack of round knobs, each smaller than the one in front of it. The ball in front of them is the head's own (detail).
  const k = Math.round((v - 23.7) / 1.5), one = Math.hypot(q * (1 + 0.035 * k), (v - 23.7 - 1.5 * k) / 1.05), lift = k < 0 || k > 4 ? 0 : 0.95 * dome(one);
  return lift <= 0 ? 0 : through(SIDE, v) * 0.72 + 0.15 + 1.6 * lift * (1 - 0.35 * ease(26, 30, v));
}

/** The ribbon beside the face: bound round and round at its top, then falling flat with one deep fold to two leaves. */
function ribbon(x: number, up: number): number {
  const down = 28 - (28 - up) * 0.928, v = down + 1.1 * (1 - ease(10, 16, down));
  if (v < 2 || v > 28) return 0;
  const mid = through([[2, 11.9], [5, 12.1], [9, 12.4], [14, 12.8], [19.5, 13.1], [23, 13.1], [28, 12.3]], v), d = (x - mid) / (0.98 + 0.5 * (1 - ease(9, 13, v)));
  if (v > 19.3) {
    const q = d / through([[19.3, 1.5], [20.6, 1.75], [24, 1.5], [28, 1.3]], v);
    if (Math.abs(q) >= 1) return 0;
    const turn = (v - 19.3 + 0.5 * q) / 1.5, part = turn - Math.floor(turn);
    return 0.7 + 1.75 * dome(q) * (0.76 + 0.24 * dome((part - 0.5) * 1.9)) * ease(28, 27, v) * ease(19.2, 19.7, v);
  }
  // Two leaves end it, the upper over the lower; above them the cloth, wide where it is let go.
  const upper = v > 7.2, half = upper ? through([[7.2, 0], [8, 0.75], [9, 1.55], [9.9, 1.95], [10.8, 1.9], [12.2, 1.5], [15, 1.55], [18, 1.75], [19.3, 1.6]], v) : through([[2.2, 0], [3, 0.8], [4, 1.65], [5.1, 2.1], [6.2, 1.95], [7.2, 1.8]], v);
  const q = half > 0.02 ? d / half : 9;
  const low = v <= 9.6 ? (() => { const h2 = through([[2.2, 0], [3, 0.8], [4, 1.65], [5.1, 2.1], [6.2, 1.95], [9.6, 1.6]], v), p = h2 > 0.02 ? d / h2 : 9; return Math.abs(p) >= 1 ? 0 : 0.7 + 0.95 * (1 - p * p) ** 0.5 - 0.5 * bump(d / 0.2) - 0.6 * (1 - Math.abs(p)) * bump((v - 6.1 - 0.4 * Math.abs(p)) / 0.35); })() : 0;
  if (Math.abs(q) >= 1 || !upper) return low;
  const leaf = 1 - ease(10.6, 12, v);
  const z = 1.05 + (0.85 + 0.35 * leaf) * (1 - q ** 4) ** 0.5 - leaf * 0.5 * bump(d / 0.2) - 0.6 * leaf * (1 - Math.abs(q)) * bump((v - 10.9 - 0.4 * Math.abs(q)) / 0.35);
  // The fold: one edge laid over the other, deep along its right.
  return Math.max(low, z - (1 - leaf) * (0.75 * bump((d - 0.1 - 0.075 * (v - 11)) / 0.15) - 0.25 * bump((d - 0.48 - 0.075 * (v - 11)) / 0.3) + 0.2 * bump((d + 0.5) / 0.6)));
}

/** The garland's middle line from the knot to where it hangs lowest, half way to the next head. */
const HANG = [[15.9, 20.4], [16.1, 16.5], [16.7, 11], [17.6, 6], [19.4, 2], [22.4, -1.6], [26.6, -4.4], [31.5, -6.8], [36.3, -8.2], [41, -8.7]] as const;
const LINE = (() => {
  const out: { x: number; y: number; s: number }[] = [];
  for (let i = 0; i < HANG.length - 1; i++) {
    const [p, q] = [HANG[i], HANG[i + 1]], [o, r] = [HANG[i - 1] ?? p, HANG[i + 2] ?? q];
    for (let k = 0; k < 10; k++) {
      const t = k / 10, c = (j: 0 | 1) => 0.5 * (2 * p[j] + (q[j] - o[j]) * t + (2 * o[j] - 5 * p[j] + 4 * q[j] - r[j]) * t * t + (3 * p[j] - o[j] - 3 * q[j] + r[j]) * t * t * t);
      const [x, y] = [c(0), c(1)], last = out[out.length - 1];
      out.push({ x, y, s: last ? last.s + Math.hypot(x - last.x, y - last.y) : 0 });
    }
  }
  return out;
})();
const LONG = LINE[LINE.length - 1].s;
const alongLine = (s: number) => {
  const i = Math.min(LINE.length - 2, Math.max(0, LINE.findIndex((p) => p.s >= s) - 1)), [p, q] = [LINE[i], LINE[i + 1]], t = (s - p.s) / (q.s - p.s), l = q.s - p.s;
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, dx: (q.x - p.x) / l, dy: (q.y - p.y) / l };
};
/** Where the cloth ends and the flowers begin, and how thick it is along its way (half). */
const BLOOM = 17.5;
const THICK = [[0, 1.6], [3, 1.6], [6, 1.15], [13, 1.7], [BLOOM, 2.4], [BLOOM + 4, 3.5], [LONG - 12, 4], [LONG, 4.2]];
/** What it is bound of: kind, how far along, how far to its side, how big. */
type Bloom = { kind: "daisy" | "rose" | "fruit" | "leaf"; s: number; off: number; r: number; turn: number };
const BLOOMS: Bloom[] = (() => {
  const out: Bloom[] = [], laid = (b: Bloom) => out.every((o) => Math.hypot(o.s - b.s, o.off - b.off) > (o.r + b.r) * 0.72);
  const sizes = [["daisy", 2.3, 5], ["rose", 2.1, 16], ["fruit", 1.6, 14], ["rose", 1.5, 40], ["fruit", 1.4, 50], ["fruit", 0.95, 160]] as const;
  let k = 0;
  for (const [kind, r, tries] of sizes)
    for (let i = 0; i < tries; i++, k += 5) {
      const s = BLOOM + 0.5 + chance(k) * (LONG - BLOOM), room = Math.max(0, through(THICK, s) - r * 0.8), b: Bloom = { kind, s, off: (chance(k + 1) * 2 - 1) * room, r: r * (0.88 + 0.24 * chance(k + 2)), turn: chance(k + 3) * 6.28 };
      if (laid(b)) out.push(b);
    }
  // Leaves come out from under them, past the edge.
  for (let s = BLOOM - 1, i = 0; s < LONG; s += 1.25, i++) out.unshift({ kind: "leaf", s, off: (i % 2 ? 1 : -1) * through(THICK, s) * 0.55, r: 1.6 + 0.4 * chance(i + 700), turn: (i % 2 ? 1 : -1) * (0.9 + 0.5 * chance(i + 800)) });
  return out;
})();
function bloom(b: Bloom, px: number, py: number, seed: number): number {
  const d = Math.hypot(px, py), turn = Math.atan2(py, px) + b.turn, w = d / b.r;
  if (b.kind === "leaf") {
    const [c, e] = [Math.cos(b.turn), Math.sin(b.turn)], l = (px * c + py * e) / b.r, q = (py * c - px * e) / b.r, wide = 0.62 * Math.sqrt(Math.max(0, 1 - l * l)) * (1 - 0.2 * l);
    return wide > 0.01 && Math.abs(q) < wide ? 1.25 + 0.6 * dome(q / wide) - 0.22 * bump(q / 0.06) - 0.55 * l * l : 0;
  }
  if (w >= 1) return 0;
  const tip = 1 + 0.28 * ((px * Math.cos(b.turn) + py * Math.sin(b.turn)) / b.r);
  if (b.kind === "fruit") return 1.5 + b.r * 1.25 * dome(w) - 0.35 * bump(w / 0.2);
  const petals = b.kind === "daisy" ? 12 : 5, one = Math.abs(Math.cos((turn * petals) / 2)), reach = b.kind === "daisy" ? 0.8 + 0.2 * one ** 0.5 : 0.72 + 0.28 * one ** 0.6;
  if (w > reach) return 0;
  const cup = b.kind === "daisy" ? 0.55 * ease(0.1, 0.75, w) : 0.5 * ease(0.15, 0.7, w), heart = dome(w / (b.kind === "daisy" ? 0.24 : 0.28));
  return (1.75 + 0.5 * chance(seed)) * tip * (1 - 0.12 * w) + (cup + 0.28) * (0.35 + 0.65 * one ** 0.7) * (1 - 0.35 * ease(0.8, 1, w / reach)) + 0.55 * heart;
}

/** A broad leaf standing on the body's foot, its lobes spread like a hand and their ends curled out. Shares of cm there. */
function footLeaf(px: number, v: number): number {
  let z = 0;
  for (let k = -4; k <= 4; k++) {
    const n = Math.abs(k), lean = k * 0.27, root = [k * 0.14, 0.5 + 0.28 * (4 - n) * 0.6], long = [7.1, 6.5, 5.6, 4.5, 3.3][n], [c, e] = [Math.sin(lean), Math.cos(lean)];
    const [l, q] = [(px - root[0]) * c + (v - root[1]) * e, (px - root[0]) * e - (v - root[1]) * c];
    const w = l / long;
    if (w <= 0 || w >= 1) continue;
    const wide = (0.5 + 1 * w) * (w > 0.8 ? dome((w - 0.8) / 0.2) : 1), s = q / Math.max(0.01, wide);
    if (Math.abs(s) >= 1) continue;
    const own = 0.28 + 0.42 * (1 - s ** 4) ** 0.5 - 0.22 * bump(q / 0.13) * (1 - ease(0.72, 0.85, w)) + 0.75 * ease(0.5, 0.86, w) * (1 - s * s) - 0.02 * n;
    z = z ? over(z, own, 0.06) : own;
  }
  const stem = dome(px / 0.42) * ease(0, 0.4, v) * (1 - ease(4.5, 6.4, v));
  return Math.max(z * ease(0, 0.8, v), 1.05 * stem);
}

/** The lip, a thin round edge; over it a frieze of small leaves, two and two, their points down. */
function frieze(x: number, v: number): number {
  const lip = 1.05 * dome((v - LIP) / 0.62), up = v - LIP - 0.7;
  if (up < 0 || up > 4.4) return lip;
  const unit = REPEAT / 11, u = (((x / unit) % 1) + 1) % 1, p = Math.abs(u - 0.5) * 2, tip = 1.5 * Math.abs(((p * 2) % 1) - 0.5) * 2 * 0.55;
  if (up < tip) return lip;
  const rib = Math.abs(Math.sin(p * Math.PI * 1.5 + up * 0.35));
  return Math.max(lip, (0.22 + 0.34 * rib) * (1 - ease(3.4, 4.3, up + 0.9 * p * p)) * ease(tip, tip + 0.25, up));
}

/** The field, `n` × `n`, its first row the TOP of the band. Every height is 0…1. */
export function maskField(n: number): Float32Array {
  const f = new Float32Array(n * n), cm = REPEAT / n;
  const lay = (x0: number, x1: number, v0: number, v1: number, z: (x: number, v: number) => number) => {
    for (let j = Math.max(0, Math.floor(n - v1 / cm)); j <= Math.min(n - 1, Math.ceil(n - v0 / cm)); j++)
      for (let i = Math.floor((x0 + REPEAT / 2) / cm); i <= Math.ceil((x1 + REPEAT / 2) / cm); i++) {
        const k = j * n + (((i % n) + n) % n), h = z(i * cm - REPEAT / 2, (n - j) * cm) / TALL;
        if (h > f[k]) f[k] = h;
      }
  };
  lay(-REPEAT / 2, REPEAT / 2 - cm, LIP - 0.7, LIP + 5.2, frieze);
  // The body is narrower at its foot than the field is measured at, so a leaf there is drawn that much wider.
  for (let k = 0; k < 5; k++) lay((k - 2) * (REPEAT / 5) - 9, (k - 2) * (REPEAT / 5) + 9, 0.6, 15, (x, v) => footLeaf((x - (k - 2) * (REPEAT / 5)) * 0.46, (v - 0.8) / 1.75));
  for (const s of [1, -1]) {
    for (let d = 0; d < BLOOM + 3; d += 0.04) {
      const p = alongLine(d), r = through(THICK, d) * (1 - 0.6 * ease(BLOOM, BLOOM + 3, d)), knot = ease(3.4, 1.2, d);
      lay(s * p.x - r, s * p.x + r, BEARD + p.y - r, BEARD + p.y + r, (x, v) => {
        const [px, py] = [(x - s * p.x) * s, v - BEARD - p.y], q = Math.hypot(px, py) / r, side = px * p.dy - py * p.dx;
        return q >= 1 ? 0 : 0.3 + (1.45 + 0.55 * knot) * dome(q) - (1 - knot) * (0.55 * bump((side + 0.55) / 0.14) + 0.3 * bump((side - 0.35) / 0.2)) - 0.35 * knot * (0.5 + 0.5 * Math.cos(d * 4.4));
      });
    }
    // The bed the flowers lie in, then each of them.
    for (let d = BLOOM; d <= LONG; d += 0.6) {
      const p = alongLine(d), r = through(THICK, d);
      lay(s * p.x - r, s * p.x + r, BEARD + p.y - r, BEARD + p.y + r, (x, v) => 1.75 * dome(Math.hypot(x - s * p.x, v - BEARD - p.y) / r));
    }
    BLOOMS.forEach((b, i) => {
      const p = alongLine(Math.min(LONG, b.s)), [x0, y0] = [s * (p.x - p.dy * b.off), BEARD + p.y + p.dx * b.off], own = s > 0 ? { ...b } : { ...b, turn: Math.PI - b.turn };
      const high = 1 - 0.3 * (b.off / through(THICK, b.s)) ** 2;
      if (b.kind === "leaf") own.turn = s > 0 ? Math.atan2(p.dy, p.dx) + b.turn : Math.PI - Math.atan2(p.dy, p.dx) - b.turn;
      lay(x0 - b.r, x0 + b.r, y0 - b.r, y0 + b.r, (x, v) => high * bloom(own, x - x0, v - y0, i));
    });
    lay(s > 0 ? 6.5 : -15, s > 0 ? 15 : -6.5, BEARD - 1.5, BEARD + 26, (x, v) => ribbon((x * s) / 0.82, onHead(v - BEARD)));
  }
  lay(-9.8, 9.8, BEARD - 4.5, BEARD + 29, (x, v) => head(across(x), onHead(v - BEARD)));
  // Cast and weathered: every edge a little rounded.
  return softened(f, n, 0.1);
}

/** The field with everything finer than `cm` taken out of it: the mean of the square round each point, twice. */
export function softened(f: Float32Array, n: number, cm: number): Float32Array {
  const r = Math.max(1, Math.round((cm * n) / REPEAT)), side = 2 * r + 1;
  let from = f;
  for (let pass = 0; pass < 2; pass++)
    for (const down of [false, true]) {
      const to = new Float32Array(n * n);
      for (let line = 0; line < n; line++) {
        const at = (k: number) => (down ? from[Math.min(n - 1, Math.max(0, k)) * n + line] : from[line * n + ((k + n) % n)]);
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += at(k);
        for (let k = 0; k < n; k++) {
          to[down ? k * n + line : line * n + k] = sum / side;
          sum += at(k + r + 1) - at(k - r);
        }
      }
      from = to;
    }
  return from;
}

/** What the body's mesh is too coarse to hold, as the slope it gives the surface, and how far each point is closed in
 *  (below 0) or stands free (over it), cm. Both read by ./craft-patterns.ts. */
export function maskDetail(): { n: number; fine: Float32Array; open: Float32Array } {
  const f = field(), mesh = block(), round = softened(f, FIELD, 0.8);
  // On a steep wall the mesh's own slope says enough, and a second one laid on it would show its rows.
  const calm = (k: number) => {
    const g = ((mesh[k + 1] ?? mesh[k]) - (mesh[k - 1] ?? mesh[k])) ** 2 + ((mesh[k + FIELD] ?? mesh[k]) - (mesh[k - FIELD] ?? mesh[k])) ** 2;
    return 1 / (1 + 0.15 * g * ((TALL * FIELD) / (2 * REPEAT)) ** 2);
  };
  return { n: FIELD, fine: f.map((v, k) => (v - mesh[k]) * TALL * calm(k)), open: f.map((v, k) => (v - round[k]) * TALL) };
}

let shared: Float32Array | null = null;
const FIELD = 1536;
const field = (): Float32Array => (shared ??= maskField(FIELD));
/** The same as the body's mesh can hold it: an edge finer than its columns would break into teeth. */
let blocked: Float32Array | null = null;
const MESH_CM = 0.26;
const block = (): Float32Array => (blocked ??= softened(field(), FIELD, MESH_CM));
/** The height at (x, y), shares of the repeat, y up from its foot: what ./scene-geometry.ts raises the body by. */
export function maskHeight(x: number, y: number): number {
  if (y < 0 || y > 1) return 0;
  const f = block();
  const [px, py] = [(((x % 1) + 1) % 1) * FIELD, Math.min(FIELD - 1.001, (1 - y) * FIELD)];
  const [i, j] = [Math.floor(px), Math.max(0, Math.floor(py))], [u, v] = [px - i, Math.max(0, py - j)];
  const at = (a: number, b: number) => f[Math.min(FIELD - 1, b) * FIELD + (a % FIELD)];
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

/** Where the body's columns and rows stand, 0…1 of a repeat: close together across a face, wider along a garland. */
const steps = (spans: [number, number, number][]): number[] => spans.flatMap(([a, b, n]) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n));
export const MASK_COLS = [...steps([[0, 0.27, 32], [0.27, 0.385, 30], [0.385, 0.615, 62], [0.615, 0.73, 30], [0.73, 1, 32]])];
export const MASK_ROWS = [...steps([[0, 0.19, 30], [0.19, 0.28, 6], [0.28, 0.42, 14], [0.42, 0.79, 96], [0.79, 0.87, 5], [0.87, 1, 2]]), 1];

/** How bright each point of the field stands: lit from above its left shoulder, and darkest where it is closed in. 0…1, 0.5 = the plain ground. */
export function maskLight(f: Float32Array, n: number, deep = 0.085): Float32Array {
  const at = (i: number, j: number) => f[Math.min(n - 1, Math.max(0, j)) * n + (((i % n) + n) % n)];
  const out = new Float32Array(n * n);
  const wide = Math.max(2, Math.round(n / 70));
  const RING = Array.from({ length: 12 }, (_, k) => [Math.round(Math.cos((k * Math.PI) / 6) * wide * (k % 2 ? 1 : 0.5)), Math.round(Math.sin((k * Math.PI) / 6) * wide * (k % 2 ? 1 : 0.5))]);
  const L = [-0.42, -0.62, 0.66];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const gx = ((at(i + 1, j) - at(i - 1, j)) / 2) * n * deep, gy = ((at(i, j + 1) - at(i, j - 1)) / 2) * n * deep;
      const len = Math.hypot(gx, gy, 1);
      const lit = Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) / len);
      const here = at(i, j);
      const shut = RING.reduce((sum, [a, b]) => sum + Math.max(0, at(i + a, j + b) - here), 0) / RING.length;
      out[j * n + i] = Math.min(1, Math.max(0, 0.5 + (lit - L[2]) * 0.62 - shut * 1.9));
    }
  return out;
}
