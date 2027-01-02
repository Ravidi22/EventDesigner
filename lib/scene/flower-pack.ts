// A FULL arrangement's flowers, packed over its surface as a florist packs them: the big heads first and well
// apart, the middling ones between them, the small ones into every gap that is left. Photographs of real
// pieces (2027-01-02) show no row, no ring and no bare green: heads of several sizes, some a little prouder
// than others, each looking its own way. (They stood in rings of one bloom, with the leaves in bands between.)
//
// The surface is a body of revolution or a garland. Everything is rounded before it is
// compared, so two machines pack alike. Pure. Run: npm run check:flower-pack
import { rng } from "./petals";

export interface PackKind<T> {
  src: T;
  r: number;
  /** How many of it the mix has, against the others. */
  share: number;
}
export interface Packed<T> {
  src: T;
  r: number;
  x: number;
  y: number;
  z: number;
  /** Which way it looks: out along this on the plan, this far from upright. */
  outRad: number;
  tiltDeg: number;
}

/** Two heads may stand this near, of the sum of their radii: petals interlock. */
const NEAR = 0.82;
/** …and one pressed into a gap, this near. */
const TIGHT = 0.7;
/** …and a half-open one, this much smaller, pressed in last. */
const SQUEEZED = 0.6;
const HALF_OPEN = 0.74;
const HALF_FROM_MM = 34;
const TRIES = 26;
/** A head sinks this share of itself into the surface, give or take the second. */
const SINK = 0.3;
const RAGGED = 0.22;
/** How far a head looks away from straight out, at most. */
const TURN_DEG = 13;
/** What the heads cover of the surface before the gaps are filled. */
const COVER = 0.74;

const round = (v: number, by = 100) => Math.round(v * by) / by;

/** A point of a surface and the way OUT of it there: along `th` on the plan, `tilt` degrees from upright. */
interface Spot {
  x: number;
  y: number;
  z: number;
  th: number;
  tilt: number;
}
/** What heads are packed over: its area, and a point of it for two numbers from 0 to 1, evenly by area. */
export interface Surface {
  area: number;
  at: (u: number, v: number) => Spot;
}

/** Which of `to` (rising) `a` falls in. */
function within(to: readonly number[], a: number): number {
  let [lo, hi] = [0, to.length - 1];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (to[mid] < a) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** A body of revolution: `side` its outline, bottom to top. */
export function revolved(side: readonly { r: number; z: number }[]): Surface {
  const to: number[] = [];
  let area = 0;
  for (let i = 1; i < side.length; i++) {
    const [lo, hi] = [side[i - 1], side[i]];
    area += Math.PI * (lo.r + hi.r) * Math.hypot(hi.r - lo.r, hi.z - lo.z);
    to.push(area);
  }
  return {
    area,
    at: (u, v) => {
      const a = u * area;
      const n = within(to, a);
      const [lo, hi] = [side[n], side[n + 1]];
      const t = (a - (n ? to[n - 1] : 0)) / Math.max(1e-9, to[n] - (n ? to[n - 1] : 0));
      const r = lo.r + (hi.r - lo.r) * t;
      const th = v * 2 * Math.PI;
      return { x: round(r * Math.cos(th)), y: round(r * Math.sin(th)), z: round(lo.z + (hi.z - lo.z) * t), th: round(th, 1e4), tilt: (Math.atan2(hi.z - lo.z, lo.r - hi.r) * 180) / Math.PI };
    },
  };
}

/** A garland lying along +x (`turned`: along +y): `long`, `wide` and `high`, rounded over, thinning to its
 *  ends, and swelling and falling a little along the way as a hand lays it. */
export function garland(long: number, wide: number, high: number, turned: boolean, seed: number): Surface {
  const ph = seed % 6.28;
  const body = (t: number) => Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** 5));
  const b = (t: number) => (wide / 2) * body(t) * (0.9 + 0.1 * Math.sin((t * long) / 130 + ph));
  const h = (t: number) => high * body(t) * (0.86 + 0.14 * Math.sin((t * long) / 170 + ph * 2));
  const N = 90;
  const to: number[] = [];
  let area = 0;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    // Half an ellipse round (Ramanujan), by its step along.
    const [p, q] = [b(t), h(t)];
    area += ((Math.PI * (3 * (p + q) - Math.sqrt((3 * p + q) * (p + 3 * q)))) / 2) * (long / N);
    to.push(area);
  }
  return {
    area,
    at: (u, v) => {
      const n = within(to, u * area);
      const t = (n + (u * area - (n ? to[n - 1] : 0)) / Math.max(1e-9, to[n] - (n ? to[n - 1] : 0))) / N;
      const [p, q] = [Math.max(1, b(t)), Math.max(1, h(t))];
      const f = v * Math.PI;
      const [x, y, z] = [(t - 0.5) * long, p * Math.cos(f), q * Math.sin(f)];
      const end = 2 * t - 1;
      // Out: the section's normal, and over the ends the way they fall.
      const [nx, ny, nz] = [Math.sign(end) * Math.abs(end) ** 5 * 1.6, Math.cos(f) / p * q, Math.sin(f)];
      const th = turned ? Math.atan2(nx, ny) : Math.atan2(ny, nx);
      return { x: round(turned ? y : x), y: round(turned ? x : y), z: round(z), th: round(th, 1e4), tilt: (Math.atan2(Math.hypot(nx, ny), nz) * 180) / Math.PI };
    },
  };
}

