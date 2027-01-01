// GLASS, CHAIN AND BEADS: shades blown, dented or hammered, curtains of chain and rod, strings of wood and opal.
// Each in the outline of its own photo, its pieces laid one by one.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import type { ItemBuild } from "./collect";
import { rod } from "./cage";
import { WIRE_KEY, strands, type Point2 } from "./crystal-skin";
import { fringe } from "./cloth-shades";
import { ENVELOPE, metalMaterial } from "./materials";
import { fittedPart } from "./pattern";
import { addChain, addEdisonBulb, BLACK_M, cyl, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
import { outline, petal, type ShadeRecipe } from "./woven-shades";
import { links } from "./lanterns";
import { type MaterialRef, type Part, tagged, vec3, type Vec3 } from "./types";

const O = vec3(0, 0, 0);
const at3 = (r: number, deg: number, z: number): Vec3 => {
  const p = polar(r, deg);
  return vec3(p.x, p.y, z);
};
const glowAt = (b: ItemBuild, at: Vec3, r: number, strength = 1) => b.emitters.push({ at, radiusMm: r, colour: ENVELOPE.bulb, strength });
/** One small shape laid many times. */
const laid = (b: ItemBuild, key: string, p: Part, at: Vec3, rotationDeg = 0) => b.instanced.push({ key: `${WIRE_KEY}${key}`, parts: [p], material: p.material!, tag: { type: "item" }, castShadow: false, fine: true, at: { at, rotationDeg: Math.round(rotationDeg * 10) / 10 } });
const GOLD = metalMaterial("#c69a44");

/** Black pressed metal with a rim like a flower's, a big filament lamp hanging clear of it (16685). */
const flowerRim: ShadeRecipe = (b, { R, H, chainMm }) => {
  // Its socket stands up its cord, over the height the supplier gives for the shade.
  const up = Math.min(R * 0.42, chainMm ?? 0);
  const m: MaterialRef = { colour: "#0e0e10", kind: "gloss", shine: "satin", twoSided: true };
  const n = 14;
  const rows = [[0.16, 0.765], [0.24, 0.76], [0.42, 0.725], [0.62, 0.665], [0.8, 0.585], [0.93, 0.5], [1, 0.43]].map(([r, z], i) => Array.from({ length: n * 8 + 1 }, (_, k) => {
    const t = (k % 8) / 8;
    const swell = Math.sin(t * Math.PI) ** 0.7;
    const f = i / 6;
    return at3(r * R * (1 - 0.07 * f * (1 - swell)), (k / (n * 8)) * 360, z * H + H * 0.055 * f * (swell - 0.5));
  }));
  b.parts.push(tagged("globes", { shape: "sheet", facing: "own", rows, at: O, material: m } as Part));
  b.parts.push(tagged("frame", lathe([[0.21, 0.755], [0.215, 0.785], [0.175, 0.79], [0.17, 0.88], [0.2, 0.885], [0.205, 0.925], [0.17, 0.945], [0.07, 0.96], [0.05, 0.985], [0.035, 1]].map(([r, z]) => ({ r: r * R, z: z * H + Math.max(0, (z - 0.79) / 0.21) * up })), O, m, { segments: 28 })));
  addEdisonBulb(b, 0, 0, H * 0.7, Math.min(R * 0.24, H * 0.25), BLACK_M);
  addChain(b, H + up, (chainMm ?? 0) - up, { colour: "#4a2a20", kind: "matte" }, 4);
};

/** Black outside, hammered copper inside: a full belly under a waisted neck (34902). */
const beatFat: ShadeRecipe = (b, { R, H, chainMm }) => {
  const line = outline([[0.78, 0], [0.86, 0.14], [0.96, 0.34], [1, 0.47], [0.94, 0.525], [0.6, 0.57], [0.36, 0.66], [0.2, 0.78], [0.11, 0.9], [0.07, 1]], R, H, 5);
  b.parts.push(tagged("globes", lathe(line, O, { colour: "#08090d", kind: "gloss", shine: "satin" }, { segments: 64 })));
  b.parts.push(fittedPart(tagged("shade.inside", lathe(line.slice(0, 32).map((p) => ({ r: Math.max(2, p.r - 4), z: p.z })), O, { ...metalMaterial("#c4702c"), side: "back", pattern: { kind: "chased", style: "hammered", sizeMm: 46 } }, { segments: 64 }))));
  b.parts.push(tagged("trim", torus(line[0].r - 2, 2.5, O, metalMaterial("#c4702c"), { segments: 56 })));
  b.parts.push(tagged("bulb", sphere(R * 0.24, vec3(0, 0, H * 0.3), { colour: "#ffdca0", kind: "emissive" }, 16)));
  glowAt(b, vec3(0, 0, H * 0.15), R, 0.35);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** Thick clear glass blown in a stack of rings, a filament lamp in it (34946). */
const spinningTop: ShadeRecipe = (b, { R, H, chainMm }) => {
  const line = outline([[0.03, 0], [0.14, 0.02], [0.2, 0.06], [0.16, 0.1], [0.34, 0.14], [0.48, 0.19], [0.42, 0.24], [0.7, 0.3], [0.86, 0.36], [0.8, 0.42], [0.98, 0.49], [1, 0.54], [0.86, 0.6], [0.62, 0.65], [0.6, 0.69], [0.5, 0.74], [0.3, 0.79], [0.2, 0.85], [0.17, 0.93], [0.2, 0.96]], R, H, 4);
  b.parts.push(tagged("globes", lathe(line, O, { colour: "#ffe9c8", kind: "glass", opacity: 0.2, thin: true }, { segments: 56 })));
  // The light catches on every ring's edge.
  for (const [r, z] of [[0.2, 0.06], [0.48, 0.19], [0.86, 0.36], [1, 0.53], [0.6, 0.69]] as const) b.parts.push(tagged("globes", torus(r * R, 1.6, vec3(0, 0, z * H), { colour: "#ffdca8", kind: "glass", opacity: 0.5 }, { segments: 56 })));
  b.parts.push(tagged("frame", lathe([[0.2, 0.93], [0.22, 0.94], [0.22, 0.98], [0.1, 0.99], [0.05, 1]].map(([r, z]) => ({ r: r * R, z: z * H })), O, BLACK_M, { segments: 24 })));
  addEdisonBulb(b, 0, 0, H * 0.94, R * 0.32, BLACK_M);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** A blown globe pulled out of true: smooth, a dent or two pressed in it. */
function melted(b: ItemBuild, at: Vec3, r: number, seed: number, m: MaterialRef): void {
  const dents = [0, 1].map((i) => {
    const [a, e] = [seed * 2.1 + i * 2.6, -0.3 + ((seed * 0.37 + i * 0.9) % 1.1)];
    return { x: Math.cos(a) * Math.cos(e), y: Math.sin(a) * Math.cos(e), z: Math.sin(e), deep: 0.2 - i * 0.05 };
  });
  const rows = Array.from({ length: 39 }, (_, i) => {
    const e = -Math.PI / 2 + (i / 38) * Math.PI;
    return Array.from({ length: 64 }, (_, k) => {
      const a = (k / 64) * 2 * Math.PI;
      const [x, y, z] = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)];
      let q = 1 + 0.06 * Math.sin(2 * a + seed) * Math.cos(e) + 0.05 * Math.sin(3 * e + seed);
      // Folds that run round it, as glass pulled while it is soft: what makes the room swim in it.
      const fold = Math.sin(3 * e + 1.7 * Math.sin(2 * a + seed) + seed);
      q += 0.016 * Math.sin(4 * a + 2.4 * fold + seed * 1.3) * Math.cos(e) + 0.011 * Math.sin(7 * e + 2 * Math.sin(3 * a + seed));
      for (const d of dents) q -= d.deep * Math.exp(-(((1 - (x * d.x + y * d.y + z * d.z)) / 0.2) ** 2));
      return vec3(x * r * q, y * r * q, z * r * q * 0.94);
    });
  });
  // Laid on its own measure, closed by its first column: the ribbons in the film follow the glass.
  const size = Math.round((2 * Math.PI * r) / 2);
  b.parts.push(tagged("globes", { shape: "sheet", facing: "own", rows: rows.map((q) => [...q, q[0]]), at, material: { ...m, pattern: { kind: "marbled", sizeMm: size, hot: "#ff9c48" } } } as Part));
  b.parts.push(tagged("bulb", sphere(r * 0.2, vec3(at.x, at.y, at.z + r * 0.12), { colour: "#ffcf8a", kind: "emissive" }, 16)));
  glowAt(b, at, r * 1.5, 1);
}
const meltedCluster = (gold: boolean): ShadeRecipe => (b, { R, H, chainMm, count }) => {
  const m: MaterialRef = { ...metalMaterial(gold ? "#8a5430" : "#d6cfc8"), shine: "gloss", opacity: gold ? 0.9 : 0.86 };
  const places = gold ? [[0.5, 200, 0.68, 0.47], [0.52, 20, 0.66, 0.46], [0.18, 290, 0.25, 0.48]] : [[0.62, 165, 0.66, 0.27], [0.48, 10, 0.68, 0.34], [0.12, 90, 0.85, 0.2], [0.12, 250, 0.52, 0.24], [0.68, 345, 0.45, 0.28], [0.5, 200, 0.41, 0.17], [0.26, 280, 0.26, 0.32], [0.7, 312, 0.22, 0.2], [0.42, 335, 0.1, 0.16], [0.62, 200, 0.19, 0.22]];
  const top = H * 0.985;
  places.slice(0, Math.max(3, count + 5)).forEach(([d, a, z, r], i) => {
    const at = at3(d * R, a, z * H);
    melted(b, at, r * R, i + 1, m);
    b.parts.push(tagged("chain", cyl(gold ? 4 : 1.6, top - at.z - r * R * 0.85, vec3(at.x, at.y, at.z + r * R * 0.85), gold ? BLACK_M : metalMaterial("#8a8d90"), gold ? 4 : 1.6, 8)));
    b.parts.push(tagged("frame", cyl(r * R * 0.16, r * R * 0.18, vec3(at.x, at.y, at.z + r * R * 0.84), gold ? BLACK_M : metalMaterial("#b9bcc0"), r * R * 0.13, 16)));
  });
  b.parts.push(tagged("frame", cyl(R * 0.6, H * 0.022, vec3(0, 0, top - H * 0.007), gold ? BLACK_M : { colour: "#2e2b28", kind: "matte" }, R * 0.6, 48)));
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** A rectangle's edge as points, closed, its corners in order. */
const edge = (w: number, d: number, z: number, step = 60): Vec3[] => {
  const c = [vec3(-w, -d, z), vec3(w, -d, z), vec3(w, d, z), vec3(-w, d, z), vec3(-w, -d, z)];
  return c.flatMap((p, i) => {
    const q = c[i + 1];
    if (!q) return [p];
    const n = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / step));
    return Array.from({ length: n }, (_, k) => vec3(p.x + ((q.x - p.x) * k) / n, p.y + ((q.y - p.y) * k) / n, z));
  });
};
/** Three curtains of fine chrome chain off a rectangular frame, each inside and under the last (46186). */
const chromeChains: ShadeRecipe = (b, { W, D, H, chainMm }) => {
  const m = metalMaterial("#c9cdd3");
  const chain: MaterialRef = { colour: "#dfe2e8", kind: "metal", twoSided: true };
  for (const [k, z, len] of [[0.99, 0.9, 0.4], [0.8, 0.78, 0.5], [0.58, 0.62, 0.56]] as const) {
    // The chains are gathered in bundles, side by side along the frame.
    const line = edge((W / 2) * k, (D / 2) * k, z * H, 16).map((p, i) => {
      const out = 34 * Math.sin(((i % 9) / 9) * Math.PI);
      const long = Math.abs(p.y) > (D / 2) * k - 1;
      return vec3(p.x + (long ? 0 : Math.sign(p.x) * out), p.y + (long ? Math.sign(p.y) * out : 0), p.z);
    });
    b.parts.push(tagged("frame", tubePart(edge((W / 2) * k, (D / 2) * k, z * H, 1e6).slice(0, -1), 8, O, m, { closed: true, radialSegments: 6, tubularSegments: 96 })));
    // Swags along its face, then the fall.
    fringe(b, line.map((p, i) => vec3(p.x, p.y, p.z - 12 - 20 * Math.sin(((i % 9) / 9) * Math.PI))), len * H, "#e2e5ea", { hankMm: 20, threads: 5, piece: "crystal", seed: 2, material: chain });
    for (const [s, c] of [[6, "#70757d"], [9, "#f4f5f7"]] as const) fringe(b, line.map((p, i) => vec3(p.x * 1.004, p.y * 1.01, p.z - 20 * Math.sin((((i + s) % 9) / 9) * Math.PI))), len * H * (0.72 + s * 0.03), c, { hankMm: 46, threads: 3, piece: "crystal", seed: s, material: { ...chain, colour: c } });
    fringe(b, line.map((p) => vec3(p.x * 0.97, p.y * 0.95, p.z)), len * H * 0.82, "#4a4e55", { hankMm: 30, threads: 7, piece: "crystal", seed: 4, material: { colour: "#3a3e46", kind: "metal", twoSided: true } });
  }
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    b.parts.push(tagged("frame", rod(vec3(x * W * 0.49, y * D * 0.49, H * 0.9), vec3(x * W * 0.3, 0, H), 3, m, 6)), tagged("frame", rod(vec3(x * W * 0.49, y * D * 0.49, H * 0.9), vec3(x * W * 0.29, y * D * 0.29, H * 0.62), 4, m, 6)));
  }
  for (let i = 0; i < 5; i++) {
    b.parts.push(tagged("bulb", sphere(16, vec3((i / 4 - 0.5) * W * 0.6, 0, H * 0.62), { colour: "#ffe6c0", kind: "emissive" }, 10)));
    glowAt(b, vec3((i / 4 - 0.5) * W * 0.6, 0, H * 0.6), 120, 0.3);
  }
  for (const x of [-1, 1]) if (chainMm) b.parts.push(tagged("chain", cyl(3, chainMm, vec3(x * W * 0.3, 0, H), m, 3, 6)));
};

