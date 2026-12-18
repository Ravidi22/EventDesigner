// A CHAIR'S LEGS ARE RUNS, read from the seat down (plan docs/superpowers/plans/2026-12-16-part-shapes-7-
// lamp-chair-vase.md, Task 7, G8). The rod pass (./rod-forms.ts) reshapes a part's NAMED runs; a chair's
// recipes (./chairs.ts — ten parametric styles and twenty-six bespoke models) build their legs as
// tubes, cylinders, posts, leaned timber and turned lathes, so rather than name each in each recipe,
// `namedLegs` reads the finished build once:
//   - a LEG is a `legs` primitive that lays a line going DOWN (falling DOWN_SHARE of its length or more —
//     a stretcher, a ring or a brace added as `legs` does not) at least LEG_SHARE of the longest such
//     line's length (a ferrule, a ball atop a leg, a glide are shorter: they stand ON a leg);
//   - its run is `l:<i>`, the legs in a fixed order round the centre of their feet — front −x, front +x,
//     back +x, back −x (front = +y) — so `l` names them all;
//   - what meets the legs below their tops is TIED to them (Part.tie, ruling R17): a part on one leg —
//     a ferrule, a glide, a ball foot — to that leg, where its `at` is on it; a part between legs — a
//     stretcher, a rung, a brace — to them all (`l`), at its fraction, read round their centre where it
//     meets them (`tie.near`). What meets them only at the top hangs on the seat and stays.
// `run` and `tie` are never geometry (NON_VISUAL_PART_KEYS): the build looks as it did to the digit.
//
// Pure: no React, no three, no price. Checked by check:scene-rod-forms and check:scene-product-parts.
import type { PartKey } from "@/lib/catalog/part-registry";
import { primitivePoints, rodRuns } from "./rod-forms";
import { vec3, type Part, type Vec3 } from "./types";

/** The chair's legs part. */
export const LEGS: PartKey = "legs";
/** The prefix every leg's run shares (`l:0`, `l:1`…): a tie to it reads all the legs round their centre. */
export const LEG_RUNS = "l";
/** A `legs` primitive this share of the longest one's length or more is a leg. */
const LEG_SHARE = 0.4;
/** A `legs` primitive falls at least this share of its length end to end, or it is no leg (a leg leaning
 *  60° from upright still falls half its length; a stretcher or a brace barely falls). */
const DOWN_SHARE = 0.5;
/** A part meets a leg when it comes this close to the leg's surface (mm). */
const MEET_MM = 15;
/** A part that meets the legs no lower than this fraction down them hangs on the seat, not on them. */
const TOP_F = 0.05;
/** The seat's own parts: never tied to the legs. */
const SEATED: ReadonlySet<PartKey> = new Set(["seat", "back", "backPanel", "cushion", "skirt"]);
const EPS = 1e-6;

const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const lengthOf = (pts: readonly Vec3[]) => pts.reduce((s, q, i) => (i ? s + dist(pts[i - 1], q) : 0), 0);
/** How far a line falls from one end to the other (mm). */
const drop = (pts: readonly Vec3[]) => Math.abs(pts[0].z - pts[pts.length - 1].z);

/** The nearest point of a polyline to `q`: how far it is, and its length fraction from the start. */
function nearestOn(path: readonly Vec3[], q: Vec3): { d: number; f: number } {
  const total = lengthOf(path);
  if (path.length < 2 || total <= EPS) return { d: path.length ? dist(path[0], q) : Infinity, f: 0 };
  let best = { d: Infinity, f: 0 };
  let upTo = 0;
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1];
    const b = path[k];
    const ab = vec3(b.x - a.x, b.y - a.y, b.z - a.z);
    const len2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
    const u = len2 > EPS ? Math.min(1, Math.max(0, ((q.x - a.x) * ab.x + (q.y - a.y) * ab.y + (q.z - a.z) * ab.z) / len2)) : 0;
    const on = vec3(a.x + ab.x * u, a.y + ab.y * u, a.z + ab.z * u);
    const d = dist(on, q);
    if (d < best.d - EPS) best = { d, f: Math.min(1, Math.max(0, (upTo + Math.sqrt(len2) * u) / total)) };
    upTo += Math.sqrt(len2);
  }
  return best;
}

