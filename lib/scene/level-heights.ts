// A level's height in the frame its סידור card TYPES it in (plan 2026-12-16 part shapes 6).
//
// `levelViews` reads a level off the build — where its arms leave the stem, or a crystal tier's ring —
// but each recipe places a typed height somewhere of its own: a candlestick's at its CUPS (ArmLevel.z),
// a chandelier's at its TIER (arrangedTiers' z, the arms' roots a little under it), a prism band's at its
// foot. A grey readout in the wrong frame moves the piece when it is typed back as read. A typed height
// moves its level by exactly as much (slope 1: the recipes add, never scale), so ONE probe build — every
// level typed at its read height — gives each level's offset, and the view is returned in the typed frame.
//
// Pure: no three, no React, no prices.

import type { Arrangement } from "@/lib/catalog/arrange";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { Product } from "@/lib/catalog/types";
import { itemScene } from "./item-scene";
import { levelViews, type LevelView } from "./pieces";

/**
 * `views` (part `key`'s levels as `levelViews` read them off `product`'s build, `style` its picture's)
 * with each level's `z` in the frame its height is typed in: typed back as `Math.round(z)`, the level
 * stays where it stands. The SAME array when there is nothing to move (no levels; every offset under
 * half a millimetre).
 */
export function typedLevelHeights(product: Product, key: PartKey, style: string | undefined, views: readonly LevelView[]): readonly LevelView[] {
  if (!views.length) return views;
  const stored: Arrangement | undefined = product.appearance?.arrange?.[key];
  const byId = new Map(views.map((v) => [v.id, v]));
  // Every level the build lays, typed at its read height; a stored level keeps the rest of what it says.
  const base = stored?.levels?.length ? stored.levels : views.map((v) => ({ id: v.id }));
  const levels = base.map((l) => {
    const v = byId.get(l.id);
    return v ? { ...l, heightMm: Math.round(v.z) } : l;
  });
  const probe: Product = { ...product, appearance: { ...product.appearance!, arrange: { ...product.appearance?.arrange, [key]: { ...stored, levels } } } };
  const read = new Map(levelViews(itemScene(probe).scene, key, style).map((v) => [v.id, v]));
  let moved = false;
  const out = views.map((v) => {
    const p = read.get(v.id);
    if (!p) return v;
    const offset = Math.round(v.z) - p.z;
    if (Math.abs(offset) < 0.5) return v;
    moved = true;
    return { ...v, z: v.z + offset };
  });
  return moved ? out : views;
}
