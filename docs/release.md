# Releasing Eve

A checklist for one person taking a pull request to production. It was written on 2026-12-25 for EVE-20. The rules behind it are in `.claude/CLAUDE.md` (CI, migrations), the `shipping-a-round` and `live-data-changes` skills, and `docs/runbooks/restore.md`. Every command below was checked that day against `package.json`, `scripts/`, `.github/workflows/` and the GitHub API. ⚠ marks anything that could not be checked from the repo.

## 0. How a release works here

- **master is protected.** Changes arrive only by pull request. Five checks are required: `typecheck`, `lint`, `checks`, `build` and `isolation` (`.github/workflows/ci.yml`). The rule covers admins too, and force pushes are refused. No approving review is required. A PR does NOT need to be up to date with master before it merges ("strict" is off).
- **Vercel deploys master on merge.** Every push to master becomes a Production deployment of the Vercel project `eve` (region `fra1`, `vercel.json`), served at https://evestudio.co.il. Every PR branch gets a Preview deployment. Nothing needs to be pressed.
- **Deploying does NOT migrate.** Vercel runs `next build`, never `db:migrate`. Production's schema changes only when someone runs `npm run db:migrate:prod`.
- **Only Ravid migrates production**, with `npm run db:migrate:prod` (`scripts/db-migrate.ts`) in his own terminal. The script reads `PROD_DIRECT_URL` from `.env.local`. That is Neon's DIRECT host, never the `-pooler` one: a migration through the pooler hangs and prints no error. The script lists what is pending and asks you to type `prod`. Without a terminal it refuses.
- **A migration reaches production BEFORE the code that reads it.** Better Auth reads whole `users` rows. If the code declares a column the database lacks, every sign-in fails, not just the new feature (0031, `users.two_factor_enabled`). A missing table can do the same: in 0036 the auth plugin seeds `oauth_resources` when it starts. So the old code has to keep working on the new schema. A migration only adds things. A drop or a rename goes in a later release, after the code has stopped reading the column.

## 1. Before merging a PR

- [ ] CI is green: `gh pr checks <N>` shows all five jobs as `pass`. Vercel's own lines are not required checks.
- [ ] Find out whether it carries a migration: `gh pr diff <N> --name-only | grep '^drizzle/'`. A migration shows three files together: `drizzle/NNNN_<name>.sql`, `drizzle/meta/NNNN_snapshot.json` and `drizzle/meta/_journal.json`. If one of the three is missing, the PR is wrong. In a stack, check every PR below this one as well.
- [ ] Check whether the PR body names a production data step or a new environment variable. `shipping-a-round` puts the deploy order there.

### If it carries a migration

1. **Check that its number and time come next.** Run `git diff origin/master...origin/<branch> -- drizzle/meta/_journal.json` and compare it with the end of `git show origin/master:drizzle/meta/_journal.json`. The new entry's `idx` must be master's last `idx` + 1, and its `when` must be larger than every `when` on master. `db-migrate.ts` and drizzle treat an entry as pending only if it is NEWER than the newest one production has applied. An entry with an older `when` is skipped silently and never applied; that is how develop lost PR #6's 0031. If another migration has landed since the PR was made, regenerate the PR's migration on top of master: merge master in, delete the PR's three migration files, and run `npm run db:generate`. Never edit a migration number by hand.
2. **Take a backup.** ⚠ The nightly Backup run shows green, but its steps are skipped. Its log says "production was NOT backed up" because the `BACKUP_` secrets are missing (2026-12-25). Until it really runs, take a dump yourself: `pg_dump --format=custom --no-owner --no-privileges --schema=public --schema=drizzle --file backups/eve-<date>-before-NNNN.dump "<PROD_DIRECT_URL>"`. This needs the PostgreSQL 18 client tools, as in `restore.md`, and `backups/` is gitignored. Neon's own restore can also go back six hours. ⚠ That is the free plan's window; on Launch it is seven days.
3. **Run it from the PR branch's checkout.** Master does not have the migration files yet, and the main checkout is shared with other sessions, so use a worktree. Start in `c:\dev\EventDesigner`, in PowerShell:
   ```
   git fetch origin
   git worktree add .claude/worktrees/release-<N> origin/<branch>
   cd .claude/worktrees/release-<N>
   New-Item -ItemType Junction -Path node_modules -Target c:\dev\EventDesigner\node_modules
   cp c:\dev\EventDesigner\.env.local .
   npm run db:migrate:prod -- --status
   ```
   You should see `PRODUCTION — <host>` with no `-pooler` in the host, then `Pending (k):` listing exactly this PR's migration or migrations. If you see anything else, STOP:
   - `Up to date` means either this migration was already run, or production already has a NEWER migration and this one would be skipped (see step 1).
   - An extra entry means an earlier release skipped its migration.
