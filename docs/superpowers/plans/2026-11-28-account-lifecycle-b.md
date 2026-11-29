# Account lifecycle PR B — two-step sign-in and change email — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An account can be protected by an authenticator-app code at sign-in, with ten backup codes. An owner who hasn't turned it on is reminded. A studio member can change their sign-in address once the new one is verified.

**Architecture:** Better Auth's `twoFactor` plugin (TOTP + backup codes) and its core `user.changeEmail`, configured in `lib/auth/auth.ts`. They are reached only through server actions that call `callAuth`, as every credential call already is. What is ours sits in small plain modules, each with a `*.check.ts`: the Hebrew error wording, reading a typed code, which mail a verification token gets, and the old address recovered from a change link. `db:verify:two-step` walks the real flows through `auth().handler` against a throwaway database.

**Tech Stack:** Next.js 16.3.8 App Router, Better Auth 1.7.10 (`better-auth/plugins` → `twoFactor`), Drizzle + Postgres, `qrcode` (new dependency: the QR matrix only, drawn as SVG by React).

**Spec:** `docs/superpowers/specs/2026-11-27-account-lifecycle-design.md` — §5.10, §5.11, §6 (the two PR B rows), §7, §9 PR B, §11 DECIDE-9 and DECIDE-11.

## Global Constraints

- Better Auth stays at **1.7.10**; Next at **16.3.8** (never below 16.3.0).
- **Migration 0031 reaches production BEFORE the PR B code deploys.** The plugin adds `two_factor_enabled` to `users`, and Better Auth reads whole `users` rows (spec §5.10).
- Authenticator app (TOTP, 6 digits, 30 s) + **ten** backup codes. **No SMS, no email code** (DECIDE-9). Google sign-in is not asked for a code (DECIDE-9).
- Offered to every studio-side account (owner, designer, crew, every kind of business). Clients get neither feature in v1 (DECIDE-11).
- "לזכור את המכשיר הזה ל־30 יום" → `trustDeviceMaxAge` = **30 days**.
- Change email: `updateEmailWithoutVerification: false`. The link goes to the NEW address, the old one keeps working until the link is clicked, then the old address is told. Shown only while `emailEnabled()` (spec §3.12).
- Audit actions: `security.2fa_on`, `security.2fa_off`, `security.email_changed`. All are in the "account" group. A person appears in a summary only as a `{{p:<id>}}` token, never by name or address (spec §5.9).
- Lost phone and no backup codes: `scripts/reset-two-factor.ts --user <email>`. Operator only, audited.
- Every credential call goes through `callAuth`, never `auth().api.*` (lib/auth/auth-call.ts). Every new server action gets an isolation case or a reasoned exemption in `lib/db/isolation/cases/people.ts`.
- Hebrew copy never guesses gender; RTL logical properties only; heights and the rest of the house rules in CLAUDE.md.
- No UI is built before Ravid approves the PR B frames on the account-lifecycle board (spec §7).

## Decisions this plan adds (the spec left them to the builder, §12)

- **B1.** Change email requires the current password: Better Auth's `/change-email` asks only for a session, and a session cookie is a bearer token (the `changePassword` rule). An account with no password (Google only) is told the address can't be changed here; every sign-up and invitation creates a password, so this is rare.
- **B2.** Turning two-step on ends every other session of the account (the `changePassword` rule: you turn it on when you fear someone else is in).
- **B3.** The old-address notice and the audit row are written from `emailVerification.afterEmailVerification`. Better Auth passes only the updated user, so the old address is read from the link's own token: same request, already verified by Better Auth.
- **B4.** The sign-in code step has ONE field. Six digits is an app code; anything else is a backup code.
- **B5.** A change link opened on a signed-out device signs that device in without asking for a code. Better Auth does this, and so does the sign-up confirmation link. The link goes to an address the person typed while signed in with password and code. Documented, not worked around.
- **B6.** The owner's reminder is dismissed per device under `localStorage` key `eve.nudge.twoStep`. The settings line is never dismissed.

## Review Focus

