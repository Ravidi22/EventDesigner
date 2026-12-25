# Admin console: decisions in full

The long form of `.claude/rules/admin-console.md`. Each entry has the same bold title as its rule. Spec: docs/superpowers/specs/2026-12-24-admin-console-design.md (Ravid took every recommendation, 1a 2a 3a 4a 5a and D1 to D5, on 2026-12-24, and said "build it" on 2026-12-25). Boards: the Claude Design canvas "Eve admin console (EVE-41)".

## **Every page and every action asks the operator check on the server (2026-12-25).**

`/admin` is the platform's own desk, not any business's: it reads across every business on purpose. That makes it the most valuable thing in the app to reach by accident, so there is no client-side gate worth anything and no route that trusts a layout. The layout calls `operatorPage()` once for the frame, and every page calls it again: a Next layout does not re-run on a client navigation between its children, and a page must never be the one place a check was forgotten. Every server action starts with `requireOperator()`, which throws (an authorization failure, not a user-correctable one, so it throws rather than returning `{ error }`, as the working rules say).

A non-operator gets `notFound()`, the 404 of a page that does not exist, rather than a "not allowed" page: the console's existence is nobody else's business.

Who is an operator is `operatorOf` in lib/access/gate.ts (next entry). The waitlist's own `requireOperator` moved to lib/admin/operator.ts so both desks share one function.

The isolation test covers every new action with `expect: refused` for another business and `control: OPERATOR_ONLY`: there is no business that may call them, so the positive control is "an operator only", stated rather than proved per case. `db:verify:admin` proves the positive side.

## **An operator is a VERIFIED OWNER, and no invitation can mint one (2026-12-25, PR #112 review).**

The waitlist round's gate was "an address in `OPERATOR_EMAILS`, signed in to a studio of its own that is not closed". It counted on a stranger who signs up with a listed address being held at /welcome by the very gate they would run. The review reproduced a way round it:
- a listed address has no account in this database yet (a second operator who has not signed up, a preview or develop database, an operator who changed their sign-in address);
- the owner of ANY business invites it as a designer. `inviteMember` hands the /join link back to the inviter, and `acceptInvite` marks the address verified, since the link is taken to prove the mailbox;
- the inviter opens the link, sets a password, and is signed in under the listed address, in an open studio: an operator, with every business and every person's email, and the power to disable anyone.

The hole predated #112, but #112 raised what it opens from "approve a waitlist" to "read and disable everyone". Three locks now, each enough on its own for the case above:
1. **The gate asks for a verified owner.** `operatorOf` = studio, `role === "owner"`, `emailVerified`, an open business, a listed address. No invitation makes an owner: `inviteMember` refuses the role, `setMemberRole` refuses it, and only opening a business (lib/auth/open-business.ts, for a person with no business yet) makes one. "Verified" shuts the other door: a stranger who signs up with a listed address gets a business of their own when the waitlist is off, but never the mailbox's verification link. `Session.emailVerified` exists for this.
2. **No invitation or share to a listed address.** `inviteMember`, `regenerateInvite`, `shareEventWithClient` and `regenerateClientInvite` ask `isOperator` (lib/access/gate.ts) and refuse. The first version threw, with a message that said nothing of operators, but the re-review saw that a throw is itself the tell: no other address gets one, so the inviter would learn that this address is special. Each now answers with exactly the `{ error }` an ordinary address gets: an invite or a share as for an address that already has an account (another business's, a studio's), a fresh link as for a person who has already joined. `db:verify:admin` step 7 compares each answer with that ordinary one byte for byte, and checks that no row was written and no link re-minted. A client account could never be an operator (wrong kind), but it would squat on the address: one email is one account, so the real operator could then never sign up. The regenerate lookups read only rows the caller may already touch (their own business, their own event), so even the answer does not reveal an arbitrary user id's address.
3. **No claim of a listed address.** `acceptInvite`'s one conditional UPDATE, and `inviteInfo`, leave out every listed address, so an invitation that predates the address being listed reads as a dead link. acceptInvite is the only place that stamps `emailVerified` without the mailbox; the verification mail, Google and the change of address all go through the mailbox itself.

