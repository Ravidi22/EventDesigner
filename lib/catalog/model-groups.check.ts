// Self-check for the parts of an AI's design as the item editor lists and finishes them
// (model-groups.ts). Run: npm run check:model-groups
import assert from "node:assert/strict";
import { itemScene } from "@/lib/scene/item-scene";
import { builtPieces, pieceLooks } from "@/lib/scene/pieces";
import { modelTree } from "./editor-tree";
import { patchFinish } from "./finish-edit";
import type { Finish } from "./finish";
import { cleanModel, cleanPart, modelFrom, storedModel, type ItemModel } from "./item-model";
import { FLUTED_LAMP, UNNAMED_LAMP } from "./item-model.sample";
import { carriedFinishes, cleanModelFinishes, designFinish, modelAsShown, modelFields, modelGroups } from "./model-groups";
import { planDesignOf } from "./model-plan";
import type { MapAppearance, Product } from "./types";

const sizeCm = { width: 35, depth: 35, height: 73 };
const model = (parts: readonly unknown[]): ItemModel => {
  const r = modelFrom(parts, sizeCm);
  if ("error" in r) throw new Error(r.error);
  return r.model;
};
const row = (m: ItemModel): Product => ({
  id: "l", name: "מנורה", category: "lamps", layer: "table", dimensions: { heightMm: 730, diameterMm: 350 }, categoryFields: {}, styleTags: [], visibility: "private",
  variants: [{ id: "a", name: "שמנת", swatch: "#ede6da" }, { id: "b", name: "לבן", swatch: "#ffffff" }], appearance: { shape: "circle", content: "none", model: m },
});
const labels = (m: ItemModel, category = "lamps") => modelGroups(m, category).map((g) => g.label);

// ── a design with no names is listed by what is seen ──
const lamp = row(model(UNNAMED_LAMP));
const groups = modelGroups(lamp.appearance!.model!, "lamps");
assert.deepEqual([...labels(lamp.appearance!.model!)].sort(), ["אהיל", "בסיס", "גוף", "מוט", "נורה", "עיטור האהיל", "פנים האהיל", "פס האהיל", "צוואר"].sort(), "34 solids are nine parts");
assert.deepEqual([...labels(model(FLUTED_LAMP))].sort(), ["אהיל", "בסיס", "גוף", "מוט", "עיטור האהיל", "פס האהיל", "צוואר"].sort(), "…and another lamp's are seven");
const everyOnce = (m: ItemModel, category: string) => assert.deepEqual(modelGroups(m, category).flatMap((g) => g.parts).sort((a, b) => a - b), m.parts.map((_, i) => i), "every solid is in one part");
for (const c of ["lamps", "columns", "bars"]) everyOnce(lamp.appearance!.model!, c);

// ── the room names them, so a click picks one, and builds the finish ──
const built = (p: Product, shade?: string) => pieceLooks(itemScene(p, shade).scene);
assert.deepEqual([...builtPieces(itemScene(lamp).scene)].sort(), groups.map((g) => g.key).sort(), "the room builds every listed part");
const key = (label: string) => groups.find((g) => g.label === label)!.key;
const finished = (label: string, f: Partial<Finish>, shade: string | null = null, p = lamp): Product => ({ ...p, appearance: patchFinish(p.appearance, key(label), { shade }, f) });
const green = finished("פס האהיל", { colour: "#2f6b3f" });
assert(built(green).get(key("פס האהיל"))!.colour === "#2f6b3f", "a band made green is green");
assert(built(green).get(key("אהיל"))!.colour === built(lamp).get(key("אהיל"))!.colour, "…and nothing else is");
assert(built(finished("גוף", { material: "metal", shine: "satin" })).get(key("גוף"))!.kind === "metal", "a material is built");
assert(built(finished("גוף", { shine: "gloss" })).get(key("גוף"))!.shine === "gloss", "…a shine");
assert(built(finished("אהיל", { pattern: { kind: "checks", colours: ["#ffffff", "#000000"], sizeMm: 40 } })).get(key("אהיל"))!.pattern?.kind === "checks", "…and a pattern");
const inB = finished("פס האהיל", { colour: "#112233" }, "b", green);
assert(built(inB, "b").get(key("פס האהיל"))!.colour === "#112233" && built(inB, "a").get(key("פס האהיל"))!.colour === "#2f6b3f", "a shade may have its own");

