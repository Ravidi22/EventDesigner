// npm run check:refile — which "כוסות" rows are really plates (EVE-132, scripts/refile-setting-rows.ts).
import { isPlateName } from "./refile";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("  ok   " + m);
};
assert(isPlateName("צלחת ראשית לבנה"), "a plate");
assert(isPlateName("תחתית זהב 33"), "a charger");
assert(isPlateName("קערת מרק"), "a bowl");
assert(isPlateName("צלחות הגשה"), "plates, plural");
assert(!isPlateName("כוס יין על רגל"), "a glass stays");
assert(!isPlateName("גביע קריסטל"), "a goblet stays");
assert(!isPlateName("כוס עם תחתית יהלומים"), "a glass that merely mentions a base stays — the name STARTS with what it is");
console.log("refile: all good");