The same three close the hole in the waitlist approval (/admin/access), which shares the gate. Binding operators by user id (`OPERATOR_USER_IDS`, or a table a script writes) would be sturdier still; it costs a new production variable and a way to learn the id, so it waits. `db:verify:admin` step 7 walks all three; on the code before this fix, 15 of its checks failed.

## **Cross-business reads are a PLAIN module (lib/admin/reads.ts).**

Every other domain's plain readers take an org id and trust it; this one takes no org id at all for its lists, which is exactly why it must never be a "use server" module or be imported by a client component. The browser hands over a filter, and the filter is parsed (`parseBusinessFilter`, `parsePeopleFilter`: a known period or kind or nothing, a search trimmed to 80 characters; `parseId`: a uuid or nothing) before it reaches SQL. The search is an `ILIKE` with the pattern bound as a parameter.

**Why one grouped query per column.** A business row needs people, venues, drawn halls, events and catalog items. A join of all of them multiplies rows; a subquery per row is a query per business. One `GROUP BY organization_id` per count over the page's ids is five small queries whatever the page size.

**Why "drew a hall" is SQL, not a pure rule.** The plan had `drewHall(structure)` as a rule in lib/admin/rules.ts. Reading every structure's JSON into Node to count walls would move every hall drawing in the database for one number, so it is `jsonb_array_length(structure->'walls')` guarded by `jsonb_typeof`, and the rule file holds only what needs no data.

**Why a cap.** At 500 rows a list says so ("מוצגים 500 האחרונים") and asks for a narrower filter. Today there are tens of businesses; the cap is there so a later year does not make the page slow without anyone noticing.

## **Disabling stops ONE person, and nothing is deleted (2026-12-25).**

Decision 4a: a person, reversible, no erase clock. Closing and erasing a business is its owner's act (account lifecycle, EVE-22) and keeps its own rules, including what billing must keep for seven years. What the operator needs is a stop, for a spam sign-up or an account that is being misused, that can be undone the next day. So disabling stamps `users.disabled_at`, and nothing about the business changes.

**In one transaction, under a row lock.** The stamp, the deletion of every session, the dropping of every AI connection and the audit rows land together or not at all. Two operators pressing at once: the second waits for the lock and is told "already disabled".

**Why the sessions are deleted rather than only refused.** The seam refuses a disabled person anyway (next entry), but a deleted session is gone for good. Restoring does not bring old devices back; the person signs in again.

**A business is disabled by disabling each of its people.** One dialog lists them; each is disabled in turn and the screen says how many went through. A business stays a business, so its clients' links and its venues behave exactly as for any business whose people are not signing in.

**Clients can be disabled too.** A client has no business of their own, so the audit row goes to every business that shared an event with them (`event_clients`), the businesses that would want to know.

**The operator's own account and business are not offered.** Disabling yourself would end your own desk; the server refuses it ("אי אפשר להשבית את החשבון שלך") and the screens do not offer it.

