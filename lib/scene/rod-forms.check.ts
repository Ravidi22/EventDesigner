// npm run check:scene-rod-forms — the self-check of ./rod-forms.ts (the rod pass, plan
// docs/superpowers/plans/2026-12-10-part-shapes-2-rods.md Task 4), on real recipes through itemBody.
// Kept beside it so it never ships in the browser bundle (EVE-54).
import type { Footprint } from "@/lib/studio/footprint";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import type { DrawStyle } from "@/lib/catalog/symbols";
import type { PartForm } from "@/lib/catalog/part-forms";
import { finishesFor } from "@/lib/catalog/finish";
import { chordFrame } from "@/lib/catalog/rod-path";
import { DEFAULT_TONE } from "@/components/item-symbol";
import type { EmitterRequest, ItemBuild } from "./collect";
import type { ItemContext } from "./item-context";
import { itemBody } from "./items";
import { withForms } from "./part-forms";
import { RIDE_MM, reshapedRods, rodRuns, type RodRun } from "./rod-forms";
import { transform, vec3, type MaterialRef, type Part, type Vec3 } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
type Sweep = Extract<Part, { shape: "sweep" }>;
const json = (v: unknown) => JSON.stringify(v);
const of = (b: ItemBuild, piece: string) => b.parts.filter((p) => p.piece === piece);
const sweeps = (b: ItemBuild | Part[]) => (Array.isArray(b) ? b : b.parts).filter((p): p is Sweep & Part => p.shape === "sweep");
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const plus = (a: Vec3, b: Vec3) => vec3(a.x + b.x, a.y + b.y, a.z + b.z);
const minus = (a: Vec3, b: Vec3) => vec3(a.x - b.x, a.y - b.y, a.z - b.z);
const lastOf = (s: Sweep) => plus(s.at, s.path[s.path.length - 1]);
const finite = (v: unknown): boolean => JSON.stringify(v, (_, x) => (typeof x === "number" && !Number.isFinite(x) ? "NaN!" : x)).indexOf("NaN!") < 0;

/** A row's context as lib/scene/tables.ts builds one: the appearance on its product, its finishes
 *  resolved off it. */
function rowCtx(kind: "candlestick" | "chandelier", footprint: Footprint, heightMm: number, appearance: Record<string, unknown>, extra: Partial<ItemContext> = {}): ItemContext {
  const a = appearance as unknown as MapAppearance;
  const d = footprint.kind === "circle" ? footprint.diameterMm : 400;
  const product: Product = { id: `${kind}-row`, name: kind, category: kind === "candlestick" ? "candlesticks" : "chandeliers", layer: kind === "candlestick" ? "table" : "ceiling", dimensions: { widthMm: d, depthMm: d, heightMm }, categoryFields: {}, styleTags: [], variants: [], appearance: a };
  const finishes = finishesFor(a, kind, product.id, (extra.drawStyle ?? a.symbolStyle) as string | undefined);
  return { product, resolved: undefined, footprint, widthMm: d, depthMm: d, heightMm, tone: kind === "candlestick" ? DEFAULT_TONE.candlestick : "#c9a24a", count: 1, author: false, ...(Object.keys(finishes).length ? { finishes } : {}), ...extra };
}
const CIRCLE: Footprint = { kind: "circle", diameterMm: 400 };
const ring = (forms: Record<string, PartForm> | undefined, extra: Partial<ItemContext> = {}) =>
  itemBody("candlestick", rowCtx("candlestick", CIRCLE, 600, { shape: "circle", content: "none", ...(forms ? { forms } : {}) }, { count: 6, drawStyle: "ring", ...extra }));
const byRun = (runs: RodRun[]) => new Map(runs.map((r) => [r.run, r]));

// ── rodRuns: the arms as built ────────────────────────────────────────────────────────────────────
const plain = ring(undefined);
const runs = rodRuns(plain.parts);
const cups = of(plain, "cup");
assert(runs.length === 6 && runs.every((r) => r.piece === "arms" && r.indices.length === 1 && r.section === "square"), "a 6-arm ring: six runs of one box each, square");
assert(runs.every((r) => cups.some((c) => Math.hypot(c.at.x - r.b.x, c.at.y - r.b.y) < 1e-6 && Math.abs(c.at.z - r.b.z) < 1e-6)) && runs.every((r) => Math.hypot(r.a.x, r.a.y) < 1e-6), "…each from the hub to its cup's foot");
const sPlain = ring(undefined, { candles: { armShape: "s" } });
const sRuns = rodRuns(sPlain.parts);
assert(sRuns.length === 6 && sRuns.every((r) => r.indices.length > 10 && r.path.length === r.indices.length && r.section === "round"), "an S-arm's beads are one run, a point per bead, round");

