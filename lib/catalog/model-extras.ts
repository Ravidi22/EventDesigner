// WHAT THE ITEM EDITOR ADDS TO A PART OF AN AI'S DESIGN (model-groups.ts). Eve's own lamp takes a קנט, a
// fringe, pleats, a box or a hexagonal shade; a product Claude designed took a colour and a material and
// nothing else. Alik, 2027-01-02: "i cant add קונטור , פרנזים and all the others like i have in the regular".
//
// Each addition is written INTO the design, in the words the design is written in: a contour is a thin band
// of its own (or a cord), a fringe the `fringe` solid, pleats are a turned body's `flutes`, flat sides its
// `sides`. So it is listed, coloured, built, drawn and read back by an AI app as any part of the design is,
// with nothing of its own to keep in step. A band and a fringe are parts of their own, named after the part
// they are sewn to and marked with it (`ModelPart.on`), which is how the card finds them again.
//
// Pure. Run: npm run check:model-extras
import { MODEL_TRIANGLES_MAX, copyPlaces, modelBox, trianglesOf, MODEL_PARTS_MAX, MODEL_SOLIDS_MAX, copiesOf, modelTrianglesMax, type ItemModel, type ModelPart, type P2, type P3 } from "./item-model";
import { modelGroups, type ModelGroup } from "./model-groups";

export type Edge = "top" | "bottom";
export type Edges = Edge | "both";
type Turned = Extract<ModelPart, { shape: "turned" }>;
const isTurned = (p: ModelPart): p is Turned => p.shape === "turned";

/** What a part may be given, and what it has. Sizes in cm. */
export interface ModelExtras {
  /** The edges a contour may run along; empty = the part has none to sew to. */
  edges: Edge[];
  contour: { width: number; edges: Edges } | null;
  /** The longest fringe there is room for; 0 = none may hang here. */
  fringeMax: number;
  fringe: { length: number } | null;
  /** Null = not a part that takes them. */
  pleats: boolean | null;
  sides: number | null;
  /** The cord in a padded part's seam, its thickness; 0 = none, null = not a padded part. */
  piping: number | null;
}

export const CONTOUR_CM = { usual: 2, min: 0.3, max: 30 };
export const FRINGE_CM = { usual: 8, min: 1, max: 60 };
export const PIPING_CM = { usual: 0.8, min: 0.3, max: 3 };
/** Round, a box, a hexagon, an octagon — what Eve's own shade is offered (lamp.ts LAMP_SIDES). */
export const MODEL_SIDES = [0, 4, 6, 8] as const;
/** A gold cord's colour, as a new contour of Eve's own starts (border.ts newBorder). */
const CONTOUR_COLOUR = "#b08d57";
/** How far a band stands off the cloth it is sewn to. */
const OFF = 0.15;
/** Under this a part is a fitting, not a surface with an edge. */
const EDGE_MIN = 3;

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const contourName = (part: string) => `קונטור ${part}`.slice(0, 40).trim();
const fringeName = (part: string) => `פרנזים ${part}`.slice(0, 40).trim();

/** An edge of a part: the solid it is the edge of, and the line of it, at height `z` over the solid's own base. */
interface Seam {
  host: ModelPart;
  z: number;
  radius?: number;
  sides?: number;
  outline?: P2[];
}
const baseOf = (p: ModelPart): number => p.at?.[2] ?? 0;
const lowHigh = (p: ModelPart): [number, number] => {
  const b = modelBox([{ ...p, repeat: undefined }]);
  return [b.min[2], b.max[2]];
};

