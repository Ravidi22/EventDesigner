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

/** The head at (u, w): u across it, −1…1 at its temples; w up it, 0 at the beard's tip, 1 at the top of the hair. */
function head(u: number, w: number): number {
  const a = Math.abs(u);
  // The mask itself: widest at the cheekbones, narrowing into the beard.
  const half = 0.62 + 0.38 * ease(0.12, 0.5, w) - 0.16 * ease(0.78, 1, w);
  const round = 1 - (a / half) ** 2.6 - Math.max(0, (w - 0.9) / 0.14) ** 2 - Math.max(0, (0.1 - w) / 0.12) ** 2;
  if (round <= 0) return 0;
  let z = 0.56 * Math.sqrt(round);
  const g = (x: number, y: number, rx: number, ry: number) => bump((a - x) / rx) * bump((w - y) / ry);
  // Brow, sockets, the lids over the eyes.
  z += 0.13 * g(0.34, 0.725, 0.24, 0.032) + 0.05 * g(0, 0.76, 0.2, 0.05);
  z -= 0.17 * g(0.36, 0.655, 0.17, 0.036);
  z += 0.12 * g(0.37, 0.65, 0.125, 0.021) - 0.05 * g(0.37, 0.648, 0.13, 0.005) + 0.03 * g(0.37, 0.622, 0.16, 0.009);
  // The nose: a ridge that widens and stands out to its tip, its wings, the shadow under it.
  const t = ease(0.74, 0.535, w) * (1 - ease(0.53, 0.505, w));
  z += (0.1 + 0.2 * t) * (w > 0.5 && w < 0.77 ? 1 : 0) * bump(a / (0.075 + 0.05 * t)) * ease(0.5, 0.535, w) * (1 - ease(0.72, 0.77, w));
  z += 0.09 * g(0.12, 0.535, 0.05, 0.02) - 0.07 * g(0, 0.505, 0.14, 0.012);
  // Cheekbones, and the hollow that runs from the nose round the mouth.
  z += 0.1 * g(0.5, 0.56, 0.2, 0.05) - 0.07 * g(0.34, 0.5, 0.09, 0.05);
  // Lips, parted, between moustache and beard.
  z += 0.08 * g(0, 0.437, 0.15, 0.012) + 0.09 * g(0, 0.4, 0.13, 0.015) - 0.13 * g(0, 0.419, 0.17, 0.007);
  const tache = bump((w - (0.475 - 0.11 * a - 0.1 * a * a)) / 0.024) * ease(0.02, 0.08, a) * (1 - ease(0.42, 0.56, a));
  z += tache * (0.13 + 0.035 * Math.sin(w * 300 + a * 46));
  // The beard: locks that fall and curl inwards at their ends, and the sides of it up to the temples.
  const beard = Math.max(1 - ease(0.33, 0.39, w), ease(0.62, 0.78, a / half) * (1 - ease(0.6, 0.72, w)));
  z += beard * (0.07 + 0.075 * Math.sin(a * 26 + 5.5 * Math.sin(w * 17 + a * 2.2)) * (0.5 + 0.5 * ease(0.02, 0.2, w)));
  // The hair: heavy curls in two rows over the brow.
  const hair = ease(0.8, 0.84, w);
  if (hair > 0) {
    const row = w > 0.915 ? 1 : 0;
    const c = (a * 3.1 + row * 0.5) % 1;
    const r = Math.hypot((c - 0.5) * 0.66, (w - (row ? 0.955 : 0.868)) * 6.4);
    z += hair * (0.16 + 0.11 * Math.cos(Math.min(1, r / 0.34) * Math.PI) + 0.05 * Math.cos(r * 46 + Math.atan2(w - 0.9, c - 0.5)));
  }
  return z;
}

/** The field, `n` × `n`, its first row the TOP of the band. Every height is 0…1. */
export function maskField(n: number): Float32Array {
  const f = new Float32Array(n * n);
  const CX = 0.5, TOP = 0.79, TALL = 0.43, WIDE = 0.125;
  const raise = (x: number, y: number, r: number, z: (px: number, py: number) => number) => {
    for (let j = Math.max(0, Math.floor((1 - y - r) * n)); j <= Math.min(n - 1, Math.ceil((1 - y + r) * n)); j++)
      for (let i = Math.floor((x - r) * n); i <= Math.ceil((x + r) * n); i++) {
        const k = j * n + (((i % n) + n) % n);
        f[k] = Math.max(f[k], z(i / n - x, 1 - j / n - y));
      }
  };
  // The garland: leaves laid outwards along a hanging line, fruit between them, heaviest at its middle.
  for (const s of [1, -1])
    for (let k = 0; k <= 30; k++) {
      const t = k / 30, heavy = 0.55 + 0.45 * Math.sin((t * Math.PI) / 2);
      const x = CX + s * (0.17 + 0.33 * t), y = 0.71 - 0.27 * Math.sin((t * Math.PI) / 2) ** 1.25;
      const along = Math.atan2(-0.27 * Math.cos((t * Math.PI) / 2) * 1.5, 0.33 * s);
      for (const side of [1, -1]) {
        const turn = along + side * (0.75 + 0.3 * Math.sin(k * 2.3)), len = 0.052 * heavy;
        const [c, d] = [Math.cos(turn), Math.sin(turn)];
        raise(x + c * len * 0.62, y + d * len * 0.62, len, (px, py) => {
          const [l, q] = [(px * c + py * d) / len, (-px * d + py * c) / len];
          const body = 1 - (l / 0.95) ** 2 - (q / (0.36 - 0.12 * l + 0.05 * Math.sin(l * 22))) ** 2;
          return body <= 0 ? 0 : heavy * (0.2 + 0.16 * Math.sqrt(body) - 0.07 * bump(q / 0.05));
        });
      }
      const r = (0.016 + 0.007 * ((k * 7) % 3)) * heavy;
      raise(x + 0.011 * Math.sin(k * 4.1) * heavy, y + 0.014 * Math.cos(k * 2.7) * heavy, r, (px, py) => {
        const q = 1 - (px * px + py * py) / (r * r);
        return q <= 0 ? 0 : heavy * (0.3 + 0.28 * Math.sqrt(q) - (k % 3 ? 0 : 0.14 * bump(Math.hypot(px, py) / (r * 0.3))));
      });
    }
  // The cloth knotted at each temple: a loop, and two tails that fall beside the face in folds.
  for (const s of [1, -1])
    raise(CX + s * 0.166, 0.625, 0.2, (px, py) => {
      const w = (py + 0.185) / 0.35;
      if (w < 0 || w > 1) return 0;
      const half = 0.021 + 0.017 * (1 - w) - 0.014 * bump((w - 0.8) / 0.06), x = (px - s * 0.014 * (1 - w) * (1 - w)) / half;
      const q = 1 - x ** 4 - bump(w / 0.03) * 0.6;
      return q <= 0 ? 0 : 0.26 * Math.sqrt(q) + 0.07 * Math.sin(x * 5.4 + 1.2 * Math.sin(w * 9)) + 0.14 * bump((w - 0.8) / 0.05);
    });
  raise(CX, TOP - TALL / 2, 0.235, (px, py) => head(px / WIDE, (py + TALL / 2) / TALL));
  return f;
}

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
