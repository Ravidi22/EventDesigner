// The products of the picture, each modelled from it. Every one is an ordinary scene body: parts in mm, z up.
import { washAlong } from "@/lib/scene/wash";
import { body, emitter, vec3, type MaterialRef, type Part, type SceneNode, type Transform, type Vec3 } from "@/lib/scene/types";
import { octagonBead, type GemPlace } from "@/lib/scene/gems";
import { seeded } from "./random";

const TAU = Math.PI * 2;
const at0 = vec3(0, 0, 0);
export const T = (x: number, y: number, z = 0, rot = 0, scale = 1, more: Partial<Transform> = {}): Transform => ({ at: vec3(x, y, z), rotationDeg: rot, ...(scale !== 1 ? { scale } : {}), ...more });
const fill = (share: number): MaterialRef["wash"] => ({ kind: "even", share });
const GOLD: MaterialRef = { colour: "#c79a45", kind: "metal", wash: fill(0.35) } as MaterialRef;
/** The chandeliers' stones: warm glass, for the lamps burn inside them. */
const BEAD: MaterialRef = { colour: "#ffe3b8", kind: "crystal" };
const BEAD2: MaterialRef = { colour: "#fff3dd", kind: "crystal" };
const GLOW: MaterialRef = { colour: "#ffc36a", kind: "glass", opacity: 0.5, wash: { kind: "even", share: 1.6 } };
const FLAME: MaterialRef = { colour: "#ffdf9e", kind: "emissive" };
const GLASS: MaterialRef = { colour: "#eef4f4", kind: "crystal", opacity: 0.2, glass: "clear-wall", thin: true };
const STEM: MaterialRef = { colour: "#eef4f4", kind: "crystal", opacity: 0.4, glass: "clear-solid" };
const WAX: MaterialRef = { colour: "#f3e4c4", kind: "matte", wash: fill(0.55) } as MaterialRef;
const TAPER: MaterialRef = { colour: "#f4f1ea", kind: "matte", wash: fill(0.6) } as MaterialRef;
const flame = (x: number, y: number, z: number, k = 1): Part => ({ shape: "lathe", profile: [{ r: 0.5, z: 0 }, { r: 6 * k, z: 9 * k }, { r: 4 * k, z: 20 * k }, { r: 0.3, z: 36 * k }], at: vec3(x, y, z), segments: 7, material: FLAME });
type Pt = { r: number; z: number };
const alongProfile = (p: Pt[], step: number): Pt[] => {
  const out: Pt[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const n = Math.max(1, Math.round(Math.hypot(p[i + 1].r - p[i].r, p[i + 1].z - p[i].z) / step));
    for (let k = 0; k < n; k++) out.push({ r: p[i].r + ((p[i + 1].r - p[i].r) * k) / n, z: p[i].z + ((p[i + 1].z - p[i].z) * k) / n });
  }
  return [...out, p[p.length - 1]];
};
/** A surface of cut beads: rows down a profile, each packed round its ring. */
function beaded(profile: Pt[], pitch: number, r: number): Transform[] {
  const out: Transform[] = [];
  alongProfile(profile, pitch).forEach((q, row) => {
    const n = Math.max(6, Math.floor((TAU * q.r) / (pitch * 0.92)));
    for (let i = 0; i < n; i++) { const a = ((i + (row % 2) / 2) / n) * TAU; out.push(T(Math.cos(a) * q.r, Math.sin(a) * q.r, q.z, 0, r)); }
  });
  return out;
}
/** An instance's scale leaves its height alone, so each size of bead is a body of its own. */
function beadsOf(id: string, group: string, m: MaterialRef, list: Transform[], where: Transform[]): SceneNode[] {
  const by = new Map<number, Transform[]>();
  for (const t of list) { const k = Math.max(2, Math.round(t.scale ?? 1)); by.set(k, [...(by.get(k) ?? []), { at: t.at, rotationDeg: 0 }]); }
  return [...by].map(([k, l]) => body(`${id}:${k}`, tag(group), m, [{ shape: "sphere", r: k, at: at0, segments: k > 11 ? 7 : 5 }], place(l, where), { castShadow: false }));
}
/** Cut stones, each size and colour one shape drawn wherever it hangs. */
function stonesOf(id: string, group: string, material: MaterialRef, list: Transform[], where: Transform[]): SceneNode[] {
  const by = new Map<string, { part: Part; material: MaterialRef; at: Transform[] }>();
  for (const t of list) {
    const place: GemPlace = { at: t.at, material };
    const req = octagonBead(t.scale ?? 1, place);
    const had = by.get(req.key) ?? { part: req.parts[0], material: req.material, at: [] };
    had.at.push(req.at);
    by.set(req.key, had);
  }
  return [...by].map(([key, g]) => body(`${id}:${key}`, tag(group), g.material, [g.part], place(g.at, where), { castShadow: false }));
}
const place = (list: Transform[], where: Transform[]): Transform[] =>
  where.flatMap((w) => list.map((t) => ({ ...t, at: vec3(w.at.x + t.at.x, w.at.y + t.at.y, w.at.z + t.at.z) })));
