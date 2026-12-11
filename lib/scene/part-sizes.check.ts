// npm run check:scene-part-sizes — the self-check of ./part-sizes.ts (the turned size pass, plan
// docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md Task 2), on real recipes through itemBody.
// Kept beside it so it never ships in the browser bundle (EVE-54).
import type { Footprint } from "@/lib/studio/footprint";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { finishesFor } from "@/lib/catalog/finish";
import { DEFAULT_TONE } from "@/components/item-symbol";
import type { ItemBuild } from "./collect";
import type { ItemContext } from "./item-context";
import { itemBody } from "./items";
import { turnedStacks, withForms, type TurnedStack } from "./part-forms";
import { liftAt } from "./part-sizes";
import { cleanSizes } from "@/lib/catalog/part-sizes";
import { RIDE_MM, rodRuns } from "./rod-forms";
import { transform, vec3, type MaterialRef, type Part } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
type Lathe = Extract<Part, { shape: "lathe" }>;
const json = (v: unknown) => JSON.stringify(v);
const of = (b: ItemBuild | Part[], piece: string) => (Array.isArray(b) ? b : b.parts).filter((p) => p.piece === piece);
const near = (a: number, b: number, tol = 0.01) => Math.abs(a - b) < tol;
const onPlan = (a: { x: number; y: number }, b: { x: number; y: number }, tol = 1e-6) => Math.hypot(a.x - b.x, a.y - b.y) <= tol;
const stacksOf = (b: ItemBuild | Part[], piece: string): TurnedStack[] => turnedStacks(Array.isArray(b) ? b : b.parts).filter((s) => s.piece === piece);
const height = (s: TurnedStack) => s.z1 - s.z0;
/** A part's bottom (mm, the build's frame): a sphere's centre less its radius, a ring's less its tube,
 *  a lathe's lowest profile point, anything else its `at.z`. */
const bottomOf = (p: Part): number =>
  p.shape === "sphere" ? p.at.z - p.r : p.shape === "torus" ? p.at.z - p.tube : p.shape === "lathe" ? p.at.z + Math.min(...p.profile.map((q) => q.z)) : p.at.z;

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
const ring = (appearance: Record<string, unknown>, extra: Partial<ItemContext> = {}) =>
  itemBody("candlestick", rowCtx("candlestick", CIRCLE, 600, { shape: "circle", content: "none", ...appearance }, { count: 6, drawStyle: "ring", ...extra }));

// ── liftAt ────────────────────────────────────────────────────────────────────────────────────────
assert(liftAt(5, 10, 20, 2) === 5 && liftAt(15, 10, 20, 2) === 20 && liftAt(25, 10, 20, 2) === 35, "liftAt: below the span stays, inside in proportion, above by (z1 − z0)(k − 1)");
assert(near(liftAt(10 - 1e-9, 10, 20, 2), liftAt(10 + 1e-9, 10, 20, 2), 1e-6) && near(liftAt(20 - 1e-9, 10, 20, 2), liftAt(20 + 1e-9, 10, 20, 2), 1e-6), "…continuous at both ends of the span");

