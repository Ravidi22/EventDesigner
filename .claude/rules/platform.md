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

- **A production build refuses to deploy until the production database holds every migration in its journal (2026-12-25, EVE-164).** `npm run build` is `tsx scripts/deploy-guard.ts && next build`; only `VERCEL_ENV === "production"` checks (preview, CI, a laptop: one "skipped" line). It compares the SET of journal `when`s with `drizzle.__drizzle_migrations.created_at` (never only the newest, never the hash: CRLF) and names every missing tag, those older than the newest row as SKIPPED (drizzle-kit migrate passes over them for ever; `db:migrate:prod` says so too and exits 1). It reads through the read-only role `eve_deploy_guard` in `DEPLOY_GUARD_DATABASE_URL` (Vercel Production only; must be the app's endpoint and database) and FAILS CLOSED without it; 15 s, one SELECT, hosts only in the log. Pure half: scripts/deploy-guard-core.ts (`check:deploy-guard`). A net, not the procedure: production is still migrated BEFORE the merge, and a refused deploy is Redeployed by hand. A Build Command typed in Vercel's dashboard would bypass it.
