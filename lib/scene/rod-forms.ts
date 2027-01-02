// THE ROD PASS — an arm takes its own line (plan docs/superpowers/plans/2026-12-10-part-shapes-2-rods.md
// Task 4, beside the turned pass in ./part-forms.ts). The recipes only NAME each arm (`Part.run`, P6): a
// candlestick's box or string of S-beads, a chandelier's three rods, a sputnik's leaned cylinder. A rod
// part's form (lib/catalog/part-forms.ts) is a pass over the FINISHED build: every run of a reshaped key
// becomes ONE `sweep` (./sweep.ts) — along the form's line, mapped from the run's CHORD frame into its
// vertical plane (P3), else along the points as built — in the run's material, thickness and section
// unless the form says its own. What sits on the END of a run (PartDef.rides — a cup, a candle, a guard,
// a drip pan, a bulb — and the flames over them) is FOUND, never named: within RIDE_MM of the end AS IT
// STANDS on the plan (as built, or where a pass before moved it), nearest end only, it moves by however
// far that end moved — so a drop chain hanging AT an end goes with it (ruling R11); a part that declares
// nothing rides an end too when it hangs under one that stands out on the plan from its own start — a
// chandelier's crystal strand (`riderOf`, R10, shared with the size pass). What hangs ALONG an arm is TIED to it by the recipe (Part.tie — a
// chandelier's garland where it crosses the tier-0 arm, a candlestick's "full" chain at 0.7 of its arm)
// and moves by how far that point of the arm moved, even when the end stays (ruling R17: what hangs on
// an arm follows it). Drops between the arms, the column and a centre candle stay. A gallery pick ends
// at (1, 0), so its end stays exactly where the recipe put it and nothing rides it anywhere.
//
// A SIZED arm (Plan 3, S2 — `MapAppearance.sizes`, a typed reach and rise) is a turn: `rodTurns` reads
// s = T / E off the part's LONGEST run (E its end now, T the typed one, complex in the arm plane) and
// every run of the part is swept along its line — the form's, else as built — times s about its start.
//
// The sweep keeps the run AS BUILT (`Part.asBuilt`, about its `at` as its path is): `rodRuns` on a build
// this pass already reshaped reports the chord the recipe built and the end where it now is, so the
// editor never draws from a moved end (review focus 4).
//
// Pure: no React, no three, no price. Run: npm run check:scene-rod-forms
import { fromTopAny, fromTopOf, ridesOf, type PartKey } from "@/lib/catalog/part-registry";
import { ROD_MIN_END, rodOrnamentOf, rodPathOf, type PartForm } from "@/lib/catalog/part-forms";
import type { PartSize } from "@/lib/catalog/part-sizes";
import { chordFrame, sampledPath } from "@/lib/catalog/rod-path";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { barLine, barStock } from "./bar-line";
import type { EmitterRequest } from "./collect";
import { vec3, type Part, type Vec3 } from "./types";

/** One arm as built: its primitives' indices in build order, start a and end b (body frame mm), its
 *  points, radius and section — read from `asBuilt` on a sweep this pass made. `end` is where its end
 *  is now (b, unless this pass moved it); `bearingDeg` the plan direction of its vertical plane. */
export interface RodRun {
  piece: PartKey;
  run: string;
  a: Vec3;
  b: Vec3;
  end: Vec3;
  path: Vec3[];
  r: number;
  section: "round" | "square";
  bearingDeg: number;
  indices: number[];
}

/** Levels' own forms of rod parts (סידור, plan 2026-12-16 part shapes 6): part → level id → its form. */
export type LevelRods = ReadonlyMap<PartKey, ReadonlyMap<string, PartForm>>;

/** Within RIDE_MM of an end on the plan, a rider is that end's. */
export const RIDE_MM = 1;

/** Two points of a run closer than this are one (a rod's top on the next rod's foot, a bead twice). */
const MERGE_MM = 0.01;
/** A chord shorter than this on the plan takes its plane from its first segment (P3, review focus 1). */
const PLANE_MM = 1;
/** A delta smaller than this is no move — the part is left the very object it was. */
const EPS = 1e-6;
/** How finely a curved edge of a form's line is sampled (sweep.ts takes the path as given). */
const SAMPLES = 12;

const rad = (deg: number) => (deg * Math.PI) / 180;
const plus = (a: Vec3, b: Vec3): Vec3 => vec3(a.x + b.x, a.y + b.y, a.z + b.z);
const minus = (a: Vec3, b: Vec3): Vec3 => vec3(a.x - b.x, a.y - b.y, a.z - b.z);
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const plan = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y);

/** A box that stands as a POST, read along its height (plan 2026-12-16 part shapes 7, G8): leaned
 *  (`tiltDeg` set — a chair's timber leg), or taller than it is wide and deep (a chair's board leg).
 *  Every other box is an arm read across its length. */
