// npm run check:flower-draw — the self-check of ./flower-draw.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { createHash } from "node:crypto";
import type { Footprint } from "@/lib/studio/footprint";
import type { ArrangementSpec, Product } from "./types";
import { FLOWER_KIND_BY_ID } from "./flower-kinds";
import { composeFlowers, DEFAULT_SHADE, defaultFlowerForm, defaultMix, FALL_SPILL, FLOWER_FORMS, lineColours, TAU, type FlowerDrawSpec, type FlowerForm, type FlowerItem } from "./flower-draw";
import { flowerDrawSpecOf } from "./flower-spec";

// ponytail: self-check. Run: npm run check:flower-draw
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const mixLines = defaultMix();
const spec = (form: FlowerForm, w: number, h = w, seed = 7, lines = mixLines): FlowerDrawSpec => ({ form, w, h, lines, seed, shade: "#E8A0B4" });

const one = spec("dome", 600);
const a = composeFlowers(one);
assert(composeFlowers(one) === a, "the same spec object is laid out once");
assert(JSON.stringify(composeFlowers(spec("dome", 600))) === JSON.stringify(a), "the same seed lays out the same");
assert(JSON.stringify(composeFlowers(spec("dome", 600, 600, 8))) !== JSON.stringify(a), "a different seed lays out differently");

const heads = (items: FlowerItem[]) => items.filter((i) => i.t === "head");
assert(heads(a).length > 10, "a ⌀60 dome shows a good number of heads");
assert(heads(composeFlowers(spec("dome", 200))).length < heads(a).length, "a ⌀20 posy shows fewer heads than a ⌀60 — not smaller ones");
const rose = heads(a).find((i) => i.t === "head" && i.kind === "rose");
assert(!!rose && rose.t === "head" && Math.abs(rose.r - 38) < 1, "a rose head is its real size whatever the arrangement");

// Everything stays inside the box, with a hair of slack for a sprig's leaf past the rim.
// (A covered shape's rim heads and sprigs stand a little over its edge by design.)
for (const form of FLOWER_FORMS.filter((f) => f !== "shape")) {
  const w = form === "runner" ? 1600 : 600;
  const h = form === "runner" ? 360 : 600;
  for (const it of composeFlowers(spec(form, w, h))) {
    if (it.t === "head" || it.t === "fill") assert(Math.abs(it.x) + it.r <= w / 2 * 1.08 && Math.abs(it.y) + it.r <= h / 2 * 1.08, `${form}: a ${it.kind} head stays inside the box`);
    if (it.t === "green" || it.t === "trail") {
      const tip = { x: it.x + Math.cos(it.ang) * it.len, y: it.y + Math.sin(it.ang) * it.len };
      assert(Math.abs(tip.x) <= w / 2 * 1.08 && Math.abs(tip.y) <= h / 2 * 1.08, `${form}: a sprig's tip stays inside the box`);
    }
  }
}

const runner = composeFlowers(spec("runner", 1600, 360));
const xs = runner.filter((i) => i.t === "green").map((i) => (i as { x: number }).x);
assert(Math.max(...xs) - Math.min(...xs) > 1600 * 0.7, "a runner's greens run the length of it");
const tall = composeFlowers(spec("runner", 360, 1600));
const ys = tall.filter((i) => i.t === "green").map((i) => (i as { y: number }).y);
assert(Math.max(...ys) - Math.min(...ys) > 1600 * 0.7, "a runner along y is turned, not squashed");

assert(heads(composeFlowers(spec("single", 76))).length === 1, "a single stem is one head");
const sprig = composeFlowers(spec("single", 300, 60, 1, [{ kind: "euca", qty: 1 }]));
assert(sprig.length === 1 && sprig[0].t === "green", "a single green is one sprig");

assert(defaultFlowerForm(250, 300, 300) === "cushion", "a 25cm arrangement is a cushion");
assert(defaultFlowerForm(900, 900, 900) === "dome", "a 90cm one is a dome");
assert(defaultFlowerForm(undefined, 300, 300) === "dome", "no height: a dome");
assert(defaultFlowerForm(300, 1600, 360) === "runner", "a strip is a runner whatever its height");
assert(defaultFlowerForm(300, 3000, 1500) === "shape" && defaultFlowerForm(300, 700, 600) === "cushion", "a box neither a strip nor near square is covered as drawn");

