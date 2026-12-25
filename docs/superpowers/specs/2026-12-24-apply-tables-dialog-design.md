# The דפוס dialog — one "apply to other tables" for the table, the chair, the set and the item (EVE-148)

Status: **draft v0.1, waiting on Ravid's answers (§7).** Mockups: the claude.ai canvas "סט כלי שולחן — עורך בקטלוג + החלה על שולחנות", board 4 (the first sketch) and boards 7–11 (this spec, under the title "EVE-148 · חלון אחד לכל החלה על שולחנות").

## §0 What exists

- `app/(app)/studio/table-pattern-picker.tsx`: `TablePatternPicker` is the one panel behind every "apply to tables". It is rendered **inline in the end panel** (the "דפוס" group, about 320px wide) or in a `Popover` (the chair). It shows **eight pattern buttons in one 2-column grid**: all, same type, zig-zag, by number, rows, columns, selected, and "שאר הבלוק" (only for a block member). Below them are "איזה חצי", a 220px map whose tables toggle by hand, then, for an item, "גוונים" with a second shade and its own "לסירוגין לפי" split, then replace/add for a whole table, and the button.
- `lib/studio/table-patterns.ts` (`check:table-patterns`) holds `patternTables(tables, pattern, {sourceId, selectedIds, invert})`, `withHandPicks` and `toggleHandPick`. It is pure, and every pattern is read relative to the source table. Rows and columns are clustered from where the tables stand.
- `app/(app)/studio/dressing-units.ts`: a block is ONE unit to every pattern (`patternUnits`, `unitOf`).
- The callers, in `studio-screen.tsx`:

| Caller | Where it opens | Apply | What travels |
| --- | --- | --- | --- |
| A whole table (`renderPattern(t.id)`) | table group "דפוס" (inspector.tsx:2958), block group (1114), dressing bar (6854) | `applyDressingFrom` → `applyUnitDressing` | items + hung + chair (`patternChair`) + place setting (`carrySetting`), replace/add |
| One item (`renderPattern(t.id, p.id)`) | item group "דפוס" (2715), hung item over a table (2725) | `applyItemTo` | the item, optionally two shades alternating |
| The chair (`renderChairPattern`) | "ישיבה" row's popover (3101; table + block), both passes | `carryChair(…, "replace")` | the chair only |
| The place setting | **no entry of its own**: it travels only with a whole table | — | — |

- No data is stored: a pattern is chosen, applied, and gone. **This round has no migration.**

## §1 The definition

**One dialog, "החלה על שולחנות נוספים", opened by a button from each of the four entries.** It always reads the same three steps:

1. **מאיפה בוחרים** — the pool: כל השולחנות / אותו סוג, plus שאר הבלוק when the source is one table of a block. Each option shows its count. (A third, שסימנתם, "the tables marked on the plan", was built and then removed on 2026-12-25, Ravid on EVE-166: no opener can be reached with more than one table marked, and the map does the picking.)
2. **באיזה דפוס** — five picture tiles inside that pool: כולם / זיגזג / לפי המספור / שורה כן־לא / טור כן־לא. Under them is one line saying what the pattern does and, for a two-half pattern, **איזה חצי**: "the half of table 12" or "the other half".
3. **בודקים על המפה** — a large map (≈480×340) with a key: the source, the tables that will get it, and the tables that stay. A click on a table adds it or takes it out, as today.

The footer names what happens: **"החלה על 14 שולחנות"**. Only the header and one footer row change with the caller:

| Caller | Header chips (what travels) | Footer row |
| --- | --- | --- |
| Whole table | items summary · chair · set | מה שכבר עליהם: מחליפים / מוסיפים |
| Chair | the chair | "רק הכיסא מתחלף" (a note, no choice) |
| Place setting | the set · pieces | שולחן שכבר יש עליו סט: מחליפים / משאירים את שלו |
| Item | the item · its shade | — (two shades live in step 2, see below) |

**Two shades for an item:** when the pattern has two halves, step 2 gets "והחצי השני: נשאר כמו שהוא / מקבל גוון אחר" with the shade swatches. "Another shade" lights **both** halves, the other one in the second shade, and the button says "15 ורוד, 16 שמנת". This replaces today's separate "גוונים" block and its own "לסירוגין לפי" split: the pattern IS the split.

## §2 Data model

Nothing is stored. The one new pure function, in `lib/studio/table-patterns.ts`:

