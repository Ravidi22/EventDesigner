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

/** A flat onion of dark wire, warm only where its lamp lights it, under two dark balls of wire and a small one, a tin
 *  collar between each (16678). It keeps its own proportions; a cord makes up the height the supplier gives. */
const onionCage: ShadeRecipe = (b, { R, H: whole, chainMm }) => {
  const H = Math.min(whole, R * 2.45);
  const dark: MaterialRef = { colour: "#23232a", kind: "gloss", shine: "satin" };
  const warm = metalMaterial("#57474a");
  wires(b, outline([[0.32, 0.008], [0.5, 0.04], [0.74, 0.1], [0.92, 0.185], [1, 0.285], [0.96, 0.355], [0.8, 0.43], [0.55, 0.485], [0.32, 0.515], [0.2, 0.53]], R, H, 5), O, { count: 34, mm: 2.4, material: warm, piece: "globes" });
  for (const [trace, count] of [
    [[[0.13, 0.53], [0.22, 0.54], [0.265, 0.572], [0.24, 0.602], [0.12, 0.63]], 26],
    [[[0.09, 0.645], [0.17, 0.66], [0.215, 0.695], [0.19, 0.735], [0.1, 0.775]], 24],
    [[[0.08, 0.79], [0.15, 0.805], [0.18, 0.83], [0.15, 0.855], [0.08, 0.87]], 20],
  ] as const) wires(b, outline(trace, R, H, 4), O, { count, mm: 2.2, material: dark, piece: "globes" });
  for (const [z0, z1, r] of [[0.522, 0.536, 0.2], [0.628, 0.65, 0.1], [0.77, 0.795, 0.095], [0.866, 0.885, 0.1], [0.885, 0.97, 0.088], [0.97, 1, 0.06]] as const) b.parts.push(tagged("frame", cyl(r * R, (z1 - z0) * H, vec3(0, 0, z0 * H), dark, r * R, 24)));
  b.parts.push(hoop(0.32 * R, 3, vec3(0, 0, 0.008 * H), warm));
  b.parts.push(tagged("frame", cyl(4, H * 0.45, vec3(0, 0, H * 0.5), dark, 4, 8)));
  addEdisonBulb(b, 0, 0, H * 0.48, R * 0.19, BLACK_M);
  glowAt(b, vec3(0, 0, H * 0.3), R * 0.9, 0.7);
  addChain(b, H, (chainMm ?? 0) + whole - H, metalMaterial("#5b5f6b"), 5);
};

