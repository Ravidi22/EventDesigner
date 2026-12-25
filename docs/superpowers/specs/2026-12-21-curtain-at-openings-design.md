# The venue's curtain at a door or a window — four ways to meet an opening

Round of 2026-12-21. The user, with a 3D screenshot of a curtained wall parted at a door (bare wall
from the door's head to the ceiling): "I want to be able to define the curtain above a window better
— not like this." Answers: keep *parted* and *covered*, add *header above* and *tied back* (a 4-way
choice), and the recommendations on everything else.

## §0 What exists

- **The venue's curtain** is a feature of kind `curtain` on a rail (`lib/venues/curtain.ts`,
  `check:curtain`). Only a WALL rail meets openings; a side or a rod has none (`curtainPieces`).
- **An opening** is a `StructureEntrance` (`lib/venues/structure.ts`): a door (`kind` absent) or a
  window (`kind: "window"`, `sillMm`/`headMm`; both absent = a ויטרינה, floor to the wall's top).
- **Today's choice** is `StructureEntrance.curtainClear?: true`, a DOOR's alone:
  - absent → the cloth hangs over the door, floor to rail;
  - `true` → `curtainPieces` cuts the curtain into pieces, leaving a gap the door's width +
    `DOOR_CLEAR_MM` (150) each side, FULL height. That is the screenshot's bare band.
  - Set in the door's bar, group "וילון" (`app/(app)/halls/halls-selection.tsx` ≈ l. 984, shown when
    `curtained` — which is `!window && …`, so a window never gets the choice and is always covered).
- **Readers of the pieces:** the 3D room (`lib/scene/build.ts` `venueCurtain` ≈ l. 360 →
  `curtainBody` in `lib/scene/overhead.ts`, a pleated `ribbon` from `topMm − dropMm` to the rail, plus
  the rod); the plan on /halls and the sketch (`components/venue-plan.tsx`, `piecesOf`); the
  printed placement map (`app/(app)/outputs/placement-map.tsx`). The venue's curtain is never
  counted, quoted or packed.
