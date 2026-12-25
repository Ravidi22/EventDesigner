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

## **The read-only pool exists for view-as and is inert until it ships (lib/db/read-only.ts).**

Decision 1a: view-as is the real app, so the only guarantee that it cannot change anything is one the database gives. A request that is marked read-only gets a second pool whose every session starts with `default_transaction_read_only=on` (sent as `options`, since Neon's pooler drops a bare startup parameter but forwards `options`). Any INSERT, UPDATE or DELETE then fails in Postgres, including in an action nobody remembered to guard.

The mark lives on Next's per-request WorkStore. The file records the two holders that were tried and failed (React `cache()` does not hold inside a server action; `AsyncLocalStorage.enterWith` does not reach the caller of an awaited helper, which is exactly what `currentSession()` is), and the four shapes that were proved under `next dev` and `next build` + `next start`.

**Known limit:** `SET TRANSACTION READ WRITE` inside the read-only pool is accepted by Postgres, so no app code may issue it. Nothing does today.

In the first PR nothing marks a request; the pool and its verify ship first so the view-as PR changes only who marks.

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
