// Full-height 3D botanical specimen builders for single cut flowers, greenery and dried flowers
// (`spec.form === "single"` in ./flowers.ts).
//
// Pure geometry — ZERO imports of three.js, @react-three, React, suppliers or pricing.
// Coordinate frame: PLAN mm — x right, +y FRONT (toward the viewer), z UP from floor 0.
import { normalizeFlowerName, type FlowerKindId } from "@/lib/catalog/flower-kinds";
import type { ItemBuild } from "./collect";
import { type MaterialRef, type NodeTag, type Part, type Vec3, vec3 } from "./types";

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const GOLDEN = 2.399963229728653; // 137.507764°

// ── deterministic PRNG & colour helpers ──────────────────────────────────────────────────────────

function rng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function mixHex(a: string, b: string, t: number): string {
  const ok = (h: string) => /^#[0-9a-f]{6}$/i.test(h);
  if (!ok(a) || !ok(b)) return a;
  const ch = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  const k = clamp(t, 0, 1);
  return `#${[0, 1, 2]
    .map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * k).toString(16).padStart(2, "0"))
    .join("")}`;
}

const shadeHex = (hex: string, factor: number): string =>
  factor < 1 ? mixHex(hex, "#141412", 1 - factor) : mixHex(hex, "#ffffff", factor - 1);

const isGreenish = (hex: string): boolean => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return g >= r + 10 && g >= b + 8;
};

// ── material constructors ────────────────────────────────────────────────────────────────────────

const matPetal = (colour: string, shine?: "matte" | "satin" | "gloss"): MaterialRef =>
  shine ? { colour, kind: "petal", shine } : { colour, kind: "petal" };
const matStem = (colour: string): MaterialRef => ({ colour, kind: "matte" });
const matGloss = (colour: string): MaterialRef => ({ colour, kind: "gloss", twoSided: true });
const matMatte = (colour: string): MaterialRef => ({ colour, kind: "matte", twoSided: true });
const matLeaf = (colour: string, glossy = false): MaterialRef =>
  glossy ? { colour, kind: "petal", shine: "satin" } : { colour, kind: "petal", shine: "matte" };

const FRESH_STEM = "#3B6633";
const DARK_STEM = "#2F5129";
const PALE_STEM = "#6D9456";
const GLAUCOUS_STEM = "#6A8C7B";
const WOODY_STEM = "#5E4534";
const DRY_STRAW = "#C9B382";
const DARK_LEAF = "#2A582C";
const MID_LEAF = "#43753B";
const BRIGHT_LEAF = "#689C44";

// ── 3D vector & botanical geometry primitives ────────────────────────────────────────────────────

function add3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function sub3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scale3(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function norm3(a: Vec3): Vec3 {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}

function cross3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

/** Rotate a local point (x right, y forward, z up) by pitch (tilt toward +y) then yaw (about z). */
function orientVec(v: Vec3, yawRad: number, tiltRad: number): Vec3 {
  const ct = Math.cos(tiltRad);
  const st = Math.sin(tiltRad);
  const y1 = v.y * ct + v.z * st;
  const z1 = -v.y * st + v.z * ct;
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  return { x: v.x * cy - y1 * sy, y: v.x * sy + y1 * cy, z: z1 };
}

/** A smooth tapering 3D curved stem/branch tube from `p0` to `p1` with midpoint bow `bow`. */
function curvedTube(
  p0: Vec3,
  p1: Vec3,
  r0: number,
  r1: number,
  bow: Vec3,
  material: MaterialRef,
  radialSegments = 7,
  tubularSegments = 14,
): { part: Part; at: (t: number) => Vec3 } {
  const pts: Vec3[] = [];
  const radii: number[] = [];
  const N = 6;
  const at = (t: number): Vec3 => {
    const u = 1 - t;
    const mid = {
      x: (p0.x + p1.x) * 0.5 + bow.x,
      y: (p0.y + p1.y) * 0.5 + bow.y,
      z: (p0.z + p1.z) * 0.5 + bow.z,
    };
    return {
      x: u * u * p0.x + 2 * u * t * mid.x + t * t * p1.x,
      y: u * u * p0.y + 2 * u * t * mid.y + t * t * p1.y,
      z: u * u * p0.z + 2 * u * t * mid.z + t * t * p1.z,
    };
  };
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    pts.push(at(t));
    radii.push(Math.max(0.6, r0 + (r1 - r0) * t));
  }
  return {
    part: {
      shape: "tube",
      points: pts,
      r: (r0 + r1) * 0.5,
      radii,
      radialSegments,
      tubularSegments,
      at: vec3(0, 0, 0),
      material,
    },
    at,
  };
}

/** Smooth 3D sculpted petal/tepal/bract/leaf blade as a `sheet` grid anchored at `origin`.
 *  Grows along azimuth `az` (radians in plan x/y), starting at `openRad` from vertical (+z),
 *  curling by `curlRad` along its length, cupped across its width by `cup`, with optional wavy/ruffled rim. */
function sculptedPetal(opts: {
  origin: Vec3;
  az: number;
  baseR?: number;
  len: number;
  wid: number;
  openRad: number;
  curlRad: number;
  cup: number;
  wave?: number;
  twist?: number;
  pointed?: number; // 0 = rounded, 1 = sharp pointed tip
  rows?: number;
  cols?: number;
  headTiltRad?: number;
  headYawRad?: number;
  material: MaterialRef;
}): Part {
  const rows = opts.rows ?? 5;
  const cols = opts.cols ?? 5;
  const ex = Math.cos(opts.az);
  const ey = Math.sin(opts.az);
  const tx = -ey;
  const ty = ex;
  const baseR = opts.baseR ?? 0;
  const step = opts.len / (rows - 1);
  const headTilt = opts.headTiltRad ?? 0;
  const headYaw = opts.headYawRad ?? 0;
  const pointed = opts.pointed ?? 0.3;
  const wave = opts.wave ?? 0;
  const twist = opts.twist ?? 0;

  let sx = baseR * ex;
  let sy = baseR * ey;
  let sz = 0;
  const grid: Vec3[][] = [];

  for (let k = 0; k < rows; k++) {
    const v = k / (rows - 1);
    if (k > 0) {
      const vm = (k - 0.5) / (rows - 1);
      const a = opts.openRad + opts.curlRad * vm * vm;
      sx += step * Math.sin(a) * ex;
      sy += step * Math.sin(a) * ey;
      sz += step * Math.cos(a);
    }
    const a = opts.openRad + opts.curlRad * v * v;
    const nx = Math.cos(a) * ex;
    const ny = Math.cos(a) * ey;
    const nz = -Math.sin(a);
    const dx = Math.sin(a) * ex;
    const dy = Math.sin(a) * ey;
    const dz = Math.cos(a);
    // Width profile: narrow base, broad middle/upper, tapered or rounded tip.
    const shapePow = 0.55 + pointed * 0.65;
    const rawW = Math.pow(Math.sin(Math.PI * clamp(0.06 + 0.92 * v, 0.02, 0.99)), shapePow);
    const halfW = opts.wid * 0.5 * rawW;

    const row: Vec3[] = [];
    for (let j = 0; j < cols; j++) {
      const u = (j / (cols - 1)) * 2 - 1; // -1 .. +1
      const cupOff = -opts.cup * u * u * halfW;
      const twistOff = twist * u * halfW * v * v;
      const waveOff = wave * Math.sin(u * Math.PI * 2.5 + v * 4) * v * v * halfW;
      const off = cupOff + twistOff + waveOff;
      // Tip rounding: center extends slightly further than edges at the tip row.
      const tipExt = k === rows - 1 ? (1 - u * u) * (0.08 + pointed * 0.14) * opts.len : 0;
      const local: Vec3 = {
        x: sx + u * halfW * tx + off * nx + tipExt * dx,
        y: sy + u * halfW * ty + off * ny + tipExt * dy,
        z: sz + off * nz + tipExt * dz,
      };
      const rot = headTilt || headYaw ? orientVec(local, headYaw, headTilt) : local;
      row.push(add3(opts.origin, rot));
    }
    grid.push(row);
  }
  return { shape: "sheet", rows: grid, at: vec3(0, 0, 0), material: opts.material };
}

/** A realistic folded, arching leaf blade attached at `origin` along `azRad`, rising `liftDeg`
 *  and drooping `droopDeg` by its tip, with V-fold `foldDeg` and optional wavy margins. */
function sculptedLeaf(opts: {
  origin: Vec3;
  az: number;
  len: number;
  wid: number;
  liftDeg: number;
  droopDeg: number;
  foldDeg?: number;
  wave?: number;
  pointed?: number;
  twistDeg?: number;
  material: MaterialRef;
  rows?: number;
  cols?: number;
}): Part {
  const rows = opts.rows ?? 5;
  const cols = opts.cols ?? 3;
  const ex = Math.cos(opts.az);
  const ey = Math.sin(opts.az);
  const tx = -ey;
  const ty = ex;
  const step = opts.len / (rows - 1);
  const foldRad = (opts.foldDeg ?? 18) * RAD;
  const liftRad = opts.liftDeg * RAD;
  const droopRad = opts.droopDeg * RAD;
  const twistRad = (opts.twistDeg ?? 0) * RAD;
  const wave = opts.wave ?? 0;
  const pointed = opts.pointed ?? 0.5;

  let sx = 0;
  let sy = 0;
  let sz = 0;
  const grid: Vec3[][] = [];

  for (let k = 0; k < rows; k++) {
    const v = k / (rows - 1);
    if (k > 0) {
      const vm = (k - 0.5) / (rows - 1);
      const pitch = liftRad - droopRad * vm * vm;
      sx += step * Math.cos(pitch) * ex;
      sy += step * Math.cos(pitch) * ey;
      sz += step * Math.sin(pitch);
    }
    const pitch = liftRad - droopRad * v * v;
    const upX = -Math.sin(pitch) * ex;
    const upY = -Math.sin(pitch) * ey;
    const upZ = Math.cos(pitch);
    const profile = Math.pow(Math.sin(Math.PI * clamp(0.05 + 0.93 * v, 0.01, 0.99)), 0.55 + pointed * 0.45);
    const halfW = opts.wid * 0.5 * profile;
    const tw = twistRad * v;
    const ctw = Math.cos(tw);
    const stw = Math.sin(tw);

    const row: Vec3[] = [];
    for (let j = 0; j < cols; j++) {
      const u = (j / (cols - 1)) * 2 - 1;
      const lat = u * halfW;
      const vFold = Math.abs(u) * halfW * Math.sin(foldRad);
      const wv = wave * Math.sin(v * Math.PI * 5) * Math.abs(u) * halfW * 0.4;
      const rx = lat * ctw - (vFold + wv) * stw;
      const rz = lat * stw + (vFold + wv) * ctw;
      row.push({
        x: opts.origin.x + sx + rx * tx + rz * upX,
        y: opts.origin.y + sy + rx * ty + rz * upY,
        z: opts.origin.z + sz + rz * upZ,
      });
    }
    grid.push(row);
  }
  return { shape: "sheet", rows: grid, at: vec3(0, 0, 0), material: opts.material };
}

/** A 5-leaflet or 3-leaflet compound rose leaf branching cleanly off the stem. */
function addCompoundRoseLeaf(parts: Part[], origin: Vec3, az: number, scale: number, leafMat: MaterialRef, stemMat: MaterialRef, leaflets: 3 | 5 = 5): void {
  const petLen = 42 * scale;
  const ex = Math.cos(az);
  const ey = Math.sin(az);
  const end = { x: origin.x + ex * petLen, y: origin.y + ey * petLen, z: origin.z + 12 * scale };
  parts.push(curvedTube(origin, end, 1.5 * scale, 0.9 * scale, vec3(0, 0, 8 * scale), stemMat, 5, 6).part);
  // Terminal leaflet
  parts.push(
    sculptedLeaf({
      origin: end,
      az,
      len: 46 * scale,
      wid: 28 * scale,
      liftDeg: 8,
      droopDeg: 32,
      foldDeg: 18,
      pointed: 0.65,
      material: leafMat,
    }),
  );
  // Lateral pairs
  const pairs = leaflets === 5 ? [0.42, 0.78] : [0.65];
  for (let i = 0; i < pairs.length; i++) {
    const t = pairs[i];
    const p = {
      x: origin.x + ex * petLen * t,
      y: origin.y + ey * petLen * t,
      z: origin.z + 12 * scale * t + 3 * scale * Math.sin(Math.PI * t),
    };
    const lScale = (0.76 + 0.14 * i) * scale;
    for (const side of [-1, 1]) {
      parts.push(
        sculptedLeaf({
          origin: p,
          az: az + side * 1.15,
          len: 36 * lScale,
          wid: 23 * lScale,
          liftDeg: 14,
          droopDeg: 28,
          foldDeg: 16,
          pointed: 0.6,
          material: leafMat,
        }),
      );
    }
  }
}

/** Small pointed green sepal collar under a focal bloom (rose, peony, carnation, dahlia). */
function addCalyxSepals(parts: Part[], base: Vec3, r: number, count: number, mat: MaterialRef, tiltRad = 0, yawRad = 0, reflexDeg = 55): void {
  // Swollen receptacle cup
  parts.push({
    shape: "lathe",
    profile: [
      { r: r * 0.14, z: -r * 0.45 },
      { r: r * 0.28, z: -r * 0.22 },
      { r: r * 0.34, z: -r * 0.04 },
      { r: r * 0.22, z: r * 0.05 },
    ],
    at: base,
    segments: 12,
    material: mat,
  });
  for (let i = 0; i < count; i++) {
    const az = (i * TAU) / count + 0.3;
    parts.push(
      sculptedPetal({
        origin: { x: base.x, y: base.y, z: base.z - r * 0.08 },
        az,
        baseR: r * 0.26,
        len: r * 0.72,
        wid: r * 0.22,
        openRad: (reflexDeg * 0.55) * RAD,
        curlRad: (reflexDeg * 0.9) * RAD,
        cup: 0.25,
        pointed: 1,
        rows: 4,
        cols: 3,
        headTiltRad: tiltRad,
        headYawRad: yawRad,
        material: mat,
      }),
    );
  }
}

/** Add a tiny 4- or 5-petal floret star (hydrangea, phlox, tweedia, bouvardia, gypsophila, asclepias). */
function addMiniFloret(
  parts: Part[],
  center: Vec3,
  r: number,
  nPetals: number,
  mat: MaterialRef,
  yawRad: number,
  tiltRad: number,
  eyeMat?: MaterialRef,
  cupped = false,
): void {
  for (let i = 0; i < nPetals; i++) {
    const az = (i * TAU) / nPetals + yawRad * 0.5;
    parts.push(
      sculptedPetal({
        origin: center,
        az,
        baseR: r * 0.08,
        len: r * 0.95,
        wid: r * (nPetals <= 4 ? 0.82 : 0.56),
        openRad: cupped ? 0.55 : 1.25,
        curlRad: cupped ? 0.25 : 0.15,
        cup: cupped ? 0.45 : 0.18,
        pointed: nPetals === 5 ? 0.45 : 0.15,
        rows: 3,
        cols: 3,
        headTiltRad: tiltRad,
        headYawRad: yawRad,
        material: mat,
      }),
    );
  }
  if (eyeMat) {
    parts.push({ shape: "sphere", r: Math.max(1.4, r * 0.22), at: center, segments: 6, material: eyeMat });
  }
}

// ── ROSE FAMILY (70 Buki products + spray roses + cut rose heads) ───────────────────────────────

interface RoseStyle {
  open: boolean; // true = open field/English rosette; false = high-centred closed/half-open goblet
  english?: boolean;
  stemless?: boolean;
  heartCol: string;
  midCol: string;
  outerCol: string;
  guardCol?: string;
}

function roseStyleOf(name: string, baseCol: string): RoseStyle {
  const open = name.includes("שטח") || name.includes("פתוח") || name.includes("אנגלי") || name.includes("כותרות");
  const english = name.includes("אנגלי");
  const stemless = name.includes("כותרות");
  if (name.includes("פיץ אוולנש")) {
    return { open, heartCol: "#F5D0B5", midCol: "#FAF0E2", outerCol: "#FAF7F0", guardCol: "#DCE4C6" };
  }
  if (name.includes("סוויט אוולנש")) {
    return { open, heartCol: "#F2BEC9", midCol: "#F8DDE2", outerCol: "#FAF2F2", guardCol: "#D6E2C0" };
  }
  if (name.includes("אוולנש")) {
    return { open, heartCol: "#F6EDD0", midCol: "#FAF8F0", outerCol: "#FFFFFF", guardCol: "#D8E4BE" };
  }
  if (name.includes("סירקוס")) {
    return { open, heartCol: "#F5C62E", midCol: "#EF7B28", outerCol: "#D62E24", guardCol: "#D2CE7A" };
  }
  if (name.includes("שרי ברנדי")) {
    return { open, heartCol: "#F4AE38", midCol: "#E8642C", outerCol: "#CC2F24" };
  }
  if (name.includes("מיס-פיגי") || name.includes("מיס פיגי")) {
    return { open, heartCol: "#F5BD8C", midCol: "#F29086", outerCol: "#E87A88" };
  }
  if (name.includes("מיקמאק")) {
    return { open, heartCol: "#A88084", midCol: "#BFA09E", outerCol: "#CBB4AE", guardCol: "#B4BE9A" };
  }
  if (name.includes("אושן סונג")) {
    return { open, heartCol: "#9C6EA8", midCol: "#BD96BE", outerCol: "#D4B6CE" };
  }
  if (name.includes("קול ווטר") || name.includes("קולווטר")) {
    return { open, heartCol: "#8C5890", midCol: "#B682AC", outerCol: "#D2A8C2" };
  }
  if (name.includes("טיטניק")) {
    return { open, heartCol: "#EC9AA8", midCol: "#F4C8CE", outerCol: "#FAF0F0" };
  }
  if (name.includes("ריבייבל")) {
    return { open, heartCol: "#CC3C74", midCol: "#E878A2", outerCol: "#F2AAC4" };
  }
  if (name.includes("פקולטה")) {
    return { open, heartCol: "#A81652", midCol: "#D1266E", outerCol: "#E24C88" };
  }
  if (name.includes("אנגלי")) {
    return { open: true, english: true, heartCol: "#B5185A", midCol: "#DA2B7A", outerCol: "#EE72A8" };
  }
  if (name.includes("לוולי")) {
    return { open, heartCol: "#6E0B18", midCol: "#9E1324", outerCol: "#B81D30" };
  }
  if (name.includes("מילווה")) {
    return { open, heartCol: "#D8541E", midCol: "#EE7432", outerCol: "#F4924A" };
  }
  if (name.includes("פיץ")) {
    return { open, heartCol: "#EC9464", midCol: "#F5B88E", outerCol: "#FAE0C8" };
  }
  if (name.includes("סוויט")) {
    return { open, heartCol: "#EC9AA4", midCol: "#F5C6CC", outerCol: "#FAE4E6" };
  }
  if (name.includes("קורונוס") || name.includes("קרונוס")) {
    return { open, heartCol: "#E6A614", midCol: "#F5CA2E", outerCol: "#FAE064" };
  }
  return {
    open,
    english,
    stemless,
    heartCol: shadeHex(baseCol, 0.78),
    midCol: baseCol,
    outerCol: shadeHex(baseCol, 1.12),
  };
}

/** Add a sculpted multi-layer spiral rose bloom (closed goblet OR open garden rosette) at `base`. */
function addRoseHead(parts: Part[], base: Vec3, r: number, style: RoseStyle, seed: number, tiltRad = 0.14, yawRad = 0): void {
  const rnd = rng(seed);
  const heartM = matPetal(style.heartCol);
  const midM = matPetal(style.midCol);
  const outerM = matPetal(style.outerCol);
  const guardM = style.guardCol ? matPetal(style.guardCol) : outerM;

  // Tight rolled bud cone in the dead center so no gap ever shows inside the spiral.
  parts.push({
    shape: "lathe",
    profile: [
      { r: 0, z: 0 },
      { r: r * 0.24, z: r * 0.15 },
      { r: r * 0.22, z: r * 0.62 },
      { r: r * 0.08, z: r * 0.88 },
      { r: 0, z: r * 0.94 },
    ],
    at: base,
    segments: 12,
    material: heartM,
  });

  if (style.open) {
    // Open field / English garden rose: dense flat-topped multi-ring ruffled rosette (34 petals).
    const rings: [number, number, number, number, number, number, number, MaterialRef][] = style.english
      ? [
          // [n, baseR, len, wid, openRad, curlRad, cup, mat]
          [6, 0.12, 0.56, 0.42, 0.18, -0.15, 0.85, heartM],
          [8, 0.22, 0.72, 0.54, 0.44, 0.05, 0.72, heartM],
          [9, 0.30, 0.86, 0.64, 0.76, 0.24, 0.56, midM],
          [9, 0.36, 0.96, 0.72, 1.08, 0.36, 0.42, outerM],
          [7, 0.40, 0.92, 0.74, 1.32, 0.28, 0.32, guardM],
        ]
      : [
          [5, 0.10, 0.58, 0.44, 0.18, -0.12, 0.82, heartM],
          [7, 0.20, 0.74, 0.58, 0.48, 0.12, 0.66, midM],
          [8, 0.28, 0.90, 0.68, 0.84, 0.36, 0.48, midM],
          [8, 0.34, 0.96, 0.72, 1.18, 0.42, 0.36, outerM],
        ];
    let idx = 0;
    for (const [n, br, len, wid, op, curl, cup, mat] of rings) {
      for (let i = 0; i < n; i++) {
        const az = idx * GOLDEN + (rnd() - 0.5) * 0.22;
        idx++;
        parts.push(
          sculptedPetal({
            origin: base,
            az,
            baseR: r * br,
            len: r * len * (0.94 + rnd() * 0.12),
            wid: r * wid * (0.94 + rnd() * 0.12),
            openRad: op + (rnd() - 0.5) * 0.08,
            curlRad: curl,
            cup,
            wave: style.english ? 0.22 : 0.08,
            twist: 0.12,
            pointed: 0.12,
            rows: 4,
            cols: 4,
            headTiltRad: tiltRad,
            headYawRad: yawRad,
            material: mat,
          }),
        );
      }
    }
  } else {
    // Classic hybrid-tea closed / half-open goblet: tall sculpted spiral cup with recurved lip.
    const rings: [number, number, number, number, number, number, number, MaterialRef][] = [
      [4, 0.10, 0.88, 0.58, 0.08, -0.18, 0.95, heartM],
      [5, 0.18, 0.98, 0.68, 0.20, 0.06, 0.85, midM],
      [6, 0.25, 1.06, 0.78, 0.34, 0.34, 0.72, midM],
      [6, 0.30, 1.04, 0.82, 0.52, 0.58, 0.58, outerM],
      [5, 0.33, 0.96, 0.80, 0.72, 0.62, 0.48, guardM],
    ];
    let idx = 0;
    for (const [n, br, len, wid, op, curl, cup, mat] of rings) {
      for (let i = 0; i < n; i++) {
        const az = idx * GOLDEN + (rnd() - 0.5) * 0.18;
        idx++;
        parts.push(
          sculptedPetal({
            origin: base,
            az,
            baseR: r * br,
            len: r * len * (0.95 + rnd() * 0.1),
            wid: r * wid * (0.95 + rnd() * 0.1),
            openRad: op + (rnd() - 0.5) * 0.06,
            curlRad: curl,
            cup,
            twist: 0.14,
            pointed: 0.2,
            rows: 5,
            cols: 4,
            headTiltRad: tiltRad,
            headYawRad: yawRad,
            material: mat,
          }),
        );
      }
    }
  }
}

