# Five evaluation notes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix and finish the five notes from Ravid's test evaluation — arrows move the selection, the chosen chair is drawn at its real size and carried by patterns, the standard tables seat 12/12/22, an event holds a list of clients (with ת.ז) and contacts, and table copies land 150 cm beside the original.

**Architecture:** Each note is a seam that already exists, extended: the canvas's own nudge reached from the page; seat geometry parameterised by a chair size read from one `chairLookOf`; the standard library array; two jsonb lists on `events` read through one pure `lib/events/people.ts`; a pure `pasteOffset` in the clipboard. Billing keeps its one rule function (`missingFields`) and gains the identity requirement.

**Tech Stack:** Next.js (app router, server actions), TypeScript, Drizzle + Postgres (Neon), self-checks as `*.check.ts` run by `npm run check:*` (`tsx`, a local `assert`, no test framework).

**Spec:** `docs/superpowers/specs/2026-11-30-eval-notes-design.md` — read it first; this plan argues from it.

## Global Constraints

- Arrow steps: **10 cm (100 mm), Shift 50 cm (500 mm), Alt 1 cm (10 mm)**, screen direction (← = −x, ↑ = −y). If Alt+← cannot be stopped from navigating back in Chrome, the 1 cm step moves to Ctrl+Shift+arrow.
- Standard chair when a row has no size: **420 × 340 mm**; tuck **110 mm**; side capacity pitch = **chair width + 40 mm**; seat offset = **depth / 2 − 110**.
- Standard tables: `table-square-160` **12**, `table-rect-240x120` **12**, new `table-rect-480x120` "מלבן 480×120" 4800 × 1200 **22**. Never rename a key.
- 150 cm = **1500 mm**: the table-copy gap, the מרווח seed (150 cm), `minWalkwayMm` default.
- A הזמנה, קבלה, חשבונית מס/קבלה and חשבונית מס need **name, ת.ז / ח.פ and address**; a דרישת תשלום and a זיכוי do not.
- ת.ז never reaches the client portal, the 3D link, the venue's side, any crew sheet, or a `crew` member's browser.
- New self-checks go in a sibling `*.check.ts` with its own `check:*` script in package.json (`check:check-files` fails otherwise). Never import a `*.check` file from app code.
- RTL: logical properties (`ms-*`/`me-*`, `start`/`end`). Hebrew copy exactly as written in this plan.
- Canvas performance rules (CLAUDE.md "The camera is a transform"): no per-render fresh objects into memo'd nodes — a ring's chair look is cached per table object like its seats.
- Master only through a PR with green CI (`typecheck`, `lint`, `checks`, `build`, `isolation`).

## Review Focus

1. **An arrow pressed while a panel field, popover or dialog has focus** must type/move the caret, not the selection — Task 1's guard (`typing` already covers inputs and `<dialog>`); verified in the browser step.
2. **A chair row with no size, or only a diameter** (a round stool) draws the standard chair, or a round one at its diameter — Task 3's `chairLookFrom` cases.
3. **An old event opened and saved without touching the people** keeps its phone and contact exactly — Task 6's legacy round-trip case.
4. **A crew member's save** must not wipe the ת.ז numbers or billing details it was never sent — Task 6's `keepHidden` case.
5. **A paste of tables whose originals were deleted or moved since the copy** falls back to the old screen step — Task 9's `box: null` case.

---

### Task 1: Arrows move the selection from anywhere on the sketch

**Files:**
- Create: `lib/studio/nudge.ts`, `lib/studio/nudge.check.ts`
- Modify: `package.json` (add `"check:nudge": "tsx lib/studio/nudge.check.ts"`)
- Modify: `app/(app)/studio/canvas-stage.tsx` (node `onKeyDown` at ~4208 and ~4944; `hostNow.nudge` ~2003; new prop)
- Modify: `app/(app)/studio/studio-screen.tsx` (window keydown, arrow branch ~5581)

**Interfaces:**
- Produces: `arrowDelta(e: { key: string; shiftKey: boolean; altKey: boolean }): { dx: number; dy: number } | null` in `lib/studio/nudge.ts`.
- Produces: CanvasStage prop `nudgeRef?: MutableRefObject<((dx: number, dy: number) => boolean) | null>` — returns false when nothing movable is selected.

