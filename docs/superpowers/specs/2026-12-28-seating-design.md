# Seating (סידור הושבה): the guest list, guests on tables, the hall's sheets (EVE-213)

Version 1.0 | 2026-12-28 | **Spec only. No code yet.** It is the "phase 3 seating chart" of [2026-10-16 client side](2026-10-16-client-side-design.md) §6 #5 and DECIDE 7, and the "guest list, seating, hostess, later" of [2026-10-30 venue owners](2026-10-30-venue-owners-design.md) §8 / DECIDE 10. Its sibling is [2026-12-28 client side phase 2](2026-12-28-client-side-phase-2-design.md) (EVE-212), whose portal tabs hold this one. Each **DECIDE** in §10 is a product call with a recommendation.

Ravid, 2026-12-28 (answers 6a, 7a): the **client pastes the guest list**: an Excel copy-paste, a CSV or a WhatsApp list, mostly in HEBREW. Guests are grouped by **CATEGORY** (משפחת הכלה, חברים מהעבודה…), with **sides**. The client drags guests, or whole groups, onto tables. A table's seated count becomes **DERIVED** from its guests. The designer and the linked venue owner see it. Two outputs: the hall's **seating sheet** (table → names) and an **A–Z entrance list** (name → table), both legible in black and white. **RSVP is a separate later round** (noted in §9, not specified here).

---

## 0. What exists (verified in the code, 2026-12-28)

| Piece | Where | Today |
| --- | --- | --- |
| A table's occupancy | `DesignTable.seated?: number` (lib/design-document/types.ts ~58). Its comment says it is TYPED only because "there is no guest list in this app to reduce". `BenchSpec.seated` is the same for a standalone banquette. | Typed by the designer (and by a client in a proposal: the `seated` aspect in `delta.ts`). Drawn as `4/12` under the number, in alert ink when over. |
| A block's occupancy | `groupSeated` / `spreadSeated` (lib/design-document/groups.ts) | A block is one numbered unit, and its typed number is spread over the members. |
| What gets numbered | `numberedUnits(doc, benches)` → `NumberedUnit { id, number, tableIds, kind: table\|group\|bench, placementId?, unnumbered?, reserve? }`; `tableLabel`, `reserveLabels` (EVE-175: R, R1…) | The one list of seatable units. |
| The count | `seatCount(doc, lookups)` (lib/design-document/seat-count.ts, `check:seat-count`): tables, benches, sofas, total, `seated`, reserve | `seated` sums the typed fields. |
| The event's guest count | `events.guests integer` | Typed. While linked to a venue it FOLLOWS the booking (`followBooking`, venue is the authority). `event_hosting.final_guests` / `final_closed_at` / `special_meals` (per-meal counts: `SpecialMeal` = vegetarian \| vegan \| gluten_free \| other, lib/hosting/types.ts) are the venue's. |
| Who reaches an event | studio: `currentOrg()` + `StudioRole` (`ROLE_CAPABILITIES`: crew has `events` but not `money`); client: `event_clients` (editor \| viewer), `sharedEvent()` in lib/client-portal/actions.ts; venue: `event_links` (lib/event-links, plain reads; `hostingForDesigner`, `designerHallSketch` → `hallPassOf`) | |
| Outputs | /outputs: `DocShell`, A4 `<section data-quote-page>` pages packed by `paginate`, `docTheme(…, { ink: true })` for crew sheets, LRI…PDI around number ranges (`formatTables`), `MONO` B&W map | No seating document. |
| Data rules | every table in `lib/account/tables.ts` (`check:account-tables`); `db:verify:isolation` needs a case per action (`lib/db/isolation/cases/`); generated migrations, production first | |

---

## 1. The definition

**The guest list is the event's own list of PARTIES. Each party sits at one table. A table's occupancy is the sum of the parties seated there, and nobody types it any more.**

