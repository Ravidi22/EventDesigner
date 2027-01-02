// Shared pure part-construction helpers used by the item builders (items.ts, chairs.ts, lamps.ts).
// Pure: no React, no three.
import type { Footprint } from "@/lib/studio/footprint";
import type { Point } from "@/lib/studio/hall";
import { darken, isPale } from "@/lib/catalog/flower-draw";
import type { ItemBuild } from "./collect";
import type { ItemContext } from "./item-context";
import { applyTransform, compose, turn } from "./frame";
import { type MaterialRef, type NodeTag, type Part, type Transform, type Vec3, transform, vec3 } from "./types";

export const SEAT_Z_MM = 450;
export const SEAT_THICK_MM = 40;
export const LEG_MM = 25;
export const CHIAVARI_LEG_R_MM = 12;

/** Where a chair's seat is: 450 above its floor, or half its height on a low piece (spec §3.2). */
export const seatHeight = (heightMm: number): number => Math.min(SEAT_Z_MM, heightMm * 0.5);

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** A darker shade of a tone for legs, frames and feet (the plan's `shade` on a light piece); a
 *  tone that is not a colour is left as it is. */
export const darkened = (tone: string, t = 0.25): string => (HEX.test(tone.trim()) ? darken(tone.trim(), t) : tone);

/** Near-white — glass, white porcelain, crystal (item-symbol.tsx:352 paleTone). */
export const pale = (tone: string): boolean => HEX.test(tone.trim()) && isPale(tone.trim());

export const matte = (colour: string): MaterialRef => ({ colour, kind: "matte" });

export const rad = (deg: number) => (deg * Math.PI) / 180;
export const polar = (r: number, deg: number): Point => ({ x: r * Math.cos(rad(deg)), y: r * Math.sin(rad(deg)) });

export const box = (w: number, d: number, h: number, at: Vec3, material?: MaterialRef, rotDeg?: number): Part => {
  const p: Part = { shape: "box", w, d, h, at };
  if (material) p.material = material;
  if (rotDeg) p.rotDeg = rotDeg;
  return p;
};

export const cyl = (r: number, h: number, at: Vec3, material?: MaterialRef, rTop = r, segments?: number): Part => {
  const p: Part = { shape: "cylinder", rTop, rBottom: r, h, at };
  if (material) p.material = material;
  if (segments) p.segments = segments;
  return p;
};

export const sphere = (r: number, at: Vec3, material?: MaterialRef): Part => (material ? { shape: "sphere", r, at, material } : { shape: "sphere", r, at });

export const lathe = (profile: { r: number; z: number }[], at: Vec3, material?: MaterialRef): Part => (material ? { shape: "lathe", profile, at, material } : { shape: "lathe", profile, at });

export const extrude = (outline: Point[], h: number, at: Vec3, material?: MaterialRef, rotDeg?: number): Part => {
  const p: Part = { shape: "extrude", outline: { outline }, h, at };
  if (material) p.material = material;
  if (rotDeg) p.rotDeg = rotDeg;
  return p;
};

export const tube = (
  points: Vec3[],
  r: number,
  at: Vec3 = vec3(0, 0, 0),
  material?: MaterialRef,
  opts?: { radii?: number[]; radialSegments?: number; tubularSegments?: number; closed?: boolean; smooth?: boolean; startMm?: number; rotDeg?: number },
): Part => {
  const p: Part = { shape: "tube", points, r, at, ...opts };
  if (material) p.material = material;
  return p;
};

export const make = (material: MaterialRef): ItemBuild => ({ parts: [], material, instanced: [], emitters: [] });

/** Several builds as one: the first one's material, everything else appended. */
export function merge(first: ItemBuild, ...rest: ItemBuild[]): ItemBuild {
  return {
    material: first.material,
    parts: [first, ...rest].flatMap((b) => b.parts),
    instanced: [first, ...rest].flatMap((b) => b.instanced),
    emitters: [first, ...rest].flatMap((b) => b.emitters),
  };
}

/** A build lifted `dz` (flowers standing on their plate). */
export function raise(b: ItemBuild, dz: number): ItemBuild {
  if (!dz) return b;
  return {
    material: b.material,
    parts: b.parts.map((p) => ({ ...p, at: vec3(p.at.x, p.at.y, p.at.z + dz) })),
    instanced: b.instanced.map((r) => ({ ...r, at: { ...r.at, at: vec3(r.at.at.x, r.at.at.y, r.at.at.z + dz) } })),
    emitters: b.emitters.map((e) => ({ ...e, at: vec3(e.at.x, e.at.y, e.at.z + dz) })),
  };
}

export function turnPart(p: Part, t: Transform, deg: number): Part {
  const at = applyTransform(t, p.at);
  switch (p.shape) {
    case "box":
    case "extrude":
    case "plane":
    case "panel":
    case "tube":
      return { ...p, at, rotDeg: (p.rotDeg ?? 0) + deg };
    case "ribbon":
      return { ...p, at, path: p.path.map((q) => turn(q, deg)) };
    default:
      return { ...p, at };
  }
}

/** A build turned `deg` clockwise about the item's origin. */
export function turned(b: ItemBuild, deg: number): ItemBuild {
  const t = transform(vec3(0, 0, 0), deg);
  return {
    material: b.material,
    parts: b.parts.map((p) => turnPart(p, t, deg)),
    instanced: b.instanced.map((r) => ({ ...r, at: compose(t, r.at) })),
    emitters: b.emitters.map((e) => ({ ...e, at: applyTransform(t, e.at) })),
  };
}

/** Build a long piece along its LONGER side: `draw` is written for a run along x (`L` long, `D`
 *  across), and a piece whose depth is the long side is turned a quarter — the plan's `along()`. */
export function along(w: number, d: number, draw: (L: number, D: number) => ItemBuild): ItemBuild {
  return w >= d ? draw(w, d) : turned(draw(d, w), 90);
}

export const isRound = (f: Footprint): boolean => f.kind === "circle" || f.kind === "ellipse";

/** Everything a MaterialRef draws with — two refs with one key look the same. */
export const refKey = (m: MaterialRef): string =>
  `${m.kind}/${m.colour}${m.texture ? "/" + m.texture : ""}${m.opacity !== undefined ? "/" + m.opacity : ""}${m.twoSided ? "/2" : ""}${m.side ? "/" + m.side : ""}${m.pile ? "/pile" : ""}${m.shine ? "/s" + m.shine : ""}${m.grain ? "/g" + m.grain : ""}${m.image ? "/i" + JSON.stringify(m.image) : ""}${m.pattern ? "/p" + JSON.stringify(m.pattern) : ""}`;

export const tagOf = (ctx: ItemContext, type: NodeTag["type"]): NodeTag => ctx.tag ?? (ctx.product ? { type, label: ctx.product.name } : { type });
