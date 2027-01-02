// THE ENTRANCE: what guests walk through. A GATE is built — columns, and an entablature or an arch over
// them — and its light is in its mouldings: a base's rolls, a shaft's flutes, the steps of a cornice. An
// ARCH is a dressed frame (lib/catalog/symbols.ts ArchStyle): slender metal hoops, and on them flowers all
// along, or in one corner and the foot across from it, or cloth falling from the top. Pure, in mm, along x.
import type { ArchStyle, GateStyle } from "@/lib/catalog/symbols";
import { composeFlowers, type FlowerDrawSpec, type FlowerItem } from "@/lib/catalog/flower-draw";
import type { InstanceRequest, ItemBuild } from "./collect";
import { headLook, plantOfItem, SPRIG_UNIT_MM, sprigLook } from "./flowers";
import { box, lathe, make } from "./item-primitives";
import { shadeOf } from "./hanging";
import { foliageMaterial, hungMaterial } from "./materials";
import { type MaterialRef, type NodeTag, type Part, type Vec3, transform, vec3 } from "./types";

const DEG = 180 / Math.PI;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

// ── the gate ────────────────────────────────────────────────────────────────────────────────────────

/** A column `P` square at its foot, from the floor to `top`: plinth, base, fluted shaft, capital. */
function column(x: number, P: number, top: number, stone: MaterialRef): Part[] {
  const r = P * 0.36;
  const plinth = P * 0.2;
  const abacus = P * 0.13;
  const foot = plinth + P * 0.27;
  const neck = top - abacus - P * 0.3;
  const at = (z: number) => vec3(x, 0, z);
  // A shaft swells a little and draws in toward its neck: straight sides read as pipe.
  const shaft = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return { r: r * (0.97 + 0.02 * Math.sin(Math.PI * Math.min(1, t * 1.4)) - 0.13 * t * t), z: t * (neck - foot) };
  });
  const s = r * 0.86;
  return [
    box(P, P, plinth * 0.86, at(0), stone),
    box(P * 0.93, P * 0.93, plinth * 0.14, at(plinth * 0.86), stone),
    // The base: a big roll, a hollow, a small roll.
    lathe(
      [[0, 0], [0.435, 0], [0.46, 0.02], [0.47, 0.055], [0.46, 0.09], [0.435, 0.11], [0.4, 0.115], [0.4, 0.125], [0.382, 0.15], [0.385, 0.18], [0.405, 0.19], [0.425, 0.205], [0.425, 0.228], [0.405, 0.245], [0.375, 0.248], [0.365, 0.27], [0, 0.27]].map(([a, z]) => ({ r: a * P, z: z * P })),
      at(plinth),
      stone,
    ),
    { shape: "lathe", profile: shaft, at: at(foot), segments: 80, relief: { kind: "fluted", count: 20, depthMm: r * 0.07, zMin: 0.03, zMax: 0.965 }, material: stone },
    // The capital: a fillet round the neck, then the bell opening under its slab.
    lathe(
      [[0, 0], [s, 0], [s * 1.07, 0.012 * P], [s * 1.07, 0.035 * P], [s, 0.05 * P], [s, 0.1 * P], [s * 1.09, 0.115 * P], [s * 1.09, 0.135 * P], [s * 1.04, 0.145 * P], [s * 1.14, 0.2 * P], [s * 1.3, 0.255 * P], [s * 1.36, 0.285 * P], [s * 1.34, 0.3 * P], [0, 0.3 * P]].map(([a, z]) => ({ r: a, z })),
      at(neck),
      stone,
    ),
    box(P * 0.88, P * 0.88, abacus * 0.62, at(top - abacus), stone),
    box(P * 0.95, P * 0.95, abacus * 0.38, at(top - abacus * 0.38), stone),
  ];
}

/** A skin through `rows` of a section whose corners stay sharp: each point twice, so no shading rounds it. */
const moulded = (rows: Vec3[][], material: MaterialRef): Part => ({ shape: "sheet", closed: true, rows: rows.map((r) => r.flatMap((q) => [q, q])), at: vec3(0, 0, 0), material });