function buildRoseStem(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const style = roseStyleOf(name, col);
  const r = clamp(style.open ? 48 : 38, 32, 54);
  const stemMat = matStem(DARK_STEM);
  const leafMat = matLeaf(DARK_LEAF, true);
  const sepalMat = matLeaf("#3A6E34", false);

  if (style.stemless) {
    // 175 כותרות ורדים — cut stemless rose head resting on floor
    addCalyxSepals(parts, vec3(0, 0, r * 0.32), r * 0.8, 5, sepalMat, 0.2, 0, 75);
    addRoseHead(parts, vec3(0, 0, r * 0.26), r * 1.05, { ...style, open: true }, seed, 0.22, 0);
    return parts;
  }

  const headBaseZ = Math.max(80, H - r * 0.95);
  const bend = Math.min(26, H * 0.04);
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, bend * 0.35, headBaseZ), 4.2, 3.0, vec3(bend * 0.4, bend * 0.5, 0), stemMat, 8, 16);
  // Grounded cylinder base collar (ensures zero gap at z=0 and satisfies single-stem cylinder invariant)
  parts.push({ shape: "cylinder", rTop: 4.1, rBottom: 4.4, h: Math.min(35, H * 0.08), at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(stem.part);

  // Small reddish-brown rose thorns along stem
  const thornMat = matStem("#7A3E36");
  const nThorns = Math.max(3, Math.floor(H / 120));
  for (let i = 0; i < nThorns; i++) {
    const t = 0.18 + (i / nThorns) * 0.65;
    const p = stem.at(t);
    const az = i * GOLDEN;
    parts.push({
      shape: "cylinder",
      rTop: 0.3,
      rBottom: 1.8,
      h: 7,
      at: { x: p.x + Math.cos(az) * 2.5, y: p.y + Math.sin(az) * 2.5, z: p.z },
      rotDeg: (az * 180) / Math.PI - 90,
      tiltDeg: 105,
      segments: 5,
      material: thornMat,
    });
  }

  // Compound rose leaves along upper 2/3 of stem
  const leafLevels = H >= 700 ? [0.32, 0.52, 0.70, 0.84] : [0.36, 0.60, 0.80];
  leafLevels.forEach((t, i) => {
    const p = stem.at(t);
    const az = i * 2.2 + 0.5;
    addCompoundRoseLeaf(parts, p, az, 0.95 + (1 - t) * 0.25, leafMat, stemMat, i === leafLevels.length - 1 ? 3 : 5);
  });

  const top = stem.at(1);
  addCalyxSepals(parts, top, r, 5, sepalMat, 0.16, 0, 65);
  addRoseHead(parts, top, r, style, seed, 0.16, 0);
  return parts;
}

function buildSprayRoseStem(H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);
  const stemMat = matStem(DARK_STEM);
  const leafMat = matLeaf(DARK_LEAF, true);
  const sepalMat = matLeaf("#3A6E34", false);
  const style: RoseStyle = {
    open: false,
    heartCol: shadeHex(col, 0.8),
    midCol: col,
    outerCol: shadeHex(col, 1.12),
  };

  const forkZ = H * 0.66;
  const main = curvedTube(vec3(0, 0, 0), vec3(0, 8, forkZ), 4.0, 2.8, vec3(6, 5, 0), stemMat, 8, 12);
  parts.push({ shape: "cylinder", rTop: 4.0, rBottom: 4.2, h: 30, at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(main.part);

  // Compound foliage on main stem
  for (const [t, az] of [[0.34, 0.4], [0.54, 2.6], [0.72, 4.7]] as const) {
    addCompoundRoseLeaf(parts, main.at(t), az, 0.88, leafMat, stemMat, 5);
  }

  // 5–6 branching lateral pedicels carrying miniature roses + 2 buds
  const fork = main.at(1);
  const heads: [number, number, number, number, boolean][] = [
    // [az, reach, topZ, r, isBud]
    [0.2, 10, H - 24, 24, false],
    [1.1, 56, H - 42, 22, false],
    [2.4, 62, H - 56, 21, false],
    [3.7, 52, H - 48, 22, false],
    [5.0, 58, H - 62, 20, false],
    [0.6, 44, H - 78, 13, true],
    [4.2, 48, H - 84, 12, true],
  ];
  heads.forEach(([az, reach, topZ, r, isBud], idx) => {
    const start = main.at(clamp(0.76 + (idx % 3) * 0.08, 0.72, 1));
    const tip = vec3(fork.x + Math.cos(az) * reach, fork.y + Math.sin(az) * reach, topZ);
    const ped = curvedTube(start, tip, 2.0, 1.4, vec3(Math.cos(az) * reach * 0.25, Math.sin(az) * reach * 0.25, 16), stemMat, 6, 8);
    parts.push(ped.part);
    if (idx < 4) addCompoundRoseLeaf(parts, ped.at(0.45), az + 0.6, 0.55, leafMat, stemMat, 3);
    addCalyxSepals(parts, tip, r, 5, sepalMat, 0.25, az - Math.PI / 2, 55);
    if (isBud) {
      parts.push({
        shape: "lathe",
        profile: [
          { r: 0, z: 0 },
          { r: r * 0.55, z: r * 0.4 },
          { r: r * 0.42, z: r * 1.1 },
          { r: 0, z: r * 1.55 },
        ],
        at: tip,
        segments: 10,
        material: matPetal(style.heartCol),
      });
    } else {
      addRoseHead(parts, tip, r, { ...style, open: idx % 2 === 0 }, seed + idx * 17 + Math.round(rnd() * 9), 0.28, az - Math.PI / 2);
    }
  });
  return parts;
}

// ── LISIANTHUS (14 products: 80cm stems, bala, kitumim short-cut) ───────────────────────────────

function buildLisianthusStem(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);
  const shortCut = name.includes("קיטומים");
  const picotee = name.includes("סגול-לבן") || name.includes("לבן-סגול");
  const stemMat = matStem(GLAUCOUS_STEM);
  const leafMat = matLeaf("#5C856E", false);
  const basePetalCol = picotee ? "#FFFFFF" : col;
  const rimPetalCol = picotee ? "#5B2B96" : shadeHex(col, 1.12);
  const throatCol = picotee ? "#DCE4A8" : shadeHex(col, 0.68);
  const budMat = matPetal("#B8D29A");

  const forkZ = H * (shortCut ? 0.35 : 0.55);
  const main = curvedTube(vec3(0, 0, 0), vec3(0, 6, forkZ), 3.4, 2.4, vec3(4, 4, 0), stemMat, 7, 10);
  parts.push({ shape: "cylinder", rTop: 3.4, rBottom: 3.6, h: 25, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  parts.push(main.part);

  // Opposite glaucous oval leaves along stem
  const nPairs = shortCut ? 2 : 4;
  for (let i = 0; i < nPairs; i++) {
    const t = 0.24 + (i / nPairs) * 0.68;
    const p = main.at(t);
    const baseAz = (i % 2) * (Math.PI / 2) + 0.3;
    for (const side of [0, Math.PI]) {
      parts.push(
        sculptedLeaf({
          origin: p,
          az: baseAz + side,
          len: 52,
          wid: 26,
          liftDeg: 38,
          droopDeg: 26,
          foldDeg: 22,
          pointed: 0.45,
          material: leafMat,
        }),
      );
    }
  }

  // Branching spray of 4–5 ruffled double cup blooms + 3 twisted pointed buds
  const bloomSpots: [number, number, number, number][] = shortCut
    ? [
        [0.4, 14, H - 22, 34],
        [1.9, 44, H - 30, 32],
        [3.4, 42, H - 34, 31],
        [5.0, 46, H - 28, 33],
        [2.7, 28, H - 48, 28],
      ]
    : [
        [0.2, 12, H - 26, 36],
        [1.5, 58, H - 62, 34],
        [3.0, 62, H - 86, 32],
        [4.6, 54, H - 52, 34],
      ];

  const addLisianthusBloom = (pos: Vec3, r: number, az: number, s: number) => {
    addCalyxSepals(parts, pos, r * 0.65, 5, leafMat, 0.25, az - Math.PI / 2, 35);
    // Yellow-green stamen cluster inside throat
    parts.push({ shape: "sphere", r: r * 0.14, at: { x: pos.x, y: pos.y, z: pos.z + r * 0.22 }, segments: 7, material: matPetal("#E2D45A") });
    const innerM = matPetal(throatCol);
    const midM = matPetal(basePetalCol);
    const outerM = matPetal(rimPetalCol);
    const tiers: [number, number, number, number, number, MaterialRef][] = [
      [5, 0.12, 0.72, 0.62, 0.28, innerM],
      [6, 0.22, 0.90, 0.76, 0.56, midM],
      [6, 0.30, 1.02, 0.84, 0.88, outerM],
    ];
    let k = 0;
    for (const [n, br, len, wid, op, mat] of tiers) {
      for (let i = 0; i < n; i++) {
        parts.push(
          sculptedPetal({
            origin: pos,
            az: k * GOLDEN + s,
            baseR: r * br,
            len: r * len,
            wid: r * wid,
            openRad: op,
            curlRad: 0.32,
            cup: 0.52,
            wave: 0.35, // heavily ruffled papery edges!
            twist: 0.18,
            pointed: 0.08,
            rows: 4,
            cols: 5,
            headTiltRad: 0.32,
            headYawRad: az - Math.PI / 2,
            material: mat,
          }),
        );
        k++;
      }
    }
  };

  bloomSpots.forEach(([az, reach, z, r], i) => {
    const start = main.at(clamp(0.68 + (i % 3) * 0.12, 0.65, 1));
    const tip = vec3(Math.cos(az) * reach, Math.sin(az) * reach, z);
    parts.push(curvedTube(start, tip, 1.8, 1.3, vec3(Math.cos(az) * reach * 0.3, Math.sin(az) * reach * 0.3, 18), stemMat, 6, 8).part);
    addLisianthusBloom(tip, r, az, i * 0.7 + rnd());
  });

  // 3 long spiral-twisted pointed buds
  const buds: [number, number, number][] = [
    [0.8, 52, H - 18],
    [2.3, 66, H - 36],
    [5.4, 58, H - 44],
  ];
  for (const [az, reach, z] of buds) {
    const start = main.at(0.85);
    const tip = vec3(Math.cos(az) * reach, Math.sin(az) * reach, z);
    parts.push(curvedTube(start, tip, 1.4, 1.0, vec3(Math.cos(az) * 14, Math.sin(az) * 14, 12), stemMat, 5, 7).part);
    parts.push({
      shape: "lathe",
      profile: [
        { r: 0, z: 0 },
        { r: 5.5, z: 8 },
        { r: 7.5, z: 18 },
        { r: 4.2, z: 32 },
        { r: 0, z: 42 },
      ],
      at: tip,
      segments: 10,
      material: budMat,
    });
  }
  return parts;
}

// ── LILIES (9 products: Oriental, Double Oriental, Yellow, Asiatic, Japanese Closed Buds, Open) ─

function addLilyBloom(
  parts: Part[],
  origin: Vec3,
  r: number,
  col: string,
  yawRad: number,
  tiltRad: number,
  opts: { double?: boolean; throatCol?: string; anthers?: boolean; deepTrumpet?: boolean } = {},
): void {
  const tepalMat = matPetal(col);
  const innerMat = matPetal(opts.throatCol ? mixHex(col, opts.throatCol, 0.32) : shadeHex(col, 0.92));
  const nOuter = 6;
  const openBase = opts.deepTrumpet ? 0.32 : 0.62;
  const curlBase = opts.deepTrumpet ? 0.85 : 1.05;

  // Green trumpet base tube
  parts.push({
    shape: "lathe",
    profile: [
      { r: 3.5, z: -14 },
      { r: 6.5, z: 0 },
      { r: 10, z: 14 },
    ],
    at: origin,
    segments: 10,
    material: matPetal(opts.throatCol ?? "#8CB84E"),
  });

  // Main 6 broad wavy recurved tepals
  for (let i = 0; i < nOuter; i++) {
    const az = (i * TAU) / nOuter + (i % 2) * 0.04;
    parts.push(
      sculptedPetal({
        origin,
        az,
        baseR: 5,
        len: r * 1.15,
        wid: r * (i % 2 === 0 ? 0.44 : 0.36),
        openRad: openBase + (i % 2) * 0.08,
        curlRad: curlBase,
        cup: 0.22,
        wave: 0.16,
        pointed: 0.72,
        rows: 6,
        cols: 4,
        headTiltRad: tiltRad,
        headYawRad: yawRad,
        material: i % 2 === 0 ? tepalMat : innerMat,
      }),
    );
  }

  // Double Oriental lily: 2 extra full inner layers of broad wavy tepals (16+ total tepals)
  if (opts.double) {
    for (let layer = 0; layer < 2; layer++) {
      const n = 6;
      for (let i = 0; i < n; i++) {
        const az = (i * TAU) / n + 0.32 + layer * 0.52;
        parts.push(
          sculptedPetal({
            origin,
            az,
            baseR: 4,
            len: r * (0.88 - layer * 0.22),
            wid: r * (0.40 - layer * 0.06),
            openRad: 0.42 - layer * 0.16,
            curlRad: 0.65 - layer * 0.25,
            cup: 0.35,
            wave: 0.22,
            pointed: 0.6,
            rows: 5,
            cols: 4,
            headTiltRad: tiltRad,
            headYawRad: yawRad,
            material: layer === 0 ? tepalMat : innerMat,
          }),
        );
      }
    }
  } else {
    // 6 curved green filaments + reddish-brown anthers + club pistil
    const filMat = matStem("#8AB456");
    const anthMat = matStem("#7A2B16");
    for (let i = 0; i < 6; i++) {
      const az = (i * TAU) / 6 + 0.2;
      const tipLocal = orientVec(vec3(Math.cos(az) * r * 0.22, Math.sin(az) * r * 0.22, r * 0.62), yawRad, tiltRad);
      const midLocal = orientVec(vec3(Math.cos(az) * r * 0.12, Math.sin(az) * r * 0.12, r * 0.32), yawRad, tiltRad);
      const tip = add3(origin, tipLocal);
      parts.push({
        shape: "tube",
        points: [origin, add3(origin, midLocal), tip],
        r: 1.0,
        radialSegments: 5,
        tubularSegments: 6,
        at: vec3(0, 0, 0),
        material: filMat,
      });
      if (opts.anthers !== false) {
        parts.push({ shape: "cylinder", rTop: 2.2, rBottom: 2.2, h: 12, at: tip, rotDeg: (az * 180) / Math.PI, tiltDeg: 70, segments: 6, material: anthMat });
      }
    }
  }
}

function addLilyBud(parts: Part[], base: Vec3, len: number, r: number, col: string, yawRad: number, tiltRad: number): void {
  const pts: Vec3[] = [];
  const radii: number[] = [];
  const prof: [number, number][] = [
    [0, 2.5],
    [0.2, r * 0.72],
    [0.52, r],
    [0.82, r * 0.62],
    [1, 1.2],
  ];
  for (const [t, rad] of prof) {
    const p = orientVec(vec3(0, 0, len * t), yawRad, tiltRad);
    pts.push(add3(base, p));
    radii.push(rad);
  }
  parts.push({
    shape: "tube",
    points: pts,
    r,
    radii,
    radialSegments: 9,
    tubularSegments: 12,
    at: vec3(0, 0, 0),
    material: matPetal(col, "satin"),
  });
}

function buildLilyStem(name: string, H: number, col: string): Part[] {
  const parts: Part[] = [];
  const isJapanese = name.includes("יפני");
  const isDouble = name.includes("כפול");
  const isCleanOpen = name.includes("שושן פתוח");
  const isSingleBud = isJapanese && name.includes("בודד");
  const isTwoBuds = isJapanese && name.includes("שני");
  const stemMat = matStem(FRESH_STEM);
  const leafMat = matLeaf(DARK_LEAF, true);

  const topZ = H * (isJapanese ? 0.72 : 0.76);
  const main = curvedTube(vec3(0, 0, 0), vec3(0, 8, topZ), 5.2, 3.8, vec3(4, 6, 0), stemMat, 8, 14);
  parts.push({ shape: "cylinder", rTop: 5.2, rBottom: 5.5, h: 30, at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(main.part);

  // Spiralling whorls of glossy lance-shaped lily leaves along stem
  const nLeaves = Math.max(9, Math.round(H / 48));
  for (let i = 0; i < nLeaves; i++) {
    const t = 0.22 + (i / nLeaves) * 0.72;
    const p = main.at(t);
    const az = i * GOLDEN;
    parts.push(
      sculptedLeaf({
        origin: p,
        az,
        len: 85 + (1 - t) * 28,
        wid: isJapanese ? 28 : 22,
        liftDeg: 40,
        droopDeg: 42,
        foldDeg: 18,
        pointed: 0.8,
        material: leafMat,
      }),
    );
  }

  const crown = main.at(1);
  if (isJapanese) {
    // Closed lime-green longiflorum trumpet buds (exact count: 1, 2, or 4!)
    const budSpecs: [number, number, number, number][] = isSingleBud
      ? [[0, 12, H - 10, 0.32]]
      : isTwoBuds
        ? [
            [-0.5, 36, H - 12, 0.55],
            [2.6, 36, H - 24, 0.55],
          ]
        : [
            [0.1, 28, H - 10, 0.48],
            [1.7, 46, H - 24, 0.65],
            [3.2, 42, H - 30, 0.62],
            [4.8, 44, H - 20, 0.60],
          ];
    for (const [az, reach, tipZ, tilt] of budSpecs) {
      const pedEnd = vec3(crown.x + Math.cos(az) * reach * 0.65, crown.y + Math.sin(az) * reach * 0.65, tipZ - 95);
      parts.push(curvedTube(crown, pedEnd, 2.8, 2.2, vec3(Math.cos(az) * 10, Math.sin(az) * 10, 14), stemMat, 6, 8).part);
      addLilyBud(parts, pedEnd, 110, 13, "#90BA52", az - Math.PI / 2, tilt);
    }
    return parts;
  }

  // Open multi-bloom Oriental / Asiatic / Open White Longiflorum
  const bloomR = isCleanOpen ? 72 : 68;
  const openSpecs: [number, number, number, number][] = isCleanOpen
    ? [
        [0, 18, H - 62, 0.72],
        [2.2, 40, H - 82, 0.82],
      ]
    : [
        [0.15, 22, H - 72, 0.68],
        [2.3, 46, H - 96, 0.85],
        [4.4, 42, H - 108, 0.82],
      ];
  for (const [az, reach, bz, tilt] of openSpecs) {
    const pedEnd = vec3(crown.x + Math.cos(az) * reach, crown.y + Math.sin(az) * reach, bz);
    parts.push(curvedTube(crown, pedEnd, 2.8, 2.2, vec3(Math.cos(az) * 12, Math.sin(az) * 12, 12), stemMat, 6, 8).part);
    addLilyBloom(parts, pedEnd, bloomR, col, az - Math.PI / 2, tilt, {
      double: isDouble,
      throatCol: "#A2C854",
      anthers: !isCleanOpen,
      deepTrumpet: isCleanOpen,
    });
  }
  // 2 long unopened buds rising at the very apex
  for (const [az, reach, bz] of [
    [1.1, 24, H - 78],
    [3.5, 28, H - 88],
  ] as const) {
    const pedEnd = vec3(crown.x + Math.cos(az) * reach, crown.y + Math.sin(az) * reach, bz);
    parts.push(curvedTube(crown, pedEnd, 2.2, 1.8, vec3(Math.cos(az) * 8, Math.sin(az) * 8, 12), stemMat, 6, 7).part);
    addLilyBud(parts, pedEnd, 82, 11, mixHex("#8AB450", col, 0.25), az - Math.PI / 2, 0.35);
  }
  return parts;
}

// ── ORCHIDS (6 products: Phalaenopsis, Dendrobium, Vanda, Cymbidium, Mini Cymbidium) ────────────

function addOrchidFlower(
  parts: Part[],
  origin: Vec3,
  r: number,
  col: string,
  lipCol: string,
  style: "phalaenopsis" | "dendrobium" | "vanda" | "cymbidium",
  yawRad: number,
  tiltRad: number,
): void {
  const petalM = matPetal(col);
  const sepalM = matPetal(shadeHex(col, 0.96));
  const lipM = matPetal(lipCol);
  const wingW = style === "phalaenopsis" ? 0.95 : style === "vanda" ? 0.85 : style === "dendrobium" ? 0.56 : 0.42;
  const sepalW = style === "phalaenopsis" ? 0.58 : style === "vanda" ? 0.78 : style === "dendrobium" ? 0.44 : 0.36;
  const pointed = style === "dendrobium" || style === "cymbidium" ? 0.75 : 0.1;

  // 3 sepals (top, lower-left, lower-right)
  for (const az of [Math.PI / 2, (7 * Math.PI) / 6, (11 * Math.PI) / 6]) {
    parts.push(
      sculptedPetal({
        origin,
        az,
        baseR: r * 0.06,
        len: r * (style === "cymbidium" ? 1.05 : 0.9),
        wid: r * sepalW,
        openRad: 1.44,
        curlRad: 0.08,
        cup: 0.14,
        pointed,
        rows: 3,
        cols: 3,
        headTiltRad: tiltRad,
        headYawRad: yawRad,
        material: sepalM,
      }),
    );
  }
  // 2 broad lateral moth-wings (petals)
  for (const az of [Math.PI / 10, (9 * Math.PI) / 10]) {
    parts.push(
      sculptedPetal({
        origin,
        az,
        baseR: r * 0.06,
        len: r * (style === "phalaenopsis" ? 1.02 : 0.92),
        wid: r * wingW,
        openRad: 1.38,
        curlRad: 0.06,
        cup: 0.16,
        pointed: style === "phalaenopsis" || style === "vanda" ? 0.05 : 0.65,
        rows: 4,
        cols: 4,
        headTiltRad: tiltRad,
        headYawRad: yawRad,
        material: petalM,
      }),
    );
  }
  // Prominent forward-cupped lip (labellum) + bright yellow throat column
  parts.push(
    sculptedPetal({
      origin,
      az: (3 * Math.PI) / 2,
      baseR: r * 0.04,
      len: r * (style === "cymbidium" ? 0.72 : 0.54),
      wid: r * (style === "cymbidium" ? 0.56 : 0.44),
      openRad: 0.92,
      curlRad: 0.48,
      cup: 0.85,
      pointed: 0.25,
      rows: 4,
      cols: 3,
      headTiltRad: tiltRad,
      headYawRad: yawRad,
      material: lipM,
    }),
  );
  parts.push({ shape: "sphere", r: r * 0.12, at: origin, segments: 6, material: matPetal("#F4D03F") });
}

function buildOrchidStem(name: string, H: number, col: string): Part[] {
  const parts: Part[] = [];
  const style: "phalaenopsis" | "dendrobium" | "vanda" | "cymbidium" = name.includes("וונדה")
    ? "vanda"
    : name.includes("דנדרוביום")
      ? "dendrobium"
      : name.includes("צימבידיום")
        ? "cymbidium"
        : "phalaenopsis";
  const isMini = name.includes("מיני");
  const stemMat = matStem(FRESH_STEM);

  // Gracefully arching orchid spike (stronger cascade arch for Phalaenopsis, upright for Vanda/Cymbidium)
  const archFwd = style === "phalaenopsis" ? H * 0.42 : style === "dendrobium" ? H * 0.18 : H * 0.10;
  const tipDrop = style === "phalaenopsis" ? H * 0.72 : H * 0.98;
  const pts: Vec3[] = [
    vec3(0, 0, 0),
    vec3(0, archFwd * 0.05, H * 0.35),
    vec3(0, archFwd * 0.22, H * 0.72),
    vec3(0, archFwd * 0.55, H * 0.96),
    vec3(0, archFwd * 0.84, style === "phalaenopsis" ? H * 0.88 : H * 0.98),
    vec3(0, archFwd, tipDrop),
  ];
  parts.push({ shape: "cylinder", rTop: 3.8, rBottom: 4.2, h: 30, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  parts.push({
    shape: "tube",
    points: pts,
    r: 3.4,
    radii: [4.0, 3.6, 3.2, 2.7, 2.1, 1.5],
    radialSegments: 7,
    tubularSegments: 22,
    at: vec3(0, 0, 0),
    material: stemMat,
  });

  // Interpolate smoothly along pts
  const sample = (t: number): Vec3 => {
    const f = clamp(t, 0, 1) * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(f));
    const u = f - i;
    return {
      x: pts[i].x + (pts[i + 1].x - pts[i].x) * u,
      y: pts[i].y + (pts[i + 1].y - pts[i].y) * u,
      z: pts[i].z + (pts[i + 1].z - pts[i].z) * u,
    };
  };

  const count = style === "phalaenopsis" ? 9 : style === "dendrobium" ? 13 : style === "vanda" ? 8 : isMini ? 11 : 8;
  const baseR = style === "phalaenopsis" ? 48 : style === "vanda" ? 46 : style === "dendrobium" ? 30 : isMini ? 28 : 44;
  const lipCol =
    style === "phalaenopsis"
      ? "#F2CF3A"
      : style === "vanda"
        ? shadeHex(col, 0.55)
        : style === "dendrobium"
          ? "#FAF5F8"
          : "#8E1A3C";

  for (let i = 0; i < count; i++) {
    const u = i / Math.max(1, count - 1);
    const t = (style === "vanda" ? 0.58 : 0.36) + u * (style === "vanda" ? 0.38 : 0.56);
    const anchor = sample(t);
    const side = i % 2 === 0 ? 1 : -1;
    const pedOff = vec3(side * (baseR * 0.45), baseR * 0.45, style === "phalaenopsis" ? -4 : 6);
    const flPos = add3(anchor, pedOff);
    parts.push({
      shape: "tube",
      points: [anchor, flPos],
      r: 1.5,
      radialSegments: 5,
      tubularSegments: 4,
      at: vec3(0, 0, 0),
      material: stemMat,
    });
    const r = baseR * (1 - u * 0.18);
    // Face forward toward +y and slightly outward to its side
    addOrchidFlower(parts, flPos, r, col, lipCol, style, side * 0.32, 1.32);
  }

  // 2 small rounded unopened buds at the drooping tip
  for (const [tb, rb] of [
    [0.95, 9],
    [1.0, 6.5],
  ] as const) {
    const bp = sample(tb);
    parts.push({ shape: "sphere", r: rb, at: add3(bp, vec3(0, 8, -4)), segments: 8, material: matPetal(mixHex(col, "#A8C678", 0.35)) });
  }
  return parts;
}

// ── ANTHURIUM (4 products: standard, small, burgundy, mini burgundy) ────────────────────────────

function buildAnthuriumStem(name: string, H: number, col: string): Part[] {
  const parts: Part[] = [];
  const isSmall = name.includes("קטן") || name.includes("מיני");
  const r = isSmall ? 46 : 74;
  const stemCol = name.includes("בורדו") ? "#3E342A" : DARK_STEM;
  const stemMat = matStem(stemCol);
  const spatheMat = matGloss(col);

  const topZ = H - r * 0.55;
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 12, topZ), 4.2, 3.2, vec3(5, 8, 0), stemMat, 8, 14);
  parts.push({ shape: "cylinder", rTop: 4.2, rBottom: 4.5, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(stem.part);

  const origin = stem.at(1);
  // Build true waxy heart-shaped concave Anthurium spathe as a smooth 11×9 parametric sheet grid
  // tilted ~48° toward +y so the glossy heart faces the viewer cleanly!
  const tilt = 0.85;
  const R = 10;
  const C = 11;
  const grid: Vec3[][] = [];
  for (let i = 0; i < R; i++) {
    const v = i / (R - 1); // 0 = basal notch/lobes, 1 = pointed tip
    const row: Vec3[] = [];
    for (let j = 0; j < C; j++) {
      const u = (j / (C - 1)) * 2 - 1; // -1 .. +1 across width
      const au = Math.abs(u);
      // Heart silhouette: broad twin basal lobes arching below origin, narrowing to pointed apex
      const lobeDip = -r * 0.34 * Math.sin(au * Math.PI) * (1 - v) * (1 - v);
      const halfW = r * (0.98 * Math.pow(Math.sin(Math.PI * clamp(0.12 + 0.86 * v, 0.02, 0.99)), 0.65) + 0.25 * (1 - v) * Math.sin(au * Math.PI));
      const x = u * halfW;
      const yAlong = -r * 0.12 + v * r * 1.48 + lobeDip;
      // Subtle glossy quilted vein undulation + gentle bowl concavity
      const bowl = -r * 0.14 * (1 - u * u) * Math.sin(v * Math.PI) + Math.sin(v * Math.PI * 5) * Math.sin(au * Math.PI) * 2.2;
      const local = orientVec({ x, y: yAlong, z: bowl }, 0, -tilt);
      row.push(add3(origin, local));
    }
    grid.push(row);
  }
  parts.push({ shape: "sheet", rows: grid, at: vec3(0, 0, 0), material: spatheMat });

  // Protruding cream-yellow (or greenish-tipped) tapered finger-like spadix angling forward out of cleft
  const spadixLen = r * 0.92;
  const spadixPts: Vec3[] = [];
  const spadixR: number[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const local = orientVec(vec3(0, r * 0.06 + t * spadixLen * 0.22, t * spadixLen + Math.sin(t * Math.PI) * 5), 0, 0.55);
    spadixPts.push(add3(origin, local));
    spadixR.push(Math.max(2.6, (isSmall ? 4.2 : 5.6) * (1 - t * 0.35)));
  }
  parts.push({
    shape: "tube",
    points: spadixPts,
    r: 4.5,
    radii: spadixR,
    radialSegments: 8,
    tubularSegments: 12,
    at: vec3(0, 0, 0),
    material: matPetal("#F4E69A", "satin"),
  });
  return parts;
}

// ── CALLA LILY (3 products: coloured, white import, coloured import) ────────────────────────────

function buildCallaStem(H: number, col: string): Part[] {
  const parts: Part[] = [];
  const stemMat = matStem("#5D8E46");
  const r = 42;
  const funnelH = 115;
  const topZ = Math.max(120, H - funnelH * 0.85);
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 10, topZ), 5.8, 4.6, vec3(4, 6, 0), stemMat, 8, 14);
  parts.push({ shape: "cylinder", rTop: 5.8, rBottom: 6.2, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(stem.part);

  const base = stem.at(1);
  // Sculpted continuous helical funnel spathe (10 rows × 17 cols wrapping 390° around spadix)
  const rows = 10;
  const cols = 17;
  const grid: Vec3[][] = [];
  for (let i = 0; i < rows; i++) {
    const v = i / (rows - 1); // 0 = base wrapping stem, 1 = upper flared rim
    const row: Vec3[] = [];
    for (let j = 0; j < cols; j++) {
      const u = j / (cols - 1); // 0..1 around the spiral wrap
      const theta = -Math.PI * 0.65 + u * TAU * 1.06; // slight overlap at the seam
      // Back side (+y/-y) rises high to a graceful pointed lip; front side dips cleanly lower
      const lipHeight = 0.52 + 0.48 * Math.pow(Math.sin(u * Math.PI), 1.3);
      const zLocal = v * funnelH * lipHeight;
      // Tight cone at bottom flaring gracefully outward with rolled-back lip at the top
      const flare = 5 + r * (0.12 + 0.88 * Math.pow(v, 1.35)) * (0.72 + 0.35 * Math.sin(u * Math.PI));
      const lipRoll = v > 0.72 ? Math.pow((v - 0.72) / 0.28, 2) * 16 * Math.sin(u * Math.PI) : 0;
      const rad = flare + lipRoll + u * 2.2; // slight spiral offset so overlap never z-fights
      const x = Math.cos(theta) * rad;
      const y = Math.sin(theta) * rad;
      // Tip curls slightly back at very top
      const zCurl = v > 0.8 ? -Math.pow((v - 0.8) / 0.2, 2) * 14 * Math.pow(Math.sin(u * Math.PI), 2) : 0;
      const p = orientVec({ x, y, z: zLocal + zCurl }, 0, 0.24);
      row.push(add3(base, p));
    }
    grid.push(row);
  }
  parts.push({ shape: "sheet", rows: grid, at: vec3(0, 0, 0), material: matPetal(col, "satin") });

  // Bright golden-yellow/orange cylindrical spadix standing inside the funnel
  const spTop = add3(base, orientVec(vec3(0, 2, funnelH * 0.62), 0, 0.24));
  parts.push(curvedTube(add3(base, vec3(0, 0, 8)), spTop, 4.2, 3.0, vec3(0, 4, 0), matPetal("#F4BE24"), 8, 8).part);
  return parts;
}

// ── TULIP (255 צבעוני יבוא) ──────────────────────────────────────────────────────────────────────

function buildTulipStem(H: number, col: string): Part[] {
  const parts: Part[] = [];
  const stemMat = matStem("#6A9E52");
  const leafMat = matLeaf("#5D8E58", true);
  const cupH = 68;
  const topZ = H - cupH * 0.82;
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 12, topZ), 4.6, 3.8, vec3(4, 10, 0), stemMat, 8, 14);
  parts.push({ shape: "cylinder", rTop: 4.6, rBottom: 4.8, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(stem.part);

  // 2–3 broad pale blue-green lance leaves rising from base and hugging the stem
  for (const [az, len, lift] of [
    [0.5, H * 0.68, 76],
    [3.5, H * 0.56, 72],
    [5.2, H * 0.44, 68],
  ] as const) {
    parts.push(
      sculptedLeaf({
        origin: vec3(Math.cos(az) * 3, Math.sin(az) * 3, 18),
        az,
        len,
        wid: 46,
        liftDeg: lift,
        droopDeg: 32,
        foldDeg: 28,
        pointed: 0.75,
        material: leafMat,
        rows: 6,
      }),
    );
  }

  // Smooth egg-shaped 6-petal closed tulip cup (3 inner + 3 outer overlapping cupped petals)
  const top = stem.at(1);
  const innerM = matPetal(shadeHex(col, 0.88), "satin");
  const outerM = matPetal(col, "satin");
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < 3; i++) {
      const az = (i * TAU) / 3 + ring * (Math.PI / 3);
      parts.push(
        sculptedPetal({
          origin: top,
          az,
          baseR: 6 + ring * 2.5,
          len: cupH * (0.96 + ring * 0.05),
          wid: 36 + ring * 4,
          openRad: 0.28 + ring * 0.06,
          curlRad: -0.34 + ring * 0.04, // curves smoothly inward into an egg cup!
          cup: 0.78,
          pointed: 0.25,
          rows: 6,
          cols: 5,
          headTiltRad: 0.14,
          material: ring === 0 ? innerM : outerM,
        }),
      );
    }
  }
  return parts;
}

// ── SUNFLOWER (160 large, 161 small) ────────────────────────────────────────────────────────────

function buildSunflowerStem(name: string, H: number, col: string): Part[] {
  const parts: Part[] = [];
  const isSmall = name.includes("קטן");
  const r = isSmall ? 58 : 88;
  const stemMat = matStem("#4A7235");
  const leafMat = matLeaf("#3A682C", false);
  const petalCol = isGreenish(col) ? "#F5C41C" : col;
  const petalMat1 = matPetal(petalCol);
  const petalMat2 = matPetal(shadeHex(petalCol, 0.9));
  const discMat = matMatte("#2D1C10");
  const innerRingMat = matMatte("#4E3214");

  const headZ = H - r * 0.78;
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 18, headZ), isSmall ? 6.5 : 8.5, isSmall ? 5.2 : 7.0, vec3(6, 12, 0), stemMat, 9, 16);
  parts.push({ shape: "cylinder", rTop: isSmall ? 6.5 : 8.5, rBottom: isSmall ? 7 : 9, h: 30, at: vec3(0, 0, 0), segments: 9, material: stemMat });
  parts.push(stem.part);

  // 3 broad heart-shaped rough dark-green leaves along stem
  for (const [t, az, sc] of [
    [0.34, 0.7, 1.05],
    [0.56, 2.9, 0.95],
    [0.74, 4.9, 0.82],
  ] as const) {
    const p = stem.at(t);
    const petEnd = vec3(p.x + Math.cos(az) * 34 * sc, p.y + Math.sin(az) * 34 * sc, p.z + 10);
    parts.push(curvedTube(p, petEnd, 2.8, 2.0, vec3(0, 0, 6), stemMat, 5, 6).part);
    parts.push(
      sculptedLeaf({
        origin: petEnd,
        az,
        len: (isSmall ? 85 : 115) * sc,
        wid: (isSmall ? 68 : 92) * sc,
        liftDeg: 18,
        droopDeg: 48,
        foldDeg: 16,
        pointed: 0.65,
        material: leafMat,
      }),
    );
  }

  // Sunflower head nodding FORWARD (~68° tilt toward +y!) so face is dramatically visible from eye-level!
  const center = add3(stem.at(1), vec3(0, r * 0.18, 0));
  const tiltRad = 1.18; // ~68° forward!
  const discR = r * 0.44;

  // Textured velvety dark-brown disc + green involucre backing
  const discOrigin = add3(center, orientVec(vec3(0, 0, 2), 0, tiltRad));
  parts.push({
    shape: "cylinder",
    rTop: discR,
    rBottom: discR * 0.86,
    h: 16,
    at: add3(center, orientVec(vec3(0, 0, -14), 0, tiltRad)),
    tiltDeg: (tiltRad * 180) / Math.PI,
    segments: 18,
    material: leafMat,
  });
  parts.push({
    shape: "cylinder",
    rTop: discR * 0.96,
    rBottom: discR,
    h: 10,
    at: discOrigin,
    tiltDeg: (tiltRad * 180) / Math.PI,
    segments: 20,
    material: discMat,
  });
  // Golden-amber floret ring around dark center disc
  for (let i = 0; i < 16; i++) {
    const az = (i * TAU) / 16;
    const bp = add3(center, orientVec(vec3(Math.cos(az) * discR * 0.82, Math.sin(az) * discR * 0.82, 10), 0, tiltRad));
    parts.push({ shape: "sphere", r: discR * 0.14, at: bp, segments: 6, material: innerRingMat });
  }

  // Two staggered dense overlapping rings of 30 broad pointed golden-yellow ray petals!
  for (let ring = 0; ring < 2; ring++) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const az = (i * TAU) / n + ring * (Math.PI / n);
      parts.push(
        sculptedPetal({
          origin: center,
          az,
          baseR: discR * 0.88,
          len: r * (0.64 + ring * 0.06),
          wid: r * 0.24,
          openRad: 1.38 + ring * 0.10,
          curlRad: 0.14,
          cup: 0.15,
          pointed: 0.78,
          rows: 4,
          cols: 3,
          headTiltRad: tiltRad,
          material: ring === 0 ? petalMat1 : petalMat2,
        }),
      );
    }
  }
  // Green pointed calyx bracts behind the petals
  for (let i = 0; i < 10; i++) {
    const az = (i * TAU) / 10;
    parts.push(
      sculptedPetal({
        origin: add3(center, orientVec(vec3(0, 0, -10), 0, tiltRad)),
        az,
        baseR: discR * 0.75,
        len: r * 0.42,
        wid: r * 0.22,
        openRad: 1.65,
        curlRad: 0.25,
        cup: 0.1,
        pointed: 0.9,
        rows: 3,
        cols: 3,
        headTiltRad: tiltRad,
        material: leafMat,
      }),
    );
  }
  return parts;
}

