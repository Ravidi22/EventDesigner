# Table setting, round 2 — realistic pieces, a form per piece, the set editor (EVE-147)

Follows EVE-132 (PR #84, `docs/superpowers/specs/2026-12-18-table-setting-design.md`). The
mockups Ravid approved on 2026-12-18 are on the claude.ai canvas "סט כלי שולחן — עורך בקטלוג +
החלה על שולחנות" (boards 1, 2, 3, 5 and 6; board 4, the apply dialog, is held in EVE-148).

His answers: a new PR, stacked on #84 (1b); a piece moved on a table changes that table, and
"עדכון הסט" writes it back (3a); one short form per piece kind, 3D built from it (4a); the
drawing and 3D first, the editors after (5a). He asked for pieces "more realistic than the
current כלי שולחן".

## §0 What exists

| Surface | Today | File |
| --- | --- | --- |
| The plan (sketch) | a circle or a rounded rect per piece, filled with the row's colour; a glass is a ring. A fork, a knife and a spoon are the same rect. | `lib/studio/setting-draw.ts` `settingShapes`; `app/(app)/studio/place-setting-layer.tsx` `Piece` |
| The crew card | the same circle / rect in ink, the venue's dashed | `app/(app)/outputs/place-setting-card.tsx` `Glyph` |
| 3D in the room | `piecePartsOf`: a plate is its row's `revolve` lathe; a glass one fixed goblet profile; cutlery a few boxes; a napkin a box or a cylinder; the ring a torus. Never reads `GlassSpec`, finishes or shine. | `lib/scene/setting-pieces.ts` |
| 3D in the catalog viewer | a DIFFERENT path (`itemScene` → `itemBody`): a glass is built as a vase, cutlery as a flat extrude. A plate with `appearance.glass` shows a scalloped rim there but not on a table. `place-settings` has no 3D. | `lib/scene/item-scene.ts`, `items.ts` `itemBody`, `has-item-scene.ts:36` |
| Editing a piece | no fields of its own (`fields: []` for every setting category); "עריכת המראה" opens the general item editor, whose relief / scalloped rim / gold band are offered only on glass. | `lib/catalog/categories.ts:270–284`, `app/(app)/catalog/appearance-modal.tsx`, `editor/finish-card.tsx` |
| A saved set | read-only list inside the drawer's מחיר fold; "עריכה: על השולחן בסקיצה" | `app/(app)/catalog/setting-pieces.tsx` |
| What we can reuse | `withGlass` (items.ts:746): scalloped / wavy lip, a band at the lip (`rimBand`), metal collars (`bands`), a bead ring (`beadRing`) on any lathe; `METAL_FINISHES` (gold / silver / black / rose gold, material.ts:62, used nowhere yet); the `extrude` part (an outline, a height, a bevel); the presets (`presetSetting`, `presetRow`); the seat frame (`fromSeat`, `pieceRotation`). | |
| Starter rows | 13 rows, none with a design: charger, dinner, side, fork, knife, spoon, dessert spoon, water, wine, napkin, ring, menu, placemat | `lib/catalog/standard/items.ts:455` |

## 1. The definition

A **piece** is a catalog row of a setting category (`plates`, `tableware` (כוסות), `cutlery`,
`napkins`, `napkin-rings`, `menus`, `placemats`). It carries a **piece design**: the few choices
that make a plate THAT plate — its role, its rim, its band, its pattern, its finish — read by ONE
module that draws it on the plan, on the crew card, in the room and in the catalog viewer. A
**set** (`place-settings`) is a combination of pieces at one place: which pieces, where, whose. It
is edited in the catalog like any product, and a table wears a copy (as in round 1).

The design is the description; every picture is derived from it. Nothing is drawn twice by hand.

## 2. Data model

`MapAppearance.piece?: PieceDesign` (JSON in the row; no migration). Sizes stay in
`dimensions` (mm; the form shows cm). Colour stays in `style.fill` and the shades; material in
`appearance.material`. ABSENT = derived from what the row already says (`pieceDesignOf`), so
every existing row keeps its look until it is edited.

| kind (category) | fields | derived when absent from |
| --- | --- | --- |
| `plate` (plates) | `role`: charger · dinner · side · dessert · bowl; `shape`: round · square; `rim`: plain · scalloped · beaded · wide; `band`: none · gold · silver · black; `pattern`: none · marble · lines · floral · image (`patternImage` url, through `lib/files/`); `finish`: gloss · satin · matte | role by diameter (≥300 charger, ≥240 dinner, ≥190 dessert, else side); round; plain; none; none; gloss (matte for stone) |
| `glass` (tableware) | `form`: water · wine · flute · coupe · tumbler · highball; `band`: none · gold · silver; the existing `GlassSpec` relief (ribbed, cut…) | form by name (יין → wine, שמפניה → flute…) else by height (≤120 tumbler) else water |
| `cutlery` (cutlery) | `piece`: fork · knife · spoon · dessert-spoon · dessert-fork · butter-knife; `line`: classic · modern · bistro; `finish`: silver · gold · black · rose-gold; `shine`: gloss · matte | piece from `symbolStyle`; classic; finish from the colour (nearest of METAL_FINISHES); gloss |
| `napkin` (napkins) | `hem`: plain · stitched · fringe; `weave`: linen · cotton · velvet; the fold stays on the piece in the set (`SettingPiece.fold`) | stitched; linen |
| `ring` (napkin-rings) | `form`: band · beaded · knot · leaf | band |
| `menu` (menus) | `border`: none · gold · silver; `stand`: flat · standing | gold; flat |
| `placemat` (placemats) | `form`: round · oval · rect; `weave`: rattan · linen · leather | from the diameter / material |

`cleanPieceDesign` (pure, beside `cleanSetting`) keeps only known kinds and values, runs in
`writeProduct` (`withCleanPieceDesign`, like `withCleanSetting`) — a browser hands it, so it is
validated there.

**The set** is unchanged (`appearance.setting`: pieces, `fromId`, `spareRate`). The set editor
writes the same structure the sketch writes.

## 3. Behaviour per surface

### One module: `lib/catalog/piece-look.ts` (pure)

`pieceDesignOf(product) → PieceDesign` and, from it, the two pictures every surface takes:

- `pieceTopView(design, dims, colour) → PieceGlyph` — the top view as a small list of SVG
  primitives in mm (circles, paths, gradients by NAME: porcelain, gold, glass, metal-<finish>,
  linen), with a baked offset "shadow" shape (no SVG filter — the plan-canvas rule).
- `pieceProfile(design, dims) → {r,z}[]` — the side profile for lathed pieces (plates by role and
  rim; glasses by form: six profiles, closed to the axis), and `cutleryOutline(piece, line) →
  outline` — one silhouette per piece and line, the SAME outline on the plan and as the 3D extrude.

### The sketch (plan)

- Each distinct look (row × shade × design) is drawn ONCE as an SVG `<symbol>` in a `<defs>` of
  the layer, and every place `<use>`s it — 240 places × 8 pieces stay 1,920 `<use>`s, not 1,920
  drawings. Gradients are defined once per layer.
- Drawn only in the עיצוב שולחן plane at near zoom (as round 1). A selected piece keeps its accent
  outline.
- Realism: porcelain gradient + band + well line; a charger's beads; glass as a clear disc with a
  rim highlight and the foot ring; cutlery silhouettes in a metal gradient; napkin with hem and
  fold line; a ring as a gold band over a rolled napkin; a menu card with a border. No filter, no
  texture under the drag (the `.plan-grain` rule).

### The crew card (B&W print)

The same silhouettes as outlines in ink (a fork has tines, a knife a blade, beads as dots), the
venue's dashed, as today — it must survive black-and-white printing, so no gradients.

### 3D — one builder for the room AND the catalog viewer

- `piecePartsOf` is rebuilt on `piece-look`: plates = the profile lathe + `withGlass` for the band
  (a metal torus at the lip), beads (`beadRing` on the flange) and scallops (an explicit
  `rimDepthMm` — the default lip depth is too small on a 25 mm plate); glasses = their form's
  profile in clear / tinted glass or crystal, + a band; cutlery = the outline as an `extrude`
  (~2.5 mm, bevelled) in `metalMaterial(finish)`, matte by `shine`; napkins by fold with a hem
  line; rings by form; menus with a border and an easel when standing; placemats by weave.
- The catalog viewer (`itemBody`) sends every setting category to the same builder, so a piece
  looks the same in the viewer and on the table. A `place-settings` row gets a 3D view: one place
  on a square of cloth.
- Instancing stays one geometry per look (`setting:<variant>:<fold>:<shade>` + a design hash);
  a piece made of several parts in several materials is checked against `InstanceRequest`.

### The piece form (catalog drawer, 4a)

- A setting row's drawer gets a fold **"עיצוב החלק"** (opened first for these categories) with
  the fields of its kind (board 5): picture tiles for shape / rim / pattern / form / line,
  segmented controls for material, finish, band, sizes in cm. Beside it three views: from above
  (the plan glyph), from the side (the profile), in 3D (the viewer).
- "שמירה" changes the row (every set that uses it shows the change); "שמירה כחלק חדש" makes a
  copy (the drawer's existing duplicate).
- The general item editor stays reachable ("עריכת המראה"), but the form is where a piece is made.

### The set editor (catalog drawer, boards 1–2)

- A `place-settings` row's drawer becomes the editor of board 1: name and style; the layout as
  picture tiles (the four presets + "מאפס"); the pieces, numbered, each with its small picture,
  "שלנו / של האולם", its price and "עיצוב החלק" (opens that piece's drawer); a top view of ONE
  place where a piece is dragged (arrows nudge, Delete removes) — the same edit functions the
  sketch uses (`lib/studio/setting-edit.ts`); price per place (sum of ours / package price);
  spare %. Tabs: one place · on a table (a round table of 10, drawn) · 3D.
- "סט חדש" in /catalog (board 2) opens it empty on "קלאסי". The catalog grid shows a set's card
  with its top view, piece count (ours / the venue's) and price per place.

### The sketch's panel (board 3)

- The table's "סט כלי שולחן" group shows the saved sets as picture tiles (the studio's sets
  first, then the presets), "ללא סט", "סט חדש" (opens the catalog editor with this table's
  setting).
- **Changed from its set** is derived (pieces compared with the row named by `fromId`, as round
  1); when it is, a warn note "הוזז על השולחן — שונה מהסט בקטלוג" with **"עדכון הסט"**: writes
  this table's setting into the catalog row, and lays it on every table of THIS event that wore
  the old recipe unchanged (DECIDE 6). Other events keep their copies.

### The client

`/present`, the meeting and the client 3D link show the new pictures; no price, no "של האולם".
`check:costs` stays green (piece-look is catalog-free of suppliers / orders).

### Starter rows

The 13 rows get designs (`piece`), and four looks join them so the library of board 6 exists from
day one: a clear glass charger with a gold rim, a champagne flute, gold cutlery (fork / knife /
spoon) as three rows of their own (amended in the build: a base-library item carries no shades —
its install is one statement), a napkin ring "חרוזים". Keys are forever;
`npm run catalog:standard -- --redraw` reaches existing studios (Ravid's call on production).

## 4. Checks

- `check:piece-look` — `pieceDesignOf` derives the right kind/role/form/finish for each of the 13
  starter rows and for a row with no hints; `cleanPieceDesign` drops unknown values; every glass
  profile is closed to the axis and rises; every cutlery outline is closed, inside its row's
  width × length, and the fork has 4 tines.
- `check:setting-draw` (extended) — one `<symbol>` per distinct look however many places; a
  venue piece and ours draw the same picture (the difference is only on the card and the list).
- `check:scene-setting-pieces` (extended) — a charger with `rim: beaded` has its bead ring; a
  `band: gold` plate has its torus at the lip in metal; cutlery is an `extrude` in its finish's
  colour; the viewer (`itemScene`) and the room build the same parts for the same row.
- `check:costs`, `check:actions`, `db:verify:isolation` — the set editor and "עדכון הסט" go
  through the existing product write (no new action) — if one is added, its isolation case.
- Headless look: the sketch at near zoom, the 3D room, the piece drawer, the set drawer.

## 5. Build order (two PRs, stacked on #84)

**PR A — realistic pieces (5a: the drawing and 3D first)**
1. `PieceDesign` + `pieceDesignOf` + `cleanPieceDesign` + the profiles and outlines (`piece-look.ts`).
2. 3D: `piecePartsOf` on piece-look; the viewer on the same builder; a set's 3D.
3. The plan: symbols + uses, realistic glyphs; the crew card's outlines.
4. Starter rows get designs (+ the four new looks).

**PR B — the editors**
5. The piece form in the drawer ("עיצוב החלק") with its three views.
6. The set editor in the drawer + "סט חדש" + the set card in the grid.
7. The sketch's set tiles + "עדכון הסט".

## 6. DECIDE list

1. **Where the design lives** — `MapAppearance.piece`, JSON, no migration; absent = derived, so
   no row changes look until it is edited. *Why:* every surface already reads `appearance`.
2. **One builder** — the catalog viewer is moved onto the room's builder for setting categories.
   *Why:* today they differ (a glass is a vase in one, a goblet in the other).
3. **No SVG filters on the plan** — shadows are baked shapes, symbols drawn once and `<use>`d.
   *Why:* the plan-canvas speed rule; 240 tables × 10 places.
4. **The crew card stays ink** — silhouettes as outlines, no colour. *Why:* B&W print rule.
5. **Cutlery finish is one choice per row** (silver / gold / black / rose gold), as shades —
   *Why:* a designer says "the gold cutlery", and the shade picker already swaps it per set.
6. **"עדכון הסט" scope** — the catalog row + the tables in this event that wore the old recipe
   unchanged; other events untouched. *Why:* their sketches are their own copies (round 1), and a
   sealed quote must not move.
7. **The piece form is a drawer fold, not the item editor** (4a). The item editor stays for
   anything the form does not offer.
8. **Pattern "image"** goes through `lib/files/` like every upload (no SVG); drawn on the plan as
   the image clipped to the plate's well, in 3D as the plate's top texture.
9. **The apply dialog (board 4) is not touched** — EVE-148, waiting on Ravid.
