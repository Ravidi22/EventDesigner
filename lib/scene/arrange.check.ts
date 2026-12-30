// npm run check:scene-arrange — the room's side of סידור (plan
// docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md Tasks 2–4): levels laid by the recipe from
// MapAppearance.arrange, on real rows. Absent = the SAME build (`check:item-parity` holds the 773 hashes);
// here: ids minted with nothing typed = the same geometry, and every typed field lays what it says.
import { inItsStyle, parityRows } from "@/scripts/scene-parity-core";
import type { Arrangement, LevelSpec } from "@/lib/catalog/arrange";
import type { Product } from "@/lib/catalog/types";
import { itemScene } from "./item-scene";
import type { Part, Scene } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const rows = parityRows();
const row = (key: string): Product => {
  const r = rows.find((x) => x.key === key);
  if (!r) throw new Error(`no parity row ${key}`);
  return inItsStyle(r.product);
};
const arranged = (p: Product, arrange: Record<string, Arrangement>): Product => ({ ...p, appearance: { ...p.appearance!, arrange } });
const levels = (...specs: LevelSpec[]): Arrangement => ({ levels: specs });
const sceneOf = (p: Product): Scene => itemScene(p).scene;
/** Every part of the scene's bodies, in the item's frame. */
const partsOf = (s: Scene): Part[] => s.nodes.flatMap((n) => (n.kind === "body" ? n.parts : []));
/** The arm runs built, by name. */
const runsOf = (s: Scene): string[] => [...new Set(partsOf(s).filter((p) => p.piece === "arms" && p.run).map((p) => p.run!))].sort();
const prefixCount = (runs: string[], id: string) => runs.filter((r) => r.startsWith(`${id}:`)).length;
/** The geometry alone: every body's parts and placements, its id and key left out (an arranged build's
 *  requests are keyed `:a:`, so ids differ by design). */
const geometryOf = (s: Scene) => JSON.stringify(s.nodes.filter((n) => n.kind === "body").map((n) => (n.kind === "body" ? [n.parts, n.instances] : null)));
/** A part's points in the item's frame: a tube's or a sweep's own, else where it stands. */
const pointsOf = (p: Part): { x: number; y: number; z: number }[] => ("points" in p && Array.isArray(p.points) ? p.points.map((q) => ({ x: q.x + p.at.x, y: q.y + p.at.y, z: q.z + p.at.z })) : [p.at]);
/** The geometry with the arms' run names left out — a candlestick's legacy runs (`i`, `o<i>`) become `<id>:<i>` once
 *  arranged, by design (the rod pass reads a level's own form by that prefix). */
const shapeOf = (s: Scene) => geometryOf(s).replace(/"runs?":"[^"]*"/g, "");
const flames = (s: Scene) => s.nodes.filter((n) => n.kind === "emitter").length;

// ── a classic arms piece: tiers of arms ────────────────────────────────────────────────────────────
{
  const p = row("sami/15598"); // arms, 2 tiers, arm shades, drops
  const before = sceneOf(p);
  const runs0 = runsOf(before);
  const tiers0 = [...new Set(runs0.map((r) => r.split(":")[0]))];
  assert(tiers0.length === 2, `sami/15598 builds two tiers of arms (${tiers0.join(", ")})`);
  const minted = sceneOf(arranged(p, { arms: levels({ id: "0" }, { id: "1" }) }));
  assert(geometryOf(minted) === geometryOf(before), "ids minted with nothing typed lay the very same geometry (L3)");

  const three = sceneOf(arranged(p, { arms: levels({ id: "0" }, { id: "1" }, { id: "2" }) }));
  const runs3 = runsOf(three);
  assert(prefixCount(runs3, "2") > 0 && prefixCount(runs3, "0") > 0 && prefixCount(runs3, "1") > 0, `a third tier is laid, its arms named 2:<i> (${prefixCount(runs3, "2")} arms)`);
  assert(flames(three) > flames(before), "…with its candles lit");

  const five = sceneOf(arranged(p, { arms: levels({ id: "0" }, { id: "1", count: 5 }) }));
  assert(prefixCount(runsOf(five), "1") === 5 && prefixCount(runsOf(five), "0") === prefixCount(runs0, "0"), "a count typed on tier 2 lays 5 arms there, and tier 1 keeps its own");

  const one = sceneOf(arranged(p, { arms: levels({ id: "0" }) }));
  assert(runsOf(one).every((r) => r.startsWith("0:")) && runsOf(one).length > 0, "a tier removed: one tier left");

  const swapped = sceneOf(arranged(p, { arms: levels({ id: "1" }, { id: "0" }) }));
  const low = (s: Scene, id: string) => Math.min(...partsOf(s).filter((pp) => pp.piece === "arms" && pp.run?.startsWith(`${id}:`)).flatMap((pp) => pointsOf(pp).map((q) => q.z)));
  assert(low(swapped, "1") < low(swapped, "0"), "a reorder keeps the ids: tier '1' now lowest, its arms named for it");

  const higher = sceneOf(arranged(p, { arms: levels({ id: "0" }, { id: "1", heightMm: 900 }) }));
  assert(low(higher, "1") > low(before, "1"), "a height typed raises that tier alone");

  const wide = sceneOf(arranged(p, { arms: levels({ id: "0", diameterMm: 1400 }, { id: "1" }) }));
  const reach = (s: Scene, id: string) => Math.max(...partsOf(s).filter((pp) => pp.piece === "bobeches" || (pp.piece === "arms" && pp.run?.startsWith(`${id}:`))).flatMap((pp) => pointsOf(pp).map((q) => Math.hypot(q.x, q.y))));
  assert(reach(wide, "0") > reach(before, "0"), "a ⌀ typed widens that tier's ring");
}

