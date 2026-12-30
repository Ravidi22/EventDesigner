// The mix a studio with none starts from (EVE-211 step 7, spec §3): a few flowers and their stems per m²,
// so a save is one press, and no price: that is the designer's to type.
import { AREA_MIX_CATEGORY } from "./area-mix";
import { cleanFlowers, flowerPickPatch, knownFlowersOf } from "./flowers";
import type { FlowerLine, Product } from "./types";

const FLOWERS: readonly (readonly [string, number])[] = [
  ["ורד", 10],
  ["ליזיאנטוס", 8],
  ["אקליפטוס", 10],
];

/** `blank`: an empty row of the flowers category, as the drawer starts one. Unsaved until the drawer is. */
export function starterMix(blank: Product, newId: () => string): Product {
  const known = knownFlowersOf([]);
  const lines = FLOWERS.map(([name, qty]): FlowerLine => {
    const line = { id: newId(), name, qty };
    const hit = known.find((k) => k.name === name);
    return hit ? { ...line, ...flowerPickPatch(line, hit) } : line;
  });
  return {
    ...blank,
    category: AREA_MIX_CATEGORY,
    name: "מיקס פרחים",
    layer: "floor",
    priceUnit: "m2",
    unitPrice: undefined,
    // Its own box is only its picture in the catalog; its height is the flowers'.
    dimensions: { diameterMm: 500, heightMm: 400 },
    flowers: cleanFlowers(lines),
    appearance: { shape: "circle", content: "none", ...blank.appearance, arrangement: { area: true } },
  };
}
