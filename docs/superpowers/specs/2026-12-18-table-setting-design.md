# Table setting (כלי שולחן) — design

EVE-132 (epic EVE-118, evaluation feedback Dec 2026). Questions asked and answered 2026-12-18:
1a (+ "I want to really place the things, like the other things"), 2a + menus + placemats, 3a,
4a (+ "the current placement is a bit far from the edge"), 5a + a switch in /settings to leave
the line out, 6a ("mostly it will be the venue's"), 7 unanswered → recommendation, 8a, 9a, 10a,
11a, 12a.

## §0 What exists

- **An illustration setting in 3D only** — `lib/scene/tableware.ts`: one generic setting (charger,
  plate, napkin, knife, fork, two glasses) at every seat, behind the event's "כלי שולחן להמחשה"
  switch (`SceneSettings.tableware`). Not in the document, never counted. Its FIT is good and is
  kept: `laySettings` lays each setting off the table's real edge along the diner's line of sight,
  shrinks it (to `S_MIN`) or drops the glasses (`GLASSES_FROM`) where there is no room, and keeps
  it off the centrepieces (`keepoutsOf`, `lib/scene/tables.ts`) and off its neighbours.
  `check:tableware`. The charger's near rim stands `EDGE_GAP_MM` = 35 mm in from the edge.
- **One catalog category for all of it** — `tableware` "כלי שולחן וכוסות" (`lib/catalog/categories.ts`),
  drawn and built as a turned vessel. Its rows today: ~19 glasses of דקור ליין
  (`scripts/data/suppliers/decor.ts`). The base library (`lib/catalog/standard/items.ts`) has no
  plates, cutlery, napkins or rings.
- **The chair is the precedent for "one per seat"** — `DesignTable.chairVariantId`, read through
  `chairLookOf` / `chairOf` (`lib/catalog/chairs.ts`); the packing list counts `seats × chair`
  (`packingList(…, chairOf)`, `lib/outputs/aggregate.ts`). The seat ring is `tableSeats(t)`
  (`components/footprint-shape.tsx`) → `seatsAround` (`lib/studio/seating.ts`), each `Seat` an
  (x, y, facingDeg) in the TABLE'S frame; a block's ring is `blockSeats` (`lib/design-document/block.ts`).
- **Dressing** — items on a table are placements with an offset in the table's frame
  (`lib/design-document/dressing.ts`, `dressingSpots`); patterns (`lib/studio/table-patterns.ts`,
  `applyToTables` / `copyDressing`); table sets "עיצובי שולחן" are composites worn through
  `wearSet` (studio-screen). A block is ONE table to every design action (`dressing-units.ts`).
- **Counting** — `measureTotals` (`lib/design-document/measure.ts`), `packingList`
  (`lib/outputs/aggregate.ts`), procurement demand (`lib/suppliers/demand.ts`), the quote
  (`lib/outputs/quote.ts`, `quote-sections.ts`; per-quote layout `lib/quotes/layout.ts` with its
  `hidden` line keys). A composite is quoted as ONE line at its package price, its parts packed.
- **Studio settings** — `studio_settings` (`lib/db/schema.ts`), `lib/settings/`.

## 1. The definition

A **place setting** (סט כלי שולחן) is what stands in front of ONE chair: a list of pieces — each a
catalog row (a plate, a glass, a fork, a napkin…) at a spot relative to that chair. A table wears
ONE setting; it is laid at EVERY seat of the table, so it follows the chairs: add a chair and a
setting appears, remove one and it goes. The designer places the pieces like any other item on
the sketch — drop from the rail, drag, swap, delete — and what is done at one seat is done at all
of them. A setting can be saved to the catalog and worn by other tables, carried by patterns and
by table sets.

It is NOT a per-guest thing (no per-seat exceptions this round — 10a): the head table simply wears
another setting. It is NOT on by default (12a): a table has none until one is placed or worn, and
a table with none still shows the 3D illustration (behind its switch), counted as nothing.

## 2. Data model

### New and changed categories (group `grp-table-design`, all `defaultLayer: "table"`)

