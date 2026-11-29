// npm run check:glass — the self-check of ./glass.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { GLASS_COUNT, glassCountOf, glassPatch, glassSpecOf } from "./glass";

// Self-check. Run: npx tsx lib/catalog/glass.ts
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
assert(glassSpecOf(undefined) === undefined && glassSpecOf({ glass: { relief: "smooth", rim: "plain" } }) === undefined, "smooth with a plain lip is no spec: the piece as it always was");
const s = glassSpecOf({ glass: { relief: "ribbed", count: 30, rim: "scalloped", rimBand: "#C9A24A", lustre: true, junk: 1 } })!;
assert(s.relief === "ribbed" && s.count === 30 && s.rim === "scalloped" && s.rimBand === "#c9a24a" && s.lustre === true, "a ribbed glass with a scalloped gold lip, lustred");
assert(glassSpecOf({ glass: { count: 1000 } }) === undefined, "an absurd count alone is nothing");
assert(glassPatch({ relief: "cut" }, { relief: "smooth" }) === undefined, "back to smooth stores nothing");
assert(glassPatch(undefined, { relief: "ribbed", count: GLASS_COUNT.ribbed })?.count === undefined, "the relief's own count is not stored");
assert(glassCountOf({ relief: "hobnail" }) === GLASS_COUNT.hobnail && glassCountOf({ relief: "ribbed", count: 40 }) === 40, "the count read");
console.log("glass self-check passed");