const cols = lineColours([{ kind: "rose", qty: 10 }, { kind: "gyps", qty: 5 }, { kind: "euca", qty: 5 }, { kind: "orchid", qty: 4, colour: "#ffffff" }], "#6E1B2C");
assert(cols[0].col === "#6E1B2C", "the first following line takes the shade itself");
assert(cols[1].col === "#FFFFFF", "gypsophila is white in a bordeaux arrangement");
assert(cols[2].col === FLOWER_KIND_BY_ID.euca.natural, "eucalyptus keeps its own colour");
assert(cols[3].col === "#ffffff", "a pinned colour wins");
assert(lineColours([{ kind: "rose", qty: 1 }], "#FFFFFF")[0].col === "#FFFFFF", "a white shade draws white heads");
assert(lineColours([{ kind: "rose", qty: 1 }])[0].col === DEFAULT_SHADE, "no shade: the default blush");
assert(lineColours([{ kind: "rose", qty: 1 }], "garbage")[0].col === DEFAULT_SHADE, "a shade that is not a colour is ignored");

// FULL is the default: the spec is the mix, the surface the count. `sparse` draws the stems listed.
const few = [{ kind: "rose" as const, qty: 12 }, { kind: "euca" as const, qty: 4 }];
type HeadItem = Extract<FlowerItem, { t: "head" | "fill" }>;
const headsOf = (items: FlowerItem[]) => items.filter((i): i is HeadItem => i.t === "head");
const fullDome = headsOf(composeFlowers(spec("dome", 600, 600, 7, few)));
const sparseDome = headsOf(composeFlowers({ ...spec("dome", 600, 600, 7, few), sparse: true }));
assert(sparseDome.length >= 6 && sparseDome.length <= 12, `"by the spec": twelve stems of roses are their own few heads (${sparseDome.length})`);
assert(fullDome.length > 60 && fullDome.every((i) => i.kind === "rose"), `full: the same roses, as many as a ⌀60 dome holds (${fullDome.length})`);
const discs = fullDome.reduce((s, i) => s + Math.PI * i.r ** 2, 0);
assert(discs > Math.PI * (300 * 0.84) ** 2 * 0.8, "…covering the mass, buds in the gaps");
assert(heads(composeFlowers(spec("runner", 1600, 360))).length > heads(composeFlowers({ ...spec("runner", 1600, 360), sparse: true })).length * 1.5, "a full runner is one flowered run, not clusters apart");

// A runner's fall: heads past its end, each knowing how far down it hangs.
const fallen = composeFlowers({ ...spec("runner", 1600, 360), fall: "end" });
const down = headsOf(fallen).filter((i) => i.fall !== undefined);
assert(down.length > 20 && down.every((i) => i.x > 800 && i.x <= 800 + 360 * FALL_SPILL + 20) && down.some((i) => i.fall === 0) && down.some((i) => i.fall === 1), `a fall is drawn past the runner's end, from the edge (0) to the floor (1) (${down.length})`);
assert(!composeFlowers(spec("runner", 1600, 360)).some((i) => i.t === "head" && i.fall !== undefined), "…and only when asked for");