- [ ] **Step 1: Write the failing check** `lib/studio/nudge.check.ts` — `arrowDelta({key:"ArrowLeft",shiftKey:false,altKey:false})` → `{dx:-100,dy:0}`; ArrowDown+Shift → `{dx:0,dy:500}`; ArrowRight+Alt → `{dx:10,dy:0}`; Alt wins over Shift → 10; `"a"` → `null`.
- [ ] **Step 2: Run** `npm run check:nudge` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement `arrowDelta`**; replace both node handlers' step arithmetic with it (still `preventDefault()` on a hit).
- [ ] **Step 4: Run** `npm run check:nudge` — Expected: PASS.
- [ ] **Step 5: Expose the selection nudge.** In canvas-stage, split the "selection of several" body of `hostNow.nudge` into `nudgeSelection(dx, dy): boolean` (moves every selected, unlocked entry of `movable` by dx/dy through `onMoveMany` + `onEndDrag`; a single selected item goes through the same path) and assign it to `nudgeRef.current` each render. `hostNow.nudge` calls it when the ref is selected.
- [ ] **Step 6: Wire the page branch.** In studio-screen's window `keydown`, after the `nudgeDressing` branch: `else if (!typing && !e.ctrlKey && !e.metaKey && !e.defaultPrevented && arrowDelta(e) && canvasNudge.current?.(dx, dy)) e.preventDefault();` Pass `nudgeRef={canvasNudge}` to `<CanvasStage>`.
- [ ] **Step 7: Verify** `npm run typecheck` — PASS. Headless browser (memory `headless-browser-check`): band-select two tables, press → twice: both move 20 cm; Shift+↓ 50 cm; Alt+← 1 cm and the page does NOT go back; focus the quick bar's number field and press ← — the caret moves, the tables do not.
- [ ] **Step 8: Commit** `feat(studio): arrows move the selection from anywhere (10 / Shift 50 / Alt 1 cm)`

### Task 2: Seat geometry takes a chair size

**Files:**
- Modify: `lib/studio/seating.ts` (constants ~55–67, `splitAtSeams` ~290, `capacityOf` ~377, `seatsAround` ~465)
- Modify: `lib/studio/seat-ring.ts` (`chairCorners`, `seatRing`)
- Modify: `lib/design-document/block.ts:126` (`blockSeats`)
- Test: `lib/studio/seating.check.ts`, `lib/studio/seat-ring.check.ts`, `lib/design-document/block.check.ts`

**Interfaces:**
- Produces (seating.ts): `interface ChairSize { widthMm: number; depthMm: number }`, `const STANDARD_CHAIR: ChairSize` (420 × 340), `seatOffsetFor(chair?: ChairSize): number`, and `seatsAround(footprint, count, offsetMm?, blocked?, chair?: ChairSize)` — `offsetMm` undefined ⇒ `seatOffsetFor(chair)`; pitch and the seam probe read `chair ?? STANDARD_CHAIR`.
- Produces: `seatRing(table, seats, chair?: ChairSize)`; `blockSeats(block, count, chair?: ChairSize)` (the unused `offsetMm` parameter is replaced).

- [ ] **Step 1: Write failing cases** in seating.check.ts: (a) `seatsAround(rect 1600×1600, 12)` per side 3/3/3/3; (b) `rect 2400×1200, 12` → 4 on each long side, 2 on each end; (c) `rect 4800×1200, 22` → 9 and 2; (d) a 1800 round, 12 seats, `chair {widthMm:450, depthMm:520}` → every chair's radius = 900 + (260 − 110) ± 2; (e) `seatOffsetFor()` === `CHAIR_OFFSET_MM` and no chair passed gives the same seats as before (compare against an explicit `CHAIR_OFFSET_MM` call). seat-ring.check: a ring with a 520-deep chair is deeper than with the standard. block.check: `blockSeats(b, n, chair)` equals `seatsAround(b.footprint, n, undefined, b.blocked, chair)`.
- [ ] **Step 2: Run** `npm run check:seats && npm run check:seat-ring && npm run check:block` — Expected: FAIL on (d) and the chair cases ((a)–(c) may already pass — they pin the table note).
- [ ] **Step 3: Implement** the parameters above; keep `CHAIR_W_MM`, `CHAIR_D_MM`, `CHAIR_OFFSET_MM`, `SEAT_PITCH_MM` exported for the callers that keep the standard chair.
- [ ] **Step 4: Run** the three checks and `npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(seating): seats, rings and blocks take a chair size`

