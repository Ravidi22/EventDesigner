---
paths:
  - "lib/onboarding/**"
  - "lib/help/**"
  - "components/first-steps.tsx"
  - "components/sample-row.tsx"
  - "components/help/**"
  - "app/(app)/settings/help-section.tsx"
  - "app/client/help/**"
  - "app/(app)/halls/first-venue.tsx"
---

# First run and help

What a business meets on its first days (EVE-37, EVE-38). Long form: docs/decisions/first-run.md under the same titles; spec docs/superpowers/specs/2026-12-25-first-run-design.md.

- **The first steps are derived, never stored (2026-12-25, EVE-37).**
  - `STEPS` per business kind in lib/onboarding/steps.ts; `stepsDone` (reads.ts) answers each with an EXISTS over the rows the work leaves. No "done" column, no dismiss row: never add one.
  - The sample and untouched base catalog rows tick nothing. A new question must leave out `sampleIds(org)`.
  - The card stands on the kind's HOME (dashboard, or /orders for a supplier) and in the settings' help. It carries no filled button: the shell's CTA and the two-step reminder have those.
  - A studio's "venue" step makes or picks its OWN venue before opening /halls while the sample stands: a plain link opens the sample's hall.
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
  - `SUPPORT_WHATSAPP`, `SUPPORT_EMAIL`, `OPERATOR_EMAILS`: what is unset is not offered (lib/help/support.ts).
- Checks: `check:onboarding`, `check:help`, `db:verify:onboarding`.
