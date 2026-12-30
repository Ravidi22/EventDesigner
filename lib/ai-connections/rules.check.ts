// npm run check:ai-connections — who may connect an AI app, and how /connect rebuilds the request
// (EVE-117, lib/ai-connections/rules.ts). The OAuth round trip itself is db:verify:ai-connections.
import { aiSectionShown, authorizeQuery, BETA_REFUSAL, betaAllows, connectRefusal, NEVER_LINE, neverLineFor, newLinesFor, returnTarget, SCOPE_LINES, scopeLinesFor, STUDIO_SCOPES } from "./rules";
import { AI_SCOPES } from "@/lib/auth/oauth";
import { reconnectLogin } from "./login";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const ORG = "00000000-0000-0000-0000-0000000000aa";
const person = (over: Partial<Parameters<typeof connectRefusal>[0]> = {}, beta = "all") =>
  connectRefusal({ kind: "studio", organizationId: ORG, organizationKind: "studio", role: "designer", closed: null, ...over }, beta);

// The beta (DECIDE-8): AI_CONNECTIONS_BETA lists the businesses, or says "all"; unset is NOBODY.
assert(person({}, ORG) === null && person({}, `11111111-1111-1111-1111-111111111111, ${ORG.toUpperCase()}`) === null, "a business on the beta list may connect (comma or space separated, any case)");
assert(person({}, "") === BETA_REFUSAL && !betaAllows(ORG, undefined), "UNSET is nobody — a deployment that forgot the variable offers no connection");
assert(person({}, "11111111-1111-1111-1111-111111111111") === BETA_REFUSAL, "a business not on the list may not");
assert(person({}, " ALL ") === null, "…and \"all\" opens it to every business");
assert(!betaAllows(null, "all"), "no business, no beta");
assert(person({ kind: "client", organizationId: null }, "all") !== null, "\"all\" opens nothing to someone who could not connect anyway");

// Settings › חיבורי AI (PR #57 review): shown to whoever may connect — AND, off the beta, to whoever
// would pass every other rule while they still have a connection to end. Ending never waits on the beta.
const shown = (over: Partial<Parameters<typeof connectRefusal>[0]>, beta: string, has: boolean) => {
  let asked = false;
  return aiSectionShown({ kind: "studio", organizationId: ORG, organizationKind: "studio", role: "owner", closed: null, ...over }, beta, async () => ((asked = true), has)).then((v) => ({ v, asked }));
};
const sectionCases = async () => {
  const onList = await shown({}, ORG, false);
  assert(onList.v && !onList.asked, "Settings: a business on the beta sees the section, without asking about connections");
  const offWith = await shown({}, "", true);
  assert(offWith.v, "Settings: OFF the beta, an owner with connections still sees the section — to end them");
  const offWithout = await shown({}, "", false);
  assert(!offWithout.v, "…and one with none does not (the closed beta stays invisible)");
  const crew = await shown({ role: "crew" }, "", true);
  assert(!crew.v && !crew.asked, "…crew never does, and nothing is read for them");
  const venue = await shown({ organizationKind: "venue" }, "all", true);
  assert(!venue.v && !venue.asked, "…nor a venue");
};

assert(person() === null, "a designer may connect");
assert(person({ role: "owner" }) === null, "an owner may connect");
assert(!!person({ role: "crew" }), "crew may not (their role has no catalog)");
assert(!!person({ kind: "client", organizationId: null }), "a client may not");
assert(!!person({ organizationId: null }), "a studio account with no business yet may not");
assert(!!person({ closed: { closedAt: "x" } }), "a closed business may not");
assert(person({ organizationKind: "supplier" }) === null, "a supplier's person may connect");
assert(!!person({ organizationKind: "venue", role: "owner" }), "a venue's owner may not (a venue has no catalog — PR #50 review)");
assert(!!person({ organizationKind: null }), "…nor an account whose business kind is unknown");