// The grooves stay darker than the body they are cut in.
const blue = modelAsShown(finished("גוף", { colour: "#4060a0" }).appearance, "lamps")!;
const [groove, rib] = [blue[11].colour!, blue[12].colour!];
assert(rib === "#4060a0" && groove < rib && groove !== "#a88c62", `a body made blue: ${rib}, its grooves ${groove}`);

// ── a part in the colour of the first shade comes in the shades ──
{
  const parts = [
    { name: "גוף", shape: "turned", profile: [[10, 0], [17.5, 40], [5, 70]], colour: "#30504a" },
    { name: "ידיות", shape: "box", size: [2, 2, 3], at: [0, 0, 70], colour: "#b08d4f", material: "metal" },
    { name: "נורה", shape: "ball", radius: 1, at: [0, 0, 20], colour: "#2f4f46", glows: true },
  ];
  const shades = [{ id: "a", name: "ירוק", swatch: "#2f4f46" }, { id: "b", name: "תכלת", swatch: "#9cc4dd" }];
  const design = (shade?: string): ItemModel => ({ ...model(parts), ...(shade ? { shade } : {}) });
  const jar = (m: ItemModel, more: Partial<MapAppearance> = {}, variants = shades): Product => ({ ...lamp, variants, appearance: { shape: "circle", content: "none", model: m, ...more } });
  const tone = (p: Product, part: string, v?: string) => built(p, v).get(`model:${part}`)!.colour;
  for (const m of [design("#2f4f46"), design()]) {
    assert(tone(jar(m), "גוף", "a") === "#30504a" && tone(jar(m), "גוף", "b") === "#9cc4dd", "the body is blue in the blue shade, as designed in its own");
    assert(tone(jar(m), "ידיות", "b") === "#b08d4f" && tone(jar(m), "נורה", "b") === "#2f4f46", "…its brass and its bulb stay");
    assert(planDesignOf(jar(m), "b")!.marks.some((x) => x.colour === "#9cc4dd") && !planDesignOf(jar(m), "a")!.marks.some((x) => x.colour === "#9cc4dd"), "…on the plan too");
  }
  const red = [{ ...shades[0], swatch: "#aa2233" }, shades[1]];
  assert(tone(jar(design("#2f4f46"), {}, red), "גוף", "a") === "#aa2233", "the first shade recoloured recolours it");
  assert(modelAsShown(jar(design("#2f4f46")).appearance, "lamps", red)![0].colour === "#aa2233", "…and the AI reads it so");
  assert(tone(jar(design("#2f4f46"), { finishes: { "model:גוף": { colour: "#112233" } } }), "גוף", "b") === "#112233", "what the designer chose for every shade wins");
  assert(cleanModel(JSON.parse(JSON.stringify(design("#2F4F46"))))!.shade === "#2f4f46" && cleanModel({ ...design(), shade: "url(x)" })!.shade === undefined, "the shade is stored with the design, and only a colour");
}

// ── only what shows is offered ──
const body = groups.find((g) => g.label === "גוף")!;
assert.deepEqual(modelFields(body, {}), ["colour", "material", "shine", "pattern"]);
for (const material of ["glass-clear", "crystal", "mirror", "glass-tinted", "acrylic", "metal", "linen", "marble"] as const) {
  const base = finished("גוף", { material });
  const look = (f: Partial<Finish>) => JSON.stringify(built(finished("גוף", f, null, base)).get(body.key));
  const offered = modelFields(body, { material });
  assert(offered.includes("colour") === (look({ colour: "#4060a0" }) !== look({ colour: "#a04060" })), `${material}: a colour is offered where it shows`);
}
assert.deepEqual(modelTree({ product: green, model: storedModel(green.appearance)!, groups, shade: "b", open: new Set(["item"]) }).slice(1).map((r) => r.label), groups.map((g) => g.label), "the tree lists the design's parts");

