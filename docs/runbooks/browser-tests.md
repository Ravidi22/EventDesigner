# The browser tests

Six flows a business lives on, and one over the main screens for accessibility, clicked through in a real browser against a production build and a throwaway Postgres (EVE-56). CI runs them on every pull request as the job `e2e`; a broken flow fails it.

| File in `e2e/flows/` | What it walks | Seeded for it |
| --- | --- | --- |
| `1-sign-up-to-quote` | sign-up, business, venue drawn on /halls, event, a table in /studio, the quote's PDF opened and read | nothing |
| `2-client-proposal` | the designer shares, the client joins by the link, moves a table and sends; the designer finds it in /studio | a studio, an event, a drawing with one table |
| `3-supplier-order` | the studio sends an order, the supplier confirms with a note, the studio reads both | a supplier and a studio with a confirmed event |
| `4-venue-booking` | the venue books an evening and invites a designer, who links it to their own event | a venue with a hall, a studio with an event |
| `5-invoice-to-receipt` | the order and the invoice are issued, a payment gets its receipt, the event is paid in full | a studio with an event and an issued quote |
| `6-accessibility` | axe (WCAG 2.2 AA) on the main screens, then the skip link, a menu and a table on the sketch by keyboard alone (EVE-10) | a studio with an event and an issued quote |
| `7-client-approves-quote` | the designer shares the event and shows its quote, the client approves it, the studio reads who did | a studio with an event and an issued quote |
| `8-seating` | a client imports the guests from an Excel file, seats one and adds one from a table's window; the studio opens that table and reads both with their phones | a studio, a client and an event with twelve tables |
| `9-inquiry-form` | the owner turns the public form on in the settings, a couple marks items and sends, the studio opens it off the dashboard as an event with a draft quote | a studio |

## Run them on your machine

You need nothing of `.env.local`: `e2e/env.ts` blanks every variable the app knows, and refuses a database that is not on this machine.

1. Once: `npm ci`, `npm ci --prefix scripts/local-postgres --ignore-scripts` and `npx playwright install --only-shell chromium`.
2. In Git Bash:

   ```
   export DATABASE_URL=postgres://eve:eve@127.0.0.1:55418/eve_e2e DIRECT_URL=postgres://eve:eve@127.0.0.1:55418/eve_e2e
   npm run db:local
   npm run db:migrate
   npm run e2e:build        # again after every change to the app
   npm run e2e              # all of them
   npm run e2e -- flows/3-  # one of them
   npm run db:local -- --stop
   ```

The server is started and stopped by the run, on port 3118 (`E2E_PORT` moves it; give the build the same value). Locally one test runs at a time, in CI two.

## When one fails

- In CI: the run's page → Artifacts → `browser-tests`. Locally: `e2e/.results/`. Each failed test has a screenshot of every browser it had open and a `trace.zip`: `npx playwright show-trace <file>` replays it click by click.
- There are no retries. A flow that fails now and then has a cause, and the trace has it.

## Add a flow

1. A file in `e2e/flows/`, importing `test` and `expect` from `../fixtures`. The fixtures: `seed(scenario)`, `visitor()` (a browser nobody signed in on) and `signedIn(person)`.
2. **What the flow is about goes through the screens; only what comes before it is seeded**, in a scenario of `e2e/seed.ts` that calls the app's own actions. Every seed makes new businesses, so tests share nothing.
3. Find things by role and label, as a person does. No CSS classes, and nothing about the sidebar's or the landing page's markup.
4. **Never a fixed sleep.** Wait for what the person would wait for: a heading, "נשמר", a URL.
5. Seed dates days ahead, never "today": the browser is in Israel and the server is on UTC.
6. End on what was SAVED: reload, or look from the other side's browser.
7. Prove it can fail: break the app where the flow should notice, build, see red, put it back.

## Email, the bot check, two-step

There is no test switch in the app. With no mail provider set a sign-up needs no confirmation, with no Turnstile keys there is no bot check, with `ACCESS_WAITLIST` empty a business opens at once: the app's ordinary "not configured" states. So these flows do not cover the confirmation mail, Turnstile, the waitlist or two-step sign-in (`db:verify:signup` and `db:verify:two-step` do). The sign-in limit (five a minute per address) stays on; each browser comes from an address of its own.
