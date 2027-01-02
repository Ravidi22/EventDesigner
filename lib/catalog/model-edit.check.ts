// Run: npm run check:model-edit
import assert from "node:assert/strict";
import { cleanPart, modelBox, modelFrom, type ItemModel } from "./item-model";
import { DRUM_SHADE, FLUTED_LAMP, QUILTED_CHAIR, UNNAMED_LAMP } from "./item-model.sample";
import { atSize, measuresOf, NEW_PARTS, withNewPart, withoutPart, withPart, type Edited, type PartPatch } from "./model-edit";
import { withExtras } from "./model-extras";
import { modelGroups } from "./model-groups";

const design = (parts: readonly unknown[], width: number, depth: number, height: number): ItemModel => ({ sizeCm: { width, depth, height }, parts: parts.map((p) => cleanPart(p)!) });
const shade = design(DRUM_SHADE, 95, 95, 54);
const lamp = design(FLUTED_LAMP, 35, 35, 73);
const chair = design(QUILTED_CHAIR, 50, 56, 87);
const near = (a: number | undefined, b: number, why: string, by = 0.25) => assert.ok(a !== undefined && Math.abs(a - b) <= by, `${why}: ${a} ≈ ${b}`);
const ok = (e: Edited): ItemModel => {
  assert.ok("model" in e, "error" in e ? e.error : "");
  return e.model;
};
/** What design_product would say of it: an edited design is still one an AI can send back. */
const whole = (m: ItemModel, why: string) => {
  const read = modelFrom(m.parts, m.sizeCm);
  assert.ok(!("error" in read), `${why}: ${"error" in read ? read.error : ""}`);
};
const at = (m: ItemModel, c: string, part: string) => measuresOf(m, c, part)!;