4. Run `npm run db:migrate:prod` and type `prod`. You should see `PRODUCTION is up to date — <the count before + k> applied.` A failure exits non-zero and names what is still pending. Merge nothing until you understand it.
5. Delete the copied `.env.local` from the worktree (`rm .env.local`), because it holds production's secrets. Then merge (§2) soon: from now on, production runs the old code on the new schema.

### If it needs a production data step

A data step is a backfill or a move of rows. It comes as two things:
- a script under `scripts/` that does a dry run by default, writes only with `--apply`, and prints exactly what it will change;
- a runbook under `docs/runbooks/`, written like `restore.md` for whoever runs it: what it changes, the commands, how to check the result and how to undo it.

Ravid runs it in this order: backup, dry run, read the output, `--apply`, compare with the backup (the `live-data-changes` skill). The PR body says whether it runs before or after the merge. Until it has run, the task is not Done (§5).

### If it adds an environment variable

Set the variable in Vercel (Production) BEFORE the merge, then check it:
1. `npx vercel env pull .env.production.local --environment=production`
2. `npm run env:check -- --file .env.production.local --production` (`scripts/env-check.ts`). It prints variable names, never values, and exits 1 on an error.
3. Delete `.env.production.local`.

⚠ The Vercel CLI is not installed on this machine. Before `npx vercel` works, run `vercel login` and `vercel link` once. If you change a variable without changing any code, you have to redeploy before it takes effect.

### Staging fits here later (EVE-95, not built)

Once a staging environment exists, it goes here:
1. Migrate the Neon staging branch from the PR checkout.
2. Deploy the PR to the staging deployment that reads that branch.
3. Run the §3 smoke test there.
4. Only then migrate production.

Until EVE-95 is built there is no staging. A Vercel Preview is not staging. ⚠ Which database the Preview deployments read was not checked (there is no Vercel access from here), so do not sign in to a Preview and write data on the belief that it is a copy.

## 2. Merging

- **Use "Create a merge commit".** Every PR on master is a merge commit (`git log --first-parent origin/master`). Squash and rebase are enabled in the settings but never used. A squash rewrites the branch, and a PR stacked on it then carries the old commits a second time.
- **Merge a stack from the bottom up.** Each PR's base is the PR below it, and each body lists the merge order. The repo deletes a merged head branch, so GitHub retargets the next PR to master on its own. If the branch was kept, run `gh pr edit <next> --base master`.
- **A retarget does not re-run CI.** `ci.yml` runs only when a PR is opened, gets a push, or is reopened. If master has moved in the meantime, merge `origin/master` into the next branch, push, and wait for green. If the stack contains a migration, run it (§1) before the PR that carries it merges.
- **Two merges a few minutes apart can break master together.** Neither PR was tested with the other, because "strict" is off. Each push to master runs CI again, and a newer push cancels the older run (`cancel-in-progress`). So after a pair of merges, the run that finishes tests the combined state: `gh run list --branch master --event push --limit 2`. Running `npm run checks` in a master worktree gives the same answer sooner. If it is red, production is already serving it: fix it forward with a PR at once, or roll back (§4).

## 3. After the merge

