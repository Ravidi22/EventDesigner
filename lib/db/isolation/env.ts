// Imported FIRST by lib/db/verify-isolation.ts: the run reaches no outside service. No mail is sent, no
// bucket or calendar is touched — files go to the local driver's folder, and every vendor seam reads
// "not configured". The database is the one given in DATABASE_URL, and the runner refuses anything
// that is not this machine — CI's service container is localhost too. Nothing in the environment
// switches that off: CI=true used to, and one workflow that read DATABASE_URL from a secret would have
// run this against a real database (PR #2 review).
import postgres from "postgres";

for (const key of [
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "R2_JURISDICTION",
  "NEXT_PUBLIC_R2_PUBLIC_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_REDIRECT_URI",
  "GOOGLE_TOKEN_KEY",
]) {
  delete process.env[key];
}
process.env.BETTER_AUTH_SECRET ??= "isolation-test-only-not-a-secret-0123456789";

export const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];

/** Why this database must not be used, or null. `ci` is only for the message: it allows nothing.
 *
 *  The host is read the way the DRIVER reads it, not only the way WHATWG URL does (PR #110
 *  re-review). postgres.js takes the authority after the FIRST "@", percent-decodes it and splits it
 *  on "," into a list it fails over along; WHATWG takes the host after the LAST "@". So
 *  `postgres://u:p@ep-x.neon.tech,x@127.0.0.1/db` read as 127.0.0.1 here while the driver dialled
 *  Neon. Now a second "@" or any "," in the authority is refused outright, and every host in the
 *  driver's own list (postgres(url).options.host: lazy, it opens no connection) must be this machine
 *  — an empty host included, which the driver would fill from PGHOST. */
export function refusal(url: string | undefined, ci: boolean): string | null {
  if (!url) return "DATABASE_URL is not set - point it at a local Postgres (see the script's header).";
  const elsewhere = (host: string) =>
    `DATABASE_URL points at ${host || "no host (the driver would use PGHOST)"}. This test creates and deletes organisations: it runs only against a Postgres on this machine${ci ? " (CI's service container is localhost)" : ""}.`;
  let host: string;
  let driverHosts: string[];
  try {
    host = new URL(url).hostname;
    driverHosts = postgres(url).options.host;
  } catch {
    return "DATABASE_URL is not a URL.";
  }
  const authority = url.slice(url.indexOf("://") + 3).split(/[?/]/)[0];
  if (authority.split("@").length > 2 || authority.includes(",")) {
    return `DATABASE_URL names more than one host (a second "@" or a "," before the path): the driver would not connect where it seems to. ${elsewhere(host)}`;
  }
  const remote = driverHosts.find((h) => !LOCAL_HOSTS.includes(h));
  if (remote !== undefined) return elsewhere(remote);
  if (!LOCAL_HOSTS.includes(host)) return elsewhere(host);
  return null;
}
