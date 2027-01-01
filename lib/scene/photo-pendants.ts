// HANGING LAMPS EACH MEASURED OFF ITS OWN PHOTOGRAPH, pixel by pixel (the review of 2027-01-01): the wire cages,
// the folded tin saucer, the crown of glass tubes, the cascade of glass leaves and the folded curtain of chain.
// Long form: docs/decisions/scene-3d.md "A lamp is measured off its photograph".
//
// PURE — no three. Run: npm run check:scene-craft
import { hoop, WIRE_KEY, wires, type Point2 } from "./crystal-skin";
import type { ItemBuild } from "./collect";
import { ENVELOPE, metalMaterial } from "./materials";
import { rod } from "./cage";
import { addChain, addEdisonBulb, BLACK_M, cyl, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
import { outline, petal, type ShadeRecipe } from "./woven-shades";
import { seededBy } from "./craft";
import { type MaterialRef, type Part, tagged, vec3, type Vec3 } from "./types";

const O = vec3(0, 0, 0);
const at3 = (r: number, deg: number, z: number): Vec3 => {
  const p = polar(r, deg);
  return vec3(p.x, p.y, z);
};
const glowAt = (b: ItemBuild, at: Vec3, r: number, strength = 1) => b.emitters.push({ at, radiusMm: r, colour: ENVELOPE.bulb, strength });
const laid = (b: ItemBuild, key: string, p: Part, at: Vec3, rotationDeg = 0) => b.instanced.push({ key: `${WIRE_KEY}${key}`, parts: [p], material: p.material!, tag: { type: "item" }, castShadow: false, fine: true, at: { at: vec3(Math.round(at.x * 10) / 10, Math.round(at.y * 10) / 10, Math.round(at.z * 10) / 10), rotationDeg: Math.round(rotationDeg * 10) / 10 } });
const GOLD = metalMaterial("#c69a44");

/** A flat onion of copper-lit wire under three small dark balls of it and a tin collar (16678). */
const onionCage: ShadeRecipe = (b, { R, H, chainMm }) => {
  const dark: MaterialRef = { colour: "#2b2a31", kind: "gloss", shine: "satin" };
  const warm = metalMaterial("#a57a60");
  wires(b, outline([[0.34, 0.012], [0.66, 0.085], [0.9, 0.19], [1, 0.295], [0.93, 0.37], [0.72, 0.445], [0.42, 0.505], [0.17, 0.54]], R, H, 5), O, { count: 30, mm: 2.4, material: warm, piece: "globes" });
  for (const [trace, count] of [
    [[[0.12, 0.54], [0.235, 0.552], [0.275, 0.585], [0.225, 0.622], [0.09, 0.655]], 26],
    [[[0.07, 0.69], [0.165, 0.705], [0.205, 0.735], [0.165, 0.765], [0.07, 0.79]], 22],
    [[[0.06, 0.835], [0.13, 0.85], [0.16, 0.882], [0.13, 0.91], [0.07, 0.928]], 18],
  ] as const) wires(b, outline(trace, R, H, 4), O, { count, mm: 2.2, material: dark, piece: "globes" });
  for (const [z0, z1, r] of [[0.535, 0.548, 0.17], [0.65, 0.695, 0.085], [0.785, 0.84, 0.08], [0.925, 1, 0.095]] as const) b.parts.push(tagged("frame", cyl(r * R, (z1 - z0) * H, vec3(0, 0, z0 * H), dark, r * R, 24)));
  b.parts.push(hoop(0.34 * R, 3, vec3(0, 0, 0.012 * H), warm));
  b.parts.push(tagged("frame", cyl(4, H * 0.45, vec3(0, 0, H * 0.5), dark, 4, 8)));
  addEdisonBulb(b, 0, 0, H * 0.505, R * 0.2, BLACK_M);
  glowAt(b, vec3(0, 0, H * 0.34), R * 0.9, 0.7);
  addChain(b, H, chainMm, metalMaterial("#5b5f6b"), 5);
};

/** A long drop of pale wire round a lit cloth tube, its tall neck in four swellings (16680). */
const dropCage: ShadeRecipe = (b, { R, H, chainMm }) => {
  const pale: MaterialRef = { colour: "#776c63", kind: "gloss", shine: "satin" };
  const body = outline([[0.34, 0], [0.74, 0.022], [0.93, 0.08], [1, 0.19], [0.93, 0.275], [0.74, 0.345], [0.46, 0.415], [0.25, 0.475]], R, H, 4);
  const neck = outline([[0.25, 0.475], [0.3, 0.505], [0.5, 0.545], [0.42, 0.57], [0.22, 0.595], [0.3, 0.63], [0.52, 0.67], [0.5, 0.715], [0.24, 0.765], [0.22, 0.83], [0.43, 0.857], [0.36, 0.9], [0.27, 0.94], [0.3, 0.965], [0.13, 1]], R, H, 4);
  wires(b, body, O, { count: 20, mm: 2.1, material: metalMaterial("#c9a67c"), piece: "globes" });
  wires(b, neck, O, { count: 20, mm: 1.9, material: pale, piece: "globes" });
  for (const [r, z] of [[0.34, 0.002], [0.25, 0.475], [0.22, 0.83], [0.13, 0.998]] as const) b.parts.push(hoop(r * R, 2.6, vec3(0, 0, z * H), pale));
  const shade = { r: R * 0.62, z0: H * 0.012, z1: H * 0.325 };
  b.parts.push(tagged("bulb", lathe([{ r: 2, z: shade.z0 }, { r: shade.r, z: shade.z0 }, { r: shade.r, z: (shade.z0 + shade.z1) / 2 }, { r: shade.r, z: shade.z1 }], O, { colour: "#ecc893", kind: "lit", twoSided: true, hot: { colour: "#ffecb8", zMm: Math.round(H * 0.15), mm: Math.round(H * 0.15) } }, { segments: 32 })));
  b.parts.push(tagged("frame", cyl(2.5, H * 0.64, vec3(0, 0, H * 0.33), pale, 2.5, 6)));
  glowAt(b, vec3(0, 0, H * 0.17), R * 1.4, 0.9);
  addChain(b, H, chainMm, metalMaterial("#3a3a40"), 3);
};

/** A waisted bell of brass wire: every wire runs out past the hem ring and bends back in to it (16681). */
const bellCage: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m = metalMaterial("#dcb884");
  const line = outline([[0.62, 0.04], [0.8, 0.03], [0.99, 0.012], [1, 0.03], [0.93, 0.08], [0.82, 0.16], [0.745, 0.26], [0.73, 0.36], [0.8, 0.45], [0.91, 0.515], [0.94, 0.537], [0.87, 0.556], [0.63, 0.58], [0.55, 0.61], [0.5, 0.645], [0.38, 0.68], [0.2, 0.705], [0.15, 0.73], [0.24, 0.762], [0.37, 0.792], [0.35, 0.82], [0.27, 0.85], [0.21, 0.92], [0.17, 1]], R, H, 4);
  wires(b, line, O, { count: 28, mm: 2, material: m, piece: "globes" });
  for (const [r, z] of [[0.62, 0.042], [0.15, 0.73], [0.17, 0.998]] as const) b.parts.push(hoop(r * R, 2.4, vec3(0, 0, z * H), m));
  b.parts.push(tagged("frame", cyl(R * 0.14, H * 0.06, vec3(0, 0, H * 0.625), { colour: "#6a4526", kind: "matte" }, R * 0.14, 16)), tagged("frame", cyl(2.5, H * 0.33, vec3(0, 0, H * 0.67), m, 2.5, 6)));
  addEdisonBulb(b, 0, 0, H * 0.645, R * 0.37, { colour: "#6a4526", kind: "matte" });
  glowAt(b, vec3(0, 0, H * 0.5), R * 1.6, 0.9);
  addChain(b, H, chainMm, { colour: "#8a6a44", kind: "matte" }, 3);
};

