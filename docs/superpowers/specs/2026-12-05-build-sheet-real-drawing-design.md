# The manufacturing sheet, drawn from the real product

2026-12-05. Ravid, on the first מפרט ייצור: "the sizes should be on the shapes, the rectangles are not valid. Should look like an IKEA product PDF with the actual products and sizes." Answered: "your recommendation on all, but remove the double dash" (the long dash "—" in the sheet's printed words).

## §0 What exists

- `lib/build-sheet/` (PURE, `check:build-sheet`): `buildSheetOf(product)` reads the ELEMENT MODEL (`definitionOf` → `elementGeometry`), i.e. the shapes drawn in the item editor. `spec.ts` has the typed answers (`MapAppearance.build`), `stock.ts` the default stock per material, `angles.ts` sides and corner angles.
- `app/(app)/catalog/build-sheet/`: the dialog, `sheets.tsx` (A3 pages: views, schedule, part cards), `drawings.tsx` (SVG views in paper mm), `design-shot.tsx` (the 3D picture).
- **The gap:** a chair, table, lamp or chandelier is built by its category RECIPE in the 3D room (`lib/scene/items.ts`, `tables.ts`, `overhead.ts`); its rows have no drawn shapes, so the sheet saw one block (450 × 520 × 880) and drew three rectangles.
- **What the 3D build already knows** (`itemScene(product, shade)` → `BodyNode.parts`, every one a primitive in mm, most tagged with their part, `Part.piece`). The bentwood chair: seat ⌀414 × 40 at 400 · 4 legs ⌀22→28 × 400 · a foot ring centre ⌀273 of ⌀18 tube at 168 · a back hoop centre ⌀360 of ⌀28 tube, upright · 2 back posts ⌀26 × 260.

## 1. The definition

The sheet is drawn from **the same 3D build the client sees**, not from the editor's shapes. Every primitive of the item's bodies is a SOLID in the item's frame; solids of the same part, kind and size are ONE PART with a quantity; each part gets a letter (A, B, C…, Latin, so a balloon is never read as a size). Drawn shapes are in the 3D build too, so one source serves every item.

The set, A3 landscape, ink on white, European (ISO first-angle) projection:

| Page | What is on it |
| --- | --- |
| 1 · מבט כללי | front, side (seen from the left, placed on the right) and top as LINE DRAWINGS of the real parts, hidden lines removed; overall W × D × H; the heights that matter (the tops of the big horizontal parts: seat, tabletop, shelf) as a chain; the spacing of repeated parts (leg to leg, centre to centre); the 3D picture; projection symbol |
| 2 · פריסת חלקים | an isometric EXPLODED view with a letter on every part, and the parts table IKEA puts first: letter · thumbnail · name · qty · material · size |
| 3… · פרטי חלקים | one card per distinct part, fully dimensioned, ×N |
| last · רשימת חיתוך | stock by material: boards (m² per thickness), rods and tubes (metres per profile, rings by developed length), turned and bought parts (count), organic mass (counts); hardware (typed); what is assumed |

## 2. Data model

Nothing new is stored except the hardware list. Everything geometric is DERIVED per open.

| Field | Where | Stored / derived |
| --- | --- | --- |
| solids (world points, faces, rims, piece, material ref) | `lib/build-sheet/solids.ts` from `itemScene` | derived |
| line drawings (paths per view, depth-sorted) | `lib/build-sheet/project.ts` | derived |
| parts (letter, kind, qty, size words, card geometry) | `lib/build-sheet/derive.ts` | derived |
| part material | the part's resolved finish (`resolveFinish`), else the row's, else the 3D look (metal, glass, crystal) | derived |
| typed per part (stock, thickness, finish code, joint, note) | `MapAppearance.build.parts[<part key>]` | stored (exists) |
| **hardware** `{ name, size?, qty }[]` | `MapAppearance.build.hardware` | **stored (new key in the same jsonb)** |

A part's key is `<piece>:<n>` (`seat:1`, `legs:1`, `frame:2`), or `shape:<n>` for an untagged primitive (a drawn shape), n counted in build order within the piece. It is stable while the recipe is.

Part kinds and what their card shows:

| Kind | From | Card |
| --- | --- | --- |
| לוח / בלוק | box | L × W × T, the face drawn and dimensioned; a lean as an angle |
| מוט / צינור | cylinder | ⌀ (⌀ top → ⌀ bottom when tapered) × length; the lean from upright |
| דיסקית | cylinder shorter than its radius | ⌀ × thickness |
| טבעת כפופה | torus | centre-line ⌀, outer ⌀, profile ⌀, developed (cut) length |
| חלק מחרטה | lathe | the half-profile with ⌀ max and height |
| כדור | sphere | ⌀ |
| חיתוך צורה | extrude | the outline with every side and corner angle, thickness |
| חזית | panel | the face outline, thickness, bend |
| יריעה | plane | the outline |
| מסה אורגנית | blob, bloom, frond, leaves, drape, ribbon, sheet | a count only, drawn faint, no card |

## 3. Behaviour per surface

- **The dialog** (catalog): unchanged entry points. Its side panel lists the parts by LETTER with their typed fields, then a new "פרזול" list (name · size · qty, + שורה).
- **Print**: the pages above. The words on the sheet use no long dash: a colon, a comma or a new line.
- **Client surfaces**: none. No price, cost or supplier (`check:costs`, the data check's regex).

## 4. Checks

`check:build-sheet` grows: the bentwood chair from its recipe gives a seat, legs ×4, a foot ring, a back hoop, posts ×2, with their real sizes; the table from drawn shapes still gives its top, legs ×4 and the triangular shelf with 45/45/90; every view has paths; the levels include the seat top; no "—" in any printed word; hardware cleans to nothing when junk.

## 5. Build order

1. `solids.ts` + `project.ts`: the solids and the line drawings, checked on the chair and the table.
2. `derive.ts` on solids: parts by letter, sizes, cut list, levels, spacing; hardware in `spec.ts`.
3. `drawings.tsx` + `sheets.tsx`: page 1 (views with dims on the parts), page 2 (exploded + parts table), cards, cut list; no long dash.
4. The dialog: parts by letter, hardware list.
5. Seen headless on the chair (the screenshot's) and a drawn-shape table; rule file updated.

## 6. DECIDE

1. **Reader = the workshop** (1a). Assembly steps for the crew are not in this round.
2. **Dimensions**: overall + the functional ones on the overview, every part fully on its card (2a).
3. **Hardware**: a typed list per item (3a), printed on the cut list page.
4. **Organic items** (flowers, drapes, crystal): picture, overall size, the vessel/frame dimensioned like any part, counts for the rest (4a).
5. **Typed per-part fields stay** (5a), now keyed by the part's key; a part left untyped keeps its "ברירת מחדל, לאישור" mark. Typed answers saved under the old element-part ids (this branch only, today) no longer match; nothing on master has any.
6. **Line drawings are vectors computed from the 3D primitives**, not a rendered picture: sharp in print, black and white. A part's silhouette is the union of its pieces (drawn ink-then-white), parts painted back to front so the nearer hides the farther.
7. **Projection is European (first angle)**, the symbol in the title block, as Israeli workshops read it.
8. **Letters, not numbers, for parts**, so "A" next to "400" is never one more size.
9. **No long dash** in anything the sheet prints or the dialog says.
