// What the bespoke pendants are put together from: the small parts every recipe of ./sami-pendants.ts and its
// neighbours (./woven-shades.ts, ./wire-cages.ts, ./lanterns.ts, ./cloth-shades.ts, ./arm-chandeliers.ts,
// ./overhead-pieces.ts) builds with, their metals and glass, a bulb, a chain, a candle, a tassel.
//
// PURE — no three. Everything grows UP from z = 0 (the underside), mm.
import type { Point } from "@/lib/studio/hall";
import type { ItemBuild } from "./collect";
import { addBulb } from "./bulbs";
import { curved } from "./crystal-skin";
import { crystalMaterial, emissiveMaterial, ENVELOPE, metalMaterial } from "./materials";
import { type MaterialRef, type Part, type Vec3, tagged, vec3 } from "./types";

export const rad = (d: number) => (d * Math.PI) / 180;
export const polar = (r: number, d: number): Point => ({ x: r * Math.cos(rad(d)), y: r * Math.sin(rad(d)) });
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const box = (w: number, d: number, h: number, at: Vec3, material?: MaterialRef, rotDeg?: number): Part => {
  const p: Part = { shape: "box", w, d, h, at };
  if (material) p.material = material;
  if (rotDeg) p.rotDeg = rotDeg;
  return p;
};
export const cyl = (rBottom: number, h: number, at: Vec3, material?: MaterialRef, rTop = rBottom, segments = 16): Part => ({
  shape: "cylinder",
  rTop,
  rBottom,
  h: Math.max(1, h),
  at,
  segments,
  ...(material ? { material } : {}),
});
export const sphere = (r: number, at: Vec3, material?: MaterialRef, segments = 12): Part => ({
  shape: "sphere",
  r: Math.max(1, r),
  at,
  segments,
  ...(material ? { material } : {}),
});
export const torus = (r: number, tubeR: number, at: Vec3, material?: MaterialRef, opts?: { segments?: number; tiltDeg?: number; rotDeg?: number }): Part => ({
  shape: "torus",
  r: Math.max(2, r),
  tube: Math.max(1, tubeR),
  at,
  ...(material ? { material } : {}),
  ...opts,
});
export const lathe = (profile: { r: number; z: number }[], at: Vec3, material?: MaterialRef, opts?: { segments?: number; faceted?: boolean; phiStartDeg?: number; scaleY?: number; relief?: Extract<Part, { shape: "lathe" }>["relief"] }): Part => ({
  shape: "lathe",
  profile,
  at,
  segments: opts?.segments ?? 24,
  ...(material ? { material } : {}),
  ...(opts?.faceted ? { faceted: true } : {}),
  ...(opts?.phiStartDeg !== undefined ? { phiStartDeg: opts.phiStartDeg } : {}),
  ...(opts?.scaleY !== undefined ? { scaleY: opts.scaleY } : {}),
  ...(opts?.relief ? { relief: opts.relief } : {}),
});
export const tubePart = (points: Vec3[], r: number, at: Vec3 = vec3(0, 0, 0), material?: MaterialRef, opts?: { radii?: number[]; radialSegments?: number; tubularSegments?: number; closed?: boolean; rotDeg?: number }): Part => ({
  shape: "tube",
  points,
  r: Math.max(1, r),
  at,
  ...(material ? { material } : {}),
  ...opts,
});

export const CRYSTAL: MaterialRef = crystalMaterial();
export const WARM_GLOW: MaterialRef = { colour: "#ffd99c", kind: "emissive", opacity: 0.88 };
export const FILAMENT: MaterialRef = { colour: "#ff9a3c", kind: "emissive" };
export const BULB_GLASS: MaterialRef = { colour: "#ffb765", kind: "glass", opacity: 0.26 };
export const CLEAR_GLASS: MaterialRef = { colour: "#eef5fa", kind: "glass", opacity: 0.22 };
export const OPAL_GLASS: MaterialRef = { colour: "#f6f2e8", kind: "gloss", opacity: 0.94 };
export const GOLD_M: MaterialRef = metalMaterial("#c9a24a");
export const BRASS_M: MaterialRef = metalMaterial("#c49d4b");
export const BRONZE_M: MaterialRef = metalMaterial("#5c442c");
export const BLACK_M: MaterialRef = metalMaterial("#1e1e20");
export const CHROME_M: MaterialRef = metalMaterial("#d0d5dc");
export const WHITE_M: MaterialRef = { colour: "#f4f2ee", kind: "gloss" };
export const COPPER_M: MaterialRef = metalMaterial("#b86b3a");
/** The row's own frame where it is a metal, else the form's: a bespoke form that hard-coded its metal
 *  turned a gold row chrome (091) or black (151) — fix cycle 2 R1. */
