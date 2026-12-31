# Scheduled jobs

Two jobs, each OFF until production has `CRON_SECRET` and its name in `CRON_JOBS`:

- **`erase-closed`** (EVE-53), the nightly erase of businesses their owner closed 30 days ago or more. The sections below are about it.
- **`client-messages`** (EVE-233), the automatic mails to studios' clients. Its own section is near the end.

`CRON_SECRET` is shared by every job and starts none by itself. `CRON_JOBS` names the jobs that run, separated by commas.

## What turning it on does

Every night, some time between 01:00 and 02:00 UTC (03:00 to 04:00 in Israel, an hour later in summer time):

- Each business past its 30 days is erased **for good**: events, drawings, catalog, clients, team accounts, files. Issued billing documents stay for the tax years, and so does a venue where other businesses have events.
- The FIRST night also takes every business whose 30 days ended before the job was on.
- Until the job reaches it, an owner can still reopen the business. Afterwards only a backup has it.

So a business goes on the first night after its 30 days: up to a day more than 30 days after closing. Write the privacy page's `retentionAfterClose` (lib/legal/facts.ts) with that in mind.

## Before turning it on

1. **The nightly backup must really run** (restore.md). A green Backup run is not proof: without its secrets it backs nothing up and still ends green. Look for a new file under `db/` in the backup bucket.
2. **See what is due.** This changes nothing: each erase is worked out and rolled back, and no file is touched. From the main checkout, in Git Bash (the script also wants the five `R2_` variables in the env file, or it refuses production):

   ```
   u="$(node -e "require('dotenv').config({path:['.env.local','.env'],quiet:true});process.stdout.write(process.env.PROD_DIRECT_URL||'')")"
   DATABASE_URL="$u" npm run accounts:erase-due -- --prod-ok
   unset u
   ```

   The first line it prints must say `database: PRODUCTION`. Never add `--yes` here.
   `nothing is due` means the first night will erase nothing. If a business is listed that should stay, reopen it first.

## Turning it on

1. Make a secret: `openssl rand -hex 32`. It must have 32 characters or more. Keep it out of chat, files and the repo.
2. Vercel → project `eve` → Settings → Environment Variables, **Production only**: `CRON_SECRET` (Sensitive; keep it if it is already there), and `CRON_JOBS` with `erase-closed` in it.
3. Redeploy production: a variable reaches only new deployments.
4. The next morning, open the job's log in Vercel (Settings → Cron Jobs). `[cron] erase-closed {"erased":[],…}` means it ran and nothing was due.

Vercel does not repeat a failed call and mails nobody about one. A missed or failed night is made up by the next one. Ids under `failed` two nights in a row need a look.

## Turning it off

Take `erase-closed` out of `CRON_JOBS` and redeploy. The timer goes on calling and gets a 404.

## The automatic client messages

`/api/cron/client-messages` runs once a day at 07:00 UTC (09:00 in Israel, 10:00 in summer time; on Vercel's free plan, any minute of that hour). It mails a studio's clients only where the studio's OWNER turned a message on in הגדרות › הודעות ללקוחות. With the job on and every switch off, it sends nothing.

Before turning it on: migration `0047` is on production, and mail works there (EVE-14). Try it on your own studio first, with an event whose client address is yours.

Turn it on as above, with `client-messages` in `CRON_JOBS` (`erase-closed,client-messages` when both run; naming this one does not start the other). The log line is `[cron] client-messages {"studios":…,"sent":…,"failed":…}`: counts, never an address. A failed mail is tried again the next day, for up to 5 days.

To stop it everywhere, take the name out and redeploy. An owner stops their own studio's with the switches.

## On another host

The job is a GET with `Authorization: Bearer <CRON_SECRET>`. Any timer that can send that will do, once a day.

On Cloudflare Workers (cloudflare-trial.md), if the app moves: add `"triggers": { "crons": ["0 1 * * *"] }` to `wrangler.jsonc`, and to `cloudflare/worker.ts` a `scheduled` handler that passes such a request to its own `fetch`. Set both variables with `wrangler secret put`, and take `crons` out of `vercel.json` in the same change. ⚠ Not tried. Never set either on the trial: its database is a copy of develop.