const tag = (id: string) => ({ type: "item" as const, id });

/** The gilded chandelier: a tall beaded column under a crown, a deep crystal basket, two rings of candle arms. */
export function grandChandelier(where: Transform[]): SceneNode[] {
  const gold: Part[] = [], light: Part[] = [], drops: Transform[] = [];
  const ring = (r: number, z: number, h: number, t = 8) => gold.push({ shape: "lathe", profile: [{ r: r - t, z: 0 }, { r, z: h * 0.2 }, { r: r + t, z: h * 0.5 }, { r, z: h * 0.8 }, { r: r - t, z: h }], at: vec3(0, 0, z), segments: 48 });
  ring(150, 1740, 60); ring(235, 1140, 40); ring(520, 1010, 46); ring(720, 720, 64, 12); ring(300, 330, 26);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, c = Math.cos(a), s = Math.sin(a);
    gold.push({ shape: "tube", at: at0, r: 8, points: [[140, 1790], [185, 1850], [170, 1920], [120, 1915], [130, 1870]].map(([r, z]) => vec3(c * r, s * r, z)) });
  }
  const arm = (r0: number, z0: number, r1: number, z1: number, n: number, off: number) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * TAU, c = Math.cos(a), s = Math.sin(a), d = r1 - r0;
      gold.push({ shape: "tube", at: at0, r: 9, radialSegments: 6, tubularSegments: 18, points: [[r0, z0], [r0 + d * 0.35, z0 - 75], [r0 + d * 0.75, z0 - 80], [r1, z1 - 30], [r1, z1]].map(([r, z]) => vec3(c * r, s * r, z)) });
      gold.push({ shape: "tube", at: at0, r: 5, radialSegments: 5, tubularSegments: 14, points: [[r0 + d * 0.2, z0 - 40], [r0 + d * 0.4, z0 + 50], [r0 + d * 0.62, z0 + 30], [r0 + d * 0.5, z0 - 20]].map(([r, z]) => vec3(c * r, s * r, z)) });
      gold.push({ shape: "lathe", profile: [{ r: 8, z: 0 }, { r: 46, z: 16 }, { r: 50, z: 24 }, { r: 12, z: 26 }], at: vec3(c * r1, s * r1, z1), segments: 14 });
      light.push({ shape: "cylinder", rTop: 11, rBottom: 11, h: 105, at: vec3(c * r1, s * r1, z1 + 24), segments: 8, material: TAPER }, { ...flame(c * r1, s * r1, z1 + 126, 1.5) });
      for (let k = 0; k < 5; k++) { const b = a + (k / 5) * TAU; for (let j = 0; j < 3; j++) drops.push(T(c * r1 + Math.cos(b) * 44, s * r1 + Math.sin(b) * 44, z1 - 12 - j * 26, 0, j === 2 ? 13 : 7)); }
      for (let k = 1; k < 6; k++) { const r = r0 + d * (k / 6); for (let j = 0; j < 2 + (k % 2); j++) drops.push(T(c * r, s * r, z0 - 92 - j * 27, 0, 9)); }
    }
  };
  arm(700, 750, 1180, 800, 12, 0);
  arm(510, 1035, 850, 1120, 10, 0.5);
  const small = [
    ...beaded([{ r: 150, z: 1740 }, { r: 172, z: 1500 }, { r: 235, z: 1170 }], 27, 9.5),
    ...beaded([{ r: 235, z: 1140 }, { r: 400, z: 1060 }, { r: 520, z: 1020 }], 32, 10),
    ...beaded([{ r: 720, z: 715 }, { r: 700, z: 640 }, { r: 610, z: 520 }, { r: 440, z: 400 }, { r: 300, z: 335 }], 30, 10.5),
    ...beaded([{ r: 300, z: 325 }, { r: 270, z: 240 }, { r: 150, z: 160 }, { r: 50, z: 110 }], 28, 10),
  ];
  // The long icicles between the two rings, and the fringe under the basket.
  for (let i = 0; i < 88; i++) { const a = (i / 88) * TAU; for (let j = 0; j < 7 + (i % 2) * 2; j++) drops.push(T(Math.cos(a) * 520, Math.sin(a) * 520, 1000 - j * 27, 0, j > 5 ? 11 : 8)); }
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; for (let j = 0; j < 4; j++) drops.push(T(Math.cos(a) * 300, Math.sin(a) * 300, 318 - j * 28, 0, j === 3 ? 14 : 8)); }
  for (let i = 0; i < 9; i++) drops.push(T(0, 0, 100 - i * 14, 0, 16 - i));
  light.push(
    { shape: "lathe", profile: [{ r: 60, z: 130 }, { r: 190, z: 250 }, { r: 230, z: 400 }, { r: 120, z: 560 }], at: at0, segments: 20, material: GLOW },
    { shape: "lathe", profile: [{ r: 420, z: 760 }, { r: 380, z: 960 }], at: at0, segments: 24, material: { ...GLOW, opacity: 0.35 } },
    { shape: "lathe", profile: [{ r: 90, z: 1200 }, { r: 60, z: 1700 }], at: at0, segments: 14, material: { ...GLOW, opacity: 0.4 } },
  );
  const id = "grand";
  return [body(`${id}:gold`, tag(id), GOLD, gold, where), body(`${id}:light`, tag(id), FLAME, light, where, { castShadow: false }), ...stonesOf(`${id}:beads`, id, BEAD, small, where), ...stonesOf(`${id}:drops`, id, BEAD2, drops, where),
    ...where.map((w, i) => emitter(`${id}:e${i}`, vec3(w.at.x, w.at.y, w.at.z + 500), 900, "#ffcf8e", 2.4))];
}