export const frameMetalOr = (frame: MaterialRef, fallback: MaterialRef): MaterialRef => (frame.kind === "metal" ? frame : fallback);

export const EDISON_PROF = curved([
  { r: 0.05, z: 0 },
  { r: 0.65, z: 0.1 },
  { r: 1, z: 0.36 },
  { r: 0.85, z: 0.62 },
  { r: 0.42, z: 0.86 },
  { r: 0.34, z: 1 },
], 3);

export function addChain(b: ItemBuild, topZ: number, chainMm: number | undefined, mat: MaterialRef, r = 6) {
  if (!chainMm || chainMm <= 0) return;
  b.parts.push(tagged("chain", cyl(r, chainMm, vec3(0, 0, topZ), mat, r, 8)));
}

/** What a closed shade hangs by: a turned brass cap from `z0`, a ring in it, and the first link of its chain, up to `topZ`. */
export function hangerCap(b: ItemBuild, z0: number, topZ: number, r: number, mat: MaterialRef) {
  const h = Math.max(12, topZ - z0);
  const c = h * 0.52;
  b.parts.push(tagged("frame", lathe([{ r, z: 0 }, { r: r * 1.04, z: c * 0.12 }, { r: r * 0.98, z: c * 0.26 }, { r: r * 0.6, z: c * 0.42 }, { r: r * 0.36, z: c * 0.62 }, { r: r * 0.4, z: c * 0.7 }, { r: r * 0.4, z: c * 0.84 }, { r: r * 0.16, z: c * 0.92 }, { r: 2, z: c }], vec3(0, 0, z0), mat, { segments: 32 })));
  const link = (h - c * 0.94) / 3.4;
  for (let i = 0; i < 2; i++) b.parts.push(tagged("frame", torus(link * 0.95, Math.max(1.4, link * 0.18), vec3(0, 0, z0 + c * 0.94 + link * (0.95 + i * 1.5)), mat, { segments: 20, tiltDeg: 90, rotDeg: i * 90 })));
}

/** A lamp's own bulb inside its shade: frosted glass round a glow, no light of its own. */
export function bulbInside(b: ItemBuild, at: Vec3, r: number): void {
  const glass: MaterialRef = { colour: "#ffe3b2", kind: "glass", opacity: 0.45, noShadow: true };
  const envelope = tagged("bulb", lathe([[0.42, -1.5], [0.5, -0.9], [0.95, -0.2], [1, 0.25], [0.72, 0.8], [0.02, 1.05]].map(([q, z]) => ({ r: q * r, z: z * r })), at, glass, { segments: 16 }));
  addBulb(b, { at: vec3(at.x, at.y, at.z - r * 1.5), topZ: at.z + r, shape: "edison", radiusMm: r, heightMm: 2.5 * r, filament: "hairpin", today: { envelope, core: tagged("bulb", sphere(r * 0.6, at, { colour: "#ffe3b2", kind: "emissive" }, 10)) } });
}

/** A carbon bulb's filament: long hairpins up and down round a circle, one thin wire. */
export function hairpins(at: Vec3, r: number, h: number, n = 8): Part {
  const points = Array.from({ length: n * 2 + 1 }, (_, i) => {
    const a = (Math.floor(i / 2) * 2 * Math.PI) / n;
    return vec3(r * Math.cos(a), r * Math.sin(a), ((i + 1) >> 1) % 2 ? h : 0);
  });
  return tubePart(points, Math.max(1.1, r * 0.07), at, FILAMENT, { radialSegments: 5, tubularSegments: n * 10 });
}

/** A socket and its bulb hanging from `topZ`: a globe bulb, or an Edison teardrop — the bulb itself is
 *  ./bulbs.ts addBulb's (a thin wrapper since Track G round G0, which builds it exactly as before). */
