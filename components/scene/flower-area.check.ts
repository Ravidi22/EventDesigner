// npm run check:scene-flower-area — a flower area in the room (EVE-211, spec §7 and §11): a level bed with
// a soft edge, and what it costs to draw: instances, modelled flowers, triangles as three builds them,
// and the time to build it. It counts through the viewer's own merge, geometry and distance rule.
import { composeArea, type DrawLine, type FlowerDrawSpec } from "@/lib/catalog/flower-draw";
import { insidePoly, type CoverPoint } from "@/lib/catalog/flower-cover";
import { type InstanceRequest, type ItemBuild, SceneCollector } from "@/lib/scene/collect";
import { AREA_BUDGET, AREA_BUDGET_PHONE, areaBuild, areaTrails, bedAt } from "@/lib/scene/flower-area";
import { coverBuild } from "@/lib/scene/flower-cover";
import { type BodyNode, transform, vec3, type Vec3 } from "@/lib/scene/types";
import { flipZ } from "@/lib/scene/overhead";
import { overview } from "@/lib/scene/viewpoints";
import { MODEST } from "./device";
import { mergeBodies } from "./drawn-bodies";
import { bodyGeometry } from "./scene-geometry";
import { BOUNCE_BY_MOOD, castsShadow, lodVisibility } from "./scene-rules";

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
const circle = (m2: number): CoverPoint[] => Array.from({ length: 48 }, (_, i) => ({ x: Math.sqrt(m2 / Math.PI) * 1000 * Math.cos((i * Math.PI) / 24), y: Math.sqrt(m2 / Math.PI) * 1000 * Math.sin((i * Math.PI) / 24) }));
const areaOf = (m2: number, mix = lines, seed = 11, shape = ell): FlowerDrawSpec => ({ form: "shape", w: 1000, h: 1000, lines: mix, seed, shade: "#E8A0B4", cover: [{ poly: shape(m2) }], area: true });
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

// ── overhead, by the mood ──
// How bright petals hung overhead are, judged against photographs: brighter in the evening than by day (the
// hall's own light is low), and dim at night, where they would else glow with no lamp near them.
assert(JSON.stringify(BOUNCE_BY_MOOD) === JSON.stringify({ day: 0.34, evening: 0.42, night: 0.14, studio: 0.3 }), "a flower ceiling's own light in each mood is as it was judged");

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
const radius = (r: InstanceRequest) => (r.parts[0] as { r: number }).r;
for (const m2 of [5, 40, 100]) {
  const clumps = of(areaBuild(areaOf(m2), floor, { type: "flowers" }), "mass:");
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
  assert(ground > 2000 && bare / ground < 0.03 && over <= 80, `${m2} m²: ${clumps.length} clumps of foliage cover the ground (${((bare / ground) * 100).toFixed(1)}% bare), ${Math.round(over)} mm past the rim at most`);
}
const clumps = of(bed, "mass:");
assert(clumps.every((c) => c.castShadow) && bed.instanced.filter((r) => !clumps.includes(r)).every((r) => r.castShadow === false), "the foliage casts the shadow, the flowers none");

// The heads clear the foliage at every height and size, and the foliage is close under them: neither
// buried in it nor standing over a hole.
for (const H of [100, 150, 200, 400])
  for (const m2 of [5, 40, 100, 500]) {
    const b = areaBuild(areaOf(m2), () => ({ zMm: 0, heightMm: H }), { type: "flowers" });
    const mass = of(b, "mass:").map((r) => ({ ...r.at.at, r: radius(r), up: radius(r) * (r.parts[0] as { squash: number }).squash }));
    const over = (x: number, y: number) => mass.reduce((top, c) => {
      const q = 1 - ((c.x - x) ** 2 + (c.y - y) ** 2) / c.r ** 2;
      return q > 0 ? Math.max(top, c.z + c.up * Math.sqrt(q)) : top;
    }, 0);
    const heads = b.instanced.filter(isHead).map((r) => ({ ...r.at.at, r: (r.parts[0] as { r: number }).r }));
    const buried = heads.filter((h) => over(h.x, h.y) > h.z + h.r * 0.5).length / heads.length;
    const level = heads.filter((h) => rimOf(ell(m2), h.x, h.y) > Math.max(H, 400));
    const gap = H - mean(level.map((h) => over(h.x, h.y)).filter((z) => z > 0));
    assert(buried < 0.03 && gap > 40 && gap < 95, `${H / 10} cm high, ${m2} m²: ${(buried * 100).toFixed(1)}% of the heads under foliage, its top ${Math.round(gap)} mm below the bed's`);
  }
