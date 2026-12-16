// npm run check:body-profiles — the self-check of ./body-profiles.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { BODY_UNREAD, CROWN_THIN, LAMP_PROFILES, LAMP_SHADE_KEYS, LAMP_SHADE_LABEL, LAMP_SHADES, lampParts, lampShadeOf, STEM_SHARE, stemSeam, TREE_CROWN_KEYS, TREE_CROWN_LABEL, TREE_CROWNS, type Pts } from "./body-profiles";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const sound = (p: Pts) => p.length >= 2 && p.every((q, i) => q.r >= 0 && q.r <= 1 && q.z >= 0 && q.z <= 1 && (i === 0 || q.z >= p[i - 1].z));
for (const k of LAMP_SHADE_KEYS) assert(sound(LAMP_SHADES[k]) && Math.max(...LAMP_SHADES[k].map((q) => q.r)) === 1 && !!LAMP_SHADE_LABEL[k], `lamp shade ${k}: a sound profile reaching the plan's rim, with a name`);
for (const k of TREE_CROWN_KEYS) assert(sound(TREE_CROWNS[k]) && Math.max(...TREE_CROWNS[k].map((q) => q.r)) === 1 && TREE_CROWNS[k][0].r < CROWN_THIN && !!TREE_CROWN_LABEL[k], `tree crown ${k}: a sound profile on a trunk, with a name`);
assert(JSON.stringify(lampShadeOf(undefined)) === JSON.stringify([{ r: 1, z: 0.55 }, { r: 0.64, z: 1 }]), "a lamp with no style is the shade it always was: 0.64 of its rim over the top 45%");
assert(lampShadeOf("drum") === LAMP_SHADES.drum && lampShadeOf("mushroom") === LAMP_SHADES.dome && lampShadeOf("globe") === LAMP_SHADES.globe && lampShadeOf("empire") === LAMP_SHADES.empire, "each of the plan's four lamp styles has its shade in the room");
assert(LAMP_SHADES.globe[0].z > 0.25 && LAMP_SHADES.globe[LAMP_SHADES.globe.length - 1].z === 1, "a globe sits on a stem and reaches the lamp's top");
for (const k of LAMP_SHADE_KEYS) assert(sound(LAMP_PROFILES[k]) && LAMP_PROFILES[k][0].z === 0 && LAMP_PROFILES[k][LAMP_PROFILES[k].length - 1].z === 1, `lamp tile ${k}: the whole lamp, floor to top`);
const empire = lampParts(LAMP_PROFILES.empire);
assert(empire.base.length === 5 && empire.base[4].z === 0.55 && JSON.stringify(empire.shade) === JSON.stringify(LAMP_SHADES.empire), "a lamp's profile splits at its neck: the foot and stem below, exactly its shade above");
assert(lampParts(LAMP_PROFILES.lantern).base.length === 0 && lampParts([{ r: 1, z: 0 }, { r: 0.1, z: 1 }]).base.length === 0, "a lantern and a cone have no neck — all shade");
const flared = lampParts([{ r: 0.5, z: 0 }, { r: 0.1, z: 0.5 }, { r: 1, z: 1 }]);
assert(flared.base.length === 2 && flared.shade.length === 2 && flared.shade[0].r === 0.1, "a shade flaring out of the neck starts at the neck");
// G5 (plan 2026-12-16 part shapes 7): the seam between a lamp base's foot and its stem.
assert(stemSeam(empire.base) === 3 && empire.base[3].r === 0.07 && empire.base[3].z === 0.1, "the default silhouette's stem starts at (0.07, 0.1): the foot below, the stem up to the neck");
for (const k of LAMP_SHADE_KEYS) {
  const base = lampParts(LAMP_PROFILES[k]).base;
  if (base.length) assert(stemSeam(base) === 3, `lamp tile ${k}: its stem starts where the default silhouette's does`);
}
const jar = [{ r: 0.3, z: 0 }, { r: 0.5, z: 0.15 }, { r: 0.45, z: 0.3 }, { r: 0.12, z: 0.38 }];
assert(stemSeam(jar) === null, "a ginger-jar base (only its neck is slim) has no stem: it is all base");
assert(stemSeam([{ r: 0.3, z: 0 }, { r: 0.07, z: 0.4 }]) === null && stemSeam([{ r: 0.07, z: 0 }]) === null && stemSeam([]) === null, "a two-point base, one point, none: no stem");
assert(stemSeam([{ r: 0.07, z: 0 }, { r: 0.07, z: 0.2 }, { r: 0.06, z: 0.4 }]) === null, "a run that reaches the floor is no stem on a foot");
assert(stemSeam([{ r: 0.3, z: 0 }, { r: 0.07, z: 0.1 }, { r: 0.08, z: 0.1 }]) === null, "a run with no height is no stem");
const traced = Array.from({ length: 48 }, (_, i) => {
  const z = (i / 47) * 0.5;
  return { r: z < 0.12 ? 0.32 - z * 1.8 : 0.08 + 0.01 * Math.sin(i), z };
});
const seam = stemSeam(traced);
assert(seam !== null && seam > 0 && seam < traced.length - 1 && traced.slice(seam).every((q) => q.r <= 0.32 * STEM_SHARE + 1e-9) && traced[seam - 1].r > 0.32 * STEM_SHARE, "a 48-point traced base: the seam is the lowest point of the slim run, within its points");
assert(!BODY_UNREAD.has("lamp") && !BODY_UNREAD.has("tree") && BODY_UNREAD.has("bar"), "a lamp's and a tree's body is read; a bar's is not offered");
console.log("body-profiles self-check passed");
