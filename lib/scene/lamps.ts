// Lamp 3D builders — extracted from items.ts for modular ownership.
// Pure: no React, no three.
import { cutScrolls, standingPiece } from "./standing-pieces";
import { bellLamp } from "./bell-lamp";
import type { MapAppearance } from "@/lib/catalog/types";
import { addBulb } from "./bulbs";
import type { Material } from "@/lib/catalog/material";
import { lampParts, lampShadeOf, stemSeam } from "@/lib/catalog/body-profiles";
import { cleanRevolve } from "@/lib/element/revolve";
import { WALL_MOUNT_MM, mountOf, type LampSpec } from "@/lib/catalog/lamp";
import { resolveIn, type Finish } from "@/lib/catalog/finish";
import { ROOT, type PartKey } from "@/lib/catalog/part-registry";
import type { ItemBuild } from "./collect";
import { type ItemContext, type PartFinishes, ctxFinishes, dressedIn, partFinishesOf, saidBelowRoot, saysSurface, surfaceIn, wants, wantsShape } from "./item-context";
import { DISH, KNOB, bead, cutArm, dishDrops, garland, put, strand, turned as fluted, type Kit } from "./crystal-arms";
import { curved, studded } from "./crystal-skin";
import { empireBasket } from "./empire";
import { curveOf } from "./renaissance";
import { barDrop, prismDrop } from "./gems";
import { ENVELOPE, clothMaterial, crystalMaterial, emissiveMaterial, glassMaterial, materialRefOf, metalMaterial, lampSurface } from "./materials";
import { cageParts, rod, wireOf } from "./cage";
import { fittedIn } from "./pattern";
import { type MaterialRef, type Part, type Vec3, tagged, vec3 } from "./types";
import { along, box, cyl, darkened, isRound, lathe, make, matte, polar, rad, sphere, tube, turned } from "./item-primitives";

/** An Edison bulb standing on its socket, bottom to top (a lamp's bulb seen through an open shade). */
const EDISON_BULB = [
  { r: 0.36, z: 0 },
  { r: 0.42, z: 0.15 },
  { r: 0.85, z: 0.4 },
  { r: 1, z: 0.65 },
  { r: 0.7, z: 0.9 },
  { r: 0.05, z: 1 },
];
const BULB_GLASS_M: MaterialRef = { colour: "#f6ead2", kind: "glass", opacity: 0.3 };
const WARM_GLOW_M: MaterialRef = { colour: "#ffd89b", kind: "emissive", opacity: 0.85 };
const CRYSTAL_M: MaterialRef = crystalMaterial();

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** What a lamp's SHADE can be made of — a row's material that is one of these dresses the shade. */
const SHADE_STUFF: ReadonlySet<Material> = new Set<Material>(["velvet", "rattan", "glass-clear", "glass-frosted", "glass-tinted", "glass-smoked"]);

/** A lamp's finishes (./item-context.ts PartFinishes) — BOTH records, so the lamp's own rules below
 *  can never be read off the resolved one alone (where the row's ceramic reaches the shade as well
 *  as the base). */
export type LampFinishes = PartFinishes<"lamp">;

/** A lamp row's finishes in one shade (`variantId`, else the row's own) — what lampLookOf is made from. */
export const lampFinishesOf = (appearance: MapAppearance | undefined, variantId?: string, resolved?: Record<PartKey, Finish>): LampFinishes => partFinishesOf(appearance, "lamp", variantId, resolved);

/** What each part of a lamp is built in (lampLookOf). */
export interface LampLook {
  /** The shade's outside — seen from inside too (two-sided), unless its inside is finished apart. */
  shade: MaterialRef;
  /** The shade's inside, when `shade.inside` has a finish OF ITS OWN: an inner shell on the outside's
   *  own lathe, seen only from within (MaterialRef.side "back"). Absent = the outside seen from both. */
  inside?: MaterialRef;
  /** An open shade — ribs and rings round its bulb (Finish.open, on the shade or its outside). */
  open: boolean;
  /** The base: the foot and stem, a turned base, a tripod, a wall lamp's backplate, a bare bulb's socket. */
  base: MaterialRef;
  /** The stem (plan 2026-12-16 part shapes 7, G2): the base's own surface, unless the stem says one of
   *  its own — then by the base's rules, in what it says. */
  stem: MaterialRef;
  arm: MaterialRef;
  finial: MaterialRef;
  /** The band at the shade's rims — when the lamp has one (LampSpec.trim, or a trim finish of its own). */
  trim?: MaterialRef;
  /** The fringe's cloth (built where LampSpec.fringe says, at its length). */
  fringe: MaterialRef;
  /** The bulb's glass (its filament is the light, never finished). */
  bulb: MaterialRef;
}

export function lampLookOf(tone: string, material: Material | undefined, finishes: LampFinishes | undefined, opts: { globe?: boolean; spec?: LampSpec } = {}): LampLook {
  const resolved = finishes?.resolved ?? {};
  const part = (key: PartKey): Finish => resolveIn(resolved, "lamp", key);
  const mine = (key: PartKey): Finish => (finishes ? saidBelowRoot(finishes, key) : {});
  const root = resolved[ROOT] ?? {};
  const rootMat = root.material ?? material;
  const toShade = !!rootMat && SHADE_STUFF.has(rootMat);
  const ground = root.colour ?? tone;
  const shadeSurface = (key: "shade.outside" | "shade.inside"): MaterialRef => {
    const f = part(key);
    const m = mine(key).material ?? (toShade ? rootMat : undefined);
    const colour = f.colour ?? tone;
    return dressedIn(m ? materialRefOf(m, colour) : opts.globe ? glassMaterial(colour) : clothMaterial(colour), f);
  };
  const lined = saysSurface(finishes?.own["shade.inside"]);
  const outside = shadeSurface("shade.outside");
  const shade: MaterialRef = lined ? { ...outside, side: "front" } : { ...outside, twoSided: true };
  const shadeColour = part("shade.outside").colour ?? tone;

  // The base's rules, for the base or for a stem that says something of its own: the row's material is
  // its shade OR its base, never both.
  const baseMatOf = (own: Finish) => own.material ?? (toShade ? undefined : rootMat);
  const baseColourOf = (own: Finish, m: Material | undefined) => own.colour ?? (m && m !== "metal" ? undefined : darkened(ground));
  const baseIn = (key: "base" | "stem"): MaterialRef => {
    const own = mine(key);
    const m = baseMatOf(own);
    const c = baseColourOf(own, m);
    return dressedIn(m ? materialRefOf(m, c) : metalMaterial(c ?? darkened(ground)), part(key));
  };
  const baseOwn = mine("base");
  const baseMat = baseMatOf(baseOwn);
  const baseColour = baseColourOf(baseOwn, baseMat);
  const base = baseIn("base");
  const fitting = (key: "arm" | "finial"): MaterialRef => {
    const f = mine(key);
    if (!saysSurface(f)) return base;
    const m = f.material ?? baseMat;
    const colour = f.colour ?? (f.material ? undefined : baseColour);
    return dressedIn(m ? materialRefOf(m, colour) : metalMaterial(colour ?? darkened(ground)), f);
  };

  const trimOwn = mine("trim");
  const trimColour = trimOwn.colour ?? opts.spec?.trim;
  const trim = opts.spec?.trim || saysSurface(trimOwn) ? dressedIn(trimOwn.material ? materialRefOf(trimOwn.material, trimColour) : metalMaterial(trimColour ?? baseColour ?? darkened(ground)), trimOwn) : undefined;
  const fringeOwn = mine("fringe");
  const fringeColour = fringeOwn.colour ?? opts.spec?.fringe?.colour ?? trimColour ?? shadeColour;
  const fringe: MaterialRef = { ...dressedIn(fringeOwn.material ? materialRefOf(fringeOwn.material, fringeColour) : clothMaterial(fringeColour), fringeOwn), twoSided: true };
  const bulbOwn = mine("bulb");
  const bulb = surfaceIn(BULB_GLASS_M, bulbOwn);

  return {
    shade,
    ...(lined ? { inside: { ...shadeSurface("shade.inside"), side: "back" as const } } : {}),
    open: part("shade.outside").open === true,
    base,
    stem: saysSurface(finishes?.own.stem) ? baseIn("stem") : base,
    arm: fitting("arm"),
    finial: fitting("finial"),
    ...(trim ? { trim } : {}),
    fringe,
    bulb,
  };
}

// ── Reusable sculptural helpers ─────────────────────────────────────────────────────────────────

/** Smooth sphere lathe profile (13 points) for clean globes without faceting. */
function sphereProfile(r: number, z0 = 0): { r: number; z: number }[] {
  const n = 14;
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI;
    return { r: Math.max(0.5, r * Math.cos(a)), z: z0 + r * (1 + Math.sin(a)) };
  });
}

/** Teardrop candle flame at (x, y, zBase). */
function addCandleFlame(b: ItemBuild, x: number, y: number, zBase: number, r: number, sleeveH: number, sleeveM: MaterialRef, bobecheM: MaterialRef, piece: PartKey = "bulb") {
  // Turned bobeche saucer
  b.parts.push(
    tagged(
      "arm",
      lathe(
        [
          { r: r * 0.9, z: 0 },
          { r: r * 2.1, z: r * 0.35 },
          { r: r * 2.4, z: r * 0.75 },
          { r: r * 1.9, z: r * 0.8 },
          { r: r * 1.1, z: r * 0.45 },
        ],
        vec3(x, y, zBase),
        bobecheM,
      ),
    ),
  );
  // Candle sleeve
  b.parts.push(tagged(piece, cyl(r, sleeveH, vec3(x, y, zBase + r * 0.45), sleeveM, r, 12)));
  // Tapered teardrop flame
  const fh = Math.max(24, r * 3.4);
  const fz = zBase + r * 0.45 + sleeveH;
  b.parts.push(
    tagged(
      piece,
      lathe(
        [
          { r: r * 0.4, z: 0 },
          { r: r * 0.95, z: fh * 0.28 },
          { r: r * 0.75, z: fh * 0.62 },
          { r: r * 0.25, z: fh * 0.88 },
          { r: 0.5, z: fh },
        ],
        vec3(x, y, fz),
        emissiveMaterial(ENVELOPE.bulb),
      ),
    ),
  );
  b.emitters.push({ at: vec3(x, y, fz + fh * 0.45), radiusMm: r * 2.2, colour: ENVELOPE.bulb, strength: 0.8 });
}

/** Graceful S-scroll curved arm from `a` to `c` using `tube`. */
function sScrollTube(a: Vec3, c: Vec3, r: number, dipMm: number, mat: MaterialRef, piece: PartKey = "arm"): Part {
  const dx = c.x - a.x;
  const dy = c.y - a.y;
  const dz = c.z - a.z;
  const pts: Vec3[] = [
    a,
    vec3(a.x + dx * 0.22, a.y + dy * 0.22, a.z + dz * 0.1 - dipMm * 0.7),
    vec3(a.x + dx * 0.52, a.y + dy * 0.52, a.z + dz * 0.35 - dipMm),
    vec3(a.x + dx * 0.82, a.y + dy * 0.82, a.z + dz * 0.72 - dipMm * 0.45),
    vec3(a.x + dx * 0.96, a.y + dy * 0.96, a.z + dz * 0.92 - dipMm * 0.08),
    c,
  ];
  return tagged(piece, tube(pts, r, vec3(0, 0, 0), mat, { radii: [r * 1.25, r * 1.1, r, r * 0.9, r * 0.85, r * 0.95], radialSegments: 8, tubularSegments: 20 }));
}

/** Holophane ribbed glass globe with brass/copper equator belt, crown cap & pointed finial. */
function addHolophaneGlobe(b: ItemBuild, cx: number, cy: number, cz: number, r: number, metalM: MaterialRef, beltM: MaterialRef, glassM: MaterialRef, hanging = true) {
  // Horizontally ribbed glass sphere
  const steps = 18;
  const prof: { r: number; z: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = -Math.PI / 2 + t * Math.PI;
    const rib = i > 1 && i < steps - 1 ? (i % 2 === 0 ? 1.03 : 0.97) : 1;
    prof.push({ r: Math.max(1, r * Math.cos(a) * rib), z: r * (1 + Math.sin(a)) });
  }
  b.parts.push(tagged("shade.outside", { shape: "lathe", profile: prof, at: vec3(cx, cy, cz - r), segments: 32, material: glassM }));
  // Warm inner glow core
  b.parts.push(tagged("bulb", sphere(r * 0.42, vec3(cx, cy, cz), WARM_GLOW_M)));
  b.emitters.push({ at: vec3(cx, cy, cz), radiusMm: r * 0.9, colour: ENVELOPE.bulb, strength: 1 });
  // Equator metal belt
  b.parts.push(tagged("trim", cyl(r * 1.035, Math.max(14, r * 0.16), vec3(cx, cy, cz - Math.max(7, r * 0.08)), beltM, r * 1.035, 32)));
  b.parts.push(tagged("trim", { shape: "torus", r: r * 1.04, tube: Math.max(3, r * 0.03), at: vec3(cx, cy, cz + Math.max(7, r * 0.08)), segments: 32, material: beltM }));
  b.parts.push(tagged("trim", { shape: "torus", r: r * 1.04, tube: Math.max(3, r * 0.03), at: vec3(cx, cy, cz - Math.max(7, r * 0.08)), segments: 32, material: beltM }));
  // Ornate top crown cap
  b.parts.push(
    tagged(
      "finial",
      lathe(
        [
          { r: r * 0.42, z: 0 },
          { r: r * 0.46, z: r * 0.12 },
          { r: r * 0.3, z: r * 0.25 },
          { r: r * 0.18, z: r * 0.38 },
          { r: r * 0.08, z: r * 0.46 },
        ],
        vec3(cx, cy, cz + r * 0.9),
        metalM,
      ),
    ),
  );
  // Bottom cast finial
  if (hanging) {
    b.parts.push(
      tagged(
        "finial",
        lathe(
          [
            { r: 1.5, z: 0 },
            { r: r * 0.11, z: r * 0.16 },
            { r: r * 0.06, z: r * 0.24 },
            { r: r * 0.24, z: r * 0.32 },
            { r: r * 0.32, z: r * 0.38 },
          ],
          vec3(cx, cy, cz - r * 1.32),
          metalM,
        ),
      ),
    );
  }
}

/** Marks every shade primitive pushed since `from` as ONE copy of the shade (Part.copy): a shade of
 *  crystals that never touch — beads, rods — is one shade to the shell pass (./shell-copies.ts), not a
 *  copy per crystal. Each call takes a number no earlier call in the build used, so two shades marked
 *  apart stay two copies wherever they stand (PR #55 review: a shared default 0 would merge them).
 *  Never geometry. */
function oneShade(b: ItemBuild, from: number): void {
  const n = 1 + Math.max(-1, ...b.parts.slice(0, from).map((p) => p.copy ?? -1));
  for (let i = from; i < b.parts.length; i++) if (b.parts[i].piece === "shade.outside") b.parts[i] = { ...b.parts[i], copy: n };
}

const CUT: MaterialRef = { ...CRYSTAL_M, glass: "beads" };
/** שנדליר עומד 13 קנים (46246), off its photograph: a slim column of cut balls on a dish foot, six arms dipping
 *  low and out, three over them and four arching from the top, each with its dish, its drops and a small dark shade. */
function standingCrystal(b: ItemBuild, R: number, h: number): ItemBuild {
  const k: Kit = { b, stone: CUT, stones: "fringe", bead: Math.max(5, R * 0.0135) };
  const clear = cutArm({ ...CRYSTAL_M, colour: "#ffe9c8" });
  // Thin blue-grey cloth: the lamp shows through it.
  const dark: MaterialRef = { colour: "#3d4c7d", kind: "lit", twoSided: true, opacity: 0.8 };
  const O = vec3(0, 0, 0);
  // Cut in flutes, and each a turned body, so the editor can give the foot and the column another outline.
  const cut = (line: [number, number][], segments: number): Part => ({ shape: "lathe", profile: curveOf(line, 3).map(([q, z]) => ({ r: Math.min(0.4, Math.max(0, q)) * R, z: z * h })), at: O, segments: 56, relief: { kind: "fluted", count: segments, depthMm: R * 0.008 }, material: clear });
  put(k, "base", cut([[0.02, 0], [0.4, 0], [0.4, 0.008], [0.34, 0.02], [0.2, 0.03], [0.1, 0.045], [0.03, 0.055]], 20));
  // The column: a baluster, then ball on ball between waists, and a vase where each ring of arms leaves it.
  const column: [number, number][] = [[0.03, 0.05], [0.05, 0.07], [0.1, 0.1], [0.085, 0.13], [0.04, 0.16], [0.03, 0.19]];
  for (let i = 0; i < 6; i++) {
    const z = 0.2 + i * 0.065;
    const q = i % 2 ? 0.055 : 0.085;
    column.push([0.03, z], [q * 0.8, z + 0.014], [q, z + 0.03], [q * 0.75, z + 0.046], [0.03, z + 0.058]);
  }
  column.push([0.05, 0.6], [0.14, 0.625], [0.15, 0.64], [0.06, 0.665], [0.04, 0.7], [0.075, 0.735], [0.06, 0.765], [0.11, 0.785], [0.05, 0.81], [0.04, 0.84], [0.08, 0.87], [0.1, 0.885], [0.05, 0.905], [0.03, 0.93], [0.05, 0.95], [0.01, 0.975]);
  put(k, "stem", cut(column, 14));
  put(k, "trim", cyl(Math.max(5, R * 0.014), h * 0.9, vec3(0, 0, h * 0.03), metalMaterial("#C0C4C8"), undefined, 8));
  // Real cut balls on it, big and small by turns, a ring of small stones at each waist: a clear skin alone read as wire.
  for (let i = 0; i < 8; i++) {
    const z = i < 2 ? 0.1 + i * 0.065 : 0.23 + (i - 2) * 0.065;
    const q = i % 2 ? 0.07 : 0.1;
    bead(k, vec3(0, 0, z * h), q * R, i * 22);
    for (let j = 0; j < 10; j++) { const p = polar(0.055 * R, j * 36 + i * 18); bead(k, vec3(p.x, p.y, (z + 0.0325) * h), R * 0.018, j * 30); }
  }
  for (const [r, z, n, size] of [[0.38, 0.012, 32, 0.022], [0.3, 0.026, 26, 0.022], [0.21, 0.036, 20, 0.022], [0.12, 0.05, 12, 0.022], [0.15, 0.645, 14, 0.02]] as const) for (let j = 0; j < n; j++) { const p = polar(r * R, (j * 360) / n); bead(k, vec3(p.x, p.y, z * h), R * size, j * 40); }
  const tiers: readonly { n: number; line: [number, number][]; turn: number }[] = [
    { n: 6, turn: 0, line: [[0.1, 0.632], [0.2, 0.66], [0.33, 0.655], [0.48, 0.617], [0.63, 0.605], [0.76, 0.622], [0.82, 0.655]] },
    { n: 3, turn: 30, line: [[0.08, 0.785], [0.16, 0.795], [0.26, 0.772], [0.36, 0.757], [0.45, 0.772], [0.48, 0.795]] },
    { n: 4, turn: 15, line: [[0.06, 0.885], [0.12, 0.915], [0.22, 0.93], [0.34, 0.9], [0.44, 0.882], [0.51, 0.896], [0.53, 0.915]] },
  ];
  const dish = R * 0.1;
  const shade = { r: R * 0.165, h: Math.min(h * 0.085, R * 0.36) };
  tiers.forEach((t, j) => {
    const path = curveOf(t.line, 4);
    const ends: Vec3[] = [];
    for (let i = 0; i < t.n; i++) {
      const id = `${j}:${i}`;
      const deg = (360 * i) / t.n + t.turn;
      const on = (q: number, z: number): Vec3 => {
        const p = polar(q * R, deg);
        return vec3(p.x, p.y, z * h);
      };
      asArm(b, id, () => b.parts.push(tagged("arm", tube(path.map(([q, z]) => on(q, z)), R * 0.024, O, clear, { radialSegments: 8, tubularSegments: 30 }))));
      const [q, z] = path[path.length - 1];
      const e = on(q, z + 0.008);
      ends.push(e);
      onArm(b, id, () => {
        b.parts.push(tagged("trim", fluted(KNOB, dish, dish, e, clear, 12)), tagged("trim", fluted(DISH, dish, dish, e, clear, 36, { count: 12, depthMm: dish * 0.07 })));
        b.parts.push(tagged("trim", cyl(dish * 0.15, shade.h * 0.55, vec3(e.x, e.y, e.z + dish * 0.1), WHITE_WAX, undefined, 10)));
        const low = e.z + dish * 0.42;
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: shade.r, z: 0 }, { r: shade.r * 0.58, z: shade.h }], at: vec3(e.x, e.y, low), segments: 28, material: dark }));
        b.parts.push(tagged("bulb", sphere(dish * 0.22, vec3(e.x, e.y, low + shade.h * 0.5), WARM_GLOW_M)));
        b.emitters.push({ at: vec3(e.x, e.y, low + shade.h * 0.5), radiusMm: shade.r * 0.6, colour: ENVELOPE.bulb, strength: 0.5 });
      });
      onArm(b, id, () => {
        dishDrops(k, e, dish, 6, h * 0.02, deg);
        // Two strings off the dish's outer side, and pears along the arm.
        if (j !== 1) for (const s of [-1, 1]) strand(k, [[(q + 0.05) * R, e.z - dish * 0.2], [(q + 0.05) * R, e.z - h * (j ? 0.05 : 0.085)]], deg + s * (j ? 7 : 4), h * 0.028);
        for (const s of [Math.round(path.length * 0.45), Math.round(path.length * 0.7)]) {
          const c = on(path[s][0], path[s][1]);
          strand(k, [[path[s][0] * R, c.z - R * 0.016], [path[s][0] * R, c.z - h * (j ? 0.02 : 0.045)]], deg, h * 0.024);
        }
      });
    }
    onArm(b, String(j), () => ends.forEach((a, i) => {
      const c = ends[(i + 1) % ends.length];
      garland(k, vec3(a.x, a.y, a.z - dish * 0.1), vec3(c.x, c.y, c.z - dish * 0.1), h * (j ? 0.03 : 0.045));
      garland(k, vec3(a.x * 0.9, a.y * 0.9, a.z), vec3(a.x * 0.1, a.y * 0.1, a.z + h * 0.05), h * 0.02);
    }));
  });
  for (let i = 0; i < 10; i++) strand(k, [[0.13 * R, 0.622 * h], [0.13 * R, (i % 2 ? 0.55 : 0.58) * h]], 36 * i, h * 0.026);
  return b;
}
const WHITE_WAX: MaterialRef = { colour: "#f4efe2", kind: "matte" };

/** Every primitive `build` pushes onto `b` is arm `id` (Part.run): a lamp names each arm it builds, one
 *  run per arm, so the rod pass can draw it another way (plan 2026-12-16 part shapes 7, G7). Never
 *  geometry. */
function asArm(b: ItemBuild, id: string, build: () => void): void {
  const from = b.parts.length;
  build();
  for (let i = from; i < b.parts.length; i++) b.parts[i] = { ...b.parts[i], run: id };
}

/** Every primitive and light `build` pushes onto `b` is TIED to arm `id` at fraction `f` of its length
 *  (Part.tie, EmitterRequest.tie; 1 = its end, `id` a prefix = every arm under it): the head an arm
 *  carries moves as ONE body with that point of it, translated, so a shade still hangs plumb (G7). What
 *  hangs the head from the end — a drop rod, a chain, a candle's bobeche — is the head's, never the run's:
 *  a reshaped run is ONE sweep, and a hanger in it would be swept away from over its head. Never
 *  geometry. */
function onArm(b: ItemBuild, id: string, build: () => void, f = 1): void {
  const from = b.parts.length;
  const lit = b.emitters.length;
  const hung = b.instanced.length;
  build();
  const tie = { piece: "arm", runs: id, f };
  for (let i = from; i < b.parts.length; i++) b.parts[i] = { ...b.parts[i], tie };
  for (let i = lit; i < b.emitters.length; i++) b.emitters[i] = { ...b.emitters[i], tie };
  for (let i = hung; i < b.instanced.length; i++) b.instanced[i] = { ...b.instanced[i], tie };
}

/** The fraction of `path`'s length (arc length, as the rod pass reads a run — rod-forms' pointAlong) at
 *  its point nearest `at`: where a head hung ALONG an arm, not at its end, is tied (G7). */
function fractionNearest(path: readonly Vec3[], at: Vec3): number {
  let upTo = 0;
  let best = Infinity;
  let bestAt = 0;
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1];
    const ab = vec3(path[k].x - a.x, path[k].y - a.y, path[k].z - a.z);
    const len = Math.hypot(ab.x, ab.y, ab.z);
    const t = len > 1e-9 ? clamp(((at.x - a.x) * ab.x + (at.y - a.y) * ab.y + (at.z - a.z) * ab.z) / (len * len), 0, 1) : 0;
    const d = Math.hypot(a.x + ab.x * t - at.x, a.y + ab.y * t - at.y, a.z + ab.z * t - at.z);
    if (d < best - 1e-9) {
      best = d;
      bestAt = upTo + t * len;
    }
    upTo += len;
  }
  return upTo > 1e-9 ? bestAt / upTo : 0;
}