1. **Check the deployment.** Run `gh api repos/Ravidi22/EventDesigner/commits/$(gh pr view <N> --json mergeCommit --jq .mergeCommit.oid)/status --jq '.statuses[] | select(.context=="Vercel") | .state'` and expect `success`. Or open Vercel, go to `ravidi22s-projects/eve`, then Deployments: the top Production row should be the merge commit, marked Ready. ⚠ Whether Vercel waits for master's CI before the deployment goes live was not checked, so treat the two as running in parallel.
2. **Check master's CI.** The run for the merge commit should be green (see §2).
3. **Check production's schema.** From a checkout of the new master (in a worktree, copy `.env.local` in and delete it afterwards), run `npm run db:migrate:prod -- --status` and expect `Up to date — nothing to apply.` If it lists anything, the code is live without its migration. Run the migration now (§1, from master).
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
6. **/halls.** The venue's plan opens with its walls and openings.
7. **/catalog.** The list loads. Open an item and check that its picture is there.
8. **A client link.** On `/scene`, take the link from the share panel (make a new one only on the test event). Open it in another private window, signed out. The 3D room should show, with no prices anywhere.
9. **The PR's own change.** Check whatever the PR changed, on its own screen.
10. **Errors.** In Vercel, open `eve`, then Logs, filtered to errors since the deployment. ⚠ This is the dashboard, which was not checked from here.

EVE-56 will automate part of this list. Until it does, run the whole list by hand at every release.

## 4. Rollback

- **Rolling back the app takes seconds.** In Vercel, open `eve` and click **Instant Rollback** on the Production Deployment tile. Pick the last good deployment and confirm. You can also go to Deployments, open the ⋮ menu and choose Instant Rollback, or use the CLI: `npx vercel rollback <deployment-url>`. ⚠ On the Hobby plan only the immediately previous deployment can be restored; on Pro, any earlier production one can. Which plan the team is on was not checked.
- **After a rollback, production stays rolled back.** Vercel turns off auto-assignment of the production domain, so later merges build but do NOT go live. Once a fix is merged, promote it: use **Manage** on the tile, or `npx vercel promote <deployment-url>`. Promoting turns auto-assignment back on. If you forget, the next release silently never ships.
- **A rollback does not undo:**
  - **a migration.** The schema stays as it is. There are no down migrations, because drizzle-kit writes forward only. The old code runs on the new schema, which is why §0 requires migrations the old code can survive. To reverse a migration, write a new one in a new PR.
  - **data** written in the meantime, by the release or by people. To bring data back, follow `docs/runbooks/restore.md`: restore beside production, never over it. If the damage is under six hours old, use Neon's own restore first.
  - **environment variables.** The restored deployment keeps the variables it was built with. A variable changed since then does not reach it.

## 5. Hygiene

- **Nothing should exist only on this disk.**
  - `git log --branches --not --remotes --oneline` lists commits that are on no remote.
  - `git worktree list`, then `git -C <path> status --short` for each worktree, finds uncommitted files.

  Push that work to a branch (as a draft PR if it is unfinished) or delete it on purpose. P1-2 found a commit and four files that existed nowhere else.
- **Worktrees.**
  - Other sessions work in `c:\dev\EventDesigner`, so never switch its branch.
  - Use one worktree per branch, under `.claude/worktrees/<topic>`, with `node_modules` as a junction and no `npm install` through it.
  - Copy `.env.local` in only for a run, and delete it afterwards.
  - After the merge, run `cmd /c rmdir .claude\worktrees\<topic>\node_modules` first. This removes the link only; never use `Remove-Item -Recurse` on a junction. Then run `git worktree remove .claude/worktrees/<topic>`, `git branch -d <branch>` and `git worktree prune`. `[gone]` in `git branch -vv` means GitHub deleted the branch on merge.
- **"Done" in Jira** means merged to master AND every part of the task's "Done when" met: production migrated, the data step run, and the smoke test passed. A merged task that is still waiting on any of these goes to **Stack**, assigned to Ravid, with a comment naming what is left (the `jira-eve-workflow` skill).

## Planned safeguards (not built)

- **EVE-95: staging.** A Neon staging branch and a deployment that reads it. It fits in at the staging step in §1.
- **EVE-164: a deploy guard** that would refuse a deploy while `drizzle/meta/_journal.json` is ahead of production. It is not decided yet. Until it exists, §1 is the only thing that keeps migrations ahead of the code.
- **EVE-56** will automate part of the §3 smoke test.
