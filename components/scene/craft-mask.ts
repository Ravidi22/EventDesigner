// The carved faces of a garden urn: a bearded head, hair in curls over its brow, a cloth knotted at each of its temples and
// a garland of leaves and fruit strung from one head to the next. One repeat of a band, as a field of heights,
// modelled as a sculptor would block it: the head first, its planes on it, then the strands.
//
// Pure: no canvas. ./craft-patterns.ts paints it. Heights are in shares of the repeat.

const bump = (d: number): number => Math.exp(-d * d);
const ease = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Half the head's width at height w, its widest = 1: full at the temples, narrowing through the cheeks into the beard. */
const OUTLINE = [[0, 0], [0.01, 0.2], [0.03, 0.34], [0.07, 0.47], [0.14, 0.62], [0.23, 0.76], [0.32, 0.88], [0.45, 0.975], [0.6, 1], [0.76, 0.95], [0.9, 0.8], [1, 0.62], [1.04, 0.5]];
function through(line: readonly (readonly number[])[], at: number): number {
  if (at <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++)
    if (at <= line[i][0]) return line[i - 1][1] + ((line[i][1] - line[i - 1][1]) * (at - line[i - 1][0])) / (line[i][0] - line[i - 1][0]);
  return line[line.length - 1][1];
}

/** How a unit across the head (half its width) measures against a unit up it (its height). */
const SQUAT = 0.38;
/** A rounded swell 0…1…0 over one turn of t. */
const swell = (t: number): number => Math.sqrt(Math.abs(Math.sin(Math.PI * t)));