// FLOWERS THAT FOLLOW A SHAPE: a ring is covered on its band, never across its hole.
const ringPts = (r: number, n = 40) => Array.from({ length: n }, (_, i) => ({ x: r * Math.cos((i * TAU) / n), y: r * Math.sin((i * TAU) / n) }));
const outerRing = ringPts(500);
const holeRing = ringPts(350).reverse();
const wreath: FlowerDrawSpec = { form: "shape", w: 1000, h: 1000, lines: mixLines, seed: 3, shade: "#E8A0B4", cover: [{ poly: [...outerRing, outerRing[0], holeRing[holeRing.length - 1], ...holeRing, holeRing[holeRing.length - 1]] }] };
const wHeads = headsOf(composeFlowers(wreath));
assert(wHeads.length > 40 && wHeads.every((i) => Math.hypot(i.x, i.y) > 340 && Math.hypot(i.x, i.y) < 510 && !!i.on), `a wreath's heads stand on its band (${wHeads.length})`);
assert(new Set(wHeads.map((i) => i.kind)).size >= 2, "…in the spec's own mix");
assert(composeFlowers(wreath).some((i) => i.t === "base") && composeFlowers(wreath).some((i) => i.t === "green"), "…over its foliage, sprigs out past the rim");
const garland: FlowerDrawSpec = { form: "shape", w: 2000, h: 20, lines: mixLines, seed: 3, cover: [{ poly: [{ x: -1000, y: 0 }, { x: 0, y: 200 }, { x: 1000, y: 0 }], open: true }] };
const gHeads = composeFlowers(garland).filter((i) => i.t === "head");
assert(gHeads.length > 20 && !composeFlowers(garland).some((i) => i.t === "base"), `lines are a garland: heads along them, nothing filled (${gHeads.length})`);
const leafy = composeFlowers({ ...wreath, lines: [{ kind: "ruscus", qty: 30 }, { kind: "euca", qty: 30 }] });
assert(!leafy.some((i) => i.t === "head") && leafy.filter((i) => i.t === "green").length > 80, "greens alone are a foliage hoop, all sprigs");

const scaled = defaultMix(55);
assert(scaled.reduce((s, l) => s + l.qty, 0) >= 50 && scaled.reduce((s, l) => s + l.qty, 0) <= 60, "the default mix scales to a typed total");

// ── FROM A ROW: ONE SPEC PER SHAPE (EVE-211) ─────────────────────────────────────────────────────
// ./flower-spec.ts keeps one spec object per row, size, shade — and OUTLINE, where the flowers follow
// it. Keyed by its box alone, the second shape drawn in a box wore the first one's flowers.
const row = (id: string, patch: Partial<Product> = {}): Product =>
  ({
    id,
    name: "גינת ורדים",
    category: "flower-arrangements",
    layer: "floor",
    dimensions: { heightMm: 400 },
    categoryFields: {},
    styleTags: [],
    variants: [],
    flowers: [{ id: "l1", name: "ורד", qty: 40 }, { id: "l2", name: "גיפסנית", qty: 10 }, { id: "l3", name: "אקליפטוס", qty: 12 }],
    ...patch,
  }) as Product;
const outlined = (points: readonly (readonly [number, number])[], extra: Partial<Extract<Footprint, { kind: "custom" }>> = {}): Footprint => ({ kind: "custom", outline: points.map(([x, y]) => ({ x, y })), ...extra });
// All of them 3 × 2 m.
const ell = () => outlined([[-1500, -1000], [1500, -1000], [1500, -200], [-500, -200], [-500, 1000], [-1500, 1000]]);
const triangle = () => outlined([[-1500, -1000], [1500, -1000], [-1500, 1000]]);
const inTriangle = (x: number, y: number, slack: number) => x / 3000 + y / 2000 < slack; // under its long side
const inEll = (x: number, y: number, slack: number) => y < -200 + slack || x < -500 + slack;

