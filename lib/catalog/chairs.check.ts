// npm run check:chairs — the self-check of ./chairs.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Product } from "./types";
import { chairLookFrom } from "./chairs";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const chair = (dimensions: Product["dimensions"], extra: Partial<Product> = {}): Product => ({
  id: "c",
  name: "כיסא",
  category: "chairs",
  layer: "floor",
  dimensions,
  categoryFields: {},
  styleTags: [],
  variants: [],
  ...extra,
});

// No chair row at all: the plan's standard chair, the neutral tone.
const none = chairLookFrom(undefined);
assert(none.widthMm === 420 && none.depthMm === 340 && none.style === "dining" && none.tone === undefined, "no chair = the standard 42×34 dining chair, untinted");
// A row with no size draws the standard chair too.
assert(chairLookFrom(chair({ heightMm: 900 })).widthMm === 420, "a chair row with no size is the standard chair");
// A row with its own size and style: drawn at that size, in that style.
const chiavari = chairLookFrom(chair({ widthMm: 450, depthMm: 520, heightMm: 900 }, { appearance: { shape: "rect", content: "none", symbolStyle: "chiavari" } }));
assert(chiavari.widthMm === 450 && chiavari.depthMm === 520 && chiavari.style === "chiavari", "a 45×52 chiavari row is a 45×52 chiavari");
assert(chiavari.heightMm === 900, "…and carries its height for the room");
// Colour: the shade's swatch, else the row's own fill.
const filled = chair({ widthMm: 450, depthMm: 520, heightMm: 900 }, { appearance: { shape: "rect", content: "none", style: { fill: "#ffffff" } } });
assert(chairLookFrom(filled, "#c9a24a").tone === "#c9a24a", "the shade's swatch wins");
assert(chairLookFrom(filled).tone === "#ffffff", "…else the row's fill");
// A round stool: only a diameter — a round chair at its diameter.
const stool = chairLookFrom(chair({ diameterMm: 400, heightMm: 750 }));
assert(stool.widthMm === 400 && stool.depthMm === 400, "a ⌀40 stool is 40×40");

console.log("chairs: ok");