/** A waving polished band; champagne chain falls from it in a hollow to a smaller oval, and a long tail out of that (46187). */
const champagneChains: ShadeRecipe = (b, { W, D, H, chainMm }) => {
  const band = metalMaterial("#b98a63");
  const chains = ["#8a5f38", "#a87a4c", "#6c4828"].map((colour): MaterialRef => ({ colour, kind: "gloss", shine: "satin" }));
  const oval = (k: number, a: number, z: number, ky = k) => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    // A long oval with flattened sides.
    const e = 0.72;
    return vec3((W / 2) * k * Math.sign(c) * Math.abs(c) ** e, (D / 2) * ky * Math.sign(s) * Math.abs(s) ** e, z);
  };
  const lip = (a: number) => H * (0.93 + 0.026 * Math.sin(a * 6 + 0.6) + 0.012 * Math.sin(a * 11));
  const rows = [-0.03, 0.03].map((dz) => Array.from({ length: 145 }, (_, i) => {
    const a = (i / 144) * 2 * Math.PI;
    return oval(0.985, a, lip(a) + dz * H);
  }));
  b.parts.push(tagged("frame", { shape: "sheet", facing: "own", rows, at: O, material: { ...band, twoSided: true } } as Part));
  for (const r of rows) b.parts.push(tagged("frame", tubePart(r.slice(0, -1), 4, O, band, { closed: true, radialSegments: 5, tubularSegments: 144 })));
  const n = 330;
  const zIn = H * 0.5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI;
    const [p, q] = [oval(0.98, a, lip(a) - H * 0.03), oval(0.6, a, zIn)];
    const line = [0, 0.2, 0.45, 0.7, 0.88, 1].map((t) => {
      const out = Math.cos((t * Math.PI) / 2) ** 0.55;
      return vec3(q.x + (p.x - q.x) * out, q.y + (p.y - q.y) * out, p.z + (zIn - p.z) * Math.min(1, t ** 0.92));
    });
    b.parts.push({ ...tagged("crystal", tubePart(line, 2.1, O, chains[i % 3], { radialSegments: 3, tubularSegments: 9 })), notShell: true });
  }
  b.parts.push(tagged("frame", tubePart(Array.from({ length: 72 }, (_, i) => oval(0.6, (i / 72) * 2 * Math.PI, zIn)), 5, O, band, { closed: true, radialSegments: 5, tubularSegments: 96 })));
  const ring = (k: number, z: number) => Array.from({ length: 73 }, (_, i) => oval(k, (i / 72) * 2 * Math.PI, z));
  for (const [k, len, c] of [[0.6, 0.26, 0], [0.52, 0.36, 1], [0.38, 0.46, 1], [0.24, 0.49, 2]] as const) fringe(b, ring(k, zIn), len * H, `champagne-${c}`, { hankMm: 24, threads: 7, piece: "crystal", seed: 3 + c, material: { ...chains[c], twoSided: true } });
  for (let i = 0; i < 10; i++) {
    const p = oval(0.7, (i / 10) * 2 * Math.PI, H * 0.76);
    b.parts.push(tagged("bulb", sphere(9, p, { colour: "#ffe2b4", kind: "emissive" }, 8)));
  }
  glowAt(b, vec3(-W * 0.2, 0, H * 0.7), 260, 0.8);
  glowAt(b, vec3(W * 0.2, 0, H * 0.7), 260, 0.8);
  for (const s of [-1, 1]) {
    b.parts.push(tagged("frame", rod(vec3(s * W * 0.34, 0, H * 0.9), vec3(s * W * 0.25, 0, H), 3, band, 6)), tagged("frame", rod(vec3(s * W * 0.34, -D * 0.46, H * 0.92), vec3(s * W * 0.34, D * 0.46, H * 0.92), 5, band, 6)));
    if (chainMm) links(b, vec3(s * W * 0.25, 0, H), vec3(s * W * 0.18, 0, H + chainMm), 26, band);
  }
};

