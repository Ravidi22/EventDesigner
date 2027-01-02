// THE BODY OF A DESIGN MADE OF PARTS (lib/catalog/item-model.ts `MapAppearance.model`): each of its
// solids as one of the room's own primitives, its copies laid out, at the item's size. It stands in
// place of the category's picture; the plan draws it from above (lib/catalog/model-plan.ts). A hung item keeps its chain. Each solid
// wears its group's finish (lib/catalog/model-groups.ts) and names the group, so a click picks it.
//
// Pure. Run: npm run check:item-model
import { workedIn, copyPlaces, FRINGE_FOLD, fringeLine, modelBox, placed, ringSteps, rodSteps, roundSteps, stoneOf, type ItemModel, type ModelPart, type P3, CURTAIN_FOLD, curtainLevels } from "@/lib/catalog/item-model";
import { foldedCloth, GATHERS } from "./hanging";
import { drawnPattern, type Pattern } from "@/lib/catalog/finish";
import { finishedPart, modelFinish, modelGroups } from "@/lib/catalog/model-groups";
import { PIPING_SECTION, pipingOf, softGrid } from "@/lib/catalog/soft-shapes";
import { frontFace } from "@/lib/studio/footprint";
import type { ItemBuild } from "./collect";
import { make } from "./item-primitives";
import type { ItemContext } from "./item-context";
import { barDrop, octagonBead, pearDrop } from "./gems";
import { dressedIn, ENVELOPE, materialRefOf, metalMaterial } from "./materials";
import { type MaterialRef, type Part, type Vec3, vec3 } from "./types";

/** Clear glass and crystal, as the room's own are drawn (components/scene/cut-crystal.ts). */
const isGlass = (p: ModelPart): boolean => p.material === "crystal" || p.material === "glass-clear";
/** A small cut stone - a hanging prism, a bead - sparkles by itself; a crystal arm, foot or vase is seen through, its
 *  light down its edges; plain glass is blown thin, and read by its outline. As one even sheet all three were milk. */
function glassOf(p: ModelPart): MaterialRef {
  const colour = p.colour ?? "#f4f8fc";
  if (stoneOf(p)) return { colour, kind: "crystal", opacity: 1, cut: true };
  const solid = p.material === "crystal";
  return { colour, kind: solid ? "crystal" : "glass", opacity: 0.28, glass: solid ? "clear-solid" : "clear-wall", ...(solid ? {} : { thin: true as const }) };
}
/** A relief runs a whole number of times round a turned body: a leaf never meets itself cut in two. */
function fittedRound(p: ModelPart, pattern: Pattern | undefined): Pattern | undefined {
  if (p.shape !== "turned" || pattern?.kind !== "chased") return pattern;
  const round = 2 * Math.PI * Math.max(...p.profile.map(([r]) => r)) * 10;
  return { ...pattern, sizeMm: round / Math.max(1, Math.round(round / pattern.sizeMm)) };
}

/** Narrower than this, cm, a wooden part is cut from one piece; wider, it is laid of boards. */
const ONE_PIECE_CM = 60;
/** A seat, a leg or a rail is solid timber, its grain along it: boards belong to a wide top or a deck. */
function timbered(p: ModelPart, ref: MaterialRef): MaterialRef {
  if (ref.texture !== "wood") return ref;
  const { min, max } = modelBox([{ ...p, repeat: undefined }]);
  const sides = [0, 1, 2].map((i) => max[i] - min[i]).sort((a, b) => b - a);
  return sides[1] < ONE_PIECE_CM ? { ...ref, texture: "timber" } : ref;
}

/** What a part is made of: its material in its colour, else a plain matt surface; the item's shade
 *  where it names no colour. A turned body or a plate is seen from both faces (a shade is open). */