### Task 3: The chosen chair drawn on every ring

**Files:**
- Modify: `lib/catalog/chairs.ts`; Create: `lib/catalog/chairs.check.ts`; `package.json` `"check:chairs": "tsx lib/catalog/chairs.check.ts"`
- Modify: `components/footprint-shape.tsx` (beside `tableFootprint` ~152)
- Modify: `app/(app)/studio/canvas-stage.tsx` (`cachedSeats` ~164, `cachedHold` ~175, block ring ~1416, `Chair`/`SeatRing` ~3866–3885)
- Modify: `app/(app)/outputs/placement-map.tsx` (block rings ~177, table rings ~814, `ChairGlyph` ~1765, frame margin ~652)
- Modify: `app/(app)/outputs/table-detail.tsx` (~40, ~210), `components/composition-drawing.tsx` (~30, ~70, ~76, ~95)
- Modify: `lib/scene/tables.ts` (`chairSpecOf` ~312, seats ~357, block ~408)

**Interfaces:**
- Consumes: Task 2's `ChairSize`, `seatsAround(..., chair)`, `seatRing(..., chair)`, `blockSeats(..., chair)`.
- Produces (chairs.ts): `interface ChairLook extends ChairSize { style: ChairStyle; tone?: string; heightMm?: number }`; `chairLookFrom(row: Product | undefined, swatch?: string): ChairLook` (pure: the row's `catalogBox` when it has `widthMm` or `diameterMm`, else `STANDARD_CHAIR`; `chairStyleOf(row) ?? "dining"`; tone = swatch → `row.appearance?.style?.fill` → undefined); `chairLookOf(table: Pick<DesignTable, "chairVariantId">): ChairLook` = `resolve(chairOf(table))` → `chairLookFrom`.
- Produces (footprint-shape.tsx): `tableSeats(t: DesignTable): Seat[]` (`seatsAround(tableFootprint(t), t.seats ?? 0, undefined, tableBlockedSides(t), chairLookOf(t))`) and `tableHold(t: DesignTable)` (the `ringInRoom(seatRing(…, chair))` canvas-stage computes today).

- [ ] **Step 1: Write the failing check** `chairs.check.ts`: `chairLookFrom(undefined)` → 420 × 340, dining, tone undefined; a row with `dimensions {widthMm:450, depthMm:520}` and `symbolStyle "chiavari"` → 450 × 520 chiavari; swatch `"#c9a24a"` wins over the row's fill; a row with only `diameterMm: 400` → 400 × 400.
- [ ] **Step 2: Run** `npm run check:chairs` — Expected: FAIL.
- [ ] **Step 3: Implement** `chairLookFrom` / `chairLookOf`; rebuild `chairSpecOf` on `chairLookOf` (tone `?? DEFAULT_TONE.chair`, `hexOf` as today; height `?? DEFAULT_CHAIR_HEIGHT_MM`).
- [ ] **Step 4: Run** `npm run check:chairs` — PASS.
- [ ] **Step 5: Route every ring through it.** `tableSeats` everywhere a table's ring is laid today (canvas `cachedSeats`, placement-map ~814, table-detail ~210, composition-drawing ~76, scene ~357, drag-payload keeps the standard chair); blocks pass `chairLookOf(firstMember)` (the block's first member in `blockFrame` order). Canvas: cache `{ seats, look }` per table object + `catalogVersion`; `SeatRing` gets `look` (the cached object, so the memo holds) and `Chair` draws `<SeatChair widthMm={look.widthMm} depthMm={look.depthMm} style={look.style} tone={look.tone} />`. `ChairGlyph` takes `look?: ChairLook`: colour look in its tone, mono white/ink as today. The print frame margin and the table detail's callout ring read the look's depth. Banquette chairs (`Chair` at ~5286/~5314, bench.ts) and catalog previews keep the standard chair.
- [ ] **Step 6: Verify** `npm run typecheck && npm run checks seat && npm run check:scene && npm run check:item-scene` — PASS. Headless: set a round's chair to a gold chiavari (throwaway studio) — the plan draws chiavari in gold at its size; the printed hall sheet in colour and mono; the 3D card still matches the plan.
- [ ] **Step 7: Commit** `feat(studio): the chosen chair is drawn at its real size, style and colour`

### Task 4: Patterns and table designs carry the chair

