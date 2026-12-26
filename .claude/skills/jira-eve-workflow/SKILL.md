---
name: jira-eve-workflow
description: Use when starting, finishing, parking or handing off work tracked in Jira project EVE (keys like EVE-22, GL-3, the production-readiness or go-live epics), when a commit or PR closes a Jira task, or when the user asks to update, comment on, assign or create Jira issues for this app.
---

# Keeping Jira (project EVE) current

Ravid tracks production readiness and go-live in Jira project **EVE**. Jira must say what the code says: a status change and a comment follow every commit, PR and merge that touches a task.

## The site

| | |
| --- | --- |
| Site | `atlasdevs324` (Atlassian MCP) |
| cloudId | `fdcd0f15-4476-41ed-8cb8-c3275620eb08` — pass it top-level on every call |
| Ravid's accountId | `712020:fa8b9db9-afbd-40cb-bd64-4cf79ff95273` |
| Epics | **EVE-1** platform (security, legal, infrastructure) · **EVE-86** go-live environment (GL-1…GL-15 = EVE-87…EVE-101) · other epics are the visitor / studio / supplier / venue / client / operator lists |
| Source of the tasks | `docs/qa/2026-11-27-production-readiness.md` (the audit; ids like P0-9, P2-24) |

## Statuses

Each status answers "whose move is it?" (decided with Ravid 2026-12-16), so the board's In Progress count is only what is being built right now.

| Status | Means | Transition id |
| --- | --- | --- |
| **To Do** | Not started | `11` |
| **In Progress** | Being built now, no PR yet | `21` |
| **In Review** | A PR is open and waits for review and merge | `2` |
| **Stack** | Started or merged, and what is left waits on Ravid: a decision, a real-device check, a vendor account, a production setting or a lawyer. Always assigned to Ravid | `3` |
| **Done** | Released (merged to master in a version) AND every part of its "Done when" is met | `31` |

Transitions carry no required fields; pass `transition: { id }`.

## Status rules

| Moment | Do |
| --- | --- |
| Work on a task starts | **In Progress** |
| The PR is opened | Comment: what was built, the commit hash, the PR link → **In Review** |
| Merged to `develop`, nothing else left | **Stack**, assign to Ravid, and comment "In develop, ships with the next release" |
| Released, "Done when" fully met | **Done**, with the version in the comment ("Released in v1.2.0"). Do it for every PR in the release's notes |
| Merged, but part of "Done when" needs Ravid | **Stack**, assign to Ravid, and comment "Waiting for Ravid: <exactly what>" |
| Merged, but part of "Done when" is yours | Back to **In Progress**, and the comment names what is left |
| A stack of PRs merges | Move EVERY task the stack covers, not just the last one |
| A task can't start without Ravid (a decision, a login, content) | Stays **To Do**, assigned to Ravid, with "Waiting for Ravid: <exactly what>" |
| Ravid answers a Stack task | **In Progress** if work remains, **Done** if that was the last part |
| A task you can do alone | Leave it unassigned |

Assigning needs the object form — a bare id string returns success and changes nothing:

```json
{ "assignee": { "accountId": "712020:fa8b9db9-afbd-40cb-bd64-4cf79ff95273" } }
```

## Parked work

The production stack is chosen (EVE-87): Vercel, Neon, Cloudflare and Resend. A task that needs any OTHER vendor, such as error monitoring, uptime, analytics or payments, waits on Ravid's choice. If nothing is built, it stays To Do; if part is built, it goes to Stack. Either way it is assigned to Ravid, with a comment naming the choice. Check the epic's description for the current order before picking the next task.

## Comments

- Write what changed in plain words, then the evidence: commit hash, PR URL, which checks ran.
- Name every open part explicitly ("the real-iPhone check", "the PDFs-in-zip decision").
- Never paste secrets, connection strings or emails into a comment.
- If the auto-mode guard blocks a comment, say so and give Ravid the text to post himself.

## Common mistakes

- Moving a task to Done when its PR is opened or green — Done means released.
- Leaving tasks in In Review or In Progress after their PR merged. The 3D stack (#34–#41) merged 2026-12-11, and its 10 tasks still said "waiting for the merge" five days later. At every merge, check each task the PR names.
- Parking a waiting-on-Ravid task in In Progress. That is what Stack is for.
- Forgetting to assign a waiting task to Ravid, so it looks like nobody owns it.
- Creating a new issue for something the audit already lists — search the epic first (`searchJiraIssuesUsingJql`, e.g. `project = EVE AND text ~ "backup"`).
