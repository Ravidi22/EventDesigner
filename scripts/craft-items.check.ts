// npm run check:scene-craft — the craft surfaces (lib/scene/craft.ts) and the pieces built each from its own
// photograph (woven shades, lanterns, cages, chandeliers, candlesticks, traced lamps): every pattern has a
// size and tiles, every recipe is reached by a supplier row, and every such row builds sound geometry, inside
// the room the item takes and light enough to hang a hall with.
import { Box3, Matrix4 } from "three";
import { type CraftPattern, OPENWORK_MOTIFS, cleanPattern, WEAVE_STYLES } from "@/lib/catalog/finish";
import { craftRepeat, openworkHoles, vines, vitragePanes } from "@/lib/scene/craft";
import { itemScene } from "@/lib/scene/item-scene";
import { RECIPES } from "@/lib/scene/sami-pendants";
import { STANDING } from "@/lib/scene/standing-pieces";
import { TRACED_LAMP_IDS } from "@/lib/scene/traced-lamps";
import { productOf, variantIdOf } from "./data/suppliers/build";
import { SAMI } from "./data/suppliers/sami";
import { hasForms, trianglesOf } from "@/components/scene/scene-forms";
import { bodyGeometry } from "@/components/scene/scene-geometry";

let failed = 0;
const assert = (ok: unknown, msg: string) => {
  if (!ok) {
    failed++;
    console.error("FAIL", msg);
  } else console.log("ok  ", msg);
};
const none = (list: string[], msg: string) => assert(list.length === 0, `${msg}${list.length ? `: ${list.slice(0, 8).join(", ")}` : ""}`);

// — The surfaces —
const patterns: CraftPattern[] = [
  ...WEAVE_STYLES.map((style) => ({ kind: "weave" as const, style, sizeMm: 20 })),
  ...OPENWORK_MOTIFS.map((motif) => ({ kind: "openwork" as const, motif, sizeMm: 80 })),
  { kind: "vitrage", sizeMm: 200, colours: ["#f0d48c", "#fdf3dc", "#d9a13a", "#a81e36", "#4d7a4a"] },
  { kind: "vines", sizeMm: 200, colour: "#f3ede0" },
  { kind: "vines", sizeMm: 200, colour: "#1f3f86", full: true },
  { kind: "worn", sizeMm: 200, colour: "#6b5a48" },
  { kind: "pleats", sizeMm: 12 },
];
const sound = (...n: number[]) => n.every((v) => Number.isFinite(v));
none(patterns.filter((p) => { const r = craftRepeat(p); return !(sound(r.wMm, r.hMm) && r.wMm > 0 && r.hMm > 0); }).map((p) => JSON.stringify(p)), "every craft pattern repeats at a real size");
none(patterns.filter((p) => JSON.stringify(cleanPattern(p)) !== JSON.stringify(p)).map((p) => `${JSON.stringify(p)} -> ${JSON.stringify(cleanPattern(p))}`), "a craft pattern is read back from a saved row as it was");
none(OPENWORK_MOTIFS.filter((m) => openworkHoles(m).length === 0), "every openwork motif has holes");
assert(vitragePanes().length > 0 && vitragePanes(true).length > 0 && vines().length > 0, "stained glass has panes, painted branches have stems");

// — Every recipe is some row's —
const rows = SAMI.products.map((def) => ({ key: String(def.key), lamp: (def.appearance as { lamp?: { form?: string; variant?: string } } | undefined)?.lamp, product: productOf(SAMI, def) }));
const nameOf = (l?: { form?: string; variant?: string }) => (l?.form ? `${l.form}/${l.variant ?? ""}` : "");
const used = new Set(rows.map((r) => nameOf(r.lamp)));
none(Object.keys(RECIPES).filter((k) => !used.has(k)), "every hanging recipe is worn by a supplier row");
none([...Object.keys(STANDING), ...TRACED_LAMP_IDS].filter((k) => !used.has(`traced/${k}`)), "every standing recipe is worn by a supplier row");
none([...used].filter((k) => k.startsWith("traced/") && !(k.slice(7) in STANDING) && !TRACED_LAMP_IDS.includes(k.slice(7))), "every row that says it is traced has its recipe");

