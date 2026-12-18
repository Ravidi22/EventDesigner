// npm run notifications:late-payments [-- --yes] [--today yyyy-mm-dd] [--prod-ok]
//
// The late-payments sweep (EVE-36, lib/notifications/late-payments.ts) until a timer runs it once a
// day (EVE-53, parked with the environment): every client installment past its day and unpaid rings
// its studio's bell and mails the owner and designers — once per installment, ever.
//
// A DRY RUN unless --yes: prints what it would announce.
// It MAILS REAL PEOPLE, so it refuses any database but this machine's, unless --prod-ok AND
// DATABASE_URL is exactly PROD_DIRECT_URL — the same door as accounts:erase-due. Develop's Neon
// branch holds real studios and is never swept from here.
import { config } from "dotenv";
import { israelToday } from "@/lib/billing/rules";
config({ path: ".env.local" });
config();

const LOCAL = ["localhost", "127.0.0.1", "::1", "[::1]"];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const host = new URL(url).hostname;
  const prod = process.argv.includes("--prod-ok") && !!process.env.PROD_DIRECT_URL && url === process.env.PROD_DIRECT_URL;
  if (!LOCAL.includes(host) && !prod) {
    console.error(`DATABASE_URL points at ${host}. This sweep mails real people: local only, or --prod-ok with DATABASE_URL set to PROD_DIRECT_URL.`);
    process.exit(2);
  }
  // The Israeli day, the one לגבייה reads (israelToday, lib/billing/rules.ts) — never UTC's.
  const today = arg("--today") ?? israelToday();
  if (!ISO_DATE.test(today)) throw new Error("--today must be yyyy-mm-dd");
  const dryRun = !process.argv.includes("--yes");

  const { findLatePayments, announceLatePayments } = await import("@/lib/notifications/late-payments");
  const { emailEnabled } = await import("@/lib/email/config");
  console.log(`database: ${prod ? "PRODUCTION" : host} · today: ${today} · email: ${emailEnabled() ? "on" : "off (bell only)"}`);

  const found = await findLatePayments(today);
  if (found.length === 0) console.log("nothing new is late");
  for (const p of found) console.log(`  ${p.organizationId}  ${p.clientName}  ${p.amount} ₪  due ${p.dueDate}`);
  if (dryRun) {
    if (found.length) console.log("\ndry run — nothing written, nobody mailed. Add --yes to announce.");
  } else {
    await announceLatePayments(found);
    console.log(`announced ${found.length}`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
