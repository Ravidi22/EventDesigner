// npm run check:kiss-stripes — כיס-אות's San Tropez chairs (./kiss.ts) are striped in their striped
// shades, as the supplier's photographs show, and plain in the others (the item editor round, plan 1
// task 11 — "a shade can carry its own pattern").
//
// Each row is built the way the catalog's 3D pane builds it (lib/scene/item-scene.ts itemScene). The
// pane builds the FIRST shade, so a shade is shown by putting it first — in the test product only.
// The colours and widths below were read off the photographs (2026-11-30), independently of the data:
// a coloured band and a cream one, the same fabric on both chairs.
import type { Product } from "@/lib/catalog/types";
import { itemScene } from "@/lib/scene/item-scene";
import type { BodyNode, Part } from "@/lib/scene/types";
import { KISS } from "./kiss";
import { productOf, variantIdOf } from "./build";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

const CREAM = "#e2ded4";
/** Shade key → the coloured band, read off its photographs. */
const READ: Record<string, string> = {
  "beige-stripes": "#ccbdaa",
  "black-stripes": "#2a2927",
  "yellow-stripes": "#e8b255",
  "green-stripes": "#a2af74",
};
const WIDTHS_MM = [41, 16];

/** The row with shade `key` first — what the pane builds. */
function shownIn(def: (typeof KISS.products)[number], key: string): Product {
  const p = productOf(KISS, def);
  const id = variantIdOf(KISS, def, key);
  const first = p.variants.find((v) => v.id === id);
  if (!first) throw new Error(`${def.key} has no shade ${key}`);
  return { ...p, variants: [first, ...p.variants.filter((v) => v.id !== id)] };
}

/** Every part of the chair, each with the material it is drawn in. */
const partsOf = (p: Product): Part[] =>
  itemScene(p)
    .scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "ground")
    .flatMap((n) => n.parts.map((q) => ({ ...q, material: q.material ?? n.material })));

for (const key of ["saint-tropez", "saint-tropez-bar"]) {
  const def = KISS.products.find((p) => p.key === key);
  if (!def) throw new Error(`no ${key} in KISS`);
  const striped = def.shades.filter((s) => s.key.endsWith("-stripes"));
  assert(striped.length === 4 && striped.every((s) => READ[s.key]), `${def.name}: four striped shades, each read off its photograph`);
  for (const sh of striped) {
    const parts = partsOf(shownIn(def, sh.key));
    for (const piece of ["seat", "back"]) {
      const on = parts.filter((q) => q.piece === piece);
      const ok = on.length > 0 && on.every((q) => {
        const p = q.material?.pattern;
        return p?.kind === "stripes" && p.colours.join() === [READ[sh.key], CREAM].join() && p.widthsMm.join() === WIDTHS_MM.join() && p.direction === "around";
      });
      assert(ok, `${def.name} · ${sh.name}: the ${piece} is striped ${READ[sh.key]} / ${CREAM}, ${WIDTHS_MM.join(" / ")} mm (${on.length} parts)`);
    }
  }
  for (const sh of def.shades.filter((s) => !s.key.endsWith("-stripes"))) {
    const parts = partsOf(shownIn(def, sh.key));
    assert(parts.length > 0 && parts.every((q) => !q.material?.pattern), `${def.name} · ${sh.name}: plain — no part carries a pattern`);
  }
}