// ── a gallery pick: every arm a sweep, every end where it was ─────────────────────────────────────
const sPick = ring({ arms: { preset: "s" } });
const sw = sweeps(sPick);
assert(sw.length === 6 && sw.every((p) => p.piece === "arms" && typeof p.run === "string") && !of(sPick, "arms").some((p) => p.shape === "box"), "forms.arms = S on a 6-arm ring: six sweeps tagged arms, no box left");
const built = byRun(runs);
assert(sw.every((s) => dist(lastOf(s), built.get(s.run!)!.b) < 0.01 && dist(s.at, built.get(s.run!)!.a) < 1e-9), "…each sweep from its arm's built start, its last point on its built end (0.01 mm)");
assert(sw.every((s) => s.path.length > 10 && s.r[0] === s.r[1] && s.section === "square"), "…sampled densely, the built thickness at both ends, the box's own section");
const notArms = (b: ItemBuild) => json(b.parts.filter((p) => p.piece !== "arms"));
assert(notArms(sPick) === notArms(plain) && json(sPick.emitters) === json(plain.emitters), "…every cup, candle and other part, and every flame, exactly as built");
assert(json(sw[0].material) === json(of(plain, "arms")[0].material), "…in the arm's own material");

// ── a drawn end that moves: what sits on it follows ───────────────────────────────────────────────
const SPEC = { guard: "cylinder", drops: "full" } as const;
const plain7 = ring(undefined, { count: 7, candles: SPEC });
const moved = ring({ arms: { path: [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }] } }, { count: 7, candles: SPEC });
const runs7 = byRun(rodRuns(plain7.parts));
assert(runs7.size === 6 && sweeps(moved).length === 6, "a 7-light ring: six arms, six sweeps (the centre candle has none)");
for (const s of sweeps(moved)) {
  const r = runs7.get(s.run!)!;
  const len = Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y);
  const q = chordFrame(len, r.b.z - r.a.z).toArm({ x: 1.2, y: 0.3 });
  const want = vec3(r.a.x + q.x * Math.cos((r.bearingDeg * Math.PI) / 180), r.a.y + q.x * Math.sin((r.bearingDeg * Math.PI) / 180), r.a.z + q.z);
  assert(dist(lastOf(s), want) < 0.01, `arm ${s.run}: its end moves to toArm(1.2, 0.3) along its bearing`);
  const delta = minus(want, r.b);
  for (const piece of ["cup", "candles", "guards"]) {
    const before = of(plain7, piece).filter((p) => Math.hypot(p.at.x - r.b.x, p.at.y - r.b.y) <= RIDE_MM);
    const after = of(moved, piece).filter((p) => Math.hypot(p.at.x - want.x, p.at.y - want.y) <= RIDE_MM);
    assert(before.length > 0 && after.length === before.length && before.every((p, i) => dist(after[i].at, plus(p.at, delta)) < 1e-6), `…its ${piece} moves by the same delta`);
  }
  const flame = plain7.emitters.findIndex((e) => Math.hypot(e.at.x - r.b.x, e.at.y - r.b.y) <= RIDE_MM);
  assert(flame >= 0 && dist(moved.emitters[flame].at, plus(plain7.emitters[flame].at, delta)) < 1e-6, "…and its flame's emitter");
}
const centre = (b: ItemBuild) => b.parts.filter((p) => p.piece === "candles" && Math.hypot(p.at.x, p.at.y) < 1e-6);
assert(centre(plain7).length === 1 && json(centre(moved)) === json(centre(plain7)), "the centre candle (no arm under it) stays");
const centreFlame = plain7.emitters.findIndex((e) => Math.hypot(e.at.x, e.at.y) < 1e-6);
assert(centreFlame >= 0 && json(moved.emitters[centreFlame]) === json(plain7.emitters[centreFlame]), "…and its flame");
assert(of(plain7, "drops").length > 0 && json(of(moved, "drops")) === json(of(plain7, "drops")), "the drops between the arms and under their middles stay — none hangs at an end (R11)");
for (const k of ["base", "body", "neck"]) assert(json(of(moved, k)) === json(of(plain7, k)), `the ${k} does not move`);
// Drops ride by where they hang (ruling R11): a tiered piece's "full" chain AT an arm's end goes with it;
// the drops between the arms stay.
{
  const tiered = (forms?: Record<string, PartForm>) => ring(forms, { drawStyle: "tiered", count: 9, candles: { drops: "full" } });
  const before = tiered();
  const after = tiered({ arms: { path: [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }] } });
  const tRuns = rodRuns(after.parts);
  const d0 = of(before, "drops");
  const d1 = of(after, "drops");
  assert(d0.length > 0 && d1.length === d0.length && tRuns.every((r) => dist(r.end, r.b) > 1), "a tiered piece with full drops, its arms drawn: every end moved");
  let atEnd = 0;
  let between = 0;
  d0.forEach((p, i) => {
    const run = tRuns.find((r) => Math.hypot(p.at.x - r.b.x, p.at.y - r.b.y) <= RIDE_MM);
    if (run) {
      atEnd++;
      assert(dist(d1[i].at, plus(p.at, minus(run.end, run.b))) < 1e-6, "…a drop hanging at an arm's end moves by the end's delta");
    } else {
      between++;
      assert(json(d1[i]) === json(p), "…a drop between the arms stays where it was built");
    }
  });
  assert(atEnd > 0 && between > 0, `…both kinds were there (${atEnd} at the ends, ${between} between)`);
}