function surfaceOf(p: ModelPart, tone: string, pattern: Pattern | undefined, kz: number): MaterialRef {
  const colour = p.colour ?? tone;
  const ref: MaterialRef = p.glows ? { colour, kind: "lit", ...(p.flame ? { hot: { colour: p.flame.colour ?? "#ffc878", zMm: Math.round(p.flame.z * kz), mm: Math.round(p.flame.reach * kz) } } : {}) } : isGlass(p) ? glassOf(p) : p.material ? timbered(p, materialRefOf(p.material, colour)) : { colour, kind: "matte" };
  // Strands, each ending at its own length — the room's own fringe, whatever its cloth.
  if (p.shape === "fringe") return { colour, kind: p.glows ? "lit" : "fabric", twoSided: true, pattern: { kind: "fringe", lengthMm: Math.round(p.length * 10) } };
  // The designer's pattern, else the design's own stitching; "plain" takes that off too.
  const worn = fittedRound(p, pattern ? drawnPattern(pattern) : workedIn(p));
  const dressed = dressedIn(ref, { ...(worn ? { pattern: worn } : {}), ...(p.shine && !p.glows ? { shine: p.shine } : {}) });
  if (p.shape === "curtain") return { ...dressed, kind: "fabric", shaded: true, twoSided: true, ...(p.sheer ? { opacity: VOILE } : {}) };
  return p.shape === "turned" ? { ...dressed, twoSided: true } : dressed;
}

/** What a design is stood up from: the item's size and tone now, its row and the shade shown. */
export type ModelStand = Pick<ItemContext, "tone" | "widthMm" | "depthMm" | "heightMm" | "product" | "chainMm"> & { resolved?: { variant?: { id: string } } };

