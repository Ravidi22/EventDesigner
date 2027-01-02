// THE EMPIRE BASKET, off the suppliers' photographs (docs/decisions/scene-3d.md "An Empire basket is a long
// neck over a shallow bowl"): a small gold crown, a long neck of strands that opens slowly and then wide, a
// wide band low down, and under it a bowl of strands closing to a small ring and a cluster of pears. A piece
// of more tiers closes in steps, a ring to each. Every stone hangs by itself (./gems.ts).
//
// PURE. Run: npm run check:scene-gems
import type { PartKey } from "@/lib/catalog/part-registry";
import type { ItemBuild } from "./collect";
import { bar, bead, curl, cutArm, dishDrops, flame, pear, put, repeat, socket, strand, turned, type Kit, type Line } from "./crystal-arms";
import { ENVELOPE, crystalMaterial, emissiveMaterial } from "./materials";
import { curveOf } from "./renaissance";
import { tagged, vec3, type MaterialRef, type Part } from "./types";

export interface EmpireSpec {
  /** The basket's own radius and height, mm; it stands on z 0. */
  R: number;
  H: number;
  /** Its rings: the wide one, and a step of the bowl for each more. */
  tiers: number;
  /** Strands round it; 0 = as many as hang close. */
  strands: number;
  frame: MaterialRef;
  /** Ring `k`'s metal, the lowest 0. */
  ring: (k: number) => MaterialRef;
  /** Ring `k`'s part: its metal's, and `<it>.stones` its crystal's. */
  piece: (k: number) => PartKey;
  stone: (piece: PartKey) => MaterialRef;
  /** The part all its crystal is, where its rings' have none of their own (a lamp's shade). */
  crystal?: PartKey;
  lamps: number;
  /** A traced pear's arms and candle sleeves, where the row gives them a finish of their own. */
  armsMetal?: MaterialRef;
  sleeve?: MaterialRef;
}

/** Where the wide band stands, as a share of the height. */
export const EMPIRE_BAND = 0.355;
const NECK: Line = [[0.25, 0.945], [0.262, 0.86], [0.3, 0.74], [0.375, 0.61], [0.52, 0.5], [0.74, 0.42], [0.965, 0.378]];
/** The bowl's rings under the wide one, by how many it has in all: how far out and how high. */
const STEPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [],
  2: [[0.66, 0.2]],
  3: [[0.72, 0.245], [0.43, 0.145]],
  4: [[0.78, 0.27], [0.55, 0.19], [0.34, 0.12]],
};