export function addEdisonBulb(b: ItemBuild, x: number, y: number, topZ: number, br: number, sockM: MaterialRef = BLACK_M, globe = false) {
  const sockH = clamp(br * 0.95, 22, 48);
  b.parts.push(tagged("frame", cyl(br * 0.42, sockH, vec3(x, y, topZ - sockH), sockM, br * 0.42, 12)));
  if (globe) {
    const cz = topZ - sockH - br * 0.88;
    addBulb(b, {
      at: vec3(x, y, cz - br),
      topZ: cz + br,
      shape: "globe",
      radiusMm: br,
      heightMm: 2 * br,
      filament: "hairpin",
      today: {
        envelope: tagged("bulb", sphere(br, vec3(x, y, cz), { colour: "#ffb765", kind: "glass", opacity: 0.3 }, 16)),
        filament: tagged("bulb", cyl(2.8, br * 0.9, vec3(x, y, cz - br * 0.45), FILAMENT, 2.8, 6)),
        core: tagged("bulb", sphere(br * 0.32, vec3(x, y, cz), WARM_GLOW, 8)),
        emitter: { at: vec3(x, y, cz), radiusMm: br * 2.2, colour: ENVELOPE.bulb, strength: 0.85 },
      },
    });
  } else {
    const bh = br * 2.5;
    const z0 = topZ - sockH - bh;
    addBulb(b, {
      at: vec3(x, y, z0),
      topZ: z0 + bh,
      shape: "edison",
      radiusMm: br,
      heightMm: bh,
      filament: "hairpin",
      today: {
        envelope: tagged("bulb", lathe(EDISON_PROF.map((p) => ({ r: p.r * br, z: p.z * bh })), vec3(x, y, z0), BULB_GLASS, { segments: 16 })),
        filament: tagged("bulb", hairpins(vec3(x, y, z0 + bh * 0.2), br * 0.36, bh * 0.52)),
        emitter: { at: vec3(x, y, z0 + bh * 0.45), radiusMm: br * 2, colour: ENVELOPE.bulb, strength: 0.8 },
      },
    });
  }
}

export function addCandle(b: ItemBuild, x: number, y: number, zBase: number, r: number, sleeveH: number, sleeveM: MaterialRef, cupM: MaterialRef) {
  b.parts.push(
    tagged(
      "bobeches",
      lathe(
        [
          { r: r * 0.8, z: 0 },
          { r: r * 2.1, z: r * 0.35 },
          { r: r * 2.4, z: r * 0.75 },
          { r: r * 1.9, z: r * 0.8 },
        ],
        vec3(x, y, zBase),
        cupM,
        { segments: 14 },
      ),
    ),
  );
  b.parts.push(tagged("candles", cyl(r, sleeveH, vec3(x, y, zBase + r * 0.5), sleeveM, r, 10)));
  const fh = Math.max(26, r * 3.4);
  const fz = zBase + r * 0.5 + sleeveH;
  b.parts.push(
    tagged(
      "candles",
      lathe(
        [
          { r: r * 0.38, z: 0 },
          { r: r * 0.92, z: fh * 0.28 },
          { r: r * 0.7, z: fh * 0.62 },
          { r: 1, z: fh },
        ],
        vec3(x, y, fz),
        emissiveMaterial(ENVELOPE.bulb),
        { segments: 10 },
      ),
    ),
  );
  b.emitters.push({ at: vec3(x, y, fz + fh * 0.45), radiusMm: r * 2.4, colour: ENVELOPE.bulb, strength: 0.7 });
}

export function addScrollArm(b: ItemBuild, a: Vec3, c: Vec3, r: number, dip: number, mat: MaterialRef) {
  const dx = c.x - a.x;
  const dy = c.y - a.y;
  const dz = c.z - a.z;
  const pts: Vec3[] = [
    a,
    vec3(a.x + dx * 0.24, a.y + dy * 0.24, a.z + dz * 0.1 - dip * 0.72),
    vec3(a.x + dx * 0.54, a.y + dy * 0.54, a.z + dz * 0.35 - dip),
    vec3(a.x + dx * 0.82, a.y + dy * 0.82, a.z + dz * 0.72 - dip * 0.4),
    c,
  ];
  b.parts.push(tagged("arms", tubePart(pts, r, vec3(0, 0, 0), mat, { radii: [r * 1.25, r * 1.1, r, r * 0.9, r], radialSegments: 7, tubularSegments: 16 })));
}

export function addTassel(b: ItemBuild, x: number, y: number, topZ: number, r: number, len: number, mat: MaterialRef, piece: "globes" | "crystal" = "globes") {
  const headH = Math.min(len * 0.24, r * 2.2);
  // Tagged the shade it hangs from (its finish), but no part of its shell: the shell pass leaves it as built.
  b.parts.push({ ...tagged(piece, sphere(r * 0.85, vec3(x, y, topZ - headH * 0.5), mat, 8)), notShell: true });
  b.parts.push({ ...tagged(piece, cyl(r * 1.35, len - headH, vec3(x, y, topZ - len), mat, r * 0.7, 10)), notShell: true });
}
