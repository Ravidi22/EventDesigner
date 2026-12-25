# Flower library, step 4: part mode on the stems

Spec: `docs/superpowers/specs/2026-12-15-flower-library-design.md` §3 ("The item editor"), §5 step 4, and DECIDEs 7, 8, 17 and 20 (new).
Branch: `feat/2026-12-16-flower-part-mode`, stacked on step 3 (`feat/2026-12-16-flower-structure`, PR #59).

## What the designer gets

- A structured arrangement shows in the editor's parts tree as **"סידור הפרחים"** (with its stem count), with one row per flower line under it ("ורד ×71").
- There are three ways in. **"עריכת הסידור"** (in the picture group, or on the card of a tree row), a double-click on the arrangement in 3D, and a tree row. Each opens **part mode** on the stems.
- Part mode draws every stem **from above and from the front**, side by side and at one scale. Each stem is a line from where it goes into the base to its head. The 3D view is the banner's other tab.
- The tools:
  - **בחירה** (select):
    - A head press picks a stem; Shift adds to the pick. A box drawn picks every head inside it.
    - A drag from above slides the stems over the base. With Alt, the heads swing round instead.
    - A drag from the front moves the heads, so the stems tilt and lengthen to reach them.
  - **הוספה** (place): a press from above is where the new flower's head goes. The stem is set into the base at the typed length.
  - **מברשת** (brush): a stroke scatters the chosen line along it, a head's width apart. Brushing over a full place adds nothing.
  - **קבוצה** (group): a press lays N stems as one group.
  - **The selection's card** (end column):
    - It sets the line, length, tilt, direction, turn and bend.
    - **חזרה ×N** copies the selection round the centre.
    - **בחירת הקבוצה** picks the whole group.
    - **מחיקה** deletes.
  - **מילוי ירק** (fill greens) puts greens into the gaps, each as a stem, and says so when there is no room.
  - Keys:
    - Delete removes the selected stems.
    - Ctrl+A selects every stem.
    - The arrows nudge in screen direction.
    - V / P / B / G switch tools.
    - Escape clears the pick first, then leaves part mode.
- **One gesture is one Ctrl+Z.** Counts and the size follow on save (step 3's `withStructure`).

## Decisions

- **DECIDE 20: a drawing, not the 3D view.**
  - A chandelier's arm is edited the same way: on a drawing, with the room one tab away.
  - Placing a stem in a 3D view needs a ray onto the base, which the viewer does not provide.
  - 600 overlapping heads can only be picked one by one on a flat drawing.
- **A press marks where the head lands, not where the stem goes in.** In the first build, a press among the outer flowers put stems at the small foam's rim, lying flat on the table (seen headless).
- **The last stem is never deleted.** An empty structure is the automatic layout. Going back to it is the panel's own switch, behind its question.
- **Tree rows have no finish card.** A line's colour is set in the drawer; a finish on a `stems` key would do nothing.
- **Not done here:**
  - "+ a plant from the library" in the palette. Add the line in the drawer's מפרט; the editor's save does not carry `flowers`.
  - A hung ball.
  - A line tool along a path (DECIDE 7's next round).

## Code

- `lib/catalog/stem-tools.ts` (pure) and `check:stem-tools`:
  - The tools: `seatOf`, `headedAt`, `addStem`, `brushStems`, `groupStems`, `repeatAround`, `movedStems`, `aimedStems`, `patchedStems`, `deletedStems`, `filledGreens`, `stemsInBox`, `typicalCut`.
  - The tree keys: `STEMS_PIECE`, `stemsLineKey`, `isStemsKey`, `lineOfStemsKey`.
- `lib/catalog/editor-tree.ts` adds the rows, covered by `check:editor-tree`.
- `lib/scene/flowers.ts`: `structureBuild` tags every part with `piece: "stems"`, covered by `check:scene-flower-stems`.
- `app/(app)/catalog/editor/stem-view.tsx`: `StemView`, `StemsCard` and `stemLinesOf`.
- `app/(app)/catalog/appearance-modal.tsx`:
  - Part mode for `stems` keys: `shapingStems` / `shapingAny`, plus the selection, palette and tool state.
  - `setStems` makes one undo step per gesture.
  - Escape and the key handler give the stem view its own keys.
  - The panel card and the foot bar's hint.
- `part-form-view.tsx`: the banner's "stems" kind. `structure-fields.tsx` / `picture-fields.tsx`: "עריכת הסידור".
- The modal's hint line moved from z-10 to z-30, so it shows over part mode's strip.

## Verified

- `npm run typecheck` is clean.
- `npm run lint` has 0 errors (47 pre-existing warnings).
- `npm run checks`: 280 passed.
- Headless, on the בוקי dev supplier with an unsaved draft and never saved:
  - Converted a dome and opened part mode.
  - Picked a stem and aimed it from the front.
  - Box-selected stems and deleted them.
  - Brushed, laid a group of 5 and repeated it ×4.
  - Fill greens said there was no room; undo and redo worked.
  - The 3D tab, and the tree with each line's count.
- Shots are in the session scratchpad, `board/partmode/`.