for (const scope of AI_SCOPES) assert(!!SCOPE_LINES[scope], `${scope} has its line on the approval page`);
assert(["שמות", "מנות", "הערות"].every((w) => SCOPE_LINES["guests:read"].includes(w)) && /אורחים/.test(SCOPE_LINES["guests:write"]), "whoever approves an app is told it will read guests' names, meals and notes (EVE-213)");
assert(!/אורחים|הושבה/.test(SCOPE_LINES["events:read"] + SCOPE_LINES["events:write"]), "…on lines of their own: the events' give none of it");
assert(connectRefusal({ kind: "studio", organizationId: "o", organizationKind: "studio", role: "crew", closed: null }, "all") !== null, "a crew member connects nothing, the guests included");
assert(!Object.hasOwn(SCOPE_LINES, "offline_access"), "offline_access is not a line a person reads");
const asked = [...AI_SCOPES, "offline_access"];
assert(scopeLinesFor(asked, "studio").length === AI_SCOPES.length, "a studio's page lists every scope asked");
assert(scopeLinesFor(asked, "supplier").length === AI_SCOPES.length - STUDIO_SCOPES.length, "…a supplier's leaves the events out (round 2, D2)");
const before = ["catalog:read", "catalog:write", "events:read", "events:write", "offline_access"];
assert(newLinesFor(asked, before, "studio").join() === [SCOPE_LINES["guests:read"], SCOPE_LINES["guests:write"]].join(), "an app that asks for more has the new lines marked");
assert(newLinesFor(asked, null, "studio").length === 0 && newLinesFor(asked, asked, "studio").length === 0, "…a first approval marks none, nor does the same one again");
assert(newLinesFor(asked, before, "supplier").length === 0, "…and a supplier is shown no new line that is not on its page");
assert(neverLineFor(asked, "supplier") === NEVER_LINE && neverLineFor(["catalog:read"], "studio") === NEVER_LINE, "…and keeps the catalog-only never-line");
assert(neverLineFor(asked, "studio") !== NEVER_LINE && !/לא יראה אירועים/.test(neverLineFor(asked, "studio")), "a studio granting its events is not told the AI will never see them");
assert(/לארכיון/.test(neverLineFor(asked, "studio")) && /לארכיון/.test(NEVER_LINE), "both never-lines say nothing is archived (PR #92 review)")

const signed = new URLSearchParams(
  "response_type=code&client_id=abc&redirect_uri=https%3A%2F%2Fclaude.ai%2Fcb&scope=catalog%3Aread&state=s1&exp=1&ba_iat=2&ba_pl=3&ba_param=x&sig=zz",
);
const back = authorizeQuery(signed);
assert(["sig", "exp", "ba_iat", "ba_pl", "ba_param"].every((p) => !back.has(p)), "/connect takes the signing parameters off");
assert(back.get("client_id") === "abc" && back.get("state") === "s1" && back.get("redirect_uri") === "https://claude.ai/cb", "…and keeps the request");
assert(signed.has("sig"), "…without touching the query it was given");

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
assert(same(returnTarget("https://claude.ai/api/mcp/auth_callback"), { text: "claude.ai", unusual: false }), "a website returns by its host");
assert(same(returnTarget("http://127.0.0.1:33418/callback"), { text: "http://127.0.0.1:33418/callback", unusual: true }), "a loopback return is shown in full, marked");
assert(same(returnTarget("com.evil.app:/cb"), { text: "com.evil.app:/cb", unusual: true }), "a private-use scheme (no host) is shown in full, never hidden (PR #50 review)");
assert(same(returnTarget("not a url"), { text: "not a url", unusual: true }), "an unreadable one is shown as sent");
assert(returnTarget(null) === null, "no redirect, no line");

const way = new URL(reconnectLogin(String(signed)), "https://x.test");
const next = new URL(way.searchParams.get("next") ?? "", "https://x.test");
assert(way.pathname === "/login" && way.searchParams.has("expired"), "a lost or stale session signs in again with expired=1 (the proxy drops the cookie instead of bouncing to /dashboard)");
assert(next.pathname === "/connect" && next.searchParams.get("client_id") === "abc" && !next.searchParams.has("sig"), "…and comes back through /connect with the unsigned request");

void sectionCases().then(() => console.log("ai-connections self-check passed"));
