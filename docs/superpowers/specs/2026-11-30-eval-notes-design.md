# Five notes from the test evaluation — design

2026-11-30 · branch `worktree-2026-11-30-eval-notes` (from master d643238) · Ravid's notes, answered the same day.

Ravid ran a test evaluation and came back with five notes. Some of what they ask for existed and was
broken, some existed halfway, some was missing. This document says, for each, what is there today,
what changes, and what was decided. Ravid answered every open question; the calls marked **(my call)**
are mine, made to fit his answers, and are his to overturn.

## Intent

The notes are the friction a designer hits in the first hour with the app: the arrows don't move
things, the chair they picked is invisible, the standard tables seat the wrong number of people, the
client's details have nowhere to go, and every copy lands on top of the original. Each fix is small;
together they are the difference between a tool that feels finished and one that keeps saying "not
quite". Success: Ravid repeats the evaluation and none of the five comes up again.

## The five changes at a glance

| # | Note | Today | Change |
|---|------|-------|--------|
| 1 | Move elements with the arrows | Works only on the one SVG node that holds keyboard focus — dead after a band selection, Ctrl+A, a list pick or a click in the panel | Arrows move the SELECTION from anywhere on the sketch |
| 2 | Pick the chair kind on a table, and in דפוס | A per-table chair exists (ישיבה → כיסא) but the plan and print draw one generic chair; patterns and table designs don't carry it | The chosen chair is DRAWN at its real size, style and colour; patterns, designs and a chair-only pattern apply carry it |
| 3 | Default tables 160×160 → 12, 240×120 → 12, 480×120 → 22 | 8, 10, and no 480 | Library changed; existing catalogs updated where untouched; 480 for new studios only |
| 4 | Event details: names, phone, address, ID; contacts can be mom / producer / more | One name, one contact + phone, one optional second contact | Clients are a LIST (name · phone · ת.ז), one address, contacts a LIST (name · role · phone); ת.ז and address required only when an order or a receipt is issued |
| 5 | Default distance between tables is 150 | Copies land a thumb's width off the original; מרווח starts at 1 m; printed walkway warning at 1.20 | Table copies land 150 cm beside; מרווח starts at 150; walkway warning at 1.50 |

## Approaches considered

**Event people (note 4).** (A1, chosen) two jsonb lists on the event row, read through one pure helper,
legacy columns kept as a derived mirror and a read fallback. (A2) a table of people, one row per
person — right if a contact were ever shared across events or searched by ID, but every new table needs
isolation cases, an export entry and an erase rule, and today this is a form field. Ravid chose A1.

**The chair on the plan (note 2).** (B1) the chosen chair's style and colour at the standard seat size —
seat layout untouched. (B2, chosen) also its REAL size from the catalog row — the plan says the truth a
3D room already says (lib/scene/tables.ts `chairSpecOf` already builds the real chair), at the cost of
re-deriving seat offsets, side capacity and the collision ring from the chair. Ravid chose B2.

**Arrows (note 1).** One sensible way: a page-level key handler in the studio, beside the dressing nudge
already there. The alternative — keeping keyboard focus glued to whatever is selected — fights every
panel field and list click that takes focus, which is exactly how it broke.

---

## 1. Arrows move the selection

**Today.** `TableNode` and `PlacementNode` (app/(app)/studio/canvas-stage.tsx) each have an `onKeyDown`
that nudges 10 cm / Shift 50 cm through `hostRef.current.nudge(ref, pos)`; that host function already
moves the WHOLE selection when the focused node is part of it (locked items skipped, one `moveMany`, one
`settleDrag`). But it only runs while that `<g>` has DOM focus. studio-screen's window `keydown` has no
general arrow branch — only `deckKey` (stage fill) and `nudgeDressing` (focus mode).

**Change.**
- CanvasStage exposes the selection nudge as an imperative handle (a ref prop, e.g. `nudgeRef`), built
  from the same code as `hostNow.nudge` over `movable` / `isLocked` — one implementation, not two.
