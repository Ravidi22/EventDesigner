# Table scatter: many of one thing on a table (EVE-210)

Ravid's note: "פיזור מתקדם של דברים על שולחן כמו טקילות (פרח בואזה קטנה) — בא בכמויות על שולחן: יכול להיות 3, יכול 16, יכול להיות פיזור לפי קבוצות של 4, יכול להיות ״ברדק״".

His answers (final): **7a** the designer types a COUNT, then picks a layout: in a line (today's even spread), in groups of N, or scattered ("ברדק"), with "ערבוב מחדש" for another scatter. A copy can still be dragged by hand, and the table is then arranged by hand as it is today. **8a** every table gets its OWN scatter, and the scatter is STABLE. It is seeded per table + placement (+ a shuffle counter), so the plan, the 3D room, the print, the packing list and the quote always agree, and nothing moves on reload. **12a** the MCP's `dress_tables` gets the same ability.

## §0 What exists

- **Places on a table.** `Placement.position` on a table item is an offset in the table's own frame, read only when `DesignTable.arranged` is set. Otherwise `autoLayout` (lib/design-document/dressing.ts) places the item. Every reader goes through `dressingSpots` (components/footprint-shape.tsx): the studio canvas, the focus mode, the printed map, the table detail sheet, the composition drawing, the 3D room (`dressingOf`, lib/scene/tables.ts), the carry of a design onto other tables (`carriedDressing`, app/(app)/studio/dressing-units.ts) and saving a table set (`saveDesign`).
- **A block laid out as one.** When no member of a block of grouped tables is arranged, its items are laid along the whole block (`blockLayout`, footprint-shape.tsx).
- **"פיזור" today** (`SpreadPopover`, app/(app)/studio/dressing-bar.tsx → `spreadDressed`, studio-screen.tsx). It lays N (up to 24) of the selected item evenly along the table's spine (`alongRuns`, lib/studio/spine.ts). It explodes a quantity into N placements, stores their positions and so marks the table arranged. "Apply to tables" then carries those positions, so every table gets the same line.
- **A quantity > 1** on a table item is drawn ONCE on the plan, with a "×N" pill (canvas-stage.tsx `PlacementNode`), and once in 3D (scene-3d rule). The quote and the packing list count `quantity` (lib/outputs/table-kits.ts, measure.ts).
- **Place settings** are laid at every seat through seat frames (lib/design-document/place-setting.ts, EVE-132). The room draws an illustrated setting at every seat of a table that has none of its own (lib/scene/tableware.ts).
- **Seeded randomness** existed only per product (flower heads, organic blobs).
- **MCP** `dress_tables` (lib/mcp/tools-design.ts) sends `applyToTables` with a `quantity`.

## The definition

A **spread** is ONE placement on a table with `quantity` N and a rule for laying the N copies out:

- **בשורה (line):** evenly along the table's spine, as today. The line steps round other items on the table (a centrepiece stands between two candles, not under one). It is pulled in from the ends until it is clear of the place settings, but never so far that the copies pile on each other.
- **בקבוצות (groups):** groups of `groupSize` (default 4, 2–12). The last group takes the rest, so 10 in fours is 4 + 4 + 2. On a long table the groups run along the spine. On a round or square table, one group stands in the middle and two or more stand on a ring round it, as far out as the place settings allow. Each group is a tight little ring (or a pair), turned by the seed.
- **חופשי (scatter, Ravid's "ברדק"):** natural random positions over the whole clear part of the top. Each copy is the best of a few random candidates, picked to be farthest from the copies already down, so the result looks natural and never like a grid. Each copy is turned its own way.

The positions are **derived**, never stored. They come from a pure seeded function (`spreadSpots`, lib/design-document/scatter.ts) over the table's outline, its chairs, how far its place setting reaches, what else stands on it, and the seed `tableId | placementId | shuffle`.

## Data model

| Field | Type | Stored / derived |
| --- | --- | --- |
| `Placement.spread` | `{ kind: "line" \| "groups" \| "scatter"; groupSize?: number; shuffle?: number }` | stored (jsonb, no migration) |
| `Placement.quantity` | number | stored: the count of copies; what the quote and the packing list read, as always |
| each copy's place and turn | `CopySpot { at, turn, group? }` | DERIVED every draw by `spreadSpots` |
| `DressingSpot.copy` | `{ index, of }` | derived: which copy a spot is |
| a copy's key | `<placementId>#<index>` (`copyKey`) | derived: what a drag hands back for a copy |

**Why derived, not N stored positions.** Stored positions would be cloned onto every table by "apply to tables", by table sets and by the MCP, which is the opposite of 8a. Derived positions also re-fit when the table is resized, re-seated or given another setting. And `quantity` stays the one count every surface agrees on. A placement carried to another table is a new placement (a new id), so it gets a new seed there and lays its own scatter.

`cleanSpread` makes the drawing trust only what it can read: an unknown kind means no spread, the group size is held to 2–12, and the count to 1–48 (`spreadCount`).

## Behaviour per surface

- **Plan (studio, meeting, client sketch).** Every copy is drawn where `dressingSpots` lays it, with no ×N pill on a spread. Clicking any copy selects the spread, and every copy lights. A press on a copy outside focus mode drags the table, as for any item on a table.
- **Focus mode.** Dragging a copy FREES the spread (`freeSpreads`, in the `arrangeDressing`/`arrangeOnTables` reducer). It becomes N single placements where they stood: the first keeps the id, the k-th is `<id>~<k>` (or `<id>~<g>.<k>` when that is taken, DECIDE 10). The table becomes arranged by hand, all in one undo entry. Dragging anything else on the table leaves the spread alone. The arrange buttons (center/row/column/ring) do not move a spread.
- **The פיזור popover.** It has the count (כמה, up to 48), the layout (בשורה · בקבוצות · חופשי) and, for groups, the group size (בכל קבוצה). The button reads "פיזור N …". "ערבוב מחדש" appears when the item is already laid that way at that count, and adds 1 to `shuffle`. Applying keeps the selected placement, sets its quantity and spread, and removes every other placement of that item on the table (or its block). It is one undo entry. A hung item keeps today's line with the height wave. An item that lies along the table (a runner) keeps today's line, exploded as before.
- **The quantity stepper** on a spread changes the count of copies (held to 48).
- **Blocks.** On a block that makes one outline, the copies are laid over the WHOLE block's top, its chairs and its setting — arranged by hand or not (DECIDE 12).
- **3D.** Every copy is a body of its own (body id `copyKey`, tag = the placement). The rule "`quantity > 1` drawn once" stays for an item that is not a spread.
- **Print.** The placement map draws every copy. The table detail sheet draws every copy and gives the spread ONE callout; its note already says "×N".
- **Packing list and quote.** Unchanged: they read `quantity`.
- **Table sets and apply to tables.** A spread is carried once, as the spread it is (`onePerPlacement`), to the target table at its own table's relative spot. There it lays itself anew.
- **Client proposals.** Nothing new: a client cannot change the dressing.
- **MCP.** `dress_tables` items take `layout` (`line` | `groups` | `scatter`) and `groupSize`, and `quantity` is the count. A table already wearing the item takes the new count and layout, and its strays go. A cloth, runner, bed or קאנט refuses a layout. The tool's description and the server instructions say how to ask for each layout.

## Checks

- `check:scatter` (new, lib/design-document/scatter.check.ts) has property tests on a 180 cm round with ten chairs and a 240 × 100 banquet with eight. It covers the line, groups of 4 and the scatter at 3 and 16, and checks that:
  - the same seed lays the same places;
  - two tables differ, and a shuffle differs;
  - every copy is on the top, 30 mm in from the edge and off the place settings (except a line of 16 across a round, which cannot fit and runs over the plates rather than piling up);
  - no copy is on another;
  - the count is kept;
  - groups have the right sizes (16→4+4+4+4, 10→4+4+2) and stand apart;
  - a centrepiece is kept clear of;
  - a crowded top still gets its count;
  - copy keys round-trip.
- `check:mcp-tools`: `dressPlacement` builds plain and spread placements; `applyToTables` gives a wearing table the count and layout and a bare table its own placement; the instruction text names the layouts.
- Existing checks, which must stay green: `check:dressing`, `check:dressing-units`, `check:tables`, `check:scene`, `check:table-kits`, `check:actions`, and isolation (no server action changed).

## Build order

1. `scatter.ts` + `check:scatter` (the pure layouts, the seed and the copy key).
2. `Placement.spread`, the `setPlacementSpread` action, and `freeSpreads` in the arrange reducers.
3. `dressingSpots` / `blockLayout`: copies after the single items, kept clear of them.
4. Readers: canvas keys, drag keys, the pill, the turn cache, 3D body ids, print keys and callouts, `carriedDressing`, `saveDesign`.
5. The popover and `spreadDressed`.
6. MCP `dress_tables`.
7. Headless look, rules, PR.

## DECIDE list

1. **Derived, not stored.** One placement with `quantity` + `spread`; places come from a pure seeded function (reasons in the data model section).
2. **Seed** = table id + placement id + shuffle. A carried copy is a new placement, so it gets its own seed and its own scatter.
3. **When it re-lays.** A copy moves only when its inputs change: the table's shape, size, chairs or setting, the other items on it, the count or the layout. Reload, print and 3D read the same inputs, so they show the same picture. While a drag is live on the plan, a spread is HELD as it was (a centrepiece dragged across a scattered table does not re-lay it on every frame) and lays itself once, on release (review #197).
4. **Clearances.** A copy keeps 30 mm + its half-size from the edge and 20 mm from another copy or item. It stays out of each diner's place: 56 cm wide, reaching from the edge to the deepest setting piece + 2 cm, or 40 cm (the room's illustrated setting) when the table seats people and wears no setting of its own. A table with no chairs keeps only the edge clear.
5. **A top too crowded** keeps the COUNT and gives way in this order: the gap between copies, then the place settings. A copy never leaves the top.
6. **The line** stays on the spine (today's look). It steps round other items, and it is pulled in from the ends only as far as it stays a line of separate things.
7. **Groups.** The default is 4, the range 2–12, and the last group takes the rest. On long tables the groups go along the spine. On a round or square, one group sits in the middle, and two or more sit on a ring as far out as the places allow, starting at a seeded angle. Each group gets its own seeded turn, so tables are not stamped alike, and the copies inside a group nearly touch. Groups never sit on each other: the test is copy to copy across groups (2r + 20 mm), and a ring that would put a group on a place is first TURNED (in steps of at most 15°), then drawn in, then tried as one fewer round a group in the middle; copies of two groups may touch before the places give way, and overlap only when nothing else fits (review #197).
8. **Scatter** uses best-of-5 random candidates and turns each copy its own way. "ערבוב מחדש" adds 1 to `shuffle` and is offered only for the layout and count already on the table.
9. **Max 48 copies** (was 24): the bar, the stepper, the MCP and the drawing's clamp.
10. **Dragging one copy frees the whole spread** into N placements where they stand, each keeping the turn it was drawn with, with ids `id`, `id~1`… — or, when an id of that form is already taken (a copy kept from an earlier freeing), the next generation `id~g.k`, so no id is ever minted twice (review #197); the table becomes arranged, in one undo entry. Dragging another item does not free it. The arrange buttons and the arrows leave a spread alone.
11. **Selecting** any copy selects the spread, and every copy lights.
12. **Blocks.** On a block that makes one outline, a spread is laid over the whole block — whether the block's items are laid out automatically or arranged by hand (then they are kept clear of where they stand; review #197: one candlestick dragged used to send every spread onto its own member). A block that makes no one outline, and a lone table, spread over each table's own top.
13. **Hung items and runners** keep today's line (a hung item keeps its height wave). Layouts are only for what stands ON the top.
14. **Plan pill.** No ×N pill on a spread, because every copy is drawn. A legacy quantity > 1 without a spread keeps its pill and stays drawn once in 3D.
15. **Print.** The map draws every copy. The table detail sheet gives one callout per spread.
16. **Table sets and apply to tables** carry the spread once, and it lays itself anew on each table.
17. **MCP.** `layout` + `groupSize` on `dress_tables` items; a table already wearing the item takes the new count and layout. A quantity over 48 with a layout is refused with the limit, never quietly laid as 48 (review #197).
18. **Labels** (short, gender-neutral): the popover is "פיזור"; the fields are "כמה" and "בכל קבוצה"; the layout segments are "בשורה · בקבוצות · חופשי" ("חופשי" for Ravid's "ברדק"); the buttons are "פיזור N לאורך השולחן / בקבוצות / בחופשיות" and "ערבוב מחדש".
19. **An arrangement dropped onto a vase copy** goes into the vessel of the whole spread: every copy is the same placement (the existing vessel rule).
20. **No migration.** The design document is jsonb.