/** Pointed leaves of milk glass lapped on gold hoops: a short flare of hoops, then row under row to a point (46355). */
const glassLeaves: ShadeRecipe = (b, { R, H, chainMm }) => {
  const milk = { colour: "#94692f", kind: "lit", opacity: 0.8, hot: { colour: "#ffe2b4", zMm: Math.round(-H * 0.075), mm: Math.round(H * 0.035) } } as MaterialRef;
  const leafLen = H * 0.125;
  const make = (len: number): Part => {
    const half = R * 0.047;
    const spine: Point2[] = Array.from({ length: 8 }, (_, i) => ({ r: Math.sin((i / 7) * Math.PI) * R * 0.022, z: (-len * i) / 7 }));
    return tagged("crystal", petal(spine, (t) => Math.max(0.4, half * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.62), 0, milk, 0.9, 6));
  };
  const leaf = make(leafLen);
  const rows: [number, number][] = [[0.4, 0.93], [0.55, 0.885], [0.7, 0.84], [0.84, 0.79], [0.96, 0.735], [0.95, 0.665], [0.88, 0.595], [0.79, 0.525], [0.69, 0.455], [0.59, 0.39], [0.48, 0.325], [0.37, 0.265], [0.26, 0.205], [0.15, 0.15], [0.05, 0.125]];
  rows.forEach(([r, z], j) => {
    if (j < 5) b.parts.push(tagged("frame", lathe([{ r: r * R - 2, z: -H * 0.008 }, { r: r * R + 3, z: -H * 0.008 }, { r: r * R + 3, z: H * 0.008 }, { r: r * R - 2, z: H * 0.008 }, { r: r * R - 2, z: -H * 0.008 }], vec3(0, 0, z * H), { ...GOLD, twoSided: true }, { segments: 64 })));
    else b.parts.push(tagged("frame", torus(r * R, 2.5, vec3(0, 0, z * H), GOLD, { segments: 48 })));
    const n = Math.max(4, Math.round((2 * Math.PI * r * R) / (R * 0.088)));
    for (let i = 0; i < n; i++) {
      const deg = ((i + (j % 2) * 0.5) * 360) / n;
      laid(b, `leaf46355-${Math.round(R)}-${Math.round(H)}`, leaf, at3(r * R, deg, z * H - 2), deg);
    }
  });
  for (let i = 0; i < 4; i++) b.parts.push(tagged("frame", rod(at3(R * 0.95, i * 90 + 45, H * 0.735), at3(R * 0.06, i * 90 + 45, H * 0.97), 3.5, GOLD, 6)));
  b.parts.push(tagged("frame", cyl(R * 0.09, H * 0.025, vec3(0, 0, H * 0.965), GOLD, R * 0.07, 28)));
  for (const z of [0.72, 0.52, 0.34]) glowAt(b, vec3(0, 0, z * H), R * 0.7, 1);
  addChain(b, H, chainMm, BLACK_M, 9);
};

