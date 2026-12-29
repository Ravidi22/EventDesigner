# The Cloudflare trial

A second copy of Eve on Cloudflare Workers, beside the one on Vercel, to decide whether the app moves (EVE-101). Vercel keeps serving everybody throughout. Nothing here touches production's database, files, domain or DNS.

The repo is public: no address, account id, name or figure from production goes in this file or in the pull request.

## What is in the code

| Where | What |
| --- | --- |
| `cloudflare/worker.ts` | The Worker's entry. Gives each request its own database client, and tells the app the caller's real address |
| `lib/platform/workers.ts` | The one place the app asks "is this a Worker?". It answers no on Vercel, in scripts and in CI. No header or variable can turn it on. `npm run check:workers` |
| `cloudflare/build.ts` | `npm run cf:build`. Refuses to run beside a `.env` file, because the adapter copies the values of those files into the Worker's code |
| `wrangler.jsonc`, `open-next.config.ts` | The Worker's settings: beside the database in Frankfurt, Hyperdrive, no cache store |
| `.github/workflows/cloudflare-trial.yml` | On a pull request that touches the trial: builds on Linux and walks the five browser flows in Cloudflare's runtime. No secret, no deploy |

What differs from Vercel while the app runs as a Worker:

- **One database client per request, through Hyperdrive.** A Worker may not use one request's socket for another. The sign-in library is built per request too, since it holds that client.
- **The caller's address is Cloudflare's `cf-connecting-ip`.** Cloudflare passes on whatever `x-forwarded-for` the caller typed, so the entry overwrites it. The app itself never reads `cf-connecting-ip`, so on Vercel nobody can use it to dodge the sign-in limit.
- **An AI app cannot attach a photo from a link** (`attach_photo`). See "Off for the trial".
- **No R2 variables means no files.** Listing and uploading fail with an error rather than "saving" to a disk that is not there.

## What Ravid does

Steps 1 to 5 need the Cloudflare, Neon and Google accounts. Nobody else can do them.

1. **Plan.** Cloudflare dashboard → Workers & Pages → Plans → **Workers Paid**, $5 a month. The free plan allows 10 ms of processor time per request, which signing in alone exceeds. In the same screen, note the account's `workers.dev` name. The trial's address will be `https://eve-trial.<that name>.workers.dev`.
2. **A database to spoil.** Neon → the project → Branches → **new branch from develop**, named `cloudflare-trial`. Copy its **direct** connection string (the one without `-pooler`): Hyperdrive is itself the pooler. Never production's.
3. **Hyperdrive, with caching off.** In your own terminal, so the address is seen by nobody else:

   ```
   npx wrangler login
   npx wrangler hyperdrive create eve-trial --connection-string="<step 2's string>" --caching-disabled --sslmode require
   ```

   `--caching-disabled` matters: with it on, a screen can show what was true a minute ago. Check with `npx wrangler hyperdrive get <id>` that caching is disabled. Pass on the **id** it prints. It is not a secret and goes into `wrangler.jsonc` in place of the zeros.
4. **A token for the deploy.** Dashboard → Manage Account → Account API Tokens → Create → Custom:

   | Permission | Level |
   | --- | --- |
   | Account · Workers Scripts | Edit |
   | Account · Hyperdrive | Read |
   | Account · Account Settings | Read |

   Limit it to this one account, no zone, and give it an end date 30 days ahead. No DNS, no R2, no zone permission: the trial needs none. ⚠ The list is from Cloudflare's permission reference and has not been tried with a real deploy. If the deploy names a missing permission, add only that one. Put the token and the account id in the CI's secret store as `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Never in chat, a file or the repo.
5. **Google sign-in.** Google Cloud → the OAuth client → Authorized redirect URIs → add `https://eve-trial.<name>.workers.dev/api/google/callback`.
6. **Files.** Use develop's bucket or a new one, never production's. Add the trial's address to the bucket's CORS origins (PUT and GET), as it is for the other addresses.

## The deploy

On Linux, from a clean checkout, by whoever holds the token. Windows cannot build it without permission to make symlinks.

```
export NEXT_PUBLIC_R2_PUBLIC_URL=… R2_ACCOUNT_ID=…     # written into the build: browser code and security headers
export DATABASE_URL=postgres://x:x@127.0.0.1/x BETTER_AUTH_SECRET=<any 32 characters>   # the build only constructs with them
npm ci
npm run cf:build
OPEN_NEXT_DEPLOY=true npx wrangler deploy
npx wrangler secret bulk trial-secrets.json             # then delete the file
```