export interface GateFrame {
  L: number;
  D: number;
  H: number;
}

/** A gate `L` long: its columns stand at ±(L − P)/2, P = min(D, L/5); its top is at H. */
export function gateParts({ L, D, H }: GateFrame, style: GateStyle, stone: MaterialRef): Part[] {
  const P = Math.min(D, L * 0.2);
  const cx = L / 2 - P / 2;
  if (style !== "arched") {
    // The entablature: two plain bands, a frieze, teeth, and a cornice stepping out over them.
    const E = Math.max(200, H * 0.115);
    const z = H - E;
    const depth = P * 0.78;
    const long = 2 * cx + depth;
    const layers: [number, number][] = [[0.17, 0], [0.19, 0.018], [0.03, 0.05], [0.25, 0.005], [0.12, 0.03], [0.07, 0.1], [0.11, 0.17], [0.06, 0.2]];
    const parts = [-1, 1].flatMap((s) => column(s * cx, P, z, stone));
    let at = z;
    layers.forEach(([h, out], i) => {
      parts.push(box(long + 2 * out * E * 1.6, depth + 2 * out * E * 1.6, h * E, vec3(0, 0, at), stone));
      if (i === 4) {
        const w = E * 0.075;
        const y = depth / 2 + 0.03 * E * 1.6 + w * 0.4;
        const n = Math.floor(long / (w * 1.9));
        for (let k = 0; k < n; k++) for (const s of [-1, 1]) parts.push(box(w, w, h * E * 0.86, vec3((k - (n - 1) / 2) * w * 1.9, s * y, at + h * E * 0.14), stone));
      }
      at += h * E;
    });
    return parts;
  }
  // Round: a moulded arch from capital to capital, a keystone at its crown.
  const ring = P * 0.62;
  const crown = H - ring * 0.14;
  const spring = Math.max(H * 0.42, crown - cx - ring / 2);
  const rise = crown - ring / 2 - spring;
  const half = P * 0.36;
  // Its section, inside to outside: a plain soffit, two steps, a rounded hood.
  const face: [number, number][] = [[-0.5, 0.86], [-0.2, 0.86], [-0.2, 0.93], [0.12, 0.93], [0.12, 1], [0.3, 1], [0.34, 1.1], [0.42, 1.16], [0.5, 1.12]];
  const section = [...face, ...face.slice().reverse().map(([u, v]) => [u, -v] as [number, number])];
  const n = 40;
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const a = (Math.PI * i) / n;
    return section.map(([u, v]) => vec3(Math.cos(a) * (cx + u * ring), v * half, spring + Math.sin(a) * (rise + u * ring)));
  });
  const shut = (row: Vec3[]) => row.map((q) => vec3((row[0].x + row[8].x) / 2, 0, q.z));
  const key = ring * 1.18;
  const stoneRows = [0, 1].map((t) => {
    const z = H - ring * 1.18 + t * key;
    const w = P * lerp(0.17, 0.26, t);
    const d = half * lerp(1.2, 1.32, t);
    return [vec3(-w, -d, z), vec3(w, -d, z), vec3(w, d, z), vec3(-w, d, z)];
  });
  const lid = (row: Vec3[]) => row.map(() => vec3(0, 0, row[0].z));
  const keystone = moulded([lid(stoneRows[0]), stoneRows[0], stoneRows[0], stoneRows[1], stoneRows[1], lid(stoneRows[1])], stone);
  return [...[-1, 1].flatMap((s) => column(s * cx, P, spring, stone)), moulded([shut(rows[0]), ...rows, shut(rows[n])], stone), keystone];
}

// ── the dressed arch ────────────────────────────────────────────────────────────────────────────────

/** The arch's line: up one leg, over, and down the other, `at` a share of its length. `n` is the way out. */
export interface ArchLine {
  length: number;
  at(t: number): { p: Vec3; n: Vec3 };
}

