# The waitlist — production is open only to people Ravid lets in (2026-12-04)

Ravid: "I uploaded production but the app is not fully ready — limit the access now, until I decide
it's open." Answers to the questions round: 1a · 2a · 3 yes to all · 4 email, a TODO for now · 5 ok ·
6 nothing more for now · 7a · 8 no decline, they keep waiting · 9 ok · 10 production only, by a
Vercel env.

## §0 What exists

- `/signup` (lib/auth/actions.ts `signUp`) opens a PERSON; `/welcome` (`completeOnboarding`) asks the
  business's name, kind and phone and opens the BUSINESS (organisation, settings, catalog, a venue's
  first venue, adopted invitations). The (app) layout sends a studio account with no organisation to
  `/welcome`.
- Google sign-in never creates an account (`disableImplicitSignUp`).
- Every other way in is an invitation from someone already inside: a team member (`acceptInvite`,
  joins an existing business), a client (event_clients), a venue naming a designer (event_links —
  the designer then opens a business at /welcome) or sharing a venue (a guest grant).
- `scripts/create-studio-account.ts` opens a studio by hand.
- Production sends no email yet.

## The definition

**The gate stands where a BUSINESS is opened — `/welcome` — and nowhere else.** Signing up is
unchanged. While the gate is on, `completeOnboarding` does not open the business: it records an
ACCESS REQUEST (the three answers the form already asks) and the person sees "הבקשה התקבלה" on
/welcome every time they sign in, until an operator approves. Approving opens the business with
those answers — the same code /welcome runs — and the person's next visit lands in the app.

**Who passes without asking** (answer 3): everyone who already has a business (the gate is only at
opening one), team members and clients (they never open one), and a person something was ADDRESSED to
by a business already inside — a pending designer invitation from a venue (event_links) or a venue
shared with their address (a guest grant).

**When it is on** (answer 10 + 7a): `ACCESS_WAITLIST=on` in the environment arms it — set in Vercel's
production only, so develop and local are open. Inside an armed environment, the operator's switch
"פתוח לכולם" (a database row) opens it without a redeploy, and can close it again.

**Operators** (answer 2a) are the addresses in `OPERATOR_EMAILS` (comma-separated). They see
`/admin/access` (inside the shell, a nav row only they get): the switch, the people waiting (name,
email, business, kind, phone, when), an "אישור" button per person and a WhatsApp link to tell them;
below, the last people approved. Anyone else gets a 404.

## Data model (migration 0035)

| table | columns | why |
|---|---|---|
| `access_requests` | `user_id` PK → users (cascade) · `studio_name` · `phone` · `org_kind` · `requested_at` · `approved_at` · `approved_by` (no FK) | one per person; the answers /welcome asked, kept until the business is opened |
| `platform_settings` | `id` PK (always 1) · `waitlist_open` · `changed_at` · `changed_by` (no FK) | the operator's switch — the one row that is nobody's business |

`lib/account/tables.ts`: `access_requests` reaches the person (`user`), exported, cascades;
`platform_settings` is global, skipped by both.

## Pieces

- `lib/access/rules.ts` (pure, `check:waitlist`): parse `OPERATOR_EMAILS`, `isOperator`, the gate
  (`armed && !open`), the WhatsApp link to a phone.
- `lib/access/gate.ts` (plain server module): `waitlistActive()`, `invitedAddress(email)`,
  `requestOf(userId)`, `recordRequest`, `notifyOperators`.
- `lib/auth/open-business.ts` (plain): `openBusiness(person, answers)` — the body of
  `completeOnboarding` moved out, so /welcome and the approval open a business the same way.
- `lib/access/actions.ts` ("use server", operator-only): `fetchAccessAdmin`, `approveAccess(userId)`,
  `setWaitlistOpen(open)`.
- `/welcome`: the waiting card when the person has a pending request and the gate still holds them.
- Bell: a new kind `access.requested`, written to each operator who has an account in that database.
- Landing page and /signup say "בקשת גישה מוקדמת" while the gate is active.
- `npm run env:check`: an "access" group — production without `ACCESS_WAITLIST` warns that anyone can
  open a business; armed without `OPERATOR_EMAILS` is an error (nobody could approve).
- Isolation cases for the three actions (operator-only, they take no business's id but a person's —
  an outsider is refused).

## DECIDEs

1. **(5 "ok")** Ravid hears of a new request through the BELL (`access.requested`, opening
   /admin/access) and the nav row's count — no email to him yet.
2. **(7, second half)** Turning the switch to "פתוח לכולם" APPROVES EVERYONE WAITING at once — each
   business opened as if approved by hand. Closing it again stops new businesses; nobody already in
   is touched.
3. **(4)** The approval email is a `TODO(email)` in `approveAccess`; until then the page's WhatsApp
   link (when the person gave a phone) and the waiting card's "בדיקה שוב" button are how they learn.
4. **(8)** No decline. A request waits until approved; the person can sign out or delete their
   account (החשבון שלי, as any person can).
5. Answering /welcome again while waiting UPDATES the request (a corrected business name) — but the
   waiting card does not offer the form; it says what was sent and offers sign-out.
6. A business opened by approval is audited nowhere new: it is the same business /welcome opens.

## Turning it on in production

1. `npm run db:migrate:prod` (migration 0035 — two new tables, nothing else touched).
2. Vercel → Environment Variables → Production: `ACCESS_WAITLIST=on` and `OPERATOR_EMAILS=<your
   address>` — an address that ALREADY has an account with a business on production (a stranger
   signing up with an operator address that has no account would be held at /welcome by the gate,
   but list only addresses that exist). Redeploy.
3. Signed in with that address, the sidebar has "רשימת המתנה".

Opening for good: the switch "פתוח לכולם" lets everyone in at once; when that is final, remove
`ACCESS_WAITLIST` and redeploy — the landing page and /signup go back to "הרשמה" (they read the
variable at build time, so they stay static).

## Seen working (2026-12-04, headless, a dev server with the gate on, develop)

Sign-up → /welcome says "שליחת בקשת גישה" → the waiting card; /dashboard sends them back to it; the
operator's bell rings, the nav row shows, /admin/access lists the request; אישור opens the business
and the WhatsApp link appears; the person's next visit lands on /dashboard; /admin/access is a 404
for them. A second person waiting, then "פתוח לכולם" → approved, in; back to "רשימת המתנה". Test
businesses deleted after.

## Not built

Decline, the approval email, a request form before sign-up, invite codes, limits by count.

## Build order

1. Migration + tables registry. 2. `open-business.ts` refactor (behaviour unchanged). 3. rules + gate +
`completeOnboarding` + /welcome waiting card. 4. operator actions + page + nav + bell. 5. landing /
signup wording, env:check, isolation cases, checks.
