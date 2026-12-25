# Production data steps for EVE-132, EVE-147 and EVE-149

Written 2026-12-25 for Ravid, the one person who runs anything against production. It changes no code and no schema: every step here writes rows in the production database. Read it all once, then do it in one sitting, in order.

1. **EVE-132:** move the studios' plate rows out of כוסות into צלחות ותחתיות (`catalog:refile-setting`).
2. **EVE-132 + EVE-147:** give existing studios the place-setting starter rows, and redraw the ones that need their piece designs (`catalog:standard`).
3. **EVE-149:** check whether the 16 supplier rows from PR #89 exist on production at all. Most likely they do not, and there is nothing to move.

## Four rules for every command

- **Git Bash, in `c:\dev\EventDesigner`**, the main checkout. It is the one with `.env.local`; a worktree has none.
- **`--db PROD_DATABASE_URL`, with a space.** `--db=PROD_DATABASE_URL` is not understood: the script falls back to `DATABASE_URL`, which is develop. (Tried on 2026-12-25 with a made-up variable name.)
- **Read the first line.** It must name the production host you write down in "Before you start". Each script says it its own way:
  - `catalog:refile-setting` and `catalog:standard` print `database: <host>` before anything else, and a dry run says so on the same line;
  - `db:migrate:prod` prints `PRODUCTION — <host>` with the DIRECT host (it connects through `PROD_DIRECT_URL`): the same endpoint as the one you wrote down, without `-pooler`, so that is not a mismatch;
  - `backup-db.ts` prints no host: it writes it into the backup file, and you check the file right after.
- **Copy the commands, never retype them.** `catalog:standard` WRITES unless it sees `--dry-run` spelled exactly. A misspelt flag is silently ignored.

The dotenv lines a script prints first (`◇ injected env (N) from .env.local`) are normal. If N is 0 for `.env.local`, you are in the wrong folder.

Read-only checks go in the Neon console: the **production** branch, then **SQL Editor**. Every query below that starts with `select` only reads. The `update` and `delete` ones are only for an undo.

## Before you start

### 1. The checkout

```
cd /c/dev/EventDesigner
git fetch origin
git status -sb
git merge-base --is-ancestor 3aee6f37 HEAD && echo "has #84-#89"
git status --short -- lib scripts package.json
```

Good: the first line of `git status -sb` is `## master...origin/master` with no "behind", then `has #84-#89`, then nothing at all. `3aee6f37` is PR #89's merge; master at or after it also has #84, #85 and #86. Production runs `8e4f6622` (Vercel's production deployment on 2026-12-25), so the scripts and the deployed app read the same categories and drawings.

If it says "behind": `git pull --ff-only`. If the last command lists files, someone has local edits in the code these steps run: stop and ask.

### 2. The env vars

By name, in `.env.local`:

| Name | What it is | Used by |
| --- | --- | --- |
| `PROD_DATABASE_URL` | production, pooled host | every command below, and the backup |
| `PROD_DIRECT_URL` | production, direct host | only the migration status check |
| `DATABASE_URL` | develop | the default of every script; nothing below should reach it |

None of them may be set in the shell itself: a variable in the shell beats `.env.local` (dotenv never overwrites one).

```
for v in DATABASE_URL DIRECT_URL PROD_DATABASE_URL PROD_DIRECT_URL; do [ -n "${!v}" ] && echo "$v is set in this shell: open a new Git Bash"; done; echo checked
```

Good: only `checked`.

Which host each one names, never the URL:

```
node -e "require('dotenv').config({path:'.env.local',quiet:true});for (const k of ['DATABASE_URL','PROD_DATABASE_URL','PROD_DIRECT_URL']) console.log(k.padEnd(18), process.env[k] ? new URL(process.env[k]).host : '(not set)')"
```

Good: three hosts. The two `PROD_` ones are the same Neon endpoint (the pooled one has `-pooler` in its name) and match the production branch in the Neon console. `DATABASE_URL` is a different endpoint. **Write down the `PROD_DATABASE_URL` host.** Every `database:` line below must show it.

### 3. Production is on the current schema (read-only)

```
npm run db:migrate:prod -- --status
```

Good: `PRODUCTION — <host>`, `N applied, N in the journal.`, then `Up to date — nothing to apply.` If it lists pending migrations, these steps still work (they read and write `products` and `organizations` only, and `products` last changed in 0024), but tell me: the deployed app expects a schema production does not have.

