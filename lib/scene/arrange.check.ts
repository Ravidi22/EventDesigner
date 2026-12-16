// npm run check:scene-arrange — the room's side of סידור (plan
// docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md Tasks 2–4): levels laid by the recipe from
// MapAppearance.arrange, on real rows. Absent = the SAME build (`check:item-parity` holds the 773 hashes);
// here: ids minted with nothing typed = the same geometry, and every typed field lays what it says.
import { parityRows } from "@/scripts/scene-parity-core";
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
  return r.product;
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
  const stonesOf = (s: Scene, key: string) => partsOf(s).filter((pp) => pp.piece === key).length;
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

console.log("scene-arrange: all ok");