// ── a 6-arm ring, its body typed 100 mm taller ────────────────────────────────────────────────────
const plain = ring({});
const body0 = stacksOf(plain, "body")[0];
const built = height(body0);
const tall = ring({ sizes: { body: { heightMm: built + 100 } } });
const body1 = stacksOf(tall, "body")[0];
assert(tall.parts.length === plain.parts.length && tall.emitters.length === plain.emitters.length, `a 6-arm ring's body ${built} → ${built + 100} mm: the same parts, the same flames`);
assert(near(height(body1), built + 100), `…its body's stack exactly the typed height (${height(body1).toFixed(3)})`);
assert(body1.z0 === body0.z0 && body1.r === body0.r, "…standing where it stood, its ⌀ unchanged");
assert(json(of(tall, "base")) === json(of(plain, "base")), "…the foot does not move");
const rose = (piece: string, by: number, b0 = plain, b1 = tall, which: (p: Part) => boolean = () => true) => {
  const a = of(b0, piece).filter(which);
  const b = of(b1, piece).filter(which);
  return a.length > 0 && a.length === b.length && a.every((p, i) => near(b[i].at.z - p.at.z, by) && onPlan(b[i].at, p.at));
};
for (const piece of ["arms", "cup", "candles"]) assert(rose(piece, 100), `…every ${piece} primitive rises by exactly 100`);
assert(plain.emitters.every((e, i) => near(tall.emitters[i].at.z - e.at.z, 100) && onPlan(tall.emitters[i].at, e.at)), "…and every flame's emitter");
const neck1 = stacksOf(tall, "neck")[0];
assert(neck1.z0 < body1.z1 && neck1.z1 > body1.z1, `…the neck still overlaps the body's new top (${neck1.z0.toFixed(1)}–${neck1.z1.toFixed(1)} round ${body1.z1.toFixed(1)})`);
assert(plain.parts.every((p, i) => tall.parts[i].at.z >= p.at.z - 1e-9 && onPlan(tall.parts[i].at, p.at)), "…no part moves down, none moves on the plan");
// The collar STRADDLES the body's top (its bottom inside the span, its top above it): it moves by Δ
// with the arms, never in proportion — at any k, growing or shrinking (ruling R5).
for (const times of [3, 0.6]) {
  const b = ring({ sizes: { body: { heightMm: times * built } } });
  const body = stacksOf(b, "body")[0];
  const neck = stacksOf(b, "neck")[0];
  const starts = rodRuns(b.parts).map((r) => r.a.z);
  const neck0 = stacksOf(plain, "neck")[0];
  assert(near(height(body), Math.round((times * built) / 10) * 10) && neck.z0 < body.z1 && neck.z1 > body.z1, `the body typed ×${times} (${height(body).toFixed(0)} mm): the neck still overlaps its new top (${neck.z0.toFixed(1)}–${neck.z1.toFixed(1)} round ${body.z1.toFixed(1)})`);
  assert(starts.length === 6 && starts.every((z) => neck.z0 <= z && z <= neck.z1 && near(z - neck.z0, (neck0.z0 + neck0.z1) / 2 - neck0.z0)), "…and covers the arms' start height, centred on it as built");
}
// The FOOT sized: the body runs from the floor THROUGH it (its bottom at the foot's, its top far above),
// so the foot carries nothing — an enclosed spine is resized in place and lifts nothing (ruling R9). Only
// the foot's own height changes. (The counter-case — a spine nothing encloses lifts what stands on it —
// is the body typed 100 taller above, and the chandelier's column below.)
for (const times of [0.5, 2]) {
  const foot0 = stacksOf(plain, "base")[0];
  const b = ring({ sizes: { base: { heightMm: times * height(foot0) } } });
  const foot = stacksOf(b, "base")[0];
  assert(near(height(foot), Math.round((times * height(foot0)) / 10) * 10) && foot.z0 === 0 && foot.r === foot0.r, `the foot typed ×${times} (${height(foot0).toFixed(0)} → ${height(foot).toFixed(0)} mm), on the floor, as wide`);
  for (const piece of ["body", "neck", "arms", "cup", "candles"]) assert(json(of(b, piece)) === json(of(plain, piece)), `…the ${piece} unchanged`);
  assert(json(b.emitters) === json(plain.emitters) && json(b.parts.filter((p) => p.piece !== "base")) === json(plain.parts.filter((p) => p.piece !== "base")), "…every flame and every other part unchanged: only the foot's own height changed");
}
{
  const plain7 = ring({}, { count: 7 });
  const tall7 = ring({ sizes: { body: { heightMm: height(stacksOf(plain7, "body")[0]) + 100 } } }, { count: 7 });
  const centre = (p: Part) => onPlan(p.at, { x: 0, y: 0 });
  assert(rose("candles", 100, plain7, tall7, centre) && rose("cup", 100, plain7, tall7, centre), "a 7-arm ring: the centre candle and its cup rise by exactly 100 too");
  const flame = plain7.emitters.findIndex((e) => onPlan(e.at, { x: 0, y: 0 }));
  assert(flame >= 0 && near(tall7.emitters[flame].at.z - plain7.emitters[flame].at.z, 100), "…and its flame");
}

