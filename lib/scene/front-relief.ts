// THE RELIEF ON A BUILT FRONT (lib/catalog/front-style.ts): joinery laid over a flat face — a backdrop wall's,
// a bar's. Everything is in the FACE's own frame: x across about its middle, z up from its foot, the face at
// y = 0 and the relief standing toward +y. Mouldings are one section carried round a path, mitred at its
// corners, so the light runs along them as it does along real ones.
//
// Pure: no three. Self-checked: npm run check:scene-front-relief.
import type { Point } from "@/lib/studio/hall";
import type { FrontStyle } from "@/lib/catalog/front-style";
import { darken } from "@/lib/catalog/flower-draw";
import { applyTransform, turn } from "./frame";
import { turnPart } from "./item-primitives";
import { type MaterialRef, type Part, type Transform, vec3, type Vec3 } from "./types";

const O = vec3(0, 0, 0);

/** A picture frame's section: `u` across the moulding from its inner edge out, `v` how far it stands out, in
 *  shares of its width. A bead inside, a hollow, a round back. */
const FRAME: readonly [number, number][] = [[0, 0], [0, 0.26], [0.07, 0.36], [0.15, 0.38], [0.22, 0.3], [0.26, 0.2], [0.34, 0.2], [0.46, 0.24], [0.6, 0.36], [0.68, 0.5], [0.78, 0.56], [0.9, 0.5], [1, 0.34], [1, 0]];
/** A cornice's, from its foot up (u) and out (v): steps, a cove, a square lip. */
const CORNICE: readonly [number, number][] = [[0, 0], [0, 0.16], [0.14, 0.16], [0.14, 0.26], [0.22, 0.3], [0.34, 0.34], [0.46, 0.44], [0.56, 0.62], [0.62, 0.8], [0.7, 0.8], [0.7, 0.92], [0.94, 1], [1, 0.96], [1, 0]];
/** A skirting's: a flat board and its moulded top. */
const SKIRT: readonly [number, number][] = [[0, 0], [0, 1], [0.7, 1], [0.74, 0.86], [0.8, 0.84], [0.86, 0.7], [0.92, 0.42], [1, 0.3], [1, 0]];

/** A carved stem's: half round, about its own line. */
const ROUND: readonly [number, number][] = [[-0.5, 0], [-0.42, 0.55], [-0.2, 0.92], [0, 1], [0.2, 0.92], [0.42, 0.55], [0.5, 0]];

/** `section` carried along `path` (x across, y = height up the face). `out` is the side its `u` runs to: +1
 *  the path's left. A corner is mitred, and its two sides are shaded apart.
 *  `swell`: its size along the way, 0–1 — a leaf, a scroll running out. */
export function moulding(path: readonly Point[], section: readonly [number, number][], size: { wide: number; out: number }, closed: boolean, material: MaterialRef, swell?: (t: number) => number): Part {
  const n = path.length;
  const dir = (i: number, j: number) => {
    const l = Math.hypot(path[j].x - path[i].x, path[j].y - path[i].y) || 1;
    return { x: (path[j].x - path[i].x) / l, y: (path[j].y - path[i].y) / l };
  };
  const rows: Vec3[][] = [];
  const skin = section.flatMap((p, i) => (i && i < section.length - 1 ? [p, p] : [p]));
  for (let i = 0; i < n + (closed ? 1 : 0); i++) {
    const k = i % n;
    const before = closed || k > 0 ? dir((k - 1 + n) % n, k) : dir(k, k + 1);
    const after = closed || k < n - 1 ? dir(k, (k + 1) % n) : before;
    const [nx, ny] = [-(before.y + after.y), before.x + after.x];
    const l = Math.hypot(nx, ny) || 1;
    // The mitre: as much longer as the corner is sharp.
    const cos = Math.max(0.25, (-(before.y) * nx + before.x * ny) / l);
    const grown = swell ? swell(i / (n - 1)) : 1;
    const across = (size.wide * grown) / cos;
    const row = skin.map(([u, v]) => vec3(path[k].x + (nx / l) * u * across, v * size.out * grown, path[k].y + (ny / l) * u * across));
    rows.push(row);
    if (before.x * after.x + before.y * after.y < 0.9) rows.push(row.map((q) => ({ ...q })));
  }
  // An open run ends in a flat cut.
  const cap = (row: Vec3[]) => row.map(() => ({ ...row[0] }));
  return { shape: "sheet", closed: true, rows: closed ? rows : [cap(rows[0]), rows[0], ...rows, rows[rows.length - 1], cap(rows[rows.length - 1])], at: O, material };
}

