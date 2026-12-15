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
import { RIDE_MM, pointAlong, reshapedRods, rodRuns, type RodRun } from "./rod-forms";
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
assert(of(chPlain, "crystal").some((p) => p.tie) && of(chC, "crystal").every((p, i) => !p.tie || dist(p.at, of(chPlain, "crystal")[i].at) > 1), "…the garland through the arms' dips follows the C, though the ends stay (R17)");
const chMoved = ch({ arms: { path: [{ x: 0, y: 0 }, { x: 0.8, y: -0.2 }] } }, { chandelier: { armShades: true } });
const chRuns = rodRuns(chPlain.parts);
const ends = rodRuns(chMoved.parts);
assert(ends.length === 8 && ends.every((r) => dist(r.end, r.b) > 1), "a drawn chandelier arm: every end moves");
for (const k of ["bobeches", "candles", "armShades"]) {
  const after = of(chMoved, k);
  assert(after.length === of(chPlain, k).length && ends.every((r) => after.some((p) => Math.hypot(p.at.x - r.end.x, p.at.y - r.end.y) < 1e-6)) && !chRuns.some((r) => after.some((p) => Math.hypot(p.at.x - r.b.x, p.at.y - r.b.y) < RIDE_MM)), `…its ${k} ride to the new ends, none left on the old`);
}
for (const k of ["column", "crown"]) assert(json(of(chMoved, k)) === json(of(chPlain, k)), `…the ${k} stays`);
assert(loose(chMoved) === loose(chPlain), "…the crystal off the arms stays");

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
