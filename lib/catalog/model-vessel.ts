// A VASE AN AI DESIGNED, AS WHAT STANDS IN IT READS IT (item-model.ts `MapAppearance.model`): where its mouth
// is, how deep and how wide it is inside, what it stands on. Flowers set in such a vase used to stand in the
// CATEGORY's vase - at nine tenths of the item's height, in an inside that was not there.
//
// Shares of the design's height and of half its width, as lib/scene/items.ts reads every vessel.
// Pure. Run: npm run check:model-vessel
import { MODEL_CATEGORIES, modelBox, storedModel, type ModelPart } from "./item-model";
import { finishedPart, modelGroups } from "./model-groups";
import { statedFinish } from "./finish";
import type { Product } from "./types";

type Turned = Extract<ModelPart, { shape: "turned" }>;

export interface ModelVessel {
  /** How far up the flowers start: a tenth of the body under its mouth; 1 = it has none, they stand on it. */
  rim: number;
  /** Its inside from the mouth down, as [radius share, height share]; absent = nothing goes in. */
  inner?: [number, number][];
  /** How wide it stands. */
  base: number;
  glass: boolean;
}

/** Undefined for every row but a designed vase with a turned body. */
export function modelVesselOf(row: Product | undefined, variantId?: string): ModelVessel | undefined {
  const model = row && MODEL_CATEGORIES.has(row.category) ? storedModel(row.appearance) : undefined;
  if (!row || !model || row.category !== "vases") return undefined;
  const H = model.sizeCm.height;
  const R = model.sizeCm.width / 2;
  const at = (p: ModelPart) => p.at?.[2] ?? 0;
  const tall = (p: Turned) => Math.max(...p.profile.map(([, z]) => z)) - Math.min(...p.profile.map(([, z]) => z));
  const body = model.parts.filter((p): p is Turned => p.shape === "turned" && !p.on && !p.repeat && Math.hypot(p.at?.[0] ?? 0, p.at?.[1] ?? 0) < 1).sort((a, b) => tall(b) - tall(a))[0];
  if (!body || !(H > 0) || !(R > 0) || tall(body) < H * 0.3) return undefined;

  const base = Math.max(
    0.2,
    ...model.parts.flatMap((p) => {
      if (p.shape === "turned") return p.profile.filter(([, z]) => at(p) + z <= H * 0.06).map(([r]) => r / R);
      const b = modelBox([p]);
      return b.min[2] <= H * 0.06 ? [Math.max(-b.min[0], b.max[0]) / R] : [];
    }),
  );
  const g = modelGroups(model, row.category).find((x) => x.parts.includes(model.parts.indexOf(body)))!;
  const material = finishedPart(body, g, statedFinish(row.appearance, g.key, variantId)).material;
  const glass = !!material && (material.startsWith("glass") || material === "crystal" || material === "acrylic");

  // Bottom to top along the outside, and, where the line turns in over the lip, down the inside.
  const line = body.profile[0][1] <= body.profile[body.profile.length - 1][1] || body.profile[0][0] < 0.1 ? body.profile : [...body.profile].reverse();
  const zs = line.map(([, z]) => z);
  const [lo, hi] = [Math.min(...zs), Math.max(...zs)];
  const lip = zs.lastIndexOf(hi);
  const after = line.slice(lip);
  const inside = after.length > 1 && hi - Math.min(...after.map(([, z]) => z)) > (hi - lo) * 0.3 ? after : undefined;
  const top = (at(body) + hi) / H;
  const closed = !inside && line[line.length - 1][0] < line[zs.indexOf(hi)][0] * 0.5;
  if (closed || line[lip][0] < EDGE_MIN) return { rim: Math.min(1, top), base: Math.min(1, base), glass };
  const wall = inside ?? line.slice(0, lip + 1).filter(([r]) => r > 0.1).map(([r, z]): [number, number] => [r * 0.93, Math.max(z, lo + (hi - lo) * 0.03)]).reverse();
  return { rim: top - ((hi - lo) / H) * 0.1, inner: wall.map(([r, z]) => [r / R, (at(body) + z) / H]), base: Math.min(1, base), glass };
}
/** A mouth narrower than this, cm, takes no stem. */
const EDGE_MIN = 0.5;
