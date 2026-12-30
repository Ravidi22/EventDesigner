// The heads a FLOWER AREA is made of by the thousand (EVE-211, ./flower-area.ts): each reads as its
// flower for a tenth of what the plant's own model costs, because it WEARS a picture of it: a 2×2 atlas
// drawn per colour (components/scene/scene-materials.ts floretAtlas, MaterialKind "florets") of a floret, a
// second one, a patch of many, and a rose from above. What the eye asks of a mophead is a scalloped
// outline of single florets and the dark between them, so near, each floret is a card cut out of it.
// In a unit frame opening up +z, sized by ./flowers.ts bloomMesh. Shade is in the vertex colours.
import type { BloomMesh } from "./petals";

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
type P3 = [number, number, number];
/** The atlas's tiles. */
const PATCH = 2;
const ROSE = 3;

/** A vertex at (`u`, `v`) of `tile`, each −1…1 across it. */
function vertex(m: BloomMesh, p: P3, shade: number, tile: number, u: number, v: number): number {
  m.positions.push(...p);
  m.colours.push(shade, shade, shade);
  (m.uvs ??= []).push((tile % 2) * 0.5 + 0.25 * (u + 1), 0.5 - Math.floor(tile / 2) * 0.5 + 0.25 * (v + 1));
  return m.positions.length / 3 - 1;
}

/** One floret about `at`, facing `n`: a card of the atlas's, `half` from its middle to its edge. 2 triangles. */
function floret(m: BloomMesh, at: P3, n: P3, half: number, turn: number, shade: number, tile: number): void {
  const a: P3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const x: P3 = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]];
  const l = Math.hypot(...x);
  const e: P3 = [x[0] / l, x[1] / l, x[2] / l];
  const f: P3 = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]];
  const [c, s] = [Math.cos(turn) * half, Math.sin(turn) * half];
  const q = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => {
    const [p, r] = [u * c - v * s, u * s + v * c];
    return vertex(m, [at[0] + e[0] * p + f[0] * r, at[1] + e[1] * p + f[1] * r, at[2] + e[2] * p + f[2] * r], shade, tile, u, v);
  });
  m.indices.push(q[0], q[1], q[2], q[0], q[2], q[3]);
}

/** `count` florets evenly over a dome from its top down to `low` (z), each leaning a little its own way. */
function florets(m: BloomMesh, rnd: () => number, count: number, low: number, half: number, outOf: () => number, shadeAt: (z: number) => number): void {
  // No mophead is a ball: a few broad swells of its own, wider than a floret.
  const [p, q] = [rnd() * 6.28, rnd() * 6.28];
  for (let i = 0; i < count; i++) {
    const z = 1 - ((1 - low) * (i + 0.5)) / count;
    const [ring, phi, out] = [Math.sqrt(1 - z * z), i * GOLDEN + (rnd() - 0.5) * 0.25, outOf()];
    const swell = out * (1 + 0.13 * ring * Math.sin(2 * phi + p) + 0.09 * Math.sin(3 * phi + q + 2.4 * z));
    const d: P3 = [ring * Math.cos(phi), ring * Math.sin(phi), z];
    const n: P3 = [d[0] + (rnd() - 0.5) * 0.5, d[1] + (rnd() - 0.5) * 0.5, d[2] + (rnd() - 0.5) * 0.3];
    const l = Math.hypot(...n);
    floret(m, [d[0] * swell, d[1] * swell, d[2] * swell * 0.84], [n[0] / l, n[1] / l, n[2] / l], half * (0.9 + rnd() * 0.2), rnd() * Math.PI, shadeAt(z) * (0.78 + rnd() * 0.22), i % 2);
  }
}

/** Rings of `n` round an axis from a middle point out, `ring` = [how far out, how high, shade]; `lobe` in
 *  each second point. The picture is the atlas's `tile` from above, `spread` of it. */