/** Miniature crystal Empire basket chandelier hanging from (cx, cy, topZ) with radius R and height H. */
function addMiniEmpireChandelier(b: ItemBuild, cx: number, cy: number, topZ: number, R: number, H: number, metalM: MaterialRef) {
  const crownZ = topZ - H * 0.08;
  const waistZ = topZ - H * 0.62;
  const botZ = topZ - H * 0.92;
  const crownR = R * 0.36;
  const botR = R * 0.24;
  // Crown gallery band & filigree ring
  b.parts.push(tagged("trim", cyl(crownR, H * 0.065, vec3(cx, cy, crownZ - H * 0.03), metalM, crownR * 1.05, 24)));
  b.parts.push(tagged("trim", { shape: "torus", r: crownR * 1.04, tube: Math.max(4, R * 0.025), at: vec3(cx, cy, crownZ + H * 0.035), segments: 24, material: metalM }));
  // Wide ornate waist band
  b.parts.push(tagged("trim", cyl(R, H * 0.055, vec3(cx, cy, waistZ - H * 0.025), metalM, R, 32)));
  b.parts.push(tagged("trim", { shape: "torus", r: R * 1.01, tube: Math.max(5, R * 0.03), at: vec3(cx, cy, waistZ + H * 0.03), segments: 32, material: metalM }));
  b.parts.push(tagged("trim", { shape: "torus", r: R * 1.01, tube: Math.max(5, R * 0.03), at: vec3(cx, cy, waistZ - H * 0.025), segments: 32, material: metalM }));
  // Bottom small ring & finial drop
  b.parts.push(tagged("trim", { shape: "torus", r: botR, tube: Math.max(4, R * 0.02), at: vec3(cx, cy, botZ), segments: 20, material: metalM }));
  b.parts.push(tagged("finial", sphere(Math.max(10, R * 0.09), vec3(cx, cy, topZ - H + Math.max(10, R * 0.09)), CRYSTAL_M)));
  // Central stem & glowing bulbs inside
  b.parts.push(tagged("base", cyl(Math.max(4, R * 0.03), H * 0.88, vec3(cx, cy, botZ), metalM, Math.max(4, R * 0.03), 8)));
  for (let i = 0; i < 4; i++) {
    const p = polar(R * 0.38, i * 90 + 45);
    b.parts.push(tagged("bulb", sphere(Math.max(12, R * 0.09), vec3(cx + p.x, cy + p.y, waistZ + H * 0.1), WARM_GLOW_M)));
  }
  b.emitters.push({ at: vec3(cx, cy, waistZ + H * 0.08), radiusMm: R * 0.7, colour: ENVELOPE.bulb, strength: 1.1 });
  // Dense tent strands (crown -> waist) & curved bowl basket strands (waist -> bottom ring)
  const strands = 28;
  const beadR = clamp(R * 0.042, 5, 11);
  for (let i = 0; i < strands; i++) {
    const a = (i / strands) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Upper tent strand (concave drape)
    const nUp = 8;
    for (let j = 0; j < nUp; j++) {
      const t = j / (nUp - 1);
      const r = crownR + (R - crownR) * Math.pow(t, 1.45);
      const z = crownZ - t * (crownZ - waistZ);
      b.parts.push(tagged("shade.outside", { shape: "sphere", r: beadR, at: vec3(cx + r * ca, cy + r * sa, z), segments: 6, material: CRYSTAL_M }));
    }
    // Lower basket bowl strand (convex belly sweeping inward)
    const nDn = 6;
    for (let j = 1; j <= nDn; j++) {
      const t = j / nDn;
      const r = botR + (R - botR) * Math.cos((t * Math.PI) / 2);
      const z = waistZ - Math.sin((t * Math.PI) / 2) * (waistZ - botZ);
      b.parts.push(tagged("shade.outside", { shape: "sphere", r: beadR * 1.08, at: vec3(cx + r * ca, cy + r * sa, z), segments: 6, material: CRYSTAL_M }));
    }
    // Waist fringe drop every strand
    if (i % 2 === 0) {
      b.parts.push(tagged("fringe", { shape: "sphere", r: beadR * 1.25, at: vec3(cx + R * 1.03 * ca, cy + R * 1.03 * sa, waistZ - H * 0.075), segments: 6, material: CRYSTAL_M }));
    }
  }
  // Bottom drop cluster
  for (let i = 0; i < 6; i++) {
    const p = polar(botR * 0.6, i * 60);
    b.parts.push(tagged("fringe", { shape: "sphere", r: beadR * 1.2, at: vec3(cx + p.x, cy + p.y, botZ - H * 0.04), segments: 6, material: CRYSTAL_M }));
  }
}

/** Organic deer antler branch with multiple curving tines built from tapered `tube`. Named arm `run`
 *  (plan 2026-12-16 part shapes 7, G7): its main beam is the run, each tine TIED where it forks off it,
 *  so a beam drawn another way carries its tines. Its beam's points, for what it holds along it. */
function addAntlerBranch(b: ItemBuild, origin: Vec3, yawDeg: number, pitchDeg: number, len: number, baseR: number, mat: MaterialRef, piece: PartKey = "base", run?: string): Vec3[] {
  const yr = rad(yawDeg);
  const pr = rad(pitchDeg);
  const fx = Math.cos(yr) * Math.cos(pr);
  const fy = Math.sin(yr) * Math.cos(pr);
  const fz = Math.sin(pr);
  const sx = -Math.sin(yr);
  const sy = Math.cos(yr);
  const mainPts: Vec3[] = [];
  const mainRad: number[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const sweep = Math.sin(t * Math.PI * 0.85) * len * 0.24;
    const lift = Math.pow(t, 1.6) * len * 0.45;
    mainPts.push(vec3(origin.x + fx * len * t + sx * sweep, origin.y + fy * len * t + sy * sweep, origin.z + fz * len * t + lift));
    mainRad.push(Math.max(2.5, baseR * (1 - 0.72 * t)));
  }
  const beam = tagged(piece, tube(mainPts, baseR, vec3(0, 0, 0), mat, { radii: mainRad, radialSegments: 7, tubularSegments: 16 }));
  b.parts.push(run === undefined ? beam : { ...beam, run });
  // Forking tines along the main beam
  for (const [idx, side, tLen, zBoost] of [
    [2, 1, 0.42, 0.35],
    [3, -0.8, 0.36, 0.42],
    [4, 0.7, 0.32, 0.38],
    [5, -0.5, 0.24, 0.3],
  ] as const) {
    const p0 = mainPts[idx];
    const tr = mainRad[idx] * 0.8;
    const p1 = vec3(p0.x + (fx * 0.4 + sx * side * 0.8) * len * tLen * 0.5, p0.y + (fy * 0.4 + sy * side * 0.8) * len * tLen * 0.5, p0.z + len * tLen * zBoost * 0.55);
    const p2 = vec3(p0.x + (fx * 0.6 + sx * side * 0.95) * len * tLen, p0.y + (fy * 0.6 + sy * side * 0.95) * len * tLen, p0.z + len * tLen * zBoost * 1.15);
    const tine = tagged(piece, tube([p0, p1, p2], tr, vec3(0, 0, 0), mat, { radii: [tr, tr * 0.6, 2], radialSegments: 6, tubularSegments: 8 }));
    b.parts.push(run === undefined ? tine : { ...tine, tie: { piece, runs: run, f: fractionNearest(mainPts, p0) } });
  }
  return mainPts;
}

/** Carriage / coach street lantern head standing on (cx, cy, baseZ) of radius r and height h. */
function addCarriageLantern(b: ItemBuild, cx: number, cy: number, baseZ: number, r: number, h: number, frameM: MaterialRef, glassM: MaterialRef, sides = 6) {
  const dropH = h * 0.14;
  const cupH = h * 0.12;
  const bodyH = h * 0.44;
  const roofH = h * 0.22;
  const finH = h * 0.12;
  const cupZ = baseZ + dropH;
  const bodyZ = cupZ + cupH;
  const roofZ = bodyZ + bodyH;
  // Pointed bottom drop finial
  b.parts.push(tagged("finial", lathe([{ r: 1, z: 0 }, { r: r * 0.16, z: dropH * 0.5 }, { r: r * 0.08, z: dropH * 0.8 }, { r: r * 0.28, z: dropH }], vec3(cx, cy, baseZ), frameM)));
  // Tapered bottom cup
  b.parts.push(tagged("base", { shape: "lathe", profile: [{ r: r * 0.28, z: 0 }, { r: r * 0.72, z: cupH }], at: vec3(cx, cy, cupZ), segments: sides, faceted: true, material: frameM }));
  // Curved clear glass lantern body
  b.parts.push(
    tagged("shade.outside", {
      shape: "lathe",
      profile: [
        { r: r * 0.66, z: 0 },
        { r: r * 0.84, z: bodyH * 0.4 },
        { r: r * 0.94, z: bodyH * 0.85 },
        { r: r * 0.9, z: bodyH },
      ],
      at: vec3(cx, cy, bodyZ),
      segments: sides,
      faceted: true,
      material: glassM,
    }),
  );
  // Corner metal frame ribs & top/bottom collars
  const wire = Math.max(3.5, r * 0.045);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    b.parts.push(tagged("trim", rod(vec3(cx + r * 0.68 * ca, cy + r * 0.68 * sa, bodyZ), vec3(cx + r * 0.94 * ca, cy + r * 0.94 * sa, roofZ), wire, frameM, 5)));
  }
  b.parts.push(tagged("trim", { shape: "torus", r: r * 0.7, tube: wire * 1.2, at: vec3(cx, cy, bodyZ), segments: sides, material: frameM }));
  b.parts.push(tagged("trim", { shape: "torus", r: r * 0.96, tube: wire * 1.4, at: vec3(cx, cy, roofZ), segments: sides, material: frameM }));
  // Glowing bulb inside
  b.parts.push(tagged("bulb", sphere(r * 0.24, vec3(cx, cy, bodyZ + bodyH * 0.45), WARM_GLOW_M)));
  b.emitters.push({ at: vec3(cx, cy, bodyZ + bodyH * 0.45), radiusMm: r * 0.8, colour: ENVELOPE.bulb, strength: 0.9 });
  // Sloped/domed roof + spire finial
  b.parts.push(
    tagged("base", {
      shape: "lathe",
      profile: [
        { r: r * 1.05, z: 0 },
        { r: r * 0.98, z: roofH * 0.2 },
        { r: r * 0.62, z: roofH * 0.65 },
        { r: r * 0.26, z: roofH },
      ],
      at: vec3(cx, cy, roofZ),
      segments: sides,
      faceted: true,
      material: frameM,
    }),
  );
  b.parts.push(tagged("finial", lathe([{ r: r * 0.22, z: 0 }, { r: r * 0.14, z: finH * 0.4 }, { r: r * 0.2, z: finH * 0.65 }, { r: 2, z: finH }], vec3(cx, cy, roofZ + roofH), frameM)));
}