export function modelBody(ctx: ModelStand, model: ItemModel): ItemBuild {
  const b = make({ colour: ctx.tone, kind: "matte" });
  const { sizeCm } = model;
  // The item as it stands now over the item it was designed as: one scale on the plan (a round body
  // stays round), its own up. ×10 is cm → mm.
  const k = 10 * Math.min(ctx.widthMm / (sizeCm.width * 10), ctx.depthMm / (sizeCm.depth * 10));
  const kz = 10 * (ctx.heightMm > 0 ? ctx.heightMm / (sizeCm.height * 10) : 1);
  const kr = Math.min(k, kz);
  const mm = ([x, y, z]: P3): Vec3 => vec3(x * k, y * k, z * kz);
  const groups = modelGroups(model, ctx.product?.category ?? "");
  const worn = groups.map((g) => modelFinish(ctx.product, model, g, ctx.resolved?.variant?.id));
  for (const [i, own] of model.parts.entries()) {
    const at = groups.findIndex((g) => g.parts.includes(i));
    const p = finishedPart(own, groups[at], worn[at]);
    const material = surfaceOf(p, ctx.tone, worn[at].pattern, kz);
    const piece = groups[at].key;
    for (const c of copyPlaces(p)) {
      const place = mm(placed(p.at ?? [0, 0, 0], c));
      const turn = (p.turn ?? 0) + c.turn;
      if (material.cut && p.shape === "box") {
        b.instanced.push(barDrop(Math.max(p.size[0], p.size[1]) * k, p.size[2] * kz, { at: { ...place, z: place.z + p.size[2] * kz }, material, piece }));
        continue;
      }
      if (material.cut && p.shape === "ball") {
        b.instanced.push(octagonBead(p.radius * kr, { at: place, material, piece }));
        continue;
      }
      if (material.cut && p.shape === "turned") {
        const zs = p.profile.map(([, z]) => z), top = Math.max(...zs);
        b.instanced.push(pearDrop(2 * Math.max(...p.profile.map(([r]) => r)) * k, (top - Math.min(...zs)) * kz, { at: { ...place, z: place.z + top * kz }, material, piece }));
        continue;
      }
      const body = solid(p, place, turn, material, { k, kz, kr });
      const border = (p.shape === "cushion" || p.shape === "shell") && material.pattern?.kind === "quilted" ? p.quilt?.border : undefined;
      if (border && body.shape === "sheet" && (p.shape === "cushion" || p.shape === "shell")) {
        // Stitched within its border, the same cloth plain over its edge.
        const stitched = softGrid(p).inside.map((row) => row.map((d) => d >= border));
        const { pattern: _quilt, ...bare } = material;
        b.parts.push({ ...body, only: stitched, piece }, { ...body, only: stitched.map((row) => row.map((on) => !on)), material: p.brushed ? { ...bare, pattern: workedIn({ ...p, quilt: undefined })! } : bare, piece });
      } else b.parts.push({ ...body, piece });
      if ((p.shape === "cushion" || p.shape === "shell") && p.piping) b.parts.push({ ...piped(p, p.piping, place, turn, material, { k, kz, kr }), piece });
    }
    if (p.glows) {
      // One light a glowing part, however many copies: a room has few real lights to give.
      const box = modelBox([p]);
      b.emitters.push({
        at: mm([(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, box.min[2] + (box.max[2] - box.min[2]) * 0.4]),
        radiusMm: Math.max(10, ((box.max[0] - box.min[0]) / 2) * k * 0.3),
        colour: ENVELOPE.bulb,
        strength: 1,
      });
    }
  }
  if (ctx.chainMm && ctx.chainMm > 0) b.parts.push({ shape: "cylinder", rTop: 4, rBottom: 4, h: ctx.chainMm, at: vec3(0, 0, ctx.heightMm), segments: 8, material: metalMaterial("#8a8a8a") });
  return b;
}

type Scale = { k: number; kz: number; kr: number };
/** A padded part's point in the item's frame, turned as the part is. */
const softPoint = (turn: number, { k, kz }: Scale) => {
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  return ([x, y, z]: P3): Vec3 => vec3((x * c - y * s) * k, (x * s + y * c) * k, z * kz);
};
/** The cord sewn into a padded part's seam: its cloth, too thin to show any stitching. */
function piped(p: Extract<ModelPart, { shape: "cushion" | "shell" }>, thick: number, at: Vec3, turn: number, { pattern: _pattern, ...material }: MaterialRef, scale: Scale): Part {
  const points = pipingOf(p).map(softPoint(turn, scale));
  return { shape: "tube", points, r: (thick / 2) * scale.kr, radialSegments: PIPING_SECTION, tubularSegments: points.length * 2, closed: true, at, material };
}

/** A voile hung in full folds: seen through, though more than half of it is cloth. */
const VOILE = 0.8;
/** How far a carved head stands off a body, of the body's radius. */
const MASK_DEPTH = 8.4 / 26;
function solid(p: ModelPart, at: Vec3, turn: number, material: MaterialRef, scale: Scale): Part {
  const { k, kz, kr } = scale;
  const rot = turn ? { rotDeg: turn } : {};
  switch (p.shape) {
    case "turned": {
      // Bottom to top, whichever way it was written: the outside is then the outside.
      const up = p.profile[0][1] <= p.profile[p.profile.length - 1][1] ? p.profile : [...p.profile].reverse();
      // `r` of a sided body is to the middle of a side; the lathe's is to its corner.
      const corner = p.sides ? 1 / Math.cos(Math.PI / p.sides) : 1;
      const profile = up.map(([r, z]) => ({ r: r * k * corner, z: z * kz }));
      if (p.sides) return { shape: "lathe", profile, at, segments: p.sides, phiStartDeg: 180 / p.sides - turn, faceted: true, material };
      if (p.relief?.style === "masks" && material.pattern?.kind === "chased") {
        const r = Math.max(...profile.map((q) => q.r));
        return { shape: "lathe", profile, at, phiStartDeg: -turn, relief: { kind: "carved", count: Math.round((2 * Math.PI * r) / ((material.pattern.sizeMm * k) / 10)) || 1, depthMm: r * MASK_DEPTH }, material };
      }
      if (p.flutes) return { shape: "lathe", profile, at, relief: { kind: "fluted", count: p.flutes.count, depthMm: p.flutes.depth * k }, material };
      return { shape: "lathe", profile, at, segments: roundSteps(Math.max(...up.map(([r]) => r))), material };
    }
    case "box":
      return { shape: "box", w: p.size[0] * k, d: p.size[1] * k, h: p.size[2] * kz, at, ...rot, ...(p.rounded ? { bevelMm: p.rounded * kr } : {}), material };
    case "ball":
      return { shape: "sphere", r: p.radius * kr, at, segments: roundSteps(p.radius), material };
    case "ring":
      // The room's torus is placed by its underside; a design's ring by its middle, as a ball is.
      return { shape: "torus", r: p.radius * k, tube: (p.thickness / 2) * kr, at: vec3(at.x, at.y, at.z - (p.thickness / 2) * kr), segments: ringSteps(p.radius), material };
    case "rod": {
      const r = (p.thickness / 2) * kr;
      const end = ((p.endThickness ?? p.thickness) / 2) * kr;
      const last = p.points.length - 1;
      return {
        shape: "tube",
        points: p.points.map(([x, y, z]) => vec3(x * k, y * k, z * kz)),
        r,
        ...(end !== r ? { radii: p.points.map((_, i) => r + ((end - r) * i) / last) } : {}),
        radialSegments: rodSteps(Math.max(p.thickness, p.endThickness ?? 0)),
        tubularSegments: p.points.length * 3,
        ...(p.closed ? { closed: true } : {}),
        ...(p.straight ? { smooth: false } : {}),
        at,
        ...rot,
        material,
      };
    }
    case "cushion":
    case "shell": {
      const { rows, laid } = softGrid(p);
      const to = softPoint(turn, scale);
      return { shape: "sheet", closed: true, rows: rows.map((r) => r.map(to)), laid: laid.map((r) => r.map(([x, y]) => ({ x: x * k, y: y * k }))), at, material };
    }
    case "curtain": {
      const [c, s] = [Math.cos((turn * Math.PI) / 180) * k, Math.sin((turn * Math.PI) / 180) * k];
      const path = [p.from, p.to].map(([x, y]) => ({ x: x * c - y * s, y: x * s + y * c }));
      const cuts = curtainLevels(p);
      const grid = foldedCloth({
        path,
        levels: cuts.map((l) => ({ t: 1 - l.z / p.height, z: l.z * kz, from: l.from * k, to: l.to * k })),
        gather: { ...GATHERS.sheer, pitchMm: CURTAIN_FOLD * 10, deepMm: 34, hollow: 0.42 },
        mostMm: 46,
        round: 10,
      });
      return { shape: "sheet", rows: grid.rows, shade: { left: grid.left, right: grid.right }, at, material };
    }
    case "fringe": {
      const [c, s] = [Math.cos((turn * Math.PI) / 180) * k, Math.sin((turn * Math.PI) / 180) * k];
      const path = fringeLine(p).map(([x, y]) => ({ x: x * c - y * s, y: x * s + y * c }));
      return { shape: "ribbon", path, h: p.length * kz, at: vec3(at.x, at.y, at.z - p.length * kz), pleatMm: FRINGE_FOLD * 10, amplitudeMm: 4, material };
    }
    case "plate": {
      if (!p.upright) return { shape: "extrude", outline: { outline: p.outline.map(([x, y]) => ({ x: x * k, y: y * k })) }, h: p.thickness * kz, at, ...rot, material };
      // A front panel: its face about its own middle, y down (lib/element/front.ts).
      const face = frontFace("custom", { outline: p.outline.map(([x, z]) => ({ x: x * k, y: -z * kz })) });
      const xs = p.outline.map(([x]) => x * k);
      const zs = p.outline.map(([, z]) => z * kz);
      const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
      const a = (turn * Math.PI) / 180;
      return { shape: "panel", face: face.pieces, widthMm: face.w, faceHeightMm: face.h, thicknessMm: p.thickness * k, bendDeg: 0, at: vec3(at.x + mid * Math.cos(a), at.y + mid * Math.sin(a), at.z + Math.min(...zs)), ...rot, material };
    }
  }
}