### 4. Back up production

One line. It points `DATABASE_URL` at production for this one command, and only for it:

```
DATABASE_URL="$(node -e "require('dotenv').config({path:'.env.local',quiet:true});process.stdout.write(process.env.PROD_DATABASE_URL||'')")" npx tsx scripts/backup-db.ts backups/2026-12-25-production-before-data-steps.json
```

(Change the date if you run it on another day, here and in the commands that read the file.) It prints every table with its row count, then `wrote backups/…json`. `backups/` is gitignored; the file holds sessions and must not leave the machine. If `PROD_DATABASE_URL` is missing, the variable is empty and the script stops with `DATABASE_URL is not set`. It does not fall back to develop (tried with a fake `.env.local`).

Which database the file came from:

```
node -e "const d=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));console.log(d.host, d.takenAt, d.tables.products.length+' products', d.tables.organizations.length+' organisations')" backups/2026-12-25-production-before-data-steps.json
```

Good: the production host. If it is the develop host, stop.

⚠ **No nightly dump yet, as of 2026-12-25.** The five `BACKUP_` secrets are missing (EVE-13), so each nightly run is skipped. The file from this step is the only copy beyond Neon's own point-in-time restore window.

### 5. Write down the time before each command that may write

```
date -u +%FT%T.%3NZ
```

(To the millisecond: a window cut to whole seconds can miss a row written in its last second.) That is `<T>`. When the command finishes, run it again: that is `<T2>`. Do it before every apply, and before EVERY Step 2 command, its dry runs included: a dry run that turns out to be writing then still has its window. The undo queries select by that window, and delete only ids that pass their checks.

## The order, and why

1. The re-file, 2. the backfill and the redraw, 3. the supplier check.

- **The re-file and the backfill touch different rows, so neither has to go first** (read in the source). The re-file looks only at studio rows filed under `tableware` whose name's FIRST word is צלחת, צלחות, תחתית, תחתיות, קערה, קערת or קערות (`lib/catalog/refile.ts`). The backfill's plates and chargers have been filed under `plates` since their first version in #84, and its three glasses are named כוס. The re-file goes first because it is one statement with a one-statement undo, and because it changes no timestamp, which keeps the backfill's time window clean for its own undo.
- **One `catalog:standard` run can serve both EVE-132 and EVE-147.** For each studio it first adds the rows the studio lacks, then redraws when `--redraw` is passed (`main` in `lib/catalog/standard/backfill.ts`). The rows it adds are written with today's drawings already, so `--redraw` matters only for rows a studio ALREADY had. Whether you want it at all is read off the dry run (Step 2).
- **Step 3 only reads**, and can go anywhere.

## Step 1: EVE-132, plates out of כוסות