const standsUp = (p: Extract<Part, { shape: "box" }>): boolean => !!p.tiltDeg || p.h > Math.max(p.w, p.d);

/** The base and the top of a part standing on `at`, `h` high, turned rotDeg and leaned tiltDeg toward
 *  its own +y (lib/scene/cage.ts `rod`; a chair's `timberBeam`). */
function axisEnds(at: Vec3, h: number, rotDeg = 0, tiltDeg = 0): [Vec3, Vec3] {
  const t = rad(tiltDeg);
  const toward = rad(rotDeg + 90);
  const across = h * Math.sin(t);
  return [at, vec3(at.x + across * Math.cos(toward), at.y + across * Math.sin(toward), at.z + h * Math.cos(t))];
}

/** A primitive's two ends, start then end (body frame): a cylinder's base and its top along its axis
 *  (turned rotDeg, leaned tiltDeg toward its own +y — lib/scene/cage.ts `rod`), a box that stands up its
 *  base and top the same way (`standsUp`), any other box its two faces across its length at half its
 *  height, an upright lathe the foot and the top of its axis, a ball's centre twice. */
function endsOf(p: Part): [Vec3, Vec3] {
  switch (p.shape) {
    case "cylinder":
      return axisEnds(p.at, p.h, p.rotDeg, p.tiltDeg);
    case "box": {
      if (standsUp(p)) return axisEnds(p.at, p.h, p.rotDeg, p.tiltDeg);
      const c = vec3(p.at.x, p.at.y, p.at.z + p.h / 2);
      const half = vec3((p.w / 2) * Math.cos(rad(p.rotDeg ?? 0)), (p.w / 2) * Math.sin(rad(p.rotDeg ?? 0)), 0);
      return [minus(c, half), plus(c, half)];
    }
    case "lathe": {
      if (!p.profile.length) return [p.at, p.at];
      const zs = p.profile.map((q) => q.z);
      return [vec3(p.at.x, p.at.y, p.at.z + Math.min(...zs)), vec3(p.at.x, p.at.y, p.at.z + Math.max(...zs))];
    }
    case "sweep":
      return p.path.length ? [plus(p.at, p.path[0]), plus(p.at, p.path[p.path.length - 1])] : [p.at, p.at];
    case "sheet": {
      const line = barLine(p);
      return line ? [line[0], line[line.length - 1]] : [p.at, p.at];
    }
    case "tube":
      return p.points.length ? [plus(p.at, p.points[0]), plus(p.at, p.points[p.points.length - 1])] : [p.at, p.at];
    default:
      return [p.at, p.at];
  }
}

/** The points a primitive lays along its run, in its own order (body frame): a tube's points (turned
 *  by its rotDeg), any other primitive its two ends (`endsOf`). What `rodRuns` chains — and what a
 *  recipe reads to find where a part meets a run (lib/scene/chair-legs.ts). */
export function primitivePoints(p: Part): Vec3[] {
  if (p.shape === "sheet") return barLine(p) ?? endsOf(p);
  if (p.shape !== "tube" || !p.points.length) return endsOf(p);
  if (!p.rotDeg) return p.points.map((q) => plus(p.at, q));
  const c = Math.cos(rad(p.rotDeg));
  const s = Math.sin(rad(p.rotDeg));
  return p.points.map((q) => plus(p.at, vec3(q.x * c - q.y * s, q.x * s + q.y * c, q.z)));
}

/** The radius a primitive gives its run: a rod's, a box arm's half its thinner side (a post's, half its
 *  thinner side on the plan), a bead's, an upright lathe's widest. */
function radiusOf(p: Part): number {
  switch (p.shape) {
    case "cylinder":
      return p.rBottom;
    case "box":
      return standsUp(p) ? Math.min(p.w, p.d) / 2 : Math.min(p.d, p.h) / 2;
    case "lathe":
      return p.profile.length ? Math.max(...p.profile.map((q) => q.r)) : 0;
    case "sphere":
      return p.r;
    case "sweep":
      return p.r[0];
    case "sheet": {
      // A squared bar's: half its thinner side, where it is fullest.
      const line = barLine(p);
      if (!line) return 0;
      return Math.max(...line.map((c, k) => Math.min(...p.rows.map((row) => dist(plus(p.at, row[k]), c)))));
    }
    case "tube":
      return p.r;
    default:
      return 0;
  }
}

