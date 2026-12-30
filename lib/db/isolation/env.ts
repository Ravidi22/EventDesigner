// Imported FIRST by lib/db/verify-isolation.ts: the run reaches no outside service. No mail is sent, no
// bucket or calendar is touched — files go to the local driver's folder, and every vendor seam reads
// "not configured". The database is the one given in DATABASE_URL, and the runner refuses anything
// that is not this machine — CI's own Postgres is on localhost too. Nothing in the environment
// switches that off: CI=true used to, and one workflow that read DATABASE_URL from a secret would have
// run this against a real database (PR #2 review).
//
// It also gives the run Next's AsyncLocalStorage (../script-async-storage.ts), so that a view inside
// db:verify:view-as is marked the way a request is.
import "../script-async-storage";
import { whyNotLocal } from "@/lib/db/local-url";

for (const key of [
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "R2_PRIVATE_BUCKET",
  "R2_JURISDICTION",
  "NEXT_PUBLIC_R2_PUBLIC_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_REDIRECT_URI",
  "GOOGLE_TOKEN_KEY",
]) {
  delete process.env[key];
}
// The runs issue documents, so billing is open for them; db:verify:billing closes it for its own case.
process.env.NEXT_PUBLIC_BILLING_OPEN = "1";
process.env.BETTER_AUTH_SECRET ??= "isolation-test-only-not-a-secret-0123456789";

/** Why this database must not be used, or null. `ci` is only for the message: it allows nothing.
 *
 *  The host is read the way the DRIVER reads it (`whyNotLocal`, lib/db/local-url.ts — PR #110
 *  re-review): a second "@" or any "," in the authority is refused, every host in postgres.js's own
 *  list must be this machine, and an empty host (which the driver would fill from PGHOST) is refused. */
export function refusal(url: string | undefined, ci: boolean): string | null {
  if (!url) return "DATABASE_URL is not set - point it at a local Postgres (see the script's header).";
  const why = whyNotLocal(url);
  if (!why) return null;
  if (why === "is not a URL") return "DATABASE_URL is not a URL.";
  return `DATABASE_URL ${why}. This test creates and deletes organisations: it runs only against a Postgres on this machine${ci ? " (CI's own Postgres is on localhost)" : ""}.`;
}
