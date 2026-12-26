---
name: shipping-a-round
description: Use when a round of work in this repo is built and needs to reach develop or master — opening a pull request, making a release or a hotfix, stacking PRs, answering review comments, retargeting after a merge, or when a change includes a database migration that must reach production first.
---

# Shipping a round: branch → PR → review → merge

**Work goes into `develop`; `master` is production and takes only numbered versions** (decided with Ravid 2026-12-26; the whole flow is `docs/release.md` §0). Both branches of `Ravidi22/EventDesigner` are protected: a pull request and five green checks (`typecheck`, `lint`, `checks`, `build`, `isolation`), admins included.

| PR | Base | Who merges |
| --- | --- | --- |
| A round: `feat/…`, `fix/…`, `chore/…` | `develop` | You, when all five checks are green and every review comment is answered. **Ravid** if it touches `drizzle/` |
| `release/vX.Y.0`, `hotfix/<topic>` | `master` | **Ravid, always** |
| `master` → `develop`, after either | `develop` | You |

GitHub's default branch is `master`, so ALWAYS name the base: `develop`. Start work from `origin/develop`, not from the checkout's default. Merge with a merge commit, never a squash.

## Before the PR

1. Work on a branch, `feat/<yyyy-mm-dd>-<topic>` (or `fix/…`, `chore/…`). For parallel work, use a worktree under `.claude/worktrees/<topic>`. A worktree has no `.env.local`: copy it in for a run, then delete it.
2. Commit at the end of each round (one round = one commit or a few), with messages that say what changed and why.
3. Run locally: `npm run typecheck`, `npm run lint`, `npm run checks` (or `npm run checks <part-of-a-name>`), plus every `check:*` and `db:verify:*` the change touches. `db:verify:*` scripts refuse a non-local database — use the `local-postgres` skill.
4. A new server action needs a case in `lib/db/isolation/cases/`. A new table needs its entry in `lib/account/tables.ts`. A new client-facing folder goes on `CLIENT_FACING` in `lib/suppliers/cost-boundary.ts`.
5. UI changes: look at them headless (the `headless-browser-check` skill) and say which screens you saw.
6. Ask before pushing — pushing and opening a PR are outward-facing.

## The PR

- Body: what changed and why, every decision (DECIDE) taken, what was verified and how, what is deliberately NOT done, and the deploy order.
- **Migration in the PR:** say plainly that migration `NNNN` must reach the develop database BEFORE merging into `develop`, and production BEFORE the release that carries it merges (Ravid runs `npm run db:migrate:prod`). Better Auth reads whole `users` rows, so a code-first deploy of a `users` column breaks sign-in.
- Stacked PRs: base each on the previous branch. CI runs on `pull_request` for every base. List the merge order in each body.
- Update Jira (the `jira-eve-workflow` skill): a comment with the PR link, assigned to Ravid if it waits on his merge.
- A push to a PR makes no Vercel deployment. If the change must be clicked through before it merges, name the branch `preview/<topic>`; `vercel.json` lets only `master`, `develop` and `preview/…` deploy, because the plan allows 100 deployments a day.

## Review comments

When asked to "pull the comments and fix them":
- Read every inline thread (`gh api repos/Ravidi22/EventDesigner/pulls/N/comments`).
- Fix each valid one, with a failing check first where it is a bug (`superpowers:receiving-code-review`).
- Reply on EVERY thread: what was fixed and in which commit, or a reasoned pushback. Write reply bodies to a file and send with `gh api …/pulls/N/comments/<id>/replies -F body=@file` — backticks inside a bash string get command-substituted.
- Add a "Review round" section to the PR body.

## After a merge

- A release starts when Ravid says so: "Making a release" in `docs/release.md`, which also holds the hotfix steps, the checklist (both schemas, smoke test) and the rollback.
- If the merged head branch was not deleted, GitHub does not retarget the next stacked PR: `gh pr edit <next> --base develop`. Deleting each merged head branch makes the next PR retarget itself.
- Move Jira tasks to Done only now.
- Two PRs merged minutes apart can break develop together (a shared check). Re-run `npm run typecheck && npm run lint && npm run checks` on develop after a merge pair (`checks` alone skips the type errors that usually do it); develop's CI run is the answer, and no release is cut while it is red.

## Gotchas

- The agent docs are `.claude/CLAUDE.md` (plus `.claude/PRODUCT.md`, `.claude/DESIGN.md`); there is no AGENTS.md. `next.config.ts` turns off `next dev`'s AGENTS.md writer — a root AGENTS.md is stray, delete it (`check:context-budget` fails on it).
- Local `npm run build` can fail on `next/font/google` downloads. CI is the gate for the build.
- Git Bash grep miscounts CRLF; the repo is LF (`.gitattributes eol=lf`).
- If `git fetch` fails with "bad object" on `refs/remotes/origin/HEAD`, delete that file and run `git remote set-head origin master`.
