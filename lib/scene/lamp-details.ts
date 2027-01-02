// WHAT A TRACED LAMP IS WORKED IN: the surfaces and the small raised work that an outline alone leaves out — cast
// relief, a hewn stone, one turned piece of wood, smocking on a shade, a bracket cast in leaves, an antler, ivy.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import type { ChasedStyle } from "@/lib/catalog/finish";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { ItemBuild } from "./collect";
import { seededBy } from "./craft";
import { WIRE_KEY } from "./crystal-skin";
import { metalMaterial } from "./materials";
import { polar, sphere, tubePart } from "./pendant-kit";
import { curveOf } from "./renaissance";
import { type MaterialRef, type Part, tagged, vec3, type Vec3 } from "./types";
import { petal } from "./woven-shades";

const O = vec3(0, 0, 0);
const on = (r: number, deg: number, z: number): Vec3 => {
  const p = polar(r, deg);
  return vec3(p.x, p.y, z);
};

/** `m` worked in relief, one scroll (or dent, or hewn face) every `sizeMm`. */
export const chased = (m: MaterialRef, sizeMm: number, style: ChasedStyle = "scrolls", polished = false): MaterialRef => ({ ...m, pattern: { kind: "chased", style, sizeMm: Math.max(20, Math.round(sizeMm)), ...(polished ? { polished: true as const } : {}) } });
/** One turned piece of wood, its rings running round it. */
export const turnedWood = (colour: string, sizeMm: number, across = false): MaterialRef => ({ colour, kind: "matte", pattern: { kind: "grain", sizeMm, ...(across ? { across: true as const } : {}) } });

/** Smocking stitched on a shade: pairs of raised threads that start apart at its top, are caught together under the
 *  middle and open again to its hem (16916, 16917). */
export function smocking(b: ItemBuild, r0: number, z0: number, r1: number, z1: number, n: number, mm: number, m: MaterialRef): void {
  const cell = 360 / n;
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      const points = curveOf([[0, 0.3], [0.2, 0.1], [0.36, 0.035], [0.5, 0.09], [0.76, 0.3], [1, 0.47]], 3).map(([t, off]) => on(r0 + (r1 - r0) * t + mm * 0.5, (i + s * off) * cell, z0 + (z1 - z0) * t));
      b.parts.push(tagged("trim", tubePart(points, mm, O, m, { radialSegments: 5, tubularSegments: 22 })));
    }
}

/** A solid swept along `points`, its thickness run from `r0` to `r1`: an antler's beam, a tine. */
export function horn(points: readonly Vec3[], r0: number, r1: number, m: MaterialRef, piece: PartKey = "arm"): Part {
  const sides = 12;
  const steps = (points.length - 1) * 7;
  // A spline through the points, each place with its own direction.
  const at = (u: number): Vec3 => {
    const k = Math.min(points.length - 2, Math.floor(u));
    const t = u - k;
    const [a, p, q, d] = [points[Math.max(0, k - 1)], points[k], points[k + 1], points[Math.min(points.length - 1, k + 2)]];
    const mix = (x: number, y: number, z: number, w: number) => 0.5 * (2 * y + (z - x) * t + (2 * x - 5 * y + 4 * z - w) * t * t + (3 * y - x - 3 * z + w) * t * t * t);
    return vec3(mix(a.x, p.x, q.x, d.x), mix(a.y, p.y, q.y, d.y), mix(a.z, p.z, q.z, d.z));
  };
  const rows: Vec3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * (points.length - 1);
    const c = at(u);
    const [e, f] = [at(Math.max(0, u - 0.05)), at(Math.min(points.length - 1, u + 0.05))];
    const len = Math.hypot(f.x - e.x, f.y - e.y, f.z - e.z) || 1;
    const d = vec3((f.x - e.x) / len, (f.y - e.y) / len, (f.z - e.z) / len);
    // Two directions square to it: one level, one over it.
    const flat = Math.hypot(d.x, d.z) || 1;
    const s = vec3(d.z / flat, 0, -d.x / flat);
    const o = vec3(d.y * s.z - d.z * s.y, d.z * s.x - d.x * s.z, d.x * s.y - d.y * s.x);
    const t = i / steps;
    const r = (r0 + (r1 - r0) * t) * (i === 0 || i === steps ? 0.25 : 1);
    rows.push(Array.from({ length: sides }, (_, j) => {
      const a = (j * 2 * Math.PI) / sides;
      const k = r * (1 + 0.07 * Math.sin(a * 3 + t * 9));
      return vec3(c.x + (s.x * Math.cos(a) + o.x * Math.sin(a)) * k, c.y + (s.y * Math.cos(a) + o.y * Math.sin(a)) * k, c.z + (s.z * Math.cos(a) + o.z * Math.sin(a)) * k);
    }));
  }
  return tagged(piece, { shape: "sheet", rows, closed: true, at: O, material: m } as Part);
}

