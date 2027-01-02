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
  /** Stands out of the rest by this much of its radius. */
  proud?: number;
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
const TIGHT = 0.65;
/** …and a half-open one, this much smaller, pressed in last. */
const SQUEEZED = 0.56;
const HALF_OPEN = 0.74;
const HALF_FROM_MM = 34;
/** A head larger than this (a mophead) is never pressed into a gap half open. */
const BUD_MOST_MM = 60;
const TRIES = 26;
/** A head sinks this share of itself into the surface, give or take the second. */
const SINK = 0.12;
const RAGGED = 0.3;
/** A mophead lies deeper than the rest, and they crowd over its edge: it is the ground a florist sets roses in. */
const MOP_SINK = 0.26;
/** Among leaves a head on the steep side comes out by this share of itself: the leaves hang over it there. */
const FOOT_OUT = 0.3;
const MOP_ROOM = 0.82;
/** Three in ten stand out of the rest on their stems, by these shares of themselves; three in ten lie back among
 *  them, half hidden. An even skin of heads is a ball, whatever its outline. */
const STANDS = [0.4, 0.95] as const;
/** …on a small piece no further than this of the root of its area: a rose floated over a wreath's hole. */
const STAND_MOST = 0.055;
const LIES = [0.3, 0.75] as const;
const EACH_WAY = 0.3;
/** How far a head looks away from straight out, at most. */
const TURN_DEG = 30;
/** A piece too large for the heads it may have is given larger ones, at most this much. */
const GROWN = 1.4;
/** A flower of which there are few stands in groups of this many, as one hand puts them in. */
const GROUP = 4;
const FEW = 0.25;
/** What the heads cover of the surface before the gaps are filled. */
const COVER = 0.74;
/** …and, where leaves have their share, all the flowers' faces together of the flowers' share: they overlap. */
const LAID = 1.35;
const LAID_FULL = 1.6;
/** Steeper than this is the underside, over the vase: no leaves fill it, so the flowers do. */
const UNDER_DEG = 108;
/** Flowers of one kind lie in patches about this wide. */
const PATCH_MM = 130;

/** The lobes of a piece: how broad and how high, of the root of its area. */
const LOBE_WIDE = 0.085;
const LOBE_HIGH = 0.085;
/** …and of its height: a low wreath's lobes are low. */
const LOBE_OF_HEIGHT = 0.2;
/** …all of it drawn in by this much of that, so what stands proud reaches the piece's own line. */
const LOBE_IN = 0.12;

const round = (v: number, by = 100) => Math.round(v * by) / by;