// Turned over for a ceiling (./overhead.ts flipZ): a far bump looks down and out where its near head does.
{
  const hung = flipZ(bed, H);
  const near = new Map(hung.instanced.filter(isHead).map((r) => [`${r.at.at.x}:${r.at.at.y}`, r]));
  const bumps = of(hung, "far");
  assert(bumps.length > 500 && bumps.every((r) => {
    const twin = near.get(`${r.at.at.x}:${r.at.at.y}`)!;
    return Math.abs(r.at.at.z - twin.at.at.z) < 1 && (twin.parts[0].shape !== "bloom" || r.at.tiltDeg === twin.at.tiltDeg) && (r.at.tiltDeg ?? 0) >= 90;
  }), "hung, every far flower is turned over with its near one, at its height");
}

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
}
const thick = areaBuild(areaOf(40, roses), floor, { type: "flowers" });
assert(thick.instanced.length <= AREA_BUDGET.instances, `40 m² of roses alone: ${thick.instanced.filter(isHead).length} flowers, ${thick.instanced.length} instances`);
const garden3 = areaBuild(areaOf(40, ["tulip", "lily", "daisy"].map((kind) => ({ kind, qty: 10, plant: kind }) as DrawLine)), floor, { type: "flowers" });
assert(of(garden3, "model:").length > 0 && of(garden3, "model:").length <= AREA_BUDGET.modelled, `tulips, lilies and daisies have the plant's own model (${of(garden3, "model:").length})`);
const wide = areaBuild(areaOf(1000), floor, { type: "flowers" });
assert(wide.instanced.length <= AREA_BUDGET.instances, `1,000 m² hold the same budget (${wide.instanced.length})`);
assert(of(areaBuild(areaOf(40), floor, { type: "flowers" }, { ...AREA_BUDGET, instances: 5000, modelled: 0 }), "model:").length === 0, "a caller sharing the budget between areas gives each its part");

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
assert(AREA_BUDGET.nearMm === 5500 && AREA_BUDGET_PHONE.nearMm * MODEST.lodScale === 2000, "a flower has petals up to 5.5 m, on a phone up to 2 m");
// What carries the look: leaves on the ground, a mophead in florets near and far, the slope filled in, and
// where the budget is short of flowers a second layer on the clumps — none of them past the budget.
{
  const hundred = areaBuild(areaOf(100), floor, { type: "flowers" });
  assert(forty.parts.some((p) => p.shape === "plane" && p.at.z > 0 && p.at.z < 20), "the ground under an area is leaves");
  const mops = forty.instanced.filter((r) => /:hydrangea:/.test(r.key));
  assert(mops.length > 0 && mops.every((r) => r.material.kind === (r.key.startsWith("area-far") || r.key.startsWith("area-edge-far") ? "blooms" : "florets") && r.parts.every((p) => p.shape === "bloom" && (p.form === "mop" || p.form === "mop-far"))), `every mophead is its florets, near and far, never a model (${mops.length})`);
  assert(of(forty, "edge:").length > 0 && of(forty, "edge:").length === of(forty, "edge-far").length, `${of(forty, "edge:").length} more flowers fill the slope, each with its far one`);
  // The side of a bed is a wall at its rim: beside three areas sharing the budget it was a dark band with a flower here and there.
  const third = areaBuild(areaOf(40), floor, { type: "flowers" }, { ...AREA_BUDGET, instances: Math.floor(AREA_BUDGET.instances / 3) });
  const foot = of(third, "edge:").filter((r) => r.at.at.z < H * 0.4).length;
  const rim = third.instanced.filter((r) => r.key.endsWith(":rim"));
  assert(foot > 100 && rim.length > 100 && rim.every((r) => r.parts.filter((p) => p.shape === "bloom").length === 4), `a bed's side has flowers down to its foot, on a third of the budget too: ${foot} low ones and four on each of ${rim.length} clumps`);
  const dips = rim.flatMap((r) => r.parts.flatMap((p) => (p.shape === "bloom" ? [r.at.at.z + p.at.z - p.r * 0.9] : [])));
  assert(Math.min(...dips) >= 12, `…none of them down in the bed's contact shadow (the lowest ${Math.round(Math.min(...dips))} mm up)`);
  const second = hundred.instanced.filter((r) => r.key.endsWith(":low"));
  assert(second.length > 0 && second.every((r) => r.parts.filter((p) => p.shape === "bloom").length <= 12), `100 m²: ${second.length} clumps carry a second layer`);
  const casting = second.map((r) => r.parts.filter((p) => castsShadow(("material" in p && p.material) || r.material)).map((p) => p.shape).join());
  assert(casting.every((c) => c === "blob"), "…whose flowers cast no shadow either: only the mound does");
  const on = (b: ReturnType<typeof areaBuild>) => b.instanced.find((r) => r.key.endsWith(":low"))?.parts.filter((p) => p.shape === "bloom").length ?? 0;
  assert(on(areaBuild(areaOf(5), floor, { type: "flowers" })) < on(hundred), "…5 m² need less of one");
}
// Overhead, seen from below: no slab, its edge made of flowers and greenery at many heights, its petals
// passing the light on.
{
  const up = areaBuild(areaOf(20), floor, { type: "flowers" }, AREA_BUDGET, 150);
  assert(!up.parts.some((p) => p.shape === "plane") && up.instanced.filter((r) => ["petal", "florets", "blooms"].includes(r.material.kind)).every((r) => r.material.hung), "a ceiling has no sheet of leaves, and its petals are lit from below");
  const top = of(up, "edge:").filter((r) => rimOf(ell(20), r.at.at.x, r.at.at.y) < 20).map((r) => r.at.at.z);
  assert(top.length > 60 && Math.max(...top) - Math.min(...top) > 60 && Math.min(...top) >= 0, `…${top.length} flowers are its edge, ${Math.round(Math.max(...top) - Math.min(...top))} mm from the lowest to the highest`);
  assert(areaBuild(areaOf(20), floor, { type: "flowers" }, AREA_BUDGET, 0).instanced.every((r) => r.at.at.z >= -1e-9), "…and none through a ceiling it lies against");
  // None floats: each stands in the leaves (a clump and the sprigs on it), or leans on one that does.
  const LEAF_OVER_MM = 40;
  const box = (w: number, d: number) => (): CoverPoint[] => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => ({ x: x / 2, y: y / 2 }));
  for (const [name, shape, m2, high, open] of [["5 × 4 m", box(5000, 4000), 20, 300, 150], ["5 × 4 m, 60 cm high", box(5000, 4000), 20, 600, 150], ["5 × 4 m, 15 cm high", box(5000, 4000), 20, 150, 150], ["an L against the ceiling", ell, 20, 400, 0], ["100 m²", ell, 100, 400, 150], ["a band 60 cm wide", box(6000, 600), 3.6, 300, 150]] as const) {
    const b = areaBuild(areaOf(m2, lines, 11, shape), () => ({ zMm: 0, heightMm: high }), { type: "flowers" }, AREA_BUDGET, open);
    const leaves = of(b, "mass:").flatMap((r) => r.parts.flatMap((p) => (p.shape === "blob" ? [{ ...r.at.at, r: p.r, squash: p.squash ?? 1 }] : [])));
    const heads = b.instanced.filter((r) => isHead(r) || r.key.startsWith("area-edge:")).map((r) => ({ ...r.at.at, r: (r.parts[0] as { r: number }).r }));
    let held = heads.filter((h) => leaves.some((l) => Math.hypot(h.x - l.x, h.y - l.y, (h.z - l.z) / l.squash) < l.r + LEAF_OVER_MM + h.r * 0.7));
    let rest = heads.filter((h) => !held.includes(h));
    for (let more = held; more.length && rest.length; ) {
      more = rest.filter((h) => held.some((o) => Math.hypot(h.x - o.x, h.y - o.y, h.z - o.z) < (h.r + o.r) * 0.8));
      held = held.concat(more);
      rest = rest.filter((h) => !more.includes(h));
    }
    const over = heads.filter((h) => h.z < -1e-9).length;
    assert(heads.length > 60 && rest.length === 0 && over === 0, `…${name}: none of its ${heads.length} heads floats (${rest.length}), nor has its middle over the top (${over})`);
  }
  const trails = areaTrails(areaOf(20), H, { type: "flowers" }, 420, 150);
  const ends = trails.map((r) => r.at.at.z + Math.min(...r.parts.flatMap((p) => (p.shape === "leaves" ? p.cards.map((c) => c.z - c.size / 2) : []))));
  assert(trails.length > 80 && trails.length <= 420 && Math.min(...ends) >= -141 && new Set(ends.map((z) => Math.round(z / 20))).size > 12, `…${trails.length} trails of greenery, none alike, the longest ${Math.round(-Math.min(...ends))} mm under it`);
}
// A full budget lets go of the small flowers first, evenly: about one in four stays.
{
  const full = areaBuild(areaOf(100), floor, { type: "flowers" });
  const [heads, small] = [full.instanced.filter(isHead).length, of(full, "fill").length];
  assert(heads > 3000 && small / heads > 0.15 && small / heads < 0.35, `100 m²: ${heads} heads with ${small} small ones`);
  const third = of(full, "fill").filter((r) => r.at.at.x < ell(100)[0].x / 3).length / small;
  assert(third > 0.35 && third < 0.55, `…the small ones all over it (${third.toFixed(2)} of them on 4/9 of it)`);
}

