// npm run check:isolation-env — the isolation test creates and deletes organisations with foreign keys
// switched off, so it runs only against a database on this machine (in CI, the Postgres the job
// starts on localhost). Nothing about the environment — not CI=true — lets it reach another host.
import postgres from "postgres";
import { refusal } from "./env";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

assert(refusal("postgres://eve:eve@127.0.0.1:55432/eve", false) === null, "127.0.0.1 is allowed");
assert(refusal("postgres://eve:eve@localhost:5432/eve", true) === null, "localhost in CI is allowed (the job's own Postgres)");
assert(refusal(undefined, false) !== null, "no DATABASE_URL is refused");
assert(refusal("not a url", false) !== null, "a non-URL is refused");
assert(refusal("postgres://u:p@ep-cool-1.eu-central-1.aws.neon.tech/neondb", false) !== null, "a remote host is refused");
assert(
  refusal("postgres://u:p@ep-cool-1.eu-central-1.aws.neon.tech/neondb", true) !== null,
  "a remote host is refused in CI too (PR #2 review: CI=true used to switch the check off)",
);

// PR #110 re-review: WHATWG URL reads the host after the LAST "@"; postgres.js after the FIRST, and
// splits it on "," into a list it fails over along. The driver dials Neon for every URL in the loop,
// which the first assertion of each pair proves with its own parse (so a postgres.js that changes how
// it reads a URL fails this check, not a database); the review's URL also reads as 127.0.0.1 to
// WHATWG, which is how it passed the old guard.
const NEON = "ep-cool-1.eu-central-1.aws.neon.tech";
const dials = (url: string) => postgres(url).options.host as string[];
for (const [url, what] of [
  [`postgres://u:p@${NEON},x@127.0.0.1/db`, 'a "," and a second "@" (the review\'s URL)'],
  [`postgres://u:p@127.0.0.1,${NEON}/db`, 'a "," (a fail-over list)'],
  [`postgres://u:p@127.0.0.1%2C${NEON}/db`, 'a percent-encoded ","'],
] as const) {
  assert(dials(url).includes(NEON), `the driver dials Neon for ${what}`);
  assert(refusal(url, false) !== null, `a URL with ${what} is refused`);
}
// A second "@" alone the driver happens to read like WHATWG today (with no "," it re-parses the URL);
// refused all the same, since the two read the user, and so the host, from different "@"s.
assert(refusal(`postgres://u:p@${NEON}@127.0.0.1/db`, false) !== null, 'a URL with a second "@" is refused');
assert(refusal("postgres://u:p@/db", false) !== null, "a URL with no host is refused (the driver would fall back to PGHOST)");
assert(refusal("postgres:///db", false) !== null, "a URL with no authority is refused");
// An "@" or "," the password needs is written percent-encoded, and stays allowed.
assert(refusal("postgres://eve:p%40s%2Cs@127.0.0.1:55432/eve", false) === null, "an encoded \"@\" or \",\" in the password is allowed");
assert(dials("postgres://eve:p%40s%2Cs@127.0.0.1:55432/eve").join() === "127.0.0.1", "…and the driver dials only this machine for it");

console.log("isolation env self-check passed");