/** A point of a surface and the way OUT of it there: along `th` on the plan, `tilt` degrees from upright. */
export interface Spot {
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

/** Any cells of a surface, each with its own area: `jitter` its half width on the plan. */
export function patched(cells: readonly (Spot & { mm2: number })[], jitter: number, settle: (s: Spot, dx: number, dy: number) => Spot): Surface {
  const to: number[] = [];
  let area = 0;
  for (const c of cells) to.push((area += c.mm2));
  return {
    area,
    at: (u, v) => {
      const c = cells[within(to, u * area)];
      // Two numbers of one: where in its cell, across and along.
      const w = (v * 97.13) % 1;
      const s = settle(c, (v - 0.5) * 2 * jitter, (w - 0.5) * 2 * jitter);
      return { x: round(s.x), y: round(s.y), z: round(s.z), th: round(s.th, 1e4), tilt: s.tilt };
    },
  };
}

/** One step of what falls: `x` out from the middle, `z` up, `y` aside, `w` half wide, `h` standing off. */
export interface TrailStep { x: number; z: number; y?: number; w: number; h: number }

/** What falls from a table's edge: half a tube down `path` (`x` out from the edge, `z` up; `w` its half width,
 *  `h` how far it stands off), turned `phi` on the plan. Its back lies on the cloth and bears no flower. It is no tube: it swells
 *  and sinks a fifth, along it and round it, as bunches laid one by one do. */
export function trailing(path: readonly TrailStep[], phi: number, seed = 0): Surface {
  const to: number[] = [];
  const gone = [0];
  let area = 0;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    gone.push(gone[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    const [p, q] = [(a.w + b.w) / 2, (a.h + b.h) / 2];
    area += ((Math.PI * (3 * (p + q) - Math.sqrt((3 * p + q) * (p + 3 * q)))) / 2) * Math.hypot(b.x - a.x, b.z - a.z);
    to.push(area);
  }
  // The way off the path at each point of it: between its two sides' own.
  const side = (i: number) => {
    const [a, b] = [path[i], path[i + 1]];
    const run = Math.max(1e-6, Math.hypot(b.x - a.x, b.z - a.z));
    return { x: -(b.z - a.z) / run, z: (b.x - a.x) / run };
  };
  const off = path.map((_, i) => {
    const [a, b] = [side(Math.max(0, i - 1)), side(Math.min(path.length - 2, i))];
    const run = Math.max(1e-6, Math.hypot(a.x + b.x, a.z + b.z));
    return { x: (a.x + b.x) / run, z: (a.z + b.z) / run };
  });
  const [c, s] = [Math.cos(phi), Math.sin(phi)];
  return {
    area,
    at: (u, v) => {
      const n = within(to, u * area);
      const [a, b] = [path[n], path[n + 1]];
      const t = (u * area - (n ? to[n - 1] : 0)) / Math.max(1e-9, to[n] - (n ? to[n - 1] : 0));
      // Off the path: up where it lies, out where it hangs, turning smoothly from one to the other.
      const [p, q] = [off[n], off[n + 1]];
      const long = Math.max(1e-6, Math.hypot(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t));
      const [mx, mz] = [(p.x + (q.x - p.x) * t) / long, (p.z + (q.z - p.z) * t) / long];
      const [w, h] = [a.w + (b.w - a.w) * t, a.h + (b.h - a.h) * t];
      const f = v * Math.PI;
      const s0 = gone[n] + (gone[n + 1] - gone[n]) * t;
      const lump = 1 + 0.11 * Math.sin(s0 / 74 + 2.6 * Math.cos(f) + seed) + 0.08 * Math.sin(s0 / 41 - 3.7 * Math.cos(f) + seed * 2.3);
      const up = h * Math.sin(f) * lump;
      const aside = (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t;
      const [x, y] = [a.x + (b.x - a.x) * t + mx * up, w * Math.cos(f) * (0.5 + 0.5 * lump) + aside];
      const [ny, no] = [Math.cos(f) / Math.max(1, w), Math.sin(f) / Math.max(1, h)];
      return {
        x: round(x * c - y * s), y: round(x * s + y * c), z: round(a.z + (b.z - a.z) * t + mz * up),
        th: round(Math.atan2(ny, no * mx) + phi, 1e4),
        tilt: (Math.atan2(Math.hypot(ny, no * mx), no * mz) * 180) / Math.PI,
      };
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

/** A surface as a hand makes it, never turned on a lathe: broad lobes stand out to it and hollows lie between, a
 *  fraction of its own size. Sideways it may pass its own line; its height stays the row's. */
function lobed({ area, at }: Surface, seed: number): Surface & { low: number; top: number } {
  const size = Math.sqrt(area);
  const [a, b, c] = [seed % 6.3, (seed * 1.7) % 6.3, (seed * 2.9) % 6.3];
  const by = size * LOBE_WIDE;
  const zs = Array.from({ length: 160 }, (_, i) => at((i + 0.5) / 160, (i * 0.618034) % 1).z);
  const [low, top] = [Math.min(...zs), Math.max(...zs)];
  return {
    area, low, top,
    at: (u, v) => {
      const q = at(u, v);
      const n = (q.tilt * Math.PI) / 180;
      const wave = 0.7 * Math.sin(q.x / (by * 2.6) + c) * Math.sin(q.y / (by * 2.6) + a) + Math.sin(q.x / by + a + 0.8 * Math.sin(q.z / by + c)) + Math.sin(q.y / by + b + 0.8 * Math.sin(q.x / by)) + Math.sin(q.z / by + c);
      const out = Math.min(size * LOBE_HIGH, (top - low) * LOBE_OF_HEIGHT) * (wave / 3 - LOBE_IN);
      return { ...q, x: round(q.x + Math.cos(q.th) * Math.sin(n) * out), y: round(q.y + Math.sin(q.th) * Math.sin(n) * out), z: round(Math.min(Math.max(top, q.z), Math.max(Math.min(low, q.z), q.z + Math.cos(n) * out))) };
    },
  };
}

/** At most `max` heads over the surface; `full` under 1 leaves that much less of it to the flowers: the rest is
 *  its leaves' (./flower-green.ts). */
export function packSurface<T>(surface: Surface, kinds: readonly PackKind<T>[], seed: number, max: number, full = 1): Packed<T>[] {
  const rnd = rng(seed);
  const { area, at: spot, low, top } = lobed(surface, seed);
  const given = kinds.filter((k) => k.r > 0 && k.share > 0).sort((a, b) => b.r - a.r);
  const stems = given.reduce((n, k) => n + k.share, 0);
  const each = given.reduce((n, k) => n + k.share * Math.PI * k.r * k.r, 0) / Math.max(1, stems);
  const grow = round(Math.min(GROWN, Math.max(1, Math.sqrt((area * full * 1.35) / Math.max(1, each * max)))));
  const mix = grow > 1 ? given.map((k) => ({ ...k, r: Math.round(k.r * grow) })) : given;
  if (!mix.length || area <= 0) return [];
  const out: Packed<T>[] = [];
  const on: { x: number; y: number; z: number; r: number }[] = [];
  let laid = 0;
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
    laid += Math.PI * k.r * k.r;
    grid.set(key, [...(grid.get(key) ?? []), on.length]);
    const mop = k.r > BUD_MOST_MM && mix.length > 1;
    on.push({ x: q.x, y: q.y, z: q.z, r: mop ? k.r * MOP_ROOM : k.r });
    // What stands proud looks out at you, never up at the ceiling.
    const tilt = Math.max(k.proud ? 58 : 0, q.tilt) + (rnd() - 0.5) * 2 * TURN_DEG;
    const turn = ((rnd() - 0.5) * 2 * TURN_DEG * Math.PI) / 180;
    const which = rnd();
    const far = rnd();
    const layer = mop ? MOP_SINK + (rnd() - 0.5) * RAGGED * 2
      : which < EACH_WAY && !k.proud ? -(STANDS[0] + (STANDS[1] - STANDS[0]) * far)
      : which > 1 - EACH_WAY && q.tilt < UNDER_DEG ? LIES[0] + (LIES[1] - LIES[0]) * far
      : SINK + (far - 0.5) * 2 * RAGGED;
    const n = (q.tilt * Math.PI) / 180;
    const deep = Math.max(-STAND_MOST * Math.sqrt(area), k.r * (layer - (k.proud ?? 0) - (full < 1 && !mop ? FOOT_OUT * Math.sin(n) : 0)));
    out.push({
      src: k.src, r: k.r,
      x: round(q.x - Math.cos(q.th) * Math.sin(n) * deep),
      y: round(q.y - Math.sin(q.th) * Math.sin(n) * deep),
      z: round(Math.min(Math.max(top, q.z), Math.max(Math.min(low, q.z), q.z - Math.cos(n) * deep))),
      outRad: round(q.th + turn, 1e4),
      tiltDeg: round(tilt, 10),
    });
  };
  // How many of each: the mix's own proportions, until the surface is COVER full.
  const unit = mix.reduce((n, k) => n + k.share * Math.PI * k.r * k.r, 0);
  const times = (area * COVER * full) / unit;
  for (const k of mix) {
    const want = Math.max(1, Math.round(k.share * times));
    const few = k.r <= BUD_MOST_MM && k.share < FEW * stems;
    let first: Spot | null = null;
    for (let n = 0; n < want && out.length < max; n++) {
      // The next of a group: the nearest free place to its first.
      if (few && first && n % GROUP) {
        let by: Spot | null = null;
        let least = k.r * 5;
        for (let t = 0; t < TRIES * 6; t++) {
          const q = spot(rnd(), rnd());
          const d = round(Math.hypot(q.x - first.x, q.y - first.y, q.z - first.z));
          if (d < least && room(q, k.r) >= NEAR) [by, least] = [q, d];
        }
        if (by) {
          put(by, k);
          continue;
        }
      }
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
      first = best;
    }
  }
  // The gaps: the surface walked evenly, and one of the smaller heads that fits put in each — and last a
  // half-open one, smaller yet, where even those did not.
  const last = mix[mix.length - 1];
  const small = mix.length > 1 ? mix.slice(1) : mix;
  const half = { ...last, r: Math.max(12, Math.round(last.r * HALF_OPEN)) };
  const least = small[small.length - 1].r;
  const shares = small.reduce((n, k) => n + k.share, 0);
  const turns = Array.from({ length: 29 }, (_, i) => {
    let pick = ((i * 0.618034 + 0.2) % 1) * shares;
    return small.find((k) => (pick -= k.share) < 0) ?? small[0];
  });
  const steps = Math.min(6000, Math.ceil(area / (least * least * 0.5)));
  // With leaves among them the gaps are the leaves': the heads stop at their own share of it.
  const most = full < 1 ? area * full * LAID : area * LAID_FULL;
  for (let i = 0; i < steps * 2 && out.length < max && laid < most; i++) {
    // All over it from the start: where the heads run out, they run out everywhere a little.
    // A little off the even walk each time: kept to, it lays equal heads in rows.
    const q = spot((0.5 + (i % steps) * 0.7548776662 + rnd() * 0.05) % 1, (i * 0.5698402909 + rnd() * 0.12) % 1);
    // A mix with small flowers has filled them already.
    if (full < 1 && q.tilt < UNDER_DEG && (i * 0.6180339887) % 1 > full * full) continue;
    if (i >= steps) {
      if (last.r < HALF_FROM_MM) break;
      if (room(q, half.r) >= SQUEEZED) put(q, half);
      continue;
    }
    // By the mix first, the main flower a little less open where it must be: a few berries never outnumber forty roses.
    // Neighbours alike more often than not.
    const near = Math.abs(Math.floor(q.x / PATCH_MM) * 7 + Math.floor(q.y / PATCH_MM) * 13 + Math.floor(q.z / PATCH_MM) * 5);
    const turn = turns[(i % 3 ? near : i) % turns.length];
    const bud = { ...turn, r: Math.round(turn.r * HALF_OPEN) };
    const fits = [turn, ...(turn.r >= HALF_FROM_MM && turn.r <= BUD_MOST_MM ? [bud] : [])].find((k) => room(q, k.r) >= TIGHT);
    if (fits) {
      put(q, fits);
      continue;
    }
    if (i % 3) continue;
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
