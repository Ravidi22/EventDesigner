// npm run accounts:reset-two-factor -- --user <email> [--prod] [--yes]
//
// A person lost their phone AND their backup codes (EVE-49): Eve's team turns their two-step sign-in
// off, so the password alone signs them in again and they can set it up anew. Only after the team has
// satisfied itself who is asking — this is the one way round the second step, and it is written to
// the business's log as done by "צוות Eve" (lib/auth/reset-two-factor.ts).
//
// Without --yes it only says whom it would reset. DATABASE_URL by default (.env.local); --prod uses
// PROD_DIRECT_URL, the production branch's direct host (memory "neon-branches-and-production-accounts").
import { config } from "dotenv";
config({ path: ".env.local" });
config();

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = arg("--user");
  if (!email || email.startsWith("--")) {
    console.error("Usage: npm run accounts:reset-two-factor -- --user <email> [--prod] [--yes]");
    process.exit(2);
  }
  const prod = process.argv.includes("--prod");
  if (prod) {
    if (!process.env.PROD_DIRECT_URL) {
      console.error("--prod needs PROD_DIRECT_URL in .env.local");
      process.exit(2);
    }
    process.env.DATABASE_URL = process.env.PROD_DIRECT_URL;
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  console.log(`database: ${prod ? "PRODUCTION" : new URL(url).hostname}`);

  const { eq, sql } = await import("drizzle-orm");
  const { db } = await import("@/lib/db");
  const { users } = await import("@/lib/db/schema");
  const { resetTwoFactor } = await import("@/lib/auth/reset-two-factor");

  const address = email.trim().toLowerCase();
  const [person] = await db()
    .select({ id: users.id, kind: users.kind, organizationId: users.organizationId, on: users.twoFactorEnabled })
    .from(users)
    .where(eq(sql`lower(${users.email})`, address))
    .limit(1);
  if (!person) {
    console.error(`no account has the address ${address}`);
    process.exit(1);
  }
  console.log(`person ${person.id} (${person.kind}${person.organizationId ? `, business ${person.organizationId}` : ""}) — two-step is ${person.on ? "ON" : "already off"}`);
  if (!process.argv.includes("--yes")) {
    console.log("dry run — nothing changed. Add --yes to turn it off.");
    process.exit(0);
  }
  const done = await resetTwoFactor(db(), address);
  console.log(done ? `two-step sign-in is off for ${done.userId}${done.organizationId ? "; written to the business's log" : ""}` : "no account (gone meanwhile)");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
