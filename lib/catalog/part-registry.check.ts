// npm run check:part-registry — the self-check of ./part-registry.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { ROOT, parentOf, partsOf, tierKey } from "./part-registry";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

assert(partsOf("chair").map((p) => p.key).join() === "frame,legs,seat,back,backPanel,cushion,skirt", "a chair's parts");
assert(parentOf("chair", "back") === "seat" && parentOf("chair", "legs") === "frame" && parentOf("chair", "seat") === "item", "a chair's parents");
assert(parentOf("chair", "skirt") === "seat" && parentOf("chair", "backPanel") === "seat" && parentOf("chair", "cushion") === ROOT, "…the skirt and the filled back are the seat's, the cushion the item's");
assert(partsOf("lamp").find((p) => p.key === "shade")!.slots!.map((s) => s.key).join() === "shade.outside,shade.inside", "a shade has two slots");
assert(parentOf("lamp", "shade.inside") === "shade", "a slot's parent is its part");
assert(partsOf("lamp").map((p) => p.key).join() === "base,shade,trim,fringe,bulb,finial,arm", "a lamp's parts");
// R4 (the controller, 2026-11-29): there is no "classic" chandelier — "arms" is the default, tiered style.
assert(partsOf("chandelier", "arms").some((p) => p.key === "tiers") && !partsOf("chandelier", "spiral").some((p) => p.key === "tiers"), "only tiered styles list tiers");
assert(partsOf("chandelier").some((p) => p.key === "tiers"), "no style is the default style: arms, tiered");
assert(partsOf("chandelier", "spiral").some((p) => p.key === "crystal"), "every chandelier has its crystal");
assert(partsOf("chandelier", "pendants").some((p) => p.key === "globes") && !partsOf("chandelier", "arms").some((p) => p.key === "globes"), "pendants have globes, nothing else does");
assert(partsOf("chandelier", "drums").some((p) => p.key === "drum") && !partsOf("chandelier", "prisms").some((p) => p.key === "drum"), "drums have their drum");
assert(parentOf("chandelier", "tier:a3.stones") === "crystal" && parentOf("chandelier", "tier:a3") === "tiers", "tier parents");
assert(parentOf("chandelier", tierKey("0")) === "tiers" && tierKey("0") === "tier:0", "a tier's key is its id (its index, until ids are minted)");
assert(parentOf("chandelier", "globes") === "shade" && parentOf("chandelier", "armShades") === "shade" && parentOf("chandelier", "drum") === "shade", "globes, arm shades and drums inherit the shade");
assert(parentOf("chandelier", "arms") === "frame" && parentOf("candlestick", "arms") === "frame", "arms inherit the frame");
assert(partsOf("candlestick").map((p) => p.key).join() === "frame,arms,candles,guards,drops,shades", "a candlestick's parts");
assert(partsOf("vase").map((p) => p.key).join() === "body,rim,handles" && parentOf("vase", "body.inside") === "body", "a vessel's parts, its body inside and out");
assert(parentOf("vase", "handles") === "body" && parentOf("vase", "body") === "item" && parentOf("vase", "rim") === "item", "a jar's handles are its body's; the body and the rim the item's");
assert(partsOf("sofa").length === 0 && parentOf("sofa", "item") === undefined, "an unconverted kind has only its root");
assert(partsOf(undefined).length === 0 && parentOf("chair", ROOT) === undefined, "no kind, no parts; the root has no parent");
assert(partsOf("chair").every((p) => p.label.length > 0) && partsOf("chandelier", "pendants").every((p) => p.label.length > 0), "every part has its label");
console.log("check:part-registry ok");