- **Heights:** a door's head in 3D is `DOOR_HEIGHT_MM` (2100, `lib/scene/types.ts`); a window's is
  its `headMm` (absent = the wall's top). The curtain's top is `wallCurtainTop` (the zone's ceiling
  or the wall's typed height).
- Hired drapes in a sketch do NOT part at doors today, and stay that way this round (DECIDE 5).

## §1 The definition

Where a curtain on a wall passes an opening, the OPENING says how the cloth meets it — one of four:

| Mode | Hebrew label | What hangs there |
| --- | --- | --- |
| `covered` (default) | מכסה | The cloth runs on, floor to rail, as if the opening were not there. Today's absent. |
| `parted` | נפתח | A full-height gap the opening's width + 15 cm each side. Today's `curtainClear`. |
| `header` | כותרת | The same gap, but the cloth continues ACROSS it above the opening: a short band from the rail down to just above the opening's head. Only the opening itself is clear. |
| `tied` | אסוף | One continuous curtain, closed at the rail, drawn to both sides and held by a tie-back on each side of the opening; below each tie it falls straight to the floor. The cloth never crosses the opening's clear box. |

The **clear box** of an opening is the gap's width (opening + `DOOR_CLEAR_MM` each side) from the
floor up to the opening's head + `HEADER_CLEAR_MM` (50). `parted` clears the gap full height;
`header` and `tied` clear exactly the box; `covered` clears nothing.

Doors and windows alike take all four (DECIDE 4). For a window, "the opening's head" is its `headMm`
(absent = the wall's top, so a floor-to-ceiling ויטרינה in `header` mode is the same as `parted` —
the header has no height to fill; the bar says so, see §4).

## §2 Data model

| Field | Type | Stored / derived |
| --- | --- | --- |
| `StructureEntrance.curtainAt` | `"parted" \| "header" \| "tied"`, absent = covered | STORED, new. Venue structure is JSON — no migration. |
| `StructureEntrance.curtainClear` | `true` | LEGACY. Read as `parted` when `curtainAt` is absent; never written again; the bar's write drops it. |
| `curtainAtOf(e)` | `CurtainAt` (`"covered" \| …`) | DERIVED — the ONE reader of both fields (`lib/venues/curtain.ts`). |
| The gap, the header's band, the tie points | — | DERIVED on every read by a new `curtainGaps(s, f)`, beside `curtainPieces`. Nothing about them is stored. |

`curtainGaps(s, f)` returns, per opening on the curtain's wall stretch whose mode is not
`covered`: `{ t0, t1, mode, headMm, tieMm }` — the gap's fractions along the wall, the clear box's top
(opening head + 50), and for `tied` the tie height. `curtainPieces` keeps returning the cloth pieces
it does today, now cut at every non-`covered` gap (doors AND windows); the 3D and the drawings add
what each gap holds from `curtainGaps`.

The tie height is not typed this round (DECIDE 6): a door's tie at a third of the curtain's top
(≈ 1000 under a 3 m ceiling), a window's at its sill when it has one, a third otherwise.

## §3 Behaviour per surface

**The door's / window's bar on /halls** (the only place it is set):
- Group "וילון" for every opening on a wall that has a curtain on that side or the other — doors AND
  windows (drop the `!window` from `curtained`).
- A 4-way `SegmentedToggle`: מכסה · נפתח · כותרת · אסוף, with a one-line hint under it saying what the chosen mode does. Summary line in the group's
  header shows the chosen label.
- Writing sets `curtainAt` (absent for `covered`) and deletes `curtainClear`.
- A ויטרינה with no head in `header`: the option stays, with a one-line hint under the toggle
  ("הפתח מגיע עד התקרה — אין מקום לכותרת").

**3D (/halls card, /studio, client link, picture export)** — `venueCurtain` in `lib/scene/build.ts`:
- `covered`, `parted`: as today.
- `header`: a `curtainBody` piece across the gap with `dropMm = topMm − headMm`, same style and
  colour; the rod runs unbroken over the gap (it already does per piece — it becomes one length).
- `tied`: the two pieces either side of the gap are each extended over half the gap and built as a
  new `tiedPanelBody` (overhead.ts) — a `sheet` whose inner edge runs from the gap's middle at the
  rail, along a curve that stays above the clear box, to the tie point at the gap's edge, then
  straight down; pleats crowd toward the tie. A small tie-back band at each tie. The rod unbroken.
- Invariant (checked): no cloth vertex of `header` or `tied` lies inside the clear box.

**The plan (/halls, the sketch) and the printed placement map:**
- `parted`: as today (a gap).
- `header` and `tied`: the gap drawn with a dashed line along the rail across it, in the cloth's own colour (the rod's ink on paper), so the crew
  reads "cloth still runs over this door"; `tied` adds a white-ringed dot at each tie point.
- `covered`: as today.

**Quote, packing, orders:** untouched — the venue's curtain is never counted (rule stands).

**AI connections (`/api/mcp`):** untouched — no tool in `lib/mcp/` reads or writes entrances.

## §4 Checks

- `check:curtain` (lib/venues/curtain.check.ts) gains:
  - `curtainAtOf`: absent → covered; `curtainClear: true` → parted; `curtainAt` wins over legacy.
  - `curtainPieces` cuts at a window in `parted`/`header`/`tied`, not in `covered`.
  - `curtainGaps`: gap fractions = opening ± 150; `headMm` = 2150 for a door, window head + 50;
    tie heights per DECIDE 6; nothing on a side or rod rail.
- A new `check:scene-curtain-openings` (lib/scene/curtain-openings.check.ts): builds a wall with a
  door in each mode and asserts the header band's bottom = clear box top, the rod is ONE length over
  a `header`/`tied` gap, and no cloth vertex of `header`/`tied` is inside the clear box.
- `check:structure` stays green (the field is optional).
- `npm run typecheck`, `npm run checks`, and a headless look (`headless-browser-check`) at a door in
  each of the four modes in the /halls 3D card.

## §5 Build order (each step shippable)

1. **Model** — `CurtainAt`, `curtainAt` on `StructureEntrance`, `curtainAtOf`, `curtainPieces`
   reading it for doors and windows, `curtainGaps`; check:curtain cases. (Behaviour for every
   existing venue unchanged: legacy `curtainClear` reads as `parted`.)
2. **The bar** — the 4-way toggle for doors and windows, the ויטרינה hint.
3. **3D header** — the band over the gap, the unbroken rod; the scene check's header cases.
4. **3D tied** — `tiedPanelBody`, the tie-back bands; the clear-box invariant.
5. **Plan and print** — the dashed rail across a `header`/`tied` gap, the tie dots.
6. **Record** — rule lines in `.claude/rules/halls-venues.md` and the long form in
   `docs/decisions/halls-venues.md`; headless screenshots of the four modes in the PR.

## §6 DECIDE list

1. **Four modes, on the opening.** Keep *covered* and *parted*, add *header* and *tied* (the user).
   The mode lives on the OPENING, not the curtain, as `curtainClear` did: two curtains on either side
   of one wall meet a door the same way, and moving a curtain never loses it.
2. **Gap width = opening + 15 cm each side** (`DOOR_CLEAR_MM`, unchanged) for `parted`, `header` and
   `tied` — the cloth must not drag on a frame or a swinging leaf; one number for the three.
3. **The header's bottom is derived:** the opening's head + 5 cm (`HEADER_CLEAR_MM`). Not typed this
   round — nobody asked to type it, and a typed height would need a rule for when the door is moved
   to another wall of a different height. Add a field later if a hall wants it lower.
4. **Windows get all four** (today they get none). A ויטרינה to the ceiling in `header` is the same
   as `parted`; the bar says so rather than hiding the option.
5. **Hired drapes in a sketch do not follow this round.** The venue's curtain first; a drape parting
   at doors is its own question (it is quoted by length — does a gap reduce it?).
6. **Tie height is derived:** a third of the curtain's top for a door; a window's sill when it has
   one, else a third. Not typed this round.
7. **Plan and print draw a dashed rail across a `header`/`tied` gap**, and dots at the ties — a crew
   reading the map from above must know cloth still runs over that door.
8. **`curtainClear` is read forever, written never** — the same legacy pattern as the curtain's own
   wall fields (`curtainRail`). No data script: every stored `true` reads as `parted`, which is what it
   showed before.