// ── a 9-candle tiered piece: its outer arms come out of the body's middle ─────────────────────────
{
  const tiers = (appearance: Record<string, unknown>) => itemBody("candlestick", rowCtx("candlestick", CIRCLE, 600, { shape: "circle", content: "none", ...appearance }, { count: 9, drawStyle: "tiered" }));
  const t0 = tiers({});
  const b0 = stacksOf(t0, "body")[0];
  const t1 = tiers({ sizes: { body: { heightMm: 1.4 * height(b0) } } });
  const b1 = stacksOf(t1, "body")[0];
  const k = height(b1) / height(b0);
  assert(k > 1.3 && k < 1.5, `a tiered piece's body ×1.4 (cleaned to whole cm: k ${k.toFixed(4)})`);
  const runs0 = rodRuns(t0.parts).filter((r) => r.run.startsWith("o"));
  const runs1 = new Map(rodRuns(t1.parts).map((r) => [r.run, r]));
  assert(runs0.length === 5 && runs0.every((r) => r.a.z > b0.z0 && r.a.z < b0.z1), `…its ${runs0.length} outer arms start inside the body's span`);
  for (const r0 of runs0) {
    const r1 = runs1.get(r0.run)!;
    assert(near(r1.a.z, liftAt(r0.a.z, b0.z0, b0.z1, k)), `…outer arm ${r0.run} starts at liftAt(its start) (${r0.a.z.toFixed(1)} → ${r1.a.z.toFixed(1)})`);
    const cups = of(t1, "cup").filter((p) => onPlan(p.at, r1.b, RIDE_MM));
    const candles = of(t1, "candles").filter((p) => onPlan(p.at, r1.b, RIDE_MM));
    const candles0 = of(t0, "candles").filter((p) => onPlan(p.at, r0.b, RIDE_MM));
    assert(cups.length === 1 && near(cups[0].at.z, r1.b.z), "…its cup still stands on its end");
    assert(candles.length === 1 && near(candles[0].at.z - candles0[0].at.z, r1.b.z - r0.b.z), "…and its candle, moved as its arm moved");
  }
  const neck = stacksOf(t1, "neck")[0];
  const inner = rodRuns(t1.parts).filter((r) => r.run.startsWith("i"));
  assert(inner.length === 3 && inner.every((r) => neck.z0 <= r.a.z && r.a.z <= neck.z1), `…its neck (${neck.z0.toFixed(1)}–${neck.z1.toFixed(1)}) still covers the inner arms' joint (${inner[0].a.z.toFixed(1)})`);
  // The neck lies WHOLLY inside the body's span: it moves by liftAt of its MIDDLE (ruling R6), so it
  // stays centred on the inner arms' joint as built — no drift at any k.
  const centred = (b: ItemBuild) => {
    const n = stacksOf(b, "neck")[0];
    return Math.max(...rodRuns(b.parts).filter((r) => r.run.startsWith("i")).map((r) => Math.abs((n.z0 + n.z1) / 2 - r.a.z)));
  };
  const n0 = stacksOf(t0, "neck")[0];
  assert(n0.z0 > b0.z0 && n0.z1 < b0.z1 && near(centred(t0), 0), "…as built, its neck lies wholly inside the body's span, centred on the inner arms' joint");
  assert(near(centred(t1), 0), `…at k ${k.toFixed(4)} the neck's drift off that joint is 0 (${centred(t1).toFixed(4)} mm)`);
  const t3 = tiers({ sizes: { body: { heightMm: 3 * height(b0) } } });
  const k3 = height(stacksOf(t3, "body")[0]) / height(b0);
  assert(k3 > 2.9 && near(centred(t3), 0), `…and at k ${k3.toFixed(4)} too (${centred(t3).toFixed(4)} mm)`);
}

// ── a body twice as wide: nothing else moves ──────────────────────────────────────────────────────
{
  const wide = ring({ sizes: { body: { diameterMm: 2 * 2 * body0.r } } });
  const s = stacksOf(wide, "body")[0];
  assert(near(2 * s.r, 4 * body0.r) && near(height(s), built), `the body typed ⌀ ${(4 * body0.r).toFixed(0)}: its widest exactly that, its height as built`);
  assert(json(wide.parts.filter((p) => p.piece !== "body")) === json(plain.parts.filter((p) => p.piece !== "body")) && json(wide.emitters) === json(plain.emitters), "…nothing else moves");
}

