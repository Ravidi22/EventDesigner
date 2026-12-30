# The Cloudflare trial

A second copy of Eve on Cloudflare Workers, beside the one on Vercel, to decide whether the app moves (EVE-101). Vercel keeps serving everybody throughout. Nothing here touches production's database, files, domain or DNS.

The repo is public: no address, account id, name or figure from production goes in this file or in the pull request.

## What is in the code

| Where | What |
| --- | --- |
| `cloudflare/worker.ts` | The Worker's entry. Gives each request its own database client, and tells the app the caller's real address |
| `lib/platform/workers.ts` | The one place the app asks "is this a Worker?". It answers no on Vercel, in scripts and in CI. No header or variable can turn it on. `npm run check:workers` |
| `cloudflare/build.ts` | `npm run cf:build`. Refuses to run beside a `.env` file, because the adapter copies the values of those files into the Worker's code |
| `cloudflare/deploy.ts` | `npm run cf:deploy`. Writes the Hyperdrive id into a git-ignored copy of `wrangler.jsonc` and deploys that. Refuses the placeholder of zeros |
| `cloudflare/package.json` | The adapter and wrangler, with their own lockfile, so Vercel's build does not install them: `npm ci --prefix cloudflare` |
| `wrangler.jsonc`, `cloudflare/open-next.config.ts` | The Worker's settings: beside the database in Frankfurt, Hyperdrive, no cache store |
| `.github/workflows/cloudflare-trial.yml` | On a pull request that touches the trial: builds on Linux and walks the five browser flows in Cloudflare's runtime. No secret, no deploy |

What differs from Vercel while the app runs as a Worker:

- **One database client per request, through Hyperdrive.** A Worker may not use one request's socket for another. The sign-in library is built per request too, since it holds that client.
- **The caller's address is Cloudflare's `cf-connecting-ip`.** Cloudflare passes on whatever `x-forwarded-for` the caller typed, so the entry overwrites it. The app itself never reads `cf-connecting-ip`, so on Vercel nobody can use it to dodge the sign-in limit.
- **An AI app cannot attach a photo from a link** (`attach_photo`). See "Off for the trial".
- **No R2 variables means no files.** Listing and uploading fail with an error rather than "saving" to a disk that is not there.

## What Ravid does

These steps need the Cloudflare, Neon and Google accounts. Nobody else can do them. Do them in order: the trial's address is public, and step 6 closes it **before** anything there can reach a database.

The commands are for a Bash terminal (Git Bash on Windows), in the checkout, after `npm ci --prefix cloudflare`. First, once per terminal:

```
alias wrangler="$PWD/cloudflare/node_modules/.bin/wrangler"
wrangler login
```

1. **Plan.** Cloudflare dashboard → Workers & Pages → Plans → **Workers Paid**, $5 a month. The free plan allows 10 ms of processor time per request, which signing in alone exceeds. In the same screen, note the account's `workers.dev` name. The trial's address will be `https://eve-trial.<that name>.workers.dev`.
2. **A database to spoil.** Neon → the project → Branches → **new branch from develop**, named `cloudflare-trial`. Copy its **direct** connection string (the one without `-pooler`): Hyperdrive is itself the pooler. Never production's.
3. **Hyperdrive, with caching off.** The first line waits for a paste and shows nothing, so the password stays out of the shell's history:

   ```
   read -rs TRIAL_DB
   wrangler hyperdrive create eve-trial --connection-string="$TRIAL_DB" --caching-disabled --sslmode require
   TRIAL_DB="$TRIAL_DB" node -e 'const q=require("postgres")(process.env.TRIAL_DB);q`update platform_settings set waitlist_open=false`.then(r=>{console.log("closed, rows:",r.count);return q.end()}).catch(e=>{console.error("NOT closed:",e.code||e.name);process.exit(1)})'
   unset TRIAL_DB
   ```

   The `node` line closes the trial's own "פתוח לכולם" switch, which came with the copy (step 6). It needs `npm ci` in the checkout. It must print `closed`; `rows: 0` is fine, because a missing row counts as closed. It runs on the address you just pasted, never in Neon's SQL editor, where one wrong branch in the menu would change production.

   `--caching-disabled` matters: with it on, a screen can show what was true a minute ago. Check with `wrangler hyperdrive get <id>` that caching is disabled. Pass on the **id** it prints. It is not a secret, but it stays out of the repo: the deploy reads it from `HYPERDRIVE_ID`.
