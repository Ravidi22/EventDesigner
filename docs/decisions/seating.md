# Seating: decisions

The long form of `.claude/rules/seating.md`. Each entry sits under the same bold title as its rule line. Spec with its DECIDEs: `docs/superpowers/specs/2026-12-28-seating-design.md` (EVE-213, migration 0044).

- **A guest list is an event's, on its own tables, never in the drawing.** The drawing is jsonb with versions, seals and a proposal flow. A list of 300 names inside it would be copied into every version, sent to every surface that draws a table (the crew's map and the 3D client link among them), and a couple moving a cousin would need the designer's approval. Its own tables cascade with the event, export with the business and erase with it (`lib/account/tables.ts`).

- **`seatAt` is a reference that may dangle.** It cannot be a foreign key into jsonb. Clearing it when a table is deleted was rejected: a designer who deletes a table and presses undo, or cuts and pastes it, would lose the couple's work without seeing it. So nothing is cleared, the reference is read against the current drawing each time, and what finds nothing is listed under "שולחן שהוסר". The studio asks before it deletes or cuts a table people sit at. A write is stricter than a read: `seatGuests` resolves the reference against the drawing of that moment and never stores one it does not find.

- **`n/seats` is derived when there is a list.** Two numbers for one table would be wrong within a day. The typed number is kept rather than overwritten because deleting the list has to give back what was there. `withSeated` keeps the identity of an untouched table (a WeakMap), so the canvas's per-table memo still holds during a drag. On the studio's canvas the numbers refresh on focus and once a minute, not live.

- **Every write goes through `writeList` (`lib/seating/write.ts`).** Two phones and a studio write one list. Last-write-wins per ROW is right here (two people rarely edit one party), but the lock has to be exact: a client's save already in the air when the studio locks is refused because the lock is read under `for update`. `revision` is what an open screen polls.

- **Three sides, one door (`lib/seating/access.ts`).** Crew sees how many sit at a table, because that is what it lays, and no names (DECIDE 2): so the list action refuses crew outright and a separate action answers counts, rather than one action with fields blanked. The venue reads through an ACTIVE link proved from both ends. The lock binds the client only; the studio's screen may still correct a locked list.

- **⚠ Guests' names are other people's details.** They never signed up to Eve. Hence: phones and mail addresses are dropped by the parser and have no column; the audit of a cleared list says how many; the MCP tools log an error's class, not its message; the 3D link, /present and the crew's outputs have no path to a name, and `check:guest-boundary` fails on a new import of the readers.

- **A paste is parsed by `lib/seating/parse.ts` alone (`check:guest-parse`).** One pure module, run in the browser for the preview; the server validates the rows it is sent as if a browser had chosen them. A count of 0 or above 30 is reported as unread instead of clamped. A side heading with no category under it becomes a category of that name, or the side would be lost (a side belongs to a category).

- **Names sort and compare through `lib/seating/sort.ts`.** "ד״ר דני כהן" is looked for under ד of דני at the door. Latin names come after Hebrew ones.

- **The two papers are `lib/seating/sheets.ts` (what) and `pages.ts` (where).** The entrance list is held up in front of guests, so meals and notes are not on it. It prints a party's name once with its table, by first or last name. A print from /outputs uses the document direction the studio chose; one from the client's page or the hall's uses the default direction in ink, because neither may read the studio's document settings. The sheet is not among the documents shown in a client meeting.

- **An AI app (`lib/mcp/tools-seating.ts`).** The audit and the lock live in `writeList`, not in each tool: a fifth tool cannot forget them. The lock refuses an AI although the studio's screen may edit a locked list, because a lock means "this was printed or sent", and going past it is a person's decision. A name that fits two parties is refused with the options and their ids. The two final acts (clear, lock) have no tool on purpose. The approval page says in words that the app will read guests' names (`SCOPE_LINES`); an app approved before this round holds the same scope and was not told: open question in the PR.

- **The venue's meals line.** `fetchHallMeals` answers portions by kind and no name; the booking form shows it beside the numbers the venue types. It never fills them: the kitchen's order is the venue's.