// ── the cups twice as tall, on a 7-arm ring ───────────────────────────────────────────────────────
{
  const p7 = ring({}, { count: 7 });
  const cups0 = stacksOf(p7, "cup");
  const cupH = height(cups0[0]);
  const c7 = ring({ sizes: { cup: { heightMm: 2 * cupH } } }, { count: 7 });
  const cups1 = stacksOf(c7, "cup");
  assert(cups0.length === 7 && cups1.length === 7 && cups1.every((s, i) => near(height(s), 2 * height(cups0[i])) && s.z0 === cups0[i].z0 && s.r === cups0[i].r), `sizes.cup ${2 * cupH} mm on a 7-arm ring: every cup twice as tall (the same kz), on its own foot, as wide`);
  for (let i = 0; i < cups0.length; i++) {
    const grew = height(cups1[i]) - height(cups0[i]);
    const axis = { x: cups0[i].x, y: cups0[i].y };
    const candle0 = of(p7, "candles").filter((p) => onPlan(p.at, axis, 0.5));
    const candle1 = of(c7, "candles").filter((p) => onPlan(p.at, axis, 0.5));
    const flame = p7.emitters.findIndex((e) => onPlan(e.at, axis, 0.5));
    assert(candle0.length === 1 && candle1.length === 1 && near(candle1[0].at.z - candle0[0].at.z, grew) && near(candle1[0].at.z, cups1[i].z1), `…the candle on cup ${i} lifted by that cup's growth (${grew.toFixed(1)}), standing on its new top`);
    assert(flame >= 0 && near(c7.emitters[flame].at.z - p7.emitters[flame].at.z, grew), "…and its flame's emitter");
  }
  // The centre candle stands on a cup of its own (candle() builds one under every candle): that cup is a
  // copy of the part as every other is, so it grows too and lifts only ITS candle, by its own growth —
  // never by a ring cup's (the cups are no spine).
  const centre = cups0.findIndex((s) => onPlan(s, { x: 0, y: 0 }, 0.5));
  const centreGrew = centre >= 0 ? height(cups1[centre]) - height(cups0[centre]) : NaN;
  const centreCandle = (b: ItemBuild) => of(b, "candles").find((p) => onPlan(p.at, { x: 0, y: 0 }, 0.5))!;
  assert(centre >= 0 && near(centreCandle(c7).at.z - centreCandle(p7).at.z, centreGrew) && near(centreCandle(c7).at.z, cups1[centre].z1), `…the centre candle rises by its OWN cup's growth (${centreGrew.toFixed(1)}), never by a ring cup's growth (ruling R2)`);
  for (const piece of ["body", "arms", "neck", "base"]) assert(json(of(c7, piece)) === json(of(p7, piece)), `…the ${piece} does not move`);
  const between = (b: ItemBuild) => json(b.parts.filter((p) => p.piece !== "cup" && p.piece !== "candles"));
  assert(between(c7) === between(p7), "…nor does anything but the cups and the candles on them");
}

