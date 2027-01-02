// ARMED CHANDELIERS, each drawn from its own photograph: how its arms bend, what stands at their ends, what hangs
// from them and what its column is turned to. One kit (crystal-arms.ts) lays them; what differs is all here.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import type { ItemBuild } from "./collect";
import type { PartKey } from "@/lib/catalog/part-registry";
import { rod } from "./cage";
import { bar, bead, curl, flame, garland, pear, repeat, strand, turned, type Kit, type Line } from "./crystal-arms";
import { hashOf } from "./part-forms";
import { WIRE_KEY, type Point2 } from "./crystal-skin";
import { acanthus } from "./lanterns";
import { bulbThrough, ENVELOPE, crystalMaterial, metalMaterial } from "./materials";
import { fittedPart } from "./pattern";
import { addChain, addEdisonBulb, BLACK_M, cyl, lathe, polar, torus, tubePart } from "./pendant-kit";
import { curveOf } from "./renaissance";
import { petal, type ShadeRecipe } from "./woven-shades";
import { type MaterialRef, type Part, tagged, vec3, type Vec3 } from "./types";

const O = vec3(0, 0, 0);
const CUT: MaterialRef = { ...crystalMaterial(), glass: "beads" };
const kit = (b: ItemBuild, R: number, stone: MaterialRef = CUT, k = 0.0095): Kit => ({ b, stone, bead: Math.max(4, R * k) });
const at3 = (r: number, deg: number, z: number): Vec3 => {
  const p = polar(r, deg);
  return vec3(p.x, p.y, z);
};
/** Shares of the half width and the height, in mm. */
const mm = (line: Line, R: number, H: number): [number, number][] => line.map(([r, z]) => [r * R, z * H]);

/** The same assembly at `n` bearings: built once, one copy per material. */
function around(b: ItemBuild, n: number, turn: number, parts: readonly Part[], origin: Vec3 = O): void {
  const by = new Map<string, Part[]>();
  for (const p of parts) by.set(JSON.stringify(p.material), [...(by.get(JSON.stringify(p.material)) ?? []), p]);
  for (const group of by.values()) {
    const material = group[0].material!;
    const key = `armed:${hashOf(JSON.stringify(group))}`;
    for (let i = 0; i < n; i++) b.instanced.push({ key, parts: group, material, tag: { type: "item" }, fine: true, at: { at: origin, rotationDeg: Math.round(((360 * i) / n + turn) * 100) / 100 } });
  }
}
/** An arm: a bar through a curve, thick at its root. */
const arm = (line: Line, R: number, H: number, r: [number, number], m: MaterialRef, segments = 8): Part => tagged("arms", bar(curveOf(mm(line, R, H), 4), 0, r, m, segments));
/** A leaf off an arm in the arm's own plane: from (r, z) along `dir` degrees, `len` long, its tip curling by `curlDeg`. */
function armLeaf(r: number, z: number, dir: number, len: number, half: number, curlDeg: number, m: MaterialRef, piece: PartKey = "arms"): Part {
  let a = (dir * Math.PI) / 180;
  const spine: Point2[] = [{ r, z }];
  for (let i = 0; i < 6; i++) {
    a += ((curlDeg / 6) * (0.4 + i * 0.24) * Math.PI) / 180;
    const p = spine[spine.length - 1];
    spine.push({ r: p.r + (Math.cos(a) * len) / 6, z: p.z + (Math.sin(a) * len) / 6 });
  }
  return tagged(piece, petal(spine, (t) => Math.max(0.5, half * (0.7 + 0.3 * Math.abs(Math.cos(t * 9.5))) * Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.86)) ** 0.7), 0, m, 0.5, 4));
}
/** A turned column from its outline. */
const column = (b: ItemBuild, line: Line, R: number, H: number, m: MaterialRef, flutes?: { count: number; depthMm: number; twistDeg?: number }, piece: PartKey = "column") => b.parts.push(tagged(piece, turned(curveOf(line, 3), R, H, O, m, 40, flutes)));

/** A cloth cone on a lamp, lit; `inside` for a shade that is dark outside. */
function coneShade(b: ItemBuild, at: Vec3, r0: number, r1: number, h: number, m: MaterialRef, inside?: MaterialRef, pleatMm = 0, soft = false): void {
  const cloth = pleatMm ? { ...m, pattern: { kind: "pleats" as const, sizeMm: pleatMm, ...(soft ? { soft: true as const } : {}) } } : m;
  const wall = (dr: number, material: MaterialRef) => fittedPart(tagged("armShades", lathe([{ r: r0 - dr, z: 0 }, { r: (r0 + r1) / 2 - dr, z: h / 2 }, { r: r1 - dr, z: h }], O, material, { segments: 28 })));
  const parts = [wall(0, m.kind === "lit" ? { ...cloth, hot: { colour: "#fff3dc", zMm: Math.round(h * 0.3), mm: Math.round(h * 0.55) } } : cloth), ...(inside ? [wall(2.5, inside)] : [])];
  for (const p of parts) b.instanced.push({ key: `armed:shade:${hashOf(JSON.stringify(p))}`, parts: [p], material: p.material!, tag: { type: "item" }, fine: true, at: { at, rotationDeg: 0 } });
  b.emitters.push({ at: vec3(at.x, at.y, at.z + h * 0.4), radiusMm: r0, colour: ENVELOPE.bulb, strength: inside ? 0.06 : 0.4 });
}

const WHITE: MaterialRef = { colour: "#dcd8d0", kind: "gloss" };
const CABLE: MaterialRef = { colour: "#2a2522", kind: "gloss", shine: "satin" };
const LINEN_LIT: MaterialRef = { colour: "#fffaf3", kind: "lit", twoSided: true };

/** Rings of tall cone shades standing close, a turned cup and spindle under each (15626 in white, 17683 in black over
 *  cut crystal). */
const ringsOfShades = (tiers: readonly (readonly [number, number, number])[], white: boolean): ShadeRecipe => (b, { R, H, chainMm, tone }) => {
  // The black one's other shade is white cones on the same frame.
  const pale = parseInt(tone.slice(3, 5), 16) > 0xb0;
  const [r0, r1, sh] = white ? [R * 0.118, R * 0.082, H * 0.165] : [R * 0.13, R * 0.095, H * 0.198];
  const cut: MaterialRef = { ...crystalMaterial("#fff6e8"), glass: "beads", opacity: 0.62 };
  const frameM = white ? WHITE : { colour: "#cdb791", kind: "gloss", shine: "satin" } as MaterialRef;
  const cupM = white ? WHITE : cut;
  // Collar on collar, a wide cut bowl on the ring itself, a long drop under it.
  const cup: Line = !white ? [[0.01, -1.05], [0.06, -1], [0.09, -0.8], [0.05, -0.66], [0.14, -0.58], [0.16, -0.48], [0.3, -0.42], [0.62, -0.34], [0.98, -0.2], [1, -0.08], [0.9, 0.04], [0.5, 0.12], [0.34, 0.2], [0.34, 0.28], [0.58, 0.32], [0.6, 0.4], [0.44, 0.44], [0.44, 0.5], [0.58, 0.54], [0.6, 0.62], [0.42, 0.66], [0.42, 0.72], [0.54, 0.75], [0.54, 0.82], [0.3, 0.86]] : [[0.01, -1.15], [0.1, -1.1], [0.13, -0.62], [0.3, -0.5], [0.62, -0.34], [0.74, -0.16], [0.6, 0], [0.3, 0.05], [0.42, 0.13], [0.6, 0.24], [0.5, 0.36], [0.24, 0.42]];
  const cupR = r0 * (white ? 0.62 : 0.58);
  const inner: MaterialRef = { colour: "#a88652", kind: "lit", side: "back" };
  const at0 = R * 0.875;
  tiers.forEach(([tr, tz, n], t) => {
    const r = at0 * tr;
    const z = H * tz;
    b.parts.push(tagged("arms", { shape: "lathe", profile: [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => ({ r: r + x * (white ? 9 : 6), z: y * (white ? 14 : 15) })), at: vec3(0, 0, z), material: frameM, segments: 72 }));
    const k = kit(b, R);
    for (let i = 0; i < n; i++) {
      const p = at3(r, ((i + (t % 2) * 0.5) * 360) / n, z);
      repeat(k, "bobeches", `cup:${white}:${Math.round(cupR)}`, turned(cup, cupR, cupR * 1.6, O, cupM, 20, white ? undefined : { count: 14, depthMm: cupR * 0.12 }), p);
      coneShade(b, vec3(p.x, p.y, z + cupR * (white ? 0.75 : 1.5)), r0, r1, sh, white || pale ? LINEN_LIT : { colour: "#0f0e10", kind: "gloss" }, white ? undefined : inner);
      if (!white) repeat(k, "bulb", "lamp-in", { shape: "sphere", r: r0 * 0.24, at: O, segments: 10, material: { colour: "#ffe0ae", kind: "emissive" } }, vec3(p.x, p.y, z + cupR * 1.5 + sh * 0.5));
    }
    // Spokes to the mast, and stays up to the ring above.
    for (let i = 0; i < 4; i++) {
      const a = 45 + i * 90;
      if (white) b.parts.push(tagged("arms", rod(at3(r, a, z), at3(R * 0.03, a, z), 6, frameM, 6)));
      const up = tiers[t + 1];
      if (up) b.parts.push(tagged("arms", rod(at3(r * 0.99, a, z), at3(at0 * up[0], a, H * up[1]), white ? 5 : 2.5, white ? frameM : CABLE, 6)));
    }
  });
  const top = tiers[tiers.length - 1];
  if (white) {
    b.parts.push(tagged("column", cyl(R * 0.016, H * (0.97 - tiers[0][1]), vec3(0, 0, H * tiers[0][1]), frameM, R * 0.016, 12)));
    coneShade(b, vec3(0, 0, H * top[1] + sh * 0.18), r0, r1, sh, LINEN_LIT);
    column(b, [[0.01, 0.95], [0.05, 0.955], [0.055, 0.965], [0.03, 0.975], [0.045, 0.985], [0.03, 1]], R, H, frameM);
    addChain(b, H, chainMm, frameM, 9);
    return;
  }
  // The black one hangs on thin cables alone: nothing stands in its middle.
  for (let i = 0; i < 4; i++) b.parts.push(tagged("arms", rod(at3(at0 * top[0], 45 + i * 90, H * top[1]), vec3(0, 0, H * 0.985), 2.5, CABLE, 6)));
  b.parts.push(tagged("column", cyl(R * 0.02, H * 0.015, vec3(0, 0, H * 0.985), CABLE, R * 0.02, 16)));
  addChain(b, H, chainMm, CABLE, 6);
};