/** A bracket's back plate cast in leaves and scrolls, a shell at its head and a leaf at its foot (15691, 16932). */
export function cartouche(b: ItemBuild, half: number, z0: number, h: number, y0: number, m: MaterialRef): void {
  const put = (p: Part) => b.parts.push(tagged("base", p));
  const edge = curveOf([[0.05, 0], [0.24, 0.07], [0.34, 0.18], [0.56, 0.3], [0.84, 0.44], [0.78, 0.6], [0.5, 0.72], [0.34, 0.84], [0.3, 0.92], [0.04, 1]], 4);
  const rows = edge.map(([r, t]) => [-1, -0.6, -0.25, 0, 0.25, 0.6, 1].map((u) => vec3(u * r * half, y0 + 4 + 16 * (1 - u * u), z0 + t * h)));
  put({ shape: "sheet", facing: "own", rows, at: O, material: { ...chased(m, half * 0.9), twoSided: true } } as Part);
  const y = y0 + 12;
  const curl = (x: number, t: number, r: number, turn: number, s: number, wide: number) =>
    put(tubePart(Array.from({ length: 20 }, (_, i) => { const a = -0.9 + (i / 19) * 6.4; const q = r * (1 - (i / 19) * 0.8); return vec3(s * (x * half + Math.cos(a) * q), y + 5, z0 + t * h + turn * Math.sin(a) * q); }), wide, O, m, { radialSegments: 7, tubularSegments: 36 }));
  for (const s of [-1, 1]) {
    for (const [x, t, r, turn] of [[0.74, 0.5, 0.25, 1], [0.6, 0.34, 0.2, -1], [0.42, 0.2, 0.15, 1], [0.5, 0.68, 0.2, -1], [0.36, 0.84, 0.15, 1]] as const) {
      curl(x, t, half * r, turn, s, half * 0.05);
      put(sphere(half * 0.065, vec3(s * x * half, y + 6, z0 + t * h), m, 10));
    }
    // The leaves between the curls, each a small raised blade pointing out.
    for (const [x, t, deg] of [[0.9, 0.58, 30], [0.92, 0.42, -20], [0.66, 0.26, -40], [0.42, 0.11, -60], [0.62, 0.78, 50], [0.4, 0.93, 66]] as const) {
      const a = (deg * Math.PI) / 180;
      const [dx, dz] = [Math.cos(a) * half * 0.24, Math.sin(a) * half * 0.24];
      put({ shape: "sheet", facing: "own", rows: [0, 0.35, 0.7, 1].map((k) => [-1, 0, 1].map((u) => { const w = half * 0.1 * Math.sin(Math.PI * (0.18 + 0.8 * k)) * u; return vec3(s * (x * half + dx * (k - 0.35) - Math.sin(a) * w), y + 4 + 7 * (1 - u * u), z0 + t * h + dz * (k - 0.35) + Math.cos(a) * w); })), at: O, material: { ...m, twoSided: true } } as Part);
    }
  }
  // A shell at the head, a drop at the foot.
  for (let i = -3; i <= 3; i++) put(tubePart([vec3(0, y + 2, z0 + 0.84 * h), vec3(Math.sin(i * 0.36) * half * 0.16, y + 9, z0 + 0.84 * h + Math.cos(i * 0.36) * h * 0.08), vec3(Math.sin(i * 0.36) * half * 0.34, y + 4, z0 + 0.84 * h + Math.cos(i * 0.36) * h * 0.16)], half * 0.05, O, m, { radialSegments: 6, tubularSegments: 10 }));
}

/** Small green leaves hanging in strands from `tops`, each as long as it says. */
export function greenery(b: ItemBuild, tops: readonly { at: Vec3; mm: number }[], colours: readonly string[], leafMm: number, seed: number): void {
  const rnd = seededBy(seed);
  const leaves = colours.map((colour) => {
    const m: MaterialRef = { colour, kind: "matte", twoSided: true };
    return { m, part: tagged("fringe", petal([0, 0.5, 1].map((t) => ({ r: leafMm * t, z: -leafMm * 0.5 * t * t })), (t) => Math.max(0.4, leafMm * 0.3 * Math.sin(Math.PI * (0.12 + 0.8 * t))), 0, m, 0.3, 2)) };
  });
  for (const { at, mm } of tops) {
    const n = Math.max(3, Math.round(mm / (leafMm * 0.26)));
    for (let i = 0; i < n; i++) {
      const k = Math.floor(rnd() * leaves.length);
      const wander = leafMm * 0.5;
      const p = vec3(Math.round(at.x + (rnd() - 0.5) * wander * 2), Math.round(at.y + (rnd() - 0.5) * wander * 2), Math.round(at.z - (i / n) * mm));
      b.instanced.push({ key: `${WIRE_KEY}ivy-${Math.round(leafMm)}-${k}-${colours[k]}`, parts: [leaves[k].part], material: leaves[k].m, tag: { type: "item" }, castShadow: false, fine: true, at: { at: p, rotationDeg: Math.round(rnd() * 360) } });
    }
  }
}

/** Brass as these lamps wear it: paler than gold, or the lamps round it turn it mustard. */
export const BRUSHED_BRASS: MaterialRef = metalMaterial("#b8996a");

/** A line drawn or stitched on a shade: `paths` in degrees round it and mm up it. */
export function drawnOn(b: ItemBuild, r: number, paths: readonly (readonly (readonly [number, number])[])[], mm: number, m: MaterialRef): void {
  for (const path of paths) b.parts.push(tagged("trim", tubePart(path.map(([deg, z]) => on(r + mm * 0.4, deg, z)), mm, O, m, { radialSegments: 5, tubularSegments: path.length * 2 })));
}