// ── a section and a thickness alone: the line as built ────────────────────────────────────────────
const rope = ring({ arms: { section: "rope", thickMm: [14, 8] } }, { candles: { armShape: "s" } });
const ropes = sweeps(rope);
const sBuilt = byRun(sRuns);
assert(ropes.length === 6 && !of(rope, "arms").some((p) => p.shape === "sphere"), "section rope, 14→8 mm, on S-arms: six sweeps, no bead left");
assert(ropes.every((s) => s.section === "rope" && s.r[0] === 7 && s.r[1] === 4), "…each a rope, r 7 → 4");
assert(ropes.every((s) => { const r = sBuilt.get(s.run!)!; return s.path.length === r.path.length && s.path.every((q, i) => dist(plus(s.at, q), r.path[i]) < 1e-9); }), "…through its beads' centres, as built");
assert(notArms(rope) === notArms(sPlain), "…nothing that rides it moves");
assert(withForms(plain, "candlestick", { arms: {} }) === plain && json(ring({ arms: {} })) === json(plain), "an empty rod form: no change, the same build");

// ── the chandelier ────────────────────────────────────────────────────────────────────────────────
const ch = (forms: Record<string, PartForm> | undefined, extra: Partial<ItemContext> = {}, style: DrawStyle = "arms") =>
  itemBody("chandelier", rowCtx("chandelier", { kind: "circle", diameterMm: 1000 }, 800, { shape: "circle", content: "none", symbolStyle: style, ...(forms ? { forms } : {}) }, { count: 8, drawStyle: style, ...extra }));
const chPlain = ch(undefined, { chandelier: { armShades: true } });
const chC = ch({ arms: { preset: "c" } }, { chandelier: { armShades: true } });
assert(rodRuns(chPlain.parts).length === 8 && rodRuns(chPlain.parts).every((r) => r.indices.length === 3 && r.path.length === 4), "a classic arms chandelier: eight runs of three rods, four points each");
assert(sweeps(chC).length === 8 && !of(chC, "arms").some((p) => p.shape === "cylinder"), "forms.arms = C: eight sweeps, no rod left");
for (const k of ["bobeches", "candles", "armShades", "crystal", "column", "crown"]) assert(of(chPlain, k).length > 0 && json(of(chC, k)) === json(of(chPlain, k)), `…its ${k} where they were (a pick ends where the arm did)`);
const chMoved = ch({ arms: { path: [{ x: 0, y: 0 }, { x: 0.8, y: -0.2 }] } }, { chandelier: { armShades: true } });
const chRuns = rodRuns(chPlain.parts);
const ends = rodRuns(chMoved.parts);
assert(ends.length === 8 && ends.every((r) => dist(r.end, r.b) > 1), "a drawn chandelier arm: every end moves");
for (const k of ["bobeches", "candles", "armShades"]) {
  const after = of(chMoved, k);
  assert(after.length === of(chPlain, k).length && ends.every((r) => after.some((p) => Math.hypot(p.at.x - r.end.x, p.at.y - r.end.y) < 1e-6)) && !chRuns.some((r) => after.some((p) => Math.hypot(p.at.x - r.b.x, p.at.y - r.b.y) < RIDE_MM)), `…its ${k} ride to the new ends, none left on the old`);
}
for (const k of ["crystal", "column", "crown"]) assert(json(of(chMoved, k)) === json(of(chPlain, k)), `…the ${k} (the garland, the column) stays`);