// ── GERBERA FAMILY (7 products: standard, mini, micro, spider, pompon, pasta, ball) ─────────────

function buildGerberaStem(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const isBall = name.includes("כדור");
  const isMini = name.includes("מיני");
  const isMicro = name.includes("מיקרו");
  const isSpider = name.includes("ספיידר");
  const isPompon = name.includes("פונפון");
  const isPasta = name.includes("פסטה");
  const r = isBall ? 22 : isMicro ? 26 : isMini ? 38 : 54;

  const stemMat = matStem("#5D8846");
  const headZ = H - r * 0.65;
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 12, headZ), isMicro ? 3.0 : 4.2, isMicro ? 2.4 : 3.4, vec3(3, 8, 0), stemMat, 8, 14);
  parts.push({ shape: "cylinder", rTop: 3.6, rBottom: 4.0, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(stem.part);

  const center = stem.at(1);
  if (isBall) {
    // 063 גרברה כדור — dense fuzzy spherical green pom-pom with burgundy tips
    parts.push({ shape: "blob", r: r * 0.82, at: add3(center, vec3(0, 0, r * 0.72)), seed, lumps: 14, rough: 0.14, detail: 2, material: matPetal("#62823A") });
    const bractMat = matPetal("#739240");
    const tipMat = matPetal("#68223A");
    for (let i = 0; i < 36; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 36);
      const theta = i * GOLDEN;
      const dir = vec3(Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), Math.cos(phi));
      const p0 = add3(add3(center, vec3(0, 0, r * 0.72)), scale3(dir, r * 0.65));
      const p1 = add3(add3(center, vec3(0, 0, r * 0.72)), scale3(dir, r * 1.08));
      parts.push({ shape: "tube", points: [p0, p1], r: 1.5, radii: [2.2, 0.8], radialSegments: 4, tubularSegments: 3, at: vec3(0, 0, 0), material: i % 3 === 0 ? tipMat : bractMat });
    }
    return parts;
  }

  const tiltRad = 0.72; // faces outward ~41° toward viewer!
  const discR = r * (isPompon ? 0.42 : 0.28);
  const discCol = isMicro ? "#1E1C1A" : "#3E341C";
  const petalM1 = matPetal(col);
  const petalM2 = matPetal(shadeHex(col, 0.92));

  // Green calyx backing + central disc
  parts.push({
    shape: "cylinder",
    rTop: discR * 1.15,
    rBottom: 4,
    h: 12,
    at: add3(center, orientVec(vec3(0, 0, -10), 0, tiltRad)),
    tiltDeg: (tiltRad * 180) / Math.PI,
    segments: 14,
    material: stemMat,
  });

  if (isPompon) {
    // Raised dense frilled central pompon cushion
    parts.push({ shape: "blob", r: discR * 1.05, at: add3(center, orientVec(vec3(0, 0, 8), 0, tiltRad)), seed, lumps: 14, rough: 0.16, squash: 0.7, detail: 2, material: matPetal(shadeHex(col, 0.85)) });
  } else {
    parts.push({
      shape: "cylinder",
      rTop: discR,
      rBottom: discR,
      h: 7,
      at: add3(center, orientVec(vec3(0, 0, 1), 0, tiltRad)),
      tiltDeg: (tiltRad * 180) / Math.PI,
      segments: 16,
      material: matMatte(discCol),
    });
  }

  // Dense multi-row petals per Gerbera subtype
  const rings = isSpider ? 3 : 2;
  const perRing = isSpider ? 18 : isPasta ? 16 : 16;
  for (let ring = 0; ring < rings; ring++) {
    for (let i = 0; i < perRing; i++) {
      const az = (i * TAU) / perRing + ring * (Math.PI / perRing);
      parts.push(
        sculptedPetal({
          origin: center,
          az,
          baseR: discR * 0.78,
          len: r * (isSpider ? 0.92 - ring * 0.12 : 0.76 + ring * 0.08),
          wid: r * (isSpider ? 0.08 : isPasta ? 0.12 : 0.21),
          openRad: (isSpider ? 1.15 : 1.32) + ring * 0.12,
          curlRad: isPasta ? 0.45 : isSpider ? 0.35 : 0.10,
          cup: isSpider ? 0.45 : 0.22,
          twist: isPasta ? 0.85 : isSpider ? 0.25 : 0.04,
          wave: isPasta ? 0.25 : 0,
          pointed: isSpider ? 0.95 : 0.35,
          rows: isPasta ? 5 : 4,
          cols: 3,
          headTiltRad: tiltRad,
          material: ring === 0 ? petalM1 : petalM2,
        }),
      );
    }
  }
  return parts;
}

// ── CHRYSANTHEMUM, DAHLIA, CHAMOMILE & CHINA ASTER ──────────────────────────────────────────────

function addFullMumHead(parts: Part[], center: Vec3, r: number, col: string, isDahlia: boolean, seed: number, tiltRad = 0.4): void {
  const rnd = rng(seed);
  const innerM = matPetal(shadeHex(col, 0.78));
  const midM = matPetal(col);
  const outerM = matPetal(shadeHex(col, 1.08));

  parts.push({ shape: "sphere", r: r * 0.32, at: center, segments: 10, material: innerM });
  const tiers: [number, number, number, number, number, number, MaterialRef][] = isDahlia
    ? [
        [7, 0.14, 0.48, 0.28, 0.24, -0.15, innerM],
        [10, 0.22, 0.65, 0.32, 0.54, 0.02, innerM],
        [12, 0.28, 0.82, 0.34, 0.88, 0.12, midM],
        [14, 0.34, 0.94, 0.35, 1.22, 0.16, outerM],
        [12, 0.36, 0.90, 0.34, 1.48, 0.12, outerM],
      ]
    : [
        [6, 0.12, 0.48, 0.26, 0.22, -0.22, innerM],
        [9, 0.20, 0.66, 0.28, 0.52, -0.12, midM],
        [12, 0.28, 0.82, 0.28, 0.92, -0.05, midM],
        [12, 0.32, 0.88, 0.28, 1.32, 0.06, outerM],
      ];
  let idx = 0;
  for (const [n, br, len, wid, op, curl, mat] of tiers) {
    for (let i = 0; i < n; i++) {
      parts.push(
        sculptedPetal({
          origin: center,
          az: idx * GOLDEN + (rnd() - 0.5) * 0.14,
          baseR: r * br,
          len: r * len,
          wid: r * wid,
          openRad: op,
          curlRad: curl,
          cup: isDahlia ? 0.58 : 0.48,
          pointed: isDahlia ? 0.35 : 0.22,
          rows: 3,
          cols: 3,
          headTiltRad: tiltRad,
          material: mat,
        }),
      );
      idx++;
    }
  }
}

function buildChrysanthemumOrDahlia(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const isDahlia = name.includes("דליה");
  const isChamomile = name.includes("בבונג") || name.includes("קמומיל");
  const isAster = name.includes("אסטר");
  const isSantini = name.includes("סנטיני");
  const isDisbud = name.includes("חרצית ראש") || name.includes("חרצית יבוא");
  const stemMat = matStem(FRESH_STEM);
  const leafMat = matLeaf(DARK_LEAF, false);

  if (isDahlia || (isDisbud && !isSantini)) {
    const r = isDahlia ? 58 : 52;
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 10, H - r * 0.72), 4.6, 3.6, vec3(4, 6, 0), stemMat, 8, 14);
    parts.push({ shape: "cylinder", rTop: 4.6, rBottom: 4.8, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
    parts.push(stem.part);
    for (const [t, az] of [[0.32, 0.4], [0.54, 2.5], [0.72, 4.6]] as const) {
      addCompoundRoseLeaf(parts, stem.at(t), az, 1.0, leafMat, stemMat, 3);
    }
    addCalyxSepals(parts, stem.at(1), r * 0.7, 6, leafMat, 0.42, 0, 75);
    addFullMumHead(parts, add3(stem.at(1), vec3(0, 0, r * 0.2)), r, col, isDahlia, seed, 0.42);
    return parts;
  }

  // Branching spray (Chamomile, Santini, Spray Chrysanthemum, China Aster)
  const forkZ = H * 0.56;
  const main = curvedTube(vec3(0, 0, 0), vec3(0, 6, forkZ), 3.6, 2.5, vec3(4, 4, 0), stemMat, 7, 12);
  parts.push({ shape: "cylinder", rTop: 3.6, rBottom: 3.8, h: 25, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  parts.push(main.part);

  for (const [t, az] of [[0.28, 0.3], [0.46, 2.4], [0.64, 4.5], [0.80, 1.2]] as const) {
    addCompoundRoseLeaf(parts, main.at(t), az, 0.85, leafMat, stemMat, 3);
  }

  const nHeads = isChamomile ? 11 : isSantini ? 9 : isAster ? 5 : 6;
  const headR = isChamomile ? 16 : isSantini ? 19 : isAster ? 32 : 30;
  const petalCol = isChamomile ? "#FFFFFF" : col;
  const eyeCol = isChamomile ? "#F2C61F" : isSantini ? "#6E9A38" : isAster ? "#EBBF2A" : "#8BB43C";

  for (let i = 0; i < nHeads; i++) {
    const az = i * GOLDEN;
    const frac = i === 0 ? 0 : 0.45 + 0.55 * ((i % 3) / 2);
    const reach = frac * (isChamomile ? 76 : 64);
    const topZ = H - headR - (i === 0 ? 0 : 12 + (i % 4) * 20);
    const start = main.at(clamp(0.65 + (i % 4) * 0.1, 0.65, 1));
    const tip = vec3(Math.cos(az) * reach, Math.sin(az) * reach, topZ);
    parts.push(curvedTube(start, tip, 1.8, 1.2, vec3(Math.cos(az) * reach * 0.25, Math.sin(az) * reach * 0.25, 14), stemMat, 5, 7).part);

    if (isSantini) {
      // Compact rounded button pompon cluster
      parts.push({ shape: "blob", r: headR, at: tip, seed: seed + i * 11, lumps: 12, rough: 0.15, squash: 0.78, detail: 2, material: matPetal(petalCol) });
      parts.push({ shape: "sphere", r: headR * 0.35, at: add3(tip, vec3(0, 0, headR * 0.6)), segments: 7, material: matPetal(eyeCol) });
    } else {
      // Crisp daisy / chamomile / aster head with domed yellow disc + ray petals
      const tilt = i === 0 ? 0.22 : 0.52;
      const yaw = az - Math.PI / 2;
      const discR = headR * (isChamomile ? 0.38 : 0.28);
      parts.push({ shape: "sphere", r: discR, at: add3(tip, orientVec(vec3(0, 0, discR * 0.35), yaw, tilt)), segments: 9, material: matPetal(eyeCol) });
      const nRays = isAster ? 16 : 12;
      const rayM = matPetal(petalCol);
      for (let k = 0; k < nRays; k++) {
        parts.push(
          sculptedPetal({
            origin: tip,
            az: (k * TAU) / nRays,
            baseR: discR * 0.8,
            len: headR * 0.78,
            wid: headR * (isAster ? 0.20 : 0.26),
            openRad: 1.38,
            curlRad: 0.12,
            cup: 0.12,
            pointed: 0.35,
            rows: 3,
            cols: 3,
            headTiltRad: tilt,
            headYawRad: yaw,
            material: rayM,
          }),
        );
      }
    }
  }
  return parts;
}

// ── CARNATION & SWEET WILLIAM (256, 257) ────────────────────────────────────────────────────────

function buildCarnationStem(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const isBarbatus = name.includes("ברבטוס");
  const stemMat = matStem(GLAUCOUS_STEM);
  const leafMat = matLeaf("#56826A", false);

  const headZ = H - (isBarbatus ? 28 : 42);
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 8, headZ), 3.2, 2.4, vec3(4, 5, 0), stemMat, 7, 14);
  parts.push({ shape: "cylinder", rTop: 3.2, rBottom: 3.4, h: 25, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  parts.push(stem.part);

  // Characteristic swollen carnation nodes + opposite linear glaucous leaves
  for (let i = 0; i < 4; i++) {
    const t = 0.20 + i * 0.20;
    const p = stem.at(t);
    parts.push({ shape: "sphere", r: 3.8, at: p, segments: 6, material: stemMat });
    const baseAz = (i % 2) * (Math.PI / 2) + 0.4;
    for (const side of [0, Math.PI]) {
      parts.push(
        sculptedLeaf({
          origin: p,
          az: baseAz + side,
          len: isBarbatus ? 68 : 76,
          wid: isBarbatus ? 16 : 9,
          liftDeg: 55,
          droopDeg: 45,
          foldDeg: 26,
          pointed: 0.9,
          material: leafMat,
        }),
      );
    }
  }

  const top = stem.at(1);
  if (isBarbatus) {
    // 257 ציפורן ברבטוס (Sweet William): flat-topped dense corymb of 16 fringed 5-petal florets with eye rings
    const eyeMat = matPetal(shadeHex(col, 0.45));
    const flMat = matPetal(col);
    const altMat = matPetal(shadeHex(col, 1.15));
    // Needle bracts framing the cluster
    for (let i = 0; i < 10; i++) {
      const az = (i * TAU) / 10;
      parts.push(sculptedLeaf({ origin: add3(top, vec3(0, 0, -6)), az, len: 52, wid: 5, liftDeg: 35, droopDeg: 20, foldDeg: 10, pointed: 1, material: leafMat }));
    }
    for (let i = 0; i < 16; i++) {
      const rr = i === 0 ? 0 : 12 + Math.sqrt(i / 16) * 34;
      const az = i * GOLDEN;
      const p = add3(top, vec3(Math.cos(az) * rr, Math.sin(az) * rr, 14 - (rr / 46) * 8));
      parts.push({ shape: "tube", points: [add3(top, vec3(0, 0, -8)), p], r: 1.0, radialSegments: 4, tubularSegments: 3, at: vec3(0, 0, 0), material: stemMat });
      addMiniFloret(parts, p, 12, 5, i % 3 === 0 ? altMat : flMat, az, (rr / 46) * 0.45, eyeMat);
    }
    return parts;
  }

  // 256 ציפורן אמריקאית (Standard Carnation): cylindrical green calyx cup + densely ruffled frilly head
  const rnd = rng(seed);
  parts.push({
    shape: "lathe",
    profile: [
      { r: 2.5, z: -26 },
      { r: 10, z: -18 },
      { r: 12, z: -2 },
      { r: 11, z: 6 },
    ],
    at: top,
    segments: 12,
    material: leafMat,
  });
  const m1 = matPetal(shadeHex(col, 0.82));
  const m2 = matPetal(col);
  const m3 = matPetal(shadeHex(col, 1.1));
  const r = 38;
  const tiers: [number, number, number, number, MaterialRef][] = [
    [7, 0.14, 0.65, 0.25, m1],
    [10, 0.22, 0.85, 0.58, m2],
    [12, 0.28, 0.96, 0.92, m2],
    [10, 0.30, 0.92, 1.24, m3],
  ];
  let k = 0;
  for (const [n, br, len, op, mat] of tiers) {
    for (let i = 0; i < n; i++) {
      parts.push(
        sculptedPetal({
          origin: add3(top, vec3(0, 0, 4)),
          az: k * GOLDEN + (rnd() - 0.5) * 0.2,
          baseR: r * br,
          len: r * len,
          wid: r * 0.54,
          openRad: op,
          curlRad: 0.24,
          cup: 0.45,
          wave: 0.48, // crisp carnation fringed ruffle!
          pointed: 0.08,
          rows: 4,
          cols: 5,
          material: mat,
        }),
      );
      k++;
    }
  }
  return parts;
}

// ── HYDRANGEA (082 הורטנזיה יבוא) ───────────────────────────────────────────────────────────────

function buildHydrangeaStem(H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);
  const r = 86;
  const stemMat = matStem("#4A6E38");
  const leafMat = matLeaf("#326230", true);
  const headZ = H - r * 0.9;

  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 6, headZ), 5.6, 4.6, vec3(4, 4, 0), stemMat, 8, 12);
  parts.push({ shape: "cylinder", rTop: 5.6, rBottom: 6.0, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(stem.part);

  // Two pairs of large broad opposite toothed hydrangea leaves
  for (const [t, rot] of [[0.48, 0.3], [0.76, 1.85]] as const) {
    const p = stem.at(t);
    for (const side of [0, Math.PI]) {
      parts.push(
        sculptedLeaf({
          origin: p,
          az: rot + side,
          len: 125,
          wid: 86,
          liftDeg: 28,
          droopDeg: 45,
          foldDeg: 18,
          wave: 0.14,
          pointed: 0.55,
          material: leafMat,
        }),
      );
    }
  }

  // Shaded inner floral core dome + 52 individual 4-petal sculpted florets covering the whole globe!
  const center = add3(stem.at(1), vec3(0, 0, r * 0.18));
  parts.push({ shape: "blob", r: r * 0.72, at: center, seed, lumps: 12, rough: 0.12, squash: 0.85, detail: 2, material: matPetal(mixHex(col, "#3D5836", 0.38)) });
  const m1 = matPetal(col);
  const m2 = matPetal(shadeHex(col, 1.1));
  const m3 = matPetal(shadeHex(col, 0.88));
  const eyeM = matPetal(mixHex(col, "#E6E4A8", 0.55));
  const N = 52;
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N;
    const phi = Math.acos(1 - 1.48 * u); // dome from crown down past equator
    const theta = i * GOLDEN;
    const rad = r * (0.86 + (rnd() - 0.5) * 0.1);
    const pos = {
      x: center.x + rad * Math.sin(phi) * Math.cos(theta),
      y: center.y + rad * Math.sin(phi) * Math.sin(theta),
      z: center.z + rad * 0.85 * Math.cos(phi),
    };
    const mat = i % 3 === 0 ? m1 : i % 3 === 1 ? m2 : m3;
    addMiniFloret(parts, pos, 21 + (rnd() - 0.5) * 4, 4, mat, theta - Math.PI / 2, phi, eyeM, false);
  }
  return parts;
}

// ── CURCUMA / SIAM TULIP (260, 261, 262) ────────────────────────────────────────────────────────

function buildCurcumaStem(name: string, H: number, col: string): Part[] {
  const parts: Part[] = [];
  const isBicolour = name.includes("דו צבע");
  const isWhite = name.includes("לבנה");
  const stemMat = matStem("#4F843C");
  const pouchMat = matPetal("#6EA43E", "satin");
  const comaCol = isWhite ? "#F7F6F0" : isBicolour ? "#F2CFD8" : col;
  const comaMat = matPetal(comaCol, "satin");
  const tipMat = matPetal(isWhite ? "#7EB24C" : isBicolour ? "#A81C44" : shadeHex(col, 0.72), "satin");

  const coneBaseZ = H * 0.56;
  const coneH = H * 0.42;
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 6, coneBaseZ + 20), 6.0, 5.2, vec3(3, 4, 0), stemMat, 8, 12);
  parts.push({ shape: "cylinder", rTop: 6.0, rBottom: 6.4, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(stem.part);

  // One sheathing basal lance leaf
  parts.push(sculptedLeaf({ origin: vec3(4, 0, 30), az: 0.4, len: H * 0.62, wid: 54, liftDeg: 74, droopDeg: 32, foldDeg: 24, pointed: 0.75, material: matLeaf("#437A34", true) }));

  // Lower cone of 14 spiralling cupped glossy green pouch bracts
  const base = stem.at(1);
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const az = i * GOLDEN;
    parts.push(
      sculptedPetal({
        origin: vec3(base.x, base.y, coneBaseZ + t * coneH * 0.56),
        az,
        baseR: 9,
        len: 36 + t * 8,
        wid: 34,
        openRad: 0.52,
        curlRad: 0.25,
        cup: 0.78,
        pointed: 0.2,
        rows: 4,
        cols: 4,
        material: pouchMat,
      }),
    );
  }
  // Upper tulip-like crown of 12 large pointed glossy coma bracts
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const az = (i + 14) * GOLDEN;
    const bractZ = coneBaseZ + coneH * (0.48 + t * 0.28);
    parts.push(
      sculptedPetal({
        origin: vec3(base.x, base.y, bractZ),
        az,
        baseR: 8 - t * 4,
        len: 68 + (1 - t) * 14,
        wid: 32 - t * 6,
        openRad: 0.46 - t * 0.28,
        curlRad: 0.16,
        cup: 0.42,
        pointed: 0.78,
        rows: 5,
        cols: 4,
        material: i % 3 === 0 ? tipMat : comaMat,
      }),
    );
  }
  return parts;
}

