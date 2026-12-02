# The item editor: every part, its finish and its size — tiers, stones, and the build spec (2026-11-29)

**Ravid's ask (2026-11-29):** "currently in my app I cannot create every item from the suppliers'
catalogs as I want it to be — my app limits the creation, it's not as customisable as I want it to
be. See the chairs, some chandeliers — colour stripes, pattern and more. For doing it the appearance
modal has to change; we need Claude Design to help us design it correctly." Then: "in chandeliers
each layer has its own behaviour (size, colour / pattern, amount of stones) — add an option for
custom stones, or a different stone shape", "a feature to export the architecture of an item — for
building / creating it", and "understand my direction and suggest what more to improve and how to
take it to the next level."

**His answers to the first two rounds of questions:**

| Question | Answer |
|---|---|
| Scope this round | Surfaces first (finish, pattern, colour, material, per shade). "It is not only surfaces — also shapes and more — but (a) for now." The editor must leave room for new kinds of parts later. |
| Patterns | A small parametric set + "upload a photo of the fabric" for every print. |
| Finer parts | Yes — and a part has **its own size**: "in an אהיל the hat's height needs to be separate from the whole element's". |
| Per shade | Yes — a shade may change everything about a part's surface. |
| "Colour stripes" on chandeliers | IDK → support stripes AND several colours. |
| The editor | Direction **B** — one workspace around a tree of parts. "Simple and clear, and able to create anything." |
| Patterns on the plan / printouts | No — the main colour there; patterns in 3D. |
| Claude Design | Yes — boards made in Claude (a Design artifact on his **Eve** design system). |
| Who uses it | One editor for the studio and the suppliers (as the drawer already is). |
| Export | Both: a printable build sheet first, then 3D files. |
| Own stones | A list of shapes with sizes + "draw the outline and give it a thickness". No stone uploaded as a 3D file. |
| Ideas in this round | 1 the supplier's photo in the editor (compare, trace, pick a colour) · 2 saved finishes and parts · 3 "start from" an existing item · 4 evening light in the editor. Later: sizes of one model as one card, new construction parts, photo → first draft. |

**Branch:** `feat/2026-11-25-supplier-gaps` (worktree `.claude/worktrees/supplier-gaps` — another
session works in the main checkout). The judge is the same as the supplier rounds: each supplier
photo beside what the app builds.

---

## 1. Checked first: what the code does today

