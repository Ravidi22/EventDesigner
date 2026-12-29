# Restoring production from a backup

Written for whoever operates Eve on the day something was deleted or broken. Read it once before you need it.

## What exists

⚠ **Not yet, as of 2026-12-29.** The five `BACKUP_` secrets are missing, so each nightly run backs nothing up. It still shows green, with the warning "production was NOT backed up" in its log and its summary, and the bucket holds no dump. Until the secrets are set, the copies that exist are the dump taken by hand before a migration (`docs/release.md` §1 step 2) and Neon's own restore. Everything below describes the job once it runs. Once the secrets are in and the repository variable `BACKUP_REQUIRED` is `true`, a run that finds a secret missing fails instead.

Who hears about a failed run: GitHub emails a failed *scheduled* run to the user who last changed the workflow's `cron:` line (Ravid, since EVE-13), or who last re-enabled the schedule, and only if that account has Actions email notifications on (GitHub → Settings → Notifications → Actions). A failed "Run workflow" goes to whoever started it. Nobody else is told. While the repository is public, GitHub also turns a schedule off after 60 days with no activity in it; Actions → Backup then offers to turn it back on. Once it is private on GitHub Free, all workflows together have about 2,000 Actions minutes a month: when they run out, GitHub starts no job until the next month, and there is no backup. Settings → Billing shows what is left.

Every night `.github/workflows/backup.yml` does three things:

1. Dumps the production database (the `public` and `drizzle` schemas).
2. Restores that dump into a throwaway Postgres and checks it: the same tables came back, the migrations record and the billing-document trigger are there, and there is at least one business and one person. If any check fails, the run fails.
3. Stores the dump in the private backup bucket as `db/eve-YYYY-MM-DD-HHMM.dump`, with its size and every table's row count beside it (`db/eve-YYYY-MM-DD-HHMM.dump.counts.json`). Then it copies every photo into `media/` in the same bucket, when the `BACKUP_MEDIA_BUCKET` secret is set; otherwise the summary says "Photos: not copied".

Each night's dump is also copied to `monthly/eve-YYYY-MM.dump` (with its `.counts.json`). Every night of a month overwrites it, so what stays is the month's last night. The bucket's lifecycle rules keep `db/` for 35 days, `monthly/` for 400 days and `failed/` for 14 days. There are two tiers because expiry by age goes on deleting when the nightly stops: after 35 days without a run, `db/` is empty, and `monthly/` still holds a year. The photo copy is never pruned: a photo deleted in the app stays in the copy.

To see that last night's run happened: GitHub → Actions → Backup. The run's summary gives the file name and says every check passed. It shows no row counts and no sizes, because everybody who can open the repository can read its Actions logs and summaries. The figures are in the bucket, in the `.counts.json` beside each dump: compare two nights' files to see whether rows went missing. A rehearsal (a pull request) still lists its row counts, which come from an empty database.

When a run fails, its log names the step that failed and says nothing else. The messages of `pg_dump`, `pg_restore`, `psql` and the photo copy can quote a client's row, the database server or a photo's key, so the job keeps them in `failed/<UTC time>-run<run id>/` in the backup bucket, one `.log` per step. If storing them failed too, the log says so; the R2 token or the bucket's name is then the likely cause. To see a restore error yourself, take a dump by hand (`docs/release.md` §1 step 2) and restore it on your machine.

## Before you restore anything

- **Never restore over production.** Restore beside it, look, then switch or copy across.
- A dump is the database as it was when that night's run took it, and everything typed since then is not in it. The schedule asks for 01:17 UTC, but GitHub starts scheduled runs hours late: from 5 to 25 December 2026 they started between 06:25 and 20:24 UTC, 5 to 19 hours after the time asked for. Do not assume a time of day. The file name carries the dump's own time, in UTC (`eve-YYYY-MM-DD-HHMM.dump`).
- If the damage happened less than six hours ago, Neon's own "restore" on the branch goes back to any minute and loses less. Use that first. (Seven days once the project is on the Launch plan.)

## You need

- PostgreSQL 18 command-line tools (`pg_restore`, `psql`) on your machine. The Windows installer from postgresql.org has a "Command Line Tools" option; nothing else from it is needed.
- The dump file: Cloudflare dashboard → R2 → the backup bucket → `db/` → download. `db/` goes back 35 days. For anything older, `monthly/eve-YYYY-MM.dump` is the last night of that month, kept for 400 days. It restores exactly like a file from `db/`, in the steps below.

## Restore the whole database beside production

1. In the Neon console, on the **production** branch, create a new database named `eve_restore`.
2. Copy that database's **direct** connection string (the host without `-pooler`).
3. Look inside the dump before using it. The file name below is an example; use the one you downloaded:

   ```
   pg_restore --list eve-2026-12-26-0743.dump
   ```