// ── ALSTROEMERIA (004, 005) ─────────────────────────────────────────────────────────────────────

function buildAlstroemeriaStem(H: number, col: string): Part[] {
  const parts: Part[] = [];
  const stemMat = matStem(FRESH_STEM);
  const leafMat = matLeaf("#3A6E34", true);
  const forkZ = H * 0.76;

  const main = curvedTube(vec3(0, 0, 0), vec3(0, 8, forkZ), 4.0, 3.0, vec3(4, 5, 0), stemMat, 7, 12);
  parts.push({ shape: "cylinder", rTop: 4.0, rBottom: 4.2, h: 25, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  parts.push(main.part);

  // Twisted resupinate narrow lance leaves along stem + ruff below umbel
  for (let i = 0; i < 10; i++) {
    const t = 0.26 + (i / 10) * 0.70;
    parts.push(
      sculptedLeaf({
        origin: main.at(t),
        az: i * GOLDEN,
        len: 72,
        wid: 18,
        liftDeg: 32,
        droopDeg: 38,
        foldDeg: 14,
        twistDeg: 45,
        pointed: 0.8,
        material: leafMat,
      }),
    );
  }

  // Radiating umbel of 5 open 6-tepal streaked trumpet flowers + 2 buds
  const crown = main.at(1);
  const petalM = matPetal(col);
  const streakM = matPetal(mixHex(col, "#F2CF4E", 0.42));
  for (let i = 0; i < 5; i++) {
    const az = (i * TAU) / 5 + 0.3;
    const reach = 42;
    const flZ = H - 36 - (i % 2) * 14;
    const tip = vec3(crown.x + Math.cos(az) * reach, crown.y + Math.sin(az) * reach, flZ);
    parts.push(curvedTube(crown, tip, 1.8, 1.4, vec3(Math.cos(az) * 14, Math.sin(az) * 14, 14), stemMat, 5, 7).part);
    const tilt = 0.65;
    const yaw = az - Math.PI / 2;
    for (let k = 0; k < 6; k++) {
      parts.push(
        sculptedPetal({
          origin: tip,
          az: (k * TAU) / 6,
          baseR: 3,
          len: 34,
          wid: k % 2 === 0 ? 18 : 13,
          openRad: 0.48,
          curlRad: 0.58,
          cup: 0.25,
          pointed: 0.65,
          rows: 4,
          cols: 3,
          headTiltRad: tilt,
          headYawRad: yaw,
          material: k === 1 || k === 5 ? streakM : petalM,
        }),
      );
    }
    parts.push({ shape: "sphere", r: 3.5, at: tip, segments: 6, material: matStem("#6A2834") });
  }
  for (const az of [1.1, 4.2]) {
    const tip = vec3(crown.x + Math.cos(az) * 28, crown.y + Math.sin(az) * 28, H - 44);
    parts.push(curvedTube(crown, tip, 1.4, 1.1, vec3(Math.cos(az) * 10, Math.sin(az) * 10, 12), stemMat, 5, 6).part);
    addLilyBud(parts, tip, 28, 6, mixHex("#8AB850", col, 0.4), az - Math.PI / 2, 0.38);
  }
  return parts;
}

// ── TALL SPIKES & PLUMES (Veronica, Snapdragon, Gladiolus, Phlox, Astilbe) ──────────────────────

function buildSpikeFlower(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);
  const isGladiolus = name.includes("סייפן");
  const isVeronica = name.includes("ורוניקה");
  const isAstilbe = name.includes("אסטילבה");
  const isPhlox = name.includes("פלוקס");
  const isClosedPhlox = isPhlox && !name.includes("פתוח");
  const stemMat = matStem(FRESH_STEM);
  const leafMat = matLeaf(DARK_LEAF, false);

  const bendY = isVeronica ? 26 : 10;
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, bendY, H - 10), isGladiolus ? 5.5 : 3.4, 1.6, vec3(4, bendY * 0.4, 0), stemMat, 7, 16);
  parts.push({ shape: "cylinder", rTop: 3.5, rBottom: 3.8, h: 25, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  parts.push(stem.part);

  if (isGladiolus) {
    // Sword-shaped basal leaves + one-sided stack of 7 open ruffled trumpets + 5 pointed top buds
    for (const [az, len] of [[0.3, H * 0.56], [3.4, H * 0.48], [1.8, H * 0.38]] as const) {
      parts.push(sculptedLeaf({ origin: vec3(Math.cos(az) * 4, Math.sin(az) * 4, 14), az, len, wid: 34, liftDeg: 78, droopDeg: 22, foldDeg: 24, pointed: 0.9, material: leafMat }));
    }
    const petalM = matPetal(col);
    const budM = matPetal(mixHex("#90BA5A", col, 0.4));
    for (let i = 0; i < 7; i++) {
      const t = 0.40 + i * 0.068;
      const p = stem.at(t);
      const side = i % 2 === 0 ? 1 : -1;
      const fl = add3(p, vec3(side * 12, 16, 0));
      const r = 42 - i * 2.5;
      for (let k = 0; k < 6; k++) {
        parts.push(
          sculptedPetal({
            origin: fl,
            az: (k * TAU) / 6,
            baseR: 4,
            len: r,
            wid: r * 0.54,
            openRad: 0.52,
            curlRad: 0.56,
            cup: 0.32,
            wave: 0.25,
            pointed: 0.35,
            rows: 4,
            cols: 4,
            headTiltRad: 1.25,
            headYawRad: side * 0.25,
            material: petalM,
          }),
        );
      }
    }
    for (let i = 0; i < 5; i++) {
      const t = 0.82 + i * 0.04;
      addLilyBud(parts, add3(stem.at(t), vec3(0, 6, 0)), 34 - i * 3, 7 - i * 0.7, mixHex("#8AB852", col, 0.35), 0, 0.42);
    }
    return parts;
  }

  if (isVeronica) {
    // Opposite lance leaves + tapering curved spire packed with tiny florets + green pointed tip
    for (let i = 0; i < 5; i++) {
      const t = 0.20 + i * 0.10;
      const p = stem.at(t);
      for (const side of [0, Math.PI]) {
        parts.push(sculptedLeaf({ origin: p, az: (i % 2) * 1.5 + side, len: 62, wid: 16, liftDeg: 38, droopDeg: 34, foldDeg: 18, pointed: 0.85, material: leafMat }));
      }
    }
    const m1 = matPetal(col);
    const m2 = matPetal(shadeHex(col, 1.12));
    for (let i = 0; i < 42; i++) {
      const u = i / 41;
      const t = 0.54 + u * 0.44;
      const p = stem.at(t);
      const az = i * GOLDEN;
      const rad = (1 - u * 0.85) * 12;
      const pos = add3(p, vec3(Math.cos(az) * rad, Math.sin(az) * rad, 0));
      parts.push({ shape: "sphere", r: Math.max(2.2, 5.2 * (1 - u * 0.55)), at: pos, segments: 6, material: u > 0.86 ? leafMat : i % 2 === 0 ? m1 : m2 });
    }
    return parts;
  }

  if (isAstilbe) {
    // Fern-like basal foliage + feathery pyramidal branching plume of tiny fluffy florets
    for (const [t, az] of [[0.26, 0.4], [0.42, 2.5], [0.54, 4.6]] as const) {
      addCompoundRoseLeaf(parts, stem.at(t), az, 0.85, leafMat, stemMat, 5);
    }
    const m1 = matPetal(col);
    const m2 = matPetal(shadeHex(col, 1.12));
    for (let i = 0; i < 18; i++) {
      const u = i / 17;
      const t = 0.54 + u * 0.44;
      const base = stem.at(t);
      const az = i * GOLDEN;
      const bLen = (1 - u * 0.78) * 62;
      const tip = add3(base, vec3(Math.cos(az) * bLen, Math.sin(az) * bLen, bLen * 0.65));
      parts.push({ shape: "tube", points: [base, tip], r: 0.9, radialSegments: 4, tubularSegments: 4, at: vec3(0, 0, 0), material: stemMat });
      for (let k = 1; k <= 4; k++) {
        const q = k / 4;
        const fp = vec3(base.x + (tip.x - base.x) * q, base.y + (tip.y - base.y) * q, base.z + (tip.z - base.z) * q);
        parts.push({ shape: "blob", r: 5.5 - u * 2, at: fp, seed: seed + i * 7 + k, lumps: 7, rough: 0.25, detail: 1, material: k % 2 === 0 ? m1 : m2 });
      }
    }
    return parts;
  }

  if (isPhlox) {
    // Leafy stem + domed pyramidal panicle of 32 small 5-petal florets (or tubular buds if closed)
    for (let i = 0; i < 5; i++) {
      const t = 0.22 + i * 0.11;
      for (const side of [0, Math.PI]) {
        parts.push(sculptedLeaf({ origin: stem.at(t), az: (i % 2) * 1.5 + side, len: 68, wid: 20, liftDeg: 34, droopDeg: 32, foldDeg: 16, pointed: 0.8, material: leafMat }));
      }
    }
    const flM = matPetal(col);
    const eyeM = matPetal(shadeHex(col, 0.65));
    const budM = matPetal(mixHex("#92BA5A", col, 0.55));
    const panBase = stem.at(0.72);
    for (let i = 0; i < 30; i++) {
      const u = i / 29;
      const az = i * GOLDEN;
      const rr = Math.sin(Math.acos(clamp(u * 0.95, 0, 1))) * 48;
      const pz = panBase.z + u * (H - panBase.z - 14);
      const pos = vec3(panBase.x + Math.cos(az) * rr, panBase.y + Math.sin(az) * rr, pz);
      parts.push({ shape: "tube", points: [vec3(panBase.x, panBase.y, pz - 18), pos], r: 0.9, radialSegments: 4, tubularSegments: 3, at: vec3(0, 0, 0), material: stemMat });
      if (isClosedPhlox && i % 4 !== 0) {
        addLilyBud(parts, pos, 18, 3.2, mixHex("#8AB852", col, 0.45), az - Math.PI / 2, 0.4);
      } else {
        addMiniFloret(parts, pos, 13, 5, i % 5 === 0 ? budM : flM, az - Math.PI / 2, (rr / 48) * 0.65, eyeM);
      }
    }
    return parts;
  }

  // Snapdragon (182 לוע ארי): leafy stem + stacked two-lipped flared florets tapering to tight top buds
  for (let i = 0; i < 6; i++) {
    const t = 0.18 + i * 0.08;
    parts.push(sculptedLeaf({ origin: stem.at(t), az: i * GOLDEN, len: 56, wid: 14, liftDeg: 40, droopDeg: 32, foldDeg: 14, pointed: 0.8, material: leafMat }));
  }
  const m1 = matPetal(col);
  const m2 = matPetal(shadeHex(col, 1.12));
  const throatM = matPetal("#F4D44E");
  for (let i = 0; i < 16; i++) {
    const u = i / 15;
    const t = 0.46 + u * 0.50;
    const p = stem.at(t);
    const az = i * GOLDEN;
    const sc = 1 - u * 0.55;
    const flPos = add3(p, vec3(Math.cos(az) * 14 * sc, Math.sin(az) * 14 * sc, 0));
    if (u > 0.8) {
      parts.push({ shape: "sphere", r: 6 * sc, at: flPos, segments: 6, material: matPetal(mixHex("#8AB854", col, 0.5)) });
    } else {
      // Upper + lower puffed dragon-mouth lips
      parts.push({ shape: "blob", r: 13 * sc, at: add3(flPos, vec3(0, 0, 4 * sc)), seed: seed + i * 3, lumps: 5, rough: 0.18, squash: 0.85, detail: 1, material: i % 2 === 0 ? m1 : m2 });
      parts.push({ shape: "sphere", r: 8.5 * sc, at: add3(flPos, vec3(Math.cos(az) * 6 * sc, Math.sin(az) * 6 * sc, -4 * sc)), segments: 7, material: i % 3 === 0 ? throatM : m2 });
    }
  }
  return parts;
}

// ── AMARANTHUS (006 hanging, 007 upright) ───────────────────────────────────────────────────────

function buildAmaranthusStem(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const isUpright = name.includes("זקוף");
  const isBurgundy = !isGreenish(col);
  const stemMat = matStem(isBurgundy ? "#6E2B38" : "#5A8836");
  const leafMat = matLeaf(isBurgundy ? "#5A383C" : "#447A34", false);
  const ropeMat = matPetal(col);
  const ropeDark = matPetal(shadeHex(col, 0.8));

  const topZ = H * (isUpright ? 0.62 : 0.88);
  const main = curvedTube(vec3(0, 0, 0), vec3(0, 8, topZ), 5.2, 3.8, vec3(4, 6, 0), stemMat, 8, 14);
  parts.push({ shape: "cylinder", rTop: 5.2, rBottom: 5.6, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(main.part);

  // Broad ovate veined leaves along stem
  for (let i = 0; i < 6; i++) {
    const t = 0.25 + i * 0.11;
    parts.push(sculptedLeaf({ origin: main.at(t), az: i * GOLDEN, len: 88, wid: 48, liftDeg: 28, droopDeg: 42, foldDeg: 18, pointed: 0.6, material: leafMat }));
  }

  const crown = main.at(1);
  if (isUpright) {
    // 5–6 erect fuzzy finger-like chenille plumes rising to H
    for (let i = 0; i < 6; i++) {
      const az = i === 0 ? 0 : (i * TAU) / 5;
      const reach = i === 0 ? 0 : 38;
      const pTop = vec3(crown.x + Math.cos(az) * reach, crown.y + Math.sin(az) * reach, H - (i === 0 ? 0 : 28 + (i % 2) * 20));
      const spike = curvedTube(crown, pTop, 6, 2.5, vec3(Math.cos(az) * 14, Math.sin(az) * 14, 16), ropeMat, 6, 10);
      parts.push(spike.part);
      for (let k = 1; k <= 7; k++) {
        const u = k / 7;
        parts.push({ shape: "blob", r: (12 - u * 6.5), at: spike.at(u), seed: seed + i * 19 + k, lumps: 9, rough: 0.28, detail: 1, material: k % 2 === 0 ? ropeMat : ropeDark });
      }
    }
    return parts;
  }

  // Hanging Amaranthus (love-lies-bleeding): 6 long cascading chenille beaded rope tassels hanging down!
  for (let i = 0; i < 6; i++) {
    const az = (i * TAU) / 6 + 0.3;
    const out = 34 + (i % 2) * 18;
    const drop = H * (0.58 + (i % 3) * 0.08);
    const pts: Vec3[] = [
      crown,
      add3(crown, vec3(Math.cos(az) * out * 0.6, Math.sin(az) * out * 0.6, 18)),
      add3(crown, vec3(Math.cos(az) * out, Math.sin(az) * out, -drop * 0.25)),
      add3(crown, vec3(Math.cos(az) * (out + 8), Math.sin(az) * (out + 8), -drop * 0.62)),
      add3(crown, vec3(Math.cos(az) * (out - 4), Math.sin(az) * (out - 4), -drop)),
    ];
    parts.push({ shape: "tube", points: pts, r: 4.5, radii: [5.5, 6.0, 5.2, 4.0, 2.2], radialSegments: 6, tubularSegments: 14, at: vec3(0, 0, 0), material: ropeMat });
    for (let k = 1; k <= 9; k++) {
      const f = (k / 9) * (pts.length - 1);
      const idx = Math.min(pts.length - 2, Math.floor(f));
      const u = f - idx;
      const bp = vec3(pts[idx].x + (pts[idx + 1].x - pts[idx].x) * u, pts[idx].y + (pts[idx + 1].y - pts[idx].y) * u, pts[idx].z + (pts[idx + 1].z - pts[idx].z) * u);
      parts.push({ shape: "blob", r: Math.max(4, 10 - k * 0.55), at: bp, seed: seed + i * 23 + k, lumps: 8, rough: 0.32, detail: 1, material: k % 2 === 0 ? ropeMat : ropeDark });
    }
  }
  return parts;
}

// ── AIRY CLUSTERS & PANICLES (Gypsophila, Limonium, Tweedia, Bouvardia, Asclepias, Kisufit) ────

function buildAiryClusterFlower(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);
  const isGyps = name.includes("גיפסנ") || name.includes("גיבסנ");
  const isDyedGyps = isGyps && name.includes("צבועה");
  const isTweedia = name.includes("טווידה");
  const isBouvardia = name.includes("בוורדיה");
  const isAsclepias = name.includes("אסקלפיאס");
  const isKisufit = name.includes("כיסופית");
  const isDried = name.includes("יבש");

  const stemMat = matStem(isDried ? DRY_STRAW : isTweedia ? "#789278" : isKisufit ? "#7C947C" : FRESH_STEM);
  const leafMat = matLeaf(isTweedia ? "#749276" : DARK_LEAF, false);

  const forkZ = H * (isGyps || name.includes("לימוניום") ? 0.50 : 0.62);
  const main = curvedTube(vec3(0, 0, 0), vec3(0, 6, forkZ), 3.0, 2.0, vec3(4, 4, 0), stemMat, 6, 12);
  parts.push({ shape: "cylinder", rTop: 3.0, rBottom: 3.2, h: 25, at: vec3(0, 0, 0), segments: 6, material: stemMat });
  parts.push(main.part);

  if (isKisufit) {
    // 176 כיסופית: branching grey-green stems arching into 8 slender drooping creamy-white beaded racemes
    const flM = matPetal("#F6F4E8");
    for (let i = 0; i < 8; i++) {
      const az = (i * TAU) / 8 + 0.2;
      const out = 65 + (i % 2) * 28;
      const topZ = H - (i % 3) * 32;
      const pts = [main.at(0.75 + (i % 3) * 0.08), vec3(Math.cos(az) * out * 0.55, Math.sin(az) * out * 0.55, topZ), vec3(Math.cos(az) * out, Math.sin(az) * out, topZ - 65)];
      parts.push({ shape: "tube", points: pts, r: 1.2, radialSegments: 4, tubularSegments: 10, at: vec3(0, 0, 0), material: stemMat });
      for (let k = 1; k <= 8; k++) {
        const u = k / 8;
        const q = u < 0.5 ? u * 2 : (u - 0.5) * 2;
        const a = u < 0.5 ? pts[0] : pts[1];
        const b = u < 0.5 ? pts[1] : pts[2];
        const p = vec3(a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q, a.z + (b.z - a.z) * q);
        parts.push({ shape: "blob", r: 5.5 - u * 2, at: p, seed: seed + i * 11 + k, lumps: 7, rough: 0.28, detail: 1, material: flM });
      }
    }
    return parts;
  }

  if (isTweedia || isBouvardia || isAsclepias) {
    // Leafy stem with crisp 4- or 5-pointed star floret clusters
    const nLeaves = isAsclepias ? 10 : 6;
    for (let i = 0; i < nLeaves; i++) {
      const t = 0.20 + (i / nLeaves) * 0.65;
      parts.push(
        sculptedLeaf({
          origin: main.at(t),
          az: i * GOLDEN,
          len: isAsclepias ? 68 : 54,
          wid: isAsclepias ? 14 : 28,
          liftDeg: 35,
          droopDeg: 32,
          foldDeg: 16,
          pointed: 0.7,
          material: leafMat,
        }),
      );
    }
    const flMat = matPetal(col);
    const eyeMat = matPetal(isTweedia ? shadeHex(col, 0.65) : isAsclepias ? "#C84218" : shadeHex(col, 0.8));
    const nPetals = isBouvardia ? 4 : 5;
    const flR = isTweedia ? 14 : isBouvardia ? 11 : 9;
    const clusters = isAsclepias ? 3 : isTweedia ? 4 : 1;
    for (let c = 0; c < clusters; c++) {
      const caz = c * 2.1;
      const creach = clusters === 1 ? 0 : c === 0 ? 8 : 34;
      const cz = H - 24 - c * 22;
      const center = vec3(Math.cos(caz) * creach, Math.sin(caz) * creach, cz);
      if (clusters > 1) parts.push(curvedTube(main.at(0.85), center, 1.8, 1.3, vec3(0, 0, 12), stemMat, 5, 6).part);
      const count = isBouvardia ? 16 : isAsclepias ? 10 : 4;
      for (let i = 0; i < count; i++) {
        const az = i * GOLDEN;
        const rr = i === 0 ? 0 : 12 + Math.sqrt(i / count) * (isBouvardia ? 32 : 22);
        const fp = add3(center, vec3(Math.cos(az) * rr, Math.sin(az) * rr, 8 - rr * 0.25));
        parts.push({ shape: "tube", points: [add3(center, vec3(0, 0, -10)), fp], r: 0.8, radialSegments: 4, tubularSegments: 3, at: vec3(0, 0, 0), material: stemMat });
        addMiniFloret(parts, fp, flR, nPetals, flMat, az, (rr / 36) * 0.6, eyeMat);
      }
    }
    return parts;
  }

  // Gypsophila (054 white, 055 rainbow-dyed) & Limonium (199, 200, 201): airy dichotomous branching cloud!
  const rainbow = ["#7A6BE0", "#E84C98", "#30B8C8", "#F4C838", "#F28A48"];
  const nBranches = 14;
  for (let i = 0; i < nBranches; i++) {
    const u = i / (nBranches - 1);
    const start = main.at(0.55 + u * 0.45);
    const az = i * GOLDEN;
    const reach = 42 + (1 - u * 0.4) * 58;
    const tipZ = H - 14 - (1 - u) * 75 + (rnd() - 0.5) * 24;
    const tip = vec3(Math.cos(az) * reach, Math.sin(az) * reach, tipZ);
    const br = curvedTube(start, tip, 1.4, 0.7, vec3(Math.cos(az) * 14, Math.sin(az) * 14, 16), stemMat, 4, 6);
    parts.push(br.part);

    const nDots = isGyps ? 4 : 5;
    for (let k = 0; k < nDots; k++) {
      const f = 0.55 + (k / nDots) * 0.45;
      const bp = br.at(f);
      const off = vec3((rnd() - 0.5) * 26, (rnd() - 0.5) * 26, (rnd() - 0.5) * 18);
      const fp = add3(bp, off);
      parts.push({ shape: "tube", points: [bp, fp], r: 0.55, radialSegments: 3, tubularSegments: 2, at: vec3(0, 0, 0), material: stemMat });
      const fCol = isDyedGyps ? rainbow[(i + k) % rainbow.length] : col;
      parts.push({
        shape: "blob",
        r: isGyps ? 6.5 + rnd() * 2.5 : 5.5 + rnd() * 2,
        at: fp,
        seed: seed + i * 31 + k,
        lumps: 8,
        rough: 0.3,
        detail: 1,
        material: matPetal(fCol),
      });
    }
  }
  return parts;
}

// ── SPECIALTY FLOWERS & FRUITS (Roselle Hibiscus, Callicarpa, Buddha's Hand, Pomegranate) ───────

function buildHibiscusRoselle(H: number, col: string): Part[] {
  const parts: Part[] = [];
  const stemMat = matStem("#6A1826");
  const podMat = matPetal(col, "satin");
  const leafMat = matLeaf("#3A582C", false);

  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 8, H - 24), 5.0, 3.2, vec3(4, 6, 0), stemMat, 8, 14);
  parts.push({ shape: "cylinder", rTop: 5.0, rBottom: 5.4, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
  parts.push(stem.part);

  // 7 fleshy wine-red urn-shaped roselle calyx pods with 5 pointed star lobes along upper half
  for (let i = 0; i < 7; i++) {
    const t = 0.44 + (i / 6) * 0.52;
    const p = stem.at(t);
    const az = i * GOLDEN;
    const podPos = add3(p, vec3(Math.cos(az) * 14, Math.sin(az) * 14, 4));
    parts.push({
      shape: "lathe",
      profile: [
        { r: 3, z: 0 },
        { r: 15, z: 10 },
        { r: 16, z: 22 },
        { r: 10, z: 34 },
        { r: 3, z: 42 },
      ],
      at: podPos,
      segments: 12,
      material: podMat,
    });
    for (let k = 0; k < 5; k++) {
      parts.push(
        sculptedPetal({
          origin: add3(podPos, vec3(0, 0, 20)),
          az: (k * TAU) / 5 + az,
          baseR: 9,
          len: 26,
          wid: 11,
          openRad: 0.25,
          curlRad: 0.35,
          cup: 0.3,
          pointed: 1,
          rows: 3,
          cols: 3,
          material: podMat,
        }),
      );
    }
    if (i < 3) parts.push(sculptedLeaf({ origin: p, az: az + 1.8, len: 64, wid: 36, liftDeg: 25, droopDeg: 38, foldDeg: 14, pointed: 0.7, material: leafMat }));
  }
  return parts;
}

function buildCallicarpaBranch(H: number, col: string): Part[] {
  const parts: Part[] = [];
  const stemMat = matStem("#6A583E");
  const berryMat = matGloss(col);

  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 32, H - 15), 4.2, 2.2, vec3(8, 22, 0), stemMat, 7, 16);
  parts.push({ shape: "cylinder", rTop: 4.2, rBottom: 4.5, h: 25, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  parts.push(stem.part);

  // 4 dense spherical whorl clusters of glossy pea-sized magenta-violet berries spaced along nodes
  for (const t of [0.34, 0.54, 0.72, 0.88]) {
    const node = stem.at(t);
    for (let i = 0; i < 20; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 20);
      const theta = i * GOLDEN;
      const rr = 14 + (i % 2) * 5;
      const bp = add3(node, vec3(rr * Math.sin(phi) * Math.cos(theta), rr * Math.sin(phi) * Math.sin(theta), rr * 0.82 * Math.cos(phi)));
      parts.push({ shape: "sphere", r: 4.8, at: bp, segments: 7, material: berryMat });
    }
  }
  return parts;
}

function buildFruitSpecimen(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  if (name.includes("רימון")) {
    // 277 רימון שחור — whole stemless round pomegranate with 6-pointed calyx crown resting on z=0
    const r = clamp(H * 0.46, 38, 52);
    const fruitMat = matPetal(col, "matte");
    const crownMat = matPetal(shadeHex(col, 0.82), "matte");
    parts.push({
      shape: "lathe",
      profile: [
        { r: 0, z: 0 },
        { r: r * 0.62, z: r * 0.08 },
        { r: r * 0.96, z: r * 0.42 },
        { r: r, z: r * 0.96 },
        { r: r * 0.92, z: r * 1.48 },
        { r: r * 0.52, z: r * 1.82 },
        { r: r * 0.24, z: r * 1.94 },
        { r: 0, z: r * 1.88 },
      ],
      at: vec3(0, 0, 0),
      segments: 24,
      relief: { kind: "fluted", count: 6, depthMm: 2.2 },
      material: fruitMat,
    });
    // Prominent 6-pointed star crown calyx
    for (let i = 0; i < 6; i++) {
      parts.push(
        sculptedPetal({
          origin: vec3(0, 0, r * 1.86),
          az: (i * TAU) / 6,
          baseR: r * 0.20,
          len: r * 0.36,
          wid: r * 0.18,
          openRad: 0.32,
          curlRad: 0.22,
          cup: 0.25,
          pointed: 0.9,
          rows: 3,
          cols: 3,
          material: crownMat,
        }),
      );
    }
    return parts;
  }

  // 042 בודהה פינגרס — Buddha's hand citron: bumpy yellow-lime citrus splitting into 11 curling fingers
  const rindMat = matPetal(col, "satin");
  const topH = Math.max(150, Math.min(210, H));
  // Upper knobby base body
  parts.push({ shape: "blob", r: 44, at: vec3(0, 0, topH * 0.68), seed, lumps: 10, rough: 0.14, squash: 0.95, detail: 2, material: rindMat });
  parts.push({ shape: "cylinder", rTop: 5, rBottom: 8, h: 16, at: vec3(0, 0, topH * 0.92), segments: 7, material: matStem("#5A7836") });
  // 11 curling finger segments reaching down to rest cleanly on z=0
  for (let i = 0; i < 11; i++) {
    const az = (i * TAU) / 11;
    const outer = i % 2 === 0;
    const spread = outer ? 48 : 26;
    const curl = outer ? 16 : -6;
    const pts: Vec3[] = [
      vec3(Math.cos(az) * 18, Math.sin(az) * 18, topH * 0.68),
      vec3(Math.cos(az) * spread, Math.sin(az) * spread, topH * 0.40),
      vec3(Math.cos(az) * (spread + curl), Math.sin(az) * (spread + curl), topH * 0.14),
      vec3(Math.cos(az) * (spread + curl * 0.4), Math.sin(az) * (spread + curl * 0.4), 8),
    ];
    parts.push({
      shape: "tube",
      points: pts,
      r: 12,
      radii: [16, 13, 10, 5],
      radialSegments: 8,
      tubularSegments: 12,
      at: vec3(0, 0, 0),
      material: rindMat,
    });
  }
  return parts;
}

// ── BROAD TROPICAL LEAVES (Monstera, Alocasia, Xanadu, Bipi, Aralia, Aspidistra, Strelitzia) ────

function buildTropicalLeaf(name: string, H: number, col: string): Part[] {
  const parts: Part[] = [];
  const leafCol = isGreenish(col) ? col : DARK_LEAF;
  const leafMat = matLeaf(leafCol, true);
  const veinMat = matPetal(mixHex(leafCol, "#D8E8A2", 0.55));
  const stemMat = matStem(mixHex(leafCol, "#5D8C46", 0.35));

  // 052 גזע ארליה 2 מטר — tall knobbly trunk + crown of large palmate Aralia leaves
  if (name.includes("גזע ארליה")) {
    const trunkH = H * 0.78;
    const trunkMat = matStem("#7A6852");
    const trunk = curvedTube(vec3(0, 0, 0), vec3(0, 20, trunkH), 24, 16, vec3(15, 20, 0), trunkMat, 10, 14);
    parts.push({ shape: "cylinder", rTop: 24, rBottom: 28, h: 40, at: vec3(0, 0, 0), segments: 10, material: trunkMat });
    parts.push(trunk.part);
    const crown = trunk.at(1);
    for (let i = 0; i < 8; i++) {
      const az = (i * TAU) / 8;
      const petEnd = add3(crown, vec3(Math.cos(az) * 165, Math.sin(az) * 165, 110 + (i % 2) * 55));
      parts.push(curvedTube(crown, petEnd, 5, 3.2, vec3(Math.cos(az) * 35, Math.sin(az) * 35, 35), stemMat, 6, 8).part);
      for (let l = 0; l < 7; l++) {
        const laz = az + ((l - 3) / 3) * 1.45;
        parts.push(sculptedLeaf({ origin: petEnd, az: laz, len: 135 - Math.abs(l - 3) * 18, wid: 48, liftDeg: 18, droopDeg: 35, foldDeg: 14, pointed: 0.7, material: leafMat }));
      }
    }
    return parts;
  }

  // 039 ארליה אצבעות קצר — dark bronze-black finger aralia (Dizygotheca)
  if (name.includes("אצבעות")) {
    const darkM = matLeaf("#242E20", true);
    const stM = matStem("#2E3226");
    for (let b = 0; b < 3; b++) {
      const az = (b * TAU) / 3;
      const top = vec3(Math.cos(az) * 45, Math.sin(az) * 45, H * (0.72 + b * 0.08));
      parts.push(curvedTube(vec3(0, 0, 0), top, 3.2, 2.0, vec3(Math.cos(az) * 14, Math.sin(az) * 14, 0), stM, 6, 10).part);
      for (let l = 0; l < 9; l++) {
        const laz = (l * TAU) / 9 + b;
        parts.push(sculptedLeaf({ origin: top, az: laz, len: 115, wid: 12, liftDeg: 12, droopDeg: 58, foldDeg: 18, wave: 0.25, pointed: 0.9, material: darkM }));
      }
    }
    return parts;
  }

  // 036/037/038 ארליה 20/40/60 — palmate Fatsia japonica leaf (7–9 deep radial pointed lobes)
  if (name.includes("ארליה")) {
    const bladeR = name.includes("20") ? 110 : name.includes("40") ? 170 : 210;
    const petH = H - bladeR * 0.82;
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 12, petH), 5.0, 3.8, vec3(4, 8, 0), stemMat, 7, 12);
    parts.push({ shape: "cylinder", rTop: 5, rBottom: 5.4, h: 20, at: vec3(0, 0, 0), segments: 7, material: stemMat });
    parts.push(stem.part);
    const hub = stem.at(1);
    const nLobes = 9;
    for (let i = 0; i < nLobes; i++) {
      const u = (i / (nLobes - 1)) * 2 - 1; // -1..1
      const az = Math.PI / 2 + u * 2.15;
      const lobeLen = bladeR * (1.0 - Math.abs(u) * 0.42);
      const lobe = sculptedPetal({
        origin: hub,
        az,
        baseR: 8,
        len: lobeLen,
        wid: lobeLen * 0.36,
        openRad: 0.92,
        curlRad: 0.38,
        cup: 0.14,
        wave: 0.12,
        pointed: 0.8,
        rows: 5,
        cols: 4,
        headTiltRad: 0.58,
        material: leafMat,
      });
      parts.push(lobe);
    }
    return parts;
  }

  // 204–207 מונסטרה קטן/בינוני/גדול/ענק — Fenestrated heart leaf on long curved petiole!
  if (name.includes("מונסטרה")) {
    const bladeL = name.includes("ענק") ? 460 : name.includes("גדול") ? 370 : name.includes("קטן") ? 210 : 290;
    const bladeW = bladeL * 0.84;
    const petH = Math.max(120, H - bladeL * 0.86);
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 18, petH), 7.0, 5.2, vec3(6, 14, 0), stemMat, 8, 12);
    parts.push({ shape: "cylinder", rTop: 7, rBottom: 7.5, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
    parts.push(stem.part);

    const hub = stem.at(1);
    const tilt = 0.62; // tilted forward toward viewer so fenestrated lobes shine!
    // Raised central pale midrib spine along blade
    const ribTop = add3(hub, orientVec(vec3(0, 0, bladeL * 0.92), 0, tilt));
    parts.push(curvedTube(hub, ribTop, 4.8, 1.4, orientVec(vec3(0, 14, 0), 0, tilt), veinMat, 6, 10).part);
    // Solid inner central lamina strip flanking the midrib
    parts.push(
      sculptedPetal({
        origin: hub,
        az: Math.PI / 2,
        baseR: 0,
        len: bladeL * 0.95,
        wid: bladeW * 0.34,
        openRad: 0.08,
        curlRad: 0.24,
        cup: -0.18,
        pointed: 0.65,
        rows: 6,
        cols: 4,
        headTiltRad: tilt,
        material: leafMat,
      }),
    );
    // 7 pairs of curved radiating pinnate strap lobes separated by real open fenestration splits!
    const pairs = name.includes("ענק") ? 8 : name.includes("קטן") ? 5 : 7;
    for (let i = 0; i < pairs; i++) {
      const t = 0.08 + (i / (pairs - 1)) * 0.78;
      const p = add3(hub, orientVec(vec3(0, 0, bladeL * t), 0, tilt));
      const env = Math.sin(Math.PI * (0.14 + 0.78 * t));
      const lobeLen = bladeW * 0.54 * env;
      const lobeW = (bladeL / pairs) * 0.74;
      for (const side of [-1, 1]) {
        const localDir = orientVec(vec3(side * lobeLen * 0.22, 0, lobeLen * 0.08), 0, tilt);
        parts.push(
          sculptedPetal({
            origin: add3(p, localDir),
            az: side > 0 ? 0.32 * t : Math.PI - 0.32 * t,
            baseR: 0,
            len: lobeLen,
            wid: lobeW,
            openRad: 1.38 - t * 0.24,
            curlRad: 0.28,
            cup: 0.14,
            pointed: 0.35,
            rows: 4,
            cols: 3,
            headTiltRad: tilt,
            material: leafMat,
          }),
        );
      }
    }
    return parts;
  }

  // 270 קסנדו & 044 ביפי ענק — deeply pinnately-lobed wavy Philodendron blade on long petiole
  if (name.includes("קסנדו") || name.includes("ביפי")) {
    const giant = name.includes("ביפי");
    const bladeL = giant ? 380 : 270;
    const petH = Math.max(140, H - bladeL * 0.78);
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 14, petH), giant ? 7.5 : 5.2, 4.2, vec3(4, 10, 0), stemMat, 8, 12);
    parts.push({ shape: "cylinder", rTop: 5.5, rBottom: 6.2, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
    parts.push(stem.part);
    const hub = stem.at(1);
    const tilt = 0.65;
    parts.push(curvedTube(hub, add3(hub, orientVec(vec3(0, 0, bladeL), 0, tilt)), 4.5, 1.4, vec3(0, 12, 0), veinMat, 6, 10).part);
    const pairs = giant ? 9 : 7;
    for (let i = 0; i < pairs; i++) {
      const t = 0.06 + (i / (pairs - 1)) * 0.84;
      const p = add3(hub, orientVec(vec3(0, 0, bladeL * t), 0, tilt));
      const len = bladeL * 0.56 * Math.sin(Math.PI * (0.18 + 0.76 * t));
      for (const side of [-1, 1]) {
        parts.push(
          sculptedPetal({
            origin: p,
            az: side > 0 ? 0.35 * t : Math.PI - 0.35 * t,
            baseR: 2,
            len,
            wid: giant ? 34 : 24,
            openRad: 1.4 - t * 0.25,
            curlRad: 0.32,
            cup: 0.16,
            wave: 0.32,
            pointed: 0.65,
            rows: 5,
            cols: 3,
            headTiltRad: tilt,
            material: leafMat,
          }),
        );
      }
    }
    return parts;
  }

  // 003 אלוקסיה עלים — glossy dark arrow/heart blade with deeply wavy margin & bold pale veins
  if (name.includes("אלוקסיה")) {
    const bladeL = 300;
    const petH = Math.max(160, H - bladeL * 0.78);
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 14, petH), 6.2, 4.6, vec3(4, 10, 0), matStem("#74A258"), 8, 12);
    parts.push({ shape: "cylinder", rTop: 6.2, rBottom: 6.6, h: 25, at: vec3(0, 0, 0), segments: 8, material: matStem("#74A258") });
    parts.push(stem.part);
    const hub = stem.at(1);
    const tilt = 0.72;
    // Arrow/heart wavy blade
    const rows = 10;
    const cols = 9;
    const grid: Vec3[][] = [];
    for (let i = 0; i < rows; i++) {
      const v = i / (rows - 1);
      const row: Vec3[] = [];
      for (let j = 0; j < cols; j++) {
        const u = (j / (cols - 1)) * 2 - 1;
        const au = Math.abs(u);
        const ear = -70 * Math.sin(au * Math.PI) * (1 - v) * (1 - v);
        const halfW = 128 * Math.pow(1 - v * 0.85, 0.72) * (0.72 + 0.36 * Math.sin(v * Math.PI * 0.85));
        const waveZ = Math.sin(v * Math.PI * 6) * au * au * 14;
        const local = orientVec({ x: u * halfW, y: v * bladeL + ear, z: waveZ - (1 - au) * 10 }, 0, -tilt);
        row.push(add3(hub, local));
      }
      grid.push(row);
    }
    parts.push({ shape: "sheet", rows: grid, at: vec3(0, 0, 0), material: leafMat });
    // Bold pale central midrib + 4 pairs of lateral veins
    const ribTop = add3(hub, orientVec(vec3(0, bladeL * 0.9, 4), 0, -tilt));
    parts.push(curvedTube(hub, ribTop, 4.0, 1.2, vec3(0, 0, 0), veinMat, 5, 8).part);
    for (let i = 1; i <= 4; i++) {
      const v = i * 0.2;
      const p0 = add3(hub, orientVec(vec3(0, bladeL * v, 4), 0, -tilt));
      for (const side of [-1, 1]) {
        const p1 = add3(hub, orientVec(vec3(side * 96 * (1 - v * 0.65), bladeL * (v + 0.14), 4), 0, -tilt));
        parts.push({ shape: "tube", points: [p0, p1], r: 2.0, radii: [2.4, 0.9], radialSegments: 4, tubularSegments: 4, at: vec3(0, 0, 0), material: veinMat });
      }
    }
    return parts;
  }

  // 234 עלי גן עדן — large oblong leathery Strelitzia paddle blade with bold pale-yellow midrib
  if (name.includes("גן עדן")) {
    const bladeL = H * 0.56;
    const petH = H * 0.44;
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 10, petH), 6.5, 5.2, vec3(3, 8, 0), stemMat, 8, 12);
    parts.push({ shape: "cylinder", rTop: 6.5, rBottom: 7.0, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
    parts.push(stem.part);
    const hub = stem.at(1);
    parts.push(sculptedLeaf({ origin: hub, az: Math.PI / 2, len: bladeL, wid: 138, liftDeg: 74, droopDeg: 32, foldDeg: 18, wave: 0.12, pointed: 0.35, material: leafMat, rows: 7, cols: 5 }));
    parts.push(curvedTube(hub, add3(hub, vec3(0, bladeL * 0.32, bladeL * 0.88)), 4.4, 1.6, vec3(0, -10, 10), matPetal("#D6DE72"), 6, 10).part);
    return parts;
  }

  // 014/015/016 אספדיסטרה (plain, variegated cream stripe, Milky-Way white-spotted)
  const isVariegated = name.includes("מגוונת");
  const isSpotted = name.includes("מנוקדת");
  const petH = H * 0.28;
  const bladeL = H * 0.74;
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, 8, petH), 3.6, 2.8, vec3(2, 4, 0), stemMat, 7, 8);
  parts.push({ shape: "cylinder", rTop: 3.6, rBottom: 4.0, h: 20, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  parts.push(stem.part);
  const hub = stem.at(1);
  const baseMat = matLeaf(isSpotted ? "#1E4D3A" : "#1F4F28", true);
  parts.push(sculptedLeaf({ origin: hub, az: Math.PI / 2, len: bladeL, wid: 86, liftDeg: 78, droopDeg: 34, foldDeg: 20, twistDeg: 18, pointed: 0.75, material: baseMat, rows: 7, cols: 5 }));
  if (isVariegated) {
    // Crisp cream-yellow lengthwise stripe running right down the blade
    parts.push(sculptedLeaf({ origin: add3(hub, vec3(8, 2, 18)), az: Math.PI / 2, len: bladeL * 0.88, wid: 18, liftDeg: 78, droopDeg: 34, foldDeg: 12, twistDeg: 18, pointed: 0.75, material: matPetal("#F5F0CE"), rows: 7, cols: 3 }));
  }
  if (isSpotted) {
    // Milky Way cream-white dots speckled along upper face
    const dotMat = matPetal("#F4F2DC");
    for (let i = 0; i < 26; i++) {
      const v = 0.14 + (i / 26) * 0.72;
      const u = ((i * 0.618) % 1) * 1.3 - 0.65;
      const w = 38 * Math.sin(Math.PI * v);
      const pitch = (78 - 34 * v * v) * RAD;
      const dp = add3(hub, vec3(u * w, v * bladeL * Math.cos(pitch) + 2, v * bladeL * Math.sin(pitch)));
      parts.push({ shape: "sphere", r: 2.6 + (i % 3) * 0.7, at: dp, segments: 5, material: dotMat });
    }
  }
  return parts;
}

// ── PALM FRONDS & DRIED SUN PALM SPEARS ─────────────────────────────────────────────────────────

function buildPalmFrond(name: string, H: number, col: string): Part[] {
  const parts: Part[] = [];
  const isDriedSpear = name.includes("יבש") || name.includes("מעוגל");
  const isWashingtonia = name.includes("וושינגטונ");
  const isChamaerops = name.includes("שמרופס");
  const isCycas = name.includes("ציקאס");
  const isPainted = name.includes("צבוע");

  // 1. Pleated fan palms (Dried Sun Palm Spears 077/078 & Washingtonia Fan Palm 074/075)
  if (isDriedSpear || isWashingtonia) {
    const fanR = isDriedSpear ? (name.includes("25-30") ? 145 : 120) : 185;
    const petH = Math.max(160, H - fanR * 1.45);
    const stalkCol = isDriedSpear ? "#B59C72" : isPainted ? shadeHex(col, 0.85) : "#6D9448";
    const fanCol = isDriedSpear ? col : isPainted ? col : "#487E38";
    const stalkM = matStem(stalkCol);
    const fanM = matPetal(fanCol, isPainted ? "gloss" : "matte");

    parts.push({ shape: "cylinder", rTop: 4.5, rBottom: 5.4, h: petH, at: vec3(0, 0, 0), segments: 8, material: stalkM });
    const hub = vec3(0, 0, petH);
    // Fibrous hastula knot at junction
    parts.push({ shape: "sphere", r: 10, at: hub, segments: 8, material: matStem(shadeHex(stalkCol, 0.78)) });

    // Accordion-pleated fan surface (real zigzag depth pleats!)
    const pleats = isDriedSpear ? 24 : 32;
    const span = isDriedSpear ? 230 * RAD : 300 * RAD;
    const rows = 5;
    const cols = pleats * 2 + 1;
    const grid: Vec3[][] = [];
    for (let i = 0; i < rows; i++) {
      const v = i / (rows - 1);
      const row: Vec3[] = [];
      for (let j = 0; j < cols; j++) {
        const u = j / (cols - 1) - 0.5;
        const ang = u * span;
        // Rounded / oval sun-palm contour
        const rEdge = fanR * (isDriedSpear ? 1.15 - 0.25 * Math.pow(u * 2, 2) : 1.0);
        const rad = 8 + v * rEdge;
        const zigzag = (j % 2 === 0 ? 1 : -1) * (isDriedSpear ? 5.5 : 7.5) * v;
        const x = Math.sin(ang) * rad;
        const z = Math.cos(ang) * rad;
        const y = zigzag + Math.pow(v, 2) * 16; // gentle natural forward cup
        row.push(add3(hub, vec3(x, y, z)));
      }
      grid.push(row);
    }
    parts.push({ shape: "sheet", rows: grid, at: vec3(0, 0, 0), material: fanM });
    return parts;
  }

  // 2. Chamaerops (286 שמרופס) — radiating starburst of 22 stiff narrow pointed segments
  if (isChamaerops) {
    const petH = H * 0.44;
    const stemMat = matStem("#4A7634");
    const leafMat = matLeaf("#3A6E30", true);
    parts.push({ shape: "cylinder", rTop: 4.5, rBottom: 5.5, h: petH, at: vec3(0, 0, 0), segments: 8, material: stemMat });
    const hub = vec3(0, 0, petH);
    const nSegs = 22;
    for (let i = 0; i < nSegs; i++) {
      const u = i / (nSegs - 1) - 0.5;
      const ang = u * 270 * RAD;
      const len = (H * 0.54) * (1 - Math.abs(u) * 0.25);
      parts.push(
        sculptedPetal({
          origin: hub,
          az: Math.PI / 2 + ang,
          baseR: 6,
          len,
          wid: 18,
          openRad: 0.72 + Math.abs(u) * 0.3,
          curlRad: 0.22,
          cup: 0.45,
          pointed: 0.95,
          rows: 4,
          cols: 3,
          headTiltRad: 0.85,
          material: leafMat,
        }),
      );
    }
    return parts;
  }

  // 3. Pinnate palms (237 Areca 1m, 076 Chamaedorea, 258 Cycas sago)
  const isAreca = name.includes("אריקה");
  const rachisMat = matStem(isCycas ? "#94B24E" : "#4E823A");
  const leafMat = matLeaf(isCycas ? "#1F5228" : "#2D6A30", true);
  const archFwd = isCycas ? H * 0.14 : isAreca ? H * 0.34 : H * 0.26;
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, archFwd, H * 0.94), isAreca ? 6.5 : 4.5, 1.5, vec3(0, -archFwd * 0.15, H * 0.12), rachisMat, 7, 16);
  parts.push({ shape: "cylinder", rTop: 5, rBottom: 5.8, h: 30, at: vec3(0, 0, 0), segments: 7, material: rachisMat });
  parts.push(stem.part);

  const pairs = isCycas ? 24 : isAreca ? 20 : 13;
  for (let i = 0; i < pairs; i++) {
    const t = (isCycas ? 0.18 : 0.24) + (i / (pairs - 1)) * (isCycas ? 0.78 : 0.74);
    const p = stem.at(t);
    const env = Math.sin(Math.PI * (0.12 + 0.84 * (i / (pairs - 1))));
    const len = (isAreca ? 240 : isCycas ? 115 : 155) * env;
    const wid = isCycas ? 8 : isAreca ? 16 : 24;
    for (const side of [-1, 1]) {
      parts.push(
        sculptedLeaf({
          origin: p,
          az: (side > 0 ? 0.25 : Math.PI - 0.25) + (1 - t) * side * 0.1,
          len,
          wid,
          liftDeg: isCycas ? 24 : 30,
          droopDeg: isCycas ? 16 : isAreca ? 58 : 42,
          foldDeg: 28,
          pointed: 0.95,
          material: leafMat,
          rows: 4,
          cols: 3,
        }),
      );
    }
  }
  return parts;
}