/** Open vertical-wire cage without cluttered horizontal grid rings (only structural rings at `ringIdx`). */
function verticalWireCage(pts: readonly { r: number; z: number }[], at: Vec3, ribs: number, wire: number, mat: MaterialRef, ringIdxs: number[] = [0, pts.length - 1]): Part[] {
  const out: Part[] = [];
  for (let k = 0; k < ribs; k++) {
    const a = (k / ribs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const curve = pts.map((p) => vec3(p.r * ca, p.r * sa, p.z));
    out.push(tube(curve, wire, at, mat, { radialSegments: 5, tubularSegments: Math.max(8, pts.length * 3) }));
  }
  for (const idx of ringIdxs) {
    const p = pts[idx];
    if (p && p.r > wire * 2) out.push({ shape: "torus", r: p.r, tube: wire * 1.35, at: vec3(at.x, at.y, at.z + p.z), segments: 36, material: mat });
  }
  return out;
}

/** A lamp (lampBuild) with every turned part's pattern fitted round it as it is drawn (lib/scene/
 *  pattern.ts fittedIn): stripes running down a shade — or its base — a whole number of gores round its
 *  widest circle, the seam between two of them. */
export function lampBody(ctx: ItemContext, finishes = ctxFinishes(ctx, "lamp")): ItemBuild {
  const b = lampBuild(ctx, finishes);
  // A bespoke form hard-codes its metals: a row's OWN arm finish re-dresses every `arm` primitive, and
  // its own stem finish every `stem` one (plan 2026-12-16 part shapes 7) — a finish the base passes
  // down leaves them as the form built them, as it leaves the form's base.
  const oa = finishes.own.arm;
  const armSays = !!(oa && (oa.colour || oa.material || oa.shine || oa.pattern));
  const stemSays = saysSurface(finishes.own.stem);
  const look = ctx.lamp?.form && (armSays || stemSays) ? lampLookOf(ctx.tone, ctx.material, finishes, { ...(ctx.lamp ? { spec: ctx.lamp } : {}) }) : undefined;
  const armOverride = look && armSays ? look.arm : undefined;
  const stemOverride = look && stemSays ? look.stem : undefined;
  const dressed = (p: Part): Part => (armOverride && p.piece === "arm" ? { ...p, material: armOverride } : stemOverride && p.piece === "stem" ? { ...p, material: stemOverride } : p);
  // A cloth shade with its lamp on is lit from within, and so is a stripe on it: as plain cloth it was the
  // photo studio's key alone, one flat white (2026-12-31).
  const glowing = (p: Part): Part => (ctx.lamp?.glow && p.material?.kind === "fabric" && (p.piece === "shade.outside" || p.piece === "trim") && p.shape === "lathe" ? { ...p, material: { ...p.material, kind: "lit" } } : p);
  return {
    ...b,
    parts: b.parts.map((p) => lampSurface(fittedIn(glowing(dressed(p)), b.material))),
  };
}

function lampBuild(ctx: ItemContext, finishes: LampFinishes): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const spec = ctx.lamp;
  const round = isRound(ctx.footprint);
  const R = round ? w / 2 : Math.min(w, d) / 2;
  const own = ctx.profile ? lampParts(cleanRevolve(ctx.profile)) : null;
  const look = lampLookOf(tone, ctx.material, finishes, { globe: !own && ctx.drawStyle === "globe", ...(spec ? { spec } : {}) });
  const shade = look.shade;
  // A wooden base the row asks to be solid timber (LampSpec.baseGrain — Sami 158, wave 2b): its grain
  // runs up the turned leg (scene-geometry timberFrame); every other base as it was.
  const baseM: MaterialRef = spec?.baseGrain && look.base.texture === "wood" ? { ...look.base, texture: "timber", grain: spec.baseGrain } : look.base.texture === "paving" ? (({ texture: _slabs, ...clay }) => clay)(look.base) : look.base; // a stone vase is one piece, never laid slabs
  const standing = standingPiece(ctx, shade, finishes);
  if (standing) return standing;
  const b = make(shade);
  const scaleY = round && w > 0 && Math.abs(d - w) > 1 ? d / w : undefined;

  const sides = spec?.sides;
  const polyR = sides ? 1 / Math.cos(Math.PI / sides) : 1;
  const mount = mountOf(spec);
  const wall = mount > 0;
  const heads = spec?.heads ?? 1;
  const arms = spec?.arms ?? "tree";
  const stack = spec?.stack ?? 1;
  const shadePts = own ? own.shade : lampShadeOf(ctx.drawStyle);
  const zs0 = Math.min(...shadePts.map((p) => p.z));
  const zs1 = Math.max(...shadePts.map((p) => p.z));
  const shadeZ = zs0 * h + mount;
  const shadeH = Math.max(20, (zs1 - zs0) * h);
  const turnedIn = (pts: readonly { r: number; z: number }[], material: MaterialRef): Part => ({ shape: "lathe", profile: pts.map((p) => ({ r: p.r * R, z: p.z * h })), at: vec3(0, 0, mount), material, ...(scaleY ? { scaleY } : {}) });

  // A standing Edison bulb centred at z: ./bulbs.ts addBulb's (a thin wrapper since Track G round G0,
  // which builds it exactly as before).
  const bulbAt = (x: number, y: number, z: number, br: number) => {
    const bh = br * 2.6;
    addBulb(b, {
      at: vec3(x, y, z - bh / 2),
      topZ: z + bh / 2,
      shape: "edison",
      radiusMm: br,
      heightMm: bh,
      filament: "hairpin",
      today: {
        envelope: tagged("bulb", lathe(EDISON_BULB.map((q) => ({ r: q.r * br, z: q.z * bh })), vec3(x, y, z - bh / 2), look.bulb)),
        filament: tagged("bulb", cyl(2.5, bh * 0.45, vec3(x, y, z - bh * 0.25), emissiveMaterial("#ffb347"))),
      },
    });
  };

  /** Add plinth/foot hardware below a lamp base when spec.plinth is specified. */
  const addPlinth = (cx: number, cy: number, baseR: number) => {
    if (!spec?.plinth) return;
    const pl = spec.plinth;
    const pm = pl.colour ? metalMaterial(pl.colour) : baseM;
    const ph = pl.hMm ?? clamp(h * 0.035, 12, 40);
    const pw = baseR * 2 * (pl.wFrac ?? 1.08);
    if (pl.shape === "square") {
      b.parts.push(tagged("base", box(pw, pw, ph, vec3(cx, cy, mount), pm)));
      b.parts.push(tagged("base", box(pw * 0.86, pw * 0.86, ph * 0.45, vec3(cx, cy, mount + ph), pm)));
    } else if (pl.shape === "hex") {
      b.parts.push(tagged("base", cyl(pw * 0.54, ph, vec3(cx, cy, mount), pm, pw * 0.5, 6)));
      b.parts.push(tagged("base", cyl(pw * 0.44, ph * 0.5, vec3(cx, cy, mount + ph), pm, pw * 0.4, 6)));
    } else if (pl.shape === "claw") {
      b.parts.push(tagged("base", cyl(baseR * 0.85, ph * 0.7, vec3(cx, cy, mount + ph * 0.5), pm, baseR * 0.65, 24)));
      for (let i = 0; i < 4; i++) {
        const a = rad(45 + i * 90);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        b.parts.push(
          tagged(
            "base",
            tube(
              [
                vec3(cx + baseR * 0.45 * ca, cy + baseR * 0.45 * sa, mount + ph * 1.4),
                vec3(cx + baseR * 0.9 * ca, cy + baseR * 0.9 * sa, mount + ph * 0.8),
                vec3(cx + baseR * 1.15 * ca, cy + baseR * 1.15 * sa, mount + ph * 0.2),
              ],
              Math.max(6, baseR * 0.12),
              vec3(0, 0, 0),
              pm,
              { radialSegments: 7, tubularSegments: 10 },
            ),
          ),
        );
      }
    } else {
      // A turned foot: a flat rim, then a soft slope in under what stands on it.
      const outline = curved([{ r: 0.985, z: 0 }, { r: 1, z: 0.12 }, { r: 1, z: 0.4 }, { r: 0.94, z: 0.56 }, { r: 0.86, z: 0.8 }, { r: 0.8, z: 1 }], 2);
      b.parts.push(tagged("base", { ...lathe([...outline, { r: 0.02, z: 1 }].map((p) => ({ r: p.r * pw * 0.52, z: p.z * ph })), vec3(cx, cy, mount), pm), segments: 40 } as Part));
    }
  };

  /** Interpolate radius on a polyline profile at a given z. */
  const radiusAtZ = (pts: readonly { r: number; z: number }[], z: number): number => {
    for (let i = 1; i < pts.length; i++) {
      if (z <= pts[i].z || i === pts.length - 1) {
        const dz = pts[i].z - pts[i - 1].z;
        const t = dz > 1e-6 ? clamp((z - pts[i - 1].z) / dz, 0, 1) : 0;
        return pts[i - 1].r + (pts[i].r - pts[i - 1].r) * t;
      }
    }
    return pts[0]?.r ?? 0;
  };

  /** One shade: the profile's shade part, `rs` its radius and `hs` its height, its foot at (x, y, z0). */
  const shadeAt = (x: number, y: number, z0: number, rs: number, hs: number) => {
    const outline = own && !sides && shadePts.length >= 4 ? curved(shadePts, 3) : shadePts;
    const pts = outline.map((p) => ({ r: p.r * rs * polyR, z: z0 + ((p.z - zs0) / Math.max(1e-6, zs1 - zs0)) * hs }));
    // The shade's open rim: past the little neck a traced lamp's outline starts with, or a folded or slatted shade
    // stood on its head.
    const wide = Math.max(...pts.map((p) => p.r));
    const rim = pts.findIndex((p) => p.r >= wide * 0.98);
    const bottom = pts[rim > 0 && pts[rim].z - pts[0].z < hs * 0.12 ? rim : 0];
    const top = pts[pts.length - 1];
    if (spec?.bare) {
      const br = Math.min(90, Math.max(30, rs * 0.45));
      b.parts.push(tagged("base", cyl(Math.max(10, br * 0.35), br * 0.6, vec3(x, y, z0), baseM, Math.max(10, br * 0.35), 12)));
      bulbAt(x, y, z0 + br * 0.6 + br * 1.3, br);
      b.emitters.push({ at: vec3(x, y, z0 + br * 1.9), radiusMm: br * 1.4, colour: ENVELOPE.bulb, strength: 1.2 });
      return;
    }
    if (look.open) {
      // Its upright wires bend by themselves: they take the traced points alone, so a new shape meets its rims.
      const traced = shadePts.map((p) => ({ r: p.r * rs * polyR, z: z0 + ((p.z - zs0) / Math.max(1e-6, zs1 - zs0)) * hs }));
      const wireMat = { ...shade, twoSided: undefined, side: undefined, pattern: undefined };
      if (spec?.cageStyle === "vertical") {
        b.parts.push(...verticalWireCage(traced, vec3(x, y, 0), clamp(Math.round(rs / 10), 16, 32), wireOf(rs), wireMat).map((q) => tagged("shade.outside", q)));
      } else {
        b.parts.push(...cageParts(pts, vec3(x, y, 0), Math.max(8, Math.min(16, Math.round(rs / 20))), wireOf(rs), wireMat).map((q) => tagged("shade.outside", q)));
      }
      bulbAt(x, y, z0 + hs * 0.4, Math.min(34, Math.max(16, rs * 0.22)));
    } else if (spec?.shadeKind === "origami") {
      // Triangular faceted origami folds (two alternating zig-zag fluted bands)
      const part: Extract<Part, { shape: "lathe" }> = {
        shape: "lathe",
        profile: [
          bottom,
          { r: (bottom.r + top.r) * 0.52, z: z0 + hs * 0.5 },
          top,
        ],
        at: vec3(x, y, 0),
        segments: 16,
        faceted: true,
        material: shade,
        relief: { kind: "cut", count: 16, depthMm: clamp(rs * 0.08, 6, 18) },
        piece: "shade.outside",
      };
      b.parts.push(part);
      if (look.inside) b.parts.push({ ...part, material: look.inside, piece: "shade.inside" });
    } else if (spec?.shadeKind === "feathers") {
      // Fluffy multi-layered feather drum
      b.parts.push({ shape: "lathe", profile: pts, at: vec3(x, y, 0), segments: 32, material: shade, piece: "shade.outside" });
      const rows = 5;
      for (let rIdx = 0; rIdx < rows; rIdx++) {
        const zf = z0 + hs * (0.1 + (rIdx / (rows - 1)) * 0.8);
        const rf = radiusAtZ(pts, zf);
        const puffs = 14;
        for (let k = 0; k < puffs; k++) {
          const p = polar(rf * 0.96, k * (360 / puffs) + rIdx * 13);
          b.parts.push(tagged("shade.outside", { shape: "blob", r: clamp(rs * 0.2, 22, 55), at: vec3(x + p.x, y + p.y, zf), seed: rIdx * 31 + k + 1, lumps: 5, rough: 0.35, squash: 0.65, detail: 1, material: shade }));
        }
      }
    } else if (spec?.shadeKind === "smocked-pleats") {
      b.parts.push(...smockedPleatShade(pts, vec3(x, y, 0), rs, shade, look.inside));
    } else if (spec?.shadeKind === "vertical-slats") {
      // Closely spaced vertical reed/bamboo slats (e.g. 15737 Philip green reed shade)
      const nSlats = clamp(Math.round((2 * Math.PI * rs) / 14), 32, 72);
      const slatR = clamp(rs * 0.016, 3, 6);
      const slatM = { ...shade, twoSided: undefined, side: undefined };
      for (let i = 0; i < nSlats; i++) {
        const a = (i / nSlats) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        b.parts.push(tagged("shade.outside", tube([vec3(x + bottom.r * ca, y + bottom.r * sa, bottom.z), vec3(x + ((bottom.r + top.r) / 2) * ca, y + ((bottom.r + top.r) / 2) * sa, (bottom.z + top.z) / 2), vec3(x + top.r * ca, y + top.r * sa, top.z)], slatR, vec3(0, 0, 0), slatM, { radialSegments: 5, tubularSegments: 2 })));
      }
      if (look.inside) b.parts.push({ shape: "lathe", profile: pts.map((q) => ({ r: Math.max(4, q.r - slatR * 1.5), z: q.z })), at: vec3(x, y, 0), segments: 32, material: look.inside, piece: "shade.inside" });
    } else {
      const part: Extract<Part, { shape: "lathe" }> = { shape: "lathe", profile: pts, at: vec3(x, y, 0), material: shade, ...(scaleY && heads === 1 ? { scaleY } : {}), piece: "shade.outside" };
      if (sides) Object.assign(part, { segments: sides, phiStartDeg: 180 / sides, faceted: true });
      else if (spec?.shadeKind === "smocked") part.relief = { kind: "cut", count: clamp(Math.round((2 * Math.PI * rs) / 30), 20, 48), depthMm: clamp(rs * 0.035, 3, 10) };
      else if (spec?.pleats) {
        const depth = spec.pleatDepth ?? Math.min(9, Math.max(3.5, rs * 0.032));
        part.relief = { kind: "fluted", count: Math.min(90, Math.max(28, Math.round((2 * Math.PI * rs) / 22))), depthMm: depth };
      }
      b.parts.push(part);
      if (look.inside) b.parts.push({ ...part, material: look.inside, piece: "shade.inside" });
    }

    // Horizontal accent / stripe bands
    if (spec?.bands) {
      for (const band of spec.bands) {
        const bz0 = z0 + band.z * hs;
        const bz1 = z0 + Math.min(1, band.z + band.h) * hs;
        const br0 = radiusAtZ(pts, bz0) + 1.5;
        const br1 = radiusAtZ(pts, bz1) + 1.5;
        const bm: MaterialRef = { ...clothMaterial(band.colour), twoSided: true };
        const bp: Extract<Part, { shape: "lathe" }> = { shape: "lathe", profile: [{ r: br0, z: bz0 }, { r: br1, z: bz1 }], at: vec3(x, y, 0), material: bm, piece: "trim" };
        if (sides) Object.assign(bp, { segments: sides, phiStartDeg: 180 / sides, faceted: true });
        b.parts.push(bp);
      }
    }

    // Vertical piped ribs / panel seams
    if (spec?.ribs) {
      const rm = spec.ribs.colour ? clothMaterial(spec.ribs.colour) : metalMaterial(look.trim?.colour ?? "#1f1f1f");
      const rw = spec.ribs.widthMm ?? clamp(rs * 0.015, 2, 5);
      for (let i = 0; i < spec.ribs.count; i++) {
        const a = (i / spec.ribs.count) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        b.parts.push(tagged("trim", tube(pts.map((q) => vec3((q.r + rw * 0.5) * ca, (q.r + rw * 0.5) * sa, q.z)), rw, vec3(x, y, 0), rm, { radialSegments: 5, tubularSegments: 10 })));
      }
    }

    // Scalloped hem piping & tassels
    if (spec?.scallop && bottom.r > 15) {
      const scN = spec.scallop.count;
      const scDepth = spec.scallop.depthMm ?? clamp(hs * 0.12, 10, 35);
      const scM = spec.scallop.colour ? clothMaterial(spec.scallop.colour) : (look.trim ?? shade);
      const steps = scN * 6;
      const scPts: Vec3[] = [];
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wave = Math.abs(Math.sin((i / steps) * Math.PI * scN));
        scPts.push(vec3(Math.cos(a) * (bottom.r + 2), Math.sin(a) * (bottom.r + 2), bottom.z - wave * scDepth));
      }
      b.parts.push(tagged("trim", tube(scPts, clamp(rs * 0.015, 2.5, 5), vec3(x, y, 0), scM, { closed: true, radialSegments: 5, tubularSegments: steps })));
      if (spec.scallop.tassels) {
        const tm = clothMaterial(spec.scallop.tassels);
        for (let i = 0; i < scN; i++) {
          const a = ((i + 0.5) / scN) * Math.PI * 2;
          const p = { x: Math.cos(a) * bottom.r, y: Math.sin(a) * bottom.r };
          b.parts.push(tagged("fringe", cyl(clamp(rs * 0.025, 4, 10), clamp(scDepth * 1.4, 18, 45), vec3(x + p.x, y + p.y, bottom.z - scDepth - clamp(scDepth * 1.4, 18, 45)), tm, clamp(rs * 0.012, 2, 5), 8)));
        }
      }
    }

    // Warm interior glow / lit bottom diffuser
    if (spec?.glow) {
      const gr = Math.max(12, bottom.r * 0.72);
      b.parts.push(cyl(gr * 0.78, Math.max(6, hs * 0.04), vec3(x, y, z0 + hs * 0.06), { colour: "#ffe7bc", kind: "emissive", opacity: 0.72 }, gr * 0.78, 24));
      b.parts.push(sphere(Math.min(45, rs * 0.22), vec3(x, y, z0 + hs * 0.45), WARM_GLOW_M));
    }

    const tubeR = Math.min(6, Math.max(2, rs * 0.012));
    if (look.trim) for (const q of [bottom, top]) if (q.r > tubeR * 2) b.parts.push({ shape: "torus", r: q.r, tube: tubeR, at: vec3(x, y, q.z), segments: sides ?? 48, material: look.trim, piece: "trim" });
    if (spec?.fringe && bottom.r > 10) {
      const n = sides ?? 48;
      const ring = Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + (sides ? Math.PI / sides : 0);
        return { x: Math.sin(a) * bottom.r, y: Math.cos(a) * bottom.r };
      });
      const len = spec.fringe.lengthMm;
      b.parts.push({ shape: "ribbon", path: ring, h: len, at: vec3(x, y, bottom.z - len), pleatMm: 10, amplitudeMm: 2.5, material: look.fringe, piece: "fringe" });
    }
    b.emitters.push({ at: vec3(x, y, z0 + hs * 0.4), radiusMm: rs * 0.3, colour: ENVELOPE.bulb, strength: 1 });
  };

  const stem = (x: number, y: number, to: number) => b.parts.push(tagged("stem", cyl(Math.max(6, Math.min(w, d) * 0.05), Math.max(1, to - 50), vec3(x, y, 50), look.stem)));
  const foot = (x: number, y: number, r: number) => b.parts.push(tagged("base", lathe([{ r: r, z: 0 }, { r: r, z: 12 }, { r: r * 0.47, z: 30 }, { r: r * 0.23, z: 50 }], vec3(x, y, 0), baseM)));

  // ═══════════════════════════════════════════════════════════════════════════════════════════════
  // BESPOKE ARCHITECTURAL FORMS (LampSpec.form)
  // ═══════════════════════════════════════════════════════════════════════════════════════════════
  if (spec?.form) {
    const goldM = metalMaterial(spec.accentColour ?? "#c9a24a");
    const brassM = metalMaterial("#c49d4b");
    const blackM = metalMaterial("#1f1f1f");
    const chromeM = metalMaterial("#c6cbd1");
    const darkBronzeM = metalMaterial("#4a3b2c");
    const opalM: MaterialRef = { colour: "#f5f1e8", kind: "gloss", opacity: 0.92 };
    const clearGlassM: MaterialRef = { colour: "#eef4f8", kind: "glass", opacity: 0.25 };
    const warmFabricM: MaterialRef = { ...clothMaterial("#f4ede0"), twoSided: true };
    const variant = spec.variant ?? "";

    switch (spec.form) {
      case "beaded-bell":
        return bellLamp(ctx, shade.colour, look.fringe);
      case "double-empire": {
        // 34989 אגס אביניון — Tall brass pole carrying TWO hanging crystal Empire basket chandeliers
        const poleM = brassM;
        const spanX = Math.max(w * 0.32, 320);
        const footR = Math.min(220, Math.max(140, d * 0.35));
        b.parts.push(tagged("base", lathe([{ r: footR, z: 0 }, { r: footR, z: 22 }, { r: footR * 0.6, z: 55 }, { r: 24, z: 95 }], vec3(0, 0, 0), poleM)));
        b.parts.push(tagged("stem", cyl(18, h * 0.93, vec3(0, 0, 50), poleM, 14, 16)));
        b.parts.push(tagged("finial", sphere(24, vec3(0, 0, h - 18), poleM)));
        // Ornate top crossbar with curved scroll ends holding two Empire chandeliers
        const barZ = h * 0.94;
        // ONE arm, end to end: a chandelier hangs (drop and all) from each of its ends — f 0 and f 1.
        asArm(b, "0", () => b.parts.push(tagged("arm", tube([vec3(-spanX, 0, barZ - 35), vec3(-spanX * 0.55, 0, barZ + 20), vec3(0, 0, barZ), vec3(spanX * 0.55, 0, barZ + 20), vec3(spanX, 0, barZ - 35)], 9, vec3(0, 0, 0), poleM, { radialSegments: 8, tubularSegments: 24 }))));
        // The baskets as the real ones are (./empire.ts), hung from hooks at the bar's ends. Their stones are copies,
        // which no shade's own form or size bends, so a basket reshaped by the designer takes the plain one below.
        if (!wantsShape(ctx, "lamp", "shade") && !wantsShape(ctx, "lamp", "shade.outside")) {
          const R = Math.min(w / 2 - spanX, d / 2, spanX * 0.92);
          const H = Math.min(h * 0.5, R * 3.1);
          const top = barZ - 70;
          for (const sx of [-1, 1]) {
            const at = (p: Vec3): Vec3 => vec3(p.x + sx * spanX, p.y, p.z + top - H);
            const made = empireBasket({ R, H, tiers: 1, strands: 30, frame: poleM, ring: () => poleM, piece: () => "trim", crystal: "shade.outside", stone: () => ({ ...CUT, colour: "#ffe7c0" }), lamps: 6 });
            onArm(
              b,
              "0",
              () => {
                b.parts.push(tagged("arm", cyl(4, 45, vec3(sx * spanX, 0, top), poleM, 4, 6)));
                const from = b.parts.length;
                b.parts.push(...made.parts.map((p) => ({ ...p, at: at(p.at), piece: p.piece === "crown" || p.piece === undefined ? ("trim" as const) : p.piece })));
                oneShade(b, from);
                b.emitters.push(...made.emitters.map((l) => ({ ...l, at: at(l.at) })));
              },
              sx < 0 ? 0 : 1,
            );
            b.instanced.push(...made.instanced.map((c) => ({ ...c, at: { ...c.at, at: at(c.at.at) }, tie: { piece: "arm", runs: "0", f: sx < 0 ? 0 : 1 } })));
          }
          return b;
        }
        const chR = Math.min(spanX * 0.68, d * 0.44);
        const chH = Math.min(h * 0.46, chR * 2.5);
        for (const sx of [-1, 1]) {
          onArm(
            b,
            "0",
            () => {
              b.parts.push(tagged("arm", cyl(4, 45, vec3(sx * spanX, 0, barZ - 80), poleM, 4, 6)));
              const from = b.parts.length;
              addMiniEmpireChandelier(b, sx * spanX, 0, barZ - 80, chR, chH, poleM);
              oneShade(b, from);
            },
            sx < 0 ? 0 : 1,
          );
        }
        return b;
      }

      case "gooseneck-globes": {
        // 16703 בראסרי אביניון — Tall slim brass pole bent into gooseneck arm hanging holophane globes
        const L = Math.max(w, d, 900);
        const poleM = brassM;
        const baseX = -L * 0.36;
        const footR = 140;
        b.parts.push(tagged("base", box(footR * 2, footR * 2, 26, vec3(baseX, 0, 0), poleM)));
        b.parts.push(tagged("base", cyl(32, 60, vec3(baseX, 0, 26), poleM, 18, 16)));
        // Sweeping gooseneck arch
        const neckPts: Vec3[] = [
          vec3(baseX, 0, 60),
          vec3(baseX, 0, h * 0.78),
          vec3(baseX + L * 0.14, 0, h * 0.97),
          vec3(baseX + L * 0.45, 0, h * 0.99),
          vec3(baseX + L * 0.72, 0, h * 0.95),
          vec3(baseX + L * 0.76, 0, h * 0.85),
        ];
        asArm(b, "0", () => b.parts.push(tagged("arm", tube(neckPts, 14, vec3(0, 0, 0), poleM, { radialSegments: 10, tubularSegments: 28 }))));
        const globeR = clamp(Math.min(w, d) * 0.32, 110, 165);
        // Two hanging holophane globes along the arm — each, drop and all, tied where it hangs from it
        for (const [gx, drop] of [
          [baseX + L * 0.38, 160],
          [baseX + L * 0.75, 220],
        ] as const) {
          const topAt = h * 0.97;
          onArm(
            b,
            "0",
            () => {
              b.parts.push(tagged("arm", cyl(4, drop, vec3(gx, 0, topAt - drop), poleM, 4, 8)));
              addHolophaneGlobe(b, gx, 0, topAt - drop - globeR, globeR, poleM, metalMaterial("#b87333"), clearGlassM, true);
            },
            fractionNearest(neckPts, vec3(gx, 0, topAt)),
          );
        }
        return b;
      }

      case "fortuny-tripod": {
        // 15642 מנורת צלמניה (פורטוני) — Large parabolic reflector dish tilted sideways on black tripod
        const dishR = clamp(R * 0.78, 280, 440);
        const hubZ = h * 0.56;
        const legReach = R * 0.88;
        const legR = 11;
        // Tripod legs + centre column + spreaders
        for (const a of [90, 210, 330]) {
          const p = polar(legReach, a);
          b.parts.push(tagged("base", rod(vec3(p.x, p.y, 0), vec3(0, 0, hubZ), legR, blackM, 8)));
          b.parts.push(tagged("base", rod(vec3(p.x * 0.55, p.y * 0.55, hubZ * 0.45), vec3(0, 0, hubZ * 0.45), legR * 0.65, blackM, 6)));
        }
        b.parts.push(tagged("base", cyl(18, h * 0.25, vec3(0, 0, hubZ - 30), blackM, 16, 12)));
        // U-yoke holding tilted parabolic umbrella reflector facing +y
        const dishCenterZ = h - dishR * 0.92;
        b.parts.push(tagged("arm", tube([vec3(-dishR * 0.32, 0, dishCenterZ), vec3(-dishR * 0.28, 0, hubZ + 70), vec3(0, 0, hubZ + 50), vec3(dishR * 0.28, 0, hubZ + 70), vec3(dishR * 0.32, 0, dishCenterZ)], 8, vec3(0, 0, 0), blackM)));
        // Parabolic dish built as a smooth 2D grid sheet facing +y (black outside, silver-white inside)
        const uSteps = 16;
        const vSteps = 10;
        const dishDepth = dishR * 0.42;
        const outerRows: Vec3[][] = [];
        const innerRows: Vec3[][] = [];
        for (let v = 0; v <= vSteps; v++) {
          const rho = (v / vSteps) * dishR;
          const yOff = -dishDepth * (1 - (rho / dishR) ** 2);
          const oRow: Vec3[] = [];
          const iRow: Vec3[] = [];
          for (let u = 0; u <= uSteps; u++) {
            const ang = (u / uSteps) * Math.PI * 2;
            const px = rho * Math.cos(ang);
            const pz = dishCenterZ + rho * Math.sin(ang);
            oRow.push(vec3(px, yOff - 5, pz));
            iRow.push(vec3(px, yOff + 5, pz));
          }
          outerRows.push(oRow);
          innerRows.push(iRow);
        }
        b.parts.push(tagged("shade.outside", { shape: "sheet", rows: outerRows, at: vec3(0, 0, 0), material: { colour: shade.colour, kind: "fabric", twoSided: true } }));
        b.parts.push(tagged("shade.inside", { shape: "sheet", rows: innerRows, at: vec3(0, 0, 0), material: { colour: "#f0eee9", kind: "gloss", twoSided: true } }));
        // Rim ring + central reflector lamp head pointing back into the dish
        b.parts.push(tagged("trim", { shape: "torus", r: dishR, tube: 7, at: vec3(0, 0, dishCenterZ), tiltDeg: 90, segments: 40, material: blackM }));
        b.parts.push(tagged("arm", rod(vec3(0, -dishDepth, dishCenterZ), vec3(0, dishR * 0.28, dishCenterZ), 6, blackM)));
        b.parts.push(tagged("bulb", sphere(42, vec3(0, dishR * 0.16, dishCenterZ), WARM_GLOW_M)));
        b.parts.push(tagged("finial", cyl(38, 45, vec3(0, dishR * 0.28, dishCenterZ - 22), blackM, 20, 12)));
        b.emitters.push({ at: vec3(0, dishR * 0.1, dishCenterZ), radiusMm: dishR * 0.65, colour: ENVELOPE.bulb, strength: 1.4 });
        return b;
      }

      case "palm-tree": {
        // 34987 מנורת רצפה עלה זהב — 3.2m gold metal palm-tree sculpture lamp
        const plateW = Math.min(720, R * 0.68);
        b.parts.push(tagged("base", box(plateW, plateW, 28, vec3(0, 0, 0), goldM)));
        const nStems = 8;
        // Bundled vertical stems with binding collars
        for (const zc of [h * 0.12, h * 0.28, h * 0.44]) {
          b.parts.push(tagged("trim", { shape: "torus", r: 62, tube: 10, at: vec3(0, 0, zc), segments: 24, material: goldM }));
        }
        for (let i = 0; i < nStems; i++) {
          const degA = i * (360 / nStems) + 22;
          const p0 = polar(48, degA);
          const tier = i % 2 === 0 ? 1 : 0.84;
          const topZ = h * (0.68 + 0.12 * tier);
          const reach = R * (0.36 + 0.18 * tier);
          const pMid = polar(55, degA);
          const pOut = polar(reach * 0.55, degA);
          const pEnd = polar(reach, degA);
          b.parts.push(
            tagged(
              "base",
              tube(
                [vec3(p0.x, p0.y, 28), vec3(pMid.x, pMid.y, h * 0.45), vec3(pOut.x, pOut.y, topZ), vec3(pEnd.x, pEnd.y, topZ + 180)],
                11,
                vec3(0, 0, 0),
                goldM,
                { radialSegments: 7, tubularSegments: 16 },
              ),
            ),
          );
          // Large laser-cut slatted palm frond extending from stem tip
          b.parts.push(
            tagged("shade.outside", {
              shape: "frond",
              len: R * 0.72,
              w: R * 0.34,
              at: vec3(pOut.x, pOut.y, topZ),
              rotDeg: degA - 90,
              liftDeg: 38 - (i % 2) * 14,
              droopDeg: 45,
              leaflets: 16,
              foldDeg: 18,
              material: goldM,
            }),
          );
          // Glowing bare bulb tucked under each palm frond
          b.parts.push(tagged("bulb", sphere(30, vec3(pEnd.x, pEnd.y, topZ + 115), WARM_GLOW_M)));
          b.emitters.push({ at: vec3(pEnd.x, pEnd.y, topZ + 115), radiusMm: 90, colour: ENVELOPE.bulb, strength: 0.75 });
        }
        return b;
      }

      case "antler-sconce": {
        // 15769 מנורת קיר קרני עץ — Rustic antler wall sconce with 2 drip candles
        const boneM = matte("#bfa582");
        const backY = -d / 2 + 16;
        const cz = mount + h * 0.52;
        // Antler burr backplate
        b.parts.push(tagged("base", { shape: "cylinder", rTop: 65, rBottom: 75, h: 32, at: vec3(0, backY, cz), tiltDeg: 90, segments: 14, material: matte("#8b6d4b") }));
        // Two dramatic multi-tine sweeping antlers left/up & right/down
        const left = addAntlerBranch(b, vec3(-15, backY + 28, cz + 20), 135, 32, w * 0.56, 17, boneM, "arm", "0");
        const right = addAntlerBranch(b, vec3(15, backY + 28, cz - 25), 42, -28, w * 0.54, 17, boneM, "arm", "1");
        // Two drip candle sleeves & flame bulbs, each tied where it sits on its antler
        const dripM = matte("#d8cbb5");
        const c0 = vec3(-w * 0.24, backY + d * 0.55, cz + h * 0.14);
        const c1 = vec3(w * 0.24, backY + d * 0.58, cz - h * 0.14);
        onArm(b, "0", () => addCandleFlame(b, c0.x, c0.y, c0.z, 13, 85, dripM, darkBronzeM), fractionNearest(left, c0));
        onArm(b, "1", () => addCandleFlame(b, c1.x, c1.y, c1.z, 13, 85, dripM, darkBronzeM), fractionNearest(right, c1));
        return b;
      }

      case "antler-floor": {
        // 15744 מנורת רצפה קרני עץ — Floor lamp with branching bone-brown deer antler stem + glowing white empire shade
        const boneM = matte("#b99d7a");
        const footR = R * 0.52;
        b.parts.push(tagged("base", lathe([{ r: footR, z: 0 }, { r: footR * 0.95, z: 25 }, { r: footR * 0.48, z: 85 }, { r: 24, z: 140 }], vec3(0, 0, 0), darkBronzeM)));
        const shZ = h * 0.68;
        const shH = h * 0.32;
        // Twisting central antler trunk + 5 branching outward antler arms with tines
        b.parts.push(tagged("base", tube([vec3(0, 0, 120), vec3(18, -12, h * 0.28), vec3(-22, 14, h * 0.48), vec3(8, -8, shZ + 30)], 22, vec3(0, 0, 0), boneM, { radii: [26, 22, 18, 14], radialSegments: 8, tubularSegments: 18 })));
        for (let i = 0; i < 6; i++) {
          const zStart = h * (0.16 + i * 0.08);
          addAntlerBranch(b, vec3(0, 0, zStart), i * 62 + 15, 30, R * 0.52, 14, boneM, "base");
        }
        // Glowing white empire shade
        const shPts = [{ r: R, z: shZ }, { r: R * 0.62, z: shZ + shH }];
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: shPts, at: vec3(0, 0, 0), segments: 40, material: warmFabricM }));
        b.parts.push(tagged("bulb", cyl(R * 0.72, 12, vec3(0, 0, shZ + 20), { colour: "#ffe7bc", kind: "emissive", opacity: 0.75 }, R * 0.72, 24)));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: R * 0.6, colour: ENVELOPE.bulb, strength: 1.1 });
        return b;
      }

      case "mannequin-leg": {
        // 40247 SEXY LADY — Sculpted mannequin leg standing on toe under tall flared black chiffon pleated shade
        const skinM = matte("#d8bca5");
        const footR = R * 0.36;
        b.parts.push(tagged("base", cyl(footR, 18, vec3(0, 0, 0), blackM, footR * 0.94, 28)));
        const shZ = h * 0.64;
        const shH = h * 0.36;
        // Sculpted leg curve: pointed toe -> ankle -> sculpted calf -> knee -> thigh
        const legPts: Vec3[] = [
          vec3(0, 12, 18),
          vec3(0, -4, h * 0.12),
          vec3(0, -14, h * 0.25),
          vec3(0, -6, h * 0.38),
          vec3(0, 4, h * 0.52),
          vec3(0, 0, shZ + 40),
        ];
        const legRadii = [16, 22, 44, 34, 56, 48];
        b.parts.push(tagged("base", tube(legPts, 34, vec3(0, 0, 0), skinM, { radii: legRadii, radialSegments: 14, tubularSegments: 24 })));
        // High-heel shoe accent at toe
        b.parts.push(tagged("base", rod(vec3(0, -24, 18), vec3(0, -16, h * 0.08), 5, blackM)));
        // Flared pleated black chiffon empire shade
        const blkShadeM: MaterialRef = { ...clothMaterial("#1c1c1e"), twoSided: true };
        b.parts.push(
          tagged("shade.outside", {
            shape: "lathe",
            profile: [{ r: R, z: shZ }, { r: R * 0.6, z: shZ + shH }],
            at: vec3(0, 0, 0),
            segments: 48,
            material: blkShadeM,
            relief: { kind: "fluted", count: 48, depthMm: 8 },
          }),
        );
        b.parts.push(tagged("bulb", cyl(R * 0.72, 10, vec3(0, 0, shZ + 25), WARM_GLOW_M, R * 0.72, 24)));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: R * 0.55, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "bulb-wall": {
        // 16698 קיר מנורות פחם – 11 קנים — Partition of 11 staggered brass rods topped with bare Edison bulbs
        const n = Math.max(7, heads || 11);
        const railW = Math.max(w, 1000);
        const railD = Math.min(d, 260);
        b.parts.push(tagged("base", box(railW, railD, 36, vec3(0, 0, 0), blackM)));
        const span = railW * 0.88;
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1);
          const x = -span / 2 + t * span;
          const y = (i % 2 === 0 ? -1 : 1) * railD * 0.18;
          // Wave / staggered heights between 55% and 95% of h
          const rodH = h * (0.58 + 0.36 * (0.5 + 0.5 * Math.sin(i * 1.35 + 0.4)));
          b.parts.push(tagged("base", cyl(7, rodH, vec3(x, y, 36), brassM, 6, 8)));
          b.parts.push(tagged("base", cyl(16, 42, vec3(x, y, 36 + rodH), brassM, 14, 10)));
          bulbAt(x, y, 36 + rodH + 85, 34);
          // Every 3rd rod gets a small round vintage brass reflector dish behind the bulb
          if (i % 3 === 1) {
            b.parts.push(tagged("shade.outside", { shape: "cylinder", rTop: 88, rBottom: 88, h: 12, at: vec3(x, y - 48, 36 + rodH + 85), tiltDeg: 90, segments: 24, material: brassM }));
          }
          b.emitters.push({ at: vec3(x, y, 36 + rodH + 85), radiusMm: 80, colour: ENVELOPE.bulb, strength: 0.75 });
        }
        return b;
      }

      case "wire-pyramid": {
        // 16695 בינצ'י / 16696 דיימונד — Open hexagonal black wire pyramid + tulip or diamond wire cage
        const baseR = R * 0.92;
        const neckZ = h * 0.72;
        const wireR = 6;
        const corners = Array.from({ length: 6 }, (_, i) => polar(baseR, i * 60 + 30));
        const midCorners = Array.from({ length: 6 }, (_, i) => polar(baseR * 0.62, i * 60 + 30));
        const midZ = neckZ * 0.38;
        // Bottom hex ring, mid hex ring, 6 converging legs + X cross-braces
        for (let i = 0; i < 6; i++) {
          const c0 = corners[i];
          const c1 = corners[(i + 1) % 6];
          const m0 = midCorners[i];
          const m1 = midCorners[(i + 1) % 6];
          b.parts.push(tagged("base", rod(vec3(c0.x, c0.y, 4), vec3(c1.x, c1.y, 4), wireR, blackM)));
          b.parts.push(tagged("base", rod(vec3(m0.x, m0.y, midZ), vec3(m1.x, m1.y, midZ), wireR * 0.85, blackM)));
          b.parts.push(tagged("base", rod(vec3(c0.x, c0.y, 4), vec3(0, 0, neckZ), wireR, blackM)));
          b.parts.push(tagged("base", rod(vec3(c0.x, c0.y, 4), vec3(m1.x, m1.y, midZ), wireR * 0.6, blackM)));
          b.parts.push(tagged("base", rod(vec3(c1.x, c1.y, 4), vec3(m0.x, m0.y, midZ), wireR * 0.6, blackM)));
        }
        b.parts.push(tagged("base", cyl(26, 36, vec3(0, 0, neckZ - 12), blackM, 26, 12)));
        const headH = h - neckZ;
        const headR = R * 0.78;
        if (variant === "diamond") {
          // Faceted hexagonal diamond cage
          const girdZ = neckZ + headH * 0.45;
          const gird = Array.from({ length: 6 }, (_, i) => polar(headR, i * 60));
          const topRing = Array.from({ length: 6 }, (_, i) => polar(headR * 0.55, i * 60 + 30));
          for (let i = 0; i < 6; i++) {
            const g0 = gird[i];
            const g1 = gird[(i + 1) % 6];
            const t0 = topRing[i];
            const t1 = topRing[(i + 1) % 6];
            b.parts.push(tagged("shade.outside", rod(vec3(0, 0, neckZ + 12), vec3(g0.x, g0.y, girdZ), wireR * 0.85, blackM)));
            b.parts.push(tagged("shade.outside", rod(vec3(g0.x, g0.y, girdZ), vec3(g1.x, g1.y, girdZ), wireR * 0.85, blackM)));
            b.parts.push(tagged("shade.outside", rod(vec3(g0.x, g0.y, girdZ), vec3(t0.x, t0.y, h), wireR * 0.85, blackM)));
            b.parts.push(tagged("shade.outside", rod(vec3(g1.x, g1.y, girdZ), vec3(t0.x, t0.y, h), wireR * 0.85, blackM)));
            b.parts.push(tagged("shade.outside", rod(vec3(t0.x, t0.y, h), vec3(t1.x, t1.y, h), wireR * 0.85, blackM)));
          }
        } else {
          // Tulip wire cage with overlapping petal loops at top
          const nPetals = 12;
          for (let i = 0; i < nPetals; i++) {
            const a = rad(i * (360 / nPetals));
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            const pts: Vec3[] = [
              vec3(20 * ca, 20 * sa, neckZ + 12),
              vec3(headR * 0.72 * ca, headR * 0.72 * sa, neckZ + headH * 0.35),
              vec3(headR * 0.96 * ca, headR * 0.96 * sa, neckZ + headH * 0.78),
              vec3(headR * 1.05 * ca, headR * 1.05 * sa, h),
            ];
            b.parts.push(tagged("shade.outside", tube(pts, wireR * 0.75, vec3(0, 0, 0), blackM, { radialSegments: 5, tubularSegments: 10 })));
          }
          b.parts.push(tagged("shade.outside", { shape: "torus", r: headR * 0.88, tube: wireR * 0.7, at: vec3(0, 0, neckZ + headH * 0.6), segments: 32, material: blackM }));
        }
        bulbAt(0, 0, neckZ + headH * 0.45, Math.min(40, headR * 0.28));
        b.emitters.push({ at: vec3(0, 0, neckZ + headH * 0.45), radiusMm: headR * 0.7, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "industrial-tower": {
        // 16697 / 16711 דקור תעשייתית — Open square riveted tapering iron ladder tower + expanded-metal mesh drum
        const pewterM = metalMaterial("#5b5e54");
        const shH = h * (h > 900 ? 0.24 : 0.38);
        const shZ = h - shH;
        const botHalf = R * 0.62;
        const topHalf = R * 0.26;
        const barW = clamp(R * 0.08, 12, 24);
        // Four leaning square tower legs + horizontal ladder rungs + X braces
        const tiers = h > 900 ? 5 : 3;
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          b.parts.push(tagged("base", rod(vec3(sx * botHalf, sy * botHalf, 0), vec3(sx * topHalf, sy * topHalf, shZ + 20), barW * 0.55, pewterM, 4)));
        }
        for (let k = 0; k < tiers; k++) {
          const t = (k + 0.5) / tiers;
          const tz = t * shZ;
          const half = botHalf + (topHalf - botHalf) * t;
          b.parts.push(tagged("base", box(half * 2, barW * 0.7, barW * 0.8, vec3(0, -half, tz), pewterM)));
          b.parts.push(tagged("base", box(half * 2, barW * 0.7, barW * 0.8, vec3(0, half, tz), pewterM)));
          b.parts.push(tagged("base", box(barW * 0.7, half * 2, barW * 0.8, vec3(-half, 0, tz), pewterM)));
          b.parts.push(tagged("base", box(barW * 0.7, half * 2, barW * 0.8, vec3(half, 0, tz), pewterM)));
        }
        // Wide expanded-metal mesh drum shade with brass riveted bands top & bottom
        const meshM: MaterialRef = { colour: "#4a4d45", kind: "metal", opacity: 0.75, twoSided: true, pattern: { kind: "checks", colours: ["#4a4d45", "#1c1e1b"], sizeMm: 12 } };
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: R, z: shZ }, { r: R, z: h }], at: vec3(0, 0, 0), segments: 36, material: meshM }));
        b.parts.push(tagged("trim", cyl(R * 1.02, Math.max(16, shH * 0.1), vec3(0, 0, shZ), brassM, R * 1.02, 36)));
        b.parts.push(tagged("trim", cyl(R * 1.02, Math.max(16, shH * 0.1), vec3(0, 0, h - Math.max(16, shH * 0.1)), brassM, R * 1.02, 36)));
        bulbAt(0, 0, shZ + shH * 0.45, Math.min(42, R * 0.22));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: R * 0.7, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "laser-scrolls": {
        // 15563 / 15638 / 15725 פיליפ סטארק חיתוך לייזר — Square base, slim central rod flanked by mirror-image baroque C/S scroll wings
        if (variant === "zebra") {
          zebraScrollLamp(b, h, R, chromeM);
          return b;
        }
        const metM = variant === "gold" ? goldM : chromeM;
        const shH = h * (h > 1200 ? 0.26 : 0.34);
        const shZ = h - shH;
        const plateW = Math.min(R * 1.15, 340);
        // Square stepped base plate
        b.parts.push(tagged("base", box(plateW, plateW, 24, vec3(0, 0, 0), metM)));
        b.parts.push(tagged("base", box(plateW * 0.78, plateW * 0.78, 16, vec3(0, 0, 24), metM)));
        // Central slim rod + collar
        b.parts.push(tagged("base", cyl(12, shZ + 40, vec3(0, 0, 40), metM, 11, 12)));
        b.parts.push(tagged("base", cyl(26, 26, vec3(0, 0, shZ * 0.55), metM, 26, 16)));
        // Two mirror-image baroque scroll wings flanking the rod along X
        const wingW = R * 0.62;
        const sTop = shZ * 0.95;
        const sBot = 45;
        for (const sx of [-1, 1]) {
          // Outer sweeping S-scroll
          b.parts.push(
            tagged(
              "base",
              tube(
                [
                  vec3(sx * 18, 0, sBot),
                  vec3(sx * wingW * 0.92, 0, sBot + (sTop - sBot) * 0.22),
                  vec3(sx * wingW * 0.48, 0, sBot + (sTop - sBot) * 0.52),
                  vec3(sx * wingW, 0, sBot + (sTop - sBot) * 0.78),
                  vec3(sx * wingW * 0.52, 0, sTop),
                  vec3(sx * 24, 0, sTop - 35),
                ],
                12,
                vec3(0, 0, 0),
                metM,
                { radialSegments: 6, tubularSegments: 24 },
              ),
            ),
          );
          // Inner curled C-scroll volute
          b.parts.push(
            tagged(
              "base",
              tube(
                [
                  vec3(sx * 20, 0, sBot + (sTop - sBot) * 0.35),
                  vec3(sx * wingW * 0.58, 0, sBot + (sTop - sBot) * 0.48),
                  vec3(sx * wingW * 0.42, 0, sBot + (sTop - sBot) * 0.66),
                  vec3(sx * 18, 0, sBot + (sTop - sBot) * 0.6),
                ],
                9,
                vec3(0, 0, 0),
                metM,
                { radialSegments: 6, tubularSegments: 14 },
              ),
            ),
          );
        }
        // Wide drum or empire shade
        const topR = variant === "gold" ? R * 0.72 : R * 0.96;
        const shM: MaterialRef =
          variant === "zebra"
            ? { colour: "#f4f2ee", kind: "fabric", twoSided: true, pattern: { kind: "stripes", colours: ["#1a1a1c", "#f4f2ee"], widthsMm: [24, 24], direction: "along" } }
            : { ...clothMaterial("#f4f2ee"), twoSided: true };
        b.parts.push(
          tagged("shade.outside", {
            shape: "lathe",
            profile: [{ r: R, z: shZ }, { r: topR, z: h }],
            at: vec3(0, 0, 0),
            segments: 44,
            material: shM,
            ...(variant === "gold" ? { relief: { kind: "fluted", count: 48, depthMm: 6 } } : {}),
          }),
        );
        if (variant === "zebra") {
          // Wide mirror-chrome top & bottom bands
          b.parts.push(tagged("trim", cyl(R + 2, 22, vec3(0, 0, shZ), chromeM, R + 2, 44)));
          b.parts.push(tagged("trim", cyl(topR + 2, 22, vec3(0, 0, h - 22), chromeM, topR + 2, 44)));
        }
        b.parts.push(tagged("bulb", cyl(R * 0.7, 10, vec3(0, 0, shZ + 18), WARM_GLOW_M, R * 0.7, 24)));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: R * 0.6, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "double-rod-bridge": {
        // 46245 מנורת רצפה פיור — Rectangular brass plate, twin parallel brass rods rising through wide low pleated white shade & joining in top bridge
        const rw = Math.max(w, 420);
        const rd = Math.min(d, rw * 0.65);
        // Wave 2 2026-12-28 (Ravid: "just the square of the light needs to be wider than the base"): read
        // off the photo, the plate is 0.62 of the shade's width and the rods stand 0.32 of it apart (they
        // were 0.85 and 0.68 — a plate nearly the shade's width). The shade itself is unchanged; the plan's
        // foot follows (lib/catalog/plan-draw.ts "double-rod-bridge").
        const rodX = rw * 0.16;
        const shH = h * 0.24;
        const shZ = h * 0.66;
        b.parts.push(tagged("base", box(rw * 0.62, rd * 0.75, 24, vec3(0, 0, 0), brassM)));
        b.parts.push(tagged("base", tube([vec3(-rodX, 0, 24), vec3(-rodX, 0, h - 18), vec3(rodX, 0, h - 18), vec3(rodX, 0, 24)], 11, vec3(0, 0, 0), brassM, { radialSegments: 8, tubularSegments: 24, smooth: false })));
        // Second try (Ravid: "should be square"): the photo's shade is a RECTANGLE — four flat pleated
        // white sides round the rods, open top and bottom — not the oval lathe it was. Same width and
        // depth (the plan's head is unchanged), still wider than the plate; the pleats are the crinkle
        // cloth's fine vertical folds.
        const t = 4;
        const pleatedM: MaterialRef = { ...warmFabricM, pattern: { kind: "crinkle" } };
        for (const s of [-1, 1]) {
          b.parts.push(tagged("shade.outside", box(rw, t, shH, vec3(0, s * (rd / 2 - t / 2), shZ), pleatedM)));
          b.parts.push(tagged("shade.outside", box(t, rd - 2 * t, shH, vec3(s * (rw / 2 - t / 2), 0, shZ), pleatedM)));
        }
        b.parts.push(tagged("bulb", cyl(rd * 0.35, 10, vec3(0, 0, shZ + 16), WARM_GLOW_M, rd * 0.35, 20)));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.5), radiusMm: rw * 0.35, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "stacked-discs": {
        // 45495 VALERYA — 9 chunky rough black-stone radiator discs stacked on core + brass stem + wide flat glossy black drum
        // Wave 2 2026-12-28 (Ravid: "the base structure doesnt match at all"), measured from the photo (the
        // drum = the 52 cm): a short rough PLINTH cylinder (0.28 R, the lowest 9 % of the height) under NINE
        // equal LENS-shaped stone discs (0.44 R) stacked edge to edge up to 0.53 h — each bevelled above and
        // below to a thin rim, so deep V grooves part them at the core — a brass flange on the top disc, the
        // brass stem and its cup up into the drum (0.63 h to the top). Dark charcoal stone with a rough grain.
        // ALTERNATIVE (Ravid picks): the discs matte black too, the other reading of his W2 round 2 "keep the
        // base black" — the whole stone base, not only the plinth. Their upper bevels still take the bulb's light.
        const stoneM: MaterialRef = { colour: "#0b0b0c", kind: "matte" };
        const shZ = h * 0.633;
        const plinthH = h * 0.087;
        const stackTop = h * 0.527;
        const plinthR = R * 0.28;
        // The plinth black (Ravid's W2 round 2: "nice, just keep the base black"); the discs stay the stone.
        const plinthM: MaterialRef = { colour: "#141416", kind: "matte" };
        b.parts.push(tagged("base", cyl(plinthR, plinthH, vec3(0, 0, 0), plinthM, plinthR * 0.97, 32)));
        const nDiscs = 9;
        const p = (stackTop - plinthH) / nDiscs;
        const core = R * 0.29;
        const rim = R * 0.44;
        for (let i = 0; i < nDiscs; i++) {
          const z0 = plinthH + i * p;
          const top = i === nDiscs - 1;
          const disc = [
            { r: core, z: 0 },
            { r: R * 0.39, z: p * 0.2 },
            { r: rim * 0.985, z: p * 0.4 },
            { r: rim, z: p * 0.5 },
            { r: rim * 0.97, z: p * 0.6 },
            { r: R * 0.38, z: p * 0.8 },
            { r: top ? R * 0.33 : core, z: p * 0.99 },
            ...(top ? [{ r: 1, z: p }] : []),
          ];
          b.parts.push(tagged("base", { shape: "lathe", profile: disc, at: vec3(0, 0, z0), segments: 44, material: stoneM }));
        }
        b.parts.push(tagged("base", cyl(R * 0.16, 6, vec3(0, 0, stackTop), brassM, R * 0.16, 28)));
        // Brass stem and its cup under the drum
        b.parts.push(tagged("stem", cyl(10, shZ - stackTop + 20, vec3(0, 0, stackTop + 6), brassM, 10, 12)));
        b.parts.push(tagged("stem", cyl(18, 22, vec3(0, 0, shZ - 12), brassM, 20, 16)));
        // Wide flat glossy-black drum shade
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: R, z: shZ }, { r: R * 0.99, z: h }], at: vec3(0, 0, 0), segments: 48, material: { colour: "#18181b", kind: "gloss", twoSided: true } }));
        b.parts.push(tagged("bulb", cyl(R * 0.72, 8, vec3(0, 0, shZ + 12), WARM_GLOW_M, R * 0.72, 24)));
        b.emitters.push({ at: vec3(0, 0, shZ + (h - shZ) * 0.45), radiusMm: R * 0.6, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "oval-cylinder": {
        // 46380 LOREN — Black base ring, tall offset linen cylinder rising through wide low oval open linen band shade.
        // Wave 1 2026-12-28 (Ravid: "see that the material is בד, and see that the vertical is not in the middle"):
        // both in a woven linen (ClothPrintPattern "linen"), and the column where the photo has it — back against
        // the oval's far wall (just clear of it) and a fifth of the oval's half-width to the right of its middle.
        const rx = Math.max(w, d) / 2;
        const ry = Math.min(w, d) / 2;
        const linenM: MaterialRef = { ...clothMaterial("#ebe2d2"), twoSided: true, pattern: { kind: "linen" } };
        const colR = rx * 0.36;
        const colX = rx * 0.2;
        // The farthest back the column stands with every point of it inside the oval (2 mm clear): the oval
        // read at the column's back edge, round its rim.
        const inside = (y: number) => Array.from({ length: 36 }, (_, i) => (i / 36) * Math.PI * 2).every((t) => ((colX + Math.cos(t) * colR) / (rx - 2)) ** 2 + ((y + Math.sin(t) * colR) / (ry - 2)) ** 2 <= 1);
        let colY = 0;
        while (colY > -ry && inside(colY - 1)) colY -= 1;
        b.parts.push(tagged("base", cyl(rx * 0.42, 18, vec3(colX, colY, 0), blackM, rx * 0.42, 32)));
        // Rising linen cylinder column
        b.parts.push(tagged("stem", cyl(colR, h * 0.95, vec3(colX, colY, 18), linenM, colR, 32)));
        // Wide low oval open linen band shade
        const shH = h * 0.34;
        const shZ = h * 0.52;
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: rx, z: shZ }, { r: rx, z: shZ + shH }], at: vec3(0, 0, 0), segments: 44, scaleY: ry / rx, material: linenM }));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.5), radiusMm: rx * 0.5, colour: ENVELOPE.bulb, strength: 0.9 });
        return b;
      }

      case "double-drum": {
        // 46376 PASCADO — Black disc base, slim black rod poking ABOVE a wide white drum + second smaller drum hanging below it
        b.parts.push(tagged("base", cyl(R * 0.42, 18, vec3(0, 0, 0), blackM, R * 0.42, 32)));
        b.parts.push(tagged("stem", cyl(8, h * 0.96, vec3(0, 0, 18), blackM, 8, 12)));
        b.parts.push(tagged("finial", sphere(12, vec3(0, 0, h * 0.98), blackM)));
        const topZ = h * 0.62;
        const topH = h * 0.24;
        const subZ = h * 0.44;
        const subH = h * 0.16;
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: R, z: topZ }, { r: R, z: topZ + topH }], at: vec3(0, 0, 0), segments: 44, material: warmFabricM }));
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: R * 0.6, z: subZ }, { r: R * 0.6, z: subZ + subH }], at: vec3(0, 0, 0), segments: 36, material: warmFabricM }));
        b.parts.push(tagged("bulb", cyl(R * 0.5, 8, vec3(0, 0, subZ + 12), WARM_GLOW_M, R * 0.5, 20)));
        b.emitters.push({ at: vec3(0, 0, topZ + topH * 0.4), radiusMm: R * 0.6, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "hanging-arm": {
        // 46377 LISA — Wide flat black disc base, offset vertical post, top horizontal arm from which a wide low cream drum HANGS down
        const discR = R * 0.82;
        const postX = -discR * 0.85;
        b.parts.push(tagged("base", cyl(discR, 18, vec3(0, 0, 0), blackM, discR, 36)));
        asArm(b, "0", () => b.parts.push(tagged("arm", tube([vec3(postX, 0, 18), vec3(postX, 0, h - 18), vec3(0, 0, h - 18), vec3(0, 0, h - 65)], 9, vec3(0, 0, 0), blackM, { radialSegments: 8, tubularSegments: 24, smooth: false }))));
        const shH = h * 0.34;
        const shZ = h - 65 - shH;
        const shR = R * 0.78;
        onArm(b, "0", () => {
          b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: shR, z: shZ }, { r: shR, z: shZ + shH }], at: vec3(0, 0, 0), segments: 44, material: warmFabricM }));
          b.parts.push(tagged("bulb", cyl(shR * 0.72, 8, vec3(0, 0, shZ + 14), WARM_GLOW_M, shR * 0.72, 24)));
          b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: shR * 0.6, colour: ENVELOPE.bulb, strength: 1 });
        });
        return b;
      }

      case "ebony-block": {
        // 45470 STEFANO — Rectangular brass plate, striped dark ebony block, brass stem, wide oval half-ellipse white linen shade with black piping
        const rx = Math.max(w, d) / 2;
        const ry = Math.min(w, d) / 2;
        const ebonyM: MaterialRef = { colour: "#2c221b", kind: "gloss", pattern: { kind: "stripes", colours: ["#1f1812", "#4e3928"], widthsMm: [14, 10], direction: "along" } };
        const blockH = h * 0.48;
        b.parts.push(tagged("base", box(rx * 0.86, ry * 0.82, 16, vec3(0, 0, 0), brassM)));
        b.parts.push(tagged("base", box(rx * 0.68, ry * 0.64, blockH, vec3(0, 0, 16), ebonyM)));
        const shZ = h * 0.58;
        const shH = h * 0.42;
        b.parts.push(tagged("stem", cyl(9, shZ - blockH + 20, vec3(0, 0, 16 + blockH), brassM, 9, 10)));
        const bellPts = [
          { r: rx, z: shZ },
          { r: rx * 0.96, z: shZ + shH * 0.38 },
          { r: rx * 0.8, z: shZ + shH * 0.74 },
          { r: rx * 0.48, z: h },
        ];
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: bellPts, at: vec3(0, 0, 0), segments: 44, scaleY: ry / rx, material: warmFabricM }));
        b.parts.push(tagged("trim", { shape: "torus", r: rx, tube: 4, at: vec3(0, 0, shZ), segments: 44, material: blackM }));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.4), radiusMm: rx * 0.5, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "side-diamond": {
        // 16716 דיימונד כלוב גיאומטרי — Faceted black iron-rod diamond lying ON ITS SIDE directly on the table, exposed amber Edison bulb along axis
        // Wave 2 2026-12-28 (Ravid: "should look mor like diamond shape"): a CUT DIAMOND, not a spindle
        // pointed at both ends — a flat octagonal TABLE at one end, a short crown of zigzag star facets out to
        // the widest GIRDLE, then a long pavilion (a zigzag band to a lower break ring, then straight rods)
        // to the CULET point, where the socket is. It lies as the photo has it: on its girdle and its culet,
        // so its axis tips down toward the point; the bulb inside along the axis, the cord off the point.
        const N = 8;
        const Rg = Math.min(h, d) * 0.5;
        const L = Math.max(w, d) * 0.95;
        const uG = Rg * 0.35;
        const uB = uG + (L - uG) * 0.35;
        const tilt = Math.atan2(Rg, L - uG);
        const ca = Math.cos(tilt);
        const sa = Math.sin(tilt);
        // (u along the axis from the table, v across, t up off the axis) → room, before the lift onto the table
        const raw = (u: number, v: number, t: number) => vec3(u * ca + t * sa, v, -u * sa + t * ca);
        const ring = (u: number, r: number, off: number) => Array.from({ length: N }, (_, i) => {
          const a = ((i + off) / N) * Math.PI * 2;
          return raw(u, Math.cos(a) * r, Math.sin(a) * r);
        });
        const table = ring(0, Rg * 0.56, 0.5);
        const girdle = ring(uG, Rg, 0);
        const brk = ring(uB, Rg * 0.8, 0.5);
        const culet = raw(L, 0, 0);
        const all = [...table, ...girdle, ...brk, culet];
        const dz = -Math.min(...all.map((q) => q.z)) + 4.5;
        const dx = -(Math.min(...all.map((q) => q.x)) + Math.max(...all.map((q) => q.x))) / 2;
        const put = (q: Vec3) => vec3(q.x + dx, q.y, q.z + dz);
        const wireR = 4.5;
        const edge = (a: Vec3, c: Vec3) => b.parts.push(tagged("shade.outside", rod(put(a), put(c), wireR, blackM)));
        for (let i = 0; i < N; i++) {
          const j = (i + 1) % N;
          edge(table[i], table[j]);
          edge(table[i], girdle[i]);
          edge(table[i], girdle[j]);
          edge(girdle[i], girdle[j]);
          edge(girdle[i], brk[i]);
          edge(girdle[j], brk[i]);
          edge(brk[i], brk[j]);
          edge(brk[i], culet);
        }
        // The socket just inside the culet and an amber Edison bulb along the axis toward the table
        const at = (u: number) => put(raw(u, 0, 0));
        b.parts.push(tagged("base", rod(at(L - 18), at(L - L * 0.2), 19, blackM, 14)));
        b.parts.push(tagged("bulb", rod(at(L - L * 0.2), at(L - L * 0.32), 15, { colour: "#f2c477", kind: "glass", opacity: 0.4 }, 14)));
        const bc = at(L - L * 0.42);
        b.parts.push(tagged("bulb", sphere(Math.min(46, Rg * 0.3), bc, { colour: "#f2c477", kind: "glass", opacity: 0.4 })));
        b.parts.push(tagged("bulb", rod(at(L - L * 0.3), at(L - L * 0.48), 2.6, emissiveMaterial("#ffb347"), 6)));
        // The cord leaves the point along the table
        const tip = at(L);
        b.parts.push(tagged("base", rod(tip, vec3(tip.x + 140, tip.y + 40, 3), 3, blackM, 6)));
        b.emitters.push({ at: bc, radiusMm: Rg * 0.8, colour: ENVELOPE.bulb, strength: 1.1 });
        return b;
      }

      case "shepherd-twin": {
        // 46248 UNITY / 15652 טיפאני שני פנסים — Tall post splitting into 2 arched shepherd's-crook / S-scroll arms hanging 2 globes or Tiffany lanterns
        const isTiffany = variant === "tiffany";
        const pm = isTiffany ? brassM : blackM;
        const footR = R * 0.48;
        b.parts.push(tagged("base", lathe([{ r: footR, z: 0 }, { r: footR * 0.96, z: 22 }, { r: footR * 0.4, z: 58 }, { r: 16, z: 90 }], vec3(0, 0, 0), pm)));
        if (isTiffany) {
          // Pierced brass ball with red jewel cabochons on stem. The ball is `trim` with its jewels — ONE
          // ornament threaded on the post, never the stem: as `stem` it joined the post's turned stack, and a
          // stem tile folded it into the lathe and left the jewels in the air (PR #70 review, #3).
          b.parts.push(tagged("trim", sphere(R * 0.24, vec3(0, 0, h * 0.32), pm)));
          for (let i = 0; i < 8; i++) {
            const p = polar(R * 0.24, i * 45);
            b.parts.push(tagged("trim", sphere(8, vec3(p.x, p.y, h * 0.32), { colour: "#b81c2c", kind: "gloss" })));
          }
        }
        const spanX = R * 0.64;
        // UNITY's arms are each a PERFECT half circle (Ravid's SRV1 note, 2026-12-27: "the curve is not a
        // perfect half circle like the real one"): leaving the post straight up, over, and straight down
        // above the globe — its diameter the post-to-globe span, its top the lamp's top. So the post
        // rises to the circle's centre line. The Tiffany lanterns keep their scroll arms, as approved.
        const arcR = spanX / 2;
        const splitZ = isTiffany ? h * 0.72 : h - arcR;
        b.parts.push(tagged("stem", cyl(12, isTiffany ? splitZ : splitZ - 30, vec3(0, 0, 30), pm, 10, 12)));
        // The lantern or globe hung from the arm out on side sx.
        const head = (sx: number) => {
          if (isTiffany) {
            const lR = R * 0.34;
            const lH = h * 0.36;
            const lz = h * 0.84 - lH;
            const tiffM: MaterialRef = { colour: "#f0c97a", kind: "glass", opacity: 0.85, pattern: { kind: "checks", colours: ["#e8b85a", "#a33a2c"], sizeMm: 18 } };
            b.parts.push(tagged("shade.outside", lathe([{ r: lR * 0.2, z: 0 }, { r: lR * 0.92, z: lH * 0.28 }, { r: lR, z: lH * 0.5 }, { r: lR * 0.72, z: lH * 0.82 }, { r: lR * 0.35, z: lH }], vec3(sx * spanX, 0, lz), tiffM)));
            b.parts.push(tagged("trim", cyl(lR * 1.02, 16, vec3(sx * spanX, 0, lz + lH * 0.45), pm, lR * 1.02, 24)));
            b.parts.push(tagged("finial", lathe([{ r: 1, z: 0 }, { r: 10, z: 22 }, { r: 18, z: 36 }], vec3(sx * spanX, 0, lz - 36), pm)));
            b.emitters.push({ at: vec3(sx * spanX, 0, lz + lH * 0.5), radiusMm: lR * 0.9, colour: ENVELOPE.bulb, strength: 0.9 });
          } else {
            const gr = R * 0.32;
            const gz = h * 0.82 - gr;
            b.parts.push(tagged("trim", cyl(gr * 0.32, 26, vec3(sx * spanX, 0, gz + gr - 6), pm, gr * 0.24, 16)));
            b.parts.push(tagged("shade.outside", { shape: "lathe", profile: sphereProfile(gr), at: vec3(sx * spanX, 0, gz - gr), segments: 28, material: opalM }));
            b.emitters.push({ at: vec3(sx * spanX, 0, gz), radiusMm: gr * 0.9, colour: ENVELOPE.bulb, strength: 0.95 });
          }
        };
        // A globe's cap top (head's trim, 26 mm tall from h * 0.82 - 6): a half-circle arm drops into it.
        const capTop = h * 0.82 + 20;
        const armPoints = (sx: number): Vec3[] => {
          if (isTiffany) return [vec3(0, 0, splitZ), vec3(sx * spanX * 0.35, 0, h * 0.95), vec3(sx * spanX * 0.82, 0, h * 0.98), vec3(sx * spanX, 0, h * 0.86)];
          // The half circle, densely sampled so the smoothed tube follows the circle itself.
          const pts: Vec3[] = [];
          for (let i = 0; i <= 24; i++) {
            const a = Math.PI * (1 - i / 24);
            pts.push(vec3(sx * (arcR + arcR * Math.cos(a)), 0, splitZ + arcR * Math.sin(a)));
          }
          // …then straight down into the globe's cap.
          const drop = splitZ - (capTop - 6);
          if (drop > 4) for (const f of [0.5, 1]) pts.push(vec3(sx * spanX, 0, splitZ - drop * f));
          return pts;
        };
        for (const sx of [-1, 1]) {
          const id = sx < 0 ? "0" : "1";
          const points = armPoints(sx);
          asArm(b, id, () => b.parts.push(tagged("arm", tube(points, 7, vec3(0, 0, 0), pm, { radialSegments: 8, tubularSegments: isTiffany ? 18 : 48 }))));
          onArm(b, id, () => head(sx));
        }
        return b;
      }

      case "standing-chandelier": {
        // 46246 שנדליר עומד 13 קנים — Tall crystal baluster column + 2 staggered tiers of 13 curved crystal S-arms + dark grey shades + crystal garlands
        return standingCrystal(b, R, h);
      }

      case "street-post": {
        // 16701 מגה 5 / 15742 טוסקני 3 / 15641 פריזאי 3 / 46247 סינגל / 16700 פנס כביש קוברה
        const postM = variant === "parisian" ? metalMaterial("#f0eee9") : variant === "cobra" ? metalMaterial("#8a8f96") : variant === "five" ? darkBronzeM : blackM;
        if (variant === "cobra") {
          // 16700 פנס כביש 4.10 מטר — Smooth sweeping cobra-head streetlight pole + flat elongated lens-down luminaire
          const baseX = -w * 0.35;
          b.parts.push(tagged("base", cyl(120, 45, vec3(baseX, 0, 0), postM, 95, 16)));
          b.parts.push(
            tagged(
              "base",
              tube(
                [
                  vec3(baseX, 0, 40),
                  vec3(baseX, 0, h * 0.72),
                  vec3(baseX + w * 0.14, 0, h * 0.92),
                  vec3(baseX + w * 0.48, 0, h * 0.97),
                  vec3(baseX + w * 0.72, 0, h * 0.96),
                ],
                42,
                vec3(0, 0, 0),
                postM,
                { radii: [58, 42, 32, 26, 22], radialSegments: 10, tubularSegments: 24 },
              ),
            ),
          );
          // Cobra luminaire head (flat elongated grey shell + bright warm lens facing down)
          const hx = baseX + w * 0.78;
          const hz = h * 0.955;
          b.parts.push(tagged("shade.outside", box(380, 170, 68, vec3(hx, 0, hz - 20), postM)));
          b.parts.push(tagged("bulb", box(310, 130, 18, vec3(hx, 0, hz - 32), WARM_GLOW_M)));
          b.emitters.push({ at: vec3(hx, 0, hz - 50), radiusMm: 350, colour: ENVELOPE.bulb, strength: 1.5 });
          return b;
        }
        // Classic Victorian / Tuscan / Parisian / Single street-lamp post
        const plinthW = clamp(R * 0.65, 220, 440);
        if (variant === "") tuscanPostBody(b, h, plinthW, postM);
        else b.parts.push(tagged("base", box(plinthW, plinthW, h * 0.04, vec3(0, 0, 0), postM)));
        if (variant !== "") b.parts.push(
          tagged(
            "base",
            lathe(
              [
                { r: plinthW * 0.44, z: h * 0.04 },
                { r: plinthW * 0.38, z: h * 0.14 },
                { r: plinthW * 0.28, z: h * 0.24 },
                { r: plinthW * 0.16, z: h * 0.3 },
                { r: plinthW * 0.12, z: h * 0.76 },
                { r: plinthW * 0.22, z: h * 0.8 },
                { r: plinthW * 0.14, z: h * 0.82 },
              ],
              vec3(0, 0, 0),
              postM,
            ),
          ),
        );
        const capZ = h * 0.8;
        const lanH = h * (variant === "single" ? 0.22 : 0.18);
        const lanR = clamp(R * (variant === "single" ? 0.78 : 0.32), 110, 210);
        if (variant === "single") {
          addCarriageLantern(b, 0, 0, capZ - 20, lanR, lanH, postM, clearGlassM, 6);
        } else if (variant === "five") {
          // Central lantern on top + 4 S-scroll arms
          addCarriageLantern(b, 0, 0, capZ + lanH * 0.2, lanR * 1.1, lanH * 1.05, postM, opalM, 6);
          const armR = R * 0.68;
          for (let i = 0; i < 4; i++) {
            const p = polar(armR, i * 90 + 45);
            asArm(b, String(i), () => b.parts.push(sScrollTube(vec3(0, 0, capZ - 40), vec3(p.x, p.y, capZ - 10), 14, 90, postM, "arm")));
            onArm(b, String(i), () => addCarriageLantern(b, p.x, p.y, capZ - 10, lanR, lanH, postM, opalM, 6));
          }
        } else {
          // 3-head Parisian / Tuscan: central raised head + 2 scrolled side arms. The Tuscan's own lantern
          // (tuscanLantern — Ravid's W1b note, 2026-12-28: "just the hanging thing"); the Parisian's as before.
          const armR = R * 0.65;
          const lantern = (x: number, z: number) => (variant === "" ? tuscanLantern(b, x, 0, z, lanR, lanH, postM, clearGlassM) : addCarriageLantern(b, x, 0, z, lanR, lanH, postM, clearGlassM, 6));
          lantern(0, capZ + lanH * 0.15);
          for (const sx of [-1, 1]) {
            const id = sx < 0 ? "0" : "1";
            asArm(b, id, () => b.parts.push(sScrollTube(vec3(0, 0, capZ - 50), vec3(sx * armR, 0, capZ - 20), 12, 80, postM, "arm")));
            onArm(b, id, () => lantern(sx * armR, capZ - 20));
          }
        }
        return b;
      }

      case "vianna-totem": {
        // 46388 VIANNA — 5 touching spheres: large yellow ball, small yellow ball, lit opal globe, small yellow ball, lit opal globe + top rod
        const yellowM: MaterialRef = { colour: "#e4b92c", kind: "gloss" };
        const balls: { r: number; mat: MaterialRef; glow?: boolean }[] = [
          { r: R * 0.92, mat: yellowM },
          { r: R * 0.44, mat: yellowM },
          { r: R * 0.88, mat: opalM, glow: true },
          { r: R * 0.44, mat: yellowM },
          { r: R * 0.84, mat: opalM, glow: true },
        ];
        const totalD = balls.reduce((s, q) => s + q.r * 2, 0);
        const scaleZ = (h * 0.9) / totalD;
        let cz = 0;
        for (const ball of balls) {
          const br = ball.r * scaleZ;
          b.parts.push(tagged(ball.glow ? "shade.outside" : "base", { shape: "lathe", profile: sphereProfile(br), at: vec3(0, 0, cz), segments: 32, material: ball.mat }));
          if (ball.glow) b.emitters.push({ at: vec3(0, 0, cz + br), radiusMm: br * 1.1, colour: ENVELOPE.bulb, strength: 0.9 });
          cz += br * 1.94;
        }
        b.parts.push(tagged("finial", cyl(8, h - cz, vec3(0, 0, cz), yellowM, 8, 12)));
        return b;
      }

      case "glass-rods-base": {
        // 45497 SOPHIA — 20 clear vertical glass rods held between 2 brass collars around brass core on brass disc + champagne empire shade
        const shH = h * 0.36;
        const shZ = h - shH;
        const baseTop = shZ * 0.86;
        b.parts.push(tagged("base", cyl(R * 0.56, 18, vec3(0, 0, 0), brassM, R * 0.54, 32)));
        b.parts.push(tagged("stem", cyl(14, shZ + 20, vec3(0, 0, 18), brassM, 14, 12)));
        // Lower & upper brass collars. The rod tube is clearly NARROWER than the brass disc it stands on
        // (Ravid's SRV1 note, 2026-12-27: "the tube body should be smaller than the base" — in the photo
        // the collars are ~0.64 of the disc's width; at R * 0.4 they were 0.82): the ring at R * 0.3,
        // its rods scaled with it so the wall of rods keeps its rod-to-gap look.
        const rodRingR = R * 0.3;
        const rodR = 6;
        b.parts.push(tagged("trim", cyl(rodRingR + 10, 18, vec3(0, 0, 20), brassM, rodRingR + 10, 32)));
        b.parts.push(tagged("trim", cyl(rodRingR + 10, 18, vec3(0, 0, baseTop - 18), brassM, rodRingR + 10, 32)));
        for (let i = 0; i < 20; i++) {
          const p = polar(rodRingR, i * 18);
          b.parts.push(tagged("base", cyl(rodR, baseTop - 36, vec3(p.x, p.y, 38), CRYSTAL_M, rodR, 8)));
        }
        // The shade is a REFLECTIVE champagne (the same note: "the lamp colour is more reflective") — a
        // satin metallic, as the photo's sheen reads, never the matte cloth it was.
        const champM: MaterialRef = { colour: "#b3a58e", kind: "metal", shine: "satin", twoSided: true };
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: R, z: shZ }, { r: R * 0.72, z: h }], at: vec3(0, 0, 0), segments: 44, material: champM }));
        b.parts.push(tagged("trim", { shape: "torus", r: R, tube: 4, at: vec3(0, 0, shZ), segments: 44, material: brassM }));
        b.parts.push(tagged("trim", { shape: "torus", r: R * 0.72, tube: 4, at: vec3(0, 0, h), segments: 44, material: brassM }));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: R * 0.6, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "open-cone-rings": {
        // 15732 קונוס טבעות (white open interlocking wire-ring cone) / 46244 אייפל (dark bronze open lattice cylinder)
        const isEiffel = variant === "eiffel";
        const colM = isEiffel ? darkBronzeM : metalMaterial("#f4f2ee");
        const shH = h * 0.28;
        const shZ = h - shH;
        const botR = R * (isEiffel ? 0.42 : 0.62);
        const topR = R * (isEiffel ? 0.36 : 0.24);
        b.parts.push(tagged("base", cyl(botR * 1.15, 20, vec3(0, 0, 0), colM, botR * 1.05, 32)));
        b.parts.push(tagged("base", cyl(12, shZ + 30, vec3(0, 0, 20), colM, 10, 10)));
        // Spiral criss-cross open wire lattice sleeve
        const nHelix = 12;
        for (const dir of [-1, 1]) {
          for (let i = 0; i < nHelix; i++) {
            const a0 = (i / nHelix) * Math.PI * 2;
            const pts: Vec3[] = [];
            for (let s = 0; s <= 12; s++) {
              const t = s / 12;
              const r = botR + (topR - botR) * t;
              const a = a0 + dir * t * Math.PI * 1.4;
              pts.push(vec3(r * Math.cos(a), r * Math.sin(a), 20 + t * (shZ - 20)));
            }
            b.parts.push(tagged("base", tube(pts, 4, vec3(0, 0, 0), colM, { radialSegments: 5, tubularSegments: 16 })));
          }
        }
        // Horizontal rings
        for (const t of [0.02, 0.5, 0.98]) {
          b.parts.push(tagged("base", { shape: "torus", r: botR + (topR - botR) * t, tube: 5, at: vec3(0, 0, 20 + t * (shZ - 20)), segments: 32, material: colM }));
        }
        const shTopR = isEiffel ? R : R * 0.68;
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: R, z: shZ }, { r: shTopR, z: h }], at: vec3(0, 0, 0), segments: 44, material: warmFabricM }));
        b.parts.push(tagged("bulb", cyl(R * 0.72, 10, vec3(0, 0, shZ + 18), WARM_GLOW_M, R * 0.72, 24)));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: R * 0.6, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "crystal-column": {
        // 15640 עמוד קריסטל — Stacked clear crystal spheres, faceted cylinders & square prism block on embossed gold dome & black disc + metallic violet shade
        const shH = h * 0.28;
        const shZ = h - shH;
        const colH = shZ - 110;
        b.parts.push(tagged("base", cyl(R * 0.62, 24, vec3(0, 0, 0), blackM, R * 0.62, 32)));
        b.parts.push(tagged("base", lathe([{ r: R * 0.54, z: 24 }, { r: R * 0.48, z: 68 }, { r: R * 0.25, z: 110 }], vec3(0, 0, 0), goldM)));
        b.parts.push(tagged("base", cyl(12, shZ + 20, vec3(0, 0, 110), goldM, 12, 10)));
        // Stacked cut-crystal elements: square block, faceted cylinder, sphere, faceted cylinder, sphere
        const b1 = colH * 0.22;
        b.parts.push(tagged("base", box(R * 0.42, R * 0.42, b1, vec3(0, 0, 110), CRYSTAL_M)));
        b.parts.push(tagged("base", cyl(R * 0.22, colH * 0.28, vec3(0, 0, 110 + b1), CRYSTAL_M, R * 0.2, 8)));
        b.parts.push(tagged("base", { shape: "sphere", r: R * 0.26, at: vec3(0, 0, 110 + colH * 0.6), segments: 12, material: CRYSTAL_M }));
        b.parts.push(tagged("base", cyl(R * 0.18, colH * 0.24, vec3(0, 0, 110 + colH * 0.72), CRYSTAL_M, R * 0.16, 8)));
        const violetM: MaterialRef = { colour: "#6a5488", kind: "metal", twoSided: true };
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: R, z: shZ }, { r: R * 0.68, z: h }], at: vec3(0, 0, 0), segments: 44, material: violetM }));
        b.parts.push(tagged("bulb", cyl(R * 0.72, 10, vec3(0, 0, shZ + 16), WARM_GLOW_M, R * 0.72, 24)));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: R * 0.6, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "table-birdcage": {
        // 16676 (tabletop) — Dense gold vertical bars, domed top with curled swan-neck hook, 3 flat band rings, deep solid base tray + Edison bulb
        const trayH = h * 0.14;
        const bodyH = h * 0.56;
        const domeH = h * 0.2;
        const domeZ = trayH + bodyH;
        b.parts.push(tagged("base", cyl(R * 0.96, trayH, vec3(0, 0, 0), goldM, R, 36)));
        // 32 dense vertical gold bars + dome arch
        const prof = [
          { r: R * 0.95, z: trayH },
          { r: R * 0.95, z: domeZ },
          { r: R * 0.82, z: domeZ + domeH * 0.45 },
          { r: R * 0.46, z: domeZ + domeH * 0.82 },
          { r: R * 0.12, z: domeZ + domeH },
        ];
        b.parts.push(...verticalWireCage(prof, vec3(0, 0, 0), 32, 2.6, goldM, [0, 1, 4]).map((q) => tagged("shade.outside", q)));
        // 3 wide flat gold structural band rings
        for (const zb of [trayH + bodyH * 0.35, trayH + bodyH * 0.72, domeZ]) {
          b.parts.push(tagged("trim", cyl(R * 0.97, 14, vec3(0, 0, zb), goldM, R * 0.97, 36)));
        }
        // Inner bowl canopy + Edison bulb hanging on cord
        b.parts.push(tagged("finial", lathe([{ r: R * 0.38, z: 0 }, { r: R * 0.12, z: 28 }], vec3(0, 0, domeZ + domeH - 30), goldM)));
        // Curled swan-neck hook on top
        b.parts.push(tagged("finial", tube([vec3(0, 0, domeZ + domeH), vec3(0, 0, h - 20), vec3(24, 0, h), vec3(42, 0, h - 22), vec3(28, 0, h - 40)], 5, vec3(0, 0, 0), goldM)));
        b.parts.push(tagged("arm", cyl(3, bodyH * 0.35, vec3(0, 0, domeZ - bodyH * 0.35), blackM, 3, 6)));
        bulbAt(0, 0, trayH + bodyH * 0.48, Math.min(44, R * 0.32));
        b.emitters.push({ at: vec3(0, 0, trayH + bodyH * 0.48), radiusMm: R * 0.8, colour: ENVELOPE.bulb, strength: 1.1 });
        return b;
      }

      case "moroccan-stand": {
        // 34988 מנורת רצפה מרוקאית — Ravid's W1 note (2026-12-28): "it is like a T every stand have 2 in each
        // side, and the element itself doesnt have the same pattern - עיטורים". A brass pole on its round
        // foot, ONE crossbar over its top drooping to a crook at each end (one run, as double-empire's: a
        // lantern tied to each end, f 0 and f 1), and from each a pierced Moroccan lantern in its own
        // ornament (moroccanLantern): a wave of light round its belly, medallions above and below it, a
        // turned stem over it and a long tail under it. The plan draws the same T (plan-draw.ts).
        const L = Math.max(w, 900);
        const lanR = clamp(d * 0.5, 130, 190);
        const span = L / 2 - lanR;
        b.parts.push(tagged("base", cyl(180, 26, vec3(0, 0, 0), brassM, 150, 32)));
        b.parts.push(tagged("stem", cyl(14, h * 0.88 - 26, vec3(0, 0, 26), brassM, 12, 14)));
        b.parts.push(tagged("finial", lathe([{ r: 16, z: 0 }, { r: 22, z: 18 }, { r: 4, z: 52 }], vec3(0, 0, h * 0.94), brassM)));
        asArm(b, "0", () =>
          b.parts.push(
            tagged(
              "arm",
              tube(
                [
                  vec3(-span, 0, h * 0.93),
                  vec3(-span * 0.92, 0, h * 0.975),
                  vec3(-span * 0.55, 0, h * 0.99),
                  vec3(0, 0, h * 0.965),
                  vec3(span * 0.55, 0, h * 0.99),
                  vec3(span * 0.92, 0, h * 0.975),
                  vec3(span, 0, h * 0.93),
                ],
                11,
                vec3(0, 0, 0),
                brassM,
                { radialSegments: 10, tubularSegments: 36 },
              ),
            ),
          ),
        );
        for (const sx of [-1, 1]) onArm(b, "0", () => moroccanLantern(b, sx * span, 0, h * 0.93, lanR), sx < 0 ? 0 : 1);
        return b;
      }

      case "branching-tripod": {
        // 34986 METAL 3 אהילים — Outward-curving brass tripod legs + central stem branching into 3 brass cones at 3 staggered heights
        const hubZ = h * 0.22;
        for (const a of [90, 210, 330]) {
          const p = polar(R * 0.72, a);
          const pMid = polar(R * 0.3, a);
          b.parts.push(tagged("base", tube([vec3(p.x, p.y, 0), vec3(pMid.x, pMid.y, hubZ * 0.7), vec3(0, 0, hubZ)], 10, vec3(0, 0, 0), brassM)));
        }
        b.parts.push(tagged("base", cyl(12, h * 0.65, vec3(0, 0, hubZ), brassM, 10, 12)));
        const headCfg = [
          { a: 0, reach: 0, z: h * 0.88, r: R * 0.34, shH: h * 0.12 },
          { a: 120, reach: R * 0.56, z: h * 0.72, r: R * 0.32, shH: h * 0.11 },
          { a: 240, reach: R * 0.58, z: h * 0.58, r: R * 0.32, shH: h * 0.11 },
        ];
        // The top head stands on the stem; each other on an arm of its own, tied to its end.
        let arm = 0;
        for (const hc of headCfg) {
          const p = polar(hc.reach, hc.a);
          const head = () => {
            b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: hc.r, z: 0 }, { r: hc.r * 0.22, z: hc.shH }], at: vec3(p.x, p.y, hc.z), segments: 32, material: { ...brassM, twoSided: true } }));
            b.parts.push(tagged("bulb", sphere(22, vec3(p.x, p.y, hc.z + 18), WARM_GLOW_M)));
            b.emitters.push({ at: vec3(p.x, p.y, hc.z + 20), radiusMm: hc.r, colour: ENVELOPE.bulb, strength: 0.85 });
          };
          if (hc.reach > 1) {
            const id = String(arm++);
            asArm(b, id, () => b.parts.push(tagged("arm", tube([vec3(0, 0, hc.z - 140), vec3(p.x * 0.55, p.y * 0.55, hc.z - 40), vec3(p.x, p.y, hc.z)], 8, vec3(0, 0, 0), brassM))));
            onArm(b, id, head);
          } else head();
        }
        return b;
      }

      case "feather-drum": {
        // 15766 אהיל נוצות — Slim polished gold stem with faceted crystal bead & collar on gold disc + big fluffy white feather drum
        // The drum is the stored Ø and about half the height, as in the photo: its feathers reach R and
        // the top, never past them (they reached 1.14 R and the drum was 0.38 h — fix cycle 2, Round 3).
        const shH = h * 0.52;
        const shZ = h - shH;
        b.parts.push(tagged("base", cyl(R * 0.44, 18, vec3(0, 0, 0), goldM, R * 0.4, 32)));
        b.parts.push(tagged("stem", cyl(10, shZ + 30, vec3(0, 0, 18), goldM, 10, 12)));
        b.parts.push(tagged("trim", { shape: "sphere", r: 28, at: vec3(0, 0, shZ * 0.45), segments: 8, material: CRYSTAL_M }));
        b.parts.push(tagged("trim", { shape: "torus", r: 24, tube: 7, at: vec3(0, 0, shZ * 0.72), segments: 12, material: CRYSTAL_M }));
        const featherM: MaterialRef = { ...clothMaterial("#faf8f5"), twoSided: true };
        const tuft = clamp(R * 0.2, 24, 52);
        // A tuft's lumps push its outline out by up to 1.5× its r (lib/scene/organic.ts lumpField): the ring
        // sits far enough in that a typical tuft ends at R and only the odd lump passes it — never nearer
        // the axis than 0.4 R: a small drum (R under ~65 mm; the size can be edited) would otherwise get a
        // ring at or below zero, a lathe of negative radius (PR #89 review).
        const ring = Math.max(R * 0.4, R - tuft * 1.25);
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: ring * 0.978, z: shZ }, { r: ring * 0.978, z: h }], at: vec3(0, 0, 0), segments: 32, material: featherM }));
        for (let row = 0; row < 5; row++) {
          const zf = shZ + shH * (0.08 + (row / 4) * 0.8);
          for (let k = 0; k < 14; k++) {
            const p = polar(ring, k * (360 / 14) + row * 14);
            b.parts.push(tagged("shade.outside", { shape: "blob", r: tuft, at: vec3(p.x, p.y, zf), seed: row * 29 + k + 1, lumps: 5, rough: 0.38, squash: 0.65, detail: 1, material: featherM }));
          }
        }
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.5), radiusMm: R * 0.7, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "crystal-drum-lamp": {
        // 15649 אהיל סברובסקי על עמוד ברזל — Tall thin metal pole on disc + wide shallow drum of hanging crystal bead strands
        const shH = h * 0.22;
        const shZ = h - shH;
        b.parts.push(tagged("base", cyl(R * 0.42, 16, vec3(0, 0, 0), goldM, R * 0.4, 28)));
        b.parts.push(tagged("stem", cyl(8, shZ + shH * 0.85, vec3(0, 0, 16), goldM, 8, 10)));
        b.parts.push(tagged("trim", { shape: "torus", r: R, tube: 6, at: vec3(0, 0, h), segments: 36, material: goldM }));
        // Wave 2 2026-12-28 (Ravid: "almost, just more stones"): the photo's drum is a packed curtain of
        // crystal — twice the strands round it, each strung twice as close (bead to bead), every other strand
        // half a bead lower so the beads lie staggered (it was 32 strands of 6, see-through). ONE ring, one curtain,
        // as in the photo (Wave 2b, Ravid: "why double ring?" — the inner ring and its curtain are gone).
        const beadR = clamp(R * 0.032, 4, 8);
        const curtain = (rr: number, n: number, per: number) => {
          for (let i = 0; i < n; i++) {
            const p = polar(rr, i * (360 / n));
            const drop = i % 2 ? shH / (per - 1) / 2 : 0;
            for (let j = 0; j < per; j++) {
              b.parts.push(tagged("shade.outside", { shape: "sphere", r: beadR, at: vec3(p.x, p.y, shZ + (j / (per - 1)) * shH - drop), segments: 6, material: CRYSTAL_M }));
            }
          }
        };
        curtain(R, 64, 12);
        b.parts.push(tagged("bulb", sphere(R * 0.2, vec3(0, 0, shZ + shH * 0.5), WARM_GLOW_M)));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.5), radiusMm: R * 0.7, colour: ENVELOPE.bulb, strength: 1 });
        oneShade(b, 0);
        return b;
      }

      case "garden-bollard": {
        // 16704 עמוד תאורה לגינה גארדן — Fluted cylinder bollard with bolted base flange, open arched-window top lantern, collar & hemispherical dome
        const greyM = metalMaterial("#52565b");
        const rPost = R * 0.65;
        const winZ = h * 0.68;
        const winH = h * 0.2;
        b.parts.push(tagged("base", cyl(R, 24, vec3(0, 0, 0), greyM, R * 0.92, 24)));
        b.parts.push(tagged("stem", { shape: "lathe", profile: [{ r: rPost, z: 24 }, { r: rPost, z: winZ }], at: vec3(0, 0, 0), segments: 24, material: greyM, relief: { kind: "fluted", count: 16, depthMm: 5 } }));
        // Open arched-window lantern section (4 vertical pillars around glowing glass core)
        b.parts.push(tagged("shade.outside", cyl(rPost * 0.78, winH, vec3(0, 0, winZ), { colour: "#ffe3a8", kind: "emissive", opacity: 0.85 }, rPost * 0.78, 24)));
        for (let i = 0; i < 4; i++) {
          const p = polar(rPost * 0.92, i * 90 + 45);
          b.parts.push(tagged("base", cyl(12, winH, vec3(p.x, p.y, winZ), greyM, 12, 8)));
        }
        b.parts.push(tagged("trim", cyl(rPost * 1.1, 18, vec3(0, 0, winZ + winH), greyM, rPost * 1.1, 28)));
        // Hemispherical dome cap
        const domePts = Array.from({ length: 8 }, (_, i) => {
          const a = (i / 7) * (Math.PI / 2);
          return { r: Math.max(1, rPost * 1.05 * Math.cos(a)), z: winZ + winH + 18 + (h - winZ - winH - 18) * Math.sin(a) };
        });
        b.parts.push(tagged("finial", { shape: "lathe", profile: domePts, at: vec3(0, 0, 0), segments: 28, material: greyM }));
        b.emitters.push({ at: vec3(0, 0, winZ + winH * 0.5), radiusMm: R * 1.2, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "rope-arc": {
        // 34985 CANDY CAN (rope arc + rattan basket) / 35432 GOLD CANDY CAN (burgundy drum + gold stripe) / 15644 ARCO (Carrara marble block + stainless arc + chrome dome)
        const L = Math.max(w, d, 1400);
        const baseX = -L * 0.38;
        const headX = L * 0.36;
        const isArco = variant === "arco";
        const isGoldDrum = variant === "gold-candy";
        const arcM = isArco ? chromeM : isGoldDrum ? goldM : materialRefOf("rattan", "#c4a06a");
        if (isArco) {
          // Rectangular white Carrara marble block base
          b.parts.push(tagged("base", box(260, 240, 540, vec3(baseX, 0, 0), materialRefOf("marble", "#f1f0ec"))));
        } else {
          b.parts.push(tagged("base", cyl(220, 42, vec3(baseX, 0, 0), isGoldDrum ? goldM : blackM, 200, 32)));
        }
        // High sweeping parabolic/circular arc
        const arcPts: Vec3[] = [];
        for (let i = 0; i <= 16; i++) {
          const t = i / 16;
          const ang = t * Math.PI * 0.62;
          const x = baseX + (headX - baseX) * (1 - Math.cos(ang)) / (1 - Math.cos(Math.PI * 0.62));
          const z = (isArco ? 520 : 42) + (h - (isArco ? 520 : 42)) * Math.sin((t * Math.PI) / 1.55);
          arcPts.push(vec3(x, 0, z));
        }
        const tip = arcPts[arcPts.length - 1];
        asArm(b, "0", () => b.parts.push(tagged("arm", tube(arcPts, isArco ? 14 : 22, vec3(0, 0, 0), arcM, { radialSegments: 10, tubularSegments: 32 }))));
        // The head at the tip — its drop rod with it (the run is the arc alone)
        onArm(b, "0", () => {
          if (isArco) {
            // Polished chrome hemispherical dome with perforated crown
            const dr = 175;
            const domePts = Array.from({ length: 10 }, (_, i) => {
              const a = (i / 9) * (Math.PI / 2);
              return { r: Math.max(25, dr * Math.cos(a)), z: dr * Math.sin(a) };
            });
            b.parts.push(tagged("shade.outside", { shape: "lathe", profile: domePts, at: vec3(tip.x, 0, tip.z - dr * 1.1), segments: 36, material: { ...chromeM, twoSided: true } }));
            b.parts.push(tagged("bulb", sphere(45, vec3(tip.x, 0, tip.z - dr * 0.7), WARM_GLOW_M)));
            b.emitters.push({ at: vec3(tip.x, 0, tip.z - dr * 0.7), radiusMm: dr, colour: ENVELOPE.bulb, strength: 1.2 });
          } else if (isGoldDrum) {
            // Wide shallow burgundy velvet drum with gold stripe & gold rims + lit bottom diffuser
            const dr = clamp(Math.min(w, d) * 0.48, 220, 380);
            // Wave 2 2026-12-28 (Ravid: "more height to the body"): the photo's drum stands 0.46 of its
            // width high (it was 0.31); its gold stripe 0.11–0.20 of that height up from the hem.
            const dh = dr * 0.92;
            const dz = tip.z - 120 - dh;
            b.parts.push(tagged("arm", cyl(6, 125, vec3(tip.x, 0, dz + dh), goldM, 6, 8)));
            const burgM: MaterialRef = { ...clothMaterial("#6e1a2a"), twoSided: true };
            b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: dr, z: 0 }, { r: dr, z: dh }], at: vec3(tip.x, 0, dz), segments: 44, material: burgM }));
            b.parts.push(tagged("trim", cyl(dr + 3, dh * 0.09, vec3(tip.x, 0, dz + dh * 0.11), goldM, dr + 3, 44)));
            b.parts.push(tagged("trim", { shape: "torus", r: dr, tube: 5, at: vec3(tip.x, 0, dz), segments: 44, material: goldM }));
            b.parts.push(tagged("trim", { shape: "torus", r: dr, tube: 5, at: vec3(tip.x, 0, dz + dh), segments: 44, material: goldM }));
            b.parts.push(tagged("bulb", cyl(dr * 0.94, 8, vec3(tip.x, 0, dz + 10), WARM_GLOW_M, dr * 0.94, 32)));
            b.emitters.push({ at: vec3(tip.x, 0, dz + dh * 0.45), radiusMm: dr * 0.8, colour: ENVELOPE.bulb, strength: 1.2 });
          } else {
            // Open-weave rattan bell/basket shade glowing from inside
            const br = clamp(Math.min(w, d) * 0.44, 210, 320);
            const bh = br * 1.15;
            const bz = tip.z - 100 - bh;
            b.parts.push(tagged("arm", cyl(5, 105, vec3(tip.x, 0, bz + bh), arcM, 5, 8)));
            const pts = [{ r: br, z: 0 }, { r: br * 0.92, z: bh * 0.4 }, { r: br * 0.65, z: bh * 0.78 }, { r: br * 0.25, z: bh }];
            b.parts.push(...verticalWireCage(pts, vec3(tip.x, 0, bz), 24, 4, materialRefOf("rattan", "#c9a86a"), [0, 1, 2, 3]).map((q) => tagged("shade.outside", q)));
            b.parts.push(tagged("bulb", sphere(48, vec3(tip.x, 0, bz + bh * 0.45), WARM_GLOW_M)));
            b.emitters.push({ at: vec3(tip.x, 0, bz + bh * 0.45), radiusMm: br, colour: ENVELOPE.bulb, strength: 1.2 });
          }
        });
        return b;
      }

      case "tiered-rings-lamp": {
        // 16921 Air Light / 34991 MUSHROOM 3 קומות — Tall turned column/urn base + 3 separate conical fabric shade rings with gaps of light between them
        const isDark = variant === "dark";
        const colM = isDark ? darkBronzeM : materialRefOf("ceramic", "#f4f2ee");
        const shBot = h * 0.52;
        const shH = h * 0.48;
        // Tall turned baluster/urn base
        b.parts.push(
          tagged(
            "base",
            lathe(
              [
                { r: R * 0.48, z: 0 },
                { r: R * 0.44, z: h * 0.04 },
                { r: R * 0.22, z: h * 0.12 },
                { r: R * 0.34, z: h * 0.26 },
                { r: R * 0.18, z: h * 0.38 },
                { r: R * 0.24, z: h * 0.45 },
                { r: R * 0.12, z: shBot + 30 },
              ],
              vec3(0, 0, 0),
              colM,
            ),
          ),
        );
        // 3 separate conical fabric tiers with clear gaps of light between them
        const tierSpec = [
          { z0: shBot, z1: shBot + shH * 0.3, r0: R, r1: R * 0.82 },
          { z0: shBot + shH * 0.36, z1: shBot + shH * 0.64, r0: R * 0.84, r1: R * 0.64 },
          { z0: shBot + shH * 0.7, z1: h, r0: R * 0.66, r1: R * 0.42 },
        ];
        for (const t of tierSpec) {
          b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: t.r0, z: t.z0 }, { r: t.r1, z: t.z1 }], at: vec3(0, 0, 0), segments: 44, material: warmFabricM }));
          b.parts.push(tagged("bulb", { shape: "torus", r: t.r1 * 0.92, tube: 5, at: vec3(0, 0, t.z1 + 4), segments: 32, material: WARM_GLOW_M }));
        }
        b.emitters.push({ at: vec3(0, 0, shBot + shH * 0.5), radiusMm: R * 0.7, colour: ENVELOPE.bulb, strength: 1.1 });
        return b;
      }

      case "square-wood-lamp": {
        // 16699 עץ גושני — Chunky square natural pine post on square pine base plate + white pleated empire shade
        const pineM = materialRefOf("wood", "#c8a06e");
        const shH = h * 0.28;
        const shZ = h - shH;
        const plateW = Math.min(R * 1.1, 340);
        const postW = clamp(R * 0.32, 70, 110);
        b.parts.push(tagged("base", box(plateW, plateW, 32, vec3(0, 0, 0), pineM)));
        b.parts.push(tagged("base", box(postW, postW, shZ + 20, vec3(0, 0, 32), pineM)));
        // Wave 1b 2026-12-28 (Ravid: "the pattern on the lamp's fabric is almost like Sami 003"): 003's own
        // cloth — its cream, lit from within, in the fine crinkle pleats (ClothPrintPattern "crinkle") he
        // approved there — over finer, shallower gathers.
        const crinkleM: MaterialRef = { colour: "#F4E4CE", kind: "lit", twoSided: true, pattern: { kind: "crinkle" } };
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: R, z: shZ }, { r: R * 0.62, z: h }], at: vec3(0, 0, 0), segments: 48, material: crinkleM, relief: { kind: "fluted", count: 72, depthMm: 4 } }));
        b.parts.push(tagged("bulb", cyl(R * 0.72, 10, vec3(0, 0, shZ + 18), WARM_GLOW_M, R * 0.72, 24)));
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: R * 0.6, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "wire-cage-lamp": {
        // 16864 סמנתה / 16865 פוקס / 16868 רפאל / 16869 לופז / 16881 ספירלה — Vertical-rib wire cage table lamps
        const isCream = variant === "rafael" || variant === "lopez";
        const isSpiral = variant === "spiral";
        const wireM = isSpiral ? goldM : isCream ? metalMaterial("#ebe6dc") : darkBronzeM;
        const shH = h * (isSpiral ? 0.38 : 0.44);
        const shZ = h - shH;
        // Foot & base stem
        b.parts.push(tagged("base", lathe([{ r: R * 0.56, z: 0 }, { r: R * 0.52, z: 18 }, { r: R * 0.34, z: 45 }, { r: 16, z: 75 }], vec3(0, 0, 0), wireM)));
        if (isSpiral) {
          // Open twisted spiral gold wire baluster + smoked-black translucent tapered shade
          for (let i = 0; i < 10; i++) {
            const a0 = (i / 10) * Math.PI * 2;
            const pts: Vec3[] = [];
            for (let s = 0; s <= 12; s++) {
              const t = s / 12;
              const r = R * (0.14 + 0.24 * Math.sin(t * Math.PI));
              const a = a0 + t * Math.PI * 1.8;
              pts.push(vec3(r * Math.cos(a), r * Math.sin(a), 45 + t * (shZ - 30)));
            }
            b.parts.push(tagged("base", tube(pts, 3.5, vec3(0, 0, 0), goldM, { radialSegments: 5, tubularSegments: 16 })));
          }
          const smokeM: MaterialRef = { colour: "#2a282c", kind: "glass", opacity: 0.55, twoSided: true };
          b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: R, z: shZ }, { r: R * 0.65, z: h }], at: vec3(0, 0, 0), segments: 40, material: smokeM }));
          bulbAt(0, 0, shZ + shH * 0.42, 26);
          b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: R * 0.6, colour: ENVELOPE.bulb, strength: 1 });
          return b;
        }
        // Wire-cage lower stem knops (Samantha, Fox, Rafael, Lopez)
        b.parts.push(tagged("base", cyl(9, shZ - 40, vec3(0, 0, 45), wireM, 9, 10)));
        if (variant === "fox" || variant === "rafael") {
          const nBalls = variant === "rafael" ? 3 : 1;
          for (let k = 0; k < nBalls; k++) {
            const bz = 95 + k * ((shZ - 140) / Math.max(1, nBalls));
            const br = R * (variant === "fox" ? 0.34 : 0.24);
            b.parts.push(...verticalWireCage(sphereProfile(br), vec3(0, 0, bz), 14, 2.5, wireM, [0, 14]).map((q) => tagged("base", q)));
          }
        }
        // Main vertical-wire cage head (NO cluttered horizontal grid rings!)
        const headPts =
          variant === "lopez"
            ? [{ r: R * 0.35, z: shZ }, { r: R * 0.24, z: shZ + shH * 0.32 }, { r: R * 0.62, z: shZ + shH * 0.7 }, { r: R, z: h }]
            : variant === "samantha"
              ? [{ r: R * 0.48, z: shZ }, { r: R, z: shZ + shH * 0.42 }, { r: R * 0.94, z: shZ + shH * 0.78 }, { r: R * 0.56, z: h }]
              : sphereProfile(R * 0.94, shZ).map((p) => ({ r: p.r, z: shZ + ((p.z - shZ) / (R * 1.88)) * shH }));
        b.parts.push(...verticalWireCage(headPts, vec3(0, 0, 0), 24, 3, wireM, [0, headPts.length - 1]).map((q) => tagged("shade.outside", q)));
        if (variant === "fox") {
          // Glowing inner white linen drum cylinder inside the sphere cage
          b.parts.push(tagged("shade.inside", { shape: "lathe", profile: [{ r: R * 0.56, z: shZ + shH * 0.16 }, { r: R * 0.56, z: shZ + shH * 0.84 }], at: vec3(0, 0, 0), segments: 32, material: warmFabricM }));
        } else {
          bulbAt(0, 0, shZ + shH * 0.48, clamp(R * 0.24, 24, 40));
        }
        b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.48), radiusMm: R * 0.75, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "pillar-column": {
        // 16906 עמוד אור גליל קאוונטר / 16913 עמוד אור מרובע חופה — Straight glowing white/cream fabric floor column
        const isSq = variant === "square" || sides === 4;
        const glowCloth: MaterialRef = { colour: isSq ? "#f5ebd8" : "#f7f5f0", kind: "lit" };
        if (isSq) {
          const sw = Math.min(w, d);
          // 4 small chrome feet
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
            b.parts.push(tagged("base", cyl(12, 22, vec3(sx * sw * 0.4, sy * sw * 0.4, 0), chromeM, 12, 10)));
          }
          b.parts.push(tagged("shade.outside", box(sw, sw, h - 22, vec3(0, 0, 22), glowCloth)));
        } else {
          // קאוונטר (Ravid's SRV1 note, 2026-12-27: "the thick line is at the top, and the colours look off
          // a bit"): a THICK band crowns the column — ~6% of its height in the photo (85 mm of 1.35 m),
          // a brushed warm-grey metal, never bright chrome — over a cloth that glows a warm cream-amber
          // rather than near-white.
          const bandH = Math.round(h * 0.063);
          const warmGlow: MaterialRef = { colour: "#f4dfb4", kind: "lit" };
          const bandM: MaterialRef = { colour: "#a39b91", kind: "metal", shine: "satin" };
          b.parts.push(tagged("shade.outside", cyl(R, h - bandH, vec3(0, 0, 0), warmGlow, R, 40)));
          b.parts.push(tagged("trim", cyl(R + 1.5, bandH, vec3(0, 0, h - bandH), bandM, R + 1.5, 40)));
        }
        b.emitters.push({ at: vec3(0, 0, h * 0.5), radiusMm: R * 1.4, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "turkish-mosaic": {
        // 46235 MOUNIR פסיפס טורקי — Mosaic-glass globe in pierced antique-brass cup on ornate brass stem, topped by pierced brass onion dome & spire
        const globeR = R * 0.92;
        const globeCZ = h * 0.54;
        const cupZ = globeCZ - globeR * 0.95;
        b.parts.push(
          tagged(
            "base",
            lathe(
              [
                { r: R * 0.65, z: 0 },
                { r: R * 0.55, z: h * 0.06 },
                { r: R * 0.24, z: h * 0.14 },
                { r: R * 0.34, z: h * 0.22 },
                { r: R * 0.2, z: cupZ - 20 },
                { r: globeR * 0.58, z: cupZ + 20 },
              ],
              vec3(0, 0, 0),
              brassM,
            ),
          ),
        );
        const mosaicM: MaterialRef = { colour: "#f5efe4", kind: "gloss", pattern: { kind: "checks", colours: ["#f5efe4", "#c8b89a"], sizeMm: 10 } };
        b.parts.push(tagged("shade.outside", { shape: "lathe", profile: sphereProfile(globeR), at: vec3(0, 0, globeCZ - globeR), segments: 32, material: mosaicM }));
        // Pierced brass onion dome cap & spire on top (brass, NEVER white!)
        const capZ = globeCZ + globeR * 0.85;
        const capH = h - capZ;
        b.parts.push(
          tagged(
            "finial",
            lathe(
              [
                { r: globeR * 0.52, z: 0 },
                { r: globeR * 0.56, z: capH * 0.2 },
                { r: globeR * 0.3, z: capH * 0.55 },
                { r: globeR * 0.12, z: capH * 0.78 },
                { r: 2, z: capH },
              ],
              vec3(0, 0, capZ),
              brassM,
            ),
          ),
        );
        b.emitters.push({ at: vec3(0, 0, globeCZ), radiusMm: globeR * 1.1, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "brasserie-table": {
        // 16870 מנורת שולחן בראסרי גלובוס זכוכית — Spherical holophane glass globe with gold equator band & ornate crown on gold baluster foot
        const globeR = R * 0.92;
        const footH = h * 0.28;
        const globeCZ = footH + globeR * 0.92;
        b.parts.push(
          tagged(
            "base",
            lathe(
              [
                { r: R * 0.62, z: 0 },
                { r: R * 0.56, z: footH * 0.22 },
                { r: R * 0.26, z: footH * 0.55 },
                { r: R * 0.36, z: footH * 0.78 },
                { r: R * 0.44, z: footH },
              ],
              vec3(0, 0, 0),
              goldM,
            ),
          ),
        );
        addHolophaneGlobe(b, 0, 0, globeCZ, globeR, goldM, goldM, clearGlassM, false);
        return b;
      }

      // ─── WALL SCONCE BESPOKE FORMS (wall is at y = -d / 2, front is +y, z starts at mount) ───
      case "antique-mirror": {
        // 15693 מראה זהב ענתיקה מגולפת — Large landscape baroque carved antique-gold wall mirror with recessed mirror glass & corner/mid rosettes
        const fw = Math.max(w, 1200);
        const fh = Math.max(h, 1000);
        const fd = Math.max(d, 75);
        const rail = clamp(Math.min(fw, fh) * 0.11, 95, 145);
        const antGold = metalMaterial("#b08b3c");
        const darkGold = metalMaterial("#876726");
        const mirrorM: MaterialRef = materialRefOf("mirror", "#dfe4ea");
        // Outer moulded baroque frame rails (4 sides) + inner beaded step
        b.parts.push(tagged("base", box(fw, fd, rail, vec3(0, 0, 0), antGold)));
        b.parts.push(tagged("base", box(fw, fd, rail, vec3(0, 0, fh - rail), antGold)));
        b.parts.push(tagged("base", box(rail, fd, fh, vec3(-fw / 2 + rail / 2, 0, 0), antGold)));
        b.parts.push(tagged("base", box(rail, fd, fh, vec3(fw / 2 - rail / 2, 0, 0), antGold)));
        // Inner carved lip
        const lip = 24;
        b.parts.push(tagged("trim", box(fw - rail * 1.7, fd * 0.65, lip, vec3(0, 4, rail - lip * 0.4), darkGold)));
        b.parts.push(tagged("trim", box(fw - rail * 1.7, fd * 0.65, lip, vec3(0, 4, fh - rail - lip * 0.6), darkGold)));
        b.parts.push(tagged("trim", box(lip, fd * 0.65, fh - rail * 1.7, vec3(-fw / 2 + rail - lip * 0.4, 4, rail * 0.85), darkGold)));
        b.parts.push(tagged("trim", box(lip, fd * 0.65, fh - rail * 1.7, vec3(fw / 2 - rail + lip * 0.4, 4, rail * 0.85), darkGold)));
        // Recessed true silver mirror glass pane
        b.parts.push(tagged("shade.outside", box(fw - rail * 1.85, 16, fh - rail * 1.85, vec3(0, -fd * 0.12, rail * 0.92), mirrorM)));
        // Carved baroque corner rosettes, mid-rail floral crests & beaded scroll ribs
        const rosettes: [number, number, number][] = [
          [-fw / 2 + rail * 0.55, rail * 0.55, rail * 0.58],
          [fw / 2 - rail * 0.55, rail * 0.55, rail * 0.58],
          [-fw / 2 + rail * 0.55, fh - rail * 0.55, rail * 0.58],
          [fw / 2 - rail * 0.55, fh - rail * 0.55, rail * 0.58],
          [0, fh - rail * 0.45, rail * 0.68],
          [0, rail * 0.45, rail * 0.52],
          [-fw / 2 + rail * 0.5, fh * 0.5, rail * 0.5],
          [fw / 2 - rail * 0.5, fh * 0.5, rail * 0.5],
        ];
        for (const [rx, rz, rr] of rosettes) {
          b.parts.push(tagged("finial", sphere(rr * 0.65, vec3(rx, fd * 0.42, rz), antGold)));
          b.parts.push(tagged("finial", { shape: "torus", r: rr * 0.75, tube: rr * 0.22, at: vec3(rx, fd * 0.45, rz), tiltDeg: 90, segments: 16, material: darkGold }));
        }
        return b;
      }

      case "mirror-sphere-floor": {
        // 38082 כדור מראה כסף ענק — Flawless mirror-polished silver stainless sphere resting cleanly on the floor
        const sr = Math.min(R, h / 2);
        b.parts.push(tagged("shade.outside", { shape: "sphere", r: sr, at: vec3(0, 0, sr), segments: 48, material: materialRefOf("mirror", "#e2e6ec") }));
        return b;
      }

      case "wall-frame": {
        // 46164 מנורת קיר FRAME — Tall black rectangular backplate + open rectangular box frame of square black bars + glowing frosted white glass cylinder on black disc
        const backY = -d / 2;
        const fw = w * 0.92;
        const fd = d * 0.85;
        const bar = 14;
        // Tall black backplate flush on wall
        b.parts.push(tagged("base", box(fw * 0.72, 16, h * 0.88, vec3(0, backY + 8, mount + h * 0.06), blackM)));
        // Open rectangular box frame standing off wall
        const y0 = backY + 18;
        const y1 = backY + 18 + fd - bar;
        const xL = -fw / 2 + bar / 2;
        const xR = fw / 2 - bar / 2;
        for (const [cx, cy] of [[xL, y0], [xR, y0], [xL, y1], [xR, y1]] as const) {
          b.parts.push(tagged("arm", box(bar, bar, h, vec3(cx, cy, mount), blackM)));
        }
        for (const zz of [mount, mount + h - bar]) {
          b.parts.push(tagged("arm", box(fw, bar, bar, vec3(0, y0, zz), blackM)));
          b.parts.push(tagged("arm", box(fw, bar, bar, vec3(0, y1, zz), blackM)));
          b.parts.push(tagged("arm", box(bar, fd, bar, vec3(xL, (y0 + y1) / 2, zz), blackM)));
          b.parts.push(tagged("arm", box(bar, fd, bar, vec3(xR, (y0 + y1) / 2, zz), blackM)));
        }
        // Frosted white glass candle cylinder on black disc inside frame
        const cyMid = (y0 + y1) / 2;
        const cr = Math.min(fw, fd) * 0.28;
        const ch = h * 0.56;
        b.parts.push(tagged("base", cyl(cr * 1.15, 16, vec3(0, cyMid, mount + bar), blackM, cr * 1.15, 24)));
        b.parts.push(tagged("shade.outside", cyl(cr, ch, vec3(0, cyMid, mount + bar + 16), { colour: "#faf5ea", kind: "lit" }, cr, 28)));
        b.emitters.push({ at: vec3(0, cyMid, mount + bar + 16 + ch * 0.5), radiusMm: cr * 2, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "wall-waterfall": {
        // 46160 STELLA — Tall 7-tier half-cylinder waterfall of prismatic crystal rods with gold bands, widest at middle tier 4
        const backY = -d / 2;
        b.parts.push(tagged("base", box(w * 0.28, 16, h * 0.92, vec3(0, backY + 8, mount + h * 0.04), goldM)));
        const tierScales = [0.42, 0.62, 0.84, 1.0, 0.8, 0.58, 0.38]; // top to bottom (7 tiers)
        const nTiers = tierScales.length;
        const tierH = h / nTiers;
        for (let k = 0; k < nTiers; k++) {
          const sc = tierScales[nTiers - 1 - k]; // bottom to top
          const tr = (w / 2) * sc;
          const tz = mount + k * tierH;
          const th = tierH * 0.94;
          // Half-circle gold top band (angles 0..180 along +y front)
          const arcPts = Array.from({ length: 13 }, (_, i) => {
            const a = (i / 12) * Math.PI;
            return vec3(Math.cos(a) * tr, backY + 18 + Math.sin(a) * tr * (d / (w / 2)) * 0.95, tz + th);
          });
          b.parts.push(tagged("trim", tube(arcPts, 6, vec3(0, 0, 0), goldM, { radialSegments: 6, tubularSegments: 16 })));
          // Dense row of faceted crystal prism rods along the half-arc
          const nRods = Math.max(9, Math.round(22 * sc));
          for (let i = 0; i < nRods; i++) {
            const a = (i / (nRods - 1)) * Math.PI;
            const rx = Math.cos(a) * tr;
            const ry = backY + 18 + Math.sin(a) * tr * (d / (w / 2)) * 0.95;
            b.instanced.push(barDrop(Math.round(Math.max(11, (Math.PI * tr) / nRods)), th, { at: vec3(rx, ry, tz + th), material: { colour: "#fff0d8", kind: "crystal", opacity: 1 }, piece: "shade.outside" }));
          }
          if (k === 2 || k === 4) {
            b.parts.push(tagged("bulb", sphere(tr * 0.25, vec3(0, backY + 45, tz + th * 0.5), WARM_GLOW_M)));
            b.emitters.push({ at: vec3(0, backY + 55, tz + th * 0.5), radiusMm: tr, colour: ENVELOPE.bulb, strength: 0.9 });
          }
        }
        oneShade(b, 0);
        return b;
      }

      case "wall-swarovski-lattice": {
        // 15689 / 15690 סברובסקי זהב/כסף — Half-cylinder wire diamond lattice studded with faceted crystal balls & pointed zig-zag edges
        const isSilver = variant === "silver";
        const wireM = isSilver ? chromeM : goldM;
        const backY = -d / 2;
        const rx = w * 0.48;
        const ry = d * 0.88;
        b.parts.push(tagged("base", box(w * 0.55, 14, h * 0.75, vec3(0, backY + 7, mount + h * 0.12), wireM)));
        // Wave 2 2026-12-28 (Ravid on both: "the stones are off"; one stone method for both), counted on the
        // photos: the lattice's diamonds six round the half-cylinder and six high on the gold, eight round and
        // seven high on the silver, and a cut crystal ball in EVERY diamond — the ones between the rows too, so
        // the balls stand staggered, nearly touching (11 and 13 rows of them), each about 0.42 of the distance
        // to its diagonal neighbour across (it was 7 × 5, every other diamond empty, small cloudy balls).
        const cols = isSilver ? 8 : 6;
        const rows = isSilver ? 7 : 6;
        const cellH = h / rows;
        const ptAt = (colF: number, rowF: number): Vec3 => {
          const a = clamp(colF / cols, 0, 1) * Math.PI;
          return vec3(Math.cos(a) * rx, backY + 14 + Math.sin(a) * ry, mount + rowF * cellH);
        };
        const pitch = (Math.PI * (rx + ry)) / 2 / cols;
        const ballR = 0.42 * Math.hypot(pitch / 2, cellH / 2);
        // The balls are CLEAR glass (Wave 2 review 2026-12-28): a crystal of their own under SEE_THROUGH, drawn as
        // physical glass in a product's own room — never the shared CRYSTAL_M, the bead every other lamp keeps.
        const clearBallM: MaterialRef = { ...crystalMaterial(), opacity: 0.4 };
        const ball = (at: Vec3) => b.parts.push(tagged("shade.outside", { shape: "sphere", r: ballR, at, segments: 12, material: clearBallM }));
        // Diamond wire cells + crystal ball in every diamond cell
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const pBot = ptAt(c + 0.5, r);
            const pTop = ptAt(c + 0.5, r + 1);
            const pLeft = ptAt(c, r + 0.5);
            const pRight = ptAt(c + 1, r + 0.5);
            const pMid = ptAt(c + 0.5, r + 0.5);
            b.parts.push(tagged("trim", rod(pBot, pLeft, 2.5, wireM, 4)));
            b.parts.push(tagged("trim", rod(pBot, pRight, 2.5, wireM, 4)));
            b.parts.push(tagged("trim", rod(pTop, pLeft, 2.5, wireM, 4)));
            b.parts.push(tagged("trim", rod(pTop, pRight, 2.5, wireM, 4)));
            ball(pMid);
          }
        }
        // …and the diamonds between them, where four cells meet (their points at the side edges are halves: none).
        for (let r = 1; r < rows; r++) for (let c = 1; c < cols; c++) ball(ptAt(c, r));
        b.parts.push(tagged("bulb", sphere(rx * 0.25, vec3(0, backY + ry * 0.45, mount + h * 0.5), WARM_GLOW_M)));
        b.emitters.push({ at: vec3(0, backY + ry * 0.5, mount + h * 0.5), radiusMm: rx, colour: ENVELOPE.bulb, strength: 1 });
        oneShade(b, 0);
        return b;
      }

      case "wall-jewelled": {
        // 15767 טפאו (gold pumpkin pierced lantern + amber crystals + drops) / 15695 כדור סברובסקי (silver scroll plate + twisted glass arm + crystal-ring dome)
        const isSilverBall = variant === "swarovski-ball";
        const backY = -d / 2;
        const metM = isSilverBall ? chromeM : goldM;
        const plateZ = mount + h * 0.62;
        // Scrolled oval cast backplate
        b.parts.push(tagged("base", { shape: "cylinder", rTop: w * 0.24, rBottom: w * 0.28, h: 20, at: vec3(0, backY + 10, plateZ), tiltDeg: 90, segments: 20, material: metM }));
        const headY = backY + d * 0.68;
        const headZ = mount + h * 0.42;
        // Curved scroll arm (twisted glass for Swarovski ball, cast gold scroll for Tefau)
        asArm(b, "0", () => b.parts.push(sScrollTube(vec3(0, backY + 20, plateZ), vec3(0, headY, headZ + h * 0.24), 9, 45, isSilverBall ? CRYSTAL_M : metM, "arm")));
        const lanR = Math.min(w * 0.44, d * 0.45);
        onArm(b, "0", () => {
          if (isSilverBall) {
            // Silver-ring dome studded with round crystal balls + scalloped glass bobeche
            b.parts.push(tagged("trim", cyl(lanR * 0.52, 10, vec3(0, headY, headZ + lanR * 0.85), CRYSTAL_M, lanR * 0.62, 16)));
            studded(b, Array.from({ length: 17 }, (_, k) => ({ r: lanR * Math.cos(rad(-74 + k * 9)), z: lanR * Math.sin(rad(-74 + k * 9)) })), vec3(0, headY, headZ), { round: 24, crystal: { colour: "#fff0d8", kind: "crystal", opacity: 1 }, wire: chromeM, wireMm: 1.6, piece: "shade.outside" });
          } else {
            // Gold pierced pumpkin lantern set with oval amber jewels & crystal drop fringe
            const amberM: MaterialRef = { colour: "#d99228", kind: "crystal" };
            studded(b, Array.from({ length: 15 }, (_, k) => ({ r: lanR * Math.cos(rad(-60 + k * 8.5)), z: lanR * 0.92 * Math.sin(rad(-60 + k * 8.5)) })), vec3(0, headY, headZ), { round: 22, crystal: { colour: "#ffc970", kind: "crystal", opacity: 1 }, wire: goldM, wireMm: 3.2, fill: 0.84, piece: "shade.outside" });
            b.parts.push(tagged("trim", cyl(lanR * 0.62, 16, vec3(0, headY, headZ + lanR * 0.82), goldM, lanR * 0.52, 24)));
            b.parts.push(tagged("trim", cyl(lanR * 0.56, 16, vec3(0, headY, headZ - lanR * 0.96), goldM, lanR * 0.64, 24)));
            for (let i = 0; i < 12; i++) {
              const p = polar(lanR * 0.98, i * 30);
              b.parts.push(tagged("trim", { shape: "sphere", r: 11, at: vec3(p.x, headY + p.y, headZ), segments: 7, material: amberM }));
              const pf = polar(lanR * 0.6, i * 30);
              b.instanced.push(prismDrop(15, 62, { at: vec3(pf.x, headY + pf.y, headZ - lanR), material: { colour: "#ffdf9e", kind: "crystal", opacity: 1 }, piece: "fringe" }));
            }
          }
          b.parts.push(tagged("bulb", sphere(lanR * 0.35, vec3(0, headY, headZ), WARM_GLOW_M)));
          b.emitters.push({ at: vec3(0, headY, headZ), radiusMm: lanR * 1.1, colour: ENVELOPE.bulb, strength: 1 });
        });
        oneShade(b, 0);
        return b;
      }

      case "wall-coach": {
        // 16930 פנס רחוב לבן / 16931 פנס רחוב שחור — Shaped wall backplate + scrolled S-arm + framed clear-glass coach lantern
        const isBlack = variant === "black";
        const frameM = isBlack ? darkBronzeM : metalMaterial("#f4f2ee");
        const backY = -d / 2;
        const plateZ = mount + h * 0.32;
        b.parts.push(tagged("base", box(w * 0.36, 18, h * 0.45, vec3(0, backY + 9, plateZ), frameM)));
        const lanY = backY + d * 0.62;
        const lanR = Math.min(w * 0.42, d * 0.44);
        asArm(b, "0", () => b.parts.push(sScrollTube(vec3(0, backY + 18, plateZ + h * 0.2), vec3(0, lanY, mount + h * 0.28), 8, 35, frameM, "arm")));
        onArm(b, "0", () => addCarriageLantern(b, 0, lanY, mount + h * 0.05, lanR, h * 0.9, frameM, clearGlassM, 6));
        return b;
      }

      case "wall-candelabra": {
        // 16932 לבן 2 קנים / 15692 שחור 2 קנים / 15691 שקוף 2 קנים — Ornate backplate + 2 curved S-scroll arms + bobeches + shades or candles + crystal drops
        const isBlack = variant === "black-c";
        const isWhite = variant === "white-c";
        const plateM = isWhite ? matte("#ece4d6") : chromeM;
        const armM = isBlack ? metalMaterial("#1a1a1c") : isWhite ? matte("#f2ece0") : CRYSTAL_M;
        const dropM = isBlack ? { colour: "#1a1a1c", kind: "crystal" as const } : CRYSTAL_M;
        const backY = -d / 2;
        const plateZ = mount + h * 0.24;
        // Carved oval/shield wall backplate with urn boss
        b.parts.push(tagged("base", box(w * 0.22, 22, h * 0.42, vec3(0, backY + 11, plateZ), plateM)));
        b.parts.push(tagged("base", sphere(w * 0.09, vec3(0, backY + 26, plateZ + h * 0.22), plateM)));
        const spanX = w * 0.34;
        const armY = backY + d * 0.64;
        const cupZ = mount + h * 0.5;
        for (const sx of [-1, 1]) {
          const id = sx < 0 ? "0" : "1";
          asArm(b, id, () => b.parts.push(sScrollTube(vec3(sx * 16, backY + 22, plateZ + h * 0.16), vec3(sx * spanX, armY, cupZ), 11, 55, armM, "arm")));
          onArm(b, id, () => {
            if (isWhite) {
              // Bare drip candles & flame bulbs
              addCandleFlame(b, sx * spanX, armY, cupZ, 11, h * 0.28, matte("#f2ead8"), brassM);
            } else {
              // Bobeche + fabric tapered shade + hanging crystal bead drops
              b.parts.push(tagged("trim", cyl(32, 12, vec3(sx * spanX, armY, cupZ), armM, 42, 18)));
              const shH = h * 0.42;
              const shR = w * 0.22;
              const shM: MaterialRef = { ...clothMaterial("#f7f1e6"), twoSided: true };
              b.parts.push(
                tagged("shade.outside", {
                  shape: "lathe",
                  profile: [{ r: shR, z: 0 }, { r: shR * 0.62, z: shH }],
                  at: vec3(sx * spanX, armY, cupZ + 12),
                  segments: 28,
                  material: shM,
                  ...(!isBlack ? { relief: { kind: "fluted", count: 28, depthMm: 4 } } : {}),
                }),
              );
              if (isBlack) {
                // Black top & bottom trim + flame motif band
                b.parts.push(tagged("trim", cyl(shR + 1.5, 10, vec3(sx * spanX, armY, cupZ + 12), blackM, shR + 1.5, 28)));
                b.parts.push(tagged("trim", cyl(shR * 0.64, 16, vec3(sx * spanX, armY, cupZ + 12 + shH - 16), blackM, shR * 0.64, 28)));
              }
              // Hanging bead chain + teardrop drop under each arm
              for (let j = 0; j < 4; j++) {
                b.parts.push(tagged("fringe", { shape: "sphere", r: j === 3 ? 13 : 6, at: vec3(sx * spanX, armY, cupZ - 24 - j * 22), segments: 7, material: dropM }));
              }
              b.parts.push(tagged("bulb", sphere(20, vec3(sx * spanX, armY, cupZ + 12 + shH * 0.45), WARM_GLOW_M)));
              b.emitters.push({ at: vec3(sx * spanX, armY, cupZ + 12 + shH * 0.45), radiusMm: shR, colour: ENVELOPE.bulb, strength: 0.85 });
            }
          });
        }
        return b;
      }

      case "wall-half-rods": {
        // 46158 BLAZE (2 stacked half-cylinder tiers of vertical fluted glass rods with brass rings) / 46165 RIVA (half-cylinder cane weave with black rims)
        const isRiva = variant === "riva-wall";
        const backY = -d / 2;
        const rx = w * 0.48;
        const ry = d * 0.9;
        b.parts.push(tagged("base", box(w * 0.6, 14, h * 0.86, vec3(0, backY + 7, mount + h * 0.07), isRiva ? blackM : brassM)));
        const arcPts = (z: number) => Array.from({ length: 17 }, (_, i) => {
          const a = (i / 16) * Math.PI;
          return vec3(Math.cos(a) * rx, backY + 14 + Math.sin(a) * ry, z);
        });
        if (isRiva) {
          const rows: Vec3[][] = [arcPts(mount + 10), arcPts(mount + h - 10)];
          const caneM: MaterialRef = { colour: "#d6b888", kind: "fabric", twoSided: true, pattern: { kind: "cane", colour: "#b8935c" } };
          b.parts.push(tagged("shade.outside", { shape: "sheet", rows, at: vec3(0, 0, 0), material: caneM }));
          b.parts.push(tagged("trim", tube(arcPts(mount + 10), 6, vec3(0, 0, 0), blackM)));
          b.parts.push(tagged("trim", tube(arcPts(mount + h - 10), 6, vec3(0, 0, 0), blackM)));
        } else {
          // Two stacked half-cylinder tiers of dense vertical fluted glass rods + 3 brass rings
          const midZ = mount + h * 0.5;
          for (const zz of [mount + 10, midZ, mount + h - 10]) {
            b.parts.push(tagged("trim", tube(arcPts(zz), 7, vec3(0, 0, 0), brassM)));
          }
          const nRods = 25;
          for (const [z0, z1] of [[mount + 12, midZ - 4], [midZ + 4, mount + h - 12]] as const) {
            for (let i = 0; i < nRods; i++) {
              const a = (i / (nRods - 1)) * Math.PI;
              b.instanced.push(barDrop(Math.round((Math.PI * rx) / nRods), z1 - z0, { at: vec3(Math.cos(a) * rx, backY + 14 + Math.sin(a) * ry, z1), material: { colour: "#fff0d8", kind: "crystal", opacity: 1 }, piece: "shade.outside" }));
            }
          }
        }
        b.parts.push(tagged("bulb", cyl(18, h * 0.55, vec3(0, backY + ry * 0.42, mount + h * 0.22), WARM_GLOW_M, 18, 12)));
        b.emitters.push({ at: vec3(0, backY + ry * 0.45, mount + h * 0.5), radiusMm: rx, colour: ENVELOPE.bulb, strength: 1 });
        oneShade(b, 0);
        return b;
      }

      case "wall-moroccan": {
        // 46162 MIRAGE — Tall elongated hexagonal Moroccan wall lantern in brass frame with frosted glass + pointed pierced domes top & bottom
        const backY = -d / 2;
        const cy = backY + d * 0.55;
        const lr = Math.min(w * 0.45, d * 0.45);
        b.parts.push(tagged("base", box(w * 0.35, 16, h * 0.65, vec3(0, backY + 8, mount + h * 0.18), brassM)));
        addCarriageLantern(b, 0, cy, mount, lr, h, brassM, opalM, 6);
        return b;
      }

      case "wall-globe-stem": {
        // 46163 OPAL (rectangular brass plate + vertical brass cylinder + opal globe) / 43208 כדור חלבי (round black plate + long black rod + brass cup + opal globe)
        const isOpal = variant === "opal";
        const backY = -d / 2;
        const gY = backY + d * 0.58;
        const gr = clamp(w * 0.44, 65, 110);
        if (isOpal) {
          b.parts.push(tagged("base", box(w * 0.46, 16, h * 0.42, vec3(0, backY + 8, mount + h * 0.22), brassM)));
          asArm(b, "0", () => b.parts.push(tagged("arm", rod(vec3(0, backY + 16, mount + h * 0.35), vec3(0, gY, mount + h * 0.35), 9, brassM))));
          // The upright cylinder the arm meets, and the globe on it, are the arm's head
          onArm(b, "0", () => {
            b.parts.push(tagged("base", cyl(22, h * 0.48, vec3(0, gY, mount + h * 0.05), brassM, 22, 20)));
            const gz = mount + h * 0.53 + gr;
            b.parts.push(tagged("shade.outside", { shape: "lathe", profile: sphereProfile(gr), at: vec3(0, gY, gz - gr), segments: 28, material: opalM }));
            b.emitters.push({ at: vec3(0, gY, gz), radiusMm: gr, colour: ENVELOPE.bulb, strength: 0.9 });
          });
        } else {
          // Round black wall plate + short arm + brass ball joint + long vertical black rod + brass cup + opal globe
          b.parts.push(tagged("base", { shape: "cylinder", rTop: 55, rBottom: 55, h: 16, at: vec3(0, backY + 8, mount + h * 0.46), tiltDeg: 90, segments: 24, material: blackM }));
          asArm(b, "0", () => b.parts.push(tagged("arm", rod(vec3(0, backY + 16, mount + h * 0.46), vec3(0, gY, mount + h * 0.46), 7, blackM))));
          onArm(b, "0", () => {
            b.parts.push(tagged("trim", sphere(14, vec3(0, gY, mount + h * 0.46), brassM)));
            b.parts.push(tagged("base", cyl(7, h * 0.62, vec3(0, gY, mount + 18), blackM, 7, 12)));
            b.parts.push(tagged("finial", sphere(13, vec3(0, gY, mount + 14), brassM)));
            b.parts.push(tagged("trim", cyl(gr * 0.36, 20, vec3(0, gY, mount + h * 0.62), brassM, gr * 0.48, 20)));
            const gz = mount + h * 0.64 + gr;
            b.parts.push(tagged("shade.outside", { shape: "lathe", profile: sphereProfile(gr), at: vec3(0, gY, gz - gr), segments: 28, material: opalM }));
            b.emitters.push({ at: vec3(0, gY, gz), radiusMm: gr, colour: ENVELOPE.bulb, strength: 0.9 });
          });
        }
        return b;
      }

      case "wall-linestra": {
        // 16933 לינסטרה — Round black wall disc + rectangular black junction box + 2 equal clear tubular linestra bulbs running up and down
        const backY = -d / 2;
        const cz = mount + h * 0.5;
        b.parts.push(tagged("base", { shape: "cylinder", rTop: 52, rBottom: 52, h: 14, at: vec3(0, backY + 7, cz), tiltDeg: 90, segments: 24, material: blackM }));
        b.parts.push(tagged("base", box(44, 52, 76, vec3(0, backY + 38, cz - 38), blackM)));
        const tLen = h * 0.44;
        const ty = backY + 46;
        for (const z0 of [cz - 38 - tLen, cz + 38]) {
          b.parts.push(tagged("shade.outside", cyl(16, tLen, vec3(0, ty, z0), clearGlassM, 16, 16)));
          b.parts.push(tagged("bulb", cyl(3, tLen * 0.88, vec3(0, ty, z0 + tLen * 0.06), emissiveMaterial("#ffb347"), 3, 6)));
        }
        b.emitters.push({ at: vec3(0, ty, cz), radiusMm: h * 0.35, colour: ENVELOPE.bulb, strength: 1 });
        return b;
      }

      case "wall-coolie": {
        // 16935 סאני / 16934 סמפל / 16928 Shelter / 16929 בינצ'י / 35400 בראסרי / 16927 כונכייה
        const backY = -d / 2;
        const hy = backY + d * 0.65;
        const plateR = clamp(w * 0.24, 42, 62);
        const plateZ = mount + h * 0.62;
        const plateM = variant === "sample" ? metalMaterial("#f4f2ee") : variant === "binchi" ? darkBronzeM : variant === "brasserie" || variant === "conch" ? brassM : blackM;
        b.parts.push(tagged("base", { shape: "cylinder", rTop: plateR, rBottom: plateR, h: 16, at: vec3(0, backY + 8, plateZ), tiltDeg: 90, segments: 24, material: plateM }));
        // Every style: ONE arm off the plate, its head — socket, shade, cage, bulb, the conch's chain — tied to its end
        if (variant === "brasserie") {
          // 35400 בראסרי — Brass gooseneck + holophane ribbed glass globe with copper belt & finial
          asArm(b, "0", () => b.parts.push(tagged("arm", tube([vec3(0, backY + 16, plateZ), vec3(0, backY + d * 0.35, mount + h * 0.94), vec3(0, hy, mount + h * 0.92), vec3(0, hy, mount + h * 0.78)], 8, vec3(0, 0, 0), brassM))));
          onArm(b, "0", () => addHolophaneGlobe(b, 0, hy, mount + h * 0.44, Math.min(w * 0.44, d * 0.42), brassM, metalMaterial("#b87333"), clearGlassM, true));
        } else if (variant === "conch") {
          // 16927 כונכייה — Matte-gold pointed spindle (2:1 tall) hanging on short chain from brass pipe arm
          asArm(b, "0", () => b.parts.push(tagged("arm", rod(vec3(0, backY + 16, mount + h * 0.88), vec3(0, hy, mount + h * 0.88), 7, brassM))));
          onArm(b, "0", () => {
            b.parts.push(tagged("arm", cyl(3, h * 0.14, vec3(0, hy, mount + h * 0.74), brassM, 3, 6)));
            const spH = h * 0.7;
            const spR = spH * 0.26;
            b.parts.push(tagged("shade.outside", lathe([{ r: 2, z: 0 }, { r: spR * 0.72, z: spH * 0.28 }, { r: spR, z: spH * 0.5 }, { r: spR * 0.72, z: spH * 0.72 }, { r: 2, z: spH }], vec3(0, hy, mount + h * 0.04), { colour: "#c9a456", kind: "metal" })));
            b.emitters.push({ at: vec3(0, hy, mount + h * 0.4), radiusMm: spR * 1.4, colour: ENVELOPE.bulb, strength: 0.7 });
          });
        } else if (variant === "sample") {
          // 16934 סמפל — Glossy white wall disc + brass J-hook arm + tall brushed-brass socket + clear ST64 Edison bulb
          asArm(b, "0", () => b.parts.push(tagged("arm", tube([vec3(0, backY + 16, plateZ), vec3(0, hy, plateZ), vec3(0, hy, plateZ + 45)], 7, vec3(0, 0, 0), brassM))));
          onArm(b, "0", () => {
            b.parts.push(tagged("base", cyl(18, 65, vec3(0, hy, plateZ + 38), brassM, 18, 16)));
            bulbAt(0, hy, plateZ + 145, 34);
            b.emitters.push({ at: vec3(0, hy, plateZ + 145), radiusMm: 80, colour: ENVELOPE.bulb, strength: 1 });
          });
        } else if (variant === "shelter") {
          // 16928 Shelter — Round black plate, short brass arm, brass socket, solid black metal cap + narrow black wire cage around amber Edison bulb
          asArm(b, "0", () => b.parts.push(tagged("arm", rod(vec3(0, backY + 16, plateZ), vec3(0, hy, plateZ), 7, brassM))));
          onArm(b, "0", () => {
            b.parts.push(tagged("base", cyl(20, 46, vec3(0, hy, plateZ - 26), brassM, 20, 14)));
            const capZ = plateZ - 48;
            b.parts.push(tagged("base", cyl(54, 24, vec3(0, hy, capZ), blackM, 22, 24)));
            const cH = h * 0.54;
            const cPts = [{ r: 28, z: capZ - cH }, { r: 52, z: capZ - cH * 0.75 }, { r: 56, z: capZ - cH * 0.25 }, { r: 52, z: capZ }];
            b.parts.push(...verticalWireCage(cPts, vec3(0, hy, 0), 10, 2.5, blackM, [0, 1, 3]).map((q) => tagged("shade.outside", q)));
            bulbAt(0, hy, capZ - cH * 0.45, 28);
            b.emitters.push({ at: vec3(0, hy, capZ - cH * 0.45), radiusMm: 90, colour: ENVELOPE.bulb, strength: 1 });
          });
        } else if (variant === "binchi") {
          // 16929 בינצ'י — Round antique-bronze plate + cast S-scroll arm rising to upright tulip wire cage around bare candle bulb
          asArm(b, "0", () => b.parts.push(sScrollTube(vec3(0, backY + 16, mount + h * 0.28), vec3(0, hy, mount + h * 0.4), 8, 35, darkBronzeM, "arm")));
          onArm(b, "0", () => {
            const cR = Math.min(w * 0.44, d * 0.42);
            const cPts = [{ r: 18, z: mount + h * 0.4 }, { r: cR * 0.7, z: mount + h * 0.65 }, { r: cR, z: mount + h * 0.96 }];
            b.parts.push(...verticalWireCage(cPts, vec3(0, hy, 0), 14, 2.8, darkBronzeM, [0, 2]).map((q) => tagged("shade.outside", q)));
            bulbAt(0, hy, mount + h * 0.62, 24);
            b.emitters.push({ at: vec3(0, hy, mount + h * 0.65), radiusMm: cR, colour: ENVELOPE.bulb, strength: 0.95 });
          });
        } else {
          // 16935 סאני — Round black wall disc, brass pipe arm with elbow knuckle, ribbed brass socket, wide FLAT shallow black coolie shade + exposed amber bulb below
          asArm(b, "0", () => b.parts.push(tagged("arm", rod(vec3(0, backY + 16, plateZ), vec3(0, hy, plateZ), 7, brassM))));
          onArm(b, "0", () => {
            b.parts.push(tagged("base", cyl(20, 44, vec3(0, hy, plateZ - 28), brassM, 20, 16)));
            const shR = Math.min(w * 0.48, d * 0.46);
            b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: shR, z: 0 }, { r: shR * 0.52, z: 24 }, { r: 22, z: 38 }], at: vec3(0, hy, plateZ - 48), segments: 36, material: { ...blackM, twoSided: true } }));
            bulbAt(0, hy, plateZ - 95, 32);
            b.emitters.push({ at: vec3(0, hy, plateZ - 95), radiusMm: shR, colour: ENVELOPE.bulb, strength: 1 });
          });
        }
        return b;
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════════
  // STANDARD WALL / ARC / SIDE / MULTI-HEAD / TOTEM / TABLE & FLOOR LAMPS
  // ═══════════════════════════════════════════════════════════════════════════════════════════════
  if (wall) {
    const plateH = Math.max(80, shadeH * 0.5);
    b.parts.push(tagged("base", box(Math.max(60, R * 0.5), 18, plateH, vec3(0, -d / 2 + 9, shadeZ - plateH * 0.3), baseM)));
    const armZ = shadeZ + Math.min(40, shadeH * 0.2);
    if (heads > 1) {
      const span = w * 0.34;
      const rs = Math.min(R * 0.48, w / (heads * 2.2));
      // Arm i is run i, the shade at its end tied to it (plan 2026-12-16 part shapes 7, G7)
      for (let i = 0; i < heads; i++) {
        const sx = heads === 2 ? (i === 0 ? -span : span) : -span + (i / (heads - 1)) * span * 2;
        asArm(b, String(i), () => b.parts.push(sScrollTube(vec3(0, -d / 2 + 18, armZ - 20), vec3(sx, d * 0.14, armZ), Math.max(5, R * 0.03), 30, look.arm, "arm")));
        onArm(b, String(i), () => shadeAt(sx, d * 0.14, shadeZ, rs, shadeH * 0.85));
      }
      return b;
    }
    asArm(b, "0", () => b.parts.push(tagged("arm", rod(vec3(0, -d / 2 + 18, armZ), vec3(0, 0, armZ), Math.max(5, R * 0.035), look.arm))));
    onArm(b, "0", () => shadeAt(0, 0, shadeZ, R, shadeH));
    return b;
  }

  if (arms === "arc" || arms === "side") {
    const L = Math.max(w, d);
    const alongX = w >= d;
    const rs = Math.min(Math.min(w, d) / 2, L * 0.22);
    const baseR = Math.min(Math.min(w, d) / 2, L * 0.18);
    const at = (s: number, z: number) => (alongX ? vec3(s, 0, z) : vec3(0, s, z));
    const baseS = -L / 2 + baseR;
    const headS = L / 2 - rs;
    foot(at(baseS, 0).x, at(baseS, 0).y, baseR);
    if (arms === "arc") {
      const topZ = h - shadeH * 0.1;
      const steps = 12;
      // ONE arm of 12 rods; the drop at its tip is the head's hanger, tied with the shade
      const pts: Vec3[] = [at(baseS, 50)];
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const s = baseS + (headS - baseS) * (1 - Math.cos((t * Math.PI) / 2));
        const z = 50 + (topZ - 50) * Math.sin((t * Math.PI) / 2);
        pts.push(at(s, z));
      }
      asArm(b, "0", () => {
        for (let i = 1; i <= steps; i++) b.parts.push(tagged("arm", rod(pts[i - 1], pts[i], Math.max(6, rs * 0.04), look.arm)));
      });
      const tip = pts[steps];
      onArm(b, "0", () => {
        b.parts.push(tagged("arm", cyl(2.5, Math.max(1, topZ - (h - shadeH * 0.15) + shadeH * 0.15), vec3(tip.x, tip.y, h - shadeH * 0.15), look.arm, 2.5, 6)));
        shadeAt(tip.x, tip.y, h - shadeH * 1.05, rs, shadeH * 0.9);
      });
    } else {
      const armZ = h - shadeH * 0.6;
      const p = at(baseS, 0);
      stem(p.x, p.y, armZ);
      const q = at(headS, armZ);
      asArm(b, "0", () => b.parts.push(tagged("arm", rod(vec3(p.x, p.y, armZ), q, Math.max(6, rs * 0.04), look.arm))));
      onArm(b, "0", () => shadeAt(q.x, q.y, armZ - shadeH * 0.3, rs, shadeH));
    }
    return b;
  }

  // A traced base's foot and stem are ONE lathe (lampParts splits the profile only at its neck). Built
  // apart at the seam (stemSeam, G5) only where the row asks something of the stem, gives the base a shape
  // or a size (in the editor's view the base is the foot alone, so the room's must be too), or the editor
  // builds its own view (plan 2026-12-16 part shapes 7, G1) — the same outline, a crease in the shading
  // where they meet; else the one lathe it always was.
  type Lathe = Extract<Part, { shape: "lathe" }>;
  const seam = own && (ctx.seams || wants(ctx, "lamp", "stem") || wantsShape(ctx, "lamp", "base")) ? stemSeam(own.base) : null;
  // A pressed base (spec.baseRelief) presses both halves in the WHOLE lathe's frame (LatheRelief.whole),
  // so the pattern — a swirl's turn, a hobnail's rows, the fades at the foot and the lip — runs on across
  // the seam as the one lathe pressed it; the lip's rim (none today) stays on the top half (PR #70 review, #4).
  const stemApart = (whole: Lathe): Part[] => {
    if (seam === null || !own) return [whole];
    const zs = whole.profile.map((q) => q.z);
    // The seam names a TRACED point: the turned outline has the points of its curves between those.
    const seamZ = own.base[seam].z * h;
    const cut = whole.profile.reduce((best, q, i) => (Math.abs(q.z - seamZ) < Math.abs(whole.profile[best].z - seamZ) ? i : best), 0);
    const frame = { z0: Math.min(...zs), height: Math.max(...zs) - Math.min(...zs), rMax: Math.max(...whole.profile.map((q) => q.r)) };
    const relief = whole.relief;
    const foot = relief ? (({ rim: _rim, rimCount: _rimCount, rimDepthMm: _rimDepth, ...rest }) => ({ ...rest, whole: frame }))(relief) : undefined;
    return [
      { ...whole, profile: whole.profile.slice(0, cut + 1), ...(foot ? { relief: foot } : {}) },
      { ...whole, profile: whole.profile.slice(cut), piece: "stem", material: look.stem, ...(relief ? { relief: { ...relief, whole: frame } } : {}) },
    ];
  };

  const onItsBase = () => {
    if (spec?.base === "tripod") {
      const legR = Math.max(8, Math.min(w, d) * 0.026);
      const reach = (Math.min(w, d) / 2) * 0.95;
      const topZ = shadeZ + shadeH * 0.1;
      for (const a of [90, 210, 330]) {
        const p = polar(reach, a);
        b.parts.push(tagged("base", rod(vec3(p.x, p.y, 0), vec3(0, 0, topZ), legR, baseM, 8)));
      }
      b.parts.push(tagged("base", cyl(legR * 2.2, 36, vec3(0, 0, topZ - 18), baseM, legR * 2.2, 16)));
      return;
    }
    if (own) {
      if (own.base.length >= 2) {
        // Turned round: a traced foot is a curve through its points, not a stack of cones (2026-12-31).
        // A trace that ends in a thin upright names the shade's FITTING there: brass or black, never the vase's clay.
        const n = own.base.length;
        const fitting = !!spec?.neck && !sides && n > 3 && own.base[n - 1].r === own.base[n - 2].r ? own.base[n - 1].r * R : 0;
        const vase = fitting ? own.base.slice(0, -1) : own.base;
        const base = tagged("base", turnedIn(sides ? vase : curved(vase, 4), baseM) as Lathe);
        if (sides) Object.assign(base, { profile: base.profile.map((p) => ({ ...p, r: p.r * polyR })), segments: sides, phiStartDeg: 180 / sides, faceted: true });
        else if (spec?.baseRelief) {
          const kind = spec.baseRelief === "hammered" ? "hobnail" : spec.baseRelief === "spiral" ? "swirl" : spec.baseRelief === "faceted" ? "cut" : spec.baseRelief;
          const maxR = Math.max(...base.profile.map((p) => p.r));
          base.relief = { kind, count: spec.baseRelief === "faceted" ? 12 : 24, depthMm: clamp(maxR * 0.045, 2.5, 8) };
          // Beaten metal and rough clay are shallow marks close together, not studs.
          if (spec.baseRelief === "hammered") Object.assign(base.relief, { depthMm: clamp(maxR * 0.014, 0.8, 2) });
        }
        b.parts.push(...stemApart(base));
        const maxBaseR = Math.max(...base.profile.map((p) => p.r));
        const baseTopZ = Math.max(...base.profile.map((p) => p.z));
        // What it stands on is as wide as its FOOT, not as its belly.
        const footR = Math.max(...base.profile.filter((p) => p.z <= mount + (baseTopZ - mount) * 0.08).map((p) => p.r));
        addPlinth(0, 0, footR);
        // Optional visible brass/black socket neck rod between base top and shade. A traced base ends where
        // its shade starts (lampParts), so this rod is the SOCKET up into the shade, with its collar: the
        // shade's fitting (`trim`, a rider of the shade — plan 2026-12-16 part shapes 7), never the stem —
        // a stem typed taller lifts it with the shade rather than stretching it.
        if (spec?.neck) {
          const nm = spec.neck.colour ? metalMaterial(spec.neck.colour) : metalMaterial("#c9a24a");
          const nh = Math.max(24, shadeZ - baseTopZ + (spec.neck.hFrac ?? 0.06) * h);
          const nr = fitting || Math.max(8, R * 0.045);
          // …except where the trace's own slim upright IS that rod: then it is the lamp's stem, and grows as one.
          const rodPiece = fitting && seam !== null ? "stem" : "trim";
          b.parts.push(tagged(rodPiece, cyl(nr, nh, vec3(0, 0, baseTopZ - 6), nm, nr, 14)));
          b.parts.push(tagged(rodPiece, cyl(fitting ? fitting * 1.7 : Math.max(16, R * 0.1), 14, vec3(0, 0, baseTopZ - 4), nm, fitting ? fitting * 1.4 : Math.max(14, R * 0.085), 18)));
        }
        // Optional amphora / urn handles using tube
        if (spec?.handles) {
          const [lo, hi] = spec.handles === "scroll" ? [0.46, 0.86] : spec.handles === "lug" ? [0.8, 0.92] : [0.7, 0.95];
          const zLo = baseTopZ * lo;
          const zHi = baseTopZ * hi;
          const rLo = radiusAtZ(base.profile, zLo);
          const rHi = radiusAtZ(base.profile, zHi);
          // They stand up from the shoulder, and never out past the belly.
          const outR = spec.handles === "scroll" ? Math.max(rLo, rHi) * 1.48 : Math.max(rLo * 1.04, rHi * 1.3);
          for (const sx of [-1, 1]) {
            const pts: Vec3[] =
              spec.handles === "scroll"
                ? [vec3(sx * rLo, 0, zLo), vec3(sx * outR, 0, (zLo + zHi) * 0.48), vec3(sx * outR * 0.92, 0, zHi * 1.04), vec3(sx * rHi, 0, zHi)]
                : [vec3(sx * rLo, 0, zLo), vec3(sx * outR, 0, zLo + (zHi - zLo) * 0.6), vec3(sx * (outR + rHi) * 0.5, 0, zHi * 1.02), vec3(sx * rHi, 0, zHi)];
            b.parts.push(tagged("base", tube(pts, clamp(maxBaseR * 0.08, 6, 14), vec3(0, 0, 0), baseM, { radialSegments: 8, tubularSegments: 14 })));
          }
        }
      }
    } else {
      foot(0, 0, R * 0.3);
      stem(0, 0, shadeZ);
      addPlinth(0, 0, R * 0.32);
    }
  };

  if (heads > 1) {
    const rs = R * Math.min(0.5, 1.1 / Math.sqrt(heads));
    const ring = R - rs;
    const hs = shadeH * (rs / R) * 1.2;
    const armZ = shadeZ - hs * 0.2;
    for (let i = 0; i < heads; i++) {
      const a = (i / heads) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * ring;
      const y = Math.sin(a) * ring;
      asArm(b, String(i), () => b.parts.push(tagged("arm", rod(vec3(0, 0, armZ), vec3(x, y, armZ + hs * 0.1), Math.max(5, R * 0.025), look.arm))));
      onArm(b, String(i), () => shadeAt(x, y, armZ + hs * 0.1, rs, hs));
    }
  } else if (stack > 1) {
    const gap = Math.min(30, shadeH * 0.04);
    const each = (shadeH - gap * (stack - 1)) / stack;
    b.parts.push(tagged("stem", cyl(Math.max(4, R * 0.03), shadeH, vec3(0, 0, shadeZ), look.stem, Math.max(4, R * 0.03), 8)));
    const widest = Math.max(...shadePts.map((p) => p.r));
    const roundShade = shadePts[0].r < 0.35 * widest && shadePts[shadePts.length - 1].r < 0.45 * widest;
    const rEach = roundShade ? Math.min(R, each / 2 / Math.max(0.05, widest)) : R;
    for (let i = 0; i < stack; i++) shadeAt(0, 0, shadeZ + i * (each + gap), rEach, each);
  } else shadeAt(0, 0, shadeZ, R, shadeH);

  onItsBase();
  const top = shadePts[shadePts.length - 1];
  if (heads === 1 && !spec?.bare && top.r > 0.05) b.parts.push(tagged("finial", sphere(R * 0.07, vec3(0, 0, h + mount), look.finial)));
  return b;
}

