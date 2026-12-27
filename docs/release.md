# Releasing Eve

A checklist for one person taking a pull request to production. It was written on 2026-12-25 for EVE-20. The rules behind it are in `.claude/CLAUDE.md` (CI, migrations), the `shipping-a-round` and `live-data-changes` skills, and `docs/runbooks/restore.md`. Every command below was checked that day against `package.json`, `scripts/`, `.github/workflows/` and the GitHub API. ⚠ marks anything that could not be checked from the repo.

**Every command is for Git Bash**, as in `docs/runbooks/2026-12-25-production-data-steps.md`. Windows PowerShell 5.1 breaks three of them: `grep`, the quotes inside `--jq`, and `curl`, which there is `Invoke-WebRequest`.

## 0. How a release works here

- **master is protected.** Changes arrive only by pull request. Five checks are required: `typecheck`, `lint`, `checks`, `build` and `isolation` (`.github/workflows/ci.yml`). The rule covers admins too, and force pushes are refused. No approving review is required. A PR does NOT need to be up to date with master before it merges ("strict" is off).
- **Vercel deploys master on merge.** Every push to master becomes a Production deployment of the Vercel project `eve` (region `fra1`, `vercel.json`), served at https://evestudio.co.il. Every PR branch gets a Preview deployment, and Previews run on the **develop** database (`docs/decisions/ai-connections.md`). Nothing needs to be pressed.
- **Deploying does NOT migrate.** Vercel runs `npm run build` (the deploy guard below, then `next build`), never `db:migrate`. A database's schema changes only when someone runs a migration against it: `npm run db:migrate:prod` for production, `npm run db:migrate` for develop.
- **Only Ravid migrates production**, with `npm run db:migrate:prod` (`scripts/db-migrate.ts`) in his own terminal. The script reads `PROD_DIRECT_URL` from `.env.local`. That is Neon's DIRECT host, never the `-pooler` one: a migration through the pooler hangs and prints no error. The script lists what is pending and asks you to type `prod`. Without a terminal it refuses.
- **A migration reaches production BEFORE the code that reads it.** Better Auth reads whole `users` rows. If the code declares a column the database lacks, every sign-in fails, not just the new feature (0031, `users.two_factor_enabled`). A missing table can do the same: in 0036 the auth plugin seeds `oauth_resources` when it starts. So the old code has to keep working on the new schema. A migration adds tables, or columns that are nullable or have a DEFAULT. A `NOT NULL` column without a default breaks the old code's inserts, both between the migration and the merge and after a rollback. A drop or a rename goes in a later release, after the code has stopped reading the column.
- **The production build checks that order (EVE-164).** `npm run build` runs `scripts/deploy-guard.ts` before `next build`. On a Vercel Production build only, it reads production's `drizzle.__drizzle_migrations` through a read-only role (`DEPLOY_GUARD_DATABASE_URL`, in Vercel's Production environment only) and fails the build when the journal names a migration production lacks. The site keeps serving the previous deployment. Preview, CI and local builds skip it with one line. It is a net, not the procedure: it stops the DEPLOY after the merge, never the merge, so §1 still comes first. Its long form is `docs/decisions/platform.md`.

## 1. Before merging a PR

- [ ] CI is green: `gh pr checks <N>` shows all five jobs as `pass`. Vercel's own lines are not required checks. A migration PR also shows `backup`, the dump rehearsal. It is not required, but if it is red, a dump of the new schema does not restore, so do not migrate.
- [ ] Find out whether it carries a migration: `gh pr diff <N> --name-only | grep '^drizzle/'`. A migration adds two files of its own, `drizzle/NNNN_<name>.sql` and `drizzle/meta/NNNN_snapshot.json`, and one entry in the shared `drizzle/meta/_journal.json`. If any of the three is missing, the PR is wrong. In a stack, check every PR below this one as well.
- [ ] Check whether the PR body names a production data step or a new environment variable. `shipping-a-round` puts the deploy order there.

### If it carries a migration

