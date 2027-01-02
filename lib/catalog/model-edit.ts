// A PART OF AN AI'S DESIGN, SIZED, MOVED, ADDED AND TAKEN OFF BY HAND (item-model.ts `MapAppearance.model`,
// model-groups.ts). Until here one part's shape and size were the AI's alone to change: a designer who wanted
// the shade 10 cm wider went back to the chat.
//
// An edit is of a GROUP (what the tree lists: "רגליים"), all its solids and copies together, in the item's own
// centimetres. The rest of the design stays where it is, but for what is made to the measure of a wall: a
// shade made wider takes its lining, its hems and its wires with it. The item then measures what its parts
// do - its size moves by what the edit moved, as an item of Eve's own grows with its part (part-size-edit.ts).
//
// Pure. Run: npm run check:model-edit
import { cleanPart, modelBox, type ItemModel, type ModelPart, type P2, type P3 } from "./item-model";
import { modelGroups } from "./model-groups";
import { namedModel, withExtras, withinLimits } from "./model-extras";

export interface SizeCm {
  width: number;
  depth: number;
  height: number;
}
/** What the card shows of a part, cm. */
export interface PartMeasures extends SizeCm {
  /** From the item's bottom to the part's. */
  bottom: number;
  /** Its middle off the item's: to the right, and to the front. */
  x: number;
  y: number;
  /** Round on the plan: one ⌀ for the two. */
  round: boolean;
  /** Its width and its depth may be changed apart. */
  free: boolean;
  /** It has a height of its own to type (a ball and a ring have their ⌀). */
  tall: boolean;
  /** It may be moved on the plan: not what stands all round the middle. */
  movable: boolean;
  /** Rods alone: how thick. */
  thickness?: number;
}
export type PartPatch = Partial<Pick<PartMeasures, "width" | "depth" | "height" | "bottom" | "x" | "y" | "thickness">>;
export type Edited = { model: ItemModel } | { error: string };

export const PART_CM = { min: 0.2, max: 1000 };
export const HEAVY = "העיצוב כבר מלא בחלקים - אין מקום לעוד.";
const LOWEST = "זה החלק הנמוך ביותר בפריט - הגובה נמדד ממנו.";
const TOO_FAR = "המידה הזו לא מתאימה לחלק.";

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const around = (p: ModelPart): boolean => !!p.repeat?.some((r) => "around" in r);
const bare = (parts: readonly ModelPart[]): ModelPart[] => (parts.some((p) => !p.on) ? parts.filter((p) => !p.on) : [...parts]);
/** A part turned to stand square to the item still has a width and a depth of its own. */
const square = (p: ModelPart): boolean => Math.abs(((p.turn ?? 0) % 90) + 0) < 0.01;
const flatSided = (p: ModelPart): boolean => ["box", "plate", "cushion", "shell"].includes(p.shape) && square(p) && !around(p);

export function measuresOf(model: ItemModel, category: string, part: string): PartMeasures | null {
  const g = modelGroups(model, category).find((x) => x.label === part);
  const own = g?.parts.map((i) => model.parts[i]) ?? [];
  // What is sewn to a part is edited from it (model-extras.ts).
  if (!own.length || own.every((p) => p.on)) return null;
  const { min, max } = modelBox(own);
  const [width, depth] = [max[0] - min[0], max[1] - min[1]];
  const free = own.every(flatSided);
  return {
    width: r1(width),
    depth: r1(depth),
    height: r1(max[2] - min[2]),
    bottom: r1(min[2]),
    x: r1((min[0] + max[0]) / 2),
    y: r1((min[1] + max[1]) / 2),
    round: !free && Math.abs(width - depth) < 0.1,
    free,
    tall: !own.every((p) => p.shape === "ball" || p.shape === "ring"),
    movable: !own.some(around),
    ...(own.every((p) => p.shape === "rod") ? { thickness: r1(Math.max(...own.map((p) => (p.shape === "rod" ? p.thickness : 0)))) } : {}),
  };
}