**Files:**
- Modify: `lib/catalog/chairs.ts`, `lib/catalog/chairs.check.ts`
- Modify: `lib/catalog/types.ts:744` (`Composition`), `lib/catalog/variant-refs.ts:65` (`COMPOSITION_VARIANT_PATHS`)
- Modify: `app/(app)/studio/studio-screen.tsx` (`applyUnitDressing` ~5173, `saveDesign` ~5214, `wearSet` ~5255, the ישיבה wiring near `setTableChair` ~2261/~5824)
- Modify: `app/(app)/studio/inspector.tsx` (`SeatingFields` ~2879, its props ~403)

**Interfaces:**
- Consumes: `TablePatternPicker` (`app/(app)/studio/table-pattern-picker.tsx`) as is; `unitsOf`/`DressUnit`.
- Produces: `carryChair(source: Pick<DesignTable, "chairVariantId">, targetIds: string[], mode: "add" | "replace"): Action | null` in chairs.ts → `{ type: "setTableChair", ids: targetIds, variantId: source.chairVariantId }` for "replace" with targets, else null.
- Produces: `Composition.chairVariantId?: string`; path `"$.chairVariantId"` in `COMPOSITION_VARIANT_PATHS`.
- Produces: Inspector prop `chairPatternPicker?: ReactNode` (rendered by `SeatingFields` under the chair select as a row "החלה על שולחנות נוספים…").

- [ ] **Step 1: Write failing cases** in chairs.check.ts: `carryChair({chairVariantId:"c1"}, ["t2","t3"], "replace")` → setTableChair ids t2,t3 variant c1; `carryChair({}, ["t2"], "replace")` → variantId undefined (back to the default); `"add"` → null; `[]` → null.
- [ ] **Step 2: Run** `npm run check:chairs` — FAIL. **Step 3: Implement**; run — PASS.
- [ ] **Step 4: Wire it.** `applyUnitDressing`: push `carryChair(fromTable, target unit ids, mode)` into the same batch (covers the whole-table דפוס and `copyDressingToSelection`). `saveDesign`: set `composition.chairVariantId` from the unit's first table when it names one. `wearSet`: when `mode === "replace"` and `set.chairVariantId`, push `setTableChair` for `unit.ids` (the rail's `dropDesign` wears with replace). Chair-only pattern: `chairPatternPicker` = a `TablePatternPicker` (`whole={false}`, no `item`) bound to the table; `onApply` → one `setTableChair` with every picked unit's table ids and this table's chair, a hint "הכיסא הוחל על N שולחנות" (via `tablesWord`).
- [ ] **Step 5: Verify** `npm run typecheck && npm run check:variant-refs && npm run check:composition` — PASS. Headless: chiavari on table 1 → ישיבה → "החלה על שולחנות נוספים…" → zig-zag lights half the room → applied; a whole-table דפוס replace carries it, add does not; save a table design, wear it replace on a bare table → chair set.
- [ ] **Step 6: Commit** `feat(studio): patterns, table designs and a chair-only pattern carry the chair`

### Task 5: Standard tables seat 12 / 12 / 22, and existing catalogs follow

**Files:**
- Modify: `lib/catalog/standard/items.ts` (`STANDARD_TABLES`), `lib/catalog/standard/items.check.ts`
- Create: `scripts/table-seats-2026-11-30.ts`

**Interfaces:**
- Consumes: `standardProductId(organizationId, key)` (lib/catalog/standard/id.ts:36).

