---
paths:
  - "lib/onboarding/**"
  - "lib/help/**"
  - "components/first-steps.tsx"
  - "components/sample-row.tsx"
  - "components/two-step-nudge.tsx"
  - "app/(app)/dashboard/quiet-diary.tsx"
  - "app/welcome/**"
  - "components/help/**"
  - "app/(app)/settings/help-section.tsx"
  - "app/client/help/**"
  - "app/(app)/halls/first-venue.tsx"
  - "components/event-film/**"
  - "lib/event-film/**"
  - "components/auth-shell.tsx"
  - "components/landing-film.tsx"
  - "scripts/event-film/**"
---

# First run and help

What a business meets on its first days (EVE-37, EVE-38). Long form: docs/decisions/first-run.md under the same titles; spec docs/superpowers/specs/2026-12-25-first-run-design.md.

- **The first steps are derived, never stored (2026-12-25, EVE-37).**
  - `STEPS` per business kind in lib/onboarding/steps.ts; `stepsDone` (reads.ts) answers each with an EXISTS over the rows the work leaves. No "done" column, no dismiss row: never add one.
  - The sample and untouched base catalog rows tick nothing. A new question must leave out `sampleIds(org)`.
  - The card stands on the kind's HOME (dashboard, or /orders for a supplier) and in the settings' help. It carries ONE outline action; the shell's CTA is the screen's one filled control.
  - A studio's "venue" step makes or picks its OWN venue before opening /halls while the sample stands: a plain link opens the sample's hall.
- **One next step, a quiet line of the rest (2026-12-28, EVE-209).** Spec docs/superpowers/specs/2026-12-28-onboarding-redesign-design.md.
  - The card names the NEXT step in display type (`lead()` + `headline`, one `accent` word), one `line`, one outline `action`; the other steps are their `name`s in one line at the foot. No counter, no numbers, no visible "צעדים ראשונים". Hide ("הסתרה במכשיר הזה") and the sample's removal are rows of its "…".
  - Copy never speaks as one person, to one person, or as a man (busy words plural: "פותחים…"); /welcome's options name the BUSINESS, never the person. `check:onboarding`'s copy guard holds the steps, /welcome and these components.
  - The two-step reminder waits for the first real event (`nudgeWaits`; the sample does not count) and is a line, not a card.
  - A new, empty diary is one line (`diaryIsQuiet`, app/(app)/dashboard/quiet-diary.tsx) while the first-event step is open; "היומן עוד ריק." must be TRUE, so it counts every event of every venue (or none) and every entry from today on. A supplier's empty orders under a VISIBLE card: one line.
  - A venue's booking step opens the home's dialog in place (`requestNewEvent`; unanswered, it waits 10 s for the dashboard's body to mount); in the settings' help it stays a link.
- **The sample is found by its id, not by a flag (2026-12-25, EVE-37).**
  - Venue, zones and event ids are `uuidV5("sample:…", org)` (sample-id.ts, server only). `makeSample` fills in what is missing and never writes over what exists.
  - Content is pure (sample-content.ts) and uses base catalog keys: renaming or resizing one there runs into `check:onboarding` (nothing overlaps, everything in its zone, numbered as the studio numbers).
  - Never `confirmedAt` (procurement orders for confirmed events). `fetchVenueDirectory` leaves every owner's sample out (`isSampleVenue`); a new list of other businesses' venues must too.
  - Removal goes through `deleteEvent` and `eraseVenue`, so their refusals hold.
- **Help quotes the app, and a check holds it to it (2026-12-25, EVE-38).**
  - In lib/help/articles.ts a label is written `**exactly as the screen spells it**`; `check:help` finds it in the source. Renaming a button means editing its article.
  - A shortcut row (lib/help/shortcuts.ts) needs its handler's line in `HANDLED_BY` (help.check.ts).
  - A business's help is a SECTION of /settings (`#help`, all three kinds, crew too), never a sidebar row or a page (Ravid, 2026-12-25). A link inside it to /settings must open its section: `stay` in help-section.tsx. Clients have no settings, so theirs is /client/help: no prices, no studio internals there.
- **A message to Eve is only "sent" when somebody got it (2026-12-25, EVE-38).**
  - `sendHelpMessage` takes the text alone; the writer is the session's. Five an hour (`spendWindow`, lib/db/spend-window.ts, shared with /api/mcp; the key is a digest, never a person's id).
  - The bell's payload holds no address; the mail's reply-to is the writer.
  - `SUPPORT_EMAIL`, `OPERATOR_EMAILS`: what is unset is not offered (lib/help/support.ts).
- **The event films (2026-12-26).**
  - An event being made: the landing page's first screen, behind every `AuthShell` screen, over the first steps. One WebGL2 program (shader.ts) reads WHEN each pixel is drawn, clothed and lit from a baked map; stage.ts draws, director.ts keeps time, React only says which scene.
  - The look was chosen against two others: slow, hair-thin, one movement at a time. No bounce, drop, pop or fade.
  - `film` on `AuthShell` = the whole film on a device's first visit; a screen passed through (code, reset, join) names none and only its lights rise. Remembered as it STARTS (lib/event-film/seen.ts, per device).
  - It stops drawing when nothing moves, and never blocks the form. Reduced motion: the finished picture. No WebGL2, a lost context, a missing file: the photograph.
  - The first steps' hall follows the COUNT of steps done (`levelFor`), not which: four pictures, the last one lit while one step is left, because the card leaves with the last step.
  - A new event: bake with scripts/event-film/bake.py, a folder beside `events/01`, a line in `events/index.ts`. Event 01 stays first and opens every second visit (rotation.ts).
- Checks: `check:event-film`, `check:theme` (`.film-card`), `check:onboarding`, `check:help`, `db:verify:onboarding`.
