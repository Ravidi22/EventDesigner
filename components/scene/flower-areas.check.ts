// npm run check:scene-flower-areas — a room's flower areas together (EVE-211 step 5): one budget between
// them, a phone's smaller one, how they stand and hang, and that one built stays built when something
// else in the room changes. One area by itself is check:scene-flower-area's.
import { primeCatalog } from "@/lib/catalog/storage";
import type { Product } from "@/lib/catalog/types";
import type { Placement } from "@/lib/design-document/types";
import { buildScene } from "@/lib/scene/build";
import { FIXTURE_PRODUCTS, fixtureInput } from "@/lib/scene/fixture";
import { AREA_BUDGET, AREA_BUDGET_PHONE, areaBuild } from "@/lib/scene/flower-area";
import { splitBudget } from "@/lib/scene/flower-area-nodes";
import type { BodyNode, SceneInput } from "@/lib/scene/types";
import { flowerAreaOf } from "@/lib/studio/flower-area";
import { HANG_OPEN_SKY_MM } from "@/lib/studio/hang";
import { MODEST } from "./device";
import { mergeBodies } from "./drawn-bodies";
import { bodyGeometry } from "./scene-geometry";
import { lodVisibility } from "./scene-rules";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const NINE = ["rose", "peony", "hydrangea", "tulip", "daisy", "lily", "gyps", "euca", "fern"];
const mixOf = (id: string, layer: "floor" | "ceiling", kinds: string[]): Product =>
  ({
    id, name: id, category: "flower-arrangements", layer, dimensions: { diameterMm: 500, heightMm: 400 }, categoryFields: { stems: 16 }, styleTags: [], variants: [{ id: `v-${id}`, name: "ורוד", swatch: "#e8a0b4" }],
    flowers: kinds.map((kind, i) => ({ id: `l${i}`, name: kind, qty: 6, kind })), priceUnit: "m2", appearance: { shape: "circle", arrangement: { area: true } },
  }) as unknown as Product;
const garden = mixOf("garden", "floor", ["rose", "hydrangea", "gyps", "euca"]);
const layer = mixOf("layer", "ceiling", ["rose", "gyps"]);
const nine = mixOf("nine", "floor", NINE);

const base = fixtureInput();
primeCatalog([...FIXTURE_PRODUCTS, garden, layer, nine]);
const area = (id: string, mix: Product, w: number, d: number, x: number, y: number, patch: Partial<Placement> = {}): Placement =>
  ({
    id, variantId: `v-${mix.id}`, layer: mix.layer, quantity: 1, position: { x, y }, rotation: 0, scale: 1, sizeMm: { widthMm: w, depthMm: d }, flowerArea: {},
    outline: [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => ({ x: a / 2, y: b / 2 })), ...patch,
  }) as Placement;
const room = (areas: Placement[], patch: Partial<SceneInput> = {}, rest: Placement[] = []): SceneInput => ({ ...base, doc: { ...base.doc, tables: [], groups: [], placements: [...rest, ...areas] }, ...patch });
const bodiesOf = (input: SceneInput) => buildScene(input).nodes.filter((n): n is BodyNode => n.kind === "body");
const own = (nodes: readonly BodyNode[], id: string) => nodes.filter((n) => n.tag.id === id);
const flowersIn = (nodes: readonly BodyNode[]) => nodes.filter((n) => n.kept && n.tag.type !== "contact" && !n.id.endsWith("~cables"));
const count = (nodes: readonly BodyNode[]) => flowersIn(nodes).reduce((n, b) => n + b.instances.length, 0);
const cablesOf = (nodes: readonly BodyNode[], id: string) => own(nodes, id).find((n) => n.id.includes("~cables"));

