// FLOWERS HUNG OVERHEAD, strand by strand: wisteria poured off a hoop, a ceiling of blossom that falls like a
// fountain, ivy wound on a cage. Small pieces — a cluster of florets, a leaf — laid many times over, each a real
// shape: a flower mass drawn as one lump read as cotton (Alik's list, 2026-12-31).
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import type { ItemBuild } from "./collect";
import { WIRE_KEY } from "./crystal-skin";
import { seededBy } from "./craft";
import { octagonBead } from "./gems";
import { ENVELOPE, crystalMaterial, metalMaterial } from "./materials";
import { addChain, BLACK_M, cyl, polar, sphere, torus, tubePart } from "./pendant-kit";
import type { ShadeRecipe } from "./woven-shades";
import { type MaterialRef, type Part, tagged, vec3, type Vec3 } from "./types";

const ORIGIN = vec3(0, 0, 0);
const petalM = (colour: string): MaterialRef => ({ colour, kind: "matte", twoSided: true, hung: true });

/** A cluster of `n` florets round a hanging stem, `r` across and `len` tall, narrowing to its foot when `tip`. Each
 *  petal is one folded card: four triangles. */
export function cluster(r: number, len: number, n: number, colour: string, seed: number, tip = false, flat = false): { key: string; parts: Part[]; material: MaterialRef } {
  const rnd = seededBy(seed);
  const material = petalM(colour);
  const parts: Part[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const a = i * 137.5 + rnd() * 30;
    const wide = tip ? 1 - t * 0.75 : 1;
    const out = r * wide * (0.75 + rnd() * 0.35);
    const w = r * wide * 0.5;
    const z = -len * t;
    const [p, q] = [polar(1, a), polar(1, a + 90)];
    const row = (d: number, s: number, dz: number) => (flat ? [-1, 1] : [-1, 0, 1]).map((u) => vec3(p.x * d + q.x * u * w * s, p.y * d + q.y * u * w * s, z + dz + (u ? r * 0.12 : -r * 0.08)));
    parts.push({ shape: "sheet", rows: [row(out * 0.1, 0.25, r * 0.15), row(out * 0.65, 1, -r * 0.05), row(out, 0.35, -r * 0.4)], at: ORIGIN, material } as Part);
  }
  return { key: `${WIRE_KEY}flo-${Math.round(r)}-${Math.round(len)}-${n}-${colour}-${seed}-${tip}${flat ? "-flat" : ""}`, parts: parts.map((p) => tagged("item", p)), material };
}
type Cluster = ReturnType<typeof cluster>;
export const lay = (b: ItemBuild, c: Cluster, at: Vec3, rotationDeg: number): void => {
  b.instanced.push({ ...c, tag: { type: "item" }, castShadow: false, fine: true, at: { at: vec3(Math.round(at.x), Math.round(at.y), Math.round(at.z)), rotationDeg: Math.round(rotationDeg) } });
};

/** An ivy leaf: five points, folded on its rib, hanging out and down. */
export function ivyLeaf(len: number, colour: string): Cluster {
  const material: MaterialRef = { colour, kind: "matte", twoSided: true };
  const half = [0.05, 0.52, 0.34, 0.42, 0.16, 0.02];
  const rows = half.map((w, i) => {
    const t = i / (half.length - 1);
    return [-1, -0.5, 0, 0.5, 1].map((u) => vec3(len * t * 0.75, u * w * len, -len * 0.55 * t * t + Math.abs(u) * w * len * 0.35));
  });
  return { key: `${WIRE_KEY}ivy-${Math.round(len)}-${colour}`, parts: [tagged("item", { shape: "sheet", rows, at: ORIGIN, material } as Part)], material };
}

/** Clusters end to end down a line, the last one pointed. */
export function strand(b: ItemBuild, line: readonly Vec3[], kinds: readonly Cluster[], tip: Cluster, stepMm: number, turn: number): void {
  let carry = 0;
  let k = 0;
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]];
    const len = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    for (; carry < len; carry += stepMm) {
      const t = carry / len;
      lay(b, kinds[(k + Math.round(turn)) % kinds.length], vec3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t), turn + k * 61);
      k++;
    }
    carry -= len;
  }
  lay(b, tip, line[line.length - 1], turn);
}

/** A small clear bulb on its wire, its filament lit. */
const fairy = (b: ItemBuild, at: Vec3, r: number): void => {
  const material: MaterialRef = { colour: "#ffe3b0", kind: "emissive" };
  b.instanced.push({ key: `${WIRE_KEY}fairy-${Math.round(r)}`, parts: [tagged("bulb", sphere(r, ORIGIN, material, 8))], material, tag: { type: "item" }, castShadow: false, fine: true, at: { at, rotationDeg: 0 } });
};

