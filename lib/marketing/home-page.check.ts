// npm run check:home-page — what the home page shows is there, and is what it says: a picture for every hall a
// visitor can choose, the supplier's products as the supplier's own catalog has them, and no 3D in the page
// itself (docs/decisions/first-run.md "The home page's hall and its products").
import { existsSync, readFileSync, statSync } from "node:fs";
import { DRIFT, speedAt, wrapped } from "@/components/marketing/home/drift";
import { homeProducts } from "@/scripts/home-products";
import { CHOICES, allChoices, cardPicture, hallInWords, hallPicture } from "./hall/choices";
import { SUPPLIER_ITEMS, itemPhoto } from "./supplier-items";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const picture = (path: string, most: number) => {
  assert(existsSync(`public${path}`), `${path} is there`);
  assert(statSync(`public${path}`).size < most, `${path} is light enough for a phone`);
};

assert(allChoices().length === 27, "three choices of three");
for (const c of allChoices()) {
  picture(hallPicture(c), 420_000);
  assert(!hallInWords(c).includes(": ."), "every choice has its words");
}
for (const { key, options } of CHOICES) for (const o of options) picture(cardPicture(key, o.id), 40_000);

// The 3D of a product is the supplier's own item, and the size on its card is that item's.
const kept = JSON.parse(readFileSync("lib/marketing/supplier-products.json", "utf8"));
assert(JSON.stringify(kept) === JSON.stringify(homeProducts()), "supplier-products.json is the catalog's: run npx tsx scripts/home-items.ts");
for (const item of SUPPLIER_ITEMS) {
  picture(itemPhoto(item.key), 200_000);
  const d = kept[item.key].dimensions;
  assert(item.size === `⌀${d.diameterMm / 10} × ${d.heightMm / 10}`, `${item.name}: the card says its size`);
}
assert(!/price|supplier|sami/i.test(JSON.stringify(kept)), "no price and no supplier's name reach the page");

// The page and what it loads at once never reach the 3D: it comes with a tap.
const HEAVY = /from "(@\/components\/scene\/(?!viewer-handle)|\.\/(hall|item)-scene|@\/lib\/marketing\/hall\/hall"|three|@\/lib\/scene\/(?!types))/;
for (const f of ["app/page.tsx", "components/marketing/home/hall-chooser.tsx", "components/marketing/home/hall-room.tsx", "components/marketing/home/supplier-row.tsx", "components/marketing/home/room-frame.tsx", "lib/marketing/hall/views.ts"])
  assert(!HEAVY.test(readFileSync(f, "utf8")), `${f} imports no 3D`);

// The row: it comes to its pace and to rest without a jerk, and one lap on is the same place.
assert(wrapped(2600, 2576) === 24 && wrapped(-1, 2576) === 2575 && wrapped(5, 0) === 0, "an offset goes round one lap");
let v = 0;
for (let i = 0; i < 60; i++) v = speedAt(v, false, 1 / 60);
assert(v === DRIFT, "a second later it is at its pace");
for (let i = 0; i < 60; i++) v = speedAt(v, true, 1 / 60);
assert(v === 0, "and a second after that it stands");

console.log("check:home-page ok");
