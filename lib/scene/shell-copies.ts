// A SHELL PART'S COPIES, ITS OUTLINE AS BUILT, AND THE BEND (plan docs/superpowers/plans/2026-12-15-
// part-shapes-5-shells.md Task 2, decisions W4–W7). What the shell pass (./shell-forms.ts) and the editor
// (./pieces.ts shellParts) read off a finished build.
//
// A COPY is the primitives of one shell part — plus what is drawn ON it (its riders: a lamp shade's trim
// and fringe) — that touch: their plan circles overlap and their heights meet. Eight arm shades are
// eight copies; three packed pendant globes, touching side by side, three; a shade with its trim rings,
// its fringe under it and its tassels on its rim, one.
//
// A copy's WALL is its one turned surface on its axis — a lathe, an upright cylinder, a sphere — that
// stands at least WALL_SHARE of the copy's own height: the shell pass rebuilds it from the form. A copy
// with no wall (a cage of wires, a rattan basket, a mirror box) is all pieces; every piece BENDS.
//
// The BEND: every point of a primitive moves out from the copy's axis by k(z) — the new outline's radius
// over the old one's at that height — and to zMap(z). A primitive with points of its own (a lathe on the
// axis, a tube, a sweep, a sheet, a ring on the axis) moves point by point; anything else (a sphere, a
// blob, a box, a leaf, a tassel's lathe off the axis) moves its CENTRE, keeping its own size.
//
// Pure: no React, no three, no price. Run: npm run check:scene-shell-copies
import type { PartKey } from "@/lib/catalog/part-registry";
import type { RevolvePoint } from "@/lib/catalog/types";
import { partBox, partPoint, partSamples } from "@/lib/build-sheet/solids";
import { radiusAt, simplified, stackOutline } from "./part-forms";
import { asLathe } from "./shell-wall";
import { vec3, type Part, type Vec3 } from "./types";

/** One copy of a shell part, in its list's frame (mm): its axis, its FRAME — the wall's height and widest,
 *  else the part's own primitives' — and the indices of every primitive in it (its own and its riders'). */
export interface ShellCopy {
  piece: PartKey;
  x: number;
  y: number;
  z0: number;
  z1: number;
  r: number;
  indices: number[];
  /** The index of its wall, or null (a copy of pieces). */
  wall: number | null;
  /** The index of the wall's inside face (a lamp's `shade.inside`), or null. */
  inner: number | null;
}

/** How a copy's primitives are read: which keys are its own, which may be its wall, which is the wall's
 *  inside face and which ride it. A primitive marked `notShell` (a candle's cup, a pendant's tassel, W13)
 *  is none of it. */
export interface CopyKeys {
  piece: PartKey;
  own: readonly PartKey[];
  wallKeys?: readonly PartKey[];
  innerKey?: PartKey;
  riders?: readonly PartKey[];
}

/** Two axes closer than this are one (as the turned pass's). */
const AXIS_MM = 0.5;
/** A wall stands at least this share of its copy's height. */
const WALL_SHARE = 0.8;
/** How far two primitives' plan circles must overlap, and their heights may stand apart, to touch (mm). */
const TOUCH_MM = 1;
const EPS = 1e-6;