1. **Check that its number and time come next.** Run `git diff origin/master...origin/<branch> -- drizzle/meta/_journal.json` and compare it with the end of `git show origin/master:drizzle/meta/_journal.json`. The new entry's `idx` must be master's last `idx` + 1, and its `when` must be larger than every `when` on master. `db-migrate.ts` and drizzle treat an entry as pending only if it is NEWER than the newest one the database has applied. An entry with an older `when` is skipped silently and never applied; that is how develop lost PR #6's 0031.

   If another migration has landed since the PR was made, regenerate:
   1. Merge master in, then take master's whole meta folder: `git checkout origin/master -- drizzle/meta/`. That brings master's journal and master's snapshot, which has the same `NNNN` name as the PR's (an add/add conflict). Never delete that snapshot: it is master's, and without it `db:generate` diffs against an older one and repeats master's DDL.
   2. Move the PR's `.sql` out of `drizzle/`. `git diff --name-status origin/master -- drizzle/` should then print nothing: `drizzle/` is exactly master's. Mid-merge, `git status` still lists files, because it compares with the PR branch.
   3. Run `npm run db:generate`.
   4. Copy every hand-written line from the old `.sql` into the new one. `db:generate` writes only the schema diff, and lines written by hand are dropped: 0027's data `UPDATE`s, the trigger 0041 re-creates, and 0039's `IF NOT EXISTS`.
   5. If the old migration has already run on develop or production, make the new one a no-op there (`IF NOT EXISTS` and the like, as in 0039).

   Once a migration is on master and on production, never regenerate or edit it. Fix forward with a new migration.
