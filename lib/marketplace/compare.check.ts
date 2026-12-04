// npm run check:market-compare — the self-check of ./compare.ts.
import { alternatives, nameWords, regionOf, sameItem } from "./compare";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

assert(nameWords("ורד לבן ׳אוולנש׳ 60 ס״מ").join() === "ורד,לבן,אוולנש", `words: ${nameWords("ורד לבן ׳אוולנש׳ 60 ס״מ").join()}`);
assert(sameItem(nameWords("ורד לבן ׳אוולנש׳"), nameWords("ורד אוולנש לבן")), "word order does not matter");
assert(!sameItem(nameWords("ורד לבן"), nameWords("ורד אדום")), "one shared word of two is not the same item");
assert(!sameItem(nameWords("ורד"), nameWords("ורד ענף")), "a one-word name matches only itself");
assert(sameItem(nameWords("כיסא נפוליאון שקוף"), nameWords("כיסא נפוליאון")), "the shorter name inside the longer");

const items = [
  { id: "a", name: "ורד לבן אוולנש", category: "flowers", supplierId: "s1", price: 8.8 },
  { id: "b", name: "ורד אוולנש לבן", category: "flowers", supplierId: "s2", price: 7.9 },
  { id: "c", name: "ורד לבן ׳אוולנש׳ ארוך", category: "flowers", supplierId: "s2", price: 9.5 },
  { id: "d", name: "ורד לבן אוולנש", category: "greenery", supplierId: "s3", price: 1 },
  { id: "e", name: "ורד לבן אוולנש", category: "flowers", supplierId: "s1", price: 6 },
];
const alt = alternatives(items);
assert(alt.get("a")!.map((x) => x.id).join() === "b", "one per other supplier, its cheapest — never the same supplier, never another category");
assert(alt.get("b")!.map((x) => x.id).join() === "e", "s1's cheapest is e");
assert(alt.get("d")!.length === 0, "another category is another item");

assert(regionOf("שרה ושמואל גוטהילף 18, רחובות") === "רחובות" && regionOf("רחובות") === "רחובות" && regionOf(undefined) === undefined, "the region is the address's last part");
console.log("market-compare self-check passed");
