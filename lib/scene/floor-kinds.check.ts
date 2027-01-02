// npm run check:floor-kinds — the self-check of ./floor-kinds.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Footprint } from "@/lib/studio/footprint";
import { footprintOutlines, resolveFootprint } from "@/lib/studio/footprint";
import type { Point } from "@/lib/studio/hall";
import { flatRing, signedDistance } from "@/lib/studio/label-anchor";
import { BOTTLE_PITCH_MM, barDrawing } from "@/lib/catalog/bar-draw";
import { DEFAULT_TONE } from "@/components/item-symbol";
import { benchLayout, benchLayoutFor } from "@/lib/design-document/bench";
import { FALLBACK_CHAIR, chairRowsLayout } from "@/lib/design-document/chair-rows";
import { CHUPPAH_PROFILES } from "@/lib/catalog/chuppah";
import type { ItemBuild } from "./collect";
import { type ItemContext } from "./item-context";
import { treeParts } from "./plants";
import { BILLIARD_POCKET } from "@/lib/catalog/game-tables";
import { ENVELOPE } from "./materials";
import { type Part, transform, vec3 } from "./types";
import { applyTransform } from "./frame";
import { BATTEN_MM, chairRowsBody, floorKindBody, POSY_SHARE, profileBowls, rad, rugBody, SHEER_OPACITY, SLAT_H_MM, turnPart } from "./floor-kinds";
import { ARCH_HEADS_MAX } from "./entrance";

// ponytail: self-check. Run: npm run check:floor-kinds
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;
const ctxOf = (footprint: Footprint, heightMm: number, tone: string, extra: Partial<ItemContext> = {}): ItemContext => {
  const w = footprint.kind === "circle" ? footprint.diameterMm : footprint.kind === "rect" || footprint.kind === "ellipse" ? footprint.widthMm : 0;
  const d = footprint.kind === "circle" ? footprint.diameterMm : footprint.kind === "rect" || footprint.kind === "ellipse" ? footprint.depthMm : 0;
  return { product: undefined, resolved: undefined, footprint, widthMm: w, depthMm: d, heightMm, tone: tone.toLowerCase(), count: 1, author: false, ...extra };
};
const top = (p: Part) => (p.shape === "box" || p.shape === "cylinder" || p.shape === "extrude" || p.shape === "ribbon" ? p.at.z + p.h : p.shape === "sphere" ? p.at.z + p.r : p.shape === "lathe" ? Math.max(...p.profile.map((q) => q.z)) + p.at.z : p.at.z);
const boxes = (b: ItemBuild) => b.parts.filter((p): p is Extract<Part, { shape: "box" }> => p.shape === "box");
const cyls = (b: ItemBuild) => b.parts.filter((p): p is Extract<Part, { shape: "cylinder" }> => p.shape === "cylinder");

// A sofa 2000×900×800: the back reaches 800 along −y, two arms to 0.65 h, and — by the plan's
// own count, round((2000 − 2·230)/650) — two cushions with their tops at 450.
const sofa = floorKindBody("sofa", ctxOf({ kind: "rect", widthMm: 2000, depthMm: 900 }, 800, DEFAULT_TONE.sofa));
assert(sofa.parts.filter((p) => p.shape === "sheet").length >= 8 && !boxes(sofa).length, "sofa: stuffed skins, no boxes (the six styles: check:scene-sofas)");
assert(floorKindBody("sofa", ctxOf({ kind: "circle", diameterMm: 600 }, 450, DEFAULT_TONE.sofa)).parts.some((p) => p.shape === "cylinder" && p.rBottom === 300), "a round sofa is a pouf");

// A banquette 3000×450, nobody's spec: the strip's top at 750, five chairs behind it (−y) facing it.
const bench = floorKindBody("bench", ctxOf({ kind: "rect", widthMm: 3000, depthMm: 450 }, 750, DEFAULT_TONE.bench, { bench: benchLayout(3000, 450) }));
assert(boxes(bench).some((p) => p.w === 3000 && near(top(p), 750)), "bench: the strip's top at 750");
assert(bench.instanced.length === 5 && bench.instanced.every((r) => r.at.at.y < 0 && near(r.at.rotationDeg, 0) && r.key.startsWith("chair:dining:")), "bench: five dining chairs behind it, unturned (their front is +y, at the strip)");
const sofaBench = floorKindBody("bench", ctxOf({ kind: "rect", widthMm: 3000, depthMm: 600 }, 750, DEFAULT_TONE.bench, { bench: benchLayout(3000, 600, { front: { kind: "sofa" } }) }));
assert(boxes(sofaBench).filter((p) => near(top(p), 460) && p.at.y > 0).length === 5, "bench: a sofa front is five cushions at 460 on the +y half");
assert(bench.parts.every((p) => top(p) <= 750 + 1e-9), "bench: nothing above its top but the chairs");
// QA BQ-4: a typed sofa run (2.4 m) and seat (20 cm) on a 6 m banquette with chairs behind — the
// backrest at the seat's inner line along the run, no table slab or leg over the cushions.
const typedLay = benchLayout(6000, 600, { back: { kind: "chairs" }, front: { kind: "sofa", widthMm: 2400, depthMm: 200 } });
const typed = floorKindBody("bench", ctxOf({ kind: "rect", widthMm: 6000, depthMm: 600 }, 750, DEFAULT_TONE.bench, { bench: typedLay }));
const cushionBoxes = boxes(typed).filter((p) => near(top(p), 460));
assert(cushionBoxes.length === 4 && cushionBoxes.every((p) => p.at.y - p.d / 2 >= 100 - 1 && Math.abs(p.at.x) <= 1200), `bench: four cushions on the typed run and seat (${cushionBoxes.length})`);
const overCushions = boxes(typed).filter((p) => top(p) > 460 + 1 && p.at.y + p.d / 2 > 100 + 1 && Math.abs(p.at.x) - p.w / 2 < 1200 - 1);
assert(overCushions.length === 0, `bench: nothing rises over the cushions (${overCushions.map((p) => `${p.w}×${p.d}@${p.at.y}`).join(" ")})`);
const backrest = boxes(typed).find((p) => near(top(p), 460 + 400));
assert(!!backrest && near(backrest.at.y + backrest.d / 2, 100) && near(backrest.w, 2400), "bench: the backrest stands right behind the seat's inner line, along the run");
// QA BQ-10: a sofa nobody eats at has no 75 cm slab — its back is solid.
const lone = floorKindBody("bench", ctxOf({ kind: "rect", widthMm: 3000, depthMm: 450 }, 750, DEFAULT_TONE.bench, { bench: benchLayout(3000, 450, { back: { kind: "sofa" } }) }));
assert(!boxes(lone).some((p) => near(top(p), 750)), "bench: a sofa alone gets no table slab");
// QA BQ-5: a SHAPED banquette (a crescent) with a sofa side — its outline only to the seat under
// the cushions, the chairs' table and the backrest raised along its spine; never one 75 cm solid.
const arcPts: Point[] = [];
for (let k = 0; k <= 24; k++) arcPts.push({ x: 3000 * Math.cos(Math.PI - (Math.PI * k) / 24), y: -3000 * Math.sin(Math.PI - (Math.PI * k) / 24) });
for (let k = 24; k >= 0; k--) arcPts.push({ x: 2400 * Math.cos(Math.PI - (Math.PI * k) / 24), y: -2400 * Math.sin(Math.PI - (Math.PI * k) / 24) });
const crescentFp: Footprint = { kind: "custom", outline: arcPts };
const crescentLay = benchLayoutFor(crescentFp, { back: { kind: "chairs" }, front: { kind: "sofa" } });
const crescentBody = floorKindBody("bench", ctxOf(crescentFp, 750, DEFAULT_TONE.bench, { bench: crescentLay }));
const extrudes = crescentBody.parts.filter((p) => p.shape === "extrude");
assert(extrudes.some((p) => near(top(p), 460 - 120)) && !extrudes.some((p) => p.shape === "extrude" && p.outline.outline.length === arcPts.length && near(top(p), 750)), "bench: a crescent with a sofa stands to the seat under its cushions, not one solid at 75 cm");
assert(extrudes.some((p) => near(top(p), 750)) && extrudes.some((p) => near(top(p), 460 + 400)), "…its chairs' table and its backrest raised along the band");