export function archLine(L: number, H: number): ArchLine {
  const a = L / 2;
  const rise = Math.min(a, H * 0.46);
  const leg = H - rise;
  const pts: { p: Vec3; n: Vec3 }[] = [{ p: vec3(-a, 0, 0), n: vec3(-1, 0, 0) }];
  const N = 48;
  for (let i = 0; i <= N; i++) {
    const g = Math.PI - (Math.PI * i) / N;
    const nx = Math.cos(g) / a;
    const nz = Math.sin(g) / rise;
    const l = Math.hypot(nx, nz);
    pts.push({ p: vec3(Math.cos(g) * a, 0, leg + Math.sin(g) * rise), n: vec3(nx / l, 0, nz / l) });
  }
  pts.push({ p: vec3(a, 0, 0), n: vec3(1, 0, 0) });
  const run = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i].p.x - pts[i - 1].p.x, pts[i].p.z - pts[i - 1].p.z));
  const length = run[run.length - 1];
  return {
    length,
    at(t) {
      const s = clamp(t, 0, 1) * length;
      let i = 1;
      while (i < run.length - 1 && run[i] < s) i++;
      const k = clamp((s - run[i - 1]) / Math.max(1e-6, run[i] - run[i - 1]), 0, 1);
      const [q, r] = [pts[i - 1], pts[i]];
      const mix = (u: Vec3, v: Vec3) => vec3(lerp(u.x, v.x, k), 0, lerp(u.z, v.z, k));
      return { p: mix(q.p, r.p), n: mix(q.n, r.n) };
    },
  };
}

/** Two hoops `D` apart, tied across, each leg on its own plate. */
function hoops(line: ArchLine, D: number, tube: number, metal: MaterialRef): Part[] {
  const out: Part[] = [];
  const y = D / 2 - tube;
  const path = Array.from({ length: 61 }, (_, i) => line.at(i / 60).p);
  for (const s of [-1, 1]) out.push({ shape: "sweep", path: path.map((p) => vec3(p.x, s * y, p.z)), r: [tube, tube], section: "round", at: vec3(0, 0, 0), segments: 12, material: metal });
  const ties = Math.max(6, Math.round(line.length / 700));
  for (let i = 0; i <= ties; i++) {
    const { p } = line.at(lerp(0.03, 0.97, i / ties));
    out.push({ shape: "sweep", path: [vec3(p.x, -y, p.z), vec3(p.x, y, p.z)], r: [tube * 0.6, tube * 0.6], section: "round", at: vec3(0, 0, 0), segments: 8, material: metal });
  }
  for (const s of [-1, 1]) out.push(box(Math.max(180, tube * 9), D + tube * 3, 10, vec3(line.at(s < 0 ? 0 : 1).p.x, 0, 0), metal));
  return out;
}

/** Flowers along part of the line: from `from` to `to`, a garland `radius(t)` thick (t over that part). */
interface Bunch {
  from: number;
  to: number;
  radius: (t: number) => number;
}

/** The most heads one arch wears, however long: past it they are laid farther apart. */
export const ARCH_HEADS_MAX = 620;
const GOLDEN = 2.399963;
/** How much of the garland's face one head is given, of its own circle. */
const PACK = 0.8;
/** An entrance is dressed with the large, open heads of its flowers. */
const BLOOM = 1.35;

/** The arrangement's own flowers (`spec`: its heads, its greens, in their shares and colours) laid round
 *  the frame's line, each looking out of the garland, over a dark leafy core that fills between them. */
