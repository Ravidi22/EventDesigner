// Hanging shades the earlier rounds left plain: linen boxes with their seams, a gathered bell, straw hats and bells
// woven in bands, a mesh globe strapped in brass, a pierced onion, a cocoon of sequins. Each from its own photo.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import { rod } from "./cage";
import { fringe } from "./cloth-shades";
import { seededBy } from "./craft";
import type { ItemBuild } from "./collect";
import { WIRE_KEY, wires } from "./crystal-skin";
import { cutMetal } from "./lanterns";
import { bulbThrough, ENVELOPE, metalMaterial } from "./materials";
import { fittedPart } from "./pattern";
import { addChain, addEdisonBulb, BLACK_M, box, cyl, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
import { cutBetween, outline, type ShadeRecipe, wovenShell } from "./woven-shades";
import { type MaterialRef, type Part, tagged, vec3, type Vec3 } from "./types";

const O = vec3(0, 0, 0);
const at3 = (r: number, deg: number, z: number): Vec3 => {
  const p = polar(r, deg);
  return vec3(p.x, p.y, z);
};
const glowAt = (b: ItemBuild, at: Vec3, r: number, strength = 1) => b.emitters.push({ at, radiusMm: r, colour: ENVELOPE.bulb, strength });

/** Whether a row's shade is its silver one rather than the gold it was photographed in: a grey, with no warmth. */
const silvery = (tone: string): boolean => Math.abs(parseInt(tone.slice(1, 3), 16) - parseInt(tone.slice(5, 7), 16)) < 0x18;

/** A box of linen lit from inside, a seam every `panel` mm, its floor a paler sheet. */
function linenBox(b: ItemBuild, x0: number, w: number, d: number, h: number, panel: number): void {
  const m = bulbThrough({ colour: "#f3e7d4", kind: "lit", twoSided: true, pattern: { kind: "linen", fine: true } }, 0, h);
  // One wall of four sides, so the editor's shapes and sizes of a shade take it as they take any other.
  b.parts.push(tagged("globes", box(w, d, h, vec3(x0, 0, 0), m)));
  const seam: MaterialRef = { colour: "#9a8260", kind: "matte" };
  const c = [vec3(x0 - w / 2, -d / 2, 0), vec3(x0 + w / 2, -d / 2, 0), vec3(x0 + w / 2, d / 2, 0), vec3(x0 - w / 2, d / 2, 0)];
  c.forEach((p, i) => {
    const q = c[(i + 1) % 4];
    const n = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / panel));
    for (let k = 0; k < n; k++) {
      const at = (z: number) => vec3(p.x + ((q.x - p.x) * k) / n, p.y + ((q.y - p.y) * k) / n, z);
      b.parts.push(tagged("trim", rod(at(0), at(h), Math.max(k ? 2 : 2.6, w * (k ? 0.003 : 0)), seam, 5)));
    }
    for (const z of [1, h - 1]) b.parts.push(tagged("trim", rod(vec3(p.x, p.y, z), vec3(q.x, q.y, z), 3, seam, 5)));
  });
  b.parts.push(tagged("shade.inside", { shape: "box", w: w * 0.985, d: d * 0.985, h: 3, at: vec3(x0, 0, h * 0.03), material: { colour: "#fff1d8", kind: "lit" } } as Part));
  glowAt(b, vec3(x0, 0, h * 0.4), Math.min(w, d) * 0.5);
}
const boxes = (n: number, panels: number): ShadeRecipe => (b, { W, D, H, chainMm }) => {
  const gap = n > 1 ? W * 0.012 : 0;
  const w = (W - gap * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + w / 2 + i * (w + gap);
    linenBox(b, x, w, D, H, w / panels);
    if (chainMm) b.parts.push(tagged("chain", cyl(3, chainMm, vec3(x, 0, H), BLACK_M, 3, 6)));
    for (const s of [-1, 1]) b.parts.push(tagged("frame", rod(vec3(x - (s * w) / 2, -D / 2, H - 2), vec3(x + (s * w) / 2, D / 2, H - 2), 3, BLACK_M, 5)));
  }
};