// ── sputnik, and a run standing straight up or down (review focus 1) ──────────────────────────────
const sputnik = ch({ arms: { path: [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }], ornament: "beads" } }, { count: 12 }, "sputnik");
assert(sweeps(sputnik).length === 12 && finite(sputnik), "a sputnik's twelve arms drawn: twelve sweeps, not a NaN anywhere");
const gold: MaterialRef = { colour: "#c9a24a", kind: "metal" };
const down: Part = { shape: "cylinder", rTop: 4, rBottom: 4, h: 200, at: vec3(0, 0, 500), tiltDeg: 180, material: gold, piece: "arms", run: "down" };
const bulb: Part = { shape: "sphere", r: 20, at: vec3(0, 0, 300), material: gold, piece: "bulb" };
const vRuns = rodRuns([down]);
assert(vRuns.length === 1 && dist(vRuns[0].b, vec3(0, 0, 300)) < 1e-6 && vRuns[0].bearingDeg === 0, "a rod pointing straight down: its end 200 below, its bearing +x");
const em: EmitterRequest[] = [{ at: vec3(0, 0, 300), radiusMm: 40, colour: "#fff", strength: 1 }];
for (const path of [[{ x: 0, y: 0 }, { x: 1, y: 0 }], [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }]]) {
  const out = reshapedRods([down, bulb], "chandelier", new Map([["arms", { path }]]), em);
  const s = sweeps(out.parts);
  assert(s.length === 1 && finite(out) && s[0].path.length >= 2, `…reshaped (${json(path[1])}): one sweep, no NaN`);
  const end = lastOf(s[0]);
  assert(dist(out.parts[1].at, plus(bulb.at, minus(end, vec3(0, 0, 300)))) < 1e-6 && dist(out.emitters![0].at, plus(em[0].at, minus(end, vec3(0, 0, 300)))) < 1e-6, "…its bulb and its glow ride the end");
}
const fanOne = ring({ arms: { path: [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }] } }, { drawStyle: "fan", count: 1 });
const fanRun = rodRuns(fanOne.parts);
const fanPlain = ring(undefined, { drawStyle: "fan", count: 1 });
assert(sweeps(fanOne).length === 1 && finite(fanOne) && fanRun.length === 1 && dist(fanRun[0].end, fanRun[0].b) > 1, "a fan of one (its arm straight up): one sweep, no NaN, its end moved");
assert(of(fanOne, "candles").every((p, i) => dist(p.at, plus(of(fanPlain, "candles")[i].at, minus(fanRun[0].end, fanRun[0].b))) < 1e-6), "…its candle rides it");
const up: Part = { ...down, tiltDeg: undefined, run: "up" };
assert(finite(reshapedRods([up], "chandelier", new Map([["arms", { preset: "s" }]])).parts), "a rod pointing straight up: drawn, no NaN");
const shortRun: Part[] = [{ shape: "sphere", r: 3, at: vec3(0, 0, 100), material: gold, piece: "arms", run: "dot" }];
assert(finite(reshapedRods(shortRun, "candlestick", new Map([["arms", { preset: "s" }]])).parts), "a run of one ball (a chord of length 0): no NaN");

// ── both kinds at once (review focus 5) ───────────────────────────────────────────────────────────
const both = ring({ arms: { path: [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }] }, cup: { preset: "bowl" } });
const bothRuns = rodRuns(both.parts);
const bowlCups = of(both, "cup");
assert(bowlCups.length === 6 && bowlCups.every((c) => c.shape === "lathe") && bothRuns.every((r) => bowlCups.some((c) => Math.hypot(c.at.x - r.end.x, c.at.y - r.end.y) < 1e-6 && Math.abs(c.at.z - r.end.z) < 1e-6)), "a cup reshaped and the arms drawn: each cup's lathe sits on its arm's moved end");
assert(bothRuns.every((r) => dist(r.end, r.b) > 1), "…and every end did move");