function garland(line: ArchLine, bunches: readonly Bunch[], spec: FlowerDrawSpec, tag: NodeTag): ItemBuild {
  const items = composeFlowers(spec);
  type Head = Extract<FlowerItem, { t: "head" | "fill" }>;
  type Green = Extract<FlowerItem, { t: "green" }>;
  // Shuffled once: the drawing lists its flowers line by line, and the garland mixes them.
  const mixed = <T,>(a: T[]): T[] => a.map((q, i) => [((i + 1) * 0.754877 + spec.seed * 0.0137) % 1, q] as const).sort((x, y) => x[0] - y[0]).map(([, q]) => q);
  // Blooms first, small filler between them: one to every three.
  const blooms = mixed(items.filter((q): q is Head => q.t === "head"));
  const fills = mixed(items.filter((q): q is Head => q.t === "fill"));
  const heads = blooms.length ? Array.from({ length: Math.ceil((blooms.length * 4) / 3) }, (_, i) => (i % 4 === 3 && fills.length ? fills[Math.floor(i / 4) % fills.length] : blooms[(i - Math.floor(i / 4)) % blooms.length])) : fills;
  const greens = mixed(items.filter((q): q is Green => q.t === "green" && q.len > 0));
  const green = greens[0]?.col ?? "#6f8a5c";
  const b = make({ colour: green, kind: "foliage" });
  if (!heads.length) return b;
  const mean = (heads.reduce((s, q) => s + q.r, 0) / heads.length) * BLOOM;
  const around = (k: Bunch) => Array.from({ length: 21 }, (_, i) => k.radius(i / 20)).reduce((s, r) => s + r, 0) / 21;
  const area = bunches.reduce((s, k) => s + (k.to - k.from) * line.length * 2 * Math.PI * around(k), 0);
  const wanted = area / (Math.PI * mean * mean * PACK);
  const share = Math.min(1, ARCH_HEADS_MAX / wanted);
  let h = 0;
  let g = 0;
  const laid = (at: Vec3, out: Vec3, spin: number) => {
    const flat = Math.hypot(out.x, out.y);
    return { at, turn: flat > 1e-6 ? Math.atan2(-out.x, out.y) * DEG : 0, lean: Math.atan2(flat, out.z) * DEG, spin };
  };
  for (const k of bunches) {
    const span = (k.to - k.from) * line.length;
    const n = Math.max(5, Math.round((span * 2 * Math.PI * around(k) * share) / (Math.PI * mean * mean * PACK)));
    // The core: clumps along the line, a little inside the heads.
    const cores = Math.max(2, Math.ceil(span / 130));
    for (let i = 0; i < cores; i++) {
      const t = (i + 0.5) / cores;
      const { p } = line.at(lerp(k.from, k.to, t));
      b.parts.push({ shape: "blob", r: Math.max(30, k.radius(t) * 0.8), at: vec3(p.x, 0, Math.max(p.z, k.radius(t) * 0.5)), seed: spec.seed + i * 7 + 1, lumps: 9, rough: 0.16, detail: 2, material: b.material });
    }
    // Places in even steps of the AREA, so a thick part of the garland is not sparser than its thin ends.
    const run = [0];
    for (let i = 1; i <= 40; i++) run.push(run[i - 1] + k.radius((i - 0.5) / 40));
    const place = (s: number) => {
      const w = s * run[40];
      let i = 1;
      while (i < 40 && run[i] < w) i++;
      return (i - 1 + (w - run[i - 1]) / Math.max(1e-6, run[i] - run[i - 1])) / 40;
    };
    const out = (t: number, a: number) => {
      const { p, n: nn } = line.at(lerp(k.from, k.to, t));
      // Round the garland: 0 straight out of the arch, half a turn into the passage.
      const dir = vec3(nn.x * Math.cos(a), Math.sin(a), nn.z * Math.cos(a));
      return { p, dir };
    };
    for (let i = 0; i < n; i++) {
      const it = heads[h++ % heads.length];
      const t = place((i + 0.5) / n);
      const a = i * GOLDEN;
      const { p, dir } = out(t, a);
      const bump = 1 + 0.16 * Math.sin(i * 12.9898 + spec.seed);
      const r = k.radius(t) * bump - it.r * 0.3;
      const at = vec3(p.x + dir.x * r, dir.y * r, p.z + dir.z * r);
      if (at.z < it.r * 0.6) continue;
      const q = laid(at, dir, (it.rot * DEG) % 360);
      const { key, parts } = headLook(it);
      const req: InstanceRequest = { key, parts, material: { colour: it.col, kind: "petal" }, tag, castShadow: false, at: { ...transform(q.at, q.turn, false, BLOOM * (0.86 + 0.28 * ((i * 0.618) % 1))), tiltDeg: q.lean, spinDeg: q.spin } };
      b.instanced.push(req);
    }
    if (!greens.length) continue;
    const leaves = Math.round(n * 0.3);
    for (let i = 0; i < leaves; i++) {
      const it = greens[g++ % greens.length];
      const t = place((i + 0.5) / leaves);
      const { p, dir } = out(t, i * GOLDEN + 1.1);
      const sprig = sprigLook(plantOfItem(it), it.col, it.ang);
      if (!sprig) continue;
      const r = k.radius(t) * 0.75;
      const at = vec3(p.x + dir.x * r, dir.y * r, p.z + dir.z * r);
      if (at.z < 60) continue;
      // It leans along the garland as much as out of it: straight out they are spines.
      const along = line.at(lerp(k.from, k.to, Math.min(1, t + 0.02))).p;
      const back = line.at(lerp(k.from, k.to, Math.max(0, t - 0.02))).p;
      const run1 = Math.hypot(along.x - back.x, along.z - back.z) || 1;
      const s = (i % 2 ? 1 : -1) * 0.95;
      const q = laid(at, vec3(dir.x * 0.6 + (s * (along.x - back.x)) / run1, dir.y * 0.6, dir.z * 0.6 + (s * (along.z - back.z)) / run1), 0);
      // A sprig grows along its own +x: turned to +y, and raised to the way out.
      b.instanced.push({ key: sprig.key, parts: sprig.parts, material: foliageMaterial(it.col), tag, castShadow: false, at: { ...transform(q.at, q.turn, false, clamp(k.radius(t) * 1.05, 80, 200) / SPRIG_UNIT_MM), tiltDeg: -(90 - q.lean), spinDeg: 90 } });
    }
  }
  return b;
}

