# Plan: table scatter (EVE-210)

Spec: [docs/superpowers/specs/2026-12-28-table-scatter-design.md](../specs/2026-12-28-table-scatter-design.md). Branch `feat/2026-12-28-table-scatter`, one PR, no migration.

1. **The pure half.** `lib/design-document/scatter.ts` has `spreadSpots` (line / groups / scatter), `cleanSpread`, `spreadCount`, `groupSizes`, `seededRandom`, `spreadSeed`, `copyKey`/`parseCopyKey`/`freedId` and `freeSpreads`. `scatter.check.ts` + `check:scatter`.
2. **The document.** `PlacementSpread` and `Placement.spread` (types.ts); the `setPlacementSpread` action; `arrangeDressing`/`arrangeOnTables` free a spread on a copy key and never write a whole spread's position; `applyToTables` gives a table already wearing the item the new count and layout.
3. **The one seam.** `dressingSpots` lays single items first, then each spread's copies (`tableCopies`, cached per table), kept clear of them. `blockLayout` does the same over a block laid as one. `DressingSpot.copy`, `spotKey`, `onePerPlacement`.
4. **Readers.**
   - Canvas: copy keys, drags that hand back copy keys only for a spread in hand (`handsBack`), no pill on a spread, the turn cache per turn.
   - 3D: a body per copy.
   - Placement map and table detail: copy keys, one callout per spread.
   - Composition drawing: keys.
   - `carriedDressing` and `saveDesign`: each placement once.
   - `arrangeDressed`: no copies.
   - Quantity stepper: through `setPlacementSpread`.
5. **The bar.** `SpreadPopover`: count, `Segmented` layout, group size, "ערבוב מחדש". `spreadDressed` writes one spread and removes the siblings (one batch); hung items and runners keep the old path.
6. **MCP.** `dress_tables` items take `layout`/`groupSize` (`dressPlacement`); refuse a layout on what lies along a table; update the description and the server instructions; extend `check:mcp-tools`.
7. **Verify.**
   - `npm run typecheck`, `npm run lint`, `npm run checks`.
   - Headless, against a throwaway local Postgres: round + long tables with 3, 16, groups of 4 and a scatter; the plan and 3D, two tables differ, reload is identical.
8. **Record and ship.** studio-sketch rule + decisions entry, the scene-3d rule's "quantity > 1" line, then the PR with the DECIDE list.
