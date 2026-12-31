// A drawn shape with fewer triangles, held to a distance (EVE-228). A modelled rose is 1,224 triangles, a
// table's centrepiece a hundred and fifty roses: from across a hall each is ten pixels wide. This makes
// the form drawn from there, out of the shape itself, so every plant, chair and glass has one and none is
// modelled twice. Pure numbers, no three (components/scene/scene-forms.ts asks for the forms and draws them).
//
// HOW: corners standing in one place are one point, and points are folded into a neighbour, cheapest first
// (quadric error, half-edge collapse), until the next fold would leave some face it has taken over by more
// than `limit`. The cost is the SUM of the squared distances to every plane a point answers for, never
// their average, so `limit` holds for each of them. No point moves and no value is averaged: a corner that
// moves takes on the look (normal, colour, pattern) of the corner it lands on, which is what keeps the
// shading of the full shape. An open edge, a petal's rim, folds only along itself.
//
// IN SMALL STEPS (`simplifying`): a big shape is a fifth of a second here and a second on a phone, on the
// thread that also answers the finger. So it hands back between small pieces of its work, and whoever asked
// decides how long to go on (components/scene/scene-forms.ts FormMaker). `simplify` runs it through.
//
// Not WebAssembly (three ships meshoptimizer's): the app's content policy refuses it.

export interface Corners {
  /** xyz of every corner, three corners a triangle, any unit; `limit` is in the same one. */
  position: ArrayLike<number>;
  /** xyz per corner: which of the looks at a point a moved corner takes on. */
  normal?: ArrayLike<number>;
  /** Two and three numbers per corner, for the same choice. */
  uv?: ArrayLike<number>;
  color?: ArrayLike<number>;
}

/** A drawn shape as it is kept: numbers per vertex, and which vertex each corner of a triangle stands on (none:
 *  the vertices are the corners). What is handed to the worker (components/scene/forms-worker.ts). */
export interface Shape {
  index: ArrayLike<number> | null;
  position: Float32Array;
  normal?: Float32Array;
  uv?: Float32Array;
  color?: Float32Array;
}

/** Its corners one after another, its height `stretch` times what it is (scene-forms.ts LAID_STRETCH). */
export function cornersOf({ index, ...shape }: Shape, stretch: number): Corners {
  const flat = (a: Float32Array | undefined, size: number): Float32Array | undefined => {
    if (!a || !index) return a;
    const out = new Float32Array(index.length * size);
    for (let i = 0; i < index.length; i++) for (let k = 0; k < size; k++) out[i * size + k] = a[index[i] * size + k];
    return out;
  };
  let position = flat(shape.position, 3)!;
  if (stretch !== 1) {
    position = position.slice();
    for (let i = 1; i < position.length; i += 3) position[i] *= stretch;
  }
  return { position, normal: flat(shape.normal, 3), uv: flat(shape.uv, 2), color: flat(shape.color, 3) };
}

/** Corners nearer than this are one point, in the shape's own unit (metres: a hundredth of a millimetre). */
const WELD = 1e-5;
/** A fold may turn a face by at most this much (a cosine): past it the surface creases or flips over. */
const TURN = 0.35;
/** An open edge weighs this much more than a face: a petal's outline is what is seen of it. */
const RIM = 3;
const MAX_PASSES = 40;

interface Fold { u: number; v: number; c: number }
/** The cheapest first, and never a tie: an edge folds once. */
const cheaper = (x: Fold, y: Fold) => x.c - y.c || x.u - y.u || x.v - y.v;

/** `folds` in order, in small steps: Array.sort of a big shape's edges is one long one. */
function* inOrder(folds: Fold[]): Generator<void, Fold[]> {
  const RUN = 256;
  let from: Fold[] = [];
  for (let i = 0; i < folds.length; i += RUN) {
    from.push(...folds.slice(i, i + RUN).sort(cheaper));
    yield;
  }
  for (let run = RUN; run < from.length; run *= 2) {
    const to: Fold[] = [];
    for (let lo = 0; lo < from.length; lo += run * 2) {
      const mid = Math.min(lo + run, from.length), end = Math.min(lo + run * 2, from.length);
      let i = lo, j = mid;
      while (i < mid || j < end) {
        to.push(j >= end || (i < mid && cheaper(from[i], from[j]) <= 0) ? from[i++] : from[j++]);
        if ((to.length & 1023) === 0) yield;
      }
    }
    from = to;
  }
  return from;
}

/** Which corners of the full shape draw the simpler one: three indices into its corners a triangle, or null
 *  where nothing could go. */