4. **The Worker itself, empty.** Cloudflare's Editor role can update a Worker but cannot create or delete one, so its owner makes it once, with nothing inside. In a new folder **outside the checkout**:

   ```
   mkdir ~/eve-trial && cd ~/eve-trial
   echo 'export default { fetch: () => new Response("closed", { status: 503 }) };' > index.js
   wrangler deploy index.js --name eve-trial --compatibility-date 2026-12-15
   ```

5. **Files: a new, empty bucket, made for the trial.** Never develop's or production's. The trial's database is a copy of develop's, so its rows name develop's photos. When a photo is replaced or deleted, the app checks only its own database for other users of the file, and would then delete develop's real one.
   - R2 → create the bucket `eve-trial`, turn on its public `r2.dev` address, and add the trial's address to its CORS origins (PUT and GET).
   - R2 → API tokens → **Object Read & Write**, limited to **that bucket only**. With such a token a mistake cannot reach another bucket.
   - Do not set `NEXT_PUBLIC_R2_RETIRED_URLS`.
   - Photos that came with the copy **cannot be managed in the trial**: they may not show, and replacing or deleting one leaves its file where it is. Test only with photos uploaded in the trial.
6. **Close the trial. Required before the first deploy.** Otherwise anybody who finds the address can open a business on a copy of develop. Use the waitlist:
   - Write the secrets file (below) with `ACCESS_WAITLIST=on` and `OPERATOR_EMAILS` set to your address, and load it into the empty Worker.
   - The switch "פתוח לכולם" is stored in the database, so it came with the copy. Step 3 closed it: go on only if it printed `closed`.
   - The waitlist stops new businesses. It does not stop accounts that already exist on develop, so change or delete any test account there with a password others know, on the trial branch.

   Cloudflare Access (Workers & Pages → `eve-trial` → Settings → Domains & Routes) is the stricter choice: nobody passes without a code mailed by Cloudflare. It also blocks whatever cannot answer that question: an AI app (`/api/mcp` and its sign-in, line 14), a health monitor, and the scripts that measure lines 1, 11 and 13 unless they are given a service token. A client's 3D link (line 10) would ask for the code first. Hence the waitlist, unless those lines are tested last with Access off.
7. **Google sign-in.** Google Cloud → the OAuth client → Authorized redirect URIs → add `https://eve-trial.<name>.workers.dev/api/google/callback`.
8. **A token for the deploy,** only if somebody other than you deploys. Dashboard → Manage Account → Account API Tokens → Create → Custom: the Workers role **Editor**, on the individual Worker **`eve-trial`**, ending 30 days ahead. Nothing else to begin with: no Hyperdrive, Account Settings, R2, DNS or zone permission. ⚠ This has not been tried with a real deploy. If one is refused, add only the permission the error names.

   Whoever deploys keeps it in their own shell as `CLOUDFLARE_API_TOKEN`, with `CLOUDFLARE_ACCOUNT_ID`. No CI job uses it, so do not store it in CI. If a job ever does, put it in a GitHub Environment that only master can use. Never in chat, a file or the repo.

### The secrets file

Write it **outside the checkout**, for example `~/eve-trial/trial-secrets.json`: the repo is public. (`trial-secrets*.json` is git-ignored as well, in case it lands there.)

