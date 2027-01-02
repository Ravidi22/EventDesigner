// npm run check:kiss-stripes — כיס-אות's San Tropez chairs (./kiss.ts) are striped in their striped
// shades, as the supplier's photographs show, and plain in the others (the item editor round, plan 1
// task 11 — "a shade can carry its own pattern"); the BAR chair's skirt is plain in its striped shades
// too, as its photographs show (the finish model's explicit "plain", controller ruling R20).
//
// What this proves is the DATA the room is handed — every part's material, in Node. How the stripes
// LOOK in the room against the photographs waits for Plan 2's shade switcher (docs/suppliers/
// 2026-11-22-kiss-decor-sami.md says what is known to differ).
//
// Each row is built the way the catalog's 3D pane builds it (lib/scene/item-scene.ts itemScene), in
// the shade being checked (itemScene's `variantId`). The colours and widths below were read off the
// photographs (2026-11-30; the beige again on 2027-01-02, from its dark side to its light one), independently of the data: a coloured band and a cream one, the same
// fabric on both chairs.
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
  "beige-stripes": "#bdab92",
  "black-stripes": "#2a2927",
  "yellow-stripes": "#e8b255",
  "green-stripes": "#a2af74",
};
const WIDTHS_MM = [41, 16];
/** The photographs run the seat front to back (a horizontal face: "along") and the back pad top to
 *  bottom (a rod lying across: "around") — each part carries its own word, the back not inheriting the seat's. */
const DIRECTION: Record<string, string> = { seat: "along", back: "around" };

type Def = (typeof KISS.products)[number];

/** Every part of the chair in shade `key`, each with the material it is drawn in. */
const partsOf = (def: Def, key: string): Part[] =>
  itemScene(productOf(KISS, def), variantIdOf(KISS, def, key))
    .scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "ground")
    .flatMap((n) => n.parts.map((q) => ({ ...q, material: q.material ?? n.material })));

for (const key of ["saint-tropez", "saint-tropez-bar"]) {
  const def = KISS.products.find((p) => p.key === key);
  if (!def) throw new Error(`no ${key} in KISS`);
  const bar = key === "saint-tropez-bar";
  const striped = def.shades.filter((s) => s.key.endsWith("-stripes"));
  assert(striped.length === 4 && striped.every((s) => READ[s.key]), `${def.name}: four striped shades, each read off its photograph`);
  for (const sh of striped) {
    const parts = partsOf(def, sh.key);
    for (const piece of ["seat", "back"]) {
      const on = parts.filter((q) => q.piece === piece);
      const ok = on.length > 0 && on.every((q) => {
        const p = q.material?.pattern;
        return p?.kind === "stripes" && p.colours.join() === [READ[sh.key], CREAM].join() && p.widthsMm.join() === WIDTHS_MM.join() && p.direction === DIRECTION[piece];
      });
      assert(ok, `${def.name} · ${sh.name}: the ${piece} is striped ${READ[sh.key]} / ${CREAM}, ${WIDTHS_MM.join(" / ")} mm, ${DIRECTION[piece]} (${on.length} parts)`);
    }
    // The bar chair's skirt: plain, in the shade's own colour — as the plain shades' skirt is. (The
    // dining chair's striped photographs show no skirt; its skirt is not asserted here.)
    if (bar) {
      const skirt = parts.filter((q) => q.piece === "skirt");
      const ok = skirt.length > 0 && skirt.every((q) => q.material?.pattern === undefined && q.material?.colour?.toLowerCase() === sh.swatch.toLowerCase());
      assert(ok, `${def.name} · ${sh.name}: the skirt is plain, in the shade's ${sh.swatch} (${skirt.length} parts)`);
    }
  }
  for (const sh of def.shades.filter((s) => !s.key.endsWith("-stripes"))) {
    const parts = partsOf(def, sh.key);
    assert(parts.length > 0 && parts.every((q) => !q.material?.pattern), `${def.name} · ${sh.name}: plain — no part carries a pattern`);
  }
}
