// One-off (2026-11-30, the test evaluation): the base library's 160×160 now seats 12 (was 8) and its
// 240×120 seats 12 (was 10) — lib/catalog/standard/items.ts. The install never overwrites a row a
// studio already has, so every studio's existing copy still says 8 and 10. This moves them to 12,
// ONLY where the copy still holds the old number: a studio that set its own count keeps it.
//
// It never ADDS a row — the new 480×120 reaches new studios at sign-up only (Ravid: not pushed to the
// existing ones). Existing drawings keep their tables' seat counts: a catalog row never re-seats a laid
// room.
//
//   npx tsx scripts/table-seats-2026-11-30.ts --dry            → count what would change (develop)
//   npx tsx scripts/table-seats-2026-11-30.ts                  → do it on develop (DATABASE_URL)
//   npx tsx scripts/table-seats-2026-11-30.ts --prod --dry     → count on PRODUCTION (PROD_DIRECT_URL)
//   npx tsx scripts/table-seats-2026-11-30.ts --prod           → do it on production — asks you to type "prod"
//
// A JSON backup of every row it would touch (id, organisation, category_fields before) is written to
// backups/ BEFORE any write.
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { and, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/lib/db/schema";
import { standardProductId } from "@/lib/catalog/standard/id";

const args = new Set(process.argv.slice(2));
const prod = args.has("--prod");
const dry = args.has("--dry");

/** key, the number the library used to say, the number it says now. */
const CHANGES: [key: string, from: number, to: number][] = [
  ["table-square-160", 8, 12],
  ["table-rect-240x120", 10, 12],
];

const hostOf = (url: string) => url.replace(/\/\/[^@]*@/, "//***@").split("/")[2] ?? "?";

async function main() {
  const varName = prod ? "PROD_DIRECT_URL" : "DATABASE_URL";
  const url = process.env[varName];
  if (!url) throw new Error(`${varName} is not set in .env.local`);
  const client = postgres(url, { max: 1, prepare: false, connect_timeout: 15 });
  const db = drizzle(client, { schema });
  console.log(`${prod ? "PRODUCTION" : "develop"} — ${varName} (${hostOf(url)})${dry ? " — dry run" : ""}`);
  try {
    const studios = await db.select({ id: schema.organizations.id, name: schema.organizations.name }).from(schema.organizations).where(eq(schema.organizations.kind, "studio"));
    type Row = { id: string; organizationId: string; categoryFields: unknown; key: string; from: number; to: number };
    const found: Row[] = [];
    for (const [key, from, to] of CHANGES) {
      const ids = studios.map((o) => standardProductId(o.id, key));
      if (!ids.length) continue;
      const rows = await db
        .select({ id: schema.products.id, organizationId: schema.products.organizationId, categoryFields: schema.products.categoryFields })
        .from(schema.products)
        .where(and(inArray(schema.products.id, ids), sql`(${schema.products.categoryFields}->>'seats')::int = ${from}`));
      for (const r of rows) found.push({ ...r, key, from, to });
      console.log(`  ${key}: ${rows.length} of ${studios.length} studios still at ${from} → ${to}`);
    }
    if (found.length === 0) {
      console.log("nothing to change");
      return;
    }
    mkdirSync("backups", { recursive: true });
    const backup = `backups/table-seats-2026-11-30-${prod ? "prod" : "develop"}-${Date.now()}.json`;
    writeFileSync(backup, JSON.stringify(found, null, 2));
    console.log(`backup: ${backup}`);
    if (dry) return;
    if (prod) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = await rl.question(`Update ${found.length} row(s) on PRODUCTION? Type "prod" to go on: `);
      rl.close();
      if (answer.trim() !== "prod") {
        console.log("stopped — nothing written");
        return;
      }
    }
    let written = 0;
    for (const [key, from, to] of CHANGES) {
      const ids = found.filter((r) => r.key === key).map((r) => r.id);
      if (!ids.length) continue;
      const done = await db
        .update(schema.products)
        .set({ categoryFields: sql`jsonb_set(${schema.products.categoryFields}, '{seats}', ${String(to)}::jsonb)` })
        .where(and(inArray(schema.products.id, ids), sql`(${schema.products.categoryFields}->>'seats')::int = ${from}`))
        .returning({ id: schema.products.id });
      written += done.length;
      console.log(`  ${key}: ${done.length} row(s) now seat ${to}`);
    }
    console.log(`done — ${written} row(s) updated`);
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
