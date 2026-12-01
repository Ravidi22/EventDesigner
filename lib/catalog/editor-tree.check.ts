// npm run check:editor-tree — the self-check of ./editor-tree.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { defaultView } from "./editor-tree";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

// — Which view the editor opens on (DECIDE 13) —
assert(defaultView("chair", false) === "3d", "a chair opens on its 3D");
for (const k of ["lamp", "chandelier", "candlestick", "vase"] as const) assert(defaultView(k, false) === "3d", `a ${k} opens on its 3D`);
assert(defaultView("bar", false) === "plan", "a bar opens on its plan");
assert(defaultView(null, false) === "plan", "an item with no picture opens on its plan");
assert(defaultView("lamp", true) === "plan", "a stretch row opens on its plan, whatever its picture");
console.log("editor-tree: all ok");
