// npm run check:scene-geometry-sweep — the BUILT geometry of every seeded supplier row in every shade
// (PR #89 review). `check:item-parity` hashes the scene DESCRIPTION, so it cannot see what the viewer's
// geometry does with it; this builds every body the way the viewer does (components/scene/scene-
// geometry.ts bodyGeometry) and fails when:
//   - a merge of pieces with vertices came back empty (`mergeFailures` — how Sami 224 vanished), or a
//     body with parts built a group with no vertices;
//   - a ZONED relief lathe (a relief with zMin/zMax, resampled up its whole height since fix cycle 2
//     R1) passes its vertex budget, or its box strays past its profile by more than the relief's depth.
// It prints the zoned lathes' vertex cost against the same lathes unzoned, for the PR's record.
import type { BufferGeometry } from "three";
import { bodyGeometry, mergeFailures, partGeometry } from "@/components/scene/scene-geometry";
import { itemScene } from "@/lib/scene/item-scene";
import type { Part, Scene } from "@/lib/scene/types";
import { KISS } from "./data/suppliers/kiss";
import { DECOR } from "./data/suppliers/decor";
import { SAMI } from "./data/suppliers/sami";
import { productOf, variantIdOf } from "./data/suppliers/build";
import type { SupplierDef } from "./data/suppliers/types";

let failed = 0;
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.error("FAIL", msg);
  } else console.log("ok  ", msg);
};

/** The most vertices a zoned relief lathe may build when the ZONE is what resampled it (ribbed,
 *  fluted, a lip — not cut, hobnail or swirl, which resample their own profile zoned or not): rows of
 *  about height/60 up its length × its segments (≤ 320); the tallest today, Decor J251017, is 52 k.
 *  Past it the resampling step is wrong. */
const ZONED_LATHE_MAX_VERTICES = 60_000;
/** …and any zoned lathe at all, whatever resampled it (Decor's cut-crystal sets reach ~84 k). */
const ANY_LATHE_MAX_VERTICES = 120_000;
/** The kinds that resample their profile with or without a zone (scene-geometry.ts reliefLathe). */
const SELF_RESAMPLED = new Set(["cut", "hobnail", "swirl"]);

const vertices = (g: BufferGeometry) => g.getAttribute("position")?.count ?? 0;
type Lathe = Extract<Part, { shape: "lathe" }>;
const isZoned = (p: Part): p is Lathe => p.shape === "lathe" && !!p.relief && (p.relief.zMin !== undefined || p.relief.zMax !== undefined);

const scenes: { key: string; scene: Scene }[] = [];
for (const s of [KISS, DECOR, SAMI] as SupplierDef[]) {
  for (const def of s.products) {
    const product = productOf(s, def);
    if (!def.shades.length) scenes.push({ key: `${s.key}/${def.key}`, scene: itemScene(product).scene });
    for (const sh of def.shades) scenes.push({ key: `${s.key}/${def.key}@${sh.key}`, scene: itemScene(product, variantIdOf(s, def, sh.key)).scene });
  }
}

const started = Date.now();
let bodies = 0;
const emptyGroups: string[] = [];
const zonedRows = new Set<string>();
let zonedCount = 0;
let zonedVerts = 0;
let unzonedVerts = 0;
let worst = { key: "", verts: 0 };
const overBudget: string[] = [];
const strays: string[] = [];
const seen = new Set<string>();
for (const { key, scene } of scenes) {
  for (const node of scene.nodes) {
    if (node.kind !== "body" || node.parts.length === 0) continue;
    bodies++;
    for (const b of bodyGeometry(node)) if (vertices(b.geometry) === 0) emptyGroups.push(`${key} ${node.id}`);
    for (const part of node.parts) {
      if (!isZoned(part)) continue;
      const sig = JSON.stringify(part);
      if (seen.has(sig)) continue;
      seen.add(sig);
      zonedRows.add(key.split("@")[0]);
      const g = partGeometry(part);
      const v = vertices(g);
      const { zMin: _lo, zMax: _hi, ...plain } = part.relief!;
      const before = vertices(partGeometry({ ...part, relief: plain }));
      const byZone = !SELF_RESAMPLED.has(part.relief!.kind ?? "");
      if (byZone) {
        zonedCount++;
        zonedVerts += v;
        unzonedVerts += before;
        if (v > worst.verts) worst = { key, verts: v };
      }
      if (v > (byZone ? ZONED_LATHE_MAX_VERTICES : ANY_LATHE_MAX_VERTICES)) overBudget.push(`${key} (${v}, unzoned ${before}, ${part.relief!.kind ?? "lip"})`);
      // The box: never wider than the profile's widest radius plus the relief's depth (and a scalloped
      // lip's), never above or below the profile by more than that.
      g.computeBoundingBox();
      const box = g.boundingBox!;
      const rMax = Math.max(...part.profile.map((p) => p.r));
      const zs = part.profile.map((p) => p.z);
      const slack = (part.relief!.depthMm ?? 3) + (part.relief!.rimDepthMm ?? 10) + 1;
      const r = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) * 1000;
      const lo = box.min.y * 1000;
      const hi = box.max.y * 1000;
      if (r > rMax + slack || lo < Math.min(...zs) - slack || hi > Math.max(...zs) + slack) strays.push(`${key} (r ${r.toFixed(1)} of ${rMax}, z ${lo.toFixed(1)}–${hi.toFixed(1)})`);
    }
  }
}

console.log(`  ${scenes.length} scenes, ${bodies} bodies built in ${Date.now() - started} ms`);
assert(mergeFailures.count === 0, `no merge of pieces came back empty (${mergeFailures.count}${mergeFailures.last ? `, last: ${mergeFailures.last}` : ""})`);
assert(emptyGroups.length === 0, `no body with parts builds an empty group (${emptyGroups.slice(0, 5).join(", ")})`);
assert(zonedCount > 0, `the sweep found zoned relief lathes (${seen.size} distinct on ${zonedRows.size} rows, ${zonedCount} resampled by their zone)`);
assert(overBudget.length === 0, `every zone-resampled lathe is within ${ZONED_LATHE_MAX_VERTICES} vertices and any zoned one within ${ANY_LATHE_MAX_VERTICES} (worst zone-resampled ${worst.verts}, ${worst.key}${overBudget.length ? `; over: ${overBudget.slice(0, 5).join(", ")}` : ""})`);
assert(strays.length === 0, `every zoned lathe's box stays within its profile and the relief's depth (${strays.slice(0, 5).join(", ")})`);
console.log(`  zone-resampled lathes: ${zonedVerts} vertices in all, ${unzonedVerts} unzoned — ×${(zonedVerts / Math.max(1, unzonedVerts)).toFixed(2)}, ${Math.round(zonedVerts / Math.max(1, zonedCount))} each on average`);

if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
console.log("check:scene-geometry-sweep — ok");
process.exit(0);
