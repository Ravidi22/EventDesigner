// npm run check:material-look — the self-check of ./material-look.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { MapAppearance } from "./types";
import { MATERIAL_TONE, MATERIALS } from "./material";
import { materialLook, planLookOf } from "./material-look";
import { anySurface, surfaceLayers } from "./textures";

// Self-check. Run: npm run check:material-look
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const ap = (o: Record<string, unknown>) => ({ shape: "rect", content: "none", ...o }) as unknown as MapAppearance;

const wood = surfaceLayers(materialLook(ap({ baseMaterial: "wood" })));
assert(wood[0].texture === "wood", "wood row draws wood");

const own = surfaceLayers(materialLook(ap({ baseMaterial: "wood", texture: "marble" })));
assert(own[0].texture === "marble", "explicit texture wins");
const pic = surfaceLayers(materialLook(ap({ baseMaterial: "wood", textureImage: { url: "u", fit: "stretch" } })));
assert(pic[0].texture === undefined && !!pic[0].textureImage && !pic[0].sheen, "a picture of its own wins too, and takes no sheen");

// The brief's "baseMaterial: wood, shade marble" reads as the ROW's material (`material`): materialOf puts the
// first shape's OWN material (`baseMaterial`) over the shade's, by design (lib/catalog/material.ts).
const shade = surfaceLayers(materialLook(ap({ shadeMaterials: { v1: "marble" }, material: "wood" }), "v1"));
assert(shade[0].texture === "marble", "shade's material wins over the row's");
const shadeless = surfaceLayers(materialLook(ap({ shadeMaterials: { v1: "marble" }, material: "wood" }), "v2"));
assert(shadeless[0].texture === "wood", "…a shade with none of its own wears the row's");
const firstShape = surfaceLayers(materialLook(ap({ shadeMaterials: { v1: "marble" }, baseMaterial: "wood" }), "v1"));
assert(firstShape[0].texture === "wood", "…but the first shape's own material wins over the shade's, as in 3D");

const metal = surfaceLayers(materialLook(ap({ baseMaterial: "metal", baseStyle: { fill: "#C9A24A" } })));
assert(metal[0].sheen === "metal" && metal[0].style?.fill === "#C9A24A", "metal sheens, keeps its colour");
const metalBare = surfaceLayers(materialLook(ap({ baseMaterial: "metal" })));
assert(metalBare[0].sheen === "metal" && metalBare[0].style?.fill === MATERIAL_TONE.metal, "…bare, it is metal's own tone");

const velvet = surfaceLayers(materialLook(ap({ baseMaterial: "velvet" })));
assert(velvet[0].style?.fill === MATERIAL_TONE.velvet && !velvet[0].texture && !velvet[0].sheen, "velvet is tone only");

const rowColour = surfaceLayers(materialLook(ap({ baseMaterial: "velvet", style: { fill: "#112233" } })));
assert(!rowColour[0].style?.fill, "a row with a colour of its own is not repainted");
const swatch = surfaceLayers(materialLook(ap({ baseMaterial: "velvet" }), undefined, "#445566"));
assert(!swatch[0].style?.fill, "…nor is a shade's swatch");

const flat = ap({ shape: "circle" });
assert(materialLook(flat) === flat && materialLook(undefined) === undefined, "no material, same object");
const wholeTextured = ap({ baseMaterial: "wood", texture: "grass" });
assert(materialLook(wholeTextured) === wholeTextured, "nothing to add, same object");

const part = surfaceLayers(materialLook(ap({ baseMaterial: "wood", parts: [{ material: "glass-clear" }] })));
assert(part.length === 2 && part[0].texture === "wood" && part[1].sheen === "glass", "per part");
assert(part[1].style?.fillOpacity === 0.55, "glass draws at 55%");
// Only the tone the look lays shows through: a glass shape coloured by anyone — its own fill, the row's, a
// shade's swatch — keeps that colour as it was, opaque (review of PR #106; the rule file's "an uncoloured
// glass shape at 55%").
const glassOwn = surfaceLayers(materialLook(ap({ baseMaterial: "glass-tinted", baseStyle: { fill: "#3A6EA5" } })));
assert(glassOwn[0].sheen === "glass" && glassOwn[0].style?.fill === "#3A6EA5" && glassOwn[0].style?.fillOpacity === undefined, "glass with its own fill keeps it, opaque");
const glassSwatch = surfaceLayers(materialLook(ap({ baseMaterial: "glass-clear" }), undefined, "#AA3344"));
assert(glassSwatch[0].sheen === "glass" && glassSwatch[0].style?.fillOpacity === undefined, "…and so does glass coloured by a shade's swatch");
const glassBare = surfaceLayers(materialLook(ap({ baseMaterial: "glass-clear" })));
assert(glassBare[0].style?.fill === MATERIAL_TONE["glass-clear"] && glassBare[0].style?.fillOpacity === 0.55, "…while bare glass takes its tone at 55%");
const partTex = surfaceLayers(materialLook(ap({ parts: [{ material: "wood", texture: "grass" }, { material: "mirror" }] })));
assert(partTex[1].texture === "grass" && !partTex[1].sheen && partTex[2].sheen === "metal", "a part's own texture wins, the next part still gets its own look");
assert(planLookOf("mirror").sheen === "metal" && planLookOf("crystal").sheen === "glass", "a mirror shines like metal, crystal like glass");

const a = ap({ baseMaterial: "metal" });
assert(materialLook(a, "v1") === materialLook(a, "v1"), "cached per appearance and shade");
assert(materialLook(a, "v1", "#fff") !== materialLook(a, "v1"), "…and per colour");
assert(anySurface(materialLook(a)) && !anySurface(a), "a look counts as a layer");

for (const m of MATERIALS) {
  const l = planLookOf(m);
  assert(l.tone === MATERIAL_TONE[m] && [l.texture, l.sheen].filter(Boolean).length <= 1, `${m}: its tone, and at most one of texture and sheen`);
}
assert(planLookOf("wood").texture === "wood" && planLookOf("marble").texture === "marble", "wood and marble are textures");
for (const m of ["metal", "mirror", "glass-clear", "glass-frosted", "glass-tinted", "crystal", "acrylic"] as const) {
  assert(!!planLookOf(m).sheen, `${m} sheens`);
}
for (const m of ["stone", "concrete", "ceramic", "velvet", "linen", "leather", "rattan", "paper"] as const) {
  assert(!planLookOf(m).sheen && !planLookOf(m).texture, `${m} is tone only`);
}
console.log("material-look self-check passed");