/** The plan direction of a run's chord (degrees) — null when it stands (near) upright. */
function chordBearing(path: readonly Vec3[]): number | null {
  const a = path[0];
  const b = path[path.length - 1];
  return plan(a, b) >= PLANE_MM ? (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI : null;
}

/** The plan direction of a run's first segment (degrees) — null when it too stands upright. */
function firstBearing(path: readonly Vec3[]): number | null {
  return path.length > 1 && plan(path[0], path[1]) > EPS ? (Math.atan2(path[1].y - path[0].y, path[1].x - path[0].x) * 180) / Math.PI : null;
}

/** The plan direction of a run's plane (degrees), never NaN: its chord's; else — a chord standing
 *  (near) upright — for a part read from the top (PartDef.from — a chair's leg) OUT from the item's axis,
 *  the plan direction from (0, 0) to its start, so four straight legs splay four ways (plan 2026-12-16
 *  part shapes 7, G8); for any other part — a fan's middle arm — the chord's of its NEAREST sibling run
 *  of the same part that has one (by their ends; ties to the first built), so the arm bends in the plane
 *  its fan was built in (ruling R18); else its first segment's; else +x. */
function bearingsOf(runs: readonly { piece: PartKey; b: Vec3; path: Vec3[] }[]): number[] {
  const chords = runs.map((r) => chordBearing(r.path));
  return runs.map((r, i) => {
    const own = chords[i];
    if (own !== null) return own;
    const top = r.path[0];
    if (fromTopAny(r.piece) && Math.hypot(top.x, top.y) >= PLANE_MM) return (Math.atan2(top.y, top.x) * 180) / Math.PI;
    let best = -1;
    runs.forEach((s, j) => {
      if (j === i || s.piece !== r.piece || chords[j] === null) return;
      if (best < 0 || dist(s.b, r.b) < dist(runs[best].b, r.b) - EPS) best = j;
    });
    return best >= 0 ? chords[best]! : (firstBearing(r.path) ?? 0);
  });
}

/** The length fraction (0..1) of point `i` of a polyline — its arc length from the start over the
 *  whole. The ONE reading of "how far along" (`pointAlong` is its inverse): a recipe tags a part hung
 *  along an arm with it (Part.tie), the pass finds the same place on the arm as built and as swept. */
export function fractionAt(path: readonly Vec3[], i: number): number {
  let upTo = 0;
  let total = 0;
  for (let k = 1; k < path.length; k++) {
    const d = dist(path[k - 1], path[k]);
    total += d;
    if (k <= i) upTo += d;
  }
  return total > EPS ? Math.min(1, Math.max(0, upTo / total)) : 0;
}

/** The length fraction (0..1) where a polyline first reaches `share` of its start-to-end reach on the
 *  plan — a recipe's "0.7 of the arm" read on its real points (an S-arm's beads are not evenly along). */
export function fractionAtReach(path: readonly Vec3[], share: number): number {
  if (path.length < 2) return 0;
  const want = share * plan(path[0], path[path.length - 1]);
  let upTo = 0;
  let total = 0;
  let found: number | null = null;
  for (let k = 1; k < path.length; k++) {
    const d = dist(path[k - 1], path[k]);
    const r0 = plan(path[0], path[k - 1]);
    const r1 = plan(path[0], path[k]);
    if (found === null && r1 >= want - EPS) found = upTo + (r1 - r0 > EPS ? Math.min(1, Math.max(0, (want - r0) / (r1 - r0))) : 1) * d;
    upTo += d;
    total += d;
  }
  return total > EPS ? Math.min(1, Math.max(0, (found ?? total) / total)) : 0;
}

/** The point at length fraction `f` along a polyline (arc length — `fractionAt`'s reading). */
export function pointAlong(path: readonly Vec3[], f: number): Vec3 {
  if (path.length < 2) return path[0] ?? vec3(0, 0, 0);
  const lengths = [0];
  for (let k = 1; k < path.length; k++) lengths.push(lengths[k - 1] + dist(path[k - 1], path[k]));
  const total = lengths[lengths.length - 1];
  if (total <= EPS) return path[0];
  const want = Math.min(1, Math.max(0, f)) * total;
  let i = 1;
  while (i < path.length - 1 && lengths[i] < want) i++;
  const span = lengths[i] - lengths[i - 1];
  const u = span > EPS ? Math.min(1, Math.max(0, (want - lengths[i - 1]) / span)) : 1;
  const a = path[i - 1];
  const b = path[i];
  return vec3(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u);
}

/**
 * Every named run of `parts`, in build order: primitives grouped by (`piece`, `run`), each's ends
 * chained into the run's points (coincident ones merged), a the first and b the last; r and section the
 * first primitive's (a box is square). A run this pass already swept reads from its sweep's `asBuilt` —
 * its chord as the recipe built it — and `end` from the sweep's path; its ornament is in `indices` too,
 * so reshaping it again replaces the lot. A primitive with no `run` is no run's.
 */
export function rodRuns(parts: readonly Part[]): RodRun[] {
  const groups = new Map<string, { piece: PartKey; run: string; indices: number[] }>();
  parts.forEach((p, i) => {
    if (p.piece === undefined || p.run === undefined) return;
    const id = `${p.piece}\u0000${p.run}`;
    const g = groups.get(id);
    if (g) g.indices.push(i);
    else groups.set(id, { piece: p.piece, run: p.run, indices: [i] });
  });
  const out: RodRun[] = [];
  for (const { piece, run, indices } of groups.values()) {
    const swept = indices.map((i) => parts[i]).find((p): p is Extract<Part, { shape: "sweep" }> & Part => p.shape === "sweep" && !!p.asBuilt);
    if (swept?.asBuilt) {
      const ab = swept.asBuilt;
      const path = ab.path.map((q) => plus(swept.at, q));
      const end = swept.path.length ? plus(swept.at, swept.path[swept.path.length - 1]) : plus(swept.at, ab.b);
      out.push({ piece, run, a: plus(swept.at, ab.a), b: plus(swept.at, ab.b), end, path, r: ab.r, section: ab.section, bearingDeg: 0, indices });
      continue;
    }
    const path: Vec3[] = [];
    for (const i of indices) for (const q of primitivePoints(parts[i])) if (!path.length || dist(path[path.length - 1], q) > MERGE_MM) path.push(q);
    // A part read from the top (PartDef.from — a chair's leg): its run starts at its higher end.
    if (fromTopAny(piece) && path.length > 1 && path[0].z < path[path.length - 1].z) path.reverse();
    const first = parts[indices[0]];
    out.push({ piece, run, a: path[0], b: path[path.length - 1], end: path[path.length - 1], path, r: radiusOf(first), section: first.shape === "box" || first.shape === "sheet" ? "square" : "round", bearingDeg: 0, indices });
  }
  const bearings = bearingsOf(out);
  out.forEach((r, i) => (r.bearingDeg = bearings[i]));
  return out;
}

/** Does a rod form change anything: a line (drawn or picked), a section, a thickness or an ornament. */
const says = (kind: SymbolKind, key: PartKey, f: PartForm): boolean => !!rodPathOf(kind, key, f) || !!f.section || !!f.thickMm || !!f.ornament;

/** A run's new line about its start (mm): the form's line sampled, each point (x, y) of its chord frame
 *  laid into the run's vertical plane along its bearing (P3) — the chord's (1, 0) exactly on the built
 *  end — else the points as built. */
function lineOf(kind: SymbolKind, run: RodRun, form: PartForm): Vec3[] {
  const line = rodPathOf(kind, run.piece, form);
  const chordEnd = minus(run.b, run.a);
  if (!line) return run.path.map((q) => minus(q, run.a));
  const dx = Math.cos(rad(run.bearingDeg));
  const dy = Math.sin(rad(run.bearingDeg));
  const frame = chordFrame(chordEnd.x * dx + chordEnd.y * dy, chordEnd.z);
  // sampledPath hands back some of the line's own points (and the gallery's) — read, never written.
  const pts = sampledPath(line, SAMPLES).map((q) => {
    if (q.x === 1 && q.y === 0) return vec3(chordEnd.x, chordEnd.y, chordEnd.z);
    const m = frame.toArm(q);
    return vec3(m.x * dx, m.x * dy, m.z);
  });
  return fromTopOf(kind, run.piece) ? footHeld(pts, chordEnd.z) : pts;
}

/** A line of a part read from the top (a chair's leg — plan 2026-12-16 part shapes 7, G8) with its foot
 *  held at the height it was built at: a drawn line that ends higher or lower is scaled in height about
 *  the leg's top, so the foot stays on the floor. A gallery line ends on the built foot already. A line
 *  that does not go down (its end dragged up past the top or level with it — ROD_X reaches −0.5×) has
 *  its foot pulled down to the floor along its length, each point by its length fraction, and nothing
 *  of it below the floor (PR #73 review): every foot on the floor, whatever is drawn. */
function footHeld(line: Vec3[], want: number): Vec3[] {
  const end = line[line.length - 1]?.z ?? 0;
  if (!(want < -EPS) || Math.abs(end - want) <= EPS) return line;
  if (end < -EPS) {
    const k = want / end;
    return line.map((q) => vec3(q.x, q.y, q.z * k));
  }
  const last = line.length - 1;
  return line.map((q, i) => vec3(q.x, q.y, i === last ? want : Math.max(want, q.z + (want - end) * fractionAt(line, i))));
}

/** What a rod carries along it (PartForm.ornament), between its ends, never on them: a bead swelling it
 *  every few thicknesses, or a pair of leaves out of both sides of its plane — each of the run. */
function ornamentOf(kind: SymbolKind, s: Extract<Part, { shape: "sweep" }>, form: PartForm, run: RodRun, piece: PartKey): Part[] {
  const ornament = rodOrnamentOf(kind, piece, form);
  if (!ornament || s.path.length < 2) return [];
  const lengths = [0];
  for (let i = 1; i < s.path.length; i++) lengths.push(lengths[i - 1] + dist(s.path[i - 1], s.path[i]));
  const total = lengths[lengths.length - 1];
  const thick = Math.max(s.r[0], s.r[1]);
  if (total < 4 * thick || total < EPS) return [];
  const beads = ornament === "beads";
  const n = Math.max(2, Math.floor(total / (beads ? Math.max(15, 6 * thick) : Math.max(30, 10 * thick))));
  const out: Part[] = [];
  for (let k = 1; k <= n; k++) {
    const t = k / (n + 1);
    const want = t * total;
    let i = 1;
    while (i < lengths.length - 1 && lengths[i] < want) i++;
    const span = lengths[i] - lengths[i - 1] || 1;
    const u = (want - lengths[i - 1]) / span;
    const q = s.path[i - 1];
    const at = plus(s.at, vec3(q.x + (s.path[i].x - q.x) * u, q.y + (s.path[i].y - q.y) * u, q.z + (s.path[i].z - q.z) * u));
    const r = s.r[0] + (s.r[1] - s.r[0]) * t;
    const material = s.material ? { material: s.material } : {};
    if (beads) out.push({ shape: "sphere", r: r * 1.6, at, segments: 10, ...material, piece, run: run.run });
    else
      for (const side of [90, -90])
        out.push({ shape: "frond", len: Math.max(15, 6 * thick), w: Math.max(6, 2.5 * thick), at, rotDeg: run.bearingDeg + side - 90, liftDeg: 30, droopDeg: 25, ...material, piece, run: run.run });
  }
  return out;
}

/** The run end a point rides, if any: of the runs `moved` of key `key` (any key when undefined), those
 *  whose end `b` is within RIDE_MM of it on the plan — the nearest on the plan, then in height. Every
 *  caller hands it the ends AS THEY STAND (`RodRun.end`): the rod pass, the size pass's spine lift and
 *  the editor's view (./pieces.ts rodParts). */
export function riddenBy<T extends { key: PartKey; b: Vec3; end: Vec3 }>(at: Vec3, moved: readonly T[], key?: PartKey): T | undefined {
  let best: T | undefined;
  for (const m of moved) {
    if (key !== undefined && m.key !== key) continue;
    const d = plan(at, m.b);
    if (d > RIDE_MM) continue;
    if (!best) {
      best = m;
      continue;
    }
    const bd = plan(at, best.b);
    if (d < bd - EPS || (Math.abs(d - bd) <= EPS && Math.abs(at.z - m.b.z) < Math.abs(at.z - best.b.z))) best = m;
  }
  return best;
}

/** The runs a recipe tied something to BY NAME — a Part.tie naming that very run, not the prefix of a
 *  set (`${piece}\u0000${run}`; a prefix names no run, so it is harmless here). Such an arm carries what is
 *  tied to it and its declared riders, and nothing rides its end by where it stands (`riderOf`): a lamp
 *  ties its every head (plan 2026-12-16 part shapes 7, G7), and its floor disc under a hanging arm's end
 *  is no rider of it. */
export function namedTies(parts: readonly Part[]): Set<string> {
  const out = new Set<string>();
  for (const p of parts) if (p.tie) out.add(`${p.tie.piece}\u0000${p.tie.runs}`);
  return out;
}

/** The run end a PART rides, if any (rulings R3, R4, R10 — the rod pass and the size pass's spine lift
 *  alike): a declared rider (PartDef.rides) the nearest of its own key's ends (`riddenBy`); any other
 *  part — a crystal strand under an arm's end — the nearest end that stands off its own run's start on
 *  the plan (more than RIDE_MM), so the foot under a fan's upright middle arm is no rider of it, and is
 *  not an end of a run something is tied to by name (`named`, `namedTies`). An emitter rides ANY end: ask
 *  `riddenBy` with no key. `b` is where an end is matched — the end as it stands — and `a` its start. */
export function riderOf<T extends { key: PartKey; a: Vec3; b: Vec3; end: Vec3; run?: string }>(kind: SymbolKind, piece: PartKey | undefined, at: Vec3, ends: readonly T[], named?: ReadonlySet<string>): T | undefined {
  const rides = piece !== undefined ? ridesOf(kind, piece) : undefined;
  if (rides !== undefined) return riddenBy(at, ends, rides);
  return riddenBy(at, ends.filter((e) => plan(e.b, e.a) > RIDE_MM && !(named && e.run !== undefined && named.has(`${e.key}\u0000${e.run}`))));
}

/** How far each point of a set of runs moved, read round their centre — what a part TIED along them
 *  (Part.tie) moves by. Per run: its point at the tie's fraction as built (`at`), where the sweep put
 *  that point (the move split into out from the centre, across, and up), and its angle about the
 *  centre; sorted by angle. */
interface TieField {
  cx: number;
  cy: number;
  arms: { th: number; rad: number; tan: number; z: number; d: Vec3 }[];
}

/** The move of a tied part standing at `at`: one run's move as it is; between several, the two whose
 *  angles about their centre bracket the part's own, weighed by angle — out, across and up apart, then
 *  laid along the part's own bearing — so a necklace through the same place on every arm, moved the
 *  same on every arm, stays a circle through that place (ruling R17). */
function tieMove(field: TieField, at: Vec3): Vec3 {
  const arms = field.arms;
  if (arms.length === 1) return arms[0].d;
  const phi = Math.atan2(at.y - field.cy, at.x - field.cx);
  let k = arms.length - 1;
  for (let i = 0; i < arms.length; i++) if (arms[i].th <= phi + EPS) k = i;
  const A = arms[k];
  const B = arms[(k + 1) % arms.length];
  let span = B.th - A.th;
  if (span <= EPS) span += 2 * Math.PI;
  let off = phi - A.th;
  if (off < 0) off += 2 * Math.PI;
  const w = Math.min(1, Math.max(0, off / span));
  const rad = A.rad + (B.rad - A.rad) * w;
  const tan = A.tan + (B.tan - A.tan) * w;
  const z = A.z + (B.z - A.z) * w;
  return vec3(rad * Math.cos(phi) - tan * Math.sin(phi), rad * Math.sin(phi) + tan * Math.cos(phi), z);
}

/** A line about a run's start (mm) turned by `s` (S2): each point's (out along the run's bearing, up)
 *  taken as h + i·z and multiplied by s = [re, im]; what stands off the run's plane is kept. A part read
 *  from the top (a chair's leg, plan 2026-12-16 part shapes 7, G8) is SHEARED instead — h + s[1]·(−z),
 *  every point at its own height — so a splay swings each foot out ON the floor, however its leg was
 *  built (`rodTurns` gives such a part s = [1, k]). */
function turnedLine(kind: SymbolKind, line: readonly Vec3[], run: RodRun, s: readonly [number, number]): Vec3[] {
  const dx = Math.cos(rad(run.bearingDeg));
  const dy = Math.sin(rad(run.bearingDeg));
  const shear = fromTopOf(kind, run.piece);
  return line.map((q) => {
    const h = q.x * dx + q.y * dy;
    const off = -q.x * dy + q.y * dx;
    const h2 = shear ? h - s[1] * q.z : s[0] * h - s[1] * q.z;
    const z2 = shear ? q.z : s[0] * q.z + s[1] * h;
    return vec3(h2 * dx - off * dy, h2 * dy + off * dx, z2);
  });
}

/** The turn a run takes of its part's s (S2): s itself; but a run whose built chord stands upright on
 *  the plan (its end within RIDE_MM of its start — a fan's middle arm) has no bearing of its own, only
 *  one borrowed from a neighbour, so it takes the scale |s| alone, never the turn (ruling R11): it grows
 *  straight up its own axis and never leans to one side. */
function turnOf(kind: SymbolKind, run: RodRun, s: readonly [number, number] | undefined): readonly [number, number] | undefined {
  // A part read from the top is sheared, never leaned: its upright run takes s (G8 — |s| would push a
  // straight leg's foot through the floor).
  if (!s || plan(run.a, run.b) > RIDE_MM || fromTopOf(kind, run.piece)) return s;
  return [Math.hypot(s[0], s[1]), 0];
}

/** A turn this close to [1, 0] is no turn — a size at the end as it stands changes nothing. */
const UNIT = 1e-9;

/** Per sized rod part, the similarity every one of its runs takes (S2): s = T / E as [re, im], where E
 *  is the current end of its LONGEST run (its form's line, else as built) in that run's arm frame
 *  (x out along its bearing, z up) and T the typed end — reachMm and riseMm, a field not typed read off E.
 *  Over every list given (the loose parts and each request's); the longest by its chord as built, the
 *  first of equals (ruling R13, as the editor reads it). A part with no run of some length, or a T within
 *  ROD_MIN_END × |E| of the start, is absent; so is a turn of [1, 0] (a size at the end as it stands).
 *  The lists are expected UNSWEPT — E is read off the build as built (with the form's line), never off
 *  a sweep a rod pass already made. Were the LONGEST run upright on the plan, its arm frame would be
 *  the bearing it borrows (`bearingsOf`, R18); no recipe builds one today — a fan's upright middle arm
 *  is never its longest. An upright run takes |s| alone (`turnOf`, R11). A part read from the top (a
 *  chair's legs, plan 2026-12-16 part shapes 7, G8) is offered its reach alone and takes a SHEAR,
 *  s = [1, k] with k = (T − Eh) / −Ez: its longest run's foot swung out to the typed reach, every point of
 *  every run at its own height (`turnedLine`); its upright legs read out from the item's axis
 *  (`bearingsOf`). */
export function rodTurns(lists: readonly (readonly Part[])[], kind: SymbolKind, forms: ReadonlyMap<PartKey, PartForm>, sizes: ReadonlyMap<PartKey, PartSize>): Map<PartKey, [number, number]> {
  const out = new Map<PartKey, [number, number]>();
  const typed = [...sizes].filter(([, z]) => z.reachMm !== undefined || z.riseMm !== undefined);
  if (!typed.length) return out;
  const runs = lists.flatMap((list) => rodRuns(list));
  for (const [key, size] of typed) {
    let best: RodRun | undefined;
    for (const r of runs) if (r.piece === key && dist(r.a, r.b) > EPS && (!best || dist(r.a, r.b) > dist(best.a, best.b) + EPS)) best = r;
    if (!best) continue;
    const line = lineOf(kind, best, forms.get(key) ?? {});
    const e = line[line.length - 1];
    const eh = e.x * Math.cos(rad(best.bearingDeg)) + e.y * Math.sin(rad(best.bearingDeg));
    const ez = e.z;
    const e2 = eh * eh + ez * ez;
    if (!(e2 > EPS * EPS)) continue;
    const th = size.reachMm ?? eh;
    if (fromTopOf(kind, key)) {
      // Read from the top (a chair's legs, G8): a SHEAR about each run's top, s = [1, k], every point at
      // its own height — the foot of the longest run swung out to the typed reach, on the floor.
      if (!(ez < -EPS) || !Number.isFinite(th)) continue;
      const k = (th - eh) / -ez;
      if (Math.abs(k) >= UNIT) out.set(key, [1, k]);
      continue;
    }
    const tz = size.riseMm ?? ez;
    if (!Number.isFinite(th) || !Number.isFinite(tz) || Math.hypot(th, tz) < ROD_MIN_END * Math.sqrt(e2)) continue;
    const s: [number, number] = [(th * eh + tz * ez) / e2, (tz * eh - th * ez) / e2];
    if (Math.abs(s[0] - 1) < UNIT && Math.abs(s[1]) < UNIT) continue;
    out.set(key, s);
  }
  return out;
}

/**
 * One part list (loose, or one request's) with every run of a reshaped rod part swept: ONE `sweep` at
 * the run's start, in its first primitive's material, tagged with the part and the run and carrying the
 * run as built; its ornament after it; the run's other primitives gone. A part in `turns` (a typed reach
 * and rise, `rodTurns`) is swept too, form or none: its line — the form's, else as built — turned by its
 * s about each run's start (S2). Then what hangs on the arms: a part TIED along runs (Part.tie — a
 * garland where it crosses the tier-0 arm, a chain at 0.7 of an arm) moved by how far that point of its
 * arms moved (`tieMove`, ruling R17), and by nothing else; every other part that rides a swept run's end
 * (`riderOf`: a declared rider its own key's, any other part an end out on the plan — R10), within
 * RIDE_MM of its end AS IT STANDS on the plan (`RodRun.end`: as built, or where a pass before this one
 * moved it — so a second pass keeps them), moved by (new end − that end) of its NEAREST end; `emitters`
 * (the loose list's) likewise at any end, by their `at`, into a new list — a light tied along an arm
 * (EmitterRequest.tie) by its tie, as a tied part. The same arrays when nothing
 * changed; `used` gathers the keys swept.
 *
 * `levels` (סידור, plan 2026-12-16 part shapes 6, L6): a level's own form of a rod part, by the level's id
 * — "צורה משלה לקומה הזו". A run named `${id}:${i}` (a level's arm) takes its level's form INSTEAD of the
 * part's; every other run the part's.
 */
export function reshapedRods(parts: Part[], kind: SymbolKind, forms: ReadonlyMap<PartKey, PartForm>, emitters?: EmitterRequest[], turns?: ReadonlyMap<PartKey, readonly [number, number]>, levels?: LevelRods): { parts: Part[]; emitters?: EmitterRequest[]; used: Set<PartKey> } {
  const used = new Set<PartKey>();
  const live = new Map([...forms].filter(([key, f]) => says(kind, key, f)));
  const levelLive = new Map<PartKey, Map<string, PartForm>>();
  for (const [key, byId] of levels ?? []) {
    const m = new Map([...byId].filter(([, f]) => says(kind, key, f)));
    if (m.size) levelLive.set(key, m);
  }
  const levelFormOf = (r: { piece: PartKey; run: string }): PartForm | undefined => {
    const c = r.run.indexOf(":");
    return c > 0 ? levelLive.get(r.piece)?.get(r.run.slice(0, c)) : undefined;
  };
  // A run with no length (one ball) has no line to lay anything along: it stays as built.
  const runs = live.size || turns?.size || levelLive.size ? rodRuns(parts).filter((r) => (live.has(r.piece) || !!turns?.has(r.piece) || !!levelFormOf(r)) && dist(r.a, r.b) > EPS) : [];
  if (!runs.length) return { parts, emitters, used };
  const replace = new Map<number, Part[]>();
  const drop = new Set<number>();
  // Per swept run: its start a, its end as it stood before this pass b (where riders are matched), its new end.
  const moved: { key: PartKey; run: string; a: Vec3; b: Vec3; end: Vec3 }[] = [];
  const lines: { run: RodRun; now: Vec3[] }[] = [];
  for (const run of runs) {
    // A part sized with no form: its line as built, turned (an upright run only scaled, R11).
    const form = levelFormOf(run) ?? live.get(run.piece) ?? {};
    const first = parts[run.indices[0]];
    const turn = turnOf(kind, run, turns?.get(run.piece));
    const path = turn ? turnedLine(kind, lineOf(kind, run, form), run, turn) : lineOf(kind, run, form);
    const sweep: Extract<Part, { shape: "sweep" }> & Part = {
      shape: "sweep",
      path,
      r: form.thickMm ? [form.thickMm[0] / 2, form.thickMm[1] / 2] : [run.r, run.r],
      section: form.section ?? run.section,
      at: run.a,
      ...(first.material ? { material: first.material } : {}),
      piece: run.piece,
      run: run.run,
      asBuilt: { a: vec3(0, 0, 0), b: minus(run.b, run.a), r: run.r, section: run.section, path: run.path.map((q) => minus(q, run.a)) },
    };
    replace.set(run.indices[0], [sweep, ...ornamentOf(kind, sweep, form, run, run.piece)]);
    for (const i of run.indices.slice(1)) drop.add(i);
    used.add(run.piece);
    // Matched at the end AS IT STANDS (`run.end` — b, unless a pass before this one moved it, where it
    // carried the riders): on a second pass over a swept build, matched at b they would be lost.
    moved.push({ key: run.piece, run: run.run, a: run.a, b: run.end, end: plus(run.a, path[path.length - 1]) });
    lines.push({ run, now: path.map((q) => plus(run.a, q)) });
  }
  const fields = new Map<string, TieField | null>();
  const fieldOf = (t: NonNullable<Part["tie"]>): TieField | null => {
    const id = `${t.piece}\u0000${t.runs}\u0000${t.f}`;
    if (fields.has(id)) return fields.get(id)!;
    const mine = lines.filter((l) => l.run.piece === t.piece && (l.run.run === t.runs || l.run.run.startsWith(`${t.runs}:`)));
    let field: TieField | null = null;
    if (mine.length) {
      // The same reading on both lines: arc length along the points (pointAlong).
      const pts = mine.map((l) => {
        const at = pointAlong(l.run.path, t.f);
        return { at, d: minus(pointAlong(l.now, t.f), at) };
      });
      const cx = pts.reduce((s, q) => s + q.at.x, 0) / pts.length;
      const cy = pts.reduce((s, q) => s + q.at.y, 0) / pts.length;
      const arms = pts
        .map(({ at, d }) => {
          const th = Math.atan2(at.y - cy, at.x - cx);
          return { th, rad: d.x * Math.cos(th) + d.y * Math.sin(th), tan: -d.x * Math.sin(th) + d.y * Math.cos(th), z: d.z, d };
        })
        .sort((a, b) => a.th - b.th);
      field = { cx, cy, arms };
    }
    fields.set(id, field);
    return field;
  };
  const shift = (at: Vec3, m: (typeof moved)[number] | undefined): Vec3 | null => {
    if (!m || dist(m.end, m.b) <= EPS) return null;
    return plus(at, minus(m.end, m.b));
  };
  const named = namedTies(parts);
  const out: Part[] = [];
  parts.forEach((p, i) => {
    if (drop.has(i)) return;
    const swept = replace.get(i);
    if (swept) {
      out.push(...swept);
      return;
    }
    if (p.tie) {
      // Tied along its arms: moved by its tie only, never also as a rider of an end.
      const from = p.tie.from ?? p.at;
      const field = used.has(p.tie.piece) ? fieldOf(p.tie) : null;
      // Read where it meets its runs: `near` when its `at` is no point of it (a stretcher's tube).
      const d = field ? tieMove(field, p.tie.near ?? from) : vec3(0, 0, 0);
      if (Math.hypot(d.x, d.y, d.z) <= EPS && !p.tie.from) out.push(p);
      else out.push({ ...p, at: plus(from, d), tie: { ...p.tie, from } });
      return;
    }
    // What rides an end (riderOf): a declared rider its own key's; any other part an end out on the plan (R10).
    const to = p.run === undefined ? shift(p.at, riderOf(kind, p.piece, p.at, moved, named)) : null;
    out.push(to ? { ...p, at: to } : p);
  });
  let lit = emitters;
  if (emitters) {
    let any = false;
    const next = emitters.map((e) => {
      if (e.tie) {
        // A light tied along its arm (EmitterRequest.tie) moves as a tied part does, and by nothing else.
        const from = e.tie.from ?? e.at;
        const field = used.has(e.tie.piece) ? fieldOf(e.tie) : null;
        const d = field ? tieMove(field, from) : vec3(0, 0, 0);
        if (Math.hypot(d.x, d.y, d.z) <= EPS && !e.tie.from) return e;
        any = true;
        return { ...e, at: plus(from, d), tie: { ...e.tie, from } };
      }
      const to = shift(e.at, riddenBy(e.at, moved));
      if (!to) return e;
      any = true;
      return { ...e, at: to };
    });
    if (any) lit = next;
  }
  return { parts: out, emitters: lit, used };
}