/** Thin scrolled iron, small pleated shades in tiers, amber bead strings under them (15629). */
const pleatedShades: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m = metalMaterial("#54452f");
  const amber: MaterialRef = { ...crystalMaterial("#fff0dc"), glass: "beads", opacity: 0.75 };
  const k = kit(b, R, amber, 0.0085);
  const [r0, r1, sh] = [R * 0.175, R * 0.075, H * 0.13];
  column(b, [[0.005, 0.12], [0.03, 0.14], [0.02, 0.17], [0.07, 0.2], [0.1, 0.24], [0.05, 0.28], [0.03, 0.33], [0.055, 0.38], [0.035, 0.42], [0.028, 0.55], [0.06, 0.6], [0.03, 0.64], [0.025, 0.8], [0.05, 0.84], [0.02, 0.88], [0.015, 0.99]], R, H, m);
  for (const [n, turn, r, z, from] of [[9, 0, 0.82, 0.42, 0.24], [3, 30, 0.4, 0.62, 0.42], [3, 90, 0.27, 0.8, 0.62]] as const) {
    const sway = z - from;
    const line: Line = [[0.03, from], [r * 0.22, from + sway * 0.35], [r * 0.45, from + sway * 0.05], [r * 0.72, from - sway * 0.28], [r * 0.95, from + sway * 0.1], [r, z - 0.05], [r, z]];
    const parts = [arm(line, R, H, [R * 0.014, R * 0.009], m, 7)];
    parts.push(tagged("arms", bar(curl(r * R * 0.78, from * H, R * 0.09, -1.8, 5.6), 0, [R * 0.007, R * 0.004], m, 6)));
    parts.push(tagged("arms", bar(curl(r * R * 0.32, (from + sway * 0.05) * H, R * 0.07, 1.6, -5.4), 0, [R * 0.007, R * 0.004], m, 6)));
    parts.push(armLeaf(r * R * 0.5, from * H, 25, R * 0.13, R * 0.022, 70, m), armLeaf(r * R * 0.88, (from + sway * 0.05) * H, 70, R * 0.12, R * 0.02, -80, m));
    around(b, n, turn, parts);
    for (let i = 0; i < n; i++) {
      const deg = (360 * i) / n + turn;
      const p = at3(r * R, deg, z * H);
      repeat(k, "bobeches", "pleat-pan", turned([[0.1, -0.3], [0.3, -0.1], [1, 0.2], [1, 0.26], [0.2, 0.1]], R * 0.045, R * 0.045, O, m, 18), p);
      coneShade(b, vec3(p.x, p.y, p.z + H * 0.012), r0, r1, sh, { ...LINEN_LIT, colour: "#ffeecb" }, undefined, R * 0.04, true);
      repeat(k, "armShades", "pleat-rim", torus(r0, 3.5, O, { colour: "#d8c294", kind: "matte" }, { segments: 32 }), vec3(p.x, p.y, p.z + H * 0.012));
      for (const [q, len] of n > 3 ? ([[0.98, 0.14], [0.7, 0.16], [0.86, 0.11]] as const) : ([[0.96, 0.08]] as const)) strand(k, [[q * r * R, (from - 0.01) * H], [q * r * R, (from - len) * H]], deg, H * 0.022);
    }
  }
  for (let i = 0; i < 6; i++) strand(k, [[0.07 * R, 0.22 * H], [0.06 * R, (0.06 + 0.02 * (i % 2)) * H]], i * 60, H * 0.03);
  acanthus(b, R * 0.04, H * 0.84, 8, H * 0.07, R * 0.03, 35, m);
  strand(k, [[0, 0.12 * H], [0, 0.035 * H]], 0, H * 0.035);
  addChain(b, H, chainMm, m, 7);
};

/** What stands round a tier of the scrolled white pieces. */
interface Scrolled {
  thick: number;
  tiers: readonly { n: number; turn: number; r: number; z: number; from: number; dip: number; rise: number }[];
  shades?: boolean;
  swags?: boolean;
  glass: MaterialRef;
}
/** White glossy S arms out of a shell bowl, a fluted cone for a column, strings of beads falling from a crown of
 *  leaves out to the arms (15723; 46220 with its black flame-topped shades). */
