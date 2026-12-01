// Every seeded supplier product (scripts/supplier-seed.ts) built in the 3D room, the way the catalog's
// 3D pane builds it (lib/scene/item-scene.ts itemScene): each must build, and build something.
//   npx tsx scripts/supplier-check.ts [kiss|decor|sami|all] [--list <file.json>]
// --list writes name/photo pairs for the headless photo-vs-3D comparison.
import { writeFileSync } from "node:fs";
import { itemScene } from "@/lib/scene/item-scene";
import { KISS } from "./data/suppliers/kiss";
import { DECOR } from "./data/suppliers/decor";
import { SAMI } from "./data/suppliers/sami";
import { productOf } from "./data/suppliers/build";
import type { SupplierDef } from "./data/suppliers/types";

const ALL: Record<string, SupplierDef> = { kiss: KISS, decor: DECOR, sami: SAMI };
const args = process.argv.slice(2);
const which = args.find((a) => !a.startsWith("--") && ALL[a] !== undefined) ?? "all";
const sets = which === "all" ? Object.values(ALL) : [ALL[which]];
const listAt = args.indexOf("--list");
if (listAt >= 0) {
  const rows = sets.flatMap((s) => s.products.map((p) => ({ name: p.name, file: `${s.key}-${p.key.replace(/[^a-zA-Z0-9-]/g, "_")}`, photo: p.shades[0].photo, key: p.key })));
  writeFileSync(args[listAt + 1], JSON.stringify(rows));
}
let bad = 0;
let n = 0;
for (const s of sets) {
  for (const def of s.products) {
    n++;
    try {
      const { scene } = itemScene(productOf(s, def));
      const parts = scene.nodes.reduce((k, node) => k + (node.kind === "body" ? node.parts.length : 0), 0);
      if (!parts) {
        bad++;
        console.log(`EMPTY ${s.key}/${def.key} ${def.name}`);
      }
    } catch (e) {
      bad++;
      console.log(`FAIL  ${s.key}/${def.key} ${def.name}: ${e instanceof Error ? e.message : e}`);
    }
  }
}
console.log(`${n} products built, ${bad} bad`);
process.exit(bad ? 1 : 0);