| id | label | notes |
| --- | --- | --- |
| `tableware` (kept) | **כוסות** | id never renamed; `aliases: ["כלי שולחן וכוסות", "כלי שולחן"]` keeps CSV/search working. Its rows are glasses. |
| `plates` (new) | צלחות ותחתיות | charger, dinner, starter, side, bowl. Turned vessel. |
| `cutlery` (new) | סכו״ם | fork, knife, spoon, dessert — `categoryFields.piece` says which (drives the 3D shape). |
| `napkins` (new) | מפיות | cloth or paper; paper is `defaultStock: "consumable"` per row. |
| `napkin-rings` (new) | חבקים | |
| `menus` (new) | תפריטים וכרטיסי שם | a menu card, a name card; `defaultStock: "consumable"`. |
| `placemats` (new) | פלייסמטים | flat, drawn by its outline (round / rect), `needsHeight: false`. |
| `place-settings` (new) | סטי כלי שולחן | a SAVED setting (§ catalog row below). Never a part of a composite, never in an ordinary row's category select. |

A studio's existing `tableware` rows that are plates (name says צלחת / תחתית / קערה) are re-filed to
`plates` by a one-off script (dry run first, develop then production — the `live-data-changes`
skill). Supplier rows (דקור ליין) are glasses and stay.

### Types (in the design document — JSON, no migration)

```ts
/** One piece of a place setting, in the SEAT FRAME: origin = the point of the table's edge in
 *  front of the chair, +y into the table (away from the diner), +x to the DINER'S right
 *  (physical, never flipped for RTL). mm. */
interface SettingPiece {
  id: string;
  variantId: string;          // the catalog row (and shade) of this piece
  x: number;
  y: number;
  rotationDeg: number;        // 0 = as the row is drawn, its front toward the diner
  /** "של האולם": drawn on the plan and in 3D, never packed, ordered or quoted. */
  venue?: boolean;
  /** A napkin's fold (11a). Absent = "flat". */
  fold?: "flat" | "ring" | "pocket";
  /** Stacking on the place: what stands on what (a plate on the charger, a napkin on the plate).
   *  Derived from the floor-stack rule on save; stored so the 3D stacks without guessing. */
  on?: string;                // id of the piece it stands on
}

interface PlaceSetting {
  pieces: SettingPiece[];
  /** The catalog set it was worn from (a `place-settings` row) — the quote line's name and price.
   *  Kept when the table's copy is edited; "שונה מהסט" is DERIVED by comparing. */
  fromId?: string;
  /** Spare % for the packing list (7, recommendation). Absent = 5. Never in the quote. */
  spareRate?: number;
}

interface DesignTable { …; setting?: PlaceSetting }   // absent = no setting (12a)
```

