// npm run check:scene-standing-forms — the self-check of ./standing-forms.ts: every tree, column and fountain
// style is its own shape, at its row's size, standing on the floor.
import type { Product } from "@/lib/catalog/types";
import type { BodyNode, Part } from "./types";
import { itemScene } from "./item-scene";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const row = (category: string, symbolStyle: string, dimensions: object, shape: string) => ({ id: "x", name: "x", category, layer: "floor", dimensions, categoryFields: {}, styleTags: [], variants: [{ id: "v", name: "", swatch: "#d8d2c8" }], appearance: { content: "none", shape, symbolStyle } }) as unknown as Product;
/** How far a part reaches, for the shapes these are made of. */
const spanOf = (p: Part): { lo: number; hi: number; out: number } | null => {
  switch (p.shape) {
    case "box": return { lo: p.at.z, hi: p.at.z + p.h, out: Math.max(Math.abs(p.at.x) + p.w / 2, Math.abs(p.at.y) + p.d / 2) };
    case "cylinder": return { lo: p.at.z, hi: p.at.z + p.h, out: Math.hypot(p.at.x, p.at.y) + Math.max(p.rTop, p.rBottom) };
    case "lathe": return { lo: p.at.z + Math.min(...p.profile.map((q) => q.z)), hi: p.at.z + Math.max(...p.profile.map((q) => q.z)), out: Math.hypot(p.at.x, p.at.y) + Math.max(...p.profile.map((q) => q.r)) };
    case "sheet": return { lo: p.at.z + Math.min(...p.rows.flat().map((q) => q.z)), hi: p.at.z + Math.max(...p.rows.flat().map((q) => q.z)), out: Math.max(...p.rows.flat().map((q) => Math.hypot(q.x + p.at.x, q.y + p.at.y))) };
    default: return null;
  }
};
const KINDS: [string, string[], (s: string) => [object, string, number, number]][] = [
  ["trees", ["canopy", "olive", "blossom", "palm", "cypress", "topiary", "potted"], () => [{ diameterMm: 1600, heightMm: 2600 }, "circle", 800, 2600]],
  ["columns", ["classic", "smooth", "square", "pedestal"], (s) => (s === "square" || s === "pedestal" ? [{ widthMm: 400, depthMm: 400, heightMm: 2400 }, "rect", 200, 2400] : [{ diameterMm: 400, heightMm: 2400 }, "circle", 200, 2400])],
  ["fountains", ["classic", "tiered", "jets", "bowl"], (s) => (s === "jets" ? [{ widthMm: 2400, depthMm: 1000, heightMm: 1200 }, "rect", 1200, 1200] : [{ diameterMm: 1800, heightMm: 1500 }, "circle", 900, 1500])],
];
for (const [category, styles, of] of KINDS) {
  const seen = new Map<string, string>();
  for (const style of styles) {
    const [dims, shape, half, high] = of(style);
    const build = () => itemScene(row(category, style, dims, shape)).scene.nodes.filter((b): b is BodyNode => "parts" in b && b.material.kind !== "contact" && b.tag.type !== "floor");
    const bodies = build();
    const parts = bodies.flatMap((b) => b.parts);
    const key = JSON.stringify(parts);
    assert(parts.length > 0 && key === JSON.stringify(build().flatMap((b) => b.parts)), `${category}/${style}: builds, the same twice`);
    assert(![...seen.values()].includes(key), `${category}/${style}: a shape of its own`);
    seen.set(style, key);
    assert(!key.includes("null"), `${category}/${style}: every number a number`);
    const spans = parts.map(spanOf).filter((q) => q !== null);
    assert(spans.every((q) => q.lo >= -1), `${category}/${style}: stands on the floor`);
    assert(spans.every((q) => q.hi <= high * 1.06 + 5), `${category}/${style}: no taller than its row (${Math.max(...spans.map((q) => q.hi))})`);
    if (category !== "trees") assert(spans.every((q) => q.out <= half * 1.45), `${category}/${style}: inside its row's width (${Math.max(...spans.map((q) => q.out))})`);
    if (category === "fountains") assert(parts.some((p) => p.material?.kind === "water"), `fountains/${style}: has water`);
  }
}
console.log("standing forms: ok");