/** The head at (u, w): u across it, −1…1 at its temples; w up it, 0 at the beard's tip, 1 at the top of the hair. */
function head(u: number, w: number): number {
  const a = Math.abs(u), x = a * SQUAT;
  if (w < -0.02 || w > 1.06) return 0;
  // The beard fans out from under the lip: its edge is the ends of its locks.
  const turn = Math.atan2(x, Math.max(1e-4, 0.235 - w)), lock = swell((turn / Math.PI) * 17 + 0.5);
  // The sides are leaves laid one over another, swept up and back: their tips notch the outline.
  const sweep = (w + 0.02 * Math.sin(w * 31) - 0.3 * (a - 0.6)) / 0.092, leaf = sweep - Math.floor(sweep);
  const sides = ease(0.27, 0.34, w) * (1 - ease(0.84, 0.9, w));
  const half = through(OUTLINE, w - (w < 0.2 ? 0.016 * (1 - lock) * (1 - w / 0.2) : 0)) * (1 + 0.085 * (leaf - 0.5) * sides);
  const roll = rolls(a, w);
  if (half <= 0 || a >= half) return roll;
  const g = (cx: number, cy: number, rx: number, ry: number) => bump((a - cx) / rx) * bump((w - cy) / ry);
  // The head as one egg: its edge turns back steeply, its middle stands forward.
  let z = 0.5 * (1 - (a / half) ** 2.8) ** 0.5;
  // The face is a smooth mask inside the hair: nearly flat across the cheeks, falling away at the temples.
  const face = 1 - ease(0.6, 0.7, a);
  z += 0.05 * face * ease(0.2, 0.3, w);
  // The brow: one clean shelf over each eye, nearly straight; the forehead above it is round.
  const over = ease(0.06, 0.2, a) * (1 - ease(0.58, 0.68, a)), edge = 0.572 + 0.026 * Math.max(0, 1 - ((a - 0.4) / 0.36) ** 2);
  z += 0.06 * face * ease(edge - 0.01, edge + 0.014, w) * (1 - ease(0.61, 0.76, w)) * (0.25 + 0.75 * over);
  z -= 0.11 * over * ease(0.45, 0.55, w) * (1 - ease(edge - 0.01, edge + 0.014, w));
  // The eye, level and heavy-lidded: a smooth almond, a fine line cut round it, a lid above and below.
  const ex = (a - 0.37) / 0.185;
  if (Math.abs(ex) < 1.25) {
    const ey = w - 0.522 - 0.006 * ex, open = 0.0245 * Math.max(0, 1 - ex * ex) ** 0.8, ends = Math.max(0, 1 - (ex / 1.22) ** 4);
    if (Math.abs(ey) < open) z += 0.045 * Math.sqrt(1 - (ey / open) ** 2);
    z -= ends * 0.05 * (bump((ey - open - 0.002) / 0.0045) + 0.8 * bump((ey + open + 0.002) / 0.0045));
    z += ends * (0.05 * bump((ey - open - 0.014) / 0.008) + 0.03 * bump((ey + open + 0.014) / 0.009));
  }
  // Under the eye a soft plane, the cheekbone, and the hollow below it.
  z += 0.06 * g(0.44, 0.41, 0.17, 0.055) - 0.045 * g(0.42, 0.315, 0.12, 0.035) - 0.03 * g(0.2, 0.47, 0.07, 0.05);
  // The nose: long and straight, narrow between the eyes, round-tipped, its wings close to it; cut under.
  if (w > 0.3 && w < 0.66) {
    const t = ease(0.6, 0.35, w), wide = 0.08 + 0.1 * t + 0.03 * bump((w - 0.36) / 0.035);
    z += (0.07 + 0.19 * t) * (1 - (0.25 * ease(0, wide * 0.6, a) + 0.75 * ease(wide * 0.45, wide * 1.3, a))) * ease(0.312, 0.35, w) * (1 - ease(0.585, 0.64, w));
    z += 0.095 * g(0.17, 0.35, 0.055, 0.021);
  }
  z -= 0.07 * g(0, 0.314, 0.17, 0.011);
  // The mouth: a wide, closed, level line; the lower lip full, a hollow under it.
  const bend = w - 0.005 * Math.cos(a * 11) * (1 - ease(0.1, 0.34, a)) - 0.09 * a * a;
  z += (1 - ease(0.26, 0.4, a)) * (0.075 * bump((bend - 0.283) / 0.012) + 0.12 * bump((bend - 0.24) / 0.021) * (1 - 0.5 * ease(0.1, 0.34, a)) - 0.1 * bump((bend - 0.264) / 0.007) - 0.05 * bump((bend - 0.203) / 0.01));
  // The moustache: arched from under the nose, out and down round the mouth into the beard, combed.
  const line = 0.316 - 0.01 * a - 0.24 * a * a, tache = bump((w - line) / (0.014 + 0.02 * a)) * (1 - ease(0.62, 0.74, a)) * ease(0.02, 0.1, a);
  z += tache * (0.07 + 0.016 * Math.sin(a * 58 - w * 40));
  // The beard: many narrow locks, each round, deepest at their tips.
  const far = Math.hypot(x, w - 0.235), beard = ease(0.045, 0.09, far) * ease(0.3, 0.16, w + 0.16 * Math.max(0, a - 0.3)) * (1 - 0.7 * tache);
  z += beard * (0.02 + 0.095 * (lock - 0.55) * ease(0.04, 0.15, far));
  z += 0.06 * bump((far - 0.15) / 0.07) * beard;
  // The leaves at the sides: each rises to its lower edge and breaks off there in a thin dark cut.
  const side = ease(0.64, 0.74, a) * sides;
  z += side * (0.09 * swell(0.06 + leaf * 0.9) - 0.03 - 0.1 * bump((leaf - 0.02) / 0.05) * ease(0.72, 0.8, a));
  // The hair comes on to the forehead in broad round scallops; between them the forehead runs up in points.
  const hair = ease(hairline(a) - 0.005, hairline(a) + 0.009, w);
  z += hair * (0.05 + 0.02 * Math.sin((w - hairline(a)) * 95) - 0.02);
  // Between the two rolls, a small fan.
  if (w > 0.84 && a < 0.2) z += 0.05 * ease(0.84, 0.88, w) * (0.5 + 0.5 * Math.cos((Math.atan2(x, w - 0.83) / Math.PI) * 26));
  return Math.max(0.02, z, roll);
}

/** How low the hair comes at `a`: a small lock in the middle, a broad one over each eye, between them the forehead
 *  running up in points. */
function hairline(a: number): number {
  const lock = (mid: number, half: number, low: number) => (Math.abs(a - mid) < half ? 0.82 - (0.82 - low) * (1 - (Math.abs(a - mid) / half) ** 1.7) : 1);
  return Math.min(0.82, lock(0, 0.1, 0.735), lock(0.19, 0.1, 0.765), lock(0.44, 0.23, 0.69), lock(0.7, 0.1, 0.75));
}
/** The two thick rolls of hair drawn up either side of the parting, bound round and round. */
function rolls(a: number, w: number): number {
  const q = 1 - ((a - 0.37) / 0.165) ** 2;
  if (q <= 0 || w < 0.75) return 0;
  const end = w < 0.815 ? Math.sqrt(Math.max(0, 1 - ((0.815 - w) / 0.058) ** 2 - ((a - 0.37) / 0.165) ** 2)) / Math.sqrt(q) : 1;
  return end <= 0 ? 0 : (0.46 + 0.36 * Math.sqrt(q)) * (0.45 + 0.55 * end) * (w < 0.815 ? 1 : 0.9 + 0.1 * swell((w - 0.815) / 0.052));
}