/** Where the legs are read in turn round the centre of their feet: clockwise seen from above from the
 *  −x side (front = +y) — front −x, front +x, back +x, back −x, however wide or deep the chair stands.
 *  A foot straight out at −x is first either way round (±180° → 0). */
const turnKey = (foot: Vec3, cx: number, cy: number): number => {
  const deg = (Math.atan2(foot.y - cy, foot.x - cx) * 180) / Math.PI;
  return (((180 - deg) % 360) + 360) % 360;
};

/**
 * A chair's finished build with its legs named and what stands on them tied (see the head of this
 * file) — the SAME array when it has no leg. Parts already named or tied are left as they are.
 */
export function namedLegs(parts: Part[]): Part[] {
  const lines = parts
    .map((p, i) => ({ p, i, pts: p.piece === LEGS && p.run === undefined && !p.tie ? primitivePoints(p) : [] }))
    .filter((c) => c.pts.length > 1 && dist(c.pts[0], c.pts[c.pts.length - 1]) > 1);
  // Only a line that goes DOWN may be a leg: a stretcher, a foot ring or an X brace a recipe adds as
  // `legs` stays a part on the legs, however long (PR #73 review).
  const down = lines.filter((c) => drop(c.pts) >= DOWN_SHARE * lengthOf(c.pts));
  if (!down.length) return parts;
  const longest = Math.max(...down.map((c) => lengthOf(c.pts)));
  const legs = down.filter((c) => lengthOf(c.pts) >= LEG_SHARE * longest);
  const feet = legs.map((c) => (c.pts[0].z <= c.pts[c.pts.length - 1].z ? c.pts[0] : c.pts[c.pts.length - 1]));
  const cx = feet.reduce((s, q) => s + q.x, 0) / feet.length;
  const cy = feet.reduce((s, q) => s + q.y, 0) / feet.length;
  const order = legs.map((c, k) => ({ i: c.i, key: turnKey(feet[k], cx, cy) })).sort((a, b) => a.key - b.key || a.i - b.i);
  const out = parts.slice();
  order.forEach(({ i }, k) => (out[i] = { ...out[i], run: `${LEG_RUNS}:${k}` }));

  // The legs as the rod pass reads them: top first, with their radius.
  const runs = rodRuns(out).filter((r) => r.piece === LEGS && r.run.startsWith(`${LEG_RUNS}:`));
  const meet = (q: Vec3) => {
    let best: { run: string; d: number; f: number } | null = null;
    for (const r of runs) {
      const n = nearestOn(r.path, q);
      const gap = n.d - r.r;
      if (gap <= MEET_MM && (!best || gap < best.d - EPS)) best = { run: r.run, d: gap, f: n.f };
    }
    return best;
  };
  out.forEach((p, i) => {
    if (p.run !== undefined || p.tie || p.piece === undefined || SEATED.has(p.piece)) return;
    const pts = primitivePoints(p);
    const ends = pts.length > 1 && dist(pts[0], pts[pts.length - 1]) > 1 ? [pts[0], pts[pts.length - 1]] : [p.at];
    const met = ends.map(meet);
    if (met.some((m) => m === null)) return;
    const on = met as { run: string; d: number; f: number }[];
    if (Math.max(...on.map((m) => m.f)) < TOP_F) return;
    const legsMet = new Set(on.map((m) => m.run));
    const meanF = on.reduce((s, m) => s + m.f, 0) / on.length;
    if (legsMet.size === 1) {
      const run = on[0].run;
      const leg = runs.find((r) => r.run === run)!;
      const self = nearestOn(leg.path, p.at);
      const f = self.d - leg.r <= MEET_MM ? self.f : meanF;
      out[i] = { ...p, tie: { piece: LEGS, runs: run, f } };
      return;
    }
    const near = vec3(ends.reduce((s, q) => s + q.x, 0) / ends.length, ends.reduce((s, q) => s + q.y, 0) / ends.length, ends.reduce((s, q) => s + q.z, 0) / ends.length);
    out[i] = { ...p, tie: { piece: LEGS, runs: LEG_RUNS, f: meanF, near } };
  });
  return out;
}