/** The two-bowl crystal chandelier: a shallow wide bowl over a smaller one, a waisted column, a second small bowl. */
export function bowlChandelier(where: Transform[]): SceneNode[] {
  const gold: Part[] = [];
  const band = (r: number, z: number, h: number) => gold.push({ shape: "lathe", profile: [{ r: r - 6, z: 0 }, { r: r + 10, z: h * 0.3 }, { r: r + 12, z: h * 0.7 }, { r: r - 4, z: h }], at: vec3(0, 0, z), segments: 48 });
  band(780, 560, 46); band(410, 1370, 40); band(150, 1790, 30); band(205, 1880, 70); band(490, 300, 22);
  const small = [
    ...beaded([{ r: 780, z: 555 }, { r: 740, z: 470 }, { r: 640, z: 380 }, { r: 500, z: 315 }], 29, 11),
    ...beaded([{ r: 490, z: 300 }, { r: 430, z: 215 }, { r: 290, z: 150 }, { r: 120, z: 100 }, { r: 40, z: 60 }], 28, 11),
    ...beaded([{ r: 350, z: 610 }, { r: 285, z: 800 }, { r: 235, z: 1010 }, { r: 215, z: 1070 }], 30, 9.5),
    ...beaded([{ r: 410, z: 1365 }, { r: 385, z: 1260 }, { r: 310, z: 1150 }, { r: 215, z: 1090 }], 28, 11),
    ...beaded([{ r: 185, z: 1410 }, { r: 155, z: 1600 }, { r: 135, z: 1790 }], 29, 9.5),
    ...beaded([{ r: 150, z: 1820 }, { r: 200, z: 1880 }], 26, 10),
  ];
  const light: Part[] = [
    { shape: "lathe", profile: [{ r: 80, z: 170 }, { r: 380, z: 260 }, { r: 600, z: 440 }, { r: 690, z: 540 }], at: at0, segments: 28, material: { ...GLOW, opacity: 0.42 } },
    { shape: "lathe", profile: [{ r: 240, z: 640 }, { r: 170, z: 1080 }], at: at0, segments: 20, material: { ...GLOW, opacity: 0.3 } },
    { shape: "lathe", profile: [{ r: 150, z: 1130 }, { r: 340, z: 1340 }], at: at0, segments: 24, material: { ...GLOW, opacity: 0.45 } },
    { shape: "lathe", profile: [{ r: 110, z: 1420 }, { r: 80, z: 1780 }], at: at0, segments: 14, material: { ...GLOW, opacity: 0.32 } },
  ];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; light.push({ shape: "sphere", r: 30, at: vec3(Math.cos(a) * 600, Math.sin(a) * 600, 545), segments: 8, material: FLAME }); if (i % 2) light.push({ shape: "sphere", r: 24, at: vec3(Math.cos(a) * 280, Math.sin(a) * 280, 1340), segments: 8, material: FLAME }); }
  const id = "bowls";
  return [body(`${id}:gold`, tag(id), GOLD, gold, where), body(`${id}:light`, tag(id), FLAME, light, where, { castShadow: false }), ...stonesOf(`${id}:beads`, id, BEAD, small, where),
    ...where.map((w, i) => emitter(`${id}:e${i}`, vec3(w.at.x, w.at.y, w.at.z + 500), 700, "#ffcf8e", 2))];
}