// ── FERNS & ASPARAGUS GREENERY (Fresh, Bleached, Painted, Preserved) ────────────────────────────

function buildFernOrAsparagus(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);
  const isBleached = name.includes("מולבן");
  const isDyed = name.includes("חנוט") || name.includes("צבוע");
  const leafCol = isBleached ? "#F2EAD8" : isDyed ? col : isGreenish(col) ? col : "#3A6E34";
  const leafMat = matPetal(leafCol, isDyed ? "satin" : "matte");
  const stemMat = matStem(isBleached ? "#E0D5BE" : isDyed ? shadeHex(leafCol, 0.78) : "#2D4A26");

  // 019 אספרגוס מאירי (Foxtail fern) — single long arching fuzzy cylindrical bottlebrush plume
  if (name.includes("מאירי")) {
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, H * 0.22, H * 0.94), 3.4, 1.4, vec3(4, 10, H * 0.08), stemMat, 6, 14);
    parts.push({ shape: "cylinder", rTop: 3.4, rBottom: 3.8, h: 25, at: vec3(0, 0, 0), segments: 6, material: stemMat });
    parts.push(stem.part);
    const plumeM = matPetal("#5A9E3C");
    for (let i = 0; i < 42; i++) {
      const u = i / 41;
      const p = stem.at(0.14 + u * 0.84);
      const az = i * GOLDEN;
      const env = Math.sin(Math.PI * (0.1 + 0.88 * u));
      parts.push(sculptedLeaf({ origin: p, az, len: 36 * env + 8, wid: 12, liftDeg: 35, droopDeg: 25, foldDeg: 18, pointed: 0.9, material: plumeM, rows: 3, cols: 3 }));
    }
    return parts;
  }

  // 020 אספרגוס מרוקלאדיוס — mini tree-like stem with tiered dark-green pompon needle tufts
  if (name.includes("מרוקלאדיוס")) {
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 6, H * 0.92), 3.6, 1.4, vec3(4, 6, 0), matStem("#7A684C"), 6, 12);
    parts.push({ shape: "cylinder", rTop: 3.6, rBottom: 4.0, h: 25, at: vec3(0, 0, 0), segments: 6, material: matStem("#7A684C") });
    parts.push(stem.part);
    const tuftM = matPetal("#2B5C2E");
    for (let i = 0; i < 14; i++) {
      const u = i / 13;
      const p = stem.at(0.28 + u * 0.70);
      const az = i * GOLDEN;
      const reach = (1 - u * 0.72) * 85;
      const tip = add3(p, vec3(Math.cos(az) * reach, Math.sin(az) * reach, 18));
      parts.push({ shape: "tube", points: [p, tip], r: 1.2, radialSegments: 4, tubularSegments: 4, at: vec3(0, 0, 0), material: matStem("#7A684C") });
      parts.push({ shape: "blob", r: 22 - u * 8, at: tip, seed: seed + i * 7, lumps: 12, rough: 0.34, squash: 0.78, detail: 2, material: tuftM });
    }
    return parts;
  }

  // 021 אספרגוס נשפך (Trailing Sprengeri) — arching runner cascading down with feathery drooping shoots
  if (name.includes("נשפך")) {
    const pts = [vec3(0, 0, 0), vec3(0, 20, H * 0.55), vec3(0, 80, H * 0.92), vec3(0, 170, H * 0.78), vec3(0, 240, H * 0.38)];
    parts.push({ shape: "cylinder", rTop: 3.2, rBottom: 3.5, h: 25, at: vec3(0, 0, 0), segments: 6, material: stemMat });
    parts.push({ shape: "tube", points: pts, r: 2.6, radii: [3.2, 2.8, 2.4, 1.9, 1.4], radialSegments: 6, tubularSegments: 16, at: vec3(0, 0, 0), material: stemMat });
    for (let i = 0; i < 16; i++) {
      const f = (0.35 + (i / 15) * 0.65) * (pts.length - 1);
      const idx = Math.min(pts.length - 2, Math.floor(f));
      const u = f - idx;
      const p = vec3(pts[idx].x + (pts[idx + 1].x - pts[idx].x) * u, pts[idx].y + (pts[idx + 1].y - pts[idx].y) * u, pts[idx].z + (pts[idx + 1].z - pts[idx].z) * u);
      const side = i % 2 === 0 ? 1 : -1;
      parts.push({ shape: "frond", len: 110, w: 36, at: p, rotDeg: side * 48 + (rnd() - 0.5) * 20, liftDeg: -10, droopDeg: 65, leaflets: 8, foldDeg: 22, material: leafMat });
    }
    return parts;
  }

  // 017/018 אספרגוס ורגטוס (fresh & dyed preserved) — airy fanning cloud of fine needle branchlets
  if (name.includes("ורגטוס")) {
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 10, H * 0.92), 3.4, 1.4, vec3(4, 6, 0), stemMat, 6, 12);
    parts.push({ shape: "cylinder", rTop: 3.4, rBottom: 3.6, h: 25, at: vec3(0, 0, 0), segments: 6, material: stemMat });
    parts.push(stem.part);
    for (let i = 0; i < 18; i++) {
      const u = i / 17;
      const p = stem.at(0.32 + u * 0.66);
      const az = i * GOLDEN;
      const len = (1 - u * 0.55) * 145;
      parts.push({ shape: "frond", len, w: 42 * (1 - u * 0.4), at: p, rotDeg: (az * 180) / Math.PI - 90, liftDeg: 38 - u * 10, droopDeg: 42, leaflets: 10, foldDeg: 14, material: leafMat });
    }
    return parts;
  }

  // 022/023/246 אספרגוס פלומוזיס / פלימוזיס (fresh, bleached, painted) — flat horizontal lacy triangular tiers!
  if (name.includes("פלומוזיס") || name.includes("פלימוזיס")) {
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 16, H * 0.94), 2.8, 1.2, vec3(6, 10, 0), stemMat, 6, 12);
    parts.push({ shape: "cylinder", rTop: 2.8, rBottom: 3.0, h: 20, at: vec3(0, 0, 0), segments: 6, material: stemMat });
    parts.push(stem.part);
    for (let tier = 0; tier < 6; tier++) {
      const u = tier / 5;
      const p = stem.at(0.28 + u * 0.68);
      const scale = 1 - u * 0.42;
      const az = tier * 1.4;
      for (const side of [-1, 1]) {
        parts.push({ shape: "frond", len: 135 * scale, w: 68 * scale, at: p, rotDeg: (az * 180) / Math.PI + side * 42, liftDeg: 10, droopDeg: 26, leaflets: 12, foldDeg: 10, material: leafMat });
      }
    }
    return parts;
  }

  // 289 שרך עלה האור (Leatherleaf fern) — broad triangular 2×-pinnate frond!
  if (name.includes("עלה האור")) {
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 26, H * 0.95), 3.2, 1.0, vec3(0, -10, 12), stemMat, 6, 14);
    parts.push({ shape: "cylinder", rTop: 3.2, rBottom: 3.6, h: 25, at: vec3(0, 0, 0), segments: 6, material: stemMat });
    parts.push(stem.part);
    const pairs = 9;
    for (let i = 0; i < pairs; i++) {
      const u = i / (pairs - 1);
      const p = stem.at(0.24 + u * 0.72);
      const len = (1 - u * 0.82) * 195;
      for (const side of [-1, 1]) {
        parts.push({ shape: "frond", len, w: len * 0.48, at: p, rotDeg: side > 0 ? -75 + u * 25 : 75 - u * 25, liftDeg: 22, droopDeg: 28, leaflets: Math.max(4, Math.round(9 * (1 - u * 0.6))), foldDeg: 12, material: leafMat });
      }
    }
    return parts;
  }

  // 287 שרך אפור (Blue-star), 288 שרך ברזל (Holly/Iron), 290 שרך שרון (Sword fern)
  const isSword = name.includes("שרון");
  const isGrey = name.includes("אפור");
  const frondCol = isSword ? "#72B442" : isGrey ? "#467670" : "#225028";
  const fMat = matLeaf(frondCol, !isGrey);
  const stem = curvedTube(vec3(0, 0, 0), vec3(0, H * 0.22, H * 0.94), 3.0, 1.0, vec3(0, -12, 18), stemMat, 6, 14);
  parts.push({ shape: "cylinder", rTop: 3.0, rBottom: 3.4, h: 25, at: vec3(0, 0, 0), segments: 6, material: stemMat });
  parts.push(stem.part);

  const pairs = isSword ? 26 : isGrey ? 10 : 12;
  for (let i = 0; i < pairs; i++) {
    const u = i / (pairs - 1);
    const p = stem.at(0.18 + u * 0.78);
    const env = Math.sin(Math.PI * (0.14 + 0.82 * u));
    const len = (isSword ? 48 : isGrey ? 105 : 76) * env;
    const wid = isSword ? 11 : isGrey ? 24 : 26;
    for (const side of [-1, 1]) {
      parts.push(
        sculptedLeaf({
          origin: p,
          az: side > 0 ? 0.15 + u * 0.35 : Math.PI - 0.15 - u * 0.35,
          len,
          wid,
          liftDeg: 18,
          droopDeg: 24,
          foldDeg: 14,
          wave: isGrey ? 0.32 : 0.08,
          pointed: isSword ? 0.25 : 0.8,
          material: fMat,
          rows: 4,
          cols: 3,
        }),
      );
    }
  }
  return parts;
}

