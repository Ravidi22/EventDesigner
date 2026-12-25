// npm run check:welcome — an address never shows a question before the ones it stands on.
import { stepShown } from "./steps";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const fresh = { started: false, named: false };
const all = { started: true, named: true };

for (const asked of [null, "business", "name", "light", "nonsense"]) assert(stepShown(asked, fresh) === "business", `a fresh visit to ?step=${asked} starts over`);
assert(stepShown("name", { started: true, named: false }) === "name", "the first answer opens the second question");
assert(stepShown("light", { started: true, named: false }) === "name", "no name yet: the last question waits");
assert(stepShown("light", all) === "light", "both answers open the last question");
assert(stepShown("name", all) === "name" && stepShown(null, all) === "business", "Back shows an answered question again");
assert(stepShown("nonsense", all) === "business", "an unknown step is the first");
console.log("welcome steps ok");
