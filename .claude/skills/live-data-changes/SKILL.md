---
name: live-data-changes
description: Use when a change must touch real data rather than only code — a request about the אמרה venue or another live venue/catalog, a one-off data script, a backfill, seeding suppliers, opening or deleting a test account, migrating production, or any command that reads or writes the develop or production Neon databases.
---

# Changing live data safely

Two Neon databases, one project (eu-central-1). Assuming the wrong one is how data gets lost.

| Database | Where its URL lives | What it holds | Who may write |
| --- | --- | --- | --- |
| **develop** | `.env.local` `DATABASE_URL` / `DIRECT_URL` | Ravid's real studio (org `00000000-0000-0000-0000-000000000001` "אירית עיצובים"), אמרה (venue `4dca44cb-6a9c-4327-83a8-de58bd0bf04a`, named "Amare"), the seeded suppliers | You, after a dry run and a backup |
| **production** | `.env.local` `PROD_DATABASE_URL` (pooled) / `PROD_DIRECT_URL` (direct) | Real customers | **Ravid only.** The auto-mode guard refuses your prod reads and migrations |

Never print a database URL — show hosts only. Develop is NOT a scratch database: it is the studio Ravid curates by hand.

## Every data change, in order

1. **Back up** to `backups/` in the MAIN checkout (gitignored — the dump holds auth sessions; a worktree's `backups/` dies silently with `git worktree remove`). The scratchpad dies with the session.
   `npx tsx scripts/backup-db.ts backups/<date>-<what>.json` — rows as JSON, for comparing after a data change.
   For production, Ravid runs it with `DATABASE_URL=<prod>`. Before a production MIGRATION the backup is the `pg_dump` in docs/release.md §1, which restore.md can restore (the JSON cannot).
2. **Write the script under `scripts/`.** A `.ts` file in the scratchpad cannot resolve `dotenv` or `@/lib/*`. Give it a dry run by default, `--apply` to write, and make it print exactly what it will change (ids, sizes, counts).
3. **Dry run, read the output, then `--apply`.**
4. **Compare** the touched rows with the backup, value by value. A jsonb text length differs from a JSON dump by formatting alone.
5. **Move the one-off script out of the repo** (copy it to the scratchpad) unless it is a reusable tool.
6. **Report** what was written, what was guessed (e.g. sizes read off a photo), and where the backup is.

A request that names אמרה ("on אמרה — add …") means BOTH the feature AND the change to the live venue on develop. A feature that exists in code but not on אמרה is half the ask.

## Test accounts — never touch real organisations

- Studio: `npx tsx scripts/create-studio-account.ts --email … --name … --studio … [--dry-run]`. It prints the password once; keep it in the scratchpad.
- Delete when done: `npx tsx scripts/delete-organization.ts … --dry-run`, then `--yes`. It should end by printing 0 rows still carrying the id.
- `create-studio-account`, `copy-venue` and `delete-organization` take `--db/--from/--to <ENV_VAR>` to aim at another database. `copy-venue` keeps ids, so it refuses a copy within one database.
- The dev supplier "בוקי פרחים" (`buki@bukiflowers.dev` / `buki-flowers-2026`) is safe to log in as: it has no events. Never press save in a test flow.
- **Billing:** never run a billing verify or issue a document in a real studio — a numbered series must never get a gap. `npm run db:verify:billing` makes its own organisation.

## Migrations

- Develop: `npm run db:migrate` (Neon *direct* host; through the pooler it hangs silently).
- Production: **Ravid runs `npm run db:migrate:prod`** (`scripts/db-migrate.ts`, which lists what is pending and asks for "prod"; `-- --status` lists only). Your job is to say which migrations are pending and that they must land BEFORE the code that reads them. If a migration lives only on an unmerged branch, it must be run from that branch's checkout.
- **The production build checks it too (EVE-164).** On a Vercel production build, `scripts/deploy-guard.ts` compares the journal with production's `drizzle.__drizzle_migrations` (read-only role, `DEPLOY_GUARD_DATABASE_URL`, Vercel Production only) and fails the build, naming every missing tag. The site keeps the previous deployment. Then: `db:migrate:prod` from that commit's checkout, and Redeploy the refused deployment in Vercel (nothing re-triggers it). A tag marked **SKIPPED** is older than production's newest migration: `drizzle-kit migrate` never applies it and `db:migrate:prod` says so and exits 1. Before the merge, regenerate it. Once it is on master, it is a production DATA STEP: its SQL plus its `__drizzle_migrations` row in one transaction, never a regeneration. **ALREADY APPLIED** (an unknown row carries its hash: renumbered after it ran) is a data step too: UPDATE that row to the new `when` (one statement, `UPDATE 1`), never re-run it, never INSERT a second row. If the log also says `Apply <tag> FIRST`, apply that older slip BEFORE the UPDATE (from a checkout without the renumbered entry, or by hand), or the UPDATE leaves it SKIPPED. Any other missing tag, unknown rows beside it or not, is `db:migrate:prod`'s; if that fails with "already exists" it was renumbered with its SQL changed. All of it is in docs/decisions/platform.md. Before a merge that sets or changes `DEPLOY_GUARD_DATABASE_URL`, Ravid runs `npm run deploy-guard:dry-run -- --env-local <main checkout>\.env.local` from a checkout that has the guard (the guard itself, read-only, with the new role; it asks for the value unseen, and refuses without a terminal). The guard is a net: still migrate before merging, and never tell Ravid "the build will catch it".
- `npm run catalog:standard -- --db PROD_DATABASE_URL --dry-run` is allowed as a read. Installing rows into a customer's catalog is a write to their account — ask Ravid.
- The whole release, migration order and checks included: `docs/release.md`.

## Red flags — stop

- A command whose URL you did not check.
- "It's just develop" — develop is the real studio.
- Applying without a backup "because the change is small".
- Writing into an organisation that is not a throwaway one you created.
