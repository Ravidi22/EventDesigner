---
paths:
  - "app/(app)/admin/**"
  - "lib/admin/**"
  - "lib/access/**"
  - "lib/db/read-only.ts"
---

# Admin console (/admin, EVE-41)

Eve's own operator desk: it reads ACROSS businesses on purpose, so every way in is gated. Spec docs/superpowers/specs/2026-12-24-admin-console-design.md, plan docs/superpowers/plans/2026-12-24-admin-console.md. The reasoning for each rule is in `docs/decisions/admin-console.md` under the same bold title.

- **Every page and every action asks the operator check on the server (2026-12-25).** Pages go through `operatorPage()` (app/(app)/admin/guard.ts: `requireStudio` + `operatorOf`, else `notFound()`, so a stranger sees a page that does not exist). Actions (lib/admin/actions.ts, lib/access/actions.ts) start with `requireOperator()` (lib/admin/operator.ts), which THROWS. An operator = `OPERATOR_EMAILS` + their own open studio (lib/access/gate.ts); never hard-code an address. Each new action gets a case in `lib/db/isolation/cases/admin.ts` (refused for a business, `control: OPERATOR_ONLY`).

- **Cross-business reads are a PLAIN module (lib/admin/reads.ts).** It takes a database and a parsed filter, never a request; only lib/admin/actions.ts and the /admin pages call it. Filters come in through `parseBusinessFilter` / `parsePeopleFilter` / `parseId` (lib/admin/rules.ts, `check:admin`), and a list stops at `LIST_CAP` (500) and says so. Counts are one grouped query per column; "drew a hall" = a venue structure with at least one wall, counted in SQL.

- **Disabling stops ONE person, and nothing is deleted (2026-12-25).** `disablePersonRow` (lib/admin/people.ts) in one transaction under a row lock: stamps `users.disabled_at` (+ the operator's own `disabled_reason`, shown only in /admin), deletes every `auth_sessions` row, drops every AI connection (`dropEveryAiConnection`), and writes an audit row in each business the person belongs to (a client: every business that shared an event with them). A business is stopped by disabling each of its people. Restoring clears the stamp. An operator cannot disable themselves; the drawer offers nothing on the operator's own business.

- **A disabled person is refused in three places, and all three stay.** Better Auth's `session.create.before` (lib/auth/auth.ts) throws `APIError("FORBIDDEN", { code: "ACCOUNT_DISABLED" })`, which runs only AFTER the password matched, so a guesser learns nothing; `currentSession()` returns null for a `disabledAt` row (cookie, script and AI paths alike, so /api/mcp answers 403); and /login maps `ACCOUNT_DISABLED` (the password form and Google's `?error=`) to "החשבון הושבת. לפרטים פנו לתמיכה.".

- **`users.last_seen_at` is STORED (2026-12-25).** Written by `session.create.after` / `session.update.after` (`stampLastSeen`, about once a day per device, never blocks a sign-in). Do not "derive" it from `auth_sessions`: sign-out deletes the session.

- **What Eve's team does is in the BUSINESS'S own audit log as "צוות Eve".** `admin.person_disabled`, `admin.person_restored`, `admin.verification_resent` (lib/audit/types.ts, group "eve"): `actorUserId` null, and `actorLabel` reads null + an `admin.` action as "צוות Eve". Each writer calls `recordAudit` inline (`check:audit`'s coverage scan looks for the literal).

- **Resending the verification mail goes through `callAuth(..., { anonymous: true })`.** With the operator's cookie Better Auth answers EMAIL_MISMATCH for anyone else's address. Refused while mail is off (`emailEnabled()`), for a verified person and for an unanswered invitation.

- **Storage is counted when the drawer opens, never in a list (D3).** `fileDriver().usage("<orgId>/")`: R2 pages the listing and sums `<Size>` (lib/files/list-objects.ts, `check:list-objects`); the local driver stats each file.

- **The read-only pool exists for view-as and is inert until it ships (lib/db/read-only.ts).** A request marked read-only gets a second pool whose sessions start `default_transaction_read_only=on`. The mark lives on Next's WorkStore; React `cache()` and `AsyncLocalStorage.enterWith` were tried and FAILED (the file says how). No app code may issue `SET TRANSACTION READ WRITE`. `db:verify:read-only` proves it.

- **Proved by `npm run db:verify:admin` (CI's isolation job).** On a throwaway local Postgres, never Neon: the gate, disable (sessions, AI tokens, sign-in 403 vs a wrong password's 401, the old cookie, the seam, the audit rows), restore, a client, the resend refusals, the reads and storage.