1. **A person with two-step on signs in through the no-script form** (`signInFromForm`) — they must land on the code step, not on a page that 401s. → Task 4 Step 1 (case `formPathGoesToCode`).
2. **The code step opened with no pending sign-in** (cookie expired after 10 minutes, or opened directly) → it sends them back to `/login` with one line, never a dead form. → Task 4 (`restart` mapping) + Task 6 Step 1.
3. **A backup code typed with spaces, without its dash, or in a different case** → spaces and a missing dash are forgiven; case is NOT (Better Auth compares exactly), so the field never lower-cases. → Task 2 Step 1.
4. **Turning two-step off on a session older than a day** (`SESSION_NOT_FRESH`) → "התחברו מחדש ונסו שוב", not a generic failure. → Task 2 Step 1 (`twoFactorError`). *(Final review: Better Auth 1.7.10 makes no freshness check on these paths; `sessionIsFresh` in lib/auth/two-factor.ts makes it, on turning off, new codes and a new address.)*
5. **Changing to an address another account already holds** → the same "we sent a link" answer, nothing changes, and no one learns the address is taken. Better Auth already does this; pinned so a refactor can't break it. → Task 5 Step 1.

---

## File Structure

| File | Responsibility |
|---|---|
| `lib/db/schema.ts` (modify) | `users.twoFactorEnabled`; new `authTwoFactors` table |
| `drizzle/0031_*.sql` + snapshot + journal (generated) | the migration |
| `lib/account/tables.ts` (modify) | `auth_two_factors` in the registry |
| `lib/auth/auth.ts` (modify) | the plugin, `changeEmail`, the mail choice, `afterEmailVerification`; `buildAuth(database, opts)` |
| `lib/auth/two-factor.ts` + `.check.ts` (new) | pure: `readCode`, `twoFactorError`, `setupKey` |
| `lib/auth/email-change.ts` + `.check.ts` (new) | pure: `tokenPurpose`, `emailChangeOf`; plain: `emailChanged` (audit + old-address mail) |
| `lib/email/templates/change-email.ts`, `email-changed.ts` (new) | the two messages |
| `lib/auth/two-factor-actions.ts` (new, "use server") | enable / confirm / disable / new codes / the sign-in code |
| `lib/auth/actions.ts` (modify) | `signIn` + `signInFromForm` learn the redirect; `requestEmailChange` |
| `lib/auth/session.ts` (modify) | `Session.twoFactor: boolean` |
| `lib/audit/types.ts` (modify) | the three actions |
| `scripts/reset-two-factor.ts` (new) | the operator's reset |
| `lib/auth/verify-two-step.ts` (new) | `db:verify:two-step` |
| `app/login/code/page.tsx` + `code-screen.tsx` (new) | the sign-in code step |
| `app/(app)/settings/two-step-section.tsx`, `change-email-fields.tsx` (new); `account-section.tsx` (modify) | settings |
| `components/two-step-nudge.tsx` (new); the dashboard page (modify) | the owner's reminder |

---

### Task 1: Schema, migration 0031, plugin wired

**Files:**
- Modify: `lib/db/schema.ts` (users table ~line 196; new table beside `authVerifications` ~line 325)
- Modify: `lib/account/tables.ts:62-65`
- Modify: `lib/auth/auth.ts`
- Generate: `drizzle/0031_two_factor.sql`, its snapshot, `drizzle/meta/_journal.json`

**Interfaces:**
- Produces: `authTwoFactors` (drizzle table); `users.twoFactorEnabled: boolean`; `buildAuth(database?: Database, opts?: { changeEmail?: boolean }): Auth`. `opts.changeEmail` defaults to `emailEnabled()`, so a verify script can turn it on without mail.

- [ ] **Step 1: Add the table to the account registry and watch `check:account` fail.** Add `authTwoFactors` to schema.ts (`auth_two_factors`: `id`, `user_id` uuid not null → users **cascade**, unique index on `user_id`, `secret` text not null, `backup_codes` text not null, `verified` boolean not null default true, `failed_verification_count` integer not null default 0, `locked_until` timestamptz null, `created_at`, `updated_at`) and `twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false)` on users. Do NOT touch the registry yet.

Run: `npm run checks account` → Expected: FAIL. The registry does not cover `auth_two_factors`.

- [ ] **Step 2: Register it** — `auth_two_factors: { reach: { user: "user_id" }, export: { skip: "credentials" }, erase: "cascade" }` beside `auth_accounts`.

Run: `npm run checks account` → PASS.

- [ ] **Step 3: Generate the migration** — `npm run db:generate` (rename the file to `0031_two_factor.sql` and its journal tag if drizzle picks another name). Read the SQL: exactly one `CREATE TABLE`, one unique index, one FK cascade, one `ALTER TABLE users ADD COLUMN … DEFAULT false NOT NULL`.