- A **party** (רשומה) is one line of the list as the couple thinks of it: "דני ורותי לוי (2)", "משפחת כהן (5)", "יוסי". It has a name as written, a count of people, a category, optionally a special meal and a note.
- A **category** (קבוצה) is the couple's grouping ("משפחה קרובה", "חברים מהעבודה", "חברי הצבא"). Each category belongs to a **side** (צד) or is shared. The two sides are named per event ("צד הכלה" / "צד החתן", "צד אמא" / "צד אבא"…).
- **Seating** is assigning a party to a seating unit of the DESIGNER'S CURRENT DRAWING: a lone table, a block (by any of its tables), or a standalone banquette. A party sits whole at one unit (DECIDE 4). Splitting a family across two tables means splitting the party into two lines.
- **The seated count is derived:** for an event that has a guest list, every surface's `n/seats` reads the sum of the counts of the parties at that unit. An event with no list keeps today's typed `seated` untouched (§2.4).
- **The list lives in Postgres rows, not in the drawing.** Guest names are personal data of people who never signed up for anything. They must be exportable, deletable on their own and with the event, isolated per business, and kept out of everything that does not need names (3D, share links, crew sheets, AI by default).
- **Seating is not a proposal.** Placing guests does not change the drawing: no table moves, nothing is quoted or packed differently. So a client editor writes guests and seats DIRECTLY, without the designer's approval. The designer sees it live and can **lock** it (§4.6).

---

## 2. Data model (one migration; production first)

### 2.1 `event_seating`: the list's header (one row per event, created on first write)

| Column | Type | Stored / derived | Notes |
| --- | --- | --- | --- |
| `event_id` | uuid PK → events (cascade) | stored | |
| `organization_id` | uuid | stored | The event's studio. |
| `side_labels` | text[] default `{}` | stored | Up to 2 names. Empty = "צד א׳" / "צד ב׳" on screen until named; suggestions by event type. |
| `locked_at`, `locked_by` | timestamptz, uuid → users (set null) | stored | The studio's lock (§4.6). Null = open. |
| `revision` | integer default 0 | stored | Bumped by EVERY guest/group write of this event (same transaction). Screens poll it cheaply to refetch (§4.2). |
| `updated_at` | | stored | |

### 2.2 `guest_groups`: categories

| Column | Type | Stored / derived | Notes |
| --- | --- | --- | --- |
| `id` | uuid PK | stored | |
| `organization_id`, `event_id` (cascade) | | stored | |
| `name` | text | stored | 1–60 chars; unique per event (case- and space-folded). |
| `side` | smallint null | stored | 1 \| 2 \| null (= shared, "משותף"). |
| `position` | integer | stored | The couple's order. |
| `created_at` | | stored | |
| *people in it, seated / not* | | **derived** | Sums over its parties. |

### 2.3 `guests`: parties

| Column | Type | Stored / derived | Notes |
| --- | --- | --- | --- |
| `id` | uuid PK | stored | |
| `organization_id`, `event_id` (cascade) | | stored | |
| `group_id` | uuid → guest_groups (set null) | stored | Null = "ללא קבוצה". |
| `name` | text | stored | As written, NFC-normalised, bidi controls stripped; 1–120 chars. |
| `count` | smallint default 1, check 1–30 | stored | People in the party. |
| `seat_at` | text null | stored | A seating-unit REFERENCE in the designer's drawing: a `DesignTable.id` (for a block, any member's), or a standalone banquette's `Placement.id`. Not a foreign key: the drawing is jsonb. Null = not seated. |
| `meal` | text null | stored | A `SpecialMeal` key (lib/hosting/types.ts), × the whole party (DECIDE 9). |
| `note` | text default `''` | stored | ≤ 300 chars ("כיסא גלגלים", "ליד הבמה"). |
| `position` | integer | stored | Order inside its group (paste order). |
| `created_by` | uuid → users (set null) | stored | |
| `created_at`, `updated_at` | | stored | |
| *the unit it sits at* | | **derived** | `unitOf(seat_at, doc)`: the `NumberedUnit` whose `tableIds` include it, or whose `placementId` is it; else **orphaned** (the table was removed). |
| *sort key* | | **derived** | §3.2. |
| *"how many?" chip* | | **derived** | Name starts with a family word (משפחת / משפ׳ / ומשפחה) and `count` is 1. |
| *possible duplicate* | | **derived** | Two parties with the same folded sort key. |

Indexes: `guests (event_id, group_id, position)`, `guests (event_id, seat_at)`, `guest_groups (event_id, position)`.

No phone, email or address is stored in this round (§3.1 drops a phone found in a pasted line). RSVP brings contact details with its own privacy terms (§9).

### 2.4 The seated count: derived, and what happens to today's typed `seated`