// A column and a fountain (./standing-forms.ts, each style in check:scene-standing-forms): the row's height.
const column = floorKindBody("column", ctxOf({ kind: "circle", diameterMm: 500 }, 3000, DEFAULT_TONE.column));
assert(near(Math.max(...column.parts.map(top)), 3000, 2) && column.parts.some((p) => p.shape === "sheet" && p.rows[0].length === 100), "column: a fluted shaft under its capital, to 3000");
const fountain = floorKindBody("fountain", ctxOf({ kind: "circle", diameterMm: 2000 }, 1500, DEFAULT_TONE.fountain));
assert(fountain.parts.some((p) => p.material?.kind === "water") && fountain.emitters.length === 1, "fountain: water, and one glow");

// The entrance (./entrance.ts). An arch 3000×600×2500 keeps its row's size whatever it wears; each style
// is its own build, and flowers stand on the frame, never floating over it.
type Built = ReturnType<typeof floorKindBody>;
const sweepsOf = (b: Built) => b.parts.filter((p): p is Extract<Part, { shape: "sweep" }> => p.shape === "sweep");
const sheetsOf = (b: Built) => b.parts.filter((p): p is Extract<Part, { shape: "sheet" }> => p.shape === "sheet");
const archAs = (drawStyle?: string, w = 3000, d = 600) => floorKindBody("arch", ctxOf({ kind: "rect", widthMm: w, depthMm: d }, 2500, DEFAULT_TONE.arch, (drawStyle ? { drawStyle } : {}) as Partial<ItemContext>));
const arch = archAs();
const headsOf = (b: Built) => b.instanced.filter((r) => r.key.startsWith("flower:"));
assert(headsOf(arch).length > 200 && headsOf(arch).length <= ARCH_HEADS_MAX * 1.1, `arch: flowers all along it, within its budget (${headsOf(arch).length})`);
for (const [name, b] of [["floral", arch], ["corner", archAs("corner")], ["draped", archAs("draped")], ["bare", archAs("bare")]] as const) {
  const pts = [...sweepsOf(b).flatMap((p) => p.path), ...sheetsOf(b).flatMap((p) => p.rows.flat()), ...b.instanced.map((r) => r.at.at)];
  assert(pts.every((q) => Number.isFinite(q.x + q.y + q.z) && Math.abs(q.x) <= 1500 + 60 && Math.abs(q.y) <= 300 + 60 && q.z >= -1 && q.z <= 2500 + 60), `arch (${name}): inside its row's 3000 × 600 × 2500, the petals of its outer row apart`);
  assert(Math.max(...pts.map((q) => q.z)) > 2300 && Math.min(...sweepsOf(b).flatMap((p) => p.path).map((q) => q.z)) < 1, `arch (${name}): from the floor to its height`);
}
assert(!archAs("bare").instanced.length && !archAs("draped").instanced.length && sheetsOf(archAs("draped")).length >= 6, "arch: a bare one is its frame, a draped one its cloth");
const cornerX = headsOf(archAs("corner")).map((r) => r.at.at);
assert(cornerX.some((q) => q.x < -800 && q.z > 1500) && cornerX.some((q) => q.x > 1000 && q.z < 600) && !cornerX.some((q) => q.x > 900 && q.z > 1000), "arch: flowers in one corner and at the foot across from it, none between");
assert(headsOf(archAs(undefined, 600, 3000)).every((r) => Math.abs(r.at.at.x) <= 360) && headsOf(archAs(undefined, 600, 3000)).some((r) => Math.abs(r.at.at.y) > 1200), "an arch stored deep runs along y");

// A gate 3000×500×2800: two columns 500 square at ±1250, under an entablature to h — or a moulded round
// arch from capital to capital, its keystone's top at h.
const gateAs = (drawStyle?: string, w = 3000, d = 500) => floorKindBody("gate", ctxOf({ kind: "rect", widthMm: w, depthMm: d }, 2800, DEFAULT_TONE.gate, (drawStyle ? { drawStyle } : {}) as Partial<ItemContext>));
const gateSq = gateAs();
assert(boxes(gateSq).filter((p) => p.w === 500 && p.d === 500).length === 2 && boxes(gateSq).filter((p) => p.w === 500 && p.d === 500).every((p) => near(Math.abs(p.at.x), 1250)), "gate: two columns min(D, 0.2 L) square at ±(L − P)/2");
assert(near(Math.max(...boxes(gateSq).map(top)), 2800) && boxes(gateSq).some((p) => near(top(p), 2800) && p.w > 2800), "gate: a square entrance is an entablature across both columns to h");
assert(gateSq.parts.some((p) => p.shape === "lathe" && p.relief?.kind === "fluted"), "gate: its shafts are fluted");
const gateArch = gateAs("arched");
const ringZ = sheetsOf(gateArch).map((p) => p.rows.flat());
assert(ringZ.length === 2 && ringZ.every((q) => q.every((v) => Number.isFinite(v.x + v.y + v.z))) && near(Math.max(...ringZ.flat().map((v) => v.z)), 2800, 15), `gate: an arch and its keystone, to h (${Math.round(Math.max(...ringZ.flat().map((v) => v.z)))})`);
assert(near(Math.max(...ringZ[0].map((v) => v.x)), -Math.min(...ringZ[0].map((v) => v.x)), 1) && Math.max(...ringZ[0].map((v) => v.x)) < 1500, "gate: …springing alike from both columns, inside their width");
assert(boxes(gateAs(undefined, 500, 3000)).some((p) => near(top(p), 2800) && (p.d > 2800 || p.w > 2800)), "a gate stored deep runs along y");

