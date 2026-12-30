// The heads a FLOWER AREA is made of by the thousand (EVE-211, ./flower-area.ts): each reads as its
// flower for a tenth of what the plant's own model costs. A ball of a head was a pink pebble seen from the
// door (2026-12-30): what makes a mophead one is its FLORETS, each lit its own way, and the dark between.
// In a unit frame opening up +z, sized by ./flowers.ts bloomMesh. Shade is in the vertex colours.
import type { BloomMesh } from "./petals";

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
type P3 = [number, number, number];

function vertex(m: BloomMesh, p: P3, shade: number): number {
  m.positions.push(...p);
  m.colours.push(shade, shade, shade);
  return m.positions.length / 3 - 1;
}

/** Two directions square to `n`, turned by `turn`. */
function across(n: P3, turn: number): [P3, P3] {
  const a: P3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u: P3 = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]];
  const l = Math.hypot(...u);
  const e: P3 = [u[0] / l, u[1] / l, u[2] / l];
  const f: P3 = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return [
    [e[0] * c + f[0] * s, e[1] * c + f[1] * s, e[2] * c + f[2] * s],
    [f[0] * c - e[0] * s, f[1] * c - e[1] * s, f[2] * c - e[2] * s],
  ];
}

/** A floret of four sepals about `at`, facing `n`: its eye darker than its tips. 4 triangles. */
function floret(m: BloomMesh, at: P3, n: P3, size: number, turn: number, shade: number): void {
  const [u, v] = across(n, turn);
  const eye = vertex(m, [at[0] - n[0] * size * 0.25, at[1] - n[1] * size * 0.25, at[2] - n[2] * size * 0.25], shade * 0.7);
  const tips = [[1.12, 0], [0, 0.86], [-1, 0], [0, -0.92]].map(([a, b]) => vertex(m, [at[0] + (u[0] * a + v[0] * b) * size, at[1] + (u[1] * a + v[1] * b) * size, at[2] + (u[2] * a + v[2] * b) * size], shade));
  tips.forEach((t, i) => m.indices.push(eye, t, tips[(i + 1) % 4]));
}

/** A mophead: a dome drawn in under its widest, a little lumpy; the florets are its surface's own
 *  (MaterialKind "florets"), so near and far are one flower. `far`: 24 triangles, else 154. */
export function mopInto(m: BloomMesh, rnd: () => number, far: boolean): void {
  const n = far ? 8 : 14;
  // Each ring by its angle from the top.
  const rings = far ? [0.95, 1.9] : [0.36, 0.72, 1.08, 1.44, 1.8, 2.15];
  let above = [vertex(m, [0, 0, 0.86], 1)];
  rings.forEach((t, k) => {
    const shade = 0.5 + 0.5 * Math.min(1, Math.max(0, (Math.cos(t) + 0.75) / 1.2));
    const ring = Array.from({ length: n }, (_, i) => {
      const a = ((i + (k % 2) / 2) / n) * Math.PI * 2;
      const out = far ? 1 : 0.95 + rnd() * 0.09;
      return vertex(m, [Math.sin(t) * Math.cos(a) * out, Math.sin(t) * Math.sin(a) * out, Math.cos(t) * 0.86 * out], shade);
    });
    ring.forEach((v, i) => {
      const next = ring[(i + 1) % n];
      if (above.length === 1) return m.indices.push(above[0], v, next);
      // The rings are half a step apart, one way and then the other.
      const [p, q] = [above[i], above[(i + 1) % n]];
      if (k % 2) m.indices.push(p, v, q, v, next, q);
      else m.indices.push(p, v, next, p, next, q);
    });
    above = ring;
  });
}

/** A rose or a peony: broad petals overlapping in rings that open outward round a tight heart, each
 *  ring's foot in the shade of the one inside it. 5 triangles to a petal; `rings` from the heart out. */
export function rosetteInto(m: BloomMesh, rnd: () => number, rings: readonly number[]): void {
  rings.forEach((n, k) => {
    const t = k / (rings.length - 1);
    const [reach, high, foot] = [0.3 + 0.7 * t, 0.6 - 0.26 * t, 0.06 + 0.12 * t];
    const half = (Math.PI / n) * 1.32;
    for (let i = 0; i < n; i++) {
      const a = ((i + k * 0.5) / n) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
      const wave = 0.92 + rnd() * 0.12;
      const at = (r: number, da: number, z: number, shade: number) => vertex(m, [r * Math.cos(a + da), r * Math.sin(a + da), z], shade);
      const base = at(foot, 0, -0.3, 0.42);
      const [l, r] = [-half, half].map((da) => at(reach * 0.72, da, high * 0.5, 0.62 + 0.12 * t));
      const mid = at(reach * 0.74 * wave, 0, high * 0.55, 0.68 + 0.08 * t);
      const [tl, tr] = [-0.5, 0.5].map((da) => at(reach * wave, half * da, high * (1 - 0.35 * t), 1));
      m.indices.push(base, l, mid, base, mid, r, l, tl, mid, mid, tl, tr, mid, tr, r);
    }
  });
}

/** A cloud of small flowers (gypsophila, phlox): florets loose in a dome, air between them. 72 triangles. */
export function cloudInto(m: BloomMesh, rnd: () => number): void {
  for (let i = 0; i < 18; i++) {
    const z = 1 - (1.2 * (i + 0.5)) / 18;
    const [ring, phi, out] = [Math.sqrt(1 - z * z), i * GOLDEN, 0.45 + rnd() * 0.5];
    const d: P3 = [ring * Math.cos(phi), ring * Math.sin(phi), z];
    floret(m, [d[0] * out, d[1] * out, d[2] * out], d, 0.17, rnd() * Math.PI, 0.82 + rnd() * 0.18);
  }
}

/** Any flower from afar: five broad petals round three, dark at the heart and light at the tips, each its
 *  own face so it is lit its own way. A plain dome was a pebble from three metres. 24 triangles. */
export function bumpInto(m: BloomMesh): void {
  for (const [n, reach, high, turn, foot] of [[5, 1, 0.12, 0, 0.62], [3, 0.6, 0.46, 0.5, 0.5]] as const)
    for (let i = 0; i < n; i++) {
      const a = ((i + turn) / n) * Math.PI * 2;
      const half = (Math.PI / n) * (n === 5 ? 1.25 : 1.05);
      const at = (r: number, da: number, z: number, shade: number) => vertex(m, [r * Math.cos(a + da), r * Math.sin(a + da), z], shade);
      const base = at(0.02, 0, -0.1, foot);
      const [l, tl, tr, r] = [at(reach * 0.72, -half, high * 0.7, 0.8), at(reach, -half * 0.45, high, 1), at(reach * 0.96, half * 0.45, high, 0.95), at(reach * 0.72, half, high * 0.7, 0.76)];
      m.indices.push(base, l, tl, base, tl, tr, base, tr, r);
    }
}