/** A long drop of pale wire round a lit cloth tube, its tall neck in five swellings, a hoop where each is tied (16680). */
const dropCage: ShadeRecipe = (b, { R, H, chainMm }) => {
  const pale: MaterialRef = { colour: "#8b817c", kind: "gloss", shine: "satin" };
  const body = outline([[0.35, 0.002], [0.7, 0.014], [0.92, 0.05], [1, 0.1], [0.97, 0.17], [0.9, 0.24], [0.75, 0.325], [0.5, 0.395], [0.3, 0.44], [0.2, 0.466]], R, H, 5);
  const neck = outline([[0.2, 0.466], [0.2, 0.486], [0.33, 0.51], [0.5, 0.54], [0.51, 0.557], [0.4, 0.585], [0.27, 0.612], [0.31, 0.632], [0.5, 0.66], [0.53, 0.677], [0.45, 0.702], [0.3, 0.74], [0.24, 0.766], [0.23, 0.826], [0.28, 0.838], [0.45, 0.853], [0.42, 0.87], [0.28, 0.896], [0.25, 0.915], [0.34, 0.938], [0.34, 0.956], [0.23, 0.985], [0.16, 1]], R, H, 5);
  wires(b, body, O, { count: 24, mm: 2.3, material: metalMaterial("#c9a67c"), piece: "globes" });
  wires(b, neck, O, { count: 24, mm: 2.1, material: pale, piece: "globes" });
  for (const [r, z, mm] of [[0.35, 0.003, 2.8], [0.21, 0.474, 2.6], [0.275, 0.61, 1.6], [0.24, 0.766, 2.6], [0.235, 0.826, 2.6], [0.25, 0.913, 1.6], [0.16, 0.997, 3]] as const) b.parts.push(hoop(r * R, mm, vec3(0, 0, z * H), pale));
  b.parts.push(tagged("frame", cyl(R * 0.15, H * 0.012, vec3(0, 0, H * 0.988), pale, R * 0.1, 20)));
  const shade = { r: R * 0.63, z0: H * 0.012, z1: H * 0.326 };
  b.parts.push(tagged("bulb", lathe([{ r: 2, z: shade.z0 }, { r: shade.r, z: shade.z0 }, { r: shade.r, z: (shade.z0 + shade.z1) / 2 }, { r: shade.r, z: shade.z1 }], O, { colour: "#e9bf80", kind: "lit", twoSided: true, hot: { colour: "#ffecb8", zMm: Math.round(H * 0.12), mm: Math.round(H * 0.15) } }, { segments: 32 })));
  for (const z of [shade.z0, shade.z1]) b.parts.push(tagged("bulb", torus(shade.r, 1.6, vec3(0, 0, z), { colour: "#d8b074", kind: "lit" }, { segments: 40 })));
  for (let i = 0; i < 3; i++) b.parts.push(tagged("frame", rod(at3(shade.r, i * 120, shade.z1), vec3(0, 0, shade.z1 + H * 0.01), 1.4, pale, 5)));
  b.parts.push(tagged("frame", cyl(2.5, H * 0.66, vec3(0, 0, H * 0.33), pale, 2.5, 6)));
  glowAt(b, vec3(0, 0, H * 0.17), R * 1.4, 0.9);
  addChain(b, H, chainMm, metalMaterial("#77747a"), 3);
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

/** Long folded leaves of milk glass in nine tiers (46355), measured on its third photo: each tier hangs from a gilt ring
 *  of its own, a step narrower and a step lower than the one above, and shows only the lower half of its leaves. */
const TIFFANY_TIERS = [0.95, 0.89, 0.825, 0.755, 0.68, 0.59, 0.46, 0.315, 0.17];
const leafFall: ShadeRecipe = (b, { R, H, chainMm }) => {
  const rnd = seededBy(46355);
  const long = H * 0.228;
  const step = H * 0.0935;
  const half = R * 0.078;
  // Across the leaf: a flat tab at the clip, a narrow neck, the belly low down, then straight in to a small round foot.
  const WIDE: readonly (readonly [number, number])[] = [[0, 0.74], [0.1, 0.6], [0.25, 0.36], [0.38, 0.44], [0.5, 0.68], [0.62, 0.89], [0.72, 0.99], [0.78, 1], [0.83, 0.9], [0.89, 0.64], [0.95, 0.34], [0.985, 0.17], [1, 0.07]];
  /** One leaf: a ribbon of glass doubled into a trough. Two wings face out, and up the middle between them runs the
   *  slit where the bulbs shine straight through, down to a thick clear foot. */
  const leaf = (k: number): Part[] => {
    const [rim, face] = ([["#d0b27e", "#e5cb9c"], ["#c4a56f", "#d9bd8b"], ["#dcc192", "#efd9b0"]] as const)[k % 3];
    const flip = k > 2 ? -1 : 1;
    // Cast by hand: no two hang quite straight.
    const sway = [0.16, -0.22, 0.05, -0.1, 0.24, -0.15][k];
    // The slit: open at the neck, closing to the foot, its edges never quite even.
    const slit = (t: number) => (0.07 + 0.3 * Math.max(0, 1 - t) ** 0.75) * (1 + 0.28 * Math.sin(t * 15 + k * 2.1));
    const lean = (t: number) => flip * (0.06 + 0.05 * (k % 3)) * Math.sin(t * Math.PI * 1.2);
    const strip = (from: (t: number) => number, to: (t: number) => number, back: number, colour: string, heart: string, zAt: number): Part => tagged("crystal", {
      shape: "sheet", facing: "own", at: O,
      material: { colour, kind: "lit", twoSided: true, hot: { colour: heart, zMm: -Math.round(long * zAt), mm: Math.round(long * 0.27) } },
      rows: WIDE.map(([t, w]) => [0, 0.5, 1].map((g) => {
        const u = from(t) + (to(t) - from(t)) * g;
        // It bows out at the belly, and the foot hooks outward.
        const out = Math.sin(t * Math.PI * 0.85) * R * 0.04 + t ** 7 * R * 0.03;
        return vec3(out - back - u * u * w * half * 0.5, u * w * half * (0.94 + 0.04 * (k % 4)) + sway * t * t * half, -t * long);
      })),
    } as Part);
    const [l, r] = [(t: number) => lean(t) - slit(t), (t: number) => lean(t) + slit(t)];
    const mid = (f: (t: number) => number, side: number) => (t: number) => f(t) + (side - f(t)) * 0.62;
    const [near, far] = flip > 0 ? [rim, face] : [face, rim];
    const [lit, dim] = ["#fff4da", "#f8e2b8"];
    const wing = [
      strip(() => -1, mid(l, -1), 0, near, flip > 0 ? dim : lit, 0.42), strip(mid(l, -1), l, 0, near, lit, 0.36),
      strip(r, mid(r, 1), 0, far, lit, 0.36), strip(mid(r, 1), () => 1, 0, far, flip > 0 ? lit : dim, 0.42),
    ];
    return [...wing, strip(l, r, half * 0.1, "#fff8e6", "#fffefa", 0.62)];
  };
  const leaves = Array.from({ length: 6 }, (_, k) => leaf(k));
  // The leaves behind stand in the full light of the bulbs: what shows between two leaves is bright.
  const behind = tagged("crystal", { shape: "sheet", facing: "own", at: O, material: { colour: "#fff6e0", kind: "emissive", twoSided: true }, rows: WIDE.map(([t, w]) => [-1, 0, 1].map((u) => vec3(0, u * w * half, -t * long * 0.95))) } as Part);
  const key = `leaf46355-${Math.round(R)}-${Math.round(H)}`;
  TIFFANY_TIERS.forEach((r, j) => {
    const z = H * 0.982 - j * step;
    const n = Math.max(6, Math.round((2 * Math.PI * r) / 0.163));
    for (let i = 0; i < n; i++) {
      const deg = ((i + (j % 2) * 0.5) * 360) / n;
      const k = Math.floor(rnd() * 6);
      const turn = deg + (rnd() - 0.5) * 46;
      const at = at3(r * R, deg, z - rnd() * H * 0.009);
      leaves[k].forEach((part, s) => laid(b, `${key}-${k}-${s}`, part, at, turn));
      if (r > 0.3 && j) laid(b, `${key}-in`, behind, at3((r - 0.085) * R, deg + 180 / n, z), deg + 180 / n);
    }
    b.parts.push(tagged("frame", torus(r * R, j ? 3 : 7, vec3(0, 0, z), GOLD, { segments: 64 })));
    if (j % 2 === 0) for (let i = 0; i < 6; i++) b.parts.push(tagged("frame", rod(at3(r * R, i * 60, z), vec3(0, 0, z), 3, GOLD, 6)));
  });
  b.parts.push(tagged("frame", cyl(R * 0.014, H * 0.78, vec3(0, 0, H * 0.21), GOLD, R * 0.014, 8)));
  for (const [r, z] of [[0.66, 0.9], [0.5, 0.66], [0.3, 0.42]] as const) for (let i = 0; i < 6; i++) b.parts.push(tagged("bulb", sphere(R * 0.026, at3(R * r, i * 60 + 20, H * z), { colour: "#fff0c8", kind: "emissive" }, 8)));
  for (const z of [0.82, 0.55, 0.3]) glowAt(b, vec3(0, 0, z * H), R * 0.3, 0.06);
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
