# The flower library and structured arrangements (2026-12-15)

**Ravid's ask:** "I want a list of known flowers and their exact shapes (1 to 1) — take it now from the
בוקי supplier. I want to be able to structure the flowers on the סידור, and not like the stacked
layouts we have." Answers to the 11 questions: every recommendation, except 11 — "separate the logic of
the supplier בוקי: we are working by kind of flower, and length can be a field in it."

The plant list is its own page: [2026-12-15-flower-library/plants.md](2026-12-15-flower-library/plants.md).

---

## 0. What exists

| Area | Today | Where |
|---|---|---|
| The spec | `Product.flowers: FlowerLine[]` — `{ id, name, qty, kind?, colour? }`. The stem total is their sum (`stemsOf`); the packing list prints the breakdown; procurement fans out one consumable line per flower (`derived:<variant>:flower:<line>`). | lib/catalog/flowers.ts, lib/suppliers/demand.ts:104 |
| What a flower is | 26 KINDS, each one head size and one colour rule; a name is read to a kind by ~100 Hebrew words. Of בוקי's 293 rows, **50 read as no kind** (a generic filler or green) and many are coarse (14 gerbera/chrysanthemum/dahlia rows are one "daisy"; snapdragon and veronica are a ball; 17 rose varieties are one 76 mm rose). | lib/catalog/flower-kinds.ts |
| The layout | AUTOMATIC: a form (dome · cushion · garden · cascade · runner · bud · single · shape) is filled with heads seeded by the row's id; the room stacks rings of heads down its side. Nothing places one flower. | lib/catalog/flower-draw.ts, lib/catalog/flower-cover.ts, lib/scene/flowers.ts |
| A head in 3D | a HEAD, not a stem: 6 petal families (rose · peony · cup · star · face · orchid), the rest a lumpy ball; every green the one leaf blade; no stems except a garden's and a bud vase's; an orchid's three blooms float. | lib/scene/flowers.ts `headPart`, `bloomMesh`, `leaf`, `trail` |
| The vessel | a field (`categoryFields.vessel`, `Placement.vessel`), counted and quoted; in 3D the flowers sit at 0.9 × the vase's height, blind to its mouth. | lib/catalog/vessel.ts, lib/scene/build.ts:196, lib/scene/tables.ts:580 |
| The item editor | parts, part mode, forms and sizes — candlestick and chandelier; `partsOf("flowers")` is `[]`. | lib/catalog/part-registry.ts, app/(app)/catalog/editor/ |
| בוקי | a dev supplier seeded from its price list (293 rows: name, code, photo, remark, pack). The stems are the supplier's rows; a studio sees them only as names offered in a flower line (`knownFlowersOf`). | scripts/supplier-buki.ts, scripts/data/buki-flowers.json |

**The root cause:** the app models a flower as a HEAD laid out by a formula. A florist buys and works a
STEM — a spray rose is one stem of six heads, an oriental lily one stem of four bells — and puts each
one where she wants it.

---

## 1. The definition

**A PLANT is one model of one stem, as it grows.** The library lists every plant once (about 140, read
off בוקי's list — plants.md). Each plant has a STRUCTURE (one of 14: a single head, a branching spray,
bells, a spike, a ball, a cloud, an orchid spray, a leafy branch, a frond, a big leaf, blades, a twig, a
hanging tassel, bulk) and its own numbers (head form and size, petal count, how many heads, leaf shape
and spacing). A VARIETY ("אוולנש", "אושן סונג", "ספיידר") is the same plant with some numbers changed.
The library is the APP's — by plant, never by supplier: a supplier's stem row is read to a plant by its
name, as a name typed in a flower line is.

**A flower line is a plant, a variety and a length:** "ורד · אוולנש · 60 ס״מ · ×24". The length is a
field of the line (whole ס״מ), nothing more: it does not pick a supplier's product.

**A STRUCTURED arrangement is stems put into a base, one by one, the way a florist works.** The base is
what the stems go into: the vessel's mouth, a foam block, a hanging ball. Each stem has an insertion
point on the base, a direction, a cut length and a turn; its head lands where the stem ends. A dome is
stems radiating from a foam dome; a cascade is long stems angled down; a garden is mixed lengths.
**The stems ARE the spec:** a line's count is the number of its stems. Today's forms become TEMPLATES
that lay stems down, which are then moved, turned, cut, added and deleted.

---

## 2. Data model