/** The wisteria dome (16687): strands off a domed frame, red at the crown and lilac at their tips, bulbs among them. */
const wisteriaDome: ShadeRecipe = (b, { R, H, chainMm }) => {
  const rnd = seededBy(16687);
  const s = R * 0.034;
  const reds = ["#b3142c", "#cf2340", "#8e1024", "#d8506a", "#e08a80"].flatMap((c, i) => [cluster(s, s * 1.7, 9, c, i), cluster(s * 0.85, s * 1.6, 8, c, i + 20)]);
  const low = ["#c02848", "#d04a70", "#a83a7c"].map((c, i) => cluster(s * 0.8, s * 1.6, 8, c, i + 40));
  const tips = ["#c8749c", "#d88aa8", "#a06ab4"].map((c, i) => cluster(s * 0.62, s * 2.2, 8, c, i + 60, true));
  const leaves = ["#3c5a2c", "#4d6b34"].map((c) => ivyLeaf(R * 0.075, c));
  const n = 190;
  for (let i = 0; i < n; i++) {
    const t = Math.sqrt((i + 0.5) / n);
    const a = i * 137.508;
    const r = R * 0.94 * t;
    const top = H * (0.62 + 0.36 * Math.sqrt(1 - t * t * 0.96));
    const len = (top - H * (0.02 + 0.3 * t ** 2.6)) * (0.84 + rnd() * 0.16);
    const p = polar(r, a);
    const out = polar(r + R * 0.1 * t, a);
    const mid = vec3((p.x + out.x) / 2, (p.y + out.y) / 2, top - len * 0.74);
    const foot = vec3(out.x, out.y, Math.max(s * 2, top - len));
    strand(b, [vec3(p.x, p.y, top), mid], reds, reds[i % reds.length], s * 1.45, i);
    strand(b, [vec3(mid.x, mid.y, mid.z - s * 1.5), foot], i % 3 ? low : reds, tips[i % 3], s * 1.4, i);
    if (i % 2) lay(b, leaves[i % 2], vec3(p.x, p.y, top + s * 0.3), a);
    for (const u of [0.45 + rnd() * 0.3, 1]) fairy(b, vec3(out.x * 1.03, out.y * 1.03, top - len * u), R * 0.0085);
  }
  b.parts.push(tagged("frame", torus(R * 0.55, 10, vec3(0, 0, H * 0.8), metalMaterial("#2c3a22"), { segments: 48 })));
  b.emitters.push({ at: vec3(0, 0, H * 0.45), radiusMm: R, colour: ENVELOPE.bulb, strength: 0.8 });
  addChain(b, H * 0.98, chainMm, BLACK_M, 6);
};

/** The flower ceiling (34926): ropes of white blossom let straight down off a round grid, close as a curtain, pink in
 *  them here and there, a gilt fascia round their heads and crystal chandeliers among their feet. Its first photo is
 *  taken from right under it, where hanging ropes run out from the middle like rays. */
