// Re-file a studio's PLATES out of "כוסות" (EVE-132).
//
// Until 2026-12-18 one category, `tableware` "כלי שולחן וכוסות", held every piece of a place
// setting. It is now the glasses only, and plates have `plates` "צלחות ותחתיות". A studio row in
// `tableware` whose NAME says it is a plate (צלחת / תחתית / קערה) moves to `plates`; every other row
// stays. Studios only — a supplier's tableware rows (דקור ליין's) are glasses.
//
//   npx tsx scripts/refile-setting-rows.ts                       → dry run on develop (DATABASE_URL)
//   npx tsx scripts/refile-setting-rows.ts --apply               → write on develop (back up first)
//   npx tsx scripts/refile-setting-rows.ts --db PROD_DATABASE_URL → dry run on production (Ravid)
//
// Writes the `category` column of the listed rows and nothing else.
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { organizations, products } from "@/lib/db/schema";
import { isPlateName } from "@/lib/catalog/refile";

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const dbAt = args.indexOf("--db");
  const dbVar = dbAt >= 0 ? args[dbAt + 1] : "DATABASE_URL";
  const url = dbVar ? process.env[dbVar] : undefined;
  if (!url) {
    console.error(`${dbVar ?? "--db needs an env var name"} is not set in .env.local`);
    process.exit(1);
  }
  process.env.DATABASE_URL = url;
  console.log(`database: ${new URL(url).host}${apply ? "" : " (dry run — nothing is written)"}`);

  const studios = await db().select({ id: organizations.id, name: organizations.name }).from(organizations).where(eq(organizations.kind, "studio"));
  const studioName = new Map(studios.map((s) => [s.id, s.name]));
  const rows = studioName.size
    ? await db()
        .select({ id: products.id, organizationId: products.organizationId, name: products.name })
        .from(products)
        .where(and(eq(products.category, "tableware"), inArray(products.organizationId, [...studioName.keys()])))
    : [];
  const plates = rows.filter((r) => isPlateName(r.name));
  for (const r of plates) console.log(`  ${studioName.get(r.organizationId)} · ${r.id} · ${r.name}`);
  console.log(`${plates.length} of ${rows.length} studio rows in כוסות are plates${apply ? " — moving to צלחות ותחתיות" : ""}`);
  if (!apply || plates.length === 0) return;
  const moved = await db()
    .update(products)
    .set({ category: "plates" })
    .where(inArray(products.id, plates.map((r) => r.id)))
    .returning({ id: products.id });
  console.log(`moved ${moved.length}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
