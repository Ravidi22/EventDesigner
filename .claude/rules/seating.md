---
paths:
  - "lib/seating/**"
  - "components/seating/**"
  - "app/(app)/seating/**"
  - "app/(app)/bookings/**/seating/**"
  - "app/client/events/**"
  - "app/(app)/outputs/use-seating-doc.ts"
  - "lib/mcp/tools-seating.ts"
  - "lib/mcp/seating-input.ts"
  - "lib/db/isolation/cases/seating.ts"
---

# Seating: the guest list and who sits where (סידור הושבה, EVE-213)

Spec: `docs/superpowers/specs/2026-12-28-seating-design.md`. The reasons are in `docs/decisions/seating.md` under the same bold titles.

- **A guest list is an event's, on its own tables, never in the drawing.** `event_seating` (one row: sides, lock, `revision`), `guest_groups`, `guests`. A PARTY is one line with a `count`; every total is in PEOPLE. An event "has a list" when it has a party.
- **`seatAt` is a reference that may dangle.** A table's id (a block's first member) or a standalone banquette's placement id. One the drawing no longer has is "שולחן שהוסר", DERIVED by `lib/seating/units.ts` (`unitOf` → `"orphan"`) and never written or cleaned up: undo, or a cut pasted back, brings the guests back. Resolve through `unitIndex`, never by `=== table.id`.
- **`n/seats` is derived when there is a list.** Every surface that prints it passes its document through `withSeated(doc, …)`, for DRAWING only. The typed `seated` stays in the document: never save a derived one. The inspector's typed field is read-only then.
- **Every write goes through `writeList` (`lib/seating/write.ts`).** The header row is locked, the lock is looked at INSIDE the transaction, `revision` goes up. Clearing keeps the row. An id that finds nothing is an error, never a new row. `Refused` = what the person can correct. A write outside it is one the other screens never hear of.
- **Three sides, one door (`lib/seating/access.ts`).** Studio owner/designer write and lock; crew gets COUNTS (`fetchSeatedCounts`), never a name; a client writes directly (no proposal) until the lock; a linked venue reads. Rows are always read under the EVENT's business. A new action starts from one of its actors and gets a case in `lib/db/isolation/cases/seating.ts`.
- **⚠ Guests' names are other people's details.** Never in a notification, an audit line, an error, a log, or a page that has no use for them: `check:guest-boundary` follows imports from every surface that shows no name; what it lets through is listed there with a reason. Text on its way in goes through `contacts.ts`: no mail anywhere, a phone only in its own field. A read that needs numbers gets a counts-only action.
- **A guest's phone (`guests.phone`) is read by whoever invites.** `SeatingActor.phones`: the studio's owner/designer and a client EDITOR. A viewer, the linked hall, crew, an AI app and both papers get none: the READ leaves it blank (`reads.ts`), not the screen. One form, by `phoneOf`.
- **A table is where guests are added (`unit-dialog.tsx`).** Seat one of the list, or type "דני לוי 2" for a new one. `/seating?event=&table=` opens on it (the sketch's "מי יושב כאן").
- **A file is read in the browser (`lib/seating/workbook.ts`, `check:guest-file`).** xlsx or CSV becomes the text a paste is, then `parse.ts`. Never uploaded; what the zip unpacks to is measured first.
- **A paste is parsed by `lib/seating/parse.ts` alone (`check:guest-parse`).** Excel, CSV, WhatsApp. A phone goes to its column; mail addresses are dropped. Their matcher (`contacts.ts`) must stay linear in the text. An inferred count is marked, a line it cannot read is reported, never guessed. A re-paste adds; it never doubles and never deletes.
- **Names sort and compare through `lib/seating/sort.ts`.** `foldName` leaves titles, quotes and niqqud aside. Never a bare `localeCompare`.
- **The two papers are `lib/seating/sheets.ts` (what) and `pages.ts` (where).** Drawn by `components/seating/sheets/`. The hall's sheet is by table; the entrance list is by name and carries no meal and no note. Crew prints the counts sheet. Neither listed nor read in a meeting or in תצוגת לקוח. Whatever changes a page goes in the file's key (`seatingKey` in /outputs, `shown` in print-dialog.tsx). A block's height is counted in LINES: a new font size or column width is changed in `pages.ts` too.
- **An AI app (`lib/mcp/tools-seating.ts`).** Its own permission, `guests:*` (never under `events:*`). It works by names and table numbers, and is refused between two that match. `writeList` leaves its one `ai.seating_changed` row and refuses it once locked. No tool clears, locks or unlocks.
- **The plan under the seating is a picture (`StillPlan` in canvas-stage.tsx).** Its tables are no buttons; the spots over them are. A new kind of node on the canvas takes `pressable(still, …)`.
- **On a phone the list and the plan each get the screen (`seating-screen.tsx`, `seat-plan.tsx`).** The bar of totals and actions belongs to the list pane; the ticked guests' bar is one line; the plan is framed on the one zone the tables stand in and writes its own figures (`PhoneLabel`): the count only where the table is wide enough for it.

Checks: `check:guest-parse`, `check:guest-file`, `check:guest-sort`, `check:seating-units`, `check:seating-sheets`, `check:guest-boundary`, `npm run db:verify:seating`.
