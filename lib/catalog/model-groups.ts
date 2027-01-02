// THE PARTS OF AN AI'S DESIGN, AS THE DESIGNER READS THEM (item-model.ts `MapAppearance.model`): an AI
// draws a lamp of 34 solids, the item editor lists "בסיס · גוף · צוואר · מוט · אהיל · פס האהיל" — each a
// GROUP with a key of its own (`model:<its name>`), picked in the room and given a finish like any
// other part of Eve's: on the row (`finishes`) or per shade (`shadeFinishes`), OVER what the AI wrote,
// so taking the finish off brings its design back.
//
// A solid the AI named (`ModelPart.name`) belongs to the group of that name. The rest — every design
// made before parts had names — are grouped by what is seen: one surface (one colour and its own
// shading, one material) that touches; and named by where they stand.
//
// Pure. Run: npm run check:model-groups
import { workedIn, copyPlaces, modelBox, placed, storedModel, type ItemModel, type ModelPart } from "./item-model";
import { cleanFinish, statedFinish, type Finish } from "./finish";
import type { FinishField } from "./part-fields";
import type { MapAppearance, Product } from "./types";
import type { PartKey } from "./part-registry";

export interface ModelGroup {
  key: PartKey;
  /** The part it is sewn to (model-extras.ts), by its label: the tree lists it under that one. */
  sewnTo?: string;
  label: string;
  /** Its solids, as indices into `model.parts`. */
  parts: number[];
  /** The one its colour is read off: its lightest — the others are its shading (a groove, a recess). */
  lead: ModelPart;
}

const PREFIX = "model:";
export const isModelKey = (key: PartKey): boolean => key.startsWith(PREFIX);
const keyOf = (label: string): PartKey => PREFIX + label;

// ── one surface ──
const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (p: ModelPart): number => (p.colour ? Math.max(...rgb(p.colour)) : 255);
const hsv = (hex: string): { h: number; s: number; v: number } => {
  const [r, g, b] = rgb(hex);
  const v = Math.max(r, g, b);
  const c = v - Math.min(r, g, b);
  const h = !c ? 0 : v === r ? (((g - b) / c) * 60 + 360) % 360 : v === g ? 120 + ((b - r) / c) * 60 : 240 + ((r - g) / c) * 60;
  return { h, s: v ? c / v : 0, v };
};
/** Whether one colour is the other in shadow: the same hue, clearly darker, no paler. */
function shadeOf(a: string, b: string): boolean {
  const [hi, lo] = [hsv(a), hsv(b)].sort((x, y) => y.v - x.v);
  const turn = Math.abs(hi.h - lo.h);
  const hue = hi.s < 0.06 ? 0 : Math.min(turn, 360 - turn);
  // A white is its own surface, never the light side of a cream.
  if (hi.s < 0.06 && lo.s >= 0.1) return false;
  return hue <= 15 && lo.v / hi.v <= 0.95 && lo.v / hi.v >= 0.5 && lo.s >= hi.s - 0.03 && lo.s <= hi.s + 0.35;
}
const alike = (a: ModelPart, b: ModelPart): boolean => a.material === b.material && !!a.glows === !!b.glows && (a.colour === b.colour || (!!a.colour && !!b.colour && shadeOf(a.colour, b.colour)));

