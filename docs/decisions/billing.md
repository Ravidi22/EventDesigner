# Billing — decisions

The long form of `.claude/rules/billing.md`: each entry's reasoning, its history and the ways it breaks, under the same bold title as the rule.

## **The billing documents are immutable, numbered SNAPSHOTS; the quote stays the thing that moves (2026-10-30, the user: "add חשבונית and הזמנה… valid and legal"; spec docs/superpowers/specs/2026-10-30-billing-documents-design.md, migration 0023 — applied to `develop` only).**

The long form is the spec named in the title, docs/superpowers/specs/2026-10-30-billing-documents-design.md: the legal frame each field answers to, the kinds, the numbering (DECIDE 5: one sequence per kind, continuing forever) and the trigger. This file began with EVE-136 (2026-12-20); the rule itself was written before decisions files existed and still carries its detail.

## **The rest of the 4-board redesign (2026-12-03, same PR).**

Built with the suppliers, production and marketplace boards in PR #14 (branch feat/2026-12-03-suppliers-redesign, the user's claude.ai/design "Billing" board, REDESIGN 4 of 4). The rule carries the whole decision; nothing further was recorded at the time.

## **Legal entity per venue — documents are issued by the business OR one of its legal entities, chosen by the event's venue (EVE-136, 2026-12-20)**

**Asked.** One business works under several legal entities: אמרה is a partnership (שותפות), another hall it runs is a company (חברה בע״מ). Billing documents and outputs must carry the right entity's name and details. Ravid decided on 2026-12-15 that the entity is chosen **per venue**.

**Built.**

- `legal_entities` holds an entity of the ISSUING organisation: name, type (`VatStatus`, which now has a fourth value, `partnership`), ע.מ/ח.פ (nine digits, unique within the business), address, phone, email, logo and bank details. `venue_billing_entities` (organisation, venue) → entity records which entity this business bills each venue's events under. No row means the organisation's own details (`studio_settings`), exactly as before. Migration 0041.
- `lib/billing/entities.ts` is pure (`check:billing-entities`); `entity-reads.ts` is plain and trusting; `entity-actions.ts` holds the actions: `fetchLegalEntities`, `saveLegalEntity`, `deleteLegalEntity`, `setVenueEntity`, `fetchEventIssuer`.
- Every document issued from now on carries `billing_documents.issuer` (`DocumentIssuer`): the seller as printed, copied at issue, in the content hash and frozen by the trigger (0041 re-creates `billing_documents_frozen` with `issuer` in the list).
- Screens: settings → חיוב ומספור has two new panels, "ישויות משפטיות" and "ישות לפי מתחם", and the numbering panel is grouped per issuer. The event drawer shows "מופק בשם" when the issuer is an entity. The quote's letterhead and the placement map's sheets take the entity's identity. The /billing ledger names the entity under the number, and the CSV gains "מנפיק" and its number as its LAST two columns.