interface Scale {
  x: number;
  y: number;
  z: number;
  /** What has no direction: a ball, a ring's section. */
  r: number;
  about: P3;
}
/** One solid scaled about a point, as solid as it was: round stays round, and a long rod keeps its thickness. */
function scaled(p: ModelPart, k: Scale): ModelPart {
  const [cx, cy, cz] = k.about;
  const at: P3 = [r3(cx + ((p.at?.[0] ?? 0) - cx) * k.x), r3(cy + ((p.at?.[1] ?? 0) - cy) * k.y), r3(cz + ((p.at?.[2] ?? 0) - cz) * k.z)];
  // Its own across and along, where it was turned.
  const crossed = Math.round(Math.abs(p.turn ?? 0) / 90) % 2 === 1;
  const [x, y] = crossed ? [k.y, k.x] : [k.x, k.y];
  const flat = ([a, b]: P2): P2 => [r3(a * x), r3(b * y)];
  const face = ([a, h]: P2): P2 => [r3(a * x), r3(h * k.z)];
  const base = {
    ...p,
    ...(p.at || at.some((v) => v !== 0) ? { at } : {}),
    ...(p.repeat ? { repeat: p.repeat.map((r) => ("around" in r ? r : { count: r.count, step: [r3(r.step[0] * k.x), r3(r.step[1] * k.y), r3(r.step[2] * k.z)] as P3 })) } : {}),
    ...(p.on ? { on: { ...p.on, size: r3(p.on.size * k.z) } } : {}),
  };
  switch (p.shape) {
    case "turned":
      return { ...base, shape: "turned", profile: p.profile.map(([r, z]): P2 => [r3(r * k.x), r3(z * k.z)]) } as ModelPart;
    case "box":
      return { ...base, shape: "box", size: [r3(p.size[0] * x), r3(p.size[1] * y), r3(p.size[2] * k.z)] } as ModelPart;
    case "ball":
      return { ...base, shape: "ball", radius: r3(p.radius * k.r) } as ModelPart;
    case "ring":
      return { ...base, shape: "ring", radius: r3(p.radius * k.x), thickness: r3(p.thickness * k.r) } as ModelPart;
    case "rod": {
      const spread = (i: number) => Math.max(...p.points.map((q) => q[i])) - Math.min(...p.points.map((q) => q[i]));
      // An upright rod's width IS its thickness.
      const t = Math.hypot(spread(0), spread(1)) < p.thickness * 3 && !p.repeat ? k.r : 1;
      return { ...base, shape: "rod", points: p.points.map(([a, b, h]): P3 => [r3(a * x), r3(b * y), r3(h * k.z)]), thickness: r3(p.thickness * t), ...(p.endThickness ? { endThickness: r3(p.endThickness * t) } : {}) } as ModelPart;
    }
    case "plate":
    case "cushion":
      return { ...base, shape: p.shape, outline: p.outline.map(p.upright ? face : flat), thickness: r3(p.thickness * (p.upright ? y : k.z)) } as ModelPart;
    case "shell":
      return { ...base, shape: "shell", rows: p.rows.map((row) => row.map(([a, b, h]): P3 => [r3(a * x), r3(b * y), r3(h * k.z)])) } as ModelPart;
    case "fringe":
      return { ...base, shape: "fringe", length: r3(p.length * k.z), ...(p.radius ? { radius: r3(p.radius * k.x) } : { outline: p.outline!.map(flat) }) } as ModelPart;
  }
}

/** The design at the size the item has now: a row resized since is edited in the centimetres it stands in. */
export function atSize(model: ItemModel, size: SizeCm): ItemModel {
  const k = Math.min(size.width / model.sizeCm.width, size.depth / model.sizeCm.depth);
  const z = size.height / model.sizeCm.height;
  if (!(k > 0) || !(z > 0) || (Math.abs(k - 1) < 1e-3 && Math.abs(z - 1) < 1e-3)) return model;
  return { ...model, sizeCm: { width: r1(model.sizeCm.width * k), depth: r1(model.sizeCm.depth * k), height: r1(size.height) }, parts: model.parts.map((p) => scaled(p, { x: k, y: k, z, r: Math.min(k, z), about: [0, 0, 0] })) };
}

/** A thin wall all round the middle, its radius and where it stands — a shade, its lining, a hem. */
function wallOf(p: ModelPart): { r: number; lo: number; hi: number } | null {
  if (p.shape !== "turned" || p.repeat || Math.hypot(p.at?.[0] ?? 0, p.at?.[1] ?? 0) > 0.5) return null;
  const rs = p.profile.map(([r]) => r);
  const zs = p.profile.map(([, z]) => z + (p.at?.[2] ?? 0));
  return Math.min(...rs) >= Math.max(...rs) * 0.5 ? { r: Math.max(...rs), lo: Math.min(...zs), hi: Math.max(...zs) } : null;
}
/** What is made to the measure of the walls among `mine`. */
function madeTo(mine: readonly ModelPart[]): (p: ModelPart) => boolean {
  const walls = mine.flatMap((p) => wallOf(p) ?? []);
  if (!walls.length || walls.length < mine.length) return () => false;
  const R = Math.max(...walls.map((w) => w.r));
  const [lo, hi] = [Math.min(...walls.map((w) => w.lo)) - 1, Math.max(...walls.map((w) => w.hi)) + 1];
  return (p) => {
    const b = modelBox([p]);
    if (b.min[2] < lo || b.max[2] > hi) return false;
    const w = wallOf(p);
    if (w) return w.r > R * 0.9 && w.r < R * 1.1;
    const reach = Math.max(b.max[0], b.max[1]);
    return p.shape === "rod" && reach > R * 0.8 && reach < R * 1.1;
  };
}