// ── where it stands ──
interface Span {
  z0: number;
  z1: number;
  /** How near the item's upright axis it comes, and how far. */
  r0: number;
  r1: number;
  /** A wall standing round the axis: a shade, a band. */
  shell: boolean;
}
function spanOf(p: ModelPart, itemR: number): Span {
  const { min, max } = modelBox([p]);
  const own = (() => {
    switch (p.shape) {
      case "turned":
        return p.profile.map(([r]) => r);
      case "ring":
        return [p.radius - p.thickness / 2, p.radius + p.thickness / 2];
      default:
        return null;
    }
  })();
  const base = { z0: min[2], z1: max[2] };
  const [x, y] = p.at ?? [0, 0];
  if (own && Math.hypot(x, y) < 0.01 && !p.repeat) {
    // A square foot reaches its corners.
    const [r0, r1] = [Math.min(...own), Math.max(...own) / (p.shape === "turned" && p.sides ? Math.cos(Math.PI / p.sides) : 1)];
    return { ...base, r0, r1, shell: r1 > itemR * 0.5 && r0 > r1 * 0.75 };
  }
  if (p.shape === "rod") {
    const rs = p.points.map((q) => Math.hypot(q[0] + x, q[1] + y));
    if (!p.repeat || p.repeat.every((r) => "around" in r && !r.about)) return { ...base, r0: Math.max(0, Math.min(...rs) - p.thickness / 2), r1: Math.max(...rs) + p.thickness / 2, shell: false };
  }
  const { min: a, max: b } = modelBox([{ ...p, at: undefined, repeat: undefined }]);
  const half = Math.min(b[0] - a[0], b[1] - a[1]) / 2;
  const far = Math.max(b[0] - a[0], b[1] - a[1]) / 2;
  const at = copyPlaces(p).map((c) => placed(p.at ?? [0, 0, 0], c)).map(([cx, cy]) => Math.hypot(cx, cy));
  return { ...base, r0: Math.max(0, Math.min(...at) - half), r1: Math.max(...at) + far, shell: false };
}
const TOUCH = 0.3;
const touches = (a: Span, b: Span): boolean => a.z0 <= b.z1 + TOUCH && b.z0 <= a.z1 + TOUCH && a.r0 <= b.r1 + TOUCH && b.r0 <= a.r1 + TOUCH;
/** A wall and what is inside it are two things, whatever their colours: a white shade, its white rod. */
const inside = (wall: Span, x: Span): boolean => wall.shell && x.r0 < wall.r0 * 0.9;
const joined = (a: Span, b: Span): boolean => (a.shell && b.shell && Math.abs(a.r1 - b.r1) < a.r1 * 0.05) || (touches(a, b) && !inside(a, b) && !inside(b, a));

/** `items` in clusters: whatever `same` links, straight or through others. */
function clusters(items: number[], same: (a: number, b: number) => boolean): number[][] {
  const left = new Set(items);
  const out: number[][] = [];
  for (const start of items) {
    if (!left.delete(start)) continue;
    const c = [start];
    for (let i = 0; i < c.length; i++) for (const j of [...left]) if (same(c[i], j) && left.delete(j)) c.push(j);
    out.push(c.sort((a, b) => a - b));
  }
  return out;
}

const around = (spans: Span[]): Span => ({ z0: Math.min(...spans.map((s) => s.z0)), z1: Math.max(...spans.map((s) => s.z1)), r0: Math.min(...spans.map((s) => s.r0)), r1: Math.max(...spans.map((s) => s.r1)), shell: spans.every((s) => s.shell) });
const tall = (s: Span): number => s.z1 - s.z0;

