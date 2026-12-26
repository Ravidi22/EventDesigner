// npm run check:event-film — which event opens, how much of it plays, and how far the first steps' hall is built.
import { eventFor, levelBefore, levelFor, openingFor } from "./rotation";
import { STEPS } from "@/lib/onboarding/steps";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};
const turns = (n: number, events: number) => Array.from({ length: n }, (_, i) => eventFor(i, events)).join();

assert(turns(5, 1) === "0,0,0,0,0", "one event: always that one");
assert(turns(8, 4) === "0,1,0,2,0,3,0,1", "event 01 opens every second visit, the others take turns");
assert(turns(5, 2) === "0,1,0,1,0", "two events alternate");

assert(openingFor([], "01", "hall") === "film", "a first visit sees the whole film");
assert(openingFor(["01/hall"], "01", "hall") === "lights", "a returning one sees the lights rise");
assert(openingFor(["01/hall"], "01", "chandelier") === "film", "…on that scene only");
assert(openingFor(["01/hall"], "02", "hall") === "film", "…and that event only");

const levels = (total: number) => Array.from({ length: total }, (_, i) => levelFor(i, total)).join();
assert(levels(4) === "0,1,2,3", "four steps: a picture each");
for (const [kind, steps] of Object.entries(STEPS)) {
  const all = Array.from({ length: steps.length }, (_, i) => levelFor(i, steps.length));
  assert(all[0] === 0 && all[all.length - 1] === 3, `${kind}: begins as a drawing and is lit before the card leaves`);
  assert(all.every((l, i) => !i || l > all[i - 1]), `${kind}: every finished step changes the hall`);
}
assert(levelFor(9, 4) === 3, "never past the last picture");

assert(levelBefore(null, 0) === 0, "nothing seen, nothing built: the drawing");
assert(levelBefore(null, 2) === 1, "nothing seen: the newest work arrives");
assert(levelBefore("0", 2) === 0, "two steps done away from this device arrive together");
assert(levelBefore("3", 1) === 1, "a step undone: no film runs backwards");
assert(levelBefore("x", 1) === 0, "a value from another version is nothing seen");
console.log("check:event-film passed");