// ── the classic arms chandelier, its column 1.5× tall ─────────────────────────────────────────────
{
  const ch = (appearance: Record<string, unknown>) => itemBody("chandelier", rowCtx("chandelier", { kind: "circle", diameterMm: 1000 }, 800, { shape: "circle", content: "none", symbolStyle: "arms", ...appearance }, { count: 8, drawStyle: "arms", chainMm: 300 }));
  const c0 = ch({});
  const col0 = stacksOf(c0, "column")[0];
  const kz = 1.5;
  const c1 = ch({ sizes: { column: { heightMm: kz * height(col0) } } });
  const col1 = stacksOf(c1, "column")[0];
  const delta = height(col1) - height(col0);
  const lift = (z: number) => liftAt(z, col0.z0, col0.z1, kz);
  assert(near(height(col1), kz * height(col0)) && col1.z0 === col0.z0, `a classic arms chandelier's column ${height(col0).toFixed(0)} → ${height(col1).toFixed(0)} mm, on its own foot`);
  assert(of(c0, "chain").length > 0 && rose("crown", delta, c0, c1) && rose("chain", delta, c0, c1), `…the crown and the chain above its top rise by Δ (${delta.toFixed(0)})`);
  const runs0 = rodRuns(c0.parts);
  const runs1 = new Map(rodRuns(c1.parts).map((r) => [r.run, r]));
  assert(runs0.length === 8 && runs0.every((r) => near(runs1.get(r.run)!.a.z, lift(r.a.z))), "…every arm (out of the column's span) starts at liftAt(its start)");
  const armDz = runs1.get(runs0[0].run)!.a.z - runs0[0].a.z;
  assert(rose("bobeches", armDz, c0, c1) && rose("candles", armDz, c0, c1), `…its drip pans and candles ride their arms (${armDz.toFixed(1)})`);
  assert(c0.emitters.every((e, i) => near(c1.emitters[i].at.z - e.at.z, armDz)), "…and so do their flames");
  const garland = (b: ItemBuild) => of(b, "crystal").filter((p) => p.tie);
  assert(garland(c0).length > 0 && garland(c0).every((p, i) => near(garland(c1)[i].at.z - p.at.z, armDz)), "…the garland tied to the arms moves with its first arm");
  // The crystal strand hung under each arm's end rides that end (ruling R3): its gap to the end kept.
  const atEnd = (p: Part, b: ItemBuild) => rodRuns(b.parts).find((r) => onPlan(p.at, r.end, RIDE_MM));
  const strands0 = c0.parts.map((p, i) => [p, i] as const).filter(([p]) => p.run === undefined && p.piece !== undefined && p.piece.endsWith(".stones") && atEnd(p, c0));
  assert(strands0.length >= 8, `…a strand of crystal hangs under every arm's end (${strands0.length} stones)`);
  assert(strands0.every(([p, i]) => near(atEnd(p, c0)!.end.z - p.at.z, atEnd(c1.parts[i], c1)!.end.z - c1.parts[i].at.z) && onPlan(c1.parts[i].at, p.at)), "…every stone keeps its gap to its arm's end (0.01 mm), straight above where it hung");
  assert(of(c1, "bobeches").every((p) => { const r = atEnd(p, c1); return !!r && near(p.at.z, r.end.z); }), "…the drip pans still stand on the ends");
  assert(of(c1, "candles").filter((p) => p.shape === "cylinder").every((p, i) => near(p.at.z, of(c1, "bobeches")[i].at.z + (of(c0, "candles").filter((q) => q.shape === "cylinder")[i].at.z - of(c0, "bobeches")[i].at.z))), "…and the candles on them");
  const under = c0.parts.map((p, i) => [p, i] as const).filter(([p]) => p.run === undefined && !p.tie && bottomOf(p) < col0.z0 && !atEnd(p, c0));
  assert(under.length > 0 && under.every(([p, i]) => c1.parts[i] === p || json(c1.parts[i]) === json(p)), `…nothing else under the column's bottom moves (${under.length} parts — the finial)`);
  // A part centred on the column's mid-height (wholly inside its span, so it moves by liftAt of its
  // middle — ruling R6), and instanced crystal requests below, inside and above its span (the arms
  // recipe builds none of its own — every request goes through liftAt).
  const gold: MaterialRef = { colour: "#c9a24a", kind: "metal" };
  const mid = (col0.z0 + col0.z1) / 2;
  const bead: Part = { shape: "sphere", r: 6, at: vec3(0, 0, 0), material: gold, piece: "crystal" };
  const req = (z: number) => ({ key: "bead", parts: [bead], material: gold, tag: { type: "item" as const }, at: transform(vec3(100, 0, z)) });
  const extra: ItemBuild = { ...c0, parts: [...c0.parts, { shape: "box", w: 10, d: 10, h: 10, at: vec3(200, 0, mid - 5), material: gold }], instanced: [req(10), req(mid), req(col0.z1 + 30)] };
  const extra1 = withForms(extra, "chandelier", undefined, { column: { heightMm: kz * height(col0) } });
  const box1 = extra1.parts[extra1.parts.length - 1];
  assert(near(box1.at.z + 5, (col0.z0 + col1.z1) / 2), `…a part centred on the column's mid-height stays centred on its new mid-height (${mid.toFixed(0)} → ${(box1.at.z + 5).toFixed(0)})`);
  assert(extra1.instanced.every((r, i) => near(r.at.at.z, lift(extra.instanced[i].at.at.z)) && r.key === "bead" && r.parts === extra.instanced[i].parts), "…every instanced crystal request's at.z goes through liftAt, its key and parts as they were");
  assert(extra1.instanced[0] === extra.instanced[0], "…a request under the column's bottom is the same object");
}