// ── crystal on an arms piece: one strand per tier, the arms' levels (C2 → Plan 6) ─────────────────
{
  const p = row("sami/15601"); // arms, garlands
  const strand = { run: [{ stone: { shape: "octagon" as const, sizeMm: 14 }, count: 1 }], gapMm: 2 };
  const pear = { run: [{ stone: { shape: "pear" as const, sizeMm: 38 }, count: 1 }], gapMm: 2 };
  const both = sceneOf({ ...p, appearance: { ...p.appearance!, forms: { crystal: { strand } }, arrange: { arms: levels({ id: "0" }, { id: "1" }), crystal: levels({ id: "1", form: { strand: pear } }) } } });
  const shapes = (s: Scene, tier: number) => new Set(partsOf(s).filter((pp) => pp.stone && pp.stone.tier === tier).map((pp) => pp.stone!.shape));
  assert(shapes(both, 0).has("octagon") && !shapes(both, 0).has("pear"), "tier 1 hangs the crystal's strand (octagons)");
  assert(shapes(both, 1).has("pear") && !shapes(both, 1).has("octagon"), "tier 2 hangs its OWN strand (pears)");
}

// ── an empire: the bag's rings ─────────────────────────────────────────────────────────────────────
{
  const p = row("sami/15617"); // empire, 3 rings
  const before = sceneOf(p);
  const minted = sceneOf(arranged(p, { crystal: levels({ id: "0" }, { id: "1" }, { id: "2" }) }));
  assert(geometryOf(minted) === geometryOf(before), "an empire's rings minted with nothing typed: the same geometry");
  const fewer = sceneOf(arranged(p, { crystal: levels({ id: "0" }, { id: "1" }, { id: "2", count: 8 }) }));
  // A cut bead is an instance of its shape (./gems.ts); a tie is a part.
  const stonesOf = (s: Scene, key: string) => s.nodes.reduce((n, b) => n + (b.kind === "body" ? b.parts.filter((pp) => pp.piece === key).length * b.instances.length : 0), 0);
  assert(stonesOf(fewer, "tier:2.stones") < stonesOf(before, "tier:2.stones"), "a ring typed to 8 strands hangs fewer than its share");
}

// ── a prism cascade: its bands ─────────────────────────────────────────────────────────────────────
{
  const p = row("sami/45824"); // prisms, 5 bands
  const before = sceneOf(p);
  const two = sceneOf(arranged(p, { crystal: levels({ id: "0" }, { id: "1" }) }));
  const bands = (s: Scene) => new Set(partsOf(s).filter((pp) => /^tier:\d+$/.test(pp.piece ?? "")).map((pp) => pp.piece)).size;
  assert(bands(before) === 5 && bands(two) === 2, `a cascade of 5 bands laid as 2 (${bands(before)} → ${bands(two)})`);
}

// ── the Bridge Rule: a bespoke model yields to its style's recipe when its levels are laid (L7) ─────
{
  const p = row("sami/35091"); // crystal, bespoke bakara-cage
  const before = sceneOf(p);
  const laid = sceneOf(arranged(p, { arms: levels({ id: "0" }, { id: "1" }, { id: "2" }) }));
  assert(geometryOf(laid) !== geometryOf(before) && prefixCount(runsOf(laid), "2") > 0, "a bespoke chandelier with levels is built by its style's recipe — three tiers of arms");
  const pendant = row("sami/34948"); // prisms, bespoke prism-cascade
  assert(geometryOf(sceneOf(pendant)) === geometryOf(sceneOf({ ...pendant, appearance: { ...pendant.appearance!, arrange: { arms: levels({ id: "0" }) } } })), "…and an arrangement its style does not lay (arms on a cascade) changes nothing: the bespoke model stays");
}

