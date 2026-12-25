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
- **Not taken:** a composite foreign key making `venue_billing_entities.entity_id` the same organisation's in the database. The write checks it (`setVenueEntity`), and the read cannot cross either: `issuerFor` reads an entity only under the caller's organisation, so a foreign id reads as the business's own details. It would need a new migration; a follow-up.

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

- /settings: פרטי העסק, הצעת מחיר and חיוב ומספור's first panel render inside a disabled fieldset for anyone but the owner (`OwnerFields`, with `ViewOnlyFlag`'s "צפייה בלבד" where `SavedFlag` stood, in `app/(app)/settings/ui.tsx`), and `useBusinessDraft` drops a patch from a non-owner instead of saving it. The series' start fields are text ("המספר הבא") for a non-owner. מיתוג מסמכים' logo is inert for a non-owner (the document style itself is `saveDocStyle`, untouched).
- Crew keeps the חיוב ומספור row in the nav (the sidebar keeps "חשבונות" for crew too, and the page redirects), and the section is one line saying it is for owners and designers: a read-only copy would show an empty bank field and no entities, which reads as "none set".
- The quote's "פרטי הסטודיו" (on /outputs and the meeting's quote stage) is inert for a non-owner: `owner` comes from the server page's session (`app/(app)/outputs/page.tsx`, `app/meeting/page.tsx`) through `OutputsScreen` and `Quote` to `QuoteStudioDetails readOnly`.

**Proved.** `db:verify:billing` (section "money (EVE-162)"), with real crew, designer and owner users: each of the nine writes is refused to crew by a throw and numbers and moves nothing, then the same call WORKS for a designer (so the refusal is the role's, not a bad input's); crew reads the settings with an empty bank, a designer and the owner with it; crew and a designer are refused `saveSettings` by a throw and the row does not move, a signed-in owner saves; a designer is refused the business's own series start by a throw, a signed-in owner sets it and leaves exactly one audit row, and a refused start leaves none. 18 of its 29 new checks failed on master's actions. Each refusal must be the role guard's OWN throw (`ROLE_REFUSED`, the three guards' messages): a bad id or a broken query throws too, and counting any throw would keep the checks green on the wrong failure (PR #110 review). The script refuses a DATABASE_URL that is not this machine (`refusal`, as `db:verify:isolation`) and runs in CI's isolation job; its two races wait until the action's backend is queued behind the held lock (`pg_blocking_pids`), never on a fixed sleep.

**How it breaks.**

- A new billing write that starts with `currentActor()` or `currentOrg()` instead of `moneyActor()`.
- Saving a settings row read by a role without `money`: its `bankDetails` is "" and the save would empty the business's bank account. This is why the row's writer is the owner alone, and why a section must never get its own `saveSettings` path for a non-owner.
- A new screen that edits the settings row (or a series' start) without asking whether the person is the owner: it offers a save that throws.
- Returning `{ error }` for a role refusal: a refused call must throw, or a caller reads it as a correctable failure.

**Not done (open).**

- **EVE-172**, crew and the rest of the money:
  - The event drawer's "הצעת מחיר ותשלומים" fold is still drawn for crew (PR #99 decided crew reads it without the bank). Its issue buttons are offered to crew and now fail with the dialogs' own failure line. Hiding the fold, or its verbs, for a role without `money` is a separate UI change.
  - `fetchEventBilling` and `fetchCounters` still answer crew: the drawer's read strips the bank but still carries the documents and their amounts, and the counters carry no money.
  - The quote actions (`fetchIssuedQuote`, `fetchQuoteDraft`, `saveQuoteDraft`, `issueQuote` in `lib/quotes/actions.ts`) and the expense actions (`fetchExpenses`, `saveExpense`, `removeExpense`, `fetchEventMargin` in `lib/suppliers/actions.ts`) still answer crew.
  - The studio-wide settings writes (`saveDocStyle`, the meeting flow, the checkpoint offsets, the setup and stage rules, the stage templates) still check only the organisation.
- **EVE-173**: the branding logo is saved from a stale copy of the settings row.
