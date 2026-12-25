// npm run check:local-url — lib/db/local-url.ts, the one reading of "is this database on this machine"
// behind the isolation and verify runs, db:reset and the two sweeps. Each crafted URL is checked twice:
// first that postgres.js really dials Neon for it (its own parse, which opens no connection), so a
// driver that changes how it reads a URL fails THIS check rather than a database; then that the guard
// refuses it.
import { LOCAL_HOSTS, dialledHosts, sweepTarget, whyNotLocal } from "./local-url";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const NEON = "ep-cool-1.eu-central-1.aws.neon.tech";

// This machine.
assert(whyNotLocal("postgres://eve:eve@127.0.0.1:55432/eve") === null, "127.0.0.1 is local");
assert(whyNotLocal("postgres://eve:eve@localhost:5432/eve") === null, "localhost is local");
assert(whyNotLocal("postgres://eve:p%40s%2Cs@127.0.0.1:55432/eve") === null, 'an encoded "@" or "," in the password is local');
assert(dialledHosts("postgres://eve:p%40s%2Cs@127.0.0.1:55432/eve").join() === "127.0.0.1", "…and the driver dials only this machine for it");

// Elsewhere, plainly.
assert(whyNotLocal(`postgres://u:p@${NEON}/neondb`) === `points at ${NEON}`, "a remote host is refused, by name");
assert(whyNotLocal("not a url") === "is not a URL", "a non-URL is refused");

// PR #110 re-review / PR #120 review S2: WHATWG URL reads the host after the LAST "@"; postgres.js after
// the FIRST, and splits it on "," into a list it fails over along.
for (const [url, what] of [
  [`postgres://u:p@${NEON},x@127.0.0.1/db`, 'a "," and a second "@" (the review\'s URL)'],
  [`postgres://u:p@127.0.0.1,${NEON}/db`, 'a "," (a fail-over list)'],
  [`postgres://u:p@127.0.0.1%2C${NEON}/db`, 'a percent-encoded ","'],
] as const) {
  assert(dialledHosts(url).includes(NEON), `the driver dials Neon for ${what}`);
  assert(whyNotLocal(url) !== null, `a URL with ${what} is refused`);
}
assert(new URL(`postgres://u:p@${NEON},x@127.0.0.1/db`).hostname === "127.0.0.1", "…the review's URL reads as 127.0.0.1 to WHATWG, which is how it passed the old guards");
// A second "@" alone the driver happens to read like WHATWG today (with no "," it re-parses the URL);
// refused all the same, since the two read the user, and so the host, from different "@"s.
assert(whyNotLocal(`postgres://u:p@${NEON}@127.0.0.1/db`) !== null, 'a URL with a second "@" is refused');
// No host: with credentials WHATWG will not read it at all; without, it reads "" and the driver would
// fill the host from PGHOST. Refused either way.
assert(whyNotLocal("postgres://u:p@/db") === "is not a URL", "a URL with credentials and no host is refused");
assert(whyNotLocal("postgres://u:p@:5432/db") === "is not a URL", "…and with only a port");
assert(whyNotLocal("postgres:///db")?.includes("PGHOST") === true, "a URL with no authority is refused (the driver would fall back to PGHOST)");

// PR #120 review N1: no IPv6 loopback on the list, because the driver cannot dial it from a URL.
assert(!LOCAL_HOSTS.includes("::1") && !LOCAL_HOSTS.includes("[::1]"), "the IPv6 loopback is not on the local list");
assert(dialledHosts("postgres://eve:eve@[::1]:5432/eve").join() !== "::1", "…the driver does not read [::1] as ::1");
assert(whyNotLocal("postgres://eve:eve@[::1]:5432/eve") !== null, "…and a URL naming [::1] is refused");

// The sweeps' door: this machine, or production by EXACT match with --prod-ok, nothing else.
const PROD = `postgres://u:p@${NEON}/neondb?sslmode=require`;
const DEVELOP = "postgres://u:p@ep-other-2.eu-central-1.aws.neon.tech/neondb?sslmode=require";
const target = (url: string, prodOk: boolean, prodUrl?: string) => {
  const t = sweepTarget(url, prodOk, prodUrl);
  return "target" in t ? t.target : "refused";
};
assert(target("postgres://eve:eve@127.0.0.1:55432/eve", false, PROD) === "local", "a sweep runs on this machine");
assert(target(PROD, true, PROD) === "production", "a sweep runs on production with --prod-ok and DATABASE_URL exactly PROD_DIRECT_URL");
assert(target(PROD, false, PROD) === "refused", "…never without --prod-ok");
assert(target(PROD, true, undefined) === "refused", "…never with no PROD_DIRECT_URL set");
assert(target(DEVELOP, true, PROD) === "refused", "…never on another Neon branch (develop holds real studios)");
assert(target(`postgres://u:p@${NEON},x@127.0.0.1/db`, false, PROD) === "refused", "a crafted URL is no longer read as this machine");
assert(target(`postgres://u:p@${NEON},x@127.0.0.1/db`, true, PROD) === "refused", "…nor as production, which is an exact match only");

console.log("local url self-check passed");
