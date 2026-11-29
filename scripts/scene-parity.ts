// The 3D parity guard's baseline (item editor plan 1): a hash of the one-item scene of every seeded
// supplier row and every base-library item, kept in scripts/data/parity/item-scenes.json.
//   npx tsx scripts/scene-parity.ts --write     record the baseline (do this ONCE, before the engine changes)
//   npx tsx scripts/scene-parity.ts --compare   after a change: list every row whose scene moved, exit 1 if any
// Scenes are built the way the catalog's 3D pane builds them (lib/scene/item-scene.ts itemScene), as
// scripts/supplier-check.ts does; the hash is lib/scene/parity.ts's.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { itemScene } from "@/lib/scene/item-scene";
import { sceneHash } from "@/lib/scene/parity";
import { STANDARD_ITEMS, standardProduct } from "@/lib/catalog/standard/items";
import { KISS } from "./data/suppliers/kiss";
import { DECOR } from "./data/suppliers/decor";
import { SAMI } from "./data/suppliers/sami";
import { productOf } from "./data/suppliers/build";
import type { SupplierDef } from "./data/suppliers/types";

const FILE = resolve(__dirname, "data/parity/item-scenes.json");

interface Row {
  name: string;
  hash: string;
}

function build(): Record<string, Row> {
  const rows: Record<string, Row> = {};
  const add = (key: string, name: string, make: () => Parameters<typeof sceneHash>[0]) => {
    try {
      rows[key] = { name, hash: sceneHash(make()) };
    } catch (e) {
      rows[key] = { name, hash: `FAIL ${e instanceof Error ? e.message : String(e)}` };
    }
  };
  for (const s of [KISS, DECOR, SAMI] as SupplierDef[]) {
    for (const def of s.products) add(`${s.key}/${def.key}`, def.name, () => itemScene(productOf(s, def)).scene);
  }
  for (const item of STANDARD_ITEMS) add(`standard/${item.key}`, item.product.name, () => itemScene(standardProduct(item, `standard:${item.key}`)).scene);
  return rows;
}

const mode = process.argv.includes("--write") ? "write" : process.argv.includes("--compare") ? "compare" : null;
if (!mode) {
  console.error("usage: npx tsx scripts/scene-parity.ts --write | --compare");
  process.exit(2);
}

const now = build();
const keys = Object.keys(now).sort();
if (mode === "write") {
  const sorted: Record<string, Row> = {};
  for (const k of keys) sorted[k] = now[k];
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(sorted, null, 1) + "\n");
  const failed = keys.filter((k) => now[k].hash.startsWith("FAIL")).length;
  console.log(`${keys.length} scenes hashed -> ${FILE}${failed ? ` (${failed} failed to build)` : ""}`);
  process.exit(failed ? 1 : 0);
}

const base = JSON.parse(readFileSync(FILE, "utf8")) as Record<string, Row>;
let moved = 0;
for (const k of new Set([...Object.keys(base), ...keys])) {
  const was = base[k];
  const is = now[k];
  if (!was) console.log(`NEW   ${k} ${is.name}`);
  else if (!is) console.log(`GONE  ${k} ${was.name}`);
  else if (was.hash !== is.hash) console.log(`MOVED ${k} ${is.name}`);
  else continue;
  moved++;
}
console.log(`${keys.length} compared, ${moved} moved`);
process.exit(moved ? 1 : 0);
