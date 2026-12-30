// npm run check:scene-rod-forms — the self-check of ./rod-forms.ts (the rod pass, plan
// docs/superpowers/plans/2026-12-10-part-shapes-2-rods.md Task 4; a typed reach and rise, plan
// docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md Task 3), on real recipes through itemBody.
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
import { chairLookOf, chairParts, itemBody } from "./items";
import type { PartSize } from "@/lib/catalog/part-sizes";
import { hashOf, withForms } from "./part-forms";
import { addedDroopMm, lowestZ } from "./hung-floor";
import { itemScene } from "./item-scene";
import { solidsOf } from "@/lib/build-sheet/solids";
import { RIDE_MM, pointAlong, reshapedRods, rodRuns, rodTurns, type RodRun } from "./rod-forms";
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
{
  const d0 = of(plain7, "drops");
  const d1 = of(moved, "drops");
  const between = d0.filter((p) => !p.tie);
  assert(between.length > 0 && d1.length === d0.length && json(d1.filter((p) => !p.tie)) === json(between), "the drops between the arms stay — none hangs at an end (R11)");
  assert(d0.some((p) => p.tie) && d0.every((p, i) => !p.tie || dist(d1[i].at, p.at) > 1), "…the chains hung along the arms (tied, R17) move with them");
}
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
assert(ropes.length === 6 && !of(rope, "arms").some((p) => p.shape === "sphere"), "section rope, 14 to 8 mm, on S-arms: six sweeps, no bead left");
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
for (const k of ["bobeches", "candles", "armShades", "column", "crown"]) assert(of(chPlain, k).length > 0 && json(of(chC, k)) === json(of(chPlain, k)), `…its ${k} where they were (a pick ends where the arm did)`);
const loose = (b: ItemBuild) => json(of(b, "crystal").filter((p) => !p.tie));
assert(of(chPlain, "crystal").some((p) => !p.tie) && loose(chC) === loose(chPlain), "…its crystal, but for the garland, where it was");
assert(of(chPlain, "crystal").some((p) => p.tie) && of(chC, "crystal").every((p, i) => !p.tie || dist(p.at, of(chPlain, "crystal")[i].at) > 1), "…the garland, where the garland crosses the tier-0 arm, follows the C, though the ends stay (R17)");
const chMoved = ch({ arms: { path: [{ x: 0, y: 0 }, { x: 0.8, y: -0.2 }] } }, { chandelier: { armShades: true } });
const chRuns = rodRuns(chPlain.parts);
const ends = rodRuns(chMoved.parts);
assert(ends.length === 8 && ends.every((r) => dist(r.end, r.b) > 1), "a drawn chandelier arm: every end moves");
for (const k of ["bobeches", "candles", "armShades"]) {
  const after = of(chMoved, k);
  assert(after.length === of(chPlain, k).length && ends.every((r) => after.some((p) => Math.hypot(p.at.x - r.end.x, p.at.y - r.end.y) < 1e-6)) && !chRuns.some((r) => after.some((p) => Math.hypot(p.at.x - r.b.x, p.at.y - r.b.y) < RIDE_MM)), `…its ${k} ride to the new ends, none left on the old`);
}
for (const k of ["column", "crown"]) assert(json(of(chMoved, k)) === json(of(chPlain, k)), `…the ${k} stays`);
{
  // The crystal strand hung under each arm's end (its stones, `….stones`) rides it, though it declares
  // nothing (ruling R10); the crystal off the arms stays where it was built.
  const stone = (b: ItemBuild) => b.parts.filter((p) => p.piece === "crystal" || !!p.piece?.endsWith(".stones"));
  const c0 = stone(chPlain);
  const c1 = stone(chMoved);
  let under = 0;
  let still = 0;
  c0.forEach((p, i) => {
    if (p.tie) return;
    const r = ends.find((e) => Math.hypot(p.at.x - e.b.x, p.at.y - e.b.y) <= RIDE_MM);
    if (r) {
      under++;
      if (dist(c1[i].at, plus(p.at, minus(r.end, r.b))) >= 1e-6) throw new Error(`FAIL: a stone under arm ${r.run}'s end did not ride it`);
    } else {
      still++;
      if (json(c1[i]) !== json(p)) throw new Error("FAIL: a crystal off the arms moved");
    }
  });
  assert(c1.length === c0.length && under > 0 && still > 0, `…its crystal under each arm's end rides it (${under}, R10), the crystal off the arms stays (${still})`);
}

