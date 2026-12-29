// npm run check:scene-flower-area — a flower area in the room (EVE-211, spec §7 and §11): a level bed with
// a soft edge, and what it costs to draw: instances, modelled flowers, triangles as three builds them,
// and the time to build it. It counts through the viewer's own merge, geometry and distance rule.
import { composeArea, type DrawLine, type FlowerDrawSpec } from "@/lib/catalog/flower-draw";
import { insidePoly, type CoverPoint } from "@/lib/catalog/flower-cover";
import { type InstanceRequest, type ItemBuild, SceneCollector } from "@/lib/scene/collect";
import { AREA_BUDGET, AREA_BUDGET_PHONE, AREA_NEAR_MM, areaBuild, bedAt } from "@/lib/scene/flower-area";
import { coverBuild } from "@/lib/scene/flower-cover";
import { type BodyNode, transform, vec3, type Vec3 } from "@/lib/scene/types";
import { overview } from "@/lib/scene/viewpoints";
import { MODEST } from "./device";
import { mergeBodies } from "./drawn-bodies";
import { bodyGeometry } from "./scene-geometry";
import { lodVisibility } from "./scene-rules";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const lines: DrawLine[] = [{ kind: "rose", qty: 40, plant: "rose" }, { kind: "hydrangea", qty: 10, plant: "hydrangea" }, { kind: "gyps", qty: 10 }, { kind: "euca", qty: 10 }];
const roses: DrawLine[] = [{ kind: "rose", qty: 40, plant: "rose" }];
const ell = (m2: number): CoverPoint[] => {
  const a = Math.sqrt(m2 / 0.75) * 1000;
  return [[0, 0], [1, 0], [1, 0.5], [0.5, 0.5], [0.5, 1], [0, 1]].map(([x, y]) => ({ x: (x - 0.5) * a, y: (y - 0.5) * a }));
};
/** Inside, or on the line itself (the rim's own row stands exactly on it: a hundredth of a millimetre for rounding). */
const within = (poly: readonly CoverPoint[], x: number, y: number) => [[0, 0], [0.01, 0.01], [-0.01, 0.01], [0.01, -0.01], [-0.01, -0.01]].some(([a, b]) => insidePoly(poly, x + a, y + b));
const areaOf = (m2: number, mix = lines, seed = 11): FlowerDrawSpec => ({ form: "shape", w: 1000, h: 1000, lines: mix, seed, shade: "#E8A0B4", cover: [{ poly: ell(m2) }], area: true });
const H = 400;
const floor = () => ({ zMm: 0, heightMm: H });
/** How far a point is from the outline. */
const rimOf = (poly: readonly CoverPoint[], x: number, y: number) =>
  Math.min(
    ...poly.map((q, i) => {
      const r = poly[(i + 1) % poly.length];
      const u = Math.max(0, Math.min(1, ((x - q.x) * (r.x - q.x) + (y - q.y) * (r.y - q.y)) / ((r.x - q.x) ** 2 + (r.y - q.y) ** 2)));
      return Math.hypot(x - q.x - u * (r.x - q.x), y - q.y - u * (r.y - q.y));
    }),
  );
const of = (b: ItemBuild, kind: string) => b.instanced.filter((r) => r.key.startsWith(`area-${kind}`));
const isHead = (r: InstanceRequest) => r.key.startsWith("area-near:") || r.key.startsWith("area-model:");