/** A rectangle, walked so that its outside is on its left. */
const ring = (x0: number, x1: number, z0: number, z1: number): Point[] => [{ x: x0, y: z0 }, { x: x0, y: z1 }, { x: x1, y: z1 }, { x: x1, y: z0 }];
/** Up one side, over a round head and down the other, its outside on its left. */
export function archPath(half: number, z0: number, spring: number, n = 28): Point[] {
  return [{ x: -half, y: z0 }, ...Array.from({ length: n + 1 }, (_, i) => ({ x: -half * Math.cos((Math.PI * i) / n), y: spring + half * Math.sin((Math.PI * i) / n) })), { x: half, y: z0 }];
}
const block = (w: number, d: number, h: number, x: number, z: number, material: MaterialRef, bevelMm = 3): Part => ({ shape: "box", w, d, h, at: vec3(x, d / 2, z), ...(bevelMm ? { bevelMm } : {}), material });

/** One side of a carved motif in a cell `s` across its half and `h` high, its foot at z 0, x from the middle
 *  out: a great scroll rising from the foot and curling in, a small one let fall from it, leaves between. */
function scrollwork(s: number, h: number, z: number, out: number, material: MaterialRef): Part[] {
  const curl = (x: number, y: number, r: number, from: number, turns: number, n = 26): Point[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const a = ((from + 360 * turns * t) * Math.PI) / 180;
      const q = r * (1 - 0.82 * t);
      return { x: x + q * Math.cos(a), y: y + q * Math.sin(a) };
    });
  const bow = (a: Point, c: Point, b: Point, n = 12): Point[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return { x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y }; });
  const P = (x: number, y: number): Point => ({ x: x * s, y: y * h });
  const wide = s * 0.13;
  const r = Math.min(s * 0.3, h * 0.2);
  const big = { x: s * 0.6, y: h * 0.56 };
  const small = { x: s * 0.5, y: h * 0.2 };
  const stem = [...bow(P(0.04, 0.02), P(0.1, 0.42), { x: big.x - r, y: big.y }), ...curl(big.x, big.y, r, 180, -1.35).slice(1)];
  const fall = [...bow(P(0.12, 0.3), P(0.3, 0.38), { x: small.x + r * 0.62, y: small.y + r * 0.1 }), ...curl(small.x, small.y, r * 0.62, 10, -1.2, 20).slice(1)];
  const taper = (t: number) => 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.75));
  const leaf = (t: number) => Math.max(0.04, Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.06)));
  const leaves: [Point[], number][] = [
    [bow(P(0.08, 0.5), P(0.06, 0.72), P(0.2, 0.9)), 1.5],
    [bow(P(0.2, 0.62), P(0.34, 0.82), P(0.56, 0.9)), 1.3],
    [bow(P(0.62, 0.34), P(0.82, 0.34), P(0.92, 0.2)), 1.2],
    [bow(P(0.78, 0.78), P(0.9, 0.84), P(0.9, 0.98)), 1.1],
    [bow(P(0.1, 0.16), P(0.16, 0.06), P(0.34, 0.03)), 1.1],
  ];
  const carved = [moulding(stem, ROUND, { wide, out }, false, material, taper), moulding(fall, ROUND, { wide: wide * 0.8, out: out * 0.8 }, false, material, taper), ...leaves.map(([p, k]) => moulding(p, ROUND, { wide: wide * k, out: out * 0.9 }, false, material, leaf))];
  // The other side is its mirror, walked back so that it still faces out.
  const lift = (p: Part, sx: 1 | -1): Part => (p.shape === "sheet" ? { ...p, at: vec3(0, 0, z), rows: (sx < 0 ? [...p.rows].reverse() : p.rows).map((row) => row.map((q) => vec3(q.x * sx, q.y, q.z))) } : p);
  const heart = moulding(bow(P(0, 0.34), P(0, 0.6), P(0, 0.94)), ROUND, { wide: wide * 2, out: out * 1.15 }, false, material, leaf);
  return [...carved.flatMap((p) => [lift(p, 1), lift(p, -1)]), lift(heart, 1)];
}
const level = (half: number, z: number): Point[] => [{ x: -half, y: z }, { x: half, y: z }];