// ── what hangs ALONG the arms: the garland and the "full" chain are TIED (ruling R17) ─────────────────
/** The nearest two segments come, a–b and c–d (exact: the closest pair of points, clamped to both). */
const segDist = (p1: Vec3, q1: Vec3, p2: Vec3, q2: Vec3) => {
  const d1 = minus(q1, p1);
  const d2 = minus(q2, p2);
  const r = minus(p1, p2);
  const dot = (u: Vec3, v: Vec3) => u.x * v.x + u.y * v.y + u.z * v.z;
  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  let s: number;
  let t: number;
  if (a <= 1e-12 && e <= 1e-12) return dist(p1, p2);
  if (a <= 1e-12) {
    s = 0;
    t = clamp01(f / e);
  } else {
    const c = dot(d1, r);
    if (e <= 1e-12) {
      t = 0;
      s = clamp01(-c / a);
    } else {
      const bb = dot(d1, d2);
      const den = a * e - bb * bb;
      s = den > 1e-12 ? clamp01((bb * f - c * e) / den) : 0;
      t = (bb * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp01(-c / a);
      } else if (t > 1) {
        t = 1;
        s = clamp01((bb - c) / a);
      }
    }
  }
  return dist(vec3(p1.x + d1.x * s, p1.y + d1.y * s, p1.z + d1.z * s), vec3(p2.x + d2.x * t, p2.y + d2.y * t, p2.z + d2.z * t));
};
const abs = (s: Sweep) => s.path.map((q) => plus(s.at, q));
/** How near the necklace (its beads joined round in order) comes to an arm's line. */
const necklaceGap = (arm: Vec3[], beads: Vec3[]) => {
  let best = Infinity;
  for (let i = 1; i < arm.length; i++) for (let j = 0; j < beads.length; j++) best = Math.min(best, segDist(arm[i - 1], arm[i], beads[j], beads[(j + 1) % beads.length]));
  return best;
};
{
  const LINES: [string, PartForm][] = [
    ["ישר", { preset: "straight" }],
    ["C", { preset: "c" }],
    ["מגילה", { preset: "scroll" }],
    ["a drawn end", { path: [{ x: 0, y: 0 }, { x: 0.8, y: -0.2 }] }],
    ["a drawn end with a bend", { path: [{ x: 0, y: 0 }, { x: 0.5, y: 0.3 }, { x: 1.1, y: 0.1 }] }],
  ];
  const SPECS: [string, NonNullable<ItemContext["chandelier"]>][] = [
    ["1 tier", { tiers: 1 }],
    ["4 tiers", { tiers: 4 }],
    ["4 tiers in a silhouette", { tiers: 4, profile: [{ r: 0.8, z: 0 }, { r: 1, z: 0.5 }, { r: 0.6, z: 1 }] }],
  ];
  for (const [tiers, spec] of SPECS) {
    const plainT = ch(undefined, { chandelier: spec });
    const garland0 = plainT.parts.filter((p) => p.piece === "crystal" && p.tie);
    const tier0 = rodRuns(plainT.parts).filter((r) => r.run.startsWith("0:"));
    assert(garland0.length >= 16 && tier0.length > 2 && garland0.every((p) => p.tie!.piece === "arms" && p.tie!.runs === "0" && p.tie!.f > 0 && p.tie!.f < 1 && !p.tie!.from), `${tiers}: the garland's ${garland0.length} beads tied to the tier-0 arms (f ${garland0[0].tie!.f.toFixed(3)})`);
    const beadR = (garland0[0] as Extract<Part, { shape: "sphere" }>).r;
    const asBuilt = Math.max(...tier0.map((r) => necklaceGap(r.path, garland0.map((p) => p.at))));
    assert(asBuilt <= tier0[0].r + beadR, `…as built the necklace threads every tier-0 arm (${asBuilt.toFixed(2)} mm ≤ arm r + bead r ${(tier0[0].r + beadR).toFixed(1)})`);
    for (const [name, form] of LINES) {
      const shaped = ch({ arms: form }, { chandelier: spec });
      const beads = shaped.parts.filter((p) => p.piece === "crystal" && p.tie);
      const arms0 = sweeps(shaped).filter((s) => s.run!.startsWith("0:"));
      const limit = arms0[0].r[0] + beadR;
      const gaps = arms0.map((s) => necklaceGap(abs(s), beads.map((p) => p.at)));
      // What the necklace left where it was built would have been (the review's probe: 77 mm under ישר).
      const stayed = Math.max(...arms0.map((s) => necklaceGap(abs(s), garland0.map((p) => p.at))));
      assert(beads.length === garland0.length && Math.max(...gaps) <= limit, `${tiers}, ${name}: the necklace still threads every tier-0 arm — ${Math.max(...gaps).toFixed(2)} mm ≤ arm r + bead r ${limit.toFixed(1)} (left where built: ${stayed.toFixed(1)} mm)`);
      const radii = beads.map((p) => Math.hypot(p.at.x, p.at.y));
      const zs = beads.map((p) => p.at.z);
      assert(Math.max(...radii) - Math.min(...radii) < 0.5 && Math.max(...zs) - Math.min(...zs) < 0.5, `…and is still a circle, level (radius ${Math.min(...radii).toFixed(1)}–${Math.max(...radii).toFixed(1)}, z ${Math.min(...zs).toFixed(1)}–${Math.max(...zs).toFixed(1)})`);
      assert(beads.every((p) => p.tie!.from && dist(p.tie!.from, garland0[beads.indexOf(p)].at) < 1e-9), "…each bead remembering where it was built");
      const again = reshapedRods(shaped.parts, "chandelier", new Map([["arms", form]]));
      const twiceMoved = Math.max(...again.parts.filter((p) => p.tie).map((p, i) => dist(p.at, beads[i].at)));
      assert(again.parts.filter((p) => p.tie).length === beads.length && twiceMoved < 1e-6, `…and a second pass moves it nowhere further (${twiceMoved.toExponential(1)} mm)`);
    }
    // A thickness alone keeps the line, so the necklace keeps its place: the same objects.
    const thick = ch({ arms: { thickMm: [12, 6] } }, { chandelier: spec });
    assert(json(thick.parts.filter((p) => p.tie)) === json(garland0), `${tiers}, a thickness alone: the necklace exactly as built`);
  }
  assert(withForms(ch(undefined), "chandelier", undefined) !== undefined && (() => { const b = ch(undefined); return withForms(b, "chandelier", undefined) === b && withForms(b, "chandelier", {}) === b; })(), "a chandelier with a garland and no form: the SAME build object");
  const none = ch({ arms: { preset: "c" } }, { chandelier: { crystals: "none" } });
  assert(!none.parts.some((p) => p.tie), "no crystal: no garland, nothing tied");

  // candleRing's "full" chain at 0.7 of each arm: on its arm, before and after.
  for (const armShape of [undefined, "s"] as const) {
    const opts = { count: 7, candles: { drops: "full", ...(armShape ? { armShape } : {}) } } as Partial<ItemContext>;
    const plainR = ring(undefined, opts);
    const runsR = byRun(rodRuns(plainR.parts));
    const chains0 = plainR.parts.filter((p) => p.tie);
    assert(chains0.length === 6 * 4 && chains0.every((p) => p.piece === "drops" && runsR.has(p.tie!.runs)), `${armShape ?? "bar"} arms: six "full" chains of four, each tied to its own arm`);
    // As built: each chain hangs straight under the arm's point at its fraction, 0.7 of the reach out.
    assert(chains0.every((p) => { const r = runsR.get(p.tie!.runs)!; const q = pointAlong(r.path, p.tie!.f); return Math.hypot(p.at.x - q.x, p.at.y - q.y) < 1e-6 && q.z > p.at.z && Math.abs(Math.hypot(q.x - r.a.x, q.y - r.a.y) / Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y) - 0.7) < 0.02; }), "…as built, straight under its arm at 0.7 of the reach");
    for (const [name, form] of [["C", { preset: "c" }], ["a drawn end", { path: [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }] }]] as [string, PartForm][]) {
      const shaped = ring({ arms: form }, opts);
      const byArm = new Map(sweeps(shaped).map((s) => [s.run!, abs(s)]));
      const chains = shaped.parts.filter((p) => p.tie);
      const ok = chains.every((p, i) => {
        const before = chains0[i];
        const r = runsR.get(p.tie!.runs)!;
        const was = minus(before.at, pointAlong(r.path, p.tie!.f));
        const now = minus(p.at, pointAlong(byArm.get(p.tie!.runs)!, p.tie!.f));
        return dist(was, now) < 1e-6 && dist(p.at, before.at) > 1;
      });
      assert(chains.length === chains0.length && ok, `${armShape ?? "bar"} arms, ${name}: every chain moved with its arm, hanging the same way under the same point of it`);
    }
  }
}

// ── a fan built along y: its middle arm (a chord straight up) bends in the fan's plane (R18) ───────────
{
  const fanY = (forms?: Record<string, PartForm>) => ring(forms, { drawStyle: "fan", count: 5, widthMm: 200, depthMm: 400 });
  const yRuns = rodRuns(fanY().parts);
  const middle = yRuns.find((r) => Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y) < 1)!;
  assert(yRuns.length === 5 && yRuns.every((r) => Math.abs(r.b.x) < 1e-6) && !!middle, "a 5-arm fan built along y: five arms in the plane x = 0, the middle one straight up");
  assert(Math.abs(Math.abs(middle.bearingDeg) - 90) < 1e-6, `…the middle arm's plane is its siblings' (bearing ${middle.bearingDeg}°), not +x`);
  const s = fanY({ arms: { preset: "s" } });
  assert(sweeps(s).length === 5 && sweeps(s).every((w) => abs(w).every((q) => Math.abs(q.x) < 1e-6)) && sweeps(s).some((w) => w.run === middle.run && abs(w).some((q) => Math.abs(q.y) > 1)), "…an S on every arm, the middle one too, bends along the fan, never across it");
  const xRuns = rodRuns(ring(undefined, { drawStyle: "fan", count: 5 }).parts);
  assert(xRuns.every((r) => Math.abs(r.b.y) < 1e-6) && Math.abs(xRuns.find((r) => Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y) < 1)!.bearingDeg % 180) < 1e-6, "…and a fan along x keeps its middle arm's plane along x");
}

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