export function empireBasket(spec: EmpireSpec): ItemBuild {
  const { R, H, frame } = spec;
  const b: ItemBuild = { parts: [], material: frame, instanced: [], emitters: [] };
  const k: Kit = { b, stone: spec.stone("crystal"), stones: spec.crystal, bead: Math.max(4.5, Math.min(R * 0.021, 15)) };
  const steps = STEPS[Math.min(4, Math.max(1, spec.tiers))];
  const rings: readonly (readonly [number, number])[] = [[0.985, EMPIRE_BAND], ...steps];
  // As many strands as hang close, and no more stones than a hall can carry.
  const each = (0.72 * H + 0.9 * R) / (2.15 * k.bead);
  const n = spec.strands || Math.max(20, Math.min(46, Math.round((2 * Math.PI * R) / (k.bead * 6)), Math.floor(5000 / each)));
  const band = (q: number, z: number, h: number, material: MaterialRef, piece: PartKey) => {
    // A rolled lip over and under a pressed gallery.
    b.parts.push(tagged(piece, { shape: "lathe", profile: [[q - 0.006, 0], [q + 0.008, 0.1], [q + 0.01, 0.2], [q - 0.004, 0.3], [q - 0.006, 0.7], [q + 0.01, 0.8], [q + 0.012, 0.9], [q - 0.006, 1]].map(([r, t]) => ({ r: r * R, z: t * h })), at: vec3(0, 0, z), segments: 64, material: { ...material, twoSided: true } }));
  };
  rings.forEach(([q, z], t) => {
    const key = rings.length - 1 - t;
    const gold = spec.ring(key);
    const own: PartKey = spec.crystal ?? `${spec.piece(key)}.stones`;
    const strung: Kit = { ...k, stone: spec.stone(own), stones: own };
    const h = H * (t ? 0.016 : 0.032);
    band(q, z * H - h / 2, h, gold, spec.piece(key));
    if (!t) {
      // Small leaves stand along the wide band.
      const leaves = Math.min(72, Math.round((2 * Math.PI * R) / (R * 0.11)));
      const leaf = R * 0.032;
      for (let i = 0; i < leaves; i++) {
        const deg = (360 * i) / leaves;
        b.instanced.push({ key: `empire:leaf:${Math.round(R)}:${JSON.stringify(gold)}`, parts: [tagged(spec.piece(key), { shape: "sphere", r: leaf * 0.5, at: vec3(0, 0, 0), segments: 6, material: gold } as Part)], material: gold, tag: { type: "item" }, at: { at: vec3(Math.cos((deg * Math.PI) / 180) * q * R, Math.sin((deg * Math.PI) / 180) * q * R, z * H + h / 2), rotationDeg: deg } });
      }
    }
    // Four arms hold the ring to the rod.
    for (let i = 0; i < 4; i++) b.parts.push(bar([[0, z * H], [q * R, z * H]], 90 * i + 45 * t, [Math.max(3, R * 0.008), Math.max(3, R * 0.008)], frame, 5));
    // Its strands: from under the ring, out a little and in to the next.
    const [q1, z1] = rings[t + 1] ?? [0.2, 0.075];
    const last = !rings[t + 1];
    const from = z * H - h / 2 - k.bead;
    const to = z1 * H;
    const line: Line = last ? [[q * R * 0.985, from], [q * R * 0.94, from - (from - to) * 0.28], [(q * 0.68 + q1 * 0.32) * R * 0.97, from - (from - to) * 0.68], [q1 * R, to]] : [[q * R * 0.985, from], [q * R * 0.97, from - (from - to) * 0.35], [(q * 0.5 + q1 * 0.5) * R * 1.03, from - (from - to) * 0.8], [q1 * R, to]];
    const m = Math.max(12, Math.round(n * Math.pow(q, 0.8)));
    for (let i = 0; i < m; i++) strand(strung, line, (360 * i) / m + 3 * t);
    // A fringe of short drops hangs outside the ring.
    const f = Math.max(12, Math.round(m * 0.8));
    const long = H * (t ? 0.026 : 0.034);
    for (let i = 0; i < f; i++) {
      const g = (2 * Math.PI * (i + 0.5)) / f;
      pear(strung, vec3(q * R * 1.004 * Math.cos(g), q * R * 1.004 * Math.sin(g), z * H - h / 2), long * 0.42, long);
    }
  });

  // A lamp's shade is its crystal: the wire the strands hang from, behind the wide band, says how wide it is.
  if (spec.crystal) put(k, spec.crystal, { shape: "torus", r: 0.985 * R, tube: 2.5, at: vec3(0, 0, EMPIRE_BAND * H), segments: 48, material: frame } as Part);
  // The neck.
  const top: PartKey = spec.crystal ?? `${spec.piece(rings.length - 1)}.stones`;
  const neck: Kit = { ...k, stone: spec.stone(top), stones: top };
  for (let i = 0; i < n; i++) strand(neck, NECK.map(([q, z]): [number, number] => [q * R, z * H]), (360 * i) / n + 1.5);
  // The crown: a gallery, leaves over it and drops under it, and a dome of strands up to the hook.
  band(0.26, 0.94 * H, H * 0.026, frame, "crown");
  for (let i = 0; i < 16; i++) {
    const deg = 22.5 * i;
    put(k, "crown", bar(curveOf([[0.255, 0.96], [0.272, 0.97], [0.288, 0.979], [0.296, 0.985]], 2).map(([q, z]): [number, number] => [q * R, z * H]), deg, [R * 0.034, R * 0.02], frame, 8));
    const g = ((deg + 11) * Math.PI) / 180;
    pear(k, vec3(0.272 * R * Math.cos(g), 0.272 * R * Math.sin(g), 0.94 * H), H * 0.016, H * 0.036);
  }
  put(k, "crown", { shape: "lathe", profile: [{ r: 0.25 * R, z: 0.945 * H }, { r: 0.2 * R, z: 0.965 * H }, { r: 0.06 * R, z: 0.98 * H }, { r: 0.03 * R, z: H }, { r: 0, z: H }], at: vec3(0, 0, 0), segments: 32, material: { ...frame, twoSided: true } });

  // The small ring at the bowl's foot, its pears, and the long one in the middle.
  const foot = 0.075 * H;
  put(k, spec.crystal ?? "crystal", { shape: "torus", r: 0.2 * R, tube: Math.max(3, R * 0.01), at: vec3(0, 0, foot), segments: 32, material: frame } as Part);
  for (const [q, count, z, len] of [[0.2, 14, 0.075, 0.036], [0.11, 8, 0.066, 0.042]] as const)
    for (let i = 0; i < count; i++) {
      const g = (2 * Math.PI * i) / count;
      pear(k, vec3(q * R * Math.cos(g), q * R * Math.sin(g), z * H), len * H * 0.45, len * H);
    }
  pear(k, vec3(0, 0, 0.06 * H), H * 0.03, H * 0.06);

  // The rod, and the lamps: a ring of them in the bowl, a few up the neck.
  b.parts.push({ shape: "cylinder", rTop: Math.max(4, R * 0.014), rBottom: Math.max(4, R * 0.014), h: 0.9 * H, at: vec3(0, 0, foot), segments: 8, material: frame });
  const bulb = emissiveMaterial(ENVELOPE.bulb);
  const lamps = Math.max(4, Math.min(12, spec.lamps));
  const lit = (q: number, deg: number, z: number, strength: number) => {
    const at = vec3(q * R * Math.cos((deg * Math.PI) / 180), q * R * Math.sin((deg * Math.PI) / 180), z * H);
    const r = Math.min(R * 0.045, 24);
    b.parts.push(tagged("bulb", { shape: "sphere", r, at, segments: 10, material: bulb } as Part));
    b.emitters.push({ at, radiusMm: r * 2, colour: ENVELOPE.bulb, strength });
  };
  for (let i = 0; i < lamps; i++) lit(0.55, (360 * i) / lamps, EMPIRE_BAND + 0.02, Math.min(1, 6 / lamps));
  for (let i = 0; i < 3; i++) lit(0.14, 120 * i + 20, 0.6 + 0.09 * i, 0.5);
  return b;
}

