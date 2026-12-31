# Legal pages — status and the go-live checklist

**Status: DRAFT, hidden** (decided 2026-11-27, spec `docs/superpowers/specs/2026-11-27-legal-pages-design.md`).
Jira: EVE-8 (privacy), EVE-9 (terms + sign-up acceptance), EVE-10 (accessibility), under epic EVE-1.

The three texts are drafts written by an engineer from what the code does. They are **not legal advice**
and must not be published before a lawyer has read them.

## What "hidden" means today

- `/privacy`, `/terms` and `/accessibility` exist, carry a "טיוטה — ממתינה לבדיקה משפטית" notice, are
  marked `noindex`, and **no page links to them** (not the footer, not sign-up).
- Missing business facts are drawn as visible placeholders; questions for the lawyer are drawn as notes.
- Sign-up does **not** show the "I agree" line and does not require it. The storage for it is built
  (the `legal_acceptances` table, migration 0029) and stays empty. Deploying this code does NOT need
  the migration first — nothing reads or writes the table while the texts are drafts.

## Where things live

| What | File |
|---|---|
| The switch (`draft` / `published`) and the text version | `lib/legal/status.ts` |
| Every fact only the owner can supply | `lib/legal/facts.ts` |
| The vendors that hold personal data | `lib/legal/subprocessors.ts` |
| The texts | `lib/legal/docs/privacy.ts`, `terms.ts`, `accessibility.ts` |
| The acceptance rule at sign-up | `lib/legal/acceptance.ts` (called by `signUp` in `lib/auth/actions.ts`) |
| The self-check (refuses `published` while anything is owed) | `npm run check:legal` |
| All three texts in one Markdown file, for the lawyer | `npm run legal:export -- docs/legal/drafts-for-review.md` (not committed) |

## Who holds personal data (EVE-97)

The policy's list and the `subprocessors` / `dataRegion` facts are drawn from `lib/legal/subprocessors.ts`.
Looked up on 2026-12-31. The agreements were read through a search tool's summaries of the vendors' own pages,
not on the pages themselves: open each link before relying on it.

| Vendor | Where, and how we know | Data agreement |
|---|---|---|
| Vercel (the app, request logs) | Frankfurt: `vercel.json` sets `fra1`. Its agreement allows processing in the US too | [DPA](https://vercel.com/legal/dpa): names the Pro and Enterprise plans only, so Eve's plan has to be one of them (EVE-89) |
| Neon, part of Databricks (the database) | Frankfurt, `aws-eu-central-1` (EVE-91). A project's region cannot change | [Part of the terms](https://neon.com/faqs/neon-dpa-gdpr-compliance), accepted by using the service. The pages do not say whether the free plan differs |
| Cloudflare (R2 files, Turnstile, inbound mail) | Files: the EU jurisdiction (production's upload address is `….eu.r2.cloudflarestorage.com`). Turnstile and mail forwarding: its global network | [DPA](https://www.cloudflare.com/cloudflare-customer-dpa/), part of the self-serve agreement |
| Resend (outbound mail) | United States, [whatever sending region is chosen](https://www.resend.com/docs/dashboard/domains/regions). Mail and logs are kept 30 days | [DPA](https://resend.com/legal/dpa), in force for every account on any plan |
| GitHub (runs the nightly backup) | A temporary server that carries the dump and new photos; the files are stored at Cloudflare. GitHub publishes no region for these servers | **Open:** whether its data agreement covers a personal account was not settled |

Google and a connected AI app are listed apart: data goes there only when a person connects them.

Still open:

- **Vercel's plan.** Move to Pro (EVE-89), or get Vercel's written answer that the agreement covers the free plan.
- **GitHub.** The nightly backup runs since 2026-12-31, so GitHub is on the list. Its data agreement is written for
  its Customer Agreement; check whether that covers the personal account the repository is in.
- **The mailbox behind `support@`.** Cloudflare only forwards; whoever hosts the inbox it forwards to holds
  those messages. Ravid says which provider that is.
- **A move of the app to Cloudflare (EVE-101) or an error monitor (EVE-12)** changes the list.

## What is needed before going live (owner: Ravid)

1. **Business facts** — fill every value in `lib/legal/facts.ts`: legal name, company number, registered
   address, contact email, privacy email, effective date, retention after closing an account, years tax
   documents are kept, notice days before charging / before changing the terms, the court's city, the
   accessibility coordinator (name, phone, email), the reply time for accessibility requests, the audit
   date and what it covered.
2. **The vendors' agreements** — the list is written (`lib/legal/subprocessors.ts`; the table below). Ravid
   accepts each agreement, and closes the open points under the table.
3. **A lawyer** (Israeli privacy law) reads all three texts and answers the notes in them
   (`npm run legal:export` puts them at the top of the file). Among them: the
   controller/processor wording after Amendment 13, whether a privacy officer is required, whether the
   terms' processing clause is enough or a separate data-processing agreement is needed, the liability
   cap, and accessibility exemptions.
4. **The accountant** — how many years billing documents are kept, and whether the software must be
   registered with the Tax Authority for its documents to count as originals.
5. **What the texts promise must exist first:**
   - data export and closing an account (the account-lifecycle round: EVE-22, EVE-49–52);
   - the accessibility audit of the main flows (EVE-10) — the "what we did" list is to be confirmed by it;
   - the AA contrast fix (this round, after Ravid approves the colours).
6. **Decisions at go-live:**
   - Do people who signed up before go-live accept the terms once, on their next sign-in? (Not built.)
   - Do invited people (clients, crew, venue partners who join through `/join`) accept them too? (Not built.)
   - Marketing mail needs its own opt-in if it is ever sent. (Nothing sends marketing today.)

## How to go live (one PR)

1. Fill `lib/legal/facts.ts`; apply the lawyer's changes to the texts and delete every `note`.
2. In `lib/legal/status.ts` set `LEGAL_STATUS` to `"published"` and `LEGAL_VERSION` to the day's date.
3. `npm run check:legal` — it fails while any fact or note is left.
4. Apply migration 0029 to production (`npm run db:migrate:prod`) BEFORE that PR deploys — from then
   on every sign-up writes a row to `legal_acceptances`.

What the switch then does by itself: removes the notice and `noindex`, adds the three links to the
landing page's footer and the acceptance line to sign-up, and makes `signUp` require it and store the
version and time. Every later change to the terms or the privacy policy bumps `LEGAL_VERSION`.

Google's OAuth verification also needs the privacy policy's public URL (readiness P0-11).