// ── one budget ──
assert(JSON.stringify(splitBudget([{ mm2: 40, cost: 9e9 }, { mm2: 20, cost: 9e9 }], 12000)) === "[8000,4000]", "two areas that want more share it by m²");
assert(JSON.stringify(splitBudget([{ mm2: 40, cost: 9e9 }, { mm2: 40, cost: 1000 }], 12000)) === "[11000,1000]", "what a small one does not need goes to the other");
assert(JSON.stringify(splitBudget([{ mm2: 10, cost: 100 }, { mm2: 10, cost: 5000 }, { mm2: 10, cost: 9e9 }], 12000)) === "[100,5000,6900]", "…again and again, until nothing is left over");
assert(splitBudget([], 12000).length === 0, "a room with none asks for nothing");
const many = Array.from({ length: 6 }, (_, i) => area(`m${i}`, garden, 3000, 4000, 2000 + i * 3100, 3000));
for (const [who, phone, whole] of [["a computer", false, AREA_BUDGET], ["a phone", true, AREA_BUDGET_PHONE]] as const) {
  const nodes = bodiesOf(room([...many, area("up", layer, 5000, 4000, 8000, 8000)], { phone }));
  assert(count(nodes) <= whole.instances, `seven areas on ${who} draw ${count(nodes)} instances together, ${whole.instances} at most`);
}
// The foliage of a small share never takes the flowers' place.
{
  const view = flowerAreaOf(area("s", garden, 6000, 5000, 0, 0), garden)!;
  for (const instances of [300, 600, 1500]) {
    const build = areaBuild(view.spec, () => ({ zMm: 0, heightMm: 400 }), { type: "flowers" }, { instances, modelled: 0, nearMm: 8000 });
    const green = build.instanced.filter((r) => r.key.startsWith("area-mass:")).length;
    const heads = build.instanced.filter((r) => /^area-(near|edge):/.test(r.key)).length;
    assert(build.instanced.length <= instances && green <= instances * 0.27 && heads > instances * 0.25, `30 m² in ${instances} instances: ${heads} flowers and ${green} of foliage`);
  }
}

// ── built once ──
const two = [area("a", garden, 8000, 5000, 5000, 4000), area("b", garden, 5000, 4000, 14000, 4000)];
const chair = (x: number) => ({ id: "ch", variantId: "v-chair-ivory", layer: "floor", quantity: 1, position: { x, y: 10000 }, rotation: 0, scale: 1 }) as Placement;
const first = bodiesOf(room(two, {}, [chair(3000)]));
const t0 = performance.now();
const again = bodiesOf(room(two.map((p) => ({ ...p })), {}, [chair(4000)]));
const rebuilt = performance.now() - t0;
const same = (x: readonly BodyNode[], y: readonly BodyNode[]) => x.length > 0 && x.length === y.length && x.every((n, i) => n === y[i]);
assert(same(own(first, "a"), own(again, "a")) && same(own(first, "b"), own(again, "b")), `a chair moved: both areas are the very same nodes (the room again in ${Math.round(rebuilt)} ms)`);
const drawnBefore = new Set(mergeBodies(first).filter((n) => n.kept));
const drawnAfter = mergeBodies(again).filter((n) => n.kept);
// The foliage and the shadow of two areas are one mesh between them, filled again: a few hundred instances.
const filled = drawnAfter.filter((n) => !drawnBefore.has(n));
assert(drawnAfter.length > 0 && filled.every((n) => !n.lod), `…and every flower's mesh is the same one (${drawnAfter.length - filled.length} kept, ${filled.length} shared by both areas filled again)`);
const moved = bodiesOf(room([{ ...two[0], position: { x: 5100, y: 4000 } }, two[1]]));
assert(!own(moved, "a").some((n) => own(first, "a").includes(n)) && same(own(first, "b"), own(moved, "b")), "one area moved: the other is untouched");
const spots = (id: string) => JSON.stringify(own(first, id).filter((n) => n.lod?.tier === "near").map((n) => n.instances.slice(0, 5).map((t) => t.tiltDeg)));
assert(spots("a") !== spots("b"), "two areas of one mix are not one picture twice");
for (const n of drawnAfter) if (n.instances.length < 1) throw new Error("FAIL: an empty mesh");
const total = (list: readonly { instances: readonly unknown[] }[]) => list.reduce((s, n) => s + n.instances.length, 0);
assert(total(mergeBodies(first)) === total(first) && total(mergeBodies(again)) === total(again) && total(mergeBodies(again)) === total(again), "merged over and over, no flower is lost or drawn twice");