**No operator disables another (PR #112 review).** Operators are managed in `OPERATOR_EMAILS`, so a listed address is refused as a target ("חשבונות של צוות Eve מנוהלים ברשימת המפעילים, לא כאן."), whether from the people menu or "disable everyone", and the screens leave it out (`PersonRow.isOperator`). Two operators could otherwise lock each other out, with only a script to undo it. One disabled before this rule can still be restored.

**Restoring deletes sessions and AI tokens too (PR #112 review).** `session.create.before` reads `disabled_at` without a lock, so a sign-in that read it just before the disable committed inserts its session after the disable's delete. While the person is disabled, the seam hides that session; a restore that only cleared the stamp would bring it back to life. So a restore deletes them again, and the person signs in afresh.

**The reason is the operator's note.** It is shown in /admin under the chip and never sent or shown to the person or the business. That includes the business's own export: `users.disabled_reason` is on the export's omit list (lib/account/tables.ts), and `check:account-tables` asserts it (it was in the ZIP until the PR #112 review).

## **A disabled person is refused in three places, and all three stay.**

1. **Sign-in.** Better Auth's `session.create.before` hook throws `APIError("FORBIDDEN", { code: "ACCOUNT_DISABLED" })`. The hook runs when a session is about to be made, that is AFTER the password matched (or Google answered), so a wrong password still answers the ordinary 401 and "החשבון הושבת" never tells a guesser that an address exists. `db:verify:admin` asserts both answers.
2. **The seam.** `currentSession()` returns null for a row with `disabledAt`, on the cookie path, the script path and the AI-connection path alike. A cookie that somehow outlived the delete is a signed-out visitor, and /api/mcp answers 403 for a token that somehow outlived the drop.
3. **The message.** One line, "החשבון הושבת. לפרטים פנו לתמיכה." (`lib/auth/disabled.ts`), wherever the refusal surfaces:
   - /login: the password form (the action's answer, and the no-script form's `?error=ACCOUNT_DISABLED`) and Google's callback (Better Auth redirects with `?error=<code>`);
   - /signup, for Google's return there;
   - the two-step code step (`twoFactorError`), for a person disabled between the password and the code;
   - a mailed link: the confirmation link signs the person in, and its refusal was Better Auth's bare JSON 403. `app/api/auth/[...all]` turns a GET's 403 `ACCOUNT_DISABLED` into a redirect to `/login?error=ACCOUNT_DISABLED` (`disabledLanding`, `check:auth-routes`). And no verification mail is sent to a disabled person at all.

   The board showed a support address; until Eve has one to publish, the line says "פנו לתמיכה" without it.

Better Auth types `disabledAt` as an `additionalFields` entry (`input: false`), so no sign-up or profile update can set it.

## **`users.last_seen_at` is STORED (2026-12-25).**

Decision 12 of the spec. The obvious derivation, the newest `auth_sessions.updated_at`, forgets everyone who signs out, because sign-out deletes the session: "last seen: never" for the most careful users. So the column is written by `session.create.after` and `session.update.after`. Better Auth refreshes a session about once a day (`updateAge`), so it is one small UPDATE per device per day, and none on an ordinary request. The write is wrapped so a failure never blocks a sign-in.

A business's "last seen" is the newest of its people's.

## **What Eve's team does is in the BUSINESS'S own audit log as "צוות Eve".**

Decision 2a, following the two-step reset (lib/auth/reset-two-factor.ts): what the platform does to a business is written in that business's own log, where its owner reads it, rather than in a platform log the owner never sees. `actorUserId` is null (no person of the business did it), and the renderer reads null + an `admin.` action as "צוות Eve". The new filter group "צוות Eve" in the log's settings screen gathers them.

The four actions of the round are `admin.person_disabled`, `admin.person_restored`, `admin.verification_resent` and, with view-as, `admin.viewed`. People appear only as `{{p:id}}` tokens, as everywhere in the log, so erasing a person still wipes their name.

## **Resending the verification mail goes through `callAuth(..., { anonymous: true })`.**

Better Auth's `/send-verification-email` with a session answers EMAIL_MISMATCH unless the address is the caller's own: it is built for "send me mine again". Called without the operator's cookie it is the anonymous "send this address a link" path, which is the one the sign-up screen uses, and which keeps Better Auth's own limit (`customRules`, 3 a minute). The action refuses before calling when the person is already verified, when their row is an invitation that was never answered (the invitation's own link is the way in), and when mail is off (`emailEnabled()`), where the answer would be a success with nothing delivered.

## **Storage is counted when the drawer opens, never in a list (D3).**

R2 has no "size of a prefix" call: the answer is a listing, a page of up to 1000 keys per request, each request billed. Doing that for every business on every list load would be slow and would cost money for a number nobody asked for. So the drawer asks once when it opens, says when it counted ("חושב לפני רגע"), and "חישוב מחדש" asks again. The listing parser learned to keep `<Size>` beside each key; the local driver stats each file it holds.

## **The read-only pool runs every statement in its own `BEGIN READ ONLY`, and sets nothing on a session (2026-12-25, PR #118 review).**

Decision 1a: view-as is the real app, so the only guarantee that it cannot change anything is one the database gives. A request that is marked read-only gets a second pool, and on it any INSERT, UPDATE or DELETE fails in Postgres, including in an action nobody remembered to guard.

**How, now (lib/db/read-only-pool.ts).** The client drizzle gets for that pool runs every statement in a `BEGIN READ ONLY … COMMIT` of its own, and a drizzle transaction is one `BEGIN READ ONLY`, whatever access mode it asked for. Each transaction runs `select 1` first: after a snapshot, Postgres refuses `SET TRANSACTION READ WRITE` ("transaction read-write mode must be set before any query"); with no query before it, the same statement is accepted, which `db:verify:read-only` shows on a raw connection, so the snapshot stays. Every query goes by the extended protocol, which takes one statement only. The client has only what drizzle calls (`unsafe`, `begin`, `savepoint`, `options`), so a caller of `db().$client` fails instead of slipping past.

**The screen, and what it guarantees (PR #118 re-review).** A read-only transaction still allows two things that matter here: ending itself (after a COMMIT the rest of a drizzle transaction runs outside any transaction, writable), and changing the session in ways that outlive it. So a text screen (`refusedStatement`) refuses statements before they are sent. The first version read only the first word, after leading blanks and comments, and the re-review got past it: `;commit` has no first word, yet Postgres drops the empty statement and commits (a row was written inside a marked view), and `;set application_name`, `set_config/**/(`, `U&"set\005fconfig"(`, LISTEN, a session `pg_advisory_lock` (still held after COMMIT), `DECLARE … WITH HOLD` and DEALLOCATE all persisted on the session. A `DISCARD ALL` afterwards would not help: through a transaction-mode pooler it can land on another server connection. The screen now:
- refuses any statement that holds a comment, a `U&` escape, a dollar-quoted or E'' string, a backslash in a literal, or an unterminated literal or name. Drizzle emits none of these, and with them gone nothing can hide a word from the screen, or make its reading of the statement differ from Postgres's;
- drops string literals, removes double quotes (`"set_config"(` reads `set_config(`), skips leading blanks and semicolons, and refuses a first word that ends or opens a transaction (COMMIT, END, ROLLBACK, ABORT, BEGIN, START, SAVEPOINT, RELEASE, DO, CALL);
- refuses, anywhere, the words that change the session or act at commit: SET, RESET, DISCARD, set_config, PREPARE, DECLARE, DEALLOCATE, LISTEN, UNLISTEN, NOTIFY, pg_notify, LOAD, and the session advisory locks (`pg_advisory_lock`, `pg_try_advisory_lock` and their `_shared` forms, and the unlocks). The `_xact_` locks end with their transaction and pass;
- refuses, anywhere, the built-ins that RUN a query given as text (the re-check at caa97cc2): `query_to_xml`, `query_to_xmlschema`, `query_to_xml_and_xmlschema`, `cursor_to_xml(schema)`, `ts_stat` and `ts_rewrite`, and the extension runners `dblink*`, `crosstab*` and `connectby`, should one ever be installed. The screen drops string contents, so `query_to_xml('select set_config(…)')` left `application_name` on the session, and `query_to_xml('select pg_advisory_lock(…)')` a lock held after COMMIT; the inner query still ran read-only, so no write. `db:verify:read-only` tries each live and checks the session from a second connection; against the screen before this, all five live cases fail.

It is blunt on purpose, and refuses more than it must: an UPDATE is refused by its SET before Postgres would refuse it, and a word inside a quoted name counts. The other side of that is a read refused under a view, which would break a page while an operator looks; `check:read-only-escapes` builds every table's drizzle SELECT and every relational query with all its relations (drizzle.mock, no database) and fails if the screen refuses one, and `db:verify:view-as` hears the screen during the whole sweep and fails if it refused a read (it refuses 73 writes there, no read). What does NOT hold: a database function can still change the session when called, whether one of ours that calls set_config or takes a session lock (none in this schema does) or a built-in that runs query text and is not on the list. The screen reads the statement, not what a function does. A Postgres role with SELECT-only grants would NOT close that: EXECUTE on set_config and the advisory lock functions belongs to PUBLIC, and on PG 18 such a role sets `application_name`, holds a session lock and runs `query_to_xml` (it is refused only the write). What would close it: a direct, unpooled connection for the read pool, so a session's state never reaches another client (option (a) above, which needs `DIRECT_URL` at runtime), or revoking EXECUTE on those functions from PUBLIC.

**What a read must not use, because it fails only under a view.** The screen refuses some shapes that are harmless in a read: a backslash inside any literal (so no regex literal such as `'\d'`: pass the pattern as a parameter), a comment, a dollar-quoted, E'' or U& string, a `$` inside an unquoted name, and an unquoted name ending in `u` written right before `&` (`menu&&`). Outside a view the same read works, so nothing else would show the break: a new read with any of these needs a case in the sweep (`lib/db/isolation/cases/`), or a rewrite. Drizzle's own SQL never has them; `check:read-only-escapes` covers every table's select and relational query, and the sweep's listener every action that has a case.

**Why not the session setting, which the first version used.** It set `default_transaction_read_only=on` on every session of the pool (a `-c` startup option; Neon forwards `options` and drops a bare startup parameter). The review found two problems:
- **SQL could undo it.** `SET TRANSACTION READ WRITE`, `sql.begin("read write")` (which drizzle's `accessMode: "read write"` emits), `SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE` and `set_config('default_transaction_read_only','off',false)` all went through on PG 18, and the two session-level forms persisted on the pooled connection for every later view request.
- **The pooler, the other way.** Production reaches Postgres through Neon's pooler (PgBouncer, transaction mode), where one server connection serves whichever client has a transaction next. Nothing proved that a server connection opened with the read-only option would never be handed to an ordinary request, whose writes would then fail for other businesses.

Two fixes were offered: connect the read pool to the DIRECT host with one or two connections, or run each statement in its own read-only transaction. The direct host is `DIRECT_URL`, which the app does not have at runtime (`.env.example`: migrations take it, the app takes the pooled `DATABASE_URL`), so it would have meant a new production variable. The per-statement transaction needs nothing: the pool sets nothing on a session, and a transaction is exactly the unit the pooler hands out. What keeps a statement from changing the session anyway is the screen above, which is a narrow rule fitted to drizzle's SQL, not a proof about all SQL.

**The cost.** A view's statement is four round trips (BEGIN, the snapshot, the statement, COMMIT) instead of one, and holds its connection for all four. Only an operator's view pays it. The re-review measured the read pool at about 2.6 times the writable pool's time for sequential reads and 5 times for a page's parallel ones, with `max: 5`; the read pool now takes the same `max` as the writable one (10), so a page's parallel reads do not queue behind half as many connections.

**The belt: `check:read-only-escapes`.** It fails on `read write`, `accessMode`, `SESSION CHARACTERISTICS`, `transaction_read_only`, `set_config(` and the session advisory locks anywhere in lib/, app/ and components/, comments included, outside the read-only modules and their verify. It plants each form first, to show it can fail. Its second half is the drizzle-SELECT sweep above, with a planted column named "set" to show that half can fail too. A Postgres role with SELECT-only grants for the read pool would make a write impossible even outside a read-only transaction, but it would not stop the session changes above (see "What does NOT hold").

**Proved by `npm run db:verify:read-only`:** each escape above tried and refused (both reviews' lists; for `;commit` in a transaction it also shows what the old screen let happen, the rest running with `transaction_read_only = off`), no session carrying an `application_name` the escapes tried to set and no advisory lock held afterwards (asked from a connection of its own), words inside a string literal let through, the session's `default_transaction_read_only` still `off` after all of them, the snapshot rule checked on a raw connection both ways, the next unmarked request writable, and three views held open beside six ordinary requests (each view refused, each ordinary write through).

## **ONE marking path: `markReadOnly()` on Next's WorkStore (lib/db/read-only.ts).**

The mark lives on Next's per-request WorkStore. The file records the two holders that were tried and failed (React `cache()` does not hold inside a server action; `AsyncLocalStorage.enterWith` does not reach the caller of an awaited helper, which is exactly what `currentSession()` is), and the four shapes that were proved under `next dev` and `next build` + `next start`.

**Why one path (PR #118 review, finding 2).** The first version had two: requests called `markReadOnly()`, scripts set a flag of their own (`actReadOnlyForScript`). The review turned `markReadOnly()` into a no-op and `db:verify:view-as` still passed, so CI could not see the path production relies on. Now `currentSession()` always calls `markReadOnly()`, which throws where there is no request; a script runs its view inside `asOneRequestForScript()`, which gives it a store of its own (Next's `workAsyncStorage.run`). A plain tsx script has no `globalThis.AsyncLocalStorage`, so Next's stores would be fakes there: lib/db/script-async-storage.ts, imported first (lib/db/isolation/env.ts does it), supplies the one a server has. With the same no-op, the verify now fails in steps 2 and 3.

**The request-level probe.** The in-process run proves the mark's logic; only a real server proves Next's own store still carries it. `npm run db:probe:view-as`, against a running `next dev` or `next start`, signs an operator in, opens a view and checks that a view request is refused where the same request without the view goes through. Run it on every Next upgrade.

The first PR (#112) shipped the pool with nothing marking a request; the view-as PR added the one place that marks.

## **View as is the real app as the business's OWNER sees it, read-only by the database (2026-12-25, DECIDE 1a).**

**Why the real app.** When a designer writes "the quote is wrong on my screen", the only useful thing is to see their screen. A separate "admin view" of their data would be a second rendering of it, with its own bugs, and it would never show the one they reported. So the view is every page of the app, as the business's owner sees it. The owner, because the owner sees everything a member can (billing, the audit log, settings); viewing as a particular member is not in this round (DECIDE 11).

**Why the database enforces it.** The app has over two hundred server actions, and more every week. A guard in each would be a guard someone forgets. Instead, `currentSession()` marks the request the moment it answers "you are the owner", and from then on every `db()` hands out a connection Postgres itself will not let write. An action nobody thought about fails closed.

**One branch, in the seam.** `currentSession()` reads the real person first (Better Auth's own refresh write happens there, on Better Auth's handle, before anything is read-only). Only if that person is an operator does it look at the `eve.viewAs` cookie, and only a row that is theirs, unended and unexpired counts. A non-operator holding a copied cookie is themselves; so is an operator whose view expired. The AI path never views: a token is a person's, not a support session.

**Why the row and the audit line are one transaction.** The business must always be able to see that Eve looked (DECIDE 2a). If the row existed without the line, there would be a view the owner cannot know about.

**Ending a view must write**, so `endView` cannot ask `currentSession()` (that would mark the request). It reads the cookie and `sessionIgnoringView()` itself, and ends only a view whose `operator_user_id` is the person really signed in. For anyone else it clears a cookie that meant nothing, which is why it needs no operator gate. Signing out in the middle of a view ends it the same way.

**While viewing, /admin is a 404**, because the session is the owner's and the owner is not an operator. `operatorOf` also answers false for any session with `viewing`, so a view of a business whose owner happens to be another operator does not open that operator's desk. The band's "יציאה מצפייה" is the way back.

**The owner shown is the oldest active owner who is not disabled (PR #118 review).** Before, a disabled oldest owner was shown in place of an active one, and the "no active owner" refusal never fired.

**One live view per operator, atomically (PR #118 review).** Ending the earlier views and inserting the new row ran with no lock, so two `startView` calls at the same moment left two live rows, and the orphan read "צופה עכשיו" for 30 minutes. `openView` now locks the operator's own `users` row `FOR UPDATE` first, then ends every unended view of theirs (a live one now, an expired one at its own `ends_at`, so its length stays true) and inserts. A partial unique index in 0042 was the other way; the lock needs no schema change.

**Not "every write is refused".** Better Auth reads the operator's cookie through its own handle and may refresh the operator's `auth_sessions` row, and `last_seen_at` is stamped as on any visit. Those are the operator's own rows. What the database refuses is every write the view's request makes through `db()`, which is every write to the business.

**30 minutes, one at a time (D4).** Long enough to follow a bug report through the app, short enough that a forgotten tab does not stay a view for the afternoon. The band counts down and ends the view at 0; the cookie expires with the row in any case.

## **A `db()` handle taken before `currentSession()` is the WRITABLE pool.**

The mark is read when `db()` is CALLED. A handle taken earlier in the same request is the ordinary pool and stays writable. Most actions call `currentOrg()` / `currentActor()` first, so this is rarely a question; but it is exactly what a guard-free design has to prove, so `db:verify:view-as` proves it. It seeds the isolation fixture and calls every case of the isolation test (lib/db/isolation/cases/) under a view of the business the case was written for. Studio cases view A, supplier cases view S, and venue cases view V; a client's cases are skipped, since a client has no business to view. It fingerprints the whole database before and after each call (row count and newest `xmin` of every table). The isolation run's positive control proves each of those calls writes when the owner makes it; the sweep requires that the same call under a view writes nothing. Two of them are run again outside a view in the same script, to show the fingerprint does see a write. On 2026-12-25: 209 actions, none changed anything.

A failure names an action. The fix is to make the action ask who is signed in before it takes `db()`, never an allow-list entry.

## **What does not go through the database asks `inViewAs()` (lib/admin/in-view.ts) and refuses (D5).**

Postgres stops writes. It does not stop a mail, a file, or a call to Google. So each of those asks `inViewAs()`:

- **Mail:** `sendEmail`, and `sendLater` decided at the time it is queued. The task runs after the response, and the refusal must not depend on what the request still knows by then.
- **Deferred work:** `afterResponse`, for the same reason. It carries the Google pushes.
- **Notifications:** `notify`. Its insert would fail anyway, but the mail after it would not.
- **Files:** `fileDriver()` returns a store that reads but refuses `upload` and `remove`. Every upload ticket and every delete goes through it. The local upload route checks too.
- **The export route:** nothing is downloaded on the business's behalf.
- **Better Auth:** `callAuth`. Better Auth writes through the handle it was built with, not the view's, and it acts on the cookie it is sent, which is the OPERATOR's. A password change during a view would have changed the operator's password while the action believed it was the owner's.
- **Google:** the API seam, the token exchange, the account lookup, and `revokeRefreshTokens`. The owner's calendars are not read on their behalf; `fetchGoogleBusy` answers an empty list. The revoke was the review's must-fix: `disconnect()` revokes the token at Google BEFORE it deletes the row, so under a view the owner's real token died at Google while the database then refused the delete and the row stayed. The refusal is the revoke's first line, which covers its three callers.
- **The local file folder:** `writeLocalFile` and `removeLocalFile` (lib/files/driver-local.ts), and `putFile` and `copyFileInto` before either store is asked. With the R2 driver the upload ticket was already refused; the local driver wrote straight to `.uploads/`.
- **Reads that write:** `fetchProducts` adopts a studio's legacy table designs on its first read. Under a view it shows them adopted, in memory, and writes nothing; the owner's own next read adopts them.

**Every outbound call reachable from an action, and what stops it under a view** (grep of `fetch(` in lib/ and app/, 2026-12-25): Resend (`sendEmail`, `sendLater`), Google API (`api.ts` `call`), Google token and account (`oauth.ts`), Google revoke (`sync.ts`), R2 delete (`fileDriver().remove`), R2 PUT (`putFile`, `copyFileInto`, the upload ticket), R2 GET of the source in `copyFileInto` (refused first). R2's listing (`list`, `usage`) is a read with the app's own credentials and stays allowed (the close preview counts photos). Cloudflare Turnstile is asked before anyone is signed in, so never inside a view. `app/(app)/outputs/quote-pdf.ts` runs in the browser. `lib/files/remote-image.ts` uses `node:https`, not fetch (an AI app's attach_photo download, with its own SSRF guards): it is reachable only from `/api/mcp`, and `viewedAs` (lib/auth/session.ts) answers no view for an AI connection (`actingAiConnection()`), so it never runs under one.

**The sweep hears the network (PR #118 review, finding 3).** `db:verify:view-as` replaces `globalThis.fetch` with a recorder for the whole run, sets fake Google, R2 and Resend values, and gives every viewed owner a sealed Google connection, so the branches that would call out do run. Any call made under a view fails the run, except a GET or HEAD of the business's own files at R2. With the revoke's refusal taken out, the sweep fails naming `lib/google/actions.ts#disconnectGoogle: POST https://oauth2.googleapis.com/revoke`. A positive control shows the recorder hears the same disconnect when the owner makes it outside a view. Since the re-review the recorder also replaces `https.request`/`get` and `http.request`/`get` (answering with an error; a control shows it hears remote-image.ts), and a call counts as the view's by the STEP of the run it was made in (step 3, or one action of the sweep), not by whether the request was already marked: a call an action makes before it asks who is signed in would not be marked yet. A control makes exactly such a call; keyed on the mark, as the first version was, the control fails.

`auth()` throws if it would be built for the first time inside a view: it keeps its handle for the life of the process, and a read-only one would break every sign-in after it. In the app this cannot happen, since `currentSession()` builds it to read the cookie before the view marks the request; the throw makes sure it would fail loudly if it ever did.

## **The band (components/view-as-band.tsx)**

/meeting and /present sit outside the (app) layout, so they have no band (a client may be watching), but they are wrapped in `ViewOnlyProvider` too, so a refused step or like shows the view's toast instead of a raw error (PR #118 review).

The band is the (app) layout's, drawn from `session.viewing`: "צפייה בלבד · <business>", what is blocked, the minutes left and "יציאה מצפייה". It only says it: the database is what enforces it.

`useViewOnly()` lives in components/view-only.tsx, apart from the band, so the shared pieces that ask it pull nothing of the admin console into every bundle. A screen that saves by itself asks it, skips the write and shows the toast. Each of these would otherwise say something false, or nothing at all:
- the studio's autosave would retry every 500 ms and show a save error;
- /halls would show "לא נשמר · נסו שוב" and warn on leaving;
- the settings row and the stage rules flash "נשמר" whatever the answer;
- the quote draft's queue keeps a failed write silently.

The two "saved" indicators, settings' `SavedFlag` and the canvas `SavePill`, read "צפייה בלבד" during a view (the pill's venue-viewer state). This was found in the browser: before it, a settings edit under a view flashed "נשמר" while the toast said it was not saved. A new autosave asks `useViewOnly()` too.

An action a screen did not hold back fails in Postgres; its error reaches the browser redacted, and if nothing catches it, the provider shows the same toast on the unhandled rejection. Buttons are not disabled screen by screen: the band says every change is blocked, and the database makes it true.

## **`admin_views` has no foreign key to its operator (2026-12-25, PR #112 review).**

0042 first made `admin_views.operator_user_id` a foreign key to `users` with `ON DELETE CASCADE`, so erasing an operator's account would have erased the record of the support views they made. `audit_log.actor_user_id` has no foreign key on purpose ("a person may be erased, their actions stay"), and `admin_views` is the same kind of record. 0042 was regenerated without it before it reached any database but throwaway ones. `organization_id` has no foreign key either, like every `orgId()` table, and `ERASE_ORDER` erases the rows with the business.

## **Proved by `npm run db:verify:admin` (CI's isolation job).**

It builds its own businesses on a throwaway local Postgres (an operator, a business with an owner, a member, two halls of which one is drawn, an event, a catalog item and a client, and a business whose owner never verified), sets `OPERATOR_EMAILS` for the run, and walks:
- the gate for a non-operator;
- disabling the member: sessions, AI tokens and consents, sign-in 403 against a wrong password's 401, the seam, the audit row and its "צוות Eve" label;
- restoring;
- a session that raced the disable: signed in, then `disabled_at` stamped straight on the row, so the session is on disk. Better Auth still reads it off the cookie, the user it reads carries `disabledAt`, and the seam's `sessionOf` refuses it. A restore deletes it rather than reviving it;
- disabling a client (one audit row per business that shared with them);
- the resend refusals, a disabled person's included;
- the lists, filters and counts, and storage on the local driver;
- step 7: a listed designer and a listed unverified owner are no operators; an invitation, a fresh link, a share and a fresh client link to a listed address all throw, and no row is written; a claimed link under a listed address stays pending and unverified; no operator disables another.

It deletes what it made in `finally`. Never point it at Neon.