/** The unnamed solids, grouped and named. */
function derived(model: ItemModel, unnamed: number[], category: string): { label: string; parts: number[] }[] {
  const { parts, sizeCm } = model;
  const at = new Map(unnamed.map((i) => [i, spanOf(parts[i], Math.min(sizeCm.width, sizeCm.depth) / 2)]));
  const span = (list: number[]) => around(list.map((i) => at.get(i)!));
  const all = clusters(unnamed, (a, b) => alike(parts[a], parts[b]) && joined(at.get(a)!, at.get(b)!));
  const lamp = category === "lamps";
  const walls = lamp ? all.filter((c) => span(c).shell) : [];
  const tallest = Math.max(0, ...walls.map((c) => tall(span(c))));
  // The shade is the widest of the tall walls: a lining is as tall, inside it.
  const shade = walls.filter((c) => tall(span(c)) >= tallest * 0.4).sort((a, b) => span(b).r0 + span(b).r1 - span(a).r0 - span(a).r1)[0];
  const shadeAt = shade && span(shade);
  const out: { label: string; parts: number[] }[] = [];
  const rest: number[][] = [];
  for (const c of all) {
    const s = span(c);
    const first = parts[c[0]];
    if (c === shade) out.push({ label: "אהיל", parts: c });
    else if (shadeAt && s.shell && tall(s) >= tallest * 0.4) out.push({ label: "פנים האהיל", parts: c });
    else if (shadeAt && s.shell) out.push({ label: "פס האהיל", parts: c });
    else if (shadeAt && s.r0 >= shadeAt.r0 * 0.9) out.push({ label: "עיטור האהיל", parts: c });
    else if (first.glows || (lamp && first.material?.startsWith("glass") && s.z0 > sizeCm.height * 0.3)) out.push({ label: lamp || category === "chandeliers" ? "נורה" : "אור", parts: c });
    else rest.push(c);
  }
  const size = (c: number[]) => c.reduce((n, i) => n + tall(at.get(i)!) * at.get(i)!.r1, 0);
  const trunk = [...rest].sort((a, b) => size(b) - size(a))[0];
  for (const c of rest) {
    const s = span(c);
    if (c === trunk) {
      // One surface from the foot up: what stands under its tallest piece is its base, over it its neck.
      const main = at.get([...c].sort((a, b) => tall(at.get(b)!) - tall(at.get(a)!))[0])!;
      const mid = (i: number) => (at.get(i)!.z0 + at.get(i)!.z1) / 2;
      const [low, high] = [c.filter((i) => mid(i) < main.z0), c.filter((i) => mid(i) > main.z1)];
      if (low.length) out.push({ label: "בסיס", parts: low });
      out.push({ label: "גוף", parts: c.filter((i) => !low.includes(i) && !high.includes(i)) });
      if (high.length) out.push({ label: lamp || category === "vases" ? "צוואר" : "חלק עליון", parts: high });
    } else if (s.z0 <= sizeCm.height * 0.03 && s.z1 < sizeCm.height * 0.5) out.push({ label: "בסיס", parts: c });
    else if (s.r1 < 3 || tall(s) > 4 * s.r1 || (lamp && s.z1 > sizeCm.height * 0.5)) out.push({ label: "מוט", parts: c });
    else out.push({ label: "עיטור", parts: c });
  }
  return out;
}

const read = new WeakMap<ItemModel, Map<string, ModelGroup[]>>();
/** The design's groups, from the floor up. */
export function modelGroups(model: ItemModel, category: string): ModelGroup[] {
  const byCategory = read.get(model) ?? new Map<string, ModelGroup[]>();
  read.set(model, byCategory);
  const hit = byCategory.get(category);
  if (hit) return hit;
  const named = new Map<string, number[]>();
  const unnamed: number[] = [];
  model.parts.forEach((p, i) => (p.name ? named.set(p.name, [...(named.get(p.name) ?? []), i]) : unnamed.push(i)));
  const found = [
    // One name over two surfaces (a band and its print) is two groups: a colour is one surface's.
    ...[...named].flatMap(([label, list]) => clusters(list, (a, b) => alike(model.parts[a], model.parts[b])).map((parts) => ({ label, parts }))),
    ...(unnamed.length ? derived(model, unnamed, category) : []),
  ];
  const low = (g: { parts: number[] }) => modelBox(g.parts.map((i) => model.parts[i])).min[2];
  const used = new Set<string>();
  const groups = found
    .map((g) => ({ ...g, z: low(g) }))
    .sort((a, b) => a.z - b.z || a.parts[0] - b.parts[0])
    .map(({ label, parts }): ModelGroup => {
      let own = label;
      for (let n = 2; used.has(own); n++) own = `${label} ${n}`;
      used.add(own);
      const lead = parts.map((i) => model.parts[i]).reduce((a, b) => (light(b) > light(a) ? b : a));
      const on = lead.on?.part;
      return { key: keyOf(own), label: own, parts, lead, ...(on ? { sewnTo: on } : {}) };
    });
  // What is sewn to a part comes right after it.
  const labels = new Set(groups.map((g) => g.label));
  const ordered = groups.filter((g) => !g.sewnTo || !labels.has(g.sewnTo)).flatMap((g) => [g, ...groups.filter((x) => x.sewnTo === g.label && x !== g)]);
  byCategory.set(category, ordered);
  return ordered;
}