// ── a shade made wider and taller takes what is made to its measure, and the item with it ──
{
  const wide = ok(withPart(shade, "chandeliers", "אהיל", { width: 120 }, true));
  near(at(wide, "chandeliers", "אהיל").width, 120, "the shade is as wide as typed");
  for (const part of ["שוליים", "בטנה פנימית"]) near(at(wide, "chandeliers", part).width / at(shade, "chandeliers", part).width, 120 / 95, `${part} went with it`, 0.01);
  near(at(wide, "chandeliers", "נורה").width, 8, "the bulb did not");
  near(wide.sizeCm.width, 120, "the item is as wide as its shade");
  assert.equal(wide.sizeCm.height, 54);
  whole(wide, "a wider shade");
  const tall = ok(withPart(shade, "chandeliers", "אהיל", { height: 70 }, true));
  near(at(tall, "chandeliers", "אהיל").height, 70, "as tall as typed");
  near(tall.sizeCm.height, 70.8, "…the item with it", 0.5);
  whole(tall, "a taller shade");
}
// ── an item of one measure across keeps it: handles, arms ──
{
  const urn = { ...design([{ name: "גוף", shape: "turned", profile: [[11, 0], [11, 50]] }, { name: "ידיות", shape: "box", size: [2, 2, 20], at: [13.5, 0, 20], repeat: [{ count: 2, around: true }] }], 29, 29, 50), shade: "#2f4f46" };
  const held = (m: ItemModel, side: number, why: string) => {
    assert.deepEqual([m.sizeCm.width, m.sizeCm.depth], [side, side], why);
    const read = modelFrom(m.parts, m.sizeCm, undefined, true);
    assert.ok(!("error" in read), `${why}: ${"error" in read ? read.error : ""}`);
  };
  const fat = ok(withPart(urn, "vases", "גוף", { width: 24 }, false, true));
  held(fat, 29, "a wider body inside the handles leaves the diameter");
  assert.equal(fat.shade, "#2f4f46", "the shade it was designed in stays with it");
  held(ok(withPart(urn, "vases", "גוף", { width: 40 }, false, true)), 40, "a body wider than the handles is the diameter");
  const arms = design([{ name: "גוף", shape: "turned", profile: [[3, 0], [3, 60]] }, { name: "זרועות", shape: "rod", points: [[0, 0, 20], [19, 0, 40]], thickness: 2, repeat: [{ count: 3, around: true }] }], 40, 40, 60);
  const grown = ok(withPart(arms, "candlesticks", "זרועות", { width: 45 }, false));
  assert.equal(grown.sizeCm.width, grown.sizeCm.depth, "three arms reach as far all round");
  whole(grown, "longer arms");
}
// ── what is sewn on is sewn again ──
{
  const trimmed = withExtras(shade, "chandeliers", "אהיל", { contour: { width: 2, edges: "both" }, fringe: { length: 8 } }, true)!;
  const wide = ok(withPart(trimmed, "chandeliers", "אהיל", { width: 120 }, true));
  const fringe = wide.parts.find((p) => p.shape === "fringe")!;
  assert.ok(fringe.shape === "fringe" && Math.abs(fringe.radius! - 60.5) < 0.3 && fringe.length === 8, "the fringe hangs round the wider shade, as long as it was");
  near(wide.sizeCm.height, 54, "…and is still not counted in the item's height");
  assert.ok(ok(withoutPart(trimmed, "chandeliers", "אהיל", true)).parts.every((p) => !p.on), "a part taken off takes its contour and fringe");
}
// ── a part of its own, moved ──
{
  const up = ok(withPart(shade, "chandeliers", "נורה", { bottom: 10, x: 5 }, true));
  near(at(up, "chandeliers", "נורה").bottom, 10, "its height");
  near(at(up, "chandeliers", "נורה").x, 5, "its place");
  assert.deepEqual(up.sizeCm, shade.sizeCm, "inside the item, the item stays");
  assert.ok(!measuresOf(shade, "chandeliers", "שלד")!.movable, "what stands all round is not pushed aside");
}
// ── a chair: every part takes a size, or says why not ──
for (const [m, c, hung] of [[chair, "chairs", false], [lamp, "lamps", false], [design(UNNAMED_LAMP, lamp.sizeCm.width, lamp.sizeCm.depth, lamp.sizeCm.height), "lamps", false], [shade, "chandeliers", true]] as const)
  for (const g of modelGroups(m, c)) {
    const was = at(m, c, g.label);
    const patches: PartPatch[] = [{ width: was.width * 1.2 }, ...(was.tall ? [{ height: was.height * 1.1 }] : []), ...(was.free ? [{ depth: was.depth * 0.9 }] : []), ...(was.thickness ? [{ thickness: was.thickness * 1.5 }] : [])];
    for (const patch of patches) {
      const e = withPart(m, c, g.label, patch, hung);
      const [k, v] = Object.entries(patch)[0] as [keyof PartPatch, number];
      if ("error" in e) assert.fail(`${c} ${g.label} ${k} ${v}: ${e.error}`);
      near(at(e.model, c, g.label)[k], v, `${c} ${g.label} ${k}`, Math.max(0.25, v * 0.02));
      assert.deepEqual(modelGroups(e.model, c).map((x) => x.label).sort(), modelGroups(m, c).map((x) => x.label).sort(), "the parts keep their names");
      near(modelBox(e.model.parts.filter((p) => !p.on)).min[2], modelBox(m.parts.filter((p) => !p.on)).min[2], `${c} ${g.label}: it still stands on the floor`, 0.02);
    }
  }
assert.ok("error" in withPart(lamp, "lamps", "בסיס", { bottom: 5 }, false), "the lowest part is what the rest is measured from");

// ── added, and taken off ──
for (const [m, c, hung] of [[lamp, "lamps", false], [shade, "chandeliers", true]] as const)
  for (const kind of NEW_PARTS) {
    const e = withNewPart(m, c, kind, hung);
    const more = ok(e);
    assert.ok("part" in e && e.part && measuresOf(more, c, e.part), `a ${kind} is a part of the tree`);
    assert.ok(more.sizeCm.height > m.sizeCm.height, "it stands on top, or hangs under");
    const again = ok(withNewPart(more, c, kind, hung));
    assert.equal(modelGroups(again, c).length, modelGroups(m, c).length + 2, "a second is a part of its own");
    const less = ok(withoutPart(more, c, e.part!, hung));
    near(less.sizeCm.height, m.sizeCm.height, "taken off, the item is as it was", 0.11);
    near(modelBox(less.parts).min[2], modelBox(m.parts).min[2], "…where it was", 0.02);
  }
assert.ok("error" in withoutPart(design([{ shape: "ball", radius: 5, at: [0, 0, 5] }], 10, 10, 10), "lamps", modelGroups(design([{ shape: "ball", radius: 5, at: [0, 0, 5] }], 10, 10, 10), "lamps")[0].label, false), "never the last");

// ── an item resized since is edited in the centimetres it stands in ──
{
  const big = atSize(shade, { width: 190, depth: 190, height: 108 });
  near(at(big, "chandeliers", "אהיל").width, 190, "twice the size");
  assert.equal(atSize(shade, shade.sizeCm), shade);
}
console.log("model-edit: ok");