/** The head's place in the repeat: its middle, its top, its height and half its width. */
const HEAD = { x: 0.5, top: 0.715, tall: 0.318, half: 0.122 };
/** Where a knot holds the cloth and the garland, off the head's middle. */
const KNOT = { dx: 0.161, y: 0.685 };

/** The cloth that falls from a knot beside the face: w up it, 0 at its point. */
const TAIL = [[0, 0], [0.02, 0.008], [0.08, 0.023], [0.15, 0.033], [0.2, 0.031], [0.25, 0.019], [0.28, 0.022], [0.34, 0.029], [0.41, 0.025], [0.5, 0.0195], [0.78, 0.022], [0.8, 0.022]];
function tail(px: number, w: number): number {
  if (w < 0 || w > 1) return 0;
  if (w > 0.79) {
    // The knot: bound three times round, its top open like a cup.
    const q = 1 - (px / (0.025 + 0.004 * ease(0.9, 1, w))) ** 2;
    return q <= 0 ? 0 : (0.16 + 0.34 * Math.sqrt(q)) * (0.84 + 0.16 * swell((w - 0.79) / 0.07)) * ease(1, 0.985, w);
  }
  const half = through(TAIL, w), x = Math.abs(px) / Math.max(1e-5, half);
  if (x >= 1) return 0;
  // Two leaves end it, the upper lying over the lower: a lip where the one stops, a crease down the whole.
  const lip = w < 0.262 ? 0.02 : 0.08, under = bump((w - 0.262 - 0.05 * x) / 0.01);
  return Math.max(0.03, 0.14 + lip + 0.2 * Math.sqrt(1 - x ** 2.6) - 0.12 * bump(px / 0.0022) - 0.1 * under);
}

/** A palmette at the body's foot: lobes fanned about a stem, each ending in a round drop. */
function palmette(px: number, py: number): number {
  let z = 0;
  for (let k = -4; k <= 4; k++) {
    const lean = k * 0.27, long = 0.108 - 0.0105 * Math.abs(k) ** 1.25, [c, d] = [Math.sin(lean), Math.cos(lean)];
    const root = [0.006 * k, 0.006 * Math.abs(k)];
    const [l, q] = [(px - root[0]) * c + (py - root[1]) * d, (px - root[0]) * d - (py - root[1]) * c];
    if (l > 0 && l < long) {
      const wide = 0.0035 + 0.0075 * (l / long), v = 1 - (q / wide) ** 2;
      if (v > 0) z = Math.max(z, 0.1 + 0.12 * Math.sqrt(v) * ease(0, 0.03, l) - 0.05 * bump(q / 0.0018));
    }
    const drop = 1 - ((l - long) ** 2 + q * q) / (k ? 0.0108 : 0.014) ** 2;
    if (drop > 0) z = Math.max(z, 0.16 + 0.2 * Math.sqrt(drop));
  }
  return z;
}

/** Cast and weathered: every edge a little rounded, so none of them breaks into steps. */
function worn(f: Float32Array, n: number): Float32Array {
  const r = Math.max(1, Math.round(n / 500)), side = 2 * r + 1;
  let from = f;
  for (let pass = 0; pass < 2; pass++)
    for (const down of [false, true]) {
      const to = new Float32Array(n * n);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          let sum = 0;
          for (let k = -r; k <= r; k++) sum += down ? from[Math.min(n - 1, Math.max(0, j + k)) * n + i] : from[j * n + ((i + k + n) % n)];
          to[j * n + i] = sum / side;
        }
      from = to;
    }
  return from;
}