| Area | Today | Where |
|---|---|---|
| A picture's parts | `PICTURE_PIECES` — a fixed list of 8 keys: chair frame · seat · cushion; lamp base · shade; chandelier frame · arms · shade · crystal; candlestick frame · arms · candles. Each carries colour, material, `open`. `seat` is seat AND back; legs are in `frame`; a lamp shade has no inside. | lib/catalog/pieces.ts |
| Per shade | `shadePieces[variantId][piece]` (colour, material) and `shadeMaterials` — nothing else changes per shade. | pieces.ts, material.ts |
| Patterns | One place: a chair's seat + back (`ChairDesign.pattern` stripes · cane · chevron · bouclé + one `patternColour`). Rendered by `weaveTexture` on a 256 px canvas with fixed repeat sizes (`WEAVE_MM`; stripes are two 45 mm bands), two colours, no direction, no width. | lib/catalog/chair.ts, lib/scene/items.ts `chairLookOf`, components/scene/scene-materials.ts |
| Uploaded pictures as a surface | `textureImage` (tile / stretch) — plumbed only for outline-drawn kinds, never for a picture's part. | lib/catalog/textures.ts, lib/scene/materials.ts |
| Glass relief | `GlassSpec` on the ROW, pressed into every lathe ≥ 0.3 of the widest (a lamp's foot gets pressed too). | lib/catalog/glass.ts, items.ts `withGlass` |
| Part identity in 3D | **None.** A `Part` carries no piece key; recipes find their own parts afterwards by material identity (`=== CRYSTAL`, `WAX_M`, the sleeve colour) or radius. Identity is then lost four times: `bodyGeometry` merges parts by material, `SceneCollector.instance` merges requests by key, `mergeBodies` merges across items, meshes carry no `userData`. The only raycast returns a point. | lib/scene/types.ts, scene-geometry.ts, collect.ts, scene-nodes.tsx, scene-camera.tsx |
| A part's own size | Lamp: the shade's height is derived — from the style (`lampShadeOf`, Empire = 0.45 h) or, with a profile, from where `lampParts` splits it at the neck. Never typed. Chandelier: every tier follows one formula (`chandelierTiers`); one `strands` count for every tier; beads are fractions of R and h (0.028 R), not millimetres. Chair: `seatMm` only; 17 style branches hard-code their proportions. Candlestick: `stepHeightsMm[]` — the codebase's one editable per-element list, read only by two styles. | lamp.ts, body-profiles.ts, chandelier.ts, overhead.ts, chair.ts, candles.ts |
| Stone shapes | Round bead (a 6-segment sphere — reads as an octagon), pear (picked by SIZE, not chosen), prism rod (≤ 14 mm), linear strand, chain links. No star, square, K9, drawn outline. Beads are NOT instanced (an empire piece is 400+ loose parts). | overhead.ts |
| UVs | Box, torus, ribbon, drape, plane, panel: real metres (patterns lay right). Cylinder: around = mean circumference, up = height not slant. Extrude: side walls jump on curves. **Sphere: 0–1 (wrong at any size).** Lathe: v by point index, not arc length; the circumference is not a whole number of repeats (a seam). | scene-geometry.ts |
| The editor | 3,873 lines; `<dialog>` 86 vh × 94 vw. Shape rail (`w-56`) · plan / חזית / צד canvas · `EndPanel` 296 px with "צורות בפריט" + FoldRow groups (nothing selected: ציור, תוכן, צדדים לישיבה, קונטור, מראה, חלקים, כיסא, מנורה, זכוכית; one shape: ~13 shape groups). The 3D is a floating pane (380 px default) toggled from the header. One `useHistory` over `{look, shapes}`; `lookOf`/`shapesOf`. `PictureFields` is one ~500-line block over six categories. | app/(app)/catalog/appearance-modal.tsx + satellites |
| Shades in the editor | No switcher. Shade chips only inside the closed מראה group; pieces have a local "per shade" toggle. **The 3D always builds `defaultVariantId` (the first shade), not the one being looked at.** | appearance-modal.tsx, pieces-fields.tsx, item-scene.ts |
| Photos | `Product.imageUrl` (edited in the drawer), `Variant.imageUrl` (no editor anywhere). The editor shows no photo. | types.ts, product-drawer.tsx |
| PDF | `buildQuotePdf(pages)` — html-to-image + pdf-lib, A4 `<section>`s packed by `paginate`; billing already reuses it outside /outputs. The WebGL canvases have no `preserveDrawingBuffer` — a 3D snapshot needs its own read-back. | app/(app)/outputs/quote-pdf.ts, lib/outputs/paginate.ts |
| 3D export | None. three ^0.186's GLTF / OBJ / STL exporters are in node_modules. `check:scene-boundary`: three only inside components/scene. | lib/scene/boundary.ts |

---

## 2. The definition

### 2.1 An item is a tree of parts

What makes it **simple** and still able to **make anything** is one idea, done the same way everywhere:
*pick a part, change it.*

- The **root** is the item: its category, its style (the ציור tiles), its overall size.
- Under it, the **parts its picture builds** — named by the category's *part registry* (2.2). The
  recipe stays the starting point: a part nobody touched is exactly what the recipe always built,
  to the digit.
- **Lists** are parts with children you add, remove and reorder — a chandelier's tiers (2.5).
- The **shapes the designer drew** (today's `ShapePart` list — the element model) are parts too,
  under "צורות".
- Every part offers what it can take: a **size** (2.4), one or more **finish slots** (2.3), a
  **count** where it repeats. Nothing else is shown for it.

The recipes are NOT exploded into free geometry (DECIDE 1): exploding loses the recipe (change a
chandelier's arm count and nothing re-lays), and the codebase's rule is that a row that sets nothing
draws what it always drew. The tree is a VIEW of the recipe with every number and surface opened up.

### 2.2 The part registry — which categories, which parts (DECIDE 2)

This round converts the three suppliers' categories. Every other category gets the tree with the
root (its existing groups) and its drawn shapes only, and is converted later.

| Picture | Parts (key · label) |
|---|---|
| chair | `frame` מסגרת · `legs` רגליים · `seat` מושב · `back` גב · `backPanel` מילוי הגב (when the design fills it) · `cushion` כרית · `skirt` חצאית |
| lamp | `base` בסיס · `shade` אהיל — slots `outside` חוץ / `inside` פנים · `trim` קנט · `fringe` פרנזים · `bulb` נורה · `finial` קישוט עליון · `arm` זרוע (wall / arc / side) |
| chandelier (every style, pendants and drums included) | `frame` מסגרת (column, crown, chain, rings) · `arms` זרועות · `candles` נרות · `armShades` אהילונים · `tiers` קומות → each `tier:<id>` → its `stones` אבנים · `drum` תוף (drums) · `globes` גלובוסים (pendants) |
| candlestick | `frame` גוף ורגל · `arms` זרועות · `candles` נרות · `guards` מגן רוח · `drops` טיפות · `shades` אהילונים |
| vase / vessel (incl. glass) | `body` גוף — slots `outside` / `inside` · `rim` שפה · `handles` ידיות |

A part key is a stable path: `seat`, `shade.inside`, `tier:a3f2`, `tier:a3f2.stones`. List items
get short stable ids when the list is created, so reordering never moves a finish to the wrong tier.

**The chandelier's registry depends on its style** (DECIDE 27): only the tiered styles
(`TIERED_STYLES` — the ones `chandelierTiers` lays in tiers) have `tiers` → `tier:<id>` →
`.stones`. Every chandelier has a `crystal` קריסטל part — ALL its stones — which is where a
non-tiered style (spiral, sputnik, linear, floral) edits its one strand, and which every tier's
stones inherit from. `shade` (the legacy piece) becomes the parent of `globes`, `armShades` and
`drum`; pendants have globes and no stones.

**Each part declares the part it inherits from** (DECIDE 24 — §2.3): `legs`, `back`, `skirt` →
`frame`/`seat` as the recipe draws them today; `arms` → `frame`; `tier:<id>` → `tiers`;
`tier:<id>.stones` → `tier:<id>` for size and → `crystal` for finish; `globes`/`armShades`/`drum` →
`shade`; every part → the root (`item` — the whole item).

### 2.3 The finish (גימור) — one thing, on every part

```
Finish {
  colour?:   #rrggbb
  material?: Material            // metal, glass-*, crystal, acrylic, wood, stone, marble, ceramic,
                                 // velvet, rattan … + NEW linen פשתן · leather עור · paper נייר (DECIDE 5)
  shine?:    "matte" | "satin" | "gloss"        // מט · סאטן · מבריק — absent = the material's (DECIDE 6)
  pattern?:  Pattern
  relief?:   GlassSpec           // glass / crystal bodies only — the row-level GlassSpec moves here
}
Pattern =
  | { kind: "stripes"; colours: string[2..6]; widthsMm: number[]; direction: "along" | "around" | number /*deg*/ }
  | { kind: "checks";  colours: [a, b]; sizeMm }
  | { kind: "chevron"; colours: [a, b]; sizeMm; direction }
  | { kind: "dots";    colours: [ground, dot]; dotMm; gapMm }
  | { kind: "cane" | "boucle"; colour? }                     // today's weaves, now on any part
  | { kind: "image";   url; tileMm; rotationDeg }            // the fabric photo — damask, zebra, toile…
```

- **Stripes take any number of colours** (2–6), each with its own width — "colour stripes" and
  "several colours" are one control. `along` / `around` are meant for turned parts (a drum shade's
  vertical gores vs horizontal bands); a number is an angle on a flat part (DECIDE 4).
- **A pattern is laid at real size** — a 3 cm stripe is 3 cm on a stool and on a 3 m drum.
- **`open?: boolean`** also lives on a finish — "מסגרת פתוחה", today's `PieceLook.open` (a wire or
  bamboo cage), read on shade-like parts only.
- **Storage** (DECIDE 3): `MapAppearance.finishes?: Record<PartKey, Finish>` and
  `MapAppearance.shadeFinishes?: Record<variantId, Record<PartKey, Finish>>`. The root's key is
  `item`.
- **Resolution walks up the tree, the shade before the row at every level** (DECIDE 24): for one
  field of one part — this part's finish in the shown shade, then this part's on the row, then its
  parent's in the shade, then its parent's on the row … up to `item`, then the recipe's default.
  Colour, material, shine, relief and `open` resolve field by field (a shade may pin the cushion's
  colour while the row says velvet); a pattern resolves as a WHOLE (a striped shade's stripes are
  its own). This is exactly today's precedence: a shape's own material beats the shade's
  `shadeMaterials` because the part level comes before the root level; the shade's piece beats the
  row's piece because the shade comes first within a level. Set the frame gold and the arms follow
  unless they have their own — today's "arms like the frame", now for every part.
- **Unconverted categories** (a sofa, flowers, a chuppah) read the ROOT's colour and material, as
  they read `style`/`material` today; a pattern on their root waits until the category is converted.
- **The old fields are read as the new ones** and written as the new ones on the next save (the
  `stairs` → `edgeItems` way; no DB migration — it is jsonb):
  `pieces`/`shadePieces` → the same keys (`seat` → `seat`, which `back` inherits; chandelier
  `crystal` → `crystal`; chandelier `shade` → `shade`); `ChairDesign.pattern`/`patternColour` → the
  `seat`'s pattern (cane, bouclé, stripes; `back` inherits it); the row's `glass` → `item.relief`,
  which reaches the glass parts by today's `withGlass` rule; `LampSpec.fringe.colour` / trim colour →
  those parts' colours; `shadeMaterials[v]` → `shadeFinishes[v].item.material`. The supplier seed
  data is rewritten to the new fields and re-seeded.
- **Copying a row remaps every shade-keyed map** (`shadeFinishes`, and the legacy `shadePieces`,
  `shadeMaterials`) to the copy's new variant ids — `addToCatalog` and "start from" both. Today
  `addToCatalog` mints new variant ids and leaves `shadePieces` pointing at the old ones (a bug this
  round fixes).
- **A drawn shape keeps its fields** (DECIDE 26): `material`/`baseMaterial`, `style` (the plan's pinned
  fill and line) and `texture`/`textureImage` stay where they are and keep drawing the plan. Its
  finish lives ON the shape — `ShapePart.finish?: Finish` and `ShapePart.shadeFinishes?: Record<variantId,
  Finish>`, the base's as `MapAppearance.baseFinish`/`baseShadeFinishes` — so it travels with the shape
  through `lookOf`/`shapesOf` (shapes have no stable key; sending one to the back makes it the base).
  In 3D the finish's fields win, else the old ones (`material`, `style.fill` as the colour, `texture`);
  the plan reads only the old ones.
- **Plan, printed sheets and the catalog card's drawing are unchanged** (DECIDE 22): they draw the
  shade's tone (a finish's colour where they already read piece colours). Patterns are 3D only —
  and swatches on the build sheet.

### 2.4 A part's own size

- `MapAppearance.sizes?: Record<PartKey, PartSize>`, `PartSize = { widthMm?, depthMm?, heightMm?,
  topMm? /*Ø*/, bottomMm? /*Ø*/, zMm? }`. Absent = derived, as today (DECIDE 8).
- **The item's overall size is the master** (DECIDE 25): `dimensions` is what the plan, clearance,
  the quote and the stretch handles read, and every part is laid inside it. A lamp's shade height
  takes from the base (the base is the rest); a tier's ⌀ sits inside the item's ⌀. A typed part size
  that no longer fits GROWS the overall size in the same undo step, and the field says so ("הפריט גדל
  ל־60 ס״מ") — never a silent clamp. Stretching the whole item on the plan keeps typed part sizes and
  re-lays the derived ones.
- **Every converted recipe gets a pure LAYOUT function** in lib/catalog (`lampLayout`,
  `chairLayout`, `chandelierTiers` already is one, `candleLayout`, `vesselLayout`) that returns each
  part's RESOLVED size and count. The 3D recipe builds from it, the editor shows its numbers as the
  fields' placeholders ("גובה האהיל — 34 ס״מ, מחושב"), and the build sheet prints it. One layout for
  the room, the editor and the sheet — the chandelier's and the billiard's pattern.
- **This round's sizes** (the ones a supplier row needs): lamp — shade height, top Ø, bottom Ø,
  the base's height (the rest), the arm's reach; chandelier — each tier's Ø, height, drop (2.5);
  chair — seat height (exists), back height, seat depth; candlestick — arm heights (exists, now for
  every style), candle sizes (exist); vessel — the foot's and the bowl's heights where the profile
  splits.
- **A lamp with a traced profile** (DECIDE 9): a typed shade height wins — the profile is split at
  the typed height instead of the neck, and each half is stretched to its own height, keeping its
  shape. The editor's two "צורת האהיל" labels become "צללית המנורה" (the whole profile) and "צורת
  האהיל" (the shade's sides).
- Sizes are not per shade this round (a version that changes size is "sizes as one card", next
  round).

### 2.5 Lists: a chandelier's tiers

- `ChandelierSpec.tierList?: TierSpec[]`, `TierSpec = { id, diameterMm?, heightMm?, dropMm?,
  lights?, strands?, strand?: Strand }`. Its finish is `finishes["tier:<id>"]`, its stones'
  `finishes["tier:<id>.stones"]`.
- **Absent = today's formula.** The list stores **ids and only what was typed** (DECIDE 10): an
  untyped field of a tier keeps following the formula and the silhouette, so resizing the
  chandelier or changing its silhouette still moves it. The list is created by the first EDIT (a
  typed field, a finish, adding / removing / reordering a tier) — never by selecting one; until then
  the tree shows the derived tiers under provisional ids, and the first edit mints real ids for every
  tier in the same undo step. From then on `tiers` = the list's length. Removing every override does
  not delete the list (the ids keep the finishes attached).
- A typed diameter wins over the silhouette for that tier; the others still follow it.
- `crystalBeads` reads `tier.strands ?? spec.strands` and the tier's strand.
- The same list pattern is meant for a lamp's stacked shades, a candlestick's arm levels and a cake
  stand's tiers — not converted this round.

### 2.6 Stones and strands

- `Stone = { shape, sizeMm, customId? }`. Shapes (DECIDE 11): `octagon` מתומן · `pear` אגס ·
  `drop` טיפה · `prism` מנסרה · `ball` כדור · `bead` חרוז · `square` ריבוע · `star` כוכב ·
  `k9` גביש לא סדיר (a seeded irregular polyhedron) · `custom` (drawn).
- **A custom stone** is a closed front outline (mm) + a thickness + a bevel, drawn on a small canvas
  (the חזית canvas's outline editor) and stored on the row: `MapAppearance.stones?: CustomStone[]`
  `{ id, name, outline, thicknessMm }`; it can be saved to the library (2.9).
- **A strand is a sequence**: `Strand = { run: { stone, count }[]; end?: Stone; gapMm?;
  colours?: ColourSequence }` — "6 octagons 14 mm, then a 38 mm pear". With a strand set, stones are
  REAL size; without one, today's fractions (to the digit).
- **How long a strand is** (DECIDE 28): a FREE drop (hanging from a tier) is as long as its
  sequence, cut at the last whole stone where it would reach `STRAND_CLEAR` above the tier below
  (today's 0.08 h), never cut on the lowest tier. A strand whose two ENDS the frame fixes — a garland
  from light to light, the empire's ring to ring, tier to tier — repeats its run to fill the span and
  stops at the last whole stone, the end stone (if any) at the middle of a sagging garland. The frame
  never moves for a strand.
- `ColourSequence` (DECIDE 12): `one` · `alternate` [a, b] · `bands` (a colour per position in the
  run) · `mix` (seeded from a palette of 2–6). Multi-colour crystal is this.
- Engine: new bead geometries; beads become INSTANCED per shape × size × colour (performance — and
  every stone of one tier is one pickable part); an extruded part gains a tilt so a drawn stone can
  hang edge-on.

### 2.7 Shades

- The editor has a **shade switcher at the top**: "כל הגוונים" + every live shade (swatch + name).
  On "כל הגוונים" an edit writes the row; on a shade it writes `shadeFinishes`. A field that differs
  in the shown shade wears a dot, and "כמו בכל הגוונים" resets it. A tree row whose part differs in
  the shown shade wears the dot too.
- **Everything follows the shown shade**: the 3D builds THAT shade (today it always builds the first),
  the plan tone, the ציור tiles, the pinned photo.
- **A shade's own photo** gets an editor (the drawer's גוונים list, beside the swatch), so the photo
  pinned in the editor is the shade's — the San Tropez striped shade beside its stripes.

### 2.8 The supplier's photo in the editor (idea 1)

- **Pinned beside the model**: the shown shade's photo, else the product's. Three modes in the view
  strip (DECIDE 15): **צד לצד** (photo pane beside the view) · **השוואה** (the photo over the 3D with a
  slider / opacity) · off.
- **Trace in חזית**: the photo as the underlay of the חזית / צד canvas, scaled to the item's height
  by default (two grips to fit it to the drawing), so a profile is traced over the real piece — what
  the supplier audit did by hand.
- **Pick a colour from the photo**: every colour field has "דגימה מהתמונה"; a click on the pinned
  photo samples the pixel (canvas read through `/api/files` — `sameOriginUrl`, already used for the
  PDF). Not the browser EyeDropper API (Chromium only).

### 2.9 Saved finishes, stones and shapes (idea 2)

- A new table `library_items` (DECIDE 18): `id, organization_id, kind 'finish' | 'stone' | 'shape',
  name, data jsonb, created_at, updated_at` — per organisation (studio or supplier). Not
  `studio_settings` (the whole-row autosave there writes back stale copies — the `doc_style` lesson).
- Saved from a finish panel ("שמירת הגימור"), a stone ("שמירת האבן"), a drawn shape with its own
  body/finish ("שמירת החלק" — a turned baluster stem); offered at the top of every finish picker,
  stone picker and the "+ חלק" list.
- A saved finish is COPIED into the row when used (no live link — a library edit never changes a
  saved product; the marketplace rule).
- Needs: actions in lib/catalog/library-actions.ts, a case in `lib/db/isolation/cases/`, an entry in
  `lib/account/tables.ts` (export: yes; erase: with the org), a generated migration.

### 2.10 Start from an existing item (idea 3)

- The drawer's new-item category picker gets a second tab, **"התחלה מפריט קיים"**: search the
  organisation's own catalog and — for a studio — the marketplace. Picking one opens a NEW draft
  with that row's category, appearance, dimensions and shades (names + swatches); never its price,
  cost, supplier, stock, photo or provenance (DECIDE 17). A supplier starts from its own rows only.

### 2.11 Evening light (idea 4)

- A day / evening toggle in the 3D view (the scene's moods): the bulbs glow, crystal sparkles. The
  light count never changes between moods (the shader-compile rule).

---

## 3. The editor — direction B, one workspace

```
┌ [icon] נברשת אימפריה 3 קומות · ⌀100 × 140      [ כל הגוונים | ● זהב | ● כסף ]      ⋯   ✕ ┐
├ חלקים ─────────────┬──────── 3D · תוכנית · חזית · צד  ·  [תמונה ▾] [ערב] ─┬ קומה 2 ──────────┤
│ ▾ נברשת            │                                                     │ ▸ גודל            │
│   מסגרת      ●     │                                                     │   קוטר · גובה ·   │
│   זרועות           │            (click a part on the model)              │   ירידה           │
│ ▾ קומות        +   │                                                     │ ▸ אורות ומחרוזות  │
│    קומה 1          │                                                     │ ▸ מחרוזת           │
│    קומה 2   ◀      │                                                     │   מתומן ×6 + אגס   │
│    קומה 3          │                                                     │ ▸ גימור            │
│ ▸ צורות            │                                                     │   צבע · חומר ·     │
│ + חלק              │                                                     │   ברק · דוגמה      │
├────────────────────┴─────────────── [ quick bar of the selection ] ───────┴──────────────────┤
│ ⌀100 × 140 ס״מ                                                         ביטול   [ שמירה ]      │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **The parts tree** (start side — right in Hebrew): the `PanelList` rows the studio's end panel
  already uses. Each row: the part's name, a swatch of its finish, a dot when it differs in the
  shown shade; a list row has "+". "+ חלק" opens the add-a-part picker (today's shape rail: the
  shape tiles, ציור חופשי, גל, עלה, ספירלה, and the saved shapes).
- **The view** (middle): 3D · תוכנית · חזית · צד tabs. **3D is the default for picture categories**
  (chairs, lamps, chandeliers, candlesticks, vessels); **תוכנית for shape-led ones** (tables, bars,
  stages, rugs, backdrops) (DECIDE 13). A click on the model selects the part in the tree and
  outlines it (DECIDE 14). The plan and חזית canvases stay the shape editor for drawn shapes, with
  today's quick bars.
- **The part's panel** (end side): FoldRow groups for the selected part only — גודל · גימור · the
  kind's own (stones for a tier, relief for glass, fringe length for a fringe…) · כמות. The ROOT's
  panel is today's item groups (ציור, the category spec, צדדים לישיבה, קונטור). A drawn shape's panel
  is today's `ShapePanel` + גימור.
- **Simple first**: a new item opens on the root with the style tiles and the overall size; the
  hint "לחצו על חלק בדגם כדי לשנות אותו"; every part's fields start empty with the recipe's value as
  the placeholder.
- **The ⋯**: ייצוא מפרט בנייה · ייצוא תלת־ממד (GLB / OBJ / STL) · שמירה לספרייה.
- Keys and history are today's (one `useHistory`, Escape field-first, Ctrl+Z by physical key).

**What is reused** (the editor reader's map): `FoldRow`, `PanelList`/`PanelListRow`, `ToolTile`/`ToolGrid`,
`ShapeRail`, the Quick* bars, every `*Fields` component (they take `{appearance, onChange}`),
`ShapePanel`, `RevolveFields`, `ScenePane`/`SceneSubject`, `ElevationCanvas`, `lookOf`/`shapesOf`/
`useHistory`. **What is rewritten**: the modal's shell, the inline PlanCanvas wiring (moved into a
`PlanView` component), the selection model (a part key OR shapes), the monolithic `PictureFields`
(split per category), and the window keydown effect.

The boards come first (§7): the plan follows them literally.

---

## 4. Export — מפרט בנייה

### 4.1 The build sheet (PDF) — first

From the editor's ⋯ and the catalog card's menu. A4 pages built in the browser through the quote's
pipeline (`buildQuotePdf`, `paginate`), like billing does:

1. **Cover** — name, category, the photo (if any), a 3D snapshot of the shown shade, overall
   W × D × H, the shades with their swatches, the maker's name, the date, "הופק ב-Eve.".
2. **Views** — front, side and top: orthographic snapshots of what the room builds (DECIDE 19 — the
   ortho underlay's camera, read back to an image), with SVG dimension lines over them from the
   layouts: overall sizes and each part's main size.
3. **Parts list** — # · part · size (W × D × H or ⌀ × H) · material · finish (swatch + words:
   "פסים שמנת / זהב, 3 + 1 ס״מ, לאורך") · quantity. A tier is a row, its stones a sub-row.
4. **Stones** (crystal pieces) — per tier: strands × sequence → counts per shape · size · colour;
   then the totals to order.
5. **Shades** — a table of part × shade where a shade differs.
6. **Hardware** — bulbs (count, kind), candles (count, size), chain / cord lengths — from the
   recipe's counts.

**Never a price or a cost** — the sheet leaves the studio. `check:costs` scans its module. The
quantities are for ONE item.

### 4.2 3D files — second

GLB (default — renders, AR, other tools), OBJ + MTL (zipped with fflate, already in the app),
STL (geometry only, millimetres, for print). `components/scene/scene-export.ts`, the exporters
imported lazily (three stays inside components/scene); the one-item scene without sky, halos or
labels; instances expanded for OBJ / STL. A Hebrew file name gets the quote's ASCII fallback on
Windows (DECIDE 20).

---

## 5. Data model

| Field | On | Absent = | Read by |
|---|---|---|---|
| `finishes: Record<PartKey, Finish>` | MapAppearance | the recipe's default for every part | recipes via `finishOf(appearance, key, variantId)`, the editor, the sheet |
| `shadeFinishes: Record<variantId, Record<PartKey, Finish>>` | MapAppearance | the row's | same |
| `ShapePart.finish`, `ShapePart.shadeFinishes`; `baseFinish`, `baseShadeFinishes` | a drawn shape / the base shape | the shape's old fields (`material`, `style.fill`, `texture`) | the element model's 3D; never the plan |
| `sizes: Record<PartKey, PartSize>` | MapAppearance | derived by the layout | layouts → recipes, editor placeholders, sheet |
| `stones: CustomStone[]` | MapAppearance | none | stone geometry, the stone picker |
| `ChandelierSpec.tierList: TierSpec[]` | MapAppearance.chandelier | today's formula over `tiers` | `chandelierTiers`, `crystalBeads`, plan + room |
| `TierSpec.strand: Strand` | tier | today's fraction beads | `crystalBeads`, sheet |
| `Variant.imageUrl` | Variant | the product's photo | editor (new editor field in the drawer) |
| `library_items` | new table | — | library pickers |
| `Part.piece: PartKey` | lib/scene Part | — (untagged = the root) | geometry signature, picking, highlight, export names |
| `MaterialRef.pattern` (replaces `weave`) | lib/scene | plain | the texture generator |
| `MaterialRef.shine` | lib/scene | the material's | `baseMaterial` roughness / clearcoat |

LEGACY, read and rewritten on save: `pieces`, `shadePieces`, `ChairDesign.pattern`/`patternColour`,
row-level `glass`, fringe / trim colours, `shadeMaterials`.

---

## 6. Engine work (lib/scene, components/scene)

1. **Tag every part** with its `piece` in the recipe helpers (`seat()`, `back()`, `legs()`,
   `shadeAt`, `crystalPart`…), and stop finding parts by material identity (`=== CRYSTAL`,
   `WAX_M`, the sleeve colour) — read the tag. `withGlass` reads the `body` tag instead of "every lathe
   ≥ 0.3 R" (which pressed a lamp's foot).
2. **Keep identity in the editor's pane**: the tag joins `geometrySignature`; `bodyGeometry` splits by
   material + piece in the one-item scene (a few more draw calls on one item), and the room keeps
   merging as today. Meshes carry `userData.piece`; a click raycasts → piece → the tree; the selected
   part is outlined.
3. **Patterns**: `weaveTexture` → `patternTexture(pattern)` — period from the widths, any number of
   colours, `texture.rotation` for the angle, the image kind through `imageTexture` at `tileMm`.
   `shine` → roughness / clearcoat in `baseMaterial`. Cache keys follow the JSON of the ref.
4. **UVs**: spheres in metres; lathes by arc length (v) with the circumference snapped to a whole
   number of repeats (u); cylinders by slant; extrude sides along the perimeter.
5. **Inside / outside**: a lamp shade's and a vessel's inside is an inner shell with its own finish
   (today one two-sided surface).
6. **Stones**: the new shapes, real-size strands, instancing, an extrude's tilt.
7. **Layouts**: `lampLayout`, `chairLayout`, `candleLayout`, `vesselLayout` beside `chandelierTiers`;
   each recipe builds from its layout.

**Parity is the guard** (DECIDE 23): before stage 2, hash every supplier row's built scene (583 rows,
`supplier-check.ts` already builds them all) and the base library's. The hash is of the GEOMETRY and
the SURFACES: the scene's JSON with the new `piece` tags stripped and instanced bodies expanded to one
transform per copy (so tagging and instancing beads do not count as change), sorted so merge order
does not matter. Every stage must leave every row that sets none of the new fields identical — and
the rows whose old fields are read as new ones, too.

**The allowed breaks are named, and only these** — each a correction, listed in the stage's commit
with the rows it changes:
- A lamp's FOOT is no longer pressed with its shade's glass relief (today `withGlass` presses every
  lathe ≥ 0.3 of the widest, and a lamp's foot qualifies). Rows: Sami lamps with relief.
- The 3D builds the SHOWN shade in the editor (today always the first). The room is unaffected; the
  hash is taken on the first shade, as today.
Anything else that moves is a bug, not a break.

---

## 7. The boards (Claude Design, before any UI code)

A Design artifact "עורך הפריט" on the Eve design system:

| Board | Shows |
|---|---|
| B1 | The workspace on a chair (San Tropez): the tree, 3D, the seat selected, a three-colour stripe in the finish panel, the shade switcher on "פסים". |
| B2 | A lamp: the shade selected with its own height, top and bottom ⌀; inside / outside finish; the base below. |
| B3 | A chandelier: the tiers list, tier 2 selected — size, lights, strands, the strand sequence, a colour sequence. |
| B4 | The stone picker and drawing a custom stone. |
| B5 | The finish panel in full: material, shine, pattern kinds; the stripes editor (colours, widths, direction); the fabric photo with its tile size. |
| B6 | The photo: side by side, compare slider, tracing in חזית, sampling a colour. |
| B7 | "התחלה מפריט קיים" in the drawer's picker. |
| B8 | The build sheet: cover, views, parts list, stones. |
| B9 | The editor at 1280 px; a shape-led item (a bar) opening on תוכנית. |

Where the design is genuinely open, a board shows two variants side by side: the tree's density
(compact rows vs rows with a finish line), and the finish panel (FoldRow groups vs one finish card).
Ravid comments on the boards; the plan follows the board he picks.

**Drawn 2026-11-29:** the canvas "עורך הפריט", https://claude.ai/artifact/WT95T8ZEWVdqea11qqBc5c (all
nine boards, on Eve). **Ravid's picks:** the finish panel is **ב** — a sample swatch on top, every
finish question open under it — "but it is different from the others", so (DECIDE 30) it is NOT a
free-standing card: it is the "גימור" `FoldRow` like every other group (its folded summary is the
swatch + words, "פשתן · מט · דמשק"), and opened it shows ב's layout. The tree rows are my call
(DECIDE 31): two lines (name + its finish or numbers) under a LIST — a chandelier's tiers, where the
numbers are what tells them apart — and one compact line everywhere else.

---

## 8. Build order

Each stage is one commit, its own checks green, the rows that motivated it shot headless beside their
photos (the supplier audit's harness).

| Stage | What | Proves it |
|---|---|---|
| 0 | Bring the branch up to master (merge; inline self-checks converted with `scripts/split-self-checks.ts`); `npm run checks` green. Record the parity hashes. | checks, typecheck, the hashes |
| 1 | The boards (§7) → Ravid's pick. | his answer |
| 2 | Engine: part tags, identity in the editor's pane, picking (§6.1–2). No visible change but a click selects. | parity; `check:parts` |
| 3 | The editor shell (§3): tree, view tabs, part panels hosting today's groups, shade switcher, the 3D following the shown shade. | headless on a chair, lamp, chandelier, bar |
| 4 | The finish (§2.3, §6.3–5): patterns, shine, materials, inside / outside, per shade, the legacy reads; San Tropez's striped shades re-seeded. | `check:finish`, parity, San Tropez beside its photo |
| 5 | Part sizes + layouts (§2.4, §6.7): the lamp shade's height first. | `check:part-sizes`, parity |
| 6 | Tiers, stones, strands, colour sequences (§2.5–2.6, §6.6). | `check:tiers`, `check:stones`, three Sami chandeliers beside their photos |
| 7 | The photo in the editor + evening light (§2.8, §2.11); the shade photo field. | headless |
| 8 | The library + start from (§2.9–2.10). | `check:library`, isolation, account tables |
| 9 | The build sheet (§4.1). | `check:build-sheet` (counts, no price / cost words) |
| 10 | 3D files (§4.2). | an exported GLB re-imported and counted |
| 11 | Re-seed the suppliers where the new fields close gaps; the report and CLAUDE.md brought up to date. | `supplier-check.ts`, the report's list |

---

## 9. Not in this round

- New construction parts: lanterns (frame, panes, roof, finial), sculpted bases, bulbs on a bar or a
  ring, festoons, bundles of rods, half-cylinder wall shades — the next round, as new part kinds in
  this tree.
- Sizes of one model as one card / a shade that changes size.
- Photo → first draft (needs an AI service — its own spec).
- Patterns on the plan, the printed sheets or the card's drawing.
- Converting sofas, flowers, chuppahs, arches, tables… into finer parts (they get the tree's root and
  their shapes).
- Prices or costs on the build sheet; a stone uploaded as a 3D file.

---

## 10. DECIDEs (my calls — Ravid can overturn any)

1. Recipes stay the starting point; the tree opens up their numbers and surfaces — they are not
   exploded into free geometry.
2. This round converts chair, lamp, chandelier (all styles), candlestick and vessel; other categories
   get the root + shapes.
3. Finishes keyed by part path, row + shade; old fields read as new and rewritten on save; no DB
   migration for the appearance.
4. Patterns: stripes (2–6 colours, widths, along / around / angle), checks, chevron, dots, cane,
   bouclé, a fabric photo at a real tile size.
5. New materials: linen, leather, paper.
6. Shine in three steps: מט · סאטן · מבריק.
7. Per shade: the whole finish may differ; colour / material / shine / relief resolve field by field,
   a pattern as a whole.
8. Part sizes in one generic map, resolved by per-category layout functions shared by room, editor
   and sheet.
9. A lamp's typed shade height wins over its profile's neck; both halves keep their shape.
10. A tier list stores ids and only the typed fields (the rest keep following the formula and the
    silhouette); it is created by the first edit, never by selecting a tier.
11. Stone shapes: octagon, pear, drop, prism, ball, bead, square, star, K9, custom (outline +
    thickness).
12. Colour sequences: one, alternate, bands, mix.
13. 3D opens first for picture categories, the plan for shape-led ones.
14. A click on the 3D picks the part; the editor's pane keeps parts apart, the room keeps merging.
15. Photo modes: side by side, compare (slider), off; tracing in חזית; colour sampled from the photo.
16. Evening light as a toggle in the editor's 3D.
17. "Start from" copies category, appearance, dimensions and shades — never price, cost, supplier,
    stock, photo, provenance; a supplier starts from its own rows only.
18. A `library_items` table per organisation for finishes, stones and shapes, copied in when used.
19. Build-sheet views are orthographic snapshots of the room's build with SVG dimensions over them.
20. 3D files: GLB, OBJ + MTL (zip), STL in mm.
21. Branch: this round continues on `feat/2026-11-25-supplier-gaps` after it is brought up to master;
    one PR at the end of stage 11 (the supplier rounds already on it ride along).
22. The plan, printed sheets and the card's drawing stay as they are — patterns in 3D only.
23. Parity: every row that sets none of the new fields builds identical (geometry and surfaces,
    tags stripped, instances expanded) after every stage; the allowed breaks are named in §6.
24. Finishes inherit up the tree — at each level the shade before the row — which keeps today's
    precedence (a shape's own material over the shade's, a shade's piece over the row's).
25. The overall size is the master; parts are laid inside it; a typed part that no longer fits grows
    the item and says so.
26. A drawn shape keeps its plan fields; its finish lives on the shape (`ShapePart.finish`,
    `baseFinish`) and wins in 3D only.
27. Only the tiered chandelier styles have a tier list; every chandelier has a `crystal` part for all
    its stones; `shade` is the parent of globes, arm shades and drums.
28. A free strand is its sequence's length (cut above the tier below, except the lowest); a strand
    whose ends the frame fixes repeats its run to fill the span; the frame never moves.
29. Copying a row (marketplace, "start from") remaps every shade-keyed map to the new variant ids.
30. The finish panel is board ב (sample swatch on top, the questions under it) inside the ordinary
    "גימור" FoldRow — consistent with every other group (Ravid's pick, with his consistency note).
31. Tree rows: two lines under a list (tiers), one compact line elsewhere.
