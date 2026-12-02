// npm run check:chair — the self-check of ./chair.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { BAR_SEAT_MM, chairDesignKey, chairDesignOf, chairDesignPatch, cushionOf } from "./chair";

// Self-check. Run: npm run check:chair
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
assert(chairDesignOf(undefined) === undefined && chairDesignOf({ chair: { cushion: "pillow", seat: "square", skirt: "none", legs: "straight", pattern: "plain" } }) === undefined, "nothing, or only defaults, is no design");
assert(chairDesignOf({ chair: { cushion: "seat-back" } })?.cushion === "seat-back", "a cushion on the seat and the back");
assert(cushionOf(undefined) === "none" && cushionOf({ cushion: "seat" }) === "seat", "a cushion only when the design asks for one");
assert(chairDesignPatch({ cushion: "seat" }, { cushion: "none" }) === undefined, "back to none stores nothing");
const bar = chairDesignOf({ chair: { seatMm: BAR_SEAT_MM, seat: "round", skirt: "scalloped", legs: "cross", pattern: "stripes", patternColour: "#E8B23A" } })!;
assert(bar.seatMm === 750 && bar.seat === "round" && bar.skirt === "scalloped" && bar.legs === "cross" && bar.pattern === "stripes" && bar.patternColour === "#e8b23a", "a bar chair, round seat, scalloped skirt, folding legs, striped");
assert(chairDesignOf({ chair: { seatMm: 5000 } }) === undefined && chairDesignOf({ chair: { patternColour: "#ffffff" } }) === undefined, "an absurd seat and a pattern colour with no pattern are nothing");
assert(chairDesignKey(undefined) === "" && chairDesignKey(bar) !== chairDesignKey({ ...bar, seat: undefined }), "the key tells designs apart");
assert(chairDesignOf({ chair: { backPanel: true } })?.backPanel === true && chairDesignOf({ chair: { backPanel: false } }) === undefined && chairDesignKey({ backPanel: true }) !== chairDesignKey({}), "a filled back is kept, an open one is nothing, and the key tells them apart");
console.log("chair self-check passed");