// ── EUCALYPTUS (Fresh, Giant 2m/3m, Preserved Dyed, Seeded) ─────────────────────────────────────

function buildEucalyptusBranch(name: string, H: number, col: string): Part[] {
  const parts: Part[] = [];
  const isPulverulenta = name.includes("פרובלנטה");
  const isCoin = name.includes("מטבעות") || name.includes("גיינט");
  const isSeeded = name.includes("פרי");
  const isMakor = name.includes("מקור");
  const isGiant = H >= 1500;
  const isDried = name.includes("יבש") || name.includes("חנוט") || name.includes("גוני");

  const leafCol = isPulverulenta ? "#8AA69A" : isDried ? col : isGreenish(col) ? col : "#648C56";
  const leafMat = matPetal(leafCol, isMakor ? "satin" : "matte");
  const tipMat = matPetal(isMakor ? "#9A3C38" : mixHex(leafCol, "#BFD48E", 0.35));
  const stemMat = matStem(isDried ? shadeHex(leafCol, 0.55) : "#6E4A3E");

  const main = curvedTube(vec3(0, 0, 0), vec3(0, H * 0.06, H * 0.96), isGiant ? 9 : 4.0, isGiant ? 3.5 : 1.6, vec3(H * 0.03, H * 0.04, 0), stemMat, 7, 14);
  parts.push({ shape: "cylinder", rTop: isGiant ? 9 : 4, rBottom: isGiant ? 10 : 4.2, h: 30, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  parts.push(main.part);

  // Add side shoots
  const nShoots = isGiant ? 9 : isPulverulenta ? 3 : 5;
  const shoots: { at: (t: number) => Vec3; len: number; az: number }[] = [{ at: main.at, len: H, az: 0 }];
  for (let i = 0; i < nShoots; i++) {
    const t0 = 0.24 + (i / nShoots) * 0.56;
    const az = i * GOLDEN;
    const sLen = H * (0.34 - (i / nShoots) * 0.14);
    const p0 = main.at(t0);
    const p1 = add3(p0, vec3(Math.cos(az) * sLen * 0.55, Math.sin(az) * sLen * 0.55, sLen * 0.85));
    const sh = curvedTube(p0, p1, isGiant ? 4.5 : 2.2, 1.2, vec3(Math.cos(az) * 16, Math.sin(az) * 16, 12), stemMat, 5, 8);
    parts.push(sh.part);
    shoots.push({ at: sh.at, len: sLen, az });
  }

  for (let s = 0; s < shoots.length; s++) {
    const sh = shoots[s];
    const pairs = Math.min(14, Math.max(5, Math.round(sh.len / (isCoin ? 46 : 42))));
    for (let i = 0; i < pairs; i++) {
      const u = (i + 1) / (pairs + 0.5);
      const t = s === 0 ? 0.18 + u * 0.80 : 0.12 + u * 0.86;
      const p = sh.at(t);
      const baseAz = sh.az + (i % 2) * (Math.PI / 2) + 0.3;
      const isRound = isPulverulenta || isCoin;
      const lLen = isSeeded ? 76 : isRound ? (isGiant ? 56 : 38) : 44;
      const lWid = isSeeded ? 16 : isRound ? lLen * 0.92 : 18;
      for (const side of [0, Math.PI]) {
        parts.push(
          sculptedLeaf({
            origin: p,
            az: baseAz + side,
            len: lLen * (1 - u * 0.22),
            wid: lWid * (1 - u * 0.22),
            liftDeg: isSeeded ? -8 : 22,
            droopDeg: isSeeded ? 48 : 20,
            foldDeg: isRound ? 8 : 16,
            pointed: isRound ? 0.06 : 0.78,
            material: u > 0.82 && isMakor ? tipMat : leafMat,
            rows: 4,
            cols: 3,
          }),
        );
      }
      if (isSeeded && i % 3 === 0) {
        parts.push({ shape: "sphere", r: 4.5, at: add3(p, vec3(Math.cos(baseAz) * 12, Math.sin(baseAz) * 12, -8)), segments: 6, material: matStem(shadeHex(leafCol, 0.72)) });
      }
    }
  }
  return parts;
}

// ── GRASSES, REEDS, SEDGES & STRAP FOLIAGE ──────────────────────────────────────────────────────

function buildStrapOrReedGreenery(name: string, H: number, col: string): Part[] {
  const parts: Part[] = [];
  const leafCol = isGreenish(col) ? col : "#4A8236";

  // 232 סנסיווריה - חרבות — rigid upright sword blade with dark-green tiger cross-bands
  if (name.includes("סנסיווריה")) {
    const baseM = matLeaf("#7DA074", true);
    const bandM = matLeaf("#2A4C2C", true);
    parts.push({ shape: "cylinder", rTop: 4, rBottom: 5, h: 16, at: vec3(0, 0, 0), segments: 6, material: baseM });
    parts.push(sculptedLeaf({ origin: vec3(0, 0, 0), az: Math.PI / 2, len: H, wid: 54, liftDeg: 86, droopDeg: 8, foldDeg: 22, twistDeg: 24, pointed: 0.92, material: baseM, rows: 8, cols: 4 }));
    for (let i = 1; i <= 7; i++) {
      const z = H * (i * 0.115);
      const w = 44 * Math.sin(Math.PI * (i * 0.115));
      parts.push({ shape: "box", w, d: 6, h: 12, at: vec3(0, i * 3, z), rotDeg: i * 3, material: bandM });
    }
    return parts;
  }

  // 278 שבטבט (Horsetail) & 158 חונדרו (Cape rush) — bundle of straight hollow jointed green reeds!
  if (name.includes("שבטבט") || name.includes("חונדרו")) {
    const isChondro = name.includes("חונדרו");
    const reedM = matStem(isChondro ? "#2E542C" : "#4E8838");
    const nodeM = matStem(isChondro ? "#7C462A" : "#221E18");
    const nStems = 7;
    for (let i = 0; i < nStems; i++) {
      const az = i === 0 ? 0 : (i * TAU) / (nStems - 1);
      const rr = i === 0 ? 0 : 12;
      const sh = H * (0.90 + (i % 3) * 0.05);
      const top = vec3(Math.cos(az) * (rr + 18), Math.sin(az) * (rr + 18), sh);
      parts.push({ shape: "cylinder", rTop: 3.4, rBottom: 4.2, h: sh, at: vec3(Math.cos(az) * rr, Math.sin(az) * rr, 0), segments: 8, rotDeg: (az * 180) / Math.PI - 90, tiltDeg: i === 0 ? 0 : 2.2, material: reedM });
      for (let n = 1; n <= 6; n++) {
        const nz = (sh * n) / 7;
        parts.push({ shape: "cylinder", rTop: 4.4, rBottom: 4.4, h: isChondro ? 18 : 7, at: vec3(Math.cos(az) * (rr + n * 2.5), Math.sin(az) * (rr + n * 2.5), nz), segments: 8, material: nodeM });
      }
      if (!isChondro) parts.push({ shape: "cylinder", rTop: 0.5, rBottom: 4.2, h: 16, at: top, segments: 7, material: nodeM });
    }
    return parts;
  }

  // 047 גומא דבורה (Umbrella sedge) & 049 גומא פפירוס (Papyrus)
  if (name.includes("גומא")) {
    const isPapyrus = name.includes("פפירוס");
    const stemM = matStem("#3A6E30");
    parts.push({ shape: "cylinder", rTop: 4.2, rBottom: 5.4, h: H * 0.86, at: vec3(0, 0, 0), segments: 7, material: stemM });
    const crown = vec3(0, 0, H * 0.86);
    if (isPapyrus) {
      // Orange-brown basal bracts + starburst umbel of 42 hair-fine green thread rays
      for (let i = 0; i < 6; i++) {
        parts.push(sculptedLeaf({ origin: crown, az: (i * TAU) / 6, len: 34, wid: 10, liftDeg: -10, droopDeg: 35, foldDeg: 10, pointed: 0.9, material: matPetal("#9E6632") }));
      }
      const rayM = matPetal("#4B8636");
      for (let i = 0; i < 40; i++) {
        const az = i * GOLDEN;
        const elev = -0.35 + (i / 40) * 1.45;
        const rLen = 95 + (i % 3) * 18;
        const p1 = add3(crown, vec3(Math.cos(az) * Math.cos(elev) * rLen, Math.sin(az) * Math.cos(elev) * rLen, Math.sin(elev) * rLen - 16));
        parts.push(curvedTube(crown, p1, 1.0, 0.5, vec3(0, 0, 28), rayM, 4, 6).part);
      }
    } else {
      // Umbrella sedge: horizontal whorl of 18 narrow arching bright-green leaf bracts
      const bractM = matLeaf("#4A8436", true);
      for (let i = 0; i < 18; i++) {
        parts.push(sculptedLeaf({ origin: crown, az: (i * TAU) / 18, len: 135, wid: 12, liftDeg: 16, droopDeg: 52, foldDeg: 22, pointed: 0.9, material: bractM }));
      }
    }
    return parts;
  }

  // 045 בלה מקנדה (Belamcanda, 1m): basal sword-leaf fan + tall wiry branching stalks with buds
  if (name.includes("בלה מקנדה")) {
    const leafM = matLeaf("#3A6E34", false);
    const stemM = matStem("#4A7638");
    for (let i = 0; i < 7; i++) {
      const ang = ((i - 3) / 3) * 0.45;
      parts.push(sculptedLeaf({ origin: vec3((i - 3) * 4, 0, 0), az: Math.PI / 2 + ang, len: H * 0.48, wid: 26, liftDeg: 78 - Math.abs(i - 3) * 8, droopDeg: 16, foldDeg: 22, pointed: 0.9, material: leafM }));
    }
    const stalk = curvedTube(vec3(0, 0, 0), vec3(0, 12, H * 0.72), 4.0, 2.2, vec3(6, 8, 0), stemM, 6, 12);
    parts.push({ shape: "cylinder", rTop: 4, rBottom: 4.4, h: 30, at: vec3(0, 0, 0), segments: 6, material: stemM });
    parts.push(stalk.part);
    for (let i = 0; i < 6; i++) {
      const az = i * GOLDEN;
      const tip = vec3(Math.cos(az) * 75, Math.sin(az) * 75, H - 24 - (i % 3) * 36);
      parts.push(curvedTube(stalk.at(0.75 + (i % 3) * 0.1), tip, 1.8, 1.0, vec3(Math.cos(az) * 18, Math.sin(az) * 18, 18), stemM, 5, 7).part);
      addLilyBud(parts, tip, 26, 4.5, i % 3 === 0 ? "#E89262" : "#6A9A42", az - Math.PI / 2, 0.25);
    }
    return parts;
  }

  // 001 אוקורוס, 071/072 דיאנלה, 172 ירקה ירוקה, 240 פורמיום, 249 פמפס ירוק: fountain of arching strap blades!
  const isDianellaVar = name === "דיאנלה" || name.includes("דיאנלה") && !name.includes("ירוקה");
  const isDianellaStalk = name.includes("דיאנלה ירוקה");
  const isPhormium = name.includes("פורמיום");
  const isYarka = name.includes("ירקה");
  const bladeMat = matLeaf(isPhormium ? "#4D7242" : isYarka ? "#265828" : leafCol, true);
  const stripeMat = matPetal(isPhormium ? "#E6D29E" : "#F4F2DC");
  const bronzeMat = matPetal("#945A48");

  let baseZ = 0;
  if (isDianellaStalk) {
    baseZ = H * 0.44;
    parts.push({ shape: "cylinder", rTop: 5, rBottom: 5.5, h: baseZ, at: vec3(0, 0, 0), segments: 8, material: matStem("#8CA852") });
  } else {
    parts.push({ shape: "cylinder", rTop: 6, rBottom: 8, h: 24, at: vec3(0, 0, 0), segments: 8, material: bladeMat });
  }

  const nBlades = isYarka ? 6 : isPhormium ? 8 : 13;
  for (let i = 0; i < nBlades; i++) {
    const az = (i * TAU) / nBlades + (i % 2) * 0.14;
    const len = (H - baseZ) * (0.86 + (i % 3) * 0.10);
    const wid = isYarka ? 10 : isPhormium ? 32 : 16;
    parts.push(
      sculptedLeaf({
        origin: vec3(Math.cos(az) * 4, Math.sin(az) * 4, baseZ),
        az,
        len,
        wid,
        liftDeg: isPhormium ? 82 : 76 - (i % 3) * 8,
        droopDeg: isYarka ? 95 : isPhormium ? 24 : 58,
        foldDeg: 26,
        pointed: 0.95,
        material: bladeMat,
        rows: 7,
        cols: 3,
      }),
    );
    if (isDianellaVar || isPhormium) {
      parts.push(
        sculptedLeaf({
          origin: vec3(Math.cos(az) * 5, Math.sin(az) * 5, baseZ + 10),
          az: az + 0.03,
          len: len * 0.92,
          wid: wid * 0.34,
          liftDeg: isPhormium ? 82 : 76 - (i % 3) * 8,
          droopDeg: isPhormium ? 24 : 58,
          foldDeg: 20,
          pointed: 0.95,
          material: isPhormium && i % 2 === 0 ? bronzeMat : stripeMat,
          rows: 7,
          cols: 3,
        }),
      );
    }
  }
  return parts;
}

// ── WOODY BRANCHES, RUSCUS, OLIVE, MYRTLE, DRACAENA, VINES & CURLY WILLOW ───────────────────────

function buildWoodyBranchOrVine(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);

  // 229/230/231 סליקס (Curly / corkscrew willow — natural & painted glossy red/white/grey)
  if (name.includes("סליקס")) {
    const isGiant = name.includes("ענק");
    const isPainted = name.includes("צבוע");
    const branchCol = isPainted ? col : isGiant ? "#B86C34" : "#3E3028";
    const mat = isPainted ? matGloss(branchCol) : matStem(branchCol);
    const nStems = 5;
    for (let s = 0; s < nStems; s++) {
      const az0 = (s * TAU) / nStems;
      const pts: Vec3[] = [];
      const radii: number[] = [];
      const sh = H * (0.86 + (s % 3) * 0.07);
      const rBase = isGiant ? 10 : 6;
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        const amp = (14 + u * (isGiant ? 75 : 48)) * Math.sin(u * Math.PI);
        const angle = az0 + u * TAU * 2.2;
        pts.push(vec3(Math.cos(az0) * (10 + u * 65) + Math.cos(angle) * amp, Math.sin(az0) * (10 + u * 65) + Math.sin(angle) * amp, sh * u));
        radii.push(Math.max(1.2, rBase * (1 - u * 0.78)));
      }
      parts.push({ shape: "tube", points: pts, r: rBase * 0.6, radii, radialSegments: 6, tubularSegments: 24, at: vec3(0, 0, 0), material: mat });
      // Curly side twigs
      for (const idx of [6, 9]) {
        const p0 = pts[idx];
        const tAz = az0 + idx * 1.1;
        const twPts = [
          p0,
          add3(p0, vec3(Math.cos(tAz) * 45, Math.sin(tAz) * 45, sh * 0.08)),
          add3(p0, vec3(Math.cos(tAz + 0.8) * 75, Math.sin(tAz + 0.8) * 75, sh * 0.16)),
        ];
        parts.push({ shape: "tube", points: twPts, r: 2.2, radii: [3.2, 2.0, 1.0], radialSegments: 5, tubularSegments: 10, at: vec3(0, 0, 0), material: mat });
      }
    }
    parts.push({ shape: "cylinder", rTop: 8, rBottom: 10, h: 30, at: vec3(0, 0, 0), segments: 8, material: mat });
    return parts;
  }

  // 079 דרצנה ענף גבוה — ringed bare cane + dramatic starburst crown of sword leaves
  if (name.includes("דרצנה")) {
    const caneH = H * 0.56;
    const caneMat = matStem("#8C8272");
    parts.push({ shape: "cylinder", rTop: 9, rBottom: 11, h: caneH, at: vec3(0, 0, 0), segments: 10, material: caneMat });
    const leafM = matLeaf("#3A6E34", true);
    const edgeM = matPetal("#EAE6B2");
    const crown = vec3(0, 0, caneH);
    for (let i = 0; i < 22; i++) {
      const az = i * GOLDEN;
      const tier = i / 21;
      parts.push(sculptedLeaf({ origin: add3(crown, vec3(0, 0, tier * 24)), az, len: 185 - tier * 40, wid: 16, liftDeg: 18 + tier * 52, droopDeg: 45 - tier * 18, foldDeg: 20, pointed: 0.95, material: i % 3 === 0 ? edgeM : leafM }));
    }
    return parts;
  }

  // 263/264 קיסוס & 265/266 קיסוסית — long climbing/trailing vine with lobed ivy or smilax leaves
  if (name.includes("קיסוס")) {
    const isVar = name.includes("ענפים");
    const isThorny = name.includes("קוצנית");
    const isSmilax = name.includes("קיסוסית") && !isThorny;
    const stemMat = matStem("#5A4A36");
    const leafMat = matLeaf(isSmilax ? "#4B8636" : "#2D5E2E", true);
    const varMat = matPetal("#EFEAD4");
    const vineH = Math.min(H, 1800);
    const pts: Vec3[] = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      pts.push(vec3(Math.sin(u * TAU * 1.4) * 55, Math.cos(u * TAU * 1.1) * 45, vineH * u));
    }
    parts.push({ shape: "cylinder", rTop: 4, rBottom: 4.5, h: 25, at: vec3(0, 0, 0), segments: 6, material: stemMat });
    parts.push({ shape: "tube", points: pts, r: 3.0, radii: pts.map((_, i) => 4.0 - i * 0.22), radialSegments: 6, tubularSegments: 22, at: vec3(0, 0, 0), material: stemMat });

    const nNodes = isSmilax ? 32 : 24;
    for (let i = 1; i <= nNodes; i++) {
      const f = (i / (nNodes + 1)) * (pts.length - 1);
      const idx = Math.min(pts.length - 2, Math.floor(f));
      const u = f - idx;
      const p = vec3(pts[idx].x + (pts[idx + 1].x - pts[idx].x) * u, pts[idx].y + (pts[idx + 1].y - pts[idx].y) * u, pts[idx].z + (pts[idx + 1].z - pts[idx].z) * u);
      const az = i * GOLDEN;
      if (isThorny) {
        for (let k = 0; k < 3; k++) {
          parts.push(sculptedLeaf({ origin: p, az: az + k * 0.7, len: 76, wid: 8, liftDeg: 18, droopDeg: 45, foldDeg: 18, pointed: 0.95, material: leafMat }));
        }
      } else if (isSmilax) {
        parts.push(sculptedLeaf({ origin: p, az, len: 38, wid: 26, liftDeg: 12, droopDeg: 32, foldDeg: 16, pointed: 0.6, material: leafMat }));
      } else {
        // 3-lobed ivy leaf
        const lMat = isVar && i % 3 === 0 ? varMat : leafMat;
        parts.push(sculptedLeaf({ origin: p, az, len: 68, wid: 48, liftDeg: 14, droopDeg: 34, foldDeg: 14, pointed: 0.75, material: lMat }));
        for (const s of [-0.72, 0.72]) {
          parts.push(sculptedLeaf({ origin: p, az: az + s, len: 42, wid: 28, liftDeg: 14, droopDeg: 28, foldDeg: 12, pointed: 0.75, material: leafMat }));
        }
      }
    }
    return parts;
  }

  // 171 יעלי & 233 ספארי סן סט (Leucadendron) — narrow upright olive leaves + crimson-yellow tulip bract cups!
  if (name.includes("יעלי") || name.includes("ספארי")) {
    const isSafari = name.includes("ספארי");
    const stemMat = matStem("#7A2C2A");
    const leafMat = matLeaf("#566E38", false);
    const bractOuter = matPetal(isSafari ? "#9C1E2C" : "#C8342A");
    const bractInner = matPetal(isSafari ? "#B82834" : "#EFE284");
    const main = curvedTube(vec3(0, 0, 0), vec3(0, 8, H * 0.72), 4.8, 3.4, vec3(4, 6, 0), stemMat, 7, 12);
    parts.push({ shape: "cylinder", rTop: 4.8, rBottom: 5.2, h: 25, at: vec3(0, 0, 0), segments: 7, material: stemMat });
    parts.push(main.part);
    const branches = isSafari ? 5 : 3;
    for (let b = 0; b < branches; b++) {
      const az = b === 0 ? 0 : (b * TAU) / (branches - 1);
      const reach = b === 0 ? 8 : 56;
      const top = vec3(Math.cos(az) * reach, Math.sin(az) * reach, H - (b === 0 ? 32 : 52 + (b % 2) * 18));
      const br = curvedTube(main.at(0.55 + (b % 2) * 0.2), top, 2.8, 2.0, vec3(Math.cos(az) * 16, Math.sin(az) * 16, 14), stemMat, 6, 8);
      parts.push(br.part);
      for (let i = 0; i < 8; i++) {
        parts.push(sculptedLeaf({ origin: br.at(0.18 + i * 0.09), az: i * GOLDEN, len: 52, wid: 12, liftDeg: 62, droopDeg: 18, foldDeg: 16, pointed: 0.85, material: leafMat }));
      }
      // Crown of coloured tulip-like Leucadendron bracts
      for (let k = 0; k < 10; k++) {
        parts.push(
          sculptedPetal({
            origin: top,
            az: k * GOLDEN,
            baseR: 5,
            len: k < 5 ? 48 : 36,
            wid: 18,
            openRad: k < 5 ? 0.42 : 0.18,
            curlRad: 0.12,
            cup: 0.42,
            pointed: 0.8,
            rows: 4,
            cols: 3,
            material: k < 5 ? bractOuter : bractInner,
          }),
        );
      }
      parts.push({ shape: "sphere", r: 7, at: add3(top, vec3(0, 0, 12)), segments: 7, material: matStem("#6A3E24") });
    }
    return parts;
  }

  // 069/070 גרין בל / גרינבל (Thlaspi pennycress) — slender stems with dense racemes of flat round coin pods
  if (name.includes("גרין בל") || name.includes("גרינבל")) {
    const isDry = name.includes("מיובש");
    const stM = matStem(isDry ? DRY_STRAW : "#5D8C3E");
    const podM = matPetal(isDry ? "#C9AE74" : "#88BC44");
    for (let s = 0; s < 5; s++) {
      const az = (s * TAU) / 5;
      const top = vec3(Math.cos(az) * 58, Math.sin(az) * 58, H * (0.86 + (s % 3) * 0.07));
      const br = curvedTube(vec3(0, 0, 0), top, 2.2, 1.0, vec3(Math.cos(az) * 20, Math.sin(az) * 20, 0), stM, 5, 10);
      parts.push(br.part);
      for (let i = 0; i < 16; i++) {
        const t = 0.46 + (i / 15) * 0.52;
        const p = br.at(t);
        const paz = i * GOLDEN;
        const pp = add3(p, vec3(Math.cos(paz) * 14, Math.sin(paz) * 14, 0));
        parts.push({ shape: "cylinder", rTop: 5.5, rBottom: 5.5, h: 1.5, at: pp, rotDeg: (paz * 180) / Math.PI, tiltDeg: 72, segments: 8, material: podM });
      }
    }
    parts.push({ shape: "cylinder", rTop: 4, rBottom: 4.5, h: 25, at: vec3(0, 0, 0), segments: 6, material: stM });
    return parts;
  }

  // 217/218 סביון מאפיר (Dusty Miller) & 173 כוחיה (Kochia) — felted silver-grey foliage
  if (name.includes("סביון") || name.includes("כוחיה")) {
    const silverM = matPetal("#B4BEB6", "matte");
    const stM = matStem("#9AA69E");
    const isSingleLeaf = name.includes("עלים");
    const stem = curvedTube(vec3(0, 0, 0), vec3(0, 10, H * (isSingleLeaf ? 0.52 : 0.88)), 4.0, 2.2, vec3(4, 6, 0), stM, 7, 12);
    parts.push({ shape: "cylinder", rTop: 4, rBottom: 4.2, h: 25, at: vec3(0, 0, 0), segments: 7, material: stM });
    parts.push(stem.part);
    if (isSingleLeaf) {
      const hub = stem.at(1);
      for (let i = 0; i < 7; i++) {
        const u = (i / 6) * 2 - 1;
        parts.push(sculptedLeaf({ origin: hub, az: Math.PI / 2 + u * 1.2, len: 135 - Math.abs(u) * 35, wid: 48, liftDeg: 62, droopDeg: 24, foldDeg: 14, wave: 0.35, pointed: 0.35, material: silverM }));
      }
    } else {
      const nL = name.includes("כוחיה") ? 28 : 14;
      for (let i = 0; i < nL; i++) {
        const u = i / (nL - 1);
        const p = stem.at(0.24 + u * 0.74);
        parts.push(
          sculptedLeaf({
            origin: p,
            az: i * GOLDEN,
            len: name.includes("כוחיה") ? (1 - u * 0.6) * 58 : 88 - u * 24,
            wid: name.includes("כוחיה") ? 14 : 46,
            liftDeg: name.includes("כוחיה") ? 55 : 28,
            droopDeg: 28,
            foldDeg: 18,
            wave: 0.35,
            pointed: 0.4,
            material: silverM,
          }),
        );
      }
    }
    return parts;
  }

  // General woody leafy branch (Ruscus, Curly/Dyed Ruscus, Olive, Myrtle, Rosemary, Pittosporum,
  // Cocculus, Guava, Murraya, Pepper Tree, Nandina, Acacia, Thuja, Grevillea, Ligustrum, Viburnum, Basil)
  const isDyedRuscus = name.includes("רוסקוס") && name.includes("צבוע");
  const isCurlyRuscus = name.includes("מסולסל");
  const isOlive = name.includes("זית");
  const isRosemary = name.includes("רוזמרין");
  const isBasil = name.includes("ריחן");
  const isBerryBranch = name.includes("לוגיסטרום") || name.includes("מורן");
  const isPinnate = name.includes("אקציה") || name.includes("פילפלון") || name.includes("ננדיה") || name.includes("מוראה") || name.includes("גרבילאה") || name.includes("ברוש");
  const isVariegated = name.includes("מגוון") || name.includes("פיטוספורום קצר");
  const isLargeLeaf = name.includes("סהרון") || name.includes("גוייאבה") || name.includes("פיטוספורום");

  const stemCol = isDyedRuscus
    ? col
    : isBasil
      ? "#5E2438"
      : isOlive || isRosemary || isPinnate || isBerryBranch
        ? WOODY_STEM
        : DARK_STEM;
  const baseLeafCol = isDyedRuscus
    ? col
    : isOlive
      ? "#769070"
      : name.includes("אקציה")
        ? "#7A9486"
        : name.includes("ננדיה")
          ? "#5E7238"
          : name.includes("ברוש")
            ? "#5E9638"
            : name.includes("גוייאבה")
              ? "#7EA642"
              : isGreenish(col)
                ? col
                : DARK_LEAF;

  const stemMat = matStem(stemCol);
  const leafMat = matLeaf(baseLeafCol, !isOlive && !name.includes("אקציה"));
  const accentMat = matPetal(
    isVariegated
      ? "#F0ECD2"
      : name.includes("ננדיה")
        ? "#A83E30"
        : name.includes("אקציה")
          ? "#8E6E92"
          : name.includes("גרבילאה מוזהבת")
            ? "#B27A3C"
            : name.includes("גרבילאה איבנהו")
              ? "#9E4638"
              : mixHex(baseLeafCol, "#9EC456", 0.35),
  );

  const main = curvedTube(vec3(0, 0, 0), vec3(0, 12, H * 0.94), 4.5, 1.8, vec3(6, 8, 0), stemMat, 7, 14);
  parts.push({ shape: "cylinder", rTop: 4.5, rBottom: 4.8, h: 25, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  parts.push(main.part);

  // Side branches
  const nSide = isRosemary ? 2 : 5;
  const branches: { at: (t: number) => Vec3; az: number; len: number }[] = [{ at: main.at, az: 0, len: H }];
  for (let i = 0; i < nSide; i++) {
    const t0 = 0.28 + (i / nSide) * 0.48;
    const az = i * GOLDEN;
    const len = H * (0.38 - (i / nSide) * 0.12);
    const p0 = main.at(t0);
    const p1 = add3(p0, vec3(Math.cos(az) * len * 0.58, Math.sin(az) * len * 0.58, len * 0.82));
    const br = curvedTube(p0, p1, 2.4, 1.2, vec3(Math.cos(az) * 12, Math.sin(az) * 12, 12), stemMat, 5, 8);
    parts.push(br.part);
    branches.push({ at: br.at, az, len });
  }

  for (let b = 0; b < branches.length; b++) {
    const br = branches[b];
    if (isPinnate) {
      const nFronds = b === 0 ? 9 : 5;
      for (let i = 0; i < nFronds; i++) {
        const u = i / Math.max(1, nFronds - 1);
        const p = br.at(0.22 + u * 0.74);
        const az = br.az + i * GOLDEN;
        parts.push({
          shape: "frond",
          len: name.includes("פילפלון") ? 135 : 95,
          w: name.includes("ברוש") ? 46 : 36,
          at: p,
          rotDeg: (az * 180) / Math.PI - 90,
          liftDeg: name.includes("פילפלון") ? -5 : 28,
          droopDeg: name.includes("פילפלון") ? 72 : 34,
          leaflets: name.includes("ברוש") ? 10 : 8,
          foldDeg: 18,
          material: u > 0.72 && (name.includes("ננדיה") || name.includes("אקציה") || name.includes("גרבילאה")) ? accentMat : leafMat,
        });
      }
      continue;
    }

    const nLeaves = isRosemary ? 34 : isLargeLeaf ? 8 : 14;
    for (let i = 0; i < nLeaves; i++) {
      const u = i / Math.max(1, nLeaves - 1);
      const t = b === 0 ? 0.18 + u * 0.80 : 0.15 + u * 0.82;
      const p = br.at(t);
      const az = br.az + i * GOLDEN;
      const len = isRosemary ? 32 : isLargeLeaf ? 86 : isOlive ? 54 : name.includes("הדס") || name.includes("מריסיניה") ? 28 : 58;
      const wid = isRosemary ? 5 : isLargeLeaf ? 42 : isOlive ? 13 : name.includes("הדס") || name.includes("מריסיניה") ? 16 : isCurlyRuscus ? 34 : 24;
      parts.push(
        sculptedLeaf({
          origin: p,
          az,
          len: len * (1 - u * 0.18),
          wid: wid * (1 - u * 0.18),
          liftDeg: isRosemary ? 62 : 28,
          droopDeg: isRosemary ? 12 : 26,
          foldDeg: 16,
          wave: isCurlyRuscus ? 0.42 : 0.06,
          twistDeg: isCurlyRuscus ? 28 : 0,
          pointed: name.includes("מריסיניה") ? 0.15 : 0.75,
          material: isVariegated && i % 3 === 0 ? accentMat : leafMat,
          rows: 4,
          cols: 3,
        }),
      );
    }

    // Berry clusters for Ligustrum (pale green) & Viburnum Tinus (metallic blue-black)
    if (isBerryBranch) {
      const berryM = matGloss(name.includes("מורן") ? "#222A3E" : "#9EC26E");
      const tip = br.at(1);
      for (let k = 0; k < 14; k++) {
        const az = k * GOLDEN;
        const rr = 8 + (k % 3) * 10;
        parts.push({ shape: "sphere", r: 4.5, at: add3(tip, vec3(Math.cos(az) * rr, Math.sin(az) * rr, 6 + (k % 2) * 8)), segments: 6, material: berryM });
      }
    }

    // Flowering basil dark burgundy-black flower spikes at branch tips
    if (isBasil) {
      const tip = br.at(1);
      const spikeM = matPetal("#3C1624");
      for (let k = 0; k < 7; k++) {
        parts.push({ shape: "blob", r: 9 - k * 0.7, at: add3(tip, vec3(0, 0, k * 11)), seed: seed + b * 11 + k, lumps: 7, rough: 0.25, detail: 1, material: spikeM });
      }
    }
  }
  return parts;
}

// ── MOSS (208 grey reindeer, 209 preserved apple-green, 210 ball/cushion, 211 flat sheet) ───────

function buildMossSpecimen(name: string, W: number, D: number, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);
  if (name.includes("פלאט")) {
    // 211 מוס טרי-פלאט — continuous feathery bright yellow-green sheet moss carpet mat on z=0
    const m1 = matPetal("#68A234", "matte");
    const m2 = matPetal("#84BC42", "matte");
    const hw = Math.max(160, W * 0.48);
    const hd = Math.max(120, D * 0.48);
    parts.push({ shape: "box", w: hw * 1.9, d: hd * 1.9, h: 18, at: vec3(0, 0, 0), material: matMatte("#4E7828") });
    for (let i = 0; i < 24; i++) {
      const x = (rnd() - 0.5) * hw * 1.75;
      const y = (rnd() - 0.5) * hd * 1.75;
      const br = 30 + rnd() * 18;
      parts.push({ shape: "blob", r: br, at: vec3(x, y, Math.max(18, br * 0.36 + 6)), seed: seed + i * 7, lumps: 12, rough: 0.22, squash: 0.34, detail: 2, material: i % 2 === 0 ? m1 : m2 });
    }
    return parts;
  }

  if (name.includes("ball")) {
    // 210 מוס טרי-BALL — 4 rounded velvety forest-green dome cushions resting on z=0
    const m1 = matPetal("#447430", "matte");
    const m2 = matPetal("#5A8C3C", "matte");
    const spots: [number, number, number][] = [
      [0, 0, 74],
      [78, 32, 54],
      [-74, 24, 58],
      [12, -74, 52],
    ];
    spots.forEach(([x, y, r], i) => {
      parts.push({ shape: "blob", r, at: vec3(x, y, r * 0.62), seed: seed + i * 13, lumps: 14, rough: 0.14, squash: 0.62, detail: 3, material: i % 2 === 0 ? m1 : m2 });
    });
    return parts;
  }

  // 208 מוס אפור טבעי & 209 מוס חנוט — spongy coral-like reindeer moss cushion cluster
  const isPreserved = name.includes("חנוט");
  const baseC = isPreserved ? "#72B834" : "#9BA496";
  const m1 = matPetal(baseC, "matte");
  const m2 = matPetal(shadeHex(baseC, 1.12), "matte");
  const m3 = matPetal(shadeHex(baseC, 0.85), "matte");
  const spread = Math.min(130, Math.max(80, H * 0.75));
  for (let i = 0; i < 18; i++) {
    const rr = i === 0 ? 0 : Math.sqrt(i / 18) * spread;
    const az = i * GOLDEN;
    const r = 34 + (1 - rr / spread) * 24;
    parts.push({
      shape: "blob",
      r,
      at: vec3(Math.cos(az) * rr, Math.sin(az) * rr, r * 0.88),
      seed: seed + i * 17,
      lumps: 13,
      rough: 0.28,
      squash: 0.78,
      detail: 2,
      material: i % 3 === 0 ? m1 : i % 3 === 1 ? m2 : m3,
    });
  }
  return parts;
}

