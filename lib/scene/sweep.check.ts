// npm run check:sweep — the self-check of ./sweep.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Part, Vec3 } from "./types";
import { ringGap, sweepSpan, sweepTriangles, turnSweep } from "./sweep";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
type Sweep = Extract<Part, { shape: "sweep" }>;
const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const sweep = (path: Vec3[], r: [number, number], section: Sweep["section"], segments?: number): Sweep => ({ shape: "sweep", path, r, section, at: v(0, 0, 0), segments });
const straight = v(0, 0, 0);
const along: Vec3[] = [straight, v(300, 0, 0)];

const pointsOf = (m: { positions: number[] }): Vec3[] => {
  const out: Vec3[] = [];
  for (let i = 0; i < m.positions.length; i += 3) out.push(v(m.positions[i], m.positions[i + 1], m.positions[i + 2]));
  return out;
};
/** Distance from the x axis (every test rod that is straight lies on it). */
const fromAxis = (p: Vec3) => Math.hypot(p.y, p.z);
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const key = (p: Vec3) => `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)},${Math.round(p.z * 1e4)}`;

/** Weld by position, then: every directed edge once, its reverse once — a closed, consistently turned skin. */
function closed(m: { positions: number[]; indices: number[] }): boolean {
  const ids = new Map<string, number>();
  const pts = pointsOf(m);
  const id = pts.map((p) => {
    const k = key(p);
    if (!ids.has(k)) ids.set(k, ids.size);
    return ids.get(k)!;
  });
  const dir = new Map<string, number>();
  for (let t = 0; t < m.indices.length; t += 3) {
    const tri = [id[m.indices[t]], id[m.indices[t + 1]], id[m.indices[t + 2]]];
    if (new Set(tri).size < 3) continue;
    for (let e = 0; e < 3; e++) {
      const k = `${tri[e]}>${tri[(e + 1) % 3]}`;
      dir.set(k, (dir.get(k) ?? 0) + 1);
    }
  }
  for (const [k, n] of dir) {
    const [a, b] = k.split(">");
    if (n !== 1 || dir.get(`${b}>${a}`) !== 1) return false;
  }
  return dir.size > 0;
}

// A round rod: eight vertices on every ring, all 5 mm from the axis, and a closed skin.
const round = sweepTriangles(sweep(along, [5, 5], "round", 8));
assert(round.positions.length > 0 && round.indices.length > 0, "a round rod builds");
assert(round.positions.every(Number.isFinite), "…no NaN");
const rp = pointsOf(round);
const sideVerts = rp.filter((p) => fromAxis(p) > 1e-9); // the caps' centres lie on the axis
assert(sideVerts.every((p) => near(fromAxis(p), 5, 1e-6)), "a round rod's vertices are all 5 mm from its axis");
assert(closed(round), "…and its skin is closed (every edge shared by two triangles, turned one way)");
assert(round.uv.length / 2 === round.positions.length / 3, "…a uv for every vertex");

// A taper: the first ring at 7, the last at 4.
const taper = pointsOf(sweepTriangles(sweep(along, [7, 4], "round", 8)));
const first = taper.filter((p) => near(p.x, 0, 1e-9) && fromAxis(p) > 1e-9);
const last = taper.filter((p) => near(p.x, 300, 1e-9) && fromAxis(p) > 1e-9);
assert(first.length > 0 && first.every((p) => near(fromAxis(p), 7, 1e-6)), "a tapered rod starts at 7");
assert(last.length > 0 && last.every((p) => near(fromAxis(p), 4, 1e-6)), "…and ends at 4");