const blossomCeiling: ShadeRecipe = (b, { R, H, chainMm }) => {
  const rnd = seededBy(34926);
  const s = R * 0.019;
  const whites = ["#f7f2e6", "#ece4d2", "#fffaf0"].flatMap((c, i) => [cluster(s * 1.3, s * 2, 6, c, i, false, true), cluster(s * 1.1, s * 2, 6, c, i + 9, false, true)]);
  const pinks = ["#d8285c", "#e0406c"].map((c, i) => cluster(s * 1.3, s * 2, 6, c, i + 30, false, true));
  const green = ["#6f8450", "#57703f"].map((c, i) => cluster(s * 1.05, s * 2, 6, c, i + 60, false, true));
  const tip = cluster(s * 0.7, s * 2.6, 7, "#f4eedf", 50, true);
  const core = { white: "#efe7d6", green: "#5d7346" };
  const top = H * 0.93;
  const rope = (r: number, a: number, low: number, i: number) => {
    const p = polar(r, a);
    // None hangs quite straight.
    const [lean, bow] = [polar(s * 2.2 * rnd(), rnd() * 360), polar(s * 1.5 * rnd(), rnd() * 360)];
    const leafy = i % 13 === 4;
    const at = (z: number) => { const t = (top - z) / (top - low); const w = Math.sin(t * Math.PI * 1.6); return vec3(p.x + lean.x * t + bow.x * w, p.y + lean.y * t + bow.y * w, z); };
    const line = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => at(top - (top - low - s) * t));
    // A heart to the rope, so that it reads as one string from end to end.
    b.parts.push({ ...tagged("item", tubePart(line, s * 0.62, ORIGIN, { colour: leafy ? core.green : core.white, kind: "matte" }, { radialSegments: 5, tubularSegments: 10 })), notShell: true });
    const first = Math.floor(rnd() * 11);
    const kinds = leafy ? green : Array.from({ length: 22 }, (_, k) => (i % 4 === 1 && (k === first || k === first + 1 || k === first + 2) ? pinks[k % 2] : whites[k % whites.length]));
    strand(b, line, kinds, tip, s * 1.7, i);
  };
  const edge = 150;
  for (let i = 0; i < edge; i++) rope(R * (i % 2 ? 0.955 : 0.915), ((i + rnd() * 0.3) * 360) / edge, H * (0.17 + rnd() * 0.2), i);
  const inner = 385;
  for (let i = 0; i < inner; i++) rope(R * 0.88 * Math.sqrt((i + 0.5) / inner), i * 137.508, H * (0.2 + rnd() * 0.24), i);
  // The fascia, in soft waves, and the grid the ropes are tied to.
  const gilt = metalMaterial("#b8924a");
  const wave = (up: number) => Array.from({ length: 180 }, (_, i) => {
    const a = i * 2;
    const p = polar(R * (0.985 + 0.01 * Math.sin((a * 14 * Math.PI) / 180)), a);
    return vec3(p.x, p.y, H * (up ? 0.995 : 0.905 + 0.012 * Math.sin((a * 9 * Math.PI) / 180)));
  });
  b.parts.push(tagged("frame", { shape: "sheet", facing: "own", closed: true, rows: [wave(0), wave(1)], at: ORIGIN, material: { ...gilt, twoSided: true } } as Part));
  b.parts.push(tagged("frame", cyl(R * 0.975, H * 0.02, vec3(0, 0, H * 0.945), { colour: "#77825c", kind: "matte" }, R * 0.975, 48)));
  // Chandeliers of cut glass, half sunk in the flowers.
  const clear: MaterialRef = { ...crystalMaterial(), glass: "beads" };
  const candle: MaterialRef = { colour: "#fff1cf", kind: "emissive" };
  const crystalAt = (x: number, y: number, z: number, q: number) => {
    const hang = (r: number, a: number, dz: number, size: number) => b.instanced.push({ ...octagonBead(size, { at: vec3(x + r * Math.cos(a), y + r * Math.sin(a), z + dz), material: clear, piece: "crystal", leanDeg: ((a * 57) % 60) - 30 }) });
    const arms = 10;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * 2 * Math.PI;
      const on = (r: number, dz: number) => vec3(x + r * q * Math.cos(a), y + r * q * Math.sin(a), z + dz * q);
      b.parts.push(tagged("crystal", tubePart([on(0.08, 0.1), on(0.4, -0.12), on(0.75, -0.08), on(0.95, 0.18)], q * 0.03, ORIGIN, { ...crystalMaterial(), opacity: 0.6, noShadow: true }, { radialSegments: 6, tubularSegments: 14 })));
      b.parts.push(tagged("bulb", sphere(q * 0.045, on(0.95, 0.34), candle, 8)));
      for (let k = 0; k < 6; k++) hang(q * (0.3 + k * 0.13), a + (k % 2) * 0.25, -q * (0.16 + (k % 3) * 0.1), q * 0.04);
    }
    // Strings that close to a point under it.
    for (const [r, dz, m] of [[0.62, -0.28, 14], [0.45, -0.42, 12], [0.28, -0.55, 8], [0.12, -0.68, 5], [0, -0.82, 1]] as const) for (let i = 0; i < m; i++) for (const d of [0, 0.1]) hang(r * q, (i / m) * 2 * Math.PI + r * 9, (dz - d) * q, q * 0.045);
    b.emitters.push({ at: vec3(x, y, z), radiusMm: q, colour: "#fff3dc", strength: 0.35 });
  };
  for (let i = 0; i < 6; i++) {
    const c = polar(R * 0.64, i * 60 + 20);
    crystalAt(c.x, c.y, H * 0.17, R * 0.19);
  }
  crystalAt(0, 0, H * 0.18, R * 0.22);
  addChain(b, H, chainMm, metalMaterial("#d7dade"), 8);
};

/** A vine wound along points: its stem, and leaves off it both ways. */
export function ivyVine(b: ItemBuild, line: readonly Vec3[], leaves: readonly Cluster[], stepMm: number, seed: number): void {
  b.parts.push({ ...tagged("item", tubePart([...line], 3, ORIGIN, { colour: "#5a4a2c", kind: "matte" }, { radialSegments: 4, tubularSegments: line.length * 4 })), notShell: true });
  const rnd = seededBy(seed);
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]];
    const n = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) / stepMm));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      lay(b, leaves[Math.floor(rnd() * leaves.length)], vec3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t), rnd() * 360);
    }
  }
}

export const HUNG_FLOWERS: Record<string, ShadeRecipe> = {
  "wisteria-hoop/": wisteriaDome,
  "flower-ceiling-chand/": blossomCeiling,
};
