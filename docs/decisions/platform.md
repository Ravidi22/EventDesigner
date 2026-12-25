# Platform — decisions

The long form of `.claude/rules/platform.md`: each entry's reasoning, its history and the ways it breaks, under the same bold title as the rule. This file began with EVE-164 (2026-12-25); the two older rules were written before it and still carry their whole decision.

## **Production is backed up every night by `.github/workflows/backup.yml` (2026-12-04, EVE-13), and a dump is RESTORED before it is kept.**

The rule carries the whole decision; restoring is docs/runbooks/restore.md. Nothing further was recorded at the time.

## **A stored file is a full URL, and the address in front of it may move (2026-12-03, EVE-93).**

The rule carries the whole decision; the procedure's commands are in `scripts/files-rebase.ts` and `.env.example` (`NEXT_PUBLIC_R2_RETIRED_URLS`). Nothing further was recorded at the time.

## **A production build refuses to deploy until the production database holds every migration in its journal (2026-12-25, EVE-164).**

**Why.** Code that reads a column production does not have yet breaks a whole area on its first request. Since PR #99 every `select()` on `billing_documents` reads `issuer` (migration 0041), so that code going live before 0041 would have broken all of billing; Better Auth reads whole `users` rows, so a new column on `users` breaks sign-in the same way. The order was kept by hand: Ravid runs `npm run db:migrate:prod` before merging. Ravid decided on 2026-12-25 to add a guard that holds the order when the hand slips.

**What runs.** `npm run build` is `tsx scripts/deploy-guard.ts && next build`. The script decides first whether to check at all (`guardMode`, scripts/deploy-guard-core.ts):

- `VERCEL_ENV === "production"`: check.
- Anything else: one line (`deploy guard: skipped - ...`, with the reason) and exit 0. That is every preview, CI's `build` job (VERCEL_ENV unset) and `npm run build` on a laptop.

Vercel runs `npm run build` for this project: `vercel.json` sets only the region and no `buildCommand`, and `next.config.ts` has nothing to do with the build command. A Build Command typed in the Vercel dashboard (Settings > Build and Deployment) would bypass the guard; it must stay at the Next.js default.

**Fail closed.** In production, `DEPLOY_GUARD_DATABASE_URL` missing (or not a `postgres://` string) fails the build with a message that names the variable and where to set it. So the variable has to exist in Vercel BEFORE this code reaches master, or every production deploy is refused.

One way it can still fail open: `VERCEL_ENV` reaches the build only while the project's "Automatically expose System Environment Variables" is on (Vercel's default). Turned off, the guard sees no VERCEL_ENV and skips. The first production build log after the merge must therefore show `deploy guard: production build - checking N migrations ...`, not `skipped`.

**What it compares, and why the whole set.** Read off drizzle-orm 0.45 (`pg-core/dialect.js` `migrate`, `migrator.js` `readMigrationFiles`); `drizzle-kit migrate` runs the postgres-js migrator over the same code, and drizzle.config.ts sets no `migrations` option, so the record is `drizzle.__drizzle_migrations`:

- the row a migration writes is (`hash` = sha256 of its .sql, `created_at` = the journal entry's `when`);
- a run applies an entry only when its `when` is greater than the NEWEST `created_at` already there.

So an entry that is older than the newest row and was never applied is skipped on every run, silently. It has happened: on 2026-11-30 two branches each made an 0031, and develop was left without one that `db:migrate` never applied (sign-in broke). "The last one matches" would have passed that. `migrationGap` compares the whole set instead: every journal `when` with no row of that `created_at` is missing (named by tag), the missing ones older than the newest row are named apart as skipped, and rows no journal entry names are "unknown" (the database ahead of the journal, a branch's migration applied before its merge), which passes with a note. The hash is not compared: the .sql files are checked out with CRLF on Windows, so a row written from Ravid's checkout never hashes like the file on Vercel's Linux checkout. `check:deploy-guard` holds the comparison to its cases and asserts that drizzle.config.ts still sets no `migrations` option, that `build` still runs the guard first, and that no two journal entries share a `when` (one row would answer for both).

`npm run db:migrate:prod` (scripts/db-migrate.ts) shares the comparison: it now names a skipped migration and exits 1, where it used to say "Up to date".

**Access: a read-only role, Production only.** The guard never uses the app's own role: that role can write every table, and a build step needs one table's timestamps. The variable lives in Vercel's Production environment only, because a preview builds whatever a branch holds, and a credential in Preview would be readable by any branch's code. The role is created with SQL, NOT in the Neon console: a role made in the console, the CLI or the API joins `neon_superuser`. Run in the Neon SQL Editor, on the PRODUCTION branch and the app's database (the one in `PROD_DATABASE_URL`'s path):

```sql
CREATE ROLE eve_deploy_guard WITH LOGIN PASSWORD '<password>' CONNECTION LIMIT 3;
ALTER ROLE eve_deploy_guard SET default_transaction_read_only = on;
ALTER ROLE eve_deploy_guard SET statement_timeout = '10s';
GRANT USAGE ON SCHEMA drizzle TO eve_deploy_guard;
GRANT SELECT ON drizzle.__drizzle_migrations TO eve_deploy_guard;
```

The two grants are the whole of its rights; the read-only default and the timeout are a second line (a session can lift its own read-only default, the grants it cannot). On Postgres 15 and later PUBLIC has no CREATE on `public`, and no table grants SELECT to PUBLIC, so the role reads nothing else (checked on Postgres 18: `select` on `users` and `billing_documents`, an insert into the migrations table and a `create table` in either schema are all refused). Make the password with `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`: Neon wants a password made in SQL to carry at least 60 bits, and base64url needs no escaping in a URL. The value of `DEPLOY_GUARD_DATABASE_URL` is `postgresql://eve_deploy_guard:<password>@<host>/<database>?sslmode=require`, with the host and database of `PROD_DIRECT_URL` (the pooled host also works: the guard does not prepare statements). If the guard reports `permission denied for database`, the database no longer grants CONNECT to PUBLIC: add `GRANT CONNECT ON DATABASE <database> TO eve_deploy_guard;`. Vercel keeps a Production variable as a Secret by default, and `vercel env pull` cannot return a Secret's value (docs/release.md §1), so `env:check` on a pulled file judges a placeholder for this one; the check that counts is the first production build log after the variable is set, which must say `deploy guard: production build - checking N migrations ... against <host>` and then `all N migrations ... are applied`.

**Never hang, never leak.** One SELECT (`select created_at from drizzle.__drizzle_migrations`), then the connection closes. The whole check has 15 seconds, connecting included; then the build fails, saying so. The log names the host at most: a driver message is printed with the URL, the user, the password, the database and the query string taken out (`redact`).

**When it stops a deploy.**

- *Missing, not skipped:* run `npm run db:migrate:prod` from that commit's checkout, then in Vercel open the failed production deployment and Redeploy (nothing re-triggers it on its own). The site keeps serving the previous deployment meanwhile.
- *Skipped:* db:migrate:prod cannot apply it. Give the migration a `when` newer than production's newest: regenerate it on top of master, the renumbering this repo already does when two branches' migrations meet (remove the branch's .sql, its snapshot and its journal entry, merge master, `npm run db:generate`), merge that, then db:migrate:prod. Raising `when` by hand in the journal also works, but every database that applied the old one then runs it a second time.
- *The variable missing, or the role refused:* the message names what to fix; fix it in Vercel or Neon and Redeploy.

**What it does not do.** It does not block a MERGE: CI holds no production credential by design, so a pull request's checks stay green and the production deploy is what is refused. It is a net, not the procedure: migrate production before merging, as before. An Instant Rollback reuses an existing build, so it is not checked (older code reads fewer columns). The guard knows nothing about a migration's effect beyond its row: a migration applied by hand without its row reads as missing.