/** What was packed for each drawing: forty tables of one arrangement are packed once. */
const kept = new WeakMap<object, Map<string, Packed<unknown>[]>>();
export function packedOnce<T>(owner: object, key: string, make: () => Packed<T>[]): readonly Packed<T>[] {
  let of = kept.get(owner);
  if (!of) kept.set(owner, (of = new Map()));
  let hit = of.get(key);
  if (!hit) of.set(key, (hit = make()));
  return hit as Packed<T>[];
}

/** At most `max` heads over the surface. */
export function packSurface<T>(surface: Surface, kinds: readonly PackKind<T>[], seed: number, max: number): Packed<T>[] {
  const rnd = rng(seed);
  const { area, at: spot } = surface;
  const mix = kinds.filter((k) => k.r > 0 && k.share > 0).sort((a, b) => b.r - a.r);
  if (!mix.length || area <= 0) return [];
  const out: Packed<T>[] = [];
  const on: { x: number; y: number; z: number; r: number }[] = [];
  // A grid, so a tower of a thousand heads is not a million distances.
  const cell = Math.max(20, mix[0].r * 2);
  const grid = new Map<string, number[]>();
  const keyOf = (x: number, y: number, z: number) => `${Math.floor(x / cell)}:${Math.floor(y / cell)}:${Math.floor(z / cell)}`;
  /** How near the nearest head is, of the sum of the two radii. */
  const room = (q: { x: number; y: number; z: number }, r: number): number => {
    let best = Infinity;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          for (const n of grid.get(keyOf(q.x + i * cell, q.y + j * cell, q.z + k * cell)) ?? []) {
            const o = on[n];
            best = Math.min(best, Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z) / (r + o.r));
          }
    return round(best, 1e4);
  };
  const put = (q: Spot, k: PackKind<T>) => {
    const key = keyOf(q.x, q.y, q.z);
    grid.set(key, [...(grid.get(key) ?? []), on.length]);
    on.push({ x: q.x, y: q.y, z: q.z, r: k.r });
    const tilt = q.tilt + (rnd() - 0.5) * 2 * TURN_DEG;
    const turn = ((rnd() - 0.5) * 2 * TURN_DEG * Math.PI) / 180;
    const sink = k.r * (SINK + (rnd() - 0.5) * 2 * RAGGED);
    const n = (q.tilt * Math.PI) / 180;
    out.push({
      src: k.src, r: k.r,
      x: round(q.x - Math.cos(q.th) * Math.sin(n) * sink),
      y: round(q.y - Math.sin(q.th) * Math.sin(n) * sink),
      z: round(q.z - Math.cos(n) * sink),
      outRad: round(q.th + turn, 1e4),
      tiltDeg: round(tilt, 10),
    });
  };
  // How many of each: the mix's own proportions, until the surface is COVER full.
  const unit = mix.reduce((n, k) => n + k.share * Math.PI * k.r * k.r, 0);
  const times = (area * COVER) / unit;
  for (const k of mix) {
    const want = Math.max(1, Math.round(k.share * times));
    for (let n = 0; n < want && out.length < max; n++) {
      let best: Spot | null = null;
      let most = NEAR;
      for (let t = 0; t < TRIES; t++) {
        const q = spot(rnd(), rnd());
        const near = Math.min(3, room(q, k.r));
        if (near >= most && (best === null || near > most)) [best, most] = [q, near];
        // Small heads go where they fit; only the big ones are spread out.
        if (best && k !== mix[0]) break;
      }
      if (best) put(best, k);
    }
  }
  // The gaps: the surface walked evenly, and one of the smaller heads that fits put in each — and last a
  // half-open one, smaller yet, where even those did not.
  const last = mix[mix.length - 1];
  const small = mix.length > 1 ? mix.slice(1) : mix;
  const half = { ...last, r: Math.max(12, Math.round(last.r * HALF_OPEN)) };
  const least = small[small.length - 1].r;
  const steps = Math.min(6000, Math.ceil(area / (least * least * 0.5)));
  for (let i = 0; i < steps * 2 && out.length < max; i++) {
    const q = spot(((i % steps) + 0.5) / steps, (i * 0.6180339887) % 1);
    // A mix with small flowers has filled them already.
    if (i >= steps) {
      if (last.r < HALF_FROM_MM) break;
      if (room(q, half.r) >= SQUEEZED) put(q, half);
      continue;
    }
    const from = i % small.length;
    for (let j = 0; j < small.length; j++) {
      const k = small[(from + j) % small.length];
      if (room(q, k.r) < TIGHT) continue;
      put(q, k);
      break;
    }
  }
  return out;
}
