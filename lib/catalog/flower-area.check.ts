// npm run check:flower-area — a flower area's flowers keep their real size, stay inside their outline and
// where they were, however large it is (EVE-211, spec §11). The room's half is components/scene/flower-area.check.ts.
import { evenOrder, insidePoly, polyArea, type CoverPoint } from "./flower-cover";
import { AREA_MAX_HEADS, areaGround, areaTile, composeArea, composeFlowers, COVER_PLAN_MAX, type DrawLine, type FlowerDrawSpec, type FlowerItem } from "./flower-draw";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
type Head = Extract<FlowerItem, { t: "head" | "fill" }>;
const flowersOf = (items: readonly FlowerItem[]) => items.filter((i): i is Head => i.t === "head" || i.t === "fill");
const headsOf = (items: readonly FlowerItem[]) => items.filter((i): i is Head => i.t === "head");
const lines: DrawLine[] = [{ kind: "rose", qty: 40, plant: "rose" }, { kind: "hydrangea", qty: 10, plant: "hydrangea" }, { kind: "gyps", qty: 10 }, { kind: "euca", qty: 10 }];
/** An L of `m2` square metres: three quarters of its square. */
const ell = (m2: number): CoverPoint[] => {
  const a = Math.sqrt(m2 / 0.75) * 1000;
  return [[0, 0], [1, 0], [1, 0.5], [0.5, 0.5], [0.5, 1], [0, 1]].map(([x, y]) => ({ x: (x - 0.5) * a, y: (y - 0.5) * a }));
};
/** Inside, or on the line itself (the rim's own row stands exactly on it: a hundredth of a millimetre for rounding). */
const within = (poly: readonly CoverPoint[], x: number, y: number) => [[0, 0], [0.01, 0.01], [-0.01, 0.01], [0.01, -0.01], [-0.01, -0.01]].some(([a, b]) => insidePoly(poly, x + a, y + b));
const areaOf = (m2: number, patch: Partial<FlowerDrawSpec> = {}): FlowerDrawSpec => {
  const poly = ell(m2);
  const a = poly[1].x - poly[0].x;
  return { form: "shape", w: a, h: a, lines, seed: 11, shade: "#E8A0B4", cover: [{ poly }], area: true, ...patch };
};
const sizes = (items: readonly FlowerItem[]) => [...new Set(headsOf(items).map((i) => `${i.kind}:${i.r}`))].sort().join();
const text = (x: unknown) => JSON.stringify(x);

const SIZES = [1, 2, 5, 15, 40, 100];
const real = sizes(composeFlowers(areaOf(1, { area: undefined })));
for (const m2 of SIZES) {
  const spec = areaOf(m2);
  const poly = spec.cover![0].poly;
  const room = composeArea(spec).clusters.flat();
  const plan = composeFlowers(spec);
  assert(Math.abs(polyArea(poly) / 1e6 - m2) < 0.01, `${m2} m²: ${headsOf(room).length} heads for the room (${Math.round(headsOf(room).length / m2)} per m²), ${flowersOf(plan).length} flowers on the plan`);
  assert(sizes(room) === real && sizes(plan) === real, "…every head its real size");
  assert(flowersOf(room).every((i) => within(poly, i.x, i.y)), "…every flower inside its outline");
  assert(flowersOf(plan).length <= COVER_PLAN_MAX && flowersOf(plan).length > (m2 >= 15 ? COVER_PLAN_MAX * 0.95 : 60), "…the plan within its 700");
  const there = new Set(flowersOf(room).map(text));
  assert(flowersOf(plan).every((i) => there.has(text(i))), "…each of them one of the room's, where it stands there");
  assert(text(composeFlowers(areaOf(m2))) === text(plan) && text(composeArea(areaOf(m2))) === text(composeArea(spec)), "…and the same seed gives the same places");
}
assert(text(composeFlowers(areaOf(5, { seed: 12 }))) !== text(composeFlowers(areaOf(5))), "another seed, other places");
assert(headsOf(composeArea(areaOf(1000)).clusters.flat()).length <= AREA_MAX_HEADS * 1.15, "1,000 m² are still laid out within the budget");
const grown = headsOf(composeFlowers(areaOf(40, { area: undefined })));
assert(Math.max(...grown.map((i) => i.r)) > 120, "an arrangement that is no area still grows its heads, as before");

