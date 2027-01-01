// LANTERNS: sheet metal cut in a motif with the light behind it, stained glass in lead, ship's and castle lanterns.
// Each in the outline of its own photo; the motifs are finishes any item can wear (lib/catalog/finish.ts CraftPattern).
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import type { OpenworkMotif } from "@/lib/catalog/finish";
import type { ItemBuild } from "./collect";
import { curtain, curved, studded, WIRE_KEY, wires, type Point2 } from "./crystal-skin";
import { hashOf } from "./part-forms";
import { octagonBead, pearDrop, roundBead } from "./gems";
import { crystalMaterial, ENVELOPE, metalMaterial } from "./materials";
import { fittedPart } from "./pattern";
import { addChain, addEdisonBulb, BLACK_M, CHROME_M, CLEAR_GLASS, CRYSTAL, cyl, GOLD_M, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
import { outline, petal, radiusAt, type ShadeRecipe } from "./woven-shades";
import { type MaterialRef, type Part, tagged, vec3, type Vec3 } from "./types";

const ORIGIN = vec3(0, 0, 0);
const glowAt = (b: ItemBuild, z: number, r: number, strength = 1) => b.emitters.push({ at: vec3(0, 0, z), radiusMm: r, colour: ENVELOPE.bulb, strength });
const turnedPart = (piece: string, line: readonly Point2[], m: MaterialRef, at: Vec3 = ORIGIN, segments = 56): Part => fittedPart(tagged(piece, lathe([...line], at, m, { segments })));
/** A stretch of an outline between two heights, mm, its two ends exactly there. */
const between = (line: readonly Point2[], z0: number, z1: number): Point2[] => [{ r: radiusAt(line, z0), z: z0 }, ...line.filter((p) => p.z > z0 + 0.5 && p.z < z1 - 0.5), { r: radiusAt(line, z1), z: z1 }];

/** Sheet metal cut in a motif, the light shining through it. */
export const cutMetal = (m: MaterialRef, motif: OpenworkMotif, sizeMm: number, glow = "#ffc06a"): MaterialRef => ({ ...m, shine: "satin", twoSided: true, pattern: { kind: "openwork", motif, sizeMm, glow } });
const core = (b: ItemBuild, r: number, z: number) => {
  b.parts.push(tagged("bulb", sphere(r, vec3(0, 0, z), { colour: "#ffd490", kind: "emissive" }, 16)));
};

/** A capsule of aged brass (34960): its middle a wide band of paisleys between two plain seams, a dome of leaves
 *  over it, a bowl of paisleys under it, a fluted cup and a bud at the very bottom. */
const capsule: ShadeRecipe = (b, { R, H, chainMm }) => {
  const brass = metalMaterial("#7a5432");
  const line = outline([[0.26, 0.155], [0.7, 0.21], [0.94, 0.3], [1, 0.38], [1, 0.58], [1, 0.78], [0.95, 0.86], [0.74, 0.935], [0.34, 0.98], [0.05, 0.995]], R, H);
  b.parts.push(turnedPart("globes", between(line, H * 0.155, H * 0.385), cutMetal(brass, "paisley", R * 1.05)));
  b.parts.push(turnedPart("globes", between(line, H * 0.42, H * 0.775), cutMetal(brass, "paisley", R * 1.57)));
  b.parts.push(turnedPart("globes", between(line, H * 0.8, H * 0.995), cutMetal(brass, "leaves", R * 0.8)));
  b.parts.push(turnedPart("frame", [[1.0, 0.38], [1.035, 0.387], [1.02, 0.396], [1.02, 0.412], [1.035, 0.42], [1.0, 0.427]].map(([r, z]) => ({ r: r * R, z: z * H })), brass));
  b.parts.push(turnedPart("frame", [[1.0, 0.77], [1.03, 0.776], [1.015, 0.785], [1.015, 0.805], [1.0, 0.812]].map(([r, z]) => ({ r: r * R, z: z * H })), brass));
  // The fluted cup and the bud.
  b.parts.push(tagged("frame", lathe(outline([[0.08, 0.095], [0.16, 0.115], [0.22, 0.14], [0.36, 0.17]], R, H, 4), ORIGIN, brass, { segments: 32, relief: { kind: "fluted", count: 14, depthMm: R * 0.03 } })));
  b.parts.push(tagged("frame", lathe(outline([[0.01, 0], [0.07, 0.02], [0.115, 0.05], [0.1, 0.075], [0.05, 0.09], [0.09, 0.1]], R, H, 4), ORIGIN, brass, { segments: 24 })));
  b.parts.push(tagged("frame", torus(R * 0.1, 3.5, vec3(0, 0, H * 1.0 + R * 0.08), brass, { tiltDeg: 90, segments: 20 })));
  core(b, R * 0.2, H * 0.56);
  glowAt(b, H * 0.56, R * 1.4, 1.1);
  addChain(b, H + R * 0.16, chainMm, brass, 5);
};

/** A jug hung by its mouth (34961): a flared funnel, a globe in crossing ogees, a pointed cone, all in fine dots. */
const jug: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m = metalMaterial("#535057");
  const glow = "#ffd0a8";
  const globe = outline([[0.44, 0.27], [0.78, 0.33], [0.97, 0.43], [1, 0.52], [0.93, 0.62], [0.7, 0.71], [0.4, 0.76]], R, H);
  const funnel = outline([[0.4, 0.76], [0.38, 0.8], [0.46, 0.87], [0.66, 0.94], [0.97, 1]], R, H);
  const cone = outline([[0.03, 0.03], [0.14, 0.07], [0.3, 0.14], [0.48, 0.21]], R, H);
  b.parts.push(turnedPart("globes", globe, cutMetal(m, "ogee", (R * 2 * Math.PI) / 5, glow)));
  b.parts.push(turnedPart("globes", funnel, cutMetal(m, "dots", R * 0.42, glow)));
  b.parts.push(turnedPart("globes", cone, cutMetal(m, "dots", R * 0.36, glow)));
  for (const [r, z, t] of [[0.5, 0.215, 0.03], [0.52, 0.24, 0.045], [0.47, 0.268, 0.03], [0.41, 0.76, 0.03], [0.97, 1, 0.014]] as const) b.parts.push(tagged("frame", torus(R * r, R * t, vec3(0, 0, H * z), m, { segments: 40 })));
  b.parts.push(tagged("frame", sphere(R * 0.055, vec3(0, 0, H * 0.02), m, 12)));
  for (let i = 0; i < 10; i++) {
    const p = polar(R * 1.0, i * 36 + 18);
    b.instanced.push(roundBead(R * 0.045, { at: vec3(p.x, p.y, H * 0.52), material: { ...crystalMaterial("#c61f2e"), glass: "beads" }, piece: "crystal" }));
  }
  core(b, R * 0.22, H * 0.52);
  glowAt(b, H * 0.52, R * 1.3, 1);
  b.parts.push(tagged("chain", cyl(3, H * 0.24, vec3(0, 0, H * 0.76), BLACK_M, 3, 6)));
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** An onion open below (34954): black sheet cut in paisleys, gold inside. */
const arabesque: ShadeRecipe = (b, { R, H, chainMm }) => {
  const line = outline([[0.8, 0], [0.94, 0.13], [1, 0.32], [0.95, 0.54], [0.78, 0.74], [0.5, 0.89], [0.22, 0.97], [0.08, 1]], R, H);
  const size = (2 * Math.PI * R) / 5;
  b.parts.push(turnedPart("globes", line, { ...cutMetal(BLACK_M, "paisley", size, "#ffab58"), side: "front", twoSided: undefined }));
  b.parts.push(turnedPart("shade.inside", line, { ...cutMetal(metalMaterial("#d99a4a"), "paisley", size, "#ffab58"), side: "back", twoSided: undefined }));
  b.parts.push(tagged("frame", torus(R * 0.8, 4, vec3(0, 0, 1), BLACK_M, { segments: 48 })));
  b.parts.push(tagged("frame", lathe([{ r: R * 0.12, z: 0 }, { r: R * 0.1, z: H * 0.05 }, { r: 5, z: H * 0.08 }], vec3(0, 0, H * 0.98), BLACK_M, { segments: 24 })));
  b.parts.push(tagged("frame", cyl(R * 0.12, H * 0.24, vec3(0, 0, H * 0.72), BLACK_M, R * 0.1, 16)));
  core(b, R * 0.26, H * 0.5);
  glowAt(b, H * 0.5, R * 1.4, 1.2);
  addChain(b, H * 1.05, chainMm, BLACK_M, 4);
};

/** A flat gold egg set all over with cut stones, and a cup of glass drops hung out of its foot (15628). */
const jewelledEgg: ShadeRecipe = (b, { R, H, chainMm }) => {
  const body = outline([[0.46, 0], [0.8, 0.12], [0.98, 0.34], [1, 0.52], [0.88, 0.76], [0.55, 0.94], [0.22, 1]], R, H * 0.62);
  const at = vec3(0, 0, H * 0.38);
  b.parts.push(tagged("bulb", lathe(body.map((p) => ({ r: p.r * 0.9, z: p.z })), at, { colour: "#e9a24a", kind: "lit" }, { segments: 28 })));
  studded(b, body, at, { round: 44, crystal: { ...crystalMaterial("#ffdf9e"), opacity: 0.9 }, wire: GOLD_M, wireMm: R * 0.008, fill: 0.9 });
  for (const [r, z, t] of [[0.47, 0, 0.032], [0.4, -0.03, 0.02], [0.24, 0.62, 0.03]] as const) b.parts.push(tagged("frame", torus(R * r, R * t, vec3(0, 0, H * (0.38 + z)), GOLD_M, { segments: 40 })));
  for (const [r, len] of [[0.43, 0.23], [0.32, 0.29], [0.2, 0.33], [0.08, 0.35]] as const) curtain(b, { r: R * r, z: H * 0.38, lenMm: H * len, widthMm: R * 0.05, hang: "beads", material: CRYSTAL, ragged: 0.06 });
  const jewels = ["#fff3dc", "#e69a28", "#2d8a4e", "#c82432"];
  for (let i = 0; i < 26; i++) {
    const p = polar(R * 0.45, (i * 360) / 26);
    b.instanced.push(pearDrop(R * 0.055, R * 0.15, { at: vec3(p.x, p.y, H * 0.17), material: { ...crystalMaterial(jewels[i % 4]), opacity: 0.95 }, piece: "crystal" }));
  }
  glowAt(b, H * 0.6, R * 1.2, 1.3);
  addChain(b, H, chainMm, GOLD_M, 6);
};

/** Beads in amber and red under a rim, a drop at the end of each string. */
function beadFringe(b: ItemBuild, x: number, y: number, r: number, z: number, len: number, bead: number): void {
  const n = Math.max(8, Math.round((2 * Math.PI * r) / (bead * 1.7)));
  const m = [crystalMaterial("#a52a1c"), crystalMaterial("#d9772a"), crystalMaterial("#7d1420")].map((c) => ({ ...c, opacity: 0.95 }));
  for (let i = 0; i < n; i++) {
    const p = polar(r, (i * 360) / n);
    const k = Math.max(2, Math.floor((len * (i % 2 ? 0.72 : 0.9)) / bead));
    for (let j = 0; j < k; j++) b.instanced.push(roundBead(bead * 0.42, { at: vec3(Math.round((x + p.x) * 10) / 10, Math.round((y + p.y) * 10) / 10, z - (j + 0.5) * bead), material: m[(i + j) % 3], piece: "crystal" }));
    b.instanced.push(pearDrop(bead * 0.95, bead * 1.7, { at: vec3(x + p.x, y + p.y, z - k * bead), material: m[i % 2], piece: "crystal" }));
  }
}

/** Two pierced crowns and seven bells of gold cut in moons and stars (15630): three, three and one. */
const bellTotem: ShadeRecipe = (b, { R, H, chainMm }) => {
  const gold = metalMaterial("#cf9f3c");
  const gallery = (r: number, z: number, h: number) => {
    b.parts.push(turnedPart("crown", [{ r, z: 0 }, { r: r * 1.03, z: h * 0.5 }, { r: r * 1.0, z: h }], cutMetal(gold, "fret", h * 0.98, "#6a4714"), vec3(0, 0, z), 40));
    for (const q of [z, z + h]) b.parts.push(tagged("crown", torus(r * 1.02, h * 0.06, vec3(0, 0, q), gold, { segments: 40 })));
    for (let i = 0; i < 16; i++) {
      const p = polar(r * 1.02, i * 22.5);
      b.instanced.push(octagonBead(h * 0.12, { at: vec3(p.x, p.y, z + h * 1.1), material: gold, piece: "frame" }));
    }
  };
  gallery(R * 0.54, H * 0.83, H * 0.075);
  beadFringe(b, 0, 0, R * 0.52, H * 0.83, H * 0.04, R * 0.05);
  b.parts.push(turnedPart("crown", [{ r: R * 0.68, z: 0 }, { r: R * 0.86, z: H * 0.006 }, { r: R, z: H * 0.02 }, { r: R * 0.99, z: H * 0.028 }, { r: R * 0.8, z: H * 0.018 }], cutMetal(gold, "fret", R * 0.35, "#6a4714"), vec3(0, 0, H * 0.755), 48));
  gallery(R * 0.7, H * 0.69, H * 0.065);
  beadFringe(b, 0, 0, R * 0.68, H * 0.69, H * 0.045, R * 0.055);
  const bellH = H * 0.115;
  const bellR = R * 0.4;
  const bell = (x: number, y: number, z: number, from: number) => {
    const line = outline([[1.02, 0], [0.9, 0.08], [0.82, 0.3], [0.78, 0.62], [0.68, 0.84], [0.42, 0.96], [0.12, 1]], bellR, bellH, 5);
    b.parts.push(turnedPart("globes", line, cutMetal(gold, "stars", (2 * Math.PI * bellR) / 3, "#ffd98a"), vec3(x, y, z), 36));
    for (const [r, q] of [[1.03, 0], [0.84, 0.24], [0.74, 0.76]] as const) b.parts.push(tagged("frame", torus(bellR * r, bellR * 0.035, vec3(x, y, z + bellH * q), gold, { segments: 32 })));
    beadFringe(b, x, y, bellR * 0.98, z, bellH * 0.42, R * 0.055);
    b.parts.push(tagged("bulb", sphere(bellR * 0.3, vec3(x, y, z + bellH * 0.4), { colour: "#ffe0a0", kind: "emissive" }, 12)));
    b.parts.push(tagged("chain", cyl(R * 0.014, from - z - bellH, vec3(x, y, z + bellH), gold, R * 0.014, 6)));
    b.emitters.push({ at: vec3(x, y, z + bellH * 0.4), radiusMm: bellR * 1.6, colour: ENVELOPE.bulb, strength: 0.5 });
  };
  for (const [i, a] of [90, 210, 330].entries()) {
    const p = polar(R * 0.58, a);
    bell(p.x, p.y, H * (0.5 + (i === 0 ? 0.01 : 0)), H * 0.7);
    const q = polar(R * 0.55, a + 60);
    bell(q.x, q.y, H * 0.27, H * 0.7);
  }
  bell(0, 0, H * 0.06, H * 0.76);
  for (let i = 0; i < 3; i++) {
    const p = polar(R * 0.5, i * 120 + 30);
    b.parts.push(tagged("chain", tubePart([vec3(p.x, p.y, H * 0.9), vec3(p.x * 0.4, p.y * 0.4, H * 0.985)], 4, ORIGIN, gold)));
  }
  b.parts.push(tagged("crown", lathe([{ r: R * 0.24, z: 0 }, { r: R * 0.22, z: H * 0.012 }, { r: 6, z: H * 0.022 }], vec3(0, 0, H * 0.978), gold, { segments: 24 })));
  addChain(b, H, chainMm, gold, 6);
};

const LEAD: MaterialRef = metalMaterial("#3a2b24");
const RUST: MaterialRef = metalMaterial("#5a2f22");
const glassOf = (sizeMm: number, colours: readonly string[], tiles = false): MaterialRef => ({ colour: "#f3e2b8", kind: "gloss", twoSided: true, pattern: { kind: "vitrage", sizeMm, colours: [...colours], ...(tiles ? { tiles: true as const } : {}) } });
const CREAM = ["#f1dfac", "#f8edcc", "#e7c988", "#b3202c", "#6f8a4a"];
const HONEY = ["#e9b765", "#f3d08c", "#d9952f", "#b3202c", "#6f8a4a"];
const LILY = ["#f0c27a", "#fbf4e4", "#cf8a26", "#b3202c", "#8a9a5a"];

/** One stained-glass drop, `r` × `h`, its foot at `at` (Sami 15631, read off its photo): a long neck and a cone of
 *  cream panes with a flowered band between them, a scalloped iron rim set with red stones, a flowered bowl. */
function tiffanyDrop(b: ItemBuild, at: Vec3, r: number, h: number): void {
  const line = outline([[0.06, 0.02], [0.4, 0.055], [0.72, 0.13], [0.92, 0.23], [0.99, 0.335], [0.93, 0.385], [0.76, 0.48], [0.58, 0.58], [0.43, 0.67], [0.3, 0.77], [0.2, 0.88], [0.155, 1]], r, h);
  const round = 2 * Math.PI * r;
  const part = (z0: number, z1: number, m: MaterialRef) => b.parts.push(turnedPart("globes", between(line, z0 * h, z1 * h), m, at, 48));
  part(0.02, 0.1, glassOf(round / 6, HONEY, true));
  part(0.1, 0.335, glassOf(round / 6, LILY));
  part(0.375, 0.58, glassOf(round / 7, CREAM, true));
  part(0.58, 0.72, glassOf(round / 6, [CREAM[0], "#ffffff", "#e0b04e", "#b3202c", "#7d6a9a"]));
  part(0.72, 1, glassOf(round / 3.5, CREAM, true));
  const belt = (z: number, mm: number) => b.parts.push(tagged("frame", torus(radiusAt(line, z * h) + 1, mm, vec3(at.x, at.y, at.z + z * h), LEAD, { segments: 48 })));
  for (const z of [0.1, 0.58, 0.72]) belt(z, r * 0.012);
  // The rim: an iron band whose top stands in scallops, a red stone at each point.
  const n = 8;
  const rim = r * 1.03;
  const ring = Array.from({ length: 97 }, (_, i) => polar(rim, (i * 360) / 96));
  b.parts.push(tagged("frame", { shape: "ribbon", path: ring, h: h * 0.034, at: vec3(at.x, at.y, at.z + h * 0.345), scallop: { count: n, depthMm: h * 0.018, level: true }, material: { ...LEAD, twoSided: true } } as Part));
  belt(0.375, r * 0.016);
  for (let i = 0; i < n; i++) {
    const a = (i * 360) / n;
    const [p, q] = [polar(rim * 1.015, a), polar(rim, a + 180 / n)];
    b.instanced.push(roundBead(r * 0.05, { at: vec3(at.x + p.x, at.y + p.y, at.z + h * 0.372), material: { ...crystalMaterial("#b3121f"), opacity: 0.95 }, piece: "crystal" }));
    b.instanced.push({ key: `${WIRE_KEY}tiffany-ring-${Math.round(r)}`, parts: [tagged("frame", torus(r * 0.058, r * 0.012, ORIGIN, LEAD, { tiltDeg: 90, segments: 14 }))], material: LEAD, tag: { type: "item" }, castShadow: false, fine: true, at: { at: vec3(at.x + p.x, at.y + p.y, at.z + h * 0.372), rotationDeg: Math.round((a + 90) * 100) / 100 } });
    // The curl of iron that stands over each scallop.
    b.parts.push(tagged("frame", tubePart([-0.5, -0.25, 0, 0.25, 0.5].map((t) => {
      const c = polar(rim, a + 180 / n + (t * 360) / n);
      return vec3(at.x + c.x, at.y + c.y, at.z + h * (0.386 + 0.03 * (4 * t * t)));
    }), r * 0.014, ORIGIN, LEAD, { radialSegments: 6, tubularSegments: 10 })));
    b.parts.push(tagged("frame", sphere(r * 0.022, vec3(at.x + q.x, at.y + q.y, at.z + h * 0.35), LEAD, 8)));
  }
  b.parts.push(tagged("frame", lathe(outline([[0.02, -0.06], [0.05, -0.03], [0.03, -0.005], [0.1, 0.02], [0.16, 0.04]], r, h, 3), at, LEAD, { segments: 20 })));
  b.parts.push(tagged("frame", lathe([{ r: r * 0.17, z: -h * 0.01 }, { r: r * 0.19, z: h * 0.03 }, { r: r * 0.15, z: h * 0.06 }], vec3(at.x, at.y, at.z + h), LEAD, { segments: 24 })));
  b.emitters.push({ at: vec3(at.x, at.y, at.z + h * 0.35), radiusMm: r * 1.6, colour: ENVELOPE.bulb, strength: 0.7 });
}

const tiffanySingle: ShadeRecipe = (b, { R, H, chainMm }) => {
  tiffanyDrop(b, vec3(0, 0, H * 0.06), R * 0.97, H * 0.8);
  for (let i = 0; i < 4; i++) {
    const [c, s] = [Math.cos((i * Math.PI) / 2), Math.sin((i * Math.PI) / 2)];
    const at = (r: number, z: number) => vec3(r * R * c, r * R * s, z * H);
    b.parts.push(tagged("frame", tubePart([at(0.1, 0.99), at(0.24, 1.0), at(0.34, 0.95), at(0.3, 0.89), at(0.42, 0.85), at(0.48, 0.89), at(0.42, 0.92)], R * 0.016, ORIGIN, LEAD)));
  }
  b.parts.push(tagged("frame", cyl(R * 0.13, H * 0.1, vec3(0, 0, H * 0.89), LEAD, R * 0.11, 20)));
  addChain(b, H, chainMm, LEAD, 6);
};

/** A chain of real links between two points. */
export function links(b: ItemBuild, from: Vec3, to: Vec3, linkMm: number, m: MaterialRef): void {
  const len = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const n = Math.max(1, Math.round(len / (linkMm * 0.78)));
  const link = tagged("chain", torus(linkMm * 0.36, linkMm * 0.085, ORIGIN, m, { tiltDeg: 90, segments: 12 }));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const c = vec3(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t);
    b.instanced.push({ key: `${WIRE_KEY}link-${Math.round(linkMm)}-${m.colour}`, parts: [link], material: m, tag: { type: "item" }, castShadow: false, fine: true, at: { at: c, rotationDeg: Math.round(((i % 2) * 90 + (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI) * 100) / 100 } });
  }
}

/** The iron hoop on its chains with six drops off scrolled arms, and (seven lights) a great one under it. */
const tiffanyHoop = (seven: boolean): ShadeRecipe => (b, { R, H, chainMm }) => {
  const [zBand, hBand] = seven ? [H * 0.58, H * 0.085] : [H * 0.43, H * 0.13];
  const rBand = R * 0.4;
  b.parts.push(tagged("frame", lathe([{ r: rBand, z: 0 }, { r: rBand * 1.02, z: hBand * 0.5 }, { r: rBand, z: hBand }], vec3(0, 0, zBand), { ...RUST, twoSided: true }, { segments: 56 })));
  for (const z of [zBand, zBand + hBand]) b.parts.push(tagged("frame", torus(rBand * 1.01, R * 0.012, vec3(0, 0, z), RUST, { segments: 56 })));
  for (let i = 0; i < 44; i++) for (const z of [zBand - 3, zBand + hBand + 3]) {
    const p = polar(rBand * 1.01, (i * 360) / 44);
    b.instanced.push(octagonBead(R * 0.012, { at: vec3(p.x, p.y, z), material: RUST, piece: "frame" }));
  }
  const [r, h] = seven ? [R * 0.21, H * 0.27] : [R * 0.25, H * 0.44];
  const rLamp = R - r;
  for (let i = 0; i < 6; i++) {
    const a = i * 60 + 15;
    const [c, s] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
    const at = (q: number, z: number) => vec3(q * c, q * s, z);
    const zTop = zBand + hBand * 0.6;
    const arch = hBand * 0.9;
    // The arm leaves the band in a curl, climbs over and comes down on its lamp.
    b.parts.push(tagged("frame", tubePart([at(rBand + R * 0.05, zBand + hBand * 0.2), at(rBand + R * 0.1, zBand + hBand * 0.45), at(rBand + R * 0.05, zBand + hBand * 0.6), at(rBand - R * 0.01, zBand + hBand * 0.3), at(rBand + R * 0.06, zBand - hBand * 0.05), at(rBand + R * 0.15, zBand + hBand * 0.35), at((rBand + rLamp) / 2, zTop + arch * 0.9), at(rLamp - R * 0.03, zTop + arch), at(rLamp, zTop + arch * 0.35)], R * 0.014, ORIGIN, RUST, { radialSegments: 8, tubularSegments: 48 })));
    b.parts.push(tagged("frame", tubePart([at(rBand - R * 0.02, zBand + hBand), at(rBand - R * 0.05, zTop + arch * 0.9), at(rBand + R * 0.03, zTop + arch * 1.25), at(rBand + R * 0.09, zTop + arch * 0.8), at(rBand + R * 0.05, zTop + arch * 0.45)], R * 0.013, ORIGIN, RUST, { radialSegments: 8, tubularSegments: 32 })));
    const p = at(rLamp, zTop + arch * 0.35 - h);
    tiffanyDrop(b, vec3(p.x, p.y, p.z), r, h);
    links(b, at(rBand * 0.97, zBand + hBand), at(R * 0.1, H * 0.97), R * 0.055, RUST);
  }
  if (seven) {
    tiffanyDrop(b, vec3(0, 0, H * 0.03), R * 0.48, H * 0.45);
    b.parts.push(tagged("frame", cyl(R * 0.03, H * 0.16, vec3(0, 0, H * 0.48), RUST, R * 0.03, 12)));
    for (let i = 0; i < 6; i++) {
      const p = polar(rBand, i * 60 + 45);
      b.parts.push(tagged("frame", tubePart([vec3(p.x, p.y, zBand + hBand * 0.3), vec3(p.x * 0.4, p.y * 0.4, zBand + hBand * 0.2), vec3(0, 0, zBand + hBand * 0.4)], R * 0.012, ORIGIN, RUST)));
    }
  }
  b.parts.push(tagged("crown", lathe([{ r: R * 0.13, z: 0 }, { r: R * 0.14, z: H * 0.012 }, { r: R * 0.08, z: H * 0.03 }], vec3(0, 0, H * 0.965), RUST, { segments: 28 })));
  addChain(b, H, chainMm, RUST, 8);
};

/** A ship's lantern in polished nickel (16683): stepped tiers, a slotted neck, three stays and a clear bowl. */
const seaLantern: ShadeRecipe = (b, { R, H, chainMm, frame }) => {
  const m: MaterialRef = frame.kind === "metal" ? { ...frame, shine: "gloss" } : { ...CHROME_M, shine: "gloss" };
  const turned = (trace: readonly (readonly [number, number])[]) => b.parts.push(tagged("frame", lathe(trace.map(([r, z]) => ({ r: r * R, z: z * H })), ORIGIN, m, { segments: 64 })));
  turned([[0.96, 0.285], [1, 0.285], [1, 0.3], [0.97, 0.315], [0.94, 0.33], [0.9, 0.355], [0.76, 0.375], [0.74, 0.38], [0.74, 0.395], [0.71, 0.41], [0.62, 0.435], [0.58, 0.44], [0.58, 0.455], [0.55, 0.47], [0.44, 0.49], [0.4, 0.495], [0.4, 0.515], [0.36, 0.525], [0.33, 0.55], [0.3, 0.56]]);
  turned([[0.29, 0.55], [0.29, 0.7], [0.36, 0.735]]);
  turned([[0.3, 0.73], [0.44, 0.745], [0.48, 0.755], [0.47, 0.768], [0.42, 0.775], [0.4, 0.81], [0.32, 0.845], [0.2, 0.865], [0.08, 0.875], [0.075, 0.9], [0.05, 0.92]]);
  for (let i = 0; i < 20; i++) {
    const p = polar(R * 0.291, i * 18);
    b.parts.push(tagged("frame", { shape: "box", w: R * 0.045, d: R * 0.02, h: H * 0.055, at: vec3(p.x, p.y, H * 0.59), rotDeg: i * 18 + 90, material: metalMaterial("#17181b") } as Part));
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 120 + 90;
    const at = (r: number, z: number) => {
      const p = polar(R * r, a);
      return vec3(p.x, p.y, H * z);
    };
    b.parts.push(tagged("frame", tubePart([at(0.3, 0.7), at(0.46, 0.7)], R * 0.022, ORIGIN, m)));
    b.parts.push(tagged("frame", tubePart([at(0.46, 0.7), at(0.53, 0.63), at(0.84, 0.36)], R * 0.026, ORIGIN, m)));
    for (const [r, z] of [[0.46, 0.7], [0.53, 0.63], [0.84, 0.365]] as const) b.parts.push(tagged("frame", sphere(R * 0.045, at(r, z), m, 12)));
  }
  b.parts.push(tagged("shade", lathe(outline([[0.02, 0], [0.3, 0.012], [0.52, 0.06], [0.62, 0.14], [0.64, 0.22], [0.64, 0.29]], R, H), ORIGIN, { colour: "#fff0dc", kind: "glass", opacity: 0.1, twoSided: true }, { segments: 48 })));
  addEdisonBulb(b, 0, 0, H * 0.37, R * 0.17, m);
  glowAt(b, H * 0.2, R * 0.9, 0.9);
  b.parts.push(tagged("chain", torus(R * 0.17, R * 0.025, vec3(0, 0, H * 0.955), m, { tiltDeg: 90, segments: 28 })));
  if (chainMm) links(b, vec3(0, 0, H * 0.99), vec3(0, 0, H + chainMm), R * 0.24, m);
};

/** A twisted cord along a line. */
export const cord = (points: Vec3[], mm: number, colour: string, closed = false): Part => tubePart(points, mm, ORIGIN, { colour, kind: "matte", pattern: { kind: "weave", style: "rope", sizeMm: Math.max(3, mm * 1.5) } }, { radialSegments: 8, tubularSegments: Math.min(160, points.length * 12), ...(closed ? { closed: true } : {}) });

/** A glass bell in a net of twisted gold cord, a leafy brass cap and crystal knob, a great tassel (15796). */
const cordedBell: ShadeRecipe = (b, { R, H, chainMm }) => {
  const gold = "#b8792f";
  const bell = outline([[1, 0.5], [0.94, 0.515], [0.87, 0.57], [0.82, 0.65], [0.78, 0.73], [0.68, 0.79], [0.42, 0.825]], R, H);
  b.parts.push(tagged("shade", lathe(bell, ORIGIN, { ...CLEAR_GLASS, twoSided: true }, { segments: 48 })));
  const cap = metalMaterial("#5e4526");
  b.parts.push(tagged("frame", lathe(outline([[0.5, 0.82], [0.44, 0.845], [0.26, 0.875], [0.15, 0.89], [0.12, 0.92]], R, H, 4), ORIGIN, cap, { segments: 40, relief: { kind: "fluted", count: 12, depthMm: R * 0.03 } })));
  acanthus(b, R * 0.36, H * 0.86, 12, R * 0.3, R * 0.085, -52, cap);
  b.instanced.push(octagonBead(R * 0.2, { at: vec3(0, 0, H * 0.955), material: CRYSTAL, piece: "crystal" }));
  for (let i = 0; i < 4; i++) {
    const a = i * 90 + 20;
    const at = (r: number, z: number) => {
      const p = polar(R * r, a);
      return vec3(p.x, p.y, H * z);
    };
    b.parts.push(tagged("fringe", cord([at(0.4, 0.835), at(0.72, 0.79), at(0.83, 0.72), at(0.9, 0.58), at(1.03, 0.495)], R * 0.036, gold)));
    b.parts.push(tagged("fringe", cord([at(1.03, 0.495), at(0.6, 0.455), at(0.2, 0.43), at(0.04, 0.4)], R * 0.036, gold)));
  }
  b.parts.push(tagged("fringe", cord(Array.from({ length: 24 }, (_, i) => { const p = polar(R * 1.03, i * 15); return vec3(p.x, p.y, H * 0.495); }), R * 0.036, gold, true)));
  b.parts.push(tagged("fringe", cord([vec3(0, 0, H * 0.42), vec3(R * 0.02, 0, H * 0.37), vec3(0, 0, H * 0.33)], R * 0.06, gold)));
  // The tassel: a bound head and three falls of twisted bullion.
  b.parts.push(tagged("fringe", lathe(outline([[0.17, 0.24], [0.24, 0.265], [0.2, 0.29], [0.13, 0.3], [0.17, 0.32], [0.1, 0.345]], R, H, 4), ORIGIN, { colour: gold, kind: "matte", pattern: { kind: "weave", style: "braid", sizeMm: 7 } }, { segments: 24 })));
  for (const [r, z0, n] of [[0.24, 0.0, 30], [0.2, 0.02, 22], [0.12, 0.01, 12]] as const)
    for (let i = 0; i < n; i++) {
      const p = polar(R * r, (i * 360) / n);
      const q = polar(R * 0.17, (i * 360) / n);
      const wave = (i % 3) * 0.012;
      b.parts.push({ ...tagged("fringe", cord([vec3(q.x, q.y, H * 0.25), vec3(p.x, p.y, H * 0.17), vec3(p.x * 1.04, p.y * 1.04, H * 0.08), vec3(p.x, p.y, H * (z0 + wave))], R * 0.026, i % 2 ? gold : "#d09a4c")), notShell: true });
    }
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** A ring of standing acanthus leaves: `len` tall, `wide` half across, leaning out by `leanDeg` (− = in and down). */
export function acanthus(b: ItemBuild, r: number, z: number, n: number, len: number, wide: number, leanDeg: number, m: MaterialRef, piece = "crown"): void {
  const lean = (leanDeg * Math.PI) / 180;
  const down = leanDeg < 0;
  // From its foot out along the lean, its tip curling over.
  const spine: Point2[] = [0, 0.2, 0.4, 0.6, 0.8, 0.92, 1].map((t) => {
    const curl = Math.max(0, t - 0.6) * 0.55;
    return { r: r + len * (t * Math.sin(Math.abs(lean)) + curl * curl * 1.6), z: z + (down ? -1 : 1) * len * (t * Math.cos(lean) - curl * curl * 0.7) };
  });
  const half = (t: number) => Math.max(0.6, wide * (0.55 + 0.45 * Math.abs(Math.cos(t * Math.PI * 3.2))) * (t < 0.5 ? 0.75 + t * 0.5 : 1 - ((t - 0.5) / 0.5) ** 1.7));
  // One leaf, turned round the ring.
  const local = petal(spine.map((p) => ({ r: p.r - r, z: p.z - z })), half, 0, m, 0.35, 4);
  const part = tagged(piece, local);
  const key = `${WIRE_KEY}leaf-${hashOf(JSON.stringify([local, m]))}`;
  for (let i = 0; i < n; i++) {
    const a = (i * 360) / n;
    const p = polar(r, a);
    b.instanced.push({ key, parts: [part], material: m, tag: { type: "item" }, castShadow: false, fine: true, at: { at: vec3(p.x, p.y, z), rotationDeg: a } });
  }
}

/** A ring of cut iron leaves that open outward: each a stalk, three pairs of pointed lobes and a long tip (46516). */
function ironLeaves(b: ItemBuild, r: number, z: number, n: number, len: number, wide: number, outDeg: number, m: MaterialRef): void {
  const steps = 18;
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    // Out from the foot, then over at the tip.
    const a = ((outDeg * (0.35 + 1.5 * t * t)) * Math.PI) / 180;
    const lobe = (t * 3.4) % 1;
    const env = Math.min(1, 0.35 + t * 2.4) * (1 - t ** 2.4);
    const w = Math.max(0.5, wide * env * (0.45 + 0.75 * (1 - lobe) * Math.min(1, lobe * 9)));
    const up = len * t;
    return [-1, -0.5, 0, 0.5, 1].map((u) => vec3(Math.sin(a) * up - Math.abs(u) * w * 0.22, u * w, Math.cos(a) * up + Math.abs(u) * w * 0.35));
  });
  const part = tagged("crown", { shape: "sheet", facing: "own", rows, at: ORIGIN, material: { ...m, twoSided: true } } as Part);
  const key = `${WIRE_KEY}iron-leaf-${hashOf(JSON.stringify(rows))}`;
  for (let i = 0; i < n; i++) {
    const p = polar(r, (i * 360) / n);
    b.instanced.push({ key, parts: [part], material: part.material!, tag: { type: "item" }, castShadow: false, fine: true, at: { at: vec3(p.x, p.y, z), rotationDeg: Math.round((i * 3600) / n) / 10 } });
  }
}