// ── standing and hanging ──
const zs = (nodes: readonly BodyNode[]) => flowersIn(nodes).filter((n) => n.lod).flatMap((n) => n.instances.map((t) => t.at.z));
assert(Math.min(...zs(own(first, "a"))) >= 0 && Math.max(...zs(own(first, "a"))) <= 401, "a garden stands on the floor, as high as its row");
const shade = first.filter((n) => n.tag.type === "contact" && n.kept);
assert(shade.length > 0 && !first.some((n) => n.kept && n.tag.type === "contact" && n.castShadow !== false), "a soft contact shadow follows its edge");
const hall = bodiesOf(room([area("up", layer, 5000, 4000, 8000, 6000)]));
assert(Math.max(...zs(own(hall, "up"))) <= 4001 && Math.min(...zs(own(hall, "up"))) >= 3599 && !cablesOf(hall, "up"), "a ceiling layer lies against the hall's 4 m ceiling, with nothing holding it to see");
assert(!hall.some((n) => n.kept && n.tag.type === "contact"), "…and no shadow of it on the floor's edge");
const low = bodiesOf(room([area("up", layer, 5000, 4000, 8000, 6000, { hangHeightMm: 2600 })]));
const held = cablesOf(low, "up")!;
assert(held.parts.length >= 8 && held.parts.length <= 16 && Math.min(...zs(own(low, "up"))) >= 2599, `hung at 2.60 it hangs from ${held.parts.length} cables, 1.5 m apart round its edge`);
const sky = bodiesOf(room([area("up", layer, 4000, 4000, 26000, 6000)]));
assert(!cablesOf(sky, "up") && Math.abs(Math.min(...zs(own(sky, "up"))) - HANG_OPEN_SKY_MM) < 60, "over the open terrace it hangs at the open sky's height, on nothing");

// ── what it costs ──
const tris = new Map<string, number>();
const trianglesOf = (b: BodyNode) => {
  const key = JSON.stringify(b.parts);
  if (!tris.has(key)) tris.set(key, bodyGeometry(b).reduce((n, g) => n + (g.geometry.index ? g.geometry.index.count : g.geometry.getAttribute("position").count) / 3, 0));
  return tris.get(key)!;
};
const cost = (nodes: readonly BodyNode[], eye: { x: number; y: number; z: number }, scale: number) => {
  let [t, calls] = [0, 0];
  for (const b of mergeBodies(nodes.filter((n) => n.kept))) {
    const d = Math.min(...b.instances.map((q) => Math.hypot(q.at.x - eye.x, q.at.y - eye.y, q.at.z - eye.z)));
    if (!lodVisibility(b.lod, false, d, scale).main) continue;
    t += trianglesOf(b) * b.instances.length;
    calls++;
  }
  return { t: Math.round(t), calls };
};
const hallOf = (phone: boolean, mix = garden) => bodiesOf(room([area("g", mix, 8000, 5000, 9000, 6000), area("up", layer, 5000, 4000, 9000, 6000)], { phone }));
for (const [where, eye] of [["the door", { x: 10900, y: 11000, z: 1650 }], ["inside it", { x: 9000, y: 6000, z: 1600 }]] as const) {
  const phone = cost(hallOf(true), eye, MODEST.lodScale);
  assert(phone.t <= 700000, `on a phone from ${where}: ${phone.t.toLocaleString("en")} triangles in ${phone.calls} draw calls`);
  const [desk, rich] = [cost(hallOf(false), eye, 1), cost(hallOf(false, nine), eye, 1)];
  console.log(`       a computer from ${where}: ${desk.t.toLocaleString("en")} in ${desk.calls}; a mix of nine: ${rich.t.toLocaleString("en")} in ${rich.calls}`);
}
{
  bodiesOf(room([])); // warm
  const without = Array.from({ length: 5 }, () => { const s = performance.now(); buildScene(room([])); return performance.now() - s; }).sort((a, b) => a - b)[0];
  const withIt = Array.from({ length: 5 }, (_, i) => { const s = performance.now(); buildScene(room([area(`h${i}`, garden, 12500, 8000, 9000, 6000)])); return performance.now() - s; }).sort((a, b) => a - b)[0];
  // The best of five of each: a busy CI machine only ever makes one slower.
  assert(withIt - without < 150, `100 m² add ${Math.round(withIt - without)} ms to a build (the spec's limit is 100 on a designer's machine)`);
}
console.log("scene flower-areas self-check passed");