type Arms = { n: number; turn?: number; line: Line; /** Arms of clear glass, not of the frame's metal. */ glass?: true };
/** A pear chandelier traced from its own photographs: every radius a share of the WHOLE piece's (its arms
 *  too), every height of its own. Its neck is a cone of its own that stands INSIDE the wide band. */
export interface PearTrace {
  /** A stone's radius. */
  bead: number;
  crown: "gallery" | "palms";
  curtains: readonly { line: Line; n: number; drop?: number }[];
  /** The first is the wide one. */
  bands: readonly { q: number; z: number; h: number }[];
  /** Long pears hung round the wide band: how many, how long. */
  fringe?: { n: number; len: number };
  foot: { q: number; z: number; cup?: true; strings?: number };
  arms: readonly Arms[];
}
export const PEARS: Record<string, PearTrace> = {
  // 15616: gold, no arms; a second hoop inside the bowl, and a pierced gold cup under it with long pears.
  "pear-gold": {
    bead: 0.0255,
    crown: "gallery",
    curtains: [
      { n: 32, line: [[0.325, 0.955], [0.35, 0.85], [0.405, 0.7], [0.48, 0.55], [0.545, 0.448]] },
      { n: 42, line: [[0.965, 0.415], [0.955, 0.34], [0.86, 0.25], [0.64, 0.18], [0.27, 0.138]] },
    ],
    bands: [{ q: 0.985, z: 0.438, h: 0.034 }, { q: 0.9, z: 0.335, h: 0.008 }],
    fringe: { n: 36, len: 0.06 },
    foot: { q: 0.25, z: 0.135, cup: true },
    arms: [],
  },
  // 15730: silver, palm leaves with strings on top, short arms with a cut pan and a candle lamp off the band.
  "pear-silver": {
    bead: 0.0185,
    crown: "palms",
    curtains: [
      { n: 30, line: [[0.215, 0.885], [0.225, 0.78], [0.25, 0.65], [0.29, 0.52], [0.335, 0.418]] },
      { n: 36, line: [[0.62, 0.385], [0.61, 0.315], [0.54, 0.235], [0.4, 0.175], [0.17, 0.132]] },
    ],
    bands: [{ q: 0.645, z: 0.4, h: 0.034 }, { q: 0.56, z: 0.3, h: 0.007 }],
    foot: { q: 0.17, z: 0.13, strings: 0.09 },
    arms: [{ n: 9, line: [[0.64, 0.4], [0.7, 0.405], [0.745, 0.385], [0.79, 0.365], [0.85, 0.366], [0.9, 0.385], [0.915, 0.41]] }],
  },
  // 15731: the cone, arms of clear glass under it, and a round curtain of large stones let straight down.
  "pear-curtain": {
    bead: 0.0195,
    crown: "palms",
    curtains: [
      { n: 30, line: [[0.22, 0.915], [0.24, 0.8], [0.285, 0.66], [0.34, 0.52], [0.385, 0.435]] },
      { n: 22, drop: 0.035, line: [[0.395, 0.385], [0.395, 0.06]] },
      { n: 12, drop: 0.035, line: [[0.22, 0.385], [0.22, 0.05]] },
    ],
    bands: [{ q: 0.415, z: 0.415, h: 0.03 }],
    foot: { q: 0.1, z: 0.3 },
    arms: [{ n: 12, glass: true, line: [[0.41, 0.405], [0.5, 0.41], [0.6, 0.385], [0.71, 0.355], [0.83, 0.358], [0.9, 0.39], [0.915, 0.418]] }],
  },
  // 15735: two crowns of arms, a lamp high and a lamp low in each, and a wide lit bowl with a step in it.
  "pear-grand": {
    bead: 0.0135,
    crown: "palms",
    curtains: [
      { n: 30, line: [[0.14, 0.935], [0.15, 0.86], [0.175, 0.76], [0.205, 0.7]] },
      { n: 42, line: [[0.235, 0.68], [0.25, 0.6], [0.29, 0.51], [0.325, 0.455]] },
      { n: 56, line: [[0.69, 0.42], [0.685, 0.36], [0.635, 0.3], [0.545, 0.262]] },
      { n: 46, line: [[0.53, 0.25], [0.5, 0.205], [0.4, 0.155], [0.2, 0.12]] },
    ],
    bands: [{ q: 0.71, z: 0.436, h: 0.028 }, { q: 0.245, z: 0.69, h: 0.02 }, { q: 0.54, z: 0.256, h: 0.01 }],
    foot: { q: 0.19, z: 0.118, strings: 0.07 },
    arms: [
      { n: 9, line: [[0.7, 0.436], [0.76, 0.442], [0.81, 0.42], [0.86, 0.402], [0.92, 0.41], [0.94, 0.436]] },
      { n: 9, turn: 20, line: [[0.7, 0.44], [0.74, 0.462], [0.79, 0.455], [0.83, 0.462], [0.85, 0.492], [0.852, 0.505]] },
      { n: 5, line: [[0.24, 0.69], [0.29, 0.696], [0.34, 0.676], [0.4, 0.664], [0.455, 0.674], [0.475, 0.7]] },
      { n: 5, turn: 36, line: [[0.24, 0.695], [0.275, 0.716], [0.32, 0.708], [0.36, 0.716], [0.38, 0.744], [0.382, 0.757]] },
    ],
  },
};

