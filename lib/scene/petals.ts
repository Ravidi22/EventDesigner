// The petal mesh kit every flower head is built from (./flowers.ts bloomMesh, ./plant-mesh.ts): a
// petal as a grid along a curling spine, rings of them, a disc, and the seeded random they vary by.
// Pure numbers in the plan frame (mm, z up) — no three.js; components/scene/scene-geometry.ts turns
// a mesh into a geometry. Moved out of ./flowers.ts (2026-12-16, the flower library's step 2) so the
// plant models share it; the old forms' meshes are the same to the digit (`npm run check:scene-flowers`).

/** A head's (or a stem's) geometry in the plan frame (mm, z up), indexed so each petal is smooth;
 *  `colours` are linear RGB multipliers on the material's colour. */
export interface BloomMesh {
  positions: number[];
  colours: number[];
  indices: number[];
  /** Where each vertex lies in its material's picture (0–1, v up); absent = the plan's own x and y. */
  uvs?: number[];
}

export const emptyMesh = (): BloomMesh => ({ positions: [], colours: [], indices: [] });

/** One petal: a grid of `rows` along a spine, `cols` across (odd; absent = 3), that leaves the axis
 *  `base` out at azimuth `az` (radians), `open` from upright at its foot and `curl` further by its tip
 *  (+ out, − in); its edges brought `cup` of its half-width toward the axis, twisted `twist` by the
 *  tip, `len` long and `wid` half-wide at its widest; shaded `dark` at the foot to `light` at the
 *  tip. `wave` ruffles its edge that much (of its half-width) `waves` times along it — a lisianthus,
 *  a peony's inner petals; absent = a smooth edge. `point` narrows its tip (0 = the rounded petal,
 *  1 = a sepal's point). Units of r. */
export interface Petal {
  az: number;
  base: number;
  z0: number;
  len: number;
  wid: number;
  open: number;
  curl: number;
  cup: number;
  twist: number;
  rows: number;
  dark: number;
  light: number;
  cols?: number;
  wave?: number;
  waves?: number;
  point?: number;
}

export function petalInto(m: BloomMesh, p: Petal): void {
  const ex = Math.cos(p.az);
  const ey = Math.sin(p.az);
  const start = m.positions.length / 3;
  const cols = p.cols ?? 3;
  const mid = (cols - 1) / 2;
  let sx = p.base * ex;
  let sy = p.base * ey;
  let sz = p.z0;
  const step = p.len / (p.rows - 1);
  const angle = (v: number) => p.open + p.curl * v * v;
  const wave = p.wave ?? 0;
  const waves = p.waves ?? 3;
  const point = p.point ?? 0;
  for (let k = 0; k < p.rows; k++) {
    const v = k / (p.rows - 1);
    if (k > 0) {
      const a = angle((k - 0.5) / (p.rows - 1));
      sx += step * Math.sin(a) * ex;
      sy += step * Math.sin(a) * ey;
      sz += step * Math.cos(a);
    }
    const a = angle(v);
    // n: the petal's outer face; d: along its spine; across it, the tangent (−ey, ex).
    const n = [Math.cos(a) * ex, Math.cos(a) * ey, -Math.sin(a)];
    const d = [Math.sin(a) * ex, Math.sin(a) * ey, Math.cos(a)];
    const w0 = p.wid * Math.pow(Math.sin(Math.PI * (0.12 + 0.8 * v)), 0.6);
    // A pointed tip narrows faster toward its end.
    const w = point > 0 ? w0 * (1 - point * Math.max(0, v - 0.45) * 1.6) : w0;
    for (let j = 0; j < cols; j++) {
      const u = cols === 3 ? j - 1 : (j - mid) / mid;
      let off = -p.cup * u * u * w + p.twist * u * w * v * v;
      // A ruffle: the edge (|u| → 1) and the tip (v → 1) wave out of the petal's face.
      if (wave) off += wave * w * (u * u * Math.sin(waves * Math.PI * v + u * 1.7) + v * v * v * Math.sin(waves * Math.PI * u));
      // The middle of the tip stands a little proud: a rounded petal, not a cut-off strip.
      // Across a wider petal the tip is an arc (1 − u²) — for three columns the middle alone, as before.
      const tip = k === p.rows - 1 ? 0.16 * p.len * (1 - u * u) : 0;
      m.positions.push(sx - u * w * ey + off * n[0] + tip * d[0], sy + u * w * ex + off * n[1] + tip * d[1], sz + off * n[2] + tip * d[2]);
      const s = (p.dark + (p.light - p.dark) * v) * (u === 0 ? 1 : 1 - 0.07 * Math.abs(u));
      m.colours.push(s, s, s);
    }
  }
  for (let k = 0; k + 1 < p.rows; k++) {
    for (let j = 0; j + 1 < cols; j++) {
      const a = start + k * cols + j;
      m.indices.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols);
    }
  }
}

