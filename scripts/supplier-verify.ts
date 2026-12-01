// Reads the seeded suppliers back from the database (never prints a URL): each organisation's kind,
// profile and login, and its rows as the marketplace would list them — public, not archived, with a
// photo, shades with photos, an appearance — so "seeded" is a fact read back, not a log line.
//   npx tsx scripts/supplier-verify.ts
import { config } from "dotenv";
config({ path: ".env.local" });
config();
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { authAccounts, organizations, productVariants, products, studioSettings, users } from "@/lib/db/schema";
import { KISS } from "./data/suppliers/kiss";
import { DECOR } from "./data/suppliers/decor";
import { SAMI } from "./data/suppliers/sami";
import { orgIdOf } from "./data/suppliers/build";

async function main() {
  const d = db();
  for (const s of [KISS, DECOR, SAMI]) {
    const id = orgIdOf(s);
    const [org] = await d.select().from(organizations).where(eq(organizations.id, id));
    if (!org) {
      console.log(`${s.key}: not seeded`);
      continue;
    }
    const [set] = await d.select().from(studioSettings).where(eq(studioSettings.organizationId, id));
    const [user] = await d.select({ id: users.id, verified: users.emailVerified }).from(users).where(eq(users.email, s.login.email));
    const cred = user ? (await d.select({ id: authAccounts.id }).from(authAccounts).where(and(eq(authAccounts.userId, user.id), eq(authAccounts.providerId, "credential")))).length : 0;
    const rows = await d.select().from(products).where(eq(products.organizationId, id));
    const listed = rows.filter((r) => r.visibility === "public" && !r.archived);
    const vars = rows.length ? await d.select().from(productVariants).where(inArray(productVariants.productId, rows.map((r) => r.id))) : [];
    const cats: Record<string, number> = {};
    for (const r of listed) cats[r.category] = (cats[r.category] ?? 0) + 1;
    console.log(`${s.key}: org kind=${org.kind} "${org.name}" · profile phone=${set?.phone || "—"} logo=${set?.logoUrl ? "yes" : "no"} · login verified=${user?.verified} credential=${cred}`);
    console.log(`   rows ${rows.length}, listed on the marketplace ${listed.length}, with photo ${rows.filter((r) => r.imageUrl).length}, with appearance ${rows.filter((r) => r.appearance).length}`);
    console.log(`   shades ${vars.length}, with photo ${vars.filter((v) => v.imageUrl).length} · ${JSON.stringify(cats)}`);
  }
  process.exit(0);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