**Why the entity is NOT a column on `venues`.** Every signed-in business may open every venue (`resolveVenueRole`'s floor is "viewer"). An entity stored on the venue row would print the venue OWNER's ח.פ on a guest studio's invoice, filing that studio's sale in another taxpayer's books. The choice belongs to the business that issues, for any venue it works at, owned or shared. A venue owner choosing for its own halls is the same row.

**Numbering: per entity (the "Done when" asked for this decision).** Every legal entity (an עוסק, a partnership, a company) is a separate taxpayer with its own tax file and its own books. הוראות מס הכנסה (ניהול פנקסי חשבונות) asks for documents numbered consecutively, with no gaps, within the books they belong to. One series shared by two entities would leave gaps in each entity's books, so it is not an option. The organisation's own details are a third taxpayer with their own series, unchanged.

- Mechanism: the entity rides in the series name. `seriesOf(kind)` is the kind alone for the business's own details, which every series before EVE-136 already is. `seriesOf(kind, entityId)` is `kind@entityId`. The counter (`document_counters`, `SELECT … FOR UPDATE`) and the unique (organisation, series, number) index already guaranteed "no gaps, no duplicates" per series, so they now guarantee it per entity without a line of the locking code changing.
- An entity's empty series may be given a start number, like the studio's (`setCounterStart` takes the series name and refuses a kind it does not know or an entity that is not the caller's).
- **To confirm with the accountant:** that a business with branches but ONE ח.פ keeps one series per kind is the reading here (entities are split by number, never by venue alone: `entityProblem` refuses an entity carrying the business's own number or another entity's).

**Decided once per event.** `entityIdForEvent` follows three rules:

- The event's LIVE ORDER fixes its issuer: the client contracted with whoever issued the order. Every later receipt, invoice and request follows it, even if the venue is moved to another entity or the event changes hall. Otherwise one sale would be split across two taxpayers' books.
- A credit note or a receipt against an invoice follows THAT invoice's issuer: only the issuer of an invoice may correct or settle it.
- Before any order, the venue's current choice decides.

To move an event with an order to another entity, cancel the order (while `cancelRefusal` allows it) and issue a new one.

**What stays the studio's.** The VAT rate, the price basis and the currency are the country's and the catalog's, not a taxpayer's. The brand also stays: instagram, signature, owner name, בס״ד and the document direction.

The phone, email and logo fall back to the studio's when the entity has none. The **bank details never fall back**: a company's payment request must not send the client to a partnership's account, so an entity without bank details prints none.

**Who.** Reading is for owners and designers (crew never reads the billing). Every write is the owner's: an entity carries the bank account a payment request sends money to. Every write is audited as `billing.entity_changed`.

An entity's NUMBER cannot change, and it cannot be deleted, once a document has been numbered under it (`entityUsed`, which counts cancelled documents too). Its name, address and bank may change, and documents already issued keep the copy they froze.

**The pre-existing gap this closed.** Before EVE-136 a document stored no seller: `/billing/<id>` printed the letterhead, the VAT standing and the ע.מ from the LIVE `studio_settings`, so a renamed studio reprinted its history under the new name.

- Every new document now freezes its issuer.
- A document from before the change still reads the live settings. Its hash is unchanged because the issuer is appended to `frozenText` only when present.
- The erase keeps the files of the logos that retained documents' issuers name (`eraseFiles`).

**The review round (PR #99, 2026-12-24).**

- **No bank account for crew.** Crew opens /outputs, and the quote and the crew sheets read the event's issuer through `fetchEventIssuer`, which any member may call. It returned the whole `DocumentIssuer`, bank included. It now returns an `IssuerLetterhead` (`letterheadOf`), for everyone: no screen that reads it prints a bank account. It is an allowlist, so a field added to `DocumentIssuer` later stays out until it is named. `withIssuer` laid over a letterhead prints no bank, never the studio's. The event drawer, which crew also opens, reads `fetchEventBilling`: for a role without `money` (ROLE_CAPABILITIES) the basis's bank and every document's frozen issuer bank come back empty. `fetchDocument` refuses crew, like the page that calls it.
- **One live order.** `liveOrder` (rules.ts, the ledger: balance, schedule, `followsId`) sorted by number, `entityIdForEvent` by `issuedAt`. Numbers of two series cannot be compared (an entity's order #1 can be newer than the studio's #1002), so two live orders, which happen only when two `issueOrder` calls race, could have taken the balance from one taxpayer's books and the issuer from another's. Both now go through `latestLiveOrder`: the latest `issuedAt`, the higher number on a tie. Within one series the two orders agree, because the number is taken under the counter's lock before `issuedAt` is stamped.
- **The races.** The issue path resolves its issuer before its transaction. A delete could commit in between (a document in the series of an entity that no longer exists; re-creating it would start a second series for the same ח.פ at 1), and so could a renumber of a not-yet-used entity (a document frozen under a number the entity no longer has). Now a save that renumbers and a delete lock the entity's row FOR UPDATE and ask `entityUsed` inside that transaction. An issue under an entity takes the row FOR SHARE before its number (issues under one entity still run side by side) and refuses when the row is gone or its number moved. The entity lock is always taken before the counter's, so the two locks never deadlock. `db:verify:billing` plays both races with a transaction held open by hand; both failed before the change.
- **Who starts a series.** `setCounterStart` checked only the organisation. Now crew is refused any series, an entity's series is the owner's and is audited as `billing.entity_changed`, and the start is written under the counter's own row lock (an issue numbered between "is it empty?" and the write would have been followed by a jump). The business's own series stayed open to a designer (until EVE-162, below: every series' start is now the owner's).
- **Taken (EVE-163, 2026-12-26, migration 0043):** a composite foreign key makes `venue_billing_entities.entity_id` the same organisation's in the database. Until then only the app kept it: the write checked it (`setVenueEntity`), and the read could not cross (`issuerFor` reads an entity only under the caller's organisation, so a foreign id read as the business's own details). Both still do; the key is defence in depth, so a write from anywhere else (a script, a future action, an AI tool) cannot map a venue to another business's entity either.
  - `legal_entities` gains `UNIQUE (organization_id, id)`, the target the key needs (`id` is the primary key, so it cannot fail). The single-column `entity_id → legal_entities.id` is replaced by `(organization_id, entity_id) → legal_entities (organization_id, id)`, `ON DELETE CASCADE` as before.
  - The migration is ordered by hand: drizzle-kit wrote the key before the UNIQUE, which Postgres refuses (42830).
  - The key fails to build if any existing row already crosses. Count first: `SELECT count(*) FROM venue_billing_entities vbe JOIN legal_entities le ON le.id = vbe.entity_id WHERE le.organization_id <> vbe.organization_id` must be 0 before `db:migrate:prod`.
  - `db:verify:billing` writes straight to the table, past the action: another business's entity is refused (23503) on insert and on update, the business's own is stored, and deleting an entity still takes its venue rows.

**How it breaks.**

- Putting the entity back on `venues`: the guest-studio leak above.
- Building a series name by hand instead of `seriesOf`.
- Reading `issuer` off the live settings for a document that has its own.
- Letting the bank details fall back.
- Choosing an event's issuer from the venue alone, which splits one sale across two sets of books.
- Comparing `series` to a kind (`series === "order"`) where `seriesKind(series)` or `kind` is meant.
- Returning a `DocumentIssuer` (bank included) from a read crew can call, instead of `letterheadOf`.
- Picking an event's live order by `number`, or by any ordering other than `latestLiveOrder`.
- Asking `entityUsed` outside the transaction that holds the entity's lock, or numbering under an entity without taking its row FOR SHARE first.

**Not built.**

- A per-entity ledger. /billing lists every issuer's documents in one month and sums their VAT together, which an accountant reporting one entity has to filter out of the CSV.
- A per-entity terms text or document direction.
- Picking the issuer per event by hand, as an override of the venue's choice.

## **Crew never touches the money; the settings row and every series' start are the owner's (EVE-162, 2026-12-25)**

**Found.** The PR #99 review round (2026-12-24), confirmed on master after its merge. `ROLE_CAPABILITIES.crew.money` is false and the screens mostly do not offer crew the billing verbs, but every export of a "use server" module is a public POST endpoint: a verb the UI hides is refused only if the action refuses it. On master a crew session could issue an order, a payment, an invoice or a payment request, credit or cancel a document, mark an original or a send and type an allocation number (all nine called `currentActor()` or `currentOrg()` and checked the organisation, never the role); rewrite the settings row, the bank account, the VAT rate and the VAT standing included (`saveSettings`, `currentOrg()` only); and read the bank account (`fetchSettings`).

**Decided (Ravid, 2026-12-25).**

- Every billing write refuses a role without `money`, by a THROW (an authorization failure is not a correction a person can make): `moneyActor()` in `lib/billing/actions.ts` is the first line of each of the nine, and of the reads that carry the books (`fetchDocument`, `fetchLedger`, `fetchCollections`). Designers keep every billing write they had.
- `saveSettings` is OWNER-ONLY: a designer is refused as well as crew. It rewrites the whole row from the copy the screen holds, and that copy is not the same for everyone (below), so the row's only writer is the person whose business it is.
- `fetchSettings` empties `bankDetails` for a role without `money`. Every member still reads the row: the quote, the crew sheets, the build sheet and the 3D export print the letterhead.
- `setCounterStart` is owner-only for EVERY series: the business's own, which a designer could set until now, as well as an entity's. Where a series starts is where a taxpayer's books begin. Every start leaves an audit row as `billing.entity_changed`: an entity's against the entity, as before, and the business's own against the organisation (`target_kind` "organization", the line "פרטי העסק: <kind> - המספור מתחיל מ־<n>"). Both are numbering changes only the owner may make, and the business is the default issuer, so one action reads right on the audit screen, which draws the line and the מסמכים chip (PR #110 review).

**The screens.** Nothing offers a call that would throw.

- /settings: פרטי העסק, הצעת מחיר and חיוב ומספור's first panel render inside a disabled fieldset for anyone but the owner (`OwnerFields`, with `ViewOnlyFlag`'s "צפייה בלבד" where `SavedFlag` stood, in `app/(app)/settings/ui.tsx`), and `useBusinessDraft` drops a patch from a non-owner instead of saving it. The series' start fields are text ("המספר הבא") for a non-owner. מיתוג מסמכים' logo is inert for a non-owner (the document style itself is `saveDocStyle`: the owner's and designers', EVE-172 below).
- Crew keeps the חיוב ומספור row in the nav (the sidebar kept "חשבונות" for crew too, and the page redirects; since EVE-172 the nav no longer lists it for crew), and the section is one line saying it is for owners and designers: a read-only copy would show an empty bank field and no entities, which reads as "none set".
- The quote's "פרטי הסטודיו" (on /outputs and the meeting's quote stage) is inert for a non-owner: `owner` comes from the server page's session (`app/(app)/outputs/page.tsx`, `app/meeting/page.tsx`) through `OutputsScreen` and `Quote` to `QuoteStudioDetails readOnly`.

**Proved.** `db:verify:billing` (section "money (EVE-162)"), with real crew, designer and owner users: each of the nine writes is refused to crew by a throw and numbers and moves nothing, then the same call WORKS for a designer (so the refusal is the role's, not a bad input's); crew reads the settings with an empty bank, a designer and the owner with it; crew and a designer are refused `saveSettings` by a throw and the row does not move, a signed-in owner saves; a designer is refused the business's own series start by a throw, a signed-in owner sets it and leaves exactly one audit row, and a refused start leaves none. 18 of its 29 new checks failed on master's actions. Each refusal must be the role guard's OWN throw (`ROLE_REFUSED`, the three guards' messages): a bad id or a broken query throws too, and counting any throw would keep the checks green on the wrong failure (PR #110 review). The script refuses a DATABASE_URL that is not this machine (`refusal`, as `db:verify:isolation`) and runs in CI's isolation job; its two races wait until the action's backend is queued behind the held lock (`pg_blocking_pids`), never on a fixed sleep.

**How it breaks.**

- A new billing write that starts with `currentActor()` or `currentOrg()` instead of `moneyActor()`.
- Saving a settings row read by a role without `money`: its `bankDetails` is "" and the save would empty the business's bank account. This is why the row's writer is the owner alone, and why a section must never get its own `saveSettings` path for a non-owner.
- A new screen that edits the settings row (or a series' start) without asking whether the person is the owner: it offers a save that throws.
- Returning `{ error }` for a role refusal: a refused call must throw, or a caller reads it as a correctable failure.

**Not done (open).**

- **EVE-172**, crew and the rest of the money: done, in the next entry.
- **EVE-173**, the branding logo saved from a stale copy of the settings row: done, in docs/decisions/events-dashboard-settings.md ("The letterhead's pictures are written alone").

## **Crew sees no money for an event; the studio-wide settings are the owner's and designers' (EVE-172, 2026-12-25)**

**Found.** What EVE-162 left open (its "Not done" list above), plus a grep for every other export that hands a member a price, a cost or a total. On master a crew session read the event drawer's billing (`fetchEventBilling`, every document and its amounts, the bank stripped) and the counters; read, autosaved and ISSUED the quote (`lib/quotes/actions.ts`: four actions on `currentOrg()`); read, wrote and deleted the event's expenses and read its margin (`lib/suppliers/actions.ts`); and read and sent the orders to suppliers and read the procurement forecast, both carrying unit costs (`fetchOrders`, `sendOrder`, `setOrderStatus` in `lib/orders/actions.ts`, `fetchProcurement`). It could also rewrite every studio-wide setting: the document style, the meeting flow, the checkpoint offsets, the setup day, the stage rules, the stage templates and the saved colours, all checked only by the organisation.

**Decided (Ravid, 2026-12-25).** "Crew sees NO money for an event." "Studio-wide settings: the owner AND designers may change them; crew may not, and crew is refused by throwing. Crew can still READ them wherever a screen needs them."

- The guards live in ONE plain module, `lib/team/role-guard.ts` (not "use server": it is not an endpoint): `moneyActor()` (moved from lib/billing/actions.ts) and `studioSettingsActor()`. Both read `currentActor()` and throw for a role without the capability; `ROLE_CAPABILITIES` gains `studioSettings` (owner and designer true, crew false).
- `moneyActor()` is the FIRST line of `fetchEventBilling` and `fetchCounters` (the bank-stripping copy for crew is gone: crew gets no copy at all); of the four quote actions; of `fetchExpenses`, `saveExpense`, `removeExpense`, `fetchEventMargin` and `fetchProcurement`; and of the studio's half of the orders (`fetchOrders`, `sendOrder`, `setOrderStatus`). A supplier's half (`fetchIncomingOrders`, `answerOrder`) is the supplier business's own and stays on `currentActor()`.
- `fetchSuppliers` stays readable to crew (a supplier's name and phone are the day's work: who is bringing what), without the spend: for a role without `money` the expenses are not read, so `spent` and `outstanding` are 0.
- `studioSettingsActor()` is the first line of `saveDocStyle`, `saveMeetingFlow`, `resetMeetingFlow`, `saveCheckpointOffsets`, `resetCheckpointOffsets`, `saveSetupRules`, `saveStageRules`, `saveStageTemplate`, `deleteStageTemplate`, `addSavedColour` and `removeSavedColour`. Every read stays on `currentOrg()` for every member.
- The MCP route already refuses crew outright (403), and its quote tools check `seesMoney` before the reads; an AI app acts as the token's person, so a designer's connection keeps working.

**The screens.** Nothing offers crew a call that would throw. The client learns the role through `StudioRoleProvider` / `useRoleCan` (`components/studio-role-context.tsx`), set from the session by the (app) layout and /meeting; it decides which controls exist, never what data comes back, and outside a provider it answers as crew, the narrowest role.

- The event drawer: no billing fold and no `fetchEventBilling`, and the waiting list drops "the quote" and "a late payment". The sharing fold is gone for crew too: `fetchEventClients` already refused crew ("crew cannot share events"), so the fold failed and the server logged a 500 on every open. The booking drawer: no billing section.
- /outputs and the meeting's outputs: no quote document for crew (DECIDE): the rail drops it, the screen opens on the map set (`openingView`, `shownViews` in outputs-pending.tsx), even for `?view=quote`, and `fetchIssuedQuote` is not called.
- /settings: the counters are not read for crew; מצב פגישה, לוח זמנים להפקה, יום ההקמה, במות and מיתוג מסמכים render inert for crew (`StudioFields`, with `ViewOnlyFlag`, settings/ui.tsx; the branding groups open to be read in a disabled fieldset).
- The studio: no "תבנית" save group and no template bins for crew; a template is still placed. The colour picker: crew picks from the saved row, never adds or removes a swatch.
- /suppliers sends crew to the dashboard, as /billing does; the nav lists neither for crew (`NavItem.money`), and the drawer's production section drops its two links there.

**Proved.** `db:verify:billing`, section "the rest of the money and the studio-wide settings (EVE-172)", with real crew, designer and owner users: each of 14 money calls and 11 settings writes is refused to crew by the guard's OWN throw (`ROLE_REFUSED`), and the quote, the draft's revision, the expense, the order and the settings snapshot do not move; crew still reads the six settings reads, and reads the suppliers with spent and outstanding 0 where a designer reads the spend; then every call WORKS as a designer and as the owner (the positive control). 29 of its checks failed on master's actions (every crew refusal, the two "moved nothing" checks, the spend strip, and a designer's expense read that crew's unguarded delete had emptied).

**How it breaks.**

- A new money read or write that starts with `currentActor()` or `currentOrg()` instead of `moneyActor()`; a new studio-wide setting written without `studioSettingsActor()`.
- A screen that calls one of them for crew without asking `useRoleCan`: it logs a 500 and shows a failure where the screen should have nothing.
- Deciding DATA with `useRoleCan`: the server decides what comes back; the context only hides controls.

**Not done (open).**

- All four are done by EVE-182 (the next entry): the catalog's prices and costs, the marketplace's and the menus' prices, the supplier and sourcing writes, and the catalog writes; `deleteEvent` stays open to crew by Ravid's choice.

## **Crew sees no price and edits no catalog row; crew counts the stock and deletes events (EVE-182, 2026-12-25)**

**Found.** EVE-172's "Not done" list. On master a crew session was handed every row's `unitPrice` AND `costPrice` in the page data of /catalog, /studio, /outputs and /scene (`fetchProducts`), the supplier shops' wholesale prices (`fetchMarketplace`) and a copy's source price (`fetchSourceStatus`); a venue's crew read its menu packages' prices (`fetchMenu`, and the booking drawer's price table), a supplier's crew the unit cost on every incoming order line (`fetchIncomingOrders`). Crew could also write the whole catalog: `saveProduct`, `importProducts`, `removeProduct`, the two stage installs, the photo write, the marketplace's `addToCatalog` and `acceptSourcePrice` (both write `costPrice`), and the suppliers and the sourcing (`saveSupplier`, `removeSupplier`, `assignSupplier`, `assignSupplierMany`, `setSourcing`), all checked only by the organisation.

**Decided (Ravid, 2026-12-25).** "(a) Stock counts: YES, crew may still change stock counts. Crew gets a STOCK-ONLY save: a narrow action, or a server-side branch that accepts only the stock field from crew and refuses any other field. The screen should offer crew only the stock control." "(b) Deleting events: YES, crew may delete events. So `deleteEvent` keeps letting crew delete. Don't add a role guard there. Keep the existing billing-documents protection exactly as it is."

**Built.**

- `catalogActor()` joins `moneyActor()` and `studioSettingsActor()` in `lib/team/role-guard.ts`: `currentActor()` then `ROLE_CAPABILITIES[role].catalog`, a THROW for crew ("not allowed: this role does not edit the catalog"). It is the first line of `writeProduct`, `writeNewProducts` and `writePhoto` (lib/catalog/product-write.ts, so `saveProduct`, `importProducts`, the photo and every AI-app write go through it), of `removeProduct`, `installStageBasics`, `installStageParts`, `addToCatalog`, `acceptSourcePrice`, `assignSupplier`, `assignSupplierMany` and `setSourcing`. `saveSupplier` and `removeSupplier` take `moneyActor()` (a supplier row carries the spend); `fetchSuppliers` stays readable to crew as EVE-172 left it.
- The prices are stripped ON THE SERVER: `withoutPrices` / `catalogForRole` (lib/catalog/price-strip.ts, pure, `check:price-strip`) take `unitPrice` and `costPrice` off the row and every variant (the keys are gone, not set to `undefined`), and `fetchProducts` answers through it for a role without `money`. Every page that hands crew the catalog reads `fetchProducts`, so one seam covers /catalog, /studio, /outputs, /scene and the sketch seed. The marketplace leaves `wholesalePrice` out of every item and of `fetchSourceStatus`'s answer (the private `sourceStatusOf` keeps it for `acceptSourcePrice`); `fetchMenu` answers with `withoutMenuPrices` (lib/menus/types.ts: every package price and extra at 0); `fetchIncomingOrders` drops each line's `unitCost`.
- The stock-only save is its OWN action, `saveStockCount(productId, stockQty)` (lib/catalog/actions.ts): `currentOrg()` for every member, ONE column (`stock_qty`, with `updated_at`), a whole number through the drawer's own rule (`stockQtyProblem`, product-values.ts; a fraction is an `{ error }`), `null` clears it, and only an owned, non-composite row of this business (a rented or composite row throws: they keep no count). It takes no other field, so nothing a crew screen holds can reach a price. Its isolation case is in lib/db/isolation/cases/money.ts.
- `deleteEvent` has NO role guard, on purpose; its billing-documents refusal is unchanged and the same for every role. An issued QUOTE (not a billing document) still goes with the event for any member, as Ravid chose.
- The AI route was already closed to crew (`connectRefusal` requires `catalog`); a designer's or owner's connection keeps writing the catalog through the same guarded `writeProduct`.

**The screens.** Nothing offers crew a call that would throw, and the server decides the data.

- /catalog: no "מוצר חדש", no import, no export (the export carries prices), no price sort, no bulk sourcing bar, no duplicate or delete, no price rows on the cards. The card's one verb is "ספירת מלאי", which opens `StockDialog` (app/(app)/catalog/stock-dialog.tsx): the name, the facts, ONE whole-number field, a line saying the rest is the owner's and designers', and for a row that keeps no count a sentence saying why. The drawer and the build sheet's save are not mounted for crew.
- /studio: crew places what the catalog has and saves nothing into it: no composite from a selection, no table-design save or bin, no new place setting, no "edit item" from the end panel or the rail, no add or duplicate; the stage basics, the stage parts and a custom carpet are not installed for crew (a hint says the owner or a designer adds them).
- /marketplace and a shop page send crew to the dashboard. The gallery's builder does not sync a photo into the catalog for crew.
- Venues: the booking drawer and form show no menu price, the menus screen no price figure and no price field. Suppliers: /orders shows no total for crew.

**Proved.** `db:verify:crew-catalog` (lib/catalog/verify-crew.ts, in CI's isolation job) in throwaway studio, supplier and venue organisations with REAL owner, designer and crew users: crew's catalog, marketplace, shops, source status, venue menu and supplier inbox carry no key that names a price or a cost, while a designer or owner reads them; each of 12 crew writes is refused by a guard's OWN throw and the database snapshot does not move; `saveStockCount` works for crew, writes `stock_qty` alone, answers priceless, refuses a fraction with an `{ error }` and a rented row with a throw; crew deletes an event, and an event with a billing document is refused to crew AND the owner; then all 12 writes work as a designer and as the owner.

**How it breaks.**

- A new catalog or supplier write that starts with `currentOrg()` instead of `catalogActor()` (or `moneyActor()`).
- A new read that hands a member products without `catalogForRole`, or a new page that reads the table itself instead of `fetchProducts`.
- Widening `saveStockCount` to "a few more fields": crew's copy of a row has no prices, so any save of a whole row from it would zero them.
- Deciding data with `useRoleCan`: it only hides controls.

**Not done (open).**

- A venue's crew still opens the menus editor; its saves were already refused (`requireVenueActor`), so it is a screen that fails, not a leak.
- A supplier's crew still answers an incoming order (`answerOrder`), unchanged, and has no stock control on its own catalog.

**The follow-ups (EVE-192, 2026-12-25, from #134's review).**

- **A drawer left open does not undo crew's count.** `saveProduct` wrote the whole row, and with no `unchangedSince` a designer's drawer left open on a row saved the `stockQty` it was opened with: crew counted 15, the designer saved another field, and the count went back to what the drawer held. Smaller of the two safe options: `saveProduct(product, { stockChanged })` (lib/catalog/types.ts `SaveProductOptions`) writes an EXISTING row's `stockQty` only when `stockChanged` is true, and `writeProduct` leaves the column out of its UPDATE otherwise (`keepStock`; a new row is inserted with its count either way). The drawer says so when its count was changed (`stockCountChanged(draft, baseline)`, product-values.ts: 0 and absent are the same answer), through `useDrawerExit`'s save, `DrawerOnSave` and `saveExplained`. The default is to keep: every other whole-row save of a row read a while ago (the gallery's photo sync, the build sheet's specs, the studio's set update) keeps crew's count without saying anything. Re-reading the stock before saving was the other option: a second request, and still a window between the read and the write. The AI tools call `writeProduct` directly with `unchangedSince`, unchanged: a count crew saved meanwhile bumps `updated_at` and their stale write is refused. A malformed options argument throws. `db:verify:crew-catalog` proves it: crew saves 15 while the designer's drawer holds 40, the drawer's rename lands and the count stays 15; a drawer that changed the count writes it; a new row keeps its count.
- **A supplier keeps no stock count.** `saveStockCount` now takes `currentActor()` and refuses an organisation that is not a studio by a throw (a request no screen makes, like a rented row): the stock dialog already said a supplier's catalog keeps no count (`keepsStockCount`), and the drawer asks a supplier for none. Proved for a supplier's owner and its crew on its own row.
- **The price sort on a shared device.** A remembered `catalog.sort` of `price-*` showed crew "newest" in the bar while the list was still sorted by (absent) prices. `shownSort(sort, priced)` (lib/catalog/order.ts, `check:catalog-order`) turns it to newest once, in the catalog screen, and that one value goes to both the bar and the list; the loading bar and the studio's rail read it the same way. The remembered choice is left for the designer.
- **A view reads prices.** `db:verify:view-as` now asserts that the fixture row's `unitPrice` (45) is in the catalog an operator reads under a view (the owner's view, never crew's stripped copy).
- **Copy.** The owner's and designer's empty catalog no longer guesses a gender ("שאיתם מלבישים", "שמוסיפים", "הוספת מוצר ראשון").

**The follow-ups (EVE-196, 2026-12-26, from #145's review; all three were there before it).**

- **A copy is not counted.** The studio's "שכפול" (the catalog rail's, opened in the drawer as a new row) copied `...p` whole and kept `stockQty`, `visibility` and `sourceProductId`/`sourceOrgId`, while the catalog's own "שכפול" cleared them. A row counted 40, duplicated from the studio, was inserted counted 40 (a NEW row is stored with its count, EVE-192), so procurement counted 80 on the shelf; the copy of a public row was public at once. Both now build the copy with one helper, `productCopy(p, id, newId)` (lib/catalog/product-copy.ts, `check:product-copy`), which also clears the four fields derived on read for the original (`builtIn`, `defaultChair`, `createdAt`, `updatedAt`). The check holds both screens to the helper: each calls it in code (not only in a comment), and neither re-ids a shade by hand. Across app/, lib/ and components/, no file spreads the helper's copy to lay fields back over it, and only the helper names a copy "(עותק)", so a third "שכפול" that builds its own copy fails too (#147 review).
  - The studio still opens the copy with id "": the drawer reads an id as "editing a saved row" (`isEdit`, the delete button, a set's `openBlocked`) and mints the id at the save. So a shade map keyed by the row's OWN id (a variantless row's shade) has no id to follow there and goes, as before; the catalog's copy keeps it under the new id. The drawer never writes such a key (it keys finishes by shade), so only a row written elsewhere has one.
  - The other places that make a row out of another were looked at, and none takes the helper: the marketplace's `addToCatalog` makes a marketplace copy on purpose (a source, the supplier's price as our cost, the files copied under our prefix) and already drops the count; `join-studio.ts` moves a member's rows into the studio the member joins (the old ones become unreachable, so nothing is counted twice); a set, a table design, a composite from a selection and the stage's missing pieces are NEW rows built from scratch, not copies of a row; the AI tools create from typed input and update in place.
- **A venue's count is refused too.** `saveStockCount` refused a supplier by kind, but no test called it from a venue organisation. `db:verify:crew-catalog` now does, for its owner and its crew, on the venue's own owned row.
- **Who asks, before what is asked.** `saveStockCount` checked the count before `currentActor()`, so a signed-out POST of 2.5 was answered with the Hebrew `{ error }`. It now asks who is signed in first (and refuses a business that is not a studio), as `writeProduct` and every other action do; the `{ error }` is only for a signed-in studio member. `db:verify:crew-catalog` sends 2.5, −1 and 12 signed out: each throws, and the count stays.

## **Billing is closed until the legal work is done (2026-12-30, EVE-16)**

The billing stays closed and opens as a feature of its own once the tax-document work in EVE-16 is done: allocation numbers from the Tax Authority, a signature, the uniform-structure export, and the accountant's answer on registering the software.

- **One question, `billingOpen()`, closed by default.** A deployment that forgets `NEXT_PUBLIC_BILLING_OPEN` issues nothing. It is NEXT_PUBLIC because the screens ask it too, so it is read at build time: opening it takes a new deployment.
- **What closes:** the four actions that issue (`issueOrder`, `recordPayment`, `issueInvoice`, `issuePaymentRequest`), the חשבונות row, לגבייה, "מסמך חדש", the drawer's order, payment and document buttons, and in the settings the bank details, the series and the legal notes. The order and the payment request are not tax documents, but an order's balance only falls with receipts, so half a billing would show every client as owing.
- **What stays:** the quote, the VAT and the legal entities (the quote reads them), and every document already issued. The law wants those kept and corrected, so `creditDocument`, `cancelDocument`, `markOriginal`, `markSent` and `setAllocationNumber` never ask. `/billing` answers with the ledger alone, with no row leading to it.
- **The client's yes** is `confirmEvent`: the drawer's one button when billing is closed. A venue has no quote to send, so its "הלקוח סגר" was refused with "send a quote first"; a venue is no longer asked for one. Before, only its order could confirm it.
- **The checks** run with it open (lib/db/isolation/env.ts, e2e/env.ts); `db:verify:billing` closes it once and proves the four refusals.
