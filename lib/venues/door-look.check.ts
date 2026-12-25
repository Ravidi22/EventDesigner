// npm run check:door-look — the self-check of ./door-look.ts (EVE-135): ONE reader of a door's look,
// absent = the old plain wooden leaf, and a patch that stores defaults as absent.
import { DOOR_FINISH_TONE, doorLookOf, doorLookPatch, doorLookWords, isGlazedLeaf } from "./door-look";
import type { StructureEntrance } from "./structure";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

// ── The reader: a door drawn before this round reads as it always looked.
const old = doorLookOf({});
assert(old.leafStyle === "flush" && old.finish === "wood" && old.colour === "#b8a48a" && !old.colourSet, "a door with no look stored is a flush wooden leaf in the old leaf tone");

// A stray value from the JSON column never reaches the room.
const junk = doorLookOf({ leafStyle: "barn" as never, finish: 7 as never, colour: "red" });
assert(junk.leafStyle === "flush" && junk.finish === "wood" && !junk.colourSet, "unknown style, finish and a non-hex colour read as the defaults");
assert(doorLookOf({ colour: "#ABCDEF" }).colour === "#abcdef" && doorLookOf({ colour: "#ABCDEF" }).colourSet, "a hex colour is the designer's, lower-cased");
assert(doorLookOf({ finish: "metal" }).colour === DOOR_FINISH_TONE.metal, "without a colour, a finish wears its own tone");

// ── The patch: defaults are stored as absent.
const set = (e: Partial<StructureEntrance>, change: Parameters<typeof doorLookPatch>[1]) => ({ ...e, ...doorLookPatch(e, change) });
const glass = set({}, { leafStyle: "glass" });
assert(glass.leafStyle === "glass" && glass.finish === undefined && glass.colour === undefined, "a style alone stores the style alone");
assert(set(glass, { leafStyle: "flush" }).leafStyle === undefined, "back to flush stores nothing");

const painted = set({}, { finish: "painted", colour: "#223344" });
assert(painted.finish === "painted" && painted.colour === "#223344", "a finish and its colour, together");
assert(set(painted, { leafStyle: "panel" }).colour === "#223344", "a new style keeps the colour");
assert(set(painted, { finish: "metal" }).colour === undefined, "a new FINISH drops the old one's colour (as a surface's tint goes with its material)");
assert(set(painted, { colour: null }).colour === undefined, "the colour taken away");
assert(set(painted, { colour: DOOR_FINISH_TONE.painted }).colour === undefined, "the finish's own tone stores as absent");
assert(set(painted, { colour: "nope" }).colour === undefined, "a non-hex colour is never stored");
assert(set({ finish: "metal" }, { finish: "wood" }).finish === undefined, "back to wood stores nothing");

// ── Words and glazing.
assert(doorLookWords({ leafStyle: "halfGlass", finish: "metal" }) === "חצי זכוכית · מתכת", "the bar's summary names the style and the finish");
assert(isGlazedLeaf("glass") && isGlazedLeaf("halfGlass") && !isGlazedLeaf("panel") && !isGlazedLeaf("flush"), "glass and half glass are glazed");

console.log("door look ok");
