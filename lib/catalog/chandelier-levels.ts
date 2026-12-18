// A CHANDELIER'S TIERS FROM ITS סידור (plan docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md
// L1–L5): `chandelierTiers` (./chandelier.ts) is already the list the recipe lays — a tier's ring, its
// height, its lights and their angles — so a chandelier's levels are that list with what each level
// typed laid over it. Its own module: ./chandelier.ts is read by the part registry at load, and
// ./arrange.ts reads the registry's forms (an import between them would be a cycle).
//
// Which part's levels a style reads (./arrange.ts arrangeableParts): the arms' on an arms or crystal
// piece (a tier of arms), the crystal's on an empire (a ring of the bag) or a prism cascade (a band).
//
// Pure: no React, no three, no price. Run: npm run check:arrange
import { levelTurnDeg, resolvedLevels, type Arrangement } from "./arrange";
import { CHANDELIER_TIERS_MAX, baseRingOf, chandelierTiers, type ChandelierTier, type ResolvedChandelier } from "./chandelier";

/** The part whose levels are a style's tiers: the arms on a classic piece, the crystal on a basket or a
 *  cascade; none on the rest (their tiers are the style's alone). */
export function tieredPartOf(style: string): "arms" | "crystal" | undefined {
  if (style === "arms" || style === "crystal") return "arms";
  if (style === "empire" || style === "prisms") return "crystal";
  return undefined;
}

/** On an empire or a prism cascade a level's count is its STRANDS (a ring's fringe, a band's rods); on a
 *  classic piece its lights. */
const countsStrands = (style: string) => style === "empire" || style === "prisms";

/**
 * The tiers a chandelier lays, lowest first: `chandelierTiers` when the row arranged none (the SAME
 * array — every row nobody arranged builds to the digit); else the style's formula over as many tiers as
 * the list has, each taking what its level typed (plan L4) — its id (its finish key `tier:<id>` and its
 * arms' run names), its height (mm above the piece's underside, of `h`), its ring (⌀ mm, of `R`), its
 * lights (typed; else, on a ring typed wider or narrower, as many as the formula gives that ring) or its
 * strands, and its turn ("same" / "half" of level 1's first light). `R` is the piece's radius, `h` its
 * height, both mm.
 */
export function arrangedTiers(c: ResolvedChandelier, count: number, a: Arrangement | undefined, R: number, h: number): ChandelierTier[] {
  const own = chandelierTiers(c, count);
  if (!a?.levels?.length || !tieredPartOf(c.style)) return own;
  const r0 = baseRingOf(c.style);
  const base = Math.max(3, Math.round(count) || 8);
  const strands = countsStrands(c.style);
  return resolvedLevels(
    { levels: a.levels.slice(0, CHANDELIER_TIERS_MAX) },
    own,
    (m) => chandelierTiers({ ...c, tiers: m }, count),
    (t, spec, _j, first): ChandelierTier => {
      const z = spec.heightMm !== undefined && h > 0 ? spec.heightMm / h : t.z;
      const r = spec.diameterMm !== undefined && R > 0 ? spec.diameterMm / 2 / R : t.r;
      const lights = strands || spec.count === undefined ? (r !== t.r && !strands ? Math.max(3, Math.round((base * r) / r0)) : t.count) : spec.count;
      const ownDeg = t.angles[0] ?? -90;
      const turn = levelTurnDeg(spec, lights, first ? (first.angles[0] ?? -90) : -90, lights === t.count ? ownDeg : ownDeg === -90 ? -90 : -90 + 180 / lights);
      return {
        ...t,
        id: spec.id,
        z,
        r,
        count: lights,
        angles: Array.from({ length: lights }, (_, i) => turn + (i * 360) / lights),
        ...(strands && spec.count !== undefined ? { strands: spec.count } : {}),
      };
    },
  );
}