/** The field, `n` × `n`, its first row the TOP of the band. Every height is 0…1. */
export function maskField(n: number): Float32Array {
  const f = new Float32Array(n * n);
  const raise = (x: number, y: number, r: number, z: (px: number, py: number) => number) => {
    for (let j = Math.max(0, Math.floor((1 - y - r) * n)); j <= Math.min(n - 1, Math.ceil((1 - y + r) * n)); j++)
      for (let i = Math.floor((x - r) * n); i <= Math.ceil((x + r) * n); i++) {
        const k = j * n + (((i % n) + n) % n);
        f[k] = Math.max(f[k], z(i / n - x, 1 - j / n - y));
      }
  };
  // The garland: a narrow cloth down from the knot, and where it hangs lowest a heavy bunch of leaves and fruit.
  const from = { x: KNOT.dx, y: KNOT.y - 0.01 }, to = { x: 0.5, y: 0.3 };
  const hang = (t: number): [number, number] => [from.x + (to.x - from.x) * t ** 1.15, to.y + (from.y - to.y) * (1 - Math.sin((t * Math.PI) / 2)) ** 1.1];
  const rnd = (k: number) => { const v = Math.sin(k * 127.1 + 3.7) * 43758.5; return v - Math.floor(v); };
  for (const s of [1, -1]) {
    for (let k = 0; k <= 60; k++) {
      const [hx, hy] = hang((k / 60) * 0.42), r = 0.0135 + 0.006 * (k / 60);
      raise(HEAD.x + s * hx, hy, r, (px, py) => {
        const q = 1 - (px * px + py * py) / (r * r);
        return q <= 0 ? 0 : 0.12 + 0.2 * Math.sqrt(q) - 0.08 * bump((px * 0.9 + s * py * 0.35) / 0.0025);
      });
    }
    for (let k = 0; k < 46; k++) {
      const t = 0.36 + 0.64 * ((k + 0.5) / 46), heavy = 0.55 + 0.45 * ease(0.36, 0.7, t), [hx, hy] = hang(t);
      const off = (rnd(k) - 0.5) * 0.1 * heavy, x = HEAD.x + s * (hx + 0.45 * off), y = hy + off;
      if (k % 3) {
        // A leaf: pointed, lobed, its rib cut in.
        const turn = Math.atan2(off, 0.03) * 0.7 + (rnd(k + 90) - 0.5) * 1.6 - 0.9, len = 0.03 + 0.014 * rnd(k + 40), [c, d] = [Math.cos(turn) * s, Math.sin(turn)];
        raise(x + c * len * 0.5, y + d * len * 0.5, len * 1.1, (px, py) => {
          const l = (px * c + py * d) / len, q = (-px * d + py * c) / len;
          const wide = 0.46 * Math.sqrt(Math.max(0, 1 - l * l)) * (1 - 0.35 * l) * (0.8 + 0.2 * Math.abs(Math.sin(l * 7)));
          const v = wide > 0 ? 1 - (q / wide) ** 2 : 0;
          return v <= 0 ? 0 : heavy * (0.3 + 0.2 * Math.sqrt(v) + 0.1 * rnd(k + 7) - 0.14 * bump(q / 0.07));
        });
      } else {
        const r = (0.015 + 0.01 * rnd(k + 20)) * (0.6 + 0.4 * heavy);
        raise(x, y, r, (px, py) => {
          const q = 1 - (px * px + py * py) / (r * r);
          return q <= 0 ? 0 : heavy * (0.42 + 0.36 * Math.sqrt(q));
        });
      }
    }
  }
  for (const s of [1, -1]) raise(HEAD.x + s * KNOT.dx, KNOT.y - 0.115, 0.18, (px, py) => (Math.abs(px) > 0.036 ? 0 : tail(px, (py + 0.155) / 0.3)));
  // The body is two thirds as wide here as the field is measured at: a leaf is drawn that much wider.
  for (let k = 0; k < 3; k++) raise((k + 0.5) / 3, 0.058, 0.18, (px, py) => palmette(px * 0.56, py * 0.84));
  raise(HEAD.x, HEAD.top - HEAD.tall / 2, HEAD.tall * 0.58, (px, py) => head(px / HEAD.half, (py + HEAD.tall / 2) / HEAD.tall));
  return worn(f, n);
}

let shared: Float32Array | null = null;
const FIELD = 768;
/** The height at (x, y), shares of the repeat, y up from its foot: what ./scene-geometry.ts raises the body by. */
export function maskHeight(x: number, y: number): number {
  if (y < 0 || y > 1) return 0;
  const f = (shared ??= maskField(FIELD));
  const [px, py] = [(((x % 1) + 1) % 1) * FIELD, Math.min(FIELD - 1.001, (1 - y) * FIELD)];
  const [i, j] = [Math.floor(px), Math.max(0, Math.floor(py))], [u, v] = [px - i, Math.max(0, py - j)];
  const at = (a: number, b: number) => f[Math.min(FIELD - 1, b) * FIELD + (a % FIELD)];
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

/** Where the body's columns and rows stand, 0…1 of a repeat: close together across a face, wider along a garland. */
const steps = (spans: [number, number, number][]): number[] => spans.flatMap(([a, b, n]) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n));
export const MASK_COLS = [...steps([[0, 0.3, 20], [0.3, 0.375, 11], [0.375, 0.625, 58], [0.625, 0.7, 11], [0.7, 1, 20]])];
export const MASK_ROWS = [...steps([[0, 0.02, 1], [0.02, 0.17, 24], [0.17, 0.24, 4], [0.24, 0.395, 18], [0.395, 0.73, 70], [0.73, 1, 4]]), 1];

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