// A tree ⌀3500 × 4000: the venue's own tree (./plants.ts) in the row's shade.
const tree = floorKindBody("tree", ctxOf({ kind: "circle", diameterMm: 3500 }, 4000, DEFAULT_TONE.tree));
assert(JSON.stringify(tree.parts) === JSON.stringify(treeParts(1750, 1750, 4000, DEFAULT_TONE.tree.toLowerCase())), "tree: the venue's tree, at its size and in its shade");
assert(tree.parts.some((p) => p.shape === "leaves") && cyls(tree).some((p) => p.material?.colour === ENVELOPE.trunk), "tree: leaf cards over a crown, on a trunk");

// A straight bar 3000×600×1100: the body to 1100, the counter top on it, bottles on the shelf.
const bar = floorKindBody("bar", ctxOf({ kind: "rect", widthMm: 3000, depthMm: 600 }, 1100, DEFAULT_TONE.bar));
assert(boxes(bar).some((p) => near(top(p), 1100) && p.at.y > 0) && boxes(bar).some((p) => p.w === 3000 && near(p.at.z, 90)), "straight bar: to 1100 under its counter, its front over a plinth set back");
assert(boxes(bar).filter((p) => near(p.at.z, 0)).every((p) => p.w < 3000 && p.d < 600), "straight bar: the plinth stands back from every face");
assert(new Set(bar.instanced.map((r) => r.key)).size === 3, "straight bar: three kinds of bottle");
const framedBar = (frontStyle?: string, shape = "rect") => floorKindBody("bar", ctxOf({ kind: "rect", widthMm: 3000, depthMm: 600 }, 1100, DEFAULT_TONE.bar, { product: { category: "bars", name: "b", variants: [], appearance: { shape, content: "none", frontStyle } } as unknown as ItemContext["product"] }));
const reach = (b: ItemBuild) => b.parts.flatMap((p) => (p.shape === "sheet" ? p.rows.flat().map((q) => ({ x: q.x + p.at.x, y: q.y + p.at.y, z: q.z + p.at.z })) : []));
for (const style of ["panels", "flutes"]) {
  const pts = reach(framedBar(style));
  assert(pts.some((q) => q.y > 300) && pts.some((q) => q.x > 1500) && pts.some((q) => q.x < -1500) && pts.every((q) => q.z >= 89 && q.z <= 1083 && q.y < 350), `a bar's front (${style}) goes round its three faces, under the counter, over the plinth`);
}
assert(!reach(framedBar()).length && !reach(framedBar("arch")).length, "a bar with no front style, or one it is not offered, keeps its plain front");
assert(boxes(bar).some((p) => near(p.at.z, 1100) && p.h === 40 && near(p.d, 240 + 50) && p.at.y > 0), "straight bar: a counter top counterTopMm(D) deep, 50 proud, on the front");
assert(bar.instanced.length >= 10 && bar.instanced.every((r) => r.key.startsWith("bottle:") && near(r.at.at.z, 935) && r.at.at.y < 0), `straight bar: bottles every 26 cm on the back shelf at 0.85 h (${bar.instanced.length})`);
assert(bar.instanced.length === Math.floor((3000 - 120) / BOTTLE_PITCH_MM), "…as many as the plan draws");
const tallBar = floorKindBody("bar", ctxOf({ kind: "rect", widthMm: 600, depthMm: 3000 }, 1100, DEFAULT_TONE.bar));
assert(tallBar.instanced.every((r) => Math.abs(r.at.at.y) > 1000 || Math.abs(r.at.at.x) > 0) && boxes(tallBar).every((p) => p.rotDeg === 90), "a bar stored deep runs along y");
const round = floorKindBody("bar", ctxOf({ kind: "circle", diameterMm: 3000 }, 1100, DEFAULT_TONE.bar));
assert(round.parts.some((p) => p.shape === "extrude" && near(p.h + p.at.z, 1082) && (p.holes?.length ?? 0) === 1), "round bar: a ring with its well open");
assert(round.instanced.length === Math.max(6, Math.round((2 * Math.PI * 1500 * 0.3) / 220)) && round.instanced.every((r) => near(Math.hypot(r.at.at.x, r.at.at.y), 450)), "round bar: the plan's ring of bottles at 0.3 R");

// A ח bar 4800×1800 (the counter a third of the short side): the counter top only along the hull
// edges, the shelf and its bottles along the inside, nothing added.
const uBar = resolveFootprint({
  id: "u", name: "בר", category: "bars", layer: "floor",
  dimensions: { heightMm: 1100, widthMm: 4800, depthMm: 1800 }, categoryFields: {}, styleTags: [], variants: [],
  appearance: { content: "none", shape: "u-shape" } as never,
});
const u = floorKindBody("bar", ctxOf(uBar, 1100, DEFAULT_TONE.bar, { widthMm: 4800, depthMm: 1800 }));
const counters = u.parts.filter((p) => p.shape === "extrude" && near(p.at.z, 1100) && p.h === 40);
const shelves = u.parts.filter((p) => p.shape === "extrude" && near(p.at.z, 935) && p.h === 30);
assert(counters.length === barDrawing(uBar).front.length && counters.length > 0, `ח bar: a counter top per front strip (${counters.length})`);
assert(shelves.length === barDrawing(uBar).shelf.length && shelves.length === 1, `ח bar: one shelf, the inside of the ח (${shelves.length})`);
assert(u.parts.some((p) => p.shape === "extrude" && p.h === 1100), "ח bar: the body to 1100");
assert(u.instanced.length === barDrawing(uBar).bottles.length && u.instanced.length >= 8 && u.instanced.every((r) => near(r.at.at.z, 935)), `ח bar: the plan's bottles on the shelf (${u.instanced.length})`);
// The shelf is folded out across the inner edge: its bottles stand inside the ח's crook.
const uRing = flatRing(footprintOutlines(uBar)[0]);
assert(u.instanced.every((r) => signedDistance(r.at.at.x, r.at.at.y, uRing) < 0), "ח bar: the bottles stand in the crook, off the counter");
// The counter top overhangs the guests' edge by 50.
const hull = (p: Point) => Math.max(Math.abs(p.x) - 2400, Math.abs(p.y) - 900);
assert(counters.some((p) => p.shape === "extrude" && p.outline.outline.some((q) => hull(q) > 45)), "ח bar: the counter top stands 50 proud of the edge");