/** The castle lantern (46516): three crowns of iron leaves, a wide brim, bent stays round a glass cylinder with four
 *  candles, and a lattice basket ending in a spike. */
const castleLantern: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m: MaterialRef = { colour: "#101012", kind: "gloss", shine: "satin" };
  const turned = (trace: readonly (readonly [number, number])[]) => b.parts.push(tagged("frame", lathe(trace.map(([r, z]) => ({ r: r * R, z: z * H })), ORIGIN, m, { segments: 64 })));
  turned([[0.36, 0.592], [0.9, 0.592], [0.97, 0.594], [1, 0.602], [1, 0.616], [0.97, 0.622], [0.9, 0.622], [0.46, 0.64], [0.42, 0.65], [0.42, 0.7], [0.47, 0.71], [0.47, 0.722], [0.38, 0.73], [0.24, 0.75], [0.19, 0.77], [0.18, 0.88], [0.23, 0.89], [0.23, 0.9], [0.15, 0.91], [0.07, 0.92], [0.05, 0.96]]);
  for (const [r, z, n, len, wide, out] of [[0.965, 0.618, 46, 0.088, 0.072, 5], [0.44, 0.712, 24, 0.09, 0.066, 14], [0.21, 0.893, 12, 0.095, 0.066, 14]] as const) ironLeaves(b, R * r, H * z, n, H * len, R * wide, out, m);
  b.parts.push(tagged("frame", torus(R * 0.99, R * 0.014, vec3(0, 0, H * 0.612), m, { segments: 64 })));
  wires(b, outline([[0.72, 0.575], [0.67, 0.52], [0.6, 0.4], [0.53, 0.3], [0.4, 0.235], [0.34, 0.215]], R, H, 4), ORIGIN, { count: 8, mm: R * 0.017, material: m, piece: "frame" });
  wires(b, outline([[0.66, 0.575], [0.6, 0.48], [0.54, 0.36], [0.46, 0.27], [0.36, 0.22]], R, H, 4), ORIGIN, { count: 8, mm: R * 0.012, material: m, piece: "frame", turn: 0.08 });
  b.parts.push(tagged("shade", lathe([{ r: R * 0.34, z: H * 0.23 }, { r: R * 0.34, z: H * 0.565 }], ORIGIN, { colour: "#fff0dc", kind: "glass", opacity: 0.09, twoSided: true }, { segments: 48 })));
  for (let i = 0; i < 4; i++) {
    const p = polar(R * 0.14, i * 90 + 30);
    b.parts.push(tagged("candles", cyl(R * 0.028, H * 0.075, vec3(p.x, p.y, H * 0.23), m, R * 0.028, 12)));
    b.parts.push(tagged("bulb", lathe(curved([{ r: R * 0.012, z: 0 }, { r: R * 0.034, z: H * 0.018 }, { r: R * 0.026, z: H * 0.042 }, { r: 1, z: H * 0.075 }], 4), vec3(p.x, p.y, H * 0.305), { colour: "#ffd9a0", kind: "emissive" }, { segments: 14 })));
  }
  b.parts.push(turnedPart("frame", [{ r: R * 0.35, z: H * 0.165 }, { r: R * 0.35, z: H * 0.215 }], { ...cutMetal(m, "fret", R * 0.16), pattern: { kind: "openwork", motif: "fret", sizeMm: R * 0.16 } }));
  for (const z of [0.16, 0.22]) b.parts.push(tagged("frame", torus(R * 0.355, R * 0.016, vec3(0, 0, H * z), m, { segments: 48 })));
  wires(b, outline([[0.34, 0.16], [0.4, 0.14], [0.39, 0.115], [0.34, 0.12], [0.35, 0.145], [0.3, 0.13], [0.18, 0.08], [0.05, 0.06]], R, H, 4), ORIGIN, { count: 10, mm: R * 0.012, material: m, piece: "frame" });
  b.parts.push(tagged("frame", lathe(outline([[0.005, 0], [0.03, 0.02], [0.02, 0.035], [0.07, 0.05], [0.04, 0.07], [0.02, 0.09]], R, H, 4), ORIGIN, m, { segments: 20 })));
  glowAt(b, H * 0.34, R * 0.9, 0.7);
  addChain(b, H * 0.95, (chainMm ?? 0) + H * 0.05, m, R * 0.03);
};

/** The recipes by what a row says (`form` / `variant`). */
export const LANTERNS: Record<string, ShadeRecipe> = {
  "moroccan-pierced/maryan": capsule,
  "moroccan-pierced/sofia-jug": jug,
  "moroccan-pierced/arabesque-bowl": arabesque,
  "moroccan-pierced/egg-gold-crystals": jewelledEgg,
  "moroccan-cluster/": bellTotem,
  "tiffany-ring/single": tiffanySingle,
  "tiffany-ring/": tiffanyHoop(false),
  "tiffany-ring/7light": tiffanyHoop(true),
  "sea-lamp/": seaLantern,
  "glass-bell-tassel/": cordedBell,
  "chateau-lantern/": castleLantern,
};