It holds `APP_URL` (the trial's address), `ACCESS_WAITLIST` and `OPERATOR_EMAILS` (step 6), a **new** `BETTER_AUTH_SECRET`, the four `GOOGLE_` variables with the trial's redirect URI, and the `R2_` ones of step 5 with `NEXT_PUBLIC_R2_PUBLIC_URL`. `GOOGLE_TOKEN_KEY` is a new one too; calendar connections copied from develop then need reconnecting. Leave out:

- `DATABASE_URL`: the Worker takes the address from Hyperdrive.
- `RESEND_API_KEY` and `EMAIL_FROM`: the branch holds copies of real addresses, so the trial must not be able to write to them. See "Two-step codes by mail".
- The Turnstile keys: the widget is tied to the production domain and would refuse everybody.

```
wrangler secret bulk ~/eve-trial/trial-secrets.json --name eve-trial
wrangler secret list --name eve-trial        # ACCESS_WAITLIST and OPERATOR_EMAILS must be in the list
rm ~/eve-trial/trial-secrets.json
```

## The deploy

On Linux, from a clean checkout, after step 6. Windows cannot build it without permission to make symlinks.

```
export NEXT_PUBLIC_R2_PUBLIC_URL=… R2_ACCOUNT_ID=…     # the trial bucket's; written into browser code and security headers
export DATABASE_URL=postgres://x:x@127.0.0.1/x BETTER_AUTH_SECRET=<any 32 characters>   # the build only constructs with them
export HYPERDRIVE_ID=<step 3's id>
npm ci
npm ci --prefix cloudflare
npm run cf:build
npm run cf:deploy
```

`cf:deploy` writes `wrangler.deploy.jsonc` (git-ignored) with the real id and runs `wrangler deploy --config` on it. It stops if the id is missing or still the zeros.

Then check that it is closed: sign up with a new address and see that it waits for approval.

A new branch of develop already has develop's migrations. If the code is newer, run `npm run db:migrate` with both `DATABASE_URL` and `DIRECT_URL` set to the trial branch first.

### Two-step codes by mail

They cannot work while mail is off. The code from an authenticator app and the backup codes can. To try the mailed code without being able to reach a real person:

1. Open a **separate** Resend account that has no domain in it. From its sender `onboarding@resend.dev`, Resend delivers only to the address the account was opened with and refuses every other.
2. Set its key as `RESEND_API_KEY`, and `EMAIL_FROM=onboarding@resend.dev`, with `wrangler secret put <name> --name eve-trial`.
3. In the trial, use an account whose address is that same one, and sign in with the mailed code.
4. Remove both: `wrangler secret delete <name> --name eve-trial`.

Never use the key of the account that holds the real domain: it can write to anybody.

## Pass or fail

Written before the trial. Each line gets a result, a figure where there is one, and a date. One fail is enough to stay on Vercel until it is fixed. "Local" is what was seen on 2026-12-30 in Cloudflare's runtime on a laptop with a throwaway database. It is not a pass.

| # | What | Passes when | Local |
| --- | --- | --- | --- |
| 1 | Sign in with a password | In, and the sixth wrong try in a minute is refused, also when each try sends a different `x-forwarded-for` | Works |
| 2 | Sign in with Google | In, on the trial's address | Not tried |
| 3 | Two-step code | A code from an authenticator app, a backup code, and a mailed code (to the test address only, see above) each work | Not tried |
| 4 | Dashboard | Opens with its events | Works |
| 5 | Sketch autosave | Move a table, wait for "נשמר", reload: it stayed | Works |
| 6 | Full catalog | About 1,400 rows open and scroll, ten times in a row, no error 1102 | Works, 1,556 rows |
| 7 | Photo upload | A phone photo lands in the **trial's own bucket** and shows; replacing that same photo removes it there. Never tried on a photo that came with the copy | Works, against a stand-in for R2 |
| 8 | Quote PDF | Opens, Hebrew right to left, the right sum | Works |
| 9 | Account export | The ZIP opens and holds the files uploaded in the trial | The server's half works |
| 10 | 3D link on a phone | Opens on a real phone, off Wi-Fi, and turns | Not tried |
| 11 | Isolation | See below | Works: 400 pages, two businesses, 20 at a time, none crossed |
| 12 | Memory | No "Exceeded Memory" in the Worker's metrics over the whole trial, which includes ten sign-ins at the same moment while catalogs are open (from two networks: one address gets five a minute) | See "What could sink it" |
| 13 | Response time | p50 and p95 of dashboard, catalog, studio and production no worse than Vercel's, same data, 50 requests each, measured from Israel | Cannot be judged locally |
| 14 | An AI app (`/api/mcp`) | Connects and searches the catalog | Discovery only |

**11, isolation.** `npm run db:verify:isolation` calls the actions in Node, so it proves the code's rules but never runs in a Worker. The new risk there is one request receiving another's client. So both are needed: the script green on this branch, and two businesses signed in on the trial, each opening the catalog and the dashboard 100 times at the same moment, with no page holding the other's name.

**13, response time.** Compare like with like: the same code on Vercel reading the same Neon branch, not production. Vercel no longer builds previews of branches (`vercel.json`), so somebody has to make that one by hand.

## Off for the trial

Two things cannot run in a Worker as they are. They are switched off, not loosened: `fetchRemoteImage` and `cleanImage` each refuse at their first line. Uploading a photo from the browser is unaffected.

| What | Why it cannot run | The proper replacement, if the app moves |
| --- | --- | --- |
| `lib/files/clean-image.ts` (`sharp`): redraws a picture from outside, which drops its GPS and proves it is a picture | Native code | Cloudflare's **Images binding**: decode, resize and re-encode with metadata dropped, keeping our own checks of type, pixel count and size before it, and `check:remote-image`'s reading back of the output after it |
| `lib/files/remote-image.ts`: downloads from an address somebody typed, checking the address at the moment of connecting | The check lives in the socket's own name lookup, which a Worker does not offer. Checking the name first and then calling `fetch` is not the same: the name can answer differently the second time | A small service outside the Worker (a Cloudflare **Container** running today's Node code unchanged) that does both steps and returns the clean picture. This also answers the row above |