// ── DRIED FLOWERS, PLUMES, GRAINS, SEED PODS, COTTON, HAY BALES & PINE CONES ────────────────────

function buildHayBale(W: number, D: number, H: number, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);
  const bw = Math.max(90, W);
  const bd = Math.max(60, D);
  const bh = Math.max(50, H);
  const coreM = matMatte("#CEAA58");
  const straw1 = matPetal("#DEC070", "matte");
  const straw2 = matPetal("#B89242", "matte");
  const twineM = matStem("#5A4228");

  // Compressed rectangular straw bale body resting cleanly on z=0
  parts.push({ shape: "box", w: bw, d: bd, h: bh, at: vec3(0, 0, 0), material: coreM });

  // 2 tight binder twine loops around the bale
  for (const fx of [-0.26, 0.26]) {
    const x = bw * fx;
    parts.push({ shape: "box", w: Math.max(4, bw * 0.015), d: bd + 8, h: bh + 8, at: vec3(x, 0, 0), material: twineM });
  }

  // Shaggy golden straw wisps sticking out organically across top, sides and ends
  const nStraws = 56;
  const sLen = Math.min(95, bw * 0.24);
  for (let i = 0; i < nStraws; i++) {
    const face = i % 3;
    const sx = (rnd() - 0.5) * bw * 0.96;
    const sy = (rnd() - 0.5) * bd * 0.96;
    const sz = rnd() * bh * 0.95;
    const p0 =
      face === 0
        ? vec3(sx, sy, bh)
        : face === 1
          ? vec3(sx, (i % 2 === 0 ? 1 : -1) * (bd * 0.5), sz)
          : vec3((i % 2 === 0 ? 1 : -1) * (bw * 0.5), sy, sz);
    const p1 = add3(p0, vec3((rnd() - 0.5) * sLen, (rnd() - 0.5) * sLen, (rnd() - 0.3) * sLen * 0.6));
    parts.push({ shape: "tube", points: [p0, p1], r: Math.max(1.5, bh * 0.018), radialSegments: 4, tubularSegments: 3, at: vec3(0, 0, 0), material: i % 2 === 0 ? straw1 : straw2 });
  }
  return parts;
}

function buildPampasOrPlume(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);
  const isFresh = name.includes("טרי");
  const isWrapped = name.includes("נייר חום");
  const isWild = name.includes("עשב בר") || name.includes("משיין") || name.includes("זיפן") || name.includes("גראס טבעי");
  const isPampas = name.includes("פמפס");

  const stemMat = matStem(isFresh ? "#649442" : DRY_STRAW);
  const plumeCol = isFresh ? "#EAE5CE" : col;
  const plumeM1 = matPetal(plumeCol, "matte");
  const plumeM2 = matPetal(shadeHex(plumeCol, 1.12), "matte");
  const plumeM3 = matPetal(shadeHex(plumeCol, 0.88), "matte");

  // Optional brown kraft paper cone wrapper for 228 סילבר גראס
  if (isWrapped) {
    parts.push({
      shape: "lathe",
      profile: [
        { r: 22, z: 0 },
        { r: 58, z: H * 0.44 },
        { r: 55, z: H * 0.44 },
        { r: 20, z: 4 },
      ],
      at: vec3(0, 0, 0),
      segments: 16,
      material: matMatte("#9E774C"),
    });
  }

  const nStems = isFresh ? 1 : isPampas ? 3 : 5;
  for (let s = 0; s < nStems; s++) {
    const az0 = nStems === 1 ? 0 : (s * TAU) / nStems + 0.3;
    const spread = nStems === 1 ? 0 : isPampas ? 28 : 48;
    const sh = H * (1 - (s % 3) * 0.06);
    const baseOff = vec3(Math.cos(az0) * (nStems === 1 ? 0 : 8), Math.sin(az0) * (nStems === 1 ? 0 : 8), 0);
    const tip = vec3(Math.cos(az0) * spread, Math.sin(az0) * spread, sh);
    const stem = curvedTube(baseOff, tip, isFresh ? 8.0 : 3.2, 1.4, vec3(Math.cos(az0) * spread * 0.3, Math.sin(az0) * spread * 0.3 + (isWild ? 22 : 8), 0), stemMat, 7, 14);
    if (s === 0) parts.push({ shape: "cylinder", rTop: isFresh ? 8 : 3.5, rBottom: isFresh ? 8.8 : 4.0, h: 30, at: baseOff, segments: 7, material: stemMat });
    parts.push(stem.part);

    // Jointed bamboo-like ring nodes on fresh tall pampas stalk
    if (isFresh) {
      for (let n = 1; n <= 4; n++) {
        parts.push({ shape: "cylinder", rTop: 9.2, rBottom: 9.2, h: 10, at: stem.at(n * 0.14), segments: 8, material: matStem("#8CB458") });
      }
    }

    // Feathery plume covering upper 42% of stem!
    const plumeStart = isFresh ? 0.64 : isPampas ? 0.46 : 0.56;
    const nWisps = isFresh ? 44 : isPampas ? 34 : 20;
    const maxWispLen = isFresh ? 185 : isPampas ? 95 : isWild ? 72 : 82;
    for (let i = 0; i < nWisps; i++) {
      const u = i / (nWisps - 1);
      const t = plumeStart + u * (1 - plumeStart);
      const p = stem.at(t);
      const az = i * GOLDEN + s * 1.1;
      const env = Math.sin(Math.PI * clamp(0.12 + 0.86 * u, 0.05, 0.99));
      const wLen = maxWispLen * env * (0.85 + rnd() * 0.3);
      const m = i % 3 === 0 ? plumeM1 : i % 3 === 1 ? plumeM2 : plumeM3;
      parts.push(
        sculptedLeaf({
          origin: p,
          az,
          len: wLen,
          wid: isPampas || isFresh ? 20 : 12,
          liftDeg: 54 + u * 24,
          droopDeg: isWild ? 52 : 28,
          foldDeg: 22,
          pointed: 0.9,
          material: m,
          rows: 3,
          cols: 3,
        }),
      );
      if (i % 3 === 0) {
        parts.push({ shape: "blob", r: Math.max(8, (isFresh ? 42 : isPampas ? 24 : 13) * env), at: p, seed: seed + s * 37 + i, lumps: 9, rough: 0.34, squash: 1.5, detail: 1, material: m });
      }
    }
  }
  return parts;
}

function buildDriedGrainOrSeedHead(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);
  const isOat = name.includes("אוונה") || name.includes("פוניקס");
  const isWheat = name.includes("חיטה");
  const isLagurus = name.includes("לגורוס");
  const isPhalaris = name.includes("פילאריס");
  const isLinum = name.includes("לינו");
  const isSorghum = name.includes("תירס הודי") || name.includes("סורגום");
  const isPanicum = name.includes("ענן");

  const stemCol = isSorghum && !name.includes("יבש") ? "#7A8E48" : isPanicum ? "#5D8A42" : mixHex(DRY_STRAW, col, 0.25);
  const stemMat = matStem(stemCol);
  const headM1 = matPetal(col, "matte");
  const headM2 = matPetal(shadeHex(col, 0.88), "matte");

  if (isSorghum) {
    // 291 תירס הודי יבש & 220 סורגום — thick stalk + dense broomcorn panicle of glossy seed beads!
    const isFreshSorghum = !name.includes("יבש");
    const beadM = matGloss(isFreshSorghum ? "#722A28" : col);
    const stalk = curvedTube(vec3(0, 0, 0), vec3(0, 8, H * 0.56), 5.6, 4.0, vec3(4, 5, 0), stemMat, 8, 12);
    parts.push({ shape: "cylinder", rTop: 5.6, rBottom: 6.0, h: 25, at: vec3(0, 0, 0), segments: 8, material: stemMat });
    parts.push(stalk.part);
    const hub = stalk.at(1);
    for (let i = 0; i < 16; i++) {
      const az = i * GOLDEN;
      const u = i / 15;
      const reach = 24 + (1 - u * 0.65) * 44;
      const bTop = vec3(hub.x + Math.cos(az) * reach, hub.y + Math.sin(az) * reach, H - (1 - u) * 70);
      const br = curvedTube(hub, bTop, 1.4, 0.8, vec3(Math.cos(az) * 10, Math.sin(az) * 10, 24), stemMat, 4, 6);
      parts.push(br.part);
      for (let k = 1; k <= 5; k++) {
        parts.push({ shape: "sphere", r: 4.8 + (k % 2) * 0.8, at: br.at(0.35 + (k / 5) * 0.65), segments: 6, material: beadM });
      }
    }
    return parts;
  }

  if (isPanicum) {
    // 235 ענן (Panicum cloud grass): strap green blades + hair-fine misty purple-brown spikelet haze
    const bladeM = matLeaf("#4D823A", false);
    const mistM = matPetal("#7B5A62", "matte");
    for (let i = 0; i < 6; i++) {
      parts.push(sculptedLeaf({ origin: vec3(0, 0, 10), az: (i * TAU) / 6, len: H * 0.52, wid: 12, liftDeg: 68, droopDeg: 45, foldDeg: 20, pointed: 0.95, material: bladeM }));
    }
    for (let s = 0; s < 5; s++) {
      const az = (s * TAU) / 5;
      const top = vec3(Math.cos(az) * 75, Math.sin(az) * 75, H * (0.86 + (s % 2) * 0.1));
      const st = curvedTube(vec3(0, 0, 0), top, 2.0, 0.8, vec3(Math.cos(az) * 20, Math.sin(az) * 20, 12), stemMat, 4, 8);
      parts.push(st.part);
      for (let k = 0; k < 12; k++) {
        const bp = st.at(0.55 + (k / 12) * 0.45);
        const fp = add3(bp, vec3((rnd() - 0.5) * 58, (rnd() - 0.5) * 58, (rnd() - 0.5) * 42));
        parts.push({ shape: "tube", points: [bp, fp], r: 0.5, radialSegments: 3, tubularSegments: 2, at: vec3(0, 0, 0), material: stemMat });
        parts.push({ shape: "sphere", r: 2.8, at: fp, segments: 5, material: mistM });
      }
    }
    parts.push({ shape: "cylinder", rTop: 4, rBottom: 5, h: 25, at: vec3(0, 0, 0), segments: 6, material: bladeM });
    return parts;
  }

  // Sheaf of 5 slender stalks for Oat (000/239), Wheat (159), Lagurus (178/179), Phalaris (244), Linum (202)
  const nStalks = isLinum ? 7 : 5;
  parts.push({ shape: "cylinder", rTop: 4.5, rBottom: 5.0, h: 22, at: vec3(0, 0, 0), segments: 7, material: stemMat });
  for (let s = 0; s < nStalks; s++) {
    const az = s === 0 ? 0 : ((s - 1) * TAU) / (nStalks - 1) + 0.25;
    const spread = s === 0 ? 0 : isOat ? 58 : 42;
    const sh = H * (0.88 + (s % 3) * 0.06);
    const tip = vec3(Math.cos(az) * spread, Math.sin(az) * spread, sh - (isLagurus || isPhalaris ? 44 : 18));
    const st = curvedTube(vec3(Math.cos(az) * 4, Math.sin(az) * 4, 0), tip, 2.0, 1.1, vec3(Math.cos(az) * spread * 0.3, Math.sin(az) * spread * 0.3, 0), stemMat, 5, 10);
    parts.push(st.part);

    if (isLagurus) {
      // Plump fuzzy oval velvety bunny-tail plume (38-46mm tall)!
      parts.push({ shape: "blob", r: 15, at: add3(tip, vec3(0, 0, 22)), seed: seed + s * 13, lumps: 14, rough: 0.16, squash: 1.55, detail: 2, material: headM1 });
      for (let w = 0; w < 8; w++) {
        const waz = (w * TAU) / 8;
        parts.push({ shape: "tube", points: [add3(tip, vec3(0, 0, 12)), add3(tip, vec3(Math.cos(waz) * 18, Math.sin(waz) * 18, 36))], r: 0.6, radialSegments: 3, tubularSegments: 3, at: vec3(0, 0, 0), material: headM2 });
      }
    } else if (isPhalaris) {
      // Compact sculpted ovate papery canary-grass head (32mm)
      parts.push({
        shape: "lathe",
        profile: [
          { r: 1.5, z: 0 },
          { r: 9.5, z: 8 },
          { r: 11.5, z: 18 },
          { r: 8.0, z: 28 },
          { r: 0, z: 36 },
        ],
        at: tip,
        segments: 12,
        relief: { kind: "hobnail", count: 8, depthMm: 1.6 },
        material: headM1,
      });
    } else if (isWheat) {
      // Plump braided golden wheat ear + long delicate fanning awns (whiskers)
      for (let g = 0; g < 10; g++) {
        const gz = tip.z - 60 + g * 8;
        const side = g % 2 === 0 ? 1 : -1;
        const gp = vec3(tip.x + side * 5, tip.y + ((g % 3) - 1) * 3, gz);
        parts.push({ shape: "sphere", r: 5.5, at: gp, segments: 6, material: g % 2 === 0 ? headM1 : headM2 });
        // Long fine golden awn rising above the ear
        parts.push({ shape: "tube", points: [gp, vec3(gp.x + side * 14, gp.y + (rnd() - 0.5) * 10, tip.z + 55)], r: 0.55, radialSegments: 3, tubularSegments: 3, at: vec3(0, 0, 0), material: headM1 });
      }
    } else if (isLinum) {
      // Flax: branching tips carrying crisp tiny spherical seed capsules
      for (let k = 0; k < 7; k++) {
        const kaz = k * GOLDEN;
        const cap = add3(tip, vec3(Math.cos(kaz) * (12 + (k % 3) * 10), Math.sin(kaz) * (12 + (k % 3) * 10), (k % 4) * 14 - 20));
        parts.push({ shape: "tube", points: [st.at(0.78), cap], r: 0.7, radialSegments: 3, tubularSegments: 3, at: vec3(0, 0, 0), material: stemMat });
        parts.push({ shape: "sphere", r: 4.5, at: cap, segments: 7, material: headM1 });
      }
    } else {
      // Oat / Avena (000) & Phoenix Grass (239): open nodding panicle of pendant papery oat spikelets!
      for (let k = 0; k < 10; k++) {
        const u = k / 9;
        const p = st.at(0.62 + u * 0.38);
        const kaz = k * GOLDEN + s;
        const reach = (1 - u * 0.55) * 42;
        const end = add3(p, vec3(Math.cos(kaz) * reach, Math.sin(kaz) * reach, 8 - reach * 0.35));
        parts.push({ shape: "tube", points: [p, add3(p, vec3(Math.cos(kaz) * reach * 0.5, Math.sin(kaz) * reach * 0.5, 14)), end], r: 0.7, radialSegments: 3, tubularSegments: 5, at: vec3(0, 0, 0), material: stemMat });
        // Pendant papery two-glume oat spikelet
        parts.push(sculptedLeaf({ origin: end, az: kaz, len: 24, wid: 9, liftDeg: -55, droopDeg: 35, foldDeg: 28, pointed: 0.9, material: k % 2 === 0 ? headM1 : headM2, rows: 3, cols: 3 }));
      }
    }
  }
  return parts;
}