| Name | Type | Meaning |
| --- | --- | --- |
| `TableScope` | `"all" \| "type" \| "block"` | step 1 (block is answered by the caller, as today; "selected" removed with שסימנתם, EVE-166) |
| `TableRhythm` | `"all" \| "checker" \| "alternate" \| "rows" \| "columns"` | step 2 |
| `scopedPattern(tables, scope, rhythm, { sourceId, invert })` | `{ same: string[]; other: string[] }` | the pool filtered by scope, then the rhythm **read on that pool**. `same` = the source's half (or `invert`'s), `other` = the rest of the pool; for "all", `other` is empty |

`patternTables` stays, and `scopedPattern` is built on it (it runs `patternTables` on the filtered pool). `PatternGroup` (`{ keys, variantId? }`) stays the dialog's `onApply` contract, so `applyItemTo` and `applyDressingFrom` keep their signatures.

## §3 Behaviour per surface

- **Studio, design pass:** the table, block, dressing-bar, item and setting entries each show ONE outline button (`החלת העיצוב / הכיסא / הסט / הפריט על שולחנות נוספים…`) where the inline picker sat. The group summary stays "החלה על שולחנות".
- **Studio, hall pass:** only the chair entry, as today.
- **The dialog** is `ModalFrame` (a top-layer `<dialog>`, its own ✕ via `CloseButton`, Escape closes). Hand picks clear when the scope, the pattern or the half changes (DECIDE 5 of 2026-11-21 still holds).
- **Undo:** one apply is one `batch()`, as today. Two shades are one batch.
- **Print, 3D, quote, packing, client:** unchanged. They read what was applied, not how.

## §4 Checks

- `check:table-patterns` gains `scopedPattern`: the scope filters before the rhythm, `same` ∪ `other` = the pool, "all" gives no `other`, and an empty pool gives nothing.
- `npm run typecheck`, `npm run lint`, `npm run checks table` (patterns, chairs, place-settings).
- Headless (`headless-browser-check` skill): open each of the four entries on a seeded plan, pick type + zig-zag, and see the count on the button match the lit map; apply and count the tables changed.

## §5 Build order

1. `scopedPattern` + its checks. Pure, ships nothing visible.
2. `ApplyTablesDialog` (steps, tiles, map, kinds) replaces `TablePatternPicker` for the whole table, the block, the dressing bar and the chair. Each entry becomes a button.
3. The item: two shades folded into step 2.
4. The place setting: its own entry and `applySettingTo`.
5. Rule file + decisions entry; headless pass.

## §6 DECIDEs (taken unless Ravid says otherwise)

1. **The pattern is read on the pool, not on the room.** "Same type, zig-zag" alternates among the round tables only, so no two round neighbours match even with a knights' table between them. The map shows the result before the press.
2. **"שאר הבלוק" is a fourth pool option** in step 1, shown only for a block member. With it, step 2 is disabled ("all of the block's other tables").
3. **"שסימנתם" is read when the dialog opens.** Picking more tables happens on the map, not on the plan behind it. (Superseded 2026-12-25: שסימנתם removed, EVE-166.)
4. **The source is never a target and is drawn filled**, as today. The count excludes it.
5. **The "add" rules do not change:** a chair travels with "מוסיפים" only when the source names one (`patternChair`), and a set only onto a table without one (`carrySetting`). The header chips show only what WILL travel under the current choice.
6. **No new copy for an empty result:** the button reads "אין שולחנות בדפוס הזה" and is disabled, as today.

## §7 Questions for Ravid

1. **Where it opens.** 1a: a dialog (≈620 wide), opened by one button in each entry (boards 7–11). **Recommended**, because the map can be big enough to read and the panel stays short. 1b: keep it inline in the panel, restyled into three steps.
2. **Step 1 × step 2.** 2a: they combine, so "same type" + "zig-zag" is possible (boards 8, 10). **Recommended**, because that is what splitting them into two steps means. 2b: one list split into two rows for looks only, one choice in all.
3. **Two shades on an item.** 3a: the pattern's other half takes the second shade (board 11). **Recommended**, because it is one idea instead of two splits. 3b: keep today's separate "גוונים" block.
4. **What travels with a whole table.** 4a: read-only chips in the header (board 8). **Recommended**, because it keeps today's rule and adds no choices. 4b: a checkbox per chip, to leave the chair or the set behind.
5. **The place setting's own entry.** 5a: yes, under "סט כלי שולחן" (boards 7, 10). **Recommended**, because it works the way the chair already does. 5b: no, the set travels only with the whole table.
6. **The footer.** 6a: the buttons on the left, like the item editor and the 3D export after your move. **Recommended**, to match your last two dialogs. 6b: on the right (the boards and `ModalFrame`'s default).