/** A pierced Moroccan lantern hanging from `topZ`, `R` its globe's radius (34988 — Ravid's W1 notes,
 *  2026-12-28: "the element itself doesnt have the same pattern - עיטורים", then "the pattern or the
 *  material on the hanging thing doesnt match"). As the photograph draws it:
 *  - the METAL is a dark antique brass, satin, never bright polished gold — it reads near-black where
 *    unlit, pierced ALL OVER with small round holes the light comes through (dots: pale gold on the
 *    dark ground);
 *  - the motifs are where the holes crowd into lines of LIGHT, warm gold (an emissive so dark it does
 *    not clip to white — the round before drew them white): a broad wave round the belly, three crests,
 *    its swing 0.4 of the globe's height; a rosette medallion (a ring, an inner ring, a boss) in every
 *    bay of the wave, 0.38 R across; a ring of slot-cut dashes round the dome's foot and another
 *    round the dark rim band low on the globe;
 *  - no glass: the bulbs' light is seen only through the holes — Ravid W1c (2026-12-28): "small hollow
 *    dots that the light goes through". The dome, globe and bowl are PIERCED metal (pattern "pierced":
 *    round holes cut clean through, 4 mm on a staggered 11 mm grid), each with a lit CORE just inside
 *    it (a warm emissive lathe at 0.9 of its radius) that the holes show, and the bulb's light in the
 *    middle. The holes glow in the core's own light (PiercedPattern.glow), so that from across the
 *    room, where the holes are too small to draw, the body still reads as lit specks on dark bronze;
 *  - the shape: a short beaded stem, a low onion dome, the globe 0.81 as tall as it is wide, widest
 *    just below its middle and tucked in at its foot, a pierced bowl under it and a long turned tail. */