function buildDriedPodOrBranch(name: string, H: number, col: string, seed: number): Part[] {
  const parts: Part[] = [];
  const rnd = rng(seed);

  // 292 תפזורת אצטרובל — stemless woody pine cone with spiralling thick-tipped open scales on z=0
  if (name.includes("אצטרובל")) {
    const scaleM = matMatte("#6A4630");
    const tipM = matMatte("#B49E86");
    const coneH = Math.min(105, Math.max(80, H));
    parts.push({
      shape: "lathe",
      profile: [
        { r: 0, z: 0 },
        { r: 22, z: coneH * 0.2 },
        { r: 24, z: coneH * 0.55 },
        { r: 12, z: coneH * 0.85 },
        { r: 0, z: coneH * 0.95 },
      ],
      at: vec3(0, 0, 0),
      segments: 12,
      material: matMatte("#422A1C"),
    });
    for (let i = 0; i < 42; i++) {
      const u = i / 41;
      const az = i * GOLDEN;
      const env = Math.sin(Math.PI * (0.14 + 0.82 * u));
      const z = 8 + u * (coneH - 18);
      const origin = vec3(Math.cos(az) * 14 * env, Math.sin(az) * 14 * env, z);
      parts.push(
        sculptedPetal({
          origin,
          az,
          baseR: 4,
          len: 28 * env + 10,
          wid: 18 * env + 7,
          openRad: 1.25 - u * 0.65,
          curlRad: -0.18,
          cup: 0.35,
          pointed: 0.25,
          rows: 3,
          cols: 3,
          material: i % 4 === 0 ? tipM : scaleM,
        }),
      );
    }
    return parts;
  }

  // 181 לוטוס יבש על מקל — straight pale bamboo stick + inverted-cone flat-topped pitted lotus pod!
  if (name.includes("לוטוס")) {
    const stickM = matStem("#D6C296");
    const podM = matMatte("#664A40");
    const holeM = matMatte("#2A1D18");
    const podZ = H - 58;
    parts.push({ shape: "cylinder", rTop: 3.4, rBottom: 4.0, h: podZ + 6, at: vec3(0, 0, 0), segments: 8, material: stickM });
    parts.push({
      shape: "lathe",
      profile: [
        { r: 4, z: 0 },
        { r: 16, z: 12 },
        { r: 34, z: 32 },
        { r: 44, z: 50 },
        { r: 40, z: 54 },
        { r: 0, z: 52 },
      ],
      at: vec3(0, 0, podZ),
      segments: 20,
      relief: { kind: "fluted", count: 10, depthMm: 2.6, rim: "wavy", rimCount: 10, rimDepthMm: 3.2 },
      material: podM,
    });
    // Recessed dark circular seed sockets across the flat top face!
    for (let i = 0; i < 12; i++) {
      const rr = i < 3 ? 11 : 26;
      const az = i < 3 ? (i * TAU) / 3 : ((i - 3) * TAU) / 9;
      parts.push({ shape: "cylinder", rTop: 4.6, rBottom: 3.8, h: 4, at: vec3(Math.cos(az) * rr, Math.sin(az) * rr, podZ + 51), segments: 8, material: holeM });
    }
    return parts;
  }

  // 174 כותנה ענף בודד — dark woody stem with 8 side spurs holding star-husked fluffy white cotton bolls!
  if (name.includes("כותנה")) {
    const woodM = matStem("#4E2C22");
    const huskM = matMatte("#563224");
    const cottonM = matPetal("#FAF8F2", "matte");
    const main = curvedTube(vec3(0, 0, 0), vec3(0, 32, H - 30), 5.2, 2.4, vec3(14, 18, 0), woodM, 7, 16);
    parts.push({ shape: "cylinder", rTop: 5.2, rBottom: 5.6, h: 25, at: vec3(0, 0, 0), segments: 7, material: woodM });
    parts.push(main.part);
    for (let i = 0; i < 8; i++) {
      const t = 0.24 + (i / 7) * 0.74;
      const p = main.at(t);
      const az = i * GOLDEN;
      const bollPos = add3(p, vec3(Math.cos(az) * 28, Math.sin(az) * 28, 12));
      parts.push(curvedTube(p, bollPos, 2.2, 1.5, vec3(0, 0, 6), woodM, 5, 5).part);
      // 4-pointed dark brown star husk cup
      for (let h = 0; h < 4; h++) {
        parts.push(sculptedPetal({ origin: add3(bollPos, vec3(0, 0, -4)), az: (h * TAU) / 4 + az, baseR: 5, len: 24, wid: 14, openRad: 0.95, curlRad: 0.4, cup: 0.35, pointed: 0.9, rows: 3, cols: 3, material: huskM }));
      }
      // 4 fluffy pure-white cotton lobes nested inside the dark husk
      for (let l = 0; l < 4; l++) {
        const laz = (l * TAU) / 4 + 0.4 + az;
        parts.push({ shape: "blob", r: 15, at: add3(bollPos, vec3(Math.cos(laz) * 9, Math.sin(laz) * 9, 10)), seed: seed + i * 17 + l, lumps: 9, rough: 0.2, detail: 2, material: cottonM });
      }
    }
    return parts;
  }

  // 155 זנב חתול יבוא (Pussy Willow) — slender reddish-brown twigs studded with silvery-white furry catkins!
  if (name.includes("זנב חתול")) {
    const twigM = matStem("#5C3228");
    const catkinM = matPetal("#EAE7E0", "matte");
    const budM = matMatte("#683C2E");
    for (let s = 0; s < 3; s++) {
      const az = (s * TAU) / 3;
      const top = vec3(Math.cos(az) * 44, Math.sin(az) * 44, H * (0.9 + (s % 2) * 0.08));
      const tw = curvedTube(vec3(Math.cos(az) * 4, Math.sin(az) * 4, 0), top, 3.0, 1.4, vec3(Math.cos(az) * 14, Math.sin(az) * 14, 0), twigM, 6, 12);
      if (s === 0) parts.push({ shape: "cylinder", rTop: 3.4, rBottom: 3.8, h: 25, at: vec3(0, 0, 0), segments: 6, material: twigM });
      parts.push(tw.part);
      for (let i = 0; i < 10; i++) {
        const p = tw.at(0.24 + (i / 9) * 0.74);
        const caz = i * GOLDEN + s;
        const cp = add3(p, vec3(Math.cos(caz) * 7, Math.sin(caz) * 7, 4));
        parts.push({ shape: "sphere", r: 4.0, at: add3(cp, vec3(0, 0, -4)), segments: 6, material: budM });
        parts.push({ shape: "blob", r: 6.5, at: add3(cp, vec3(Math.cos(caz) * 3, Math.sin(caz) * 3, 4)), seed: seed + s * 19 + i, lumps: 7, rough: 0.14, squash: 1.45, detail: 1, material: catkinM });
      }
    }
    return parts;
  }

  // 154 זמורת גפן — thick gnarled twisting grey-brown woody grapevine branch with horizontal arm
  if (name.includes("זמורת גפן")) {
    const barkM = matMatte("#5A483B");
    const pts: Vec3[] = [
      vec3(0, 0, 0),
      vec3(18, -14, H * 0.24),
      vec3(-22, 16, H * 0.52),
      vec3(14, 24, H * 0.78),
      vec3(95, 42, H * 0.90),
      vec3(180, 28, H * 0.84),
    ];
    parts.push({ shape: "cylinder", rTop: 18, rBottom: 22, h: 30, at: vec3(0, 0, 0), segments: 9, material: barkM });
    parts.push({ shape: "tube", points: pts, r: 16, radii: [20, 17, 15, 13, 10, 7], radialSegments: 9, tubularSegments: 22, at: vec3(0, 0, 0), material: barkM });
    // Knobbly cut side stubs
    for (const [idx, dx, dy, dz] of [[2, -65, -30, 40], [3, -50, 55, 65], [4, 30, -55, 45]] as const) {
      const p0 = pts[idx];
      parts.push(curvedTube(p0, add3(p0, vec3(dx, dy, dz)), 8, 4.5, vec3(dx * 0.2, dy * 0.2, 18), barkM, 7, 8).part);
    }
    return parts;
  }

  // 177 לבנדר יבש מקומי — tied raffia sheaf of 9 olive-khaki stems with whorled grey-violet spikes!
  if (name.includes("לבנדר")) {
    const stM = matStem("#7A845C");
    const flM = matPetal("#7A6FA2", "matte");
    const flM2 = matPetal("#62588A", "matte");
    // Raffia tie ring around bundle waist
    parts.push({ shape: "torus", r: 14, tube: 4, at: vec3(0, 0, H * 0.26), segments: 14, material: matMatte("#D2BE8A") });
    parts.push({ shape: "cylinder", rTop: 8, rBottom: 11, h: 25, at: vec3(0, 0, 0), segments: 8, material: stM });
    for (let s = 0; s < 9; s++) {
      const az = s === 0 ? 0 : ((s - 1) * TAU) / 8;
      const spread = s === 0 ? 0 : 48;
      const sh = H * (0.86 + (s % 3) * 0.06);
      const top = vec3(Math.cos(az) * spread, Math.sin(az) * spread, sh);
      const st = curvedTube(vec3(Math.cos(az) * 6, Math.sin(az) * 6, 0), top, 1.8, 1.0, vec3(Math.cos(az) * 8, Math.sin(az) * 8, 0), stM, 5, 10);
      parts.push(st.part);
      for (let w = 0; w < 6; w++) {
        const wp = st.at(0.76 + (w / 5) * 0.23);
        parts.push({ shape: "blob", r: 6.5 - w * 0.5, at: wp, seed: seed + s * 13 + w, lumps: 7, rough: 0.24, squash: 1.25, detail: 1, material: w % 2 === 0 ? flM : flM2 });
      }
    }
    return parts;
  }

  // 035 ארטישוק יבש — thick ridged brown stem + large 110mm globular spiky bract head + mauve thistle top!
  if (name.includes("ארטישוק")) {
    const stM = matStem("#7A5E42");
    const bractM = matMatte("#9E7C54");
    const bractDark = matMatte("#765838");
    const thistleM = matPetal("#8E648E", "matte");
    const headZ = H - 98;
    parts.push({ shape: "cylinder", rTop: 7.5, rBottom: 9.0, h: headZ + 12, at: vec3(0, 0, 0), segments: 10, material: stM });
    parts.push({ shape: "sphere", r: 40, at: vec3(0, 0, headZ + 44), segments: 12, material: bractDark });
    // 4 overlapping concentric tiers of spiky pointed tan-brown artichoke bracts
    const tiers: [number, number, number, number, number][] = [
      [8, 12, 54, 0.92, 0.2],
      [10, 28, 62, 0.65, 0.12],
      [10, 44, 62, 0.42, 0.08],
      [8, 58, 52, 0.22, 0.04],
    ];
    for (const [n, dz, len, op, curl] of tiers) {
      for (let i = 0; i < n; i++) {
        parts.push(
          sculptedPetal({
            origin: vec3(0, 0, headZ + dz),
            az: (i * TAU) / n + dz * 0.1,
            baseR: 26,
            len,
            wid: 24,
            openRad: op,
            curlRad: curl,
            cup: 0.35,
            pointed: 0.95,
            rows: 4,
            cols: 3,
            material: i % 2 === 0 ? bractM : bractDark,
          }),
        );
      }
    }
    // Purple-mauve thistle filament fringe crowning the top!
    parts.push({ shape: "blob", r: 30, at: vec3(0, 0, headZ + 92), seed, lumps: 14, rough: 0.32, squash: 0.72, detail: 2, material: thistleM });
    return parts;
  }

  // 271 קרספידיה (Billy button): straight dark-green leafless stem + bright golden bumpy sphere!
  if (name.includes("קרספידיה")) {
    const stM = matStem("#3A6630");
    parts.push({ shape: "cylinder", rTop: 2.2, rBottom: 2.6, h: H - 18, at: vec3(0, 0, 0), segments: 7, material: stM });
    parts.push({ shape: "blob", r: 19, at: vec3(0, 0, H - 18), seed, lumps: 16, rough: 0.09, detail: 3, material: matPetal("#F2C418", "matte") });
    return parts;
  }

  // 053 גזר-קיפח (Wild carrot bird's nest): straight reddish-brown stem + cage-like curved ribbed egg umbel
  if (name.includes("גזר")) {
    const stM = matStem("#7A4E3B");
    const rayM = matMatte("#967A5A");
    const baseZ = H - 72;
    parts.push({ shape: "cylinder", rTop: 3.0, rBottom: 3.6, h: baseZ, at: vec3(0, 0, 0), segments: 7, material: stM });
    for (let i = 0; i < 16; i++) {
      const az = (i * TAU) / 16;
      const pts = [
        vec3(0, 0, baseZ),
        vec3(Math.cos(az) * 34, Math.sin(az) * 34, baseZ + 22),
        vec3(Math.cos(az) * 36, Math.sin(az) * 36, baseZ + 50),
        vec3(Math.cos(az) * 14, Math.sin(az) * 14, baseZ + 72),
      ];
      parts.push({ shape: "tube", points: pts, r: 1.5, radii: [1.8, 1.6, 1.4, 1.0], radialSegments: 4, tubularSegments: 10, at: vec3(0, 0, 0), material: rayM });
    }
    return parts;
  }

  // 048 גומא מיני יבש כדורי (Dried globe sedge): stiff stalks + spiky starburst sphere of bronze spikelets
  if (name.includes("כדורי")) {
    const stM = matStem("#7A7E5A");
    const spM = matMatte("#968A58");
    const center = vec3(0, 0, H - 36);
    parts.push({ shape: "cylinder", rTop: 2.8, rBottom: 3.4, h: H - 36, at: vec3(0, 0, 0), segments: 7, material: stM });
    parts.push({ shape: "sphere", r: 16, at: center, segments: 8, material: spM });
    for (let i = 0; i < 36; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 36);
      const theta = i * GOLDEN;
      const dir = vec3(Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), Math.cos(phi));
      parts.push({ shape: "tube", points: [add3(center, scale3(dir, 12)), add3(center, scale3(dir, 36))], r: 2.2, radii: [2.8, 0.8], radialSegments: 4, tubularSegments: 3, at: vec3(0, 0, 0), material: spM });
    }
    return parts;
  }

  // 002 אכילאה יבשה (Dried Nigella star-horned pods)
  if (name.includes("אכילאה")) {
    const stM = matStem(mixHex(DRY_STRAW, col, 0.35));
    const podM = matPetal(col, "matte");
    parts.push({ shape: "cylinder", rTop: 3.0, rBottom: 3.5, h: 25, at: vec3(0, 0, 0), segments: 6, material: stM });
    for (let s = 0; s < 4; s++) {
      const az = s === 0 ? 0 : ((s - 1) * TAU) / 3;
      const tip = vec3(Math.cos(az) * (s === 0 ? 0 : 42), Math.sin(az) * (s === 0 ? 0 : 42), H - 24 - s * 22);
      parts.push(curvedTube(vec3(0, 0, 0), tip, 2.0, 1.3, vec3(Math.cos(az) * 14, Math.sin(az) * 14, 0), stM, 5, 10).part);
      parts.push({ shape: "sphere", r: 12, at: tip, segments: 8, material: podM });
      // 5 iconic radiating star horns
      for (let h = 0; h < 5; h++) {
        const haz = (h * TAU) / 5 + s;
        parts.push({ shape: "tube", points: [tip, add3(tip, vec3(Math.cos(haz) * 24, Math.sin(haz) * 24, 10))], r: 3.5, radii: [5.5, 0.8], radialSegments: 5, tubularSegments: 4, at: vec3(0, 0, 0), material: podM });
      }
    }
    return parts;
  }

  // 252 פרח כדור יבוא (Dried spiky scale-bract ball flower, ~7cm) & 050/051 גונפרנה (Gomphrena globe)
  if (name.includes("פרח כדור") || name.includes("גונפרנה")) {
    const isBigBall = name.includes("פרח כדור");
    const stM = matStem(isBigBall ? DRY_STRAW : "#6E7A50");
    const headM = matPetal(col, "matte");
    const tipM = matPetal(isBigBall ? "#F4EAE0" : shadeHex(col, 1.15), "matte");
    if (isBigBall) {
      const center = vec3(0, 0, H - 38);
      parts.push({ shape: "cylinder", rTop: 3.0, rBottom: 3.6, h: H - 38, at: vec3(0, 0, 0), segments: 7, material: stM });
      parts.push({ shape: "sphere", r: 24, at: center, segments: 10, material: headM });
      for (let i = 0; i < 42; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / 42);
        const theta = i * GOLDEN;
        const dir = vec3(Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), Math.cos(phi));
        parts.push({ shape: "tube", points: [add3(center, scale3(dir, 18)), add3(center, scale3(dir, 38))], r: 3.5, radii: [5.0, 1.0], radialSegments: 4, tubularSegments: 3, at: vec3(0, 0, 0), material: i % 3 === 0 ? tipM : headM });
      }
    } else {
      // Gomphrena: branching wiry stems each ending in a 22mm round clover-like globe head
      const main = curvedTube(vec3(0, 0, 0), vec3(0, 6, H * 0.62), 2.6, 1.8, vec3(4, 4, 0), stM, 6, 10);
      parts.push({ shape: "cylinder", rTop: 2.6, rBottom: 2.8, h: 25, at: vec3(0, 0, 0), segments: 6, material: stM });
      parts.push(main.part);
      for (let i = 0; i < 4; i++) {
        const az = i === 0 ? 0 : ((i - 1) * TAU) / 3;
        const tip = vec3(Math.cos(az) * (i === 0 ? 0 : 44), Math.sin(az) * (i === 0 ? 0 : 44), H - 16 - i * 18);
        parts.push(curvedTube(main.at(0.75), tip, 1.5, 1.0, vec3(Math.cos(az) * 14, Math.sin(az) * 14, 12), stM, 5, 7).part);
        parts.push({ shape: "blob", r: 13, at: tip, seed: seed + i * 11, lumps: 14, rough: 0.16, detail: 2, material: headM });
      }
    }
    return parts;
  }

  // 162 חרדלית — airy repeatedly-forking coppery-brown dried twig network with tiny seed clusters
  const twigM = matStem(col);
  const seedM = matMatte(shadeHex(col, 0.72));
  const main = curvedTube(vec3(0, 0, 0), vec3(0, 8, H * 0.52), 3.6, 2.0, vec3(6, 5, 0), twigM, 6, 10);
  parts.push({ shape: "cylinder", rTop: 3.6, rBottom: 4.0, h: 25, at: vec3(0, 0, 0), segments: 6, material: twigM });
  parts.push(main.part);
  for (let i = 0; i < 12; i++) {
    const az = i * GOLDEN;
    const reach = 42 + (i % 3) * 32;
    const tip = vec3(Math.cos(az) * reach, Math.sin(az) * reach, H - (i % 4) * 38);
    const br = curvedTube(main.at(0.55 + (i % 4) * 0.14), tip, 1.5, 0.7, vec3(Math.cos(az) * 16, Math.sin(az) * 16, 16), twigM, 4, 7);
    parts.push(br.part);
    for (let k = 1; k <= 5; k++) {
      const p = br.at(0.4 + (k / 5) * 0.6);
      parts.push({ shape: "sphere", r: 2.8, at: add3(p, vec3((rnd() - 0.5) * 12, (rnd() - 0.5) * 12, (rnd() - 0.5) * 10)), segments: 5, material: seedM });
    }
  }
  return parts;
}

// ── MASTER DISPATCHER ───────────────────────────────────────────────────────────────────────────

export interface SingleStemInput {
  kind: FlowerKindId;
  name: string;
  colour: string;
  w: number;
  d: number;
  h: number;
  seed: number;
  tag: NodeTag;
}

/** Build a complete, full-height, botanically faithful 3D single-stem (or loose dried/moss/fruit)
 *  specimen for `form === "single"` in `./flowers.ts`. */
export function buildSingleSpecimen(input: SingleStemInput): ItemBuild {
  const { kind, colour, w, d, h, seed } = input;
  const H = Math.max(40, h);
  const name = normalizeFlowerName(input.name);
  let parts: Part[];

  // 1. Non-stem sculptural objects (Hay bales, Moss, Pine cone, Pomegranate, Buddha's hand, Cut rose heads)
  if (name.includes("חציר")) {
    parts = buildHayBale(w, d, H, seed);
  } else if (name.includes("מוס")) {
    parts = buildMossSpecimen(name, w, d, H, colour, seed);
  } else if (name.includes("אצטרובל")) {
    parts = buildDriedPodOrBranch(name, H, colour, seed);
  } else if (name.includes("רימון") || name.includes("בודהה")) {
    parts = buildFruitSpecimen(name, H, colour, seed);
  }
  // 2. Cut flowers — routed by exact botanical species
  else if (name.includes("ספרי") && (name.includes("ורד") || kind === "spray")) {
    parts = buildSprayRoseStem(H, colour, seed);
  } else if (name.includes("ורד") || kind === "rose") {
    parts = buildRoseStem(name, H, colour, seed);
  } else if (name.includes("ליזיאנטוס") || name.includes("ליסיאנטוס") || kind === "lisianthus") {
    parts = buildLisianthusStem(name, H, colour, seed);
  } else if (name.includes("ליליו") || name.includes("שושן") || kind === "lily") {
    parts = buildLilyStem(name, H, colour);
  } else if (name.includes("סחלב") || name.includes("אורכיד") || kind === "orchid") {
    parts = buildOrchidStem(name, H, colour);
  } else if (name.includes("אנטורי") || name.includes("אנטורים")) {
    parts = buildAnthuriumStem(name, H, colour);
  } else if (name.includes("קאלה") || name.includes("קאלות") || name.includes("קלות") || kind === "calla") {
    parts = buildCallaStem(H, colour);
  } else if (name.includes("צבעוני") || name.includes("טוליפ") || kind === "tulip") {
    parts = buildTulipStem(H, colour);
  } else if (name.includes("חמני") || kind === "sunflower") {
    parts = buildSunflowerStem(name, H, colour);
  } else if (name.includes("גרברה")) {
    parts = buildGerberaStem(name, H, colour, seed);
  } else if (name.includes("חרצי") || name.includes("דליה") || name.includes("בבונג") || name.includes("קמומיל") || name.includes("אסטר") || kind === "daisy") {
    parts = buildChrysanthemumOrDahlia(name, H, colour, seed);
  } else if (name.includes("ציפורן") || kind === "carnation") {
    parts = buildCarnationStem(name, H, colour, seed);
  } else if (name.includes("הורטנז") || name.includes("הידראנג") || name.includes("הידרנג") || kind === "hydrangea") {
    parts = buildHydrangeaStem(H, colour, seed);
  } else if (name.includes("קורקומה")) {
    parts = buildCurcumaStem(name, H, colour);
  } else if (name.includes("אלסטרומריה")) {
    parts = buildAlstroemeriaStem(H, colour);
  } else if (name.includes("אמרנטוס")) {
    parts = buildAmaranthusStem(name, H, colour, seed);
  } else if (name.includes("הביסקוס")) {
    parts = buildHibiscusRoselle(H, colour);
  } else if (name.includes("קליקרפה")) {
    parts = buildCallicarpaBranch(H, colour);
  } else if (name.includes("סייפן") || name.includes("ורוניקה") || name.includes("לוע ארי") || name.includes("אסטילבה") || name.includes("פלוקס") || kind === "delphinium" && !name.includes("לימוניום")) {
    parts = buildSpikeFlower(name, H, colour, seed);
  } else if (name.includes("גיפסנ") || name.includes("גיבסנ") || name.includes("לימוניום") || name.includes("טווידה") || name.includes("בוורדיה") || name.includes("אסקלפיאס") || name.includes("כיסופית") || kind === "gyps") {
    parts = buildAiryClusterFlower(name, H, colour, seed);
  }
  // 3. Dried pods, cotton, pussy willow, grapevine, lavender, artichoke, lotus, craspedia, mustard
  else if (
    name.includes("לוטוס") ||
    name.includes("כותנה") ||
    name.includes("זנב חתול") ||
    name.includes("זמורת גפן") ||
    name.includes("לבנדר") ||
    name.includes("ארטישוק") ||
    name.includes("קרספידיה") ||
    name.includes("גזר") ||
    name.includes("כדורי") ||
    name.includes("אכילאה") ||
    name.includes("פרח כדור") ||
    name.includes("גונפרנה") ||
    name.includes("חרדלית") ||
    kind === "lavender"
  ) {
    parts = buildDriedPodOrBranch(name, H, colour, seed);
  }
  // 4. Dried grains & seed panicles (Oat/Avena, Phoenix, Wheat, Lagurus, Phalaris, Linum, Sorghum, Panicum)
  else if (
    name.includes("אוונה") ||
    name.includes("פוניקס") ||
    name.includes("חיטה") ||
    name.includes("לגורוס") ||
    name.includes("פילאריס") ||
    name.includes("לינו") ||
    name.includes("תירס הודי") ||
    name.includes("סורגום") ||
    name.includes("ענן")
  ) {
    parts = buildDriedGrainOrSeedHead(name, H, colour, seed);
  }
  // 5. Pampas & feathery grass plumes (fresh or dried — except green pampas foliage blades `249 פמפס`!)
  else if (
    (name.includes("פמפס") && (name.includes("יבש") || name.includes("חנוט") || name.includes("פרח"))) ||
    name.includes("סילבר גראס") ||
    name.includes("גראס טבעי") ||
    name.includes("משיין") ||
    name.includes("עשב בר") ||
    name.includes("זיפן") ||
    name.includes("מוזהבת")
  ) {
    parts = buildPampasOrPlume(name, H, colour, seed);
  }
  // 6. Palms (Dried Sun Palms, Washingtonia, Chamaerops, Areca, Chamaedorea, Cycas)
  else if (name.includes("דקל") || name.includes("ציקאס") || name.includes("שמרופס")) {
    parts = buildPalmFrond(name, H, colour);
  }
  // 7. Ferns & Asparagus greenery (fresh, bleached, dyed, painted)
  else if (name.includes("שרך") || name.includes("אספרגוס") || name.includes("פלומוזיס") || name.includes("פלימוזיס") || kind === "fern") {
    parts = buildFernOrAsparagus(name, H, colour, seed);
  }
  // 8. Eucalyptus (fresh, giant, preserved, seeded)
  else if (name.includes("אקליפטוס") || name.includes("אקליפוטוס") || kind === "euca") {
    parts = buildEucalyptusBranch(name, H, colour);
  }
  // 9. Broad tropical leaves (Monstera, Alocasia, Xanadu, Bipi, Aralia, Aspidistra, Strelitzia)
  else if (
    name.includes("מונסטרה") ||
    name.includes("אלוקסיה") ||
    name.includes("קסנדו") ||
    name.includes("ביפי") ||
    name.includes("ארליה") ||
    name.includes("אספדיסטרה") ||
    name.includes("גן עדן") ||
    kind === "monstera"
  ) {
    parts = buildTropicalLeaf(name, H, colour);
  }
  // 10. Grasses, Reeds, Sedges & Strap Foliage (Acorus, Dianella, Phormium, Yarka, Sansevieria, Horsetail, Chondropetalum, Cyperus, Belamcanda, Green Pampas blades)
  else if (
    name.includes("אוקורוס") ||
    name.includes("דיאנלה") ||
    name.includes("פורמיום") ||
    name.includes("ירקה") ||
    name.includes("סנסיווריה") ||
    name.includes("שבטבט") ||
    name.includes("חונדרו") ||
    name.includes("גומא") ||
    name.includes("בלה מקנדה") ||
    name.includes("פמפס")
  ) {
    parts = buildStrapOrReedGreenery(name, H, colour);
  }
  // 11. Woody branches, Ruscus, Olive, Myrtle, Rosemary, Pittosporum, Vines, Salix, Dracaena, Green Bell, Dusty Miller, Leucadendron
  else if (kind === "ruscus" || kind === "green" || kind === "grass" || kind === "dried") {
    parts = buildWoodyBranchOrVine(name, H, colour, seed);
  }
  // 12. Remaining flower kinds (peony, ranunculus, anemone, phlox, generic filler)
  else if (kind === "peony" || kind === "ranunculus") {
    parts = buildRoseStem("אנגלי", H, colour, seed);
  } else if (kind === "anemone") {
    parts = buildGerberaStem("גרברה", H, colour, seed);
  } else {
    parts = buildAiryClusterFlower(name || "גיפסנית", H, colour, seed);
  }

  return {
    parts,
    material: matStem(FRESH_STEM),
    instanced: [],
    emitters: [],
  };
}
