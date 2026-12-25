// npm run check:isolation-env — the isolation test creates and deletes organisations with foreign keys
// switched off, so it runs only against a database on this machine (in CI, the Postgres the job
// starts on localhost). Nothing about the environment — not CI=true — lets it reach another host.
// How a URL's host is read (the driver's own parse, the crafted URLs) is check:local-url's; this holds
// what `refusal` answers with it.
import { refusal } from "./env";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const NEON = "ep-cool-1.eu-central-1.aws.neon.tech";
assert(refusal("postgres://eve:eve@127.0.0.1:55432/eve", false) === null, "127.0.0.1 is allowed");
assert(refusal("postgres://eve:eve@localhost:5432/eve", true) === null, "localhost in CI is allowed (the job's own Postgres)");
assert(refusal(undefined, false) !== null, "no DATABASE_URL is refused");
assert(refusal("not a url", false) === "DATABASE_URL is not a URL.", "a non-URL is refused");
assert(refusal(`postgres://u:p@${NEON}/neondb`, false) !== null, "a remote host is refused");
assert(
  refusal(`postgres://u:p@${NEON}/neondb`, true) !== null,
  "a remote host is refused in CI too (PR #2 review: CI=true used to switch the check off)",
);
// PR #110 re-review: the URL that read as 127.0.0.1 to the old guard while the driver dialled Neon.
assert(refusal(`postgres://u:p@${NEON},x@127.0.0.1/db`, false)?.includes("more than one host") === true, "the review's crafted URL is refused, naming why");
assert(refusal("postgres:///db", false)?.includes("PGHOST") === true, "a URL with no host is refused, naming PGHOST");
// PR #120 review N1: the driver reads "[::1]" as the host "[" and could never dial it, so it is refused.
assert(refusal("postgres://eve:eve@[::1]:5432/eve", false) !== null, "[::1] is refused (the driver cannot dial it from a URL)");
assert(refusal("postgres://eve:p%40s%2Cs@127.0.0.1:55432/eve", false) === null, "an encoded \"@\" or \",\" in the password is allowed");

console.log("isolation env self-check passed");