- studio-screen's window `keydown` gains a branch AFTER `deckKey` and `nudgeDressing`:
  `!typing && !e.ctrlKey && !e.metaKey && !e.defaultPrevented && e.key.startsWith("Arrow") && selection non-empty`
  → nudge, `preventDefault()`.
- The nodes' own handlers stay (they `preventDefault`, so the window branch skips them — no double
  step) because the client sketch (`/client/events/…`) mounts the same CanvasStage without the studio's
  window handler.
- **Steps (my call, Ravid did not object):** 10 cm, Shift 50 cm (as today and as /halls), **Alt 1 cm**
  for fine placing — in the node handlers too. Alt+← is the browser's Back on Windows; the handler
  `preventDefault`s it, and this must be SEEN to hold in Chrome — if it does not, the fine step moves to
  Ctrl+Shift instead.
- Direction is SCREEN direction (← moves left on screen), not reading direction: the plan is a picture.
  The plan view never rotates, so screen axes are plan axes.
- What moves is what the drag would move: visible, live-plane, unlocked tables, placements and movable
  venue features. One history entry per press (as today).
- Works in /studio and /meeting (both mount StudioScreen).

**Non-goals.** /halls already does this. The shape editor and focus mode keep their own (1 cm) steps.

## 2. The chosen chair: drawn, and carried by patterns