// ── a hall on a phone: a 40 m² garden and a 20 m² ceiling, from the views a client's link opens on ──
const share = (m2: number) => ({ ...AREA_BUDGET_PHONE, instances: Math.floor((AREA_BUDGET_PHONE.instances * m2) / 60), modelled: Math.floor((AREA_BUDGET_PHONE.modelled * m2) / 60) });
// A hall of 20 × 14 m round them, a door in the middle of each side, the eye 2.5 m inside it.
const bounds = { minX: -10000, minY: -7000, maxX: 10000, maxY: 7000, widthMm: 20000, heightMm: 14000 };
let worst = { triangles: 0, name: "" };
for (const [mixName, mix] of [["a mix", lines], ["roses only", roses]] as const)
  for (const [shapeName, shape] of [["an L", ell], ["a circle", circle]] as const) {
    const garden = areaBuild(areaOf(40, mix, 11, shape), floor, { type: "flowers", id: "garden" }, share(40));
    const ceiling = areaBuild(areaOf(20, mix, 5, shape), floor, { type: "flowers", id: "ceiling" }, share(20));
    const hall = bodies([{ build: garden, at: HERE }, { build: ceiling, at: vec3(0, 0, 4000) }]);
    const count = garden.instanced.length + ceiling.instanced.length;
    const models = of(garden, "model:").length + of(ceiling, "model:").length;
    assert(count <= 12000 && models <= 150, `${mixName} in ${shapeName}, garden and ceiling together: ${count} instances, ${models} modelled`);
    const edge = shape === ell ? ell(40)[1].x : Math.sqrt(40 / Math.PI) * 1000;
    const opening: [string, Vec3][] = [["short side's door", vec3(-7500, 0, 1650)], ["other short side's", vec3(7500, 0, 1650)], ["long side's door", vec3(0, 4500, 1650)], ["other long side's", vec3(0, -4500, 1650)], ["from above", overview(bounds).eye]];
    const walking: [string, Vec3][] = [["1 m from it", vec3(-edge - 1000, 0, 1650)], ["at its edge", vec3(-edge, 0, 1650)], ["inside it", shape === ell ? inside(40) : vec3(0, 0, 1600)]];
    for (const [name, eye] of [...opening, ...walking]) {
      const d = drawn(hall, eye, MODEST.lodScale);
      if (d.triangles > worst.triangles) worst = { triangles: d.triangles, name: `${mixName} in ${shapeName}, ${name}` };
      assert(d.triangles <= 700000, `  phone, ${name}: ${flat(d)}`);
    }
  }
console.log(`       the most a phone draws: ${worst.triangles.toLocaleString("en")} (${worst.name})`);
console.log("scene flower-area self-check passed");
