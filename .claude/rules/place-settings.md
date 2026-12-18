---
paths:
  - "**/place-setting*"
  - "**/setting-count*"
  - "**/setting-draw*"
  - "**/setting-edit*"
  - "**/setting-pieces*"
  - "**/setting-categories*"
  - "lib/scene/tableware*"
  - "**/piece-look*"
  - "**/piece-form*"
  - "**/set-editor*"
  - "**/set-drawing*"
  - "**/setting-glyph*"
---

# Place settings — כלי שולחן (EVE-132)

What stands in front of each chair: plates, glasses, cutlery, napkin, ring, menu, placemat. This is the short form: each rule's reasoning and history is in `docs/decisions/place-settings.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **A table wears ONE place setting, laid at every seat (EVE-132, 2026-12-18; spec docs/superpowers/specs/2026-12-18-table-setting-design.md, DECIDEs 1–15).**
  - `DesignTable.setting` = `{ pieces, fromId?, spareRate? }`, a COPY on the table; a saved set (`place-settings` row) is only a recipe in `MapAppearance.setting`. "Changed from its set" is DERIVED (pieces compared), never flagged.
  - A piece lives in the SEAT FRAME: origin = the table edge straight ahead of the chair, +y into the table, +x the diner's RIGHT — physical, never flipped for RTL. Every surface lays it through `seatFrames`/`ringFrames` → `framesInRoom` (lib/design-document/place-setting.ts, `check:place-setting`); a frame is rebuilt in the room, never mirrored with its table (the fork stays left).
  - A block is ONE ring: `setTableSetting` writes every member; EVERY reader and editor takes `unitSetting` (the first member, in document order, with a piece — never `ids[0]`) and the members' seats summed; the plan's block view is `blockSettingCache` (one view per block until a member changes). Carried by patterns, apply, table sets and the clipboard beside the chair (`carrySetting` next to `carryChair`).
  - Cleaned where it leaves the catalog or arrives from a browser: `cleanSetting` (lib/design-document/setting-clean.ts: ≤40 pieces, ids once, ±1.5 m, three folds) — `withCleanSetting` in `writeProduct`, and a table a client's proposal ADDS (`mergeChanges`; `sanitize` refuses one whose pieces the drawing does not use).
- **On the sketch the pieces are PLACED (1a): a drag at any seat moves it at every seat, one undo entry.** Drawn only in the עיצוב שולחן plane at near zoom (`lod-near`), OUTSIDE the table's dimmed `<g>`; a picked piece is screen state beside a table selection (`settingPick`), not a selection kind. Arrows step 1/10 of a table's step. Presets pick rows by `presetRow` (plates by size, cutlery by `symbolStyle`, glasses by name); the charger's near rim 15 mm from the edge (`EDGE_MM`). Plates, glasses and cutlery start "של האולם" (`venueByDefault`).
- **In 3D the pieces are their rows (`lib/scene/setting-pieces.ts`, `check:scene-setting-pieces`, wired in tables.ts, `check:tables`).** One instanced geometry per row-shade-fold, in the settings' cells, near LOD, `castShadow: false`, stacked by `on`. A ring with its own setting draws it WHATEVER `SceneSettings.tableware` says and never the illustration; the illustration's gap is 15 mm too. `place-settings` rows have no 3D chip.
- **Counted by SEATS, never by drawn places (DECIDE 10; `lib/design-document/setting-count.ts`, catalog- and geometry-free).** Packing: seats × each studio piece + its spare (`settingSpare`, "+N רזרבה", 5% rounded up per ring); the venue's pieces never packed, ordered or quoted. Procurement buys pieces + spares (`settingRows`). A composite's tables pack theirs among its parts.
- **The quote: ONE line per distinct setting, section "כלי שולחן" before the chairs.** The set's package price when worn unchanged, else the sum of its studio pieces; a venue-only setting makes no line; `studio_settings.quote_place_settings` (0038) off = no line at all.
- **The crew gets a card per distinct setting (`place-setting-card.tsx`, `settingKinds`).** One place at 1:5 (the scale ladder's only 1:5 drawing), numbered, ours vs "מהאולם — לא נארז" (dashed), the tables with their seats. The room-scale plan draws no settings.
- **A piece's look is DERIVED from its row, and `MapAppearance.piece` stores only what the designer changed (EVE-147, 2026-12-18; spec docs/superpowers/specs/2026-12-18-table-setting-pieces-design.md).** `pieceDesignOf(product, swatch)` (lib/catalog/piece-look.ts, `check:piece-look`) reads category, size, name and shade; the stored `piece` (jsonb, no migration) overrides it field by field, always through `cleanPieceDesign`/`withCleanPieceDesign` (write, `writeNewProducts`, the marketplace copy) — an unknown value is dropped, never thrown on. The shade's swatch wins over a stored metal. `piece.patternImage` is a file URL: owned and copied like every appearance file (appearance-files.ts). The plan and the room read the SAME design (`pieceProfile`, `cutleryOutline`).
- **Every distinct look is drawn ONCE per canvas (`SettingLookDefs` in place-setting-layer.tsx; `settingLookUnion`, `lookDomId` in lib/studio/setting-draw.ts, `check:setting-draw`).** One `<defs>` before the draw order, ids hashed from the look under a `useId` prefix; each `PlaceSettingLayer` only `<use>`s them — never a `<defs>` per layer or per table (240 tables = one defs).
- **The piece form is ONE short form per kind (DECIDE 4a; `pieceFormFields`/`piecePatch`, lib/catalog/piece-form.ts, `check:piece-form`; drawer fold "עיצוב החלק").** `piecePatch` writes only what differs from the derived design. Tiles for the choices you read by shape, segments for the rest; the side view only where the piece has a profile.
- **"סט כלי שולחן" is a catalog product edited in its drawer (`SetEditor`, app/(app)/catalog/set-editor.tsx; `SetDrawing`, components/set-drawing.tsx).** A new set starts from `laidPreset` (live rows only). The drawing is the seat frame shown one place up the screen (`ONE_PLACE`) or round a table; drags through `startPointerGesture`, arrows 5 mm (Shift 20, Alt 1) in SCREEN direction. "עיצוב החלק" opens the piece's own drawer only while the set has no unsaved changes (the drawer drops its draft when its product changes). A set's card price is its studio pieces' sum unless it has its own.
- **On the sketch a set is picked as a TILE, and a table changes alone until "עדכון הסט" (DECIDE 3a; place-setting-group.tsx, studio-screen's `placeSettingPanel`).** Tiles: the studio's live sets first (marked by `fromId`), then the presets, "ללא סט", "סט חדש". "Changed" is `!sameSetting(table, row)` — derived, never stored. "עדכון הסט" saves the row, then `retarget` (lib/studio/setting-edit.ts, `check:setting-edit`) moves in ONE action the tables it was pressed on plus every table still wearing the OLD recipe of that row; a table changed on its own keeps its own. "סט חדש" remembers the tables it was opened from (`newSetFor`) and dresses them when the new row saves.
