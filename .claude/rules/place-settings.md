---
paths:
  - "**/place-setting*"
  - "**/setting-count*"
  - "**/setting-draw*"
  - "**/setting-edit*"
  - "**/setting-pieces*"
  - "**/setting-categories*"
  - "lib/scene/tableware*"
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
- **The quote: ONE line per distinct setting, section "כלי שולחן" before the chairs.** The set's package price when worn unchanged, else the sum of its studio pieces; a venue-only setting makes no line; `studio_settings.quote_place_settings` (0039) off = no line at all.
- **The crew gets a card per distinct setting (`place-setting-card.tsx`, `settingKinds`).** One place at 1:5 (the scale ladder's only 1:5 drawing), numbered, ours vs "מהאולם — לא נארז" (dashed), the tables with their seats. The room-scale plan draws no settings.