- [ ] **Step 4: Wire the plugin in `buildAuth`.** Map `twoFactor: authTwoFactors` in the drizzle adapter schema. Add `twoFactor({ issuer: "Eve", trustDeviceMaxAge: TRUST_DEVICE_DAYS * 86400, twoFactorCookieMaxAge: 600, backupCodeOptions: { amount: 10, length: 10 } })` BEFORE `nextCookies()`, which stays last. `TRUST_DEVICE_DAYS = 30` is exported from `lib/auth/two-factor.ts` (plain, so the code screen can print it). Create the file now with only that constant; Task 2 fills it in. Add `user.changeEmail: { enabled: opts.changeEmail ?? emailEnabled(), updateEmailWithoutVerification: false }`.

Run: `npm run typecheck` → 0 errors. Then `npm run db:migrate` against the local embedded DB (`DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_account`) → `0031` applied.

- [ ] **Step 5: Commit** — `feat(auth): migration 0031 and the two-factor plugin wired (EVE-49)`

### Task 2: What a typed code is, and what a refusal says

**Files:**
- Create: `lib/auth/two-factor.ts`, `lib/auth/two-factor.check.ts`; script `check:two-factor` in package.json

**Interfaces:**
- Produces:
  - `readCode(input: string): { kind: "totp" | "backup"; code: string } | null`
  - `twoFactorError(status: number, code: string | null): { error: string; restart?: true }`
  - `setupKey(totpURI: string): string` — the secret from the URI, in groups of four, for typing by hand.
  - `TRUST_DEVICE_DAYS = 30` (from Task 1).

- [ ] **Step 1: Write the failing check** — assertions:
  - `readCode(" 123 456 ")` → `{ kind: "totp", code: "123456" }`; `readCode("12345")` → null; `readCode("")` → null
  - `readCode("aB3dE-9fG2h")` → `{ kind: "backup", code: "aB3dE-9fG2h" }`; `readCode("aB3dE9fG2h")` → same (dash put back); `readCode("ab3de-9fg2h")` stays lower case (no case folding — Review Focus 3)
  - `twoFactorError(401, "INVALID_CODE").error === "הקוד שגוי. נסו שוב."`, same for `"INVALID_BACKUP_CODE"`
  - `twoFactorError(401, "INVALID_TWO_FACTOR_COOKIE")` and `(400, "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE")` → `restart: true`, error `"הזמן להזנת הקוד עבר. התחברו שוב."`
  - `twoFactorError(429, "ACCOUNT_TEMPORARILY_LOCKED").error === "יותר מדי קודים שגויים. נסו שוב בעוד רבע שעה."`; a bare `429` → `"יותר מדי ניסיונות. נסו שוב בעוד דקה."`
  - `twoFactorError(400, "INVALID_PASSWORD").error === "הסיסמה שגויה"`
  - `twoFactorError(403, "SESSION_NOT_FRESH").error === "כדי לשנות את זה, התחברו מחדש ונסו שוב."` (Review Focus 4)
  - `twoFactorError(500, null).error === "הפעולה לא הצליחה. נסו שוב."`
  - `setupKey("otpauth://totp/Eve:a%40b.test?secret=JBSWY3DPEHPK3PXP&issuer=Eve")` → `"JBSW Y3DP EHPK 3PXP"`

Run: `npm run checks two-factor` → FAIL (module missing).

- [ ] **Step 2: Implement** the three functions in `lib/auth/two-factor.ts` (plain module, no imports from next).

Run: `npm run checks two-factor` → PASS. Commit — `feat(auth): reading a code, and the two-step refusals in Hebrew (EVE-49)`

### Task 3: Which mail a token gets, and who changed address

**Files:**
- Create: `lib/auth/email-change.ts`, `lib/auth/email-change.check.ts` (script `check:email-change`), `lib/email/templates/change-email.ts`, `lib/email/templates/email-changed.ts`; export both from `lib/email/templates/index.ts`
- Modify: `lib/audit/types.ts` (the three actions, all `"account"`), `lib/auth/auth.ts`

