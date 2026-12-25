# Admin console (EVE-41) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An operator-only `/admin` with four tabs (עסקים, אנשים, רשימת המתנה, יומן צפייה), per-person disable/restore, resend verification, and a 30-minute read-only "view as" a business that the database itself enforces.

**Architecture:** Cross-business reads live in a plain module `lib/admin/reads.ts` behind `"use server"` actions in `lib/admin/actions.ts` that all start with `requireOperator()`. View-as is one branch in `currentSession()` (`lib/auth/session.ts`): it swaps the session for the business owner's and marks the request read-only, so `db()` (`lib/db/index.ts`) hands out a second pool whose transactions Postgres refuses to write. Mail, notifications, uploads and downloads refuse through one helper, `inViewAs()`.

**Tech Stack:** Next.js 16.5 (App Router, server actions), Drizzle + postgres.js on Postgres 18 / Neon, Better Auth (in-process), Tailwind, tsx self-checks.

**Spec:** `docs/superpowers/specs/2026-12-24-admin-console-design.md` (boards: https://claude.ai/artifact/1F6DRHxd3nnRptaLUCqPnQ). Read both.

## Global Constraints

- Branch `feat/2026-12-24-admin-console`, worktree `.claude/worktrees/admin-console`. Master only through a PR with green CI (typecheck, lint, checks, build, isolation).
- Never `npx prettier`; files are LF. Schema changes are generated migrations (`npm run db:generate`), never `db:push`; the `.sql`, its snapshot and `_journal.json` are committed together. The migration reaches production (Ravid, `npm run db:migrate:prod`) BEFORE the code that reads it.
- Every new table has its entry in `lib/account/tables.ts`. Every new server action has a case in `lib/db/isolation/cases/`. New self-checks are sibling `*.check.ts` files with their own `check:*` script.
- Server actions: authorization failure THROWS (`"not an operator"`); a user-correctable failure returns `{ error: string }`.
- Copy is Hebrew, RTL, logical properties only (`ms-*`/`me-*`, `start`/`end`), gender-neutral (מעצב/ת, לקוח/ה), and has no em dashes inside sentences (Ravid's note on the boards, 2026-12-24). An empty table cell shows "—".
- UI uses the shared components and tokens (`.claude/rules/ui-design-system.md`). At most one filled CTA per screen ("צפייה כעסק" in the drawer). The tabs and the filters sit together in ONE white card like the catalog's filter bar (`app/(app)/catalog/filters.tsx`: `rounded-lg border border-border bg-surface px-4 py-3`, a second row under `border-t border-border-soft`), tabs as a `rounded-pill bg-bg p-1` group with the active tab on `bg-surface`.
- Operator = `operatorOf(session)` (`lib/access/gate.ts`). A non-operator gets `notFound()` on every `/admin` page.
- View-as: 30 minutes (`VIEW_MINUTES = 30`), one live view per operator, cookie `eve.viewAs` (httpOnly, `sameSite: "lax"`, `secure` in production, `path: "/"`), never on the operator's own business.
- Audit rows for admin acts are written into the BUSINESS'S log with `actorUserId: null` (renders "צוות Eve").

## Review Focus

1. **A write path that runs before `currentSession()` inside a view-as request** (an action that grabs `db()` first, then checks the org) would use the writable pool. Expected: the write still fails. Pinned by Task 10's "every action under a view" sweep, which checks the database is unchanged after EVERY action, not only that the call threw.
2. **A copied `eve.viewAs` cookie in a non-operator's browser, or an expired / ended view id.** Expected: the person is simply themselves, no error. Test in Task 8.
3. **Neon's pooler dropping the `default_transaction_read_only` startup parameter.** Expected: still read-only. Task 1 tests it against develop through the pooled URL and falls back to a SELECT-only role.
4. **Disabling a person who is the business's only owner, or the operator themself.** Expected: the only owner gets a warning in the dialog but is allowed; self is refused with `{ error }`. Test in Task 3.
5. **A disabled person's live AI connection** (an `/api/mcp` call with a still-valid access token). Expected: refused at once, not at token expiry. Test in Task 3.

---

### Task 1: The read-only spike

Proves the whole view-as idea before anything else is built. **If Step 5 or Step 6 fails, stop and report to Ravid; do not continue to Task 2.**

**Files:**
- Create: `lib/db/read-only.ts`
- Modify: `lib/db/index.ts`
- Create (temporary, deleted in Step 8): `app/(app)/admin/spike/page.tsx`, `app/(app)/admin/spike/actions.ts`
- Create: `lib/db/read-only.check.ts`, script `check:read-only` in `package.json`

**Interfaces:**
- Produces: `markReadOnly(): void`, `isReadOnly(): boolean`, `actReadOnlyForScript(on: boolean): void` (throws in production) from `lib/db/read-only.ts`. `db()` returns the read-only client whenever `isReadOnly()` is true.

- [ ] **Step 1: Write `lib/db/read-only.check.ts`.** Against `DATABASE_URL` (the `local-postgres` skill): `actReadOnlyForScript(true)`; `await db().select().from(users).limit(1)` succeeds; `await db().insert(platformSettings)...onConflictDoNothing()` rejects with a message containing `read-only transaction`; `await db().transaction(tx => tx.update(users).set({ name: users.name }))` rejects the same way; `actReadOnlyForScript(false)` and the same update succeeds.
- [ ] **Step 2: Run** `npm run check:read-only`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `lib/db/read-only.ts`.** The request mark is a request-scoped mutable holder: `const holder = cache(() => ({ on: false }))` from `react`, plus a module flag for scripts. `markReadOnly()` sets `holder().on = true`; `isReadOnly()` is `scriptReadOnly || holder().on`. In `lib/db/index.ts`, keep `holder.__evePool`; add `holder.__eveReadPool = postgres(url, { max: 5, idle_timeout: 20, connect_timeout: 10, connection: { default_transaction_read_only: true } })` and `holder.__eveReadDb`, both lazy, and return them from `db()` when `isReadOnly()`.
- [ ] **Step 4: Run** `npm run check:read-only`. Expected: PASS.
- [ ] **Step 5: Prove the mark survives a real Next request.** The spike page calls `markReadOnly()` then renders the outcome of `db().update(users).set({ name: users.name }).where(eq(users.id, session.userId))`. The spike action does the same from a form post. Run `npm run dev`; open both with the `headless-browser-check` skill as an operator. Expected: both show the read-only error. If `cache()` is not shared between the mark and `db()` inside a server action, replace the holder with `AsyncLocalStorage.enterWith` in `markReadOnly()`, rerun, and record which one held in the file's header comment.
- [ ] **Step 6: Prove it through Neon's pooler.** Run `check:read-only` once with `DATABASE_URL` set to the DEVELOP branch's pooled URL (the `live-data-changes` skill; read-only work, no data changes). Expected: the same failures. If the pooler drops the startup parameter, switch the read pool to `DATABASE_URL_READONLY`, a role with `GRANT SELECT` only (document the role's creation in the `live-data-changes` skill and `.env.example`), and rerun.
- [ ] **Step 7: Run** `npm run typecheck` and `npm run checks read-only`. Expected: clean.
- [ ] **Step 8: Delete the spike page and action; commit.**

```bash
git add lib/db/read-only.ts lib/db/read-only.check.ts lib/db/index.ts package.json
git commit -m "feat(admin): a read-only database pool for view-as, proven in a real request (EVE-41)"
```

### Task 2: Migration, table registry, audit actions

**Files:**
- Modify: `lib/db/schema.ts`, `lib/account/tables.ts`, `lib/audit/types.ts`, `lib/audit/render.ts` (if the group label renders there)
- Create: `drizzle/0041_admin_console.sql` (generated; take the next free number on master at the time) + snapshot + journal

**Interfaces:**
- Produces: `users.disabledAt: Date | null`, `users.disabledReason: string | null`, `users.lastSeenAt: Date | null`; table `adminViews` (`id` uuid pk, `operatorUserId` uuid → users.id on delete cascade, `organizationId` = `orgId()`, `startedAt`, `endsAt`, `endedAt` timestamptz, `endedAt` nullable; index on `(operatorUserId, endedAt)`). `AuditAction` gains `"admin.viewed" | "admin.verification_resent" | "admin.person_disabled" | "admin.person_restored"`, group `"eve"` labelled `"צוות Eve"`.

- [ ] **Step 1: Add the columns and table** to `schema.ts` as above.
- [ ] **Step 2: Run** `npm run check:account-tables`. Expected: FAIL naming `admin_views`.
- [ ] **Step 3: Register `admin_views`** in `lib/account/tables.ts`: reach `"org"`, export `{ skip: "the platform's own record of support views" }`, erase `"delete"` (add it to `ERASE_ORDER`).
- [ ] **Step 4: Add the four audit actions** to `AuditAction`, `AUDIT_ACTIONS`, `AUDIT_GROUP` (all `"eve"`), `AuditGroup` and `AUDIT_GROUP_LABEL` (`eve: "צוות Eve"`).
- [ ] **Step 5: Generate and apply:** `npm run db:generate`, then `npm run db:migrate` on the local database. Expected: one new `.sql` with three `ALTER TABLE "users" ADD COLUMN` and one `CREATE TABLE "admin_views"`.
- [ ] **Step 6: Run** `npm run typecheck` and `npm run checks account-tables audit`. Expected: clean.
- [ ] **Step 7: Commit** schema, tables, audit types and the whole migration set. Tell Ravid the migration must reach production first.

### Task 3: Disable, restore, last seen

**Files:**
- Create: `lib/admin/disable.ts` (plain), `lib/admin/actions.ts` (`"use server"`, first actions)
- Modify: `lib/auth/auth.ts` (`databaseHooks.session`), `lib/auth/session.ts`, `app/api/mcp/route.ts` (or `lib/auth/mcp-token.ts`, wherever the token's person is resolved), the sign-in screen's error mapping
- Create: `lib/admin/verify.ts` + script `db:verify:admin` (grows in Task 10), and add it to the CI `isolation` job after `db:verify:ai-connections`
- Modify: `lib/db/isolation/cases/people.ts` (or a new `cases/admin.ts` registered in `cases/index.ts`)

**Interfaces:**
- Produces: `requireOperator(): Promise<Session>` (moved to `lib/admin/operator.ts`, a plain module; `lib/access/actions.ts` imports it from there). `disablePerson(input: { userId: string; reason?: string }): Promise<{ ok: true } | { error: string }>`, `restorePerson(input: { userId: string }): Promise<{ ok: true } | { error: string }>`, `resendVerification(input: { userId: string }): Promise<{ ok: true } | { error: string }>`. Copy for the refused sign-in: `"החשבון הושבת. לפרטים פנו לתמיכה."` (error code `ACCOUNT_DISABLED`).

- [ ] **Step 1: Write `lib/admin/verify.ts`, part 1** (local database, a fixture with an operator business O, a business A with owner `ownerA` and member `memberA`, `OPERATOR_EMAILS` set to O's owner): 
  - `disablePerson({ userId: memberA })` as O returns `{ ok: true }`; `users.disabledAt` is set; `auth_sessions` for memberA count 0; `oauth_access_tokens` and `oauth_refresh_tokens` for memberA count 0.
  - A password sign-in for memberA through `callAuth("/sign-in/email", …)` fails with `ACCOUNT_DISABLED`; a WRONG password for memberA fails with the ordinary invalid-credentials code (no hint).
  - `currentSession()` as memberA (`actAsUserForScript`) is `null`.
  - A's audit log has one `admin.person_disabled` row with `actorUserId` null.
  - `disablePerson({ userId: O's owner })` returns `{ error }`; as ownerA (not an operator) it throws.
  - `restorePerson({ userId: memberA })` clears `disabledAt`, writes `admin.person_restored`, and sign-in works again.
  - After any successful sign-in, `users.lastSeenAt` is within the last minute.
- [ ] **Step 2: Run** `npm run db:verify:admin`. Expected: FAIL (actions missing).
- [ ] **Step 3: Implement.** `disablePerson` in one transaction: stamp `disabledAt`/`disabledReason`, delete the person's `auth_sessions`, `oauth_access_tokens`, `oauth_refresh_tokens`, then `recordAudit` into the person's business (a client: into every business with an `event_clients` row for them), summary `` `צוות Eve השבית את החשבון של ${personToken(userId)}` ``. Refuse `userId === session.userId` with `{ error: "אי אפשר להשבית את החשבון שלך" }`. `session.create.before` returns `false` when `disabledAt` is set and the hook throws Better Auth's `APIError("FORBIDDEN", { code: "ACCOUNT_DISABLED" })` so the screen can say why; the password check has already run by then. `session.create.after` and `session.update.after` set `lastSeenAt = now()`. `currentSession()` returns `null` for a row with `disabledAt` (add the column to both the script select and Better Auth's `additionalFields`). The MCP path refuses a token whose person is disabled. `resendVerification` refuses a verified person with `{ error: "כתובת המייל כבר אומתה" }` and calls `callAuth("/send-verification-email", { email })`, then audits `admin.verification_resent`.
- [ ] **Step 4: Add isolation cases** for the three actions: a non-operator business owner calling each throws (`expect: r => r instanceof Error`, `control: OPERATOR_ONLY`).
- [ ] **Step 5: Run** `npm run db:verify:admin`, `npm run db:verify:isolation`, `npm run db:verify:two-step`, `npm run db:verify:signup`. Expected: all PASS.
- [ ] **Step 6: Run** `npm run typecheck && npm run check:actions && npm run checks`. Commit.

### Task 4: The pure rules + file sizes

**Files:**
- Create: `lib/admin/rules.ts`, `lib/admin/rules.check.ts`, script `check:admin`
- Modify: `lib/files/list-objects.ts` (+ its check), `lib/files/driver.ts`, `lib/files/driver-local.ts`

**Interfaces:**
- Produces:
  - `type BusinessState = "active" | "not_drawn" | "stuck_verification" | "disabled" | "closed"` and `stateOf(b: { closed: boolean; ownerVerified: boolean; everyoneDisabled: boolean; hallsDrawn: number }): BusinessState`. Order: closed → disabled → stuck_verification → not_drawn → active.
  - `STATE_LABEL: Record<BusinessState, string>` = פעיל / טרם שרטט / תקוע באימות / מושבת / סגור.
  - `drewHall(structure: unknown): boolean`: true when `structure.walls` is an array with ≥ 1 entry; false for anything malformed.
  - `parseListObjects(xml)` now returns `{ keys: string[]; sizes: number[]; next: string | null }` (`sizes[i]` from `<Size>`, 0 when missing).
  - `FileDriver.usage(prefix: string): Promise<{ files: number; bytes: number }>`.
  - `formatBytes(n: number): string` → `"0 ב׳"`, `"812 KB"`, `"1.4 MB"`, `"2.1 GB"`.
- [ ] **Step 1: Write the failing checks.** `stateOf` covers every order case (a closed business whose people are all disabled is `"closed"`; an unverified owner with 3 halls is `"stuck_verification"`); `drewHall({ walls: [] }) === false`, `drewHall({ walls: [{}] }) === true`, `drewHall(null) === false`, `drewHall({ walls: "x" }) === false`; `parseListObjects(page1).sizes` deep-equals `[10, 20]`, and the second fixture (no `<Size>`) gives `[0]`; `formatBytes(1_468_006) === "1.4 MB"`.
- [ ] **Step 2: Run** `npm run check:admin && npm run check:list-objects`. Expected: FAIL.
- [ ] **Step 3: Implement** the rules and the driver `usage` (R2: page through the listing and sum `sizes`; local: `stat` each file).
- [ ] **Step 4: Run** both checks. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 5: Cross-business reads and their actions

**Files:**
- Create: `lib/admin/reads.ts` (plain), `lib/admin/types.ts`
- Modify: `lib/admin/actions.ts`, the isolation cases

**Interfaces:**
- Consumes: `stateOf`, `drewHall`, `FileDriver.usage`, `requireOperator`.
- Produces (types in `lib/admin/types.ts`, all dates as ISO strings):
  - `BusinessRow { id; name; kind: OrgKind; owner: { id; name: string | null; email } | null; signedUpAt; lastSeenAt: string | null; halls: number; hallsDrawn: number; events: number; products: number; state: BusinessState }`
  - `BusinessFilter { kind?: OrgKind; since?: "week" | "month" | "ever"; search?: string }`
  - `BusinessesView { rows: BusinessRow[]; summary: { signedUp: number; drew: number; stuck: number } }`
  - `BusinessDetail { business: BusinessRow; people: PersonRow[]; hallsList: { name; walls: number; updatedAt }[]; billingDocuments: number; isOperatorsOwn: boolean }`
  - `PersonRow { id; name: string | null; email; kind: "studio" | "client"; business: { id; name } | null; role: Session["role"] | null; clientEvents: number; signedUpAt; verified: boolean; lastSeenAt: string | null; disabledAt: string | null }`
  - `PeopleFilter { who?: "all" | "studio" | "client" | "unverified" | "disabled"; search?: string }`
  - Actions: `fetchBusinesses(filter: unknown): Promise<BusinessesView>`, `fetchBusiness(input: unknown): Promise<BusinessDetail | { error: string }>`, `fetchStorage(input: unknown): Promise<{ files: number; bytes: number } | { error: string }>`, `fetchPeople(filter: unknown): Promise<PersonRow[]>`. Each parses its input (unknown → typed, ids must be uuids, `search` trimmed to 80 chars) and starts with `requireOperator()`.
- [ ] **Step 1: Extend `lib/admin/verify.ts`.** With the fixture plus a venue for A whose structure has 2 walls and one with none: `fetchBusinesses({ since: "week" })` as O lists A with `halls: 2`, `hallsDrawn: 1`, `state: "active"`, and the summary counts it; a business whose owner has `emailVerified: false` is `"stuck_verification"`; `fetchPeople({ who: "unverified" })` lists exactly the unverified people; `fetchBusiness({ id: A })` returns its people and `isOperatorsOwn: false`, and for O's own business `true`; `fetchBusiness({ id: "not-a-uuid" })` returns `{ error }`.
- [ ] **Step 2: Run** `npm run db:verify:admin`. Expected: FAIL.
- [ ] **Step 3: Implement `reads.ts`** with one grouped query per count (venues, venues with a structure that has walls via `jsonb_array_length(structure->'walls') > 0`, events, products, billing documents), joined in memory by organization id; `since` is `now() - 7 days` / `30 days`. Rows sorted newest sign-up first, capped at 500 (say "מוצגים 500 הראשונים" under the table when capped).
- [ ] **Step 4: Isolation cases** for the four actions (non-operator throws).
- [ ] **Step 5: Run** `npm run db:verify:admin && npm run db:verify:isolation`. Expected: PASS. Commit.

### Task 6: `/admin` shell and the עסקים tab

**Files:**
- Create: `app/(app)/admin/layout.tsx`, `app/(app)/admin/admin-tabs.tsx`, `app/(app)/admin/page.tsx`, `app/(app)/admin/businesses-screen.tsx`, `app/(app)/admin/business-drawer.tsx`
- Modify: `app/(app)/admin/access/page.tsx` (drop its own operator check and heading only if the layout now does it), the sidebar's "ניהול Eve" entry (shown only to operators; it exists today for `/admin/access`, so point it at `/admin`)

**Interfaces:**
- Consumes: `fetchBusinesses`, `fetchBusiness`, `fetchStorage`, `STATE_LABEL`, `formatBytes`.
- Produces: `<AdminTabs active="businesses" | "people" | "access" | "views" waiting={number}>{filters}</AdminTabs>`: the one white card, tabs on row 1, its children (the tab's filters) on row 2.

- [ ] **Step 1: Build the layout.** `layout.tsx` reads `currentSession()`, calls `notFound()` unless `operatorOf(session)`, renders the page header "ניהול Eve" with the quiet note "נראה רק לכתובות ברשימת המפעילים".
- [ ] **Step 2: Build the עסקים tab** to match the Main board: search ("חיפוש עסק, בעלים או אימייל"), kind group (הכל / מעצבים / ספקים / אולמות), period group (נרשמו השבוע / החודש / מאז ומעולם, default השבוע), the summary sentence `השבוע נרשמו {n} עסקים · {drew} כבר שרטטו אולם · {stuck} תקועים באימות המייל` (the period word follows the filter), the table, the state chip. The filter state lives in the URL search params. Search is debounced 250 ms.
- [ ] **Step 3: Build the drawer** to match the Business board, using the shared drawer component: activity (signed up, last seen, events, catalog, billing documents), the halls list, people, storage with "חישוב" (calls `fetchStorage` on open and on press, shows "מחשב…" meanwhile), "צפייה כעסק" (disabled with the note "בשלב הבא" until Task 9; absent for `isOperatorsOwn`), and "השבתת כל האנשים בעסק" (opens the Task 7 dialog once per person; until then hidden).
- [ ] **Step 4: Look at it.** `npm run dev`, sign in as an operator, open `/admin` with the `headless-browser-check` skill at 1280 and 1600 wide; compare with the Main and Business boards. As a non-operator, `/admin` is the 404.
- [ ] **Step 5: Run** `npm run typecheck && npm run lint && npm run checks`. Commit. **The "done when" is met here.**

### Task 7: אנשים tab, disable/resend UI, waitlist as a tab

**Files:**
- Create: `app/(app)/admin/people/page.tsx`, `app/(app)/admin/people/people-screen.tsx`, `app/(app)/admin/disable-dialog.tsx`
- Modify: `app/(app)/admin/access/access-screen.tsx` (renders inside `AdminTabs active="access"`), the sign-in screen (shows `ACCOUNT_DISABLED` as the DisabledSignIn board's alert)

- [ ] **Step 1: Build the table** to match the People board: filter group כולם / צוותי עסקים / לקוחות / לא אימתו מייל / מושבתים; a client row reads `לקוח/ה · {n} אירועים`; the row menu (shared menu component) has שליחת מייל אימות מחדש (only when unverified), צפייה כעסק של החשבון (studio people only; disabled until Task 9), השבתת החשבון / החזרת החשבון.
- [ ] **Step 2: Build the dialog** to match the DisableConfirm board: title `להשבית את החשבון של {name}?`, body `החשבון יתנותק מכל מכשיר, וכניסה חדשה תיענה ב"החשבון הושבת. פנו לתמיכה". גם חיבורי ה־AI של החשבון ינותקו. שום דבר לא נמחק, ואפשר להחזיר בכל רגע.`, an optional reason field ("סיבה, נראית רק כאן"), the only-owner warning when the person is the business's only owner, ביטול as the filled button and "השבתה" as alert-ink text. Restore asks nothing.
- [ ] **Step 3: The refused sign-in.** The sign-in form maps `ACCOUNT_DISABLED` to the alert `החשבון הושבת` / `לפרטים פנו לתמיכה`, as on the DisabledSignIn board.
- [ ] **Step 4: Look at it** in the browser (disable a throwaway member, try to sign in as them, restore). Then `npm run typecheck && npm run lint && npm run checks`. Commit.

### Task 8: View-as on the server

**Files:**
- Create: `lib/admin/view-as.ts` (plain: cookie name, `VIEW_MINUTES`, `liveViewOf(operatorUserId, viewId)`), `lib/admin/in-view.ts` (`inViewAs()`)
- Modify: `lib/admin/actions.ts` (`startView`, `endView`, `fetchViews`), `lib/auth/session.ts`, `lib/email/send.ts`, `lib/notifications/write.ts`, `lib/files/actions.ts` (`requestUpload`, `deleteFile`), `app/api/files/[...key]/route.ts` and `app/api/account/export/data/route.ts` (refuse with 403 while viewing), `lib/audit/render.ts` (duration text)

**Interfaces:**
- Consumes: `markReadOnly`, `adminViews`, `requireOperator`.
- Produces:
  - `Session.viewing?: { viewId: string; orgName: string; endsAt: string }`, set only on a view-as session.
  - `startView(input: unknown): Promise<never | { error: string }>`: redirects to `/dashboard`. Refuses the operator's own business and a closed business with `{ error }`.
  - `endView(): Promise<never>`: redirects to `/admin`.
  - `inViewAs(): boolean`, true when the current request is a view.
  - `fetchViews(): Promise<ViewRow[]>` with `ViewRow { id; operator: { name: string | null; email }; business: { id; name }; startedAt; minutes: number | null /* null = live */ }`.
  - Audit `admin.viewed` summary `"צוות Eve צפה בעסק"`, `details: { viewId }`; the rendered line appends `למשך {m} דק׳, לקריאה בלבד` from `admin_views`, or `צופה עכשיו` while live.
- [ ] **Step 1: Extend `lib/admin/verify.ts`** (script seam `actAsViewForScript(viewId | null)` in `session.ts`, refused in production, which also calls `actReadOnlyForScript`):
  - `startView({ id: A })` as O inserts one `admin_views` row with `endsAt - startedAt = 30 min`, ends O's earlier live view, writes one `admin.viewed` row in A's log.
  - Under the view, `currentSession()` returns `userId` = A's owner, `organizationId` = A, `role: "owner"`, `viewing.orgName` = A's name.
  - Under the view, `sendEmail(…)` returns `{ ok: false }` without sending, `notify(…)` writes nothing, `requestUpload(…)` throws.
  - The same view id used as ownerA (not an operator) gives ownerA's own session, no `viewing`; an expired row (set `endsAt` in the past) gives O's own session.
  - `startView({ id: O })` returns `{ error }`.
  - `endView()` stamps `endedAt`; `fetchViews()` lists it with a whole-minute `minutes`.
- [ ] **Step 2: Run** `npm run db:verify:admin`. Expected: FAIL.
- [ ] **Step 3: Implement.** In `currentSession()`, after the real user is resolved and only when `operatorOf(real)`: read `cookies().get("eve.viewAs")`, load the row by id with `operatorUserId = real.userId`, `endedAt IS NULL`, `endsAt > now()`; load A's owner (the `role = "owner"` member, oldest first); call `markReadOnly()` BEFORE returning; return the owner's session plus `viewing`. `startView` / `endView` set or clear the cookie with `cookies()`; `endView` reads the cookie itself and never calls `currentSession()`. `inViewAs()` = `isReadOnly()`.
- [ ] **Step 4: Isolation cases** for `startView`, `endView`, `fetchViews` (non-operator throws; `endView` with no cookie is harmless, `reason` says so).
- [ ] **Step 5: Run** `npm run db:verify:admin && npm run db:verify:isolation && npm run check:audit`. Expected: PASS. Commit.

### Task 9: View-as in the app, and the יומן צפייה tab

**Files:**
- Create: `components/view-as-band.tsx`, `app/(app)/admin/views/page.tsx`, `app/(app)/admin/views/views-screen.tsx`
- Modify: the `(app)` layout (render the band when `session.viewing`), `app/(app)/studio/studio-screen.tsx` (`flush()` does nothing while viewing), the drawer and people menu (enable "צפייה כעסק"), the audit screen's group filter (`צוות Eve`)

- [ ] **Step 1: The band**, to match the ViewAs board: a dark full-width strip above the shell, `צפייה בלבד · {orgName}`, the time left as `{m} דק׳ נותרו` (ticks each minute, and at 0 posts `endView()`), and "יציאה מצפייה" (a form posting `endView`). `role="status"`.
- [ ] **Step 2: Saving off.** While viewing, the studio's autosave skips its write, and any action that returns the read-only error shows the toast `השינוי לא נשמר. זו צפייה בלבד.` (map Postgres' `25006 read_only_sql_transaction` in the shared action-error helper to that text). The dashboard's new-event button and other create buttons are disabled where the page already knows `viewing`; anything missed still fails in Postgres.
- [ ] **Step 3: The יומן צפייה tab** to match the boards: who, which business, when, how long (`צופה עכשיו` while live), newest first, the last 200.
- [ ] **Step 4: The business's own log** shows the `צוות Eve` filter group and the line from Task 8, as on the OwnerLog board.
- [ ] **Step 5: Look at it:** start a view from the drawer, walk the dashboard, the studio (move a table, reload: unchanged), catalog, billing, settings; exit; check the owner's log and the tab. Then `npm run typecheck && npm run lint && npm run checks && npm run build`. Commit.

### Task 10: Every action under a view

**Files:**
- Modify: `lib/admin/verify.ts`

**Interfaces:**
- Consumes: the isolation inventory (`lib/db/isolation/inventory.ts`) and every case's `call` (`lib/db/isolation/cases/index.ts`), the fixture.

- [ ] **Step 1: Write the sweep.** Start a view of A as O. Take a snapshot: for every table in the schema, `count(*)` and `max(xmin::text::bigint)`. Then for every case with a `call`, run `call(a)` under the view (catch everything). Take the snapshot again and assert it is EQUAL, table by table, printing the action names whose run changed a table. `auth_sessions` and `rate_limits` are excluded only if Better Auth's own refresh changed them, with a comment why.
- [ ] **Step 2: Run** `npm run db:verify:admin`. Expected: PASS. A failure names an action that wrote through the writable pool: fix that action to read the session before `db()`, never by allow-listing it.
- [ ] **Step 3: Commit.**

### Task 11: Rules, decisions, terms, PR

**Files:**
- Create: `.claude/rules/admin-console.md` (short, `paths:` `app/(app)/admin/**`, `lib/admin/**`, `lib/db/read-only.ts`), `docs/decisions/admin-console.md` (long: why the database enforces view-as, why `last_seen_at` is stored, why per-person disable)
- Modify: `.claude/CLAUDE.md`'s rule table (one row), the terms-of-use page (one line: "צוות התמיכה של Eve רשאי לצפות בחשבון לקריאה בלבד כדי לעזור, וכל צפייה נרשמת ביומן הפעולות של העסק.")

- [ ] **Step 1: Write the files.** Run `npm run check:context-budget`. Expected: PASS.
- [ ] **Step 2: Full verification:** `npm run typecheck && npm run lint && npm run checks && npm run build && npm run db:verify:isolation && npm run db:verify:admin`.
- [ ] **Step 3: Ship** per the `shipping-a-round` skill: push, open the PR, note "migration first: `npm run db:migrate:prod` before merge", and update EVE-41 per `jira-eve-workflow`.
