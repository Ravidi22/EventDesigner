# Part shapes — Plan 8: the library (saved shapes and finishes)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Commit after every task. A task is done only when its checks are green.

**Goal:** a business saves a shape or a finish it made once and uses it again on any item. The library holds four kinds of thing:
- **a part's shape:** a turned outline, an arm's line, a seat's or back's cut, a shade's shell, a strand of stones;
- **a finish:** colour, material, shine, pattern, relief;
- **a drawn stone:** "אבן משלכם";
- **a free shape:** a shape drawn on the plan or the front.

"שמירה בספרייה" saves one. "שמורות" / "מהספרייה שלכם" offers it again wherever it fits. Using it COPIES it into the item, so changing or deleting the library entry never changes an item that already used it.

**Architecture:**
- **One table, `library_items`, per organisation.** Columns: `kind`, `name`, `data` jsonb. It is read and written only through `lib/catalog/library-actions.ts` (`"use server"`). It is not `studio_settings`: that row is rewritten whole on every save, and copies go stale (the `doc_style` lesson, spec 2026-11-29 §2.9).
- **What is stored is GEOMETRY, never a gallery key.**
  - Each part has its own gallery, so "pear" means one shape on a candlestick's body and nothing on a lamp's stem.
  - Saving therefore resolves the part's form to its points: a turned outline's `profile`, a rod's `path` + curves, a cut's `outline` + openings, a shell's `profile` + sides.
  - Those points are FRACTIONS of the part's own envelope (Plans 1–5), so they fit any part of the same construction kind, at any size.
- **Using a saved shape goes through the same cleaner a save goes through.** `formFromLibrary` builds the target part's form and runs it through `cleanForms(kind, {[key]: form})`. A saved shape is offered on a part only when the cleaned result still holds its geometry. So a part never offers what does nothing (the `check:part-fields` rule).
- **Absent = the same item.** Nothing here touches the build: `check:item-parity` stays at its count, `0 failed, 0 moved`, after every task. No row changes.

**Tech Stack:** TypeScript, Next.js 16.5 (React 19, React Compiler), Drizzle + Postgres (Neon), `tsx` self-checks.

**Spec:**
- [docs/superpowers/specs/2026-12-08-part-shapes-design.md](../specs/2026-12-08-part-shapes-design.md):
  - §2 — "`library_items` … gains `kind = 'form'` with its part kind; **copied into the row** when used, never linked";
  - §5 step 8 — "The library of forms (save / pick). **Plan 8.**";
  - DECIDEs 5 ("+ חלק" offers … the library), 12 (copied, never linked), 16 (drawn shapes stay, as "צורה חופשית").
- [docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md](../specs/2026-11-29-item-editor-parts-and-finishes-design.md) §2.9 and DECIDE 18:
  - `library_items` with `kind 'finish' | 'stone' | 'shape'`, per organisation (studio or supplier);
  - saved from "שמירת הגימור", "שמירת האבן", "שמירת החלק";
  - offered at the top of every finish picker, stone picker and the "+ חלק" list;
  - copied into the row when used;
  - actions in `lib/catalog/library-actions.ts`, an isolation case, `lib/account/tables.ts` (export: yes; erase: with the org), a generated migration.
- **Board S5b:** "הוספת חלק" → "מהספרייה שלכם". **Board B4:** "שמירה גם בספרייה" in the stone dialog. Plan 4 C8 deferred that switch to this plan.