**Interfaces:**
- Produces:
  - `tokenPurpose(token: string): "change-email" | "verify" | null` — reads the JWT payload's `requestType` without verifying the signature (Better Auth verifies it).
  - `emailChangeOf(url: string | undefined): { from: string; to: string } | null` — from the `token` query parameter of a `/verify-email` request whose `requestType` is `change-email-verification`.
  - `emailChanged(input: { userId: string; from: string; to: string }): Promise<void>` — plain: writes `security.email_changed` (summary `"כתובת הכניסה של {{p:<id>}} שונתה"`) when the person belongs to an organisation, and `sendLater`s `emailChangedEmail({ newEmail })` to `from`.
  - `changeEmailEmail({ url, expiresInHours })`, `emailChangedEmail({ newEmail })`.

- [ ] **Step 1: Failing check.** Mint tokens with `jose`'s `SignJWT` (Better Auth's own dependency) with payloads `{ email: "old@a.test", updateTo: "new@a.test", requestType: "change-email-verification" }`, `{ email: "a@a.test" }` and `{ email: "old@a.test", updateTo: "new@a.test", requestType: "change-email-confirmation" }`. Assert:
  - `tokenPurpose` → `"change-email"`, `"verify"`, `"change-email"`; `tokenPurpose("garbage") === null`
  - `emailChangeOf("https://app.test/api/auth/verify-email?token=<t1>&callbackURL=%2Fsettings")` → `{ from: "old@a.test", to: "new@a.test" }`
  - `emailChangeOf` of the plain verify token → null; `emailChangeOf(undefined)` → null
  - `AUDIT_GROUP["security.email_changed"] === "account"` and `"security.2fa_on"`/`"security.2fa_off"` likewise
  - `npm run check:email` renders both new templates (it renders every exported template)

Run: `npm run checks email-change` → FAIL.

- [ ] **Step 2: Implement** the module and templates. Copy for `changeEmailEmail`: subject `"אישור כתובת הכניסה החדשה ל-Eve"`, heading `"אישור הכתובת החדשה"`, paragraph `"ביקשתם להתחבר ל-Eve מהכתובת הזו. עד שתאשרו, הכניסה נשארת בכתובת הקודמת."`, action `"אישור הכתובת"`. Copy for `emailChangedEmail`: subject `"כתובת הכניסה שלכם ל-Eve שונתה"`, paragraph `` `כתובת הכניסה שונתה ל־${newEmail}. אם לא אתם ביקשתם את השינוי, כתבו לנו בהקדם.` ``.

- [ ] **Step 3: Use them in `auth.ts`.** `sendVerificationEmail` picks `changeEmailEmail` when `tokenPurpose(token) === "change-email"`, else `verifyEmailEmail`. Add `emailVerification.afterEmailVerification: (user, request) => { const change = emailChangeOf(request?.url); if (change && change.to === user.email) return emailChanged({ userId: user.id, ...change }); }`, with errors caught and logged so the address change itself never fails.

Run: `npm run checks email-change audit email` → PASS; `npm run typecheck` → 0. Commit — `feat(auth): the change-email mails, and the old address told (EVE-50)`

### Task 4: The server actions

**Files:**
- Create: `lib/auth/two-factor-actions.ts` ("use server")
- Modify: `lib/auth/actions.ts` (`signIn`, `signInFromForm`, new `requestEmailChange`), `lib/auth/session.ts` (`twoFactor`), `lib/db/isolation/cases/people.ts`

**Interfaces:**
- Consumes: `readCode`, `twoFactorError` (Task 2); `callAuth`; `recordAudit`, `peopleOf`.
- Produces:
  - `AuthResult` gains `twoStep?: true` — `signIn` returns `{ twoStep: true }` when Better Auth answers `{ twoFactorRedirect: true }`.
  - `signInFromForm`, on `twoStep`, redirects to `/login/code` (keeping `next`).
  - `startTwoStep(input: { password: string }): Promise<{ totpURI: string; key: string; backupCodes: string[] } | { error: string }>` — `/two-factor/enable`
  - `confirmTwoStep(input: { code: string }): Promise<{ ok: true } | { error: string }>` — `/two-factor/verify-totp` with the session; then `/revoke-other-sessions` (B2) and audit `security.2fa_on`
  - `stopTwoStep(input: { password: string }): Promise<{ ok: true } | { error: string }>` — `/two-factor/disable`; audit `security.2fa_off`
  - `newBackupCodes(input: { password: string }): Promise<{ backupCodes: string[] } | { error: string }>` — `/two-factor/generate-backup-codes`
  - `signInCode(input: { code: string; trust?: boolean }): Promise<AuthResult & { restart?: true }>` — `readCode` → `/two-factor/verify-totp` or `/two-factor/verify-backup-code` with `trustDevice`; on success `{ home }` (the same `homeOf` as `signIn`)
  - `requestEmailChange(input: { newEmail: string; password: string }): Promise<{ ok: true } | AuthResult>` — studio accounts only; `emailEnabled()` or the "not available" line; a password account sends its password, checked through `/verify-password` (B1), a Google-only one is refused; then `/change-email` with `callbackURL: "/settings?section=account&email=changed"`
  - `Session.twoFactor: boolean`