const scrolledWhite = (s: Scrolled): ShadeRecipe => (b, { R, H, chainMm }) => {
  const m = s.glass;
  const k = kit(b, R, CUT, s.shades ? 0.0085 : 0.0078);
  const milk = kit(b, R, { colour: "#f3f0ea", kind: "gloss" }, s.shades ? 0.0085 : 0.0068);
  const cap = s.shades ? 0.74 : 0.86;
  column(b, [[0.005, 0.2], [0.03, 0.205], [0.05, 0.225], [0.09, 0.24], [0.17, 0.275], [0.185, 0.3], [0.15, 0.315], [0.1, 0.33], [0.085, 0.42], [0.055, 0.6], [0.035, cap - 0.03], [0.05, cap]], R, H, m, { count: 14, depthMm: R * 0.01 });
  const pan = R * (s.shades ? 0.062 : 0.078);
  for (const t of s.tiers) {
    const { r, z, from, dip, rise } = t;
    const line: Line = [[0.07, from], [0.13, from + rise * 0.95], [0.1 + r * 0.2, from + rise * 1.3], [r * 0.48, from + rise * 0.75], [r * 0.68, from - dip * 0.6], [r * 0.82, from - dip], [r * 0.93, from + (z - from) * 0.16], [r * 0.985, from + (z - from) * 0.5], [r, z - 0.012]];
    around(b, t.n, t.turn, [arm(line, R, H, [R * s.thick * 1.15, R * s.thick * 0.72], m, 9)]);
    const path = curveOf(mm(line, R, H), 4);
    for (let i = 0; i < t.n; i++) {
      const deg = (360 * i) / t.n + t.turn;
      const p = at3(r * R, deg, z * H);
      const name = `w:${Math.round(pan)}`;
      repeat(k, "bobeches", `dish:${name}`, turned([[0.12, -0.5], [0.34, -0.34], [0.2, -0.16], [0.5, 0], [0.86, 0.08], [1, 0.26], [0.95, 0.27], [0.5, 0.12], [0.1, 0.1]], pan, pan, O, m, 36, { count: 12, depthMm: pan * 0.06 }), p);
      const sleeve = H * (s.shades ? 0.03 : 0.045);
      repeat(k, "candles", `sleeve:${name}`, cyl(pan * 0.27, sleeve, O, m, pan * 0.27, 12), vec3(p.x, p.y, p.z + pan * 0.1));
      flame(k, vec3(p.x, p.y, p.z + pan * 0.1 + sleeve), H * 0.036, Math.min(0.7, 16 / (t.n * 2)));
      if (s.shades) flameShade(b, vec3(p.x, p.y, p.z + H * 0.008), R * 0.088, H * 0.07);
      const drop = H * 0.034;
      for (let j = 0; j < 5; j++) {
        const q = at3(pan * 0.95, deg + j * 72, 0);
        bead(k, vec3(p.x + q.x, p.y + q.y, p.z + pan * 0.12));
        pear(k, vec3(p.x + q.x, p.y + q.y, p.z + pan * 0.12 - k.bead), drop * 0.5, drop);
      }
      const low = path[Math.floor(path.length * 0.62)];
      strand(k, [[low[0], low[1] - R * s.thick], [low[0], low[1] - H * 0.055]], deg, H * 0.042);
      const end = path[Math.floor(path.length * 0.78)];
      strand(k, [[end[0], end[1] - R * s.thick], [end[0], end[1] - H * 0.07]], deg, H * 0.055);
      if (s.swags !== false) garland(k, at3(end[0], deg, end[1]), at3(end[0], deg + 360 / t.n, end[1]), H * 0.05);
      garland(k, at3(low[0], deg, low[1]), at3(low[0] * 0.8, deg + 180 / t.n, low[1] - H * 0.03), H * 0.03);
    }
  }
  // Bead strings from the crown, hollow in their fall.
  const [lo] = s.tiers;
  const strings = s.shades ? 24 : 20;
  for (let i = 0; i < strings; i++) {
    const far = i % 2 ? 0.52 : 0.36;
    strand(i % 4 ? milk : k, [[0.1 * R, (cap + 0.035) * H], [0.13 * R, (cap - 0.2) * H], [0.24 * R, (lo.from + lo.rise + 0.12) * H], [far * R, (lo.from + lo.rise * 0.4 + 0.03) * H]], (360 * i) / strings);
  }
  // The crown: leaves curling over, a drop from each.
  const leaves = [armLeaf(R * 0.05, H * cap, 78, R * 0.2, R * 0.045, -190, { ...m, twoSided: true }, "crown")];
  around(b, 8, 0, leaves);
  for (let i = 0; i < 8; i++) strand(k, [[0.155 * R, (cap + 0.045) * H], [0.155 * R, (cap + 0.02) * H]], i * 45, H * 0.03);
  if (s.shades) for (let i = 0; i < 16; i++) strand(milk, [[0.03 * R, 0.995 * H], [0.06 * R, 0.86 * H], [0.11 * R, (cap + 0.03) * H]], i * 22.5);
  b.parts.push(tagged("column", cyl(R * 0.014, H * (1 - cap), vec3(0, 0, H * cap), m, R * 0.014, 10)));
  // Under the bowl.
  for (const [q, n, len] of [[0.17, 14, 0.09], [0.1, 9, 0.13]] as const) for (let i = 0; i < n; i++) strand(k, [[q * R, 0.27 * H], [q * R, (0.27 - len + (i % 2) * 0.02) * H]], (360 * i) / n, H * 0.03);
  strand(k, [[0, 0.2 * H], [0, 0.095 * H]], 0);
  pear(k, vec3(0, 0, H * 0.09), H * 0.06, H * 0.088);
  addChain(b, H, chainMm, m, 8);
};
/** A small cloth shade whose dark top runs down it in flames. */
function flameShade(b: ItemBuild, at: Vec3, r: number, h: number): void {
  const wall = (dr: number, from: (deg: number) => number, m: MaterialRef): Part => ({
    shape: "sheet",
    facing: "own",
    rows: [0, 1 / 3, 2 / 3, 1].map((t) => Array.from({ length: 49 }, (_, i) => {
      const a = i * 7.5;
      const z = from(a) + (1 - from(a)) * t;
      return at3(r * (1 - 0.42 * z) + dr, a, z * h);
    })),
    at: O,
    material: m,
  }) as Part;
  const cloth = tagged("armShades", wall(0, () => 0, bulbThrough({ colour: "#fff0e2", kind: "lit", twoSided: true }, 0, h)));
  const ink: MaterialRef = { colour: "#17141a", kind: "matte", twoSided: true };
  const flames = tagged("armShades", wall(1.4, (a) => 0.72 - 0.34 * Math.abs(Math.sin((a * 3.5 * Math.PI) / 180)) ** 3 - 0.1 * Math.abs(Math.sin((a * 5 * Math.PI) / 180)) ** 4, ink));
  const hem = [0.03, 0.09].map((z) => tagged("armShades", torus(r * (1 - 0.42 * z) + 1.5, r * 0.014, vec3(0, 0, z * h), ink, { segments: 36 })));
  for (const parts of [[cloth], [flames, ...hem]]) b.instanced.push({ key: `armed:flame-shade:${hashOf(JSON.stringify(parts))}`, parts, material: parts[0].material!, tag: { type: "item" }, fine: true, at: { at, rotationDeg: Math.round(at.x) % 60 } });
}

/** Cast gold, leaf over leaf: a pierced urn, a crown of horns, onyx balls under the pans, one great drop per arm
 *  (34908, 42695). */