// ── a sized column keeps every strand of crystal whole (ruling R23) ─────────────────────────────────
{
  const ch = (style: "arms" | "crystal", appearance: Record<string, unknown>) =>
    itemBody("chandelier", rowCtx("chandelier", { kind: "circle", diameterMm: 1000 }, 800, { shape: "circle", content: "none", symbolStyle: style, ...appearance }, { count: 8, drawStyle: style, chainMm: 300, chandelier: { crystals: "strands" } }));
  /** Each strand's beads (stones on one plan axis), bottom-up, as their gaps. */
  const pitches = (b: ItemBuild) => {
    const strands = new Map<string, number[]>();
    for (const p of b.parts) if (p.shape === "sphere" && p.piece?.endsWith(".stones")) strands.set(`${p.piece}|${p.at.x.toFixed(1)}|${p.at.y.toFixed(1)}`, [...(strands.get(`${p.piece}|${p.at.x.toFixed(1)}|${p.at.y.toFixed(1)}`) ?? []), p.at.z]);
    return [...strands.values()].filter((zs) => zs.length >= 2).map((zs) => zs.sort((a, b) => a - b).slice(1).map((z, j) => z - zs[j]));
  };
  for (const style of ["arms", "crystal"] as const)
    for (const times of [1.5, 0.6]) {
      const c0 = ch(style, {});
      const col = stacksOf(c0, "column")[0];
      const c1 = ch(style, { sizes: { column: { heightMm: Math.round((times * height(col)) / 10) * 10 } } });
      const p0 = pitches(c0);
      const p1 = pitches(c1);
      const worst = Math.max(...p0.flatMap((g, i) => g.map((d, j) => Math.abs(p1[i][j] - d))));
      assert(p0.length >= 8 && p1.length === p0.length && worst < 0.01, `the ${style} style's strands, its column ×${times}: each of ${p0.length} strands keeps its bead pitch (worst ${worst.toFixed(3)} mm)`);
    }
}

// ── a fan's middle arm stands upright: its end is on the item's own axis ──────────────────────────
{
  // A part that rides nothing rides an arm's end only when that end stands off the arm's start on the
  // plan: the upright middle arm of a fan ends over the foot, and the foot must stay on the floor.
  const fan = (appearance: Record<string, unknown>) => itemBody("candlestick", rowCtx("candlestick", { kind: "rect", widthMm: 600, depthMm: 200 } as Footprint, 600, { shape: "rect", content: "none", ...appearance }, { count: 5, drawStyle: "fan", widthMm: 600, depthMm: 200 }));
  const f0 = fan({});
  const runs = rodRuns(f0.parts);
  const upright = runs.find((r) => onPlan(r.a, r.end, RIDE_MM));
  assert(!!upright && onPlan(upright.end, { x: 0, y: 0 }, RIDE_MM), `a 5-arm fan: its middle arm (${upright?.run}) stands upright over the foot`);
  const b0 = stacksOf(f0, "body")[0];
  const f1 = fan({ sizes: { body: { heightMm: height(b0) + 100 } } });
  assert(near(height(stacksOf(f1, "body")[0]), height(b0) + 100) && json(of(f1, "base")) === json(of(f0, "base")), "…its body typed 100 taller: the foot stays on the floor");
  assert(rose("arms", 100, f0, f1) && rose("cup", 100, f0, f1) && rose("candles", 100, f0, f1), "…every arm, cup and candle (out of the body's top) rises by 100");
}