/** Whether solid `p` has an edge a band or a fringe can be sewn round. */
function edged(p: ModelPart): boolean {
  if (p.glows && p.shape === "ball") return false;
  switch (p.shape) {
    case "turned":
      return Math.max(...p.profile.map(([r]) => r)) >= EDGE_MIN;
    case "box":
      return Math.min(p.size[0], p.size[1]) >= 2 * EDGE_MIN;
    case "plate":
    case "cushion":
      return !p.upright && Math.min(...[0, 1].map((k) => Math.max(...p.outline.map((q) => q[k])) - Math.min(...p.outline.map((q) => q[k])))) >= 2 * EDGE_MIN;
    default:
      return false;
  }
}
function seamAt(p: ModelPart, edge: Edge): Seam | null {
  switch (p.shape) {
    case "turned": {
      const zs = p.profile.map(([, z]) => z);
      const [lo, hi] = [Math.min(...zs), Math.max(...zs)];
      const z = edge === "top" ? hi : lo;
      // The widest it is at its very edge: the cloth turned in over a wire is part of the edge.
      const near = p.profile.filter(([, h]) => Math.abs(h - z) <= (hi - lo) * 0.02);
      const radius = Math.max(...near.map(([r]) => r));
      return radius >= EDGE_MIN ? { host: p, z, radius, ...(p.sides ? { sides: p.sides } : {}) } : null;
    }
    case "box": {
      const [w, d] = [p.size[0] / 2, p.size[1] / 2];
      return { host: p, z: edge === "top" ? p.size[2] : 0, outline: [[-w, -d], [w, -d], [w, d], [-w, d]] };
    }
    case "plate":
      return { host: p, z: edge === "top" ? p.thickness : 0, outline: p.outline };
    case "cushion":
      return { host: p, z: edge === "top" ? p.thickness * 0.75 : p.thickness * 0.25, outline: p.outline };
    default:
      return null;
  }
}
/** The part's edge at its top or its bottom: that of its highest (lowest) solid with one — the widest of two as high. */
function seamOf(parts: readonly ModelPart[], edge: Edge): Seam | null {
  const at = parts.filter((p) => !p.on && edged(p)).flatMap((p) => {
    const s = seamAt(p, edge);
    return s ? [{ s, z: baseOf(p) + s.z, wide: s.radius ?? Math.max(...s.outline!.map(([x, y]) => Math.hypot(x, y))) }] : [];
  });
  return at.sort((a, b) => (edge === "top" ? b.z - a.z : a.z - b.z) || b.wide - a.wide)[0]?.s ?? null;
}

/** The same edge of every piece the part is made of: three glasses side by side under one name are three
 *  rims, where a body written as solids one on another is one. */
function seamsOf(parts: readonly ModelPart[], edge: Edge): Seam[] {
  const pieces: { box: { min: P3; max: P3 }; parts: ModelPart[] }[] = [];
  for (const p of parts.filter((x) => !x.on && edged(x))) {
    const { min, max } = modelBox([{ ...p, repeat: undefined }]);
    const over = pieces.filter(({ box }) => [0, 1].every((k) => min[k] < box.max[k] && max[k] > box.min[k]));
    const all = [{ box: { min, max }, parts: [p] }, ...over];
    const box = { min: [0, 1, 2].map((k) => Math.min(...all.map((x) => x.box.min[k]))) as P3, max: [0, 1, 2].map((k) => Math.max(...all.map((x) => x.box.max[k]))) as P3 };
    for (const x of over) pieces.splice(pieces.indexOf(x), 1);
    pieces.push({ box, parts: all.flatMap((x) => x.parts) });
  }
  return pieces.flatMap((x) => seamOf(x.parts, edge) ?? []);
}

/** What a sewn part takes from the solid it is sewn to: where it stands and its copies. */
const placeOf = (p: ModelPart, lift = 0): Pick<ModelPart, "at" | "turn" | "repeat"> => ({
  ...(p.at || lift ? { at: [p.at?.[0] ?? 0, p.at?.[1] ?? 0, r3((p.at?.[2] ?? 0) + lift)] as P3 } : {}),
  ...(p.turn ? { turn: p.turn } : {}),
  ...(p.repeat ? { repeat: p.repeat } : {}),
});

/** Where a turned body's outside lies at height `z`. */
function radiusAt(profile: readonly P2[], z: number): number {
  let r = 0;
  for (let i = 0; i + 1 < profile.length; i++) {
    const [[ra, za], [rb, zb]] = [profile[i], profile[i + 1]];
    if (z < Math.min(za, zb) - 1e-6 || z > Math.max(za, zb) + 1e-6) continue;
    r = Math.max(r, Math.abs(zb - za) < 1e-6 ? Math.max(ra, rb) : ra + ((rb - ra) * (z - za)) / (zb - za));
  }
  return r;
}

