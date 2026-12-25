---
name: local-postgres
description: Use when a script needs a throwaway local Postgres — any `npm run db:verify:*` (isolation, account, two-step, signup, billing…), a migration rehearsal, or a dev server on an empty database — especially when Docker is not available or `.env.local` points at Neon.
---

# A throwaway local Postgres (no Docker)

`.env.local`'s `DATABASE_URL` is the Neon **develop** branch — real data. The `db:verify:*` scripts create and delete organisations and **refuse any non-local host**. When `docker compose up -d` is unavailable, start Postgres 18 with `npm run db:local`: the same script CI's isolation job uses (`scripts/local-postgres/server.ts`, EVE-174).

## Steps

1. Once per checkout: `npm ci --prefix scripts/local-postgres --ignore-scripts`. That folder is its own package (the `embedded-postgres` binaries), kept out of the app's `node_modules` because drizzle-kit would migrate with its `pg`. The package's one install script (its symlinks) is run by `server.ts` itself. A worktree whose `node_modules` is a junction still needs this, in the worktree.
2. In ONE shell, export both variables to the same address, with a port and a folder of your own. The script starts the server that URL names (user, password, port, database):
   `export DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_test DIRECT_URL=postgres://eve:eve@127.0.0.1:55432/eve_test`
   Both, because `drizzle.config.ts` migrates `DIRECT_URL` first and dotenv fills whichever is unset from `.env.local`, which is Neon develop. An unset `DIRECT_URL` is therefore not safe where a `.env.local` exists. `db:local` refuses to start without `DATABASE_URL`, and when `DIRECT_URL` holds another address.
3. `npm run db:local -- --dir <scratchpad>/pg`. On first use it initialises the folder like Neon (UTF8, the builtin provider's C.UTF-8); every start runs in UTC. Then it starts the server detached, creates the database, and returns once the server accepts connections. No background task is needed. A folder made before 2026-12-25 keeps locale C: delete it to get Neon's.
4. Migrate, from the same shell: `npm run db:migrate`.
5. Run: `npm run db:verify:isolation` (or `:account`, `:two-step`, `:billing`…).
6. Stop: `npm run db:local -- --stop --dir <same folder>`.

## A dev server on the local database

`next dev -p 3110` with `DATABASE_URL`, `DIRECT_URL`, `APP_URL=http://localhost:3110` and a `BETTER_AUTH_SECRET` set in the shell. `next start` needs the same.

## Gotchas

- A port another session already holds: `netstat -ano | findstr <port>` before you start. Pick another port and folder rather than stopping someone else's server.
- On Windows, `npm ci --prefix scripts/local-postgres --ignore-scripts` fails with EPERM on a `.dll` while a server started from those binaries is running: stop it first.
- A `next dev` started on the local database can keep running after its task is stopped on Windows. Kill it by PID.
