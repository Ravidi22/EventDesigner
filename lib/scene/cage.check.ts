// npm run check:cage — the self-check of ./cage.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { MaterialRef } from "./types";
import { vec3 } from "./types";
import { cageParts, rod, wireOf } from "./cage";

// Self-check. Run: npx tsx lib/scene/cage.ts
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const m: MaterialRef = { colour: "#1f1f1f", kind: "metal" };
const globe = [
  { r: 0, z: 0 },
  { r: 100, z: 50 },
  { r: 150, z: 150 },
  { r: 100, z: 250 },
  { r: 30, z: 300 },
];
const cage = cageParts(globe, vec3(0, 0, 100), 8, 2, m);
const rods = cage.filter((p) => p.shape === "cylinder");
const rings = cage.filter((p) => p.shape === "torus");
assert(rods.length === 8 * 4, "eight ribs, each a rod from point to point");
assert(rings.length === 4 && rings.every((p) => p.shape === "torus" && p.at.z > 100), "a ring at every point off the axis, at its height");
const up = rod(vec3(0, 0, 0), vec3(0, 0, 100), 2, m);
assert(up.shape === "cylinder" && up.h === 100 && !up.tiltDeg, "a rod straight up stands as it is");
const out = rod(vec3(0, 0, 0), vec3(100, 0, 0), 2, m);
assert(out.shape === "cylinder" && Math.round(out.tiltDeg ?? 0) === 90 && Math.round(out.rotDeg ?? 0) === -90, "a rod out along +x is turned to +x and laid flat");
assert(wireOf(100) === 1.5 && wireOf(2000) === 5 && Math.abs(wireOf(200) - 2.8) < 1e-9, "a fine wire on a small frame, a stick on a big one");
console.log("cage self-check passed");
