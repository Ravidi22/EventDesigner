// npm run check:first-steps — the new business's list: what each kind is asked, and when it ends.
import { firstSteps, isNew, NEW_FOR_DAYS, type FirstStepFacts } from "./first-steps";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const nothing: FirstStepFacts = { kind: "studio", hall: false, item: false, event: false, menu: false, details: false, twoStep: false };
const ids = (f: FirstStepFacts) => firstSteps(f)?.map((s) => s.id).join();

assert(ids(nothing) === "hall,item,event,details,twostep", `a studio: ${ids(nothing)}`);
assert(ids({ ...nothing, kind: "venue" }) === "hall,menu,event,details,twostep", "a venue sells a menu, not a catalog");
assert(ids({ ...nothing, kind: "supplier" }) === "item,details,twostep", "a supplier has no hall and no events");
assert(ids({ ...nothing, twoStep: null }) === "hall,item,event,details", "a Google-only owner has no two-step to turn on");

const one = firstSteps({ ...nothing, hall: true });
assert(!!one && one[0].done && one.slice(1).every((s) => !s.done), "a step is done by the thing existing, and stays in its place");
assert(firstSteps({ ...nothing, hall: true, item: true, event: true, details: true, twoStep: true }) === null, "all done: no list");
assert(firstSteps({ ...nothing, kind: "supplier", item: true, details: true, twoStep: null }) === null, "a supplier is not held up by a hall");
for (const kind of ["studio", "venue", "supplier"] as const)
  for (const s of firstSteps({ ...nothing, kind })!) assert(s.href === null ? s.id === "event" : s.href.startsWith("/"), `${kind} ${s.id} leads somewhere`);

const opened = new Date("2026-12-01T00:00:00Z");
const after = (days: number) => new Date(opened.getTime() + days * 86_400_000);
assert(isNew(opened, after(NEW_FOR_DAYS - 1)) && !isNew(opened, after(NEW_FOR_DAYS)), "new for thirty days");
console.log("first steps ok");