2. **Take a backup.** ⚠ The nightly Backup run shows green, but its steps are skipped. Its log says "production was NOT backed up" because the `BACKUP_` secrets are missing (2026-12-25). Until it really runs, take a dump yourself, from the main checkout:
   ```
   cd /c/dev/EventDesigner
   mkdir -p backups
   u="$(node -e "require('dotenv').config({path:'.env.local',quiet:true});process.stdout.write(process.env.PROD_DIRECT_URL||'')")"
   if [ -n "$u" ]; then pg_dump --format=custom --no-owner --no-privileges --schema=public --schema=drizzle --file c:/dev/EventDesigner/backups/eve-<date>-before-NNNN.dump "$u"; else echo "PROD_DIRECT_URL is not set"; fi
   unset u
   ls -l c:/dev/EventDesigner/backups/eve-<date>-before-NNNN.dump
   ```
   A successful dump prints nothing, so the `ls -l` is the proof: the file is there, and it is not tiny.
   - The address is read from `.env.local`, so no command you type holds the password, and neither does the shell's history.
   - Write to the main checkout's `backups/`, which is gitignored, and never to a worktree's: `git worktree remove` deletes an ignored `backups/` without a word.
   - `restore.md` restores this dump. `scripts/backup-db.ts` writes the rows as JSON, which is only for comparing rows after a data step; it cannot be restored.
   - ⚠ `pg_dump` is not installed on this machine. You need the PostgreSQL 18 client tools (`restore.md`, "You need"). If `pg_dump` is not found afterwards, use `"/c/Program Files/PostgreSQL/18/bin/pg_dump"` (the installer's default folder).
   - Neon's own restore can also go back six hours. ⚠ That is the free plan's window (`backup.yml`); on Launch it is seven days.
3. **Run it from the PR branch's checkout.** Master does not have the migration files yet, and the main checkout is shared with other sessions, so use a worktree:
   ```
   cd /c/dev/EventDesigner
   git fetch origin
   git worktree add .claude/worktrees/release-<N> origin/<branch>
   cd .claude/worktrees/release-<N>
   MSYS_NO_PATHCONV=1 cmd /c mklink /J node_modules 'c:\dev\EventDesigner\node_modules'
   cp /c/dev/EventDesigner/.env.local .
   npm run db:migrate:prod -- --status
   ```
   You should see `PRODUCTION — <host>` with no `-pooler` in the host, then `Pending (k):` listing exactly this PR's migration or migrations. If you see anything else, STOP:
   - `Up to date` means this migration was already run.
   - `Never applied, and drizzle-kit migrate will SKIP them` (exit 1) names a migration whose `when` is older than production's newest. As it stands it will never be applied. If it is this PR's own migration, regenerate it (step 1). If it is already on master, it is the data step in §4, "When the deploy guard stops a production build".
   - `Already applied under an older when` (exit 1, nothing applied) means production ran this migration from the branch before it was renumbered: §4 again.
   - An extra entry means an earlier release skipped its migration.
4. **Migrate production.** Run `npm run db:migrate:prod` and type `prod`. Run this one command from PowerShell or Windows Terminal, in the worktree's folder. In Git Bash's own window Node may get no terminal, and the script then refuses and suggests `--yes`. Never add `--yes`. ⚠ That refusal was not reproduced here. You should see `PRODUCTION is up to date — <the count before + k> applied.` There are two ways it can fail:
   - `drizzle-kit migrate failed (exit N)`: drizzle runs the whole batch in one transaction, so production is unchanged. Run `--status` again, and merge nothing until you understand it. If it says "already exists", the migration ran before under another `when`: §4, "When the deploy guard stops a production build".
   - `Still pending after the run: …`: the run finished but did not apply everything. Treat it the same way.
5. **Migrate develop**, from the same worktree. Previews and every local `npm run dev` run on develop, which is the real studio. Run `npx tsx scripts/db-migrate.ts --status`, and if it lists anything, `npm run db:migrate`. Develop also takes migrations from feature branches while they are built, so there a branch's newer `when` can leave this one skipped (step 1's rule, and how develop lost #6's 0031). Since EVE-164 the script names a skipped entry (`Never applied, and drizzle-kit migrate will SKIP them`, exit 1) instead of saying `Up to date`.
6. Delete the copied `.env.local` from the worktree (`rm .env.local`), because it holds production's secrets. Then merge (§2) soon: from now on, production runs the old code on the new schema.

**If a migration reaches master before production has it, the production build stops (EVE-164).** The Vercel Production build fails in its first seconds, before `next build`, and the previous deployment stays live. Its build log reads:

```
deploy guard: production build - checking 43 migrations in drizzle/meta/_journal.json against the production database
deploy guard: STOP - the production database lacks 1 of the 43 migrations this build's code expects:
  0042_<name>  (when 2026-12-24 10:00)
Run `npm run db:migrate:prod` from this commit's checkout, then redeploy this deployment in Vercel.
The build is refused so that no code reading a table or column production lacks goes live (EVE-164).
```

A tag followed by `- and drizzle-kit migrate will SKIP it` is step 1's out-of-order case, which `db:migrate:prod` cannot apply. What to do in either case is in §4, "When the deploy guard stops a production build". The log never names the database's host: it says "the production database".

### If it needs a production data step

A data step is a backfill or a move of rows. It comes as two things:
- a script under `scripts/` that does a dry run by default, writes only with `--apply`, and prints exactly what it will change;
- a runbook under `docs/runbooks/` for whoever runs it: what it changes, the commands, how to check the result and how to undo it. `docs/runbooks/2026-12-25-production-data-steps.md` is the model.

Ravid runs it in this order: backup, dry run, read the output, `--apply`, compare with the backup (the `live-data-changes` skill). The PR body says whether it runs before or after the merge. Until it has run, the task is not Done (§5).

### If it adds an environment variable

Set the variable in Vercel (Production) BEFORE the merge, then check it:
1. Once: `npx vercel login`, then `npx vercel link` in the main checkout (`.vercel/` is gitignored). ⚠ The Vercel CLI is not installed on this machine, and these commands were not run.
2. `npx vercel env ls --environment production` shows that the name exists in Production.
3. To check the values: `npx vercel env pull ~/eve-prod.env --environment=production`, then `npm run env:check -- --file ~/eve-prod.env --production`, then `rm ~/eve-prod.env`. Pull outside any checkout: `next build` reads `.env.production.local` before `.env.local`, and the main checkout is shared. `env:check` prints names, never values, and exits 1 on an error.
4. Production variables are of type Secret by default, and the pull cannot return a Secret's value, so it writes a placeholder instead. For a Secret, the pull proves only that the name exists, and `env:check` can judge only the Config variables. ⚠ Which of Eve's variables are Secrets was not checked.

If you change a variable without changing any code, you have to redeploy before it takes effect.

### Staging fits here later (EVE-95, not built)

Once a staging environment exists, it goes here:
1. Migrate the Neon staging branch from the PR checkout.
2. Deploy the PR to the staging deployment that reads that branch.
3. Run the §3 smoke test there.
4. Only then migrate production.

Until EVE-95 is built there is no staging. A Vercel Preview is not staging: it runs on develop, which is Ravid's real studio, not a copy. Anything you write on a Preview lands there.

## 2. Merging

- **Use "Create a merge commit".** Every PR on master is a merge commit (`git log --first-parent origin/master`). Squash and rebase are enabled in the settings but never used. A squash rewrites the branch, and a PR stacked on it then carries the old commits a second time.
- **Merge a stack from the bottom up.** Each PR's base is the PR below it, and each body lists the merge order. The repo deletes a merged head branch, so GitHub retargets the next PR to master on its own. If the branch was kept, run `gh pr edit <next> --base master`.
- **A retarget does not re-run CI.** `ci.yml` runs only when a PR is opened, gets a push, or is reopened. If master has moved in the meantime, merge `origin/master` into the next branch, push, and wait for green. If the stack contains a migration, run it (§1) before the PR that carries it merges.
- **Two merges a few minutes apart can break master together.** Neither PR was tested with the other, because "strict" is off. Each push to master runs CI again, and a newer push cancels the older run (`cancel-in-progress`). So after a pair of merges, the run that finishes tests the combined state: `gh run list --branch master --event push --limit 2`. That run is the answer.
- For an earlier answer, run `npm run typecheck && npm run lint && npm run checks` in a master worktree. `checks` alone runs only the `check:*` scripts, and two PRs usually break master together with a type error. If master's run is red, production is already serving the change: fix it forward with a PR at once, or roll back (§4).

## 3. After the merge

1. **Check the deployment.** In Vercel, open `ravidi22s-projects/eve`. The Production Deployment tile must show this merge commit as current, with no rolled-back state and no **Manage** button. That is the check that counts. If the tile still shows the previous commit and the new deployment is in Error, open its build log: a `deploy guard: STOP` line is §4, "When the deploy guard stops a production build".

   The commit status, `gh api repos/Ravidi22/EventDesigner/commits/$(gh pr view <N> --json mergeCommit --jq .mergeCommit.oid)/status --jq '.statuses[] | select(.context=="Vercel") | .state'`, says only that the build finished. It reads `success` even while a rollback keeps an older deployment live. ⚠ Whether Vercel waits for master's CI before going live was not checked, so treat the two as running in parallel. The tile was checked against Vercel's docs, not here.
2. **Check master's CI.** The run for the merge commit should be green (see §2).
3. **Check both schemas**, from a checkout of the new master. Run `git fetch origin` first, in whichever checkout you use. Without it the local `origin/master` is stale, and the stale journal makes `--status` say `Up to date` while production lacks the migration.
   - **The main checkout** will do only if `git status -sb` says `## master...origin/master` with nothing behind, AND `git status --short drizzle/` prints nothing (other sessions edit this checkout). Never switch its branch.
   - **Otherwise use a worktree:** in the release worktree, `git checkout --detach origin/master`, then copy `.env.local` in, and delete it afterwards.

   Then:
   - `npm run db:migrate:prod -- --status` should say `Up to date — nothing to apply.`
   - `npx tsx scripts/db-migrate.ts --status` should say the same for develop. A skipped entry is named there, with exit 1 (see §1 step 5).

   If production lists anything, the code is live without its migration: run it now (§1, from master). If develop lists anything, run `npm run db:migrate`.
4. **Check health.** `curl -s https://evestudio.co.il/api/health` should return `{"status":"ok","db":"ok",…}`. A 503 with `"db":"down"` means the app cannot reach Neon.
5. **Run the smoke test** below.
6. **Update Jira** (see §5).

### Smoke test (about 10 minutes, on production)

Sign in as yourself and work in a **test event in your own studio**. ⚠ Keep one on production for this; whether one exists was not checked. Never use a customer's event: making a new 3D link cancels the old one, and issuing a quote or exporting seals a version.

1. **Sign in.** Open https://evestudio.co.il/login in a private window (with two-step on, you land on `/login/code`). A missing `users` column breaks this step first.
2. **Dashboard.** At `/dashboard`, the events and today's card load. Open the test event's drawer.
3. **Studio.** Click סטודיו in the drawer to reach `/studio`. The plan draws and the catalog rail fills. Move a table, wait for the save, then press Ctrl+Z.
4. **The 3D room.** Click תלת־ממד in the drawer to reach `/scene`. The room builds and the camera turns.
5. **Outputs and the quote.** Click פלטים in the drawer to reach `/outputs`. The placement map and the quote render. Do not issue the quote or export anything.
6. **/halls.** Open the test event's venue, which your studio owns. Its plan should open with walls and openings. Look only and don't drag anything: /halls autosaves, and every business sees every venue.
7. **/catalog and an upload.** The list loads. Open a test item of your own and click its picture tile: the dashed box with a + picture icon, or the current picture if it has one. Choose a picture. It should appear once uploaded. If it fails, suspect an R2 variable or the CSP (`lib/security/headers.ts`).
8. **A client link.** On `/scene`, take the link from the share panel (make a new one only on the test event). Open it in another private window, signed out. The 3D room should show, with no prices anywhere.
9. **The PR's own change.** Check whatever the PR changed, on its own screen.
10. **Errors.** In Vercel, open `eve`, then Logs, filtered to errors since the deployment. ⚠ This is the dashboard, which was not checked from here.

EVE-56 will automate part of this list. Until it does, run the whole list by hand at every release.

## 4. Rollback

- **Rolling back the app takes seconds.** In Vercel, open `eve` and click **Instant Rollback** on the Production Deployment tile. Pick the last good deployment and confirm. You can also go to Deployments, open the ⋮ menu and choose Instant Rollback, or use the CLI: `npx vercel rollback <deployment-url>`. ⚠ On the Hobby plan only the immediately previous deployment can be restored; on Pro, any earlier production one can. Which plan the team is on was not checked.
- **After a rollback, production stays rolled back.** Vercel turns off auto-assignment of the production domain, so later merges build but do NOT go live. Once a fix is merged, promote it: use **Manage** on the tile, or `npx vercel promote <deployment-url>`. Promoting turns auto-assignment back on. If you forget, the next release silently never ships, and §3 step 1 is what catches it.
- **A rollback does not undo:**
  - **a migration.** The schema stays as it is. There are no down migrations, because drizzle-kit writes forward only. The old code runs on the new schema, which is why §0 requires migrations the old code can survive. To reverse a migration, write a new one in a new PR.
  - **data** written in the meantime, by the release or by people. To bring data back, restore the dump from §1 step 2 (follow `docs/runbooks/restore.md`, beside production, never over it), or, if the damage is under six hours old, use Neon's own restore. There is no nightly dump to fall back on yet (see §1 step 2).
  - **environment variables.** The restored deployment keeps the variables it was built with. A variable changed since then does not reach it.

### When the deploy guard stops a production build

Nothing is down: a refused build never goes live, and the previous deployment keeps serving. No rollback is needed. Read the `deploy guard: STOP` line in the build log:

- **A tag with nothing after it:** production lacks that migration. Run §1 steps 2 to 4 from a worktree of `origin/master` (the merge put the migration there), then in Vercel open the failed deployment, ⋮ menu, **Redeploy**. Nothing re-triggers it on its own, and every later merge fails the same way until production is migrated.
- **A tag with `- and drizzle-kit migrate will SKIP it`:** `db:migrate:prod` cannot apply it, and says so with exit 1. Do NOT regenerate it now that it is on master: the snapshots after it already hold its change (`db:generate` writes nothing), and removing a middle entry breaks every fresh database for the migrations after it. Do what drizzle would have done, as a production data step (§1 "If it needs a production data step"):
  1. Take the backup (§1 step 2).
  2. Ravid runs, in ONE transaction, the statements of its `.sql` file, then `INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('<sha256 of the file>', <its when>);`. The exact SQL and the hash command are in `docs/decisions/platform.md`.
  3. `npm run db:migrate:prod -- --status` must say `Up to date`. Then Redeploy.

  (Before a merge, the same message from `--status` means regenerate: §1 step 3.)
- **A tag with nothing after it, and below it `The database also holds N migration(s) the journal does not name`:** still the first case. The unknown rows are usually a branch's migration applied before its merge, so run `db:migrate:prod`. If that run fails with "already exists" (one transaction: nothing changed), see the "already exists" bullet below.
- **A tag with `- ALREADY APPLIED under an older when`:** an unknown row carries this migration's own hash. Production ran it from the branch, then the branch was renumbered. Do NOT run `db:migrate:prod` from that commit: its statements already ran, a second run fails, and the script refuses anyway.
  - **First, if the log says `Apply <tag> FIRST, before any UPDATE`:** a slip older than the new `when` is listed too. The UPDATE below would make the new `when` the newest, and drizzle-kit would then skip the slip for good. So apply it first: `db:migrate:prod` from a checkout whose journal holds it but not the renumbered one (the commit that merged it: `git log --first-parent --diff-filter=A --format=%h origin/master -- drizzle/<tag>.sql`), or its SQL and its row by hand as a data step (`docs/decisions/platform.md`).
  - **Then** move the renumbered row to its new `when`, as a data step, in one statement. The log line gives both numbers:
    `UPDATE drizzle.__drizzle_migrations SET created_at = <its new when>, hash = '<sha256 of the file on master>' WHERE created_at = <the row's created_at>;`
    It must say `UPDATE 1`. Then `--status`, then `db:migrate:prod` for anything still pending (only ones newer than the new `when` can be), then Redeploy.
- **`db:migrate:prod` failed with "already exists":** a migration the guard listed as merely missing ran before under another `when` with different SQL, so no hash matched. Its old row is among the unknown rows the log lists by `created_at`. As a data step, in one transaction: run only the part of master's file that never ran, then the same `UPDATE` (the new `when`, master's hash). See `docs/decisions/platform.md`.
- **`have no created_at`:** a row was inserted by hand without one. drizzle would read it as the newest and run every migration again, and `db:migrate:prod` refuses until it is fixed. Give it the `when` of the migration it records (its hash says which), as a data step, then Redeploy.
- **`DEPLOY_GUARD_DATABASE_URL is not set`, `asks for sslmode=...`, `DATABASE_URL is not set in this build`, `name different endpoints`, `names more than one host`, `the role or its password was refused`, `the role may not read ...`, `the server's TLS certificate is not trusted`, or `no answer from the production database within 15 s`:** the variable, the role or the endpoint is wrong. Fix it as `docs/decisions/platform.md` describes. Try the new value with the dry run on your machine first, from a checkout that has the guard: `npm run deploy-guard:dry-run -- --env-local C:\dev\EventDesigner\.env.local` asks for the value without showing it, reads production once, and ends `PASS - exit 0` or `STOP - exit 1`. Then Redeploy, since a changed variable takes effect only on a new build.
- **`VERCEL is set but VERCEL_ENV is not`:** the project hides its system variables. Turn on "Automatically expose System Environment Variables" (Project > Settings > Environment Variables), then Redeploy.