/** What is sewn to each part, sewn again to it as it is now. */
function resewn(model: ItemModel, category: string, hung: boolean): ItemModel | undefined {
  let out: ItemModel | undefined = model;
  for (const part of new Set(model.parts.flatMap((p) => p.on?.part ?? []))) out = out && withExtras(out, category, part, {}, hung);
  return out;
}

/** `next`, standing on its bottom about its middle, its size moved by what its parts moved since `was`.
 *  `round`: an item measured by its diameter keeps one measure across, its wider side or its arms' reach
 *  (item-model.ts modelFrom) — a vase with two handles is less deep than its diameter. */
function settled(was: ItemModel, next: ItemModel, round: boolean): ItemModel {
  const [a, b] = [modelBox(bare(was.parts)), modelBox(bare(next.parts))];
  // What is laid round the middle cannot be moved off it: the item is then as wide as it reaches, both ways.
  const held = next.parts.some(around);
  const reach = (m: typeof a, i: 0 | 1) => 2 * Math.max(Math.abs(m.min[i]), Math.abs(m.max[i]));
  const grew = (i: 0 | 1) => (held ? reach(b, i) - reach(a, i) : b.max[i] - b.min[i] - (a.max[i] - a.min[i]));
  const shift = (i: 0 | 1) => (held ? 0 : (b.min[i] + b.max[i] - a.min[i] - a.max[i]) / 2);
  const by: P3 = [-shift(0), -shift(1), a.min[2] - b.min[2]];
  const size = (v: number) => Math.max(0.1, r1(v));
  const wide = (m: typeof a) => Math.max(m.max[0] - m.min[0], m.max[1] - m.min[1]);
  const armed = held && was.sizeCm.width === was.sizeCm.depth && Math.abs(wide(a) - was.sizeCm.width) > Math.abs(2 * a.reach - was.sizeCm.width);
  const across = was.sizeCm.width + (armed ? 2 * (b.reach - a.reach) : wide(b) - wide(a));
  return {
    ...was,
    sizeCm: round || armed ? { width: size(across), depth: size(across), height: size(was.sizeCm.height + b.max[2] - b.min[2] - (a.max[2] - a.min[2])) } : { width: size(was.sizeCm.width + grew(0)), depth: size(was.sizeCm.depth + grew(1)), height: size(was.sizeCm.height + b.max[2] - b.min[2] - (a.max[2] - a.min[2])) },
    parts: by.every((v) => Math.abs(v) < 5e-3) ? next.parts : next.parts.map((p) => ({ ...p, at: [0, 1, 2].map((i) => r3((p.at?.[i] ?? 0) + by[i])) as P3 })),
  };
}

function finished(was: ItemModel, parts: ModelPart[], category: string, hung: boolean, round: boolean): Edited {
  const clean = parts.map(cleanPart);
  if (clean.some((p) => !p)) return { error: TOO_FAR };
  const next = resewn(settled(was, { ...was, parts: clean as ModelPart[] }, round), category, hung);
  return next && withinLimits(next.parts, category) ? { model: next } : { error: HEAVY };
}