// ── its finish ──
/** What the AI's own design finishes the group in — what is left when nothing here says otherwise. */
export const designFinish = (g: ModelGroup): Finish => ({
  ...(g.lead.colour ? { colour: g.lead.colour } : {}),
  ...(g.lead.material ? { material: g.lead.material } : {}),
  ...(g.lead.shine ? { shine: g.lead.shine } : {}),
  ...(workedIn(g.lead) ? { pattern: workedIn(g.lead) } : {}),
});

/** What the card offers on the group, finished as `f`: only what its surface shows. */
export function modelFields(g: ModelGroup, f: Finish): FinishField[] {
  // Strands are strands, whatever they are of.
  if (g.lead.shape === "fringe") return ["colour"];
  if (g.lead.glows) return ["colour", "pattern"];
  const m = f.material;
  // Clear glass, crystal and a mirror keep their own look whatever the colour (materials.ts materialRefOf).
  if (m === "glass-clear" || m === "crystal") return ["colour", "material"];
  if (m === "mirror") return ["material", "shine"];
  if (m === "acrylic") return ["colour", "material"];
  return m?.startsWith("glass") ? ["colour", "material", "shine"] : ["colour", "material", "shine", "pattern"];
}

/** `own` as it stands beside `lead`, when `lead` becomes `to`: a groove stays the darker one. */
function shaded(own: string | undefined, lead: string | undefined, to: string): string {
  if (!own || !lead || own === lead) return to;
  const [o, l, t] = [own, lead, to].map(rgb);
  return `#${t.map((v, i) => Math.round(Math.min(255, v * Math.min(1, o[i] / Math.max(1, l[i])))).toString(16).padStart(2, "0")).join("")}`;
}

// ── the product's shades ──
/** How far a part's colour may be from the shade's and still be it: an AI reads the one off the photograph
 *  and the other off the catalog. */
const SHADE_NEAR = 20;
const HEX = /^#[0-9a-f]{6}$/i;
type Shaded = Pick<Product, "appearance" | "variants">;
/** Whether part `g` comes in the product's shades: the AI left it no colour, or gave it the first shade's.
 *  A bulb is a light, not a cloth; a contour has a colour of its own. */
export function takesShade(g: ModelGroup, first: string | undefined): boolean {
  if ((g.lead.glows && g.lead.shape === "ball") || (g.lead.on && g.lead.shape !== "fringe")) return false;
  if (!g.lead.colour) return true;
  if (!first || !HEX.test(first)) return false;
  const [a, b] = [g.lead.colour, first].map(rgb);
  return a.every((v, i) => Math.abs(v - b[i]) <= SHADE_NEAR);
}
/** The finish part `g` is shown in, in the shade `variantId` (absent = the first): what the designer said of
 *  it, else the shade's own colour where the part comes in the shades — an AI colours every part from the
 *  photograph, and a blue one of the same item must not stand there green. */
export function modelFinish(row: Shaded | undefined, model: ItemModel, g: ModelGroup, variantId?: string): Finish {
  const said = statedFinish(row?.appearance, g.key, variantId);
  if (said.colour || !g.lead.colour || !row) return said;
  const first = (row.variants.find((v) => !v.archived) ?? row.variants[0])?.swatch;
  const was = model.shade ?? first;
  const shown = (variantId ? row.variants.find((v) => v.id === variantId)?.swatch : undefined) ?? first;
  if (!was || !shown || !HEX.test(shown) || shown.toLowerCase() === was.toLowerCase() || !takesShade(g, was)) return said;
  return { ...said, colour: shown.toLowerCase() };
}