const rococoGold: ShadeRecipe = (b, { R, H, chainMm, count }) => {
  const m = metalMaterial("#cf9d3f");
  const leafM: MaterialRef = { ...m, twoSided: true };
  const onyx: MaterialRef = { colour: "#f1e3c8", kind: "gloss" };
  const k = kit(b, R, CUT, 0.011);
  const n = Math.max(12, count || 18);
  const outer = Math.round((n * 2) / 3);
  column(b, [[0.005, 0.2], [0.03, 0.21], [0.05, 0.225], [0.03, 0.24], [0.1, 0.255], [0.2, 0.285], [0.235, 0.33], [0.23, 0.355], [0.17, 0.37], [0.15, 0.39], [0.19, 0.4], [0.18, 0.415], [0.08, 0.43], [0.05, 0.46], [0.09, 0.5], [0.095, 0.54], [0.055, 0.575], [0.04, 0.6], [0.07, 0.62], [0.075, 0.66], [0.045, 0.7], [0.04, 0.79], [0.07, 0.81], [0.04, 0.83], [0.05, 0.87], [0.13, 0.895], [0.135, 0.905], [0.05, 0.915], [0.02, 0.95], [0.02, 1]], R, H, m, { count: 16, depthMm: R * 0.012 });
  // The urn's pierced net, set with beads.
  b.parts.push(fittedPart(tagged("column", lathe([[0.1, 0.25], [0.205, 0.285], [0.242, 0.33], [0.236, 0.352]].map(([r, z]) => ({ r: r * R + 2, z: z * H })), O, { ...metalMaterial("#a8742a"), twoSided: true, pattern: { kind: "openwork", motif: "ogee", sizeMm: R * 0.075 } }, { segments: 48 }))));
  for (const [r, z, c] of [[0.24, 0.345, 40], [0.19, 0.407, 32]] as const) for (let i = 0; i < c; i++) repeat(k, "column", "pearl", { shape: "sphere", r: R * 0.011, at: O, segments: 8, material: m }, at3(r * R, (360 * i) / c, z * H));
  for (const t of [
    { n: outer, turn: 0, r: 0.93, z: 0.44, line: [[0.18, 0.375], [0.3, 0.385], [0.45, 0.335], [0.62, 0.285], [0.79, 0.29], [0.9, 0.34], [0.93, 0.4]] as Line, w: 0.036 },
    { n: n - outer, turn: 180 / outer, r: 0.5, z: 0.51, line: [[0.1, 0.42], [0.2, 0.44], [0.32, 0.405], [0.43, 0.41], [0.49, 0.45], [0.5, 0.48]] as Line, w: 0.028 },
  ]) {
    const w = t.w * R;
    const c = curveOf(mm(t.line, R, H), 4);
    const parts = [arm(t.line, R, H, [w * 0.8, w * 0.5], m, 9)];
    // Leaves lapped along its back and belly, larger towards the root, one great curl at each end.
    for (let j = 3; j < c.length - 3; j += 3) {
      const [p, q] = [c[j], c[j + 2]];
      const dir = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
      const len = w * (4.4 - (1.6 * j) / c.length);
      parts.push(armLeaf(p[0], p[1] + w * 0.35, dir + 16, len, w * 1.5, 95, leafM), armLeaf(p[0], p[1] - w * 0.35, dir - 18, len * 0.85, w * 1.3, -110, leafM));
    }
    parts.push(tagged("arms", bar(curl(c[10][0], c[10][1] - w * 1.7, w * 1.8, 1.5, -5), 0, [w * 0.36, w * 0.12], m, 6)));
    around(b, t.n, t.turn, parts);
    const p2 = R * 0.082;
    for (let i = 0; i < t.n; i++) {
      const deg = (360 * i) / t.n + t.turn;
      const p = at3(t.r * R, deg, t.z * H);
      repeat(k, "bobeches", "onyx", turned([[0.15, -1.15], [0.4, -1.1], [0.62, -0.9], [0.66, -0.68], [0.5, -0.45], [0.2, -0.36]], p2, p2 * 0.8, O, onyx, 24), p);
      repeat(k, "bobeches", "rococo-pan", turned([[0.15, -0.34], [0.45, -0.24], [0.6, -0.1], [0.95, 0], [1.05, 0.14], [0.96, 0.14], [0.5, 0.04], [0.2, 0.1]], p2, p2, O, m, 40, { count: 10, depthMm: p2 * 0.12 }), p);
      repeat(k, "candles", "rococo-cup", turned([[0.2, 0.1], [0.36, 0.2], [0.24, 0.36], [0.34, 0.5], [0.32, 0.9], [0.27, 1], [0.27, 1.5], [0.3, 1.52], [0.1, 1.53]], p2, p2, O, m, 18), p);
      flame(k, vec3(p.x, p.y, p.z + p2 * 1.53), H * 0.055, 0.6);
      // The great drop under its bend.
      const low = c[Math.floor(c.length * 0.66)];
      const g = at3(low[0], deg, low[1] - w * 1.2);
      bead(k, g, k.bead * 1.1);
      pear(k, vec3(g.x, g.y, g.z - k.bead * 1.4), H * 0.036, H * 0.066);
    }
  }
  // The crown of horns.
  const horn: Line = [[0.05, 0.6], [0.13, 0.64], [0.2, 0.7], [0.18, 0.76], [0.13, 0.8], [0.15, 0.845], [0.19, 0.855], [0.2, 0.83]];
  around(b, 6, 15, [tagged("crown", bar(curveOf(mm(horn, R, H), 4), 0, [R * 0.022, R * 0.006], m, 7)), armLeaf(0.18 * R, 0.68 * H, 80, R * 0.16, R * 0.03, -90, leafM, "crown"), armLeaf(0.1 * R, 0.62 * H, 50, R * 0.14, R * 0.035, 70, leafM, "crown")]);
  acanthus(b, R * 0.05, H * 0.665, 8, H * 0.1, R * 0.035, 16, leafM);
  acanthus(b, R * 0.09, H * 0.415, 12, H * 0.055, R * 0.04, 40, leafM);
  acanthus(b, R * 0.06, H * 0.885, 10, H * 0.03, R * 0.03, 55, leafM);
  strand(k, [[0, 0.2 * H], [0, 0.095 * H]], 0);
  pear(k, vec3(0, 0, 0.09 * H), H * 0.045, H * 0.085);
  addChain(b, H, chainMm, m, 10);
};

/** Baccarat: a stack of cut glass, rings of short lights close together, and drops everywhere (34944; 42722 in a gold
 *  frame whose ribs close it like a cage). */
const baccarat = (gold: boolean): ShadeRecipe => (b, { R, H, chainMm, count }) => {
  const m = gold ? metalMaterial("#a98c58") : metalMaterial("#cfd3d8");
  const glass: MaterialRef = gold ? { ...m } : { ...crystalMaterial(), opacity: 0.4, noShadow: true, glass: "clear-solid" };
  const k = kit(b, R, CUT, 0.018);
  const solid: MaterialRef = { ...crystalMaterial(), glass: "clear-solid", opacity: 0.55 };
  column(b, [[0.01, 0.12], [0.08, 0.14], [0.13, 0.18], [0.09, 0.22], [0.05, 0.24], [0.1, 0.28], [0.15, 0.33], [0.11, 0.38], [0.05, 0.41], [0.12, 0.46], [0.13, 0.5], [0.05, 0.54], [0.09, 0.6], [0.1, 0.64], [0.04, 0.68], [0.08, 0.74], [0.08, 0.78], [0.03, 0.82], [0.06, 0.88], [0.05, 0.92], [0.02, 0.96], [0.01, 1]], R, H, solid, { count: 12, depthMm: R * 0.02, twistDeg: 20 });
  b.parts.push(tagged("column", cyl(R * 0.012, H * 0.88, vec3(0, 0, H * 0.12), m, R * 0.012, 8)));
  const n = Math.max(12, count || 18);
  const tiers = [
    { n: Math.round(n * 0.5), r: 0.88, z: 0.43, from: 0.33 },
    { n: Math.round(n * 0.33), r: 0.62, z: 0.53, from: 0.42 },
    { n: Math.max(4, n - Math.round(n * 0.5) - Math.round(n * 0.33)), r: 0.34, z: 0.63, from: 0.54 },
  ];
  const pan = R * 0.1;
  tiers.forEach((t, j) => {
    const line: Line = [[0.06, t.from], [t.r * 0.35, t.from + 0.03], [t.r * 0.62, t.from - 0.02], [t.r * 0.9, t.from + 0.01], [t.r, t.z - 0.03], [t.r, t.z]];
    around(b, t.n, j * 11, [arm(line, R, H, [R * 0.026, R * 0.018], glass, 7)]);
    for (let i = 0; i < t.n; i++) {
      const deg = (360 * i) / t.n + j * 11;
      const p = at3(t.r * R, deg, t.z * H);
      repeat(k, "bobeches", "bac-pan", turned([[0.12, -0.4], [0.3, -0.2], [0.5, 0], [0.9, 0.1], [1, 0.24], [0.9, 0.22], [0.2, 0.08]], pan, pan, O, gold ? m : solid, 30, { count: 10, depthMm: pan * 0.08 }), p);
      repeat(k, "candles", "bac-sleeve", cyl(pan * 0.2, H * 0.045, O, { colour: "#f5efe0", kind: "gloss" }, pan * 0.2, 10), vec3(p.x, p.y, p.z + pan * 0.1));
      flame(k, vec3(p.x, p.y, p.z + pan * 0.1 + H * 0.045), H * 0.038, 0.55);
      const len = H * 0.034;
      for (let q = 0; q < 6; q++) {
        const d = at3(pan * 0.92, q * 60 + deg, 0);
        bead(k, vec3(p.x + d.x, p.y + d.y, p.z + pan * 0.08), k.bead * 0.8);
        pear(k, vec3(p.x + d.x, p.y + d.y, p.z + pan * 0.08 - k.bead * 0.8), len * 0.46, len);
      }
      strand(k, [[t.r * R, (t.z - 0.03) * H], [t.r * R, (t.z - 0.075) * H]], deg, H * 0.05);
      garland(k, p, at3(t.r * R, deg + 360 / t.n, t.z * H), H * 0.035);
      garland(k, at3(R * 0.09, deg, (t.z + 0.22) * H), at3(t.r * R * 0.95, deg, (t.z + 0.01) * H), H * 0.03);
    }
    // A skirt of prisms on the ring under the dishes.
    const s = Math.round((2 * Math.PI * t.r * R * 0.8) / (k.bead * 3.4));
    b.parts.push(tagged("frame", torus(t.r * R * 0.8, R * 0.008, vec3(0, 0, t.from * H), m, { segments: 48 })));
    for (let i = 0; i < s; i++) strand(k, [[t.r * R * 0.8, t.from * H - k.bead], [t.r * R * 0.8, (t.from - 0.012 - 0.012 * (i % 2)) * H]], (360 * i) / s, H * 0.042);
  });
  // The crown canopies, one over another.
  for (const [r, z, c] of [[0.3, 0.84, 14], [0.18, 0.93, 9]] as const) {
    around(b, c, 0, [tagged("crown", bar(curveOf(mm([[0.03, z], [r * 0.6, z + 0.035], [r, z + 0.02], [r * 1.08, z - 0.005]], R, H), 3), 0, [R * 0.012, R * 0.006], gold ? m : solid, 6))]);
    for (let i = 0; i < c; i++) {
      strand(k, [[r * 1.06 * R, z * H], [r * 1.06 * R, (z - 0.03) * H]], (360 * i) / c, H * 0.045);
      strand(k, [[r * 0.6 * R, (z + 0.03) * H], [r * 0.6 * R, z * H]], (360 * i) / c + 9, H * 0.03);
    }
  }
  for (let i = 0; i < 10; i++) garland(k, at3(R * 0.26, i * 36, 0.82 * H), at3(R * 0.34, i * 36 + 12, 0.65 * H), H * 0.02);
  // The bowl of strands, closing on the last ball.
  const strings = gold ? 16 : 22;
  for (let i = 0; i < strings; i++) strand(k, [[0.68 * R, 0.31 * H], [0.52 * R, 0.21 * H], [0.28 * R, 0.14 * H], [0.06 * R, 0.115 * H]], (360 * i) / strings);
  if (gold) around(b, 8, 0, [tagged("frame", bar(curveOf(mm([[0.05, 0.12], [0.45, 0.17], [0.7, 0.3], [0.62, 0.48], [0.4, 0.62], [0.2, 0.74], [0.07, 0.86]], R, H), 4), 0, [R * 0.014, R * 0.01], m, 7))]);
  for (let i = 0; i < 8; i++) strand(k, [[0.12 * R, 0.13 * H], [0.12 * R, 0.1 * H]], i * 45, H * 0.04);
  repeat(k, "crystal", "bac-ball", { shape: "sphere", r: R * 0.09, at: O, segments: 14, material: CUT }, vec3(0, 0, H * 0.06));
  strand(k, [[0, 0.115 * H], [0, 0.085 * H]], 0);
  addChain(b, H, chainMm, m, 7);
};