/** Part `part` with what `patch` names changed. Made bigger or smaller about its own middle, from its bottom up. */
export function withPart(given: ItemModel, category: string, part: string, patch: PartPatch, hung: boolean, round = false): Edited {
  const model = namedModel(given, category);
  const now = measuresOf(model, category, part);
  if (!now) return { model: given };
  const mine = new Set(modelGroups(model, category).find((g) => g.label === part)!.parts.map((i) => model.parts[i]));
  const fits = madeTo([...mine]);
  const goes = model.parts.map((p) => mine.has(p) || (!p.on && fits(p)));
  let parts = [...model.parts];
  const own = () => parts.filter((_, i) => mine.has(model.parts[i]));
  const edit = (of: (p: ModelPart) => ModelPart) => (parts = parts.map((p, i) => (goes[i] ? of(p) : p)));

  if (patch.thickness !== undefined && now.thickness) {
    const k = patch.thickness / Math.max(...own().map((p) => (p.shape === "rod" ? p.thickness : 0)));
    parts = parts.map((p, i) => (mine.has(model.parts[i]) && p.shape === "rod" ? { ...p, thickness: r3(p.thickness * k), ...(p.endThickness ? { endThickness: r3(p.endThickness * k) } : {}) } : p));
  }
  for (const [axis, want] of [[0, patch.width], [1, patch.depth], [2, patch.height]] as const) {
    if (want === undefined) continue;
    // Rods and balls keep a measure of their own, so the scale that gives the size typed is closed in on.
    for (let i = 0; i < 8; i++) {
      const { min, max } = modelBox(own());
      const has = max[axis] - min[axis];
      const k = want / has;
      if (!(has > 0) || Math.abs(has - want) < 0.005) break;
      const about: P3 = now.movable ? [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]] : [0, 0, min[2]];
      const plan = axis !== 2;
      edit((p) => scaled(p, { x: plan && (axis === 0 || !now.free) ? k : 1, y: plan && (axis === 1 || !now.free) ? k : 1, z: plan ? 1 : k, r: plan && !now.free ? k : 1, about }));
    }
    const { min, max } = modelBox(own());
    if (Math.abs(max[axis] - min[axis] - want) > Math.max(0.2, want * 0.02)) return { error: TOO_FAR };
  }
  if (patch.bottom !== undefined || patch.x !== undefined || patch.y !== undefined) {
    const { min, max } = modelBox(own());
    const by: P3 = [
      patch.x === undefined || !now.movable ? 0 : patch.x - (min[0] + max[0]) / 2,
      patch.y === undefined || !now.movable ? 0 : patch.y - (min[1] + max[1]) / 2,
      patch.bottom === undefined ? 0 : patch.bottom - min[2],
    ];
    edit((p) => ({ ...p, at: [0, 1, 2].map((i) => r3((p.at?.[i] ?? 0) + by[i])) as P3 }));
    if (by[2] > 0 && modelBox(bare(parts)).min[2] > modelBox(bare(model.parts)).min[2] + 0.05) return { error: LOWEST };
  }
  return finished(model, parts, category, hung, round);
}

export const NEW_PARTS = ["cylinder", "rod", "box", "ball", "ring"] as const;
export type NewPart = (typeof NEW_PARTS)[number];
export const NEW_PART_LABEL: Record<NewPart, string> = { cylinder: "גליל", rod: "מוט", box: "קופסה", ball: "כדור", ring: "טבעת" };

/** A part added: in the middle, on top of an item that stands, under one that hangs. Its name is the tree's. */
export function withNewPart(given: ItemModel, category: string, kind: NewPart, hung: boolean, round = false): Edited & { part?: string } {
  const model = namedModel(given, category);
  const names = new Set(modelGroups(model, category).map((g) => g.label));
  let name = NEW_PART_LABEL[kind];
  for (let n = 2; names.has(name); n++) name = `${NEW_PART_LABEL[kind]} ${n}`;
  const { width, depth } = model.sizeCm;
  const r = Math.max(1, Math.min(25, r1(Math.min(width, depth) * 0.08)));
  const thick = Math.max(0.5, r1(r * 0.2));
  const made: { part: ModelPart; tall: number; up: number } = {
    cylinder: { part: { name, shape: "turned", profile: [[0, 0], [r, 0], [r, 2 * r], [0, 2 * r]] } as ModelPart, tall: 2 * r, up: 0 },
    rod: { part: { name, shape: "rod", points: [[0, 0, 0], [0, 0, 3 * r]], thickness: thick, straight: true } as ModelPart, tall: 3 * r, up: 0 },
    box: { part: { name, shape: "box", size: [2 * r, 2 * r, r] } as ModelPart, tall: r, up: 0 },
    ball: { part: { name, shape: "ball", radius: r } as ModelPart, tall: 2 * r, up: r },
    ring: { part: { name, shape: "ring", radius: r, thickness: thick } as ModelPart, tall: thick, up: thick / 2 },
  }[kind];
  const box = modelBox(bare(model.parts));
  const z = hung ? box.min[2] - made.tall : box.max[2];
  const out = finished(model, [...model.parts, { ...made.part, at: [0, 0, r3(z + made.up)] }], category, hung, round);
  return "error" in out ? out : { ...out, part: name };
}

/** A part taken off, with what is sewn to it — never the last one. */
export function withoutPart(given: ItemModel, category: string, part: string, hung: boolean, round = false): Edited {
  const model = namedModel(given, category);
  const g = modelGroups(model, category).find((x) => x.label === part);
  const gone = new Set(g?.parts);
  const parts = model.parts.filter((p, i) => !gone.has(i) && p.on?.part !== part);
  if (!g || !canRemovePart(model, category, part)) return { error: "זה החלק האחרון בעיצוב." };
  return finished(model, parts, category, hung, round);
}
export const canRemovePart = (model: ItemModel, category: string, part: string): boolean => modelGroups(model, category).some((g) => g.label !== part && !g.lead.on);