## What could sink it

- **Memory.** A Worker has 128 MB for everything one instance is doing. Locally the app at rest held about 37 MB of JavaScript memory, and twenty full catalogs at once about 69 MB, each measured straight after a forced clean-up. Cloudflare's local runtime also counts about 50 MB of buffers for even an empty Worker. If the real one counts them against the limit, twenty catalogs at once is about 122 of 128. Signing in adds to that: checking one password takes about 16 MB while it runs, so four at once is about 64 MB. Line 12 decides it, and the local runtime does not enforce the limit.
- **A first query on every request.** With one client per request, each request opens a connection, and postgres.js then asks the database for its array types (`fetch_types`) before the page's own query. Measure what that adds, as part of line 13. Do not simply switch it off: the schema has array columns, and they would stop arriving as arrays from the driver.
- **`proxy.ts`.** The adapter calls its support experimental. It worked in every flow.
- **The deploy guard (EVE-164) looks for Vercel's variables,** so it would skip a Cloudflare build. Teach it before a move, not for the trial.
- **`sslmode require` encrypts without checking who answered.** Enough for the trial's branch. Before production, upload Neon's certificate authority to Hyperdrive and use `verify-full`.
- **What else Vercel does for us:** preview deployments and the rollback button. Both need a decision before a move.

## Taking it down

The trial is separate, so rolling back means deleting it. Users notice nothing.

1. `wrangler delete eve-trial`, with your own login: the token cannot delete.
2. `wrangler hyperdrive delete <id>`
3. Neon: delete the branch `cloudflare-trial`.
4. R2: delete the trial's bucket and its token. Google: remove the trial's redirect URI.
5. Cloudflare: revoke the deploy token. Resend: delete the test account's key, if there was one.
6. If the answer is no: close the pull request, or revert it if it was merged. Without `cloudflare/worker.ts` the seam answers "not a Worker" everywhere.

A bad deploy during the trial: `wrangler rollback --name eve-trial`.

## Try it on your own machine

On Linux, or in CI. A throwaway Postgres as in [browser-tests.md](browser-tests.md), then:

```
npm ci --prefix cloudflare
NEXT_PUBLIC_BILLING_OPEN=1 npm run cf:build   # flow 5 issues an invoice; never deploy this build
E2E_ON=workers npm run e2e
```