type Box = { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number };
function boxOf(p: Part): Box | null {
  const b = partBox(p);
  if (!b || ![b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(Number.isFinite)) return null;
  return { minX: b.min.x, minY: b.min.y, minZ: b.min.z, maxX: b.max.x, maxY: b.max.y, maxZ: b.max.z };
}

/** Whether two boxes touch as a copy's primitives do: their heights meet (to TOUCH_MM) and their plan
 *  CIRCLES — centred on each box, half its larger side — overlap by more than TOUCH_MM. Circles, not
 *  boxes: two round globes touching on a diagonal have overlapping boxes but are two copies. */
function touch(a: Box, b: Box): boolean {
  if (a.minZ > b.maxZ + TOUCH_MM || b.minZ > a.maxZ + TOUCH_MM) return false;
  const ra = Math.max(a.maxX - a.minX, a.maxY - a.minY) / 2;
  const rb = Math.max(b.maxX - b.minX, b.maxY - b.minY) / 2;
  const d = Math.hypot((a.minX + a.maxX) / 2 - (b.minX + b.maxX) / 2, (a.minY + a.maxY) / 2 - (b.minY + b.maxY) / 2);
  return d < ra + rb - TOUCH_MM;
}

/** A primitive's turned envelope when it is a WALL candidate: a lathe, an upright cylinder or a sphere —
 *  its axis, bottom, top and widest. */
function wallEnvelope(p: Part): { x: number; y: number; z0: number; z1: number; r: number } | null {
  const { x, y, z } = p.at;
  switch (p.shape) {
    case "lathe": {
      if (!p.profile.length) return null;
      const zs = p.profile.map((q) => q.z);
      return { x, y, z0: z + Math.min(...zs), z1: z + Math.max(...zs), r: Math.max(...p.profile.map((q) => q.r)) };
    }
    case "cylinder":
      return p.tiltDeg ? null : { x, y, z0: z, z1: z + p.h, r: Math.max(p.rTop, p.rBottom) };
    case "sphere":
      return { x, y, z0: z - p.r, z1: z + p.r, r: p.r };
    case "box": {
      const l = asLathe(p);
      return l && l.shape === "lathe" ? { x, y, z0: z, z1: z + p.h, r: l.profile[1].r } : null;
    }
    default:
      return null;
  }
}

/** Every copy of part `keys.piece` in `parts` (W4): its own primitives (a lit shade, its cloth emissive,
 *  is still the shade; one marked `notShell` is none of it) grouped by touching, and by the recipe's
 *  `copy` number where touching cannot tell (a crystal drum's beads are one shade) — then each rider
 *  joined to the copy it touches. Sorted as first met. */
export function shellCopies(parts: readonly Part[], keys: CopyKeys): ShellCopy[] {
  const own: { i: number; box: Box }[] = [];
  const riders: { i: number; box: Box }[] = [];
  parts.forEach((p, i) => {
    if (p.piece === undefined) return;
    const mine = keys.own.includes(p.piece);
    if (!mine && !keys.riders?.includes(p.piece)) return;
    if (mine && p.notShell) return;
    const box = boxOf(p);
    if (!box) return;
    (mine ? own : riders).push({ i, box });
  });
  if (!own.length) return [];
  // Union-find over the own primitives. Pairs are met by a sweep along x (PR #55 review: every pair was
  // O(n²), and it runs several times per editor build): two primitives whose plan circles' x spans are
  // further apart than TOUCH_MM never touch, so once the next start passes this one's end, stop.
  const up = own.map((_, k) => k);
  const find = (k: number): number => (up[k] === k ? k : (up[k] = find(up[k])));
  const span = own.map((m, k) => {
    const r = Math.max(m.box.maxX - m.box.minX, m.box.maxY - m.box.minY) / 2;
    const cx = (m.box.minX + m.box.maxX) / 2;
    return { k, lo: cx - r, hi: cx + r };
  });
  span.sort((p, q) => p.lo - q.lo);
  for (let s = 0; s < span.length; s++) {
    const a = span[s];
    for (let t = s + 1; t < span.length && span[t].lo < a.hi - TOUCH_MM; t++) {
      const b = span[t].k;
      if (find(a.k) !== find(b) && touch(own[a.k].box, own[b].box)) up[find(a.k)] = find(b);
    }
  }
  // The recipe's own word where touching cannot tell (Part.copy): a crystal shade's beads, rods or strips
  // that never touch are ONE shade (sami/15649's 192 beads), not a copy per crystal.
  const byCopy = new Map<number, number>();
  own.forEach((m, k) => {
    const n = parts[m.i].copy;
    if (n === undefined) return;
    const first = byCopy.get(n);
    if (first === undefined) byCopy.set(n, k);
    else if (find(first) !== find(k)) up[find(k)] = find(first);
  });
  const groups = new Map<number, number[]>();
  own.forEach((_, k) => {
    const g = find(k);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(k);
  });
  const out: ShellCopy[] = [];
  for (const ks of groups.values()) {
    const mine = ks.map((k) => own[k]);
    const z0 = Math.min(...mine.map((m) => m.box.minZ));
    const z1 = Math.max(...mine.map((m) => m.box.maxZ));
    // The wall: the tallest-and-widest turned surface of a wall key standing WALL_SHARE of the copy — and
    // spanning at least half its width (a bead of a crystal shade stands its full height, but is no wall).
    const spanX = Math.max(...mine.map((m) => m.box.maxX)) - Math.min(...mine.map((m) => m.box.minX));
    const spanY = Math.max(...mine.map((m) => m.box.maxY)) - Math.min(...mine.map((m) => m.box.minY));
    const halfWide = Math.max(spanX, spanY) / 2;
    let wall: number | null = null;
    let best = 0;
    for (const m of mine) {
      const p = parts[m.i];
      if (keys.wallKeys && !keys.wallKeys.includes(p.piece!)) continue;
      const e = wallEnvelope(p);
      if (!e || e.z1 - e.z0 < WALL_SHARE * (z1 - z0) - EPS || e.r < 0.5 * halfWide - EPS) continue;
      const score = (e.z1 - e.z0) * e.r;
      if (score > best) {
        best = score;
        wall = m.i;
      }
    }
    const we = wall === null ? null : wallEnvelope(parts[wall])!;
    const minX = Math.min(...mine.map((m) => m.box.minX));
    const maxX = Math.max(...mine.map((m) => m.box.maxX));
    const minY = Math.min(...mine.map((m) => m.box.minY));
    const maxY = Math.max(...mine.map((m) => m.box.maxY));
    const x = we ? we.x : (minX + maxX) / 2;
    const y = we ? we.y : (minY + maxY) / 2;
    let inner: number | null = null;
    if (we && keys.innerKey) {
      const found = mine.find((m) => {
        const p = parts[m.i];
        return m.i !== wall && p.piece === keys.innerKey && Math.abs(p.at.x - x) <= AXIS_MM && Math.abs(p.at.y - y) <= AXIS_MM && !!wallEnvelope(p);
      });
      inner = found ? found.i : null;
    }
    const indices = mine.map((m) => m.i);
    const boxes = mine.map((m) => m.box);
    for (const rd of riders) if (boxes.some((b) => touch(b, rd.box))) indices.push(rd.i);
    indices.sort((a, b) => a - b);
    // A loop, not a spread: a copy of a thousand beads (Sami 225's crystal drum, wave 2) samples past the
    // call stack's room for arguments.
    let r = EPS;
    if (we) r = we.r;
    else for (const m of mine) for (const q of partSamples(parts[m.i])) r = Math.max(r, Math.hypot(q.x - x, q.y - y));
    out.push({ piece: keys.piece, x, y, z0: we ? we.z0 : z0, z1: we ? we.z1 : z1, r, indices, wall, inner });
  }
  return out.sort((a, b) => a.indices[0] - b.indices[0]);
}

/** How many heights a copy of pieces is read at. */
const BINS = 24;

/** The copy's outer radius (mm) at every height, as built: its wall's own outline where it has one;
 *  else the farthest any of its OWN primitives' points stand off the axis in each of BINS bands of its
 *  height (an empty band takes its neighbours'), at least 5 % of its widest. */
export function oldRadius(parts: readonly Part[], c: ShellCopy, ownKeys: readonly PartKey[]): (z: number) => number {
  const floor = Math.max(EPS, 0.05 * c.r);
  if (c.wall !== null) {
    const w = asLathe(parts[c.wall]) ?? parts[c.wall];
    return (z: number) => Math.max(floor, radiusAt(w, Math.min(c.z1, Math.max(c.z0, z))));
  }
  const h = Math.max(EPS, c.z1 - c.z0);
  const bins = new Array<number>(BINS).fill(-1);
  for (const i of c.indices) {
    const p = parts[i];
    if (!p.piece || !ownKeys.includes(p.piece)) continue;
    for (const q of partSamples(p)) {
      const t = (q.z - c.z0) / h;
      if (t < -EPS || t > 1 + EPS) continue;
      const k = Math.min(BINS - 1, Math.max(0, Math.floor(t * BINS)));
      bins[k] = Math.max(bins[k], Math.hypot(q.x - c.x, q.y - c.y));
    }
  }
  const known = bins.map((v, k) => [k, v] as const).filter(([, v]) => v >= 0);
  const filled = bins.map((v, k) => {
    if (v >= 0) return v;
    const lo = [...known].reverse().find(([j]) => j < k);
    const hi = known.find(([j]) => j > k);
    if (lo && hi) return lo[1] + ((hi[1] - lo[1]) * (k - lo[0])) / (hi[0] - lo[0]);
    return (lo ?? hi)?.[1] ?? c.r;
  });
  return (z: number) => {
    const t = Math.min(1, Math.max(0, (z - c.z0) / h)) * BINS - 0.5;
    const a = Math.min(BINS - 1, Math.max(0, Math.floor(t)));
    const b = Math.min(BINS - 1, a + 1);
    const f = Math.min(1, Math.max(0, t - a));
    return Math.max(floor, filled[a] + (filled[b] - filled[a]) * f);
  };
}

/** The copy's side outline AS BUILT, as a form's fractions (r of its widest, z 0..1 of its height): what
 *  part mode starts from and what "משלכם" starts from with no tile picked (W7). A wall's own outline
 *  (./part-forms.ts stackOutline — every height it turns at); a copy of pieces, its outer edge in BINS
 *  bands, points that say nothing new dropped. */
export function copyOutline(parts: readonly Part[], c: ShellCopy, ownKeys: readonly PartKey[]): RevolvePoint[] {
  if (c.wall !== null) return stackOutline(parts, { piece: c.piece, x: c.x, y: c.y, z0: c.z0, z1: c.z1, r: c.r, unitR: c.r, indices: [c.wall] });
  const R = oldRadius(parts, c, ownKeys);
  const h = c.z1 - c.z0;
  const raw: RevolvePoint[] = Array.from({ length: BINS + 1 }, (_, k) => ({ r: Math.round((R(c.z0 + (k / BINS) * h) / c.r) * 1000) / 1000, z: Math.round((k / BINS) * 1000) / 1000 }));
  return simplified(raw).map((q) => ({ r: Math.max(0.02, Math.min(1.5, q.r)), z: q.z }));
}

/** The share of a shell's height its END is read over: where its very end turns in (a shade's lip at its
 *  foot, a globe closing on its neck), its ⌀ there is the widest it gets within this share from that end. */
export const END_SHARE = 0.1;

/** A shell's radius at its bottom and at its top (W12), from its radius at fraction t of its height: each
 *  its radius AT that end — a cone's narrow top is its rim, not the taper below it — unless the end turns
 *  in to under half the widest within END_SHARE of it (a lip, a closing neck), when it is that widest.
 *  What a typed ⌀ top / ⌀ bottom is measured against, and what the editor shows (./pieces.ts shellParts). */
export function endRadii(rAt: (t: number) => number): { bottom: number; top: number } {
  let bottom = 0;
  let top = 0;
  for (let k = 0; k <= 10; k++) {
    bottom = Math.max(bottom, rAt((k / 10) * END_SHARE));
    top = Math.max(top, rAt(1 - (k / 10) * END_SHARE));
  }
  const atBottom = rAt(0);
  const atTop = rAt(1);
  return { bottom: atBottom >= 0.5 * bottom ? atBottom : bottom, top: atTop >= 0.5 * top ? atTop : top };
}

/** A copy's bend: about the axis (x, y), each point at height z (the build's, before) moved out by k(z)
 *  and up to zMap(z). With `r0` (the copy's old radius at z), a point standing OUT past it — a collar
 *  over a globe's narrow neck, a trim round a rim — moves by the rim's own move instead, r0·(k − 1): k is
 *  the ratio of two radii, and a narrow neck's ratio would throw what stands beyond it far out. */
export interface Bend {
  x: number;
  y: number;
  k: (z: number) => number;
  zMap: (z: number) => number;
  r0?: (z: number) => number;
}

/** How far out a point `d` off the axis at height z lands. */
function outTo(d: number, z: number, b: Bend): number {
  const k = b.k(z);
  const r0 = b.r0?.(z);
  return r0 !== undefined && d > r0 ? d + r0 * (k - 1) : d * k;
}

const rot = (q: Vec3, deg: number | undefined, sign = 1): Vec3 => {
  if (!deg) return q;
  const a = (sign * deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return vec3(q.x * c - q.y * s, q.x * s + q.y * c, q.z);
};
const onAxis = (p: Part, b: Bend) => Math.abs(p.at.x - b.x) <= AXIS_MM && Math.abs(p.at.y - b.y) <= AXIS_MM;
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** A point of the build (absolute) bent. */
function bentPoint(q: Vec3, b: Bend): Vec3 {
  const d = Math.hypot(q.x - b.x, q.y - b.y);
  const k = d > EPS ? outTo(d, q.z, b) / d : b.k(q.z);
  return vec3(r4(b.x + (q.x - b.x) * k), r4(b.y + (q.y - b.y) * k), r4(b.zMap(q.z)));
}

/** Points about `at` (turned by `rotDeg`) bent, and the new `at` they are about: `at`'s own height mapped,
 *  its plan place kept (they all move about the copy's axis, not about `at`). */
function bentAbout(at: Vec3, pts: readonly Vec3[], b: Bend, rotDeg?: number): { at: Vec3; pts: Vec3[] } {
  const nat = vec3(at.x, at.y, r4(b.zMap(at.z)));
  const out = pts.map((q) => {
    const abs = rot(q, rotDeg);
    const moved = bentPoint(vec3(at.x + abs.x, at.y + abs.y, at.z + abs.z), b);
    return rot(vec3(moved.x - nat.x, moved.y - nat.y, moved.z - nat.z), rotDeg, -1);
  });
  return { at: nat, pts: out };
}

/** Its centre moved as a point of the bend, its own size kept. */
function movedCentre(p: Part, centreZ: number, b: Bend): { at: Vec3 } {
  const c = bentPoint(vec3(p.at.x, p.at.y, centreZ), b);
  return { at: vec3(c.x, c.y, r4(p.at.z + (c.z - centreZ))) };
}

/** Part `p` bent (W5): point by point where it has points about the copy's axis, else by its centre. The
 *  SAME object when the bend moves nothing (k 1 and zMap the identity everywhere it reads). */
export function bentPart(p: Part, b: Bend): Part {
  const moves = (z: number) => Math.abs(b.k(z) - 1) > EPS || Math.abs(b.zMap(z) - z) > EPS;
  switch (p.shape) {
    case "lathe": {
      if (!onAxis(p, b)) break;
      if (!p.profile.some((q) => moves(p.at.z + q.z))) return p;
      const z0 = b.zMap(p.at.z);
      return { ...p, at: vec3(p.at.x, p.at.y, r4(z0)), profile: p.profile.map((q) => ({ r: r4(outTo(q.r, p.at.z + q.z, b)), z: r4(b.zMap(p.at.z + q.z) - z0) })) };
    }
    case "cylinder": {
      if (!onAxis(p, b) || p.tiltDeg) break;
      const top = p.at.z + p.h;
      if (!moves(p.at.z) && !moves(top)) return p;
      const z0 = b.zMap(p.at.z);
      return { ...p, at: vec3(p.at.x, p.at.y, r4(z0)), h: r4(b.zMap(top) - z0), rBottom: r4(outTo(p.rBottom, p.at.z, b)), rTop: r4(outTo(p.rTop, top, b)) };
    }
    case "torus": {
      if (onAxis(p, b) && !p.tiltDeg) {
        if (!moves(p.at.z)) return p;
        return { ...p, at: vec3(p.at.x, p.at.y, r4(b.zMap(p.at.z))), r: r4(outTo(p.r, p.at.z, b)) };
      }
      // A ring leaning or off the axis (a rattan ball's hoops, sami/38258) bends as the closed tube along
      // its centre line it is — kept a torus where nothing moves it.
      const n = Math.max(12, p.segments ?? 32);
      const ring = Array.from({ length: n }, (_, k) => partPoint(p, vec3(p.r * Math.cos((2 * Math.PI * k) / n), p.r * Math.sin((2 * Math.PI * k) / n), 0)));
      if (!ring.some((q) => moves(q.z))) return p;
      const m = bentAbout(p.at, ring.map((q) => vec3(q.x - p.at.x, q.y - p.at.y, q.z - p.at.z)), b);
      return { shape: "tube", points: m.pts, r: p.tube, closed: true, smooth: true, tubularSegments: n, radialSegments: 8, at: m.at, ...(p.material ? { material: p.material } : {}), ...(p.piece ? { piece: p.piece } : {}) };
    }
    case "tube": {
      if (!p.points.some((q) => moves(p.at.z + q.z))) return p;
      const m = bentAbout(p.at, p.points, b, p.rotDeg);
      return { ...p, at: m.at, points: m.pts };
    }
    case "sweep": {
      if (!p.path.some((q) => moves(p.at.z + q.z))) return p;
      const m = bentAbout(p.at, p.path, b);
      return { ...p, at: m.at, path: m.pts };
    }
    case "sheet": {
      if (!p.rows.some((row) => row.some((q) => moves(p.at.z + q.z)))) return p;
      const nat = vec3(p.at.x, p.at.y, r4(b.zMap(p.at.z)));
      return { ...p, at: nat, rows: p.rows.map((row) => bentAbout(p.at, row, b).pts) };
    }
    case "ribbon": {
      // A ribbon cannot lean: its path takes the bend at its middle height, its foot and top the zMap.
      const mid = p.at.z + p.h / 2;
      if (!moves(p.at.z) && !moves(p.at.z + p.h) && !moves(mid)) return p;
      const z0 = b.zMap(p.at.z);
      const path = p.path.map((q) => {
        const d = Math.hypot(p.at.x + q.x - b.x, p.at.y + q.y - b.y);
        const k = d > EPS ? outTo(d, mid, b) / d : b.k(mid);
        return { x: r4(b.x - p.at.x + (p.at.x + q.x - b.x) * k), y: r4(b.y - p.at.y + (p.at.y + q.y - b.y) * k) };
      });
      return { ...p, at: vec3(p.at.x, p.at.y, r4(z0)), h: r4(Math.max(EPS, b.zMap(p.at.z + p.h) - z0)), path };
    }
    default:
      break;
  }
  // Anything else moves its centre, keeping its own size: a sphere's, a blob's, a bloom's centre is its
  // `at`; everything else grows up from `at.z` — its centre is half its box up.
  const centreZ = p.shape === "sphere" || p.shape === "blob" || p.shape === "bloom" ? p.at.z : (() => {
    const box = partBox(p);
    return box ? (box.min.z + box.max.z) / 2 : p.at.z;
  })();
  if (!moves(centreZ)) return p;
  return { ...p, at: movedCentre(p, centreZ, b).at };
}