// EVE-206: a bar drawn with an INNER corner builds no spike. Two round bars ⌀150 joined (the outline
// of two overlapping discs, a waist on either side): every counter top and shelf ledge is a plain
// outline (on master the waist's ledge crossed itself 38 times where the plan's shelf shot out) and
// stays near the bar's own edge. The square with a narrow notch cut into it is a GUARD (it passes on
// master): the ledge folded out of the notch never reaches back into the counter.
const discsAt = (R: number, apart: number, n: number): Point[] => {
  const phi = Math.acos(apart / 2 / R);
  const right = Array.from({ length: n + 1 }, (_, k) => -(Math.PI - phi) + (2 * (Math.PI - phi) * k) / n).map((a) => ({ x: apart / 2 + R * Math.cos(a), y: R * Math.sin(a) }));
  const left = Array.from({ length: n - 1 }, (_, k) => phi + (2 * (Math.PI - phi) * (k + 1)) / n).map((a) => ({ x: -apart / 2 + R * Math.cos(a), y: R * Math.sin(a) }));
  return [...right, ...left];
};
const crossesItself = (ring: Point[]) => {
  const n = ring.length;
  const side = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [a, b, c, d] = [ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n]];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
    }
  return false;
};
const edgeGap = (q: Point, ring: Point[]) => {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t));
  }
  return best;
};
for (const [label, f] of [
  ["two discs", { kind: "custom", outline: discsAt(750, 1200, 64) }],
  ["two discs, coarse", { kind: "custom", outline: discsAt(750, 1450, 24) }],
  ["notch", { kind: "custom", outline: [{ x: -750, y: -750 }, { x: 750, y: -750 }, { x: 750, y: 750 }, { x: 100, y: 750 }, { x: 0, y: -200 }, { x: -100, y: 750 }, { x: -750, y: 750 }] }],
] as [string, Footprint][]) {
  const built = floorKindBody("bar", ctxOf(f, 1100, DEFAULT_TONE.bar));
  const ring = flatRing(footprintOutlines(f)[0]);
  const tops = built.parts.filter((p): p is Extract<Part, { shape: "extrude" }> => p.shape === "extrude" && near(p.at.z, 1100) && p.h === 40);
  const ledges = built.parts.filter((p): p is Extract<Part, { shape: "extrude" }> => p.shape === "extrude" && near(p.at.z, 935) && p.h === 30);
  assert(tops.length > 0 && ledges.length > 0, `${label} bar: its counter top and its shelf (${tops.length}/${ledges.length})`);
  for (const p of [...tops, ...ledges]) for (const r of [p.outline, ...(p.holes ?? [])]) assert(!crossesItself(r.outline), `${label} bar: no counter top or shelf crosses itself`);
  const band = barDrawing(f);
  const deepest = Math.max(...[...band.front, ...band.shelf].flatMap((s) => s.flat()).map((q) => edgeGap(q, ring)));
  for (const p of [...tops, ...ledges]) for (const q of p.outline.outline) assert(edgeGap(q, ring) <= deepest + 60, `${label} bar: no spike — every corner of the counter and the shelf near the bar's edge (${edgeGap(q, ring).toFixed(0)} at ${q.x.toFixed(0)}, ${q.y.toFixed(0)})`);
  for (const p of ledges) for (const q of p.outline.outline) assert(signedDistance(q.x, q.y, ring) <= 1, `${label} bar: the shelf folded out never reaches back into the counter`);
}
// …and a WIDE V notch (800 at the top, 950 deep, about 46°) keeps its ledge a full band to the tip:
// the bevelled tip folds out to the walls' outward MITRE, as master's ledge did (0.206 m², tip at
// y = 65) — one shelf-depth along the middle narrowed it to 0.39 of its width there (0.145 m²,
// tip at y = −97, review of PR #181).
{
  const vee: Footprint = { kind: "custom", outline: [{ x: -750, y: -750 }, { x: 750, y: -750 }, { x: 750, y: 750 }, { x: 400, y: 750 }, { x: 0, y: -200 }, { x: -400, y: 750 }, { x: -750, y: 750 }] };
  const built = floorKindBody("bar", ctxOf(vee, 1100, DEFAULT_TONE.bar));
  const ledges = built.parts.filter((p): p is Extract<Part, { shape: "extrude" }> => p.shape === "extrude" && near(p.at.z, 935) && p.h === 30);
  const areaOf = (r: Point[]) => Math.abs(r.reduce((sum, a, i) => sum + a.x * r[(i + 1) % r.length].y - r[(i + 1) % r.length].x * a.y, 0) / 2);
  const area = ledges.reduce((sum, p) => sum + areaOf(p.outline.outline) - (p.holes ?? []).reduce((h, r) => h + areaOf(r.outline), 0), 0);
  const tip = Math.max(...ledges.flatMap((p) => p.outline.outline).filter((q) => Math.abs(q.x) < 5).map((q) => q.y));
  assert(ledges.length === 1 && area >= 0.2e6, `wide V bar: the ledge keeps its full band round the notch (${(area / 1e6).toFixed(3)} m², master 0.206)`);
  assert(tip >= 40, `wide V bar: the ledge reaches the walls' mitre at the tip (y = ${tip.toFixed(0)}, master 65)`);
  for (const p of ledges) assert(!crossesItself(p.outline.outline), "wide V bar: the ledge does not cross itself");
}

