// npm run check:zone-colour: the self-check of ./zone-colour.ts.
import { ZONE_COLOURS, isZoneColour, withColours, type ZoneColour, type ZoneTag } from "./zone-colour";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const zone = (id: string, createdAt: number, chosen: ZoneColour | null = null, over: Partial<ZoneTag> = {}): ZoneTag => ({ id, venueId: "v", name: id, kind: "hall", chosen, createdAt, ...over });
const worn = (...rows: ZoneTag[]) => withColours(rows).map((h) => `${h.id}:${h.colour}`).join(" ");

assert(worn(zone("b", 2), zone("a", 1), zone("c", 3)) === "a:sky b:blush c:mocha", "in the order they were drawn");
assert(worn(zone("a", 1, "mist"), zone("b", 2), zone("c", 3)) === "a:mist b:blush c:mocha", "choosing for one leaves the rest");
assert(worn(zone("a", 1, "blush"), zone("b", 2), zone("c", 3)) === "a:blush b:sky c:mocha", "a neighbour whose colour was chosen takes a free one");
assert(worn(zone("a", 1), zone("k", 2, null, { kind: "service" }), zone("g", 3, null, { kind: "open" }), zone("h", 4, null, { kind: "canopy" })) === "a:sky g:blush h:mocha", "a service area wears none, a garden and a chuppah do");
assert(worn(zone("a", 1), zone("x", 2, null, { venueId: "w" })) === "a:sky x:sky", "each venue starts the palette again");
const many = withColours(Array.from({ length: 10 }, (_, i) => zone(`h${i}`, i)));
assert(new Set(many.slice(0, 8).map((h) => h.colour)).size === ZONE_COLOURS.length && many[8].colour === "sky", "eight different, then round again");
assert(isZoneColour("sky") && !isZoneColour("red") && !isZoneColour(3) && !isZoneColour("toString"), "only the palette's own keys");
console.log("zone-colour self-check passed");
