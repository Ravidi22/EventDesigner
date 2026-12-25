# The דפוס dialog (EVE-148) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the inline "which tables" picker with one three-step dialog (pool → pattern → map) that the whole table, the chair, the place setting and a single item all open.

**Architecture:** A pure `scopedPattern` in `lib/studio/table-patterns.ts` answers "which tables, which half". A new `ApplyTablesDialog` (a `ModalFrame`) draws the three steps from it and hands back `PatternGroup[]`, the contract the existing `applyItemTo`/`applyDressingFrom` already take. studio-screen owns ONE dialog state, and each entry renders a button that sets it.

**Tech Stack:** Next.js 16.5 / React 19 client components, Tailwind tokens, `tsx` self-checks.

**Spec:** `docs/superpowers/specs/2026-12-24-apply-tables-dialog-design.md`. **Blocked on its §7 answers.** The tasks below assume every recommended answer (1a 2a 3a 4a 5a 6a); a different answer changes Tasks 2–4 as noted in each.

**Since built (2026-12-25, EVE-166):** the "שסימנתם" pool below was removed (Ravid: the map does the picking), and with it `TableScope`'s "selected", `scopedPattern`'s `selectedIds` and the dialog's `selectedTableIds`. The plan is kept as it was written.

## Global Constraints

- RTL-first: logical properties only (`ms-*`, `me-*`, `start`, `end`); arrow keys in the tile grid follow RTL (→ = previous).
- Copy never guesses gender (plural imperative: "בוחרים", "בודקים").
- Every popup has `components/close-button.tsx`; the dialog is `components/modal-frame.tsx` (`MODAL_CLASS`, `ModalHeader`, `ModalFooter actions="end"` for 6a).
- Toggles wear `segmentClass`/`Segmented`; no filled violet chip.
- A block is ONE unit to every pattern (`patternUnits`, `unitOf`); the source is never a target.
- One apply = one `batch()` = one undo entry.
- No server action and no migration in this round.

## Review Focus

1. **A plan of one table (only the source):** every pool is empty → the button is disabled with "אין שולחנות בדפוס הזה". Pinned in Task 1 (empty pool) and Task 2's headless step.
2. **The source outside the pool** ("שסימנתם" without the source selected): the half is still read from the source, not from the first selected table. Pinned in Task 1.
3. **A block member as source with "שאר הבלוק":** step 2 is disabled and the button counts tables (not units). Pinned in Task 2's headless step.
4. **Two shades, then the pattern switched to "כולם":** the shade row disappears and the apply is ONE group (no stale second shade). Pinned in Task 3.
5. **Setting "משאירים את שלו" onto tables that all have a set:** nothing to do → a hint, no empty batch. Pinned in Task 4.

---

### Task 1: `scopedPattern`, the pool before the rhythm

**Files:**
- Modify: `lib/studio/table-patterns.ts`
- Test: `lib/studio/table-patterns.check.ts` (`npm run check:table-patterns`)