// A chuppah 3000×3000×2600: four posts to 2600 at their REAL size (a 6 cm tube, not the plan's
// m·0.045), where the plan stands them; a frame along their tops; the canopy at 2600; posies on
// the +y posts only.
const chuppah = floorKindBody("chuppah", ctxOf({ kind: "rect", widthMm: 3000, depthMm: 3000 }, 2600, DEFAULT_TONE.chuppah));
const poles = cyls(chuppah).filter((p) => near(p.rBottom, 30) && near(top(p), 2600) && !p.tiltDeg);
assert(poles.length === 4 && poles.every((p) => near(Math.abs(p.at.x), 1500 - 216) && near(Math.abs(p.at.y), 1500 - 216)), `chuppah: four posts 6 cm thick, the plan's pole·1.6 in from the corners (${poles.length})`);
assert(cyls(chuppah).filter((p) => near(p.tiltDeg ?? 0, 90) && near(p.at.z, 2600)).length === 4, "…a beam along the top of every side, so the cloth hangs from something");
const roofCloth = chuppah.parts.filter((p): p is Extract<Part, { shape: "sheet" }> => p.shape === "sheet" && p.material?.kind === "fabric");
const roofZ = roofCloth.flatMap((p) => p.rows.flat().map((q) => q.z));
assert(roofCloth.length === 1 && !!roofCloth[0].shade && Math.max(...roofZ) > 2600 && Math.max(...roofZ) < 2700 && Math.min(...roofZ) > 2000 && Math.min(...roofZ) < 2450, `chuppah: one cloth over its beams, sagging between them and falling in front (${Math.min(...roofZ).toFixed(0)}-${Math.max(...roofZ).toFixed(0)})`);
assert(chuppah.instanced.some((r) => r.key.startsWith("flower:")) && chuppah.instanced.every((r) => r.at.at.y > 0), "chuppah: posies (heads and their leaves) on the front (+y) poles only");
assert(chuppah.instanced.every((r) => r.at.at.z >= 2600 * POSY_SHARE - 1e-6), "…hung at 2/3 h");
const roundChuppah = floorKindBody("chuppah", ctxOf({ kind: "circle", diameterMm: 3000 }, 2600, DEFAULT_TONE.chuppah));
const roundPosts = cyls(roundChuppah).filter((p) => near(p.rBottom, 30) && !p.tiltDeg);
assert(roundPosts.length === 4 && roundPosts.every((p) => near(Math.hypot(p.at.x, p.at.y), 1500 * 0.82)), "a round chuppah's posts stand at 0.82 of the radius");

// The spec (lib/catalog/chuppah.ts): a domed sheer on gold posts, a floral cloud on clear ones, a
// hung one, a hexagon, never a solid.
const domed = floorKindBody("chuppah", ctxOf({ kind: "circle", diameterMm: 3000 }, 2800, DEFAULT_TONE.chuppah, { chuppah: { roof: "sheer", finish: "gold", profile: CHUPPAH_PROFILES.dome } }));
const sheet = domed.parts.find((p) => p.shape === "sheet");
assert(!!sheet && sheet.shape === "sheet" && sheet.material?.opacity === SHEER_OPACITY && !domed.parts.some((p) => p.shape === "lathe"), "a dome: the roof a two-sided sheer sheet up the base's body, never a lathe");
assert(sheet!.shape === "sheet" && near(Math.max(...sheet!.rows.flat().map((v) => v.z)), 2800) && cyls(domed).filter((p) => !p.tiltDeg && near(p.rBottom, 30)).every((p) => p.h < 2800 * 0.8 && p.material?.colour === "#c9a24a"), "…its crown at h, the gold posts rising only to the eave");
const cloud = floorKindBody("chuppah", ctxOf({ kind: "rect", widthMm: 3000, depthMm: 3000 }, 2700, DEFAULT_TONE.chuppah, { chuppah: { roof: "flowers", finish: "acrylic", flowers: "none", bloom: "#f6f3ec" } }));
const cloudHeads = cloud.instanced.filter((r) => r.key.startsWith("flower:"));
assert(cloudHeads.length > 150 && cloudHeads.every((r) => r.at.at.z > 2000) && !cloud.parts.some((p) => p.shape === "plane"), `a floral cloud: hundreds of heads over the top, no cloth (${cloudHeads.length})`);
assert(cyls(cloud).filter((p) => !p.tiltDeg && near(p.rBottom, 50)).every((p) => p.material?.kind === "glass"), "…on 10 cm clear acrylic posts");
const hung = floorKindBody("chuppah", ctxOf({ kind: "circle", diameterMm: 3000 }, 2600, DEFAULT_TONE.chuppah, { chainMm: 1400, chuppah: { posts: 0, roof: "flowers" } }));
assert(cyls(hung).filter((p) => near(p.rBottom, 2)).length === 4 && cyls(hung).filter((p) => near(p.rBottom, 2)).every((p) => near(p.at.z + p.h, 2600 + 1400)) && !cyls(hung).some((p) => near(p.rBottom, 30)), "hung: no posts, four cables up to the ceiling");
const hexOutline = Array.from({ length: 6 }, (_, i) => ({ x: 1500 * Math.cos((i * Math.PI) / 3), y: 1300 * Math.sin((i * Math.PI) / 3) }));
const hex = floorKindBody("chuppah", ctxOf({ kind: "custom", outline: hexOutline }, 2600, DEFAULT_TONE.chuppah, { widthMm: 3000, depthMm: 2600, chuppah: { finish: "wood", roof: "open" } }));
assert(cyls(hex).filter((p) => !p.tiltDeg && near(p.rBottom, 45)).length === 6, "a hexagon of timber: a post at every corner");

// A rotunda ⌀4000 × 3000: eight columns, two rings, drapes at the back.
const rotunda = floorKindBody("chuppah", ctxOf({ kind: "circle", diameterMm: 4000 }, 3000, DEFAULT_TONE.chuppah, { drawStyle: "rotunda" }));
const columns = cyls(rotunda).filter((p) => near(p.rBottom, 150) && near(p.rTop, 150));
assert(columns.length === 8 && columns.every((p) => near(Math.hypot(p.at.x, p.at.y), 2000 * 0.92)), `rotunda: eight columns m·0.075 thick on 0.92 of the radius (${columns.length})`);
assert(columns.every((p) => Math.abs(p.at.y - 2000 * 0.92) > 1), "rotunda: the front is an opening, not a column");
assert(rotunda.parts.filter((p) => p.shape === "torus").length === 2 && rotunda.parts.some((p) => p.shape === "torus" && near(p.r, 1840) && near(p.at.z, 2850)), "rotunda: two rings at the top, the outer at 0.92 R");
const drapes = rotunda.parts.filter((p): p is Extract<Part, { shape: "ribbon" }> => p.shape === "ribbon");
assert(drapes.length === 3 && drapes.every((p) => p.path.every((q) => q.y < 0)), `rotunda: drapes between the back columns only (${drapes.length})`);

