// npm run check:headers — what every response from this app carries, and why each value is what it is.
// A sibling *.check.ts rather than an isMain block, so none of it can reach a browser bundle (EVE-54).
import {
  ENFORCED_POLICY,
  FRAMED_ROUTE,
  UNFRAMED_ROUTE,
  TURNSTILE_ORIGIN,
  reportOnlyPolicy,
  securityHeaders,
  uploadOrigin,
  type HeaderEnv,
} from "./headers";
import { TURNSTILE_ORIGIN as BOT_CHECK_ORIGIN } from "@/lib/bot-check/rules";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const valueOf = (env: HeaderEnv, key: string) => securityHeaders(env).find((h) => h.key === key)?.value ?? "";
/** One directive of a policy, e.g. `img-src 'self' data: blob:`. */
const directive = (policy: string, name: string) =>
  policy.split(";").map((d) => d.trim()).find((d) => d === name || d.startsWith(`${name} `)) ?? "";

const prod: HeaderEnv = { dev: false };
const keys = securityHeaders(prod).map((h) => h.key).sort();
assert(
  JSON.stringify(keys) ===
    JSON.stringify(
      [
        "Content-Security-Policy",
        "Content-Security-Policy-Report-Only",
        "Permissions-Policy",
        "Referrer-Policy",
        "Strict-Transport-Security",
        "X-Content-Type-Options",
        "X-Frame-Options",
      ].sort(),
    ),
  "exactly the seven headers",
);

assert(valueOf(prod, "Strict-Transport-Security") === "max-age=63072000", "HSTS is two years, no subdomains or preload until the domain exists");
assert(valueOf(prod, "X-Content-Type-Options") === "nosniff", "nosniff");
assert(valueOf(prod, "Referrer-Policy") === "strict-origin-when-cross-origin", "a token URL never leaves as a referrer");
assert(
  valueOf(prod, "Permissions-Policy") ===
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=(), fullscreen=(self), web-share=(self)",
  "permissions: only fullscreen and share, on this origin",
);
assert(valueOf(prod, "X-Frame-Options") === "DENY", "no framing (older browsers)");
assert(valueOf(prod, "Content-Security-Policy") === ENFORCED_POLICY, "the enforced policy is the three safe directives");
assert(ENFORCED_POLICY === "frame-ancestors 'none'; object-src 'none'; base-uri 'self'", "…which are frame-ancestors, object-src, base-uri");

// The one framed page: a studio's inquiry form, on the studio's own site.
const open = securityHeaders(prod, { embeddable: true });
const openValue = (key: string) => open.find((h) => h.key === key)?.value ?? "";
assert(!openValue("X-Frame-Options"), "the inquiry form: no X-Frame-Options, which has no way to say 'anyone'");
assert(openValue("Content-Security-Policy") === "frame-ancestors *; object-src 'none'; base-uri 'self'", "…anyone may frame it, and nothing else of the policy moves");
assert(openValue("Content-Security-Policy-Report-Only") === reportOnlyPolicy(prod).replace("frame-ancestors 'none'", "frame-ancestors *"), "…the report-only policy agrees");
assert(open.length === securityHeaders(prod).length - 1, "…and every other header is still there");
// Next reads a source as a path pattern; the strict one is a plain regular expression inside its group.
const strict = new RegExp(`^${UNFRAMED_ROUTE}$`);
for (const path of ["/", "/login", "/billing", "/inquiries", "/inquiry", "/api/files/x", "/client/events/1"]) assert(strict.test(path), `${path} may not be framed`);
assert(!strict.test("/inquiry/abcdefghjk"), "the form's address gets the other rule, not both");
assert(FRAMED_ROUTE === "/inquiry/:path*", "…which covers /inquiry/<code> and nothing wider");

const bare = reportOnlyPolicy(prod);
assert(valueOf(prod, "Content-Security-Policy-Report-Only") === bare, "the report-only header is reportOnlyPolicy()");
assert(directive(bare, "img-src") === "img-src 'self' data: blob:", "no storage host: images from this origin, data: and blob:");
assert(
  directive(bare, "connect-src") === "connect-src 'self' data: blob:",
  "no storage host: this origin, plus data: and blob: — the quote PDF fetch()es each page's data URL (quote-pdf.ts)",
);
assert(directive(bare, "report-uri") === "report-uri /api/csp-report", "reports go to /api/csp-report");
assert(bare.includes("upgrade-insecure-requests"), "production upgrades http subresources");
assert(!bare.includes("'unsafe-eval'"), "production never allows eval");
assert(directive(bare, "script-src") === "script-src 'self' 'unsafe-inline'", "scripts: this origin and inline (approach A)");
assert(directive(bare, "frame-src") === "frame-src 'none'", "nothing is framed in");
assert(directive(bare, "worker-src") === "worker-src 'self' blob:", "workers from this origin and blob:");

