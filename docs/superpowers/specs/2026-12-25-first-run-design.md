# First run: the checklist, the sample event, help, and the event's palette

EVE-37, EVE-38, EVE-40. Written 2026-12-25 on Ravid's pick of "first-run experience". Every DECIDE
below was taken by Claude while building and is open to change.

## 0. What exists today

A studio that has just answered `/welcome` lands on `/dashboard` with 56 base catalog rows, no venue and
no event. Every screen is honest about being empty and none says what to do first: the calendar is blank,
`/studio` and `/outputs` say "אין אירוע פעיל", and the venue switcher has no name in it. The only thing on
screen that asks for something is the two-step reminder. There is no help anywhere, and no way to
write to the people behind Eve. `ShadePicker` (the event's palette) has been finished and mounted nowhere
since 2026-11-10, while the quote, the drawer and `defaultVariantId` still read `events.shades`.

## 1. The checklist ("צעדים ראשונים")

A card at the top of the business's home. Each step is DERIVED from rows the work produced, never flipped
by hand, in one query (`lib/onboarding/reads.ts`):

| Kind | Steps, in order |
| --- | --- |
| studio | a venue with walls → a catalog row of its own, or a price on a base row → an event → an issued quote |
| venue | a venue with walls → a menu package → a booking |
| supplier | a catalog row → a published row → a phone in the settings |

- A studio's venue counts whether it owns it, was given it, or stood an event in it: picking the hall its
  owner drew IS the step.
- The sample (§2) never ticks a step.
- The next undone step is the one emphasised; a done step stays readable and still links.
- It leaves by itself when every step is done, and after 60 days whatever is left (`FIRST_STEPS_DAYS`).
  "הסתרה" puts it away on this device. The same list stays in the settings' help until it is complete.
- Crew see none of it: none of the steps is theirs.

## 2. The sample

One click ("פתיחת אירוע לדוגמה") opens a finished evening: a venue with a hall, glazing, a lawn, a pergola and
planting, and an event drawn on it (round tables with place settings, a head table, a dance floor, a bar,
ceremony rows), with a quote draft that has a price. Studios only.

- **No migration.** The venue, its zones and the event get DETERMINISTIC ids: `uuidV5("sample:…", org)`,
  the base catalog's own technique. "Is this the sample" is a comparison, and a second click finds the
  first one instead of making another.
- It is named as a sample ("אולם לדוגמה", "אירוע לדוגמה") and is never confirmed, so procurement, which
  reads `confirmedAt`, never orders for it.
- **It is nobody else's.** Every business sees every venue, so the directory leaves out each owner's sample.
- "הסרת הדוגמה" deletes the event through `deleteEvent` and then the venue through `eraseVenue`
  (what `deleteVenue` itself calls), so every refusal those two already make still holds: billing documents, or a real event standing in the
  sample venue. The refusal is shown in words.
- While it stands, the checklist's "אולם ראשון" makes or picks the studio's OWN venue before opening `/halls`,
  which would otherwise open on the sample's hall.
- The drawing is built from the studio's own rows, and a row it archived or deleted is left out.

## 3. Help (`/settings#help`)

A section of the settings for studio, venue and supplier (it was a sidebar row and a page of its own until
Ravid moved it, 2026-12-25); a link in every client header, to `/client/help`. Three parts: contact, short articles for that kind of account, the keyboard shortcuts.

- **Contact.** An email address appears when `SUPPORT_EMAIL` is set (the WhatsApp button waits for a number: Ravid, 2026-12-25). A message form
  is there whenever there are operators (`OPERATOR_EMAILS`): it reaches their bell and their inbox, and a
  reply goes to the sender's address. With neither the page says so instead of offering a dead form.
- The form takes the text alone. Who sent it is the session's, never the browser's; five an hour.
- **Articles** quote the app's own labels, and `check:help` fails when a quoted label is no longer in the
  source. **Shortcuts** carry the line of code that handles them, checked the same way.

## 4. The palette

`EventPalette` (components/event-palette.tsx) wears `ShadePicker` in two places: the event drawer's details,
and the studio's document panel (which the meeting embeds). Both write through `saveEventShades`, one column.
In the studio a change re-primes `defaultVariantId` at once, so the next item dropped takes the first shade.
What is already on the plan does not change.

A studio whose catalog has no shades is told where shades come from instead of being shown nothing.

A studio with no event open is told its scratch drawing belongs to no event, with a button that opens one.
`/halls` with no venue is an empty state with one button: it used to be an editor that said "נשמר" and saved nothing.

## 5. Checks

`check:onboarding` (steps, sample content: ids, every table inside the hall, no overlap), `check:help`,
isolation cases for every new action, `db:verify:onboarding` (the ticks, the sample made twice, the
directory, the removal) on a throwaway Postgres.

## 6. DECIDEs

1. Derived ticks, no table. A step undone later (the only event deleted) unticks. Honest, and no state to keep.
2. The sample is made on click, never at sign-up: a studio that wants none never has one to remove.
3. The checklist leaves after 60 days, so businesses that never used one part are not nagged for ever.
4. Venue and supplier get a checklist; only a studio gets a sample.
5. The palette lives in the drawer and in the studio, not in the event dialog, where Ravid took it out.
6. No videos: EVE-37 asks for "a few 60-second videos", which need Ravid's voice or a decision on whose.
7. The support number and address are environment variables, not code. Ravid supplies them.