/** How high a fall is tied, a share of its height. */
const TIE = 0.4;
/** Cloth over the arch: a swag from shoulder to shoulder on its front and back, and a fall down each leg,
 *  gathered in by a tie at hand height. */
function drapes(line: ArchLine, L: number, D: number, H: number, colour: string): Part[] {
  const cloth: MaterialRef = hungMaterial(colour);
  const out: Part[] = [];
  const y0 = D / 2 + 12;
  const reach = L * 0.26; // how far in from its leg a fall is hung
  for (const side of [-1, 1]) {
    const cols = 45;
    const zs = Array.from({ length: 34 }, (_, i) => 1 - (i / 33) * 0.996);
    for (const front of [1, -1]) {
      const rows = zs.map((v) =>
        Array.from({ length: cols }, (_, i) => {
          const u = i / (cols - 1); // 0 at the leg, 1 toward the middle
          // Hung along the arch itself: its top edge follows the line from the leg's side to `reach` in.
          const top = line.at(0.5 + side * lerp(0.5 - 0.5 * ((H * 0.62) / line.length) * 2, 0.17, u)).p;
          // Drawn in to the tie in one long curve from above, and let out again under it.
          const tie = v > TIE ? ease((1 - v) / (1 - TIE)) ** 1.6 : 1 - 0.62 * ease((TIE - v) / TIE) ** 0.8;
          const z = v * top.z;
          const free = lerp(side * (L / 2 - 6), side * (L / 2 - reach * lerp(0.72, 1, ease((v - TIE) / 0.6))), u);
          const hung = lerp(free, top.x, ease((v - 0.55) / 0.45));
          const waist = side * (L / 2 - 26 - u * 60);
          const x = lerp(hung, waist, tie);
          const fold = Math.sin(u * Math.PI * 2 * 7 + front) * lerp(30, 9, tie) * lerp(0.35, 1, ease((1 - v) * 6));
          return vec3(x, front * (y0 + 14 + fold * 0.8 + (1 - v) * 24), z);
        }),
      );
      out.push({ shape: "sheet", rows, shade: shadeOf(rows, 26, { ways: "across", hollow: 0.45 }), at: vec3(0, 0, 0), material: cloth });
      const { p } = { p: vec3(side * (L / 2 - 56), front * (y0 + 22), TIE * line.at(0.5 + side * 0.33).p.z) };
      out.push({ shape: "torus", r: 46, tube: 9, at: p, segments: 24, material: cloth });
    }
  }
  for (const front of [1, -1]) {
    const folds = 26;
    const cols = 49;
    const rows = Array.from({ length: folds + 1 }, (_, j) => {
      const v = j / folds;
      return Array.from({ length: cols }, (_, i) => {
        const s = i / (cols - 1);
        const top = line.at(lerp(0.3, 0.7, s)).p;
        // Each fold sags more than the one over it, and they meet where they are tied.
        const sag = 4 * s * (1 - s);
        const drop = v * (H * 0.05 + sag ** 0.8 * H * 0.17);
        const wave = Math.sin(v * Math.PI * 2 * 4.5) * 20 * (0.35 + 0.65 * sag);
        return vec3(top.x * (1 - 0.02 * v), front * (y0 + 34 + wave + 26 * sag * v), top.z + 20 - drop);
      });
    });
    out.push({ shape: "sheet", rows, shade: shadeOf(rows, 34, { reach: 2, ways: "down", hollow: 0.45 }), at: vec3(0, 0, 0), material: cloth });
  }
  // Over the top of the frame, front to back: the cloth is one piece.
  const over = Array.from({ length: 33 }, (_, i) => {
    const { p, n } = line.at(lerp(0.29, 0.71, i / 32));
    return Array.from({ length: 9 }, (_, k) => {
      const v = (k / 8) * 2 - 1;
      const up = 24 + 10 * Math.sin(i * 1.9);
      return vec3(p.x + n.x * up, v * (y0 + 30), p.z + n.z * up - Math.abs(v) ** 4 * 14);
    });
  });
  out.push({ shape: "sheet", rows: over, at: vec3(0, 0, 0), material: cloth });
  return out;
}