/** Opal beads touching, brass between them, in two swags that cross between four gold caps (46366). */
const opalSwags: ShadeRecipe = (b, { W, H }) => {
  const opal: MaterialRef = { colour: "#fff6e8", kind: "lit" };
  const top = H - 1;
  const swag = (p: Vec3, q: Vec3, low: number, big: number, sway: number) => {
    const c = (t: number): Vec3 => {
      const u = 2 * t - 1;
      const cat = (Math.cosh(2.3 * u) - 1) / (Math.cosh(2.3) - 1);
      return vec3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t + sway * (1 - cat), low + (top - H * 0.03 - low) * cat);
    };
    const r = (t: number) => big * (0.62 + 0.38 * Math.sin(t * Math.PI) ** 2);
    let t = 0;
    let i = 0;
    while (t < 1) {
      const at = c(t);
      const s = Math.round(r(t));
      laid(b, `opal-${s}`, tagged("crystal", sphere(s, O, opal, 16)), vec3(Math.round(at.x), Math.round(at.y), Math.round(at.z)));
      if (i % 4 === 0) glowAt(b, at, s * 2, 0.35);
      const e = c(Math.min(1, t + 0.002));
      const speed = Math.hypot(e.x - at.x, e.y - at.y, e.z - at.z) / 0.002 || 1;
      const next = t + (s * 2.12) / speed;
      const m = c(Math.min(1, t + (s * 1.05) / speed));
      laid(b, `opal-ring-${Math.round(s / 4)}`, tagged("frame", sphere(s * 0.36, O, GOLD, 10)), vec3(Math.round(m.x), Math.round(m.y), Math.round(m.z)));
      t = next;
      i++;
    }
  };
  const x = W * 0.46;
  const caps = [vec3(-x, -x * 0.35, top), vec3(x * 0.78, -x * 0.7, top), vec3(-x * 0.72, x * 0.75, top), vec3(x, x * 0.4, top)];
  const big = W * 0.034;
  swag(caps[0], caps[3], H * 0.36, big * 0.9, W * 0.05);
  swag(caps[2], caps[1], H * 0.06, big, -W * 0.05);
  for (const p of caps) b.parts.push(tagged("frame", lathe([[0.7, -1.4], [1, -1.2], [1.25, -0.7], [1.2, -0.2], [0.9, 0]].map(([r, z]) => ({ r: r * big, z: z * big })), vec3(p.x, p.y, H), GOLD, { segments: 24 })));
};