| Field | On | Type | Absent = | Stored / derived |
|---|---|---|---|---|
| `FlowerLine.plant` | `products.flowers` (jsonb) | `PlantId` (library id) | read from the name (`plantOfName`), else from `kind` (`PLANT_OF_KIND`) | stored when picked from the library |
| `FlowerLine.variety` | same | variety id within the plant | the plant's own numbers | stored |
| `FlowerLine.lengthCm` | same | whole ס״מ, 5–250 | the plant's typical length (`PlantDef.lengthCm`) | stored |
| `FlowerLine.qty` | same | whole | — | **DERIVED** in a structured row: the number of its stems, written on save |
| `FlowerLine.kind` | same | `FlowerKindId` | — | kept READABLE for old rows; no longer written |
| `ArrangementSpec.structure` | `products.appearance` (jsonb) | `{ base: StemBase; stems: PlacedStem[] }` | the AUTOMATIC layout, exactly as today | stored, per ROW (never per shade), cleaned by `cleanStructure` |
| `StemBase` | — | `{ kind: "foam" \| "vessel" \| "ball"; shape?: "dome" \| "brick" \| "cylinder"; wMm, dMm, hMm }` | — | `vessel` = the vessel's mouth (its own outline, read off its build); foam and ball are hidden in 3D |
| `PlacedStem` | — | `{ id; line: string; at: [x, y, z] mm; az: deg; tilt: deg; cutMm; spin: deg; bend?: deg; group?: string }` | — | `at` on the base's surface in the item's frame; `tilt` 0 = straight up, 180 = straight down; `bend` = a droop along the stem (an orchid's arch) |
| the row's width × depth × height | `products.dimensions` | mm | — | **DERIVED** in a structured row: the stems' bounds, rounded to whole cm, written on save |
| the library | code: `lib/catalog/flower-library/` | `StructureId` (14), `HeadForm` (10), `PlantDef { id, label, words[], structure, role, natural?, lengthCm, ...numbers, varieties[] }` | — | code, every studio and supplier the same |

**No database migration:** every new field lives in the two jsonb columns that already carry them
(`products.flowers`, `products.appearance`). Packing lists, procurement and the quote keep reading
`stemsOf` and the lines.

---

## 3. Behaviour per surface

| Surface | What it does |
|---|---|
| **The drawer's מפרט פרחים** | A line is צמח (a picker over the library, grouped by structure, the plant's tile drawn from its model, the names בוקי and this catalog use offered as before) · זן · אורך (ס״מ) · כמות · צבע. In a structured row כמות is read-only, "מהסידור". A typed name the library does not know still works (drawn as a filler, as today). |
| **The item editor** | A flowers row gets parts: one per line ("ורד אוולנש ×24"), the base, and the vessel. Double-click the arrangement or "סידור הפרחים" opens PART MODE in 3D: the palette of the row's lines (+ a plant from the library), the base, and the tools — הוספת גבעול · מברשת (scatter one line over an area, spaced by its head) · קבוצה (a cluster of N) · חזרה ×N סביב המרכז · בחירה: הזזה, הטיה, קיצור/הארכה, סיבוב · מחיקה · מילוי ירק (greens into the gaps, each a stem, counted). "התחלה מתבנית" lays a template's stems (dome · cushion · garden · cascade · runner) — over an empty base, or replacing every stem after a confirmation. One gesture = one Ctrl+Z. |
| **The plan and print** | A structured row is drawn from its stems seen from above (each head at its x, y, foreshortened by its tilt, in its plant's top-view glyph) through the same flower drawing (`FlowerSymbol`); an automatic row as today. The printed map's two levels of detail stay. |
| **3D** | Each stem is its plant's model at its cut length, instanced per (plant, variety, colour, length in 5 cm steps, bend in 10° steps) — one geometry per key across the room. A near and a far level of detail (far = the head alone). In a vessel the stems go into its mouth; in GLASS they show down to the bottom under a water line; foam is hidden. An automatic row keeps its layout, each head drawn as its plant's model (DECIDE 12). |
| **Packing list** | "ורד · אוולנש · 60 ס״מ ×24" under the stem total. |
| **Procurement** | one consumable line per flower line, as today; its label carries the variety and the length. No supplier product is chosen by length (DECIDE 11). |
| **Quote / client / 3D link** | unchanged: the arrangement's price; no stem, length or cost reaches a client surface. |

---

## 4. Checks

| Check | Holds |
|---|---|
| `check:flower-library` (new) | every בוקי row reads as a plant or is on the "לזיהוי" list; every plant has a structure and its numbers in range; every old `FlowerKindId` maps to a plant; `plantOfName` reads Buki's spellings (sizes, "יבוא", "שטח", lengths stripped). |
| `check:flower-structure` (new) | `cleanStructure` (caps, ranges, unknown lines dropped); a line's count = its stems; dimensions = the stems' bounds; each template lays the same stems every time; a row with no structure is the SAME object to every reader. |
| `check:scene-flower-stems` (new) | each structure builds; instance keys are bucketed; the far detail is the head alone; stems in a glass vessel reach its floor. |
| `check:item-parity` | moves for flower rows ONLY, once, in the step that changes the heads (DECIDE 12); every other row's hash stays. |
| `check:flowers`, `check:flower-draw`, `check:scene-flowers`, `check:vessel`, `check:costs` | stay green; `check:costs` already scans the scene and outputs. |

No new server action: a row is saved through `saveProduct` as today, so `db:verify:isolation` needs no case.

---

## 5. Build order — each step a PR, each shippable

1. **The library, no picture change.** `lib/catalog/flower-library/` (structures, plants, varieties,
   `plantOfName`) for all ~140 plants, mapped from all 293 rows; the drawer's line gets צמח · זן · אורך;
   the packing list and procurement print variety and length. `check:flower-library`.
2. **Batch 1 in 3D + the first board.** The stem models for the structures batch 1 needs (head ·
   spray · ball · cloud · orchid · leafy · frond) and its 12 plants; automatic rows draw their heads with
   them. A board per plant: בוקי photo | today | new, for Ravid's yes before step 3.
3. **Structured arrangements, no editor yet.** `ArrangementSpec.structure`, the templates, derived
   counts and dimensions, the plan's top view, "הפיכה לסידור חופשי" (convert = the current template's
   stems). Vessel mouth and stems in glass.