/** Half-round reeds side by side across `x0`…`x1`, from `z0` to `z1`. */
function reeds(x0: number, x1: number, z0: number, z1: number, pitchMm: number, material: MaterialRef): Part {
  const n = Math.max(2, Math.round((x1 - x0) / pitchMm));
  const p = (x1 - x0) / n;
  const ROUND = 6;
  const across: Vec3[] = [];
  for (let i = 0; i < n; i++)
    for (let k = 0; k <= ROUND; k++) {
      // Each reed has its own ends, so the groove between two stays sharp; the quad across it is nothing.
      const a = (Math.PI * k) / ROUND;
      across.push(vec3(x0 + (i + 0.5 - 0.5 * Math.cos(a)) * p, 1 + Math.sin(a) * p * 0.42, 0));
    }
  const at = (z: number, k = 1) => across.map((q) => vec3(q.x, q.y * k, z));
  return { shape: "sheet", rows: [at(z1, 0), at(z1), at(z0), at(z0, 0)], at: O, material: { ...material, twoSided: true } };
}

export interface FrontFace {
  widthMm: number;
  heightMm: number;
  /** A bar's front: no cornice under its counter, and everything a size smaller. */
  bar?: boolean;
}

/** A recess is a little darker than the face round it, as the room leaves it: a plain painted front only. */
const inShade = (m: MaterialRef, by: number): MaterialRef => (m.texture || m.image || m.pattern ? m : { ...m, colour: darken(m.colour, by) });
const FIELD_MM = 3;