/** Nine brass arches like petals, a fan of milk glass rods hung from each, and three drums of rods below (46526). */
const petalCrown: ShadeRecipe = (b, { R, H: whole, chainMm }) => {
  const H = Math.min(whole, R * 1.74);
  // A glass rod is a bright line in a clear amber body: the light runs down its core.
  const glass: MaterialRef = { colour: "#b87c28", kind: "lit", opacity: 0.45, hot: { colour: "#ffb52e", zMm: -Math.round(H * 0.12), mm: Math.round(H * 0.22) } };
  const core: MaterialRef = { colour: "#dcb468", kind: "lit", hot: { colour: "#ffd978", zMm: -Math.round(H * 0.12), mm: Math.round(H * 0.2) } };
  const brass = metalMaterial("#b8914a");
  const r0 = R * 0.0135;
  // Five-millimetre steps of length, so the rods are a few dozen shapes.
  const rodAt = (p: Vec3, len: number) => {
    const l = Math.max(20, Math.round(len / 12) * 12);
    laid(b, `rod-${Math.round(R)}-${l}`, tagged("crystal", lathe([{ r: 0.5, z: -l }, { r: r0, z: -l + r0 }, { r: r0, z: -r0 }, { r: 0.5, z: 0 }], O, glass, { segments: 6 })), vec3(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z)));
    laid(b, `rod-core-${Math.round(R)}-${l}`, tagged("crystal", lathe([{ r: 0.3, z: -l + 1 }, { r: r0 * 0.3, z: -l + r0 }, { r: r0 * 0.3, z: -r0 }, { r: 0.3, z: 0 }], O, core, { segments: 5 })), vec3(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z)));
  };
  const n = 9;
  for (let i = 0; i < n; i++) {
    const mid = (i * 360) / n + 90;
    const arch: Vec3[] = [];
    const plan = (u: number, k: number) => {
      const p = polar(R * k, mid + u * (180 / n));
      const bulge = R * (0.99 - k) * Math.cos((u * Math.PI) / 2);
      const o = polar(bulge, mid);
      return { x: p.x + o.x, y: p.y + o.y };
    };
    for (let j = 0; j <= 16; j++) {
      const u = j / 8 - 1;
      const p = plan(u, 0.8);
      arch.push(vec3(p.x, p.y, H * (0.79 + 0.18 * Math.sqrt(Math.max(0, 1 - u * u)))));
    }
    for (const dz of [0]) b.parts.push(tagged("frame", { shape: "sheet", facing: "own", rows: [arch.map((p) => vec3(p.x * 0.99, p.y * 0.99, p.z + dz)), arch.map((p) => vec3(p.x * 1.03, p.y * 1.03, p.z + dz))], at: O, material: { ...brass, twoSided: true } } as Part), tagged("frame", tubePart(arch, R * 0.009, O, brass, { radialSegments: 6, tubularSegments: 32 })));
    const c = 26;
    for (let j = 0; j < c; j++) {
      const u = ((j + 0.5) / c) * 2 - 1;
      const p = plan(u, 0.8);
      const zt = H * (0.79 + 0.175 * Math.sqrt(1 - u * u));
      const hem = H * (0.45 - 0.17 * (1 - Math.abs(u)));
      rodAt(vec3(p.x, p.y, zt), zt - hem);
    }
  }
  for (const [r, z0, z1] of [[0.52, 0.56, 0.2], [0.37, 0.42, 0.1], [0.21, 0.3, 0.005]] as const) {
    b.parts.push(tagged("frame", torus(r * R, 2, vec3(0, 0, z0 * H), brass, { segments: 56 })));
    const c = Math.round((2 * Math.PI * r * R) / (r0 * 2.3));
    for (let j = 0; j < c; j++) rodAt(at3(r * R, (j * 360) / c, z0 * H), (z0 - z1) * H);
  }
  b.parts.push(tagged("frame", cyl(5, H * 0.75, vec3(0, 0, H * 0.24), brass, 5, 8)));
  for (let i = 0; i < 9; i++) {
    const p = at3(R * 0.72, i * 40 + 90, H * 0.8);
    b.parts.push(tagged("bulb", sphere(R * 0.022, p, { colour: "#ffd080", kind: "emissive" }, 10)));
    glowAt(b, p, R * 0.3, 0.5);
  }
  glowAt(b, vec3(0, 0, H * 0.35), R * 0.6, 1);
  addChain(b, H * 0.97, (chainMm ?? 0) + whole - H * 0.97, brass, 7);
};