4. Restore:

   ```
   pg_restore --exit-on-error --clean --if-exists --no-owner --no-privileges --dbname "<direct address of eve_restore>" eve-2026-12-26-0743.dump
   ```

5. Check it:

   ```
   psql "<direct address of eve_restore>" -c "select count(*) from organizations" -c "select count(*) from events" -c "select max(created_at) from events"
   ```

6. To switch production to it: in Vercel, set `DATABASE_URL` to `eve_restore`'s **pooled** address and redeploy. Keep the damaged database until you are sure; rename it rather than deleting it.
7. Point everything else at it, or the nightly job goes on backing up the damaged database and the next migration runs on it:
   - In `.env.local`, set `PROD_DIRECT_URL` to `eve_restore`'s **direct** address: it is the one `npm run db:migrate:prod` uses. Set `PROD_DATABASE_URL` to the pooled one. Then `npm run db:migrate:prod -- --status` should say it is up to date.
   - Give the backup's reader its rights again: in Neon's SQL Editor, with the database `eve_restore` selected, run the grants from "The database: a role that may only read" below. The restore leaves rights out (`--no-privileges`), and grants belong to one database. The role itself is still there, so skip `CREATE ROLE`. If it was given `pg_read_all_data`, that still holds and there is nothing to run.
   - On GitHub, update the secret `BACKUP_DATABASE_URL`: the same role and password, with the new database's name.
   - Run Backup once (Actions → Backup → Run workflow, on `master`) and see that it is green.

## Bring back one thing, not everything

Restore beside production as above, then copy only what was lost from `eve_restore` into production. For one studio's rows, `scripts/backup-db.ts` and the scripts under `scripts/` show how rows are read per organisation. Take a fresh dump of production first, so the copy can be undone.

## Bring back a photo

The app stores a photo's address, and the last part of the address is its key (`<organisation>/<kind>/<file>`). In the backup bucket the same file is at `media/<key>` (a signature, once it is in the private bucket, only if the nightly job was told to copy that bucket too: docs/runbooks/private-files.md, step 7). Copy it back to the photo bucket under the same key and the address works again.

## Rehearse it

The nightly check proves the dump restores into a plain Postgres. It does not prove the steps above on Neon. Do them once on a quiet day, up to step 5, and write the date here:

- Rehearsed on Neon: _not yet_

## The job's credentials and the bucket's rules

Each of these is set up once, and redone the same way to rotate a credential. Each credential may do only what the job does (EVE-181).

The order matters:

1. **The `backup.yml` of EVE-181 is on `master` first.** The one before it prints production's row counts in the log.
2. Make the two credentials and set the bucket's rules, below.
3. Add the secrets: GitHub → Settings → Secrets and variables → Actions → **Secrets** → New repository secret. Their names are at the top of `.github/workflows/backup.yml`.

The repository may still be public at step 3 (Ravid, 2026-12-29: it stays public until the move to Cloudflare hosting is finished). A pull request from a fork gets no secrets, and a production run prints only the dump's file name, how many tables and migrations there are, and that the checks passed. The same people have write access either way.

⚠ **From the moment the secrets exist:**
- Start Backup only from `master`. An older branch still holds the old file, and "Run workflow" on it would print production's row counts in a public log.
- Never press "Re-run" on a Backup run from before the merge: a re-run uses that run's old file with today's secrets.
- Tell everybody who has write access.

**The day the repository goes private,** CI must leave GitHub Actions the same day. A CI run costs about 15 billed minutes, and a private repository on GitHub Free has about 2,000 a month for everything ($12 of use). Once they are gone, no job starts, this one included.

### Who can read these secrets

They are repository secrets. Once the repository is private on GitHub Free there is nothing stronger: environments, branch protection and rulesets need a paid plan there. So:

- **Anyone with write access can read them**, from any branch, without a review: a branch runs its own copy of the workflows, and a workflow can send a secret anywhere. On a repository owned by a personal account, every collaborator has write access. So does any token or app that was given it. The repository has two collaborators.
- `backup.yml` uses the secrets only in a scheduled or manual run on `master`, and never in a pull request. That prevents accidents. It does not stop a person who writes another workflow.
- **What a leak would give:** the database address reads all of production, and the R2 token reads every stored dump and photo, and can overwrite or delete the backups. Neither can change production's database or the live photos, if they were made as described below.

So before adding the secrets, decide whether each collaborator may see all of production's data, and remove the ones who may not (Settings → Collaborators). When somebody with write access leaves, or a leak is suspected, rotate both credentials: for the database `ALTER ROLE backup_reader PASSWORD '<new>'`, for R2 "Roll" the token, then update the secrets.

### The database: a role that may only read

The job reads production; it never writes. So `BACKUP_DATABASE_URL` is not the owner role's address. It is the address of a role made in SQL: a role made in Neon's console joins `neon_superuser`. In Neon's SQL Editor, on the production branch, run this as the role that runs the migrations (the owner). Neon wants a password of at least 12 characters mixing lower case, upper case, digits and symbols; use a long random one.