// A square rod: the first ring's corners at 5·√2, and a face laid flat.
const sq = sweepTriangles(sweep(along, [5, 5], "square"));
const sqFirst = pointsOf(sq).filter((p) => near(p.x, 0, 1e-9) && fromAxis(p) > 1e-9);
assert(new Set(sqFirst.map(key)).size === 4, "a square rod has four corners");
assert(sqFirst.every((p) => near(fromAxis(p), 5 * Math.SQRT2, 1e-6)), "…each at 5·√2");
assert(closed(sq), "…and a closed skin");
function hasFaceNormal(m: { positions: number[]; indices: number[] }, nx: number, ny: number, nz: number): boolean {
  const pts = pointsOf(m);
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [pts[m.indices[t]], pts[m.indices[t + 1]], pts[m.indices[t + 2]]];
    const e1 = v(b.x - a.x, b.y - a.y, b.z - a.z);
    const e2 = v(c.x - a.x, c.y - a.y, c.z - a.z);
    const n = v(e1.y * e2.z - e1.z * e2.y, e1.z * e2.x - e1.x * e2.z, e1.x * e2.y - e1.y * e2.x);
    const len = Math.hypot(n.x, n.y, n.z);
    if (len > 1e-9 && near(n.x / len, nx, 1e-6) && near(n.y / len, ny, 1e-6) && near(n.z / len, nz, 1e-6)) return true;
  }
  return false;
}
assert(hasFaceNormal(sq, 0, 0, 1), "a square rod has a face looking straight up");
assert(hasFaceNormal(sq, 0, 1, 0) || hasFaceNormal(sq, 0, -1, 0), "…and faces looking across");

// A flat rod: 2r across by 0.6r up.
const flat = pointsOf(sweepTriangles(sweep(along, [5, 5], "flat")));
assert(near(Math.max(...flat.map((p) => Math.abs(p.y))), 5, 1e-6), "a flat rod's half-width across is 5");
assert(near(Math.max(...flat.map((p) => Math.abs(p.z))), 1.5, 1e-6), "…its half-height up 1.5");

// A rope: its radius swings within 18% of r, and really swings.
const rope = pointsOf(sweepTriangles(sweep(along, [5, 5], "rope"))).filter((p) => fromAxis(p) > 1e-9);
const ropeR = rope.map(fromAxis);
assert(Math.min(...ropeR) >= 0.82 * 5 - 1e-6 && Math.max(...ropeR) <= 1.18 * 5 + 1e-6, "a rope's radius stays within 0.82–1.18 r");
assert(Math.max(...ropeR) - Math.min(...ropeR) > 0.5, "…and is not all equal");
assert(closed(sweepTriangles(sweep(along, [5, 5], "rope"))), "…closed");
// Rings are at most ringGap(r) apart where the radius is modulated — r, held to 4–12 mm: eight rings to a
// rope's turn (a turn is 2 · ROPE_PITCH_DIAMETERS · r = 8 r long) from r 4 to r 12.
const ringXs = (r: number, section: Sweep["section"] = "rope") =>
  [...new Set(pointsOf(sweepTriangles(sweep(along, [r, r], section))).filter((p) => fromAxis(p) > 1e-9).map((p) => Math.round(p.x * 1e6)))].sort((a, b) => a - b).map((x) => x / 1e6);
const widest = (xs: number[]) => Math.max(...xs.map((x, i) => (i ? x - xs[i - 1] : 0)));
assert(ringGap(2) === 4 && ringGap(5) === 5 && ringGap(9) === 9 && ringGap(30) === 12, "the ring gap is the radius, held to 4–12 mm");
for (const r of [2, 5, 8, 12, 20]) {
  const gap = widest(ringXs(r));
  assert(gap <= ringGap(r) + 1e-6, `a rope of r ${r}: rings at most ${ringGap(r)} mm apart (${gap.toFixed(2)})`);
  if (r >= 4 && r <= 12) assert((8 * r) / gap >= 8 - 1e-6, `…eight rings or more to a turn (${((8 * r) / gap).toFixed(1)})`);
}
assert(ringXs(20).length < ringXs(5).length, "…and a thick rope has fewer rings along the same length than a thin one");
assert(widest(ringXs(5, "ornate")) <= ringGap(5) + 1e-6, "an ornate rod: the same gap");

