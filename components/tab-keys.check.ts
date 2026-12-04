// npm run check:tab-keys — the self-check of ./tab-keys.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { tabKeyTarget } from "./tab-keys";

// ponytail: self-check. Run: npm run check:tab-keys
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

assert(tabKeyTarget("ArrowLeft", 0, 2) === 1, "← goes to the next tab (RTL)");
assert(tabKeyTarget("ArrowRight", 1, 2) === 0, "→ goes to the previous tab (RTL)");
assert(tabKeyTarget("ArrowRight", 0, 3) === 2, "→ on the first wraps to the last");
assert(tabKeyTarget("ArrowLeft", 2, 3) === 0, "← on the last wraps to the first");
assert(tabKeyTarget("Home", 2, 3) === 0 && tabKeyTarget("End", 0, 3) === 2, "Home and End");
assert(tabKeyTarget("Enter", 0, 3) === null && tabKeyTarget("ArrowUp", 0, 3) === null, "other keys are not the row's");
assert(tabKeyTarget("ArrowLeft", 0, 1) === null, "one tab moves nowhere");

console.log("tab-keys: all checks pass");