// ── a second pass over a swept build keeps its riders (plan 2026-12-11-part-shapes-3-sizes Task 8) ───
// The first pass moved every end (an S typed to a longer reach); the second (a C) is matched at the end AS
// IT STANDS, so every cup, candle, guard and flame the first pass carried there rides on to the C's end —
// exactly where one pass of the C alone puts it. Matched at the end as BUILT, they would all stay behind.
{
  const reachOf = (r: RodRun) => Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y);
  const longest7 = [...runs7.values()].reduce((best, r) => (reachOf(r) > reachOf(best) + 1e-6 ? r : best));
  const sized = { arms: { reachMm: Math.round(1.4 * reachOf(longest7)) } };
  const sFirst = withForms(plain7, "candlestick", { arms: { preset: "s" } }, sized);
  assert(rodRuns(sFirst.parts).every((r) => dist(r.end, r.b) > 1), `pass 1, an S typed to reach ${sized.arms.reachMm}: every end moved`);
  const C = new Map([["arms", { preset: "c" } as PartForm]]);
  const pairs: [string, ItemBuild, ItemBuild][] = [];
  {
    // A C with no size: its ends are the built ends again.
    const second = reshapedRods(sFirst.parts, "candlestick", C, sFirst.emitters);
    pairs.push(["a C with no size", { ...sFirst, parts: second.parts, emitters: second.emitters ?? sFirst.emitters }, ring({ arms: { preset: "c" } }, { count: 7, candles: SPEC })]);
  }
  {
    // A C with the same size: its ends where the sized C alone puts them.
    const turns = rodTurns([plain7.parts], "candlestick", C, new Map(Object.entries(sized)));
    const second = reshapedRods(sFirst.parts, "candlestick", C, sFirst.emitters, turns);
    pairs.push(["the same size on a C", { ...sFirst, parts: second.parts, emitters: second.emitters ?? sFirst.emitters }, withForms(plain7, "candlestick", { arms: { preset: "c" } }, sized)]);
  }
  for (const [name, two, one] of pairs) {
    const ends2 = rodRuns(two.parts);
    assert(ends2.length === 6 && ends2.every((r) => dist(r.end, byRun(rodRuns(one.parts)).get(r.run)!.end) < 1e-6), `pass 2, ${name}: every arm ends where one pass of it ends`);
    for (const piece of ["cup", "candles", "guards"]) {
      const a = of(two, piece);
      const b = of(one, piece);
      const off = Math.max(...a.map((p, i) => dist(p.at, b[i].at)));
      const onEnds = ends2.every((r) => a.some((p) => Math.hypot(p.at.x - r.end.x, p.at.y - r.end.y) <= 1e-6));
      assert(a.length === b.length && a.length > 0 && off < 1e-6 && onEnds, `…its ${piece} on the C's ends (${off.toExponential(1)} mm from one pass)`);
    }
    const flames = Math.max(...two.emitters.map((e, i) => dist(e.at, one.emitters[i].at)));
    assert(two.emitters.length === one.emitters.length && flames < 1e-6, `…its flames on them too (${flames.toExponential(1)} mm)`);
  }
}
{
  // The classic arms chandelier, twice over: its drip pans, candles, shades, flames and the crystal strands
  // under its ends ride on to the C's ends; its garland stays tied where it crosses the tier-0 arm.
  const chSpec = { chandelier: { armShades: true } };
  const reachOf = (r: RodRun) => Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y);
  const sized = { arms: { reachMm: Math.round(1.3 * Math.max(...chRuns.map(reachOf))) } };
  const C = new Map([["arms", { preset: "c" } as PartForm]]);
  const sFirst = withForms(chPlain, "chandelier", { arms: { preset: "s" } }, sized);
  assert(rodRuns(sFirst.parts).every((r) => dist(r.end, r.b) > 1), `a classic arms chandelier, pass 1 an S typed to reach ${sized.arms.reachMm}: every end moved`);
  const cases: [string, ReadonlyMap<string, readonly [number, number]> | undefined, ItemBuild][] = [
    ["a C with no size", undefined, ch({ arms: { preset: "c" } }, chSpec)],
    ["the same size on a C", rodTurns([chPlain.parts], "chandelier", C, new Map(Object.entries(sized))), withForms(chPlain, "chandelier", { arms: { preset: "c" } }, sized)],
  ];
  for (const [name, turns, one] of cases) {
    const second = reshapedRods(sFirst.parts, "chandelier", C, sFirst.emitters, turns);
    const two: ItemBuild = { ...sFirst, parts: second.parts, emitters: second.emitters ?? sFirst.emitters };
    for (const k of ["bobeches", "candles", "armShades", ".stones"]) {
      const a = two.parts.filter((p) => p.piece === k || (k.startsWith(".") && !!p.piece?.endsWith(k)));
      const b = one.parts.filter((p) => p.piece === k || (k.startsWith(".") && !!p.piece?.endsWith(k)));
      const off = Math.max(...a.map((p, i) => dist(p.at, b[i].at)));
      assert(a.length === b.length && a.length > 0 && off < 1e-6, `pass 2, ${name}: its ${k} where one pass of it puts them (${off.toExponential(1)} mm)`);
    }
    const flames = Math.max(...two.emitters.map((e, i) => dist(e.at, one.emitters[i].at)));
    assert(two.emitters.length === one.emitters.length && flames < 1e-6, `…its flames with them (${flames.toExponential(1)} mm)`);
    const g2 = two.parts.filter((p) => p.tie);
    const g1 = one.parts.filter((p) => p.tie);
    const gOff = Math.max(...g2.map((p, i) => dist(p.at, g1[i].at)));
    assert(g2.length === g1.length && g2.length > 0 && gOff < 1e-6 && g2.every((p, i) => dist(p.tie!.from!, g1[i].tie!.from!) < 1e-9), `…its garland where the garland crosses the tier-0 arm, as one pass hangs it (${gOff.toExponential(1)} mm)`);
  }
}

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

