---
name: defining-a-round
description: Use when Ravid asks to "help me define it", "structure it", "ask me questions", or hands over a list of notes, a design board, or a feature too big to build from one sentence — before any code for that round is written.
---

# Defining a round: questions → spec with DECIDEs → plan → build

Ravid answers quickly by number ("1a yes", "5e IDK", "your recommendation") and leaves the open calls to you explicitly. He wants a spec he can argue with before code, and a build order he can approve step by step. He reads screens as a designer, not an engineer: keep money and product flows simple, with sensible defaults and few questions.

## 1. Read what exists first

Search the code and the matching `.claude/rules/*.md` file before asking anything. Never ask about something the code already answers. Start the questions with a short "what exists today".

## 2. One round of numbered questions

- Number every question, and letter the options: `3a / 3b / 3c`. Put a **recommended** option on each, with a one-line why.
- Ask only what changes what gets built. A choice with a conventional default is a DECIDE, not a question.
- If the round comes from a claude.ai/design project, import ALL of its boards, then ask which ones are in scope.

## 3. The spec — `docs/superpowers/specs/<yyyy-mm-dd>-<topic>-design.md`

In this shape:

1. **§0 What exists** — the code and data this builds on, with file paths.
2. **The definition** — what the thing IS, in plain words.
3. **Data model** — a table of fields and types, what is stored and what is DERIVED (prefer derived; a typed status somebody must remember to set is the exception that has to earn its place).
4. **Behaviour per surface** — canvas, print, 3D, quote, packing, client view: who reads it.
5. **Checks** — the `check:*` / `db:verify:*` that will hold it.
6. **Build order** — small steps, each shippable.
7. **DECIDE list** — numbered; every point Ravid answered "IDK" or "your recommendation", resolved with the recommendation and its reason. Don't ask again.

Then a plan in `docs/superpowers/plans/` (`superpowers:writing-plans`), then build on a branch (the `shipping-a-round` skill).

## 4. While building

- Explain in plain before/after terms what changed for the user, not in code terms.
- When the round changes live data (a venue, a catalog), plan the data change with the code change (the `live-data-changes` skill).
- At the end, record the round's lasting decisions in the matching `.claude/rules/*.md` file — not in CLAUDE.md.
