# Supplier products in 3D, 1:1 with their photos — fix cycle 2

Ravid, 2026-12-18: "Read NEXT-FIX-PROMPT.md and follow it… bring me the root-cause plan before you build anything", then: "ALL YOUR RECOMMENDATIONS" and "start the changing on master".

The brief (`NEXT-FIX-PROMPT.md`) and the evidence — the Round 2 audit (583 products, all Rejected, average 4.9/10) in the workbook `Eve-3D-supplier-QA-2026-12-08.xlsx` and the reviewers' findings — are on Ravid's machine (`Documents\Eve-3D-QA-round2\`), not in the repo; a summary anyone can read is `docs/qa/2026-12-18-supplier-3d-fidelity-r1.md`.

## §0 What exists

- The product dialog builds one item with `itemScene` (lib/scene/item-scene.ts) and shows it on the "room" backdrop (mood `day`) or, for glassy rows (`isGlassy`), the dark "studio" backdrop (`useSceneBackdrop`, app/(app)/catalog/scene-pane.tsx).
- Materials: `MaterialRef.kind` (lib/scene/types.ts) → three materials in components/scene/scene-materials.ts `baseMaterial`. `emissive` = intensity 2.2, `toneMapped: false`; `glass` = MeshStandard at opacity 0.22–0.35; `crystal` = opacity 0.78, flat-shaded, metalness 0.45, emissive 0.18.
- Moods: `LIGHT_BY_MOOD.day = 0`, `HALO_BY_MOOD.day = 0` (components/scene/scene-rules.ts) — in the default dialog a lamp's light is off.
- Recipes: lamps.ts (`lampBuild`, named `LampSpec.form`s), sami-pendants.ts (`buildSamiPendant`, ~140 bespoke forms), overhead.ts (`chandelierBody`), items.ts (`vaseBody`), chairs.ts, cage.ts. Rows: scripts/data/suppliers/{sami,decor,kiss}.ts, seeded to develop with `supplier-seed.ts`.
- Profiles (`RevolvePoint[]`, lib/element/revolve.ts) are POLYLINES: 7–10 points joined by straight lines.

## Census (every row built, joined to its Round 2 finding)

| Root cause | Products that complain | Of them built with |
| --- | --- | --- |
| Lit look: flat clipped white, or no light | 389 | 339 with `emissive` parts |
| Glass / crystal read milky, grey or pearl | 284 | 126 `glass`, 126 `crystal` |
| Faceting / zig-zag silhouettes | 224 | 144 with recipe segments < 20 |
| Relief that does not read | 163 rows carry relief | depth 2–4 mm on 100–300 mm pieces |

## Rounds (one root cause each: branch → PR → green CI → independent review)

1. **Regressions of the last cycle** — the feather merge (Sami 224), mirror balls lose their colour (107–109, 111), bespoke Sami forms ignore the row's frame finish (141 rows; 091, 151, 127), `cageStyle: "vertical"` on woven rows (12), the cake plate (Decor 51/52/54), relief built at 0 mm (Decor 002) or too shallow (030, 033 + ≤ 2 mm rows), clear glass casting an opaque shadow (Decor 16–19, 22, 23 — to be proven by a shot first), and each "Worse" family of the fix verification.
2. **Renderer-wide fidelity** — 2a a LIT SURFACE material (shaded, warm glow through it, brighter inside and at the hem, by the mood as LED faces are); 2b physical glass and sparkling crystal; 2c smooth profiles and segments by size; 2d relief along the normal, hammered = dents, cut-outs (cane, mesh, piercing) see-through.
3. **Shared templates → per-product forms** (Maria-Theresa/Baccarat 380–401, empire 322–329, faceted jars/columns, LEONARDO 243–246, wall candelabra/coach 181–185, Decor candlesticks 061–066, the Decor pairs).
4. **Category specifics** — chairs (grain, wash, see-through cane, splay/taper, seats), vases (feet, stems), shades (proportion, fringe, hem).
5. **Per product, worst first.**

Each round: list every product that uses what changes (the census), re-shoot all of them with `shoot2.js`, hand the shots to fresh reviewer subagents (≤ 38 each, BRIEF-R2 as Round 3), rebuild the workbook with `compile-r2.js`. Data changes are re-seeded to develop after a backup (live-data-changes) BEFORE the shoot — the harness reads develop.

## Checks

`npm run typecheck`, `npm run checks` (notably `check:item-parity` — its baseline is rewritten only for the rows a round means to move, and the PR lists them), `check:scene-geometry`, `check:scene-product-parts`, plus a new assertion per fix (e.g. no `bodyGeometry` merge fails for any row in any shade).

## DECIDE list (Ravid: "all your recommendations")

1. **Suspension (1a).** Each product draws its own suspension — chain, cord or cable, and canopy — in the dialog and under a roofed ceiling in the room (today: none in the dialog, a plain rod in a room).
2. **Lighting backdrop (2a).** Lamps, chandeliers and candlesticks open the dialog on the dark studio backdrop with their light on; the device's own choice still wins.
3. **Glass (3a).** Physical glass (transmission, thickness, IOR) everywhere — gated on measuring a large hall's frame time first; if it regresses, the event rooms fall back to today's glass (3b) and the dialog keeps the physical one.
4. **Smooth profiles (4a).** Every turned profile is drawn as a smooth curve through its points; a sharp corner where the outline turns hard (or is marked a corner). The editor draws the same curve. This moves every existing lathe a little, studio rows too — `check:item-parity` is rewritten for it in its own round.
5. **Stop rule (5a).** "Approved" = an independent reviewer's 10 with zero issues, nothing else. A product that does not move after two attempts is parked with the reviewer's reason; the author never rates.
6. **Decor data.** Marco Polo (J251007-29/23/19) is one shape in three sizes unless the photos differ, judged beside the photos in Round 3; VZ1441's stored sizes are corrected on develop to the photo's proportions (the supplier's "מפתח" is the opening), backup first.