// ── a typed reach and rise (plan 2026-12-11-part-shapes-3-sizes Task 3, S2) ─────────────────────────
// The END of the part's LONGEST run, in its arm frame, goes where it was typed: s = T / E (complex, the
// arm plane — out along the bearing + i·up), and every run of the part takes the same s about its own start.
{
  const RAD = Math.PI / 180;
  type Arm = { x: number; z: number };
  /** A point in a run's arm frame (mm): out along its bearing from its start, and up. */
  const armAt = (r: RodRun, q: Vec3): Arm => ({ x: (q.x - r.a.x) * Math.cos(r.bearingDeg * RAD) + (q.y - r.a.y) * Math.sin(r.bearingDeg * RAD), z: q.z - r.a.z });
  /** …and how far off that plane, across the bearing. */
  const offPlane = (r: RodRun, q: Vec3) => -(q.x - r.a.x) * Math.sin(r.bearingDeg * RAD) + (q.y - r.a.y) * Math.cos(r.bearingDeg * RAD);
  /** The longest run as built (its 3D chord), the first of equals — the one the editor shows (R13). */
  const longestOf = (rs: RodRun[]) => rs.reduce((best, r) => (dist(r.a, r.b) > dist(best.a, best.b) + 1e-6 ? r : best));
  const over = (t: Arm, e: Arm): [number, number] => {
    const e2 = e.x * e.x + e.z * e.z;
    return [(t.x * e.x + t.z * e.z) / e2, (t.z * e.x - t.x * e.z) / e2];
  };
  const times = (k: [number, number], q: Arm): Arm => ({ x: k[0] * q.x - k[1] * q.z, z: k[0] * q.z + k[1] * q.x });
  const nearArm = (a: Arm, b: Arm, tol = 1e-6) => Math.abs(a.x - b.x) < tol && Math.abs(a.z - b.z) < tol;
  const fmt = (a: Arm) => `(${a.x.toFixed(2)}, ${a.z.toFixed(2)})`;
  const sizedCh = (sizes?: Record<string, PartSize>, forms?: Record<string, PartForm>, spec: NonNullable<ItemContext["chandelier"]> = { tiers: 2 }) =>
    itemBody("chandelier", rowCtx("chandelier", { kind: "circle", diameterMm: 1000 }, 800, { shape: "circle", content: "none", symbolStyle: "arms", ...(forms ? { forms } : {}), ...(sizes ? { sizes } : {}) }, { count: 12, drawStyle: "arms", chandelier: spec }));
  /** The parts of `piece` — or, for ".stones", of every key ending in it (a strand's stones). */
  const ofKey = (b: ItemBuild, piece: string) => b.parts.filter((p) => p.piece === piece || (piece.startsWith(".") && !!p.piece?.endsWith(piece)));
  /** Every part of `piece` in `b0` that stands within RIDE_MM of a run's built end on the plan, with the
   *  run (the nearest) — what should ride. */
  const ridersOf = (b0: ItemBuild, piece: string, rs: RodRun[]) =>
    ofKey(b0, piece)
      .map((p, i) => ({ p, i, r: rs.filter((r) => Math.hypot(p.at.x - r.b.x, p.at.y - r.b.y) <= RIDE_MM).sort((u, v) => Math.hypot(p.at.x - u.b.x, p.at.y - u.b.y) - Math.hypot(p.at.x - v.b.x, p.at.y - v.b.y))[0] }))
      .filter((q) => !q.p.tie && q.r !== undefined);
  /** Whether every rider of `piece` keeps its offset to its run's end (to `tol` mm), and everything else of it stays. */
  const rides = (b0: ItemBuild, b1: ItemBuild, piece: string, rs0: RodRun[], tol = 1e-6) => {
    const now = byRun(rodRuns(b1.parts));
    const on = ridersOf(b0, piece, rs0);
    const after = ofKey(b1, piece);
    const moved = on.every(({ p, i, r }) => dist(minus(after[i].at, now.get(r.run)!.end), minus(p.at, r.b)) < tol);
    const rest = ofKey(b0, piece).every((p, i) => p.tie || on.some((q) => q.i === i) || json(after[i]) === json(p));
    return on.length > 0 && after.length === ofKey(b0, piece).length && moved && rest;
  };
  const flamesRide = (b0: ItemBuild, b1: ItemBuild, rs0: RodRun[]) => {
    const now = byRun(rodRuns(b1.parts));
    return b0.emitters.every((e, i) => {
      const r = rs0.find((q) => Math.hypot(e.at.x - q.b.x, e.at.y - q.b.y) <= RIDE_MM);
      return r ? dist(minus(b1.emitters[i].at, now.get(r.run)!.end), minus(e.at, r.b)) < 1e-6 : json(b1.emitters[i]) === json(e);
    });
  };

  // The classic 2-tier arms chandelier, its arms typed to 1.5 × the longest reach.
  const c0 = sizedCh();
  const runs0 = rodRuns(c0.parts);
  const L = longestOf(runs0);
  const E = armAt(L, L.b);
  const tierOf = (r: RodRun) => r.run.split(":")[0];
  assert(new Set(runs0.map(tierOf)).size === 2 && runs0.some((r) => dist(r.a, r.b) < dist(L.a, L.b) - 1), `a 2-tier arms chandelier: ${runs0.length} arms in two tiers, the longest ${L.run} ending at ${fmt(E)}`);
  const want = 1.5 * E.x;
  const c1 = sizedCh({ arms: { reachMm: want } });
  const s1 = over({ x: Math.round(want), z: E.z }, E);
  const now1 = byRun(rodRuns(c1.parts));
  const end1 = armAt(now1.get(L.run)!, now1.get(L.run)!.end);
  assert(sweeps(c1).length === runs0.length && !of(c1, "arms").some((p) => p.shape === "cylinder"), `sizes.arms reach ${want.toFixed(1)}: every arm one sweep, though no form was drawn`);
  assert(Math.abs(end1.x - want) <= 0.5 && Math.abs(end1.z - E.z) < 1e-6, `…the longest arm ends at that reach (${end1.x.toFixed(2)}, typed to whole mm), its rise unchanged (${end1.z.toFixed(3)})`);
  const shorter = runs0.filter((r) => tierOf(r) !== tierOf(L));
  const worst = Math.max(...shorter.map((r) => Math.abs(armAt(now1.get(r.run)!, now1.get(r.run)!.end).x - 1.5 * armAt(r, r.b).x)));
  assert(shorter.length > 0 && worst <= 0.5, `…the shorter tier's ${shorter.length} arms end at 1.5× their own reach (worst ${worst.toFixed(3)} mm)`);
  assert(runs0.every((r) => nearArm(armAt(now1.get(r.run)!, now1.get(r.run)!.end), times(s1, armAt(r, r.b)))), "…every arm's end is s × its built end, about its own start");
  for (const k of ["bobeches", "candles"]) assert(rides(c0, c1, k, runs0), `…its ${k} stand on every new end`);
  assert(of(c1, "bobeches").every((p) => [...now1.values()].some((r) => dist(p.at, r.end) < 1e-6)), "…each drip pan exactly on its arm's end");
  assert(flamesRide(c0, c1, runs0), "…every flame with its candle");
  assert(rides(c0, c1, ".stones", runs0, 0.01), "…each crystal strand under an arm's end keeps its offset to the end (0.01 mm, R10)");
  {
    const garland0 = c0.parts.filter((p) => p.piece === "crystal" && p.tie);
    const beads = c1.parts.filter((p) => p.piece === "crystal" && p.tie);
    const arms0 = sweeps(c1).filter((w) => w.run!.startsWith("0:"));
    const limit = arms0[0].r[0] + (garland0[0] as Extract<Part, { shape: "sphere" }>).r;
    const gap = Math.max(...arms0.map((w) => necklaceGap(abs(w), beads.map((p) => p.at))));
    const radii = beads.map((p) => Math.hypot(p.at.x, p.at.y));
    const zs = beads.map((p) => p.at.z);
    assert(beads.length === garland0.length && gap <= limit && Math.max(...radii) - Math.min(...radii) < 0.5 && Math.max(...zs) - Math.min(...zs) < 0.5, `…the garland stays tied: it threads every tier-0 arm (${gap.toFixed(2)} ≤ ${limit.toFixed(1)} mm), a level circle (R17)`);
  }
  for (const k of ["column", "crown"]) assert(json(of(c1, k)) === json(of(c0, k)), `…the ${k} stays`);
  assert(json(withForms(c0, "chandelier", undefined, { arms: { reachMm: Math.round(want) } })) === json(c1), "…withForms over the plain build makes the very same build");

  // A rise alone.
  const up = withForms(c0, "chandelier", undefined, { arms: { riseMm: E.z + 100 } });
  const upL = byRun(rodRuns(up.parts)).get(L.run)!;
  assert(nearArm(armAt(upL, upL.end), { x: E.x, z: E.z + 100 }), `{ riseMm: ${(E.z + 100).toFixed(1)} } alone: the longest end is 100 higher, its reach unchanged ${fmt(armAt(upL, upL.end))}`);
  assert(rides(c0, up, "candles", runs0) && flamesRide(c0, up, runs0), "…its candles and flames ride every end");

  // A drawn path and a size: the size is where the end goes.
  const drawn = sizedCh({ arms: { reachMm: 400, riseMm: 50 } }, { arms: { path: [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }] } });
  const dL = byRun(rodRuns(drawn.parts)).get(L.run)!;
  assert(nearArm(armAt(dL, dL.end), { x: 400, z: 50 }), `a drawn end (1.2, 0.3) with { reach 400, rise 50 }: the longest end is at exactly ${fmt(armAt(dL, dL.end))}`);
  assert(rides(c0, drawn, "bobeches", runs0) && rides(c0, drawn, ".stones", runs0, 0.01), "…its drip pans and crystal strands on the new ends");

  // STRANDS and GARLANDS on the arms style (ruling R23): tied to their tier's arm ends, so a typed reach
  // or rise carries every stone — each keeps its offset to its ends (out from their ring along its own
  // bearing, and up) and its bearing; a strand stays one body.
  {
    const tierOfStone = (p: Part) => Number(/^tier:(\d+)\.stones$/.exec(p.piece ?? "")?.[1] ?? NaN);
    /** Per tier: the radius and height of its arms' ends as they stand. */
    const ringsOf = (b: ItemBuild) => {
      const out = new Map<number, { r: number; z: number }>();
      for (const r of rodRuns(b.parts)) {
        const k = Number(tierOf(r));
        if (!out.has(k)) out.set(k, { r: Math.hypot(r.end.x, r.end.y), z: r.end.z });
      }
      return out;
    };
    for (const crystals of ["strands", "garlands"] as const)
      for (const [what, sizes] of [[`reach ${want.toFixed(0)}`, { arms: { reachMm: want } }], [`rise ${(E.z + 100).toFixed(0)}`, { arms: { riseMm: E.z + 100 } }]] as const) {
        const spec = { tiers: 2, crystals };
        const b0 = sizedCh(undefined, undefined, spec);
        const b1 = sizedCh(sizes, undefined, spec);
        const st0 = ofKey(b0, ".stones");
        const st1 = ofKey(b1, ".stones");
        const ring0 = ringsOf(b0);
        const ring1 = ringsOf(b1);
        let worst = 0;
        st0.forEach((p, i) => {
          const k = tierOfStone(p);
          const q = st1[i];
          const e0 = ring0.get(k)!;
          const e1 = ring1.get(k)!;
          const out = Math.hypot(q.at.x, q.at.y) - e1.r - (Math.hypot(p.at.x, p.at.y) - e0.r);
          const up = q.at.z - e1.z - (p.at.z - e0.z);
          const turn = Math.atan2(q.at.y, q.at.x) - Math.atan2(p.at.y, p.at.x);
          worst = Math.max(worst, Math.abs(out), Math.abs(up), Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * 1000);
        });
        assert(st0.length > 0 && st1.length === st0.length && st0.every((p) => Number.isFinite(tierOfStone(p))) && worst < 0.01, `the arms style's ${crystals}, ${what}: every one of ${st0.length} stones keeps its offset to its tier's ends and its bearing (worst ${worst.toFixed(4)} mm)`);
      }
  }

  // Degenerate: typed straight up (review focus 5).  // Degenerate: typed straight up (review focus 5).
  const steep = sizedCh({ arms: { reachMm: 10, riseMm: 3000 } });
  const sL = byRun(rodRuns(steep.parts)).get(L.run)!;
  assert(finite(steep) && nearArm(armAt(sL, sL.end), { x: 10, z: 3000 }), `{ reach 10, rise 3000 }: no NaN anywhere, the longest end at ${fmt(armAt(sL, sL.end))}`);
  for (const k of ["bobeches", "candles"]) assert(rides(c0, steep, k, runs0), `…its ${k} on the ends`);
  assert(flamesRide(c0, steep, runs0), "…and its flames");

  // A 6-arm candlestick ring with a size and no form: six sweeps along the built line, turned.
  const rRuns = rodRuns(plain.parts);
  const rL = longestOf(rRuns);
  const rE = armAt(rL, rL.b);
  const rT = { x: 1.3 * rE.x, z: rE.z + 40 };
  const rS = over(rT, rE);
  const rSizes = new Map<string, PartSize>([["arms", { reachMm: rT.x, riseMm: rT.z }]]);
  const turns = rodTurns([plain.parts], "candlestick", new Map(), rSizes).get("arms");
  assert(!!turns && Math.abs(turns[0] - rS[0]) < 1e-12 && Math.abs(turns[1] - rS[1]) < 1e-12, `rodTurns on a 6-arm ring, reach ×1.3 and 40 higher: s = [${rS[0].toFixed(4)}, ${rS[1].toFixed(4)}]`);
  const rSized = withForms(plain, "candlestick", undefined, { arms: { reachMm: rT.x, riseMm: rT.z } });
  const rSw = sweeps(rSized);
  assert(rSw.length === 6 && !of(rSized, "arms").some((p) => p.shape === "box"), "…six sweeps, no box left");
  const laid = (r: RodRun, q: Vec3) => {
    const m = times(rS, armAt(r, q));
    const off = offPlane(r, q);
    const c = Math.cos(r.bearingDeg * RAD);
    const sn = Math.sin(r.bearingDeg * RAD);
    return vec3(m.x * c - off * sn, m.x * sn + off * c, m.z);
  };
  const rBy = byRun(rRuns);
  assert(rSw.every((w) => { const r = rBy.get(w.run!)!; return dist(w.at, r.a) < 1e-9 && w.path.length === r.path.length && w.path.every((q, i) => dist(q, laid(r, r.path[i])) < 1e-6); }), "…each along its built line, every point turned by s about its start");
  assert(rSw.every((w) => { const r = rBy.get(w.run!)!; return nearArm(armAt(r, lastOf(w)), times(rS, armAt(r, r.b))); }), "…each ending where s puts it");
  assert(rSw.every((w) => { const r = rBy.get(w.run!)!; return w.section === r.section && w.r[0] === r.r && w.r[1] === r.r && !!w.asBuilt && dist(w.asBuilt.b, minus(r.b, r.a)) < 1e-9; }), "…in its built section and thickness, keeping the run as built");
  for (const k of ["cup", "candles"]) assert(rides(plain, rSized, k, rRuns), `…its ${k} ride the new ends`);
  for (const k of ["base", "body", "neck"]) assert(json(of(rSized, k)) === json(of(plain, k)), `…the ${k} does not move`);

  // candleTiers: the outer arms are the longest; the inner ones take the same s.
  const tiered = ring(undefined, { drawStyle: "tiered", count: 9 });
  const tRuns = rodRuns(tiered.parts);
  const tL = longestOf(tRuns);
  const tE = armAt(tL, tL.b);
  const tT = { x: 1.2 * tE.x, z: tE.z + 30 };
  const tS = over(tT, tE);
  const tSized = withForms(tiered, "candlestick", undefined, { arms: { reachMm: tT.x, riseMm: tT.z } });
  const tNow = byRun(rodRuns(tSized.parts));
  const inner = tRuns.filter((r) => r.run.startsWith("i"));
  assert(tL.run.startsWith("o") && inner.length === 3 && inner.every((r) => dist(r.a, r.b) < dist(tL.a, tL.b) - 1), `a tiered piece: the longest arm is an outer one (${tL.run}), the ${inner.length} inner ones shorter`);
  assert(nearArm(armAt(tNow.get(tL.run)!, tNow.get(tL.run)!.end), tT), "…typed: that outer arm ends exactly there");
  assert(tRuns.every((r) => nearArm(armAt(tNow.get(r.run)!, tNow.get(r.run)!.end), times(tS, armAt(r, r.b)))), "…and every arm, inner ones too, ends at the same s × its own built end");
  for (const k of ["cup", "candles"]) assert(rides(tiered, tSized, k, tRuns), `…its ${k} ride them`);

  // A 5-arm fan with a size: the upright middle arm ends over the foot, which stays on the floor (R4, R10).
  const fan5 = ring(undefined, { drawStyle: "fan", count: 5 });
  const fRuns = rodRuns(fan5.parts);
  const fE = armAt(longestOf(fRuns), longestOf(fRuns).b);
  const fSized = withForms(fan5, "candlestick", undefined, { arms: { reachMm: 1.3 * fE.x } });
  assert(fRuns.some((r) => Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y) < RIDE_MM) && sweeps(fSized).length === 5, "a 5-arm fan (its middle arm upright), reach ×1.3: five sweeps");
  for (const k of ["base", "body", "neck"]) assert(json(of(fSized, k)) === json(of(fan5, k)), `…the ${k} stays where it was built — the foot on the floor`);
  assert(rides(fan5, fSized, "candles", fRuns), "…every candle rides its arm, the middle one's too");
  {
    // The upright middle arm borrows a neighbour's bearing: it takes the scale |s| alone, never the turn
    // (ruling R11) — it grows straight up its own axis, its candle on the item's axis.
    const mid = fRuns.find((r) => Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y) < RIDE_MM)!;
    const midNow = byRun(rodRuns(fSized.parts)).get(mid.run)!;
    const fS = over({ x: 1.3 * fE.x, z: fE.z }, fE);
    const k = Math.hypot(fS[0], fS[1]);
    assert(Math.abs(fS[1]) > 0.01, `…s turns as well as scales (s = [${fS[0].toFixed(3)}, ${fS[1].toFixed(3)}])`);
    assert(Math.hypot(midNow.end.x - mid.a.x, midNow.end.y - mid.a.y) < 0.01 && Math.abs(midNow.end.z - mid.a.z - k * (mid.b.z - mid.a.z)) < 1e-6, `…the middle arm's end stays over its start (${Math.hypot(midNow.end.x - mid.a.x, midNow.end.y - mid.a.y).toExponential(1)} mm off), |s| × its height`);
    assert(Math.hypot(mid.a.x, mid.a.y) < 0.01, "…the middle arm starts on the item's own axis");
    const centre = of(fSized, "candles").filter((p) => Math.hypot(p.at.x, p.at.y) < 0.01);
    assert(centre.length === of(fan5, "candles").filter((p) => Math.hypot(p.at.x, p.at.y) < 0.01).length && centre.length > 0 && centre.every((p) => p.at.z > mid.b.z), `…its candle stays on the item's axis (${centre.length} parts), lifted with the arm`);
    const flank = fRuns.filter((r) => r !== mid);
    assert(flank.every((r) => nearArm(armAt(r, byRun(rodRuns(fSized.parts)).get(r.run)!.end), times(fS, armAt(r, r.b)))), "…the other four arms take s itself, turn and all");
  }

  // A size on a style that builds no arms does nothing (review focus 5).
  {
    const single = ring(undefined, { count: 1 });
    assert(rodRuns(single.parts).length === 0 && withForms(single, "candlestick", undefined, { arms: { reachMm: 300, riseMm: 100 } }) === single, "sizes.arms on a single candlestick (no arms built): the SAME build object");
  }

  // A size equal to the current end is no size.
  assert(withForms(plain, "candlestick", undefined, { arms: { reachMm: rE.x, riseMm: rE.z } }) === plain, `sizes.arms at the built end ${fmt(rE)}: the SAME build object`);
  const cForm = { arms: { path: [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }] } };
  const formed = withForms(c0, "chandelier", cForm);
  const fL = byRun(rodRuns(formed.parts)).get(L.run)!;
  const fEnd = armAt(fL, fL.end);
  assert(json(withForms(c0, "chandelier", cForm, { arms: { reachMm: fEnd.x, riseMm: fEnd.z } })) === json(formed), `…and beside a drawn arm, a size at its drawn end ${fmt(fEnd)}: deep-equal to the form alone`);
  assert(rodTurns([plain.parts], "candlestick", new Map(), new Map([["arms", { reachMm: 0.01 * rE.x, riseMm: 0 }]])).size === 0, "…a typed end within ROD_MIN_END of the start: no turn");

  // Requests: `:r:` only when the parts changed, and the hash names the turn.
  const sizedReqs = withForms(withReqs, "candlestick", undefined, { arms: { reachMm: 150 } });
  const reqSw = sweeps(sizedReqs.instanced[0].parts);
  assert(/^arm:r:[0-9a-z]+$/.test(sizedReqs.instanced[0].key) && reqSw.length === 1 && dist(lastOf(reqSw[0]), vec3(150, 0, 203)) < 1e-6, `a request's arm typed to 150: swept along its line to 150 (${sizedReqs.instanced[0].key})`);
  assert(sizedReqs.instanced[1] === withReqs.instanced[1], "…a request it did not touch keeps its key and object");
  assert(sizedReqs.instanced[0].key !== reqShaped.instanced[0].key && withForms(withReqs, "candlestick", undefined, { arms: { reachMm: 160 } }).instanced[0].key !== sizedReqs.instanced[0].key, "…another turn, another key");
  assert(reqShaped.instanced[0].key === `arm:r:${hashOf(json([["arms", { preset: "s" }]]))}`, "…and a form with no size keeps Plan 2's key, to the character");
  assert(withForms(withReqs, "candlestick", undefined, { arms: { reachMm: 100 } }) === withReqs, "…a request arm typed to its own reach: the same build object");
}

