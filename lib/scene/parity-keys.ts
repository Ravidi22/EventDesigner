// The part keys the 3D parity guard ignores, on their own so the APP may read them (EVE-171).
//
// `./parity.ts` hashes a built scene with node:crypto and is for its self-check and the scripts only;
// the build sheet (lib/build-sheet/derive.ts) needs the same list to know which part fields say
// nothing about the thing to make, and webpack cannot bundle a `node:` import for the browser. So the
// list lives here, importing nothing, and parity.ts re-exports it. `check:parity-boundary` keeps both
// halves of that true: this file imports nothing, and nothing the app builds from reaches parity.ts.

/** Keys that tag a part without changing what is drawn — stripped from every part before hashing.
 *  Add a name here and every baseline comparison ignores it (a later task adds `keepPieces`, the
 *  body-node flag that keeps pieces apart, the same way). */
export const NON_VISUAL_PART_KEYS: readonly string[] = ["piece", "stackR", "run", "asBuilt", "tie", "stone", "cutFrame", "link", "notShell", "copy", "shellR", "shellAsBuilt", "whole", "vesselAsBuilt"];