/** Dark wood beads on strings: a hollow dome, a carved band, three straight drums (42690). */
const woodDome: ShadeRecipe = (b, { R, H, chainMm }) => {
  const wood: MaterialRef = { colour: "#38210f", kind: "gloss", shine: "satin" };
  const thread: MaterialRef = { colour: "#2c1c14", kind: "matte" };
  const bead = R * 0.07;
  const dome = outline([[1, 0.72], [0.7, 0.755], [0.46, 0.81], [0.3, 0.88], [0.2, 0.96]], R, H, 5);
  strands(b, dome, O, { count: 48, mm: 1, material: thread, piece: "fringe" });
  strands(b, dome, O, { count: 36, mm: 1, material: wood, beadMm: bead, piece: "crystal" });
  b.parts.push(tagged("frame", lathe([{ r: R * 0.2, z: H * 0.95 }, { r: R * 0.22, z: H * 0.965 }, { r: R * 0.2, z: H * 0.985 }, { r: R * 0.05, z: H }], O, wood, { segments: 32 })));
  b.parts.push(tagged("trim", lathe([{ r: R * 0.985, z: H * 0.67 }, { r: R * 0.985, z: H * 0.725 }], O, { colour: "#4a3328", kind: "matte", twoSided: true, texture: "wood" }, { segments: 72 })));
  b.parts.push(fittedPart(tagged("trim", lathe([{ r: R * 0.99, z: H * 0.672 }, { r: R * 0.99, z: H * 0.723 }], O, { colour: "#5a4232", kind: "matte", twoSided: true, pattern: { kind: "openwork", motif: "leaves", sizeMm: H * 0.05 } }, { segments: 72 }))));
  for (const z of [0.668, 0.727]) b.parts.push(tagged("trim", torus(R * 0.99, 4, vec3(0, 0, z * H), wood, { segments: 64 })));
  for (const [r, z0, z1] of [[0.97, 0.665, 0.4], [0.72, 0.42, 0.2], [0.5, 0.215, 0.0]] as const) {
    const count = Math.round((2 * Math.PI * r * R) / (bead * 1.45));
    strands(b, [{ r: r * R, z: z0 * H }, { r: r * R, z: ((z0 + z1) / 2) * H }, { r: r * R, z: z1 * H }], O, { count, mm: 1.1, material: wood, beadMm: bead, piece: "crystal" });
    b.parts.push(tagged("frame", torus(r * R, 4, vec3(0, 0, z0 * H), wood, { segments: 56 })));
    for (let i = 0; i < 4; i++) {
      const p = at3(r * R * 0.45, i * 90 + 45, z0 * H - H * 0.05);
      b.parts.push(tagged("bulb", lathe([{ r: 7, z: 0 }, { r: 12, z: 16 }, { r: 8, z: 34 }, { r: 1, z: 56 }], p, { colour: "#ffe0ae", kind: "emissive" }, { segments: 10 })));
      if (i % 2) glowAt(b, p, R * 0.4, 0.6);
    }
  }
  addChain(b, H, chainMm, BLACK_M, 6);
};