4. **Part mode: the tools.** Place · brush · group · repeat ×N · select/move/tilt/cut/spin · delete ·
   fill greens; the parts tree per line.
5. **Batch 2** (flowers: bells, spike, drape, the remaining head forms) — board, then merge.
6. **Batch 3** (greenery: leaf, blade, twig, bulk) — board.
7. **Batch 4** (dried) — board. The "לזיהוי" names are identified from their photos in their batch.

---

## 6. DECIDE

1. **One entry per PLANT; varieties are its numbers** (1a): true to the botany, ~140 models, not 293.
2. **Procedural models built to each plant's structure, checked against its בוקי photo on a board**
   (2a): right from every side, light, inside the builder we have. בוקי's photos are references, never
   shipped as textures.
3. **Every row mapped now, modelled in batches by event use** (3a); a plant not yet modelled draws as
   its structure's default, marked "קירוב" in the picker.
4. **The library is code** (4a): one list for everyone; a supplier's stem row points at a plant by name.
5. **Stems inserted into a base** (5a): point · direction · cut length · turn; the head lands at the end.
6. **The stems are the spec** (6a): a structured line's count is derived; an unstructured row works as
   today.
7. **Tools v1** (7a): place · brush · group · repeat ×N · move/tilt/cut/spin · delete · fill greens. A
   LINE tool along a drawn path (garlands, a cascade's line — the rod paths of part shapes) is the next
   round.
8. **Edited in the item editor's 3D, as a part mode** (8a), as a chandelier's arm is.
9. **Today's forms become templates** (9a) that lay stems.
10. **Scope:** arrangements on a table, the floor, in a vessel, and hung balls (10a). Walls, arches,
    ceilings and shaped runners keep the automatic cover (`coverSpots`) this round; their heads still
    take the plant models from step 2.
11. **The library is by plant, never by supplier — Ravid's answer.** Length is a field on the line (whole
    ס״מ); it is printed on the packing list and procurement's label and picks no product. בוקי's JSON is a
    check fixture and the source of the plant list, never read at runtime.
12. **An automatic row keeps its LAYOUT; its heads become its plants' models** (from step 2). Ravid asked
    for the flowers' exact shapes; an old row converted by nobody would otherwise keep the old ball.
    `check:item-parity`'s baseline is rewritten for flower rows only, in that step.
13. **The plan is the 3D seen from above** for a structured row — one source, never a second drawing.
14. **Instanced per (plant, variety, colour, 5 cm length, 10° bend); far detail = the head alone.**
15. **A structure is per ROW, not per shade** (as forms and sizes); a line's colour still follows the
    shade unless pinned. A variety whose colour IS the variety (סירקוס's two tone) pins it when picked.
16. **The row's dimensions follow its stems' bounds**, whole cm, on save — so the plan's footprint and the
    3D agree with what was built. Typing a size in a structured row is not offered.
17. **At most 600 stems per arrangement**; past it the tools refuse with the number.
18. **A vessel's mouth is the base of a structured arrangement in it**, read off the vessel's build; in
    glass the stems show to the floor under a water line at 0.6 of the height.
19. **Bulk (moss, hay, cones) is laid over the base, not inserted**, and counted by its pack, as today.
20. **Part mode draws the stems from above and from the front, the room one tab away** (step 4) — as a chandelier's arm is (8a): exact, pickable with 600 stems, and needing no ray onto the base. A laying press marks where the HEAD lands.
