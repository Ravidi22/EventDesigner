# Platform — decisions

The long form of `.claude/rules/platform.md`: each entry's reasoning, its history and the ways it breaks, under the same bold title as the rule. This file began with EVE-164 (2026-12-25); the rules written before it, and EVE-174 and the local-database rule beside it, still carry their whole decision.

## **Production is backed up every night by `.github/workflows/backup.yml` (2026-12-04, EVE-13), and a dump is RESTORED before it is kept.**

The rule carries the whole decision; restoring is docs/runbooks/restore.md. Nothing further was recorded at the time.

## **A stored file is a full URL, and the address in front of it may move (2026-12-03, EVE-93).**

The rule carries the whole decision; the procedure's commands are in `scripts/files-rebase.ts` and `.env.example` (`NEXT_PUBLIC_R2_RETIRED_URLS`). Nothing further was recorded at the time.

## **A stored file is deleted only once no row of its business names it (2026-12-26, EVE-198).**

The long form is in docs/decisions/catalog.md, under the same title; `npm run db:verify:shared-files` holds it.

## **CI's throwaway Postgres comes from npm, never from a container registry (2026-12-25, EVE-174).**

The rule carries the whole decision (PR #116). The server is `scripts/local-postgres/server.ts` (`npm run db:local`), the job is `isolation` in `.github/workflows/ci.yml`, and running it on a laptop is the `local-postgres` skill.

## **How people reach us is two optional variables (2026-12-25, EVE-38).**

The rule carries the whole decision; the variables are read in `lib/help/support.ts` and judged by `npm run env:check` (`lib/env/groups.ts`).

## **"Is this database on this machine?" has ONE answer, the driver's (2026-12-25, PR #120 review S2): `lib/db/local-url.ts`, `check:local-url`.**

The rule carries the whole decision (PR #110 re-review, PR #120 review S2), and so does the header of `lib/db/local-url.ts`. The deploy guard asks it too, for the one connection it makes without TLS (this machine, with `sslmode=disable`).

## **A production build refuses to deploy until the production database holds every migration in its journal (2026-12-25, EVE-164).**

**Why.** Code that reads a column production does not have yet breaks a whole area on its first request. Since PR #99 every `select()` on `billing_documents` reads `issuer` (migration 0041), so that code going live before 0041 would have broken all of billing. Better Auth reads whole `users` rows, so a new column on `users` breaks sign-in the same way. The order was kept by hand: Ravid runs `npm run db:migrate:prod` before merging. Ravid decided on 2026-12-25 to add a guard that holds the order when the hand slips.

**What runs.** `npm run build` is `tsx scripts/deploy-guard.ts && next build`. Vercel runs `npm run build` for this project: `vercel.json` sets only the region and no `buildCommand`, and `next.config.ts` has nothing to do with the build command. A Build Command typed in the Vercel dashboard (Settings > Build and Deployment) would bypass the guard, so it must stay at the Next.js default. Every preview build proves it does: the guard's `skipped - VERCEL_ENV is "preview"` line is in its log only while `npm run build` runs.

**When it checks** (`guardMode`, scripts/deploy-guard-core.ts):

| The build's environment | The guard |
| --- | --- |
| `VERCEL_ENV=production` | checks |
| `VERCEL_ENV` anything else (preview, development) | skips, with one line |
| no `VERCEL_ENV`, but `DEPLOY_GUARD_DATABASE_URL` set | checks, saying so: the variable exists only in Vercel's Production environment, so this is a production build whose system variables are hidden |
| no `VERCEL_ENV`, `VERCEL` set | STOPS: a Vercel build that cannot tell whether it is production |
| neither (CI's `build` job, a laptop) | skips, with one line |

`VERCEL_ENV` reaches a build only while the project's "Automatically expose System Environment Variables" is on (Vercel's default). The third and fourth rows are why turning it off no longer lets a production build through unchecked. A build loads no `.env.local`, so a laptop or CI never holds the variable by accident. Only the dry run reads it (below), and only by hand.

**Fail closed.** Before it touches the network, a checking build stops on each of these, naming what to fix:
- `DEPLOY_GUARD_DATABASE_URL` missing, or not a `postgres://` string;
- an `sslmode` (or `ssl`) of `disable`, `allow`, `prefer` or `false` (see TLS below);
- the app's own `DATABASE_URL` missing or not a URL;
- `DATABASE_URL` naming another endpoint or database. Neon's `-pooler` host and its direct host of one endpoint are the same endpoint. Develop's host here would pass every build, since develop is usually ahead.
- either URL with a second "@" or a "," in its authority. WHATWG reads the host after the last "@", and postgres.js reads it after the first and as a fail-over list, so comparing one reading proves nothing about the other (the reasoning of PR #120's rule above).
- a journal that is unreadable or empty, has an entry with no tag or no numeric `when`, or names a .sql file that does not exist.

So the variable has to exist in Vercel BEFORE this code reaches master, or every production deploy is refused.

**TLS, always verified.** postgres.js does not check the certificate under `sslmode=require`: `require`, `allow` and `prefer` set `rejectUnauthorized = false` (`connection.js`). With no sslmode at all it sends the password in clear text if the server asks. Then someone between the build and Neon could read the role's password, or answer with rows that make an unmigrated build pass. So the guard hands postgres.js its own `ssl` whatever the URL says (an option beats the URL's `sslmode`: `parseOptions` reads `k in o ? o[k] : query`). That `ssl` is an object, not the string `"verify-full"`. It sets `rejectUnauthorized: true`, so the certificate must chain to Node's CA store, and a `checkServerIdentity` that checks the certificate's name against the URL's own host. The string form leaves the name to Node. For a host given as an IP address, postgres.js sends no SNI, and Node then checks the certificate against "localhost": seen locally, a certificate issued for `localhost` passed for `127.0.0.1`. For a Neon host name the two forms behave the same.

It also hands over the URL's PARTS, never the URL. postgres.js sends every query parameter it does not know as a startup parameter, so Neon's `channel_binding=require` would reach the server as a setting it refuses. The one exception is this machine when its URL says `sslmode=disable`. "This machine" is `whyNotLocal`'s answer (lib/db/local-url.ts): `localhost` or `127.0.0.1` by both the driver's reading and WHATWG's. A production build cannot use it: the endpoint must match the app's `DATABASE_URL`, and `env:check` errors on a local host in production.

Neon's certificate verifies with Node's defaults. This was checked by reasoning, without connecting:
- Neon serves certificates from Let's Encrypt, whose roots ISRG Root X1 and X2 are in Node's bundled store (Node 24 here: 118 roots, both present; Node uses that store, not the OS's).
- Neon's own docs recommend `sslmode=verify-full`, which checks the same host name Node checks.
- postgres.js sends the host as TLS SNI (`servername`), which Neon routes the endpoint by.

The documented value therefore says `sslmode=verify-full`, though the guard verifies either way. The local proof used a throwaway CA and the embedded Postgres with `ssl = on`:
- an untrusted chain was refused, even with `sslmode=require` in the URL (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`);
- a trusted chain under the wrong name (`127.0.0.1` for a `localhost` certificate) was refused (`ERR_TLS_CERT_ALTNAME_INVALID`);
- a trusted chain with the right name passed.

**What it compares, and why the whole set.** Read off drizzle-orm 0.45 (`pg-core/dialect.js` `migrate`, `migrator.js` `readMigrationFiles`). `drizzle-kit migrate` runs the postgres-js migrator over the same code, and drizzle.config.ts sets no `migrations` option, so the record is `drizzle.__drizzle_migrations`:

- the row a migration writes is (`hash` = sha256 of its .sql, `created_at` = the journal entry's `when`);
- a run reads the newest row (`order by created_at desc limit 1`) and applies an entry only when its `when` is greater.

An entry that is older than the newest row and was never applied is therefore skipped on every run, silently. It has happened: on 2026-11-30 two branches each made an 0031, and develop was left without one that `db:migrate` never applied (sign-in broke). "The last one matches" would have passed that.

`migrationGap` compares the whole set instead:
- **missing:** every journal `when` with no row of that `created_at`, named by tag;
- **skipped:** the missing ones older than the newest row, named apart;
- **unknown:** rows no journal entry names. Alone they are the database ahead of the journal (a branch's migration applied before its merge), which passes with a note. Beside a missing entry, they change nothing about it unless one is its hash twin (below).
- **a row with no `created_at`:** a STOP. Postgres sorts a NULL first under `desc`, so drizzle-kit migrate would read that row as the newest and run every migration again.

**The hash: compared, never a failure.** The guard reads `hash` too, and compares it with sha256 of each .sql file in its LF and its CRLF form. It is not a failure because:
- rows written before `.gitattributes` forced LF (2026-11-28, 3c15abb3) carry the hash of a CRLF checkout;
- a row inserted by hand carries whatever was typed.

What it adds:
- **An applied row whose hash is neither form** gets a warning, and the build goes on: the file was edited after it ran, or the row was typed.
- **An unknown row whose hash IS a missing entry's file** is the same migration RENUMBERED after it ran. That happens when production was migrated from a branch and another PR merged first. The log says ALREADY APPLIED, gives the row's `created_at` and the new `when`, and warns off `db:migrate:prod` (which refuses while one is listed).

  The fix keeps an ORDER (PR #117 third review). Moving the row to its new `when` makes that `when` the newest, so drizzle-kit would then SKIP every other missing entry older than it. The usual shape: PR A migrated from its branch, PR B merged first unmigrated, A regenerated on top of master, so A's new `when` is newer than B's. So when a missing entry with no twin is older than a renumbered one's new `when`, the log says `Apply <it> FIRST, before any UPDATE`, and how: `db:migrate:prod` from a checkout whose journal holds it but not the renumbered entry, or its SQL and row by hand. Only then the UPDATE, then `db:migrate:prod` from this checkout for the ones newer than the new `when`. `db:migrate:prod` prints the same order. Done the other way round, nothing is falsely recorded, but the slip becomes SKIPPED and costs the data step below.
- **An unknown row with no twin, beside a missing entry,** says nothing about that entry. It is a branch's migration applied before its merge, or the old row of a renumbering whose SQL changed. The missing entry is still `db:migrate:prod`'s, and the log says so, names the unknown rows, and adds that an "already exists" failure means the second case.

  The first version (round 1 of the review) warned off `db:migrate:prod` for any unknown row beside a missing entry. Its own renumber remedy (an INSERT) left the old row on production for good, so every ordinary slip after one renumbering would have been told to record, by hand, a migration that never ran, and the guard would then have passed code without its columns (PR #117 re-review). Two things fix it: only a hash twin is held back, and the remedy now moves the old row instead of adding one. A failed `db:migrate:prod` is harmless: drizzle runs the batch in one transaction.

`check:deploy-guard` holds all of this. It also spawns the runner itself, as the build does:
- for every refusal that needs no network, a refused connection (no address printed), and a build with an `.env.local` holding the variable (still skipped);
- for the dry run's refusals: inside a build, without `PROD_DATABASE_URL`, an `--env-local` naming no file, and no value with no terminal (a piped stdin that must not be read or echoed); and for the arguments a build refuses (`--env-local` without `--dry-run`, an unknown one, unprinted);
- against a fake Postgres on loopback that answers the one query: a pass, a missing migration, a renumbered one alone and with an older slip (the slip FIRST), a slip beside an unknown row with no twin, a NULL row, an edited file, a permission error, a journal naming a .sql file that is not there, a server that offers no TLS, and the dry run passing and stopping, from a `vercel env pull` file and through `--env-local`;
- `db-migrate.ts --status` against the same fake: up to date, a NULL row, a renumbered one alone and with an older slip, the slip beside an unknown row.

No line of any guard run may name a host or a port, or any run a password.

It asserts the exit codes, because a STOP that exits 0 is a guard that does nothing with CI green. It also asserts:
- that drizzle.config.ts still sets no `migrations` option;
- that `build` still runs the guard first, with no flag;
- that no two journal entries share a `when`;
- that `env:check` refuses exactly the sslmode values the guard refuses.

`npm run db:migrate:prod` (scripts/db-migrate.ts) shares the comparison:
- It names a skipped migration and exits 1, where it used to say "Up to date".
- It refuses outright when a pending migration is a renumbered one, naming the row to move, and, first, any slip older than its new `when`.
- It refuses on a row with no `created_at`, as the guard does. Otherwise `--status` would say "Up to date" while the first production build stops.
- Its prompt says how many skipped ones stay unapplied.
- A failed run says what "already exists" means.

Its two reads are simple queries with no type fetch, so the check's fake can answer them.

**Before the merge: the dry run (`npm run deploy-guard:dry-run`).** `db:migrate:prod -- --status` reads production through the owner role and the direct host. So it never exercises the new role, verified TLS against Neon, or the `DATABASE_URL` comparison; the first production build would. The dry run is the guard itself, by hand, read-only, on Ravid's machine: `tsx scripts/deploy-guard.ts --dry-run`.
- It reads a `.env.local`, which a build never does: `./.env.local`, or the one `--env-local <path>` names. From a worktree of the branch that is the main checkout's, so no copy of production's URLs is made. (Not `--env-file`: Node reads that flag itself, wherever it stands in the command line.) It takes `PROD_DATABASE_URL` as the app's `DATABASE_URL`, as Vercel gives a production build.
- `DEPLOY_GUARD_DATABASE_URL` comes from the shell or the file, and when neither has it, from a prompt that shows nothing: stdin in raw mode, no echo, nothing in shell history, no file edit to undo. The prompt prints only how many characters it read. With no terminal (CI, a pipe, Git Bash's own mintty window, which hands Node a pipe) it refuses; it never falls back to an echoing read. PowerShell, Windows Terminal and VS Code's terminal are terminals.
- It then runs exactly the production path: the same refusals, verified TLS, the endpoint comparison, the one SELECT.
- It ends with `deploy guard (dry run): PASS - exit 0` or `... STOP - exit 1`. A STOP on the production path adds "A production build would be refused the same way"; a refusal of the dry run's own steps (a build, no file, no `PROD_DATABASE_URL`, no value) says it is the dry run's own and says nothing about a production build.
- It can only check MORE: it never skips. It is refused (exit 1) when `VERCEL`, `VERCEL_ENV` or `CI` is set in the process's own environment, which it reads BEFORE loading the file: a build sets them there, and a file written by `vercel env pull` holds `VERCEL` and `VERCEL_ENV`, which must not make a run by hand look like a build. So a `--dry-run` left in the `build` script fails every build and CI's `build` job, never passes one. A build takes no argument at all: `--env-local` without `--dry-run`, or anything else, is refused, and never printed (it could be a pasted connection string). `check:deploy-guard` asserts all of it, and that `build` carries no flag.

**Access: a read-only role, Production only.** The guard never uses the app's own role: that role can write every table, and a build step needs one table's timestamps. The variable lives in Vercel's Production environment only. A preview builds whatever a branch holds, so a credential in Preview would be readable by any branch's code.

Create the role with SQL, NOT in the Neon console: a role made in the console, the CLI or the API joins `neon_superuser`. Run this in the Neon SQL Editor, on the PRODUCTION branch and the app's database (the one in `PROD_DATABASE_URL`'s path):

```sql
CREATE ROLE eve_deploy_guard WITH LOGIN PASSWORD '<password>' CONNECTION LIMIT 3;
ALTER ROLE eve_deploy_guard SET default_transaction_read_only = on;
ALTER ROLE eve_deploy_guard SET statement_timeout = '10s';
GRANT USAGE ON SCHEMA drizzle TO eve_deploy_guard;
GRANT SELECT ON drizzle.__drizzle_migrations TO eve_deploy_guard;
```

The two grants are the whole of its rights. The read-only default and the timeout are a second line: a session can lift its own read-only default, but not the grants. On Postgres 15 and later PUBLIC has no CREATE on `public`, and no table grants SELECT to PUBLIC, so the role reads nothing else. Checked on Postgres 18: a `select` on `users` and `billing_documents`, an insert into the migrations table and a `create table` in either schema are all refused.

Then, as the owner, prove it in one query. Expect 1, 0 and 0:

```sql
select
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r','p','v','m','f','S') and n.nspname not in ('pg_catalog','information_schema')
      and has_table_privilege('eve_deploy_guard', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) as relations_it_can_touch,
  (select count(*) from pg_namespace n where n.nspname not like 'pg\_%' and n.nspname <> 'information_schema'
      and has_schema_privilege('eve_deploy_guard', n.oid, 'CREATE')) as schemas_it_can_create_in,
  (select count(*) from pg_auth_members m join pg_roles r on r.oid = m.member where r.rolname = 'eve_deploy_guard') as memberships;
```

Make the password with `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`. Neon wants a password made in SQL to carry at least 60 bits, and base64url needs no escaping in a URL.

The value of `DEPLOY_GUARD_DATABASE_URL` is `postgresql://eve_deploy_guard:<password>@<host>/<database>?sslmode=verify-full`, with the host and database of `PROD_DIRECT_URL`. The pooled host works too: the guard prepares no statements and runs one simple query.

If the guard reports `permission denied for database`, the database no longer grants CONNECT to PUBLIC: add `GRANT CONNECT ON DATABASE <database> TO eve_deploy_guard;`.

Vercel keeps a Production variable as a Secret by default, and `vercel env pull` cannot return a Secret's value (docs/release.md §1). So `env:check` on a pulled file judges a placeholder for this one. The check that counts is the dry run before the merge, then the first production build log after it: `deploy guard: production build - checking N migrations ... against the production database`, then `all N migrations ... are applied`.

**Never hang, never leak.** One simple query (`select hash, created_at from drizzle.__drizzle_migrations`), with no type fetch, then the connection closes. The whole check has 15 seconds, connecting included; after that the build fails, saying so.

The log names no host. It says "the production database". The repository is public, and a Vercel build log is private only while "Build Logs and Source Protection" stays on, which nothing here enforces. A driver's message is printed after `redact` takes out:
- the URL, the password, the user, the database and the query string;
- the host, its endpoint id and its pooled or direct twin;
- any IP address (v4 or v6) and any certificate name (`DNS:...`), which are the host by another name.

An endpoint mismatch says that the two differ, never what they are.

**When it stops a deploy.** The site keeps serving the previous deployment meanwhile, and nothing re-triggers a refused one: Redeploy it in Vercel once the cause is fixed.

- **Missing, not skipped:** run `npm run db:migrate:prod` from that commit's checkout, then Redeploy.
- **Skipped, BEFORE the merge** (`db:migrate:prod -- --status` from the PR's checkout names it, docs/release.md §1 step 3): the PR's own migration is older than production's newest. Regenerate it on top of master (release.md §1 step 1) so its `when` is newer.
- **Skipped, AFTER the merge:** regenerating no longer helps. The snapshots after it already hold its change (`db:generate` says "No schema changes"), and removing a middle entry breaks every fresh database (CI's isolation job, the backup rehearsal) for the migrations after it. Instead, do what drizzle would have done, as a production data step (the `live-data-changes` skill; a runbook in the shape of docs/runbooks/2026-12-25-production-data-steps.md):
  1. Back up first: the `pg_dump` of release.md §1 step 2.
  2. Ravid runs, in ONE transaction:
     ```sql
     BEGIN;
     -- the statements of drizzle/NNNN_<name>.sql, in order (its `--> statement-breakpoint` lines are comments)
     INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('<sha256 of the file>', <its when>);
     COMMIT;
     ```
     The file carries its own `BEGIN`/`COMMIT`, so run it as written: either `psql -v ON_ERROR_STOP=1 -f <file>` against `PROD_DIRECT_URL` (the PostgreSQL 18 client tools, restore.md "You need"; on an error psql stops inside the transaction and the disconnect rolls it back), or pasted into the Neon SQL Editor on the production branch.

     The hash is `node -e "console.log(require('crypto').createHash('sha256').update(require('fs').readFileSync('drizzle/NNNN_<name>.sql','utf8')).digest('hex'))"`, and `when` is its journal entry's.
  3. `db:migrate:prod -- --status` must then say up to date. Then Redeploy.
- **Renumbered (`ALREADY APPLIED`: an unknown row carries the entry's own hash):** its statements already ran under the old `when`. Do not run `db:migrate:prod` from that checkout, which refuses anyway.
  0. **If the log also says `Apply <tag> FIRST, before any UPDATE`,** a slip older than the new `when` is listed too: apply it before step 1, or the UPDATE leaves it SKIPPED. Either run `db:migrate:prod` from a checkout whose journal holds it but not the renumbered entry: the commit that merged it, `git log --first-parent --diff-filter=A --format=%h origin/master -- drizzle/<tag>.sql`, when the renumbered one merged after it. Or apply it as the skipped-after-merge data step above, its SQL and its row in one transaction. Then `--status` from this checkout names only the renumbered row.
  1. Move its row to the new `when`, in one statement. The guard's line gives both numbers (the row's `created_at` and the entry's `when`), and so does `db:migrate:prod -- --status`:
     `UPDATE drizzle.__drizzle_migrations SET created_at = <its new when>, hash = '<sha256 of the file on master>' WHERE created_at = <the row's created_at>;`
     It must say `UPDATE 1`. drizzle reads only the newest `created_at`, so this is what a run under the new `when` would have left, and no unknown row stays behind.
  2. `--status` (now Up to date, or the ones newer than the new `when` pending), then `db:migrate:prod` for those, then Redeploy.
- **`db:migrate:prod` fails with "already exists"** for an entry the guard listed as merely missing: it ran before under another `when` with different SQL (renumbered and edited), so no hash matches. The run changed nothing (one transaction). Its old row is one of the unknown rows the log lists by `created_at`. Compare that branch's file with the one on master, then, as a data step in one transaction, run only the difference and the same `UPDATE` (new `when`, master's hash).
- **A row with no `created_at`:** give it the `when` of the migration it records (its hash says which) with an `UPDATE`, as a data step. `db:migrate:prod` refuses until then too.
- **The variable missing, or the role refused:** the message names what to fix. Fix it in Vercel or Neon, then Redeploy.

**What it does not do.**
- It does not block a MERGE. CI holds no production credential by design, so a pull request's checks stay green and the production deploy is what is refused. It is a net, not the procedure: migrate production before merging, as before.
- An Instant Rollback reuses an existing build, so it is not checked (older code reads fewer columns).
- It knows nothing about a migration's effect beyond its row: a migration applied by hand without its row reads as missing.
- There is deliberately no break-glass that skips it. If the role or Neon is broken, fix the role. A bypass would be a way past the one thing the guard is for, and the docs forbid the other ways past it (removing the variable, editing `build`, a dashboard Build Command).