export interface ArchLook {
  frame: MaterialRef;
  /** The cloth's colour, for a draped one. */
  cloth: string;
  /** The arrangement whose flowers it wears. */
  flowers: FlowerDrawSpec;
  tag: NodeTag;
}

/** A dressed arch, `L` across its legs, `D` deep, its crown (flowers and all) at H. */
export function archBuild({ L, D, H }: GateFrame, style: ArchStyle, look: ArchLook): ItemBuild {
  const full = style === "floral" || style === "corner" ? clamp(D * 0.36, 90, 210) : 0;
  const tube = clamp(D * 0.045, 12, 22);
  // The frame stands inside what it wears, so the whole keeps the row's size.
  const inset = Math.max(full * 0.95, tube, style === "draped" ? 24 : 0);
  const line = archLine(L - 2 * inset, H - inset);
  const deep = style === "bare" || style === "draped" ? D * (style === "draped" ? 0.72 : 1) : Math.min(D * 0.5, 260);
  const b = make(look.frame);
  b.parts.push(...hoops(line, deep, tube, look.frame));
  if (style === "bare") return b;
  if (style === "draped") {
    b.parts.push(...drapes(line, L - 2 * inset, deep, H - inset, look.cloth));
    return b;
  }
  const bunches: Bunch[] =
    style === "corner"
      ? [
          // A big one over a shoulder, thickest at the corner; a small one at the foot across from it.
          { from: 0.16, to: 0.6, radius: (t) => full * 1.15 * Math.max(0.28, Math.sin(Math.PI * clamp(t, 0.02, 0.98) ** 0.8) ** 0.75) },
          { from: 0.86, to: 1, radius: (t) => full * lerp(0.35, 1.02, ease(t * 1.25)) },
        ]
      : [{ from: 0, to: 1, radius: (t) => full * (0.86 + 0.16 * Math.sin(t * 9.5 + 0.6) * Math.sin(t * 4.1)) }];
  const g = garland(line, bunches, look.flowers, look.tag);
  return { ...b, parts: [...b.parts, ...g.parts], instanced: g.instanced };
}
