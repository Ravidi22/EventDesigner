# Connected drawings 3: it closes by itself, and grows (EVE-157), implementation plan

**Goal:** a drawing that started on another drawing closes ALONG it when it reaches it again (spec §2), and at the finish it is either a NEW piece or GROWS what it joined (spec §3), in /halls (trace and walls), the catalog shape editor and the studio's stage tool. Done when a terrace is drawn off a hall in three clicks, and a two-circle table is one shape.

**Spec:** [docs/superpowers/specs/2026-11-20-connected-drawings-design.md](../specs/2026-11-20-connected-drawings-design.md) §2, §3, DECIDEs 3–9, 19, 21, §9 (checks), §10 step 3. On master: join points (EVE-155) and the key contract (EVE-156). Not here: staying joined (step 4, EVE-158), cutting an area in two, joins across canvases.

## Two stacked PRs

- **A: the rule and /halls.** `closeJoined` in lib/studio/joins.ts (+ `check:joins`), the PlanCanvas close preview and Tab, the /halls trace (close, preview, refusal, "הרחבה של A" / "איחוד של A ו־B"), the /halls walls ("הרחבה של A" removes the shared walls).
- **B: the shape editor.** The editor's close along another shape, "צורה חדשה · איחוד" (איחוד by default on a bridge, `bridgesIn`), the grow written as one shape (the shape it started on keeps its id and place in the list).
- **C (left for its own round): the stage tool.** Its close along another stage (today `startTarget` reads the rooms only) and "במה חדשה · הרחבת הבמה" (= `mergeStages`). It touches the studio's stage flow (decks, levels, heights) and the studio-sketch rule file, which has no room left, so it was not squeezed into B.

## The rule, once (`closeJoined`)

- The drawing's first and last points on ONE closed target T (the smallest, DECIDE 18), at least one point off T's border (EVE-66 D3).
- Two clicks in a row on another closed target B: its border between them, the NEAR way (the smaller area), DECIDE 4.
- NEW: T's stretch that keeps the piece outside T (the smaller area, DECIDE 3); a piece drawn INSIDE T (a zone off a room's wall) takes the shorter run, as the stage tool does (EVE-66 D2). Tab flips.
- GROW: the far way round T and every B: one outline, spliced, curves kept (cubic windows). Only for a piece outside T.
- DECIDE 5: crossing sides, or a drawn side that goes into a joined target, come back as `refusal` (the caller says why).

## Decisions (engineering, taken here)

- **G1. The close is re-derived from the points, not from stored refs.** A point the landing put on a border is ON it within 1 mm; `closeJoined` finds T and every ref from the points. Nothing new is kept on the drawing (staying joined is step 4).
- **G2. A piece drawn inside what it started on** takes EVE-66's shorter run, and offers no grow. "Outside" is judged by the first point off T's border.
- **G3. GROW ignores Tab.** It is always the piece and all it joins.
- **G4. Who may be grown on /halls (DECIDE 9):** a traced zone, a free surface, a pool, a free building, of ONE piece. A room grows only in the walls tool. A bridge merges only targets of the same kind (zone with zone, pool with pool, ...); otherwise no grow (DECIDE 8).
- **G5. A zone an event uses (DECIDE 21)** is learned from `fetchVenuePlan`, which now returns the venue's booked zone ids and the caller's own event count on each, to the owning studio only (a guest learns no events). A booked zone is never offered for "איחוד"; the bar says why. Elsewhere the save's `blocked` stays the backstop.
- **G6. A water trace joined to a pool** asks once (the draft bar: "בריכה חדשה" or "הרחבה של <pool>") instead of laying the pool at once.
- **G7. The walls' grow** lists a named room beside the new one for each such neighbour, and removes exactly the walls the two faces share (DECIDE 19), with their doors (`removeWall`).