// — A piece built from its photograph still comes in its row's other shades, and in what a designer says —
const colours = (p: (typeof rows)[number]["product"], variantId?: string) => JSON.stringify(itemScene(p, variantId).scene.nodes.flatMap((n) => (n.kind === "body" && n.tag.type === "item" ? n.parts.map((q) => (q.material ?? n.material).colour) : [])));
const oneShade: string[] = [];
const deaf: string[] = [];
for (const def of SAMI.products) {
  if ((def.appearance as { lamp?: { form?: string } } | undefined)?.lamp?.form !== "traced") continue;
  const product = productOf(SAMI, def);
  if (new Set(def.shades.map((s) => colours(product, variantIdOf(SAMI, def, s.key)))).size < def.shades.length) oneShade.push(String(def.key));
  const asked = { ...product, appearance: { ...product.appearance!, pieces: { base: { colour: "#12ab34" as const } } } };
  if (def.category === "lamps" && itemScene(product).scene.nodes.some((n) => n.kind === "body" && n.parts.some((q) => q.piece === "base")) && colours(asked) === colours(product)) deaf.push(String(def.key));
}
none(oneShade, "every shade of a traced piece looks its own");
none(deaf, "a colour said on a traced lamp's foot is worn");

// — Every such row builds —
/** The heaviest supplier item before these was 784 k near by, and 66 k of what is never simplified far off. */
const NEAR_MAX = 800_000;
const FAR_MAX = 150_000;
/** How far a piece may stand out of its item's box: a feather, a scroll, a candle's flame. */
const SPILL = 0.3;
const wrong: Record<"empty" | "broken" | "outside" | "heavy" | "stubborn", string[]> = { empty: [], broken: [], outside: [], heavy: [], stubborn: [] };
let built = 0;
for (const { key, lamp, product } of rows) {
  if (!(nameOf(lamp) in RECIPES) && lamp?.form !== "traced") continue;
  built++;
  const { scene } = itemScene(product);
  const box = new Box3();
  const m = new Matrix4();
  let near = 0;
  let far = 0;
  for (const n of scene.nodes) {
    if (n.kind !== "body" || n.tag.type !== "item") continue;
    for (const { geometry, material } of bodyGeometry(n)) {
      const t = trianglesOf(geometry);
      if (!t) wrong.empty.push(`${key} ${n.id}`);
      near += t * n.instances.length;
      if (!hasForms({ ...n, keepPieces: undefined }, material, 1000, t)) far += t * n.instances.length;
      geometry.computeBoundingBox();
      const g = geometry.boundingBox;
      if (!g || !sound(g.min.x, g.min.y, g.min.z, g.max.x, g.max.y, g.max.z)) {
        wrong.broken.push(`${key} ${n.id}`);
        continue;
      }
      for (const i of n.instances) box.union(g.clone().applyMatrix4(m.makeRotationY((i.rotationDeg * Math.PI) / 180).setPosition(i.at.x / 1000, i.at.z / 1000, i.at.y / 1000)));
    }
  }
  const d = product.dimensions as { widthMm?: number; depthMm?: number; diameterMm?: number };
  const wide = Math.max(d.diameterMm ?? 0, d.widthMm ?? 0, d.depthMm ?? 0) / 1000;
  const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  if (wide && span > wide * (1 + SPILL) + 0.05) wrong.outside.push(`${key} (${span.toFixed(2)} m of ${wide.toFixed(2)})`);
  if (near > NEAR_MAX) wrong.heavy.push(`${key} (${near})`);
  if (far > FAR_MAX) wrong.stubborn.push(`${key} (${far})`);
}
assert(built > 100, `${built} items built from their photographs`);
none(wrong.empty, "none has a body with nothing in it");
none(wrong.broken, "none has a corner that is not a number");
none(wrong.outside, "none stands out of its own size");
none(wrong.heavy, `none is over ${NEAR_MAX} triangles near by`);
none(wrong.stubborn, `none keeps over ${FAR_MAX} triangles far off`);

if (failed) process.exit(1);