/** Black tin pressed in sixteen folds, a tall ridged socket over it, a big filament lamp under it (16685). */
const foldedTin: ShadeRecipe = (b, { R, H, chainMm }) => {
  // Its socket stands up its cord, over the height the supplier gives.
  const m: MaterialRef = { colour: "#151517", kind: "gloss", shine: "satin", twoSided: true };
  const n = 16;
  const per = 10;
  const rows = [[0.2, 0], [0.33, 0.03], [0.48, 0.09], [0.64, 0.175], [0.8, 0.28], [0.93, 0.38], [1, 0.44]].map(([r, drop], i) => Array.from({ length: n * per + 1 }, (_, k) => {
    const t = (k % per) / per;
    // A sharp crease, then a soft swell; the rim's own lobes turn up at their corners.
    const swell = Math.sin(t * Math.PI) ** 0.6;
    const f = i / 6;
    return at3(r * R * (1 - 0.05 * f * (1 - swell)), (k / (n * per)) * 360, H * 0.86 - drop * R + R * 0.085 * f ** 0.6 * (1 - swell) + R * 0.03 * Math.sin(Math.PI * f) * swell);
  }));
  b.parts.push(tagged("globes", { shape: "sheet", facing: "own", rows, at: O, material: m } as Part));
  const z = H * 0.86;
  b.parts.push(tagged("frame", lathe([[0.235, -0.01], [0.24, 0.03], [0.2, 0.06], [0.185, 0.09], [0.18, 0.28], [0.2, 0.29], [0.205, 0.36], [0.19, 0.38], [0.18, 0.41], [0.12, 0.44], [0.07, 0.455], [0.06, 0.5], [0.045, 0.62], [0.03, 0.64]].map(([r, q]) => ({ r: r * R, z: z + q * R })), O, m, { segments: 32 })));
  // A big pear of clear glass, tall bright wires in it.
  const [q, tall, top] = [R * 0.265, R * 0.86, z - R * 0.16];
  b.parts.push(tagged("bulb", lathe(outline([[0.02, 0], [0.5, 0.05], [0.92, 0.2], [1, 0.34], [0.84, 0.58], [0.56, 0.84], [0.48, 1]], q, tall, 4), vec3(0, 0, top - tall), { colour: "#ffe2a6", kind: "glass", opacity: 0.2, glass: "bulb", noShadow: true }, { segments: 32 })));
  for (let i = 0; i < 10; i++) { const [lo, hi] = [at3(q * 0.3, i * 36, top - tall * 0.78), at3(q * 0.42, i * 36, top - tall * 0.16)]; b.parts.push(tagged("bulb", rod(lo, hi, 1.5, { colour: "#ffe9ae", kind: "emissive" }, 5))); }
  b.parts.push(tagged("frame", cyl(q * 0.5, R * 0.2, vec3(0, 0, top - R * 0.02), BLACK_M, q * 0.5, 20)));
  glowAt(b, vec3(0, 0, top - tall * 0.5), R * 0.7);
  addChain(b, z + R * 0.62, (chainMm ?? 0) + H - z - R * 0.62, { colour: "#4a2a20", kind: "matte" }, 5);
};