- `seatedByUnit(doc, guests, benches) → Map<unitId, number>`, pure (lib/seating/units.ts).
- `seatCount(doc, lookups, seatedByUnit?)`: when the map is given, `seated` (and every unit's `n/seats` on the plan, the inspector, the client's canvas, the placement-map readout) reads it instead of the typed fields.
- **The rule: an event "has a guest list" when it has at least one `guests` row.** Then the derived count wins everywhere. Without one, the typed `seated` is read exactly as today.
- **No data migration of `seated`.** The typed values stay in the jsonb, untouched and unread while a list exists. Deleting the whole list brings them back, which is honest: they are the designer's old notes. The studio inspector hides the typed field when a list exists and shows "8 לפי רשימת האורחים" read-only. `delta.ts`'s `seated` aspect is dropped from a client's proposal when the event has a list (sanitize), so nobody types over derived data.
- `DesignTable.seated`'s comment is rewritten when this ships: typed only for events with no list.

---

## 3. The pure core (lib/seating/, no DOM, each with a `check:*`)

### 3.1 Parsing a pasted list: `parseGuestList(text) → { rows: ParsedParty[], skipped: { line, why }[] }` (`check:guest-parse`)

**Clean first:** NFC; strip bidi controls (U+200E/F, U+202A–E, U+2066–9), zero-width characters (U+200B–D, U+FEFF) and emoji (`\p{Extended_Pictographic}`, variation selectors); NBSP → space; ״ / " and ׳ / ' unified; collapse spaces. Limits: ≤ 2000 rows, ≤ 200 KB of text.

**Find the shape:**

1. **Excel / Google Sheets paste** = tab-separated (≥ half the non-empty lines hold a tab). The first row is a header when its cells match known words:
   - name: שם · שם מלא · אורח · מוזמן · name · full name
   - first / last name: שם פרטי + שם משפחה (joined "פרטי משפחה")
   - count: כמות · מס׳ · מספר · מוזמנים · אורחים · count · qty · guests · pax
   - category: קבוצה · קטגוריה · group · category
   - side: צד · side
   - meal: מנה · תזונה · meal · diet
   - note: הערה · הערות · note

   With no header, column 1 is the name and a column of small integers is the count.
2. **CSV**: commas with a stable column count and a recognised header, or quoted fields (RFC 4180, `""` escapes). Otherwise a comma is NOT a column separator.
3. **A plain list** (WhatsApp or notes), line by line:
   - **WhatsApp export prefixes** are dropped: `[28/12/2026, 10:15:03] שם:` and `28.12.2026, 10:15 - שם:`.
   - **Bullets and numbering** are dropped: `•`, `-`, `–`, `*`, `▪`, `✓`, `1.`, `1)`, `א.`.
   - **A heading** is a line with no count that ends with `:`, or is wrapped in WhatsApp bold `*…*`, or is a known side phrase ("צד הכלה", "צד החתן", "צד אמא", "צד אבא", "משותף"). It becomes the CATEGORY (or the SIDE) of the lines under it until the next heading.
   - **The count, wherever it is written:** `(2)`, `[2]`, `x2` / `×2` / `* 2`, `2 איש` / `אנשים` / `מוזמנים` / `אורחים`, `- 2` at the end, `2 -` at the start, `+1` / `+ בן/בת זוג` / `+ זוג` (= the named person + 1), a word "זוג" (= 2).
   - **"דני ורותי"** with no count → 2, when the line is two or three words and one word starts with ו after a space ("ורד כהן" alone is not split: the ו must follow another name). It shows "חושב: 2" in the preview and is never silent.
   - **A comma inside a plain line** separates people only when there are ≥ 3 parts or every part has ≥ 2 words; "כהן, דני" stays one name.
   - **A phone number** (Israeli or international pattern) in a line is REMOVED from the name and not stored; the preview says "מספרי טלפון לא נשמרים".
   - A line that is empty after cleaning, a lone number, or a URL is skipped with its reason.

**The preview, before anything is written:** a table of the parsed parties (name, count, category, side, meal, note) with "חושב" chips where something was inferred, "כמה?" on a family with count 1, "כפול?" on a duplicate (also against the parties already in the list), and the skipped lines with their reason. Every cell is editable, and rows can be unticked. "ייבוא 240 רשומות (312 אורחים)" writes ALL-OR-NOTHING in one transaction. **Re-pasting** later: a party whose folded name already exists is unticked by default, with "עדכון" to take the pasted count, category and meal instead (DECIDE 5).