// ── a part of several stacks: the spine only when they share one span (ruling R21) ────────────────
{
  // RODS of stepped heights: the middle rod stands on the item's axis but is no spine — each rod lifts
  // only its own plate, candle and flame, so no plate floats over its rod or sinks into it.
  const rods = (n: number, appearance: Record<string, unknown>) => itemBody("candlestick", rowCtx("candlestick", { kind: "rect", widthMm: 600, depthMm: 200 } as Footprint, 600, { shape: "rect", content: "none", ...appearance }, { count: n, drawStyle: "rods", widthMm: 600, depthMm: 200 }));
  /** Each rod's top to the plate on its own axis (the 6 mm disc the candle stands on). */
  const gaps = (b: ItemBuild) =>
    stacksOf(b, "body").map((s) => {
      const plate = b.parts.find((p) => p.piece === "frame" && p.shape === "cylinder" && near(p.h, 6) && onPlan(p.at, s, 0.5));
      return plate ? plate.at.z - s.z1 : NaN;
    });
  for (const n of [3, 5])
    for (const times of [1.6, 0.6]) {
      const r0 = rods(n, {});
      const first = stacksOf(r0, "body")[0];
      const r1 = rods(n, { sizes: { body: { heightMm: Math.round((times * height(first)) / 10) * 10 } } });
      const g = gaps(r1);
      const h1 = stacksOf(r1, "body").map((s) => height(s).toFixed(0));
      assert(g.length === n && g.every((v) => near(v, 0)), `rods ×${n}, the first typed ×${times} (rods ${h1.join(" / ")} mm): every rod's top meets its plate (gaps ${g.map((v) => v.toFixed(1)).join(", ")})`);
      const flames = r1.emitters.length === r0.emitters.length && r0.emitters.every((e, i) => onPlan(r1.emitters[i].at, e.at));
      assert(flames && stacksOf(r1, "body").every((s, i) => near(r1.emitters[i].at.z - r0.emitters[i].at.z, s.z1 - stacksOf(r0, "body")[i].z1)), "…and each rod's flame moves with that rod's top alone");
    }
  // A LONG ROW (and long sleeves): two posts under a bar share one span, so together they are the
  // spine — the bar straddling their tops and every candle over it move by Δ.
  for (const style of ["row", "sleeves"] as const)
    for (const by of [100, -100]) {
      const row = (appearance: Record<string, unknown>) => itemBody("candlestick", rowCtx("candlestick", { kind: "rect", widthMm: 900, depthMm: 200 } as Footprint, 500, { shape: "rect", content: "none", ...appearance }, { count: 5, drawStyle: style, widthMm: 900, depthMm: 200 }));
      const r0 = row({});
      const posts0 = stacksOf(r0, "body");
      const r1 = row({ sizes: { body: { heightMm: height(posts0[0]) + by } } });
      const posts1 = stacksOf(r1, "body");
      const bar = (b: ItemBuild) => b.parts.find((p) => p.shape === "box")!;
      const seat0 = posts0[0].z1 - bar(r0).at.z;
      const seat1 = posts1.map((s) => s.z1 - bar(r1).at.z);
      assert(posts0.length === 2 && posts1.every((s) => near(height(s), height(posts0[0]) + by)), `a long ${style} (two posts): the body typed ${by > 0 ? "+" : ""}${by} → both posts ${height(posts1[0]).toFixed(0)} mm`);
      assert(seat1.every((v) => near(v, seat0)), `…the bar's bottom stays on the posts' tops (${seat0.toFixed(1)} → ${seat1.map((v) => v.toFixed(1)).join(", ")})`);
      assert(rose("candles", by, r0, r1) && r0.emitters.every((e, i) => near(r1.emitters[i].at.z - e.at.z, by)), `…and every candle and flame over it moves by ${by}`);
    }
}

// ── a form and a size together ────────────────────────────────────────────────────────────────────
{
  const both = ring({ forms: { body: { preset: "baluster" } }, sizes: { body: { diameterMm: 80 } } });
  const lathes = of(both, "body") as Lathe[];
  assert(lathes.length === 1 && lathes[0].shape === "lathe" && near(Math.max(...lathes[0].profile.map((q) => q.r)), 40, 1e-9), "forms.body = baluster, sizes.body ⌀ 80: the lathe's widest radius is 40");
}

