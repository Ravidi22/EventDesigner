---
name: local-postgres
description: Use when a script needs a throwaway local Postgres — any `npm run db:verify:*` (isolation, account, two-step, signup, billing…), a migration rehearsal, or a dev server on an empty database — especially when Docker is not available or `.env.local` points at Neon.
---

# A throwaway local Postgres (no Docker)

`.env.local`'s `DATABASE_URL` is the Neon **develop** branch — real data. The `db:verify:*` scripts create and delete organisations and **refuse any non-local host**. When `docker compose up -d` is unavailable, run Postgres 18 from the scratchpad with `embedded-postgres`.

## Steps

1. In a scratchpad folder: `npm i embedded-postgres@18.4.0-beta.17`. npm skips its postinstall; the Windows binaries are already there.
2. `start.mjs`:

```js
import EmbeddedPostgres from "embedded-postgres";
const pg = new EmbeddedPostgres({ databaseDir: "./data", user: "eve", password: "eve", port: 55432, persistent: true });
await pg.initialise();          // first run only — skip once ./data exists
await pg.start();
// UTF8 explicitly: the server initialises in the machine's locale (WIN1255),
// which refuses characters like "←" that CI and Neon accept.
const client = pg.getPgClient(); await client.connect();
await client.query(`create database eve_test encoding 'UTF8' template template0 lc_collate 'C' lc_ctype 'C'`).catch(() => {});
await client.end();
console.log("ready on 55432");
```

   Run it in the background.
3. Migrate (drizzle.config's dotenv does not override variables already set):
   `DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_test DIRECT_URL=postgres://eve:eve@127.0.0.1:55432/eve_test npx drizzle-kit migrate`
4. Run: `DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_test npm run db:verify:isolation` (or `:account`, `:two-step`…).

## A dev server on the local database

`next dev -p 3110` with `DATABASE_URL`, `DIRECT_URL`, `APP_URL=http://localhost:3110` and a `BETTER_AUTH_SECRET` set in the shell. `next start` needs the same.

## Stopping

Stopping the background task can leave Postgres, or a `next dev` node process, running on Windows. Check with `netstat -ano | findstr <port>` and kill by PID. Use a fresh port when one is stuck.
