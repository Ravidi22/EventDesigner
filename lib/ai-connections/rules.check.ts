// npm run check:ai-connections — who may connect an AI app, and how /connect rebuilds the request
// (EVE-117, lib/ai-connections/rules.ts). The OAuth round trip itself is db:verify:ai-connections.
import { authorizeQuery, connectRefusal, returnHost, SCOPE_LINES } from "./rules";
import { AI_SCOPES } from "@/lib/auth/oauth";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const ORG = "00000000-0000-0000-0000-0000000000aa";
const person = (over: Partial<Parameters<typeof connectRefusal>[0]> = {}) =>
  connectRefusal({ kind: "studio", organizationId: ORG, role: "designer", closed: null, ...over });

assert(person() === null, "a designer may connect");
assert(person({ role: "owner" }) === null, "an owner may connect");
assert(!!person({ role: "crew" }), "crew may not (their role has no catalog)");
assert(!!person({ kind: "client", organizationId: null }), "a client may not");
assert(!!person({ organizationId: null }), "a studio account with no business yet may not");
assert(!!person({ closed: { closedAt: "x" } }), "a closed business may not");

for (const scope of AI_SCOPES) assert(!!SCOPE_LINES[scope], `${scope} has its line on the approval page`);
assert(!("offline_access" in SCOPE_LINES), "offline_access is not a line a person reads");

const signed = new URLSearchParams(
  "response_type=code&client_id=abc&redirect_uri=https%3A%2F%2Fclaude.ai%2Fcb&scope=catalog%3Aread&state=s1&exp=1&ba_iat=2&ba_pl=3&ba_param=x&sig=zz",
);
const back = authorizeQuery(signed);
assert(["sig", "exp", "ba_iat", "ba_pl", "ba_param"].every((p) => !back.has(p)), "/connect takes the signing parameters off");
assert(back.get("client_id") === "abc" && back.get("state") === "s1" && back.get("redirect_uri") === "https://claude.ai/cb", "…and keeps the request");
assert(signed.has("sig"), "…without touching the query it was given");

assert(returnHost("https://claude.ai/api/mcp/auth_callback") === "claude.ai", "the return host is the redirect's host");
assert(returnHost("not a url") === null && returnHost(null) === null, "…or nothing");

console.log("ai-connections self-check passed");