function dome(m: BloomMesh, n: number, top: readonly [number, number], rings: readonly (readonly [number, number, number])[], lobe: number, tile: number): void {
  let above = [vertex(m, [0, 0, top[0]], top[1], tile, 0, 0)];
  rings.forEach(([out, z, shade], k) => {
    const last = k === rings.length - 1;
    const ring = Array.from({ length: n }, (_, i) => {
      const a = ((i + (k % 2) / 2) / n) * Math.PI * 2;
      const r = i % 2 ? out * (1 - lobe * (last ? 1 : 0.6)) : out;
      // By how far round the dome it is, not how far out, so nothing is drawn out down its side.
      const t = (0.94 * (k + 1)) / rings.length;
      return vertex(m, [r * Math.cos(a), r * Math.sin(a), z], shade, tile, t * Math.cos(a), t * Math.sin(a));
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

/** A mophead: 64 florets over a dark heart, 152 triangles; `far`, one dome in the patch of many, 24;
 *  `low`, one with fewer and broader florets, 72: it lies among the others and has no nearer one. */
export function mopInto(m: BloomMesh, rnd: () => number, as: "near" | "low" | "far"): void {
  if (as === "far") return dome(m, 8, [0.86, 1], [[0.86, 0.42, 0.86], [0.98, -0.3, 0.42]], 0.12, PATCH);
  const low = as === "low";
  dome(m, 8, [0.68, low ? 0.7 : 0.5], [[0.74, 0.3, low ? 0.6 : 0.42], [0.72, -0.42, 0.3]], 0, PATCH);
  florets(m, rnd, low ? 24 : 64, low ? 0.05 : -0.42, low ? 0.29 : 0.235, () => 0.88 + rnd() * 0.14, (z) => 0.55 + 0.45 * Math.min(1, Math.max(0, (z + 0.42) / 0.9)));
}

/** A rose (`full`: a peony, ruffled), seen from above in its picture: a bud in three cups of petals, each
 *  lip standing clear of the one round it and its foot on that one's face, so nothing shows through. 108
 *  triangles, 135; `far`, 24. */
export function roseInto(m: BloomMesh, rnd: () => number, as: "near" | "full" | "far"): void {
  if (as === "far") return dome(m, 8, [0.5, 0.92], [[0.62, 0.4, 0.86], [1, -0.1, 0.62]], 0.14, ROSE);
  const n = as === "full" ? 15 : 12;
  // [lip out, lip up, foot out, foot up, how deep its lobes are]
  const cups = [[1, 0.06, 0.25, -0.46, 0.12], [0.77, 0.32, 0.56, -0.25, 0.1], [0.52, 0.48, 0.6, -0.08, 0.1]] as const;
  cups.forEach(([out, up, foot, down, lobe], k) => {
    const turn = k * 1.1 + rnd() * 0.4;
    const at = (r: number, z: number, shade: number) => Array.from({ length: n }, (_, i) => {
      const a = turn + (i / n) * Math.PI * 2;
      const q = r * (r === out ? 1 - (i % 3 ? 0 : lobe) + (rnd() - 0.5) * (as === "full" ? 0.12 : 0.04) : 1);
      return vertex(m, [q * Math.cos(a), q * Math.sin(a), z + (r === out && i % 3 === 0 ? -0.06 : 0)], shade, ROSE, q * 0.94 * Math.cos(a), q * 0.94 * Math.sin(a));
    });
    const [lip, base] = [at(out, up, 1), at(foot, down, 0.6)];
    lip.forEach((v, i) => m.indices.push(base[i], v, lip[(i + 1) % n], base[i], lip[(i + 1) % n], base[(i + 1) % n]));
  });
  const heart = [vertex(m, [0, 0, 0.52], 0.8, ROSE, 0, 0), ...Array.from({ length: n }, (_, i) => vertex(m, [0.27 * Math.cos((i / n) * Math.PI * 2), 0.27 * Math.sin((i / n) * Math.PI * 2), 0.6], 0.96, ROSE, 0.25 * Math.cos((i / n) * Math.PI * 2), 0.25 * Math.sin((i / n) * Math.PI * 2)))];
  const foot = Array.from({ length: n }, (_, i) => vertex(m, [0.5 * Math.cos((i / n) * Math.PI * 2), 0.5 * Math.sin((i / n) * Math.PI * 2), 0.2], 0.45, ROSE, 0.34 * Math.cos((i / n) * Math.PI * 2), 0.34 * Math.sin((i / n) * Math.PI * 2)));
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, (i + 1) % n];
    m.indices.push(heart[0], heart[a + 1], heart[b + 1], heart[a + 1], foot[a], foot[b], heart[a + 1], foot[b], heart[b + 1]);
  }
}

/** A cloud of small flowers (gypsophila, phlox): florets loose in a dome, air between them. 72 triangles. */
export function cloudInto(m: BloomMesh, rnd: () => number): void {
  florets(m, rnd, 36, -0.2, 0.2, () => 0.45 + rnd() * 0.55, () => 0.95);
}

/** A vertex of a head in plain petals: no picture. */
function corner(m: BloomMesh, p: P3, shade: number): number {
  m.positions.push(...p);
  m.colours.push(shade, shade, shade);
  return m.positions.length / 3 - 1;
}

/** Any other flower from afar: five broad petals round three, dark at the heart and light at the tips, each its
 *  own face so it is lit its own way. A plain dome was a pebble from three metres. 24 triangles. */
export function bumpInto(m: BloomMesh): void {
  for (const [n, reach, high, turn, foot] of [[5, 1, 0.12, 0, 0.62], [3, 0.6, 0.46, 0.5, 0.5]] as const)
    for (let i = 0; i < n; i++) {
      const a = ((i + turn) / n) * Math.PI * 2;
      const half = (Math.PI / n) * (n === 5 ? 1.25 : 1.05);
      const at = (r: number, da: number, z: number, shade: number) => corner(m, [r * Math.cos(a + da), r * Math.sin(a + da), z], shade);
      const base = at(0.02, 0, -0.1, foot);
      const [l, tl, tr, r] = [at(reach * 0.72, -half, high * 0.7, 0.8), at(reach, -half * 0.45, high, 1), at(reach * 0.96, half * 0.45, high, 0.95), at(reach * 0.72, half, high * 0.7, 0.76)];
      m.indices.push(base, l, tl, base, tl, tr, base, tr, r);
    }
}
