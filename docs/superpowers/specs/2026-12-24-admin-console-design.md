# Admin console — `/admin` with a read-only "view as" (EVE-41)

**Status:** spec v0.1, 2026-12-24. Every question was answered "your recommendation" (1a 2a 3a 4a 5a, D1–D5).
**Boards:** Claude Design canvas "Eve admin console (EVE-41)" — https://claude.ai/artifact/1F6DRHxd3nnRptaLUCqPnQ (seven boards: עסקים, עסק פתוח, אנשים, צפייה כעסק, השבתה, יומן הפעולות של העסק, כניסה לחשבון מושבת).
**Done when:** "who signed up this week, and did they draw a hall?" is answered from `/admin` without a script.

## §0 What exists

| Piece | Where | What this round takes from it |
| --- | --- | --- |
| Operator check | `lib/access/gate.ts` `operatorOf(session)` — `OPERATOR_EMAILS` + an open business of one's own | The only gate for every page and action here. A non-operator gets the 404 of a page that does not exist. |
| The waitlist desk | `app/(app)/admin/access/` + `lib/access/actions.ts` (`requireOperator`) | Becomes the רשימת המתנה tab; its actions are the model for the new ones. |
| Audit log | `lib/audit/` — `recordAudit(tx, entry)` inside the writer's transaction, owner-only reads, `check:audit` coverage | View-as, resend and disable each write a row into the BUSINESS'S own log, actor `null` = "צוות Eve" (the precedent: `lib/auth/reset-two-factor.ts`). |
| The tenancy seam | `currentSession()` (`lib/auth/session.ts`) → `currentOrg()` / `currentActor()` (`lib/db/org.ts`) | View-as is ONE branch in `currentSession()`; no action changes. |
| The database handle | `lib/db/index.ts` `db()` — one postgres.js pool | Gains a second, read-only pool for a view-as request. |
| Sign-in | Better Auth, `lib/auth/auth.ts`; `databaseHooks` already used; sessions `updateAge` 1 day | `session.create.before` refuses a disabled person. |
| Sign-up / verification | `users.createdAt`, `users.emailVerified`, `users.state` | "Who signed up", "stuck at verification" — derived. |
| Halls | `venue_structures.structure.walls` (`lib/venues/structure.ts`) | "Drew a hall" = a venue of the business whose structure has ≥ 1 wall. |
| Files | R2 keys `<orgId>/<kind>/<uuid>.<ext>`; `fileDriver().list(prefix)`; `parseListObjects` keeps keys only | The listing already carries `<Size>`; the parser learns to keep it. |

## 1. The definition

`/admin` is Eve's operator area: the platform's own desk, not any business's. It reads ACROSS businesses on purpose, and only an operator reaches it. It has four tabs:

- **עסקים** — every business: kind, owner, signed up, last seen, halls drawn, events, catalog items, a state chip (פעיל / טרם שרטט / תקוע באימות / מושבת / סגור). Filters: kind, and signed up this week / this month / ever. One quiet sentence above the table counts the filter ("השבוע נרשמו 8 עסקים · 5 כבר שרטטו אולם · 2 תקועים באימות המייל") — no hero-metric cards. A row opens a drawer: activity, people, storage (counted on open), "צפייה כעסק", "השבתת כל האנשים בעסק".
- **אנשים** — everyone, clients included: business and role (or "לקוח/ה · N אירועים"), signed up, verification, last seen. Row menu: שליחת מייל אימות מחדש · צפייה כעסק של החשבון · השבתת החשבון / החזרת החשבון.
- **רשימת המתנה** — today's `/admin/access`, moved in unchanged (`/admin/access` redirects).
- **יומן צפייה** — every view-as by every operator, across businesses: who, which business, when, how long.

**View as** opens the REAL app as that business's owner sees it, read-only, for at most 30 minutes, one at a time. A dark band across the top says "צפייה בלבד · <business>", the time left and "יציאה מצפייה". The database itself refuses every write, nothing is sent (mail, notifications, links), and no file is uploaded or opened for download.