// ── a candlestick's ring: levels of arms, every rider on its own arm (L5, L6) ─────────────────────────
{
  const p = row("sami/16713"); // ring of 6, S arms, shades, drops "full"
  const before = sceneOf(p);
  assert(shapeOf(sceneOf(arranged(p, { arms: levels({ id: "0" }) }))) === shapeOf(before), "a ring's id minted with nothing typed: the same geometry");
  const two = sceneOf(arranged(p, { arms: levels({ id: "0", count: 4 }, { id: "1", count: 4, turn: "half" }) }));
  const runs = runsOf(two);
  assert(prefixCount(runs, "0") === 4 && prefixCount(runs, "1") === 4, `a ring of 6 laid as two levels of 4 (${runs.join(" ")})`);
  assert(flames(two) === 8 && flames(before) === 6, `…a candle on every arm, no centre candle — 8 lights (was ${flames(before)})`);
  const drops = (s: Scene) => partsOf(s).filter((pp) => pp.piece === "drops").length;
  assert(drops(two) > drops(before), `…and drops under every arm (${drops(before)} → ${drops(two)})`);
  const shades = (s: Scene) => partsOf(s).filter((pp) => pp.piece === "shades").length;
  assert(shades(two) === 8, `…and a shade on every candle (${shades(two)})`);
  const ends = (s: Scene, id: string) => partsOf(s).filter((pp) => pp.piece === "arms" && pp.run?.startsWith(`${id}:`)).flatMap(pointsOf);
  const z0 = Math.max(...ends(two, "0").map((q) => q.z));
  const z1 = Math.max(...ends(two, "1").map((q) => q.z));
  assert(z1 > z0, `level 2 stands above level 1 (${Math.round(z0)} → ${Math.round(z1)} mm)`);
  const bearing = (s: Scene, id: string) => {
    const tip = ends(s, id).reduce((a, q) => (Math.hypot(q.x, q.y) > Math.hypot(a.x, a.y) && q.y < 0 && Math.abs(q.x) < Math.hypot(q.x, q.y) * 0.75 ? q : a), { x: 0, y: 0, z: 0 });
    return (Math.atan2(tip.y, tip.x) * 180) / Math.PI;
  };
  assert(Math.abs(bearing(two, "1") - bearing(two, "0")) > 20, "…turned half a step from level 1");
  const higher = sceneOf(arranged(p, { arms: levels({ id: "0" }, { id: "1", heightMm: 1000 }) }));
  const tipZ = ends(higher, "1").reduce((a, q) => (Math.hypot(q.x, q.y) > Math.hypot(a.x, a.y) ? q : a)).z;
  assert(Math.abs(tipZ - 1000) < 1, `a height typed puts that level's cups there (${Math.round(tipZ)} mm)`);

  const odd = row("sami/16883"); // ring of 9: 8 arms and a centre candle
  assert(flames(sceneOf(arranged(odd, { arms: levels({ id: "0" }) }))) === flames(sceneOf(odd)), "an odd ring arranged keeps its centre candle (the row counts more than its levels)");
  assert(flames(sceneOf(arranged(odd, { arms: levels({ id: "0" }, { id: "1", count: 1 }) }))) === 9, "…and drops it once the levels hold every candle (8 + 1 = 9)");

  const pear = { run: [{ stone: { shape: "pear" as const, sizeMm: 38 }, count: 1 }], gapMm: 2 };
  const own = sceneOf(arranged(p, { arms: levels({ id: "0" }, { id: "1" }), drops: levels({ id: "1", form: { strand: pear } }) }));
  const pears = partsOf(own).filter((pp) => pp.stone?.shape === "pear").length;
  const beads = partsOf(own).filter((pp) => pp.piece === "drops" && !pp.stone).length;
  assert(pears > 0 && beads > 0, `level 2's drops hang its own strand (${pears} pears), level 1's its beads (${beads})`);
  const alone = sceneOf(arranged(p, { drops: levels({ id: "0", form: { strand: pear } }) }));
  assert(partsOf(alone).some((pp) => pp.stone?.shape === "pear"), "…and a drops level's own strand hangs with the arms not arranged (the style's one ring, level '0')");

  const fan = sceneOf(arranged(p, { arms: { layout: "fan" } }));
  const off = Math.min(
    Math.max(...partsOf(fan).filter((pp) => pp.piece === "arms").flatMap(pointsOf).map((q) => Math.abs(q.y))),
    Math.max(...partsOf(fan).filter((pp) => pp.piece === "arms").flatMap(pointsOf).map((q) => Math.abs(q.x))),
  );
  assert(off < 30, `a ring laid as a fan: its arms in one plane (${Math.round(off)} mm off it)`);
}