/** One solid of the group under finish `f`: the solid itself, recoloured and in its new material. */
export function finishedPart(p: ModelPart, g: ModelGroup, f: Finish): ModelPart {
  const next = { ...p };
  if (f.colour) next.colour = shaded(p.colour, g.lead.colour, f.colour);
  if (f.material && !p.glows) next.material = f.material;
  if (f.shine) next.shine = f.shine;
  // Another pattern takes the design's own stitching off; a stitching is written in its own words.
  if (f.pattern) {
    delete next.quilt;
    delete next.brushed;
    if (f.pattern.kind === "quilted") next.quilt = { size: f.pattern.sizeMm / 10, style: f.pattern.style, ...(p.quilt?.border ? { border: p.quilt.border } : {}) };
    if (f.pattern.kind === "brushed" || (f.pattern.kind === "quilted" && f.pattern.brushed)) next.brushed = true;
  }
  return next;
}

/** The design as the row shows it — its groups' own colours, materials and shines written into its
 *  solids, each named: what an AI app reads, so what the designer changed is not lost when it sends
 *  the design again (`carriedFinishes`). */
export function modelAsShown(appearance: MapAppearance | undefined, category: string, variants: Product["variants"] = []): ModelPart[] | undefined {
  const model = storedModel(appearance);
  if (!model) return undefined;
  const out: ModelPart[] = [...model.parts];
  for (const g of modelGroups(model, category)) {
    const f = modelFinish({ appearance, variants }, model, g);
    for (const i of g.parts) out[i] = { ...finishedPart(model.parts[i], g, f), name: g.label };
  }
  return out;
}

/** The row's finishes kept to the groups its design has (`keep` narrows one); Eve's own parts' stay. */
function withFinishesOf(appearance: MapAppearance, keep: (key: PartKey, f: Finish, shade: string | null) => Finish | undefined): MapAppearance {
  const sift = (map: Record<string, Record<string, unknown>> | undefined, shade: string | null) => {
    const out = Object.entries(map ?? {}).flatMap(([key, raw]) => {
      if (!isModelKey(key)) return [[key, raw] as const];
      const f = cleanFinish(raw);
      const kept = f && cleanFinish(keep(key, f, shade));
      return kept ? [[key, kept as Record<string, unknown>] as const] : [];
    });
    return out.length ? Object.fromEntries(out) : undefined;
  };
  const { finishes, shadeFinishes, ...rest } = appearance;
  const row = sift(finishes, null);
  const shades = Object.entries(shadeFinishes ?? {}).flatMap(([id, map]) => {
    const kept = sift(map, id);
    return kept ? [[id, kept] as const] : [];
  });
  return { ...rest, ...(row ? { finishes: row } : {}), ...(shades.length ? { shadeFinishes: Object.fromEntries(shades) } : {}) };
}

/** A finish on a part the design does not have is dropped — on every save, and with the design. */
export function cleanModelFinishes(appearance: MapAppearance, category: string): MapAppearance {
  const model = storedModel(appearance);
  const has = new Set(model ? modelGroups(model, category).map((g) => g.key) : []);
  return withFinishesOf(appearance, (key, f) => (has.has(key) ? f : undefined));
}

/** `after` — the row with the design an AI has just sent — keeping what a design cannot carry: a
 *  shade's own finishes, and a pattern on a part the AI left as it was. What the designer coloured is
 *  in the design already (`modelAsShown`); kept here as well, it would hide what the AI changed. */
export function carriedFinishes(before: MapAppearance | undefined, after: MapAppearance, category: string, variants: Product["variants"] = []): MapAppearance {
  const [was, now] = [storedModel(before), storedModel(after)];
  const surface = (f: Finish, lead: ModelPart) => `${f.colour}|${f.material}|${JSON.stringify(workedIn(lead))}`;
  const old = new Map(was ? modelGroups(was, category).map((g) => [g.key, surface({ ...designFinish(g), ...modelFinish({ appearance: before, variants }, was, g) }, finishedPart(g.lead, g, statedFinish(before, g.key)))]) : []);
  const next = new Map(now ? modelGroups(now, category).map((g) => [g.key, surface(designFinish(g), g.lead)]) : []);
  return withFinishesOf(after, (key, f, shade) => {
    if (!next.has(key)) return undefined;
    if (shade !== null) return f;
    return f.pattern && old.get(key) === next.get(key) ? { pattern: f.pattern } : undefined;
  });
}