export function pearBasket(spec: EmpireSpec, p: PearTrace): ItemBuild {
  const { R, H, frame } = spec;
  const b: ItemBuild = { parts: [], material: frame, instanced: [], emitters: [] };
  const top = spec.tiers - 1;
  const own: PartKey = `${spec.piece(top)}.stones`;
  const k: Kit = { b, stone: spec.stone(own), stones: own, bead: Math.max(4, p.bead * R) };
  const loose: Kit = { ...k, stone: spec.stone("crystal"), stones: undefined };
  const at = (q: number, deg: number, z: number) => vec3(q * R * Math.cos((deg * Math.PI) / 180), q * R * Math.sin((deg * Math.PI) / 180), z * H);
  const O = vec3(0, 0, 0);
  const mm = (line: Line): Line => line.map(([q, z]) => [q * R, z * H]);

  for (const c of p.curtains) for (let i = 0; i < c.n; i++) strand(k, mm(c.line), (360 * i) / c.n, (c.drop ?? 0) * H);

  p.bands.forEach((ring, t) => {
    // One ring's metal to each of the row's tiers, the wide one the top one's.
    const key = Math.max(0, top - t);
    const metal = spec.ring(key);
    const h = ring.h * H;
    const r = ring.q * R;
    if (t > 0 && ring.h <= 0.01) put(k, spec.piece(key), { shape: "torus", r, tube: h / 2, at: vec3(0, 0, ring.z * H), segments: 64, material: metal });
    else {
      // A pressed gallery between two rails, its upper edge in small arches.
      for (const z of [-0.5, 0.3]) put(k, spec.piece(key), { shape: "torus", r, tube: h * 0.1, at: vec3(0, 0, ring.z * H + z * h), segments: 72, material: metal });
      put(k, spec.piece(key), { shape: "lathe", profile: [{ r: r * 0.992, z: 0 }, { r: r * 0.997, z: h * 0.8 }], at: vec3(0, 0, ring.z * H - h * 0.5), segments: 72, material: { ...metal, twoSided: true } });
      const arches = Math.round((2 * Math.PI * r) / (h * 0.62));
      for (let i = 0; i < arches; i++) repeat(k, spec.piece(key), `gallery:${Math.round(h * 10)}`, { shape: "tube", points: [vec3(0, -h * 0.3, 0), vec3(0, -h * 0.2, h * 0.3), vec3(0, 0, h * 0.42), vec3(0, h * 0.2, h * 0.3), vec3(0, h * 0.3, 0)], r: h * 0.055, radialSegments: 5, tubularSegments: 8, at: O, material: metal }, at(ring.q, (360 * i) / arches, ring.z + 0.3 * ring.h), (360 * i) / arches);
      const studs = Math.round((2 * Math.PI * r) / (h * 1.1));
      for (let i = 0; i < studs; i++) repeat(k, spec.piece(key), `stud:${Math.round(h * 10)}`, { shape: "sphere", r: h * 0.2, at: O, segments: 8, material: metal }, at(ring.q, (360 * i) / studs, ring.z - 0.1 * ring.h));
    }
    for (let i = 0; i < 4; i++) b.parts.push(bar([[0, ring.z * H], [r, ring.z * H]], 90 * i + 45 * t, [Math.max(3, R * 0.008), Math.max(3, R * 0.008)], frame, 5));
  });
  const wide = p.bands[0];
  if (p.fringe) for (let i = 0; i < p.fringe.n; i++) {
    const deg = (360 * (i + 0.5)) / p.fringe.n;
    const z = wide.z - wide.h * 0.5;
    bead(k, at(wide.q * 1.01, deg, z - k.bead / H), k.bead);
    pear(k, at(wide.q * 1.012, deg, z - (k.bead * 2) / H), p.fringe.len * H * 0.42, p.fringe.len * H);
  }

  // The crown: a small pierced gallery, or palm leaves that bend out with a string of stones off each.
  const [cq, cz] = p.curtains[0].line[0];
  const rim = cq * R * 1.04;
  put(k, "crown", { shape: "lathe", profile: [{ r: rim, z: 0 }, { r: rim * 1.03, z: 0.006 * H }, { r: rim, z: 0.012 * H }, { r: rim * 1.02, z: 0.022 * H }], at: vec3(0, 0, cz * H), segments: 40, material: { ...frame, twoSided: true } });
  put(k, "crown", turned([[1, 0.008], [0.6, 0.016], [0.12, 0.022], [0.1, (1 - cz) * 0.9], [0.02, 1 - cz]], rim, H, vec3(0, 0, cz * H), { ...frame, twoSided: true }, 28));
  if (p.crown === "gallery") {
    const n = 20;
    const w = (2 * Math.PI * rim) / n;
    for (let i = 0; i < n; i++) repeat(k, "crown", `crown:${Math.round(w * 10)}`, { shape: "tube", points: [vec3(0, -w * 0.48, 0), vec3(w * 0.08, -w * 0.34, w * 0.55), vec3(w * 0.12, 0, w * 0.85), vec3(w * 0.08, w * 0.34, w * 0.55), vec3(0, w * 0.48, 0)], r: w * 0.09, radialSegments: 5, tubularSegments: 10, at: O, material: frame }, at(cq * 1.05, (360 * i) / n, cz + 0.022), (360 * i) / n);
  } else {
    const n = 8;
    const up = 1 - cz;
    for (let i = 0; i < n; i++) {
      const deg = (360 * i) / n;
      const leaf = curveOf([[cq * 0.9, cz + 0.02], [cq * 0.98, cz + up * 0.5], [cq * 1.2, cz + up * 0.86], [cq * 1.52, cz + up * 0.93], [cq * 1.72, cz + up * 0.66]], 4);
      put(k, "crown", bar(mm(leaf), deg, [R * 0.02, R * 0.007], frame, 8));
      // The leaf's own fingers.
      for (const [t, len] of [[0.45, 0.24], [0.62, 0.22], [0.8, 0.16]] as const) {
        const [q, z] = leaf[Math.round(t * (leaf.length - 1))];
        put(k, "crown", bar(mm(curveOf([[q, z], [q + cq * len * 0.5, z + up * 0.08], [q + cq * len, z - up * 0.16]], 3)), deg + 3, [R * 0.011, R * 0.003], frame, 6));
      }
      strand({ ...loose, bead: k.bead * 0.8 }, mm([[cq * 1.7, cz + up * 0.6], [cq * 1.7, cz - 0.02]]), deg, 0.03 * H);
    }
  }

  // The foot: a small ring or a pierced cup, pears round it, strings where it has them.
  const f = p.foot;
  const fr = f.q * R;
  put(k, "crystal", { shape: "torus", r: fr, tube: Math.max(3, R * 0.01), at: vec3(0, 0, f.z * H), segments: 32, material: frame });
  let low = f.z;
  if (f.cup) {
    low = f.z - 0.045;
    put(k, "crown", { shape: "lathe", profile: [{ r: fr * 0.72, z: 0 }, { r: fr * 0.8, z: 0.006 * H }, { r: fr * 0.86, z: 0.022 * H }, { r: fr, z: 0.04 * H }, { r: fr * 1.06, z: 0.045 * H }], at: vec3(0, 0, low * H), segments: 32, material: { ...frame, twoSided: true } });
    for (let i = 0; i < 20; i++) repeat(k, "crown", "cup-stud", { shape: "sphere", r: 0.009 * H, at: O, segments: 8, material: frame }, at(f.q * 0.93, 18 * i, low + 0.026));
  }
  for (const [q, n] of [[f.cup ? 0.76 : 0.95, 12], [0.4, 6]] as const) for (let i = 0; i < n; i++) {
    const deg = (360 * i) / n;
    const long = Math.min(0.05, low * 0.62);
    if (f.strings) strand(loose, mm([[f.q * q, low - 0.012], [f.q * q, low - f.strings * (q < 0.5 ? 1 : 0.72)]]), deg, 0.028 * H);
    else pear(loose, at(f.q * q, deg, low - 0.004 - (q < 0.5 ? 0.012 : 0)), long * H * 0.42, long * H);
  }
  if (!f.strings && low > 0.07) pear(loose, at(0, 0, 0.055), H * 0.024, H * 0.055);

  // The arms, each with its cut pan, its sleeve and its lamp.
  const metal = spec.armsMetal ?? frame;
  const glass = cutArm(crystalMaterial());
  const lamps = p.arms.reduce((s, a) => s + a.n, 0);
  p.arms.forEach((a, j) => {
    const body = a.glass ? glass : metal;
    const line = curveOf(a.line, 4);
    const [q, z] = line[line.length - 1];
    const small = q < 0.6 || z > 0.48 ? 0.8 : 1;
    const pan = R * (a.glass ? 0.062 : 0.056) * small;
    for (let i = 0; i < a.n; i++) {
      const deg = (360 * i) / a.n + (a.turn ?? 0);
      repeat(k, "arms", `pear:${j}:${Math.round(R)}:${Math.round(H)}`, { shape: "tube", points: line.map(([x, y]) => vec3(x * R, 0, y * H)), r: R * (a.glass ? 0.013 : 0.0105) * small, radialSegments: 8, tubularSegments: 30, at: O, material: body }, O, deg);
      if (!a.glass) {
        // A scroll under the arm.
        const [sq, sz] = line[Math.round(line.length * 0.5)];
        repeat(k, "arms", `pear-curl:${j}:${Math.round(R)}:${Math.round(H)}`, { shape: "tube", points: curl(sq * R, sz * H - R * 0.03 * small, R * 0.034 * small, Math.PI / 2, 4.6, 14).map(([x, y]) => vec3(x, 0, y)), r: R * 0.007 * small, radialSegments: 6, tubularSegments: 20, at: O, material: body }, O, deg);
      }
      const e = at(q, deg, z);
      e.z += pan * 0.36;
      const s = socket(k, e, pan, { r: R * 0.0145 * small, h: 0.05 * H * small }, a.glass ? glass : metal, spec.sleeve ?? metal);
      flame(k, s, Math.min(0.055 * H, 0.12 * R) * small, Math.min(0.7, 9 / lamps));
      dishDrops({ ...loose, bead: k.bead * 0.7 }, e, pan, a.glass ? 6 : 4, pan * 0.7, deg);
    }
  });

  // The rod, and the lamps inside: a ring of them in the bowl and a few up the neck.
  put(k, "crown", { shape: "cylinder", rTop: Math.max(4, R * 0.014), rBottom: Math.max(4, R * 0.014), h: (0.97 - f.z) * H, at: vec3(0, 0, f.z * H), segments: 8, material: frame });
  const inside = Math.max(6, spec.lamps);
  for (let i = 0; i < inside; i++) flame(k, at(wide.q * 0.58, (360 * i) / inside + 11, wide.z - 0.05), 0.05 * H, Math.min(1, 6 / inside));
  for (let i = 0; i < 4; i++) flame(k, at(cq * 0.45, 90 * i + 20, wide.z + (cz - wide.z) * (0.2 + 0.2 * i)), 0.045 * H, 0.6);
  return b;
}