/** A band `width` high along a seam, lying on the surface: round a turned body it follows its outside. */
function contourOf(seam: Seam, edge: Edge, width: number, part: string, was: ModelPart | undefined): ModelPart[] {
  const look = { name: contourName(part), colour: was?.colour ?? CONTOUR_COLOUR, ...(was ? { ...(was.material ? { material: was.material } : {}), ...(was.shine ? { shine: was.shine } : {}) } : { material: "linen" as const }), on: { part, edge, size: width } };
  const p = seam.host;
  const way = edge === "top" ? -1 : 1;
  if (isTurned(p)) {
    const zs = p.profile.map(([, z]) => z);
    const tall = Math.min(width, Math.max(...zs) - Math.min(...zs));
    const [lo, hi] = [Math.min(seam.z, seam.z + way * tall), Math.max(seam.z, seam.z + way * tall)];
    // The outside's own points between the band's two edges, so it bends where the cloth does.
    const levels = [lo, ...p.profile.map(([, z]) => z).filter((z) => z > lo + 0.05 && z < hi - 0.05), hi].filter((z, i, all) => all.indexOf(z) === i).sort((a, b) => a - b).slice(0, 28);
    const out = levels.map((z): P2 => [r3(radiusAt(p.profile, z) + OFF), r3(z)]);
    const inner = (q: P2): P2 => [r3(Math.max(0.01, q[0] - OFF * 1.5)), q[1]];
    return [{ ...look, ...placeOf(p), shape: "turned", profile: [inner(out[0]), ...out, inner(out[out.length - 1])], ...(p.sides ? { sides: p.sides } : {}) }];
  }
  if (p.shape === "box") {
    // Four strips round it: a solid band would cover the top it runs along.
    const [w, d, h] = p.size;
    const tall = Math.min(width, h);
    const z = edge === "top" ? h - tall : 0;
    const turn = ((p.turn ?? 0) * Math.PI) / 180;
    const strip = (x: number, y: number, size: P3): ModelPart => ({
      ...look,
      shape: "box",
      size: size.map(r3) as P3,
      at: [r3((p.at?.[0] ?? 0) + x * Math.cos(turn) - y * Math.sin(turn)), r3((p.at?.[1] ?? 0) + x * Math.sin(turn) + y * Math.cos(turn)), r3(baseOf(p) + z)],
      ...(p.turn ? { turn: p.turn } : {}),
      ...(p.repeat ? { repeat: p.repeat } : {}),
    });
    const t = OFF * 2;
    return [strip(0, -d / 2, [w + t, t, tall]), strip(0, d / 2, [w + t, t, tall]), strip(-w / 2, 0, [t, d + t, tall]), strip(w / 2, 0, [t, d + t, tall])];
  }
  // A flat plate, a cushion: a cord sewn along its outline.
  const round = p.shape === "cushion";
  return [{ ...look, ...placeOf(p, seam.z), shape: "rod", points: seam.outline!.map(([x, y]): P3 => [x, y, 0]), thickness: Math.max(0.3, Math.min(width, p.shape === "plate" ? Math.max(1, p.thickness * 1.2) : width)), closed: true, ...(round ? {} : { straight: true as const }) }];
}

const groupOf = (model: ItemModel, category: string, part: string): ModelGroup | undefined => modelGroups(model, category).find((g) => g.label === part);
const sewnTo = (model: ItemModel, part: string): ModelPart[] => model.parts.filter((p) => p.on?.part === part);

/** How low the part's fringe may hang: to the floor, or as long as one is made where the item hangs. */
function fringeRoom(seam: Seam | null, hung: boolean): number {
  if (!seam) return 0;
  const room = hung ? FRINGE_CM.max : Math.min(FRINGE_CM.max, Math.floor(baseOf(seam.host) + seam.z));
  return room >= 3 ? room : 0;
}

/** What part `part` of the design may be given in the editor, and what it was given — null for a part with
 *  nothing to offer, and for a sewn part itself: it is edited from the part it is sewn to. */
export function modelExtras(model: ItemModel, category: string, part: string, hung: boolean): ModelExtras | null {
  const g = groupOf(model, category, part);
  if (!g) return null;
  const own = g.parts.map((i) => model.parts[i]);
  if (own.every((p) => p.on)) return null;
  const sewn = sewnTo(model, part);
  const bands = sewn.filter((p) => p.shape !== "fringe");
  const fringe = sewn.find((p) => p.shape === "fringe");
  const at = (["bottom", "top"] as const).filter((e) => seamOf(own, e));
  const turned = own.filter((p): p is Turned => isTurned(p) && edged(p));
  const tall = turned.length ? Math.max(...turned.map((p) => lowHigh(p)[1] - lowHigh(p)[0])) : 0;
  const soft = own.filter((p) => p.shape === "cushion" || p.shape === "shell");
  const has = new Set(bands.map((p) => p.on!.edge));
  const out: ModelExtras = {
    edges: at,
    contour: bands.length ? { width: bands[0].on!.size, edges: has.size > 1 ? "both" : [...has][0] } : null,
    fringeMax: fringeRoom(seamOf(own, "bottom"), hung),
    fringe: fringe ? { length: fringe.on!.size } : null,
    pleats: tall >= EDGE_MIN && !turned.some((p) => p.sides) ? turned.some((p) => !!p.flutes) : tall >= EDGE_MIN ? false : null,
    sides: tall >= EDGE_MIN ? (turned.find((p) => p.sides)?.sides ?? 0) : null,
    piping: soft.length ? Math.max(0, ...soft.map((p) => p.piping ?? 0)) : null,
  };
  return out.edges.length || out.fringeMax || out.pleats !== null || out.piping !== null ? out : null;
}