/** One petal WRAPPED round the axis: a strip of a bowl, `half` either side of `az` (radians), rising
 *  from `foot` out at `z0` to `rad` out at `z0 + h`, its lip rolled `roll` outward and its two upper
 *  corners turned `corner` back under it, which leaves the middle a point (a rose petal's). `tuck` stands one edge that much further out than the
 *  other, so each petal of a spiral lies over the last and under the next: laid at growing radii they
 *  NEST. (`petalInto`'s flat petals, cupped and twisted, cut through their neighbours, and a rose's heart
 *  read as shards.) `ripple` frills the lip that much, by the angle ABOUT THE AXIS, so petals that touch
 *  ripple together. Shaded `dark` in the depth to `light` at the lip, the depth warmer than the lip: light
 *  through a petal comes out redder. Units of r. */
export interface WrapPetal {
  az: number;
  half: number;
  foot: number;
  rad: number;
  z0: number;
  h: number;
  roll: number;
  corner: number;
  /** How much its top edge drops toward the sides (absent 0.3; a shut heart's lips run nearly level). */
  sides?: number;
  tuck: number;
  /** How soon it bellies out (absent 0.85; less = a fuller cup, seen from the side). */
  belly?: number;
  dark: number;
  light: number;
  ripple?: number;
  ripples?: number;
  ripplePhase?: number;
  rows?: number;
  cols?: number;
}

export function wrapPetalInto(m: BloomMesh, p: WrapPetal): void {
  const start = m.positions.length / 3;
  const rows = p.rows ?? 7;
  const cols = p.cols ?? 7;
  for (let k = 0; k < rows; k++) {
    // Rows crowd toward the lip, where the roll is.
    const v = 1 - Math.pow(1 - k / (rows - 1), 1.35);
    for (let j = 0; j < cols; j++) {
      const u = (2 * j) / (cols - 1) - 1;
      const e = Math.abs(u);
      // Its top edge is an arc: the sides stop short of the middle.
      const t = v * (1 - (p.sides ?? 0.3) * e * e * e);
      const th = p.az + u * p.half * (0.55 + 0.45 * Math.sin((Math.PI / 2) * Math.min(1, v * 1.6)));
      const lip = Math.max(0, (v - 0.55) / 0.45);
      let rho = p.foot + (p.rad - p.foot) * Math.pow(Math.sin((t * Math.PI) / 2), p.belly ?? 0.85) + p.tuck * u * v;
      let z = p.z0 + p.h * Math.pow(t, 1.25);
      rho += (p.roll - p.corner * 0.55 * e * e) * lip * lip;
      z -= (p.roll * 0.6 + p.corner * e * e) * lip * lip;
      if (p.ripple) {
        const w = p.ripple * lip * Math.sin((p.ripples ?? 11) * th + (p.ripplePhase ?? 0));
        rho += w * 0.6;
        z += w;
      }
      m.positions.push(Math.max(0, rho) * Math.cos(th), Math.max(0, rho) * Math.sin(th), z);
      const s = (p.dark + (p.light - p.dark) * Math.pow(v, 2)) * (1 - 0.05 * e);
      // Its shade is the petal's own colour gone deep, a touch warmer: at a root for the red a white rose was peach.
      m.colours.push(Math.pow(s, 0.9), s, Math.pow(s, 1.12));
    }
  }
  for (let k = 0; k + 1 < rows; k++) {
    for (let j = 0; j + 1 < cols; j++) {
      const a = start + k * cols + j;
      m.indices.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols);
    }
  }
}

