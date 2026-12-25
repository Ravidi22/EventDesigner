---
name: local-postgres
description: Use when a script needs a throwaway local Postgres — any `npm run db:verify:*` (isolation, account, two-step, signup, billing…), a migration rehearsal, or a dev server on an empty database — especially when Docker is not available or `.env.local` points at Neon.
---

# A throwaway local Postgres (no Docker)

`.env.local`'s `DATABASE_URL` is the Neon **develop** branch — real data. The `db:verify:*` scripts create and delete organisations and **refuse any non-local host**. When `docker compose up -d` is unavailable, start Postgres 18 with `npm run db:local`: the same script CI's isolation job uses (`scripts/local-postgres/server.ts`, EVE-174).

## Steps

1. Once per checkout: `npm ci --prefix scripts/local-postgres`. That folder is its own package (the `embedded-postgres` binaries), kept out of the app's `node_modules` because drizzle-kit would migrate with its `pg`. A worktree whose `node_modules` is a junction still needs this, in the worktree.
2. One URL, with a port and a folder of your own, for every step below (the script starts the server that URL names: user, password, port, database):
   `export DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_test`
3. `npm run db:local -- --dir <scratchpad>/pg`. On first use it initialises the folder (UTF8, locale C), then starts the server detached, creates the database, and returns once it accepts connections. No background task is needed.
4. Migrate. `drizzle.config.ts` prefers `DIRECT_URL`, and its dotenv never overrides a variable already set, so set both:
   `DIRECT_URL=$DATABASE_URL npm run db:migrate`
5. Run: `npm run db:verify:isolation` (or `:account`, `:two-step`, `:billing`…).
6. Stop: `npm run db:local -- --stop --dir <same folder>`.

## A dev server on the local database

`next dev -p 3110` with `DATABASE_URL`, `DIRECT_URL`, `APP_URL=http://localhost:3110` and a `BETTER_AUTH_SECRET` set in the shell. `next start` needs the same.

## Gotchas

- A port another session already holds: `netstat -ano | findstr <port>` before you start. Pick another port and folder rather than stopping someone else's server.
- On Windows, `npm ci --prefix scripts/local-postgres` fails with EPERM on a `.dll` while a server started from those binaries is running: stop it first.
- A `next dev` started on the local database can keep running after its task is stopped on Windows. Kill it by PID.