// A HUNG ROW'S DROOPED ARM NEVER HANGS BELOW ITS FLOOR (./hung-floor.ts, PR #79): the whole build rises
// by what the forms pushed below z 0, so the front view's base line is under the lowest point.
{
  const hung = (forms?: Record<string, PartForm>): Product =>
    ({
      id: "hung", name: "נברשת", category: "chandeliers", layer: "ceiling", dimensions: { diameterMm: 1600 }, categoryFields: { arms: 6 }, styleTags: [], variants: [],
      appearance: { shape: "circle", content: "none", symbolStyle: "arms", ...(forms ? { forms } : {}) } as unknown as MapAppearance,
    }) as unknown as Product;
  const span = (p: Product) => {
    let lo = Infinity, hi = -Infinity;
    for (const s of solidsOf(itemScene(p).scene)) { lo = Math.min(lo, s.box.min.z); hi = Math.max(hi, s.box.max.z); }
    return [lo, hi] as const;
  };
  const [floor, top] = span(hung());
  for (const [name, forms] of [["מעוגל 45% down", { arms: { preset: "round", bow: -0.45 } }], ["C", { arms: { preset: "c" } }]] as const) {
    const [lo, hi] = span(hung(forms as Record<string, PartForm>));
    assert(Math.abs(lo - floor) < 1 && hi > top + 20, `a hung chandelier, arms ${name}: its lowest point stays on its floor (${lo.toFixed(0)} vs ${floor.toFixed(0)}), the body rises (top ${hi.toFixed(0)} > ${top.toFixed(0)})`);
  }
  // …and in a STATED glass (PR #170 review): the glass-kinds pass copies a build it tags, so a droop
  // noted on the object before it was lost and the drooped arm hung below its hang height again.
  const glassy = (forms?: Record<string, PartForm>): Product => {
    const p = hung(forms);
    return { ...p, appearance: { ...p.appearance!, material: "glass-clear" } } as Product;
  };
  const tagged = itemScene(glassy({ arms: { preset: "c" } })).scene.nodes.some((n) => n.kind === "body" && n.parts.some((q) => !!(q.material ?? n.material).glass));
  const [gFloor] = span(glassy());
  const [gLo, gHi] = span(glassy({ arms: { preset: "c" } }));
  assert(tagged && Math.abs(gLo - gFloor) < 1 && gHi > top + 20, `…a hung chandelier in stated glass (its parts tagged: ${tagged}), arms C: its lowest point stays on its floor (${gLo.toFixed(0)} vs ${gFloor.toFixed(0)})`);
  const [upLo, upHi] = span(hung({ arms: { preset: "round", bow: 0.45 } }));
  assert(Math.abs(upLo - floor) < 1 && Math.abs(upHi - top) < 1, "…arms bowed UP never went below: nothing moves");
  const ball = (z: number): ItemBuild => ({ parts: [{ shape: "sphere", r: 10, at: vec3(0, 0, z) } as Part], material: { colour: "#000", kind: "metal" }, instanced: [], emitters: [] });
  assert(lowestZ(ball(-50)) === -60 && addedDroopMm(ball(100), ball(-50)) === 60, "…addedDroopMm: below z 0 by the passes, a ball's radius included");
  assert(addedDroopMm(ball(-50), ball(-80)) === 30 && addedDroopMm(ball(-50), ball(-50)) === 0, "…a recipe already below its floor (drops) keeps that: only what the passes ADDED");
  const same = ball(-50);
  assert(addedDroopMm(same, same) === 0, "…no pass ran: 0");
}