// An ornate rod: swells to 1.35 r at its knops, is plain 5 between them.
const ornate = pointsOf(sweepTriangles(sweep(along, [5, 5], "ornate"))).filter((p) => fromAxis(p) > 1e-9).map(fromAxis);
assert(near(Math.max(...ornate), 1.35 * 5, 0.02 * 1.35 * 5), `an ornate rod's knop is 1.35 r (${Math.max(...ornate).toFixed(3)})`);
assert(near(Math.min(...ornate), 5, 1e-6), "…and between knops it is r");
assert(closed(sweepTriangles(sweep(along, [5, 5], "ornate"))), "…closed");

// A bend: an L in the x–z plane (a sharp one, then a quarter-turn drawn in ten steps, as a recipe samples a curve).
const bend: Vec3[] = [v(0, 0, 0), v(100, 0, 0), v(100, 0, 100)];
const arc: Vec3[] = [];
for (let i = 0; i <= 10; i++) {
  const a = (Math.PI / 2) * (i / 10);
  arc.push(v(100 * Math.sin(a), 0, 100 * (1 - Math.cos(a))));
}
/** Faces whose normal looks toward the path, against those looking away (a cap's, along the path, is neither). */
function facing(m: { positions: number[]; indices: number[] }, path: Vec3[]): { inward: number; outward: number } {
  const pts = pointsOf(m);
  let inward = 0;
  let outward = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [pts[m.indices[t]], pts[m.indices[t + 1]], pts[m.indices[t + 2]]];
    const e1 = v(b.x - a.x, b.y - a.y, b.z - a.z);
    const e2 = v(c.x - a.x, c.y - a.y, c.z - a.z);
    const n = v(e1.y * e2.z - e1.z * e2.y, e1.z * e2.x - e1.x * e2.z, e1.x * e2.y - e1.y * e2.x);
    const g = v((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3);
    let best = Infinity;
    let off = v(0, 0, 0);
    for (let s = 0; s + 1 < path.length; s++) {
      const p = path[s];
      const q = path[s + 1];
      const d = v(q.x - p.x, q.y - p.y, q.z - p.z);
      const u = Math.max(0, Math.min(1, ((g.x - p.x) * d.x + (g.y - p.y) * d.y + (g.z - p.z) * d.z) / (d.x * d.x + d.y * d.y + d.z * d.z)));
      const o = v(g.x - (p.x + u * d.x), g.y - (p.y + u * d.y), g.z - (p.z + u * d.z));
      const dist = Math.hypot(o.x, o.y, o.z);
      if (dist < best) {
        best = dist;
        off = o;
      }
    }
    const dot = n.x * off.x + n.y * off.y + n.z * off.z;
    if (dot < -1e-6) inward++;
    else if (dot > 1e-6) outward++;
  }
  return { inward, outward };
}
for (const section of ["round", "square", "flat", "rope", "ornate"] as const) {
  for (const [name, path] of [["sharp", bend], ["quarter-turn", arc]] as const) {
    const m = sweepTriangles(sweep(path, [5, 5], section));
    assert(m.positions.length > 0 && m.positions.every(Number.isFinite), `a ${name} ${section} bend builds, no NaN`);
    assert(m.indices.every((i) => i >= 0 && i < m.positions.length / 3), `…its indices are in range`);
    assert(closed(m), `…and it is a closed skin (${name} ${section})`);
    // A rope or an ornate rod round a SHARP corner folds on its inside (rings a radius apart, one mitred): the look-away test is for the rest.
    if (name === "sharp" && (section === "rope" || section === "ornate")) continue;
    const { inward, outward } = facing(m, path);
    assert(inward === 0 && outward > 0, `…every face of a ${name} ${section} bend looks away from the path (${inward} turned in)`);
  }
}
// A bend keeps the rod's thickness (a mitre): no vertex nearer a leg than the radius, none beyond the outer corner.
const elbow = pointsOf(sweepTriangles(sweep(bend, [5, 5], "round", 8))); // (a cap's centre lies on the path: distance 0, left out)
const legDist = (p: Vec3) => Math.min(...[0, 1].map((s) => {
  const a = bend[s];
  const b = bend[s + 1];
  const d = v(b.x - a.x, b.y - a.y, b.z - a.z);
  const u = Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y + (p.z - a.z) * d.z) / (d.x * d.x + d.y * d.y + d.z * d.z)));
  return Math.hypot(p.x - a.x - u * d.x, p.y - a.y - u * d.y, p.z - a.z - u * d.z);
}));
const ds = elbow.map(legDist).filter((d) => d > 1e-9);
assert(Math.min(...ds) >= 5 - 1e-6 && Math.max(...ds) <= 5 * Math.SQRT2 + 1e-6, "an elbow is not pinched at its corner");

