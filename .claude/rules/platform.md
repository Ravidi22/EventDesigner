---
paths:
  - ".github/**"
  - "lib/files/**"
  - "lib/env/**"
  - "lib/security/**"
  - "scripts/**"
  - "docs/runbooks/**"
  - "next.config.ts"
---

# Platform — backups, file storage URLs, environment

Infrastructure that runs beside the app. For PRs and CI see CLAUDE.md; for changing live data see the `live-data-changes` skill.

- **Production is backed up every night by `.github/workflows/backup.yml` (2026-12-04, EVE-13), and a dump is RESTORED before it is kept.** ⚠ Not running yet: the `BACKUP_` secrets are missing, so every nightly run is a green skip (2026-12-25); back up by hand per docs/release.md §1. `pg_dump` of the `public` and `drizzle` schemas → `pg_restore` into a throwaway Postgres 18 cluster of the job's own → the same tables, the migrations record, the `billing_documents_frozen` trigger, at least one business and one person → only then `db/eve-<date>.dump` in a PRIVATE bucket of its own (never the photo bucket, which is public to anyone holding a URL), then a copy of the photo bucket under `media/` with no `--delete`. Off, with a warning, until the five `BACKUP_` secrets exist; a pull request that touches the file runs a REHEARSAL over an empty database built from the migrations, so a new migration that a dump cannot restore is found there. Restoring is docs/runbooks/restore.md — beside production, never over it. It exists because Neon's free plan goes back six hours.

- **A stored file is a full URL, and the address in front of it may move (2026-12-03, EVE-93).** Rows hold `https://<base>/<org>/<kind>/<uuid>.<ext>`, and `keyFromUrl` (lib/files/keys.ts) is how every caller knows a URL is ours — `ownedFileUrl` DROPS one it does not recognise on the next save. So the public base is `NEXT_PUBLIC_R2_PUBLIC_URL` plus every base in `NEXT_PUBLIC_R2_RETIRED_URLS` (comma-separated, https only; the CSP's img/connect/media sources follow both — lib/security/headers.ts). Moving the base is: serve the bucket on both addresses → deploy with the old one listed as retired → `npm run files:rebase -- --from <old> --to <new>` (a dry run; `--apply` writes, one savepoint per column so a frozen table is reported and left) → `npm run files:rebase -- --scan` (every base found in any text/json column, exit 1 on one nobody listed) → only then stop serving the old address. Never change the variable alone. `npm run env:check [-- --file <pulled env> --production]` (lib/env/groups.ts, `check:env-groups`) names every variable group that is off, half-set or wrong and never prints a value; a new environment variable gets a rule there. CI's `checks` job runs `npm audit --omit=dev --audit-level=high` (EVE-100).

- **CI's throwaway Postgres comes from npm, never from a container registry (2026-12-25, EVE-174).** Docker Hub (429) and then Amazon's public mirror ("Data limit exceeded") throttle anonymous pulls from GitHub's shared runners, and each time the required `isolation` check failed before any of our code ran. The job runs `npm run db:local` (`scripts/local-postgres/server.ts`): Postgres 18 from `embedded-postgres`, started by `pg_ctl start --wait` so the server outlives its step, matching `DATABASE_URL`, with Neon's locale (builtin C.UTF-8) and UTC. It refuses an unset `DATABASE_URL` and a `DIRECT_URL` that differs: `db:migrate` fills either from `.env.local`. Those binaries are a package of their own (`scripts/local-postgres/package.json` + lockfile), never an app dependency: they bring `pg`, and drizzle-kit migrates with `pg` whenever it finds it (postgres-js today, production included). `backup.yml` pulls no image either (EVE-178). Its restore database comes from PGDG apt, the same repository as its `pg_dump`/`pg_restore` 18, which embedded-postgres does not ship. That keeps npm out of a job that holds production's credentials.

- **How people reach us is three optional variables (2026-12-25, EVE-38).** `SUPPORT_WHATSAPP` (a phone number), `SUPPORT_EMAIL`, and `OPERATOR_EMAILS`, which also turns on the message form (lib/help/support.ts). Shown to every signed-in person, clients included. `npm run env:check` says which are missing and refuses a value that is no number or no address.