**Disabling** stops ONE person: every session and AI connection ends, sign-in answers "החשבון הושבת", nothing is deleted, and it is reversible. Disabling a business is disabling each of its people.

## 2. Data model

| Field | Type | Stored / derived | Why |
| --- | --- | --- | --- |
| `users.disabled_at` | timestamptz null | **stored** | The one new state. A typed status earns its place: nothing else can say "an operator stopped this person". |
| `users.disabled_reason` | text null | stored | The operator's own note; shown only in `/admin`, never sent. |
| `users.last_seen_at` | timestamptz null | **stored** | Sessions are DELETED at sign-out, so `max(auth_sessions.updatedAt)` would forget a person who signed out. Written by Better Auth's `session.create.after` and `session.update.after` (≈ once a day per device, at no extra query on a normal request). |
| `admin_views` (new table) | `id`, `operator_user_id`, `organization_id`, `started_at`, `ends_at`, `ended_at` | stored | A live view is a row: the cookie names it, and the יומן צפייה tab and the audit line's duration read it. Needs its entry in `lib/account/tables.ts` (erased with the business). |
| Signed up, verified, halls drawn, events, catalog items, billing documents | — | **derived** | Counted per business in one grouped query per column. |
| Storage | — | **derived, on open** | Summed from the R2 listing of `<orgId>/` when the drawer opens; never in the list (D3). |

One migration (`users` columns + `admin_views`). It reaches production before the code (Better Auth reads whole `users` rows).

## 3. Behaviour per surface

**`/admin` pages.** `app/(app)/admin/layout.tsx` checks `operatorOf` once and renders the tab rail; each tab is its own route (`/admin`, `/admin/people`, `/admin/access`, `/admin/views`). Reads go through a new PLAIN module `lib/admin/reads.ts` (cross-business, takes nothing from the browser but filters) behind `"use server"` actions in `lib/admin/actions.ts`, each starting with `requireOperator()`.