/** The same colour deep between the florets. */
const inShade = (hex: string): string => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.82).toString(16).padStart(2, "0")).join("");
/** A hydrangea head: four-petalled florets packed over a ball. */
export function hydrangeas(id: string, colour: string, where: Transform[]): SceneNode[] {
  const make = (seed: number, R: number): Part[] => {
    const rnd = seeded(seed), parts: Part[] = [];
    const N = Math.round(150 + R * 0.42);
    // The nearest heads are seen petal by petal: round lobes, where a far one keeps four points.
    const near = R >= 275, U = near ? 24 : 8;
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N, rad = Math.sqrt(1 - y * y), th = i * 2.399963 + rnd() * 0.25;
      const n = { x: Math.cos(th) * rad, y: Math.sin(th) * rad, z: y };
      const up = Math.abs(n.z) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 };
      let u = { x: up.y * n.z - up.z * n.y, y: up.z * n.x - up.x * n.z, z: up.x * n.y - up.y * n.x }; const l = Math.hypot(u.x, u.y, u.z); u = { x: u.x / l, y: u.y / l, z: u.z / l };
      const v = { x: n.y * u.z - n.z * u.y, y: n.z * u.x - n.x * u.z, z: n.x * u.y - n.y * u.x };
      const turn = rnd() * TAU, s = R * (0.185 + rnd() * 0.04), lift = R * (0.93 + rnd() * 0.13), lean = (rnd() - 0.5) * 0.9;
      const rows: Vec3[][] = [0.05, 0.6, 1].map((k) => Array.from({ length: U + 1 }, (_, j) => {
        const q = Math.abs(Math.cos((j / U) * TAU * 2)), crest = near ? q : j % 2 ? 0 : 1;
        const a = turn + (j / U) * TAU, lobe = near ? 0.55 + 0.45 * q ** 0.55 : j % 2 ? 0.62 : 1, r = s * k * lobe;
        const out = lift + (k === 0.6 ? 0.035 * R * crest : k === 1 ? (0.045 * crest - 0.03) * R : -0.02 * R) + Math.cos(a) * r * lean, c = Math.cos(a) * r, d = Math.sin(a) * r;
        return vec3(n.x * out + u.x * c + v.x * d, n.y * out + u.y * c + v.y * d, n.z * out + u.z * c + v.z * d);
      }));
      parts.push({ shape: "sheet", rows, at: at0 });
    }
    parts.push({ shape: "sphere", r: R * 0.93, at: at0, segments: 14, material: { colour: inShade(colour), kind: "matte", wash: fill(0.34) } });
    return parts;
  };
  const m: MaterialRef = { colour, kind: "matte", twoSided: true, wash: fill(0.62) };
  const sizes = [80, 105, 135, 175, 220, 275], by = new Map<number, Transform[]>();
  for (const w of where) { const R = sizes.reduce((a, b) => (Math.abs(b - (w.scale ?? 100)) < Math.abs(a - (w.scale ?? 100)) ? b : a)); by.set(R, [...(by.get(R) ?? []), { at: w.at, rotationDeg: w.rotationDeg }]); }
  return [...by].map(([R, l]) => body(`${id}:${R}`, tag(id), m, make(R, R), l, { castShadow: false }));
}