### 3.2 Hebrew sorting: `guestSortKey(name)`, `compareGuests` (`check:guest-sort`)

- Title words are stripped for the KEY only (the printed name stays as written): משפחת · משפ׳ · מר · גב׳ · גברת · ד״ר · דר׳ · הרב · הרבנית · פרופ׳ · עו״ד · רס״ן…
- `Intl.Collator("he", { sensitivity: "base", numeric: true, ignorePunctuation: true })`. Niqqud is ignored. Final letters sort with their base letter (ך = כ) through the collator's base sensitivity, checked by the check.
- **Order of scripts:** Hebrew א–ת first, then Latin A–Z, then anything else. Arabic and Russian names are sorted by their own collator inside "anything else".
- **Sort by what?** The entrance list sorts by the name AS WRITTEN after the title (first word first), which is how a guest says their name at the door. "משפחת כהן" sorts under כ. A list option "לפי שם משפחה" sorts by the LAST word (DECIDE 6).

### 3.3 Units: `seatingUnits(doc, benches)`, `unitOf(ref, units)`, `seatedByUnit` (`check:seating-units`)

- A table ref inside a block resolves to the BLOCK. **Ungrouping** a block: its parties stay on the member they reference. Every party seated through the block references its FIRST member, so after ungrouping they all sit at that member, and the over-count shows in alert ink for the designer to fix (DECIDE 4).
- A ref that resolves to nothing is **orphaned**. It shows in its own list, "שולחן שהוסר", until re-seated or cleared. No data is changed behind anyone's back.
- A reserve unit (R) may be seated. It counts in the derived `seated`, and the reserve line says so (DECIDE 8).

### 3.4 The sheets: `seatingSheet(...)`, `entranceList(...)` (`check:seating-sheets`)

- **Seating sheet:** every numbered unit in number order (then R, then unnumbered units by their label), each with `n/seats`, then its parties: name, count when > 1, category, and a meal mark. Then "ללא שולחן" and "שולחן שהוסר".
- **Entrance list:** every party once, in `compareGuests` order, under letter headings (א, ב… then A, B…), with its table LABEL (`tableLabel` / reserve label), the count when > 1, and a "—" for unseated.
- Each party appears exactly once on each sheet; the counts sum to the list's total; number ranges are wrapped LRI…PDI; every name is a bidi-isolated run (`<bdi>`), so "David Cohen" in a Hebrew line never reorders its neighbours.

---

## 4. Behaviour per surface

### 4.1 Who may do what

| | Read names | Edit list, seat | Lock / unlock | Delete the whole list | Print / export |
| --- | --- | --- | --- | --- | --- |
| Studio owner, designer | ✓ | ✓ (also when locked) | ✓ | ✓ | ✓ |
| Studio crew | counts only, no names (DECIDE 2) | — | — | — | the seating sheet's counts only |
| Client, editor | ✓ | ✓ while unlocked | — | ✓ while unlocked (DECIDE 10) | ✓ |
| Client, viewer | ✓ | — | — | — | ✓ |
| Linked venue (active `event_links`) | ✓ | — (DECIDE 3) | — | — | ✓ |
| 3D, the share link, /present, the meeting's client screen, the placement map | never | | | | |
| An AI connection | the designer's tools only (§5) | | | | |

### 4.2 Client portal: the **הושבה** tab (`/client/events/[id]`, beside סקיצה)

- **Empty state:** "עוד אין רשימת אורחים" with a large paste box ("להדביק כאן את הרשימה — מאקסל, מגוגל שיטס או מוואטסאפ") and "הוספת אורח" for typing one.
- **Layout:** the guest list on the start side (right in RTL), the plan on the other; on a phone, two sub-tabs "רשימה" / "שולחנות".
  - **The list:** categories as collapsible sections, each headed "חברים מהעבודה · 18 · 12 משובצים" with its side tag. Filters: "כולם / לא משובצים / לפי צד". Search folds niqqud and titles. Each party is a row "שם · ×2 · שולחן 7" with a menu (edit, split, move to category, delete).
  - **The plan:** the designer's CURRENT drawing, read-only geometry, the hall pass (tables and furniture). Each unit is drawn with its number and `n/seats` (derived), alert ink when over, a faint ring when empty. Tapping a unit opens its parties.
  - **Seating:** drag a party, a multi-selection, or a CATEGORY header onto a unit. On touch: tick parties → "שיבוץ לשולחן" → tap a unit. A category dropped on a unit with too few seats seats what fits in list order and leaves the rest selected, with "נכנסו 8 מתוך 12 — לבחור שולחן לשאר". It never overfills silently. A single party dropped on a full table IS allowed, in alert ink (13 at a table for 12 happens).
  - **Card view** (for phones): table cards in number order, "שולחן 4 · 8/10", each a drop target.