// Stairs 1000×840 rising 600: four risers (≤ 18 cm), so three treads, 150 apart, the highest at −y.
const stairs = floorKindBody("stairs", ctxOf({ kind: "rect", widthMm: 1000, depthMm: 840 }, 0, DEFAULT_TONE.stairs, { climb: { heightMm: 600 } }));
const treads = boxes(stairs).sort((a, b) => top(a) - top(b));
assert(treads.length === 3 && near(top(treads[0]), 150) && near(top(treads[1]), 300) && near(top(treads[2]), 450), `stairs: three treads at 150/300/450 (${treads.map((p) => Math.round(top(p))).join("/")})`);
assert(treads[2].at.y < treads[0].at.y && near(treads[2].at.y, -280) && near(treads[0].at.y, 280) && near(treads[0].d, 280), "stairs: the head at −y, 28 cm treads");
const reversed = floorKindBody("stairs", ctxOf({ kind: "rect", widthMm: 1000, depthMm: 840 }, 0, DEFAULT_TONE.stairs, { climb: { heightMm: 600, reversed: true } }));
assert(boxes(reversed).sort((a, b) => top(a) - top(b))[2].at.y > 0, "…reversed, the head at +y");
assert(boxes(floorKindBody("stairs", ctxOf({ kind: "rect", widthMm: 1000, depthMm: 840 }, 0, DEFAULT_TONE.stairs, { climb: { heightMm: 600, risers: 3 } }))).length === 2, "typed risers: 3 risers stand on 2 treads");

// A ramp 1200×7200 rising 600: a slab tilted atan(600/7200), its −y end up, a landing at the head.
const ramp = floorKindBody("ramp", ctxOf({ kind: "rect", widthMm: 1200, depthMm: 7200 }, 0, DEFAULT_TONE.ramp, { climb: { heightMm: 600 } }));
const slab = boxes(ramp).find((p) => p.w === 1200 && p.tiltDeg !== undefined);
assert(!!slab && near(slab.tiltDeg!, (Math.atan2(600, 7200) * 180) / Math.PI) && near(slab.tiltDeg!, 4.76, 0.01), `ramp: the slab tilted atan(rise/run) ≈ 4.76° (${slab?.tiltDeg})`);
assert(slab!.tiltDeg! > 0 && near(slab!.at.z, 300), "ramp: tilted so its −y end rises, about its middle at half the rise");
assert(boxes(ramp).some((p) => near(top(p), 660) && p.at.y < 0 && p.d === 200), "ramp: a landing 200 deep at the head's height");
assert(boxes(ramp).filter((p) => p.w === 40).length === 2, "ramp: a kerb each side");
assert(boxes(floorKindBody("ramp", ctxOf({ kind: "rect", widthMm: 1200, depthMm: 7200 }, 0, DEFAULT_TONE.ramp, { climb: { heightMm: 600, reversed: true } }))).find((p) => p.w === 1200 && p.tiltDeg !== undefined)!.tiltDeg! < 0, "…reversed, the +y end rises");

// A rug 3000×2000: a slab, its border band, fringe on the short ends — under sixty parts.
const rug = rugBody(ctxOf({ kind: "rect", widthMm: 3000, depthMm: 2000 }, 12, "#c9b8a8"));
assert(rug.parts.length <= 60 && rug.parts[0].shape === "box" && rug.parts[0].h === 12 && rug.material.kind === "fabric", `rug: a 12 mm slab and at most sixty parts (${rug.parts.length})`);
assert(boxes(rug).filter((p) => p.h === 2).length === 4, "rug: four border strips");
const fringeOfRug = (b: ItemBuild) => b.parts.filter((p): p is Extract<Part, { shape: "sheet" }> => p.shape === "sheet");
const fringes = fringeOfRug(rug);
// Four columns a tassel: two of it, and two folded onto its root where the next begins.
assert(fringes.length === 1 && fringes[0].rows[0].length === 2 * 72 * 4 && fringes[0].rows[2].every((q) => Math.abs(q.x) > 1498) && fringes[0].rows.flat().every((q) => q.z > 0 && q.z < 12), "rug: one sheet of seventy-two tassels off each short end, lying on the floor");
assert(rug.material.pile === true, "rug: a pile to its face");

// The same rug with its right end bowed out 20%: an extruded slab, a ring border with a hole, and
// fringe that follows the curve — the bulge reaches past the straight end, and every strand points out.
const curved = rugBody(ctxOf({ kind: "rect", widthMm: 3000, depthMm: 2000 }, 12, "#c9b8a8", { rug: { bows: [0, 0.2, 0, 0] } }));
const curvedSlab = curved.parts[0];
assert(curvedSlab.shape === "extrude" && curvedSlab.h === 12 && curvedSlab.outline.edgeCurves?.[1] != null, "curved rug: the slab is the bowed outline, extruded");
const ring = curved.parts.find((p) => p.shape === "extrude" && p.h === 2);
assert(ring?.shape === "extrude" && ring.holes?.length === 1, "curved rug: the border is a ring");
assert(fringeOfRug(curved)[0].rows[2].some((p) => p.x > 1500 + 350), "curved rug: the fringe rides the bulge");