/** Chiffon gathered on a bell, a braid of gold round its hem and the light on a white disc in it (15685). */
const gatheredBell: ShadeRecipe = (b, { R, H: whole, chainMm }) => {
  // The row's height is the lamp as it hangs, cord and all: the shade itself is a little wider than it is tall.
  const H = Math.min(whole, R * 1.72);
  if (whole - H > 10) b.parts.push(tagged("frame", cyl(4, whole - H, vec3(0, 0, H), BLACK_M, 4, 8)), tagged("frame", cyl(R * 0.05, R * 0.14, vec3(0, 0, H), BLACK_M, R * 0.03, 14)));
  const line = outline([[1, 0], [0.985, 0.1], [0.91, 0.34], [0.8, 0.58], [0.64, 0.8], [0.47, 0.945], [0.34, 1]], R, H);
  b.parts.push(fittedPart(tagged("globes", lathe(line, O, bulbThrough({ colour: "#dfb878", kind: "lit", twoSided: true, pattern: { kind: "pleats", sizeMm: R * 0.11, soft: true } }, 0, H), { segments: 72 }))));
  b.parts.push(fittedPart(tagged("trim", lathe([{ r: R * 1.012, z: -2 }, { r: R * 1.02, z: H * 0.03 }, { r: R * 1.008, z: H * 0.06 }], O, { colour: "#b67f3e", kind: "matte", twoSided: true, pattern: { kind: "weave", style: "braid", sizeMm: 9 } }, { segments: 72 }))));
  fringe(b, Array.from({ length: 73 }, (_, i) => { const p = polar(R * 1.01, i * 5); return vec3(p.x, p.y, 2); }), Math.round(H * 0.05), "#b98d48", { hankMm: 14, threads: 6, seed: 3 });
  b.parts.push(tagged("shade.inside", cyl(R * 0.94, 3, vec3(0, 0, H * 0.03), { colour: "#fff2d8", kind: "lit" }, R * 0.94, 56)));
  b.parts.push(tagged("frame", cyl(R * 0.36, 8, vec3(0, 0, H - 4), { colour: "#d8c08c", kind: "matte" }, R * 0.36, 40)));
  glowAt(b, vec3(0, 0, H * 0.3), R);
  addChain(b, whole, chainMm, BLACK_M, 4);
};

