// npm run check:setup-rules — the self-check of ./setup-rules.ts.
import { DEFAULT_SETUP_RULES, cleanSetupRules, isDefaultSetupRules } from "./setup-rules";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

assert(JSON.stringify(cleanSetupRules(null)) === JSON.stringify(DEFAULT_SETUP_RULES), "nothing is the defaults");
assert(isDefaultSetupRules(cleanSetupRules(undefined)), "the defaults read as default");
const r = cleanSetupRules({
  defaults: { loadTime: "11:30", arrivalTime: "nope", siteContact: "רונית", transport: " משאית " },
  quoteWaitDays: 10.4,
  supplierWaitDays: -3,
  orderLeadDays: 500,
  crewSoonDays: "5",
  organizationId: "x",
});
assert(JSON.stringify(r.defaults) === JSON.stringify({ loadTime: "11:30", transport: "משאית" }), `defaults cleaned, contact dropped: ${JSON.stringify(r.defaults)}`);
assert(r.quoteWaitDays === 10, "a fraction is rounded");
assert(r.supplierWaitDays === 1, "below the floor is the floor");
assert(r.orderLeadDays === 60, "above the ceiling is the ceiling");
assert(r.crewSoonDays === DEFAULT_SETUP_RULES.crewSoonDays, "a string is not a number");
assert(!("organizationId" in r), "nothing else is kept");
assert(!isDefaultSetupRules(r), "changed rules are not the default");
console.log("setup-rules self-check passed");
