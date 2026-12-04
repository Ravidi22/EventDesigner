// npm run files:rebase -- --scan [--db <ENV_VAR>]
// npm run files:rebase -- --from <old base> --to <new base> [--apply] [--db <ENV_VAR>]
//
// Moves stored file URLs from one public base to another (EVE-93, lib/files/rebase.ts): the day the
// photo bucket leaves its `r2.dev` address for the studio's own media domain, every row that names
// the old address is rewritten here. The bucket and the keys do not change — only the address in
// front of them.
//
//   --scan    reads only: every base that one of OUR stored URLs is served from, with how many rows
//             hold it and what this deployment calls it (current / retired / local / unknown).
//             Exits 1 when a base is UNKNOWN — a row the app no longer recognises as its own.
//   --from/--to without --apply is a DRY RUN: the rows that would change, per column.
//   --apply   rewrites them, in one transaction. A column the database refuses to change (a frozen
//             billing document) is reported and left; the old base then stays in
//             NEXT_PUBLIC_R2_RETIRED_URLS for as long as that row exists.
//
// Order on the day (the launch checklist, EVE-99):
//   1. media.<domain> serves the bucket; the old address STILL serves it too.
//   2. Deploy with NEXT_PUBLIC_R2_PUBLIC_URL=<new> and NEXT_PUBLIC_R2_RETIRED_URLS=<old>.
//   3. files:rebase --from <old> --to <new>            (read the counts)
//   4. files:rebase --from <old> --to <new> --apply
//   5. files:rebase --scan                             (the old base is gone, or names what is left)
//   6. Only then turn the old address off.
//
// The database is DIRECT_URL, else DATABASE_URL, or the variable named by --db (PROD_DIRECT_URL for
// production — the scripts' convention, memory "neon-branches-and-production-accounts"). Only the
// host is ever printed.
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import postgres from "postgres";
import { parseBases } from "@/lib/files/keys";
import { STORED_URL_PATTERN, classifyBase, cleanBase, rebaseRefusal } from "@/lib/files/rebase";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

interface Column {
  table: string;
  column: string;
  type: string;
}

const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;

async function main() {
  const scan = process.argv.includes("--scan");
  const apply = process.argv.includes("--apply");
  const from = cleanBase(arg("--from"));
  const to = cleanBase(arg("--to"));

  if (!scan) {
    const refused = rebaseRefusal(arg("--from"), arg("--to"));
    if (refused) {
      console.error(refused);
      console.error("usage: npm run files:rebase -- --scan | --from <old base> --to <new base> [--apply]  [--db <ENV_VAR>]");
      process.exit(2);
    }
  }

  const envName = arg("--db") ?? (process.env.DIRECT_URL ? "DIRECT_URL" : "DATABASE_URL");
  const url = process.env[envName];
  if (!url) throw new Error(`${envName} is not set`);
  console.log(`database: ${new URL(url).host} (${envName})`);

  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  try {
    // Every column that can hold text. A URL of ours sits in a plain column (products.image_url),
    // inside JSON (an appearance's texture, a sketch's photo) or nowhere — asking the catalog
    // rather than keeping a list means a column added next month is covered the day it is added.
    const columns = await sql<Column[]>`
      select c.table_name as "table", c.column_name as "column", c.data_type as "type"
      from information_schema.columns c
      join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
      where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
        and c.data_type in ('text', 'character varying', 'json', 'jsonb')
      order by c.table_name, c.column_name`;

    if (scan) {
      const known = {
        current: cleanBase(process.env.NEXT_PUBLIC_R2_PUBLIC_URL),
        retired: parseBases(process.env.NEXT_PUBLIC_R2_RETIRED_URLS),
      };
      const totals = new Map<string, { rows: number; where: string[] }>();
      for (const c of columns) {
        const found = await sql.unsafe<{ base: string; n: number }[]>(
          `select m[1] as base, count(*)::int as n
           from ${ident(c.table)}, regexp_matches(${ident(c.column)}::text, $1, 'g') as m
           group by 1`,
          [STORED_URL_PATTERN],
        );
        for (const { base, n } of found) {
          const entry = totals.get(base) ?? { rows: 0, where: [] };
          entry.rows += n;
          entry.where.push(`${c.table}.${c.column} ${n}`);
          totals.set(base, entry);
        }
      }
      if (totals.size === 0) console.log("no stored file URLs with an absolute base (local /api/files URLs are relative and are not listed)");
      let unknown = 0;
      for (const [base, { rows, where }] of [...totals].sort((a, b) => b[1].rows - a[1].rows)) {
        const kind = classifyBase(base, known);
        if (kind === "unknown") unknown++;
        console.log(`\n${kind.toUpperCase().padEnd(8)} ${base} — ${rows} URLs`);
        for (const w of where) console.log(`           ${w}`);
      }
      console.log(`\nserving from: ${known.current ?? "(NEXT_PUBLIC_R2_PUBLIC_URL is not set)"}${known.retired.length ? ` · retired: ${known.retired.join(", ")}` : ""}`);
      if (unknown) {
        console.error(`\n${unknown} base(s) this deployment does not know. Rows on them are not recognised as the app's own files: rewrite them (--from/--to) or list the base in NEXT_PUBLIC_R2_RETIRED_URLS.`);
        process.exit(1);
      }
      return;
    }

    const needle = `%${from!.replace(/[\\%_]/g, "\\$&")}/%`;
    const plan: (Column & { rows: number })[] = [];
    for (const c of columns) {
      const [{ n }] = await sql.unsafe<{ n: number }[]>(
        `select count(*)::int as n from ${ident(c.table)} where ${ident(c.column)}::text like $1`,
        [needle],
      );
      if (n) plan.push({ ...c, rows: n });
    }
    console.log(`\n${from}  →  ${to}`);
    if (plan.length === 0) {
      console.log("no row names the old base — nothing to do");
      return;
    }
    for (const p of plan) console.log(`  ${String(p.rows).padStart(6)}  ${p.table}.${p.column}`);
    const total = plan.reduce((sum, p) => sum + p.rows, 0);
    if (!apply) {
      console.log(`\ndry run — ${total} rows in ${plan.length} columns would change. Add --apply to rewrite them.`);
      return;
    }

    const refusedBy: string[] = [];
    let changed = 0;
    await sql.begin(async (tx) => {
      for (const p of plan) {
        const cast = p.type === "json" || p.type === "jsonb" ? `::${p.type}` : "";
        try {
          // A savepoint per column: a table that refuses the update (billing_documents_frozen) must
          // not take the other columns' rewrites down with it.
          const done = await tx.savepoint((sp) =>
            sp.unsafe(
              `update ${ident(p.table)} set ${ident(p.column)} = replace(${ident(p.column)}::text, $1, $2)${cast}
               where ${ident(p.column)}::text like $3`,
              [from + "/", to + "/", needle],
            ),
          );
          changed += done.count;
        } catch (error) {
          refusedBy.push(`${p.table}.${p.column} (${p.rows} rows): ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
        }
      }
    });
    console.log(`\nrewrote ${changed} rows.`);
    if (refusedBy.length) {
      console.log(`\nleft as they were — keep ${from} in NEXT_PUBLIC_R2_RETIRED_URLS, and keep it serving, while these rows exist:`);
      for (const r of refusedBy) console.log(`  ${r}`);
    } else {
      console.log("Run --scan to confirm the old base is gone before turning its address off.");
    }
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
