// A CANDLESTICK'S ARMS IN LEVELS (plan docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md L1–L6).
// Every arm recipe in ./items.ts (the ring, the tiers, the turned candelabrum, the fan) lays its arms from
// a list of levels its own formula fills — so a row nobody arranged builds as it always did (`own`, the
// SAME array, the recipe's legacy expressions kept: an angle, a run name, a candle's top). Arranged, the
// list is the style's formula over as many levels as `MapAppearance.arrange.arms` has (`extendLevels`
// past the style's own), each taking what its level typed (`arrangedArms`).
//
// Pure: no React, no three, no price. Run: npm run check:scene-arrange
import { levelTurnDeg, resolvedLevels, type Arrangement } from "@/lib/catalog/arrange";
import type { PartForm } from "@/lib/catalog/part-forms";

/** One level of a candlestick's arms, resolved. mm throughout, the item's own frame. */
export interface ArmLevel {
  /** The level's id once arranged (its arms' runs are `${id}:${i}`); absent = the style's own level. */
  id?: string;
  /** Its arms. */
  count: number;
  /** The ring through its candles (a fan: half its span). */
  reach: number;
  /** Its cups' height (a fan: its hub's). */
  z: number;
  /** Its candles' tops. */
  top: number;
  /** Arm i's bearing, degrees. */
  deg: (i: number) => number;
  /** Arm i's run name (Part.run). */
  run: (i: number) => string;
  /** Where its arms leave the stem, and how far they dip (a curved arm, CandleSpec.tiers). */
  hubZ?: number;
  dipMm?: number;
  /** "צורה משלה לקומה הזו": its own arm form (the rod pass reads it by the run's prefix). */
  form?: PartForm;
}

/** The style's own levels, then — past them — each further level a step up the last one's candle (0.35
 *  of it), 0.62 its ring, 0.6 its arms (at least 3), turned half a step on every other level; its candles
 *  to the same top. `m` ≤ the style's own: its lowest `m`. */
export function extendLevels(own: ArmLevel[], m: number): ArmLevel[] {
  if (m <= own.length) return own.slice(0, Math.max(1, m));
  const out = own.slice();
  const first = own[0];
  for (let j = own.length; j < m; j++) {
    const last = out[j - 1];
    const count = Math.max(3, Math.round(last.count * 0.6));
    const z = last.z + (last.top - last.z) * 0.35;
    const start = first.deg(0) + (j % 2 === 1 ? 180 / count : 0);
    const lift = z - last.z;
    out.push({
      count,
      reach: last.reach * 0.62,
      z,
      top: last.top,
      deg: (i) => start + (i * 360) / count,
      run: (i) => `${j}:${i}`,
      ...(last.hubZ !== undefined ? { hubZ: last.hubZ + lift } : {}),
      ...(last.dipMm !== undefined ? { dipMm: last.dipMm * 0.62 } : {}),
    });
  }
  return out;
}

/**
 * The levels a candlestick's arms are laid in: `own` when the row arranged none (the SAME array); else
 * the style's levels over as many as the list has (`extendLevels`), level j taking what its level typed —
 * its count, its height (its candle and hub moving with it), its ring (⌀ → reach; a curved arm's dip
 * scaled to it), its turn ("same" / "half" of level 1's first arm; untyped and its count unchanged: the
 * style's angles) and its own arm form.
 */
export function arrangedArms(a: Arrangement | undefined, own: ArmLevel[]): ArmLevel[] {
  return resolvedLevels(
    a,
    own,
    (m) => extendLevels(own, m),
    (base, spec, _j, first): ArmLevel => {
      const id = spec.id;
      const count = spec.count ?? base.count;
      const z = spec.heightMm ?? base.z;
      const reach = spec.diameterMm !== undefined ? spec.diameterMm / 2 : base.reach;
      const kept = spec.turn === undefined && count === base.count;
      const ownStart = base.deg(0);
      // An untyped turn on a level whose count changed keeps the style's half step, of its new count.
      const halfOwn = Math.abs(ownStart - (first ? first.deg(0) : base.deg(0))) > 1e-9;
      const start = levelTurnDeg(spec, count, first ? first.deg(0) : ownStart, halfOwn ? (first ? first.deg(0) : -90) + 180 / count : ownStart);
      return {
        id,
        count,
        reach,
        z,
        top: z === base.z ? base.top : z + (base.top - base.z),
        deg: kept ? base.deg : (i) => start + (i * 360) / count,
        run: (i) => `${id}:${i}`,
        ...(base.hubZ !== undefined ? { hubZ: z === base.z ? base.hubZ : base.hubZ + (z - base.z) } : {}),
        ...(base.dipMm !== undefined ? { dipMm: reach === base.reach ? base.dipMm : (base.dipMm * reach) / base.reach } : {}),
        ...(spec.form ? { form: spec.form } : {}),
      };
    },
  );
}

/** The levels' arms, all told. */
export const armsOf = (levels: readonly ArmLevel[]) => levels.reduce((s, l) => s + l.count, 0);

/** The level's id as its finish and drops key: its own once arranged, else its index. */
export const levelIdOf = (l: ArmLevel, j: number) => l.id ?? String(j);