export function simplify(c: Corners, limit: number): Uint32Array | null {
  const work = simplifying(c, limit);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** The same, handing back after every small piece of the work (well under a millisecond each). */
export function* simplifying(c: Corners, limit: number): Generator<void, Uint32Array | null> {
  const P = c.position;
  const nc = Math.floor(P.length / 9) * 3;
  if (!(limit > 0) || nc < 12) return null;

  // Corners → points.
  const point = new Uint32Array(nc);
  const seen = new Map<string, number>();
  const at: number[] = [];
  for (let i = 0; i < nc; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const k = `${Math.round(x / WELD)},${Math.round(y / WELD)},${Math.round(z / WELD)}`;
    let id = seen.get(k);
    if (id === undefined) {
      seen.set(k, (id = at.length / 3));
      at.push(x, y, z);
    }
    point[i] = id;
    if ((i & 255) === 255) yield;
  }
  const np = at.length / 3;

  // The live triangles, as points and as the corner each takes its look from.
  let tris: number[] = [];
  for (let t = 0; t < nc; t += 3) if (point[t] !== point[t + 1] && point[t + 1] !== point[t + 2] && point[t] !== point[t + 2]) tris.push(t / 3);
  const p = Uint32Array.from(point);
  const look = new Uint32Array(nc);
  for (let i = 0; i < nc; i++) look[i] = i;
  const before = nc / 3;

  // Each point's quadric: the ten numbers of a symmetric 4×4.
  const Q = new Float64Array(np * 10);
  const plane = (v: number, a: number, b: number, cc: number, d: number, w: number) => {
    const o = v * 10;
    Q[o] += w * a * a; Q[o + 1] += w * a * b; Q[o + 2] += w * a * cc; Q[o + 3] += w * a * d;
    Q[o + 4] += w * b * b; Q[o + 5] += w * b * cc; Q[o + 6] += w * b * d;
    Q[o + 7] += w * cc * cc; Q[o + 8] += w * cc * d;
    Q[o + 9] += w * d * d;
  };
  const n = [0, 0, 0];
  /** The unit normal of points a, b, c into `n`; its area's double. */
  const face = (a: number, b: number, d: number): number => {
    const ux = at[b * 3] - at[a * 3], uy = at[b * 3 + 1] - at[a * 3 + 1], uz = at[b * 3 + 2] - at[a * 3 + 2];
    const vx = at[d * 3] - at[a * 3], vy = at[d * 3 + 1] - at[a * 3 + 1], vz = at[d * 3 + 2] - at[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const L = Math.sqrt(x * x + y * y + z * z);
    if (L > 0) { n[0] = x / L; n[1] = y / L; n[2] = z / L; }
    return L;
  };
  const edgeKey = (a: number, b: number) => (a < b ? a * np + b : b * np + a);
  const rims = function* (): Generator<void, Map<number, number>> {
    const uses = new Map<number, number>();
    let n = 0;
    for (const t of tris) {
      for (let k = 0; k < 3; k++) {
        const e = edgeKey(p[t * 3 + k], p[t * 3 + ((k + 1) % 3)]);
        uses.set(e, (uses.get(e) ?? 0) + 1);
      }
      if ((++n & 511) === 0) yield;
    }
    return uses;
  };
  let uses = yield* rims();
  let done = 0;
  for (const t of tris) {
    if ((++done & 511) === 0) yield;
    const [a, b, d] = [p[t * 3], p[t * 3 + 1], p[t * 3 + 2]];
    if (!(face(a, b, d) > 0)) continue;
    const [x, y, z] = n;
    const off = -(x * at[a * 3] + y * at[a * 3 + 1] + z * at[a * 3 + 2]);
    for (const v of [a, b, d]) plane(v, x, y, z, off, 1);
    // An open edge answers for a wall standing on it, square to its face.
    for (let k = 0; k < 3; k++) {
      const e0 = p[t * 3 + k], e1 = p[t * 3 + ((k + 1) % 3)];
      if (uses.get(edgeKey(e0, e1)) !== 1) continue;
      const ex = at[e1 * 3] - at[e0 * 3], ey = at[e1 * 3 + 1] - at[e0 * 3 + 1], ez = at[e1 * 3 + 2] - at[e0 * 3 + 2];
      let wx = ey * z - ez * y, wy = ez * x - ex * z, wz = ex * y - ey * x;
      const L = Math.sqrt(wx * wx + wy * wy + wz * wz);
      if (!(L > 0)) continue;
      wx /= L; wy /= L; wz /= L;
      const o = -(wx * at[e0 * 3] + wy * at[e0 * 3 + 1] + wz * at[e0 * 3 + 2]);
      plane(e0, wx, wy, wz, o, RIM);
      plane(e1, wx, wy, wz, o, RIM);
    }
  }
  /** What folding `u` into `v` costs: both their planes, asked at v. */
  const cost = (u: number, v: number): number => {
    const x = at[v * 3], y = at[v * 3 + 1], z = at[v * 3 + 2];
    const a = u * 10, b = v * 10;
    const q = (i: number) => Q[a + i] + Q[b + i];
    return Math.max(0, q(0) * x * x + q(4) * y * y + q(7) * z * z + 2 * (q(1) * x * y + q(2) * x * z + q(5) * y * z) + 2 * (q(3) * x + q(6) * y + q(8) * z) + q(9));
  };

  /** How unlike two corners look. */
  const unlike = (i: number, j: number): number => {
    let s = 0;
    if (c.normal) for (let k = 0; k < 3; k++) s += (c.normal[i * 3 + k] - c.normal[j * 3 + k]) ** 2;
    if (c.color) for (let k = 0; k < 3; k++) s += (c.color[i * 3 + k] - c.color[j * 3 + k]) ** 2;
    if (c.uv) for (let k = 0; k < 2; k++) s += (c.uv[i * 2 + k] - c.uv[j * 2 + k]) ** 2;
    return s;
  };

  const max = limit * limit;
  const moved = new Uint8Array(np);
  const rim = new Uint8Array(np);
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    // Which triangles stand on each point.
    const first = new Uint32Array(np + 1);
    for (const t of tris) for (let k = 0; k < 3; k++) first[p[t * 3 + k] + 1]++;
    for (let v = 0; v < np; v++) first[v + 1] += first[v];
    yield;
    const fill = first.slice();
    const on = new Uint32Array(tris.length * 3);
    for (const t of tris) for (let k = 0; k < 3; k++) on[fill[p[t * 3 + k]]++] = t;
    yield;

    rim.fill(0);
    for (const [e, m] of uses) {
      if (m === 1) { rim[Math.floor(e / np)] = 1; rim[e % np] = 1; }
      if ((++done & 2047) === 0) yield;
    }
    const all: Fold[] = [];
    for (const [e, m] of uses) {
      if ((++done & 1023) === 0) yield;
      const a = Math.floor(e / np), b = e % np;
      // An open edge's point stays on the open edge, and an edge three faces share stays where it is.
      const ab = m <= 2 && (!rim[a] || m === 1) ? cost(a, b) : Infinity;
      const ba = m <= 2 && (!rim[b] || m === 1) ? cost(b, a) : Infinity;
      const best = Math.min(ab, ba);
      if (best <= max) all.push(ab <= ba ? { u: a, v: b, c: ab } : { u: b, v: a, c: ba });
    }
    if (!all.length) break;
    const folds = yield* inOrder(all);

    moved.fill(0);
    let did = 0;
    for (const { u, v } of folds) {
      if ((++done & 127) === 0) yield;
      if (moved[u] || moved[v]) continue;
      // No face it leaves standing may crease or flip, nor become a sliver of nothing.
      let ok = true;
      let left = 0;
      for (let i = first[v]; i < first[v + 1]; i++) {
        const o = on[i] * 3;
        if (p[o] !== u && p[o + 1] !== u && p[o + 2] !== u) left++;
      }
      for (let i = first[u]; i < first[u + 1] && ok; i++) {
        const o = on[i] * 3;
        const q = [p[o], p[o + 1], p[o + 2]];
        if (q.includes(v)) continue;
        left++;
        if (!(face(q[0], q[1], q[2]) > 0)) continue;
        const [x, y, z] = n;
        const r = q.map((w) => (w === u ? v : w));
        ok = face(r[0], r[1], r[2]) > 1e-12 && n[0] * x + n[1] * y + n[2] * z > TURN;
      }
      // …nor may the last of a piece go: a spray's tiny blossoms are its whole look.
      if (!ok || !left) continue;
      for (let i = first[u]; i < first[u + 1]; i++) {
        const o = on[i] * 3;
        for (let k = 0; k < 3; k++) {
          if (p[o + k] !== u) continue;
          // The look of v most like its own.
          let best = -1, bestD = Infinity;
          for (let j = first[v]; j < first[v + 1]; j++) for (let m = 0; m < 3; m++) {
            const w = on[j] * 3 + m;
            if (p[w] !== v) continue;
            const d = unlike(look[o + k], look[w]);
            if (d < bestD) { bestD = d; best = look[w]; }
          }
          p[o + k] = v;
          if (best >= 0) look[o + k] = best;
        }
      }
      for (let k = 0; k < 10; k++) Q[v * 10 + k] += Q[u * 10 + k];
      // Everything round both is left for the next pass, which counts it afresh.
      for (const w of [u, v]) for (let i = first[w]; i < first[w + 1]; i++) for (let k = 0; k < 3; k++) moved[p[on[i] * 3 + k]] = 1;
      moved[u] = moved[v] = 1;
      did++;
    }
    if (!did) break;
    yield;
    tris = tris.filter((t) => p[t * 3] !== p[t * 3 + 1] && p[t * 3 + 1] !== p[t * 3 + 2] && p[t * 3] !== p[t * 3 + 2]);
    yield;
    uses = yield* rims();
  }
  if (tris.length >= before) return null;
  const out = new Uint32Array(tris.length * 3);
  tris.forEach((t, i) => { for (let k = 0; k < 3; k++) out[i * 3 + k] = look[t * 3 + k]; });
  return out;
}
