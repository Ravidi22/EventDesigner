// npm run check:lamp — the self-check of ./lamp.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { FRINGE_MM, lampPatch, lampSpecOf, mountOf, WALL_MOUNT_MM } from "./lamp";

// Self-check. Run: npx tsx lib/catalog/lamp.ts
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
assert(lampSpecOf(undefined) === undefined && lampSpecOf({ lamp: { sides: 5, heads: 1, stack: 1, arms: "tree" } }) === undefined, "round, one head, one shade, tree arms: nothing to store");
const s = lampSpecOf({ lamp: { sides: 4, fringe: { lengthMm: 80, colour: "#C9A24A" }, trim: "#1F1F1F", pleats: true, heads: 3, arms: "arc", mount: "wall", mountMm: 1800, stack: 3, bare: true } })!;
assert(s.sides === 4 && s.fringe?.lengthMm === 80 && s.fringe.colour === "#c9a24a" && s.trim === "#1f1f1f" && !!s.pleats && s.heads === 3 && s.arms === "arc" && s.mount === "wall" && s.mountMm === 1800 && s.stack === 3 && !!s.bare, "every field kept, colours lower-cased");
assert(lampSpecOf({ lamp: { fringe: {} } })?.fringe?.lengthMm === FRINGE_MM, "a fringe with no length is the default length");
assert(lampPatch({ sides: 6 }, { sides: 0 }) === undefined, "back to round stores nothing");
assert(lampSpecOf({ lamp: { base: "tripod" } })?.base === "tripod" && lampPatch({ base: "tripod" }, { base: undefined }) === undefined, "a tripod base is kept; back to the stem stores nothing");
assert(mountOf({ mount: "wall" }) === WALL_MOUNT_MM && mountOf(undefined) === 0, "a wall lamp hangs at its mount height");
console.log("lamp self-check passed");