`npm run catalog:refile-setting` (`scripts/refile-setting-rows.ts`). It sets `products.category` from `tableware` to `plates` on the rows it lists, in studios only (a supplier's glasses are never touched). Nothing else, not even `updated_at`. Every studio on production is in scope, customers included; until it runs, their plates draw as glass in 3D.

### Dry run (the default)

```
npm run catalog:refile-setting -- --db PROD_DATABASE_URL
```

It prints:

```
database: <production host> (dry run — nothing is written)
  <studio> · <product id> · <name>
  …
N of M studio rows in כוסות are plates
```

- **Good:** the production host, "(dry run", and every listed name starting with one of the plate words. `0 of M` is a good answer too: nothing to move, and Step 1 is done. On develop the same dry run printed `0 of 6 studio rows in כוסות are plates`.
- **Bad:** any other host (stop); `PROD_DATABASE_URL is not set in .env.local` (wrong folder); a listed row you know to be a glass (stop and send me its name).

### Apply

Write down `<T>` first.

```
npm run catalog:refile-setting -- --db PROD_DATABASE_URL --apply
```

It prints the host WITHOUT "(dry run", the same list, `N of M studio rows in כוסות are plates — moving to צלחות ותחתיות`, then `moved N`. N should equal the dry run's: it reads again at apply time, so a plate a studio added in between shows up here. **Keep this output: the ids are the undo.**

### Check

```
npm run catalog:refile-setting -- --db PROD_DATABASE_URL
```

Good: `0 of K studio rows in כוסות are plates`, with K = M − N. To see the rows themselves (Neon):

```sql
select id, name, category from products where id in ('<id>', '<id>');
```

Every one says `plates`. In the backup the same ids say `tableware`; nothing else about them changed.

### Undo

With the ids the apply printed (Neon):

```sql
update products set category = 'tableware' where category = 'plates' and id in ('<id>', '<id>');
```

## Step 2: EVE-132 + EVE-147, the starter rows and their drawings

`npm run catalog:standard` (`lib/catalog/standard/backfill.ts`). Studios only, unless you name one by id.

- **Plain run:** INSERTs every base item a studio has no row for, and changes no existing row (the ids are fixed per studio and item, and the insert skips a conflict). A base row the studio DELETED comes back; an archived one does not.
- **`--redraw`:** after that, overwrites `appearance` (and `updated_at`) of EVERY base row the studio has: all 56 base items, not only the 19 place-setting pieces. A studio that reshaped a base item in the drawer loses its reshaping.
- **`--retire`:** not part of this. Do not pass it.

### Dry run (reads only)

```
npm run catalog:standard -- --db PROD_DATABASE_URL --dry-run
```

It prints, per studio:

```
database: <production host> (dry run - nothing is written)
<studio> (<org id>) - lacks N of 56
    + <each row it would add>
  --redraw would redraw K: <name> · <name>
```

`lacks N of 53; skipped the 3 base chairs: the studio has chairs of its own` replaces `of 56` when the studio has chairs of its own. A `--retire would archive` line may appear: not part of this, just tell me.

The 19 place-setting pieces are: תחתית זהב · תחתית זכוכית שפת זהב · צלחת ראשית לבנה · צלחת פתיחה לבנה · מזלג כסוף · סכין כסופה · כף כסופה · כפית קינוח כסופה · מזלג זהב · סכין זהב · כף זהב · כוס מים · כוס יין · כוס שמפניה · מפית בד לבנה · חבק זהב · חבק חרוזים · כרטיס תפריט · פלייסמט קש עגול

Read it studio by studio, off the NAMES on the `+` lines, not off the count:

| The `+` lines are | It means |
| --- | --- |
| all 19 place-setting pieces, and nothing else | The expected case: a studio from before #84 reached production (2026-12-19, 09:31Z). |
| exactly these 6: תחתית זכוכית שפת זהב · מזלג זהב · סכין זהב · כף זהב · כוס שמפניה · חבק חרוזים | The studio signed up on 2026-12-19 between #84's deploy (09:31Z, 13 pieces) and #85's (17:51Z, 19 pieces). It holds the other 13 with their old drawings, and its redraw line names them: it needs `--redraw` for EVE-147. |
| some other set of place-setting pieces, and nothing else | The studio deleted some of its starter rows; the plain run brings them back (a deleted base row returns, an archived one does not). |
| any base item that is NOT a place-setting piece (a table, a chair, a stage part, a bar…) | The studio lacks other base rows: it never had the base library, or deleted some. The plain run adds every name listed, and brings deleted rows back. That is a write into that business's catalog: decide, per studio, whether it should get them. |
| none (`lacks 0`) | The studio signed up after #85 and has every row. |

And its redraw line:

| The redraw line | It means |
| --- | --- |
| `--redraw would redraw K` naming place-setting pieces | The studio got the starter rows before their piece designs (#85). This studio needs `--redraw` for EVE-147. |
| `--redraw would redraw K` naming other rows (tables, chairs) | Base rows drawn differently from today's library: either the app's drawing changed after they were installed, or the studio reshaped them. `--redraw` overwrites them too. On develop the dry run listed such rows (two in the main studio, seven tables in another), so expect some on production. |
| no `--redraw` line | Nothing to redraw. |

- **Bad:** another host (stop). **No "(dry run" on the first line: the run is WRITING.** Let it finish (stopping halfway leaves some studios done and some not; a re-run completes them), write down `<T2>`, then go to Check; the `<T>` you wrote down before the command is its undo window. A supplier or venue organisation in the list (it lists studios only: stop and tell me). An error.

For a redraw line that names rows other than the 19, this shows whether the studio ever saved them (Neon):

```sql
select o.name as studio, p.name, p.created_at, p.updated_at
from products p join organizations o on o.id = p.organization_id
where o.id = '<org id from the dry run>' and p.name in ('<name>', '<name>');
```

`updated_at` equal to `created_at`: never saved since it was installed, so the difference is the app's newer drawing, and the redraw is safe. `updated_at` later: the studio saved it at some point (a price, a name or a drawing, or an earlier `--redraw` did), and the redraw may erase a drawing of its own.

### Decide, then apply

**The Jira command** is one run for every studio:

```
npm run catalog:standard -- --db PROD_DATABASE_URL --redraw
```

It adds what each studio lacks and redraws every base row of every studio. It is the right command when every studio listed should get the rows, and no studio has reshaped a row its redraw line names.

**The narrow way** is per studio, with the id in brackets from the dry run:

```
npm run catalog:standard -- --db PROD_DATABASE_URL <org id>
npm run catalog:standard -- --db PROD_DATABASE_URL <org id> --redraw
```

The first only adds; the second adds and redraws. (The org id may come before or after `--db PROD_DATABASE_URL`: the script never takes the word after `--db` as the org.)

**Recommended:** the plain run for every studio you want to have the rows; `--redraw` only for a studio whose redraw line names place-setting pieces (a studio whose `+` lines are exactly the 6 is one), and only after the check above for any other name on that line. If no studio's line names a place-setting piece, EVE-147 has nothing to redraw on production.

Write down `<T>` before and `<T2>` after. The apply prints, per studio:

```
<studio> - added N of 56 (the rest were already there)[; skipped the 3 base chairs: …][, redrew R]
```

`added N` should equal that studio's `lacks N`. `redrew R` counts every base row the studio has once the add is done, changed or not (the update matches them all, the rows just added included), so expect 53 to 56, not the dry run's K.

### Check

Run the dry run again:

```
npm run catalog:standard -- --db PROD_DATABASE_URL --dry-run
```

Good: every studio you ran says `lacks 0 of …`, and every studio you ran with `--redraw` has no `--redraw would redraw` line. A studio you added to without `--redraw` keeps its redraw line as it was. A designer who has the catalog open sees the new rows after a reload.

A redraw line that comes BACK later for a studio you redrew is not a failed redraw. A designer who had one of its base rows open in the catalog drawer during the run, and saved it afterwards, wrote the drawing the drawer still held back over the new one: the drawer's save carries no "unchanged since" check (`saveProduct`, `lib/catalog/actions.ts`, writes the whole row). Running `--redraw` again for that studio puts the library's drawing back, and overwrites that designer's edit to the drawing, if they made one.

### Undo

Both undos select by your window, check the result against what the apply printed, and only then write, by id. A designer may have used the app while Step 2 ran, so the window can hold rows the run never touched: a product a customer added, a row a designer saved. Those must survive, and the backup cannot bring back a product created after it. So if a check fails, STOP and send me what the select returned.

To undo both, do the drawings FIRST, then the rows it added: the delete removes rows the drawings' select may count.

**Drawings it overwrote (`--redraw`).** Once per command you ran with `--redraw`, each with that command's own `<T>` and `<T2>`. List the rows it redrew that existed before it ran (Neon):

```sql
select count(*), string_agg(p.id::text, ',')
from products p join organizations o on o.id = p.organization_id
where o.kind = 'studio' and p.updated_at between '<T>' and '<T2>' and p.created_at < '<T>';
```

Check it before anything else: **the count equals the sum, over the studio lines of THIS command, of `redrew R` minus `added N`.** `redrew` counts every base row the studio has once the add is done, and the rows this command just added are left out by `created_at < '<T>'`.

- **Higher: STOP.** A designer saved some other row of theirs inside the window, and this undo would write the backup's drawing over their edit. (Or the database's clock runs behind your PC's, and some rows the command added look older than `<T>`. STOP either way.)
- **Lower: STOP. Do not widen the window.** `updated_at` here is written by the script on your PC, the same clock as `<T>` and `<T2>`, so a lower count is not the clock. Either a redrawn row was saved again after `<T2>` (widening would pull it back in, and the undo would overwrite that later save), or the window spans more than this one command.

When it holds, copy the second cell (the ids) into a file:

```
notepad backups/redraw-ids.txt
```

Paste (replacing whatever an earlier command left in it), save it as **UTF-8** (File, Save as, Encoding: UTF-8; never "Unicode" or UTF-16), and close. Then, in Git Bash, turn the backup's values for those ids into SQL. It reads the ids from the file, never from the command line (a Windows command line holds about 32,000 characters, about 15 studios of ids):

```
node -e 'const fs = require("fs"); const q = String.fromCharCode(39); const [backup, idsFile] = process.argv.slice(1); const raw = fs.readFileSync(idsFile); if (raw.includes(0)) { console.error(idsFile + " is not UTF-8 (saved as Unicode?): save it again as UTF-8 and run this again"); process.exit(1); } const want = new Set(raw.toString("utf8").split(/[\s,]+/).filter(Boolean)); const rows = JSON.parse(fs.readFileSync(backup, "utf8")).tables.products.filter((r) => want.has(r.id)); for (const r of rows) console.log("update products set appearance = " + (r.appearance == null ? "null" : "$eve$" + JSON.stringify(r.appearance) + "$eve$::jsonb") + ", updated_at = " + q + r.updated_at + q + " where id = " + q + r.id + q + ";"); console.error(rows.length + " of " + want.size + " ids found in the backup");' backups/2026-12-25-production-before-data-steps.json backups/redraw-ids.txt > backups/undo-redraw.sql
```

It says `N of M ids found in the backup`, where M is the count above. If it says instead that the file `is not UTF-8`, save `redraw-ids.txt` again as UTF-8 and run it again (a file saved as "Unicode" would otherwise match nothing and give `0 of M`).

- **N equal to M:** the usual case.
- **N lower than M:** the missing rows were created after the backup was taken and before this command ran: the base library of a studio that signed up in between, or the rows an earlier plain run of yours added. Their drawing was already the library's when they were created, so the redraw changed nothing that needs undoing, and the file leaves them alone. At `0 of M` the file is empty and there is nothing to run, but still run the dry run below: if a studio that had a redraw line before the apply now shows none, STOP. The ids did not match, probably because of the ids file's encoding, and the redraw is still in place.

Open `backups/undo-redraw.sql`, paste it into the SQL Editor and run it: each line puts one row's `appearance` and `updated_at` back as the backup has them. Then the dry run should print the same redraw lines it printed before the apply.

**Rows it added.** List the candidates (Neon):

```sql
select o.name as studio, p.id, p.name, p.created_at
from products p join organizations o on o.id = p.organization_id
where o.kind = 'studio' and p.created_at between '<T>' and '<T2>'
order by o.name, p.name;
```

Check both, before anything else:

- **The row count equals the sum of the apply's `added N`**, over every studio line. (If you ran several Step 2 commands, select from the first one's `<T>` to the last one's `<T2>`, and sum over all their lines.)
- **Every row's name is one of that studio's `+` lines** in the dry run you ran just before the apply.

Higher than the sum, or a name that is not on that studio's `+` lines: STOP. The extra rows are a customer's. Lower: your PC's clock and the database's differ by a few seconds; select again with `<T>` a minute earlier and `<T2>` a minute later, and both checks must then hold exactly.

When both hold, the list is exactly the rows the run added. Their ids, ready to paste (with the same `<T>` and `<T2>` the checks held for):

```sql
select count(*), string_agg(quote_literal(p.id::text), ', ')
from products p join organizations o on o.id = p.organization_id
where o.kind = 'studio' and p.created_at between '<T>' and '<T2>';
```

Its count must be the same sum again (a row that arrived between the two selects would show here). If it is not, STOP. If it is, delete those ids and no others:

```sql
delete from products where id in (<paste the ids>);
```

Only while nobody has placed one in a design. If somebody has, archive it instead of deleting it (`update products set archived = true where id in (…)`): a placed product is archived, never deleted (F-4.5).

**Everything at once:** Neon's point-in-time restore of the production branch to `<T>` (see `restore.md`, "Before you restore anything"). It also takes back whatever a customer saved after `<T>`, so prefer the queries above.

## Step 3: EVE-149, the 16 supplier rows from PR #89

**What PR #89 says:** develop has 16 corrected rows (11 of סמי שנדליר, 5 of דקור ליין); only `appearance`, and `category_fields` where it differs, changed; "move them with the live-data-changes procedure". It names no command.

**What exists, and why it is not safe for this:**

- `scripts/supplier-seed.ts <sami|decor> --refresh --no-photos` is the only script that writes these rows. It has no `--db` (it writes wherever `DATABASE_URL` points). Its `--dry-run` never opens the database: it lists the data file, so it cannot show what would change. `--refresh` rewrites EVERY row of the supplier (457 for Sami, 100 for Decor: name, size, category, spec, drawing, shades, and un-archives them) and the supplier's profile. And if the supplier is missing, it CREATES the organisation and its login, with the password written in the repo's data file.
- No script copies products between databases. `copy-venue` copies venues only.

**So first see whether there is anything to move.** Read-only (Neon):

```sql
select id, name, kind from organizations
where id in ('fa5d09dc-5b1a-575c-bea7-3985ebdcb5d1', '69a902c7-597a-5926-9134-e94383b5a011')
   or name like 'סמי שנדליר%' or name like 'דקור ליין%';

select count(*) from products where id in (
  'abddb6b9-fc22-52f7-b2c9-8a541ce06a60', '76d600c3-be74-5ced-8321-318b7d80d1a1',
  'fb3e2c43-0523-580e-99db-85e732f74d34', 'd01c316c-f6d1-5224-965a-e22e1a5ef057',
  '543f4bf7-17b5-5b10-b8d4-53aa56fd6b27', 'f1d60c77-0aa5-5407-8c3b-2c6388e43bb3',
  '7da49f33-847f-5223-ac4d-01191b740308', '5c24bf4c-25d0-599c-917a-4df7f25ad41e',
  '1efd5ca4-718f-5a9a-96fb-0e883c6af67a', '9a1fb56b-0f5b-5f67-a9b1-34e184251346',
  'c73711c8-b62b-57fe-b517-826ae97eb4e7', 'b1014e93-5513-5ce8-a79c-40325a630dd8',
  '94a8c1fc-b94e-5c5e-9d55-e232ed684ef2', 'ca6d908c-456e-5d7f-8df5-98d41d4ef4b9',
  'd7679382-7493-5642-87c5-50e3d2a1d6a7', 'aebdd340-1951-5def-b2dd-d67e885e0bcb'
);
```

The ids are fixed: UUIDv5 over the supplier's domain and the product's key (`scripts/data/suppliers/build.ts`), so a row has the same id on every database the seed has run on. All 16 were derived again from the repo's data on 2026-12-25 and match PR #89's table. The two organisations would be `fa5d09dc-5b1a-575c-bea7-3985ebdcb5d1` (סמי שנדליר) and `69a902c7-597a-5926-9134-e94383b5a011` (דקור ליין).

| Result | What to do |
| --- | --- |
| The first query returns nothing, and the count is `0` | Production has no Sami or Decor catalog. Nothing to move: EVE-149's data step does not apply to production. Do NOT run `supplier-seed` against production to make it apply: putting the suppliers on production is its own decision (it opens supplier logins whose passwords are in the repo). |
| `16` | Stop and tell me. Do not use `supplier-seed --refresh`. The smallest safe tool is below; it does not exist yet. |
| anything in between | Stop and tell me. |
| the count is `0`, but the first query returns anything | Stop and tell me. A Sami or Decor organisation exists (the seed's, or one made by hand under another id) without these rows, and it may hold copies of its own. |

**The tool, if it turns out to be needed** (`scripts/supplier-rows-sync.ts`, about 60 lines, shaped like `refile-setting-rows.ts`):

- `--db <ENV_VAR>` (default `DATABASE_URL`), a dry run by default, `--apply` to write; `database: <host>` printed first.
- The 16 ids fixed in the file, each with its supplier and key, from PR #89.
- For each row: build it from the repo data the way the seed does (`toProductRow(productOf(supplier, def), orgIdOf(supplier))`), read the row on the target, and print `same`, `differs: appearance`, `differs: category_fields` or `missing`.
- `--apply` updates only `appearance`, `category_fields` and `updated_at`, only on rows that differ, `where id = … and organization_id = <the supplier's id>`. It never inserts, and never touches organisations, logins, photos or shades.
- Its check is its own dry run: every row `same`.

## After: what to send me

1. The backup: its file name and the host line from the check.
2. The migration status line.
3. Step 1: the dry run's last line, the apply's `moved N`, and the moved ids (or "0 of M, nothing to move").
4. Step 2: the dry run's per-studio lines (the `+` lists can stay out), the command or commands you ran, the apply's lines, and the second dry run.
5. Step 3: the result of the two queries.
6. Anything that did not look the way this runbook says.

With that: EVE-132 closes once Steps 1 and 2 are done. EVE-147 closes once the redraw has run for every studio that needed it, or the dry run showed none did. EVE-149's production data step closes when Step 3 shows 0 rows (or, if it shows 16, once the tool above is built and run).

## Not verified (⚠)

- ⚠ **What production holds.** Nobody but you reads production, so every "expect" above about its studios and rows comes from the source and from the same dry runs on develop, not from production itself.
- ⚠ **That production has no Sami or Decor catalog.** The suppliers were seeded on develop only as of 2026-11-25, and I found no later record of a production seed. Step 3's first query settles it.
- ⚠ **The undo queries have run only on a throwaway local Postgres**, not on Neon. The Neon SQL Editor itself (several statements in one paste) was not tried.
- ⚠ **How far back Neon can restore** depends on the production project's plan (`restore.md` says six hours, seven days on Launch).

## Verified on 2026-12-25

- Every command name and flag against `package.json` and the scripts' own argument parsing: `catalog:refile-setting` → `scripts/refile-setting-rows.ts` (`--db <VAR>`, `--apply`); `catalog:standard` → `lib/catalog/standard/backfill.ts` (`--db <VAR>`, `--dry-run`, `--redraw`, `--retire`, one bare org id); `db:migrate:prod` → `scripts/db-migrate.ts --prod` (`--status`); `scripts/backup-db.ts <out.json>` (reads `DATABASE_URL` only).
- `npm run <script> -- --db …` passes its flags through in both Git Bash and PowerShell (npm 11.19.1); `--db=…` falls back to develop. Both tried with a made-up variable name, so neither reached a database.
- The backup one-liner, with a fake `.env.local`: the shell value wins over the file, the URL arrives intact, and a missing `PROD_DATABASE_URL` stops the script.
- Both dry runs against develop (output shapes above). Nothing was applied there.
- **A rehearsal of this runbook on a throwaway local Postgres** (all 42 migrations; two studios and a supplier, one studio holding two old-drawing starter rows, a reshaped table and its own plate and glasses), with every command above typed as written and a temporary `.env.local` whose `PROD_` names pointed at it. The backup, the migration status, Step 1 (dry run, apply, check, undo, apply again), and Step 2 with the Jira command (dry run, the edited-row query, apply, check, both undos) all printed what this runbook says. After the undos the dry run was identical to the one before the apply, and every product row matched the backup value by value except the re-filed plate. The supplier's plate and "כוס עם תחתית" were left in כוסות.
- **A second rehearsal of Step 2's undos, after review** (a fresh local database). Four studios covered the dry-run table: exactly the 6 pieces (with a redraw line naming the other 13), the whole library, two deleted tables, and a studio that signed up after the backup.
  - **A quiet window:** both checks held (64 rows = the sum of `added`; 160 ids = the sum of `redrew − added`), and the generator said `104 of 160` (the late studio's 56 rows). After the undos the dry run was identical to the one before the apply, and every backup row matched value by value.
  - **A busy window:** a customer added a product and a designer saved one of their own rows while the run was in flight. Both checks said STOP (65 against 64, with a name on no `+` line; 161 against 160). Nothing was written, and both rows were intact. The old window delete would have removed the customer's product.
  - The generator read a 90 KB ids file, past what a Windows command line holds.
- **A third rehearsal, of the Recommended flow** (the plain run for every studio, then `--redraw` for one new studio, then for one with stale rows, each command in its own window).
  - The drawings undo once per `--redraw` command passed each time (56 = 56). For the new studio the generator said `0 of 56`: its rows came from the earlier plain run, after the backup.
  - The rows-added undo, over the first `<T>` to the last `<T2>`, passed all three checks (56 rows, the names, and 56 again on the ids query).
  - Afterwards the dry run was identical to the one before the three commands, and all 226 product rows matched the backup.
  - Both mistakes stop: one window for the two `--redraw` commands gave 56 against 112, and the drawings check run after the delete gave 0 against 56.
- The 16 ids, re-derived from `scripts/data/suppliers/`; #84, #85, #86 and #89 are in master; production's deployment is `8e4f6622`.