// A path standing straight up has no plane: it still builds.
const up = sweepTriangles(sweep([v(0, 0, 0), v(0, 0, 200)], [5, 5], "round"));
assert(up.positions.length > 0 && up.positions.every(Number.isFinite), "a straight upright path builds, no NaN");
assert(closed(up), "…closed");
const up3 = pointsOf(up);
assert(up3.filter((p) => p.z > 1e-9 && p.z < 200 - 1e-9).length === 0 && up3.every((p) => near(Math.hypot(p.x, p.y), 0, 1e-9) || near(Math.hypot(p.x, p.y), 5, 1e-6)), "…around its own axis");

// A path with no length: nothing; a repeated point is skipped, not a NaN.
const none = sweepTriangles(sweep([v(10, 0, 0), v(10, 0, 0)], [5, 5], "round"));
assert(none.positions.length === 0 && none.indices.length === 0 && none.uv.length === 0, "a path of length 0 is empty");
const dup = sweepTriangles(sweep([v(0, 0, 0), v(0, 0, 0), v(100, 0, 0)], [5, 5], "round"));
assert(dup.positions.every(Number.isFinite) && closed(dup), "a repeated point builds, no NaN");
assert(sweepTriangles(sweep([v(0, 0, 0)], [5, 5], "round")).positions.length === 0, "a single point is empty");

// Its span: the path's z span, widened by the radius it can reach.
const [lo, hi] = sweepSpan(sweep(bend, [5, 3], "round"));
assert(near(lo, -5, 1e-9) && near(hi, 105, 1e-9), "a sweep's z span is the path's, a radius wider each way");
const [lo2, hi2] = sweepSpan(sweep(along, [5, 5], "ornate"));
assert(lo2 <= -1.35 * 5 + 1e-9 && hi2 >= 1.35 * 5 - 1e-9, "…an ornate rod's knops included");

// A turned build turns its sweeps: path and asBuilt rotate a quarter clockwise on the plan (x -> y), z stays.
const bent = { ...sweep([v(0, 0, 0), v(100, 0, 0), v(100, 0, 100)], [5, 5], "round"), asBuilt: { a: v(0, 0, 0), b: v(100, 0, 100), r: 5, section: "round" as const, path: [v(0, 0, 0), v(100, 0, 0), v(100, 0, 100)] } };
const quarter = turnSweep(bent, 90);
assert(quarter.path.every((q, i) => near(q.x, -bent.path[i].y, 1e-9) && near(q.y, bent.path[i].x, 1e-9) && q.z === bent.path[i].z), "a sweep turned 90 degrees has its path's points turned 90 degrees, heights kept");
assert(!!quarter.asBuilt && near(quarter.asBuilt.b.y, 100, 1e-9) && near(quarter.asBuilt.b.x, 0, 1e-9) && quarter.asBuilt.b.z === 100 && near(quarter.asBuilt.path[1].y, 100, 1e-9) && quarter.asBuilt.r === 5, "…and its asBuilt (ends and points) with it");
assert(bent.path[1].x === 100 && bent.asBuilt.path[1].x === 100, "…without touching the one it was given");
// The turned rod is the rod, turned: every vertex a quarter on the plan.
const before = sweepTriangles(bent).positions;
const after = sweepTriangles(quarter).positions;
let same = before.length === after.length;
for (let i = 0; same && i < before.length; i += 3) same = near(after[i], -before[i + 1], 1e-6) && near(after[i + 1], before[i], 1e-6) && near(after[i + 2], before[i + 2], 1e-6);
assert(same, "…and builds the same rod, turned");
assert(turnSweep(sweep(along, [5, 5], "round"), 90).asBuilt === undefined, "a sweep with no asBuilt gains none");

console.log("sweep: ok");