// ── the shape ──
const spec5 = areaOf(5);
const bed = areaBuild(spec5, floor, { type: "flowers" });
const depthAt = new Map(composeArea(spec5).clusters.flat().flatMap((i) => (i.t === "head" && i.on ? [[`${i.x}:${i.y}`, i.on.d] as const] : [])));
const stood = bed.instanced.filter(isHead).map((r) => ({ z: r.at.at.z, d: depthAt.get(`${r.at.at.x}:${r.at.at.y}`)!, tilt: r.at.tiltDeg ?? 0, x: r.at.at.x, y: r.at.at.y }));
const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
const middle = stood.filter((s) => s.d >= H);
const spread = Math.max(...middle.map((s) => s.z)) - Math.min(...middle.map((s) => s.z));
assert(middle.length > 50 && spread < 60 && middle.every((s) => s.z > H * 0.8 && s.z <= H && s.tilt < 1), `past the edge the bed is level: ${middle.length} flowers within ${Math.round(spread)} mm, none leaning`);
const far = middle.filter((s) => s.d > H * 1.4);
assert(far.length > 5 && Math.abs(mean(far.map((s) => s.z)) - mean(middle.map((s) => s.z))) < 10, "…and no higher in its middle: a bed, never a hill");
const bandOf = (a: number, b: number) => mean(stood.filter((s) => s.d >= a && s.d < b).map((s) => s.z));
const rise = [bandOf(0, 50), bandOf(50, 130), bandOf(130, 230), bandOf(230, 400)];
assert(rise.every((z, i) => !i || z > rise[i - 1]) && rise[0] < H * 0.5, `the edge is soft: ${rise.map(Math.round).join(" → ")} mm from the rim in`);
assert(mean(stood.filter((s) => s.d < 50).map((s) => s.tilt)) > 40, "…its flowers leaning out over the rim");
assert(new Set(middle.map((s) => Math.round(s.z / 5))).size > 2, "…the top a little uneven, not a cut hedge");
assert(stood.every((s) => within(ell(5), s.x, s.y)), "every flower stands inside the outline");
assert(bedAt(800, 300, 300).z === 800 && bedAt(800, 300, 100).z < 800, "a shape shallower than it is high rises all the way to its middle");
assert(JSON.stringify(areaBuild(areaOf(5), floor, { type: "flowers" })) === JSON.stringify(bed), "the same seed builds the same bed");
assert(JSON.stringify(coverBuild(spec5, floor, { type: "flowers" })) === JSON.stringify(bed), "the shape-following builder builds an area as a bed");
const raised = areaBuild(spec5, () => ({ zMm: 2600, heightMm: H }), { type: "flowers" });
assert(raised.instanced.length === bed.instanced.length && raised.instanced.every((r, i) => Math.abs(r.at.at.z - bed.instanced[i].at.at.z - 2600) < 1e-6), "off the floor it is the same bed, no flowers under it");
// The foliage: under the flowers, and no bare ground between them.
for (const m2 of [5, 40, 100]) {
  const clumps = of(areaBuild(areaOf(m2), floor, { type: "flowers" }), "mass:");
  const radius = (r: InstanceRequest) => (r.parts[0] as { r: number }).r;
  let ground = 0;
  let bare = 0;
  const P = ell(m2);
  for (let x = P[0].x; x <= P[1].x; x += 40)
    for (let y = P[0].y; y <= P[4].y; y += 40) {
      if (![[-60, 0], [60, 0], [0, -60], [0, 60]].every(([a, b]) => insidePoly(P, x + a, y + b))) continue;
      ground++;
      if (!clumps.some((c) => Math.hypot(c.at.at.x - x, c.at.at.y - y) < radius(c))) bare++;
    }
  const over = Math.max(...clumps.map((c) => radius(c) - rimOf(P, c.at.at.x, c.at.at.y)));
  assert(ground > 2000 && bare / ground < 0.03 && over < 150, `${m2} m²: ${clumps.length} clumps of foliage cover the ground (${((bare / ground) * 100).toFixed(1)}% bare), ${Math.round(over)} mm past the rim at most`);
}
const clumps = of(bed, "mass:");
assert(clumps.every((c) => c.castShadow) && bed.instanced.filter((r) => !clumps.includes(r)).every((r) => r.castShadow === false), "the foliage casts the shadow, the flowers none");

// ── what it costs ──
const bodies = (builds: readonly { build: ItemBuild; at: Vec3 }[]) => {
  const c = new SceneCollector();
  builds.forEach(({ build, at }, i) => c.item(`area-${i}`, { type: "flowers" }, build, transform(at)));
  return c.nodes().filter((n): n is BodyNode => n.kind === "body");
};
const known = new Map<string, number>();
const trianglesOf = (b: BodyNode) => {
  const key = b.parts.map((p) => JSON.stringify(p)).join();
  if (!known.has(key)) known.set(key, bodyGeometry(b).reduce((n, g) => n + (g.geometry.index ? g.geometry.index.count : g.geometry.getAttribute("position").count) / 3, 0));
  return known.get(key)!;
};
/** What is drawn from `eye` (plan mm), nothing left out for being behind it. */
const drawn = (nodes: readonly BodyNode[], eye: Vec3, lodScale: number) => {
  let triangles = 0;
  let calls = 0;
  for (const b of mergeBodies(nodes)) {
    const near = Math.min(...b.instances.map((t) => Math.hypot(t.at.x - eye.x, t.at.y - eye.y, t.at.z - eye.z)));
    if (!lodVisibility(b.lod, false, near, lodScale).main) continue;
    triangles += trianglesOf(b) * b.instances.length;
    calls++;
  }
  return { triangles: Math.round(triangles), calls };
};
const flat = (s: { triangles: number; calls: number }) => `${s.triangles.toLocaleString("en")} triangles in ${s.calls} draw calls`;
const HERE = vec3(0, 0, 0);
/** Standing in the L's thick corner, the most of it near. */
const inside = (m2: number) => vec3(ell(m2)[0].x / 2, ell(m2)[0].y / 2, 1600);