/** A calla: one spathe rolled into a trumpet, its lip flaring to a point, on a bowed stem. `z`: its height. */
function calla(x: number, y: number, z: number, face: number, lean: number, k = 1): Part[] {
  const c = Math.cos(face), s = Math.sin(face);
  const tip = vec3(x + c * lean, y + s * lean, z);
  const V = 10, U = 25, len = 150 * k;
  const rows: Vec3[][] = Array.from({ length: V + 1 }, (_, i) => Array.from({ length: U }, (_, j) => {
    const v = i / V, a = (j / (U - 1)) * TAU, front = (1 + Math.cos(a)) / 2;
    const r = k * (6 + 26 * Math.pow(v, 0.9) + 34 * Math.pow(v, 5)) * (1 + 0.75 * front ** 3 * v ** 5);
    const h = len * v * (0.72 + 0.28 * (1 - front) ) + len * 0.24 * front * v ** 2 - (v ** 8) * 26 * k * front ** 4;
    const lx = Math.cos(a) * r + v * v * 26 * k, ly = Math.sin(a) * r;
    return vec3(tip.x + c * lx - s * ly, tip.y + s * lx + c * ly, tip.z + h);
  }));
  const petal: MaterialRef = { colour: "#f6f4f0", kind: "matte", twoSided: true, wash: fill(0.5) };
  const green: MaterialRef = { colour: "#4d7a2c", kind: "matte", wash: fill(0.55) } as MaterialRef;
  return [
    { shape: "sheet", rows, at: at0, material: petal },
    { shape: "tube", at: at0, r: 7.5 * k, radialSegments: 7, tubularSegments: 14, points: [vec3(x * 0.2, y * 0.2, 14), vec3(x * 0.55, y * 0.55, z * 0.5), vec3(tip.x - c * 12, tip.y - s * 12, z * 0.86), vec3(tip.x, tip.y, z + 8)], material: green },
    { shape: "tube", at: at0, r: 5 * k, points: [vec3(tip.x, tip.y, z + 20), vec3(tip.x + c * 12, tip.y + s * 12, z + len * 0.6)], material: { colour: "#f0c62e", kind: "matte", wash: fill(0.6) } },
  ];
}
const tubeGlass = (r: number, h: number): Part => ({ shape: "lathe", profile: [{ r: r - 3, z: 6 }, { r, z: 0 }, { r, z: h }, { r: r - 3, z: h }, { r: r - 3, z: 8 }], at: at0, segments: 24, material: GLASS });
/** Callas standing in a clear cylinder with water in it. */
export function callaVase(id: string, stems: number, h: number, where: Transform[]): SceneNode[] {
  const rnd = seeded(stems * 7 + h);
  const parts: Part[] = [tubeGlass(62, h), { shape: "cylinder", rTop: 57, rBottom: 57, h: h * 0.55, at: vec3(0, 0, 8), segments: 20, material: { colour: "#cfe0d6", kind: "glass", opacity: 0.2 } }];
  for (let i = 0; i < stems; i++) { const a = (i / stems) * TAU + rnd() * 0.7; parts.push(...calla(Math.cos(a) * 42, Math.sin(a) * 42, h * (1.35 + rnd() * 0.65), a, 60 + rnd() * 90, 0.72 + rnd() * 0.2)); }
  return [body(id, tag(id), GLASS, parts, where, { castShadow: false })];
}
/** Callas growing out of a bank of flowers. */
export function callaStems(id: string, where: Transform[]): SceneNode[] {
  const parts: Part[] = []; const rnd = seeded(11);
  for (let i = 0; i < 4; i++) { const a = i * 1.7; parts.push(...calla(Math.cos(a) * 70, Math.sin(a) * 70, 330 + rnd() * 190, a, 70 + rnd() * 60, 0.8)); }
  return [body(id, tag(id), GLASS, parts, where, { castShadow: false })];
}
/** A tall glass candle holder: a square-cut glass stem on a foot, a clear tube on it round a taper. */
export function tallGlass(id: string, h: number, where: Transform[]): SceneNode[] {
  const t = 330, s = h - t;
  const parts: Part[] = [
    { shape: "lathe", profile: [{ r: 0, z: 0 }, { r: 52, z: 0 }, { r: 52, z: 10 }, { r: 24, z: 22 }, { r: 17, z: 40 }, { r: 17, z: s - 34 }, { r: 26, z: s - 22 }, { r: 20, z: s - 12 }, { r: 44, z: s }], at: at0, segments: 12, faceted: true, material: STEM },
    { shape: "cylinder", rTop: 6, rBottom: 6, h: s - 60, at: vec3(0, 0, 30), segments: 6, material: { colour: "#ffffff", kind: "glass", opacity: 0.45 } },
    { ...tubeGlass(43, t), at: vec3(0, 0, s) } as Part,
    { shape: "torus", r: 42, tube: 1.6, at: vec3(0, 0, h), segments: 28, material: { colour: "#f4fbfb", kind: "glass", opacity: 0.7 } },
    { shape: "cylinder", rTop: 9, rBottom: 12, h: 215, at: vec3(0, 0, s + 6), segments: 10, material: TAPER }, flame(0, 0, s + 222, 1.2),
  ];
  return [body(id, tag(id), GLASS, parts, where, { castShadow: false }), ...where.slice(0, 2).map((w, i) => emitter(`${id}:e${i}`, vec3(w.at.x, w.at.y, w.at.z + h - 90), 25, "#ffcf8e", 0.5))];
}
/** A pillar candle, in its clear cylinder or bare. */
export function pillar(id: string, h: number, glass: boolean, where: Transform[]): SceneNode[] {
  const parts: Part[] = [
    { shape: "lathe", profile: [{ r: 0, z: 0 }, { r: 37, z: 0 }, { r: 38, z: 6 }, { r: 38, z: h * 0.5 }], at: vec3(0, 0, 3), segments: 20, material: WAX },
    { shape: "lathe", profile: [{ r: 38, z: 0 }, { r: 38, z: h * 0.5 - 5 }, { r: 33, z: h * 0.5 }, { r: 26, z: h * 0.5 - 9 }, { r: 0, z: h * 0.5 - 11 }], at: vec3(0, 0, 3 + h * 0.5), segments: 20, material: { colour: "#ffd694", kind: "lit" } },
    flame(0, 0, h - 6, 1.1), ...(glass ? [tubeGlass(56, h + 90)] : []),
  ];
  return [body(id, tag(id), WAX, parts, where, { castShadow: false }), ...where.filter((_, i) => i % 3 === 0).map((w, i) => emitter(`${id}:e${i}`, vec3(w.at.x, w.at.y, w.at.z + h), 28, "#ffcf8e", 0.6))];
}
/** A chair in a fitted cover to the floor. */
export function coveredChair(colour: string, where: Transform[]): SceneNode[] {
  const m: MaterialRef = { colour, kind: "fabric", twoSided: true, wash: fill(0.24) };
  const loop = (w: number, d: number, cy: number, z: number, k = 0): Vec3[] => Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * TAU, p = 5, c = Math.cos(a), s = Math.sin(a), q = Math.pow(Math.abs(c) ** p + Math.abs(s) ** p, -1 / p), f = 1 + k * Math.sin(i * 2.1) * 0.02;
    return vec3(c * q * w * f, cy + s * q * d * f, z);
  });
  // Seat and skirt in one, then the back's own sleeve, a little bowed and rounded at its head. The back is at −y.
  const seat = [loop(262, 275, 0, 2, 1.6), loop(250, 262, 0, 180, 1), loop(240, 250, 0, 400, 0.3), loop(238, 248, 0, 462), loop(228, 238, 0, 480), loop(150, 160, 0, 486), loop(2, 2, 0, 488)];
  const back = [loop(240, 38, -232, 440), loop(236, 36, -244, 640), loop(228, 34, -262, 860), loop(222, 31, -274, 985), loop(208, 25, -277, 1015), loop(150, 14, -278, 1028), loop(2, 2, -278, 1031)];
  return [body("chair", tag("chair"), m, [{ shape: "sheet", rows: seat, at: at0 }, { shape: "sheet", rows: back, at: at0 }], where)];
}
/** A table under a cloth to the floor, gathered all round. */
export function drapedTable(id: string, w: number, d: number, round: boolean, colour: string, where: Transform[]): SceneNode[] {
  const m: MaterialRef = { colour, kind: "fabric", twoSided: true, wash: fill(0.24) }, h = 760, N = 360;
  const edge = (i: number): { x: number; y: number; nx: number; ny: number } => {
    if (round) { const a = (i / N) * TAU; return { x: (Math.cos(a) * w) / 2, y: (Math.sin(a) * w) / 2, nx: Math.cos(a), ny: Math.sin(a) }; }
    let t = (i / N) * 2 * (w + d); const sides: [number, number, number, number, number, number, number][] = [[-w / 2, -d / 2, 1, 0, w, 0, -1], [w / 2, -d / 2, 0, 1, d, 1, 0], [w / 2, d / 2, -1, 0, w, 0, 1], [-w / 2, d / 2, 0, -1, d, -1, 0]];
    for (const [x, y, dx, dy, l, nx, ny] of sides) { if (t <= l + 1e-6) return { x: x + dx * t, y: y + dy * t, nx, ny }; t -= l; }
    return { x: -w / 2, y: -d / 2, nx: -1, ny: 0 };
  };
  const rnd = seeded(w), ph = Array.from({ length: 6 }, () => rnd() * TAU), F = Math.round((round ? Math.PI * w : 2 * (w + d)) / 92);
  const rows = Array.from({ length: 10 }, (_, j) => Array.from({ length: N + 1 }, (_, i) => {
    const e = edge(i % N), v = j / 9, q = (i / N) * TAU, a = 24 * Math.pow(v, 0.45);
    const o = a * Math.sin(q * F + 1.1 * Math.sin(q * 5 + ph[0]) + v * 0.4 * Math.sin(q * 9 + ph[1])) + a * 0.4 * Math.sin(q * F * 0.5 + ph[2]) + 26 * v;
    return vec3(e.x + e.nx * o, e.y + e.ny * o, h * (1 - v) + 2);
  }));
  const top = (k: number) => Array.from({ length: N + 1 }, (_, i) => { const e = edge(i % N); return vec3(e.x * k, e.y * k, h + (k < 1 ? 3 : 2)); });
  return [body(id, tag(id), m, [{ shape: "sheet", rows, at: at0 }, { shape: "sheet", rows: [top(1), top(0.97), top(0.01)], at: at0 }], where)];
}
/** A drape gathered low: full width at the rail, swelling, then drawn into a knot at `tie` of its width, `tieZ` up. */
export function gatheredDrape(id: string, a: { x: number; y: number }, b: { x: number; y: number }, topZ: number, tieZ: number, tie: number, colour: string, seed: number): SceneNode[] {
  const L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, nx = -uy, ny = ux, rnd = seeded(seed), ph = Array.from({ length: 5 }, () => rnd() * TAU);
  const F = Math.round(L / 235), C = Math.min(420, F * 18), V = 42;
  const wave = (u: number) => Math.sin(u * F * TAU + 1.3 * Math.sin(u * 17 + ph[0]) + 0.8 * Math.sin(u * 41 + ph[1])) + 0.5 * Math.sin(u * F * 0.37 * TAU + ph[2]) + 0.28 * Math.sin(u * F * 2.3 * TAU + ph[3]);
  const rows = Array.from({ length: V + 1 }, (_, j) => {
    const t = j / V, drop = topZ - tieZ, down = t < 0.8;
    const s = down ? t / 0.8 : (t - 0.8) / 0.2;
    return Array.from({ length: C + 1 }, (_, i) => {
      const u = i / C, k = u - tie;
      // Above the knot the cloth hangs nearly full width, then rounds in; its edges reach the knot sooner than its middle.
      const w = down ? Math.pow(Math.max(0, 1 - Math.pow(s, 3.2)), 0.5) * 0.965 + 0.035 : 0.035 + 0.22 * Math.sqrt(s);
      const z = down ? topZ - drop * s - Math.sin(s * Math.PI) * 180 * Math.cos(k * 3) : tieZ * (1 - s) + 5;
      const amp = down ? 92 + 40 * Math.sin(s * Math.PI) - 70 * Math.pow(s, 6) : 24 + 46 * s;
      const belly = down ? 420 * Math.pow(s, 2) * Math.sqrt(Math.max(0, 1 - Math.pow(s, 5))) * (1 - Math.min(1, (2 * k) ** 2)) : 0;
      const along = (tie + k * w) * L, out = wave(u) * amp + belly + 80;
      return vec3(a.x + ux * along + nx * out, a.y + uy * along + ny * out, z);
    });
  });
  return [body(id, tag(id), { colour, kind: "fabric", twoSided: true, wash: { ...washAlong([a, b]), power: 2.6 } as MaterialRef["wash"] }, [{ shape: "sheet", rows, at: at0 }], [T(0, 0)], { castShadow: false })];
}
/** The gathered ring over the floor: a bowl of cloth folded round and round, swagged between its hangers, and the
 *  short lit curtain inside it. */