**Never get past the guard** by removing the variable (the build then fails closed anyway), by editing the `build` script, or by typing a Build Command in Vercel's settings. Each of them lets the next unmigrated release go live. There is deliberately no switch that skips it: if the role or Neon is broken, fix the role.

## 5. Hygiene

- **Nothing should exist only on this disk.**
  - `git log --branches --not --remotes --oneline` lists commits that are on no remote.
  - `git worktree list`, then `git -C <path> status --short` for each worktree, finds uncommitted files.

  Push that work to a branch (as a draft PR if it is unfinished) or delete it on purpose. P1-2 found a commit and four files that existed nowhere else.
- **Worktrees.**
  - Other sessions work in `c:\dev\EventDesigner`, so never switch its branch.
  - Use one worktree per branch, under `.claude/worktrees/<topic>`, with `node_modules` as a junction and no `npm install` through it.
  - Copy `.env.local` in only for a run, and delete it afterwards.
  - After the merge, from the main checkout:
    1. `MSYS_NO_PATHCONV=1 cmd /c rmdir '.claude\worktrees\<topic>\node_modules'`. This removes the link only; never delete a junction recursively.
    2. `git worktree remove .claude/worktrees/<topic>`
    3. `git branch -d <branch>`
    4. `git worktree prune`

    `[gone]` in `git branch -vv` means GitHub deleted the branch on merge.
- **"Done" in Jira** means merged to master AND every part of the task's "Done when" met: both databases migrated, the data step run, and the smoke test passed. A merged task that is still waiting on any of these goes to **Stack**, assigned to Ravid, with a comment naming what is left (the `jira-eve-workflow` skill).

## Planned safeguards (not built)

- **EVE-95: staging.** A Neon staging branch and a deployment that reads it. It fits in at the staging step in §1.
- **EVE-56** will automate part of the §3 smoke test.
- **The `BACKUP_` secrets (EVE-13)** would turn the nightly dump on. Until they are set, the §1 step 2 dump is the only one there is.