- **Live enough:** the tab polls `event_seating.revision` every 15 s while visible and on focus; a changed revision refetches. Writes are per-party (last write wins on `seat_at`); two phones seating the same party end with the later one, which the next poll shows. No proposal, no merge.
- **When locked:** read-only, with "ההושבה ננעלה על ידי הסטודיו" and print still available.
- **Sending:** "סיימנו — לשלוח לסטודיו" notifies the studio (and the linked venue). It changes no state: the list stays editable until the studio locks it (DECIDE 7).
- **Print:** "הדפסה" offers the seating sheet and the entrance list (§4.5) and "ייצוא לאקסל" (CSV, UTF-8 with BOM, columns שם · כמות · קבוצה · צד · שולחן · מנה · הערה).

### 4.3 Studio

- **The event drawer:** a "הושבה" card: "312 אורחים · 298 משובצים · 14 ללא שולחן", the lock state, "פתיחה".
- **`/seating?event=<id>`** (new studio page, `requireOrgKind` studio, role `events`): the same component as the client's tab (one implementation under `components/seating/`, the way the canvas is one), plus "נעילת ההושבה" / "ביטול נעילה", "מחיקת רשימת האורחים", and "עדכון מספר המוזמנים באירוע ל־312" when `events.guests` differs and the event is NOT linked to a venue (a linked event's count is the venue's, `followBooking`). The count is never written automatically (DECIDE 11).
- **The studio canvas:** `n/seats` reads the derived count when the list exists. The table inspector's typed "יושבים" field is replaced by the read-only line. Removing a table that has parties asks first: "בשולחן 12 יושבים 10 אורחים. הם יחזרו לרשימה". One confirm; the guests are NOT changed. They become orphaned, which is derived.
- **The proposal review** (EVE-212): a removed table with parties says so (sibling spec §4.1). An added table is seatable only after approval: parties are seated at the designer's drawing only, never at a proposed table (DECIDE 12).

### 4.4 Venue owner (linked)

- **`/bookings/<id>/seating`** for a booking with an active link: the designer's event's list and plan, read-only, with print and CSV. Read through a new plain `lib/event-links` read that proves the link first (as `designerHallSketch` does) and returns names, counts, categories, meals and table labels, never notes marked studio-only (there are none in this round) and nothing priced.
- **The booking file:** where the venue types `special_meals` counts, a line "לפי רשימת האורחים: 6 צמחוני · 2 ללא גלוטן", read-only and never written into `event_hosting` (the venue's counts stay the venue's).
- **The floor sheet** (planned in the venue spec, "special meals per table once seating exists"): it can now print meals per table from `seatingSheet`. Building the venue's floor sheet is NOT in this round.

### 4.5 Print / outputs