export function ceilingRing(cx: number, cy: number, r0: number, r1: number, z0: number, z1: number, colour: string): SceneNode[] {
  const U = 192, V = 90, S = 9;
  const rows = Array.from({ length: V + 1 }, (_, j) => Array.from({ length: U + 1 }, (_, i) => {
    const v = j / V, a = (i / U) * TAU, sw = Math.abs(Math.sin((a * S) / 2 + 0.4));
    const fold = Math.sin(v * 15 * TAU + 1.4 * Math.sin(a * S + v * 5) + 0.8 * Math.sin(a * 4 + v * 9)) * 60 * Math.sin(Math.PI * Math.min(1, v * 6 + 0.15) * 0.5);
    const r = r0 + (r1 - r0) * v + fold * 0.5, sag = Math.sin(Math.PI * Math.min(1, v * 1.15)) * (520 + 620 * sw);
    return vec3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z0 + (z1 - z0) * Math.pow(v, 1.25) - sag * (1 - v * 0.35) + fold);
  }));
  const inner = Array.from({ length: 7 }, (_, j) => Array.from({ length: 481 }, (_, i) => {
    const a = (i / 480) * TAU, w = Math.sin(a * 62 + 1.2 * Math.sin(a * 11)) * 62 + Math.sin(a * 23) * 26;
    return vec3(cx + Math.cos(a) * (r0 - 60 + w), cy + Math.sin(a) * (r0 - 60 + w), z0 + 1500 - (j / 6) * (1560 + 60 * Math.sin(a * 9)));
  }));
  const m = (share: number): MaterialRef => ({ colour, kind: "fabric", twoSided: true, wash: { kind: "even", share } });
  return [body("ring:out", tag("ring"), m(0.27), [{ shape: "sheet", rows, at: at0 }], [T(0, 0)], { castShadow: false }), body("ring:in", tag("ring"), m(0.75), [{ shape: "sheet", rows: inner, at: at0 }], [T(0, 0)], { castShadow: false })];
}
/** Baby's breath: a haze of tiny heads. */
export function gyps(id: string, where: Transform[]): SceneNode[] {
  const rnd = seeded(5), dots: Transform[] = [];
  for (let i = 0; i < 230; i++) { const a = rnd() * TAU, z = rnd() * 2 - 0.6, q = Math.sqrt(Math.max(0, 1 - Math.min(1, z * z))), r = 130 * (0.65 + rnd() * 0.45); dots.push(T(Math.cos(a) * q * r, Math.sin(a) * q * r, Math.max(-0.6, Math.min(1, z)) * r, 0, 5 + rnd() * 4)); }
  return beadsOf(id, id, { colour: "#fdfcf4", kind: "matte", wash: fill(0.6) }, dots, where);
}
export const slab = (id: string, colour: string, boxes: [number, number, number, number, number, number][]): SceneNode[] =>
  [body(id, tag(id), { colour, kind: "fabric", wash: fill(0.26) }, boxes.map(([x, y, w, d, z, h]) => ({ shape: "box", w, d, h, at: vec3(x, y, z), bevelMm: 14 })), [T(0, 0)])];
/** The plain dark curtain all round the walls, behind everything. */
export function backdrop(pts: { x: number; y: number }[], h: number, colour: string): SceneNode[] {
  return pts.slice(1).map((b, k) => {
    const a = pts[k], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, C = Math.round(L / 28), row = (z: number) => Array.from({ length: C + 1 }, (_, i) => { const t = (i / C) * L, o = 60 * Math.sin(t / 38 + 1.4 * Math.sin(t / 610)) + 36 * Math.sin(t / 151); return vec3(a.x + ux * t - uy * o, a.y + uy * t + ux * o, z); });
    return body(`back:${k}`, tag("back"), { colour, kind: "fabric", twoSided: true, wash: { ...washAlong([a, b]), power: 0.22 } as MaterialRef["wash"] }, [{ shape: "sheet", rows: [row(h), row(h / 2), row(0)], at: at0 }], [T(0, 0)], { castShadow: false });
  });
}