/** The part the editor opens the additions of when the item itself is picked: its largest with any. */
export function mainPart(model: ItemModel, category: string, hung: boolean): ModelGroup | undefined {
  // By its largest single solid: a shade's two hems reach as far up and across as the shade does, and so,
  // nearly, does a lining, which is what is lit when the cloth over it is not.
  const size = (g: ModelGroup) => (g.lead.glows ? 0.9 : 1) * Math.max(...g.parts.map((i) => modelBox([model.parts[i]])).map(({ min, max }) => (max[0] - min[0] + max[1] - min[1]) * (max[2] - min[2])));
  return modelGroups(model, category).filter((g) => modelExtras(model, category, g.label, hung)).sort((a, b) => size(b) - size(a))[0];
}

/** The design with what part `part` is given changed — undefined when a room could not carry it
 *  (item-model.ts). What is absent from `patch` stays. */
export function withExtras(given: ItemModel, category: string, part: string, patch: { contour?: ModelExtras["contour"]; fringe?: ModelExtras["fringe"]; pleats?: boolean; sides?: number; piping?: number }, hung: boolean): ItemModel | undefined {
  const model = namedModel(given, category);
  const g = groupOf(model, category, part);
  const now = modelExtras(model, category, part, hung);
  if (!g || !now) return given;
  const mine = new Set(g.parts.map((i) => model.parts[i]));
  const sewn = sewnTo(model, part);
  let parts = model.parts.filter((p) => p.on?.part !== part).map((p) => (mine.has(p) ? { p, own: true } : { p, own: false }));
  const edit = (of: (p: ModelPart, own: boolean) => ModelPart) => (parts = parts.map(({ p, own }) => ({ p: of(p, own), own })));

  if (patch.sides !== undefined && now.sides !== null && patch.sides !== now.sides) edit(sided([...mine], now.sides, patch.sides));
  if (patch.pleats !== undefined && now.pleats !== null) {
    const others = parts.filter((x) => !x.own).map((x) => x.p);
    if (patch.pleats) edit(sided([...mine], now.sides ?? 0, 0));
    edit((p, own) => {
      if (!own || !isTurned(p) || !edged(p)) return p;
      const { flutes: had, ...flat } = p;
      return patch.pleats ? { ...flat, flutes: had ?? pleatsFor(p, others) } : flat;
    });
  }
  if (patch.piping !== undefined && now.piping !== null)
    edit((p, own) => {
      if (!own || (p.shape !== "cushion" && p.shape !== "shell")) return p;
      const { piping: _had, ...bare } = p;
      return patch.piping ? { ...bare, piping: patch.piping } : bare;
    });

  const own = parts.filter((x) => x.own).map((x) => x.p);
  const contour = patch.contour === undefined ? now.contour : patch.contour;
  const fringe = patch.fringe === undefined ? now.fringe : patch.fringe;
  const added: ModelPart[] = [];
  if (contour)
    for (const edge of contour.edges === "both" ? (["bottom", "top"] as const) : [contour.edges]) {
      for (const seam of seamsOf(own, edge)) added.push(...contourOf(seam, edge, contour.width, part, sewn.find((p) => p.shape !== "fringe")));
    }
  if (fringe) {
    const was = sewn.find((p) => p.shape === "fringe");
    const colour = was ? was.colour : g.lead.colour;
    for (const seam of seamsOf(own, "bottom")) {
      const length = Math.min(fringe.length, fringeRoom(seam, hung));
      if (length <= 0) continue;
      added.push({
        name: fringeName(part),
        ...(colour ? { colour } : {}),
        ...placeOf(seam.host, seam.z),
        on: { part, edge: "bottom", size: length },
        shape: "fringe",
        length,
        // Off the cloth by the depth of its folds (lib/scene/model-body.ts), or its hem shows between them.
        ...(seam.radius ? { radius: r3(seam.radius + 0.5), ...(seam.sides ? { sides: seam.sides } : {}) } : { outline: seam.outline! }),
      });
    }
  }
  // Right after the part itself, where a person reading the design looks for it.
  const last = parts.reduce((k, x, i) => (x.own ? i : k), -1);
  const next = [...parts.slice(0, last + 1).map((x) => x.p), ...added, ...parts.slice(last + 1).map((x) => x.p)];
  return withinLimits(next, category) ? { ...model, parts: next } : undefined;
}

