---
paths:
  - "app/(app)/admin/**"
  - "lib/admin/**"
  - "lib/access/**"
  - "lib/db/read-only.ts"
  - "components/view-as-band.tsx"
  - "components/view-only.tsx"
  - "lib/files/driver.ts"
  - "lib/after.ts"
---

# Admin console (/admin, EVE-41)

Eve's own operator desk: it reads ACROSS businesses on purpose, so every way in is gated. Spec docs/superpowers/specs/2026-12-24-admin-console-design.md, plan docs/superpowers/plans/2026-12-24-admin-console.md. The reasoning for each rule is in `docs/decisions/admin-console.md` under the same bold title.

- **Every page and every action asks the operator check on the server (2026-12-25).** Pages go through `operatorPage()` (app/(app)/admin/guard.ts: `requireStudio` + `operatorOf`, else `notFound()`, so a stranger sees a page that does not exist). Actions (lib/admin/actions.ts, lib/access/actions.ts) start with `requireOperator()` (lib/admin/operator.ts), which THROWS. An operator: see the next rule; never hard-code an address. Each new action gets a case in `lib/db/isolation/cases/admin.ts` (refused for a business, `control: OPERATOR_ONLY`).

- **An operator is a VERIFIED OWNER, and no invitation can mint one (2026-12-25, PR #112 review).** `operatorOf` (lib/access/gate.ts) = a studio account, `role === "owner"`, `emailVerified`, an open business, and the address on `OPERATOR_EMAILS`. No invitation makes an owner (`inviteMember`/`setMemberRole` refuse the role). `refuseOperatorAddress` THROWS, saying nothing of why, in `inviteMember`, `regenerateInvite`, `shareEventWithClient` and `regenerateClientInvite`; `acceptInvite` and `inviteInfo` never match a listed address. A new way to mint an invitation or a verified address asks the same.

- **Cross-business reads are a PLAIN module (lib/admin/reads.ts).** It takes a database and a parsed filter, never a request; only lib/admin/actions.ts and the /admin pages call it. Filters come in through `parseBusinessFilter` / `parsePeopleFilter` / `parseId` (lib/admin/rules.ts, `check:admin`), and a list stops at `LIST_CAP` (500) and says so. Counts are one grouped query per column; "drew a hall" = a venue structure with at least one wall, counted in SQL.

- **Disabling stops ONE person, and nothing is deleted (2026-12-25).** `disablePersonRow` (lib/admin/people.ts) in one transaction under a row lock: stamps `users.disabled_at` (+ the operator's own `disabled_reason`, shown only in /admin), deletes every `auth_sessions` row, drops every AI connection (`dropEveryAiConnection`), and writes an audit row in each business the person belongs to (a client: every business that shared an event with them). A business is stopped by disabling each of its people. Restoring clears the stamp and deletes sessions and AI tokens again (a session that raced the disable is not revived). No operator disables themselves or another listed address (`{ error }`, and the screens leave it out); the drawer offers nothing on the operator's own business. `disabled_reason` is omitted from the business's export (lib/account/tables.ts).

- **A disabled person is refused in three places, and all three stay.** Better Auth's `session.create.before` (lib/auth/auth.ts) throws `APIError("FORBIDDEN", { code: "ACCOUNT_DISABLED" })`, which runs only AFTER the password matched, so a guesser learns nothing; `currentSession()` returns null for a `disabledAt` row (cookie, script and AI paths alike, so /api/mcp answers 403); and the line "החשבון הושבת. לפרטים פנו לתמיכה." (`lib/auth/disabled.ts`) answers on /login (the password form, Google's `?error=`), /signup, the two-step code step, and a mailed link (app/api/auth/[...all] turns the JSON 403 into a redirect to /login). No verification mail goes to a disabled person.

- **`users.last_seen_at` is STORED (2026-12-25).** Written by `session.create.after` / `session.update.after` (`stampLastSeen`, about once a day per device, never blocks a sign-in). Do not "derive" it from `auth_sessions`: sign-out deletes the session.

- **What Eve's team does is in the BUSINESS'S own audit log as "צוות Eve".** `admin.viewed`, `admin.person_disabled`, `admin.person_restored`, `admin.verification_resent` (lib/audit/types.ts, group "eve"): `actorUserId` null, and `actorLabel` reads null + an `admin.` action as "צוות Eve". Each writer calls `recordAudit` inline (`check:audit`'s coverage scan looks for the literal).

- **Resending the verification mail goes through `callAuth(..., { anonymous: true })`.** With the operator's cookie Better Auth answers EMAIL_MISMATCH for anyone else's address. Refused while mail is off (`emailEnabled()`), for a verified person and for an unanswered invitation.

- **Storage is counted when the drawer opens, never in a list (D3).** `fileDriver().usage("<orgId>/")`: R2 pages the listing and sums `<Size>` (lib/files/list-objects.ts, `check:list-objects`); the local driver stats each file.

- **The read-only pool (lib/db/read-only.ts).** A request marked read-only gets a second pool whose sessions start `default_transaction_read_only=on`. The mark lives on Next's WorkStore; React `cache()` and `AsyncLocalStorage.enterWith` were tried and FAILED (the file says how). No app code may issue `SET TRANSACTION READ WRITE`. `db:verify:read-only` proves it.

- **View as is the real app as the business's OWNER sees it, read-only by the database (2026-12-25, DECIDE 1a).** `startView` (operator; never their own business or a closed one) writes the `admin_views` row (30 min, one live view per operator) and the business's `admin.viewed` line in ONE transaction, sets the httpOnly `eve.viewAs` cookie and redirects to the business's home. `currentSession()` answers the owner with `viewing` ONLY for an operator whose cookie names their own live row (lib/admin/view-as.ts `liveView`), never on the AI path, and marks the request read-only BEFORE it answers. `endView` and `signOut` read the cookie and `sessionIgnoringView()` themselves, because they write; nothing else may call `sessionIgnoringView`. While viewing, /admin is the 404 (the session is the owner's): exit first.

- **A `db()` handle taken before `currentSession()` is the WRITABLE pool.** An action asks who is signed in before it takes `db()` for a write. `db:verify:view-as`'s sweep calls every isolation case under a view of its business and fails on any table that changed (209 actions, none on 2026-12-25), so a new action is covered by its isolation case.

- **What does not go through the database asks `inViewAs()` (lib/admin/in-view.ts) and refuses (D5).** `sendEmail`, `sendLater`, `afterResponse`, `notify`, `fileDriver()` (no upload ticket, no delete), the local upload route, the data export, `callAuth` (Better Auth writes through its own handle and would act on the OPERATOR's cookie) and Google (`lib/google/api.ts` `call`, `oauth.ts`). `auth()` throws if first built inside a view. A new outbound call or a write that is not `db()` gets the same check.

- **The band (components/view-as-band.tsx)** is the (app) layout's, from `session.viewing`; it counts down and ends the view at 0. `useViewOnly()` (components/view-only.tsx, no admin imports) tells a screen that saves by itself to skip the write and show "השינוי לא נשמר. זו צפייה בלבד.": the studio, /halls, the settings row, the stage rules and the quote draft do; settings' `SavedFlag` and the canvas `SavePill` say "צפייה בלבד". A new autosave asks it too. An unhandled rejection during a view shows the same toast.

- **`admin_views` has no foreign key to its operator (2026-12-25, PR #112 review).** Like `audit_log`'s actor: an operator's account may be erased, the record of the views they made stays.

- **Proved by `npm run db:verify:admin` (CI's isolation job).** On a throwaway local Postgres, never Neon: the gate (a listed designer and a listed unverified owner are no operators), disable (sessions, AI tokens, sign-in 403 vs a wrong password's 401, the seam), a session that raced the disable (on disk, refused, not revived by a restore), restore, a client, the resend refusals, the reads and storage, and step 7: an invitation, a share and a claimed link under a listed address are refused, and no operator disables another. `npm run db:verify:view-as` (CI too): opening, the seam, the refusals, the sweep, ending.
