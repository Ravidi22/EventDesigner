# Eve — פלטפורמת עיצוב אירועים

An event designer draws the venue, places their own catalog on it, and gets from ONE design
document everything the event needs: the client's sketch and 3D room, the crew's placement map
and packing list, the quote, the supplier orders and the production runway. Hebrew, RTL-first.
Studios, suppliers and venue owners each run their business in it; clients are invited in.

See [`docs/`](docs/) for requirements (01) and architecture (02 — the ADRs).

## Stack

Next.js (App Router, TypeScript, Tailwind 4) · one hand-written SVG canvas for every plan · three.js
for the 3D room · Drizzle + Postgres (Neon) · Better Auth · Cloudflare R2 for files · Resend for mail
· hosted on Vercel. **ADR-4**: the design document is pure data (`lib/design-document/`); the canvas,
the printed sheets, the quote and the 3D scene are all renderers of it.

## Layout

```
app/                  routes — app/(app)/ is the signed-in product, plus /meeting, /present, /client, /v
components/           shared UI, the plan canvas, the 3D viewer (components/scene — the only three.js)
lib/<domain>/         every read and write ("use server" actions.ts) and the pure logic, with *.check.ts self-checks
lib/db/schema.ts      the data model — every table carries organizationId
drizzle/              generated migrations
docs/                 requirements, architecture, specs and plans, QA, runbooks
.claude/              Claude Code: CLAUDE.md (the entry point), PRODUCT.md, DESIGN.md, rules, skills
```

## Develop

```bash
cp .env.example .env.local     # DATABASE_URL etc. — `npm run env:check` says what is missing
docker compose up -d           # local Postgres (or embedded-postgres — .claude/skills/local-postgres)
npm run db:migrate             # apply drizzle/*.sql (never db:push)
npm run dev                    # http://localhost:3000
```

Before a pull request: `npm run typecheck`, `npm run lint`, `npm run checks` (every `check:*`
self-check). CI runs those, the build and the cross-tenant isolation test; a pull request merges
only when all five are green. Work goes into `develop`; `master` is production and takes only
numbered versions — [docs/release.md](docs/release.md).

### Changing the schema

The database is on **generated migrations**, not `db:push`:

```bash
# 1. edit lib/db/schema.ts
npm run db:generate            # writes drizzle/NNNN_<name>.sql + a snapshot
npm run db:migrate             # applies it locally
# 3. commit the .sql, the snapshot AND drizzle/meta/_journal.json together
```

Do not point `db:push` at Neon: it reaches the schema while leaving `__drizzle_migrations` claiming
otherwise, and the next generated migration diffs against a snapshot that describes nothing.
Deploying does **not** run migrations — production is migrated with `npm run db:migrate:prod`,
before the code that needs it is merged.

## Status

Every screen is built and hosted. What is left before a public launch is tracked in
[the production-readiness audit](docs/qa/2026-11-27-production-readiness.md) and in Jira project EVE.
