// npm run check:bot-check — the bot check's rules and its question to Cloudflare (EVE-21), with
// Cloudflare played by a fake fetch. The ticket's "done when" — a sign-up without a valid token is
// refused on the server — is every refusal below.
import { clientIpOf, isTestSecret, judgeSiteverify, tokenOf, SITEVERIFY_URL } from "./rules";
import { siteverify } from "./siteverify";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

// ── What the browser sent ─────────────────────────────────────────────────────────────────────────
assert(tokenOf(undefined) === null && tokenOf("") === null && tokenOf("   ") === null, "no token is no token");
assert(tokenOf(42) === null && tokenOf({ token: "x" }) === null && tokenOf(["x"]) === null, "a token that is not a string is refused before any network call");
assert(tokenOf("x".repeat(2049)) === null, "a token over Cloudflare's 2048 characters is not one");
assert(tokenOf(" abc ") === "abc", "a real token is taken as is, trimmed");

// ── Cloudflare's answer, judged ───────────────────────────────────────────────────────────────────
assert(judgeSiteverify({ success: true, action: "signup" }, "signup").ok, "success on the expected form passes");
assert(!judgeSiteverify({ success: true, action: "forgot" }, "signup").ok, "a token minted on /forgot does not open an account");
assert(!judgeSiteverify({ success: true }, "signup").ok, "a success with no action is refused");
assert(!judgeSiteverify({ success: "true", action: "signup" }, "signup").ok, "only a literal true is success");
const spent = judgeSiteverify({ success: false, "error-codes": ["timeout-or-duplicate"] }, "signup");
assert(!spent.ok && spent.reason === "timeout-or-duplicate", "a spent token is refused, and the log says why");
assert(!judgeSiteverify(null, "signup").ok && !judgeSiteverify("ok", "signup").ok, "a body that is not an object is refused");

// Cloudflare's TEST secrets (their answer, captured 2026-12-08, names no action).
const testAnswer = { success: true, "error-codes": [], hostname: "example.com", metadata: { result_with_testing_key: true } };
assert(isTestSecret("1x0000000000000000000000000000000AA") && isTestSecret("2x0000000000000000000000000000000AA") && isTestSecret("3x0000000000000000000000000000000AA"), "the three published test secrets are recognised");
assert(!isTestSecret("0x4AAAAAAAreal-secret") && !isTestSecret("") && !isTestSecret(undefined), "a real secret is not a test one");
assert(judgeSiteverify(testAnswer, "signup", true).ok, "with a test secret, the test answer passes without an action");
assert(!judgeSiteverify(testAnswer, "signup", false).ok, "with a REAL secret, an answer that names no action is still refused");
assert(!judgeSiteverify({ success: true }, "signup", true).ok, "…and a test secret does not excuse an answer that is not a test answer");

assert(clientIpOf("203.0.113.7, 10.0.0.1", null) === "203.0.113.7", "the caller's address is the first forwarded one");
assert(clientIpOf(null, " 198.51.100.2 ") === "198.51.100.2", "…or the real-ip header");
assert(clientIpOf(null, null) === undefined, "…or none, which Cloudflare accepts");

// ── The question to Cloudflare ────────────────────────────────────────────────────────────────────
type Sent = { url: string; body: URLSearchParams };
function fakeCloudflare(answer: () => Response | Promise<Response>, sent: Sent[] = []): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), body: init?.body as URLSearchParams });
    return answer();
  }) as typeof fetch;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function main() {
  const sent: Sent[] = [];
  const pass = await siteverify({
    secret: "the-secret",
    token: "tok",
    action: "signup",
    remoteIp: "203.0.113.7",
    fetchFn: fakeCloudflare(() => json({ success: true, action: "signup" }), sent),
  });
  assert(pass.ok, "Cloudflare's pass is a pass");
  assert(sent.length === 1 && sent[0].url === SITEVERIFY_URL, "…asked of siteverify, once");
  assert(sent[0].body.get("secret") === "the-secret" && sent[0].body.get("response") === "tok", "…with the secret and the token");
  assert(sent[0].body.get("remoteip") === "203.0.113.7", "…and the caller's address");

  const refused = await siteverify({ secret: "s", token: "t", action: "signup", fetchFn: fakeCloudflare(() => json({ success: false, "error-codes": ["invalid-input-response"] })) });
  assert(!refused.ok && !refused.unavailable, "Cloudflare's refusal is a refusal, not an outage");

  const down = await siteverify({ secret: "s", token: "t", action: "signup", fetchFn: fakeCloudflare(() => json({}, 503)) });
  assert(!down.ok && down.unavailable, "a 503 from Cloudflare refuses the request (fails closed), as an outage");

  const unreachable = await siteverify({
    secret: "s",
    token: "t",
    action: "signup",
    fetchFn: fakeCloudflare(() => {
      throw new TypeError("fetch failed");
    }),
  });
  assert(!unreachable.ok && unreachable.unavailable, "an unreachable Cloudflare refuses the request too");

  // AbortSignal.timeout's timer does not hold the process open; this one does, until the abort lands.
  const keepAlive = setTimeout(() => {}, 5000);
  const hung = await siteverify({
    secret: "s",
    token: "t",
    action: "signup",
    timeoutMs: 50,
    fetchFn: (async (_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)))) as typeof fetch,
  });
  clearTimeout(keepAlive);
  assert(!hung.ok && hung.unavailable, "a Cloudflare that never answers is given up on, and refuses");

  const garbled = await siteverify({ secret: "s", token: "t", action: "signup", fetchFn: fakeCloudflare(() => new Response("<html>", { status: 200 })) });
  assert(!garbled.ok && garbled.unavailable, "an answer that is not JSON refuses");

  const reasons = [refused, down, unreachable, hung, garbled].map((o) => (o.ok ? "" : o.reason)).join(" ");
  assert(!reasons.includes("the-secret") && !reasons.includes("tok "), "no logged reason carries the secret or the token");

  finished = true;
  console.log("bot-check self-check passed");
}

// A promise left pending lets Node exit with 0 halfway through — that must read as a failure.
let finished = false;
process.on("exit", (code) => {
  if (code === 0 && !finished) {
    console.error("FAIL: the check stopped before its last line");
    process.exitCode = 1;
  }
});
main().catch((e) => {
  console.error("FAIL:", e);
  process.exit(1);
});
