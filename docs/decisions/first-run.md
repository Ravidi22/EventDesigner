# First run and help: decisions

The long form of `.claude/rules/first-run.md`. Each entry sits under the same bold title as its rule line. The spec, with every DECIDE: docs/superpowers/specs/2026-12-25-first-run-design.md.

- **The first steps are derived, never stored (2026-12-25, EVE-37).**

**What.** A card of three or four steps on a new business's home: for a studio a drawn venue, a catalog row of its own (or a price on a base row), an event, an issued quote; for a hall a drawn venue, a menu package, a booking; for a supplier an item, a published item, the business's phone. One query answers all of them. It goes away when every step is done, or 60 days after the business opened (`FIRST_STEPS_DAYS`), whichever is first. "הסתרה" is a per-device preference, as the two-step reminder's is.

**Why no table.** A stored tick can disagree with the work: a studio that deletes its only event would still be told it has one, and a business that drew its hall before the card existed would be told it had not. Derived, neither can happen, and there was no migration.

**Why a hall somebody else drew counts.** Every business sees every venue's plan. A studio whose first event is at a hall already in Eve has nothing to draw, and telling it to would be wrong.

**The trap with the sample.** /halls opens the active venue, which after "פתיחת אירוע לדוגמה" is the sample's. A studio following "אולם ראשון" would draw its hall over the sample, and the step, which ignores the sample, would never tick. So while the sample stands the step picks the studio's own venue, or makes one, and then opens /halls.

**/halls with no venue.** It used to open the whole editor on a blank plan. `flush()` returned early for want of a venue id while the chip said "נשמר", so whatever a new studio drew there was lost. It is an empty state now (first-venue.tsx), shown only when the venue list was READ and is empty; a list that failed to load is not "no venue".

- **The sample is found by its id, not by a flag (2026-12-25, EVE-37).**

**What.** One click makes a hall with a garden and an event drawn on it: 24 round tables and a head table, all laid, a dance floor, two bars, a ceremony on the grass, and a quote draft with a typed total. Everything is the studio's own copy of the base catalog, so it is drawn, packed, quoted and built in 3D by the ordinary code.

**Why derived ids.** The base catalog already does it. "Is this the sample" is a comparison, two presses at once meet on the same primary keys, and a press that died half-way is finished by the next one.

**Why on click and not at sign-up.** A studio that does not want it never has one to clean up, and sign-up stays one insert shorter.

**What it does not have.** No palette: base rows have no shades, so the names would print without a colour. No prices on its rows: the base catalog has none, and the quote says so in its own "חסר בהצעה". No confirmation, so procurement never orders for it. It does show on /production and in the calendar, named "אירוע לדוגמה", and its date passes about ten weeks after it is made like any event's.

**The platform's directory.** Every business can search every venue. Without `isSampleVenue` each new studio would have added an "אולם לדוגמה" to everybody's search.

- **Help quotes the app, and a check holds it to it (2026-12-25, EVE-38).**

**Why.** Help goes stale silently: a button is renamed in a round about something else and the article keeps the old word. Each quoted label is looked up in app/, components/ and lib/ (comments stripped) and each shortcut in the line that handles it. The check proves the word exists somewhere, not that it is on the screen the article names; that still needs a reader.

**Where it lives.** It was built as `/help` with a row at the foot of the sidebar. Ravid moved it into the settings before it shipped (2026-12-25), so the sidebar keeps to the places where work is done. It is the settings' fifth group, "עזרה", searchable by "עזרה" and by what is in it. Two things follow. A link in an article that leads to /settings would only change the address of the page it is on, so the section catches it and opens the right section (`stay`). And a client, who has no settings, keeps a page of their own.

**No videos.** EVE-37 asks for a few 60-second ones. They need Ravid's voice or a decision about whose, so they are not here.

- **A message to Eve is only "sent" when somebody got it (2026-12-25, EVE-38).**

**What.** The form mails every `OPERATOR_EMAILS` address, reply-to the writer, and rings the bell of operators who have an account. Unlike every other mail the app sends, this one is waited for: "ההודעה נשלחה" shows only when one mail left or one bell was written, otherwise the page says it was not sent.

**Why a shared window.** The five-an-hour limit is counted in `auth_rate_limits`, as /api/mcp's is, through one function (`spendWindow`). The table outlives an erased account, so the key is a digest.