/** Every part's name written: a design with none is named by what is seen (model-groups.ts derived), and an
 *  edit that moves or adds something would else rename it. */
export function namedModel(model: ItemModel, category: string): ItemModel {
  const named = new Map(modelGroups(model, category).flatMap((x) => x.parts.map((i) => [i, x.label] as const)));
  return { ...model, parts: model.parts.map((p, i) => (p.name === named.get(i) ? p : { ...p, name: named.get(i) })) };
}
/** Whether a room can carry a design of these parts (item-model.ts). */
export function withinLimits(parts: readonly ModelPart[], category: string): boolean {
  const sum = (of: (p: ModelPart) => number) => parts.reduce((n, p) => n + of(p), 0);
  return parts.length <= MODEL_PARTS_MAX && sum(copiesOf) <= MODEL_SOLIDS_MAX && sum(trianglesOf) <= Math.min(MODEL_TRIANGLES_MAX, modelTrianglesMax(category));
}

/** Pleats as Eve's own shade has them (lib/scene/shell-wall.ts "fine"), no deeper than what stands inside allows. */
function pleatsFor(p: Turned, others: readonly ModelPart[]): { count: number; depth: number } {
  const r = Math.max(...p.profile.map(([x]) => x));
  const [lo, hi] = lowHigh(p);
  const inside = others.filter((o): o is Turned => isTurned(o) && !o.on).filter((o) => lowHigh(o)[0] < hi - 1 && lowHigh(o)[1] > lo + 1 && lowHigh(o)[1] - lowHigh(o)[0] > (hi - lo) * 0.3).map((o) => Math.max(...o.profile.map(([x]) => x))).filter((x) => x < r);
  const gap = inside.length ? r - Math.max(...inside) : Infinity;
  return { count: Math.min(80, Math.max(28, Math.round((2 * Math.PI * r) / 2.2))), depth: r3(Math.max(0.05, Math.min(0.9, Math.max(0.35, r * 0.032), gap * 0.5))) };
}

/** How wide a body of `sides` is drawn to the middle of a side, for the width across it to stay the item's:
 *  a hexagon's corners reach past its sides where a box's and an octagon's sides are the width itself. */
const hold = (sides: number): number => (sides === 6 ? Math.cos(Math.PI / 6) : 1);
/** A wall made flat-sided (0 = round again) with what is made to its measure: its lining, its hems, the
 *  wires of its frame, which would else stand out through it. */
function sided(mine: readonly ModelPart[], from: number, to: number): (p: ModelPart, own: boolean) => ModelPart {
  const walls = mine.filter((p): p is Turned => isTurned(p) && edged(p));
  const R = Math.max(...walls.map((p) => Math.max(...p.profile.map(([r]) => r))));
  const [lo, hi] = [Math.min(...walls.map((p) => lowHigh(p)[0])), Math.max(...walls.map((p) => lowHigh(p)[1]))];
  const k = hold(to) / hold(from);
  const xy = ([x, y, z]: P3): P3 => [r3(x * k), r3(y * k), z];
  return (p, own) => {
    const [a, b] = lowHigh(p);
    if (!own && (a > hi + 1 || b < lo - 1)) return p;
    if (isTurned(p)) {
      const r = Math.max(...p.profile.map(([q]) => q));
      const centred = Math.hypot(p.at?.[0] ?? 0, p.at?.[1] ?? 0) < 0.5;
      if (!centred || (!(own && edged(p)) && (r < R * 0.9 || r > R * 1.1))) return p;
      const { sides: _was, flutes, ...bare } = p;
      return { ...bare, profile: p.profile.map(([q, z]): P2 => [r3(q * k), z]), ...(to ? { sides: to } : flutes ? { flutes } : {}) };
    }
    if (k === 1 || p.shape !== "rod") return p;
    const reach = Math.max(...copyPlaces({ ...p, repeat: undefined }).flatMap(() => p.points.map(([x, y]) => Math.hypot(x + (p.at?.[0] ?? 0), y + (p.at?.[1] ?? 0)))));
    return reach < R * 0.8 || reach > R * 1.1 ? p : { ...p, points: p.points.map(xy), ...(p.at ? { at: xy(p.at) } : {}) };
  };
}