function moroccanLantern(b: ItemBuild, cx: number, cy: number, topZ: number, R: number): void {
  // Measured off the photograph: its unlit metal is near-black bronze (#3a2a12 to #4a3818); at #5a4421
  // the room's reflections still read it as bright polished gold.
  const metal: MaterialRef = { colour: "#3a2a12", kind: "metal", shine: "satin" };
  const pierced: MaterialRef = { colour: "#3a2a12", kind: "metal", shine: "satin", pattern: { kind: "pierced", holeMm: 4, pitchMm: 11, glow: "#ffd380" } };
  // The light inside, seen through the holes: pale warm gold (×2.2 it is #ffd380, the photo's lit
  // holes, yellow-white, and the holes' own glow), never the motif's deeper gold.
  const coreM: MaterialRef = { colour: "#76603a", kind: "emissive" };
  /** A pierced shell and its lit core just inside it. */
  const shell = (profile: { r: number; z: number }[], at: Vec3, segments: number) => {
    b.parts.push(tagged("shade.outside", { shape: "lathe", profile, at, segments, material: pierced }));
    b.parts.push(tagged("shade.inside", { shape: "lathe", profile: profile.map((q) => ({ r: q.r * 0.9, z: q.z })), at, segments: Math.round(segments / 2), material: coreM }));
  };
  const lightM: MaterialRef = { colour: "#6e5a2c", kind: "emissive" };
  const hook = 50;
  const stemH = R * 0.9;
  const domeH = R * 0.3;
  const globeH = R * 1.62;
  const bowlH = R * 0.5;
  const tailH = R * 1.05;
  let z = topZ - hook;
  b.parts.push(tagged("arm", cyl(4, hook, vec3(cx, cy, z), metal, 4, 6)));
  // The turned, beaded stem
  z -= stemH;
  b.parts.push(tagged("finial", lathe([{ r: R * 0.24, z: 0 }, { r: R * 0.16, z: stemH * 0.12 }, { r: R * 0.13, z: stemH * 0.3 }, { r: R * 0.17, z: stemH * 0.4 }, { r: R * 0.1, z: stemH * 0.52 }, { r: R * 0.14, z: stemH * 0.62 }, { r: R * 0.08, z: stemH * 0.76 }, { r: R * 0.11, z: stemH * 0.86 }, { r: 6, z: stemH }], vec3(cx, cy, z), metal)));
  // The low onion dome over the globe, pierced, a ring of slot dashes round its foot
  z -= domeH;
  shell([{ r: R * 0.64, z: 0 }, { r: R * 0.56, z: domeH * 0.4 }, { r: R * 0.38, z: domeH * 0.75 }, { r: R * 0.22, z: domeH }], vec3(cx, cy, z), 36);
  const dashes = (n: number, rr: number, zz: number, half: number, tube: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const d = half / rr;
      b.parts.push(tagged("trim", tube3([vec3(cx + rr * Math.cos(a - d), cy + rr * Math.sin(a - d), zz), vec3(cx + rr * Math.cos(a + d), cy + rr * Math.sin(a + d), zz)], tube, lightM)));
    }
  };
  dashes(24, R * 0.6 + 2, z + domeH * 0.18, R * 0.035, 3);
  // The globe
  z -= globeH;
  const gz = z;
  const GLOBE: [number, number][] = [[0, 0.58], [0.08, 0.78], [0.2, 0.92], [0.4, 1], [0.6, 0.98], [0.78, 0.86], [0.92, 0.72], [1, 0.64]];
  shell(GLOBE.map(([t, r]) => ({ r: R * r, z: globeH * t })), vec3(cx, cy, gz), 44);
  const rAt = (zz: number) => {
    const t = clamp(zz / globeH, 0, 1);
    for (let i = 1; i < GLOBE.length; i++) {
      if (t <= GLOBE[i][0]) {
        const u = (t - GLOBE[i - 1][0]) / (GLOBE[i][0] - GLOBE[i - 1][0]);
        return R * (GLOBE[i - 1][1] + (GLOBE[i][1] - GLOBE[i - 1][1]) * u);
      }
    }
    return R * GLOBE[GLOBE.length - 1][1];
  };
  // The wave of light round the belly: three crests, a broad band
  const waves = 3;
  const amp = globeH * 0.2;
  const zc = globeH * 0.52;
  const N = 120;
  const wave: Vec3[] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const zz = zc + amp * Math.sin(a * waves);
    const rr = rAt(zz) + 3;
    wave.push(vec3(cx + rr * Math.cos(a), cy + rr * Math.sin(a), gz + zz));
  }
  b.parts.push(tagged("trim", tube(wave, Math.max(4, R * 0.04), vec3(0, 0, 0), lightM, { closed: true, radialSegments: 6, tubularSegments: N })));
  // A rosette medallion in every bay of the wave: over each trough, under each crest
  const medR = R * 0.19;
  for (let k = 0; k < waves * 2; k++) {
    const a = ((k + 0.5) / waves) * Math.PI;
    const crest = Math.sin(a * waves) > 0;
    const zz = crest ? zc + amp - medR * 1.6 : zc - amp + medR * 1.6;
    const rr = rAt(zz) + 2;
    const at = vec3(cx + rr * Math.cos(a), cy + rr * Math.sin(a), gz + zz);
    const face = { rotDeg: (a * 180) / Math.PI + 90, tiltDeg: 90 };
    b.parts.push(tagged("trim", { shape: "torus", r: medR, tube: 3, at, segments: 20, ...face, material: lightM }));
    b.parts.push(tagged("trim", { shape: "torus", r: medR * 0.5, tube: 2.2, at, segments: 14, ...face, material: lightM }));
    b.parts.push(tagged("trim", sphere(medR * 0.18, at, lightM)));
  }
  // The dark rim band low on the globe, a ring of slot dashes round it
  const bandZ = globeH * 0.1;
  b.parts.push(tagged("trim", { shape: "torus", r: rAt(bandZ) + 1, tube: globeH * 0.045, at: vec3(cx, cy, gz + bandZ), segments: 44, material: metal }));
  dashes(28, rAt(bandZ) + globeH * 0.045, gz + bandZ, R * 0.04, 3.5);
  // The pierced bowl under it, and the long turned tail
  z -= bowlH;
  shell([{ r: R * 0.14, z: 0 }, { r: R * 0.36, z: bowlH * 0.35 }, { r: R * 0.48, z: bowlH * 0.75 }, { r: R * 0.56, z: bowlH }], vec3(cx, cy, z), 32);
  z -= tailH;
  b.parts.push(tagged("finial", lathe([{ r: 3, z: 0 }, { r: R * 0.07, z: tailH * 0.18 }, { r: R * 0.12, z: tailH * 0.32 }, { r: R * 0.07, z: tailH * 0.46 }, { r: R * 0.13, z: tailH * 0.62 }, { r: R * 0.09, z: tailH * 0.78 }, { r: R * 0.16, z: tailH }], vec3(cx, cy, z), metal)));
  b.emitters.push({ at: vec3(cx, cy, gz + globeH * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
}

/** A short straight run of light (a slot dash) from `pts[0]` to `pts[1]`. */
const tube3 = (pts: Vec3[], r: number, m: MaterialRef): Part => tube(pts, r, vec3(0, 0, 0), m, { radialSegments: 5, tubularSegments: 2 });

/** 15742 פנס רחוב טוסקני's post (Ravid's W1 note, 2026-12-28: "it is ok - just need to be more exact on
 *  the body"), as the photograph draws it from the floor up: a wide THIN square floor plate, a short
 *  square socket (the plate is the plan's foot, plinthW), a thick fluted lower column between turned collars to about a third of the height, a
 *  slim upper post with a collar at its middle, two black street signs crossed on it under the lanterns,
 *  and the turned cap the arms leave from (capZ = 0.8 h, the lanterns and arms as before). */
function tuscanPostBody(b: ItemBuild, h: number, plate: number, postM: MaterialRef): void {
  b.parts.push(tagged("base", box(plate, plate, 26, vec3(0, 0, 0), postM)));
  b.parts.push(tagged("base", box(150, 150, 70, vec3(0, 0, 26), postM)));
  const lowTop = h * 0.34;
  // The thick fluted lower column between its turned collars
  b.parts.push(tagged("base", lathe([{ r: 62, z: 96 }, { r: 70, z: 112 }, { r: 52, z: 132 }, { r: 50, z: 150 }], vec3(0, 0, 0), postM)));
  b.parts.push(tagged("base", { shape: "lathe", profile: [{ r: 50, z: 150 }, { r: 46, z: lowTop - 40 }], at: vec3(0, 0, 0), segments: 24, material: postM, relief: { kind: "fluted", count: 12, depthMm: 5 } }));
  b.parts.push(tagged("base", lathe([{ r: 46, z: lowTop - 40 }, { r: 58, z: lowTop - 22 }, { r: 40, z: lowTop }, { r: 30, z: lowTop + 20 }], vec3(0, 0, 0), postM)));
  // The slim upper post, a collar at its middle, a turned cap under the arms
  b.parts.push(tagged("base", cyl(30, h * 0.76 - lowTop - 20, vec3(0, 0, lowTop + 20), postM, 26, 16)));
  b.parts.push(tagged("base", lathe([{ r: 30, z: 0 }, { r: 42, z: 16 }, { r: 30, z: 32 }], vec3(0, 0, h * 0.5), postM)));
  b.parts.push(tagged("base", lathe([{ r: 26, z: h * 0.76 }, { r: 44, z: h * 0.79 }, { r: 30, z: h * 0.81 }, { r: 22, z: h * 0.82 }], vec3(0, 0, 0), postM)));
  // Two street signs crossed on the post: black plates with a thin white rule along each long edge
  const signZ = h * 0.66;
  const whiteM: MaterialRef = { colour: "#f2f0ec", kind: "matte" };
  for (const along of ["x", "y"] as const) {
    const z = along === "x" ? signZ : signZ - 120;
    const [sw, sd] = along === "x" ? [420, 10] : [10, 420];
    const [ox, oy] = along === "x" ? [sw / 2 - 10, 0] : [0, sd / 2 - 10];
    b.parts.push(tagged("base", box(sw, sd, 100, vec3(ox, oy, z), postM)));
    for (const ez of [z + 10, z + 86]) b.parts.push(tagged("base", box(along === "x" ? sw - 24 : sd + 2, along === "x" ? sd + 2 : sd - 24, 4, vec3(ox, oy, ez), whiteM)));
  }
}

/** 15742's lantern (Ravid's W1b note, 2026-12-28: "just the hanging thing"), standing on its arm's end or
 *  the post's top as the photograph shows the three: a short socket and a small round cup; a ROUND
 *  glass body (never the carriage lantern's hexagon), an inverted urn widest just under its roof, held
 *  by eight thin black ribs between two collars; a wide, shallow, flared black hat that overhangs the
 *  glass all round; a tall slender spike on top. No drop under it: it sits on the arm. `r` and `h` are
 *  the carriage lantern's, and the glass is as wide (0.94 r), so the plan's heads stand as they were. */
function tuscanLantern(b: ItemBuild, cx: number, cy: number, baseZ: number, r: number, h: number, frameM: MaterialRef, glassM: MaterialRef): void {
  const neckH = h * 0.06;
  const cupH = h * 0.07;
  const bodyH = h * 0.46;
  const roofH = h * 0.17;
  const spireH = h * 0.22;
  const cupZ = baseZ + neckH;
  const bodyZ = cupZ + cupH;
  const roofZ = bodyZ + bodyH;
  b.parts.push(tagged("finial", cyl(r * 0.16, neckH, vec3(cx, cy, baseZ), frameM, r * 0.14, 14)));
  b.parts.push(tagged("base", lathe([{ r: r * 0.18, z: 0 }, { r: r * 0.46, z: cupH * 0.6 }, { r: r * 0.6, z: cupH }], vec3(cx, cy, cupZ), frameM)));
  const GLASS: [number, number][] = [[0, 0.6], [0.3, 0.76], [0.65, 0.9], [0.86, 0.94], [1, 0.88]];
  b.parts.push(tagged("shade.outside", { shape: "lathe", profile: GLASS.map(([t, q]) => ({ r: r * q, z: bodyH * t })), at: vec3(cx, cy, bodyZ), segments: 32, material: glassM }));
  const wire = Math.max(3, r * 0.035);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.parts.push(tagged("trim", tube(GLASS.map(([t, q]) => vec3(cx + (r * q + wire * 0.5) * Math.cos(a), cy + (r * q + wire * 0.5) * Math.sin(a), bodyZ + bodyH * t)), wire, vec3(0, 0, 0), frameM, { radialSegments: 5, tubularSegments: 10 })));
  }
  b.parts.push(tagged("trim", { shape: "torus", r: r * 0.6, tube: wire * 1.3, at: vec3(cx, cy, bodyZ), segments: 28, material: frameM }));
  b.parts.push(tagged("trim", { shape: "torus", r: r * 0.89, tube: wire * 1.4, at: vec3(cx, cy, roofZ), segments: 32, material: frameM }));
  b.parts.push(tagged("bulb", sphere(r * 0.22, vec3(cx, cy, bodyZ + bodyH * 0.45), WARM_GLOW_M)));
  b.emitters.push({ at: vec3(cx, cy, bodyZ + bodyH * 0.45), radiusMm: r * 0.8, colour: ENVELOPE.bulb, strength: 0.9 });
  // The wide flared hat: a turned-down brim past the glass, a shallow dome over it
  b.parts.push(tagged("base", lathe([{ r: r * 1.12, z: -roofH * 0.12 }, { r: r * 1.16, z: 0 }, { r: r * 1.08, z: roofH * 0.18 }, { r: r * 0.8, z: roofH * 0.45 }, { r: r * 0.45, z: roofH * 0.8 }, { r: r * 0.2, z: roofH }], vec3(cx, cy, roofZ), frameM)));
  // The tall slender spike, a small knob at its foot
  b.parts.push(tagged("finial", lathe([{ r: r * 0.2, z: 0 }, { r: r * 0.13, z: spireH * 0.1 }, { r: r * 0.12, z: spireH * 0.2 }, { r: r * 0.06, z: spireH * 0.3 }, { r: r * 0.05, z: spireH * 0.6 }, { r: 1, z: spireH }], vec3(cx, cy, roofZ + roofH), frameM)));
}

/** 15563 פיליפ סטארק חיתוך לייזר (zebra). Wave 2 2026-12-28 (Ravid: "the body and the lamp pattern and
 *  shape is off"), measured from the photo: a thin square mirror plate; a slim chrome rod; either side of
 *  it a FLAT laser-cut chrome plate — a narrow S-strip with a rolled volute at its top (an eye cut through
 *  it), little hooks down its outer edge, tapering into a collar at the rod's foot — the two mirror
 *  images in one plane; collars where they meet the rod. The shade a TAPERED drum (top 0.83 of the
 *  bottom) printed with WAVY black-and-white zebra stripes — 18 black bands, each one S-wave over the
 *  height — between wide chrome bands top and bottom. */
function zebraScrollLamp(b: ItemBuild, h: number, R: number, chromeM: MaterialRef): void {
  const k = h / 900;
  const shZ = h * 0.652;
  const shH = h - shZ;
  const topR = R * 0.83;
  const plate = Math.min(R * 1.2, 255 * k);
  b.parts.push(tagged("base", { shape: "box", w: plate, d: plate, h: 22 * k, at: vec3(0, 0, 0), bevelMm: 3, material: chromeM }));
  b.parts.push(tagged("base", cyl(7 * k, shZ + 20 - 22 * k, vec3(0, 0, 22 * k), chromeM, 7 * k, 12)));
  for (const [z, r, hh] of [[62, 22, 30], [433, 22, 30]] as const) b.parts.push(tagged("base", cyl(r * k, hh * k, vec3(0, 0, z * k), chromeM, r * k, 20)));
  // The two scrolls cut from plate, mirror images either side of the rod
  cutScrolls(b, 122 * k, 72 * k, 488 * k, chromeM);
  // The tapered drum: white cloth inside, black wavy stripes laid on it, chrome bands top and bottom
  const rAt = (z: number) => R + (topR - R) * ((z - shZ) / shH);
  b.parts.push(tagged("shade.outside", { shape: "lathe", profile: [{ r: R, z: shZ }, { r: topR, z: h }], at: vec3(0, 0, 0), segments: 64, material: { ...clothMaterial("#f4f2ee"), twoSided: true } }));
  const stripeM: MaterialRef = { colour: "#18181a", kind: "fabric", twoSided: true };
  const nStripes = 18;
  const rows = 18;
  const bandH = 19 * k;
  for (let i = 0; i < nStripes; i++) {
    const grid: Vec3[][] = [];
    for (let j = 0; j <= rows; j++) {
      const z = shZ + bandH + ((shH - 2 * bandH) * j) / rows;
      const t = (z - shZ) / shH;
      const r = rAt(z) + 1.5;
      const pitch = (Math.PI * 2) / nStripes;
      const centre = i * pitch + (Math.sin(t * Math.PI * 2 + 0.6) * 16 * k) / r;
      const half = pitch * 0.27;
      grid.push([-1, -0.5, 0, 0.5, 1].map((u) => vec3(Math.cos(centre + u * half) * r, Math.sin(centre + u * half) * r, z - shZ)));
    }
    b.parts.push(tagged("shade.outside", { shape: "sheet", rows: grid, at: vec3(0, 0, shZ), material: stripeM }));
  }
  b.parts.push(tagged("trim", cyl(R + 2, bandH, vec3(0, 0, shZ), chromeM, R + 2 + (topR - R) * (bandH / shH), 64)));
  b.parts.push(tagged("trim", cyl(topR + 2 - (topR - R) * (bandH / shH), bandH, vec3(0, 0, h - bandH), chromeM, topR + 2, 64)));
  b.parts.push(tagged("bulb", cyl(R * 0.7, 10, vec3(0, 0, shZ + 18), WARM_GLOW_M, R * 0.7, 24)));
  b.emitters.push({ at: vec3(0, 0, shZ + shH * 0.45), radiusMm: R * 0.6, colour: ENVELOPE.bulb, strength: 1 });
}

/** A shade of SMOCKED PLEATS (LampSpec.shadeKind "smocked-pleats"; the ברברה table lamp 16917, wave 2
 *  2026-12-28 — Ravid: "the lamp doesnt match the pattern"): vertical pleats, ~7 cm apart, pinched in
 *  pairs — each pleat leans toward one neighbour, meets it, and swings over to meet the other — so the
 *  crests draw long V's and diamonds down the shade, pinched at the bottom, the middle and the top, as the
 *  photo's are. Built as a pressed SHEET over the shade's own profile `pts` (absolute r, z; about `at`),
 *  `rs` its radius; the plain inside, when the shade has one, just inside the folds. */
function smockedPleatShade(pts: readonly { r: number; z: number }[], at: Vec3, rs: number, material: MaterialRef, inside?: MaterialRef): Part[] {
  const z0 = pts[0].z;
  const z1 = pts[pts.length - 1].z;
  const rAt = (z: number) => {
    for (let i = 1; i < pts.length; i++) {
      if (z <= pts[i].z || i === pts.length - 1) {
        const dz = pts[i].z - pts[i - 1].z;
        const t = dz > 1e-6 ? Math.min(1, Math.max(0, (z - pts[i - 1].z) / dz)) : 0;
        return pts[i - 1].r + (pts[i].r - pts[i - 1].r) * t;
      }
    }
    return pts[0].r;
  };
  const nP = 2 * Math.round(Math.min(36, Math.max(20, (2 * Math.PI * rs) / 68)) / 2);
  const depth = Math.min(10, Math.max(4, rs * 0.03));
  const cols = nP * 8;
  const nRows = 48;
  const rows: Vec3[][] = [];
  for (let j = 0; j <= nRows; j++) {
    const t = j / nRows;
    const z = z0 + (z1 - z0) * t;
    const r = rAt(z);
    const swing = 0.5 * Math.cos(2 * Math.PI * t);
    // the hem and the top edge stay round (no relief in their last 2 %)
    const fade = Math.min(1, t / 0.02, (1 - t) / 0.02);
    const row: Vec3[] = [];
    for (let c = 0; c <= cols; c++) {
      const phi = ((c % cols) / cols) * Math.PI * 2;
      const u = (phi / (Math.PI * 2)) * nP;
      let crest = 0;
      for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 2; i++) {
        const line = i + (((i % 2) + 2) % 2 === 0 ? swing : -swing);
        const dd = Math.abs(u - line);
        if (dd < 0.5) crest = Math.max(crest, Math.cos(Math.PI * dd) ** 2);
      }
      const rr = r + depth * (crest - 0.5) * fade;
      row.push(vec3(at.x + Math.cos(phi) * rr, at.y + Math.sin(phi) * rr, z - z0));
    }
    rows.push(row);
  }
  // `at` is the shade's FOOT (the stem pass lifts a part by its at.z — ./part-sizes.ts bottomOf), the rows above it.
  const out: Part[] = [{ shape: "sheet", rows, at: vec3(0, 0, at.z + z0), material: { ...material, twoSided: true }, piece: "shade.outside" }];
  if (inside) out.push({ shape: "lathe", profile: pts.map((p) => ({ r: Math.max(2, p.r - depth * 0.6), z: p.z })), at, segments: 48, material: inside, piece: "shade.inside" });
  return out;
}