/** Ten half round fans of frosted glass tubes in a ring, a brass arch over each and their feet cut in an arch too;
 *  under them three short drums of the same tubes (46526). */
const tubeCrown: ShadeRecipe = (b, { R, H: whole, chainMm }) => {
  const H = Math.min(whole, R * 1.76);
  const hot = { zMm: -Math.round(H * 0.13), mm: Math.round(H * 0.2) };
  const glass: MaterialRef = { colour: "#c79a4c", kind: "lit", opacity: 0.62, hot: { colour: "#ffd070", ...hot } };
  const core: MaterialRef = { colour: "#ecd29a", kind: "lit", hot: { colour: "#fff0bd", ...hot } };
  const brass = metalMaterial("#c79a3c");
  const r0 = R * 0.0155;
  const tubeAt = (p: Vec3, len: number) => {
    const l = Math.max(20, Math.round(len / 12) * 12);
    laid(b, `rod-${Math.round(R)}-${l}`, tagged("crystal", lathe([{ r: r0 * 0.7, z: -l }, { r: r0, z: -l + 2 }, { r: r0, z: -2 }, { r: r0 * 0.6, z: 0 }], O, glass, { segments: 6 })), p);
    laid(b, `rod-core-${Math.round(R)}-${l}`, tagged("crystal", lathe([{ r: r0 * 0.45, z: -l + 1 }, { r: r0 * 0.45, z: -2 }], O, core, { segments: 5 })), p);
  };
  const n = 10;
  const ring = 0.66;
  const fan = ring * Math.sin(Math.PI / n) * R * 1.02;
  for (let i = 0; i < n; i++) {
    const mid = (i * 360) / n + 90;
    const c = at3(ring * R, mid, 0);
    // Half round in plan, and deeper than it is wide: its middle tube is the one farthest out.
    const plan = (u: number) => {
      const [s, k] = [Math.sin((u * Math.PI) / 2), Math.cos((u * Math.PI) / 2)];
      const [ox, oy] = [polar(1, mid), polar(1, mid + 90)];
      const out = (R - ring * R) * k;
      return { x: c.x + ox.x * out + oy.x * s * fan, y: c.y + ox.y * out + oy.y * s * fan };
    };
    const topZ = (u: number) => H * (0.79 + 0.2 * Math.sqrt(Math.max(0, 1 - u * u)));
    const arch = Array.from({ length: 21 }, (_, j) => {
      const u = j / 10 - 1;
      const p = plan(u);
      return vec3(p.x, p.y, topZ(u));
    });
    const inward = arch.map((p) => vec3(c.x + (p.x - c.x) * 0.72, c.y + (p.y - c.y) * 0.72, p.z - H * 0.004));
    b.parts.push(tagged("frame", { shape: "sheet", facing: "own", rows: [inward, arch], at: O, material: { ...brass, twoSided: true } } as Part), tagged("frame", tubePart(arch, R * 0.011, O, brass, { radialSegments: 6, tubularSegments: 40 })));
    const count = 27;
    for (let j = 0; j < count; j++) {
      const u = ((j + 0.5) / count) * 2 - 1;
      const p = plan(u);
      const zt = topZ(u) - H * 0.006;
      tubeAt(vec3(p.x, p.y, zt), zt - H * (0.285 + 0.2 * Math.sqrt(1 - u * u)));
    }
  }
  for (const [r, z0, z1] of [[0.52, 0.5, 0.2], [0.365, 0.36, 0.108], [0.21, 0.26, 0.002]] as const) {
    b.parts.push(tagged("frame", torus(r * R, 2, vec3(0, 0, z0 * H), brass, { segments: 56 })));
    const c = Math.round((2 * Math.PI * r * R) / (r0 * 2.02));
    for (let j = 0; j < c; j++) tubeAt(at3(r * R, (j * 360) / c, z0 * H), (z0 - z1) * H);
  }
  b.parts.push(tagged("frame", cyl(5, H * 0.75, vec3(0, 0, H * 0.24), brass, 5, 8)));
  for (let i = 0; i < n; i++) {
    const p = at3(R * 0.72, (i * 360) / n + 90, H * 0.84);
    b.parts.push(tagged("bulb", sphere(R * 0.026, p, { colour: "#ffe2a0", kind: "emissive" }, 10)), tagged("frame", rod(vec3(0, 0, H * 0.8), p, 3, brass, 6)));
    glowAt(b, p, R * 0.3, 0.5);
  }
  glowAt(b, vec3(0, 0, H * 0.35), R * 0.6, 1);
  addChain(b, H * 0.97, (chainMm ?? 0) + whole - H * 0.97, brass, 7);
};