/** The joinery of a front in `style`. */
export function frontRelief(style: FrontStyle, face: FrontFace, material: MaterialRef): Part[] {
  const { widthMm: W, heightMm: H, bar } = face;
  const half = W / 2;
  const unit = Math.min(W, H);
  const base = Math.min(bar ? 90 : 150, H * (bar ? 0.1 : 0.07));
  const top = bar ? 0 : Math.min(130, H * 0.055);
  const foot = bar ? null : moulding(level(half, 0), SKIRT, { wide: base, out: 18 }, false, material);
  const head = bar ? null : moulding(level(half, H - top), CORNICE, { wide: top, out: top * 0.62 }, false, material);
  const edges = [foot, head].filter((p): p is Part => !!p);
  if (style === "flutes") {
    const pitch = Math.max(28, Math.min(bar ? 42 : 60, unit / 12));
    return [...edges, reeds(-half, half, bar ? 0 : base * 0.94, H - top, pitch, material)];
  }
  const line = Math.max(16, Math.min(bar ? 36 : 58, unit * 0.028));
  if (style === "panels") {
    const gap = bar ? unit * 0.09 : Math.min(170, unit * 0.07);
    const n = Math.max(1, Math.round(W / (bar ? 750 : 1000)));
    const wide = (W - gap * (n + 1)) / n;
    const out: Part[] = [...edges];
    const [z0, z1] = [(bar ? 0 : base) + gap, H - top - gap];
    // A wall is two heights of frames: a low one to chair height, a tall one over it.
    const split = bar || H < 1800 ? null : z0 + (z1 - z0) * 0.27;
    if (split !== null) out.push(moulding(level(half, split + gap * 0.5 - line * 0.5), FRAME, { wide: line, out: line * 0.8 }, false, material));
    for (let i = 0; i < n; i++) {
      const x = -half + gap + i * (wide + gap);
      const rows: [number, number][] = split === null ? [[z0, z1]] : [[z0, split], [split + gap, z1]];
      for (const [a, b] of rows) {
        if (wide < 4 * line || b - a < 4 * line) continue;
        out.push(moulding(ring(x + line, x + wide - line, a + line, b - line), FRAME, { wide: line, out: line }, true, material));
        out.push(block(wide - 2 * line, FIELD_MM, b - a - 2 * line, x + wide / 2, a + line, inShade(material, 0.08), 0));
        // A fine bead a hand inside it.
        const inset = line * 2.6;
        if (!bar && wide > 12 * line && b - a > 10 * line) out.push(moulding(ring(x + inset, x + wide - inset, a + inset, b - inset), FRAME, { wide: line * 0.5, out: line * 0.5 }, true, material));
      }
    }
    return out;
  }
  // A round-headed niche between two pilasters, the wall standing round it.
  const pilaster = Math.min(W * 0.09, 300);
  const open = Math.max(unit * 0.1, Math.min(half - pilaster * 1.55, (H - base - top) * 0.34));
  const sill = base + Math.min(H * 0.12, 320);
  const spring = Math.max(sill + open * 0.5, H - top - open - Math.min(H * 0.1, 300));
  const deep = Math.min(170, Math.max(60, unit * 0.055));
  const arch = archPath(open, sill, spring);
  const wall: Part = {
    shape: "panel",
    face: [{ outline: [{ x: -half, y: -H / 2 }, { x: half, y: -H / 2 }, { x: half, y: H / 2 }, { x: -half, y: H / 2 }] }],
    holes: [{ outline: arch.map((p) => ({ x: p.x, y: H / 2 - p.y })) }],
    widthMm: W,
    faceHeightMm: H,
    thicknessMm: deep,
    bendDeg: 0,
    at: vec3(0, deep / 2, 0),
    material,
  };
  const on = (parts: Part[]): Part[] => parts.map((p) => ({ ...p, at: vec3(p.at.x, p.at.y + deep, p.at.z) }) as Part);
  const band = Math.min(open * 0.17, 150);
  const key = band * 1.25;
  const shaft = H - top - base;
  const columns = [-1, 1].flatMap((s): Part[] => {
    const x = s * (half - pilaster * 0.72);
    const cap = Math.min(shaft * 0.07, pilaster * 0.7);
    return [
      block(pilaster, 42, shaft - cap, x, base, material),
      block(pilaster * 1.14, 54, cap * 0.55, x, base, material),
...[reeds(x - pilaster * 0.36, x + pilaster * 0.36, base + cap * 1.1, H - top - cap * 1.5, pilaster * 0.145, material)].map((p) => ({ ...p, at: vec3(0, 42, 0) }) as Part),
      block(pilaster * 1.1, 52, cap * 0.3, x, H - top - cap, material),
      block(pilaster * 1.24, 66, cap * 0.7, x, H - top - cap * 0.7, material),
    ];
  });
  // The carving fills the niche: the motif over and over, the last of them under the arch's head.
  const tall = spring + open * 0.86 - sill - open * 0.12;
  const n = Math.max(1, Math.round(tall / (open * 1.15)));
  const carving = Array.from({ length: n }, (_, i) => scrollwork(open * (i === n - 1 ? 0.7 : 0.9), (tall / n) * 0.96, sill + open * 0.1 + (i * tall) / n, Math.min(34, deep * 0.3), material)).flat();
  return [
    wall,
    block(open * 2 + 20, FIELD_MM, spring + open - sill + 20, 0, sill - 10, inShade(material, 0.16), 0),
    ...carving,
    ...on([
      ...edges,
      moulding(arch, FRAME, { wide: band, out: band * 0.5 }, false, material),
      block((open + band) * 2.06, 40, Math.min(50, sill * 0.16), 0, sill - Math.min(50, sill * 0.16), material),
      { shape: "panel", face: [{ outline: [{ x: -key * 0.36, y: key * 0.6 }, { x: key * 0.36, y: key * 0.6 }, { x: key * 0.54, y: -key * 0.6 }, { x: -key * 0.54, y: -key * 0.6 }] }], widthMm: key * 1.08, faceHeightMm: key * 1.2, thicknessMm: band * 0.62, bendDeg: 0, at: vec3(0, band * 0.31, spring + open - key * 0.1), bevel: { mm: 5, segments: 2 }, material },
      ...columns,
    ]),
  ];
}

/** A relief part laid on a face `proudMm` before the piece's middle, the piece itself at `t` turned `deg`. */
export function laidOn(p: Part, proudMm: number, t: Transform, deg: number): Part {
  const at = vec3(p.at.x, p.at.y + proudMm, p.at.z);
  if (p.shape === "sheet" && deg) return { ...p, at: applyTransform(t, at), rows: p.rows.map((row) => row.map((q) => turned(q, deg))) };
  return turnPart({ ...p, at } as Part, t, deg);
}
const turned = (q: Vec3, deg: number): Vec3 => {
  const p = turn(q, deg);
  return vec3(p.x, p.y, q.z);
};
