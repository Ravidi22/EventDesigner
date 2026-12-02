// npm run check:finish-migrate-rows — the legacy fields rewritten as finishes (lib/catalog/
// finish-migrate.ts) build EVERY real row the way it was built: each seeded supplier row and each
// base-library item (./scene-parity-core.ts parityRows — the 3D parity guard's own rows), in each of its
// live shades, is built as it stands and again with its appearance migrated, and the two one-item
// scenes hashed (lib/scene/parity.ts). This is the arbiter of the migration's rules: a row or a shade
// that moves is listed, and the check fails. It also holds that nothing old is left on any row once
// migrated, and that the catalog pane opens a migrated row in the same mood (isGlassy — the studio
// backdrop for glass, which the hash of the item's own scene does not see).
//
// Then the old fields the seeds never hold TOGETHER, set on real rows, where the room reads an old
// field outside the finish model: every lamp with a gold band round its glass AND a trim and a fringe
// colour (ruling R17 — the band reads its trim's NEW fields alone), and every chair whose design is its
// weave alone (the chair recipe reads the design's `pattern` for its shape).
import { parityRows } from "./scene-parity-core";
import { drawStyleOf, symbolOf, type SymbolKind } from "@/lib/catalog/symbols";
import { hasLegacy, migrateLegacy } from "@/lib/catalog/finish-migrate";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { resolveFootprint } from "@/lib/studio/footprint";
import { isGlassy, itemScene } from "@/lib/scene/item-scene";
import { sceneHash } from "@/lib/scene/parity";

const started = Date.now();
const moved: string[] = [];
const leftOld: string[] = [];
let migrated = 0;
let scenes = 0;

/** `product` built as it stands and with its appearance migrated, in each live shade — what moved is
 *  listed under `label`. */
function compare(label: string, product: Product, kind: SymbolKind | undefined): void {
  const appearance = migrateLegacy(product.appearance, kind, product.variants, drawStyleOf(product));
  if (hasLegacy(appearance, kind, product.variants, drawStyleOf(product))) leftOld.push(label);
  // An appearance the migration left as it was builds as it did: nothing to compare.
  if (JSON.stringify(appearance) === JSON.stringify(product.appearance)) return;
  migrated++;
  const after = { ...product, appearance };
  if (isGlassy(after) !== isGlassy(product)) moved.push(`MOOD  ${label} ${product.name} — the pane's glass backdrop ${isGlassy(product) ? "lost" : "gained"}`);
  const live = product.variants.filter((v) => !v.archived);
  for (const v of live.length ? live.map((x) => x.id) : [undefined]) {
    scenes++;
    if (sceneHash(itemScene(product, v).scene) !== sceneHash(itemScene(after, v).scene))
      moved.push(`MOVED ${label}${v ? `@${product.variants.find((x) => x.id === v)?.name ?? v}` : ""} ${product.name}`);
  }
}

const all = parityRows().map((r) => ({ ...r, kind: symbolOf(r.product, resolveFootprint(r.product)) ?? undefined }));
const withLook = (p: Product, look: Partial<MapAppearance>): Product => ({ ...p, appearance: { ...(p.appearance as MapAppearance), ...look } });

// ── every real row, as seeded ────────────────────────────────────────────────────────────────────────
for (const { key, product, kind } of all) compare(key, product, kind);
const seeded = { migrated, scenes, moved: moved.length };

// ── the old fields the seeds never hold together ─────────────────────────────────────────────────────
let combined = 0;
for (const { key, product, kind } of all) {
  if (kind === "lamp") {
    combined++;
    compare(`${key} +band+trim+fringe`, withLook(product, { glass: { relief: "ribbed", rimBand: "#c9a24a" }, lamp: { ...product.appearance?.lamp, trim: "#112233", fringe: { lengthMm: 70, colour: "#445566" } } }), kind);
  }
  if (kind === "chair") {
    combined++;
    compare(`${key} +weave alone`, withLook(product, { chair: { pattern: "stripes", patternColour: "#334455" } }), kind);
  }
}

for (const line of moved) console.log(line);
for (const key of leftOld) console.log(`OLD   ${key} — a legacy field survived the migration`);
console.log(
  `check:finish-migrate-rows — ${all.length} rows: ${seeded.migrated} migrated, ${seeded.scenes} shades built twice, ${seeded.moved} moved; ${combined} rows with old fields set together: ${migrated - seeded.migrated} migrated, ${scenes - seeded.scenes} shades built twice, ${moved.length - seeded.moved} moved; ${leftOld.length} with old fields left (${((Date.now() - started) / 1000).toFixed(1)} s)`,
);
if (moved.length || leftOld.length) {
  console.error("check:finish-migrate-rows FAILED — a migrated row must build exactly as it did, and keep nothing old");
  process.exit(1);
}
console.log("check:finish-migrate-rows — all ok");