/** A straw hat: an open diagonal weave for its crown, a wide brim plaited close, its globe peeping out (38259). */
const strawHat: ShadeRecipe = (b, { R, H, chainMm }) => {
  const crown = outline([[0.62, 0.2], [0.62, 0.42], [0.58, 0.64], [0.46, 0.84], [0.26, 0.96], [0.06, 1]], R, H);
  // Flat strips crossing on the slant, two ways, close enough that the lamp shows only between them.
  const strip: MaterialRef = { colour: "#d9a654", kind: "matte", texture: "wood" };
  for (const s of [-1, 1]) for (const k of [0, 0.34]) wires(b, crown.map((p) => ({ r: p.r + s * 1.2, z: p.z })), O, { count: 26, mm: R * 0.021, material: s > 0 ? strip : { ...strip, colour: "#c08c3e" }, piece: "globes", swirlDeg: s * 75, turn: k });
  wovenShell(b, outline([[1, 0.12], [0.9, 0.17], [0.74, 0.21], [0.61, 0.23]], R, H, 4), "#d2a254", "braid", 26, { segments: 72 });
  for (const [r, z, t] of [[1, 0.12, 0.022], [0.985, 0.155, 0.018], [0.625, 0.235, 0.014]] as const) b.parts.push(tagged("frame", torus(R * r, R * t, vec3(0, 0, H * z), { colour: "#b8883e", kind: "matte", texture: "wood" }, { segments: 64 })));
  b.parts.push(tagged("bulb", sphere(R * 0.26, vec3(0, 0, H * 0.24), { colour: "#fff0d2", kind: "lit" }, 24)));
  glowAt(b, vec3(0, 0, H * 0.3), R * 0.8);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** A bell of bleached cane: close wicker, four open bands with a zigzag in each, a tall woven neck (38264). */
const bandedBell: ShadeRecipe = (b, { R, H, chainMm }) => {
  const line = outline([[0.99, 0], [1, 0.12], [1, 0.3], [0.96, 0.46], [0.84, 0.6], [0.6, 0.71], [0.3, 0.77], [0.14, 0.8]], R, H, 8);
  const gaps = [[0.13, 0.17], [0.27, 0.31], [0.41, 0.45], [0.55, 0.59]] as const;
  const cane: MaterialRef = { colour: "#b89a66", kind: "matte", texture: "wood" };
  let from = 0;
  const top = line[line.length - 1].z / H;
  for (const [a, c] of [...gaps, [top, top] as const]) {
    const part = cutBetween(line, from / top, a / top);
    if (part.length > 1) wovenShell(b, part, "#cdb07a", "wicker", 5, { segments: 72 });
    if (c > a) {
      const [p, q] = [cutBetween(line, 0, a / top).at(-1)!, cutBetween(line, c / top, 1)[0]];
      const n = 34;
      for (let i = 0; i < n; i++) for (const s of [0, 1]) b.parts.push(tagged("globes", rod(at3(p.r, ((i + s) * 360) / n, p.z), at3(q.r, ((i + 0.5) * 360) / n, q.z), 2.4, cane, 4)));
      for (const e of [p, q]) b.parts.push(tagged("frame", torus(e.r, 3.4, vec3(0, 0, e.z), cane, { segments: 56 })));
    }
    from = c;
  }
  wovenShell(b, outline([[0.14, 0.79], [0.11, 0.84], [0.085, 0.92], [0.07, 1]], R, H, 4), "#cdb07a", "wicker", 4, { segments: 28 });
  b.parts.push(tagged("frame", torus(R * 0.99, 6, O, cane, { segments: 64 })));
  addEdisonBulb(b, 0, 0, H * 0.5, R * 0.13, BLACK_M);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** A globe of dark mesh strapped in old brass, a rivet wherever two straps meet (38385). */
const strappedGlobe: ShadeRecipe = (b, { R, H, chainMm }) => {
  const brass = metalMaterial("#7d6236");
  const a0 = 1.15;
  const c = H / 2;
  const line = Array.from({ length: 25 }, (_, i) => {
    const a = -a0 + (i / 24) * 2 * a0;
    return { r: R * Math.cos(a), z: c + (c / Math.sin(a0)) * 0.95 * Math.sin(a) };
  });
  b.parts.push(fittedPart(tagged("globes", lathe(line, O, { colour: "#232326", kind: "matte", twoSided: true, pattern: { kind: "weave", style: "hex", sizeMm: 9 } }, { segments: 64 }))));
  const w = R * 0.07;
  for (let i = 0; i < 6; i++) {
    const deg = i * 60;
    const rows = line.map((p) => [-1, 1].map((s) => at3((p.r + 3) / Math.cos(Math.atan(w / Math.max(w, p.r))), deg + (s * Math.atan(w / Math.max(w, p.r)) * 180) / Math.PI, p.z)));
    b.parts.push(tagged("frame", { shape: "sheet", facing: "own", rows, at: O, material: { ...brass, twoSided: true } } as Part));
    for (const k of [4, 12, 20]) b.parts.push(tagged("frame", sphere(R * 0.032, at3(line[k].r + 4, deg, line[k].z), brass, 10)));
  }
  const belt = (r: number, z: number, h: number) => b.parts.push(tagged("frame", lathe([{ r: r - 2, z: -h / 2 }, { r: r + 4, z: -h / 2 }, { r: r + 4, z: h / 2 }, { r: r - 2, z: h / 2 }, { r: r - 2, z: -h / 2 }], vec3(0, 0, z), brass, { segments: 64 })));
  belt(R + 1, c, R * 0.14);
  belt(line[0].r, line[0].z, R * 0.14);
  belt(line[24].r, line[24].z, R * 0.14);
  for (let i = 0; i < 6; i++) b.parts.push(tagged("frame", rod(at3(0, 0, line[24].z + 4), at3(line[24].r, i * 60, line[24].z), 3, brass, 5)));
  addEdisonBulb(b, 0, 0, H * 0.8, R * 0.24, BLACK_M);
  b.parts.push(tagged("chain", cyl(3, H * 0.2, vec3(0, 0, H * 0.8), BLACK_M, 3, 6)));
  addChain(b, H, chainMm, metalMaterial("#3a3227"), 6);
};

/** A Moroccan onion, pierced all over: a domed cap on a collar, a round belly, a long point under it (34956). */
const piercedOnion: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const m = metalMaterial(silvery(tone) ? "#b4b7ba" : "#a07434");
  const put = (trace: readonly (readonly [number, number])[], motif: "ogee" | "leaves" | "paisley", size: number) => b.parts.push(fittedPart(tagged("globes", lathe(outline(trace, R, H), O, cutMetal(m, motif, size, "#ffb858"), { segments: 56 }))));
  put([[0.1, 0.17], [0.34, 0.2], [0.72, 0.28], [0.95, 0.38], [1, 0.46]], "paisley", R * 1.05);
  put([[1, 0.485], [0.92, 0.57], [0.7, 0.655], [0.46, 0.7]], "ogee", R * 1.57);
  put([[0.5, 0.73], [0.52, 0.8], [0.4, 0.89], [0.18, 0.955]], "leaves", R * 0.7);
  for (const [r, z, t] of [[1.005, 0.472, 0.03], [0.48, 0.715, 0.04], [0.1, 0.17, 0.02]] as const) b.parts.push(tagged("frame", torus(R * r, R * t, vec3(0, 0, H * z), m, { segments: 48 })));
  b.parts.push(tagged("frame", lathe(outline([[0.004, 0], [0.03, 0.05], [0.05, 0.1], [0.1, 0.13], [0.06, 0.15], [0.12, 0.175]], R, H, 3), O, m, { segments: 20 })), tagged("frame", lathe(outline([[0.19, 0.95], [0.14, 0.97], [0.05, 0.98], [0.04, 1]], R, H, 3), O, m, { segments: 20 })));
  b.parts.push(tagged("bulb", sphere(R * 0.2, vec3(0, 0, H * 0.46), { colour: "#ffd490", kind: "emissive" }, 16)));
  glowAt(b, vec3(0, 0, H * 0.46), R * 1.3);
  addChain(b, H, chainMm, m, 5);
};

/** A cocoon of sequins: gold and bronze scales hung loose on a net, each at its own angle, lights deep inside (34899). */
const sequinCocoon: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const line = outline([[0.12, 0], [0.5, 0.06], [0.84, 0.2], [1, 0.42], [0.96, 0.64], [0.76, 0.85], [0.44, 0.96], [0.14, 1]], R, H, 5);
  const rnd = seededBy(34899);
  const size = R * 0.075;
  const tones = (silvery(tone) ? ["#b9bdc1", "#7c8187", "#dfe2e5", "#54585d"] : ["#c9962f", "#8a5a22", "#e0bd62", "#5a3c1c"]).map((c) => metalMaterial(c));
  // A scale at each of eight tilts: an instance turns only about the upright.
  const scale = (k: number): Part => {
    const [tilt, roll] = [-0.5 + (k % 4) * 0.32, k < 4 ? 0.35 : -0.35];
    const rows = [1, 0, -1].map((v) => [-0.7, 0, 0.7].map((u) => {
      const wide = u * size * (1 - Math.abs(v) * 0.45);
      return vec3(v * size * Math.sin(tilt) + wide * Math.sin(roll) + size * 0.3, wide * Math.cos(roll), v * size * Math.cos(tilt));
    }));
    return tagged("globes", { shape: "sheet", facing: "own", rows, at: O, material: { ...tones[k % 4], twoSided: true } } as Part);
  };
  const parts = Array.from({ length: 8 }, (_, k) => scale(k));
  b.parts.push(tagged("globes", lathe(line.map((p) => ({ r: p.r * 0.93, z: p.z })), O, bulbThrough({ colour: "#5a3510", kind: "lit", twoSided: true }, 0, H), { segments: 36 })));
  const rows = Math.round(H / (size * 1.25));
  for (let j = 0; j < rows; j++) {
    const z = ((j + 0.5) / rows) * H;
    const i = line.findIndex((p) => p.z >= z);
    const r = line[Math.max(1, i)].r;
    const n = Math.max(6, Math.round((2 * Math.PI * r) / (size * 1.35)));
    for (let k = 0; k < n; k++) {
      const kind = Math.floor(rnd() * 8);
      const deg = Math.round((((k + (j % 2) / 2) * 360) / n + (rnd() - 0.5) * 6) * 10) / 10;
      b.instanced.push({ key: `${WIRE_KEY}sequin-${Math.round(R)}-${kind}`, parts: [parts[kind]], material: tones[kind % 4], tag: { type: "item" }, castShadow: false, fine: true, at: { at: at3(r * 0.97, deg, Math.round(z)), rotationDeg: deg } });
    }
  }
  for (let i = 0; i < 26; i++) {
    const p = line[Math.floor(rnd() * (line.length - 2)) + 1];
    b.parts.push(tagged("bulb", sphere(size * 0.16, at3(p.r * 1.02, rnd() * 360, p.z), { colour: "#fff0cc", kind: "emissive" }, 6)));
  }
  for (const z of [0.3, 0.6]) glowAt(b, vec3(0, 0, z * H), R * 1.2, 0.9);
  b.parts.push(tagged("frame", tubePart([vec3(-R * 0.14, 0, H - 2), vec3(0, 0, H + R * 0.06), vec3(R * 0.14, 0, H - 2)], 3, O, BLACK_M, { radialSegments: 5 })));
  addChain(b, H + R * 0.06, chainMm, BLACK_M, 4);
};

export const BASKET_AND_BOX: Record<string, ShadeRecipe> = {
  "rect-fabric-box/": boxes(1, 4),
  "rect-fabric-box/cube": boxes(1, 1),
  "rect-fabric-box/duet": boxes(2, 1),
  "cloth-shade/gathered-bell": gatheredBell,
  "bamboo-specialty/sombrero": strawHat,
  "bamboo-specialty/target": bandedBell,
  "gem-cage/mesh-sphere": strappedGlobe,
  "moroccan-pierced/elias": piercedOnion,
  "trio-cluster/sequin-egg": sequinCocoon,
};
