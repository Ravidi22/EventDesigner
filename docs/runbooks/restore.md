# Restoring production from a backup

Written for whoever operates Eve on the day something was deleted or broken. Read it once before you need it.

## What exists

⚠ **Not yet, as of 2026-12-25.** The five `BACKUP_` secrets are missing, so each nightly run is skipped. It still shows green, with the warning "production was NOT backed up", and the bucket holds no dump. Until the secrets are set, the copies that exist are the dump taken by hand before a migration (`docs/release.md` §1 step 2) and Neon's own restore. Everything below describes the job once it runs.

Every night `.github/workflows/backup.yml` does three things:

1. Dumps the production database (the `public` and `drizzle` schemas).
2. Restores that dump into a throwaway Postgres and checks it: the same tables came back, the migrations record and the billing-document trigger are there, and there is at least one business and one person. If any check fails, the run fails and GitHub emails the repository's owner.
3. Stores the dump in the private backup bucket as `db/eve-YYYY-MM-DD-HHMM.dump`, and copies every photo into `media/` in the same bucket.

Dumps are kept for as long as the bucket's lifecycle rule says (30 days is what the setup asks for). The photo copy is never pruned: a photo deleted in the app stays in the copy.

To see that last night's run happened: GitHub → Actions → Backup. The run's summary lists the file name, its size and the row counts.

## Before you restore anything

- **Never restore over production.** Restore beside it, look, then switch or copy across.
- A dump is the database as it was at about 03:00–04:00 Israel time. Everything typed since then is not in it.
- If the damage happened less than six hours ago, Neon's own "restore" on the branch goes back to any minute and loses less. Use that first. (Seven days once the project is on the Launch plan.)

## You need

- PostgreSQL 18 command-line tools (`pg_restore`, `psql`) on your machine. The Windows installer from postgresql.org has a "Command Line Tools" option; nothing else from it is needed.
- The dump file: Cloudflare dashboard → R2 → the backup bucket → `db/` → download.

## Restore the whole database beside production

1. In the Neon console, on the **production** branch, create a new database named `eve_restore`.
2. Copy that database's **direct** connection string (the host without `-pooler`).
3. Look inside the dump before using it:

   ```
   pg_restore --list eve-2026-12-04-0117.dump
   ```

4. Restore:

   ```
   pg_restore --exit-on-error --clean --if-exists --no-owner --no-privileges --dbname "<direct address of eve_restore>" eve-2026-12-04-0117.dump
   ```

5. Check it:

   ```
   psql "<direct address of eve_restore>" -c "select count(*) from organizations" -c "select count(*) from events" -c "select max(created_at) from events"
   ```

6. To switch production to it: in Vercel, set `DATABASE_URL` to `eve_restore`'s **pooled** address and redeploy. Keep the damaged database until you are sure; rename it rather than deleting it.

## Bring back one thing, not everything

Restore beside production as above, then copy only what was lost from `eve_restore` into production. For one studio's rows, `scripts/backup-db.ts` and the scripts under `scripts/` show how rows are read per organisation. Take a fresh dump of production first, so the copy can be undone.

## Bring back a photo

The app stores a photo's address, and the last part of the address is its key (`<organisation>/<kind>/<file>`). In the backup bucket the same file is at `media/<key>` (a signature, once it is in the private bucket, only if the nightly job was told to copy that bucket too: docs/runbooks/private-files.md, step 7). Copy it back to the photo bucket under the same key and the address works again.

## Rehearse it

The nightly check proves the dump restores into a plain Postgres. It does not prove the steps above on Neon. Do them once on a quiet day, up to step 5, and write the date here:

- Rehearsed on Neon: _not yet_