// ── withForms: the same object, and request keys ──────────────────────────────────────────────────
assert(withForms(plain, "candlestick", undefined) === plain && withForms(plain, "candlestick", {}) === plain, "no forms: the SAME build object");
assert(withForms(plain, "candlestick", { drops: { preset: "s" } as PartForm }) === plain, "a form on a key that is no rod: the same object");
const single = ring(undefined, { count: 1 });
assert(withForms(single, "candlestick", { arms: { preset: "s" } }) === single, "an arm form on a candlestick with no arms: the same object");
const armsReq: Part[] = [{ shape: "box", w: 100, d: 6, h: 6, at: vec3(50, 0, 200), material: gold, piece: "arms", run: "0" }, { shape: "cylinder", rTop: 10, rBottom: 10, h: 10, at: vec3(100, 0, 203), material: gold, piece: "cup" }];
const req = (key: string, parts: Part[]) => ({ key, parts, material: gold, tag: { type: "item" as const }, at: transform(vec3(0, 0, 0)) });
const withReqs: ItemBuild = { parts: [], material: gold, emitters: [], instanced: [req("arm", armsReq), req("other", [bulb])] };
const reqShaped = withForms(withReqs, "candlestick", { arms: { preset: "s" } });
assert(/^arm:r:[0-9a-z]+$/.test(reqShaped.instanced[0].key) && sweeps(reqShaped.instanced[0].parts).length === 1, `a request whose arm the pass swept takes the key ${reqShaped.instanced[0].key}`);
assert(reqShaped.instanced[1] === withReqs.instanced[1], "…a request it did not touch keeps its key and object");
assert(withForms(withReqs, "candlestick", { arms: { preset: "s" } }).instanced[0].key === reqShaped.instanced[0].key && withForms(withReqs, "candlestick", { arms: { preset: "c" } }).instanced[0].key !== reqShaped.instanced[0].key, "…the same forms the same key, another form another");
const both2 = withForms(withReqs, "candlestick", { arms: { preset: "s" }, cup: { preset: "bowl" } });
assert(/^arm:f:[0-9a-z]+:r:[0-9a-z]+$/.test(both2.instanced[0].key), `…reshaped by both passes: ${both2.instanced[0].key}`);

// ── an already-reshaped build read back (review focus 4) ──────────────────────────────────────────
const again = rodRuns(moved.parts);
assert(again.length === 6 && again.every((r) => { const b = runs7.get(r.run)!; return dist(r.a, b.a) < 1e-9 && dist(r.b, b.b) < 1e-9 && dist(r.end, r.b) > 1 && r.section === b.section && r.r === b.r && r.path.length === b.path.length; }), "rodRuns of a reshaped build: a and b AS BUILT (asBuilt), the end as moved");
assert(again.every((r) => r.indices.length === 1 && moved.parts[r.indices[0]].shape === "sweep"), "…each run the one sweep");
assert(runs7.size === 6 && [...runs7.values()].every((r) => dist(r.end, r.b) < 1e-12), "…and on a build nobody reshaped, the end IS b");
const twice = reshapedRods(moved.parts, "candlestick", new Map([["arms", { path: [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }] }]]));
assert(sweeps(twice.parts).every((s) => { const r = runs7.get(s.run!)!; return dist(s.at, r.a) < 1e-9; }) && json(sweeps(twice.parts).map((s) => s.path)) === json(sweeps(moved).map((s) => s.path)), "…reshaping it again draws from the chord as built: no drift");

// ── ornament ──────────────────────────────────────────────────────────────────────────────────────
const beaded = ring({ arms: { preset: "c", ornament: "beads" } });
for (const s of sweeps(beaded)) {
  const balls = beaded.parts.filter((p) => p.shape === "sphere" && p.piece === "arms" && p.run === s.run);
  const start = s.at;
  const end = lastOf(s);
  assert(balls.length >= 2 && balls.every((p) => dist(p.at, start) > 1 && dist(p.at, end) > 1), `beads on arm ${s.run}: ${balls.length} spheres along it, none at its ends`);
}
const leafy = ring({ arms: { preset: "s", ornament: "leaves" } });
for (const s of sweeps(leafy)) {
  const fronds = leafy.parts.filter((p) => p.shape === "frond" && p.piece === "arms" && p.run === s.run);
  assert(fronds.length >= 2 && fronds.length % 2 === 0, `leaves on arm ${s.run}: ${fronds.length} fronds, in pairs`);
}
assert(notArms(beaded) === notArms(plain) && notArms(leafy) === notArms(plain), "an ornament adds to the arm only");

console.log("check:scene-rod-forms ok");