// Fewer is thinner, never patchy: a share of the area's flowers is that share of every part of it.
for (const share of [0.12, 0.3, 0.7]) {
  const all = composeArea(areaOf(40)).clusters.map((c) => flowersOf(c)[0]);
  const few = all.slice(0, Math.round(all.length * share));
  const cell = (i: Head) => `${Math.floor(i.x / 1500)}:${Math.floor(i.y / 1500)}`;
  const count = (list: Head[]) => list.reduce((m, i) => m.set(cell(i), (m.get(cell(i)) ?? 0) + 1), new Map<string, number>());
  const whole = count(all);
  const part = count(few);
  const off = [...whole].filter(([, n]) => n > 80).map(([c, n]) => (part.get(c) ?? 0) / n / share);
  assert(off.length > 8 && Math.min(...off) > 0.7 && Math.max(...off) < 1.35, `${share * 100}% of the flowers: every 1.5 m of the area keeps ${Math.min(...off).toFixed(2)}–${Math.max(...off).toFixed(2)} of its share`);
  const roses = (list: Head[]) => list.filter((i) => i.kind === "rose").length / list.length;
  assert(Math.abs(roses(few) - roses(all)) < 0.05, "…in the same mix");
}
assert([...evenOrder(ell(3).concat(ell(7)))].sort((a, b) => a - b).every((v, i) => v === i) && evenOrder([]).length === 0 && evenOrder([{ x: 1, y: 1 }]).join() === "0", "the even order holds every point once");
// A strip narrower than a flower is one row of them.
const strip = areaOf(1, { w: 4000, h: 40, cover: [{ poly: [{ x: -2000, y: -20 }, { x: 2000, y: -20 }, { x: 2000, y: 20 }, { x: -2000, y: 20 }] }] });
const row = headsOf(composeFlowers(strip));
assert(row.length > 30 && row.every((i) => Math.abs(i.y) <= 20) && sizes(row) === real, `a strip narrower than a flower is one row (${row.length})`);
// No area to fill: nothing is laid, on the plan or in the room.
const corners = (...at: [number, number][]) => at.map(([x, y]) => ({ x, y }));
for (const [name, poly] of Object.entries({ "a line": corners([0, 0], [1000, 0], [2000, 0]), "a point": corners([5, 5], [5, 5], [5, 5]), "2 × 2 cm": corners([0, 0], [20, 0], [20, 20], [0, 20]), "under 0.1 m²": corners([0, 0], [390, 0], [390, 250], [0, 250]) })) {
  const none = areaOf(1, { w: 1000, h: 1000, cover: [{ poly }] });
  assert(composeArea(none).clusters.length === 0 && flowersOf(composeFlowers(none)).length === 0, `${name} is no area: no flower`);
}
// The plan draws 700 flowers at most; past that one repeating tile of the same flowers fills between them.
{
  const box = (m: number): FlowerDrawSpec => ({ ...areaOf(m * m), cover: undefined, w: m * 1000, h: m * 1000 }) as FlowerDrawSpec;
  assert(areaTile(box(1)) === null, "a small area is all its own flowers, no tile");
  const tile = areaTile(box(8))!;
  const sizes = new Set(flowersOf(composeFlowers(box(8))).map((f) => Math.round(f.r)));
  assert(tile.dots.length >= 144 && tile.dots.every((d) => sizes.has(Math.round(d.r))), `64 m² has a tile of ${tile.dots.length} flowers at their real size`);
  // What shows between them is the mix's own colour: leaves there made a pink garden read as grey.
  const LEAF = "#7f9a78";
  const pink = areaGround({ ...box(8), shade: undefined, lines: [{ kind: "rose", qty: 10, colour: "#E8BCCE" }, { kind: "euca", qty: 10 }] }, LEAF);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(pink.slice(i, i + 2), 16));
  assert(r - g > 30 && b > g, `between pink roses it is a deeper pink (${pink})`);
  assert(areaGround({ ...box(8), lines: [{ kind: "euca", qty: 10 }] }, LEAF) === LEAF, "…and leaves, where the mix is greens alone");
}
console.log("flower-area self-check passed");
