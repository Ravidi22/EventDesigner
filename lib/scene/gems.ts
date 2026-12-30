// CUT CRYSTAL, STONE BY STONE (docs/decisions/scene-3d.md "Cut crystal and gold"). A strung bead is a
// faceted octagon of its own, one shape drawn wherever it hangs (./collect.ts InstanceRequest), so a
// chandelier of two thousand beads is one mesh and a hall of eight chandeliers is still one mesh. Its
// material says `cut`: the viewer bends and reflects a dark hall full of lamps in it
// (components/scene/cut-crystal.ts), where the translucent sheet read as milk.
//
// PURE. Run: npm run check:scene-gems
import type { PartKey } from "@/lib/catalog/part-registry";
import type { InstanceRequest, ItemBuild } from "./collect";
import { vec3, type MaterialRef, type Part, type Vec3 } from "./types";

/** An octagon's section from its face to its back, as shares of its radius: a table, a crown, the girdle. */
const OCTAGON: readonly [number, number][] = [[0.001, -0.42], [0.42, -0.42], [0.8, -0.26], [1, -0.05], [1, 0.05], [0.8, 0.26], [0.42, 0.42], [0.001, 0.42]];
/** A pear drop from its foot up to its hook, about its middle: shares of its width and its length. */
const PEAR_MIDDLE = 0.62;
const PEAR = ([[0.001, -1], [0.3, -0.98], [0.78, -0.86], [1, -0.66], [0.72, -0.42], [0.34, -0.16], [0.1, 0], [0.001, 0.02]] as const).map(([r, z]): [number, number] => [r, z + PEAR_MIDDLE]);
const SIDES = 8;

/** Sizes are kept to half a millimetre, so beads that look alike share one shape. */
const step = (mm: number) => Math.round(mm * 2) / 2;
/** A steady 0–1 for a place: the same bead is turned the same way in every build. Asked of a PLACED point
 *  (`placed`): the sine is multiplied up, so a last-digit difference between two machines' arithmetic
 *  would turn the bead another way. */
const steady = (p: Vec3, salt: number) => {
  const s = Math.sin(p.x * 12.9898 + p.y * 78.233 + p.z * 37.719 + salt * 4.1414) * 43758.5453;
  return s - Math.floor(s);
};
/** A point to the hundredth of a millimetre. */
const placed = (p: Vec3): Vec3 => vec3(fine(p.x), fine(p.y), fine(p.z));
const fine = (n: number) => Math.round(n * 100) / 100;
const deg = (r: number) => (r * 180) / Math.PI;

/** Is this the bead's cut crystal — see-through vessels and films keep their glass? */
export const isBeadCrystal = (m: MaterialRef | undefined): m is MaterialRef => !!m && m.kind === "crystal" && !m.pattern && (m.opacity ?? 1) >= 0.7;

export const cutOf = (m: MaterialRef): MaterialRef => ({ colour: m.colour, kind: "crystal", opacity: m.opacity ?? 1, cut: true, ...(m.glass ? { glass: m.glass } : {}) });

const lathe = (section: readonly [number, number][], r: number, h: number, flat: number, material: MaterialRef, piece?: PartKey): Part => ({
  shape: "lathe",
  profile: section.map(([q, z]) => ({ r: q * r, z: z * h })),
  at: vec3(0, 0, 0),
  segments: SIDES,
  faceted: true,
  ...(flat !== 1 ? { scaleY: flat } : {}),
  material,
  ...(piece ? { piece } : {}),
});

export interface GemPlace {
  at: Vec3;
  material: MaterialRef;
  piece?: PartKey;
  /** How far the strand leans here, degrees from hanging straight. */
  leanDeg?: number;
}

function request(shape: string, part: Part, g: GemPlace, turn: { rotationDeg: number; tiltDeg?: number }): InstanceRequest {
  return {
    key: `gem:${shape}:${g.material.colour}:${g.piece ?? ""}`,
    parts: [part],
    material: part.material!,
    tag: { type: "item" },
    castShadow: false,
    at: { at: g.at, rotationDeg: fine(turn.rotationDeg), ...(turn.tiltDeg !== undefined ? { tiltDeg: fine(turn.tiltDeg) } : {}) },
  };
}

