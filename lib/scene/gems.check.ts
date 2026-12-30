// Cut crystal hung stone by stone, and the pieces measured off their photographs that hang it.
// Run: npm run check:scene-gems
import { parityRows } from "@/scripts/scene-parity-core";
import { itemScene } from "./item-scene";
import { cutOf, isBeadCrystal, octagonBead, redressed, withCutBeads } from "./gems";
import { crystalMaterial } from "./materials";
import { stonesAlong } from "./renaissance";
import { vec3, type BodyNode } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const CRYSTAL = crystalMaterial();
const place = { at: vec3(300, 0, 1000), material: CRYSTAL };

// ── one stone ───────────────────────────────────────────────────────────────────────────────────
assert(isBeadCrystal(CRYSTAL) && !isBeadCrystal({ ...CRYSTAL, opacity: 0.28 }) && !isBeadCrystal({ colour: "#ffffff", kind: "glass" }), "a bead's crystal is cut; a vessel seen through and plain glass are not");
assert(octagonBead(14, place).key === octagonBead(14.1, { ...place, at: vec3(0, 300, 900) }).key, "beads of one size share one shape, wherever they hang");
assert(JSON.stringify(octagonBead(14, place)) === JSON.stringify(octagonBead(14, place)), "a bead is turned the same way in every build");
const gold = redressed(octagonBead(14, place), { ...CRYSTAL, colour: "#d9a766" });
assert(!!gold.material.cut && gold.material.colour === "#d9a766" && gold.key !== octagonBead(14, place).key, "re-dressed in another colour it stays cut, and is its own shape");
assert(!redressed(octagonBead(14, place), { colour: "#111111", kind: "metal" }).material.cut, "re-dressed in metal it is metal");

// ── a recipe's beads ────────────────────────────────────────────────────────────────────────────
{
  const ball = { shape: "sphere", r: 10, at: vec3(100, 0, 500), segments: 6, material: CRYSTAL } as const;
  const b = withCutBeads({
    parts: [ball, { ...ball, at: vec3(0, 100, 500) }, { shape: "cylinder", rTop: 1, rBottom: 9, h: 16, at: vec3(0, 100, 500), segments: 6, material: CRYSTAL }, { ...ball, copy: 0 }, { ...ball, segments: 24 }],
    material: CRYSTAL,
    instanced: [],
    emitters: [],
  });
  assert(b.instanced.length === 2 && b.instanced.some((r) => r.key.startsWith("gem:octagon")) && b.instanced.some((r) => r.key.startsWith("gem:pear")), "small balls hang as octagons, a ball with its cone as one pear");
  assert(b.parts.length === 2 && !!b.parts[0].material?.cut && !b.parts[1].material?.cut, "a shade wall's bead stays its part, in cut glass; a big ball is left alone");
  const plain = { parts: [{ ...ball, material: { colour: "#c9a24a", kind: "metal" as const } }], material: CRYSTAL, instanced: [], emitters: [] };
  assert(withCutBeads(plain) === plain, "a build with no crystal bead is untouched");
  assert(cutOf(CRYSTAL).cut === true, "cut crystal says so");
}

// ── a strand ────────────────────────────────────────────────────────────────────────────────────
{
  const run = stonesAlong([[0.4, 0], [0.4, -0.3]], 0.03);
  const gaps = run.slice(1).map((s, i) => run[i].z - s.z);
  assert(run.length === 10 && gaps.every((g) => Math.abs(g - 0.03) < 0.001), "a strand's stones hang bead against bead, one pitch apart");
}

// ── the pieces measured off their photographs ───────────────────────────────────────────────────
const built = (key: string) => {
  const p = parityRows().find((r) => r.key === `sami/${key}`)!.product;
  const nodes = itemScene(p).scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type === "item");
  const cut = nodes.filter((n) => n.material.cut);
  let top = 0;
  let wide = 0;
  for (const n of nodes) for (const t of n.instances) for (const q of n.parts) {
    top = Math.max(top, t.at.z + q.at.z + (q.shape === "lathe" ? Math.max(...q.profile.map((v) => v.z)) : q.shape === "sheet" ? Math.max(...q.rows.flat().map((v) => v.z)) : 0));
    wide = Math.max(wide, Math.hypot(t.at.x + q.at.x, t.at.y + q.at.y) + (q.shape === "lathe" ? Math.max(...q.profile.map((v) => v.r)) : q.shape === "sheet" ? Math.max(...q.rows.flat().map((v) => Math.hypot(v.x, v.y))) : 0));
  }
  return { p, nodes, cut, stones: cut.reduce((s, n) => s + n.instances.length, 0), top, wide };
};
{
  const r = built("46016");
  assert(r.stones > 2000 && r.stones < 3000 && r.cut.length <= 8, `the renaissance basket: ${r.stones} stones in ${r.cut.length} shapes`);
}
for (const [key, what] of [["15757", "the RICO candelabrum"], ["15570", "the beaded bell lamp"]] as const) {
  const r = built(key);
  const { heightMm, diameterMm = 0 } = r.p.dimensions;
  assert(Math.abs(r.top - heightMm) < heightMm * 0.03 && r.wide <= (diameterMm / 2) * 1.12, `${what} stands in its listed size (${Math.round(r.top)} of ${heightMm} mm tall, ${Math.round(r.wide * 2)} of ${diameterMm} across)`);
}
// The armed pieces (./crystal-arms.ts), each at the size, the arms and the shades its row states.
for (const { key, product } of parityRows().filter((r) => ["maria-theresa", "iron-gold", "crystal-candelabrum", "east-candlestick"].includes(String(r.product.appearance?.lamp?.form)))) {
  const r = built(key.slice(5));
  const { heightMm, diameterMm = 0 } = product.dimensions;
  const scene = itemScene(product).scene;
  const lamps = scene.nodes.filter((n) => n.kind === "emitter").length;
  const count = (piece: string) => r.nodes.reduce((s, n) => s + n.instances.length * n.parts.filter((q) => q.piece === piece).length, 0);
  const low = Math.min(...r.nodes.flatMap((n) => n.instances.flatMap((t) => n.parts.map((q) => t.at.z + q.at.z + (q.shape === "lathe" ? Math.min(...q.profile.map((v) => v.z)) : 0)))));
  // A chandelier hangs: its own size is measured from its lowest stone.
  const size = r.top - low;
  const candles = Number(product.categoryFields?.arms);
  const east = product.appearance?.lamp?.form === "east-candlestick";
  assert(Math.abs(size - heightMm) < heightMm * 0.04 && r.wide <= (diameterMm / 2) * 1.06 && r.wide > (diameterMm / 2) * 0.9, `${key} stands in its listed size (${Math.round(size)} of ${heightMm} mm tall, ${Math.round(r.wide * 2)} of ${diameterMm} across)`);
  assert(r.stones < 6500 && r.cut.length <= 14 && (east ? count("cup") === candles : count("candles") === candles && lamps > 0 && lamps <= candles), `...its ${candles} candles (${count("candles")}), ${r.stones} stones in ${r.cut.length} shapes`);
  if (product.appearance?.chandelier?.armShades) assert(count("armShades") === candles, "...a shade on every candle, and one only");
}
console.log("check:scene-gems ok");