`trial-secrets.json` holds `APP_URL` (the trial's address), a **new** `BETTER_AUTH_SECRET`, the four `GOOGLE_` variables with the trial's redirect URI, and the `R2_` ones with `NEXT_PUBLIC_R2_PUBLIC_URL`. `GOOGLE_TOKEN_KEY` is a new one too; calendar connections copied from develop then need reconnecting. Leave out:

- `DATABASE_URL`: the Worker takes the address from Hyperdrive.
- `RESEND_` and mail: the branch holds copies of real addresses, so the trial must not be able to write to them.
- The Turnstile keys: the widget is tied to the production domain and would refuse everybody.

A new branch of develop already has develop's migrations. If the code is newer, run `npm run db:migrate` with both `DATABASE_URL` and `DIRECT_URL` set to the trial branch first.

## Pass or fail

Written before the trial. Each line gets a result, a figure where there is one, and a date. One fail is enough to stay on Vercel until it is fixed. "Local" is what was seen on 2026-12-30 in Cloudflare's runtime on a laptop with a throwaway database. It is not a pass.

| # | What | Passes when | Local |
| --- | --- | --- | --- |
| 1 | Sign in with a password | In, and the sixth wrong try in a minute is refused, also when each try sends a different `x-forwarded-for` | Works |
| 2 | Sign in with Google | In, on the trial's address | Not tried |
| 3 | Two-step code | A code from the app and one backup code both work | Not tried |
| 4 | Dashboard | Opens with its events | Works |
| 5 | Sketch autosave | Move a table, wait for "נשמר", reload: it stayed | Works |
| 6 | Full catalog | About 1,400 rows open and scroll, ten times in a row, no error 1102 | Works, 1,556 rows |
| 7 | Photo upload | A phone photo lands in the bucket and shows; replacing it removes the old one | Works, against a stand-in for R2 |
| 8 | Quote PDF | Opens, Hebrew right to left, the right sum | Works |
| 9 | Account export | The ZIP opens and holds the files | The server's half works |
| 10 | 3D link on a phone | Opens on a real phone, off Wi-Fi, and turns | Not tried |
| 11 | Isolation | See below | Works: 400 pages, two businesses, 20 at a time, none crossed |
| 12 | Memory | No "Exceeded Memory" in the Worker's metrics over the whole trial | See "What could sink it" |
| 13 | Response time | p50 and p95 of dashboard, catalog, studio and production no worse than Vercel's, same data, 50 requests each, measured from Israel | Cannot be judged locally |
| 14 | An AI app (`/api/mcp`) | Connects and searches the catalog | Discovery only |

**11, isolation.** `npm run db:verify:isolation` calls the actions in Node, so it proves the code's rules but never runs in a Worker. The new risk there is one request receiving another's client. So both are needed: the script green on this branch, and two businesses signed in on the trial, each opening the catalog and the dashboard 100 times at the same moment, with no page holding the other's name.

**13, response time.** Compare like with like: a Vercel Preview of this branch reading the same Neon branch, not production.

## Off for the trial

Two things cannot run in a Worker as they are. They are switched off, not loosened: `fetchRemoteImage` and `cleanImage` each refuse at their first line. Uploading a photo from the browser is unaffected.

| What | Why it cannot run | The proper replacement, if the app moves |
| --- | --- | --- |
| `lib/files/clean-image.ts` (`sharp`): redraws a picture from outside, which drops its GPS and proves it is a picture | Native code | Cloudflare's **Images binding**: decode, resize and re-encode with metadata dropped, keeping our own checks of type, pixel count and size before it, and `check:remote-image`'s reading back of the output after it |
| `lib/files/remote-image.ts`: downloads from an address somebody typed, checking the address at the moment of connecting | The check lives in the socket's own name lookup, which a Worker does not offer. Checking the name first and then calling `fetch` is not the same: the name can answer differently the second time | A small service outside the Worker (a Cloudflare **Container** running today's Node code unchanged) that does both steps and returns the clean picture. This also answers the row above |

## What could sink it

- **Memory.** A Worker has 128 MB for everything one instance is doing. Locally the app at rest held about 37 MB of JavaScript memory, and twenty full catalogs at once about 69 MB, each measured straight after a forced clean-up. Cloudflare's local runtime also counts about 50 MB of buffers for even an empty Worker. If the real one counts them against the limit, twenty catalogs at once is about 122 of 128. Line 12 decides it, and the local runtime does not enforce the limit.
- **`proxy.ts`.** The adapter calls its support experimental. It worked in every flow.
- **The deploy guard (EVE-164) looks for Vercel's variables,** so it would skip a Cloudflare build. Teach it before a move, not for the trial.
- **`sslmode require` encrypts without checking who answered.** Enough for the trial's branch. Before production, upload Neon's certificate authority to Hyperdrive and use `verify-full`.
- **What else Vercel does for us:** preview deployments and the rollback button. Both need a decision before a move.

## Taking it down

The trial is separate, so rolling back means deleting it. Users notice nothing.

1. `npx wrangler delete eve-trial`
2. `npx wrangler hyperdrive delete <id>`
3. Neon: delete the branch `cloudflare-trial`.
4. Google: remove the trial's redirect URI. The bucket: remove its CORS origin.
5. Cloudflare: revoke the token. CI: delete its two secrets.
6. If the answer is no: close the pull request, or revert it if it was merged. Without `cloudflare/worker.ts` the seam answers "not a Worker" everywhere.

A bad deploy during the trial: `npx wrangler rollback`.

## Try it on your own machine

On Linux, or in CI. A throwaway Postgres as in [browser-tests.md](browser-tests.md), then:

```
npm run cf:build
E2E_ON=workers npm run e2e
```
