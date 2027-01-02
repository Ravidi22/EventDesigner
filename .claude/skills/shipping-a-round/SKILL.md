---
name: shipping-a-round
description: Use when a round of work in this repo is built and needs to reach master — opening a pull request, stacking PRs, answering review comments, retargeting after a merge, or when a change includes a database migration that must reach production first.
---

# Shipping a round: branch → PR → review → merge

Master (`Ravidi22/EventDesigner`) is protected: a pull request and five green checks (`typecheck`, `lint`, `checks`, `build`, `isolation`), admins included. A sixth job, `e2e`, runs the browser flows (docs/runbooks/browser-tests.md): wait for it too. A round ends with a PR, never a push to master. **Ravid merges; you never do.**

## Before the PR

1. Work on a branch, `feat/<yyyy-mm-dd>-<topic>` (or `fix/…`, `chore/…`). For parallel work, use a worktree under `.claude/worktrees/<topic>`. A worktree has no `.env.local`: copy it in for a run, then delete it.
2. Commit at the end of each round (one round = one commit or a few), with messages that say what changed and why.
3. Run locally: `npm run typecheck`, `npm run lint`, `npm run checks` (or `npm run checks <part-of-a-name>`), plus every `check:*` and `db:verify:*` the change touches. `db:verify:*` scripts refuse a non-local database — use the `local-postgres` skill.
4. A new server action needs a case in `lib/db/isolation/cases/` and a row in `lib/mcp/coverage.ts` (so does a new drawing action): the MCP tool that does it, why it is not for an AI, or a gap with a Jira key. A new table needs its entry in `lib/account/tables.ts`. A new client-facing folder goes on `CLIENT_FACING` in `lib/suppliers/cost-boundary.ts`.
5. UI changes: look at them headless (the `headless-browser-check` skill) and say which screens you saw.
6. A change to how the 3D looks, or how fast it draws: its line in `docs/3d-improvements.md`, in this PR (`.claude/rules/scene-fidelity.md`). If it also changes a supplier's seed rows, say in the body that the live rows need a one-off update.
7. Ask before pushing — pushing and opening a PR are outward-facing.

## The PR

- Body: what changed and why, every decision (DECIDE) taken, what was verified and how, what is deliberately NOT done, and the deploy order.
- **Migration in the PR:** say plainly that migration `NNNN` must reach production BEFORE merging (Ravid runs `npm run db:migrate:prod`). Better Auth reads whole `users` rows, so a code-first deploy of a `users` column breaks sign-in.
- Stacked PRs: base each on the previous branch. CI runs on `pull_request` for every base. List the merge order in each body.
- Update Jira (the `jira-eve-workflow` skill): a comment with the PR link, assigned to Ravid while it waits on his merge.

## Review comments

When asked to "pull the comments and fix them":
- Read every inline thread (`gh api repos/Ravidi22/EventDesigner/pulls/N/comments`).
- Fix each valid one, with a failing check first where it is a bug (`superpowers:receiving-code-review`).
- Reply on EVERY thread: what was fixed and in which commit, or a reasoned pushback. Write reply bodies to a file and send with `gh api …/pulls/N/comments/<id>/replies -F body=@file` — backticks inside a bash string get command-substituted.
- Add a "Review round" section to the PR body.

## After a merge

- The release checklist (deployment, both schemas, smoke test, rollback) is `docs/release.md`.
- If the merged head branch was not deleted, GitHub does not retarget the next stacked PR: `gh pr edit <next> --base master`. Deleting each merged head branch makes the next PR retarget itself.
- Move Jira tasks to Done only now.
- Two PRs merged minutes apart can break master together (a shared check). Re-run `npm run typecheck && npm run lint && npm run checks` on master after a merge pair (`checks` alone skips the type errors that usually do it); master's CI run is the answer.

## Gotchas

- The agent docs are `.claude/CLAUDE.md` (plus `.claude/PRODUCT.md`, `.claude/DESIGN.md`); there is no AGENTS.md. `next.config.ts` turns off `next dev`'s AGENTS.md writer — a root AGENTS.md is stray, delete it (`check:context-budget` fails on it).
- Local `npm run build` can fail on `next/font/google` downloads. CI is the gate for the build.
- Git Bash grep miscounts CRLF; the repo is LF (`.gitattributes eol=lf`).
- If `git fetch` fails with "bad object" on `refs/remotes/origin/HEAD`, delete that file and run `git remote set-head origin master`.
