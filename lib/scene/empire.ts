// THE EMPIRE BASKET, off the suppliers' photographs (docs/decisions/scene-3d.md "An Empire basket is a long
// neck over a shallow bowl"): a small gold crown, a long neck of strands that opens slowly and then wide, a
// wide band low down, and under it a bowl of strands closing to a small ring and a cluster of pears. A piece
// of more tiers closes in steps, a ring to each. Every stone hangs by itself (./gems.ts).
//
// PURE. Run: npm run check:scene-gems
import type { PartKey } from "@/lib/catalog/part-registry";
import type { ItemBuild } from "./collect";
import { bar, pear, put, strand, type Kit, type Line } from "./crystal-arms";
import { ENVELOPE, emissiveMaterial } from "./materials";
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