/** Long leaves of milk glass: open gold hoops step out with a short row hung in each, and from the widest the leaves
 *  fall row under row to a loose point, no two turned quite the same way (46355). */
const leafFall: ShadeRecipe = (b, { R, H, chainMm }) => {
  const rnd = seededBy(46355);
  const make = (len: number, k: number): Part => {
    const milk: MaterialRef = { colour: "#b07a34", kind: "lit", opacity: 0.9, hot: { colour: "#ffe8b8", zMm: -Math.round(len * 0.55), mm: Math.round(len * 0.42) } };
    const half = R * 0.05;
    const spine: Point2[] = Array.from({ length: 9 }, (_, i) => ({ r: Math.sin((i / 8) * Math.PI) * R * (0.016 + 0.012 * k), z: (-len * i) / 8 }));
    return tagged("crystal", petal(spine, (t) => Math.max(0.5, half * Math.min(1, 0.22 + t * 1.5) * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) ** 0.75), 0, milk, 0.55, 4));
  };
  const long = H * 0.165;
  const leaves = [0, 1, 2].map((k) => make(long * (0.94 + 0.06 * k), k));
  const short = make(H * 0.085, 0);
  const row = (r: number, z: number, kind: "short" | "long", j: number) => {
    const n = Math.max(3, Math.round((2 * Math.PI * r) / (kind === "long" ? 0.1 : 0.125)));
    for (let i = 0; i < n; i++) {
      const deg = ((i + (j % 2) * 0.5) * 360) / n;
      const k = Math.floor(rnd() * 3);
      const p = at3(r * R, deg, z * H - rnd() * H * 0.008);
      if (kind === "long") laid(b, `leaf46355-${Math.round(R)}-${Math.round(H)}-${k}`, leaves[k], p, deg + (rnd() - 0.5) * 70);
      else laid(b, `leaf46355s-${Math.round(R)}-${Math.round(H)}`, short, p, deg + (rnd() - 0.5) * 50);
    }
  };
  const band = (r: number, z: number, h: number) => b.parts.push(tagged("frame", lathe([{ r: r * R - 7, z: -h }, { r: r * R + 4, z: -h }, { r: r * R + 4, z: h }, { r: r * R - 7, z: h }, { r: r * R - 7, z: -h }], vec3(0, 0, z * H), { ...GOLD, twoSided: true }, { segments: 72 })));
  ([[0.42, 0.985], [0.53, 0.93], [0.66, 0.87], [0.8, 0.805]] as const).forEach(([r, z], j) => {
    band(r, z, H * 0.0035);
    row(r, z - 0.004, "short", j);
  });
  band(0.96, 0.725, H * 0.006);
  ([[0.97, 0.72], [0.91, 0.64], [0.83, 0.565], [0.74, 0.495], [0.64, 0.43], [0.53, 0.37], [0.42, 0.315], [0.31, 0.262], [0.21, 0.213], [0.1, 0.172]] as const).forEach(([r, z], j) => {
    row(r, z, "long", j);
    if (j) b.parts.push(tagged("frame", torus(r * R, 2, vec3(0, 0, z * H), GOLD, { segments: 48 })));
  });
  for (let i = 0; i < 12; i++) b.parts.push(tagged("frame", rod(at3(R * 0.95, i * 30, H * 0.725), vec3(0, 0, H * 0.725), 3, GOLD, 6)));
  for (let i = 0; i < 4; i++) for (const [r0, z0, r1, z1] of [[0.95, 0.73, 0.79, 0.805], [0.79, 0.805, 0.65, 0.87], [0.65, 0.87, 0.52, 0.93], [0.52, 0.93, 0.41, 0.985], [0.41, 0.985, 0.02, 0.995]] as const) b.parts.push(tagged("frame", rod(at3(R * r0, i * 90 + 45, H * z0), at3(R * r1, i * 90 + 45, H * z1), 3, GOLD, 6)));
  b.parts.push(tagged("frame", cyl(R * 0.012, H * 0.3, vec3(0, 0, H * 0.7), BLACK_M, R * 0.012, 10)));
  for (let i = 0; i < 6; i++) b.parts.push(tagged("bulb", sphere(R * 0.03, at3(R * 0.6, i * 60, H * 0.69), { colour: "#ffe0a4", kind: "emissive" }, 10)));
  for (const z of [0.72, 0.5, 0.32]) glowAt(b, vec3(0, 0, z * H), R * 0.7, 1);
  addChain(b, H, chainMm, BLACK_M, 9);
};

