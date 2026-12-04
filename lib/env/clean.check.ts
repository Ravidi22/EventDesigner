// npm run check:env-clean — the self-check of ./clean.ts.
import { cleanEnv, hasStrayEdge } from "./clean";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const URI = "https://eve.example.com/api/google/callback";

assert(cleanEnv(URI) === URI && !hasStrayEdge(URI), "a clean value comes back as it is");
for (const [name, edge] of [
  ["a space", " "],
  ["a line break", "\n"],
  ["a Windows line break", "\r\n"],
  ["a tab", "\t"],
  ["a no-break space", " "],
  ["a right-to-left mark", "‏"],
  ["a left-to-right mark", "‎"],
  ["a zero-width space", "​"],
  ["a direction isolate", "⁩"],
  ["a byte-order mark", "﻿"],
] as const) {
  assert(cleanEnv(URI + edge) === URI && hasStrayEdge(URI + edge), `${name} after the value is taken off, and seen`);
  assert(cleanEnv(edge + URI) === URI && hasStrayEdge(edge + URI), `${name} before the value is taken off, and seen`);
}
assert(cleanEnv(`‏ ${URI} \n‎`) === URI, "several at both ends go together");
assert(cleanEnv("a b‏c") === "a b‏c" && !hasStrayEdge("a b‏c"), "what is INSIDE a value is the value's own");
assert(cleanEnv(undefined) === undefined && cleanEnv("") === undefined && cleanEnv(" \n") === undefined, "nothing, or only edges, is unset");
assert(!hasStrayEdge(undefined) && !hasStrayEdge(""), "an unset variable has no edge to report");

console.log("check:env-clean passed");