// A rug with a CONTOUR (lib/catalog/border.ts): the woven band gives way to its bands — flat rings
// on the slab in their colours — and the fringe is the contour's, in its colour or none at all.
const gold = { widthMm: 120, colour: "#c9a24a", inner: { widthMm: 40, gapMm: 60, colour: "#ffffff" } };
const bordered = rugBody(ctxOf({ kind: "rect", widthMm: 3000, depthMm: 2000 }, 12, "#4b3a6e", { border: gold }));
const bands = bordered.parts.filter((p): p is Extract<Part, { shape: "extrude" }> => p.shape === "extrude" && p.at.z === 12);
assert(bordered.parts[0].shape === "box" && bands.length === 2 && bands.every((p) => p.holes?.length === 1), "bordered rug: the slab, then two rings on it");
assert(bands[0].material?.colour === "#c9a24a" && bands[1].material?.colour === "#ffffff", "bordered rug: each band in its colour");
assert(!boxes(bordered).some((p) => p.h === 2), "bordered rug: no woven strips under the contour");
const goldStrands = fringeOfRug(bordered);
assert(goldStrands.length === 1 && goldStrands.every((p) => p.material?.colour === "#c9a24a"), "bordered rug: the fringe in the contour's colour");
assert(fringeOfRug(rugBody(ctxOf({ kind: "rect", widthMm: 3000, depthMm: 2000 }, 12, "#4b3a6e", { border: { ...gold, fringe: false } }))).length === 0, "bordered rug: no fringe when it says so");
const bentBordered = rugBody(ctxOf({ kind: "rect", widthMm: 3000, depthMm: 2000 }, 12, "#4b3a6e", { rug: { bows: [0, 0.2, 0, 0], corners: [300, 300, 0, 0] }, border: gold }));
assert(bentBordered.parts[0].shape === "extrude" && bentBordered.parts.filter((p) => p.shape === "extrude" && p.at.z === 12).length === 2, "bordered curved rug: its bands follow the bowed, rounded slab");
// A carpet laid to an OUTLINE (lib/studio/cover.ts): an L over a stage with a trap cut in it.
const lOutline = [{ x: -3000, y: -2000 }, { x: 3000, y: -2000 }, { x: 3000, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 2000 }, { x: -3000, y: 2000 }];
const trap = [{ x: -2000, y: -1000 }, { x: -1000, y: -1000 }, { x: -1000, y: -500 }, { x: -2000, y: -500 }];
const laidRug = rugBody(ctxOf({ kind: "rect", widthMm: 6000, depthMm: 4000 }, 12, "#4b3a6e", { carpet: { outline: lOutline, holes: [trap], widthMm: 6000, depthMm: 4000 } }));
const lSlab = laidRug.parts[0];
assert(lSlab.shape === "extrude" && lSlab.outline.outline.length === 6 && lSlab.holes?.length === 1, "outline carpet: the slab is the L, its trap cut out");
assert(laidRug.parts.filter((p) => p.shape === "extrude" && p.at.z === 12).length === 1 && !boxes(laidRug).length, "…one weave ring on top along it, and no fringe");
const laidBordered = rugBody(ctxOf({ kind: "rect", widthMm: 6000, depthMm: 4000 }, 12, "#4b3a6e", { carpet: { outline: lOutline, holes: [], widthMm: 6000, depthMm: 4000 }, border: gold }));
assert(laidBordered.parts.filter((p) => p.shape === "extrude" && p.at.z === 12).length === 2 && !boxes(laidBordered).length, "…with a contour: its two bands along the L, still no fringe");

// Chairs in rows 3×4: twelve instances, all facing +y.
const rows = chairRowsBody(ctxOf({ kind: "rect", widthMm: 1950, depthMm: 2400 }, 900, DEFAULT_TONE.chair, { rows: { rows: 3, perRow: 4 } }));
assert(rows.instanced.length === 12 && rows.instanced.every((r) => near(r.at.rotationDeg, 0) && r.key.startsWith("chair:dining:")), `chair rows: twelve chairs facing +y (${rows.instanced.length})`);
const layout = chairRowsLayout({ rows: 3, perRow: 4 }, FALLBACK_CHAIR);
assert(rows.instanced.every((r, i) => near(r.at.at.x, layout.chairs[i].x) && near(r.at.at.y, layout.chairs[i].y)), "…where chairRowsLayout stands them");

// A pergola 4 × 4 × 2.6 (lib/venues/pergola.ts): four posts in its corners up to the beams, a beam
// along every side, slats across the top ending at its height; the same row laid 6 × 4 keeps its
// posts; a cloth roof is one plane; a closed side carries battens.
const pergola = floorKindBody("pergola", ctxOf({ kind: "rect", widthMm: 4000, depthMm: 4000 }, 2600, DEFAULT_TONE.pergola));
const posts = boxes(pergola).filter((p) => p.w === 150 && p.d === 150);
assert(posts.length === 4 && posts.every((p) => near(Math.abs(p.at.x), 1925) && near(Math.abs(p.at.y), 1925) && near(top(p), 2600 - SLAT_H_MM)), `pergola: four posts in its corners up to the beams (${posts.length})`);
const slats = boxes(pergola).filter((p) => p.h === SLAT_H_MM);
assert(slats.length >= 10 && slats.every((p) => near(top(p), 2600)), `pergola: slats across the top, ending at its height (${slats.length})`);
assert(boxes(pergola).filter((p) => near(top(p), 2600 - SLAT_H_MM) && p.h !== 2600 - SLAT_H_MM).length === 4, "pergola: a beam along every side, under the slats");
const widePergola = floorKindBody("pergola", ctxOf({ kind: "rect", widthMm: 6000, depthMm: 4000 }, 2600, DEFAULT_TONE.pergola));
assert(boxes(widePergola).filter((p) => p.w === 150 && p.d === 150).length === 4 && boxes(widePergola).filter((p) => p.h === SLAT_H_MM).length > slats.length, "pergola: laid 6 × 4 it keeps its 15cm posts and gains slats");
const cloth = floorKindBody("pergola", ctxOf({ kind: "rect", widthMm: 4000, depthMm: 4000 }, 2600, "#f3ede2", { pergola: { postMm: 120, roof: "fabric", closedSides: [0] } }));
assert(cloth.parts.filter((p) => p.shape === "sheet").length === 1 && boxes(cloth).filter((p) => p.h === SLAT_H_MM).length === 0, "pergola: a cloth roof is one slung cloth, no slats");
assert(boxes(cloth).filter((p) => p.w === BATTEN_MM).length > 20, "pergola: a closed side is a lattice of battens");
const roundPergola = floorKindBody("pergola", ctxOf({ kind: "circle", diameterMm: 6000 }, 2800, DEFAULT_TONE.pergola, { pergola: { postMm: 150, roof: "none" } }));
assert(boxes(roundPergola).filter((p) => p.w === 150 && p.d === 150).length === 6 && boxes(roundPergola).every((p) => top(p) <= 2800 + 1e-6), "pergola: a round one on six posts, beams only, no higher than its height");