Two documents in a new **"הושבה"** entry on /outputs' rail (studio) and from the client's and the venue's print buttons. Both are built from `lib/seating/sheets.ts` in a shared `components/seating/sheets/` and rendered as A4 `<section>` pages through `paginate`, in the crew sheets' ink theme (`docTheme(…, { ink: true })`: the direction's type, no colour). They are B&W-legible by weight, size and rule lines, never by colour. Each page carries the event, the date and "עמוד n מתוך m".

1. **סידור הושבה (the hall's sheet):** a grid of unit blocks in number order. Each block has a large table label in Space Grotesk, `n/seats`, the names (one per line, `×2` after the name), and meal marks as a letter in a box (צ / ט / ג / א) with a legend on the last page. Optionally the zone's map of table numbers first (the placement map's zone sheet, numbers only, no design: DECIDE 13).
2. **רשימת כניסה א–ת (entrance list):** 2–3 columns per A4 page, letter headings, "שם … 12" with dotted leaders, the table label large and bold so a hostess reads it at arm's length, ×n when > 1. Unseated parties are printed with "—" and are also in a list on the last page, so the studio sees them before the night.

Placement-map sheets, the packing list, the quote and the crew cards are unchanged and never carry a name. The place-settings count stays by SEATS (rules/place-settings.md), not by guests.

### 4.6 The lock

`event_seating.locked_at` is the one typed state, and it earns its place: "the list is final" is a decision a person makes, not a fact any data implies. The studio locks; a locked list refuses client writes (server-side, with the Hebrew reason) and still prints. Unlocking is the studio's. A linked venue's `final_closed_at` does NOT lock seating; it shows a hint "האולם סגר מספר סופי" (DECIDE 7).

### 4.7 3D

Nothing. Names never enter the scene, the share link (`app/v`), or `lib/scene`. A static scan holds it (§7, `check:guest-boundary`).

### 4.8 Notifications (bell; no new mail group in this round)

| Kind | To | Line (gender-neutral, NEVER a guest's name) |
| --- | --- | --- |
| `seating.imported` | studio owner + designers | "{actorName}: נוספו 240 רשומות לרשימת האורחים · {event}" |
| `seating.sent` | studio owner + designers; the linked venue's people | "ההושבה של {event} מוכנה לבדיקה" |
| `seating.locked` / `seating.unlocked` | the event's clients | "הסטודיו נעל את ההושבה" / "ההושבה נפתחה לעריכה" |

No notification per seat move (it would be hundreds). Email for `seating.sent` and `seating.locked` is DECIDE 14 (recommended: add them to the `proposals` group, labelled "הסקיצה וההושבה", after the first real event).

---

## 5. MCP (Ravid's 12a)

Studio only; crew refused (no names, DECIDE 2):

| Tool | Scope | What |
| --- | --- | --- |
| `get_seating` | events:read | Units with label, `n/seats` and their parties (name, count, category, meal); unseated and orphaned lists; totals. |
| `import_guests` | events:write | Text → `parseGuestList` → all-or-nothing import. Returns what was inferred and skipped (the preview the screen would show), so the AI can tell the person. 10 a minute (`lib/mcp/rate-limit.ts`). |
| `seat_guests` | events:write | Seat parties (by name, or a category name) at a table NUMBER (or R label), or unseat them. The same overfill rule as the screen: a category seats what fits and reports the rest. Refused when locked. |
| `update_guest` | events:write | Count, category, meal or note of one party, by name (refused when the name fits two parties, with the options). |

Each write carries `afterWrite` → an audit row `ai.seating_changed` (one per call, naming the app). Guest names are sent to the connected AI only because the PERSON connected it and asked; the tool descriptions say "returns guests' names".

**No tool, with the reason:** delete the whole list, and lock / unlock. Both are destructive or final decisions kept to a person on the screen. **Client and venue actions:** neither can connect an AI (`connectRefusal`).

---

## 6. Privacy and security

- **Server actions** (`lib/seating/actions.ts`, `"use server"`): each starts from `seatingActor(eventId)` (a plain helper), which answers `{ side: 'studio' | 'client' | 'venue', role, organizationId }` or throws:
  - studio: `currentActor()`, the event in `currentOrg()`, role `events`; crew → names stripped from every read, writes refused.
  - client: the `event_clients` JOIN (`sharedEvent`); `viewer` → reads only; `notClosed`.
  - venue: an ACTIVE `event_links` row whose `studio_event_id` is this event and whose venue org is `currentOrg()` → reads only.
- **Validate like a public POST:** every id is a uuid and belongs to THIS event (re-read with `event_id` in the WHERE); `seat_at` must resolve to a unit in the designer's CURRENT drawing at write time (an orphan ref is never WRITTEN); names and notes trimmed and capped; `count` 1–30; `meal` from `SPECIAL_MEALS`; ≤ 2000 parties and ≤ 100 categories per event; an import of > 2000 rows is refused whole. User-correctable failures return `{ error }` in Hebrew; authorization failures throw.
- **Writes** are under the EVENT's `organization_id` whoever writes (studio, or a client with no org), as `sketch_proposals` does. Each write bumps `event_seating.revision` in the same transaction.
- **Isolation:** a case per action in `lib/db/isolation/cases/` (studio actions in `studio.ts`, client calls in `venues.ts` beside the portal's as `clientB`, the venue read as `venueB` with an unlinked booking). Ids are crossed between events and businesses.
- **Account (`lib/account/tables.ts`):** `event_seating`, `guest_groups`, `guests`, all reached via the event and erased with it (cascade). The business EXPORT includes them (the studio's data about its event). The account erase never keeps them in the retained skeleton (`retainedOf` keeps billing; guest names are not billing). A client deleting their own login leaves the list with the event (it is the event's), and `created_by` → set null.
- **Retention:** a guest list is not needed after the event. "מחיקת רשימת האורחים" (studio, or a client editor while unlocked) deletes all three tables' rows for the event in one transaction, with an audit row `seating.cleared`. An automatic purge N days after the event date waits for EVE-53's timer (DECIDE 10).
- **Where names may never go** (`check:guest-boundary`, a static scan like `check:costs`): lib/scene, components/scene, app/v, app/present, lib/outputs/placement map and zone sheets, crew cards, lib/notifications payload builders (no guest name in a notification), lib/event-links/hall-pass.ts. None of them may import `lib/seating/reads` or reference the `guests` table.
- **`check:costs`**: `components/seating` and `lib/seating` join `CLIENT_FACING` (a client renders them); they never touch money anyway.

---

## 7. Checks

| Check | Holds |
| --- | --- |
| `check:guest-parse` (new) | Fixtures: an Excel paste with Hebrew headers and with first/last name columns; a quoted CSV; a WhatsApp export with timestamps and senders; bullets, numbering, emoji and RTL marks; `*bold*` and `…:` headings → categories; side headings; "משפחת כהן" with and without a count; "דני ורותי" → 2 (inferred), "ורד כהן" → 1; `(2)`, `x2`, `2 אנשים`, `+1`, `+ זוג`; commas that do and do not split; a phone number stripped; Latin and mixed names; duplicates within the paste; > 2000 rows refused. |
| `check:guest-sort` (new) | א–ת, then A–Z; titles ignored in the key and kept in print; final letters; niqqud; numbers inside names; "by last name" option. |
| `check:seating-units` (new) | A lone table, a block (any member resolves to it), a bench, a removed table → orphan, ungroup → first member, a reserve unit. |
| `check:seat-count` (extended) | With a `seatedByUnit` map the derived count wins; without it, typed as today; reserve kept apart. |
| `check:seating-sheets` (new) | Every party once per sheet; sums; unseated and orphan sections; LRI…PDI and bidi isolation. |
| `check:delta` (extended) | The `seated` aspect is dropped from a proposal for an event with a list. |
| `check:guest-boundary` (new) | §6. |
| `check:account-tables` | The three tables registered. |
| `check:notification-groups` | The new lines name no guest and conjugate for nobody. |
| `check:mcp-tools` | The four tools, studio only, crew refused. |
| `db:verify:isolation` | A case per action (§6). |
| `db:verify:seating` (new script, CI's isolation job) | A studio event, shared: the client pastes a mixed Hebrew list → preview → import; seats a category that half fits; the derived counts on `seatCount`; the viewer refused; the lock refuses the editor; the designer removes a table → orphans; the linked venue reads, an unlinked one is refused; another studio refused everywhere; clear the list (audit row); erase the event → rows gone; the export holds them. |

---

## 8. Build order (each a PR, green CI; the migration reaches production before step 3)

1. **The pure core:** `lib/seating/parse.ts`, `sort.ts`, `units.ts`, `sheets.ts` + their checks; `seatCount` takes the optional map. No schema, no screen.
2. **Migration** (`event_seating`, `guest_groups`, `guests`) + `lib/account/tables.ts` entries. Ravid runs `db:migrate:prod` before step 3 merges.
3. **Server actions + isolation + `db:verify:seating`:** `lib/seating/actions.ts` (`fetchSeating`, `importGuests`, `saveGuest`, `splitGuest`, `deleteGuests`, `seatGuests`, `saveGroup`, `deleteGroup`, `reorderGroups`, `setSideLabels`, `sendSeating`, `lockSeating`, `unlockSeating`, `clearGuestList`, `exportGuestsCsv`), `seatingActor`, the notifications, `check:guest-boundary`.
4. **The client's הושבה tab** (`components/seating/`): paste + preview, list, plan, drag and tap seating, card view, polling, print entry points. The portal's tabs (EVE-212 §4.2) arrive with whichever of the two rounds ships its tab first.
5. **The studio:** derived `n/seats` on the canvas and the inspector, the remove-table confirm, the drawer card, `/seating`, lock / clear / update-count.
6. **The two documents** on /outputs, in the portal and the CSV.
7. **The venue's read:** `/bookings/<id>/seating` and the meals line in the booking file.
8. **MCP tools** (§5).
9. **Record:** a new rule file `.claude/rules/seating.md` (paths `lib/seating/**`, `components/seating/**`, `app/(app)/seating/**`) + `docs/decisions/seating.md`; `DesignTable.seated`'s comment; the CLAUDE.md table of rule files gains the row; `npm run check:context-budget`.

---

## 9. Not in this round, noted

- **RSVP** (its own round): contact details (phone), invitation links or WhatsApp, answers yes / no / how many, reminders, and the list's count following the answers. It needs a consent and retention decision of its own, since it is the first time Eve would message people who are not users.
- **Hostess check-in** (iPlan's app): marking arrivals at the door from the entrance list on a tablet.
- **Seat-level placement** (who sits on which chair), place cards and name cards printing.
- **A venue's own seating** for a booking with no designer (the venue has no sketch of its own yet).
- **Children vs adults per party** (the venue's `children` count stays typed by the venue).

---

## 10. DECIDE: the open calls, each with a recommendation

1. **Where guests live.** *Recommended:* three Postgres tables (§2), never the design document's jsonb. Names are personal data that must be exported, deleted and isolated on their own; the drawing is sealed into versions and copied into proposals, which would copy names into every sealed version and every client draft.
2. **Crew and names.** *Recommended:* crew sees counts, never names (they set tables, they do not greet guests). An owner who wants a crew member to print the entrance list prints it themselves. *Alternative:* names for crew.
3. **The venue edits seating?** *Recommended:* read-only in this round. The couple and the studio own the list; two editors from two businesses would need a conflict story. Revisit with hostess check-in.
4. **A party at one table; a block holds parties through its first member.** *Recommended:* yes, a party is never split by the system (split by hand into two lines). Parties seated "at a block" reference the block's first member, so ungrouping keeps them on that member and the over-count shows.
5. **Re-pasting a list.** *Recommended:* a party whose folded name exists is unticked in the preview, with "עדכון" to take the new count, category and meal. Nothing is ever deleted by a paste.
6. **Sort order of the entrance list.** *Recommended:* by the name as written, titles skipped ("משפחת כהן" under כ), Hebrew before Latin, with a "לפי שם משפחה" option. Israeli halls' lists are mostly written "first name, family name" and read that way at the door.
7. **Lock, and "we're done".** *Recommended:* the studio locks (one typed state); the client's "סיימנו — לשלוח לסטודיו" only notifies; the venue's final count does not lock.
8. **Seating at a reserve table (R).** *Recommended:* allowed, counted, and flagged in the readout ("ברזרבה יושבים 4").
9. **Special meals per party.** *Recommended:* yes, one optional `meal` per party (× its count), using the venue's four kinds, because the venue spec already waits for "special meals per table once seating exists". Per-person meals inside a party are a note.
10. **Deleting the list, and retention.** *Recommended:* the studio and a client editor (while unlocked) can delete the whole list, with a typed confirmation of the count and an audit row. An automatic purge 180 days after the event date comes with EVE-53's timer, not before.
11. **`events.guests` from the list.** *Recommended:* never automatic. A button for the designer when the event is not linked to a venue. While linked, the venue's count is the authority and the gap is shown only.
12. **Seating at a table that is only in a client's proposal.** *Recommended:* no. Parties sit at the designer's drawing only, so seating never depends on a draft. A proposal's new tables become seatable when approved.
13. **A table-number map before the seating sheet.** *Recommended:* yes, the zone sheets' plan with numbers only (no design), as the first page of the hall's sheet, since the hall staff need both.
14. **Mail for `seating.sent` / `seating.locked`.** *Recommended:* bell only in this round. Add mail after the first real event shows whether the bell is missed.
15. **Polling vs live.** *Recommended:* the 15 s revision poll. Real-time push waits for the platform's web-push round (phase 4 of the client spec).