/** Black wire in one gesture: a bundle that opens at its head, long S arms, jet drops (46357). */
const blackScroll: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m = metalMaterial("#19181b");
  const jet: MaterialRef = { colour: "#121114", kind: "gloss", glass: "beads" };
  const k = kit(b, R, jet, 0.012);
  // The bundle.
  around(b, 10, 0, [tagged("column", bar(curveOf(mm([[0.03, 0.13], [0.16, 0.2], [0.17, 0.3], [0.09, 0.45], [0.055, 0.62], [0.06, 0.76], [0.13, 0.88], [0.22, 0.93], [0.27, 0.89], [0.24, 0.85]], R, H), 4), 0, [R * 0.011, R * 0.008], m, 6))]);
  around(b, 5, 18, [tagged("column", bar(curveOf(mm([[0.04, 0.7], [0.07, 0.86], [0.12, 0.97], [0.17, 0.985], [0.19, 0.95]], R, H), 4), 0, [R * 0.011, R * 0.008], m, 6))]);
  for (const [r, z] of [[0.065, 0.76], [0.055, 0.62], [0.16, 0.2]] as const) b.parts.push(tagged("column", torus(r * R, R * 0.014, vec3(0, 0, z * H), m, { segments: 28 })));
  b.parts.push(tagged("column", cyl(R * 0.012, H * 0.85, vec3(0, 0, H * 0.12), m, R * 0.012, 8)));
  for (const t of [
    { n: 8, turn: 0, r: 0.93, z: 0.39, line: [[0.05, 0.15], [0.2, 0.19], [0.42, 0.3], [0.62, 0.315], [0.82, 0.27], [0.96, 0.3], [0.93, 0.37]] as Line },
    { n: 4, turn: 22, r: 0.56, z: 0.52, line: [[0.08, 0.3], [0.2, 0.42], [0.36, 0.46], [0.5, 0.41], [0.6, 0.44], [0.56, 0.5]] as Line },
    { n: 3, turn: 50, r: 0.34, z: 0.7, line: [[0.05, 0.5], [0.13, 0.62], [0.24, 0.63], [0.34, 0.6], [0.37, 0.64], [0.34, 0.68]] as Line },
  ]) {
    const c = curveOf(mm(t.line, R, H), 4);
    const parts = [arm(t.line, R, H, [R * 0.014, R * 0.01], m, 7)];
    parts.push(tagged("arms", bar(curl(c[9][0], c[9][1] - R * 0.09, R * 0.1, 1.5, -5.5), 0, [R * 0.009, R * 0.006], m, 6)));
    parts.push(tagged("arms", bar(curl(c[14][0], c[14][1] + R * 0.09, R * 0.08, -1.5, 5.2), 0, [R * 0.009, R * 0.006], m, 6)));
    around(b, t.n, t.turn, parts);
    const pan = R * 0.075;
    for (let i = 0; i < t.n; i++) {
      const deg = (360 * i) / t.n + t.turn;
      const p = at3(t.r * R, deg, t.z * H);
      repeat(k, "bobeches", "jet-pan", turned([[0.15, -0.3], [0.3, -0.1], [0.9, 0.02], [1, 0.14], [0.9, 0.12], [0.2, 0.08]], pan, pan, O, m, 26), p);
      repeat(k, "candles", "jet-sleeve", cyl(pan * 0.27, H * 0.06, O, m, pan * 0.27, 12), p);
      flame(k, vec3(p.x, p.y, p.z + H * 0.06), H * 0.045, 0.6);
      for (let q = 0; q < 4; q++) {
        const d = at3(pan * 0.9, deg + q * 90, 0);
        bead(k, vec3(p.x + d.x, p.y + d.y, p.z - k.bead * 0.6), k.bead * 0.7);
        pear(k, vec3(p.x + d.x, p.y + d.y, p.z - k.bead * 1.4), H * 0.013, H * 0.028);
      }
      for (const j of t.n > 3 ? [8, 13, 18, 22] : [10, 16]) {
        const q = c[Math.min(j, c.length - 1)];
        strand(k, [[q[0], q[1] - R * 0.015], [q[0], q[1] - H * (0.045 + 0.02 * (j % 3))]], deg, H * 0.034);
      }
    }
  }
  for (let i = 0; i < 10; i++) {
    strand(k, [[0.27 * R, 0.89 * H], [0.27 * R, 0.85 * H]], i * 36, H * 0.03);
    strand(k, [[0.13 * R, 0.16 * H], [0.13 * R, (0.09 - 0.03 * (i % 2)) * H]], i * 36, H * 0.034);
  }
  strand(k, [[0, 0.12 * H], [0, 0.045 * H]], 0, H * 0.04);
  addChain(b, H, chainMm, m, 6);
};