/** Big wood beads in a net that comes down in points, a long amber tassel off each string (46344). */
const beadNet: ShadeRecipe = (b, { R, H, chainMm }) => {
  const wood: MaterialRef = { colour: "#3c200c", kind: "gloss" };
  const n = 40;
  const r0 = (Math.PI * R * 0.965) / n;
  const top = H * 0.735;
  b.parts.push(tagged("frame", torus(R * 0.965, 7, vec3(0, 0, top + r0 * 0.8), metalMaterial("#a5793a"), { segments: 72 })));
  const hank = 2 * r0 * 0.66;
  // The lamp behind the net: amber cloth, seen between the beads and the tassels.
  b.parts.push(tagged("shade.inside", lathe([{ r: R * 0.9, z: H * 0.05 }, { r: R * 0.9, z: H * 0.4 }, { r: R * 0.9, z: top }], O, { colour: "#b8691c", kind: "lit", twoSided: true, hot: { colour: "#ffbe62", zMm: Math.round(H * 0.55), mm: Math.round(H * 0.22) } }, { segments: 48 })));
  for (let i = 0; i < n; i++) {
    const deg = (i * 360) / n;
    const d = Math.abs((i % 8) - 4);
    const beads = 7 - Math.round(d * 0.75);
    for (let j = 0; j < beads; j++) laid(b, `net-bead-${Math.round(r0)}`, tagged("crystal", sphere(r0 * 0.97, O, wood, 12)), at3(R * 0.965, deg, top - r0 * (1 + 2 * j)), deg);
    const z = top - r0 * 2 * beads;
    const [p, q] = [at3(R * 0.965, deg - 118 / n, z), at3(R * 0.965, deg + 118 / n, z)];
    b.parts.push(tagged("trim", cyl(r0 * 0.5, r0 * 0.9, at3(R * 0.965, deg, z - r0 * 0.6), { colour: "#8a5a22", kind: "matte" }, r0 * 0.3, 10)));
    for (const [seed, colour] of [[1, "#6e3f12"], [2, "#45260a"], [3, "#8a5a20"]] as const) fringe(b, [vec3(p.x, p.y, z - r0 * 0.4), vec3(q.x, q.y, z - r0 * 0.4)], Math.round((z - r0 * 0.4 - H * 0.015) / 10) * 10, colour, { hankMm: Math.round(hank), threads: 10, seed });
  }
  for (let i = 0; i < 4; i++) links(b, at3(R * 0.96, i * 90 + 45, top + r0), vec3(0, 0, H * 0.985), Math.max(14, R * 0.05), metalMaterial("#a5793a"));
  b.parts.push(tagged("bulb", sphere(R * 0.16, vec3(0, 0, H * 0.55), { colour: "#ffd79a", kind: "emissive" }, 16)));
  glowAt(b, vec3(0, 0, H * 0.52), R * 1.1, 0.5);
  b.parts.push(tagged("chain", cyl(3, H * 0.4, vec3(0, 0, H * 0.58), BLACK_M, 3, 6)));
  addChain(b, H, chainMm, metalMaterial("#6a5230"), 6);
};