// ── Decor's tiered candelabra: CandleSpec.tiers ARE the levels (L7) ──────────────────────────────────
{
  const p = row("decor/CLT149L"); // 4 + 4, curved crystal arms, a crown
  const before = sceneOf(p);
  const runs0 = runsOf(before);
  assert(prefixCount(runs0, "0") === 4 && prefixCount(runs0, "1") === 4, `CLT149L builds two levels of 4 (${runs0.length} arms)`);
  assert(shapeOf(sceneOf(arranged(p, { arms: levels({ id: "0" }, { id: "1" }) }))) === shapeOf(before), "…and opens as them: ids minted, the same geometry");
  const three = sceneOf(arranged(p, { arms: levels({ id: "0" }, { id: "1" }, { id: "2", count: 3 }) }));
  const guards = (s: Scene) => partsOf(s).filter((pp) => pp.piece === "guards").length;
  assert(prefixCount(runsOf(three), "2") === 3 && guards(three) === guards(before) + 3, `a third level of 3 adds three arms, a tulip on each, the crown kept (${guards(before)} → ${guards(three)} guards)`);
}

// ── a fan: its levels are fans ───────────────────────────────────────────────────────────────────────
{
  // A fan of 13, curved: no seeded row is a fan any more (Decor clt327c became tiered 6+6+1, cycle 4),
  // so the check lays one on that row — its stored fan spec from before, 500 × 160 × 1000.
  const miami = row("decor/clt327c");
  const { revolve: _stem, forms: _forms, ...look } = miami.appearance!;
  const p: Product = {
    ...miami,
    dimensions: { widthMm: 500, depthMm: 160, heightMm: 1000 },
    appearance: {
      ...look,
      shape: "rect",
      symbolStyle: "fan",
      candles: { kind: "taper", heightMm: 230, heights: "centre", armShape: "curve", taperPalette: miami.appearance!.candles?.taperPalette },
    },
  };
  const before = sceneOf(p);
  assert(shapeOf(sceneOf(arranged(p, { arms: levels({ id: "0" }) }))) === shapeOf(before), "a fan's id minted: the same geometry");
  const two = sceneOf(arranged(p, { arms: levels({ id: "0", count: 7 }, { id: "1", count: 5 }) }));
  assert(prefixCount(runsOf(two), "0") === 7 && prefixCount(runsOf(two), "1") === 5 && flames(two) === 12, "a fan of 13 laid as fans of 7 and 5");
  const ring = sceneOf(arranged(p, { arms: { layout: "ring", levels: [{ id: "0", count: 6 }] } }));
  const ys = partsOf(ring).filter((pp) => pp.piece === "arms").flatMap(pointsOf);
  assert(Math.max(...ys.map((q) => q.y)) > 20 && Math.max(...ys.map((q) => q.x)) > 20 && flames(ring) >= 6, "a fan laid as a ring: arms all round");
}

// ── a level's own arm form: its runs swept by it, the other levels' by the part's (L6) ─────────────────
{
  const swept = (s: Scene, id: string) => partsOf(s).filter((pp) => pp.piece === "arms" && pp.shape === "sweep" && pp.run?.startsWith(`${id}:`));
  const lit = (s: Scene) => s.nodes.flatMap((n) => (n.kind === "emitter" ? [n.at] : []));
  for (const [key, two] of [
    ["sami/15598", { arms: levels({ id: "0" }, { id: "1", form: { preset: "s" } }) }],
    ["sami/16713", { arms: levels({ id: "0", count: 4 }, { id: "1", count: 4, form: { preset: "s", thickMm: [14, 8] } }) }],
  ] as const) {
    const s = sceneOf(arranged(row(key), two as Record<string, Arrangement>));
    const mine = swept(s, "1");
    assert(mine.length > 0 && swept(s, "0").length === 0, `${key}: level 2's arms swept by its own form (${mine.length}), level 1's as built`);
    const ends = mine.map((pp) => (pp.shape === "sweep" ? { x: pp.at.x + pp.path[pp.path.length - 1].x, y: pp.at.y + pp.path[pp.path.length - 1].y } : pp.at));
    const flamesOn = ends.filter((e) => lit(s).some((f) => Math.hypot(f.x - e.x, f.y - e.y) < 1)).length;
    assert(flamesOn === ends.length, `${key}: …a flame over every one of their ends (${flamesOn}/${ends.length})`);
  }
}

console.log("scene-arrange: all ok");