**Interfaces:**
- Produces:
  ```ts
  export type TableScope = "all" | "type" | "selected";
  export type TableRhythm = "all" | "checker" | "alternate" | "rows" | "columns";
  export const RHYTHM_LABEL: Record<TableRhythm, string>; // כולם / זיגזג / לפי המספור / שורה כן־לא / טור כן־לא
  export const RHYTHM_HINT: Record<TableRhythm, string>;  // the hints of PATTERN_HINT for the same five
  export function scopedPattern(
    tables: PatternTable[], scope: TableScope, rhythm: TableRhythm,
    opts: { sourceId: string; selectedIds?: string[]; invert?: boolean },
  ): { same: string[]; other: string[] };
  ```
  (The block pool is the caller's, as `"block"` is today.)

- [ ] **Step 1: Write the failing checks** in `table-patterns.check.ts`, on the existing 4×3 `grid` (column 3 is "מלבן"). Assert exactly:
  - `scopedPattern(grid, "all", "all", { sourceId: "00" })` → `same.length === 12`, `other.length === 0`.
  - `scopedPattern(grid, "type", "checker", { sourceId: "00" })`: `same` ∪ `other` is the 9 "עגול" ids, they don't share an id, `same` contains "00", and no id from column 3 appears.
  - Rows read on the pool: `scopedPattern(grid, "type", "columns", { sourceId: "00" }).same` is `["00","10","20","02","12","22"]` (columns 0 and 2 among the rounds).
  - `invert: true` swaps `same` and `other`.
  - `scopedPattern(grid, "selected", "checker", { sourceId: "00", selectedIds: ["01","02","11"] })`: the half is the source's: `same` = the selected ids whose checker parity equals "00"'s (`["02","11"]`), `other` = `["01"]`.
  - `scopedPattern([], "all", "checker", { sourceId: "x" })` → both empty.

- [ ] **Step 2: Run** `npm run check:table-patterns`. Expected: FAIL, `scopedPattern` is not exported.

- [ ] **Step 3: Implement** `scopedPattern`: filter the pool (`type` = the source's type, `selected` = `selectedIds`), then run the rhythm on `pool ∪ {source}` so its half is the source's, and drop the source from the result only if it was not in the pool. `same` = `patternTables(poolWithSource, rhythm, { sourceId, invert })` ∩ pool; `other` = pool − `same`; for "all", `same` = pool.

- [ ] **Step 4: Run** `npm run check:table-patterns`. Expected: no output, exit 0.

- [ ] **Step 5: Commit** `feat(studio): scopedPattern — the pool, then the rhythm read on it (EVE-148)`.

---

### Task 2: `ApplyTablesDialog` for the whole table and the chair

**Files:**
- Create: `app/(app)/studio/apply-tables-dialog.tsx` (the dialog, the three steps, the footer per kind)
- Create: `app/(app)/studio/pattern-map.tsx` (the room map, lifted from `table-pattern-picker.tsx` lines 127–251, sized `h-[340px]`, with a key below it)
- Create: `app/(app)/studio/rhythm-tiles.tsx` (five picture tiles; the drawings follow board 4's 4×3 squares, "לפי המספור" as numbered dots)
- Modify: `app/(app)/studio/studio-screen.tsx` (`renderPattern`, `renderChairPattern` → a button; one `applyDialog` state; the dialog mounted once)
- Modify: `app/(app)/studio/inspector.tsx:3100-3104` (the chair's `Popover` becomes the button `chairPattern` returns; drop `done`)
- Delete: `app/(app)/studio/table-pattern-picker.tsx` (move `PatternGroup` and `patternTablesOf` into `apply-tables-dialog.tsx`)

**Interfaces:**
- Consumes: Task 1's `scopedPattern`, `TableScope`, `TableRhythm`, `RHYTHM_LABEL`, `RHYTHM_HINT`.
- Produces:
  ```ts
  export interface PatternGroup { keys: string[]; variantId?: string }
  export type ApplyWhat =
    | { kind: "table"; travels: { label: string; icon: "table" | "chair" | "setting" }[] }
    | { kind: "chair"; name: string }
    | { kind: "setting"; name: string; pieces: number }
    | { kind: "item"; name: string; variantId: string; shades: { id: string; name: string; swatch?: string }[] };
  export function ApplyTablesDialog(props: {
    open: boolean; onClose: () => void;
    tables: DesignTable[]; units: DressUnit[]; sourceId: string; noBlockMates?: boolean;
    selectedTableIds: string[]; what: ApplyWhat;
    onApply: (groups: PatternGroup[], mode: "add" | "replace", inBlock: boolean) => void;
  }): ReactNode;
  export function ApplyTablesButton(props: { label: string; onOpen: () => void }): ReactNode; // outline, size sm, w-full, LayoutGrid icon
  ```
  studio-screen: `const [applyDialog, setApplyDialog] = useState<{ sourceId: string; placementId?: string; asBlock?: boolean; what: ApplyWhat["kind"] } | null>(null)`. The dialog's `what` is built from `doc` at render, so it never shows stale names.

- [ ] **Step 1: Build the dialog** per spec §1 and boards 8–9: header = title "החלת {העיצוב|הכיסא|הסט|הפריט} של שולחן {n} על שולחנות נוספים" + chips; step 1 = three `aria-pressed` buttons with counts (`scopedPattern(rows, scope, "all", …).same.length`, the source excluded), plus "שאר הבלוק" when the source has block-mates; step 2 = `RhythmTiles` + the hint well + the "איזה חצי" `Segmented` (labels "החצי של שולחן {n}" / "החצי השני") for a two-half rhythm; step 2 disabled under "שאר הבלוק"; step 3 = `PatternMap` with hand picks (`withHandPicks`/`toggleHandPick`, cleared on any scope/rhythm/half change). Footer per kind: table → `Segmented` "מה שכבר על השולחנות האלה" מחליפים/מוסיפים + the chips recomputed with `patternChair`/`carrySetting` for the chosen mode (DECIDE 5); chair → the note "רק הכיסא מתחלף — המפות, הכלים והסט נשארים". Button: `החלה על {noun}` (the existing `noun` wording), disabled at 0. Footer `ModalFooter actions="end"` (6a; "start" if he answers 6b).

- [ ] **Step 2: Wire it.** `renderPattern(sourceTableId, placementId?, asBlock?)` now returns `<ApplyTablesButton label=… onOpen={() => setApplyDialog({...})} />`; `renderChairPattern(sourceTableId)` likewise with `what: "chair"`. The mounted dialog calls the same `applyDressingFrom` / chair body as today, then `setApplyDialog(null)`. The `inspectorProps` callbacks stay stable (`useCallback` on `setApplyDialog` wrappers).

- [ ] **Step 3: Verify** `npm run typecheck && npm run lint && npm run checks table`. Expected: all pass.

- [ ] **Step 4: Headless check** (`headless-browser-check` skill), on a plan of 30 rounds + 2 rectangles: table 12's "דפוס" → the button → "אותו סוג" + "זיגזג" → the button reads "החלה על 14 שולחנות" and 14 tables are lit → apply → 14 tables changed, one undo restores all. A block member → "שאר הבלוק" → step 2 disabled. A plan with ONE table → the button reads "אין שולחנות בדפוס הזה", disabled. The chair from the ישיבה row, in the hall pass too.

- [ ] **Step 5: Commit** `feat(studio): the דפוס dialog — pool, pattern, map — for the table and the chair (EVE-148)`.

---

### Task 3: The item, with the second shade in step 2

**Files:**
- Modify: `app/(app)/studio/apply-tables-dialog.tsx`
- Modify: `app/(app)/studio/studio-screen.tsx` (`what: "item"` for `renderPattern(t, p)` and the hung-over-table entry)

**Interfaces:**
- Consumes: Task 2's `ApplyWhat` `item` kind; `applyItemTo(placementId, groups, inBlock)` unchanged.

- [ ] **Step 1: Build** per board 11: for a two-half rhythm and `shades.length >= 2`, a row "והחצי השני" `Segmented` נשאר כמו שהוא / מקבל גוון אחר, and with the second choice the `SwatchPicker` of the other shades (default the first that is not the source's). Groups: `[{ keys: same − source, variantId }, { keys: other, variantId: second }]`, without empty groups; a hand-added table goes to the group of the half it lies in. The map fills each half with its swatch, and the key names both shades. The button says `החלה על {n} שולחנות · {a} {shadeA}, {b} {shadeB}`. A rhythm with no halves hides the row and sends ONE group (Review Focus 4).
- [ ] **Step 2: Delete** the old "גוונים" / "לסירוגין לפי" state (`alternating`, `split`).
- [ ] **Step 3: Verify** typecheck + lint, then headless: a napkin on table 12 → זיגזג → מקבל גוון אחר → שמנת → "15 ורוד, 16 שמנת" → apply → the two shades land on alternating tables in one undo; switch back to כולם before applying → one shade only.
- [ ] **Step 4: Commit** `feat(studio): an item's second shade is the pattern's other half (EVE-148)`.

---

### Task 4: The place setting's own entry

**Files:**
- Modify: `app/(app)/studio/place-setting-group.tsx` (`PlaceSettingPanel.applyButton?: ReactNode`, rendered under the tiles when the table has a set)
- Modify: `app/(app)/studio/studio-screen.tsx` (`applySettingTo`, `what: "setting"`, the button into the panel)
- Modify: `app/(app)/studio/apply-tables-dialog.tsx` (the setting footer)

**Interfaces:**
- Consumes: `carrySetting({ setting }, ids, mode, doc.tables)` and `unitSetting(doc.tables, ids)` (lib/place-settings), `targetUnits`.
- Produces: `applySettingTo(sourceTableId: string, groups: PatternGroup[], mode: "add" | "replace", inBlock: boolean): void` in studio-screen. It reads the unit's setting, makes one `carrySetting` action over the target ids (never the source's own unit), `act()`s it, and shows the hint `הסט הוחל על {tablesWord(n)}`; when `carrySetting` returns null it shows `לכל השולחנות האלה כבר יש סט` and writes nothing.

- [ ] **Step 1: Build** the footer per board 10: `Segmented` "שולחן שכבר יש עליו סט" מחליפים (replace) / משאירים את שלו (add); the header chip is `סט ״{name}״ · {pieces} חלקים`.
- [ ] **Step 2: Wire** `applySettingTo` and the button `החלת הסט על שולחנות נוספים…`, in both the table and the block "סט כלי שולחן" group, in the design pass only.
- [ ] **Step 3: Verify** `npm run typecheck && npm run checks place-settings table`, then headless: set "קלאסי זהב" on table 12 → אותו סוג + שורה כן־לא → 11 tables get the set at their own seat count; repeat with משאירים את שלו → the hint, no undo entry.
- [ ] **Step 4: Commit** `feat(studio): the place setting applies to other tables on its own (EVE-148)`.

---

### Task 5: Rules, decisions, PR

**Files:**
- Modify: `.claude/rules/studio-sketch.md` (the "Apply to tables in a pattern" line: ONE dialog, `ApplyTablesDialog`, four kinds, pool then rhythm, `scopedPattern`; keep under 12 KB, `npm run check:context-budget`)
- Modify: `.claude/rules/place-settings.md` (a set has its own apply, `applySettingTo`)
- Modify: `docs/decisions/studio-sketch.md` (the long entry under the same title: the history from the 8-button panel, the §6 DECIDEs, Ravid's §7 answers)

- [ ] **Step 1:** Write the three, then `npm run checks` (all) and `npm run typecheck`.
- [ ] **Step 2:** Commit `docs: the דפוס dialog's rules (EVE-148)`, then follow `shipping-a-round` (push, PR to master, CI green) and `jira-eve-workflow` (EVE-148 → In Review with the PR link).