**Numbering:** earlier plans called this library "Plan 7" (Plan 4 C8, Plan 6 S5b). Ravid named the lamp/chair/vase round Plan 7, so the library is Plan 8 (as Plan 7's "Numbering" note says).

**Branch:**
- `feat/2026-12-18-part-shapes-8-library`, worktree `.claude/worktrees/ps8`, off master at 72a04d40. Plans 1–7 are all merged, so nothing stacks.
- **Migration number:** open PRs #79 and #84 both carry a `0038`. Generate this plan's migration when Task 2 is built. Regenerate it after whichever of them merges first; never hand-edit a number (see the `shipping-a-round` skill).
- **Production must be migrated before merge** (`npm run db:migrate:prod`, Ravid). Ravid merges.

---

## What exists — the census (2026-12-18, master 72a04d40)

### Storage

- **No library table.**
  - `PartForm` has no `libraryId` in use. `cleanForms` drops a stray one (`part-forms.check.ts:90`).
  - `lib/catalog/flower-library/` is a CODE library of plants, not saved items.
- **The pattern to copy is saved sketches** (`sketch_templates`, `lib/studio/sketch-actions.ts`):
  - an org-scoped table with a name and a jsonb;
  - actions that start with `currentOrg()`, check ids with a UUID test, cap the count (`MAX_SKETCHES`) and return the fresh list;
  - an isolation case per action (`lib/db/isolation/cases/studio.ts`);
  - a fixture row (`fixture.ts` `sketchTemplateId`);
  - `ACCOUNT_TABLES.sketch_templates: org()` and its place in `ERASE_ORDER`.
- **Who edits the catalog:**
  - `ROLE_CAPABILITIES[role].catalog` (lib/team/types.ts): owner and designer yes, crew no.
  - `saveProduct` checks only `currentOrg()`; the UI hides the catalog from crew.
  - The library's WRITES check the capability on the server (ruling L9).
- **Files inside a look:**
  - A finish's `image` pattern (a fabric photo) and a shape's `textureImage` are uploaded files.
  - `lib/catalog/appearance-files.ts` keeps only URLs this org owns (`ownedFileUrl`). Its `mapFinish` and `mapTexture` are module-private today.
  - **No code deletes an appearance file when a row stops naming it.** So a library entry naming the same URL is safe while rows use it, and the reverse holds too.

### The editor's places a saved thing would go (app/(app)/catalog/)

| What | Card / component | How it writes today |
|---|---|---|
| a turned part | `editor/part-form-card.tsx` `PartFormCard` — tiles: "לפי הציור", the gallery, "משלכם" | `onPick(form \| null)` → `setForm` (appearance-modal.tsx 527), one `hist.set` |
| a rod (arm, leg, handle) | `editor/rod-form-card.tsx` `RodFormCard` | `onPick(form \| null)` |
| a cut (seat, back, back fill) | `editor/cut-form-card.tsx` `CutFormCard` | `onChange(next): CutTake` |
| a shell | `editor/shell-form-card.tsx` `ShellFormCard` | `onChange(form \| null)` |
| a strand | `editor/strand-card.tsx` `StrandCard` → `StonePicker` ("שמורות" = the ROW's drawn stones) → `StoneDialog` | `setStrand`, `setStones` (appearance-modal.tsx 593–627); a row holds ≤ `CUSTOM_STONES_MAX` 24 drawn stones |
| a finish | `editor/finish-card.tsx` `FinishCard`: on a part (`partCard`, 466) and on a drawn shape (`shapeCard`, 1160) | `onChange(patch, gesture)` → `patchFinish` / `patchShapeFinish` at the level edited (all shades or one) |
| a free shape | `editor/shape-panel.tsx` `ShapePanel`; "+ חלק" is `AddPartMenu` + `AddPartTiles` (`editor/add-part.tsx`, appearance-modal.tsx 1939) | `withShapes` |

- **Which part keys take which family:**
  - `formOf(kind, key)` gives turned / rod / cut / shell.
  - `takesStrand` marks a chandelier's crystal and a candlestick's drops, which are strands.
  - `takesSection` marks a vase's rim: a section, tiles only, no drawn outline. It can neither be saved nor take a saved shape.
- **A ShapePart has no cleaner on save.** Rows store `appearance.parts` as sent. A saved free shape is therefore cleaned by this plan's own structural cleaner (Task 7).
- **Rule file budget:** `.claude/rules/catalog-shapes-and-editor.md` is at exactly 12,000 bytes. This plan writes its rules in a NEW rule file, `.claude/rules/catalog-library.md` (Task 8).

---

## Questions for Ravid

**Answered 2026-12-18: Ravid took every recommended answer — 1a 2a 3a 4a 5a 6a — and subagent-driven execution.**

Each question has a recommended answer (a). Answer like "1a 2a 3a 4a 5a 6a", or pick another letter.

**Q1. What goes in the library?**
- **(a, recommended)** All four:
  - a part's shape, with a strand's own drawn stones travelling inside it;
  - finishes;
  - drawn stones;
  - free shapes, offered in "+ חלק" → "מהספרייה שלכם" (board S5b).

  This is what both specs promised, and Plan 4 C8 is waiting on the stone switch.
- **(b)** Part shapes and finishes only. Stones and free shapes come later. That drops Tasks 6 and 7, about a third of the UI work.

**Q2. Where is a saved part shape offered?**
- **(a, recommended)** On EVERY part of the same construction kind, on any product, wherever it cleans to something.
  - Example: a candlestick body's outline is offered on a lamp's stem, a chandelier's column and a vase's body.
  - Outlines are fractions of the part's own size, so they fit; the designer decides whether it looks right, and Ctrl+Z undoes it.
- **(b)** Only on the same part of the same kind of product (a candlestick's body → candlestick bodies). Safer, but a supplier who draws one baluster cannot put it on its lamps.

**Q3. What does a saved finish carry, and what does using it do?**
- **(a, recommended)** It saves what the card's sample SHOWS: the resolved finish, inherited fields included. Using it REPLACES that level's own finish with it, keeping only the fields the part offers.
  - So it looks the same on the new part as it did in the sample.
  - It is one undo step, and it applies at the level being edited: all shades, or one shade.
- **(b)** It saves only the fields stated at that level, and merges them into the target's. It is smaller, but a "gold, satin" picked from a part that inherited its gold saves just "satin".

**Q4. Where are saved things renamed and deleted?**
- **(a, recommended)** Every "שמורות" section has a "…" menu with "ניהול הספרייה". That opens one shared dialog listing that kind's saved things, with rename and delete.
  - Deleting asks first: "למחוק את ״X״ מהספרייה? פריטים שכבר השתמשו בו לא ישתנו."
  - There is no separate library page this round.
- **(b)** A "ספרייה" tab in /catalog. That is a whole screen with its own design, for a list that is short at first.

**Q5. Who may save and delete?**
- **(a, recommended)** Whoever may edit the catalog (owner and designer), checked on the server. Every member of the business sees the library.
- **(b)** The owner alone.

**Q6. How many?**
- **(a, recommended)** Up to 400 saved things per business, all kinds together. A name is up to 60 characters. One entry's data is up to 64 KB.
  - The limit refuses with "הספרייה מלאה — אפשר עד 400 פריטים שמורים".
- **(b)** Another number.

---

## Rulings (taken here; each says what it costs if wrong)

- **L1. Stored geometry, never a gallery key** (see Architecture).
  - **Why:** gallery keys are per (kind, part).
  - **Cost if wrong:** none for the build. A saved tile is drawn from its points, never from a gallery.
- **L2. A library pick becomes the part's OWN drawing.**
  - The tree and the card say "משלכם · 11 נקודות", as if drawn here; "מהספרייה" is not remembered.
  - **Why:** DECIDE 12 says copied, never linked. A stored name would go stale when the entry is renamed or deleted.
  - **Cost if wrong:** a designer cannot see later which entry a part came from. A `libraryName` field could be added later without a migration.
- **L3. A saved part shape keeps every field of its family:**
  - a rod's section, thickness and ornament;
  - a cut's thickness, edge and openings;
  - a shell's sides, pleats, ends and wall.

  The TARGET's cleaner keeps what that part offers (`shellFieldsOf`, `takesOutline`, …) and drops the rest.
  - **Cost if wrong:** a lampshade's wall saved and dropped on a candlestick guard (which offers no wall) silently loses its wall. That is the cleaner's existing rule.
- **L4. A strand travels with the drawn stones it hangs.**
  - Using it copies each one into the row under a fresh id, with `customId`s remapped.
  - A stone identical to one the row already has (same outline, thickness, facet, hang) reuses the row's.
  - It is refused, with the stone dialog's own words "אפשר עד 24 אבנים משלכם בפריט", when the row would pass `CUSTOM_STONES_MAX`.
- **L5. A saved drawn stone** is the `CustomStone` without its id.
  - The stone picker's "שמורות" lists the row's own stones first, then the library's (each wearing "מהספרייה").
  - Picking a library stone copies it into the row (L4's reuse rule), then picks it.
- **L6. A saved free shape** keeps its geometry, body, finish (all shades), plane, rotation and size.
  - It drops `id`, `x`, `y`, `pin` and `shadeFinishes`: shade ids are this row's, and a pin is against this row's first shape.
  - "+ חלק" adds it as the LAST shape, centred on the item's drawn box (`drawnBounds`), selected, as one `hist.set`.
- **L7. Files.**
  - A library entry keeps only URLs the org owns (`ownedFileUrl`), on save and on read.
  - Deleting a library entry NEVER deletes a file: rows that used it name the same URL.
  - A marketplace copy of a row is unchanged; the row already holds its copies (DECIDE 12).
- **L8. The editor reads the library once when it opens.**
  - `useLibrary()` keeps the list in state, and every write returns the fresh list (the `useCatalog` pattern).
  - A failed read shows the cards without "שמורות", and the save buttons answer "הספרייה לא זמינה כרגע". The editor never blocks on it.
- **L9. Authorization.**
  - Reads use `currentOrg()`.
  - Writes use `currentActor()` and throw unless `ROLE_CAPABILITIES[role].catalog` (an authorization failure THROWS, by the project rule).
  - A bad name, a full library or data that cleans to nothing returns `{ error }`.
- **L10. Not on the build sheet, the quote, the outputs or the client's 3D.** A library is a designer's tool. The items it made already show their shapes everywhere.

---

## Global Constraints

- Hebrew, RTL. Logical properties only (`ms-*`, `me-*`, `start`, `end`). Copy never guesses a person's gender. Plural imperative ("שמרו", "בחרו").
- Every export of a `"use server"` module is a public POST endpoint: validate everything; `{ error }` for what a person can fix; throw for authorization.
- Schema change = `schema.ts` → `npm run db:generate` → commit the `.sql`, its snapshot and `drizzle/meta/_journal.json` together. Never `db:push`. New table → `lib/account/tables.ts` (`check:account-tables`) and `ERASE_ORDER`.
- Every new action gets a case in `lib/db/isolation/cases/` (`npm run db:verify:isolation`, on the `local-postgres` skill's throwaway database).
- New self-checks are `*.check.ts` files with their own `check:*` script, never an inline `isMain` block (`check:check-files`).
- UI: `components/menu.tsx` for "…"; deletes through `components/confirm-dialog.tsx` (ביטול first); a new icon-only control wears `components/tooltip.tsx`, never `title=`; tiles are `ShapeTile`; modals use `components/modal-frame.tsx`.
- **Parity:** `npm run check:item-parity` shows the same scene count, `0 failed, 0 moved`, without rewriting the baseline, after every task.
- No formatter (`npx prettier` rewrites whole files here); files are LF.
- Verify before done: `npm run typecheck`, `npm run lint`, `npm run checks`.

## Review Focus

1. **A saved shape whose target part cleans it to nothing.** Example: a turned outline on a vase's rim (a section), or a shell with sides on a guard that takes no sides but keeps its outline. The tile must not be offered when the geometry is gone. When only an optional field is lost, it is offered and the rest applies. Pinned in Task 3 (`formFromLibrary` on `vase`/`rim` → null; on a guard → outline kept, sides dropped).
2. **A strand picked into a row that already holds 23 drawn stones and needs 2 more.** It must refuse with the stone limit's words and change nothing. It must never write half the stones. Pinned in Task 3.
3. **Two tabs: one deletes an entry while the other still shows it and picks it.** The pick works: the editor holds the data, and the copy needs nothing from the server. A rename or delete on the stale entry answers with the fresh list, without an error. Pinned in Task 2's `db:verify:library` (unknown id → the list) and Task 4's hook (`remove` adopts the list it gets back).
4. **A finish with a fabric photo saved by one business, and its JSON replayed by another business's browser.** The URL is dropped on save, because it is not owned. Pinned in Task 2's `db:verify:library`.
5. **A crew member's browser calling `saveLibraryItem` directly.** It must throw, and an owner's identical call must work. Pinned in Task 2's `db:verify:library`.

---

## Task 1: The library's data — types, finishes, stones, the cleaner

**Files:**
- Create: `lib/catalog/library.ts`, `lib/catalog/library.check.ts`
- Modify: `lib/catalog/appearance-files.ts` (export `mapFinishFile`, `mapTextureFile`: today's private `mapFinish` and `mapTexture`, renamed, behaviour unchanged), `package.json` (`"check:library": "tsx lib/catalog/library.check.ts"`)

**Interfaces:**
- Produces (all pure, no React, no I/O):
  ```ts
  export type LibraryKind = "finish" | "form" | "stone" | "shape";
  export type FormFamily = "turned" | "rod" | "cut" | "shell" | "strand";
  export type SavedShape = Omit<ShapePart, "id" | "x" | "y" | "pin" | "shadeFinishes">;
  export type LibraryData =
    | { kind: "finish"; finish: Finish }
    | { kind: "form"; family: FormFamily; form: PartForm; stones?: CustomStone[] }
    | { kind: "stone"; stone: Omit<CustomStone, "id"> }
    | { kind: "shape"; shape: SavedShape };
  export type LibraryItem = LibraryData & { id: string; name: string; createdAt: number };
  export const LIBRARY_MAX = 400;          // Q6
  export const LIBRARY_NAME_MAX = 60;
  export const LIBRARY_DATA_MAX = 65_536;  // bytes of JSON.stringify(data)
  export const LIBRARY_FULL = `הספרייה מלאה — אפשר עד ${LIBRARY_MAX} פריטים שמורים`;
  export function cleanLibraryName(raw: unknown): string | null;            // trimmed, ≤ 60, non-empty
  export function cleanLibraryData(raw: unknown): LibraryData | null;       // dispatches by kind
  export function mapLibraryFiles(data: LibraryData, f: (url: string) => string | null): LibraryData;
  export function finishToLibrary(resolved: Finish): Finish | null;         // cleanFinish
  export function finishForPart(saved: Finish, fields: readonly FinishField[]): Finish; // only offered fields
  export function stoneToLibrary(c: CustomStone): Omit<CustomStone, "id">;
  export function stoneFromLibrary(saved: Omit<CustomStone, "id">, row: readonly CustomStone[], mint: () => string):
    { stone: CustomStone; stones: CustomStone[] } | { problem: string };
  export const sameStone: (a: Omit<CustomStone, "id">, b: Omit<CustomStone, "id">) => boolean;
  ```
  In Task 1 `cleanLibraryData` handles `finish` and `stone`, and returns null for `form` and `shape`. Tasks 3 and 7 fill those branches.

- [ ] **Step 1: Write the failing check** `lib/catalog/library.check.ts`, the `assert(c, m)` style of the other checks:
  - `cleanLibraryName("  א  ")` → `"א"`; `""`, `"   "`, `7` → null; 70 characters → its first 60.
  - `cleanLibraryData({ kind: "finish", finish: { colour: "#C9A227", material: "brass", shine: "satin", junk: 1 } })` → `{ kind: "finish", finish: { colour: "#c9a227", material: "brass", shine: "satin" } }`.
  - `cleanLibraryData({ kind: "finish", finish: {} })` → null; `{ kind: "nope" }` → null; a string whose JSON is over `LIBRARY_DATA_MAX` → null.
  - `finishForPart({ colour: "#111111", relief: R, open: true }, ["colour", "material"])` → `{ colour: "#111111" }`.
  - `mapLibraryFiles` on a finish with `pattern: { kind: "image", url: "https://x/a.jpg", tileMm: 300, rotationDeg: 0 }` with `f = () => null` → the finish without `pattern`; with `f = (u) => u` → the same object (`===`).
  - `stoneFromLibrary(s, [], mint)` → `stones.length === 1` and `stone.id === mint`'s value. With `row` already holding a `sameStone` stone → that stone, and `stones` unchanged (`===`). With 24 different row stones → `{ problem: "אפשר עד 24 אבנים משלכם בפריט" }`.
  - `cleanLibraryData({ kind: "stone", stone })` keeps a valid drawn stone exactly (through `cleanCustomStones([{ ...stone, id: "x" }])`, id stripped) and drops a 1-point outline → null.
- [ ] **Step 2: Run it:** `npm run check:library` → FAIL (module missing).
- [ ] **Step 3: Implement `lib/catalog/library.ts`** with the signatures above:
  - finishes through `cleanFinish`;
  - stones through `cleanCustomStones`, the stone limit's words through the existing `CUSTOM_STONES_MAX` sentence;
  - files through the two newly exported mappers.

  Rename the two mappers in `appearance-files.ts` and update its internal callers; `check:appearance-files` must stay green unchanged.
- [ ] **Step 4: Run:** `npm run check:library && npm run check:appearance-files && npm run typecheck` → all PASS.
- [ ] **Step 5: Commit** — `feat(catalog): the library's data — finishes and stones (part shapes 8, Task 1)`.

## Task 2: The table, its actions, the account and the isolation case

**Files:**
- Modify: `lib/db/schema.ts`, `lib/account/tables.ts`, `lib/db/isolation/fixture.ts`, `lib/db/isolation/cases/studio.ts`
- Create: `drizzle/00NN_library_items.sql` + snapshot + journal (generated), `lib/catalog/library-actions.ts`, `lib/catalog/library-verify.ts`
- Modify: `package.json` (`"db:verify:library": "tsx lib/catalog/library-verify.ts"`)

**Interfaces:**
- Consumes: Task 1's `cleanLibraryName`, `cleanLibraryData`, `mapLibraryFiles`, `LIBRARY_MAX`, `LIBRARY_FULL`, `LibraryItem`, `LibraryKind`.
- Produces (`"use server"`):
  ```ts
  export async function fetchLibrary(): Promise<LibraryItem[]>;                       // newest first, all kinds
  export async function saveLibraryItem(input: { name: unknown; data: unknown }): Promise<LibraryItem[] | { error: string }>;
  export async function renameLibraryItem(id: unknown, name: unknown): Promise<LibraryItem[] | { error: string }>;
  export async function deleteLibraryItem(id: unknown): Promise<LibraryItem[]>;
  ```

- [ ] **Step 1: The table** in `schema.ts`, beside `sketchTemplates`, with a doc comment that gives the WHY (copied into a row when used, never linked; per organisation; not `studio_settings`):
  ```ts
  export const libraryItems = pgTable("library_items", {
    id: id(), organizationId: orgId(),
    kind: text("kind").$type<LibraryKind>().notNull(),
    name: text("name").notNull(),
    data: jsonb("data").$type<LibraryData>().notNull(),
    createdAt: created(), updatedAt: updated(),
  }, (t) => [index("library_items_org_kind_idx").on(t.organizationId, t.kind)]);
  ```
  Then run `npm run db:generate`; one new migration appears. Then `npm run db:migrate` on the `local-postgres` throwaway database.
- [ ] **Step 2: Account:**
  - `ACCOUNT_TABLES.library_items = org()`;
  - `"library_items"` goes in `ERASE_ORDER` beside `"sketch_templates"`.

  Run `npm run check:account-tables` → PASS.
- [ ] **Step 3: The actions** in `lib/catalog/library-actions.ts`, following `sketch-actions.ts` line by line where they match:
  - `fetchLibrary` maps `createdAt` to a number. Each row's `data` is run through `cleanLibraryData` and then `mapLibraryFiles(ownedFileUrl)` on READ as well; a row that cleans to null is left out.
  - `saveLibraryItem`:
    - checks the role (L9);
    - checks the name, else `{ error: "לפריט שמור צריך שם" }`;
    - cleans the data, else `{ error: "אי אפשר לשמור את זה בספרייה" }`;
    - checks the count, else `{ error: LIBRARY_FULL }`;
    - inserts with `kind: data.kind`, then returns `fetchLibrary()`.
  - `renameLibraryItem` checks the role and the uuid (else it throws), checks the name (`{ error }`), updates where `id` AND `organizationId`, and returns the list.
  - `deleteLibraryItem` checks the role and the uuid, deletes where `id` AND `organizationId`, and returns the list. It never removes a file (L7).
- [ ] **Step 4: Fixture.** In `fixture.ts`, after the saved sketch, save one library finish for A: `saveLibraryItem({ name: \`גימור ${TAG} ${M}\`, data: { kind: "finish", finish: { colour: "#c9a227" } } })`. Then:
  - add `libraryItemId` to the `Fixture` type;
  - add it to `required` and `expectRows` (`["library_items", libraryItemId!]`);
  - add it to the cleanup list beside `sketchTemplateId`.
- [ ] **Step 5: Cases** in `cases/studio.ts` under `// ── the library ──`:
  - `fetchLibrary` with no id (`control`: "takes no id: B's list must not hold A's item");
  - `saveLibraryItem` as B's owner (B saves its OWN entry, so `allow` nothing; the scan proves A's id is absent);
  - `renameLibraryItem(a.libraryItemId, "B")`;
  - `deleteLibraryItem(a.libraryItemId)` (runs last through `ENDS`).
- [ ] **Step 6: The role and limit check — `lib/catalog/library-verify.ts`, script `"db:verify:library"`.** The isolation harness only acts as OTHER businesses (`Actor` = studioB / supplierB / venueB / clientB), so A's own crew needs a script of its own. It runs on the `local-postgres` throwaway database:
  - It inserts one organisation with an owner and a crew person, the way `fixture.ts` inserts `person(…, "designer")`.
  - `actAsUserForScript(crew)`: `saveLibraryItem`, `renameLibraryItem` and `deleteLibraryItem` each THROW, and `fetchLibrary` works.
  - `actAsUserForScript(owner)`: a save works.
  - A finish whose image pattern names `https://<another org's file URL>` is stored WITHOUT the pattern (Review Focus 4).
  - `renameLibraryItem` and `deleteLibraryItem` on a random uuid return the list, not an error (Review Focus 3).
  - After `LIBRARY_MAX` rows are inserted directly, a save answers `{ error: LIBRARY_FULL }`.
  - It cleans up its organisation at the end, whatever happened.
- [ ] **Step 7: Run:**
  - `npm run db:verify:isolation` → every library case refused for B and working for A's control;
  - `npm run db:verify:library` → every line passes;
  - `npm run typecheck`, `npm run check:actions` → PASS.
- [ ] **Step 8: Commit** — `feat(catalog): library_items — table, actions, isolation (part shapes 8, Task 2)`.

## Task 3: A part's shape to and from the library

**Files:**
- Modify: `lib/catalog/library.ts`, `lib/catalog/library.check.ts`

**Interfaces:**
- Consumes: `formOf`, `takesStrand`, `takesSection`, `takesOutline`, `turnedProfileOf`, `rodPathOf`, `rodOrnamentOf`, `shellProfileOf`, `shellSidesOf`, `cutGallery`, `cleanForms` (lib/catalog/part-forms.ts); `cleanCustomStones` (stones.ts); Task 1's `stoneFromLibrary`, `sameStone`.
- Produces:
  ```ts
  export function formFamilyOf(kind: SymbolKind | undefined, key: PartKey): FormFamily | null;  // strand | section → null | formOf
  export function formToLibrary(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, row: readonly CustomStone[]):
    { family: FormFamily; form: PartForm; stones?: CustomStone[] } | null;
  export function formFromLibrary(kind: SymbolKind | undefined, key: PartKey,
    saved: Extract<LibraryData, { kind: "form" }>, row: readonly CustomStone[], mint: () => string):
    { form: PartForm; stones: CustomStone[] } | { problem: string } | null;   // null = not offered here
  export function formGeometry(form: PartForm, family: FormFamily): boolean;  // holds its family's geometry
  ```

- [ ] **Step 1: Extend the check** — for each family, one round trip on a real (kind, key), plus the refusals:
  - **turned:** `formToLibrary("candlestick", "body", { preset: <first turnedGallery key> })` → `{ family: "turned", form: { profile: <that preset's points> } }`, with no `preset`. `formFromLibrary("lamp", "stem", that)` → `form.profile` equal to it. `formFromLibrary("vase", "rim", that)` → null.
  - **rod:** `formToLibrary("chandelier", "arms", { preset: P, section: "rope", thickMm: [14, 8] })` → `path`/`edgeCurves` from `rodPathOf`, `section` and `thickMm` kept. `formFromLibrary("chair", "legs", …)` keeps the path.
  - **cut:** a chair back's preset with openings → `outline`, `edgeCurves`, `openings` resolved. Back on `"chair"`/`"seat"` → kept.
  - **shell:** a lampshade's tile with `sides: 6` → `profile` and `sides: 6`. Onto a candlestick's guards (whose `shellFieldsOf` has no `sides`) → profile kept, no `sides`.
  - **strand:** a chandelier crystal strand hanging one custom stone → `stones.length === 1`. Into a row of 23 different drawn stones: ok if the strand needs 1, `{ problem }` if it needs 2. Into a row already holding an identical stone → that row id reused, `stones` the same object.
  - **family mismatch:** a turned saved shape on a rod part → null.
  - `formToLibrary(kind, key, undefined, [])` → null. A rod form holding only `thickMm` (no preset, no drawn line) → null too: the line as built lives in the room, not in the form, so there is no geometry to save. **Ruling:** only a form with geometry is saved, and the card hides "שמירה בספרייה" until the part has a shape.
- [ ] **Step 2: Run** `npm run check:library` → FAIL on the new asserts.
- [ ] **Step 3: Implement.**
  - `formToLibrary` resolves the preset with the existing `*Of` readers. A cut preset's outline and openings come from `cutGallery(kind, key)`.
  - It then drops `preset` and runs the result through `cleanForms(kind, { [key]: form }, row)`, so a saved form is already a clean one.
  - `formFromLibrary`:
    - checks `formFamilyOf(kind, key) === saved.family`;
    - for a strand, copies the stones (`stoneFromLibrary` for each, stopping with `{ problem }` before writing any) and remaps `customId`s in `run` and `end`;
    - cleans with `cleanForms`, and returns null unless `formGeometry(kept, family)`.
  - Add the `form` branch to `cleanLibraryData`: family in the five; the form re-cleaned through a CARRIER part per family, using the first (kind, key) in this table that keeps every field of its family:

    | family | carrier |
    |---|---|
    | turned | `candlestick` / `body` |
    | rod | `chandelier` / `arms` |
    | cut | `chair` / `back` |
    | shell | `lamp` / `shade` |
    | strand | `chandelier` / `crystal` |

    The check asserts that each carrier keeps a full form of its family unchanged. If a carrier drops a field, the implementer picks the part that keeps it and records it in the module's header.
- [ ] **Step 4: Run** `npm run check:library && npm run check:part-forms && npm run check:item-parity` → PASS, parity unmoved.
- [ ] **Step 5: Commit** — `feat(catalog): a part's shape to and from the library (part shapes 8, Task 3)`.

## Task 4: `useLibrary`, saving and managing

**Files:**
- Create: `lib/catalog/use-library.ts` (`"use client"`), `app/(app)/catalog/editor/library-save.tsx`, `app/(app)/catalog/editor/library-manage-dialog.tsx`
- Modify: `app/(app)/catalog/appearance-modal.tsx` (one `useLibrary()` at the top; one manage dialog owned by the modal)

**Interfaces:**
- Consumes: Task 2's four actions.
- Produces:
  ```ts
  export interface LibraryHandle {
    items: LibraryItem[]; ready: boolean; error: string | null;
    save: (name: string, data: LibraryData) => Promise<true | string>;   // string = why not
    rename: (id: string, name: string) => Promise<true | string>;
    remove: (id: string) => Promise<void>;
  }
  export function useLibrary(): LibraryHandle;
  // library-save.tsx
  export function SaveToLibrary(props: { label?: string; defaultName: string; disabled?: string; onSave: (name: string) => Promise<true | string> }): JSX.Element;
  // library-manage-dialog.tsx
  export function LibraryManageDialog(props: { kind: LibraryKind; family?: FormFamily; items: LibraryItem[];
    onRename: (id: string, name: string) => Promise<true | string>; onDelete: (id: string) => Promise<void>; onClose: () => void }): JSX.Element;
  export function SavedHeading(props: { title: string; onManage: () => void }): JSX.Element; // "שמורות" + the "…" menu
  ```

- [ ] **Step 1: `useLibrary`:**
  - It fetches on mount; a failed read sets `error` and leaves `items` empty (L8).
  - Every write adopts the list it gets back, and `{ error }` comes back as its string.
  - A thrown action answers "הספרייה לא זמינה כרגע".
- [ ] **Step 2: `SaveToLibrary`:**
  - It is a `Button variant="outline" size="sm"` labelled `label ?? "שמירה בספרייה"`.
  - It opens a `components/popover.tsx` holding a `TextField` "שם", prefilled with `defaultName` and selected, plus "שמירה" and "ביטול".
  - Enter saves and Escape closes (with `preventDefault`, as in the editor's rule).
  - On `true` it closes and announces "נשמר בספרייה" in an `aria-live="polite"` line. On a string, it shows that string under the field.
  - `disabled` (a reason) disables the button, and the reason is its tooltip.
- [ ] **Step 3: `SavedHeading` and `LibraryManageDialog`:**
  - The heading is "שמורות" with a `components/menu.tsx` "…" holding one row, "ניהול הספרייה".
  - The dialog (`modal-frame.tsx`) lists the kind's items (filtered by `family` for forms), each with a `TextField` (rename on blur/Enter, one call) and a bin `IconButton` with a Tooltip "מחיקה".
  - Deleting goes through `ConfirmDialog`: "למחוק את ״{name}״ מהספרייה?" / "פריטים שכבר השתמשו בו לא ישתנו." / ביטול first / "מחיקה" danger.
  - An empty list says "עוד לא נשמר כאן דבר".
- [ ] **Step 4: Wire** `useLibrary()` once in `appearance-modal.tsx`, plus a `managing: { kind, family? } | null` state rendering ONE `LibraryManageDialog`. Nothing visible changes yet.
- [ ] **Step 5: Run** `npm run typecheck && npm run lint` → PASS.
- [ ] **Step 6: Commit** — `feat(catalog): useLibrary, save popover, manage dialog (part shapes 8, Task 4)`.

## Task 5: Finishes — "שמירת הגימור" and the saved swatches

**Files:**
- Modify: `app/(app)/catalog/editor/finish-card.tsx`, `app/(app)/catalog/appearance-modal.tsx` (`partCard`, `shapeCard`)

**Interfaces:**
- Consumes: `finishToLibrary`, `finishForPart` (Task 1); `useLibrary`, `SaveToLibrary`, `SavedHeading` (Task 4); `resolvedOf`, `lookOfFinish`, `FinishSwatch` (finish-card.tsx).
- Produces: `FinishCard` gains two optional props:
  ```ts
  saved?: { id: string; name: string; finish: Finish }[];
  onApply?: (finish: Finish) => void;          // one undo step, the level replaced (Q3a)
  onSave?: (name: string) => Promise<true | string>;
  onManage?: () => void;
  ```

- [ ] **Step 1: In the card**, between the sample and the first field: `SavedHeading` plus a wrap of `FinishSwatch` buttons (`size={28} shape="circle"`).
  - Each swatch's accessible name and Tooltip is the entry's name.
  - A click calls `onApply(saved.finish)`.
  - The section is shown only when `saved?.length`.
  - At the card's foot: `<SaveToLibrary label="שמירת הגימור" defaultName={finishWords(resolved) || "גימור"} …>`, shown when `onSave`. It is disabled with "אין גימור לשמור" while `finishToLibrary(resolved)` is null.
- [ ] **Step 2: In the modal:**
  - `partCard` passes `saved` = the library's finishes, mapped through `finishForPart(_, fields)` and filtered to those with at least one field left.
  - `onApply` = `hist.set(withPartFinish(key, level, null))` composed with the patch of the whole finish, as ONE `hist.set`.
  - `onSave` = `library.save(name, { kind: "finish", finish: finishToLibrary(resolved)! })`.
  - `shapeCard` does the same with `withShapeFinish`, fields `["colour", "material", "shine", "pattern"]`.
  - The ROOT's card (its colour is the shade's swatch) takes saved finishes too; its swatch colour comes along as the root's `colour` at the level.
- [ ] **Step 3: Check by hand** (the `headless-browser-check` skill):
  - Open a candlestick, pick its body, save "זהב סאטן", pick its arms and click the swatch. The 3D arms turn gold satin, and Ctrl+Z restores them in one step.
  - In shade "כסף", clicking applies only to that shade (the accent dot shows).
  - Screenshot both.
- [ ] **Step 4: Run** `npm run typecheck && npm run lint && npm run check:finish-edit && npm run check:item-parity` → PASS, parity unmoved.
- [ ] **Step 5: Commit** — `feat(catalog): saved finishes in the finish card (part shapes 8, Task 5)`.

## Task 6: Part shapes and stones — "שמירה בספרייה", "שמורות", "שמירה גם בספרייה"

**Files:**
- Modify: `app/(app)/catalog/editor/part-form-card.tsx`, `rod-form-card.tsx`, `cut-form-card.tsx`, `shell-form-card.tsx`, `strand-card.tsx`, `stone-picker.tsx`, `stone-dialog.tsx`, `app/(app)/catalog/appearance-modal.tsx`

**Interfaces:**
- Consumes: `formToLibrary`, `formFromLibrary`, `formFamilyOf`, `stoneToLibrary`, `stoneFromLibrary` (Tasks 1, 3); Task 4's components.
- Produces: each of the four form cards gains
  ```ts
  saved?: { id: string; name: string; form: PartForm }[];   // already cleaned FOR THIS PART (formFromLibrary)
  onApply?: (id: string) => void;
  onSave?: (name: string) => Promise<true | string>;
  canSave?: boolean;
  onManage?: () => void;
  ```
  `StrandCard` gains the same for strands. `StonePicker` gains `library?: { id: string; name: string; stone: Omit<CustomStone, "id"> }[]` and `onPickLibrary?: (id: string) => void`. `StoneDialog` gains `toLibrary?: boolean`, and `onSave`'s stone carries `alsoLibrary: boolean`.

- [ ] **Step 1: The tiles.** In each form card, after the gallery and before "משלכם":
  - `SavedHeading`, then one `ShapeTile` per saved shape, drawn from its geometry with the card's own path function:
    - `silhouettePath` for turned;
    - the rod card's line path for rods;
    - `cutPath` for cuts;
    - the shell card's outline for shells.
  - A saved tile is never `on` (L2).
  - The arrow keys move through them as through the gallery.
- [ ] **Step 2: The save.**
  - `SaveToLibrary` goes under "עריכת הצורה", shown when `canSave`.
  - Its default name is `${part label} · ${formWords(...) ?? ""}`, trimmed to 60.
- [ ] **Step 3: The modal.**
  - For the shown part `key`, `saved` = the library's `form` items mapped through `formFromLibrary(kindU, k, item, stonesNow(), mint)`, keeping the non-null, non-problem ones.
  - `onApply(id)` runs `formFromLibrary` again on the draft and writes `{ ...appearance, stones }` + `patchFormFor(…, k, form)` in ONE `hist.set`, as `setStones` does. A `{ problem }` shows in the card's status line and writes nothing.
  - `canSave` = `formToLibrary(kindU, k, formFor(draft.appearance, k), stonesNow()) !== null`.
  - `onSave` saves `{ kind: "form", ...that }`.
  - A level's own form ("צורה משלה לקומה הזו") is applied to and saved from in the same way, through the level path `setForm` already takes.
- [ ] **Step 4: Stones.**
  - `StonePicker`'s "שמורות" lists the row's own stones, then the library's, each with a small "מהספרייה" caption.
  - Picking a library one calls `onPickLibrary(id)`. The modal runs `stoneFromLibrary` and writes the row's stones plus the strand slot in ONE step (L5).
  - `StoneDialog` gets B4's switch "שמירה גם בספרייה" (`SwitchRow`, off by default) above its footer, and the footer's line becomes "יופיע בפריט הזה ובספרייה" while it is on.
  - On "שמירת האבן" with the switch on, the modal also calls `library.save(name, { kind: "stone", stone: stoneToLibrary(saved) })`. A library refusal does not undo the row's stone: it shows in the dialog's status as "האבן נשמרה בפריט, אבל לא בספרייה: {why}".
  - Remove the "No שמירה גם בספרייה" line from the dialog's header comment.
- [ ] **Step 5: Check by hand (headless):**
  - Draw a candlestick body, save it as "בלוסטר שלנו", open a lamp, pick its stem and pick the tile. The 3D stem takes the outline, and the tree reads "משלכם · N נקודות".
  - A vase's rim shows no "שמורות".
  - Save a chandelier strand with a drawn stone, apply it to another chandelier, and the row gains one stone.
  - Screenshot each.
- [ ] **Step 6: Run** `npm run typecheck && npm run lint && npm run check:part-forms && npm run check:strand-edit && npm run check:item-parity` → PASS, parity unmoved.
- [ ] **Step 7: Commit** — `feat(catalog): saved part shapes and stones in the editor (part shapes 8, Task 6)`.

## Task 7: Free shapes — "שמירת החלק" and "+ חלק" → "מהספרייה שלכם"

*(Drop this task if Q1 is answered (b).)*

**Files:**
- Modify: `lib/catalog/library.ts`, `lib/catalog/library.check.ts`, `app/(app)/catalog/editor/shape-panel.tsx`, `app/(app)/catalog/editor/add-part.tsx`, `app/(app)/catalog/appearance-modal.tsx`

**Interfaces:**
- Consumes: `MAP_SHAPES` (types.ts), `cleanRevolve` (lib/element/revolve.ts), `cleanFinish`, `drawnBounds` (shape-list.ts), `outlinePathD`.
- Produces:
  ```ts
  export function shapeToLibrary(part: ShapePart): SavedShape | null;
  export function cleanSavedShape(raw: unknown): SavedShape | null;   // the `shape` branch of cleanLibraryData
  export function shapeFromLibrary(saved: SavedShape, at: Point, id: string): ShapePart;
  export const SAVED_OUTLINE_MAX = 400;   // points
  ```

- [ ] **Step 1: Extend the check:**
  - A custom outline with curves, a body, a finish and `shadeFinishes` round-trips to a `SavedShape` with no `id`/`x`/`y`/`pin`/`shadeFinishes`, and the rest is equal.
  - `shapeFromLibrary(s, { x: 5, y: 7 }, "n1")` → `id: "n1"`, `x: 5`, `y: 7`.
  - `cleanSavedShape` refuses: a `shape` not in `MAP_SHAPES`; `custom` without an outline of ≥ 3 points; NaN in any number; an outline over `SAVED_OUTLINE_MAX`.
  - It drops an unknown field, keeps a `front` plane, and passes `revolve` through `cleanRevolve`.
- [ ] **Step 2: Run** → FAIL, then **implement**. The cleaner is STRUCTURAL, like `sketch-actions.ts` `cleanContent`:
  - finite numbers in sane ranges (sizes 1–100,000 mm, rotation −360..360);
  - the known enums;
  - the finish through `cleanFinish`;
  - files mapped by `mapLibraryFiles` (`textureImage`, `finish`).

  Then run → PASS.
- [ ] **Step 3: The UI:**
  - `ShapePanel` gains `onSaveToLibrary?: (name) => Promise<true | string>`, rendered at its end as `<SaveToLibrary label="שמירת החלק" defaultName={SHAPE_LABEL[part.shape]} …>`.
  - `AddPartMenu` gains `saved?: { id: string; name: string; shape: SavedShape }[]` and `onAddSaved?: (id: string) => void`. It shows a section "מהספרייה שלכם" (with `SavedHeading`) between the parts and the "צורה חופשית" tiles: one tile per saved shape, its outline drawn with `outlinePathD` in a 28-unit box.
  - The modal adds it as L6 says, as one `hist.set`, and closes the menu.
- [ ] **Step 4: Check by hand (headless):** draw a hexagon with a body on a table, save it, open another table, use "+ חלק" → "מהספרייה שלכם" and pick it. It lands centred and selected, and Ctrl+Z removes it in one step.
- [ ] **Step 5: Run** `npm run typecheck && npm run lint && npm run check:library && npm run check:shape-list && npm run check:item-parity` → PASS.
- [ ] **Step 6: Commit** — `feat(catalog): saved free shapes in + חלק (part shapes 8, Task 7)`.

## Task 8: Records, rules and the round's gates

**Files:**
- Create: `.claude/rules/catalog-library.md`
- Modify: `docs/decisions/catalog-shapes-and-editor.md`, `docs/superpowers/specs/2026-12-08-part-shapes-design.md` (§5), `.claude/CLAUDE.md` (the rule-file table: one row)

- [ ] **Step 1: The rule file** with `paths:` `lib/catalog/library*`, `lib/catalog/use-library.ts`, `app/(app)/catalog/editor/library-*`, `lib/db/isolation/cases/studio.ts`. Its body is one bold title, **THE LIBRARY — saved shapes and finishes (2026-12-18, Plan 8)**, with these lines:
  - geometry, never a gallery key;
  - offered only where `formFromLibrary` keeps geometry;
  - copied, never linked, so a pick is "משלכם";
  - a strand brings its stones (fresh ids, same stone reused, ≤ 24);
  - files: owned only, a delete never removes one;
  - writes need `ROLE_CAPABILITIES.catalog`;
  - ≤ 400 per org.
- [ ] **Step 2: The decisions entry** under the same bold title in `docs/decisions/catalog-shapes-and-editor.md`: Ravid's answers to Q1–Q6, the rulings L1–L10, and the carrier table (Task 3).
- [ ] **Step 3: The spec:** §5 step 8 → "**Built in Plan 8 (PR #N)** — geometry not gallery keys (L1); offered on every part of its kind where it cleans to something (Q2); a strand brings its stones (L4); finishes replace the level (Q3); free shapes in + חלק (S5b)."
- [ ] **Step 4: The gates:**
  - `npm run check:context-budget`
  - `npm run typecheck`
  - `npm run lint`
  - `npm run checks`
  - `npm run build`
  - `npm run db:verify:isolation` and `npm run db:verify:library` (on the throwaway database; CI runs only the first)
  - `npm run check:item-parity` (same scene count, `0 failed, 0 moved`)

  All must be green.
- [ ] **Step 5: Commit**, then ship by the `shipping-a-round` skill: a PR to master whose body has the questions' answers, the rulings and the migration warning ("production must be migrated before merge").

---

## Not in this plan

- **"Start from an existing item"** (spec 2026-11-29 §2.10) and the ⋯ menu's "שמירה לספרייה" for a whole item.
- **A library shared between businesses**, or library items published on the marketplace. A marketplace copy still brings the row's own shapes (DECIDE 12).
- **The AI connection's tools** (`/api/mcp`) reading or writing the library.
- **A library screen in /catalog** (Q4 b) and folders or tags inside the library.
- **A level's arrangement saved as a whole** (a tier list), and a part's SIZES saved with its shape. Sizes stay per row, as Plan 3 built them.
