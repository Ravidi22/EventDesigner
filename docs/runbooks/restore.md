# Restoring production from a backup

Written for whoever operates Eve on the day something was deleted or broken. Read it once before you need it.

## What exists

The job stored its first production backup, database and photos, on 2026-12-31. With the repository variable `BACKUP_REQUIRED` set to `true`, a run that finds a secret missing fails; without the variable that run ends green with a warning and backs nothing up.

Who hears about a failed run: GitHub emails a failed *scheduled* run to the user who last changed the workflow's `cron:` line (Ravid, since EVE-13), or who last re-enabled the schedule, and only if that account has Actions email notifications on (GitHub → Settings → Notifications → Actions). A failed "Run workflow" goes to whoever started it. Nobody else is told. While the repository is public, GitHub also turns a schedule off after 60 days with no activity in it; Actions → Backup then offers to turn it back on. Once it is private on GitHub Free, all workflows together have about 2,000 Actions minutes a month: when they run out, GitHub starts no job until the next month, and there is no backup. Settings → Billing shows what is left.

Every night `.github/workflows/backup.yml` does three things:

1. Dumps the production database (the `public` and `drizzle` schemas).
2. Restores that dump into a throwaway Postgres and checks it: the same tables came back, the migrations record and the billing-document trigger are there, and there is at least one business and one person. If any check fails, the run fails.
3. Stores the dump in the private backup bucket as `db/eve-YYYY-MM-DD-HHMM.dump`, with its size and every table's row count beside it (`db/eve-YYYY-MM-DD-HHMM.dump.counts.json`). Then it copies every photo into `media/` in the same bucket, when the three `BACKUP_MEDIA_` secrets are set; otherwise the summary says "Photos: not copied".

Each night's dump is also copied to `monthly/eve-YYYY-MM.dump` (with its `.counts.json`). Every night of a month overwrites it, so what stays is the month's last night. The bucket's lifecycle rules keep `db/` for 35 days, `monthly/` for 400 days and `failed/` for 14 days. There are two tiers because expiry by age goes on deleting when the nightly stops: after 35 days without a run, `db/` is empty, and `monthly/` still holds a year. A photo deleted in the app moves from `media/` to `deleted/` the next night, and the rule there erases it 400 days later (decided by Alik, 2026-12-31). `media/` itself has no rule and must never get one: an unchanged photo is copied once, so its age says nothing about whether the app still uses it.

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

1. In the Neon console, on production's branch (it is named `main`), create a new database named `eve_restore`.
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

The app stores a photo's address, and the last part of the address is its key (`<organisation>/<kind>/<file>`). In the backup bucket the same file is at `media/<key>`, or at `deleted/<key>` for 400 days if the app deleted it (without the `deleted/` part when you copy it back; a signature, once it is in the private bucket, only if the nightly job was told to copy that bucket too: docs/runbooks/private-files.md, step 7). Copy it back to the photo bucket under the same key and the address works again.

## Rehearse it

The nightly check proves the dump restores into a plain Postgres. It does not prove the steps above on Neon. Do them once on a quiet day, up to step 5, and write the date here:

- Rehearsed on Neon: _not yet_

## The job's credentials and the bucket's rules

Each of these is set up once, and redone the same way to rotate a credential. Each credential may do only what the job does (EVE-181).

The order matters:

1. **The `backup.yml` of EVE-181 is on `master` first.** The one before it prints production's row counts in the log.
2. Make the credentials and set the bucket's rules, below.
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
- **What a leak would give:** the database address reads all of production, and the R2 token for the backup bucket reads every stored dump and photo, and can overwrite or delete the backups. The photo token reads the photos. None of them can change production's database or the live photos, if they were made as described below.

So before adding the secrets, decide whether each collaborator may see all of production's data, and remove the ones who may not (Settings → Collaborators). When somebody with write access leaves, or a leak is suspected, rotate all of them: for the database `ALTER ROLE backup_reader PASSWORD '<new>'`, for R2 "Roll" both tokens, then update the secrets.

### The database: a role that may only read

The job reads production; it never writes. So `BACKUP_DATABASE_URL` is not the owner role's address. It is the address of a role made in SQL: a role made in Neon's console joins `neon_superuser`. In Neon's SQL Editor, on production's branch (`main`), run this as the role that runs the migrations (the owner). Run `CREATE ROLE` by itself first, then the rest: the editor does not take them together. Neon wants a password of at least 12 characters mixing lower case, upper case, digits and symbols; use a long random one.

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

### R2: two tokens, made on R2's own page

The job writes the backup bucket and only reads the photo bucket. A token made on R2's page gives one permission to every bucket it lists, so it takes two tokens. One that writes the backup and also reads the photos could overwrite or delete the live photos.

Both are made under Cloudflare → R2 → **Manage API tokens** → **Create User API token**, with no expiry (a token that expires stops the backup on that day):

| Token | Permission | Only this bucket | Its two values go into |
| --- | --- | --- | --- |
| `eve-backup` | Object Read & Write | the backup bucket | `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY` |
| `eve-photos-read` | Object Read only | the photo bucket | `BACKUP_MEDIA_ACCESS_KEY_ID`, `BACKUP_MEDIA_SECRET_ACCESS_KEY` |

Copy the **Access Key ID** and the **Secret Access Key** that the page shows once. The "Token value" beside them is not used here.

The photos need all three of `BACKUP_MEDIA_BUCKET` and the second token's two values. With none of them, the database is backed up, the photos are not, and every night's summary says so. With only some of them, the database is still backed up and the run fails, saying which names to check.

No one token can copy inside R2 this way, so the photos pass through GitHub's runner. Only the ones the backup lacks do, 200 at a time.

Not used: one token with two policies, made through Cloudflare's API. On 2026-12-31 Cloudflare refused a "Create Additional Tokens" token there (error 9109), and its new token page offers R2 for a whole account only.

### The bucket's lifecycle rules

Set these under R2 → the backup bucket → Settings → Object lifecycle rules:
- `db/`: delete after **35 days**.
- `monthly/`: delete after **400 days**.
- `deleted/`: delete after **400 days**. These are the photos the app no longer has. The privacy policy promises this date, so without the rule the promise is not kept.
- `failed/`: delete after **14 days**. Those files can quote client rows, and two weeks is enough to read them.

Optional: if the account offers R2 bucket locks, a 30-day lock on `db/` stops a leaked token from deleting the recent dumps. It matters because every collaborator can read the token. Do not lock `monthly/`, because every night overwrites it.
