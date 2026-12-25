// Is a Postgres URL a database on THIS machine, read the way the driver reads it? One answer for every
// script that destroys data or mails people when pointed at the wrong database: the isolation and
// verify runs (lib/db/isolation/env.ts), `db:reset` (lib/db/reset.ts) and the two sweeps
// (scripts/accounts-erase-due.ts, scripts/notifications-late-payments.ts). `npm run check:local-url`.
//
// PURE: it reads no environment variable, sets none, and opens no connection, so a script can ask it
// before anything else loads. lib/db/isolation/env.ts cannot be that module: it unsets the vendor keys
// as it loads.
//
// WHY THE DRIVER'S READING (PR #110 re-review; PR #120 review S2). Each of these scripts used to ask
// WHATWG `new URL(url).hostname`, which takes the host after the LAST "@". postgres.js takes the
// authority after the FIRST "@", percent-decodes it and splits it on "," into a list it fails over
// along. So `postgres://u:p@ep-x.neon.tech,x@127.0.0.1/db` read as 127.0.0.1 to the guard while the
// driver dialled Neon. Now:
//   - a second "@" or any "," in the authority is refused outright (the two parsers disagree there);
//   - every host in the driver's OWN list (`postgres(url).options.host`: lazy, it opens no connection)
//     must be this machine, and so must WHATWG's host;
//   - an empty host is refused: the driver would fill it from PGHOST.
// An "@" or a "," the password needs is written percent-encoded, and stays allowed.
import postgres from "postgres";

/** The names that mean this machine. Not "::1" or "[::1]" (PR #120 review N1): postgres.js splits a
 *  host on ":" for its port, so it reads `[::1]` as the host "[" and can never dial the IPv6 loopback
 *  from a URL. A URL naming it is refused, not passed. */
export const LOCAL_HOSTS: readonly string[] = ["localhost", "127.0.0.1"];

/** The hosts postgres.js would dial for this URL, from its own parse. Throws on what it cannot read. */
export function dialledHosts(url: string): string[] {
  return [...(postgres(url).options.host as string[])];
}

/** Why this URL is NOT a database on this machine, worded to follow "DATABASE_URL ", or null when it
 *  is. */
export function whyNotLocal(url: string): string | null {
  let host: string;
  let dialled: string[];
  try {
    host = new URL(url).hostname;
    dialled = dialledHosts(url);
  } catch {
    return "is not a URL";
  }
  const authority = url.slice(url.indexOf("://") + 3).split(/[?/]/)[0];
  if (authority.split("@").length > 2 || authority.includes(",")) {
    return 'names more than one host (a second "@" or a "," before the path), so the driver would not connect where it seems to';
  }
  if (!host) return "names no host (the driver would use PGHOST)";
  const remote = dialled.find((h) => !LOCAL_HOSTS.includes(h));
  if (remote !== undefined) return `points at ${remote || "no host"}`;
  if (!LOCAL_HOSTS.includes(host)) return `points at ${host}`;
  return null;
}

/** Where a sweep may run (accounts:erase-due, notifications:late-payments): this machine, or production
 *  with `--prod-ok` AND DATABASE_URL exactly the operator's PROD_DIRECT_URL. That second door is the
 *  sweeps' purpose (they are run on production by hand until a timer runs them), so it is kept, and it
 *  is an exact match of the whole string, never a host test. Anything else, Neon develop included, is
 *  refused. */
export function sweepTarget(url: string, prodOk: boolean, prodUrl: string | undefined): { target: "local" | "production" } | { refused: string } {
  if (prodOk && !!prodUrl && url === prodUrl) return { target: "production" };
  const why = whyNotLocal(url);
  return why ? { refused: `DATABASE_URL ${why}` } : { target: "local" };
}