- Every one returns `{ error }` for what a person can fix, never throws for it; studio-only actions refuse a client with `{ error }`.

- [ ] **Step 1: Pin the `signIn` translation as a pure function first.** Add `signInOutcome(response: { twoFactorRedirect?: boolean } | { user: { id: string } }): "twoStep" | "signedIn"` to `lib/auth/two-factor.ts`, plus check cases: `{ twoFactorRedirect: true }` → `"twoStep"`; `{ user: { id } }` → `"signedIn"`. Also `formPathGoesToCode`: `codePath(next: string | null)` → `"/login/code"` or `"/login/code?next=%2Fbilling"` for `next = "/billing"`, and `"/login/code"` for an off-site `next` (`//evil.com`). Run → FAIL; implement; run → PASS.

- [ ] **Step 2: Write the actions** with the signatures above. Each callAuth failure goes through `twoFactorError`; `requestEmailChange` answers `{ ok: true }` for an address already in use, as Better Auth does (Review Focus 5).

- [ ] **Step 3: Isolation inventory.** Add every new export to `lib/db/isolation/cases/people.ts` as a reasoned exemption. They act on the caller's own account and take no id. Reasons: `"${CREDENTIALS}; the caller's own second step"`; for `signInCode`, `"${CREDENTIALS}; the pending sign-in's signed cookie names the person"`; for `requestEmailChange`, `"${CREDENTIALS}; the caller's own address, password-checked"`.

Run: `npm run typecheck`, `npm run lint`, `npm run checks` → all green. `check:auth-routes` now refuses the new callAuth paths publicly by itself (it scans every callAuth call); confirm they are listed in its output. Commit — `feat(auth): two-step and change-email actions (EVE-49, EVE-50)`

### Task 5: `db:verify:two-step` — the flows against a real database