/** Cream lacquer and gold in great open C arms, their ends in ribbed gold, green ceramic at the heart (16688). */
const greenCeramic: ShadeRecipe = (b, { R, H, chainMm, count }) => {
  const gold = metalMaterial("#c79a4c");
  const cream: MaterialRef = { colour: "#b59c76", kind: "gloss" };
  const green: MaterialRef = { colour: "#a9a548", kind: "gloss" };
  const silver = metalMaterial("#9d9c98");
  const leaf: MaterialRef = { ...gold, twoSided: true };
  const n = Math.max(6, count || 12);
  const outer = Math.round((n * 2) / 3);
  const k = kit(b, R);
  b.parts.push(tagged("column", cyl(R * 0.018, H * 0.8, vec3(0, 0, H * 0.12), gold, R * 0.018, 10)));
  column(b, [[0.02, 0.6], [0.065, 0.62], [0.1, 0.68], [0.105, 0.73], [0.075, 0.8], [0.045, 0.84], [0.04, 0.86]], R, H, green);
  column(b, [[0.03, 0.86], [0.06, 0.88], [0.15, 0.94], [0.17, 0.96]], R, H, green);
  column(b, [[0.17, 0.955], [0.2, 0.965], [0.205, 0.98], [0.15, 0.99], [0.05, 1]], R, H, gold, { count: 12, depthMm: R * 0.018 });
  column(b, [[0.02, 0.5], [0.075, 0.51], [0.085, 0.54], [0.075, 0.565], [0.03, 0.575]], R, H, green);
  column(b, [[0.03, 0.57], [0.15, 0.585], [0.16, 0.6], [0.05, 0.61]], R, H, gold, { count: 14, depthMm: R * 0.012 });
  column(b, [[0.03, 0.34], [0.16, 0.37], [0.19, 0.42], [0.15, 0.47], [0.05, 0.5]], R, H, gold, { count: 16, depthMm: R * 0.012 });
  column(b, [[0.02, 0.2], [0.06, 0.22], [0.065, 0.27], [0.05, 0.31], [0.02, 0.33]], R, H, green);
  column(b, [[0.004, 0.12], [0.02, 0.14], [0.012, 0.17], [0.025, 0.2]], R, H, gold);
  acanthus(b, R * 0.13, H * 0.45, 14, H * 0.1, R * 0.05, 52, leaf);
  acanthus(b, R * 0.13, H * 0.6, 10, H * 0.05, R * 0.04, 50, leaf);
  for (const t of [{ n: outer, turn: 0, r: 0.92, z: 0.5, s: 1 }, { n: n - outer, turn: 180 / outer, r: 0.52, z: 0.58, s: 0.62 }]) {
    const root = 0.4 + (1 - t.s) * 0.12;
    const line: Line = [[0.12, root], [0.12 + 0.13 * t.s, root + 0.06], [t.r * 0.5, root - 0.06 * t.s], [t.r * 0.66, root - 0.21 * t.s], [t.r * 0.84, root - 0.24 * t.s], [t.r * 0.98, root - 0.1 * t.s], [t.r, t.z - 0.07]];
    const c = curveOf(mm(line, R, H), 4);
    const w = R * 0.03 * (0.7 + t.s * 0.3);
    // The lacquered arm, a gold bead run down its back.
    const parts = [arm(line, R, H, [w, w * 0.95], cream, 10), tagged("arms", bar(c.slice(1).map(([q, z]) => [q, z + w * 0.98] as [number, number]), 0, [w * 0.24, w * 0.2], gold, 6))];
    // Its end: gold shells one over another.
    for (let j = c.length - 9; j < c.length - 1; j += 1) {
      const [p, q] = [c[j], c[j + 1]];
      const dir = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
      parts.push(armLeaf(p[0], p[1], dir - 46, w * 3.7, w * 1.15, 95, leaf));
      if (j % 2) parts.push(armLeaf(p[0], p[1], dir + 42, w * 2.6, w, -80, leaf));
    }
    parts.push(armLeaf(c[4][0], c[4][1] + w * 0.6, 40, w * 3.4, w * 1.1, -160, leaf), armLeaf(c[2][0], c[2][1], -40, w * 3, w, 150, leaf));
    around(b, t.n, t.turn, parts);
    const pan = R * 0.078;
    for (let i = 0; i < t.n; i++) {
      const p = at3(t.r * R, (360 * i) / t.n + t.turn, t.z * H);
      repeat(k, "bobeches", "green-ball", turned([[0.2, -1], [0.7, -0.92], [0.92, -0.66], [0.86, -0.4], [0.4, -0.25]], pan, pan * 0.8, O, green, 26), p);
      repeat(k, "bobeches", "green-pan", turned([[0.2, -0.24], [0.5, -0.12], [1, 0.02], [1.12, 0.18], [1.02, 0.16], [0.4, 0.06], [0.2, 0.1]], pan, pan, O, gold, 40, { count: 11, depthMm: pan * 0.12 }), p);
      repeat(k, "candles", "green-sleeve", cyl(pan * 0.24, H * 0.13, O, silver, pan * 0.24, 14), p);
      repeat(k, "candles", "green-sleeve-foot", turned([[0.4, 0], [0.42, 0.1], [0.26, 0.2], [0.24, 0.3]], pan, pan, O, gold, 14), p);
      flame(k, vec3(p.x, p.y, p.z + H * 0.13), H * 0.12, 0.7);
    }
  }
  addChain(b, H, chainMm, silver, 6);
};

/** A leaf forged of iron: lobed, hollow along its middle, its rib standing on it. */
function ironLeaf(r: number, z: number, dir: number, len: number, half: number, curlDeg: number, m: MaterialRef, piece: PartKey = "frame", faceDeg = 55): Part {
  let a = (dir * Math.PI) / 180;
  const n = 18;
  const face = (faceDeg * Math.PI) / 180;
  const rows: Vec3[][] = [];
  let p = { r, z };
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // Lobes with their points forward, each side its own; hollow either side of a rib that stands.
    const saw = (t * 5.5) % 1;
    const w = Math.max(0.5, half * (0.62 + 0.38 * Math.sin(Math.PI * saw ** 0.7)) * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) ** 0.65);
    rows.push([-1, -0.66, -0.3, 0, 0.3, 0.66, 1].map((u) => {
      const cup = w * (u === 0 ? 0.1 : -0.3 * Math.abs(u) + 0.55 * u * u);
      const flat = u * w;
      const [nr, nz] = [-Math.sin(a), Math.cos(a)];
      const inPlane = flat * Math.sin(face) + cup * Math.cos(face);
      return vec3(p.r + nr * inPlane, flat * Math.cos(face) - cup * Math.sin(face), p.z + nz * inPlane);
    }));
    a += ((curlDeg / n) * (0.3 + t * 1.4) * Math.PI) / 180;
    p = { r: p.r + (Math.cos(a) * len) / n, z: p.z + (Math.sin(a) * len) / n };
  }
  return tagged(piece, { shape: "sheet", facing: "own", rows, at: O, material: m } as Part);
}

/** A tall iron egg grown with leaves: S scrolls end in curls, three stages of candles on bundled stems (16684). */
const ironVine: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m: MaterialRef = metalMaterial("#694330");
  const leaf: MaterialRef = { ...metalMaterial("#865b40"), twoSided: true };
  const t1 = R * 0.03;
  const stem = (line: Line, a = t1, e = t1 * 0.55) => tagged("frame", bar(curveOf(mm(line, R, H), 5), 0, [a, e], m, 9));
  const leaves = (list: readonly (readonly [number, number, number, number, number, number, number?])[], piece: PartKey = "frame") => list.map(([r, z, d, l, w, c, f]) => ironLeaf(r * R, z * H, d, l * R * 1.12, w * R * 1.02, c, leaf, piece, f));
  // Three scrolls one over another, each an open S: the foot's, the great bow, the shoulder's.
  const parts = [
    stem([[0.05, 0.07], [0.14, 0.12], [0.32, 0.165], [0.55, 0.19], [0.71, 0.24], [0.73, 0.3], [0.6, 0.34], [0.45, 0.325], [0.42, 0.29], [0.5, 0.275], [0.53, 0.295]]),
    stem([[0.78, 0.39], [0.7, 0.375], [0.63, 0.355], [0.68, 0.33], [0.84, 0.35], [0.97, 0.42], [0.99, 0.5], [0.87, 0.58], [0.62, 0.645], [0.42, 0.7], [0.33, 0.77], [0.27, 0.85], [0.12, 0.9]], t1 * 1.1, t1 * 0.9),
    stem([[0.1, 0.9], [0.26, 0.885], [0.5, 0.855], [0.72, 0.795], [0.78, 0.745], [0.7, 0.705], [0.56, 0.705], [0.5, 0.735], [0.56, 0.762], [0.64, 0.75], [0.63, 0.735]]),
    stem([[0.5, 0.67], [0.56, 0.715], [0.68, 0.72], [0.75, 0.69], [0.72, 0.655], [0.6, 0.65], [0.56, 0.67], [0.61, 0.685], [0.65, 0.675]], t1 * 0.85, t1 * 0.5),
    stem([[0.1, 0.08], [0.3, 0.1], [0.44, 0.08], [0.42, 0.04], [0.28, 0.035], [0.25, 0.06], [0.33, 0.07]], t1 * 0.9, t1 * 0.5),
    stem([[0.12, 0.13], [0.34, 0.22], [0.5, 0.33], [0.55, 0.42]], t1 * 0.9, t1 * 0.5),
    ...leaves([[0.5, 0.18, 25, 0.34, 0.075, 30], [0.3, 0.16, 50, 0.24, 0.05, -30], [0.56, 0.37, 105, 0.62, 0.11, -35, 78], [0.92, 0.55, 118, 0.3, 0.085, -20], [0.56, 0.66, 140, 0.28, 0.08, -50], [0.5, 0.86, -20, 0.26, 0.075, 60], [0.66, 0.34, 150, 0.22, 0.05, 40], [0.36, 0.76, 100, 0.26, 0.07, 50]]),
  ];
  around(b, 6, 0, parts);
  // The knot at its head: small scrolls, over them leaves that stand up and nod over.
  around(b, 6, 30, [stem([[0.06, 0.88], [0.2, 0.92], [0.36, 0.935], [0.43, 0.9], [0.36, 0.875], [0.28, 0.89], [0.31, 0.905]], t1 * 0.8, t1 * 0.5), ...leaves([[0.08, 0.93, 62, 0.62, 0.12, -125, 40], [0.07, 0.9, 30, 0.42, 0.09, -60, 50]], "crown")]);
  column(b, [[0.004, 0], [0.05, 0.01], [0.03, 0.022], [0.12, 0.035], [0.16, 0.055], [0.15, 0.065], [0.09, 0.07], [0.1, 0.095]], R, H, m);
  column(b, [[0.05, 0.8], [0.09, 0.83], [0.06, 0.85], [0.1, 0.875], [0.11, 0.89], [0.06, 0.91], [0.07, 0.94], [0.05, 0.97], [0.02, 0.985], [0.012, 1]], R, H, m);
  around(b, 5, 0, [tagged("column", bar(curveOf(mm([[0.06, 0.07], [0.15, 0.17], [0.12, 0.28], [0.08, 0.42], [0.06, 0.62], [0.05, 0.83]], R, H), 4), 0, [t1 * 0.8, t1 * 0.7], m, 8))]);
  const k = kit(b, R);
  for (const [n, turn, r, z] of [[3, 30, 0.2, 0.655], [6, 0, 0.45, 0.47], [3, 20, 0.36, 0.23]] as const) {
    around(b, n, turn, [arm([[0.06, z - 0.1], [r * 0.5, z - 0.085], [r * 0.95, z - 0.065], [r, z]], R, H, [t1 * 0.85, t1 * 0.7], m, 8)]);
    for (let i = 0; i < n; i++) {
      const p = at3(r * R, (360 * i) / n + turn, z * H);
      const pan = R * 0.155;
      repeat(k, "bobeches", "vine-pan", turned(curveOf([[0.2, -0.75], [0.42, -0.6], [0.3, -0.45], [0.5, -0.2], [1, -0.02], [1.06, 0.06], [0.9, 0.1], [0.5, 0.14], [0.62, 0.32], [0.4, 0.44]], 3), pan, pan, O, m, 26), p);
      repeat(k, "candles", "vine-sleeve", cyl(pan * 0.3, H * 0.055, O, m, pan * 0.27, 14), p);
      flame(k, vec3(p.x, p.y, p.z + H * 0.055), H * 0.078, 1);
    }
  }
  addChain(b, H, chainMm, m, 6);
};

