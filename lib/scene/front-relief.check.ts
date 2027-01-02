// npm run check:scene-front-relief — the self-check of ./front-relief.ts and lib/catalog/front-style.ts.
import { counterMaterialOf, frontStyleOf, frontStylesOf, takesFrontStyle, type FrontStyle } from "@/lib/catalog/front-style";
import type { Product } from "@/lib/catalog/types";
import { itemScene } from "./item-scene";
import { frontRelief, laidOn } from "./front-relief";
import { type Part, transform, vec3, type Vec3 } from "./types";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const white = { colour: "#f4efe6", kind: "matte" as const };
const pointsOf = (p: Part): Vec3[] =>
  p.shape === "sheet" ? p.rows.flat().map((q) => vec3(q.x + p.at.x, q.y + p.at.y, q.z + p.at.z))
  : p.shape === "box" ? [-1, 1].flatMap((s) => [vec3(p.at.x + (s * p.w) / 2, p.at.y + (s * p.d) / 2, p.at.z), vec3(p.at.x + (s * p.w) / 2, p.at.y + (s * p.d) / 2, p.at.z + p.h)])
  : p.shape === "panel" ? [-1, 1].flatMap((s) => [vec3(p.at.x + (s * p.widthMm) / 2, p.at.y + (s * p.thicknessMm) / 2, p.at.z), vec3(p.at.x + (s * p.widthMm) / 2, p.at.y + (s * p.thicknessMm) / 2, p.at.z + p.faceHeightMm)])
  : [];

// Whatever the face's size, the joinery stays on it: nothing past its ends, its foot or its top, nothing behind.
for (const style of ["panels", "arch", "flutes"] as FrontStyle[])
  for (const [widthMm, heightMm] of [[3000, 2600], [6000, 3000], [1200, 2400], [900, 900], [300, 2000], [3000, 400]])
    for (const bar of style === "arch" ? [false] : [false, true]) {
      const parts = frontRelief(style, { widthMm, heightMm, bar }, white);
      const pts = parts.flatMap(pointsOf);
      const at = `${style} ${widthMm}×${heightMm}${bar ? " bar" : ""}`;
      assert(parts.length > 0 || Math.min(widthMm, heightMm) < 500, `${at}: has a front`);
      assert(pts.every((q) => Number.isFinite(q.x + q.y + q.z)), `${at}: every point a number`);
      assert(pts.every((q) => Math.abs(q.x) <= widthMm / 2 + 1 && q.z >= -1 && q.z <= heightMm + 1), `${at}: inside its face`);
      assert(pts.every((q) => q.y >= -1 && q.y <= 420), `${at}: stands out of the face, never into it`);
      assert(JSON.stringify(parts) === JSON.stringify(frontRelief(style, { widthMm, heightMm, bar }, white)), `${at}: the same twice`);
    }

// Every carved skin faces out, its mirrored half too: the normal of its middle points toward the room.
const facing = (p: Extract<Part, { shape: "sheet" }>) => {
  let y = 0;
  for (let i = 0; i + 1 < p.rows.length; i++)
    for (let k = 0; k + 1 < p.rows[i].length; k++) {
      const [a, b, c] = [p.rows[i][k], p.rows[i][k + 1], p.rows[i + 1][k]];
      y += (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    }
  return Math.sign(y);
};
const skins = frontRelief("arch", { widthMm: 3000, heightMm: 2600 }, white).filter((p): p is Extract<Part, { shape: "sheet" }> => p.shape === "sheet" && !!p.closed);
assert(new Set(skins.map(facing)).size === 1, "every moulding and every carved half is wound the same way");

// On a side face it turns with the face.
const turned = laidOn(frontRelief("panels", { widthMm: 600, heightMm: 1000, bar: true }, white)[0], 1500, transform(vec3(0, 0, 0), 90), 90);
assert(pointsOf(turned).every((q) => Math.abs(q.x) >= 1499), "a front laid on a bar's end stands on that end");

// Who is offered one, and who can wear it.
const row = (category: string, appearance: object) => ({ id: "x", name: "x", category, layer: "floor", dimensions: { widthMm: 3000, depthMm: 60, heightMm: 2600 }, categoryFields: {}, styleTags: [], variants: [{ id: "v", name: "", swatch: "#f4efe6" }], appearance: { content: "none", ...appearance } }) as unknown as Product;
assert(frontStylesOf("sofas").length === 0 && !frontStylesOf("bars").includes("arch"), "walls and bars only, and no niche on a bar");
assert(frontStyleOf(row("backdrops", { frontStyle: "nonsense" })) === undefined && frontStyleOf(row("sofas", { frontStyle: "panels" })) === undefined, "an unknown style, or one on another category, is the plain front");
const wall = { shape: "rect", plane: "front" };
assert(takesFrontStyle(row("backdrops", wall)) && !takesFrontStyle(row("backdrops", { ...wall, bendDeg: 40 })) && !takesFrontStyle(row("bars", { shape: "circle" })), "a flat wall takes one; a bent wall and a round bar do not");

// In the room: a wall with no style is the board it was, and each style adds to it.
const count = (a: object) => itemScene(row("backdrops", a)).scene.nodes.reduce((n, b) => n + ("parts" in b ? b.parts.length : 0), 0);
for (const frontStyle of ["panels", "arch", "flutes"]) assert(count({ ...wall, frontStyle }) > count(wall), `a wall's ${frontStyle} reach the room`);
assert(count({ ...wall, bendDeg: 40, frontStyle: "panels" }) === count({ ...wall, bendDeg: 40 }), "a bent wall ignores it");
assert(counterMaterialOf(row("bars", { counterMaterial: "wood" })) === "wood" && counterMaterialOf(row("bars", { counterMaterial: "toString" })) === undefined && counterMaterialOf(row("sofas", { counterMaterial: "wood" })) === undefined, "a counter is made of what it is offered, on a bar");
console.log("front relief: ok");