// ── what does nothing ─────────────────────────────────────────────────────────────────────────────
{
  const single = ring({}, { count: 1 });
  assert(withForms(single, "candlestick", undefined, { neck: { heightMm: 100 } }) === single, "a neck size on a single candlestick (no neck built): the same object");
  assert(withForms(plain, "candlestick", undefined, undefined) === plain && withForms(plain, "candlestick", undefined, {}) === plain, "no sizes, no forms: the same object");
  const forms = { body: { preset: "baluster" } };
  assert(json(withForms(plain, "candlestick", forms, {})) === json(withForms(plain, "candlestick", forms)), "empty sizes beside forms: the build the forms alone make");
  assert(withForms(plain, "candlestick", undefined, { body: { heightMm: built } }) === plain && json(ring({ sizes: { body: { heightMm: built } } })) === json(plain), `the body typed at its built height (${built}): the same object, the same build`);
  assert(json(ring({ sizes: { body: { heightMm: "tall", diameterMm: -4 }, arms: { heightMm: 900 }, nope: { heightMm: 300 } } })) === json(plain), "a hostile sizes payload is cleaned on read: nothing changes");
  // A LANTERN's cup takes its ⌀ only (ruling R24): a height stored anyway is dropped on read, so the
  // roof and the candle never rise through the glass.
  const lantern = (appearance: Record<string, unknown>) => ring(appearance, { drawStyle: "lantern", count: 1 });
  const l0 = lantern({});
  assert(of(l0, "cup").length === 1 && json(lantern({ sizes: { cup: { heightMm: 100 } } })) === json(l0), "a lantern's cup typed 10 cm tall: nothing moves (the height is dropped on read)");
  // The CRYSTAL style's arms carry a tier ring at their ends: a typed reach or rise is not applied there
  // (ruling R23) — dropped on read, so the build is the very one with nothing typed.
  const crystal = (appearance: Record<string, unknown>) => itemBody("chandelier", rowCtx("chandelier", { kind: "circle", diameterMm: 1000 }, 800, { shape: "circle", content: "none", symbolStyle: "crystal", ...appearance }, { count: 8, drawStyle: "crystal" }));
  const k0 = crystal({});
  assert(json(crystal({ sizes: { arms: { reachMm: 600, riseMm: 80 } } })) === json(k0) && withForms(k0, "chandelier", undefined, cleanSizes("chandelier", { arms: { reachMm: 600 } }, "crystal")) === k0, "the crystal style with sizes.arms: the same build as without (the same object through withForms)");
  const wide = lantern({ sizes: { cup: { diameterMm: 60 } } });
  assert(near(stacksOf(wide, "cup")[0].r, 30) && json(of(wide, "guards")) === json(of(l0, "guards")), "…its ⌀ typed: the cup is that wide, the glass as it was");
}

// ── instanced requests take a :s: key ─────────────────────────────────────────────────────────────
{
  const gold: MaterialRef = { colour: "#c9a24a", kind: "metal" };
  const cup: Part = { shape: "cylinder", rTop: 14, rBottom: 14, h: 20, at: vec3(0, 0, 0), material: gold, piece: "cup" };
  const wax: Part = { shape: "cylinder", rTop: 11, rBottom: 11, h: 120, at: vec3(0, 0, 20), material: gold, piece: "candles" };
  const req = (key: string, parts: Part[]) => ({ key, parts, material: gold, tag: { type: "item" as const }, at: transform(vec3(50, 0, 300)) });
  const b: ItemBuild = { parts: [], material: gold, emitters: [], instanced: [req("holder", [cup, wax]), req("other", [{ ...wax, piece: "drops" }])] };
  const s1 = withForms(b, "candlestick", undefined, { cup: { heightMm: 40 } });
  assert(/^holder:s:[0-9a-z]+$/.test(s1.instanced[0].key), `a request whose cup was sized takes the key ${s1.instanced[0].key}`);
  const [c1, w1] = s1.instanced[0].parts;
  assert(c1.shape === "cylinder" && c1.h === 40 && w1.at.z === 40 && json(s1.instanced[0].at) === json(b.instanced[0].at), "…its cup 40 tall, the candle on it lifted 20, the request where it was");
  assert(s1.instanced[1] === b.instanced[1], "…a request with no cup keeps its key and object");
  assert(withForms(b, "candlestick", undefined, { cup: { heightMm: 40 } }).instanced[0].key === s1.instanced[0].key && withForms(b, "candlestick", undefined, { cup: { heightMm: 60 } }).instanced[0].key !== s1.instanced[0].key, "…the same size the same key, another size another");
  const both = withForms(b, "candlestick", { cup: { preset: "bowl" } }, { cup: { heightMm: 40 } });
  assert(/^holder:f:[0-9a-z]+:s:[0-9a-z]+$/.test(both.instanced[0].key), `…a form and a size: ${both.instanced[0].key}`);
}

console.log("check:scene-part-sizes ok");