/** `n` petals evenly round the axis from `phase`, each nudged by the bloom's seed. */
export function ring(m: BloomMesh, n: number, phase: number, rnd: () => number, p: Omit<Petal, "az">): void {
  for (let i = 0; i < n; i++) {
    const j = rnd() - 0.5;
    petalInto(m, { ...p, az: phase + (i * 2 * Math.PI) / n + j * 0.35, len: p.len * (1 + j * 0.12), open: p.open + j * 0.12 });
  }
}

/** sRGB #rrggbb → linear RGB, which is what a vertex colour multiplies in. */
export function linearOf(hex: string): [number, number, number] {
  const c = (i: number) => {
    const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return [c(0), c(1), c(2)];
}

/** A face's disc: a low dome fanned from its raised middle, in its own colour. */
export function discInto(m: BloomMesh, radius: number, hex: string): void {
  const [r, g, b] = linearOf(hex);
  const start = m.positions.length / 3;
  m.positions.push(0, 0, radius * 0.35);
  m.colours.push(r * 0.7, g * 0.7, b * 0.7);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    m.positions.push(radius * Math.cos(a), radius * Math.sin(a), 0);
    m.colours.push(r, g, b);
  }
  for (let i = 0; i < n; i++) m.indices.push(start, start + 1 + i, start + 1 + ((i + 1) % n));
}

/** mulberry32 — the bloom's petals vary by its seed, the same every time. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How far out the mesh reaches from its axis. */
export function widestRing(m: BloomMesh): number {
  let rho = 0;
  for (let i = 0; i < m.positions.length; i += 3) rho = Math.max(rho, Math.hypot(m.positions[i], m.positions[i + 1]));
  return rho;
}

/** How far out it reaches on AVERAGE, going round it: the mean of what each of 16 sectors reaches. */
export function meanRim(m: BloomMesh): number {
  const reach = new Array<number>(16).fill(0);
  for (let i = 0; i < m.positions.length; i += 3) {
    const [x, y] = [m.positions[i], m.positions[i + 1]];
    const s = Math.min(15, Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * 16));
    reach[s] = Math.max(reach[s], Math.hypot(x, y));
  }
  return reach.reduce((a, b) => a + b, 0) / 16;
}

/** Scale `m` so its widest ring about the z axis is `r`, and centre it on the middle of its height —
 *  so a head leans and flips about its own middle. Returns the factor it scaled by and the height it
 *  was centred on (before scaling), for a part laid beside it (a calla's spadix). */
export function normalise(m: BloomMesh, r: number): { k: number; mid: number; zLo: number; zHi: number } {
  let rho = 0;
  let zLo = Infinity;
  let zHi = -Infinity;
  for (let i = 0; i < m.positions.length; i += 3) {
    rho = Math.max(rho, Math.hypot(m.positions[i], m.positions[i + 1]));
    zLo = Math.min(zLo, m.positions[i + 2]);
    zHi = Math.max(zHi, m.positions[i + 2]);
  }
  const k = rho > 0 ? r / rho : 1;
  const mid = (zLo + zHi) / 2;
  for (let i = 0; i < m.positions.length; i += 3) {
    m.positions[i] *= k;
    m.positions[i + 1] *= k;
    m.positions[i + 2] = (m.positions[i + 2] - mid) * k;
  }
  return { k, mid, zLo, zHi };
}
