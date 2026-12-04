// npm run check:setup-day — the self-check of ./setup-day.ts.
import { cleanSetupDay } from "./setup-day";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

assert(cleanSetupDay(null) === null && cleanSetupDay("x") === null && cleanSetupDay({}) === null, "nothing is null");
const r = cleanSetupDay({ loadTime: "11:30", arrivalTime: "25:00", teardownTime: "00:30", transport: "  משאית 12 טון ", loadFrom: "", organizationId: "x" });
assert(JSON.stringify(r) === JSON.stringify({ loadTime: "11:30", teardownTime: "00:30", transport: "משאית 12 טון" }), `cleaned: ${JSON.stringify(r)}`);
assert(cleanSetupDay({ siteContact: "x".repeat(500) })!.siteContact!.length === 120, "text is capped");
console.log("setup-day self-check passed");
