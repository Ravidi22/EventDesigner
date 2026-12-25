---
paths:
  - ".github/**"
  - "lib/files/**"
  - "lib/env/**"
  - "lib/security/**"
  - "scripts/**"
  - "docs/runbooks/**"
  - "next.config.ts"
  - "drizzle.config.ts"
---

# Platform — backups, file storage URLs, environment, the deploy guard

Infrastructure that runs beside the app. For PRs and CI see CLAUDE.md; for changing live data see the `live-data-changes` skill. The long form is docs/decisions/platform.md, under the same bold titles.

- **Production is backed up every night by `.github/workflows/backup.yml` (2026-12-04, EVE-13), and a dump is RESTORED before it is kept.** ⚠ Not running yet: the `BACKUP_` secrets are missing, so every nightly run is a green skip (2026-12-25); back up by hand per docs/release.md §1. `pg_dump` of the `public` and `drizzle` schemas → `pg_restore` into the job's throwaway postgres:18 → the same tables, the migrations record, the `billing_documents_frozen` trigger, at least one business and one person → only then `db/eve-<date>.dump` in a PRIVATE bucket of its own (never the photo bucket, which is public to anyone holding a URL), then a copy of the photo bucket under `media/` with no `--delete`. Off, with a warning, until the five `BACKUP_` secrets exist; a pull request that touches the file runs a REHEARSAL over an empty database built from the migrations, so a new migration that a dump cannot restore is found there. Restoring is docs/runbooks/restore.md — beside production, never over it. It exists because Neon's free plan goes back six hours.

- **A stored file is a full URL, and the address in front of it may move (2026-12-03, EVE-93).** Rows hold `https://<base>/<org>/<kind>/<uuid>.<ext>`, and `keyFromUrl` (lib/files/keys.ts) is how every caller knows a URL is ours — `ownedFileUrl` DROPS one it does not recognise on the next save. So the public base is `NEXT_PUBLIC_R2_PUBLIC_URL` plus every base in `NEXT_PUBLIC_R2_RETIRED_URLS` (comma-separated, https only; the CSP's img/connect/media sources follow both — lib/security/headers.ts). Moving the base is: serve the bucket on both addresses → deploy with the old one listed as retired → `npm run files:rebase -- --from <old> --to <new>` (a dry run; `--apply` writes, one savepoint per column so a frozen table is reported and left) → `npm run files:rebase -- --scan` (every base found in any text/json column, exit 1 on one nobody listed) → only then stop serving the old address. Never change the variable alone. `npm run env:check [-- --file <pulled env> --production]` (lib/env/groups.ts, `check:env-groups`) names every variable group that is off, half-set or wrong and never prints a value; a new environment variable gets a rule there. CI's `checks` job runs `npm audit --omit=dev --audit-level=high` (EVE-100).

- **A production build refuses to deploy until the production database holds every migration in its journal (2026-12-25, EVE-164).** `npm run build` is `tsx scripts/deploy-guard.ts && next build`.
  - **When it checks:** `VERCEL_ENV=production`, or no VERCEL_ENV but the Production-only `DEPLOY_GUARD_DATABASE_URL` present. `VERCEL` set without VERCEL_ENV STOPS. Preview, CI and a laptop skip with one line.
  - **What it compares:** the SET of journal `when`s against `drizzle.__drizzle_migrations.created_at`, never only the newest. It names every missing tag, marking SKIPPED the ones older than the newest row (drizzle-kit migrate never applies those; `db:migrate:prod` says so and exits 1). An unknown row beside a missing entry is a renumbering, never "nothing to do". A NULL `created_at` STOPS. A hash that matches neither the LF nor the CRLF form of the file only WARNS.
  - **How it connects:** read-only role `eve_deploy_guard`, Vercel Production only; the URL must name the app's endpoint and database (a missing `DATABASE_URL` stops). TLS is ALWAYS verified: `ssl` is an object (`rejectUnauthorized` plus a name check against the URL's own host; the string `"verify-full"` checks an IP host as "localhost"). The URL's sslmode is overridden, and `disable`/`allow`/`prefer` are refused. postgres.js gets the URL's parts, never its query string. Fails CLOSED. 15 s, one simple query, hosts only in the log.
  - **Where it lives:** the pure half is scripts/deploy-guard-core.ts; `check:deploy-guard` also spawns the runner and asserts its exit codes.
  - **What it is not:** a net, not the procedure. Migrate BEFORE the merge, Redeploy a refused deploy, no break-glass. A skipped migration already on master is a data step (run its SQL and insert its row in one transaction), never a regeneration. A dashboard Build Command would bypass the guard.
