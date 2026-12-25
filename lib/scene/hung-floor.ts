// A HUNG ITEM NEVER HANGS BELOW ITS OWN FLOOR (2026-12-18, PR #79 — Ravid: "fix the drooped arm crossing
// the base line on חזית"). A chandelier's recipe lays its body from z 0 (its floor: the hang height, the
// shape editor's base line) up. An arm reshaped to droop (מעוגל down, C, a drawn line, a typed rise)
// sweeps BELOW that floor, so on the front view it poked through the base line and in the room it hung
// lower than the hang height says. ./items.ts itemBody measures what its shape passes (forms, sizes,
// levels) pushed below the floor — against the build BEFORE them, so a recipe that already hangs its
// drops below its floor keeps doing so, and a row with no passes hangs as it always did
// (check:item-parity) — and notes it against the build it returns (`noteDroop`). lib/scene/build.ts
// ceilingPlacement hangs the item that much higher (`droopOf`): the lowest point is back on the hang
// height, the body rises the same, nothing comes apart. The parts themselves stay where the passes put
// them (their checks compare positions; a WeakMap, so no build's JSON changes). Pure. Run: npm run
// check:scene-rod-forms
import type { InstanceRequest, ItemBuild } from "./collect";
import { partSpan } from "./overhead";
import type { Part } from "./types";

/** Less than this (mm) is the arithmetic's dust, not a droop. */
const DROOP_MIN_MM = 0.5;

/** The lowest z of a part list in its own frame, or Infinity when it has none. */
function lowestOf(parts: readonly Part[]): number {
  let lo = Infinity;
  for (const p of parts) lo = Math.min(lo, partSpan(p)[0]);
  return lo;
}

/** The lowest z of a request in the item's frame: its parts', placed by the request (a lean ignored). */
function lowestOfRequest(r: InstanceRequest): number {
  const lo = lowestOf(r.parts);
  return Number.isFinite(lo) ? r.at.at.z + lo * (r.at.scale ?? 1) : Infinity;
}

/** The lowest z anything of `b` reaches, in the item's frame (Infinity when it is empty). */
export function lowestZ(b: ItemBuild): number {
  let lo = lowestOf(b.parts);
  for (const r of b.instanced) lo = Math.min(lo, lowestOfRequest(r));
  return lo;
}

/** What the passes between `before` and `after` pushed below both the floor (z 0) and `before`'s own
 *  lowest point (mm), 0 when nothing (or less than dust). */
export function addedDroopMm(before: ItemBuild, after: ItemBuild): number {
  if (after === before) return 0;
  const now = lowestZ(after);
  if (!Number.isFinite(now)) return 0;
  const was = lowestZ(before);
  const dz = Math.min(0, Number.isFinite(was) ? was : 0) - now;
  return dz > DROOP_MIN_MM ? dz : 0;
}

const DROOPS = new WeakMap<ItemBuild, number>();

/** `b`, noted as hanging `mm` below its floor by its passes (nothing noted for 0). */
export function noteDroop(b: ItemBuild, mm: number): ItemBuild {
  if (mm > 0) DROOPS.set(b, mm);
  return b;
}

/** How much higher a hung build must hang so its passes put nothing below the hang height (mm). */
export const droopOf = (b: ItemBuild): number => DROOPS.get(b) ?? 0;
