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

## Status rules

| Moment | Do |
| --- | --- |
| Work on a task starts | Transition to **In Progress** (transition id `21`) |
| A commit or PR completes it | Comment: what was built, the commit hash, the PR link. Status stays In Progress |
| Merged to master | Transition to **Done** (transition id `31`) — ONLY after the merge. Ravid merges, not you |
| Judging "Done" | Read the task's own "Done when" — if part of it is left (a real-device check, a decision), it stays In Progress and the comment names what is left |
| The task needs Ravid (a merge, a decision, a fact, a login, a production migration) | **Assign it to Ravid** and comment "Waiting for Ravid: <exactly what>" |
| A task you can do alone | Leave it unassigned |

Assigning needs the object form — a bare id string returns success and changes nothing:

```json
{ "assignee": { "accountId": "712020:fa8b9db9-afbd-40cb-bd64-4cf79ff95273" } }
```

## Parked work

Anything that depends on the hosting environment (Vercel, Neon plan, R2, Resend, the domain, monitoring/CAPTCHA/analytics vendors) is chosen by Ravid. Don't start those tasks; if one is touched, leave a comment saying it is parked and why. Check the epic's description for the current order before picking the next task.

## Comments

- Write what changed in plain words, then the evidence: commit hash, PR URL, which checks ran.
- Name every open part explicitly ("the real-iPhone check", "the PDFs-in-zip decision").
- Never paste secrets, connection strings or emails into a comment.
- If the auto-mode guard blocks a comment, say so and give Ravid the text to post himself.

## Common mistakes

- Moving a task to Done when its PR is opened or green — Done means merged.
- Forgetting to assign a waiting task to Ravid, so it looks like nobody owns it.
- Creating a new issue for something the audit already lists — search the epic first (`searchJiraIssuesUsingJql`, e.g. `project = EVE AND text ~ "backup"`).
