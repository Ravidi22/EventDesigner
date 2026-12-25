// npm run check:chairs — the self-check of ./chairs.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Product } from "./types";
import { carryChair, chairLookFrom, chairTravels, patternChair } from "./chairs";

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

// CARRYING A CHAIR (patterns, table designs): "replace" makes every target sit in the source's chair
// — the studio default included (null) — and "add" never touches chairs.
const carried = carryChair({ chairVariantId: "c1" }, ["t2", "t3"], "replace");
assert(carried?.type === "setTableChair" && carried.ids.join() === "t2,t3" && carried.variantId === "c1", "replace carries the source's chair onto every target");
const toDefault = carryChair({}, ["t2"], "replace");
assert(toDefault?.type === "setTableChair" && toDefault.variantId === null, "a source on the default chair puts the targets back on the default");
assert(carryChair({ chairVariantId: "c1" }, ["t2"], "add") === null, "add leaves chairs alone");
assert(carryChair({ chairVariantId: "c1" }, [], "replace") === null, "no targets, no action");
// A דפוס / "העתקת עיצוב" (patternChair — EVE-140, Ravid on PR #76's review): "מחליפים" carries the
// source's chair, the default included; "מוסיפים" only a chair the source NAMES; nothing to name, nothing sent.
const named = { chairVariantId: "c1" };
assert(patternChair(named, ["t2"], "replace", true)?.variantId === "c1", "replace carries a named chair");
assert(patternChair({}, ["t2"], "replace", true)?.variantId === null, "replace carries the default too (null)");
assert(patternChair(named, ["t2", "t3"], "add", true)?.ids.join() === "t2,t3", "add carries a NAMED chair");
assert(patternChair({}, ["t2"], "add", true) === null, "add from a table on the default leaves the targets' chairs alone");
assert(patternChair({}, ["t2"], "replace", false) === null, "no chair in the catalog and none named: nothing is sent");
assert(patternChair(named, ["t2"], "replace", false)?.variantId === "c1", "…but a named chair is still carried");
assert(patternChair(named, [], "replace", true) === null, "no targets, no action");
// chairTravels is the same rule without the targets — what the דפוס dialog's chair chip reads (PR #107).
for (const src of [named, {}])
  for (const mode of ["replace", "add"] as const)
    for (const has of [true, false])
      assert(chairTravels(src, mode, has) === (patternChair(src, ["t2"], mode, has) !== null), `chairTravels agrees with patternChair (${JSON.stringify(src)}, ${mode}, ${has})`);

console.log("chairs: ok");