**Files:**
- Create: `lib/auth/verify-two-step.ts`; script `"db:verify:two-step": "tsx lib/auth/verify-two-step.ts"`; a CI step after `db:verify:signup` in `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: `buildAuth(db(), { changeEmail: true })` (Task 1), `refusal` (lib/db/isolation/env.ts), `createOTP` from `@better-auth/utils/otp` (to compute a valid code from the URI's secret). A tiny cookie jar: a `Map` fed from `Set-Cookie`, sent back as `cookie`. Each step uses its own `x-forwarded-for`, so the plugin's 3-per-10-seconds limit counts each step apart.

- [ ] **Step 1: Write the script.** Each `check(...)` line is one assertion:
  1. a throwaway studio owner with a password signs in → a session cookie
  2. `/two-factor/enable` with the password → a `totpURI` and **10** backup codes; `users.two_factor_enabled` still false
  3. `/two-factor/verify-totp` with a code from the secret → `two_factor_enabled` true; one `auth_two_factors` row, `verified` true
  4. a fresh sign-in → body `twoFactorRedirect: true`, a `two_factor` cookie, and **no** session cookie
  5. a wrong code → 401 `INVALID_CODE`; then the right code with `trustDevice: true` → a session cookie and a `trust_device` cookie
  6. a sign-in carrying the `trust_device` cookie → a session straight away, no code asked
  7. a new browser signs in and uses a backup code → session; the same backup code again on another sign-in → refused `INVALID_BACKUP_CODE`
  8. `/two-factor/disable` with the password → `two_factor_enabled` false, no `auth_two_factors` row
  9. change email: `/change-email` to `new-<id>@example.test` → 200, address unchanged; a token minted as Better Auth does (`requestType: "change-email-verification"`) opened as `GET /api/auth/verify-email?token=…&callbackURL=%2Fsettings` through **`app/api/auth/[...all]/route.ts`'s GET** → 302 to `/settings`, address now the new one, `email_verified` true, and an `audit_log` row `security.email_changed` whose summary holds a `{{p:` token and neither address
  10. `/change-email` to an address another account holds → 200 and nothing changes (Review Focus 5)
  11. the person is deleted → their `auth_two_factors` row goes with them (cascade)

Run against the local DB: `DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_account npm run db:verify:two-step` → every line `ok`. Then prove it can fail: comment out the `twoFactor(...)` plugin line → step 2 FAILs → restore.

- [ ] **Step 2: Commit** — `test(auth): db:verify:two-step walks two-step sign-in and change email (EVE-49, EVE-50)`

### Task 6: The operator's reset

**Files:**
- Create: `scripts/reset-two-factor.ts`; script `"accounts:reset-two-factor"`

**Interfaces:**
- Produces: `npm run accounts:reset-two-factor -- --user <email> [--prod]`. In ONE transaction: delete the person's `auth_two_factors` row, set `two_factor_enabled` false, write `security.2fa_off` with `actorUserId: null` and summary `"אימות דו־שלבי של {{p:<id>}} בוטל על ידי צוות Eve"` when the person has an organisation. Prints what it did; refuses an unknown address.

- [ ] **Step 1:** Add a step 12 to `db:verify:two-step` that runs the script's exported `resetTwoFactor(email)` on a person with two-step on → row gone, flag false, audit row written. Run → FAIL; implement; run → PASS. Commit — `feat(auth): the operator's two-step reset, audited (EVE-49)`

### Task 7: Screens (after Ravid approves the board frames)

**Files:**
- Create: `app/login/code/page.tsx`, `app/login/code/code-screen.tsx`, `app/(app)/settings/two-step-section.tsx`, `app/(app)/settings/change-email-fields.tsx`, `components/two-step-nudge.tsx`
- Modify: `app/login/login-screen.tsx`, `app/(app)/settings/account-section.tsx`, `app/(app)/settings/page.tsx`, the dashboard page; `package.json` (`qrcode`, `@types/qrcode`)

**Interfaces:**
- Consumes: everything in Task 4; `TRUST_DEVICE_DAYS`.
- The login screen sends `{ twoStep: true }` to `/login/code` (keeping `next`). `/login/code`'s server page redirects to `/login` when there is no `eve.two_factor` cookie (Review Focus 2); `signInCode`'s `restart` does the same with its line. The QR is `QRCode.create(totpURI, { errorCorrectionLevel: "M" }).modules` drawn as `<rect>`s in an `<svg role="img" aria-label="קוד QR להוספת Eve לאפליקציית האימות">`, loaded with `next/dynamic` only inside the setup dialog. The reminder renders for `session.role === "owner" && !session.twoFactor`.

- [ ] **Step 1:** Build each screen to its approved frame. The frames are the third row of the account-lifecycle board (https://claude.ai/artifact/CdYStfjhsAs7LsYDLshgGQ, "אימות דו־שלבי ושינוי כתובת").
- [ ] **Step 2:** Headless check at 1440×900 on the throwaway studio (memory `headless-browser-check`): turn on (QR shows, code accepted, codes shown, "שמרתי"), sign out, sign in → code step → app; a backup code; turn off; the reminder shows for an owner and stays dismissed after a reload; change email hidden with mail off.
- [ ] **Step 3:** `npm run typecheck`, `npm run lint`, `npm run checks`, `npm run build` → green. Commit — `feat(settings): two-step sign-in, change email and the owner's reminder (EVE-49, EVE-50)`

### Task 8: Words, docs, PR

**Files:**
- Modify: `lib/legal/docs/privacy.ts` (two-step sign-in, one sentence, still a draft), `CLAUDE.md` (one bullet under Working Rules: the plugin, the deploy order, B1–B5), `docs/superpowers/specs/2026-11-27-account-lifecycle-design.md` §11 (B1–B6 appended)

- [ ] **Step 1:** Edit; `npm run checks legal` → PASS.
- [ ] **Step 2:** Push the branch and open the PR against master. In the body: what it does, B1–B6, and a top checklist: **run `npm run db:migrate:prod` before merging** (0031). Jira: comment on EVE-49/50 with the PR, assign to Ravid ("Waiting for Ravid: migrate, then merge").