/** Fine silver chain let down from a polished rail that folds in and out round a rectangle, three rails one inside and
 *  under the other; every fold's chains are cut to a length of their own, longest in the middle (46186). */
const foldedChains: ShadeRecipe = (b, { W, D, H, chainMm }) => {
  const rail = metalMaterial("#c3c7ce");
  const silver: MaterialRef[] = [{ colour: "#f3eff2", kind: "gloss", shine: "satin" }, { colour: "#a5a5b2", kind: "gloss", shine: "satin" }, { colour: "#ffe9cf", kind: "gloss", shine: "satin" }];
  const rnd = seededBy(46186);
  for (const [t, [k, ky, z, len]] of ([[0.93, 0.84, 0.985, 0.42], [0.76, 0.62, 0.79, 0.5], [0.55, 0.36, 0.6, 0.585]] as const).entries()) {
    const [w, d] = [(W / 2) * k, (D / 2) * ky];
    const around = 4 * (w + d);
    const folds = Math.max(8, Math.round(around / 105));
    const wave = Math.min(36, D * 0.075);
    const steps = folds * 12;
    // Round the rectangle, the rail swinging out and in once a fold.
    const at = (i: number) => {
      let s = ((((i % steps) + steps) % steps) / steps) * around;
      const out = wave * Math.sin((i / 12) * 2 * Math.PI);
      for (const [x, y, dx, dy, run] of [[-w, -d, 1, 0, 2 * w], [w, -d, 0, 1, 2 * d], [w, d, -1, 0, 2 * w], [-w, d, 0, -1, 2 * d]] as const) {
        if (s <= run) return { x: x + dx * s + dy * out, y: y + dy * s - dx * out };
        s -= run;
      }
      return { x: -w, y: -d };
    };
    const foldTop = Array.from({ length: folds }, () => (rnd() - 0.5) * 0.03 * H);
    const foldLen = Array.from({ length: folds }, () => 0.72 + rnd() * 0.28);
    const top = (i: number) => z * H + foldTop[Math.floor(i / 12) % folds] * Math.sin(((i % 12) / 12) * Math.PI);
    const line = Array.from({ length: steps }, (_, i) => vec3(at(i).x, at(i).y, top(i)));
    b.parts.push(tagged("frame", { shape: "sheet", facing: "own", rows: [[...line, line[0]].map((p) => vec3(p.x, p.y, p.z - H * 0.014)), [...line, line[0]].map((p) => vec3(p.x, p.y, p.z + H * 0.008))], at: O, material: { ...rail, twoSided: true } } as Part), tagged("frame", tubePart(line, 3, O, rail, { closed: true, radialSegments: 5, tubularSegments: steps })));
    const per = 3;
    for (let j = 0; j < steps * per; j++) {
      const i = Math.floor(j / per);
      const u = (j % per) / per;
      const [p, q] = [line[i], line[(i + 1) % steps]];
      const inFold = ((i + u) % 12) / 12;
      const l = len * H * foldLen[Math.floor(i / 12) % folds] * (0.72 + 0.28 * Math.sin(inFold * Math.PI)) * (0.93 + rnd() * 0.07);
      const q5 = Math.max(20, Math.round(l / 8) * 8);
      const m = silver[(i * 7 + j) % 9 === 0 ? 2 : j % 2];
      laid(b, `chain-${q5}-${m.colour}`, tagged("fringe", cyl(1.25, q5, vec3(0, 0, -q5), m, 1.25, 4)), vec3(p.x + (q.x - p.x) * u, p.y + (q.y - p.y) * u, p.z + (q.z - p.z) * u - 3));
    }
    for (const x of [-0.66, 0, 0.66]) b.parts.push(tagged("frame", rod(vec3(x * w, -d, z * H), vec3(x * w, d, z * H), 3.5, rail, 6)));
    if (t) for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.parts.push(tagged("frame", rod(vec3(sx * w * 0.66, sy * d, z * H), vec3(sx * w * 0.66, sy * d, H * 0.98), 2.5, rail, 6)));
  }
  for (let i = 0; i < 6; i++) {
    const p = vec3((i / 5 - 0.5) * W * 0.72, 0, H * 0.66);
    b.parts.push(tagged("bulb", sphere(17, p, { colour: "#ffe6c0", kind: "emissive" }, 10)));
    glowAt(b, p, 160, 0.5);
  }
  for (const x of [-0.8, -0.27, 0.27, 0.8]) for (const y of chainMm ? [-1, 1] : []) b.parts.push(tagged("chain", cyl(1.6, chainMm!, vec3((x * W) / 2, y * D * 0.3, H * 0.98), rail, 1.6, 6)));
};

/** The recipes by what a row says (`form` / `variant`). */
export const PHOTO_PENDANTS: Record<string, ShadeRecipe> = {
  "gem-cage/samantha": onionCage,
  "gem-cage/raphael": dropCage,
  "gem-cage/lopez": bellCage,
  "boho-shade/sunny-coolie": foldedTin,
  "velora-petals/": tubeCrown,
  "velora-petals/tiffany-leaf": leafFall,
  "prism-cascade/rect-chrome-chains": foldedChains,
};