**View as — how it works.**
1. "צפייה כעסק" → `startView(orgId)`: an operator only; ends any live view of this operator; inserts `admin_views` (30 min); writes the business's audit row `admin.viewed` ("צוות Eve צפה בעסק"); sets the httpOnly cookie `eve.viewAs=<view id>`; redirects to `/dashboard`.
2. `currentSession()`: after the real session is read (Better Auth's own refresh write happens here, before anything is read-only), if the person is an operator AND the cookie names a live, unexpired row whose `operator_user_id` is them, it returns the business's OWNER as the session (`userId` of the owner, the business's `organizationId`, role `owner`) plus `viewing: { viewId, orgName, endsAt }`, and marks the request read-only (below). Anything else — a non-operator, a stranger's cookie, an expired row — is ignored: the person is themselves.
3. **Read-only is the database's job.** A second pool `postgres(url, { connection: { default_transaction_read_only: true } })`; `db()` hands it out while the request is marked (an `AsyncLocalStorage` store entered by `currentSession`). Every INSERT/UPDATE/DELETE then fails in Postgres with "cannot execute … in a read-only transaction" — an action nobody remembered to guard fails CLOSED. The action surfaces it as the usual error; the studio's autosave is off while `viewing` is set, and a toast says "השינוי לא נשמר — זו צפייה בלבד".
4. **Not the database:** `sendEmail`, `notify`, the upload ticket (`lib/files/actions.ts`), file deletes and the billing download route each refuse while the request is marked (one helper, `inViewAs()`). The 3D client links and quote "send" already write a row first, so they fail at step 3 too.
5. "יציאה מצפייה" or the 30 minutes → `endView()`: stamps `ended_at`, clears the cookie, back to `/admin`. `endView` reads the cookie directly (never through `currentSession`), so it can write.

**The business's audit log.** New `AuditAction`s `admin.viewed`, `admin.verification_resent`, `admin.person_disabled`, `admin.person_restored`, in a new filter group "צוות Eve". `admin.viewed` reads "צוות Eve צפה בעסק — 18 דק׳, לקריאה בלבד" — the duration comes from `admin_views` (a live view reads "צופה עכשיו").

**Disable.** `disablePerson(userId, reason)`: operator only; refuses an operator's own account; in one transaction stamps `disabled_at`, deletes the person's `auth_sessions`, revokes their OAuth tokens (AI connections), writes the audit row. `session.create.before` throws for a disabled person — AFTER the password check, so "החשבון הושבת" never tells a guesser that an address exists. `currentSession()` also treats a disabled person as signed out (belt and braces), and `/api/mcp` refuses their token. `restorePerson` clears it. Clients can be disabled too; their row in the audit goes to every business they are a client of.

**Resend verification.** `resendVerification(userId)` → Better Auth's `sendVerificationEmail` through `callAuth`; only for an unverified person; audited.

**Client-facing surfaces.** None. Nothing here reaches /present, the portal, outputs or 3D links; `check:costs` is unaffected (the drawer shows counts, never prices).

## 4. Checks

- `check:admin` (new, `lib/admin/*.check.ts`): the state chip's rules (`stateOf` — active / not drawn / stuck at verification / disabled / closed), "drew a hall" from a structure, the storage sum from a listing.
- `npm run db:verify:isolation`: every new action gets cases in `lib/db/isolation/cases/admin.ts` — a non-operator business calling each one is refused; the positive control is the operator.
- `npm run db:verify:admin` (new, CI's isolation job): starts a view, calls EVERY mutating server action of the app under it and asserts each one fails and the database is unchanged (row counts and an `xmin` snapshot); asserts `sendEmail`/`notify`/the upload ticket refuse; asserts a non-operator with a copied cookie is themselves; disables a person and asserts sign-in, the old session and the MCP token all fail, then restores.
- `check:audit` picks up the four new actions; `check:account-tables` the new table.

## 5. Build order

1. **Read-only spike.** The second pool + the `AsyncLocalStorage` mark, proven by `db:verify:admin`'s "every mutating action fails" against the local database. If Next's request scope does not carry the store into actions, stop and rethink before anything else is built.
2. **Migration + disable.** `users.disabled_at/_reason/last_seen_at`, `admin_views`; the Better Auth hooks; `disablePerson`/`restorePerson`; the refused sign-in. Production migrated first.
3. **`/admin` shell + עסקים tab** with the drawer (no view-as button yet) — the "done when" is met here.
4. **אנשים tab** with resend and disable; the waitlist moves in as a tab.
5. **View-as** — `startView`/`endView`, the band, autosave off, the non-database refusals, the audit line and the יומן צפייה tab.
6. **Rule file + decisions.** A new `.claude/rules/admin-console.md` (short) and `docs/decisions/admin-console.md` (long), and a line in the terms of use about support access (3a).

## 6. DECIDE list

1. **View-as is the real app, read-only (1a)** — the only way to see what the customer sees when they report a bug; built last, behind a spike that proves the database refuses.
2. **The business sees that we looked (2a)** — a line in its own audit log, "צוות Eve", following the two-step-reset precedent; operators see all views in יומן צפייה.
3. **No permission is asked (3a)** — the audit line is the honesty; the terms of use say Eve support may view an account to help.
4. **Disable is per person and reversible (4a)** — no erase clock; a business is stopped by disabling its people.
5. **One `/admin` with tabs (5a)** — the waitlist moves in; `/admin/access` keeps working as a redirect.
6. **Hebrew, the app's own look (D1)** — no separate admin skin; the boards use the Eve design system.
7. **"Drew a hall" = a venue with ≥ 1 wall (D2).**
8. **Storage is counted on open (D3)** — listing every business's files per page load would be slow and billed.
9. **30 minutes, one view at a time (D4).**
10. **Nothing leaves during a view (D5)** — writes are refused by Postgres; mail, notifications, uploads and downloads by `inViewAs()`.
11. **The viewer is the business's OWNER** — the owner sees everything a member can (billing, the audit log, settings); viewing as a specific member is not in this round.
12. **`last_seen_at` is stored, not derived** — sessions are deleted at sign-out, so the derived value would read "never" for anyone who signs out.
13. **An operator cannot disable themselves**, and view-as never offers the operator's own business.