// Everything stands on its own floor and builds the same twice.
for (const [kind, b] of [["sofa", sofa], ["column", column], ["fountain", fountain], ["arch", arch], ["tree", tree], ["bar", bar], ["chuppah", chuppah], ["stairs", stairs], ["pergola", pergola]] as const) {
  assert(b.parts.every((p) => (p.shape === "sphere" ? p.at.z - p.r : p.at.z) >= -1e-6), `${kind} stands on the floor`);
}
assert(JSON.stringify(arch) === JSON.stringify(floorKindBody("arch", ctxOf({ kind: "rect", widthMm: 3000, depthMm: 600 }, 2500, DEFAULT_TONE.arch))), "the same arch builds the same twice");
// ── The profile is READ by the recipe (2026-11-13, lib/catalog/body-profiles.ts) ──
const baluster = [{ r: 0.8, z: 0 }, { r: 0.5, z: 0.1 }, { r: 0.6, z: 0.9 }, { r: 1, z: 1 }];
const turnedColumn = floorKindBody("column", ctxOf({ kind: "circle", diameterMm: 500 }, 3000, DEFAULT_TONE.column, { profile: baluster }));
assert(turnedColumn.parts.length === 1 && turnedColumn.parts[0].shape === "lathe" && turnedColumn.material.kind === column.material.kind, "a column with a profile is that shaft turned, in the column's own stone");
// A two-tier fountain: a basin's rim at 0.3 h of the stone and a bowl's at its top.
const tiers = [{ r: 0.9, z: 0 }, { r: 1, z: 0.3 }, { r: 0.15, z: 0.34 }, { r: 0.12, z: 0.8 }, { r: 0.5, z: 1 }];
assert(JSON.stringify(profileBowls(tiers)) === JSON.stringify([{ r: 1, z: 0.3 }, { r: 0.5, z: 1 }]), "a profile's bowls are its rims — the basin's lip and the top tier's");
assert(profileBowls([{ r: 0.9, z: 0 }, { r: 1, z: 0.25 }, { r: 1, z: 1 }]).length === 1 && profileBowls([{ r: 1, z: 0 }, { r: 0.05, z: 1 }]).length === 0, "a straight-walled basin holds water at its top; a cone holds none");
const turnedFountain = floorKindBody("fountain", ctxOf({ kind: "circle", diameterMm: 2000 }, 1500, DEFAULT_TONE.fountain, { profile: tiers }));
assert(turnedFountain.parts.filter((p) => p.shape === "lathe").length === 1 && turnedFountain.parts.filter((p) => p.material?.kind === "water").length === 3 && turnedFountain.emitters.length === 1, "a fountain with a profile is its stone turned — with water in both bowls, its jet and its glow kept");
const crown = [{ r: 0.07, z: 0 }, { r: 0.07, z: 0.46 }, { r: 0.62, z: 0.52 }, { r: 1, z: 0.74 }, { r: 0.62, z: 0.95 }, { r: 0.04, z: 1 }];
const ballTree = floorKindBody("tree", ctxOf({ kind: "circle", diameterMm: 2000 }, 3000, DEFAULT_TONE.tree, { profile: crown }));
const ballBlobs = ballTree.parts.filter((p) => p.shape === "blob");
assert(ballBlobs.length >= 2 && ballBlobs.every((p) => p.at.z > 3000 * 0.45) && ballTree.parts.some((p) => p.shape === "cylinder" && p.at.z === 0 && p.h > 1200) && ballTree.parts.some((p) => p.shape === "leaves"), "a tree with a crown profile: leaves inside the envelope, a bare trunk under it");
assert(JSON.stringify(floorKindBody("tree", ctxOf({ kind: "circle", diameterMm: 3500 }, 4000, DEFAULT_TONE.tree))) === JSON.stringify(tree), "…and a tree with none is the tree it always was");
const pouf = floorKindBody("sofa", ctxOf({ kind: "circle", diameterMm: 900 }, 420, DEFAULT_TONE.sofa, { profile: baluster }));
assert(pouf.parts.length === 1 && pouf.parts[0].shape === "lathe", "a round sofa with a profile is a pouf turned to it");

// A billiard table (lib/catalog/game-tables.ts): its rails' tops at its height, the cloth in its
// shade under them, six pocket cups, six legs; turned the long way down it is the same table.
const pool = floorKindBody("billiard", ctxOf({ kind: "rect", widthMm: 2540, depthMm: 1420 }, 790, "#1f4e8c"));
assert(near(Math.max(...pool.parts.map(top)), 792), `billiard: the rails' tops at its height, the sights on them (${Math.max(...pool.parts.map(top))})`);
assert(boxes(pool).some((p) => p.material?.kind === "fabric" && p.material.colour === "#1f4e8c" && p.w > 2000 && top(p) < 790), "billiard: the cloth in the row's shade, under the rails");
assert(cyls(pool).filter((p) => p.material?.colour === BILLIARD_POCKET).length === 6, "billiard: six pockets");
assert(cyls(pool).filter((p) => p.at.z === 0).length === 6, "billiard: six legs on the floor");
const turned = floorKindBody("billiard", ctxOf({ kind: "rect", widthMm: 1420, depthMm: 2540 }, 790, "#1f4e8c"));
assert(cyls(turned).filter((p) => p.material?.colour === BILLIARD_POCKET && Math.abs(p.at.y) < 1e-6).length === 2, "billiard: laid the long way down, its side pockets on the long rails");
// A part TIED along an arm (Part.tie) carries `from`, where the recipe put its `at`, in the item frame:
// a turned build (`turnPart`) turns `from` exactly as it turns `at` — else a second rod pass moves it
// from a stale place (plan 2026-12-11-part-shapes-3-sizes Task 8).
{
  const t = transform(vec3(0, 0, 0), 90);
  const near = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9;
  const from = vec3(100, 20, 300);
  const tied: Part[] = [
    { shape: "sphere", r: 4, at: vec3(110, 25, 310), piece: "crystal", tie: { piece: "arms", runs: "0", f: 0.4, from } },
    { shape: "box", w: 6, d: 6, h: 20, at: vec3(110, 25, 290), piece: "drops", tie: { piece: "arms", runs: "1", f: 0.7, from } },
    { shape: "sweep", path: [vec3(0, 0, 0), vec3(40, 0, -10)], r: [3, 3], section: "round", at: vec3(110, 25, 310), piece: "drops", tie: { piece: "arms", runs: "2", f: 0.5, from } },
  ];
  for (const p of tied) {
    const q = turnPart(p, t, 90);
    assert(near(q.at, applyTransform(t, p.at)) && !!q.tie?.from && near(q.tie.from, applyTransform(t, from)), `floor-kinds turnPart, a tied ${p.shape}: its tie's from turns as its at does`);
    assert(q.tie!.piece === p.tie!.piece && q.tie!.runs === p.tie!.runs && q.tie!.f === p.tie!.f && p.tie!.from === from && from.x === 100, "…the rest of the tie kept, the one it was given untouched");
  }
  const fresh: Part = { shape: "sphere", r: 4, at: vec3(110, 25, 310), piece: "crystal", tie: { piece: "arms", runs: "0", f: 0.4 } };
  assert(turnPart(fresh, t, 90).tie === fresh.tie, "floor-kinds turnPart, a tie the rod pass has not set: no from invented");
}
console.log("scene floor kinds ok");
