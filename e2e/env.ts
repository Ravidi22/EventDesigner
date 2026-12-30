// The one environment the browser tests build and serve the app in (EVE-56). Read by e2e/build.ts and
// e2e/playwright.config.ts, so the build and the server can never disagree.
//
// NOT A BYPASS: it is the app's own "not configured" state, the one every group of variables already has
// (lib/env/groups.ts). With no mail provider a sign-up needs no confirmation, with no Turnstile keys there is
// no bot check, with the waitlist unarmed a business opens at once. Nothing here is a switch the app reads
// "because this is a test", so there is nothing that could be left on in production.
//
// Every variable the app knows is set to "" unless it is named below. Unset is not enough: `next build` and
// `next start` fill what is UNSET from .env.local, which on a developer's machine is Neon develop and a real
// mail provider. An empty string is left alone.
import { KNOWN_VARIABLES } from "@/lib/env/groups";
import { whyNotLocal } from "@/lib/db/local-url";

export const PORT = Number(process.env.E2E_PORT || 3118);
export const BASE_URL = `http://localhost:${PORT}`;

/** The database the run may use, or a throw: a Postgres on this machine and nothing else. */
export function localDatabase(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Start a throwaway Postgres first (npm run db:local, see docs/runbooks/browser-tests.md).");
  const why = whyNotLocal(url);
  if (why) throw new Error(`DATABASE_URL ${why}. The browser tests write businesses and events: they run only against a Postgres on this machine.`);
  return url;
}

export function appEnv(): Record<string, string> {
  const database = localDatabase();
  return {
    ...Object.fromEntries(KNOWN_VARIABLES.map((name) => [name, ""])),
    DATABASE_URL: database,
    DIRECT_URL: database,
    APP_URL: BASE_URL,
    // Signs the sessions of a database that is thrown away with the run.
    BETTER_AUTH_SECRET: "e2e-only-not-a-secret-0123456789abcdef",
    // Flow 5 issues an invoice and a receipt. The same switch production opens billing with, not a test's own.
    NEXT_PUBLIC_BILLING_OPEN: "1",
    NEXT_TELEMETRY_DISABLED: "1",
  };
}