// ── names ──
const named = model([
  { shape: "turned", profile: [[17.5, 0], [17.5, 73]], colour: "#8f3a22", name: "  פס.\nהאהיל " },
  { shape: "ring", radius: 17, thickness: 0.5, at: [0, 0, 30], colour: "#8f3a22", name: "פס האהיל" },
  { shape: "ring", radius: 17, thickness: 0.5, at: [0, 0, 40], colour: "#2040ff", name: "פס האהיל" },
]);
assert.deepEqual(labels(named), ["פס האהיל", "פס האהיל 2"], "one name is one part; a second colour under it is a part of its own");
assert(cleanPart({ shape: "ball", radius: 1, name: "א".repeat(200) })!.name!.length === 40 && !cleanPart({ shape: "ball", radius: 1, shine: "wet" }), "a name is short, a shine is known");

// ── an AI that changes the design later ──
const shown = modelAsShown(green.appearance, "lamps")!;
const again = (parts: readonly unknown[], before: MapAppearance): MapAppearance => carriedFinishes(before, { ...before, model: model(parts) }, "lamps");
const same = again(shown, green.appearance!);
assert.deepEqual(labels(same.model!), labels(green.appearance!.model!), "sent back as read, its parts are the same parts");
assert(!same.finishes && built({ ...green, appearance: same }).get(key("פס האהיל"))!.colour === "#2f6b3f", "…and what was coloured in Eve stays, now in the design");
const red = again(shown.map((p) => (p.name === "פס האהיל" ? { ...p, colour: "#c00000" } : p)), green.appearance!);
assert(built({ ...green, appearance: red }).get(key("פס האהיל"))!.colour === "#c00000", "what the AI then changes is seen");
const dotted: Partial<Finish> = { pattern: { kind: "dots", colours: ["#ffffff", "#000000"], dotMm: 8, gapMm: 20 } };
const dots = finished("אהיל", dotted, null, green);
assert(again(modelAsShown(dots.appearance, "lamps")!, dots.appearance!).finishes?.[key("אהיל")]?.pattern, "a pattern, which a design cannot carry, is kept");
assert(again(shown, inB.appearance!).shadeFinishes?.b, "…and a shade's own finish");
const kept = cleanModelFinishes({ ...green.appearance!, finishes: { ...green.appearance!.finishes, shade: { colour: "#111111" }, "model:אין": { colour: "#111111" } } }, "lamps");
assert.deepEqual(Object.keys(kept.finishes!).sort(), [key("פס האהיל"), "shade"].sort(), "a finish on a part that is not there goes; Eve's own picture keeps its own");
const { model: _gone, ...plain } = green.appearance!;
assert(!cleanModelFinishes(plain, "lamps").finishes, "back to Eve's picture, the design's finishes go");

// ── a part's own stitching is a pattern like any other ──
{
  const model = { sizeCm: { width: 10, depth: 10, height: 10 }, parts: [cleanPart({ name: "גב", shape: "box", size: [10, 10, 10], colour: "#a08a80", quilt: { size: 5.5 }, brushed: true })!] };
  const base = { shape: "rect", content: "none", model } as unknown as MapAppearance;
  const g = modelGroups(model, "chairs")[0];
  assert.deepEqual(designFinish(g).pattern, { kind: "quilted", style: "diamonds", sizeMm: 55, brushed: true }, "the editor reads the design's stitching as its pattern");
  const wide = { ...base, finishes: { [g.key]: { pattern: { kind: "quilted", style: "squares", sizeMm: 80 } } } } as unknown as MapAppearance;
  const shown = modelAsShown(wide, "chairs")![0];
  assert(shown.quilt?.size === 8 && shown.quilt.style === "squares" && !shown.brushed, "what the designer stitched is what an AI reads back");
  assert(!modelAsShown({ ...base, finishes: { [g.key]: { pattern: { kind: "plain" } } } } as unknown as MapAppearance, "chairs")![0].quilt, "plain takes it off");
  const resent = { ...base, model: { ...model, parts: [{ ...shown, quilt: { size: 10, style: "squares" as const } }] } } as unknown as MapAppearance;
  assert(!carriedFinishes(wide, resent, "chairs").finishes, "a stitching the AI changes since is the AI's");
}

console.log("model-groups: all checks passed");