- [ ] **Step 1: Write failing cases** in items.check.ts: `table-square-160` seats 12, `table-rect-240x120` 12, `table-rect-480x120` exists, 4800 × 1200, seats 22, name "מלבן 480×120".
- [ ] **Step 2: Run** `npm run check:standard` — FAIL. **Step 3: Change the array**; run — PASS.
- [ ] **Step 4: Write the script** (model: `scripts/chairs-rented.ts` for dotenv, `--dry`, the JSON backup written before any write, and the masked host print; production via `--prod` reading `PROD_DIRECT_URL` as `scripts/db-migrate.ts` does, with a typed "prod" confirmation). Rule: for every organisation of kind `studio`, for `[["table-square-160", 8, 12], ["table-rect-240x120", 10, 12]]`, update `products.category_fields` seats to the new value WHERE `id = standardProductId(org, key)` AND `(category_fields->>'seats')::int = old`. Prints rows changed per key; never inserts.
- [ ] **Step 5: Dry run on develop** `npx tsx scripts/table-seats-2026-11-30.ts --dry` — Expected: a count per key, a backup path, no writes.
- [ ] **Step 6: Commit** `feat(catalog): standard 160×160 and 240×120 seat 12, add 480×120 for 22` (the real runs are Task 10's).

### Task 6: The event's people — data, reads, privacy

**Files:**
- Create: `lib/events/people.ts`, `lib/events/people.check.ts`; `package.json` `"check:event-people": "tsx lib/events/people.check.ts"`
- Modify: `lib/db/schema.ts` (`events`, after `contact2Phone` ~705): `clients: jsonb("clients").$type<EventPerson[]>()`, `contacts: jsonb("contacts").$type<EventContact[]>()`
- Generate: `npm run db:generate` → `drizzle/00NN_event_people.sql` + snapshot + journal
- Modify: `lib/events/types.ts` (`EventSummary.clients?`, `contacts?`), `lib/events/db-mapping.ts` (row ↔ summary), `lib/events/actions.ts` (`assertEvent`, `saveEvent` update list, reads), `lib/events/begin.ts` (input)
- Modify: `lib/account/rules.ts` (`skeletonPatch`), `lib/account/rules.check.ts`, `lib/account/export-csv.ts` (+ its check)

**Interfaces:**
- Produces (people.ts, pure, no server imports):
  - `interface EventPerson { id: string; name: string; phone?: string; idNumber?: string }`, `interface EventContact { id: string; name: string; role?: string; phone?: string }`
  - `peopleOf(e): { clients: EventPerson[]; contacts: EventContact[] }` — the stored lists when `e.clients` is defined, else legacy: clients `[{ id: "legacy-1", name: e.contactName || e.clientName, phone: e.phone || undefined }]`, contacts the second contact if named or phoned.
  - `primaryPhone(e): string` — first client phone, else first contact phone, else `""`.
  - `displayName(names: string[]): string` — empty names skipped; none `""`; one `a`; two `` `${a} ו${b}` ``; three or more `` `${a}, ${b} ו${c}` `` (commas between all but the last).
  - `legacyMirror(p): { phone: string; contactName?: string; contact2Name?: string; contact2Phone?: string }`.
  - `cleanPeople(value: unknown): { clients: EventPerson[]; contacts: EventContact[] }` — drops rows with no name and no phone, trims, caps: name 120, phone 40, idNumber 20 (digits and `-` only), role 60, 20 rows each.
  - `ROLE_SUGGESTIONS = ["אמא של הכלה", "אבא של הכלה", "אמא של החתן", "אבא של החתן", "מפיק/ה", "מנהל/ת אירוע", "חבר/ה"]`
  - `forRole(e: EventSummary, role: StudioRole): EventSummary` — crew: every client's `idNumber` and the three `billing*` removed; others unchanged.
  - `keepHidden(incoming: EventSummary, stored: EventSummary | null, role: StudioRole): EventSummary` — crew: `idNumber` copied back by client id, `billing*` from stored; others unchanged.
- Produces (rules.ts): `skeletonPatch` also clears nullable `dataType === "json"` columns not in `EVENT_SKELETON_KEEP` (to null).

- [ ] **Step 1: Write the failing check** `people.check.ts`: legacy event `{clientName:"נועה ואיתי", contactName:"נועה", phone:"050-1", contact2Name:"רונית", contact2Phone:"052-2"}` → clients `[נועה/050-1]`, contacts `[רונית/052-2]`, and `legacyMirror(peopleOf(e))` gives back phone "050-1", contactName "נועה", contact2 "רונית"/"052-2" (Review Focus 3); `primaryPhone` falls to a contact's when no client has one; `displayName(["נועה","איתי"]) === "נועה ואיתי"`, three names `"א, ב וג"`; `cleanPeople` drops an empty row and strips letters from `idNumber`; `forRole(e,"crew")` has no `idNumber` and no `billingNumber`, `forRole(e,"designer")` is `e`; `keepHidden(strippedFromCrew, stored, "crew")` restores the stored `idNumber` and `billingNumber` (Review Focus 4); a static scan asserts no file under `lib/client-portal/`, `app/client/`, `app/(app)/outputs/`, `lib/scene/` contains `idNumber`.
- [ ] **Step 2: Run** `npm run check:event-people` — FAIL. **Step 3: Implement** people.ts; run — PASS.
- [ ] **Step 4: Add a failing case** to `lib/account/rules.check.ts`: `skeletonPatch([...,{name:"clients",notNull:false,dataType:"json"},{name:"contacts",notNull:false,dataType:"json"}])` has both `null`. Run `npm run check:account` — FAIL; implement; PASS.
- [ ] **Step 5: Schema + migration.** Add the two columns; `npm run db:generate` (name the migration `event_people`); `npm run db:migrate` on develop. If PR #6 has merged by now, rebase first so the number follows it.
- [ ] **Step 6: Plumb it.** `EventSummary.clients?`/`contacts?`; db-mapping reads them (`orUndefined`) and `toEventRow` writes `cleanPeople` output plus, when lists are present, the `legacyMirror` columns, and writes `billingAddress`; `assertEvent` refuses non-list `clients`/`contacts`; `saveEvent`'s update list gains `clients`, `contacts`, `billingAddress`; a non-exported `readEvent(organizationId, id)` serves `patchEvent`/`confirmEvent`/`markEventLost`/`reopenEvent`; the exported `fetchEvent`/`fetchEvents` return `forRole(…, actor.role)`; `saveEvent` applies `keepHidden(event, stored, actor.role)` for crew (one stored read, only for crew); `beginEvent` input gains `clients?`, `contacts?`, `billingAddress?`.
- [ ] **Step 7: Export.** `eventsCsv`/`clientsCsv` gain columns "לקוחות" (name · phone · ת.ז per person, `; `-joined) and "אנשי קשר" (name · role · phone) from `peopleOf` over the raw row; extend `export-csv.check.ts`.
- [ ] **Step 8: Verify** `npm run typecheck && npm run checks event-people account export && npm run db:verify` — PASS.
- [ ] **Step 9: Commit** `feat(events): clients and contacts as lists, ת.ז kept from crew and erased with the account`

### Task 7: The event form and the screens that show people

**Files:**
- Create: `components/event-people-fields.tsx`
- Modify: `components/event-form.tsx` (state ~75–83, reseed ~169–178, `missing` ~236, submit ~252–272, groups מי ~354 and איש קשר ~472, footer ~526)
- Modify: `app/(app)/dashboard/event-detail-drawer.tsx:227`, `app/(app)/outputs/load-in-sheet.tsx:80`, `app/(app)/dashboard/client-access-card.tsx:48,102`

**Interfaces:**
- Consumes: Task 6's `peopleOf`, `displayName`, `ROLE_SUGGESTIONS`, `EventPerson`, `EventContact`, `primaryPhone`.
- Produces: `<ClientRows value onChange />` and `<ContactRows value onChange />` in event-people-fields.tsx (rows of `TextField`s; role is a `ComboField` over `ROLE_SUGGESTIONS`; a bin per row, `danger` look; "+ לקוח/ה נוסף/ת" / "+ איש קשר" as text buttons in `text-accent`; ID field `dir="ltr"`).

- [ ] **Step 1: The form.** State from `peopleOf(event)` (new event: one empty client row, no contacts); `address` from `event.billingAddress`. Group מי: "הלקוחות" rows (שם · טלפון · ת.ז), "+ לקוח/ה נוסף/ת", "שם לתצוגה" (the old clientName field: shows `displayName(names)` until typed — a `nameTyped` flag, true for an existing event whose stored `clientName` differs from `displayName` of its people), "כתובת", type chips. Group "אנשי קשר" replaces "איש קשר". `missing` = no display name or no date; footer "חובה: שם ותאריך". Submit sends `clientName`, `clients`, `contacts`, `billingAddress`, and drops `phone`/`contactName`/`contact2*` (the server mirrors them). Keep the "no `shades` key" rule.
- [ ] **Step 2: The readers.** Drawer: one row per client and per contact (name, role in muted ink, phone + call button) from `peopleOf`; no ת.ז. Load-in sheet: the same list, no ת.ז. Client-access card: the invite name defaults to the first client's name; WhatsApp to `primaryPhone(event)`.
- [ ] **Step 3: Verify** `npm run typecheck && npm run lint` — PASS. Headless: new event with two clients and two contacts (אמא של הכלה, מפיק/ה) → saved → drawer shows four call rows; reopen the form → rows and ת.ז back; an OLD event (seeded with legacy columns on develop's throwaway studio) opens with its contact as the first client and saves without losing its phone.
- [ ] **Step 4: Commit** `feat(events): the details form lists the clients (with ת.ז), an address and any number of contacts`

### Task 8: Name, ת.ז and address required on the order and the receipt

**Files:**
- Modify: `lib/billing/rules.ts` (`missingFields` ~325, new `customerFrom`), `lib/billing/rules.check.ts:95`
- Modify: `lib/billing/actions.ts` (`OrderInput` ~478, `issueOrder` ~497–560, `PaymentInput` ~561, `recordPayment` ~586–615, `InvoiceInput` ~631, `issueInvoice` ~648–670)
- Modify: `app/(app)/dashboard/billing-dialogs.tsx` (`OrderDialog` ~346–445, `PaymentDialog` ~589, `InvoiceDialog` ~683; new shared `CustomerFields`)
- Modify: `lib/billing/verify.ts`, `lib/db/isolation/cases/*` (whichever lists the billing actions)

**Interfaces:**
- Consumes: Task 6's `peopleOf`, `EventPerson`.
- Produces: `needsIdentity(kind: DocumentKind): boolean` (order, receipt, tax_invoice_receipt, tax_invoice); `missingFields` adds "כתובת הלקוח" for those kinds (as for fiscal today) and "ת.ז / ח.פ של הלקוח" when `customer.number` is empty — order: שם, כתובת, ת.ז, then the rest as today.
- Produces: `customerFrom(...layers: Partial<DocumentCustomer>[]): DocumentCustomer` — each field the first non-empty across layers; name/address default `""`.
- Produces: `OrderInput.personId?: string`; `PaymentInput.customer?: DocumentCustomer`; `InvoiceInput.customer?: DocumentCustomer`.
- Produces: `<CustomerFields value onChange people missing />` — "על שם" (`Select` of the client people + "אחר"), שם לחיוב, ת.ז / ח.פ (`dir="ltr"`), כתובת; a missing field's label in alert ink.

- [ ] **Step 1: Write failing cases** in rules.check.ts: update line 95's expectation to `"כתובת הלקוח,ת.ז / ח.פ של הלקוח,לפחות שורה אחת"`; `missingFields` of an `order` with name and lines but no address/number lists both; a `payment_request` and a `credit` with no number list neither; `customerFrom({name:"א",address:""},{address:"רחוב 1",number:"123"})` → `{name:"א",address:"רחוב 1",number:"123"}` (Review Focus: an order issued before this change, completed from the event).
- [ ] **Step 2: Run** `npm run check:billing` — FAIL. **Step 3: Implement**; run — PASS.
- [ ] **Step 4: Server.** `issueOrder`: refusal comes from `missingFields` as today ("חסר בהזמנה: …"); in the same update that writes `billing*`, when `personId` names a stored client, set that client's `idNumber` to `customer.number`. `recordPayment` / `issueInvoice`: customer = `customerFrom(order?.customer, input.customer, {name: event.billingName, address: event.billingAddress, number: event.billingNumber}, {name: firstClient.name, number: firstClient.idNumber}, {name: event.clientName})`, phone from `primaryPhone`; refusal from `missingFields`.
- [ ] **Step 5: Dialogs.** OrderDialog uses `CustomerFields` (prefill: previous order → event `billing*` → first client person; `personId` follows the pick); `canIssue` requires `missingFields`-equivalent completeness and the footer `ModalStatus` says "חובה: …" with what is missing. PaymentDialog and InvoiceDialog show `CustomerFields` only when the would-be customer (`customerFrom` of the same layers, client side) is incomplete, and send it as `customer`.
- [ ] **Step 6: Verify** `npm run typecheck && npm run check:billing && npm run db:verify:billing && npm run db:verify:isolation` (local postgres — memory `local-postgres-without-docker`) — PASS. Headless: an order with no ת.ז is refused with the reason shown, then issued after picking a person and typing the ת.ז; the event form now shows that ת.ז; a payment on an event with no order asks for the details.
- [ ] **Step 7: Commit** `feat(billing): an order and a receipt need the client's name, ת.ז and address`

### Task 9: 150 cm — table copies, the מרווח seed, the walkway warning

**Files:**
- Modify: `lib/studio/clipboard.ts` (`holdClip` ~214, new `pasteOffset`, `heldClipWasCut`), `lib/studio/clipboard.check.ts`
- Modify: `app/(app)/studio/studio-screen.tsx` (`paste` ~1747, `cut` ~1790)
- Modify: `app/(app)/studio/inspector.tsx:3908` (seed), `lib/outputs/measurements.ts:333`, `lib/outputs/measurements.check.ts`

**Interfaces:**
- Consumes: Task 3's `tableHold(t)`; `wallPolylines(structure)` (lib/studio/wall-clip.ts:70) and its crossing test; `itemGeometry` (app/(app)/studio/plan-geometry.ts:114).
- Produces: `holdClip(c: Clip, opts?: { cut?: boolean })`, `heldClipWasCut(): boolean`.
- Produces: `TABLE_COPY_GAP_MM = 1500`; `pasteOffset(box: { widthMm: number; depthMm: number } | null, k: number, blocked: (dx: number, dy: number) => boolean): { dx: number; dy: number } | null` — null when `box` is null; else, for side in right `(k·(w+1500), 0)`, left `(−k·(w+1500), 0)`, below `(0, k·(d+1500))`, above `(0, −k·(d+1500))`, the first with `!blocked(dx, dy)`; all blocked → right.

- [ ] **Step 1: Write failing cases** in clipboard.check.ts: a 1800 box, k 1, nothing blocked → `{dx:3300, dy:0}`; right blocked → `{dx:-3300, dy:0}`; right and left blocked, a 1200-deep box → `{dx:0, dy:2700}`; all blocked → right; k 2 → `{dx:6600,…}`; `box null` → null (Review Focus 5); `holdClip(c, {cut:true})` → `heldClipWasCut()` true, a later plain `holdClip(c)` → false.
- [ ] **Step 2: Run** `npm run check:clipboard` — FAIL. **Step 3: Implement**; run — PASS.
- [ ] **Step 4: Wire the paste.** `cut` holds its clip with `{cut: true}`. In `paste`: when the clip has tables, it is not a cut, and every clip table is still in `doc`, take the union box of their `itemGeometry` boxes and call `pasteOffset(box, k, blocked)` with `blocked(dx, dy)` = some clip table's `tableHold` moved by (dx, dy) crosses a wall polyline or overlaps any doc table's `tableHold` (box overlap is enough); use its `{dx, dy}` in `pasteInto` and `pasteDressing`; otherwise today's screen step.
- [ ] **Step 5: Defaults.** `SpacingFields` seed `current ?? 1500`. `minWalkwayMm = 1500`; in measurements.check, the 1.20 aisle case now expects `warn === true`, and add a 1.55 gap that is not flagged.
- [ ] **Step 6: Verify** `npm run typecheck && npm run check:clipboard && npm run check:measurements` — PASS. Headless: Ctrl+D a round in the middle of a hall → the copy 150 cm to its right; Ctrl+D a table against the right wall → it goes left; Ctrl+X, Ctrl+V → the old small step; מרווח opens at 150.
- [ ] **Step 7: Commit** `feat(studio): table copies land 150 cm beside, מרווח starts at 150, walkway warning at 1.50`

### Task 10: Docs, the full gate, the data runs and the PR

**Files:**
- Modify: `CLAUDE.md` (the walkway "<1.20 flagged" line → 1.50; one bullet each for arrows, the chair look + patterns, event people + identity on documents, table copies at 150; the standard tables' counts)

- [ ] **Step 1: CLAUDE.md** — write the bullets in the file's own style (what, where, the rule a future change must not break: `chairLookOf` is the one chair reader; `peopleOf` the one people reader; `skeletonPatch` clears json; `forRole`/`keepHidden` for crew).
- [ ] **Step 2: Full gate** `npm run typecheck && npm run lint && npm run checks && npm run build` — all PASS; `npm run db:verify:isolation && npm run db:verify:account && npm run db:verify:billing` against local postgres — PASS.
- [ ] **Step 3: Develop data** `npx tsx scripts/table-seats-2026-11-30.ts` (after the dry run's count is read) — Expected: the counted rows updated, backup written under `backups/`.
- [ ] **Step 4: Commit** `docs: CLAUDE.md for the evaluation notes`; push the branch; open the PR to master (body: the five notes, the migration, the two post-merge runs — `npm run db:migrate:prod` then the seats script with `--prod`, which waits for Ravid's go).