const dev = reportOnlyPolicy({ dev: true });
assert(directive(dev, "script-src").includes("'unsafe-eval'"), "dev allows eval (React's error overlay needs it)");
assert(directive(dev, "connect-src").split(" ").includes("ws:"), "dev allows the HMR websocket");
assert(!dev.includes("upgrade-insecure-requests"), "dev on http is not upgraded");

const withStorage: HeaderEnv = {
  dev: false,
  filePublicUrl: "https://media.example.com/x",
  r2AccountId: "acct",
  r2Jurisdiction: "eu",
};
const stored = reportOnlyPolicy(withStorage);
assert(directive(stored, "img-src").split(" ").includes("https://media.example.com"), "images from the file host's ORIGIN");
assert(!stored.includes("https://media.example.com/x"), "…never its path");
assert(directive(stored, "media-src").split(" ").includes("https://media.example.com"), "media from the file host");
const connect = directive(stored, "connect-src").split(" ");
assert(connect.includes("https://media.example.com"), "connections to the file host");
assert(connect.includes("https://acct.eu.r2.cloudflarestorage.com"), "connections to the upload host (presigned PUT)");

// The base files are served from moves once (EVE-93); rows that still name the old one must load.
const moved = reportOnlyPolicy({ ...withStorage, retiredFileUrls: " https://pub-abc.r2.dev/ , not a url ,https://old.example.com/x" });
const movedImg = directive(moved, "img-src").split(" ");
assert(movedImg.includes("https://media.example.com"), "after a move: images from the current file host");
assert(movedImg.includes("https://pub-abc.r2.dev") && movedImg.includes("https://old.example.com"), "…and from every retired one");
assert(directive(moved, "connect-src").split(" ").includes("https://pub-abc.r2.dev"), "…for connections too");
assert(!moved.includes("not a url"), "a retired entry that is not a URL adds nothing");
assert(reportOnlyPolicy({ dev: false, retiredFileUrls: "https://pub-abc.r2.dev" }).includes("https://pub-abc.r2.dev"), "retired hosts count even with no current one");

// The bot check (EVE-21): Turnstile's script and iframe, only while both keys are set.
assert(TURNSTILE_ORIGIN === BOT_CHECK_ORIGIN, "headers.ts and lib/bot-check/rules.ts name the same Turnstile origin");
const guarded = reportOnlyPolicy({ dev: false, botCheck: true });
assert(directive(guarded, "script-src") === `script-src 'self' 'unsafe-inline' ${TURNSTILE_ORIGIN}`, "bot check on: Turnstile's script may load");
assert(directive(guarded, "frame-src") === `frame-src ${TURNSTILE_ORIGIN}`, "…and its challenge is the one thing framed in");
assert(directive(reportOnlyPolicy({ dev: false, botCheck: false }), "frame-src") === "frame-src 'none'", "bot check off: still nothing framed in");
assert(valueOf({ dev: false, botCheck: true }, "Content-Security-Policy") === ENFORCED_POLICY, "the enforced policy does not move — it governs who frames US");

assert(uploadOrigin("acct") ==="https://acct.r2.cloudflarestorage.com", "the upload host with no jurisdiction");
assert(uploadOrigin("acct", "eu") === "https://acct.eu.r2.cloudflarestorage.com", "the upload host in a jurisdiction");
assert(uploadOrigin() === undefined, "no account, no upload host");
assert(uploadOrigin("  ") === undefined, "a blank account is no account");

let threw = false;
let broken = "";
try {
  broken = reportOnlyPolicy({ dev: false, filePublicUrl: "not a url" });
} catch {
  threw = true;
}
assert(!threw, "a malformed file host never throws (it would take down every response)");
assert(directive(broken, "img-src") === "img-src 'self' data: blob:", "…it is ignored");

console.log("headers self-check passed");