/** Two iron rings: filament lamps stand on them, clear jars hang through them over a lamp of their own (42313). */
const aquarium: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m: MaterialRef = { colour: "#2b211b", kind: "gloss", shine: "satin" };
  const jar: MaterialRef = { colour: "#e8a860", kind: "glass", opacity: 0.3, thin: true, glass: "clear-wall" };
  const k = kit(b, R);
  const flat = (r: number, z: number) => b.parts.push(tagged("frame", lathe([{ r: r - R * 0.05, z: -5 }, { r: r + R * 0.05, z: -5 }, { r: r + R * 0.05, z: 5 }, { r: r - R * 0.05, z: 5 }, { r: r - R * 0.05, z: -5 }], vec3(0, 0, z), m, { segments: 64 })));
  const jarR = R * 0.165;
  const jarH = H * 0.32;
  const jarLine = curveOf([[0.05, 0], [0.55, 0.02], [0.86, 0.12], [0.95, 0.35], [0.98, 0.7], [1, 0.95], [1.06, 1]], 3);
  for (const [r, z, lamps, jars, turn] of [[0.93, 0.33, 9, 5, 0], [0.56, 0.62, 5, 4, 30]] as const) {
    flat(r * R, z * H);
    for (let i = 0; i < lamps; i++) {
      const p = at3(r * R, (360 * i) / lamps + turn, z * H);
      repeat(k, "frame", "aq-cup", turned([[1, 0], [1, 0.3], [0.8, 0.4], [0.8, 1], [0.6, 1.05]], R * 0.045, H * 0.07, O, m, 16), p);
      standingEdison(b, vec3(p.x, p.y, p.z + H * 0.072), R * 0.058);
    }
    for (let i = 0; i < jars; i++) {
      const deg = (360 * (i + 0.5)) / jars + turn;
      const p = at3((r - 0.04) * R - jarR * 0.4, deg, z * H);
      repeat(k, "globes", "aq-jar", turned(jarLine, jarR, jarH, O, jar, 28), vec3(p.x, p.y, p.z - jarH * 0.96));
      repeat(k, "frame", "aq-collar", torus(jarR * 1.06, 4, O, m, { segments: 32 }), p);
      b.parts.push(tagged("frame", rod(vec3(p.x, p.y, p.z + H * 0.03), at3(r * R, deg, z * H), 4, m, 6)));
      addEdisonBulb(b, p.x, p.y, p.z + H * 0.03, R * 0.055, m);
    }
  }
  // Stays: from the head over and down into each ring, and hoops of wire under the lower one.
  around(b, 6, 15, [tagged("frame", bar(curveOf(mm([[0.03, 0.93], [0.1, 0.97], [0.2, 0.93], [0.3, 0.82], [0.34, 0.7], [0.5, 0.625]], R, H), 4), 0, [R * 0.014, R * 0.012], m, 7)), tagged("frame", bar(curveOf(mm([[0.52, 0.62], [0.56, 0.5], [0.66, 0.4], [0.9, 0.335]], R, H), 4), 0, [R * 0.012, R * 0.012], m, 7))]);
  around(b, 5, 0, [tagged("frame", bar(curveOf(mm([[0.95, 0.33], [0.88, 0.2], [0.68, 0.12], [0.5, 0.18], [0.4, 0.33]], R, H), 4), 0, [R * 0.01, R * 0.01], m, 6))]);
  column(b, [[0.01, 0.9], [0.06, 0.905], [0.07, 0.94], [0.04, 0.97], [0.05, 0.985], [0.02, 1]], R, H, m);
  b.parts.push(tagged("frame", cyl(R * 0.014, H * 0.66, vec3(0, 0, H * 0.26), m, R * 0.014, 8)));
  for (let i = 0; i < 4; i++) b.parts.push(tagged("frame", rod(vec3(0, 0, H * 0.34), at3(R * 0.9, i * 90, H * 0.33), 5, m, 6)));
  addChain(b, H, chainMm, m, 7);
};
/** A filament lamp standing up in its cup. */
function standingEdison(b: ItemBuild, at: Vec3, r: number): void {
  const glass: MaterialRef = { colour: "#ffb258", kind: "glass", opacity: 0.34, glass: "bulb", noShadow: true };
  const wire: MaterialRef = { colour: "#ff9a3c", kind: "emissive" };
  const h = r * 2.6;
  const line = curveOf([[0.42, 0], [0.5, 0.08], [0.86, 0.34], [1, 0.6], [0.86, 0.84], [0.4, 0.98], [0.02, 1]], 3);
  const threads = [0, 1, 2, 3].map((i) => tagged("bulb", tubePart([at3(r * 0.12, i * 90, h * 0.18), at3(r * 0.3, i * 90 + 20, h * 0.5), at3(r * 0.16, i * 90 + 40, h * 0.8)], Math.max(1.4, r * 0.045), O, wire, { radialSegments: 5, tubularSegments: 5 })));
  for (const [parts, material] of [[[tagged("bulb", turned(line, r, h, O, glass, 14))], glass], [threads, wire]] as const) b.instanced.push({ key: `armed:edison:${Math.round(r)}:${material.kind}`, parts: [...parts], material, tag: { type: "item" }, fine: true, at: { at, rotationDeg: 0 } });
  b.emitters.push({ at: vec3(at.x, at.y, at.z + h * 0.5), radiusMm: r * 2, colour: ENVELOPE.bulb, strength: 0.5 });
}