```sql
CREATE ROLE backup_reader LOGIN PASSWORD '<a long random password>';
GRANT pg_read_all_data TO backup_reader;
```

If Neon refuses the `GRANT` (its documentation gives `neon_superuser` no ADMIN option on `pg_read_all_data`, so it may), use Neon's own read-only grants instead. Run them as the role that runs the migrations: `ALTER DEFAULT PRIVILEGES` covers the tables that role creates later. If the migrations ever run as another role, add `FOR ROLE <that role>` to the last two lines.

```sql
GRANT CONNECT ON DATABASE <database> TO backup_reader;
GRANT USAGE ON SCHEMA public, drizzle TO backup_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public, drizzle TO backup_reader;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public, drizzle TO backup_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public, drizzle GRANT SELECT ON TABLES TO backup_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public, drizzle GRANT SELECT ON SEQUENCES TO backup_reader;
```

Then `BACKUP_DATABASE_URL` is `postgresql://backup_reader:<password>@<production's DIRECT host>/<database>?sslmode=require`. A table the grants miss does not get skipped. The run stops with "permission denied for table …", and that message is kept in `failed/`.

Both recipes were tried on PostgreSQL 18.7 on 2026-12-25, with the job's own Dump and Restore scripts:
- Both dumps restored and passed every check.
- The `pg_read_all_data` dump's table of contents was identical to the owner's.
- The role could not insert a row.
- A table created after the grants was covered by the default privileges. Without them, `pg_dump` stopped on it.

Every pull request's rehearsal also dumps as a role with the second recipe's grants.

### R2: one token, two policies, made through Cloudflare's API

The job writes the backup bucket and only reads the photo bucket. A token made on R2's dashboard page cannot say that: it gives one permission to every bucket it lists. A dashboard token that writes the backup and reads the photos could also overwrite or delete the live photos. Cloudflare's API can give one token two policies:

1. Cloudflare dashboard → My Profile → API Tokens → Create Token → the **Create Additional Tokens** template, with an expiry an hour away. It can only make tokens. Delete it at step 4.
2. In PowerShell, find the two permission groups' ids:
   ```powershell
   $h = @{ Authorization = "Bearer <the token from step 1>" }
   (Invoke-RestMethod https://api.cloudflare.com/client/v4/user/tokens/permission_groups -Headers $h).result |
     Where-Object name -like "Workers R2 Storage Bucket Item*" | Select-Object id, name
   ```
3. Make the token. `$jur` is `default`, or `eu` when the buckets are under the EU jurisdiction.
   ```powershell
   $account = "<account id>"; $jur = "default"
   $body = @{ name = "eve-backup"; policies = @(
     @{ effect = "allow"; resources = @{ "com.cloudflare.edge.r2.bucket.${account}_${jur}_<backup bucket>" = "*" }; permission_groups = @(@{ id = "<the Item Write id>" }) },
     @{ effect = "allow"; resources = @{ "com.cloudflare.edge.r2.bucket.${account}_${jur}_<photo bucket>" = "*" }; permission_groups = @(@{ id = "<the Item Read id>" }) }
   ) } | ConvertTo-Json -Depth 6
   $t = (Invoke-RestMethod -Method Post https://api.cloudflare.com/client/v4/user/tokens -Headers $h -ContentType "application/json" -Body $body).result
   $t.id
   -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($t.value)) | ForEach-Object { $_.ToString("x2") })
   ```
   The first value printed is `BACKUP_R2_ACCESS_KEY_ID`. The second, the SHA-256 of the token's value, is `BACKUP_R2_SECRET_ACCESS_KEY`. The raw value does not work as the secret.
4. Delete the token from step 1. To rotate later, "Roll" the `eve-backup` token. The key id stays the same, and the new secret is the SHA-256 of the new value.

If you would rather not use the API, you have two choices, and both have a cost:
- **A dashboard token with Object Read & Write on both buckets.** This works, but it can also overwrite or delete the live photos. Choose it only if you accept that.
- **A dashboard token on the backup bucket alone, with `BACKUP_MEDIA_BUCKET` unset.** The photos are then not backed up, and every night's summary says so.

Two tokens, one per bucket, are not supported. The photo copy is a copy inside R2, which needs one credential that reads the source and writes the destination. With two tokens, the job would have to download the whole photo bucket through the runner every night.

### The bucket's lifecycle rules

Set these under R2 → the backup bucket → Settings → Object lifecycle rules:
- `db/`: delete after **35 days**.
- `monthly/`: delete after **400 days**.
- `failed/`: delete after **14 days**. Those files can quote client rows, and two weeks is enough to read them.

Optional: if the account offers R2 bucket locks, a 30-day lock on `db/` stops a leaked token from deleting the recent dumps. It matters because every collaborator can read the token. Do not lock `monthly/`, because every night overwrites it.