/** A hung stone in its part's finish: cut glass of another colour, or whatever else the designer says it is. */
export function redressed(req: InstanceRequest, m: MaterialRef): InstanceRequest {
  const cut = isBeadCrystal(m) ? cutOf(m) : m;
  const material = cut.kind === "crystal" && !cut.glass && req.material.glass ? { ...cut, glass: req.material.glass } : cut;
  if (JSON.stringify(material) === JSON.stringify(req.material)) return req;
  return { ...req, key: `${req.key}|${JSON.stringify(material)}`, material, parts: req.parts.map((p) => ({ ...p, material })) };
}

/** An octagon bead centred at `at`, `r` its radius: upright on its strand, facing out from the item's
 *  axis with a small turn of its own, so no two neighbours catch the same lamp. */
export function octagonBead(r: number, place: GemPlace): InstanceRequest {
  const g = { ...place, at: placed(place.at) };
  const R = step(r);
  const out = deg(Math.atan2(g.at.y, g.at.x));
  // An instance's lean tips its up axis toward its own +y: at 90 the octagon's axis lies level.
  const twist = (steady(g.at, 1) - 0.5) * 110;
  return request(`octagon:${R}`, lathe(OCTAGON, R, R, 1, cutOf(g.material), g.piece), g, { rotationDeg: out - 90 + twist, tiltDeg: 90 - (g.leanDeg ?? 0) });
}

/** A pear drop hung from `at`, `w` wide and `len` long. */
export function pearDrop(w: number, len: number, place: GemPlace): InstanceRequest {
  const W = step(w / 2);
  const L = step(len);
  // Its shape stands about its own middle: the viewer bends a stone's light round its origin
  // (components/scene/cut-crystal.ts), and one whose origin was its hook was one flat grey.
  const g = { ...place, at: placed(vec3(place.at.x, place.at.y, place.at.z - PEAR_MIDDLE * L)) };
  return request(`pear:${W}:${L}`, lathe(PEAR, W, L, 0.62, cutOf(g.material), g.piece), g, { rotationDeg: 360 * steady(g.at, 2) });
}

/** Every crystal bead a recipe laid as a small ball, hung as a cut octagon instead. The rest of the
 *  build — and a build with none — is as it was. */
export function withCutBeads(b: ItemBuild): ItemBuild {
  const isBead = (p: Part): p is Extract<Part, { shape: "sphere" }> => p.shape === "sphere" && (p.segments ?? 99) <= 10 && isBeadCrystal(p.material ?? b.material);
  if (!b.parts.some(isBead)) return b;
  const parts: Part[] = [];
  const instanced = [...b.instanced];
  for (let i = 0; i < b.parts.length; i++) {
    const p = b.parts[i];
    const material = p.material ?? b.material;
    // A bead of a shade's wall is counted and reshaped as part of it (./shell-copies.ts): it stays a part.
    if (isBead(p) && p.copy !== undefined) parts.push({ ...p, material: cutOf(material) });
    else if (isBead(p)) {
      // A recipe's teardrop is a ball with a cone standing in it: one pear, hung from the cone's point.
      const cone = b.parts[i + 1];
      if (cone?.shape === "cylinder" && cone.rTop < cone.rBottom * 0.3 && isBeadCrystal(cone.material) && cone.at.x === p.at.x && cone.at.y === p.at.y) {
        const top = cone.at.z + cone.h;
        instanced.push(pearDrop(2 * p.r, top - (p.at.z - p.r), { at: vec3(p.at.x, p.at.y, top), material, piece: p.piece }));
        i++;
      } else instanced.push(octagonBead(p.r, { at: p.at, material, piece: p.piece }));
      // The links of a strand, and a cascade's rods: cut glass too, never a white wire.
    } else if (p.shape === "cylinder" && (p.segments ?? 99) <= 6 && isBeadCrystal(material)) parts.push({ ...p, material: cutOf(material) });
    else parts.push(p);
  }
  return { ...b, parts, instanced };
}