DERIVED, never stored: how many settings a table has (= its seats, 8a — `tableSeats(t).length`, a
block's `blockSeats`), where each seat's setting stands in the room, the per-piece totals, whether
a worn setting was changed.

### The saved setting (catalog row, category `place-settings`)

- The recipe is `MapAppearance.setting: PlaceSetting` (the aisle's precedent — `MapAppearance.aisle`;
  no new column).
- `unitPrice` = the PACKAGE price per seat (5a). Absent = the sum of its non-venue pieces' prices,
  computed, never stored (the composite's `compositionPrice` rule).
- Photos, name, shades as any row. Its picture is the setting drawn from above.

### Studio setting (migration)

`studio_settings.quote_place_settings boolean NOT NULL DEFAULT true` — "הצג סט כלי שולחן בהצעת
המחיר". Off = the setting lines never reach the quote (the packing list is unchanged). One
generated migration; it reaches production BEFORE the code that reads it.

## 3. Behaviour per surface

### The sketch — placing the pieces (1a: "really place the things")

- Works in the **עיצוב שולחן** plane, on the dressed table (focus mode, as dressing does today).
- **Drop** a row of a setting category (plates, כוסות, cutlery, napkins, rings, menus, placemats)
  from the rail onto a seated table → it joins the table's setting at the NEAREST seat, at the
  point dropped (converted to the seat frame), and appears at every seat. On a table with no
  seats it is an ordinary table item, as today.
- **Drop a saved set** (`place-settings`) onto a table → the table wears a copy (`fromId` set);
  replaces any setting it had. Off a table it is refused (the table set's rule).
- **Drag** a piece at any seat → all seats move together (one undo entry). Arrow keys nudge
  (`arrowDelta`). **Delete** removes it from all seats. **Copy/paste** a piece within the setting.
- **Select** a piece → the quick bar / groups: swap (row and shade, `SwapList`), "של האולם", the
  fold (napkins), turn. A "סט כלי שולחן" group on a selected TABLE: the preset picker (4a), "שמור
  כסט בקטלוג", "הסר סט", spare %.
- **Presets** (4a) — the starting points, each editable after: **קלאסי** (charger, dinner plate,
  napkin flat on the plate, fork at left, knife + spoon at right, water + wine glass top right),
  **אמריקאי** (no charger, napkin at left under the forks), **מינימלי** (plate, napkin in a ring,
  one fork, one knife, one glass), **עם תפריט** (classic + a menu card on the napkin). A preset
  picks the studio's first row of each needed category (the starter rows, §3a), marked by 6a's
  defaults.
- **Edge distance** (4a note): the presets put the charger's near rim **15 mm** from the edge
  (today 35 mm, "a bit far"); the fit still moves a setting in only when it has to.
- A **block** is ONE table (`dressing-units.ts`): its setting is written on every member and laid
  round `blockSeats`.
- **Patterns, apply, table sets, the clipboard** carry `setting` (`copyDressing`, `applyToTables`,
  `wearSet` / `saveDesign`, `clipboard.ts`); a copied table brings its setting.
- **Drawing on the plan** (9a): pieces are drawn at real size (plate disc, glass ring, cutlery
  strokes, napkin) ONLY in the עיצוב שולחן plane and only at the near level of detail
  (`data-lod`); elsewhere nothing — 240 settings would clutter the room.

### 3D (9a)

- A table WITH a setting draws its REAL pieces at every seat, whatever the illustration switch says;
  a table WITHOUT keeps the illustration (switch as today).
- The fit is `laySettings` fed with the setting's real bounds (its core disc and glasses disc
  computed from the pieces) instead of the fixed `CORE` / `GLASSES`.
- Each piece is built from its row: plates and glasses as turned vessels (existing); new recipes for
  cutlery (fork / knife / spoon / dessert by `categoryFields.piece`), the three napkin folds (11a:
  flat, rolled in a ring, pocket with the cutlery), a ring (torus round the rolled napkin), a menu
  card (flat or standing), a placemat (its outline). Instanced per row-and-shade across the room,
  in the existing `SETTINGS_CELL_MM` cells with the `SETTINGS_LOD_MM` cut-off.
- Settings are never counted by the room and cast no contact shadow (as today).

### Packing list, orders, stock (Done when: "the packing list counts every piece")

- Each non-venue piece counts `seats × 1` of its row, per table, summed — beside the chairs.
- **Spares** (7): the setting's spare % (default 5) added per row as its own figure on the packing
  list ("+12 רזרבה"); never in the quote. Procurement and stock read the same totals + spares.
- **Venue pieces** (6a) are never counted; the crew card (below) lists them as "מהאולם" so the crew
  knows to expect them.

### The quote (5a)

- One line per DISTINCT setting worn: "{the set's name, else 'סט כלי שולחן'} × {seats}" at the
  package price per seat (or the derived sum). A setting made of venue pieces only prices 0 and
  makes no line.
- The studio switch `quote_place_settings` (5a + "remove it in the config") leaves every setting
  line out; a single line can still be hidden per quote (`QuoteLayout.hidden`).

### Outputs — the crew

- The placement map set gets a **כרטיס סט כלי שולחן** per distinct setting: the setting drawn from
  above at scale, its pieces listed (studio's vs מהאולם), and which tables wear it with their seat
  counts. The room-scale map draws no settings.

### The client (/present, meeting, client 3D link)

- The setting shows in 3D and on the plan as the designer sees it; no price, no stock, no venue flag
  wording beyond the picture. `check:costs` stays green (no new client-facing import of suppliers
  or orders).

### Starter rows (3a)

The base library gets ordinary (NOT built-in-only) rows: a gold charger (תחתית זהב), a white
dinner plate, a white side plate, a silver fork / knife / spoon / dessert spoon, a water glass, a
wine glass, a white cloth napkin, a gold napkin ring, a white menu card and a natural round
placemat. Keys are forever
(`items.ts`); `npm run catalog:standard` backfills every studio.

### 6a's defaults ("mostly it will be the venue's")

A newly placed piece from `plates`, `tableware` (כוסות) or `cutlery` starts **של האולם**; a napkin,
ring, menu or placemat starts as the studio's. One click flips it.

## 4. Checks

- `check:place-setting` (new, `lib/design-document/place-setting.check.ts`): the seat frame both
  ways; a setting follows `seats` (add / remove a chair); a block's ring; a drop lands at the nearest
  seat; a drag at one seat moves all; patterns / apply / clipboard carry it.
- `check:tableware` (extended): the real-pieces fit; no two settings overlap; the edge distance.
- `check:aggregate` / packing (extended): seats × piece, venue pieces not counted, spares.
- `check:quote` (extended): one line per distinct setting, package vs derived price, the studio
  switch, venue-only = no line.
- `check:standard`, `check:csv` (aliases), `check:built-in` (none of the new categories built-in),
  `check:costs`, `check:scene`, `check:item-parity` (new recipes), `db:verify:isolation` (no new
  server action is expected; if one appears it gets its case).

## 5. Build order (each step shippable)

1. **Categories + starter rows + re-file script.** New categories, `tableware` relabelled with
   aliases, the base-library rows, the dry-run re-file of plate rows. 3D: plates/glasses already
   draw; the new rows get placeholder pictures.
2. **The model + the maths.** `PlaceSetting` on `DesignTable`, the seat frame, presets, carry
   through patterns / apply / clipboard / table sets / blocks. `check:place-setting`.
3. **The sketch.** Drop / drag / delete / swap at a seat, the table's "סט כלי שולחן" group, the
   near-LOD drawing in the עיצוב שולחן plane.
4. **Saved sets.** `place-settings` rows: save from a table, wear onto tables, the drawer.
5. **3D.** Real pieces replace the illustration on tables with a setting; cutlery, napkin folds,
   ring, menu, placemat recipes; the 15 mm edge. (Uses the `rebuilding-a-catalog-category-in-3d`
   skill per new category.)
6. **Counting.** Packing list + spares + procurement; the quote line; the studio switch (the one
   migration — to production first).
7. **The crew card** in the placement map set.

## 6. DECIDE list

1. **A table holds its own COPY of the setting; the catalog set is a recipe** (1a + "really place
   the things"). Placing pieces directly on the sketch needs the pieces to be the table's; the
   catalog row is what is worn and saved, as table sets already work. `fromId` names the set; a
   change is derived, not flagged.
2. **"Really place" = the pieces are placed, dragged and swapped on the sketch at a seat, and every
   seat follows.** Read as: the same gestures as dressing a table, in the עיצוב שולחן plane. *If
   you meant something else (for example, a separate editor only), say so before step 3.*
3. **The seat frame is the table EDGE in front of the chair**, not the chair: a setting keeps its
   distance from the edge whatever the chair's size; the 3D fit already measures from the edge.
4. **`tableware` keeps its id and becomes "כוסות"**, with aliases. Renaming an id breaks every
   catalog; its rows are glasses.
5. **Menus and placemats are two categories** (2a + "menu and placement"): name cards share
   `menus` (both are paper at the place, both consumable).
6. **The recipe lives in `MapAppearance.setting`**, not a new column — the aisle's precedent, and
   no migration for the catalog.
7. **The quote switch is a column on `studio_settings`** (one migration), because it is the studio's
   standing choice, not one quote's (`QuoteLayout.hidden` already covers one quote).
8. **Spares: 5 % default per setting, packing list and procurement only** (7 unanswered → the
   recommendation). Glasses break; the quote never shows a spare.
9. **Venue defaults by category** (6a + "mostly the venue's"): plates, glasses, cutlery start
   "של האולם"; napkins, rings, menus, placemats start as the studio's.
10. **Count by `seats`** (8a) — the chairs drawn, the same number the chairs are packed by.
11. **Per table only** (10a) — no per-seat exceptions this round.
12. **Not on by default** (12a); a table with no setting keeps the 3D illustration behind its switch.
13. **Edge distance 15 mm** for the presets' charger rim (4a note: "a bit far from the edge").
    To be judged on screen in step 5.
14. **Three napkin folds** (11a): flat, ring, pocket.
15. **On the plan, drawn only in the עיצוב שולחן plane at near zoom** (9a); the room-scale printed
    map draws none; the crew gets a setting card instead.