/** Three rings on cables, the least on top, small bare lamps hung close under each (46356). */
const orbit: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m = metalMaterial("#2c211b");
  const glass: MaterialRef = { colour: "#ffd9a0", kind: "lit" };
  for (const [r, z, n] of [[0.985, 0.2, 54], [0.69, 0.37, 36], [0.4, 0.52, 22]] as const) {
    b.parts.push(tagged("frame", lathe([{ r: r * R - 9, z: -13 }, { r: r * R + 9, z: -13 }, { r: r * R + 9, z: 13 }, { r: r * R - 9, z: 13 }, { r: r * R - 9, z: -13 }], vec3(0, 0, z * H), m, { segments: 80 })));
    for (let i = 0; i < n; i++) {
      const at = at3(r * R, (360 * i) / n, z * H);
      b.instanced.push({ key: `${WIRE_KEY}orbit-socket`, parts: [tagged("frame", cyl(10, 40, vec3(0, 0, -52), m, 8, 8))], material: m, tag: { type: "item" }, castShadow: false, fine: true, at: { at, rotationDeg: 0 } });
      b.instanced.push({ key: "armed:orbit-lamp", parts: [tagged("bulb", turned(curveOf([[0.02, 0], [0.5, 0.05], [0.95, 0.3], [0.9, 0.55], [0.5, 0.85], [0.42, 1]], 2), 21, 58, vec3(0, 0, -108), glass, 12))], material: glass, tag: { type: "item" }, fine: true, at: { at, rotationDeg: 0 } });
      if (i % 6 === 0) b.emitters.push({ at: vec3(at.x, at.y, at.z - 80), radiusMm: 60, colour: ENVELOPE.bulb, strength: 0.5 });
    }
  }
  for (let i = 0; i < 6; i++) {
    b.parts.push(tagged("frame", rod(at3(R * 0.4, i * 60, H * 0.525), vec3(0, 0, H * 0.96), 3.5, m, 6)));
    b.parts.push(tagged("frame", rod(at3(R * 0.69, i * 60 + 15, H * 0.37), vec3(0, 0, H * 0.96), 3, m, 6)));
    if (i % 2) b.parts.push(tagged("frame", rod(at3(R * 0.98, i * 60 + 30, H * 0.2), vec3(0, 0, H * 0.96), 3, m, 6)));
  }
  column(b, [[0.004, 0.94], [0.02, 0.945], [0.024, 0.97], [0.012, 0.99], [0.012, 1]], R, H, m);
  b.parts.push(tagged("frame", cyl(4, H * 0.8, vec3(0, 0, H * 0.14), m, 4, 6)));
  addChain(b, H, chainMm, m, 6);
};

/** A flat black hoop on four rods, a brass elbow at each lamp and a ringed lens stood before it (34923). */
const lensHoop: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m = { ...metalMaterial("#24262a"), shine: "satin" as const };
  const brass = metalMaterial("#a5792f");
  const n = 12;
  const r = R * 0.87;
  const z = H * 0.15;
  b.parts.push(tagged("frame", lathe([{ r: r - 5, z: -H * 0.045 }, { r: r + 5, z: -H * 0.045 }, { r: r + 5, z: H * 0.045 }, { r: r - 5, z: H * 0.045 }, { r: r - 5, z: -H * 0.045 }], vec3(0, 0, z), m, { segments: 72 })));
  const lens = R * 0.155;
  const zl = z + H * 0.3;
  const x = R * 0.965;
  const glass: MaterialRef = { colour: "#f2f6f7", kind: "glass", opacity: 0.22, thin: true };
  // The lens: pressed in rings, face outward.
  const ringed: { r: number; z: number }[] = [];
  for (let i = 0; i <= 28; i++) ringed.push({ r: 0.5 + (lens * i) / 28, z: 5 + (i % 4 < 2 ? 4 : 0) + (1 - i / 28) * 5 });
  const stood = (p: { r: number; z: number }[], material: MaterialRef, piece: PartKey): Part => {
    // A turned plate stood on edge: its axis points along x.
    const rows = p.map((q) => Array.from({ length: 37 }, (_, i) => {
      const a = (i / 36) * 2 * Math.PI;
      return vec3(x + q.z, q.r * Math.cos(a), zl + q.r * Math.sin(a));
    }));
    return tagged(piece, { shape: "sheet", facing: "own", rows, at: O, material } as Part);
  };
  const rings = [0.24, 0.42, 0.6, 0.78].map((q) => stood([-1, 0, 1, 0, -1].map((u, i) => ({ r: lens * q + u * 1.6, z: 11 + (i < 3 ? 0 : -1.4) + (u === 0 ? (i < 3 ? 1.4 : 0) : 0) })), { colour: "#aebcbd", kind: "gloss" }, "globes"));
  const holder = Array.from({ length: 15 }, (_, i) => {
    const a = Math.PI + (i / 14) * Math.PI;
    return vec3(x + 7, Math.cos(a) * (lens + 3), zl + Math.sin(a) * (lens + 3));
  });
  const parts: Part[] = [stood(ringed, glass, "globes"), ...rings, tagged("frame", tubePart(holder, 5, O, m, { radialSegments: 7 })), tagged("frame", tubePart([vec3(x + 7, 0, zl - lens - 3), vec3(x + 7, 0, z), vec3(x - R * 0.02, 0, z - H * 0.02), vec3(r, 0, z - H * 0.02)], 6, O, brass, { radialSegments: 8 }))];
  parts.push(tagged("frame", { shape: "sphere", r: 11, at: vec3(x + 7, 0, z - H * 0.01), segments: 12, material: brass }), tagged("frame", { shape: "sphere", r: 11, at: vec3(r + 8, 0, z - H * 0.02), segments: 12, material: brass }));
  parts.push(tagged("bobeches", turned([[0.5, 0], [0.9, 0.04], [0.9, 0.3], [1, 0.32], [1, 0.44], [0.9, 0.46], [0.9, 0.7], [1, 0.72], [1, 0.95], [0.8, 1], [0.3, 1]], R * 0.045, H * 0.17, vec3(r + R * 0.03, 0, z), brass, 20)));
  around(b, n, 15, parts);
  const k = kit(b, R);
  for (let i = 0; i < n; i++) {
    const p = at3(r + R * 0.03, (360 * i) / n + 15, z + H * 0.17);
    flame(k, p, H * 0.16, 0.5);
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 90 + 45;
    b.parts.push(tagged("frame", rod(at3(r * 0.98, a, z + H * 0.03), at3(R * 0.11, a, H * 0.9), 6, m, 8)));
    b.parts.push(tagged("frame", { shape: "sphere", r: 13, at: at3(R * 0.11, a, H * 0.9), segments: 12, material: brass }));
    b.parts.push(tagged("frame", rod(at3(R * 0.11, a, H * 0.9), at3(R * 0.05, a, H * 0.92), 7, brass, 8)));
  }
  column(b, [[0.004, 0.87], [0.02, 0.88], [0.06, 0.89], [0.062, 0.945], [0.02, 0.95], [0.012, 0.97]], R, H, m);
  b.parts.push(tagged("frame", torus(R * 0.045, 4, vec3(0, 0, H * 0.985), m, { tiltDeg: 90, segments: 20 })));
  addChain(b, H, chainMm, BLACK_M, 7);
};

const GLASS_WHITE: MaterialRef = { colour: "#e2dad6", kind: "gloss" };
export const ARM_CHANDELIERS: Record<string, ShadeRecipe> = {
  "arm-chandelier/rings-white": ringsOfShades([[1, 0.12, 24], [0.68, 0.43, 16], [0.4, 0.7, 10]], true),
  "arm-chandelier/rings-black": ringsOfShades([[1, 0.1, 18], [0.79, 0.46, 12]], false),
  "arm-chandelier/pleated": pleatedShades,
  "arm-chandelier/white-scroll": scrolledWhite({ thick: 0.0165, glass: WHITE, tiers: [
    { n: 5, turn: 0, r: 0.91, z: 0.43, from: 0.31, dip: 0.02, rise: 0.06 },
    { n: 5, turn: 36, r: 0.7, z: 0.51, from: 0.35, dip: 0, rise: 0.07 },
    { n: 5, turn: 18, r: 0.44, z: 0.64, from: 0.47, dip: -0.02, rise: 0.05 },
  ] }),
  "arm-chandelier/flame-shades": scrolledWhite({ thick: 0.019, shades: true, glass: GLASS_WHITE, tiers: [
    { n: 9, turn: 0, r: 0.91, z: 0.5, from: 0.37, dip: 0.035, rise: 0.06 },
    { n: 9, turn: 20, r: 0.74, z: 0.59, from: 0.41, dip: 0.02, rise: 0.08 },
    { n: 6, turn: 10, r: 0.52, z: 0.67, from: 0.46, dip: -0.02, rise: 0.1 },
  ] }),
  "arm-chandelier/rococo-gold": rococoGold,
  "arm-chandelier/baccarat": baccarat(false),
  "arm-chandelier/baccarat-gold": baccarat(true),
  "arm-chandelier/black-scroll": blackScroll,
  "arm-chandelier/green-ceramic": greenCeramic,
  "scroll-leaf-cage/": ironVine,
  "architect-spider/aquarium": aquarium,
  "orbit-bulbs/": orbit,
  "lens-hoop/": lensHoop,
};