// ── a chair's legs: runs read from the seat down (plan 2026-12-16 part shapes 7, Task 7, G8) ─────────
{
  const deg = (r: number) => (r * 180) / Math.PI;
  // An upright box stands as a post: read up its height, from its top (legs are read from the top).
  const [post] = rodRuns([{ shape: "box", w: 30, d: 26, h: 400, at: vec3(10, 20, 0), piece: "legs", run: "l:0" }]);
  assert(dist(post.a, vec3(10, 20, 400)) < 1e-9 && dist(post.b, vec3(10, 20, 0)) < 1e-9 && post.r === 13 && post.section === "square", "an upright box leg reads up its height, from its top down to its foot, half its thinner plan side thick");
  // A box arm is read as it always was: across its length, at half its height.
  const [bar] = rodRuns([{ shape: "box", w: 200, d: 20, h: 20, at: vec3(0, 0, 100), piece: "arms", run: "0" }]);
  assert(dist(bar.a, vec3(-100, 0, 110)) < 1e-9 && dist(bar.b, vec3(100, 0, 110)) < 1e-9 && bar.r === 10, "…a box arm still reads across its length at half its height");
  // A leaned timber (a chair's timberBeam: rotDeg its bearing − 90, tiltDeg its lean) along its axis.
  const foot = vec3(-198, 211, 0);
  const top = vec3(-198, 6, 400);
  const beam: Part = { shape: "box", w: 24, d: 38, h: dist(foot, top), at: foot, rotDeg: deg(Math.atan2(top.y - foot.y, top.x - foot.x)) - 90, tiltDeg: deg(Math.atan2(Math.hypot(top.x - foot.x, top.y - foot.y), top.z - foot.z)), piece: "legs", run: "l:0" };
  const [timber] = rodRuns([beam]);
  assert(dist(timber.a, top) < 1e-6 && dist(timber.b, foot) < 1e-6 && timber.r === 12, "…a leaned timber leg along its axis, from its top to its foot");
  // An upright lathe (a turned leg): its axis, its widest radius.
  const [turned] = rodRuns([{ shape: "lathe", profile: [{ r: 10.5, z: 0 }, { r: 19, z: 300 }, { r: 17, z: 431 }], at: vec3(5, 6, 0), piece: "legs", run: "l:0" }]);
  assert(dist(turned.a, vec3(5, 6, 431)) < 1e-9 && dist(turned.b, vec3(5, 6, 0)) < 1e-9 && turned.r === 19, "…an upright lathe leg along its axis, its widest radius");
  // Not read from the top: an arm that rises keeps the start the recipe gave it.
  const [rising] = rodRuns([{ shape: "cylinder", rTop: 5, rBottom: 5, h: 200, at: vec3(0, 0, 100), piece: "arms", run: "0" }]);
  assert(rising.a.z === 100 && rising.b.z === 300, "…an arm that rises still starts at its foot (only a part read from the top is turned round)");

  // The parametric back legs: one piece with the post until now, split where they enter the seat.
  // A skirt keeps a style on its own recipe: plain, it is its measured model, whose rear legs are its own.
  const RECIPE = { skirt: "straight" } as const;
  const SEAT_BOTTOM = 410; // seatHeight(900) 450 − the 40 mm seat
  for (const style of ["chiavari", "crossback", "ring", "loops", "scroll", "pad", "napoleon", "lattice", "wishbone"] as const) {
    const parts = chairParts(style, 450, 480, 900, chairLookOf("#c9a24a", "metal", undefined, RECIPE)).parts;
    const legTop = SEAT_BOTTOM;
    const legs = rodRuns(parts).filter((r) => r.piece === "legs");
    const want = style === "wishbone" ? 6 : 4;
    assert(legs.length === want && legs.every((r) => Math.abs(r.a.z - legTop) < 1e-9 && Math.abs(r.b.z) < 1e-9), `${style}: ${want} legs, each a run from the seat's underside (${legTop}) to the floor`);
    const split = legs.filter((r) => {
      const leg = parts[r.indices[0]];
      const above = parts.find((p) => p.piece === "frame" && p.shape === leg.shape && Math.hypot(p.at.x - leg.at.x, p.at.y - leg.at.y) < 1e-9 && Math.abs(p.at.z - legTop) < 1e-9);
      if (!above) return false;
      if (leg.shape === "cylinder" && above.shape === "cylinder") return Math.abs(leg.rTop - above.rBottom) < 1e-9 && leg.segments === above.segments;
      return leg.shape === "box" && above.shape === "box" && leg.w === above.w && leg.d === above.d;
    });
    assert(split.length === 2, `…its two back legs run on up as posts, the post its own frame piece from where the leg ends, the one post (the same section at the joint)`);
    // A row whose legs finish is not its frame's (PR #73 review): the split back leg is a LEG below the
    // seat — in the legs' finish, as the front legs are — and the post above stays the frame's. Before
    // 7b the whole post was the frame's; this pins the change on purpose.
    const base = chairLookOf("#c9a24a", "metal", undefined, RECIPE);
    const legsM: MaterialRef = { ...base.frame, colour: "#2b6cb0" };
    const two = chairParts(style, 450, 480, 900, { ...base, legs: legsM, key: `${base.key}|legs` }).parts;
    const tone = (m: MaterialRef | undefined) => m?.colour;
    const legRuns = rodRuns(two).filter((r) => r.piece === "legs");
    const posts = two.filter((p) => p.piece === "frame" && legRuns.some((r) => { const leg = two[r.indices[0]]; return p.shape === leg.shape && Math.hypot(p.at.x - leg.at.x, p.at.y - leg.at.y) < 1e-9 && Math.abs(p.at.z - legTop) < 1e-9; }));
    assert(legRuns.every((r) => tone(two[r.indices[0]].material) === "#2b6cb0") && posts.length === 2 && tone(base.frame) !== "#2b6cb0" && posts.every((p) => tone(p.material) === tone(base.frame)), `…and on a row whose legs finish differs from its frame's, every leg — the back legs' lower half too — is in the legs' finish, the two posts above the seat in the frame's (two-tone at the seat, on purpose)`);
  }

  // Four straight legs read their planes OUT from the item's axis (G8) — never +x for all four.
  const upright = (x: number, y: number, i: number): Part => ({ shape: "box", w: 30, d: 30, h: 410, at: vec3(x, y, 0), piece: "legs", run: `l:${i}` });
  const four = [upright(-195, 210, 0), upright(195, 210, 1), upright(195, -210, 2), upright(-195, -210, 3)];
  const planes = rodRuns(four).map((r) => Math.round(r.bearingDeg));
  const outward = four.map((p) => Math.round((Math.atan2(p.at.y, p.at.x) * 180) / Math.PI));
  assert(planes.join() === outward.join() && new Set(planes).size === 4, `four upright legs: each in its own plane out from the axis (${planes.join(", ")}°)`);
  // A splay is a SHEAR about each leg's top: [1, k], k = typed reach over the longest leg's drop.
  const splay = rodTurns([four], "chair", new Map(), new Map([["legs", { reachMm: 60 }]]));
  assert(splay.get("legs")?.[0] === 1 && Math.abs(splay.get("legs")![1] - 60 / 410) < 1e-12, "…a splay of 60 is a shear [1, 60/410] (a rise is never read)");
  const swung = reshapedRods(four.slice(), "chair", new Map(), undefined, splay).parts.filter((p): p is Sweep & Part => p.shape === "sweep");
  assert(swung.length === 4 && swung.every((sw) => Math.abs(lastOf(sw).z) < 1e-9 && Math.abs(Math.hypot(lastOf(sw).x - sw.at.x, lastOf(sw).y - sw.at.y) - 60) < 1e-9 && Math.hypot(lastOf(sw).x, lastOf(sw).y) > Math.hypot(sw.at.x, sw.at.y)), "…every foot swung 60 out from its top, ON the floor, away from the axis — an upright leg turns by s, not |s| (R11 is not a leg's)");
  // A drawn leg whose end does not go down (its last point dragged up past its top, or level with it —
  // ROD_X lets it reach −0.5×) still stands on the floor: its foot pulled down to where it was built,
  // the top where it was, nothing under the floor (PR #73 review).
  for (const [name, path] of [
    ["up past its top", [{ x: 0, y: 0 }, { x: 0.4, y: 0.2 }, { x: -0.3, y: 0.3 }]],
    ["level with its top", [{ x: 0, y: 0 }, { x: 0.5, y: -0.4 }, { x: 0, y: 0.6 }]],
    ["straight up", [{ x: 0, y: 0 }, { x: -0.5, y: 0 }]],
  ] as const) {
    const drawn = reshapedRods([upright(-195, 210, 0)], "chair", new Map([["legs", { path: path.map((q) => ({ ...q })) }]])).parts.filter((p): p is Sweep & Part => p.shape === "sweep");
    const low = drawn.length === 1 ? Math.min(...drawn[0].path.map((q) => drawn[0].at.z + q.z)) : NaN;
    assert(drawn.length === 1 && Math.abs(drawn[0].at.z - 410) < 1e-9 && Math.abs(lastOf(drawn[0]).z) < 1e-9 && low >= -1e-9, `a leg drawn ${name}: its top where it was, its foot ON the floor (${drawn.length ? lastOf(drawn[0]).z.toFixed(1) : "none"}), nothing under it`);
  }
  // A candlestick's upright run still takes |s| alone (R11).
  const column = (h: number): Part => ({ shape: "cylinder", rTop: 5, rBottom: 5, h, at: vec3(0, 0, 100), piece: "arms", run: "0" });
  const upArm = reshapedRods([column(200)], "candlestick", new Map(), undefined, new Map([["arms", [1, 0.5] as [number, number]]])).parts[0] as Sweep;
  assert(Math.abs(lastOf(upArm).x) < 1e-9 && Math.abs(lastOf(upArm).z - (100 + 200 * Math.hypot(1, 0.5))) < 1e-9, "…while an arm's upright run still grows straight up its axis by |s|");

  // A part tied to a SET of runs is read round their centre where it meets them (`tie.near`) — a stretcher
  // laid about the body's origin is no point of it.
  const hub = (rotDeg: number, run: string): Part => ({ shape: "box", w: 200, d: 20, h: 20, at: vec3(rotDeg ? -100 : 100, 0, 100), rotDeg, piece: "arms", run });
  const drop = (near?: Vec3): Part => ({ shape: "tube", points: [vec3(-200, 0, 110), vec3(-200, 0, 60)], r: 3, at: vec3(0, 0, 0), piece: "frame", tie: { piece: "arms", runs: "0", f: 1, ...(near ? { near } : {}) } });
  const grown = (p: Part) => reshapedRods([hub(0, "0:0"), hub(180, "0:1"), p], "candlestick", new Map(), undefined, new Map([["arms", [1.5, 0] as [number, number]]])).parts[2];
  const westRead = grown(drop(vec3(-200, 0, 110)));
  const eastRead = grown(drop(vec3(200, 0, 110)));
  assert(dist(westRead.at, vec3(-100, 0, 0)) < 1e-6 && westRead.tie?.from !== undefined && dist(westRead.tie.from, vec3(0, 0, 0)) < 1e-9, "a part laid about the origin, tied to a set of arms with `near` at the −x arm's end, moves with THAT arm (−100 on x), its `from` kept");
  assert(dist(eastRead.at, vec3(100, 0, 0)) < 1e-6 && westRead.tie?.near !== undefined && dist(westRead.tie.near, vec3(-200, 0, 110)) < 1e-9, "…the same part with `near` at the +x end moves with the +x arm — its `at` (the origin, the arms' centre) says neither; `near` is kept as the recipe set it");
}

console.log("check:scene-rod-forms ok");