const garden = row("garden");
const ellSpec = flowerDrawSpecOf(garden, ell(), "#E8A0B4");
const triSpec = flowerDrawSpecOf(garden, triangle(), "#E8A0B4");
assert(ellSpec.w === triSpec.w && ellSpec.h === triSpec.h, "an L and a triangle in one 3 × 2 m box");
assert(ellSpec !== triSpec, "two shapes in one box are two specs, not the first one's twice");
const ellHeads = headsOf(composeFlowers(ellSpec));
const triHeads = headsOf(composeFlowers(triSpec));
assert(ellHeads.length > 40 && ellHeads.every((i) => inEll(i.x, i.y, 60)), `the L's flowers stand on the L (${ellHeads.length})`);
assert(triHeads.length > 40 && triHeads.every((i) => inTriangle(i.x, i.y, 0.05)), `the triangle's stand on the triangle (${triHeads.length})`);
assert(ellHeads.some((i) => !inTriangle(i.x, i.y, 0.05)), "…which the L's do not all do");
// Whichever is asked for first.
const turned = row("garden");
const triFirst = flowerDrawSpecOf(turned, triangle(), "#E8A0B4");
assert(JSON.stringify(composeFlowers(triFirst)) === JSON.stringify(composeFlowers(triSpec)) && JSON.stringify(composeFlowers(flowerDrawSpecOf(turned, ell(), "#E8A0B4"))) === JSON.stringify(composeFlowers(ellSpec)), "a shape's flowers do not depend on which shape was drawn first");
// The identity the drawing memoises on: the same shape is the same object, however it was built.
assert(flowerDrawSpecOf(garden, ell(), "#E8A0B4") === ellSpec && flowerDrawSpecOf(garden, triangle(), "#E8A0B4") === triSpec, "the same shape, size and shade is the same object");
assert(flowerDrawSpecOf(garden, ell(), "#ffffff") !== ellSpec, "…and another shade another");
// Everything else that makes an outline: a bent side, lines only, several shapes, a plain shape picked to be covered.
const bent = outlined([[-1500, -1000], [1500, -1000], [-1500, 1000]], { edgeCurves: [null, { c1: { x: -900, y: -100 }, c2: { x: 100, y: -900 } }, null] });
const lines = outlined([[-1500, -1000], [1500, -1000], [-1500, 1000]], { open: true });
const several: Footprint = { kind: "multi", parts: [{ outline: [{ x: -1500, y: -1000 }, { x: -500, y: -1000 }, { x: -500, y: 1000 }, { x: -1500, y: 1000 }] }, { outline: [{ x: 500, y: -1000 }, { x: 1500, y: -1000 }, { x: 1500, y: 1000 }, { x: 500, y: 1000 }] }] };
const oneOfEach = [ell(), triangle(), bent, lines, several].map((f) => flowerDrawSpecOf(garden, f, "#E8A0B4"));
assert(new Set(oneOfEach).size === oneOfEach.length, "a bent side, lines only and several shapes are each a shape of their own");
const covered = row("covered", { appearance: { symbolStyle: "shape" } } as Partial<Product>);
assert(flowerDrawSpecOf(covered, { kind: "rect", widthMm: 1000, depthMm: 1000 }) !== flowerDrawSpecOf(covered, { kind: "circle", diameterMm: 1000 }), "a square and a circle picked to be covered are two shapes");
const plainRow = row("plain");
assert(flowerDrawSpecOf(plainRow, { kind: "rect", widthMm: 600, depthMm: 600 }) === flowerDrawSpecOf(plainRow, { kind: "circle", diameterMm: 600 }), "a form that never reads the outline is one spec per box, as before");

// No arrangement changed but the wrong ones: every form, option and shape, each on a row of its own
// (nothing to collide with), laid as it was before the outline joined the key — the fingerprint was
// taken on that code (19fb3ff4).
const BEFORE = "525df091d516a8bd";
const kept: string[] = [];
const footprints: Footprint[] = [
  { kind: "circle", diameterMm: 400 },
  { kind: "ellipse", widthMm: 700, depthMm: 500 },
  { kind: "rect", widthMm: 1600, depthMm: 360 },
  { kind: "rect", widthMm: 3000, depthMm: 1500 },
  ell(), triangle(), bent, lines, several,
];
const arrangements: (ArrangementSpec | undefined)[] = [undefined, { fullness: "spec" }, { fall: "end" }, { trailMm: 600 }, { spiral: 2 }];
const looks: Partial<Product>[] = [
  ...FLOWER_FORMS.map((symbolStyle) => ({ appearance: { symbolStyle } }) as Partial<Product>),
  ...arrangements.map((arrangement) => ({ appearance: arrangement ? { arrangement } : undefined }) as Partial<Product>),
  { appearance: { revolve: [{ r: 0.5, z: 0 }, { r: 1, z: 0.5 }, { r: 0.3, z: 1 }] } } as Partial<Product>,
  { flowers: undefined, categoryFields: { stems: 55 } } as Partial<Product>,
  { category: "greenery", name: "אקליפטוס", flowers: undefined } as Partial<Product>,
];
for (const look of looks) for (const f of footprints) for (const shade of [undefined, "#6E1B2C"]) {
  const s = flowerDrawSpecOf(row(`kept-${kept.length}`, look), f, shade);
  kept.push(JSON.stringify([s, composeFlowers(s)], (_, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)));
}
const print = createHash("sha256").update(kept.join("\n")).digest("hex").slice(0, 16);
assert(print === BEFORE, `${kept.length} arrangements are laid exactly as they were (${print})`);

console.log("catalog/flower-draw self-check passed");
