// npm run check:material — the self-check of ./material.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { MapAppearance } from "./types";
import { isMaterial, MATERIAL_LABEL, MATERIAL_TONE, materialOf, MATERIALS, withShadeMaterial, type Material } from "./material";
import { materialRefOf } from "@/lib/scene/materials";

// Self-check. Run: npm run check:material
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
assert(materialOf(undefined, "v1") === undefined && materialOf({ shape: "circle", content: "none" } as MapAppearance, "v1") === undefined, "no material anywhere = undefined: the recipe keeps its guess");
const a = { shape: "circle", content: "none", material: "ceramic", shadeMaterials: { gold: "metal" }, baseMaterial: "crystal", parts: [{ material: "wood" }, {}] } as unknown as MapAppearance;
assert(materialOf(a, "white") === "ceramic", "a shade with none of its own is the product's");
assert(materialOf(a, "gold") === "metal", "a shade's own wins over the product's");
assert(materialOf(a, "gold", 0) === "crystal", "the first shape's own wins over the shade's");
assert(materialOf(a, "gold", 1) === "wood" && materialOf(a, "white", 2) === "ceramic", "a part's own wins; a part with none is the shade's or the product's");
assert(materialOf({ ...a, material: "unobtainium" } as unknown as MapAppearance, "white") === undefined, "an unknown word is no material");
assert(withShadeMaterial({ gold: "metal" }, "gold", null) === undefined && withShadeMaterial(undefined, "v", "wood")?.v === "wood", "a shade's answer set and cleared");
assert(MATERIALS.every((m) => MATERIAL_LABEL[m] && MATERIAL_TONE[m]), "every material has a name and a tone");
// The item editor round (DECIDE 5): linen, leather and paper.
const added = MATERIALS.filter((m): m is Material => ["linen", "leather", "paper"].includes(m));
assert(added.length === 3 && MATERIAL_LABEL[added[0]] === "פשתן" && MATERIAL_LABEL[added[1]] === "עור" && MATERIAL_LABEL[added[2]] === "נייר", "linen פשתן, leather עור, paper נייר");
assert(added.every((m) => /^#[0-9a-f]{6}$/.test(MATERIAL_TONE[m])) && isMaterial("leather") && materialOf({ shape: "circle", content: "none", material: "paper" } as MapAppearance) === "paper", "…each with a tone, each a material");
assert(materialRefOf("linen").kind === "fabric" && materialRefOf("leather", "#3b2a1a").colour === "#3b2a1a" && materialRefOf("paper").kind === "matte", "…and each built in the room");
console.log("material self-check passed");