/** Strips of veneer bent in loops off one axis, each a little larger than the last: a snail's shell with its lamp
 *  inside (34924). */
const snail: ShadeRecipe = (b, { R, H, chainMm }) => {
  const n = 23;
  const c = vec3(0, 0, H * 0.46);
  const size = Math.min(R, H * 0.46);
  // Turned a little from its side, so the loops and the hub they spring from both show.
  const TURN = [Math.cos(0.75), Math.sin(0.75)];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const th = (-100 + t * 330) * (Math.PI / 180);
    const big = size * (0.68 + 0.32 * t);
    const wide = size * (0.42 + 0.2 * t);
    const half = size * (0.062 + 0.034 * t);
    const [ux, uz] = [Math.cos(th), Math.sin(th)];
    const rows = Array.from({ length: 17 }, (_, k) => {
      const e = (k / 16) * Math.PI;
      const [out, y] = [Math.sin(e) ** 0.8 * big, Math.cos(e) * wide];
      const w = half * (0.25 + 0.75 * Math.sin(e) ** 0.7);
      return [-1, 0, 1].map((s) => {
        const x = ux * out - uz * s * w + ux * s * w * 0.3;
        return vec3(c.x + x * TURN[0] - y * TURN[1], x * TURN[1] + y * TURN[0], c.z + uz * out + ux * s * w + uz * s * w * 0.3);
      });
    });
    const shade = i % 2 ? "#7a3a1a" : "#662e13";
    b.parts.push(tagged("globes", { shape: "sheet", facing: "own", rows, at: O, material: { colour: shade, kind: "matte", texture: "wood", twoSided: true } } as Part));
  }
  b.parts.push(tagged("bulb", sphere(size * 0.44, c, { colour: "#ffc95a", kind: "emissive" }, 20)));
  glowAt(b, c, R * 1.2, 1.2);
  for (const s of [-1, 1]) b.parts.push(tagged("frame", cyl(size * 0.05, 6, vec3(c.x - s * size * 0.52 * TURN[1], s * size * 0.52 * TURN[0], c.z - 3), BLACK_M, size * 0.05, 14)));
  b.parts.push(tagged("chain", cyl(3, H * 0.54, vec3(0, 0, H * 0.46), { colour: "#e9dfc8", kind: "matte" }, 3, 6)));
  addChain(b, H, chainMm, { colour: "#e9dfc8", kind: "matte" }, 3);
};

export const GLASS_AND_BEADS: Record<string, ShadeRecipe> = {
  "boho-shade/sunny-coolie": flowerRim,
  "trio-cluster/beat-fat": beatFat,
  "glass-chimney/hilton-rings": spinningTop,
  "melted-glass/gold": meltedCluster(true),
  "melted-glass/": meltedCluster(false),
  "prism-cascade/rect-chrome-chains": chromeChains,
  "pearl-empire-bell/oblong-champagne": champagneChains,
  "velora-petals/tiffany-leaf": glassLeaves,
  "velora-petals/": petalCrown,
  "opal-swags/": opalSwags,
  "wood-bead-isla/3tier-dome": woodDome,
  "wood-bead-isla/": beadNet,
  "snail-veneer/": snail,
};
