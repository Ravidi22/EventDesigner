// npm run check:napkin — a napkin is a colour and a texture (./napkin.ts): its shades, its name beside
// them, and the size nobody is asked for.
import { formatSize } from "./format";
import { napkinLook, napkinRowName, shadeLabel, withNapkinLook } from "./napkin";
import { withUsualSize } from "./product-rules";
import { STANDARD_ITEMS } from "./standard/items";
import { nearestColourName } from "../colour/names";
import type { Product } from "./types";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("  ok   " + m);
};
let n = 0;
const newId = () => `v${n++}`;

const std = STANDARD_ITEMS.find((i) => i.key === "setting-napkin-white")!;
const white = { ...std.product, id: "row", variants: [] } as unknown as Product;

const own = napkinLook(white);
assert(own.texture === "linen" && own.hex === "#f6f3ee", "the cloth napkin is a near-white linen");
assert(withNapkinLook(white, own, newId).product === white && withNapkinLook(white, own, newId).variantId === "row", "its own look asks for no new shade");

const red = withNapkinLook(white, { hex: "#6D1A2C", texture: "linen" }, newId);
assert(red.product.variants.length === 2 && red.product.variants[1].id === red.variantId && red.product.variants[1].name === "בורדו", `a bordeaux is added by its name (${red.product.variants.map((v) => v.name).join(", ")})`);
assert(napkinLook(red.product, red.product.variants[0].id).hex === own.hex, "…after a shade for the colour the row already is, so new tables stay white");
assert(white.variants.length === 0, "…and the row it was made from is untouched");
assert(shadeLabel(red.product, red.product.variants[1]) === "מפית בד · בורדו", `the quote's words: ${shadeLabel(red.product, red.product.variants[1])}`);

const again = withNapkinLook(red.product, { hex: "#6d1a2c", texture: "linen" }, newId);
assert(again.product === red.product && again.variantId === red.variantId, "the same colour again is the same shade");
for (const [texture, word] of [["velvet", "קטיפה"], ["satin", "סאטן"], ["cotton", "כותנה"]] as const) {
  const made = withNapkinLook(red.product, { hex: "#6d1a2c", texture }, newId);
  const look = napkinLook(made.product, made.variantId);
  assert(made.variantId !== red.variantId && look.texture === texture && look.hex === "#6d1a2c", `the same colour in ${texture} is a shade of its own, and reads back so`);
  assert(made.product.variants.at(-1)!.name === `בורדו ${word}`, "…named by both");
  assert(napkinLook(made.product, red.variantId).texture === "linen", "…and the first shade keeps its texture");
}
const near = withNapkinLook(red.product, { hex: "#6e1b2d", texture: "linen" }, newId);
assert(near.product.variants.at(-1)!.name === "בורדו 2", "a second bordeaux is told apart by a number");

assert(napkinRowName("מפית בד לבנה") === "מפית בד" && napkinRowName("מפית פשתן") === "מפית פשתן" && napkinRowName("לבן") === "לבן", "the row's own colour word gives way to the shade's; a name that is nothing else stays");
assert(shadeLabel({ name: "כיסא לבן", category: "chairs" }, { name: "זהב" }) === "כיסא לבן · זהב", "nothing but a napkin is renamed");
assert(nearestColourName("#6b1b2b") === "בורדו" && nearestColourName("#ffffff") === "לבן" && nearestColourName("nope") === undefined, "a colour off the wheel is called by the nearest listed one");

const wide = withUsualSize({ ...white, dimensions: { widthMm: 400, depthMm: 400, heightMm: 0 } });
assert(wide.dimensions.widthMm === 120 && wide.dimensions.depthMm === 200, "every napkin is drawn at the usual size");
assert(formatSize(white) === "" && formatSize({ category: "plates", dimensions: { diameterMm: 270, heightMm: 20 } }) !== "", "a napkin's card says no size; a plate's does");
console.log("napkin: all good");