areaBuild(areaOf(20, lines, 3), floor, { type: "flowers" }); // warm
for (const m2 of [5, 40, 100]) {
  const runs = Array.from({ length: 5 }, (_, i) => {
    const spec = areaOf(m2, lines, 20 + i);
    const t0 = performance.now();
    const build = areaBuild(spec, floor, { type: "flowers" });
    return { ms: performance.now() - t0, build };
  }).sort((a, b) => a.ms - b.ms);
  const { build } = runs[2];
  const heads = build.instanced.filter(isHead);
  assert(build.instanced.length <= AREA_BUDGET.instances, `${m2} m²: ${heads.length} flowers with ${of(build, "fill").length} small ones (${Math.round(heads.length / m2)} heads per m²), ${build.instanced.length} instances, built in ${Math.round(runs[2].ms)} ms (middle of 5; ${Math.round(runs[0].ms)}–${Math.round(runs[4].ms)})`);
  assert(of(build, "model:").length <= AREA_BUDGET.modelled, `…${of(build, "model:").length} of them modelled`);
  assert(of(build, "far").length === heads.length, "…each with its far bump");
  assert(new Set(of(build, "far").map((r) => trianglesOf({ ...r, kind: "body", id: "x", instances: [] }))).size === 1 && of(build, "far").every((r) => trianglesOf({ ...r, kind: "body", id: "x", instances: [] }) <= 24), "…of 24 triangles at most");
  assert([...of(build, "near:"), ...of(build, "fill")].every((r) => trianglesOf({ ...r, kind: "body", id: "x", instances: [] }) <= 170), "…and a simple near head 170 at most");
  const nodes = bodies([{ build, at: HERE }]);
  console.log(`       from inside it, full profile: ${flat(drawn(nodes, inside(m2), 1))}; from 30 m: ${flat(drawn(nodes, vec3(0, 30000, 5000), 1))}`);
  if (m2 === 100) assert(runs[2].ms < 100, "100 m² are built in under 100 ms");
}
const thick = areaBuild(areaOf(40, roses), floor, { type: "flowers" });
assert(thick.instanced.length <= AREA_BUDGET.instances, `40 m² of roses alone: ${thick.instanced.filter(isHead).length} flowers, ${thick.instanced.length} instances`);
const wide = areaBuild(areaOf(1000), floor, { type: "flowers" });
assert(wide.instanced.length <= AREA_BUDGET.instances, `1,000 m² hold the same budget (${wide.instanced.length})`);
assert(of(areaBuild(areaOf(40), floor, { type: "flowers" }, { instances: 5000, modelled: 0 }), "model:").length === 0, "a caller sharing the budget between areas gives each its part");

// Every flower is drawn once from anywhere: its near head or its far bump, never both and never neither.
const forty = areaBuild(areaOf(40), floor, { type: "flowers" });
const fortyBodies = mergeBodies(bodies([{ build: { ...forty, instanced: forty.instanced.filter((r) => isHead(r) || r.key.startsWith("area-far")) }, at: HERE }]));
for (const scale of [1, MODEST.lodScale])
  for (const eye of [inside(40), vec3(3000, 6000, 1650), vec3(0, 14000, 3000)]) {
    const seen = new Map<string, number>();
    for (const b of fortyBodies) {
      if (!b.lod) continue;
      const near = Math.min(...b.instances.map((t) => Math.hypot(t.at.x - eye.x, t.at.y - eye.y, t.at.z - eye.z)));
      const shows = lodVisibility(b.lod, false, near, scale).main;
      for (const t of b.instances) seen.set(`${t.at.x}:${t.at.y}`, (seen.get(`${t.at.x}:${t.at.y}`) ?? 0) + (shows ? 1 : 0));
    }
    assert(seen.size === forty.instanced.filter(isHead).length && [...seen.values()].every((n) => n === 1), `each of ${seen.size} flowers is drawn once (eye ${Math.round(eye.x / 1000)}, ${Math.round(eye.y / 1000)} m, detail × ${scale})`);
  }
assert(AREA_NEAR_MM === 8000, "a flower has petals up to 8 m");

// ── a hall on a phone: a 40 m² garden and a 20 m² ceiling, from the views a client's link opens on ──
const share = (m2: number) => ({ instances: Math.floor((AREA_BUDGET_PHONE.instances * m2) / 60), modelled: Math.floor((AREA_BUDGET_PHONE.modelled * m2) / 60) });
const garden = areaBuild(areaOf(40), floor, { type: "flowers", id: "garden" }, share(40));
const ceiling = areaBuild(areaOf(20, lines, 5), floor, { type: "flowers", id: "ceiling" }, share(20));
const hall = bodies([{ build: garden, at: HERE }, { build: ceiling, at: vec3(0, 0, 4000) }]);
assert(garden.instanced.length + ceiling.instanced.length <= 12000 && of(garden, "model:").length + of(ceiling, "model:").length <= 150, `garden and ceiling together: ${garden.instanced.length + ceiling.instanced.length} instances, ${of(garden, "model:").length + of(ceiling, "model:").length} modelled`);
// A hall of 20 × 14 m round them; its door in the middle of a side, the eye 2.5 m inside it.
const bounds = { minX: -10000, minY: -7000, maxX: 10000, maxY: 7000, widthMm: 20000, heightMm: 14000 };
const views: [string, Vec3][] = [["from the door on the short side", vec3(-7500, 0, 1650)], ["from the door on the long side", vec3(0, 4500, 1650)], ["from above", overview(bounds).eye]];
for (const [name, eye] of views) {
  const d = drawn(hall, eye, MODEST.lodScale);
  assert(d.triangles <= 700000, `on a phone, ${name}: ${flat(d)}`);
}
console.log(`       on a phone, standing in the garden: ${flat(drawn(hall, inside(40), MODEST.lodScale))}`);
console.log("scene flower-area self-check passed");