**Today.** `DesignTable.chairVariantId` (absent = the studio's default chair, `lib/catalog/chairs.ts`)
is picked in the table's ישיבה group, for one table or a block. The packing list and the 3D room read
it. The canvas (`Chair` in canvas-stage.tsx), the printed map (placement-map.tsx), the table detail and
the composite card draw `SeatChair` at the fixed `CHAIR_W_MM` 420 × `CHAIR_D_MM` 340 in a neutral tone.
`applyUnitDressing` (whole-table דפוס) and table designs (`Composition.frame`) don't carry the chair.

**Change — one chair look, read everywhere.**
- `lib/catalog/chairs.ts` gains `chairLookOf(table)` → `{ widthMm, depthMm, style, tone }`: the table's
  chair (else the default), its row's catalog box when the row has a size (else 420 × 340), its style
  (`chairStyleOf`, else dining), its shade's swatch → the row's fill → the neutral tone. `chairSpecOf`
  in lib/scene/tables.ts is rebuilt on it (adds height), so the room and the plan cannot disagree.
- Seat geometry takes the chair: `seatsAround(footprint, count, offset, blocked, chair?)` — the offset
  becomes `chair.depthMm / 2 − CHAIR_TUCK_MM` (`seatOffsetFor(chair)`), side capacity's pitch
  `chair.widthMm + 40`, and `splitAtSeams`' "back of the chair" probe `chair.depthMm / 2`. Absent chair
  = today's constants, so every existing caller that passes none is unchanged to the digit.
- ONE helper builds a table's ring, e.g. `tableSeats(table)` beside `tableFootprint` /
  `tableBlockedSides` in components/footprint-shape.tsx, and every ring reader goes through it: canvas
  `cachedSeats` (keyed on the table object + `catalogVersion` — the chair's row is in the catalog, so the
  key already covers it), the printed map, table detail, composition drawing, the 3D room.
- A block (`blockSeats`) seats its ring with its FIRST member's chair **(my call)** — the group bar sets
  one chair on all members, so they normally agree.
- `seat-ring.ts` (the collision hold, MG-16) takes the chair size, so two tables of big chairs stop
  where those chairs meet.
- Drawing: `SeatChair` at the chair's size, in its style, on the canvas in its tone; the printed map's
  colour look in its tone, the crew (mono) look white with ink lines as today; the table detail and the
  composite card likewise. The print frame's chair margin (`CHAIR_D_MM + 80`) and the table detail's
  callout ring read the real depth.
- Not changed: gaps between tables stay table edge to table edge without chairs (CLAUDE.md rule);
  banquette chairs on stages (bench.ts) keep the standard chair; catalog previews of a TABLE row (its
  card, the shape editor, the seat-sides picker, the landing plan) keep the standard chair — no event,
  no chosen chair. A chair row with no size draws the standard chair.

**Change — patterns carry the chair.**
- **Whole-table דפוס** (`applyUnitDressing`, "replace"): each target table gets the source table's chair
  (`setTableChair`, the default included — replace means "make it match"). "add" leaves chairs alone.
  Same for the copied-table "החל על הנבחרים". All in the apply's one batch.
- **Table designs** (עיצובי שולחן, framed sets): saving records the source's chair when it names one
  (`Composition.chair`, a variant id; `cleanComposition` keeps it; the variant-ref guard learns the
  key; a chair named by a set counts as in use for `isPlacedAnywhere`). Wearing a set "במקום מה שעליו"
  (replace — also the rail drop, `dropDesign`) sets that chair on every member of the unit; "בנוסף למה
  שעליו" (add) leaves chairs alone **(my call, the pattern's rule)**; a set with no chair leaves chairs
  as they are either way.
- **Chair-only pattern:** under the ישיבה group's chair select, a row "החלה על שולחנות נוספים…" opens
  the existing `TablePatternPicker` (`whole={false}`, no `item`, no replace/add choice) bound to this
  table; applying sets this table's chair on the picked units (every member of a block). It lives in
  ישיבה, so it works in BOTH passes (דפוס is the design pass's only).

## 3. Default tables

- `lib/catalog/standard/items.ts`: `table-square-160` seats 12, `table-rect-240x120` seats 12, and a new
  `table("table-rect-480x120", "מלבן 480×120", { widthMm: 4800, depthMm: 1200 }, 22)`. Seats as laid
  by `apportionRect` (all sides open): 160×160 = 3·3·3·3; 240×120 = 4 per long side + 2 per end;
  480×120 = 9 per long side + 2 per end. `check:seats` holds the three.
- **Existing catalogs (Ravid: yes):** a one-off script updates `categoryFields.seats` 8 → 12 and 10 → 12
  on every studio's row of those two keys (id = uuidV5(org, key)) WHERE the stored value is still the old
  one — a studio that changed it keeps theirs. Run on develop, then production. It never adds the 480.
- **The 480 is NOT pushed to existing studios (Ravid: no).** New studios get it at sign-up. Caveat
  recorded: a later `npm run catalog:standard` run installs every missing key, so it would add the 480
  to existing studios then.
- Existing drawings keep their tables' seat counts — a catalog change never re-seats a laid room.
- /halls' default-table rows (`STANDARD_TABLES` for a hall with no catalog) follow the library.

## 4. Event details: the clients, the address, the contacts

**Today** (components/event-form.tsx, group מי / איש קשר): `clientName` (required, the event's label,
"נועה ואיתי"), `phone`, `contactName`, and one optional second contact (`contact2Name`,
`contact2Phone`). The order dialog asks the billing name, ת.ז / ח.פ and address and writes them to
`events.billing_name / billing_address / billing_number`; receipts read the order's customer, else those
columns. Nothing is required but the label and the date.

**Data (A1).**
- `events.clients` jsonb — `EventPerson[]`: `{ id, name, phone?, idNumber? }` — the client side (the
  couple, the parents paying, the company).
- `events.contacts` jsonb — `EventContact[]`: `{ id, name, role?, phone? }` — anyone else to call
  (אמא של הכלה, מפיק/ה, מנהל/ת אירוע…), as many as needed.
- The ADDRESS is the existing `billing_address` column, now edited from the form as "כתובת" (added to
  `saveEvent`'s update list) and still written by the order. One address, two writers, one column.
- `clientName` stays (NOT NULL): the event's display name. The form fills it from the people's names
  ("נועה ואיתי" — `a ו־b`, three or more `a, b ו־c`) until the designer types their own.
- **One reader:** `lib/events/people.ts` (pure, `check:event-people`) — `peopleOf(event)` returns the
  lists when stored, else adopts the legacy columns (clients = `[{ name: contactName || clientName,
  phone }]`, contacts = the second contact if any); `primaryPhone(event)` = the first client phone, else
  the first contact phone. Every reader in this change goes through it: the event drawer's פרטים ואנשי
  קשר (call buttons per person and per contact, the role shown; ת.ז never shown there), the load-in
  sheet (names, roles, phones — never ת.ז), the client-access card (its WhatsApp number =
  `primaryPhone`), the billing dialogs.
- **Mirror:** `toEventRow` writes the legacy columns FROM the lists when the lists are present — `phone`
  = primary phone, `contactName` = the first client's name, `contact2Name/Phone` = the first contact —
  so the venue's booking form, the event-link copy on accept, `issueOrder`'s phone and the CSV export keep
  reading sense. No data migration: an old event is adopted on read and saved as lists on its next save.
- **Migration:** two nullable jsonb columns. Numbered after whatever master holds when this merges —
  PR #6 (2FA) also generates 0031, so whichever lands second regenerates its number.
- **Privacy.** ת.ז numbers are personal data:
  - the client portal, the 3D link, the venue's side and every crew sheet never read `clients[].idNumber`
    (no reader of theirs gets it; `check:event-people` asserts the client-portal and outputs folders
    don't reference `idNumber`);
  - **inside the studio, a `crew` member never receives them (my call):** billing is already owners and
    designers only (`fetchLedger` refuses crew), but `EventSummary` reaches every member's browser. The
    event reads (`fetchEvents` / `fetchEvent` / `fetchActiveEvent`) strip `clients[].idNumber` and the
    three `billing_*` fields for the crew role — `billingNumber` rides along to crew today, so this
    closes that too. A crew member can't edit event details, so the strip loses nothing on save; if a
    crew save path exists, it must not write the stripped fields back (`patchEvent` reads the stored
    row first, so it already keeps them);
  - **the account erase must clear the lists on a retained event skeleton** — `skeletonPatch`
    (lib/account/rules.ts) clears only STRING columns today, and jsonb is not one; it learns json columns
    (to null) except those `EVENT_SKELETON_KEEP` names, and `check:account` asserts the two new columns
    come out null;
  - the account export's events/clients CSVs gain the people and contacts (names, phones, IDs, roles) —
    the owner's own data.

**The form** (group מי and the contacts group; `components/event-form.tsx`):

```
מי
  הלקוחות
  [ שם          ] [ טלפון        ] [ ת.ז          ]  🗑
  [ שם          ] [ טלפון        ] [ ת.ז          ]  🗑
  + לקוח/ה נוסף/ת
  שם לתצוגה   [ נועה ואיתי                 ]   ← fills from the names until typed
  כתובת       [                              ]
  סוג האירוע  (chips, as today)

אנשי קשר
  [ שם          ] [ תפקיד ▾ אמא של הכלה ] [ טלפון     ]  🗑
  + איש קשר
```

- Role is a `ComboField` with suggestions (אמא של הכלה, אבא של החתן, מפיק/ה, מנהל/ת אירוע, חבר/ה) and
  free text **(my call)**.
- Required stays: a display name (a typed one, or at least one person's name) and the date. Nothing
  else — ת.ז and address are optional here (Ravid).
- A new event opens with one empty client row and no contact rows.

**Required when a document is issued (Ravid: "only to sending הזמנה, then קבלה").**
- A pure rule `customerMissing(customer)` in lib/billing/rules.ts (`check:billing`): name, ת.ז / ח.פ and
  address must all be present.
- **Order** (`OrderDialog` + `issueOrder`): "על שם" picks one of the client people or "אחר" (typed —
  a company); a pick fills the name and the ת.ז; the address comes from the event. The fields stay
  editable; issuing is refused until all three are there — the dialog shows which, and the server
  returns `{ error }` too (never trust the dialog). A document carries ONE customer.
  On issue, as today, the event's `billing_*` are written — and the ת.ז typed for a picked person is
  written back onto that person in `clients`, so the form shows it next time (asked once).
- **Receipt / invoice-receipt / tax invoice** (`PaymentDialog`/`recordPayment`, `InvoiceDialog`/
  `issueInvoice`): the customer is the order's, any empty field filled from the event (billing columns,
  then the first client person); if anything is still missing the dialog shows the same customer block
  (one shared `CustomerFields`) and the server refuses until complete. Both actions take an optional
  `customer` for that case.
- A payment request (not a fiscal document) and a credit note (it copies its invoice) are unchanged.
- The same rule applies to a venue's orders (they go through `issueOrder` too).
- `db:verify:billing` passes full customers; `lib/db/isolation/cases/` is updated for the new optional
  input.

**Non-goals.** No ID check-digit validation. The venue's booking form keeps its own fields (read through
the fallback). The quote's "לכבוד" keeps the display name.

## 5. 150 cm

- **Copying tables (Ctrl+D / Ctrl+V).** When the clip holds at least one table, a paste lands BESIDE the
  original instead of a thumb's width diagonally: shifted along +x by the clip's tables' box width
  (tables only, without chairs, as drawn — `itemGeometry` boxes) + 1500 mm, so the gap edge to edge is
  150 cm; each repeat steps one more width + 150 further (`nextPasteStep`'s k). A clip of only items or
  stages keeps today's screen-relative step. +x is screen right **(my call)** — the plan is a picture,
  not text.
- **When that spot is taken (my call).** The copy goes to the first FREE side, in the order right ·
  left · below · above (below/above step by the clip's depth + 150 cm). A side is free when the copy's
  tables would cross no wall (the venue's walls as `wallPolylines`, a zone's edge not counted) and
  overlap no table already on the plan (seat rings, `seat-ring.ts`). Every side blocked → right anyway,
  as the rule says; the magnet does not run on a paste. A copied ROW of tables is one clip, so its copy
  lands beside the whole row. Each repeat (k) steps further out on the side chosen for the first.
  The rule is a pure `pasteOffset(clip, k, blocked)` in lib/studio/clipboard.ts, handed a "would this
  box be blocked" test by the studio (`check:clipboard`: free right, wall on the right → left, all
  blocked → right, k = 2).
- **After a cut (my call):** the 150 rule is for COPIES. Ctrl+X then Ctrl+V keeps today's step — the
  designer cut it to put it somewhere, and the original is no longer there to be beside.
- **מרווח** (`SpacingFields`): the seed when the selected tables don't share one gap is 150 cm (was 100).
- **Printed walkway warning** (`minWalkwayMm`, lib/outputs/measurements.ts): 1500 (was 1200) — gaps and
  aisles under 1.50 m are flagged ⚠ on the sheets. CLAUDE.md's "<1.20 flagged" is updated.
- Not changed: the live canvas clearance (it is per catalog row, `clearanceMm`), the rail drop's push.

## Checks and verification

`npm run typecheck`, `npm run checks` (new: `check:event-people`; extended: `check:seats`,
`check:seat-ring`, `check:standard`, `check:composition`, `check:clipboard`, `check:billing`,
`check:account`, `check:measurements`), `npm run lint`, `npm run build`, and
`npm run db:verify:isolation` / `db:verify:billing` / `db:verify:account` against a local database.
Seen in a headless browser on a throwaway studio: arrows after a band selection and after a list pick;
a gold chiavari ring on a round and its print; a whole-table pattern carrying the chair; the event form
with two clients and two contacts; an order refused without ת.ז, then issued; a Ctrl+D of a table.

## Rollout

One branch, one PR to master (CI green). After merge: `db:migrate` on develop and production, then the
seats script on develop and production. CLAUDE.md bullets updated for arrows, chairs, event people and
the 1.50 walkway.

## Left to the builder

Exact labels and placement inside the groups, the ID field's `dir="ltr"`, how the picker row looks in
ישיבה, the name of the nudge ref, whether `chairLookOf` lives in chairs.ts or a sibling, the order of
the plan's tasks.
