// Bespoke 3D builders for Sami Chandelier's architectural pendants & chandeliers (LampSpec.form).
// Pure: zero Three.js, zero React. Every part grows UP from z = 0 (underside) to z = h (top)
// in body frame millimetres, with optional chain rising from h to h + chainMm.
import { renaissanceBasket } from "./renaissance";
import type { Point } from "@/lib/studio/hall";
import type { ItemBuild } from "./collect";
import type { ItemContext } from "./item-context";
import { bulbThrough, ENVELOPE, clothMaterial, crystalMaterial, emissiveMaterial, foliageMaterial, materialRefOf, metalMaterial } from "./materials";
import { rod } from "./cage";
import { addBulb } from "./bulbs";
import { barDrop, octagonBead, prismDrop } from "./gems";
import { curtain, curtainAlong, curved, leaded, prismTiers, strands, studded } from "./crystal-skin";
import { type MaterialRef, type Part, type Vec3, tagged, vec3 } from "./types";

const rad = (d: number) => (d * Math.PI) / 180;
const polar = (r: number, d: number): Point => ({ x: r * Math.cos(rad(d)), y: r * Math.sin(rad(d)) });
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const box = (w: number, d: number, h: number, at: Vec3, material?: MaterialRef, rotDeg?: number): Part => {
  const p: Part = { shape: "box", w, d, h, at };
  if (material) p.material = material;
  if (rotDeg) p.rotDeg = rotDeg;
  return p;
};
const cyl = (rBottom: number, h: number, at: Vec3, material?: MaterialRef, rTop = rBottom, segments = 16): Part => ({
  shape: "cylinder",
  rTop,
  rBottom,
  h: Math.max(1, h),
  at,
  segments,
  ...(material ? { material } : {}),
});
const sphere = (r: number, at: Vec3, material?: MaterialRef, segments = 12): Part => ({
  shape: "sphere",
  r: Math.max(1, r),
  at,
  segments,
  ...(material ? { material } : {}),
});
const torus = (r: number, tubeR: number, at: Vec3, material?: MaterialRef, opts?: { segments?: number; tiltDeg?: number; rotDeg?: number }): Part => ({
  shape: "torus",
  r: Math.max(2, r),
  tube: Math.max(1, tubeR),
  at,
  ...(material ? { material } : {}),
  ...opts,
});
const lathe = (profile: { r: number; z: number }[], at: Vec3, material?: MaterialRef, opts?: { segments?: number; faceted?: boolean; phiStartDeg?: number; scaleY?: number; relief?: Extract<Part, { shape: "lathe" }>["relief"] }): Part => ({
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
const tubePart = (points: Vec3[], r: number, at: Vec3 = vec3(0, 0, 0), material?: MaterialRef, opts?: { radii?: number[]; radialSegments?: number; tubularSegments?: number; closed?: boolean; rotDeg?: number }): Part => ({
  shape: "tube",
  points,
  r: Math.max(1, r),
  at,
  ...(material ? { material } : {}),
  ...opts,
});

const CRYSTAL: MaterialRef = crystalMaterial();
const WARM_GLOW: MaterialRef = { colour: "#ffd99c", kind: "emissive", opacity: 0.88 };
const FILAMENT: MaterialRef = { colour: "#ffb347", kind: "emissive" };
const BULB_GLASS: MaterialRef = { colour: "#f6ead2", kind: "glass", opacity: 0.28 };
const CLEAR_GLASS: MaterialRef = { colour: "#eef5fa", kind: "glass", opacity: 0.22 };
const OPAL_GLASS: MaterialRef = { colour: "#f6f2e8", kind: "gloss", opacity: 0.94 };
const GOLD_M: MaterialRef = metalMaterial("#c9a24a");
const BRASS_M: MaterialRef = metalMaterial("#c49d4b");
const BRONZE_M: MaterialRef = metalMaterial("#5c442c");
const BLACK_M: MaterialRef = metalMaterial("#1e1e20");
const CHROME_M: MaterialRef = metalMaterial("#d0d5dc");
const WHITE_M: MaterialRef = { colour: "#f4f2ee", kind: "gloss" };
const COPPER_M: MaterialRef = metalMaterial("#b86b3a");
/** The row's own frame where it is a metal, else the form's: a bespoke form that hard-coded its metal
 *  turned a gold row chrome (091) or black (151) — fix cycle 2 R1. */
const frameMetalOr = (frame: MaterialRef, fallback: MaterialRef): MaterialRef => (frame.kind === "metal" ? frame : fallback);

const EDISON_PROF = curved([
  { r: 0.05, z: 0 },
  { r: 0.65, z: 0.1 },
  { r: 1, z: 0.36 },
  { r: 0.85, z: 0.62 },
  { r: 0.42, z: 0.86 },
  { r: 0.34, z: 1 },
], 3);

function addChain(b: ItemBuild, topZ: number, chainMm: number | undefined, mat: MaterialRef, r = 6) {
  if (!chainMm || chainMm <= 0) return;
  b.parts.push(tagged("chain", cyl(r, chainMm, vec3(0, 0, topZ), mat, r, 8)));
}

/** What a closed shade hangs by: a turned brass cap from `z0`, a ring in it, and the first link of its chain, up to `topZ`. */
function hangerCap(b: ItemBuild, z0: number, topZ: number, r: number, mat: MaterialRef) {
  const h = Math.max(12, topZ - z0);
  const c = h * 0.52;
  b.parts.push(tagged("frame", lathe([{ r, z: 0 }, { r: r * 1.04, z: c * 0.12 }, { r: r * 0.98, z: c * 0.26 }, { r: r * 0.6, z: c * 0.42 }, { r: r * 0.36, z: c * 0.62 }, { r: r * 0.4, z: c * 0.7 }, { r: r * 0.4, z: c * 0.84 }, { r: r * 0.16, z: c * 0.92 }, { r: 2, z: c }], vec3(0, 0, z0), mat, { segments: 32 })));
  const link = (h - c * 0.94) / 3.4;
  for (let i = 0; i < 2; i++) b.parts.push(tagged("frame", torus(link * 0.95, Math.max(1.4, link * 0.18), vec3(0, 0, z0 + c * 0.94 + link * (0.95 + i * 1.5)), mat, { segments: 20, tiltDeg: 90, rotDeg: i * 90 })));
}

/** A socket and its bulb hanging from `topZ`: a globe bulb, or an Edison teardrop — the bulb itself is
 *  ./bulbs.ts addBulb's (a thin wrapper since Track G round G0, which builds it exactly as before). */
function addEdisonBulb(b: ItemBuild, x: number, y: number, topZ: number, br: number, sockM: MaterialRef = BLACK_M, globe = false) {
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
        envelope: tagged("bulb", sphere(br, vec3(x, y, cz), { colour: "#f5d79c", kind: "glass", opacity: 0.36 }, 16)),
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
        filament: tagged("bulb", cyl(2.6, bh * 0.5, vec3(x, y, z0 + bh * 0.25), FILAMENT, 2.6, 6)),
        emitter: { at: vec3(x, y, z0 + bh * 0.45), radiusMm: br * 2, colour: ENVELOPE.bulb, strength: 0.8 },
      },
    });
  }
}

function addCandle(b: ItemBuild, x: number, y: number, zBase: number, r: number, sleeveH: number, sleeveM: MaterialRef, cupM: MaterialRef) {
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

function addScrollArm(b: ItemBuild, a: Vec3, c: Vec3, r: number, dip: number, mat: MaterialRef) {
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

function addTassel(b: ItemBuild, x: number, y: number, topZ: number, r: number, len: number, mat: MaterialRef, piece: "globes" | "crystal" = "globes") {
  const headH = Math.min(len * 0.24, r * 2.2);
  // Tagged the shade it hangs from (its finish), but no part of its shell: the shell pass leaves it as built.
  b.parts.push({ ...tagged(piece, sphere(r * 0.85, vec3(x, y, topZ - headH * 0.5), mat, 8)), notShell: true });
  b.parts.push({ ...tagged(piece, cyl(r * 1.35, len - headH, vec3(x, y, topZ - len), mat, r * 0.7, 10)), notShell: true });
}

function addVictorianHead(b: ItemBuild, cx: number, cy: number, z0: number, R: number, H: number, frameM: MaterialRef) {
  const tailH = H * 0.22;
  const trayH = H * 0.08;
  const glassH = H * 0.44;
  const roofH = H * 0.18;
  const finH = H * 0.08;
  const trayZ = z0 + tailH;
  const glassZ = trayZ + trayH;
  const roofZ = glassZ + glassH;
  // Ornamental tail
  b.parts.push(tagged("frame", lathe([{ r: 2, z: 0 }, { r: R * 0.18, z: tailH * 0.4 }, { r: R * 0.1, z: tailH * 0.7 }, { r: R * 0.42, z: tailH }], vec3(cx, cy, z0), frameM, { segments: 14 })));
  // Carved bottom tray
  b.parts.push(tagged("frame", lathe([{ r: R * 0.45, z: 0 }, { r: R * 0.96, z: trayH * 0.55 }, { r: R * 0.88, z: trayH }], vec3(cx, cy, trayZ), frameM, { segments: 18 })));
  // Curved clear glass barrel + 6 vertical ribs
  b.parts.push(tagged("globes", lathe([{ r: R * 0.72, z: 0 }, { r: R * 0.86, z: glassH * 0.45 }, { r: R * 0.88, z: glassH * 0.85 }, { r: R * 0.78, z: glassH }], vec3(cx, cy, glassZ), CLEAR_GLASS, { segments: 24 })));
  const wire = Math.max(4, R * 0.045);
  for (let i = 0; i < 6; i++) {
    const a = rad(i * 60);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    b.parts.push(tagged("frame", tubePart([vec3(cx + R * 0.75 * ca, cy + R * 0.75 * sa, glassZ), vec3(cx + R * 0.92 * ca, cy + R * 0.92 * sa, glassZ + glassH * 0.5), vec3(cx + R * 0.84 * ca, cy + R * 0.84 * sa, roofZ)], wire, vec3(0, 0, 0), frameM, { radialSegments: 6, tubularSegments: 10 })));
  }
  addEdisonBulb(b, cx, cy, roofZ - 10, clamp(R * 0.28, 22, 42), frameM, false);
  // Ribbed domed cap + finial
  b.parts.push(tagged("frame", lathe([{ r: R * 1.04, z: 0 }, { r: R * 0.95, z: roofH * 0.25 }, { r: R * 0.62, z: roofH * 0.72 }, { r: R * 0.24, z: roofH }], vec3(cx, cy, roofZ), frameM, { segments: 18, relief: { kind: "ribbed", count: 12, depthMm: 4 } })));
  b.parts.push(tagged("frame", lathe([{ r: R * 0.2, z: 0 }, { r: R * 0.14, z: finH * 0.5 }, { r: 3, z: finH }], vec3(cx, cy, roofZ + roofH), frameM, { segments: 12 })));
}

/** A red-deer antler's proportions, as fractions of its main-beam length L (15774, wave 2 round 3
 *  2026-12-29, Ravid: "take real measurements of real deer antlers"). Measured means of prime-age stags,
 *  UCLM farm herd (Animals 2025, 15(9), 1303, Table 2): beam 86.3 cm, burr circumference 23.7 cm, lower
 *  beam 14.5 cm, upper beam 13.9 cm, brow tine 29.2 cm, trez (third) tine 29.2 cm, 13.2 points a pair —
 *  so about six an antler (brow, bez, trez, royal, surroyal and the beam's own tip). The bez, royal and
 *  surroyal lengths and where each tine leaves the beam are not in that table: read from the red deer's
 *  usual form (the bez just above the brow and shorter than it, the trez near mid-beam, two crown points
 *  near the top). */
const ANTLER = {
  burrR: 23.7 / 86.3 / (2 * Math.PI),
  lowR: 14.5 / 86.3 / (2 * Math.PI),
  upR: 13.9 / 86.3 / (2 * Math.PI),
  // [where on the beam (0 burr … 1 tip), length / L, how far it leans out along the beam]
  tines: [
    [0.06, 29.2 / 86.3, 0.42], // brow — measured
    [0.13, 0.22, 0.3], // bez — shorter than the brow
    [0.42, 29.2 / 86.3, 0.3], // trez — measured
    [0.7, 0.24, 0.26], // royal
    [0.84, 0.18, 0.22], // surroyal
  ] as [number, number, number][],
};

/** One antler of the ארמאני chandelier (15774), built to ANTLER's real proportions at beam length `len`:
 *  lying on its side, its beam leaves the hub almost level (`climb` its first slope: below 0 it sags a
 *  little first) and turns UP in its last third (`curl`); the burr a ring of knobs at its foot, the beam
 *  hardly thinner from the bez to the crown, then tapering to its pale tip; five tines standing up off its
 *  back, leaning out along it, their last third pale. Returns the seat for a candle: the beam's back
 *  between the bez and the trez. */
function antlerBeam(b: ItemBuild, origin: Vec3, yawDeg: number, len: number, climb: number, curl: number, mat: MaterialRef, tipMat: MaterialRef, seed: number): Vec3 {
  const yr = rad(yawDeg);
  const fx = Math.cos(yr);
  const fy = Math.sin(yr);
  const sx = -fy;
  const sy = fx;
  const side = seed % 2 === 0 ? 1 : -1;
  const at = (t: number): Vec3 => {
    const out = len * t * (1 - 0.22 * t * t);
    const sweep = side * Math.sin(t * Math.PI) * len * 0.08;
    const rise = len * (climb * t + curl * t * t * t);
    return vec3(origin.x + fx * out + sx * sweep, origin.y + fy * out + sy * sweep, origin.z + rise);
  };
  const burrR = len * ANTLER.burrR;
  const lowR = len * ANTLER.lowR;
  const upR = len * ANTLER.upR;
  // The coronet flares to the burr; lower to upper beam all but even; past the crown it tapers to a point.
  const rAt = (t: number) => (t < 0.1 ? burrR * 0.8 + (lowR - burrR * 0.8) * (t / 0.1) : t < 0.75 ? lowR + (upR - lowR) * ((t - 0.1) / 0.65) : Math.max(2, upR * (1 - 0.8 * ((t - 0.75) / 0.25))));
  const N = 16;
  const cut = 14;
  const pts = Array.from({ length: N + 1 }, (_, i) => at(i / N));
  b.parts.push(tagged("arms", tubePart(pts.slice(0, cut + 1), rAt(0), vec3(0, 0, 0), mat, { radii: pts.slice(0, cut + 1).map((_, i) => rAt(i / N)), radialSegments: 8, tubularSegments: 28 })));
  b.parts.push(tagged("arms", tubePart(pts.slice(cut), rAt(cut / N), vec3(0, 0, 0), tipMat, { radii: pts.slice(cut).map((_, i) => (cut + i === N ? 2 : rAt((cut + i) / N))), radialSegments: 8, tubularSegments: 6 })));
  // The burr: a ring of knobs round the beam's foot, out to the burr's measured girth.
  const foot = at(0.015);
  const knobR = Math.max(3, (burrR - lowR) * 0.9);
  for (let k = 0; k < 8; k++) {
    const a = rad(k * 45 + seed * 17);
    const d = burrR - knobR * 0.6;
    b.parts.push(tagged("arms", sphere(knobR, vec3(foot.x + Math.cos(a) * sx * d, foot.y + Math.cos(a) * sy * d, foot.z + Math.sin(a) * d), mat, 6)));
  }
  // The five tines, up off the beam's back, alternating a little to either side, curving up at the end.
  ANTLER.tines.forEach(([t, tl, lean], k) => {
    const p0 = at(t);
    const tr = rAt(t) * 0.75;
    const L = len * tl;
    const s = k % 2 === 0 ? 1 : -1;
    const dir = (u: number, v: number, w: number) => vec3(p0.x + (fx * u + sx * s * side * v) * L, p0.y + (fy * u + sy * s * side * v) * L, p0.z + w * L);
    const tp = [vec3(p0.x, p0.y, p0.z + tr * 0.4), dir(lean * 0.35, 0.04, 0.24), dir(lean * 0.7, 0.08, 0.5), dir(lean * 0.92, 0.11, 0.75), dir(lean, 0.13, 0.97)];
    b.parts.push(tagged("arms", tubePart(tp.slice(0, 4), tr, vec3(0, 0, 0), mat, { radii: [tr, tr * 0.78, tr * 0.56, tr * 0.4], radialSegments: 6, tubularSegments: 10 })));
    b.parts.push(tagged("arms", tubePart(tp.slice(2), tr * 0.56, vec3(0, 0, 0), tipMat, { radii: [tr * 0.54, tr * 0.4, 1.5], radialSegments: 6, tubularSegments: 6 })));
  });
  const seat = at(0.28);
  return vec3(seat.x, seat.y, seat.z + rAt(0.28) * 0.7);
}

function addHolophane(b: ItemBuild, cx: number, cy: number, cz: number, r: number, metalM: MaterialRef, beltM: MaterialRef) {
  // Pressed prisms: fine rings all the way up the glass, their light in the glass itself — a clear wall with a
  // ball in it reads as a fish bowl (2026-12-31).
  const steps = 72;
  const prof: { r: number; z: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI;
    const rib = i > 3 && i < steps - 3 ? (i % 2 === 0 ? 1.012 : 0.988) : 1;
    prof.push({ r: Math.max(1.5, r * Math.cos(a) * rib), z: r * (1 + Math.sin(a)) });
  }
  b.parts.push(tagged("globes", lathe(prof, vec3(cx, cy, cz - r), { colour: "#ffe9c8", kind: "glass", opacity: 0.5 }, { segments: 40 })));
  b.parts.push(tagged("bulb", sphere(r * 0.86, vec3(cx, cy, cz), { colour: "#ffc887", kind: "emissive", opacity: 0.22 }, 24)));
  b.parts.push(tagged("bulb", sphere(r * 0.2, vec3(cx, cy, cz), WARM_GLOW, 16)));
  b.emitters.push({ at: vec3(cx, cy, cz), radiusMm: r * 1.4, colour: ENVELOPE.bulb, strength: 1 });
  const bh = Math.max(16, r * 0.16);
  b.parts.push(tagged("frame", cyl(r * 1.04, bh, vec3(cx, cy, cz - bh / 2), beltM, r * 1.04, 32)));
  b.parts.push(tagged("frame", torus(r * 1.045, Math.max(3, r * 0.03), vec3(cx, cy, cz + bh / 2), beltM, { segments: 32 })));
  b.parts.push(tagged("frame", torus(r * 1.045, Math.max(3, r * 0.03), vec3(cx, cy, cz - bh / 2), beltM, { segments: 32 })));
  b.parts.push(tagged("crown", lathe([{ r: r * 0.44, z: 0 }, { r: r * 0.48, z: r * 0.14 }, { r: r * 0.28, z: r * 0.28 }, { r: r * 0.14, z: r * 0.44 }], vec3(cx, cy, cz + r * 0.9), metalM, { segments: 20 })));
  b.parts.push(tagged("frame", lathe([{ r: 2, z: 0 }, { r: r * 0.11, z: r * 0.16 }, { r: r * 0.06, z: r * 0.26 }, { r: r * 0.26, z: r * 0.36 }], vec3(cx, cy, cz - r * 1.34), metalM, { segments: 16 })));
}

/** Build a bespoke Sami chandelier/pendant form (`ctx.lamp.form`). Returns null if not handled here. */
export function buildSamiPendant(ctx: ItemContext, frame: MaterialRef): ItemBuild | null {
  const spec = ctx.lamp;
  if (!spec?.form) return null;
  const W = Math.max(60, ctx.widthMm);
  const D = Math.max(60, ctx.depthMm);
  const R = Math.max(40, Math.min(W, D) / 2);
  const H = ctx.heightMm > 0 ? ctx.heightMm : 600;
  const variant = spec.variant ?? "";
  const accent = spec.accentColour;
  const b: ItemBuild = { parts: [], material: frame, instanced: [], emitters: [] };
  const tone = ctx.tone || "#ede3cf";
  const topWithChain = H + (ctx.chainMm && ctx.chainMm > 0 ? ctx.chainMm : 0);

  switch (spec.form) {
    case "barrel-vault": {
      // 45785 BARELLA — 1.5m natural linen half-cylinder barrel vault with dark piped ribs, its cloth CUT IN
      // LOBES under every panel, and long rust-brown fringe hung from the lobes. Wave 2 2026-12-28 (Ravid:
      // "the texture and the waves cut at the bottom"), measured on the photo: eight panels along each long
      // side between the nine ribs and four round each end, each panel's cloth ending in a round lobe about a
      // third of the panel's width deep; the fringe hangs from the lobed edge, so its hem is the same waves,
      // REAL fringe (FringePattern, as 053's) with the photo's golden ends over its last few centimetres;
      // the vault over the points about a third of the height.
      const L = Math.max(W, D);
      const dep = Math.min(W, D);
      const halfL = L / 2;
      const halfD = dep / 2;
      const xr = halfL * 0.82;
      const panelW = (2 * xr) / 8;
      const lobeD = clamp(panelW * 0.34, 20, 80);
      const fringeLen = clamp(spec.fringe?.lengthMm ?? H * 0.54, 60, H * 0.58);
      // The lobes' points (where two lobes meet, at a rib's foot) and the vault's spring line.
      const zc = fringeLen + lobeD;
      const fringeH = zc;
      const vaultH = Math.max(60, H - zc);
      const linenM: MaterialRef = { ...clothMaterial("#dccab2"), twoSided: true };
      const pipeM = clothMaterial("#3a2418");
      const fringeCol = spec.fringe?.colour ?? "#5a2a1c";
      const fringeM: MaterialRef = { colour: fringeCol, kind: "lit", twoSided: true, pattern: { kind: "fringe", lengthMm: Math.round(fringeLen), tip: { mm: 28, colour: "#c9a46e" } } };
      // Half-cylinder vaulted shell using a smooth 2D grid sheet with rounded ends
      const uN = 20;
      const vN = 12;
      const rows: Vec3[][] = [];
      for (let v = 0; v <= vN; v++) {
        const theta = (v / vN) * Math.PI; // 0..pi across width
        const ry = Math.cos(theta) * halfD;
        const rz = fringeH + Math.sin(theta) * vaultH;
        const row: Vec3[] = [];
        for (let u = 0; u <= uN; u++) {
          const sU = (u / uN) * 2 - 1; // -1..1 along length
          const endCap = Math.abs(sU) > 0.8 ? Math.sqrt(Math.max(0.04, 1 - ((Math.abs(sU) - 0.8) / 0.2) ** 2)) : 1;
          row.push(vec3(sU * halfL, ry * endCap, fringeH + (rz - fringeH) * Math.pow(endCap, 0.5)));
        }
        rows.push(row);
      }
      b.parts.push(tagged("globes", { shape: "sheet", rows, at: vec3(0, 0, 0), material: linenM }));
      // Dark piped arches along the vault (9 ribs), each landing on the point between two lobes
      for (let i = 0; i <= 8; i++) {
        const x = -xr + i * panelW;
        const archPts: Vec3[] = [];
        for (let k = 0; k <= 10; k++) {
          const a = (k / 10) * Math.PI;
          archPts.push(vec3(x, Math.cos(a) * (halfD + 4), fringeH + Math.sin(a) * (vaultH + 4)));
        }
        b.parts.push(tagged("frame", tubePart(archPts, 5, vec3(0, 0, 0), pipeM, { radialSegments: 5, tubularSegments: 12 })));
      }
      // The hem, run by run: a long side (8 lobes), an end round the end's curve (4), the other long
      // side (8), the other end (4) — each run its own ribbon so every lobe's point falls on a rib.
      const endArc = (sx: number): Point[] => Array.from({ length: 25 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 24) * Math.PI;
        return { x: sx * (xr + Math.cos(a) * (halfL - xr)), y: sx * Math.sin(a) * halfD };
      });
      const side = (sy: number): Point[] => Array.from({ length: 33 }, (_, i) => ({ x: -sy * xr + sy * (i / 32) * 2 * xr, y: -sy * halfD }));
      const runs: [Point[], number][] = [[side(1), 8], [endArc(1), 4], [side(-1), 8], [endArc(-1), 4]];
      for (const [path, count] of runs) {
        // The cloth's lobes (level top, cut hem) just under the vault's edge, the fringe hung from them.
        b.parts.push(tagged("globes", { shape: "ribbon", path, h: 8, at: vec3(0, 0, zc - 2), scallop: { count, depthMm: lobeD, level: true }, material: linenM }));
        b.parts.push(tagged("globes", { shape: "ribbon", path, h: Math.round(fringeLen), at: vec3(0, 0, lobeD), pleatMm: 14, amplitudeMm: 5, scallop: { count, depthMm: lobeD }, material: fringeM }));
        // The piping along the lobed edge
        const n = count * 8;
        let total = 0;
        const along = [0];
        for (let i = 1; i < path.length; i++) along.push((total += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y)));
        const at = (d: number): Point => {
          let k = 1;
          while (k < along.length - 1 && along[k] < d) k++;
          const t = (d - along[k - 1]) / Math.max(1e-6, along[k] - along[k - 1]);
          return { x: path[k - 1].x + (path[k].x - path[k - 1].x) * t, y: path[k - 1].y + (path[k].y - path[k - 1].y) * t };
        };
        const edge: Vec3[] = [];
        for (let i = 0; i <= n; i++) {
          const p = at((i / n) * total);
          edge.push(vec3(p.x * 1.004, p.y * 1.01, zc - lobeD * Math.abs(Math.sin((i / n) * Math.PI * count))));
        }
        b.parts.push(tagged("frame", tubePart(edge, 4, vec3(0, 0, 0), pipeM, { radialSegments: 5, tubularSegments: n })));
      }
      // Warm glow inside & 2 suspension ropes
      for (const sx of [-halfL * 0.42, 0, halfL * 0.42]) {
        b.parts.push(tagged("bulb", sphere(36, vec3(sx, 0, fringeH + vaultH * 0.35), WARM_GLOW, 8)));
        b.emitters.push({ at: vec3(sx, 0, fringeH + vaultH * 0.3), radiusMm: halfD * 1.1, colour: ENVELOPE.bulb, strength: 0.9 });
      }
      for (const sx of [-halfL * 0.5, halfL * 0.5]) {
        b.parts.push(tagged("chain", cyl(5, Math.max(120, topWithChain - H), vec3(sx, 0, H - 10), clothMaterial("#8a6e4b"), 5, 8)));
      }
      return b;
    }

    case "bamboo-canoe": {
      // 34968 סירת במבוק — 2.2m crescent woven bamboo canoe hull + dark bound rims + 4 angled bamboo poles sweeping up from both ends
      const L = Math.max(W, D);
      const dep = Math.min(W, D);
      const halfL = L / 2;
      const halfD = dep / 2;
      const hullM = materialRefOf("rattan", "#b98a4c");
      const poleM = materialRefOf("wood", "#9c7038");
      const bindM = clothMaterial("#243658");
      const redBindM = clothMaterial("#9e2b2b");
      // Crescent canoe hull sheet (low in centre z=0, sweeping up at ends to z=H*0.82)
      const uN = 22;
      const vN = 10;
      const rows: Vec3[][] = [];
      for (let v = 0; v <= vN; v++) {
        const tv = (v / vN) * 2 - 1; // -1..1 across beam
        const row: Vec3[] = [];
        for (let u = 0; u <= uN; u++) {
          const s = (u / uN) * 2 - 1; // -1..1 bow to stern
          const beam = Math.max(0.08, 1 - s * s * 0.92);
          const rocker = s * s * H * 0.8;
          const keel = tv * tv * H * 0.44 * beam;
          row.push(vec3(s * halfL * 0.88, tv * halfD * beam, rocker + keel));
        }
        rows.push(row);
      }
      b.parts.push(tagged("globes", { shape: "sheet", rows, at: vec3(0, 0, 0), material: { ...hullM, twoSided: true } }));
      // Thick gunwale rims along both sides with dark blue & red binding wraps
      for (const side of [-1, 1]) {
        const rimPts: Vec3[] = [];
        for (let u = 0; u <= 16; u++) {
          const s = (u / 16) * 2 - 1;
          const beam = Math.max(0.08, 1 - s * s * 0.92);
          rimPts.push(vec3(s * halfL * 0.88, side * halfD * beam, s * s * H * 0.8 + H * 0.44 * beam));
        }
        b.parts.push(tagged("frame", tubePart(rimPts, 14, vec3(0, 0, 0), poleM, { radialSegments: 8, tubularSegments: 24 })));
      }
      // 2 thick bamboo poles sweeping diagonally up from each end
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          b.parts.push(
            tagged(
              "frame",
              tubePart(
                [vec3(sx * halfL * 0.62, sy * halfD * 0.42, H * 0.48), vec3(sx * halfL * 0.88, sy * halfD * 0.2, H * 0.82), vec3(sx * halfL * 1.12, sy * halfD * 0.14, H * 1.15)],
                22,
                vec3(0, 0, 0),
                poleM,
                { radialSegments: 10, tubularSegments: 12 },
              ),
            ),
          );
        }
        // Coloured binding collars at bow & stern
        b.parts.push(tagged("frame", torus(halfD * 0.28, 12, vec3(sx * halfL * 0.78, 0, H * 0.72), bindM, { segments: 16, tiltDeg: 75 })));
        b.parts.push(tagged("frame", torus(halfD * 0.24, 10, vec3(sx * halfL * 0.85, 0, H * 0.8), redBindM, { segments: 16, tiltDeg: 75 })));
      }
      // Internal glowing Edison bulbs nestled in hull
      for (const bx of [-halfL * 0.32, 0, halfL * 0.32]) addEdisonBulb(b, bx, 0, H * 0.42, 34, BLACK_M, true);
      addChain(b, H * 0.9, ctx.chainMm, poleM, 5);
      return b;
    }

    case "rect-fabric-box": {
      // 15763 1.8m glowing rect fabric box / 15678 2m square fabric box / 16905 duet cubes / 34979 CUBE 2-tier / 46341 BECELINO 3-tier hex
      const glowWallM: MaterialRef = { colour: variant === "duet" ? "#f2dce0" : "#f7efe0", kind: "lit" };
      const diffM: MaterialRef = { colour: "#fff3db", kind: "emissive", opacity: 0.95 };
      const trimM = metalMaterial(spec.trim ?? "#2a2420");
      if (variant === "duet") {
        // Two side-by-side glowing linen cubes along X (W=1100, D=500, H=500)
        const cw = Math.min(W * 0.46, D);
        const gap = W * 0.04;
        for (const sx of [-1, 1]) {
          const cx = sx * (cw / 2 + gap / 2);
          // A closed lit cube: no diffuser inside it — under opaque `lit` walls it could never be seen (PR #96
          // review); the default box keeps its own, the open bottom it is seen through.
          b.parts.push(tagged("globes", box(cw, cw, H * 0.88, vec3(cx, 0, 0), glowWallM)));
          b.parts.push(tagged("chain", cyl(3, Math.max(80, topWithChain - H * 0.88), vec3(cx, 0, H * 0.88), BRASS_M, 3, 6)));
          b.emitters.push({ at: vec3(cx, 0, H * 0.4), radiusMm: cw * 0.7, colour: ENVELOPE.bulb, strength: 1 });
        }
        return b;
      }
      if (variant === "cube-2tier") {
        // 34979 CUBE — Large glowing square fabric box over much shorter narrower square box + dark horizontal bands
        const topH = H * 0.68;
        const botH = H * 0.24;
        const botW = W * 0.56;
        const topZ = botH + H * 0.04;
        b.parts.push(tagged("globes", box(W, D, topH, vec3(0, 0, topZ), glowWallM)));
        b.parts.push(tagged("frame", box(W + 6, D + 6, 26, vec3(0, 0, topZ + 12), trimM)));
        b.parts.push(tagged("frame", box(W + 6, D + 6, 18, vec3(0, 0, topZ + 58), trimM)));
        b.parts.push(tagged("globes", box(botW, botW, botH, vec3(0, 0, 0), glowWallM)));
        b.parts.push(tagged("frame", box(botW + 6, botW + 6, 18, vec3(0, 0, 8), trimM)));
        b.parts.push(tagged("frame", box(botW + 6, botW + 6, 16, vec3(0, 0, botH * 0.52), trimM)));
        b.parts.push(tagged("chain", cyl(8, Math.max(80, topWithChain - (topZ + topH)), vec3(0, 0, topZ + topH), BRASS_M, 8, 10)));
        b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: W * 0.65, colour: ENVELOPE.bulb, strength: 1.3 });
        return b;
      }
      if (variant === "becelino") {
        // 46341 BECELINO — 3 stacked hexagonal linen lanterns (small, wide, small) outlined in crisp dark frames
        const tiers: [number, number, number][] = [
          [R * 0.64, 0, H * 0.28],
          [R, H * 0.28, H * 0.44],
          [R * 0.66, H * 0.72, H * 0.28],
        ];
        for (const [tr, tz, th] of tiers) {
          b.parts.push(tagged("globes", lathe([{ r: tr, z: 0 }, { r: tr, z: th }], vec3(0, 0, tz), glowWallM, { segments: 6, faceted: true, phiStartDeg: 30 })));
          b.parts.push(tagged("frame", torus(tr, 5, vec3(0, 0, tz), BLACK_M, { segments: 6 })));
          b.parts.push(tagged("frame", torus(tr, 5, vec3(0, 0, tz + th), BLACK_M, { segments: 6 })));
          for (let i = 0; i < 6; i++) {
            const p = polar(tr, i * 60 + 30);
            b.parts.push(tagged("frame", cyl(4.5, th, vec3(p.x, p.y, tz), BLACK_M, 4.5, 6)));
          }
        }
        b.parts.push(tagged("chain", cyl(6, Math.max(80, topWithChain - H), vec3(0, 0, H), BLACK_M, 6, 8)));
        b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
        return b;
      }
      // Default: 15763 1.8m rect fabric box OR 15678 2m square fabric box with vertical panel seams + glowing bottom diffuser
      const boxH = H * 0.92;
      const tWall = 18;
      // 4 walls + closed bottom diffuser panel + vertical panel seams
      b.parts.push(tagged("globes", box(W, tWall, boxH, vec3(0, D / 2 - tWall / 2, 0), glowWallM)));
      b.parts.push(tagged("globes", box(W, tWall, boxH, vec3(0, -D / 2 + tWall / 2, 0), glowWallM)));
      b.parts.push(tagged("globes", box(tWall, D, boxH, vec3(W / 2 - tWall / 2, 0, 0), glowWallM)));
      b.parts.push(tagged("globes", box(tWall, D, boxH, vec3(-W / 2 + tWall / 2, 0, 0), glowWallM)));
      b.parts.push(tagged("bulb", box(W - tWall, D - tWall, 14, vec3(0, 0, 8), diffM)));
      // Vertical seams on front/back faces
      const seamM = clothMaterial("#d8d0c0");
      const nX = W > 1400 ? 4 : 3;
      for (let i = 1; i < nX; i++) {
        const sx = -W / 2 + (i / nX) * W;
        b.parts.push(tagged("frame", box(4, 4, boxH, vec3(sx, D / 2 + 1, 0), seamM)));
        b.parts.push(tagged("frame", box(4, 4, boxH, vec3(sx, -D / 2 - 1, 0), seamM)));
      }
      // Thin hanging cables at corners
      for (const sx of [-W * 0.38, W * 0.38]) {
        for (const sy of [-D * 0.35, D * 0.35]) {
          b.parts.push(tagged("chain", cyl(2.5, Math.max(100, topWithChain - boxH), vec3(sx, sy, boxH), CHROME_M, 2.5, 6)));
        }
      }
      b.emitters.push({ at: vec3(0, 0, boxH * 0.4), radiusMm: Math.max(W, D) * 0.55, colour: ENVELOPE.bulb, strength: 1.4 });
      return b;
    }

    case "wood-birdcage": {
      // 34969 BIRD — Square tapering wooden birdcage: 4 flared brown wood posts, heavy base tray, mid rail, dense black vertical bars, turned wood finial
      const woodM = materialRefOf("wood", "#7e5534");
      const botHalf = W * 0.48;
      const topHalf = W * 0.34;
      const trayH = H * 0.14;
      const cageH = H * 0.64;
      const topZ = trayH + cageH;
      // Heavy stepped wooden base tray
      b.parts.push(tagged("frame", box(botHalf * 2.08, botHalf * 2.08, trayH * 0.45, vec3(0, 0, 0), woodM)));
      b.parts.push(tagged("frame", box(botHalf * 1.92, botHalf * 1.92, trayH * 0.65, vec3(0, 0, trayH * 0.45), woodM)));
      // 4 flared corner wood posts + mid wooden rail + top wooden square frame
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          b.parts.push(tagged("frame", rod(vec3(sx * botHalf, sy * botHalf, trayH * 0.5), vec3(sx * topHalf, sy * topHalf, topZ), 13, woodM, 6)));
        }
      }
      const midHalf = (botHalf + topHalf) * 0.5;
      const midZ = trayH + cageH * 0.5;
      for (const side of [-1, 1]) {
        b.parts.push(tagged("frame", box(midHalf * 2.04, 18, 22, vec3(0, side * midHalf, midZ - 11), woodM)));
        b.parts.push(tagged("frame", box(18, midHalf * 2.04, 22, vec3(side * midHalf, 0, midZ - 11), woodM)));
        b.parts.push(tagged("frame", box(topHalf * 2.08, 24, 26, vec3(0, side * topHalf, topZ - 12), woodM)));
        b.parts.push(tagged("frame", box(24, topHalf * 2.08, 26, vec3(side * topHalf, 0, topZ - 12), woodM)));
      }
      // Dense thin black vertical bars on all 4 faces (13 per face)
      for (let i = 1; i <= 13; i++) {
        const t = -1 + (i / 14) * 2;
        for (const side of [-1, 1]) {
          b.parts.push(tagged("globes", rod(vec3(t * botHalf * 0.92, side * botHalf * 0.95, trayH), vec3(t * topHalf * 0.92, side * topHalf * 0.95, topZ), 2.5, BLACK_M, 5)));
          b.parts.push(tagged("globes", rod(vec3(side * botHalf * 0.95, t * botHalf * 0.92, trayH), vec3(side * topHalf * 0.95, t * topHalf * 0.92, topZ), 2.5, BLACK_M, 5)));
        }
      }
      // Pyramid roof cap + turned wooden finial knob
      b.parts.push(tagged("frame", lathe([{ r: topHalf * 1.38, z: 0 }, { r: topHalf * 0.5, z: H * 0.1 }], vec3(0, 0, topZ + 10), woodM, { segments: 4, faceted: true, phiStartDeg: 45 })));
      b.parts.push(tagged("crown", lathe([{ r: 22, z: 0 }, { r: 34, z: H * 0.04 }, { r: 16, z: H * 0.08 }, { r: 24, z: H * 0.11 }, { r: 4, z: H * 0.16 }], vec3(0, 0, topZ + H * 0.1), woodM, { segments: 14 })));
      addEdisonBulb(b, 0, 0, topZ - 18, 34, BLACK_M, true);
      addChain(b, H, ctx.chainMm, BLACK_M, 5);
      return b;
    }

    case "lotus-petals": {
      // 46347 FLORIST — Two layers of pointed almond woven cane/raffia lotus petals with darker rattan-bound rims + brass rod & canopy
      const caneM = materialRefOf("rattan", "#d4b47c");
      const rimM = materialRefOf("rattan", "#8c5c30");
      const hubZ = H * 0.56;
      const addPetalLayer = (count: number, len: number, width: number, liftDeg: number, droopDeg: number, zOff: number, phaseDeg: number) => {
        for (let i = 0; i < count; i++) {
          const degA = i * (360 / count) + phaseDeg;
          const a = rad(degA);
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const px = -sa;
          const py = ca;
          const rows: Vec3[][] = [];
          const uN = 8;
          const vN = 4;
          const leftRim: Vec3[] = [];
          const rightRim: Vec3[] = [];
          for (let u = 0; u <= uN; u++) {
            const t = u / uN;
            const span = Math.sin(t * Math.PI) * (width / 2) * (1 - 0.18 * t);
            const rDist = 35 + t * len;
            const zCur = hubZ + zOff + Math.sin(rad(liftDeg)) * t * len - Math.pow(t, 2.2) * Math.sin(rad(droopDeg)) * len;
            const row: Vec3[] = [];
            for (let v = 0; v <= vN; v++) {
              const tv = (v / vN) * 2 - 1;
              const cup = (1 - tv * tv) * 14 * Math.sin(t * Math.PI);
              const pt = vec3(ca * rDist + px * tv * span, sa * rDist + py * tv * span, zCur - cup);
              row.push(pt);
              if (v === 0) leftRim.push(pt);
              if (v === vN) rightRim.push(pt);
            }
            rows.push(row);
          }
          b.parts.push(tagged("globes", { shape: "sheet", rows, at: vec3(0, 0, 0), material: { ...caneM, twoSided: true } }));
          b.parts.push(tagged("frame", tubePart(leftRim, 5, vec3(0, 0, 0), rimM, { radialSegments: 5, tubularSegments: 10 })));
          b.parts.push(tagged("frame", tubePart(rightRim, 5, vec3(0, 0, 0), rimM, { radialSegments: 5, tubularSegments: 10 })));
        }
      };
      // Outer spreading petals (8) + inner cupping petals (8)
      addPetalLayer(8, R * 0.94, R * 0.44, 14, 34, 0, 0);
      addPetalLayer(8, R * 0.56, R * 0.28, 36, 18, 22, 22.5);
      // Center globe bulb + brass stem & canopy
      b.parts.push(tagged("bulb", sphere(clamp(R * 0.16, 45, 75), vec3(0, 0, hubZ - 35), WARM_GLOW, 16)));
      b.emitters.push({ at: vec3(0, 0, hubZ - 35), radiusMm: R * 0.65, colour: ENVELOPE.bulb, strength: 1.1 });
      b.parts.push(tagged("frame", cyl(8, Math.max(120, topWithChain - hubZ), vec3(0, 0, hubZ), BRASS_M, 8, 10)));
      b.parts.push(tagged("crown", cyl(65, 24, vec3(0, 0, topWithChain - 24), BRASS_M, 65, 20)));
      return b;
    }

    case "thai-scoop": {
      // 38267 THAI — Asymmetric open-sided bamboo winnowing dustpan scoop (95x50cm) with bound rim & bamboo arch handle + Edison globe
      const L = Math.max(W, D);
      const dep = Math.min(W, D);
      const halfL = L / 2;
      const halfD = dep / 2;
      const twillM = materialRefOf("rattan", "#c89d5b");
      const rimM = materialRefOf("wood", "#7c5228");
      const rows: Vec3[][] = [];
      const uN = 14;
      const vN = 10;
      const rimPts: Vec3[] = [];
      for (let u = 0; u <= uN; u++) {
        const s = u / uN; // 0 = open front lip (+x), 1 = rounded high back (-x)
        const x = halfL * (1 - 2 * s);
        const widthFrac = Math.sin(Math.pow(1 - s * 0.92, 0.75) * Math.PI * 0.5);
        const backLift = Math.pow(s, 1.8) * H * 0.45;
        const row: Vec3[] = [];
        for (let v = 0; v <= vN; v++) {
          const tv = (v / vN) * 2 - 1;
          const y = tv * halfD * Math.max(0.12, widthFrac);
          const dish = (1 - tv * tv) * H * 0.24 * (0.3 + 0.7 * s);
          const z = H * 0.28 + backLift - dish;
          row.push(vec3(x, y, z));
        }
        rows.push(row);
        rimPts.push(row[0]);
      }
      for (let u = uN; u >= 0; u--) rimPts.push(rows[u][vN]);
      b.parts.push(tagged("globes", { shape: "sheet", rows, at: vec3(0, 0, 0), material: { ...twillM, twoSided: true } }));
      b.parts.push(tagged("frame", tubePart(rimPts, 14, vec3(0, 0, 0), rimM, { radialSegments: 7, tubularSegments: 36 })));
      // Bamboo arch handle over top + green lashing rings
      b.parts.push(tagged("frame", tubePart([vec3(0, -halfD * 0.85, H * 0.35), vec3(0, -halfD * 0.5, H * 0.88), vec3(0, 0, H * 0.96), vec3(0, halfD * 0.5, H * 0.88), vec3(0, halfD * 0.85, H * 0.35)], 11, vec3(0, 0, 0), rimM)));
      addEdisonBulb(b, 0, 0, H * 0.55, 58, BLACK_M, true);
      addChain(b, H * 0.96, ctx.chainMm, BLACK_M, 4);
      return b;
    }

    case "cricket-whisk": {
      // 38251 CRICKET BAMBOO — Long rattan stick (upper half) with turquoise hook + open whisk/claw of 8 bent ribs curling open around amber globe
      const stickM = materialRefOf("rattan", "#b88a4c");
      const hookM = metalMaterial("#2c9aa0");
      const jointZ = H * 0.48;
      // Upper rattan stick + turquoise top hook + binding collar
      b.parts.push(tagged("frame", cyl(12, H - jointZ - 35, vec3(0, 0, jointZ), stickM, 10, 12)));
      b.parts.push(tagged("crown", torus(22, 6, vec3(0, 0, H - 22), hookM, { segments: 18, tiltDeg: 90 })));
      b.parts.push(tagged("frame", cyl(18, 28, vec3(0, 0, jointZ - 14), BRONZE_M, 18, 12)));
      // 8 thick bent rattan whisk ribs opening outward with curled free tips at bottom
      for (let i = 0; i < 8; i++) {
        const a = rad(i * 45);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const pts: Vec3[] = [
          vec3(12 * ca, 12 * sa, jointZ),
          vec3(R * 0.65 * ca, R * 0.65 * sa, jointZ * 0.72),
          vec3(R * 0.98 * ca, R * 0.98 * sa, jointZ * 0.36),
          vec3(R * 0.85 * ca, R * 0.85 * sa, jointZ * 0.1),
          vec3(R * 1.02 * ca, R * 1.02 * sa, 8),
        ];
        b.parts.push(tagged("globes", tubePart(pts, 7, vec3(0, 0, 0), stickM, { radialSegments: 6, tubularSegments: 16 })));
      }
      b.parts.push(tagged("frame", torus(R * 0.72, 4, vec3(0, 0, jointZ * 0.68), BRONZE_M, { segments: 24 })));
      b.parts.push(tagged("frame", torus(R * 0.96, 4, vec3(0, 0, jointZ * 0.34), BRONZE_M, { segments: 24 })));
      addEdisonBulb(b, 0, 0, jointZ - 20, clamp(R * 0.48, 42, 65), BLACK_M, true);
      addChain(b, H, ctx.chainMm, BLACK_M, 3);
      return b;
    }

    case "jungle-cages": {
      // 34930 ג'ונגל לייט — Dense 4m ceiling canopy of trailing ivy foliage + 14 hanging gold wire lantern cages with glowing Edison bulbs at staggered heights
      const leafM = foliageMaterial("#3d6836");
      const darkLeafM = foliageMaterial("#2c4f27");
      const topZ = H * 0.88;
      // Structural ceiling grid + dense canopy of 42 foliage blobs filling the entire area
      b.parts.push(tagged("frame", torus(R * 0.92, 18, vec3(0, 0, topZ), BLACK_M, { segments: 32 })));
      b.parts.push(tagged("frame", torus(R * 0.5, 14, vec3(0, 0, topZ), BLACK_M, { segments: 24 })));
      for (let i = 0; i < 42; i++) {
        const frac = Math.sqrt((i + 0.5) / 42);
        const ang = i * 137.508;
        const p = polar(R * 0.92 * frac, ang);
        const zOff = (i % 3) * 45;
        b.parts.push(tagged("flowers", { shape: "blob", r: clamp(R * 0.16, 160, 320), at: vec3(p.x, p.y, topZ - zOff), seed: i + 1, lumps: 7, rough: 0.35, squash: 0.55, detail: 1, material: i % 2 === 0 ? leafM : darkLeafM }));
      }
      // 14 hanging gold wire globe/teardrop cages with glowing Edison bulbs
      const nCages = Math.max(12, Math.round(ctx.count) || 14);
      for (let i = 0; i < nCages; i++) {
        const ringFrac = i < 4 ? 0.32 : 0.72;
        const p = polar(R * ringFrac, i * (360 / nCages) + 17);
        const drop = H * (0.28 + 0.52 * (((i * 7) % 5) / 4));
        const cz = topZ - drop;
        const cr = clamp(R * 0.085, 110, 175);
        const ch = cr * (i % 2 === 0 ? 1.8 : 2.3);
        b.parts.push(tagged("chain", cyl(3, drop - ch * 0.4, vec3(p.x, p.y, cz + ch * 0.4), BLACK_M, 3, 5)));
        for (let k = 0; k < 8; k++) {
          const a = rad(k * 45);
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          b.parts.push(
            tagged(
              "globes",
              tubePart(
                [vec3(p.x + cr * 0.25 * ca, p.y + cr * 0.25 * sa, cz + ch * 0.45), vec3(p.x + cr * ca, p.y + cr * sa, cz), vec3(p.x + cr * 0.6 * ca, p.y + cr * 0.6 * sa, cz - ch * 0.42)],
                4,
                vec3(0, 0, 0),
                GOLD_M,
                { radialSegments: 5, tubularSegments: 10 },
              ),
            ),
          );
        }
        b.parts.push(tagged("globes", torus(cr, 4, vec3(p.x, p.y, cz), GOLD_M, { segments: 18 })));
        addEdisonBulb(b, p.x, p.y, cz + ch * 0.28, clamp(cr * 0.34, 34, 52), BLACK_M, true);
      }
      addChain(b, topZ + 60, ctx.chainMm, BLACK_M, 8);
      return b;
    }

    case "tube-forest": {
      // 34905 chrome tubes / 34904 gold 2-tier 44 tubes / 34903 single gold tube+bulb / 34928 אולה 4m ring+tubes+cages / 35161 MEGA 3-tier gold tubes+bulb rings
      if (variant === "single-bulb") {
        // 34903 — Long slim brushed-gold tube with faceted amber teardrop bulb hanging below open end
        const tr = clamp(R, 28, 45);
        const tubeH = H * 0.78;
        b.parts.push(tagged("globes", cyl(tr, tubeH, vec3(0, 0, H - tubeH), GOLD_M, tr, 20)));
        b.parts.push(tagged("chain", cyl(3, 55, vec3(0, 0, H - tubeH - 55), BLACK_M, 3, 6)));
        addEdisonBulb(b, 0, 0, H - tubeH - 45, clamp(tr * 1.1, 32, 48), GOLD_M, false);
        addChain(b, H, ctx.chainMm, BLACK_M, 3);
        return b;
      }
      if (variant === "ola-ring") {
        // 34928 אולה 4m — Wide cream-gold top band, a wire net across its top, ~30 THICK gold tubes round
        // the inside of the band and 13 tall gold-wire WHISK CAGES (each with its globe bulb) hanging from
        // the net. Wave 2 2026-12-28 (Ravid: "it is more complicated - it has couple elements - tubes, you
        // missed all the גופים"): the cages were 22 cm toys lost among the tubes; measured from the photo
        // (the ring 4 m across) each is ~60 cm wide and 1.4–1.9 m long — a body as long as the tubes — and
        // the tubes are ~10 cm thick, plain open ends (no bulb on them).
        const bandH = H * 0.15;
        const bandZ = H - bandH;
        b.parts.push(tagged("frame", lathe([{ r: R, z: 0 }, { r: R, z: bandH }], vec3(0, 0, bandZ), { ...metalMaterial("#dfd0b2"), twoSided: true }, { segments: 64 })));
        b.parts.push(tagged("frame", torus(R, 12, vec3(0, 0, bandZ), GOLD_M, { segments: 64 })));
        b.parts.push(tagged("frame", torus(R, 12, vec3(0, 0, H), GOLD_M, { segments: 64 })));
        // The net across the ring's top: thin dark wires both ways, every ~30 cm.
        const netZ = H - 10;
        const netStep = R / 6.5;
        for (let k = -6; k <= 6; k++) {
          const c = k * netStep;
          const half = Math.sqrt(Math.max(0, R * R - c * c)) * 0.995;
          b.parts.push(tagged("frame", rod(vec3(c, -half, netZ), vec3(c, half, netZ), 2.5, BLACK_M, 4)));
          b.parts.push(tagged("frame", rod(vec3(-half, c, netZ), vec3(half, c, netZ), 2.5, BLACK_M, 4)));
        }
        // ~30 thick gold tubes round the inside of the band, 0.68–0.76 of the height (the photo's bottoms
        // wander between its tubes, no two neighbours alike — but by little: Ravid's W2 round 2, "the height
        // differences should be smaller", so the tubes and the cages each keep their order at 0.4 of the old step).
        const nTubes = 30;
        const tubeLen = [0.752, 0.696, 0.728, 0.68, 0.744, 0.712, 0.688, 0.76, 0.704, 0.72];
        for (let i = 0; i < nTubes; i++) {
          const p = polar(R * 0.965, i * (360 / nTubes) + 3);
          const tLen = H * tubeLen[(i * 3) % tubeLen.length];
          b.parts.push(tagged("crystal", cyl(50, tLen, vec3(p.x, p.y, bandZ - tLen), GOLD_M, 50, 16)));
        }
        // 13 whisk cages: 8 on a ring inside the tubes, 4 nearer the middle, 1 in the middle. Each is
        // ~18 gold wires from a point under the net, swelling to its widest three quarters down, then
        // turning in a little to a ring at its foot (a second ring just above it), a globe bulb inside.
        const CAGE: [number, number][] = [[0, 0.04], [0.07, 0.24], [0.18, 0.48], [0.32, 0.7], [0.48, 0.86], [0.62, 0.96], [0.74, 1], [0.86, 0.98], [0.95, 0.92], [1, 0.86]];
        const cageW = Math.min(300, R * 0.15);
        const cageLen = [0.662, 0.702, 0.678, 0.718];
        const cages: [number, number][] = [
          ...Array.from({ length: 8 }, (_, i) => [R * 0.66, i * 45 + 22] as [number, number]),
          ...Array.from({ length: 4 }, (_, i) => [R * 0.33, i * 90 + 45] as [number, number]),
          [0, 0],
        ];
        cages.forEach(([cr, ca], ci) => {
          const p = polar(cr, ca);
          const topZ = netZ - 40;
          const len = H * cageLen[ci % cageLen.length];
          const nWires = 18;
          for (let k = 0; k < nWires; k++) {
            const a = rad(k * (360 / nWires) + ci * 7);
            const ax = Math.cos(a);
            const ay = Math.sin(a);
            b.parts.push(tagged("globes", tubePart(CAGE.map(([t, rr]) => vec3(p.x + ax * rr * cageW, p.y + ay * rr * cageW, topZ - t * len)), 3, vec3(0, 0, 0), GOLD_M, { radialSegments: 4, tubularSegments: 16 })));
          }
          b.parts.push(tagged("globes", torus(cageW * 0.86, 4, vec3(p.x, p.y, topZ - len), GOLD_M, { segments: 24 })));
          b.parts.push(tagged("globes", torus(cageW * 0.93, 3.5, vec3(p.x, p.y, topZ - len * 0.95), GOLD_M, { segments: 24 })));
          b.parts.push(tagged("chain", cyl(3, 40, vec3(p.x, p.y, topZ), BLACK_M, 3, 5)));
          addEdisonBulb(b, p.x, p.y, topZ - len * 0.38, 55, BLACK_M, true);
        });
        addChain(b, H, ctx.chainMm, GOLD_M, 10);
        return b;
      }
      if (variant === "mega-3tier") {
        // 35161 MEGA 3-tier gold tube cascade with glowing bulb necklace at foot of every tier + central cluster of teardrop bulbs
        const tiers: [number, number, number, number][] = [
          [R, H * 0.56, H * 0.42, 48],
          [R * 0.72, H * 0.34, H * 0.4, 36],
          [R * 0.45, H * 0.14, H * 0.36, 24],
        ];
        for (const [tr, tz, th, cnt] of tiers) {
          b.parts.push(tagged("frame", torus(tr, 16, vec3(0, 0, tz + th), GOLD_M, { segments: 40 })));
          for (let i = 0; i < cnt; i++) {
            const p = polar(tr, i * (360 / cnt));
            b.parts.push(tagged("crystal", cyl(18, th, vec3(p.x, p.y, tz), GOLD_M, 18, 10)));
            b.parts.push(tagged("bulb", sphere(24, vec3(p.x, p.y, tz - 22), WARM_GLOW, 8)));
          }
          b.emitters.push({ at: vec3(0, 0, tz), radiusMm: tr * 0.9, colour: ENVELOPE.bulb, strength: 0.9 });
        }
        // Central cluster of 12 hanging teardrop bulbs below bottom tier
        for (let i = 0; i < 12; i++) {
          const p = polar(R * 0.22 * (i === 0 ? 0 : 0.45 + 0.5 * ((i % 2))), i * 33);
          addEdisonBulb(b, p.x, p.y, H * (0.24 - 0.1 * ((i * 3) % 4) / 3), 38, GOLD_M, false);
        }
        b.parts.push(tagged("frame", cyl(22, H * 0.85, vec3(0, 0, H * 0.15), GOLD_M, 22, 12)));
        addChain(b, H, ctx.chainMm, GOLD_M, 12);
        return b;
      }
      // 34904 gold 2-tier (black top ring + 44 slender gold tubes in 2 concentric rings) OR 34905 chrome mirror forest
      const isGold2 = variant === "gold-2tier";
      const tubeM = isGold2 ? GOLD_M : CHROME_M;
      if (isGold2) {
        b.parts.push(tagged("frame", torus(R, 14, vec3(0, 0, H * 0.96), BLACK_M, { segments: 40 })));
        b.parts.push(tagged("frame", torus(R * 0.62, 12, vec3(0, 0, H * 0.96), BLACK_M, { segments: 32 })));
        for (const [tr, cnt, drop, tLen] of [
          [R * 0.96, 26, H * 0.18, H * 0.42],
          [R * 0.58, 18, H * 0.36, H * 0.45],
        ] as const) {
          for (let i = 0; i < cnt; i++) {
            const p = polar(tr, i * (360 / cnt));
            const topT = H * 0.96 - drop;
            b.parts.push(tagged("chain", cyl(2.5, drop, vec3(p.x, p.y, topT), BLACK_M, 2.5, 5)));
            // Wave 2 2026-12-28 (Ravid: "the tubes are wider"): 90 mm across, not 44 — read off the photo
            // (the gap between two tubes of the outer ring ≈ 2.2 tube widths); the light is the tube's own
            // lit mouth, a glowing disc on the tube's (capped) foot, no longer a bead hanging below.
            b.parts.push(tagged("globes", cyl(45, tLen, vec3(p.x, p.y, topT - tLen), tubeM, 45, 16)));
            b.parts.push(tagged("bulb", cyl(38, 4, vec3(p.x, p.y, topT - tLen - 2), WARM_GLOW, 38, 16)));
          }
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.35), radiusMm: R * 0.8, colour: ENVELOPE.bulb, strength: 1.2 });
      } else {
        // 34905 chrome tube forest — dense staggered mirror-chrome slim rods (1.2-1.5m) ending in glowing flame bulbs
        const n = 28;
        b.parts.push(tagged("crown", cyl(R * 0.95, 22, vec3(0, 0, H - 22), CHROME_M, R * 0.95, 28)));
        for (let i = 0; i < n; i++) {
          const frac = Math.sqrt((i + 0.5) / n);
          const p = polar(R * 0.88 * frac, i * 137.508);
          // One length for every tube, the flame bulbs in one level (Ravid's W1 note, 2026-12-28: "should
          // be the same height" — the staggered lengths were not the product).
          const tLen = H * 0.9;
          const tz = H - 22 - tLen;
          b.parts.push(tagged("globes", cyl(14, tLen, vec3(p.x, p.y, tz), tubeM, 14, 10)));
          b.parts.push(tagged("bulb", lathe([{ r: 4, z: 0 }, { r: 12, z: 22 }, { r: 9, z: 48 }, { r: 1, z: 62 }], vec3(p.x, p.y, tz - 62), WARM_GLOW, { segments: 8 })));
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.35), radiusMm: R * 0.9, colour: ENVELOPE.bulb, strength: 1.1 });
      }
      addChain(b, H, ctx.chainMm, BLACK_M, 6);
      return b;
    }

    case "fan-guard": {
      // 16682 מאוורר לינסטרה — Vertical 85cm industrial copper-wire fan-guard disc hung edge-up on chain + glowing LED star tubes inside
      const discR = Math.max(W, H) * 0.48;
      const cz = discR;
      const wireM = COPPER_M;
      const depthHalf = Math.min(D * 0.42, 95);
      // Two shallow domed grilles facing +y and -y (concentric rings + 12 radial spokes + central hub)
      for (const side of [-1, 1]) {
        for (let k = 1; k <= 7; k++) {
          const frac = k / 7;
          const rr = discR * frac;
          const yOff = side * depthHalf * (1 - frac * frac * 0.65);
          b.parts.push(tagged("globes", torus(rr, 4, vec3(0, yOff, cz), wireM, { segments: 36, tiltDeg: 90 })));
        }
        for (let i = 0; i < 12; i++) {
          const a = rad(i * 30);
          const pts: Vec3[] = [0, 0.35, 0.7, 1].map((f) => vec3(discR * f * Math.cos(a), side * depthHalf * (1 - f * f * 0.65), cz + discR * f * Math.sin(a)));
          b.parts.push(tagged("frame", tubePart(pts, 4.5, vec3(0, 0, 0), wireM, { radialSegments: 5, tubularSegments: 10 })));
        }
        b.parts.push(tagged("frame", { shape: "cylinder", rTop: discR * 0.16, rBottom: discR * 0.16, h: 14, at: vec3(0, side * depthHalf, cz), tiltDeg: 90, segments: 20, material: wireM }));
      }
      // Outer rim band + FOUR glowing LED linestra tubes inside, an X on the diagonals, each its own tube out
      // from the hub (Ravid, SRV1 2026-12-27: "4 lights, not 6"; the photo's tubes start clear of the hub).
      b.parts.push(tagged("frame", torus(discR, 9, vec3(0, 0, cz), wireM, { segments: 40, tiltDeg: 90 })));
      const ledM: MaterialRef = { colour: "#fff7e6", kind: "emissive" };
      const from = discR * 0.2;
      const len = discR * 0.76;
      for (let i = 0; i < 4; i++) {
        const a = rad(i * 90 + 45);
        b.parts.push(tagged("bulb", rod(vec3(from * Math.cos(a), 0, cz + from * Math.sin(a)), vec3(len * Math.cos(a), 0, cz + len * Math.sin(a)), 11, ledM, 8)));
      }
      b.emitters.push({ at: vec3(0, 0, cz), radiusMm: discR * 0.8, colour: "#fff5e0", strength: 1.4 });
      addChain(b, cz + discR, ctx.chainMm, BLACK_M, 6);
      return b;
    }

    case "carpentry-frame": {
      // 34931 נגרות 4.8x4.8m — Huge white box-section square frame with gold Greek-key panels + 24 tall slim glowing fabric tubes with gold bands at staggered heights
      const beamH = clamp(H * 0.28, 240, 380);
      const beamT = 160;
      const topZ = H - beamH;
      const whiteWood: MaterialRef = { colour: "#f5f3ee", kind: "matte" };
      // 4 perimeter box beams
      b.parts.push(tagged("frame", box(W, beamT, beamH, vec3(0, D / 2 - beamT / 2, topZ), whiteWood)));
      b.parts.push(tagged("frame", box(W, beamT, beamH, vec3(0, -D / 2 + beamT / 2, topZ), whiteWood)));
      b.parts.push(tagged("frame", box(beamT, D, beamH, vec3(W / 2 - beamT / 2, 0, topZ), whiteWood)));
      b.parts.push(tagged("frame", box(beamT, D, beamH, vec3(-W / 2 + beamT / 2, 0, topZ), whiteWood)));
      // Gold Greek-key trim bars along outer faces
      for (const zBar of [topZ + 28, topZ + beamH - 40]) {
        b.parts.push(tagged("frame", box(W + 12, 16, 18, vec3(0, D / 2 + 4, zBar), GOLD_M)));
        b.parts.push(tagged("frame", box(W + 12, 16, 18, vec3(0, -D / 2 - 4, zBar), GOLD_M)));
        b.parts.push(tagged("frame", box(16, D + 12, 18, vec3(W / 2 + 4, 0, zBar), GOLD_M)));
        b.parts.push(tagged("frame", box(16, D + 12, 18, vec3(-W / 2 - 4, 0, zBar), GOLD_M)));
      }
      // 25 tall slim glowing fabric tubes (5x5 grid) cascading deeper toward the centre
      const tubeM: MaterialRef = { colour: "#faefe0", kind: "emissive", opacity: 0.92 };
      const grid = 5;
      for (let ix = 0; ix < grid; ix++) {
        for (let iy = 0; iy < grid; iy++) {
          const fx = (ix / (grid - 1)) * 2 - 1;
          const fy = (iy / (grid - 1)) * 2 - 1;
          const px = fx * (W * 0.36);
          const py = fy * (D * 0.36);
          const dist = Math.hypot(fx, fy) / Math.SQRT2; // 0 centre .. 1 corner
          const tLen = clamp(H * (0.48 + 0.32 * (1 - dist)), 450, 950);
          const drop = (1 - dist) * H * 0.22;
          const z0 = Math.max(0, topZ - drop - tLen * 0.72);
          const tr = clamp(Math.min(W, D) * 0.028, 70, 120);
          b.parts.push(tagged("chain", cyl(3, Math.max(20, topZ - (z0 + tLen)), vec3(px, py, z0 + tLen), GOLD_M, 3, 5)));
          b.parts.push(tagged("globes", cyl(tr, tLen, vec3(px, py, z0), tubeM, tr, 18)));
          b.parts.push(tagged("frame", cyl(tr + 2, 22, vec3(px, py, z0 + 18), GOLD_M, tr + 2, 18)));
          b.parts.push(tagged("frame", cyl(tr + 2, 18, vec3(px, py, z0 + tLen - 26), GOLD_M, tr + 2, 18)));
        }
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.4), radiusMm: Math.max(W, D) * 0.45, colour: ENVELOPE.bulb, strength: 1.5 });
      addChain(b, H, ctx.chainMm, GOLD_M, 10);
      return b;
    }

    case "sea-lamp": {
      // 16683 Sea Lamp — Mirror-nickel ship's lantern: stepped domed hood + wide flared brim + 4 side struts with shackles + clear glass bowl below + Edison bulb
      const bowlH = H * 0.34;
      const brimZ = bowlH;
      const hoodH = H * 0.56;
      const ringZ = brimZ + hoodH;
      // Clear rounded glass bowl underneath
      b.parts.push(
        tagged(
          "globes",
          lathe(
            [
              { r: 2, z: 0 },
              { r: R * 0.48, z: bowlH * 0.16 },
              { r: R * 0.72, z: bowlH * 0.5 },
              { r: R * 0.78, z: bowlH * 0.9 },
              { r: R * 0.74, z: bowlH },
            ],
            vec3(0, 0, 0),
            CLEAR_GLASS,
            { segments: 32 },
          ),
        ),
      );
      addEdisonBulb(b, 0, 0, brimZ, clamp(R * 0.24, 34, 52), CHROME_M, false);
      // Stepped domed nickel hood + wide flared brim
      b.parts.push(
        tagged(
          "frame",
          lathe(
            [
              { r: R * 1.02, z: 0 },
              { r: R * 0.96, z: hoodH * 0.08 },
              { r: R * 0.72, z: hoodH * 0.2 },
              { r: R * 0.68, z: hoodH * 0.38 },
              { r: R * 0.44, z: hoodH * 0.52 },
              { r: R * 0.42, z: hoodH * 0.78 },
              { r: R * 0.24, z: hoodH * 0.95 },
              { r: R * 0.12, z: hoodH },
            ],
            vec3(0, 0, brimZ),
            CHROME_M,
            { segments: 36 },
          ),
        ),
      );
      // 4 side support struts with shackle rings linking upper neck to wide brim
      for (let i = 0; i < 4; i++) {
        const a = rad(i * 90 + 45);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        b.parts.push(tagged("frame", rod(vec3(R * 0.42 * ca, R * 0.42 * sa, brimZ + hoodH * 0.72), vec3(R * 0.92 * ca, R * 0.92 * sa, brimZ + 12), 6, CHROME_M, 8)));
        b.parts.push(tagged("frame", torus(12, 4, vec3(R * 0.92 * ca, R * 0.92 * sa, brimZ + 12), CHROME_M, { segments: 12, tiltDeg: 90 })));
      }
      // Top ring loop & heavy nickel chain
      b.parts.push(tagged("crown", torus(26, 7, vec3(0, 0, ringZ + 22), CHROME_M, { segments: 18, tiltDeg: 90 })));
      addChain(b, ringZ + 44, ctx.chainMm, CHROME_M, 8);
      return b;
    }

    case "chateau-lantern": {
      // 46516 CHATEAU — Grand black wrought-iron lantern: 3-stage acanthus leaf crowns, huge wide brim, 8 curved ribs around clear glass cylinder + 4 candles, lattice base & pointed tail
      const tailH = H * 0.16;
      const baseZ = tailH;
      const cylH = H * 0.44;
      const brimZ = baseZ + cylH;
      const crownH = H * 0.36;
      const glassR = R * 0.44;
      // Pointed acanthus tail + scrolled lower bowl
      b.parts.push(tagged("frame", lathe([{ r: 4, z: 0 }, { r: R * 0.08, z: tailH * 0.35 }, { r: R * 0.24, z: tailH * 0.75 }, { r: glassR * 0.92, z: tailH }], vec3(0, 0, 0), BLACK_M, { segments: 20 })));
      // Lower lattice gallery band
      b.parts.push(tagged("frame", torus(glassR * 1.06, 12, vec3(0, 0, baseZ), BLACK_M, { segments: 32 })));
      b.parts.push(tagged("frame", torus(glassR * 1.06, 12, vec3(0, 0, baseZ + 55), BLACK_M, { segments: 32 })));
      // Clear glass cylinder housing 4 glowing candles
      b.parts.push(tagged("globes", lathe([{ r: glassR, z: 0 }, { r: glassR, z: cylH }], vec3(0, 0, baseZ), CLEAR_GLASS, { segments: 32 })));
      for (let i = 0; i < 4; i++) {
        const p = polar(glassR * 0.42, i * 90 + 45);
        addCandle(b, p.x, p.y, baseZ + 50, 14, clamp(cylH * 0.26, 95, 160), BLACK_M, BLACK_M);
      }
      // 8 sweeping curved black iron ribs from wide brim down & inward to lower gallery
      for (let i = 0; i < 8; i++) {
        const a = rad(i * 45);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const pts: Vec3[] = [
          vec3(R * 0.92 * ca, R * 0.92 * sa, brimZ),
          vec3(R * 0.64 * ca, R * 0.64 * sa, brimZ - cylH * 0.25),
          vec3(glassR * 1.24 * ca, glassR * 1.24 * sa, baseZ + cylH * 0.2),
          vec3(glassR * 1.06 * ca, glassR * 1.06 * sa, baseZ),
          vec3(glassR * 0.55 * ca, glassR * 0.55 * sa, tailH * 0.45),
        ];
        b.parts.push(tagged("frame", tubePart(pts, 10, vec3(0, 0, 0), BLACK_M, { radialSegments: 7, tubularSegments: 16 })));
      }
      // Huge wide brim + 3-stage stepped crown with acanthus leaf spikes around each tier
      b.parts.push(tagged("crown", cyl(R, 34, vec3(0, 0, brimZ), BLACK_M, R * 0.96, 36)));
      b.parts.push(tagged("crown", cyl(R * 0.56, crownH * 0.42, vec3(0, 0, brimZ + 34), BLACK_M, R * 0.46, 28)));
      b.parts.push(tagged("crown", cyl(R * 0.28, crownH * 0.44, vec3(0, 0, brimZ + 34 + crownH * 0.42), BLACK_M, R * 0.22, 20)));
      const addLeafCrest = (rr: number, zz: number, n: number, lh: number) => {
        for (let i = 0; i < n; i++) {
          const p = polar(rr, i * (360 / n));
          b.parts.push(tagged("crown", cyl(lh * 0.24, lh, vec3(p.x, p.y, zz), BLACK_M, 2, 6)));
        }
      };
      addLeafCrest(R * 0.96, brimZ + 30, 28, 72);
      addLeafCrest(R * 0.5, brimZ + 34 + crownH * 0.4, 16, 62);
      addLeafCrest(R * 0.25, brimZ + 34 + crownH * 0.84, 10, 52);
      addChain(b, H, ctx.chainMm, BLACK_M, 10);
      return b;
    }

    case "armillary-ball": {
      // 46232 BALL — Sphere of 5 intersecting dark iron armillary hoops enclosing a 6-light black candle cluster on C-scroll arms + crystal knops
      const orbR = Math.min(R, H * 0.48);
      const cz = orbR;
      const ironM = frameMetalOr(frame, BRONZE_M);
      const bandT = clamp(orbR * 0.036, 7, 14);
      // Equator ring + 2 vertical meridian rings (0°, 90°) + 2 tilted orbit rings (±40°)
      b.parts.push(tagged("frame", torus(orbR, bandT, vec3(0, 0, cz), ironM, { segments: 44 })));
      b.parts.push(tagged("frame", torus(orbR, bandT, vec3(0, 0, cz), ironM, { segments: 44, tiltDeg: 90, rotDeg: 0 })));
      b.parts.push(tagged("frame", torus(orbR, bandT, vec3(0, 0, cz), ironM, { segments: 44, tiltDeg: 90, rotDeg: 90 })));
      b.parts.push(tagged("frame", torus(orbR * 0.98, bandT * 0.85, vec3(0, 0, cz), ironM, { segments: 44, tiltDeg: 40, rotDeg: 30 })));
      b.parts.push(tagged("frame", torus(orbR * 0.98, bandT * 0.85, vec3(0, 0, cz), ironM, { segments: 44, tiltDeg: -40, rotDeg: 120 })));
      // Short central stem with cut-crystal knops top & bottom
      b.parts.push(tagged("column", cyl(10, orbR * 1.1, vec3(0, 0, cz - orbR * 0.52), ironM, 10, 12)));
      b.parts.push(tagged("crystal", sphere(orbR * 0.11, vec3(0, 0, cz + orbR * 0.48), CRYSTAL, 10)));
      b.parts.push(tagged("crystal", sphere(orbR * 0.11, vec3(0, 0, cz - orbR * 0.56), CRYSTAL, 10)));
      // 6 curved C-scroll arms with black candle sleeves & warm flames
      const nArms = Math.max(4, Math.round(ctx.count) || 6);
      for (let i = 0; i < nArms; i++) {
        const a = i * (360 / nArms);
        const p = polar(orbR * 0.62, a);
        addScrollArm(b, vec3(0, 0, cz - orbR * 0.25), vec3(p.x, p.y, cz - orbR * 0.08), 6, orbR * 0.18, ironM);
        addCandle(b, p.x, p.y, cz - orbR * 0.08, 9, clamp(orbR * 0.26, 55, 85), BLACK_M, ironM);
      }
      addChain(b, cz + orbR, ctx.chainMm, ironM, 7);
      return b;
    }

    case "scroll-leaf-cage": {
      // 16684 הכס עלים — Elongated egg/teardrop cage of rust-bronze wrought-iron S-scrolls & cast leaves enclosing 3 stepped candle tiers
      const cageR = Math.max(R, H * 0.24);
      const rustM = metalMaterial("#7a4a2a");
      const leafM = metalMaterial("#6b4024");
      // 8 sweeping egg-profile iron scroll ribs with cast leaf clusters
      for (let i = 0; i < 8; i++) {
        const a = rad(i * 45);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const pts: Vec3[] = [
          vec3(cageR * 0.16 * ca, cageR * 0.16 * sa, H * 0.05),
          vec3(cageR * 0.72 * ca, cageR * 0.72 * sa, H * 0.24),
          vec3(cageR * 1.0 * ca, cageR * 1.0 * sa, H * 0.52),
          vec3(cageR * 0.76 * ca, cageR * 0.76 * sa, H * 0.8),
          vec3(cageR * 0.18 * ca, cageR * 0.18 * sa, H * 0.96),
        ];
        b.parts.push(tagged("frame", tubePart(pts, 7, vec3(0, 0, 0), rustM, { radialSegments: 6, tubularSegments: 18 })));
        // Decorative cast leaves along each rib
        for (const zf of [0.28, 0.52, 0.74]) {
          const rf = zf === 0.52 ? 1.04 : 0.82;
          b.parts.push(tagged("frame", { shape: "frond", len: 75, w: 34, at: vec3(cageR * rf * ca, cageR * rf * sa, H * zf), rotDeg: i * 45 - 90, liftDeg: 25, droopDeg: 20, leaflets: 5, material: leafM }));
        }
      }
      // Central column + 3 stepped candle tiers (3 low, 5 mid, 4 high)
      b.parts.push(tagged("column", cyl(12, H * 0.9, vec3(0, 0, H * 0.06), rustM, 10, 12)));
      for (const [zf, rf, cnt] of [
        [0.24, 0.44, 3],
        [0.48, 0.64, 5],
        [0.72, 0.42, 4],
      ] as const) {
        for (let i = 0; i < cnt; i++) {
          const p = polar(cageR * rf, i * (360 / cnt) + zf * 90);
          addScrollArm(b, vec3(0, 0, H * zf - 25), vec3(p.x, p.y, H * zf), 5, 25, rustM);
          addCandle(b, p.x, p.y, H * zf, 10, 72, { colour: "#f4efe4", kind: "matte" }, rustM);
        }
      }
      addChain(b, H, ctx.chainMm, rustM, 7);
      return b;
    }

    case "viking-tray": {
      // 16686 מגש נרות ויקינג — Black iron tray hung by 2 rectangular open frames + chains, carrying 16 chunky ivory pillar candles of varied heights
      const L = Math.max(W, D);
      const dep = Math.min(W, D);
      const trayZ = 0;
      const trayH = 38;
      // Wide shallow flat iron tray with raised rim
      b.parts.push(tagged("frame", box(L, dep, 14, vec3(0, 0, trayZ), BLACK_M)));
      b.parts.push(tagged("frame", box(L, 12, trayH, vec3(0, dep / 2 - 6, trayZ), BLACK_M)));
      b.parts.push(tagged("frame", box(L, 12, trayH, vec3(0, -dep / 2 + 6, trayZ), BLACK_M)));
      b.parts.push(tagged("frame", box(12, dep, trayH, vec3(L / 2 - 6, 0, trayZ), BLACK_M)));
      b.parts.push(tagged("frame", box(12, dep, trayH, vec3(-L / 2 + 6, 0, trayZ), BLACK_M)));
      // 2 rectangular open iron hanger frames rising from near each end to chains
      const frameH = H * 0.88;
      for (const sx of [-L * 0.36, L * 0.36]) {
        const halfY = dep * 0.44;
        b.parts.push(tagged("frame", cyl(7, frameH, vec3(sx, -halfY, trayH), BLACK_M, 7, 8)));
        b.parts.push(tagged("frame", cyl(7, frameH, vec3(sx, halfY, trayH), BLACK_M, 7, 8)));
        b.parts.push(tagged("frame", box(14, dep * 0.92, 16, vec3(sx, 0, trayH + frameH), BLACK_M)));
        b.parts.push(tagged("chain", cyl(5, Math.max(80, topWithChain - (trayH + frameH)), vec3(sx, 0, trayH + frameH + 16), BLACK_M, 5, 8)));
      }
      // 16 chunky ivory pillar candles of 3 varied heights standing ON the tray
      const waxM: MaterialRef = { colour: "#f5efe0", kind: "matte" };
      const cols = 8;
      for (let i = 0; i < 16; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = -L * 0.42 + (col / (cols - 1)) * (L * 0.84) + (row === 1 ? 18 : -18);
        const cy = (row === 0 ? -1 : 1) * dep * 0.22;
        const ch = 135 + ((i * 37) % 3) * 65;
        const cr = 36 + (i % 2) * 8;
        b.parts.push(tagged("candles", cyl(cr, ch, vec3(cx, cy, trayZ + 14), waxM, cr, 14)));
        b.parts.push(tagged("candles", lathe([{ r: 4, z: 0 }, { r: 10, z: 14 }, { r: 1, z: 34 }], vec3(cx, cy, trayZ + 14 + ch), emissiveMaterial(ENVELOPE.bulb), { segments: 8 })));
        if (i % 3 === 0) b.emitters.push({ at: vec3(cx, cy, trayZ + 14 + ch + 20), radiusMm: 140, colour: ENVELOPE.bulb, strength: 0.65 });
      }
      return b;
    }

    case "opal-swags": {
      // 46366 BOLONYA — Two crossing deep catenary strands of graduated glowing white opal globes hung from 4 brass ceiling cups
      const span = R * 0.95;
      const cupZ = H;
      for (const degA of [0, 90]) {
        const a = rad(degA);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        // 2 brass ceiling cups per swag
        for (const s of [-1, 1]) {
          b.parts.push(tagged("crown", cyl(38, 22, vec3(s * span * ca, s * span * sa, cupZ - 22), BRASS_M, 38, 18)));
        }
        // Graduated opal globes (6cm at top -> 12cm at bottom of U catenary) with brass spacers
        const nBeads = 19;
        const sag = degA === 0 ? H * 0.86 : H * 0.72;
        for (let i = 0; i < nBeads; i++) {
          const t = (i + 0.5) / nBeads;
          const u = t * 2 - 1; // -1..1
          const depth = (1 - u * u) * sag;
          const br = clamp(32 + (1 - u * u) * 34, 28, 72);
          const px = u * span * ca;
          const py = u * span * sa;
          const pz = cupZ - 25 - depth;
          b.parts.push(tagged("globes", sphere(br, vec3(px, py, pz), { colour: "#fff7ea", kind: "lit" }, 16)));
          if (i % 4 === 2) b.emitters.push({ at: vec3(px, py, pz), radiusMm: br * 3, colour: ENVELOPE.bulb, strength: 0.7 });
        }
        // Thin brass cable running through the catenary
        const cablePts: Vec3[] = [];
        for (let k = 0; k <= 16; k++) {
          const u = (k / 16) * 2 - 1;
          cablePts.push(vec3(u * span * ca, u * span * sa, cupZ - 20 - (1 - u * u) * sag));
        }
        b.parts.push(tagged("frame", tubePart(cablePts, 5, vec3(0, 0, 0), BRASS_M, { radialSegments: 6, tubularSegments: 24 })));
      }
      return b;
    }

    case "moroccan-cluster": {
      if (variant === "mounir") {
        // 34957 MOUNIR — Tall pierced silver canopy drum + 5 big squat Turkish mosaic-glass globes with domed silver caps & drop finials
        const drumH = H * 0.24;
        const drumZ = H - drumH;
        const drumR = R * 0.95;
        b.parts.push(tagged("crown", lathe([{ r: drumR, z: 0 }, { r: drumR, z: drumH }], vec3(0, 0, drumZ), CHROME_M, { segments: 28, relief: { kind: "cut", count: 24, depthMm: 4 } })));
        const pos: [number, number, number][] = [
          [0, 0, H * 0.14],
          [R * 0.48, 0, H * 0.34],
          [-R * 0.48, 0, H * 0.34],
          [0, R * 0.48, H * 0.48],
          [0, -R * 0.48, H * 0.48],
        ];
        const gr = clamp(R * 0.48, 48, 82);
        for (const [gx, gy, gz] of pos) {
          b.parts.push(tagged("chain", cyl(2.5, Math.max(20, drumZ - (gz + gr * 0.85)), vec3(gx, gy, gz + gr * 0.85), CHROME_M, 2.5, 6)));
          // Turkish mosaic: small panes of white, silver and pale blue in grout, lit from within.
          const globe = curved([{ r: gr * 0.2, z: 0 }, { r: gr * 0.72, z: gr * 0.2 }, { r: gr, z: gr * 0.72 }, { r: gr * 0.76, z: gr * 1.18 }, { r: gr * 0.4, z: gr * 1.44 }], 4);
          leaded(b, globe, vec3(gx, gy, gz - gr * 0.72), 18, [["#c9ccd2", "#8f98a6"], ["#fff6e4", "#dfe6ee", "#b9c4d4"], ["#8f98a6", "#fff6e4"], ["#fff6e4", "#cfd8e4", "#fff6e4"], ["#b9c4d4", "#fff6e4", "#8f98a6"], ["#c9ccd2", "#8f98a6"]], metalMaterial("#6d7480"), 1.4);
          // Domed silver cap & pointed drop finial
          b.parts.push(tagged("frame", lathe([{ r: gr * 0.56, z: 0 }, { r: gr * 0.4, z: gr * 0.26 }, { r: gr * 0.12, z: gr * 0.45 }], vec3(gx, gy, gz + gr * 0.65), CHROME_M, { segments: 16 })));
          b.parts.push(tagged("frame", lathe([{ r: 2, z: 0 }, { r: gr * 0.14, z: gr * 0.28 }, { r: gr * 0.3, z: gr * 0.48 }], vec3(gx, gy, gz - gr * 1.18), CHROME_M, { segments: 12 })));
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.35), radiusMm: R * 1.1, colour: "#fff7e8", strength: 1.1 });
        addChain(b, H, ctx.chainMm, CHROME_M, 5);
        return b;
      }
      // 15630 פאנג שוואי — Gold filigree crown + wide pierced filigree tray + 7 pierced gold bells with amber bead fringes in 3-3-1 levels
      const crownZ = H * 0.84;
      const trayZ = H * 0.72;
      b.parts.push(tagged("crown", lathe([{ r: R * 0.42, z: 0 }, { r: R * 0.52, z: H * 0.12 }, { r: R * 0.24, z: H * 0.16 }], vec3(0, 0, crownZ), GOLD_M, { segments: 24, relief: { kind: "cut", count: 18, depthMm: 4 } })));
      b.parts.push(tagged("frame", lathe([{ r: R * 0.52, z: 0 }, { r: R * 0.98, z: H * 0.05 }, { r: R * 0.92, z: H * 0.08 }], vec3(0, 0, trayZ), GOLD_M, { segments: 28 })));
      const piercedM: MaterialRef = { ...GOLD_M, shine: "satin", pattern: { kind: "pierced", pitchMm: 11, holeMm: 2.8, glow: "#ffcf80" } };
      const amberBeadM: MaterialRef = { colour: "#d87a24", kind: "glass", opacity: 0.72 };
      const bells: [number, number, number, number][] = [
        [R * 0.64, 0, H * 0.56, 0],
        [R * 0.64, 120, H * 0.56, 0],
        [R * 0.64, 240, H * 0.56, 0],
        [R * 0.42, 60, H * 0.36, 1],
        [R * 0.42, 180, H * 0.36, 1],
        [R * 0.42, 300, H * 0.36, 1],
        [0, 0, H * 0.16, 2],
      ];
      const bellR = clamp(R * 0.34, 58, 95);
      const bellH = bellR * 1.4;
      for (const [radPos, ang, bz] of bells) {
        const p = polar(radPos, ang);
        b.parts.push(tagged("chain", cyl(2.5, Math.max(20, trayZ - (bz + bellH)), vec3(p.x, p.y, bz + bellH), GOLD_M, 2.5, 6)));
        b.parts.push(tagged("globes", lathe(curved([{ r: bellR, z: 0 }, { r: bellR * 0.9, z: bellH * 0.35 }, { r: bellR * 0.58, z: bellH * 0.75 }, { r: bellR * 0.18, z: bellH }]), vec3(p.x, p.y, bz), piercedM, { segments: 36 })));
        b.parts.push(tagged("bulb", sphere(bellR * 0.35, vec3(p.x, p.y, bz + bellH * 0.35), WARM_GLOW, 8)));
        // Amber glass bead fringe around bell rim
        for (let k = 0; k < 12; k++) {
          const fp = polar(bellR * 0.96, k * 30);
          b.parts.push(tagged("crystal", cyl(3, 46, vec3(p.x + fp.x, p.y + fp.y, bz - 46), amberBeadM, 3, 5)));
          b.parts.push(tagged("crystal", sphere(5.5, vec3(p.x + fp.x, p.y + fp.y, bz - 48), amberBeadM, 6)));
        }
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.42), radiusMm: R * 1.2, colour: ENVELOPE.bulb, strength: 1.1 });
      addChain(b, H, ctx.chainMm, GOLD_M, 6);
      return b;
    }

    case "bamboo-crown": {
      // 46184 קני במבוק לבן — 2 stacked wide crowns of white bamboo canes each bent into a hanging U-loop with upright spike ends + candle bulbs
      const caneM: MaterialRef = { colour: "#ede8de", kind: "matte" };
      const tiers: [number, number, number, number][] = [
        [R * 0.96, H * 0.34, H * 0.44, 28],
        [R * 0.72, H * 0.68, H * 0.34, 20],
      ];
      for (const [tr, tz, th, nCanes] of tiers) {
        b.parts.push(tagged("frame", torus(tr, 10, vec3(0, 0, tz), caneM, { segments: 32 })));
        b.parts.push(tagged("frame", torus(tr, 8, vec3(0, 0, tz + th * 0.25), caneM, { segments: 32 })));
        for (let i = 0; i < nCanes; i++) {
          const a1 = rad(i * (360 / nCanes));
          const a2 = rad((i + 1.4) * (360 / nCanes));
          const am = (a1 + a2) / 2;
          const up1 = th * (0.65 + 0.35 * ((i * 3) % 3) / 2);
          const up2 = th * (0.55 + 0.4 * (((i + 1) * 5) % 3) / 2);
          const loopDrop = th * (0.48 + 0.16 * (i % 2));
          const pts: Vec3[] = [
            vec3(tr * Math.cos(a1), tr * Math.sin(a1), tz + up1),
            vec3(tr * Math.cos(a1), tr * Math.sin(a1), tz),
            vec3(tr * 1.04 * Math.cos(am), tr * 1.04 * Math.sin(am), tz - loopDrop),
            vec3(tr * Math.cos(a2), tr * Math.sin(a2), tz),
            vec3(tr * Math.cos(a2), tr * Math.sin(a2), tz + up2),
          ];
          b.parts.push(tagged("globes", tubePart(pts, 7.5, vec3(0, 0, 0), caneM, { radialSegments: 6, tubularSegments: 16 })));
        }
        // Candle bulbs tucked around the ring
        const nBulbs = Math.round(nCanes / 3);
        for (let k = 0; k < nBulbs; k++) {
          const bp = polar(tr * 0.82, k * (360 / nBulbs) + 12);
          addCandle(b, bp.x, bp.y, tz + 10, 9, 65, WHITE_M, GOLD_M);
        }
      }
      addChain(b, H, ctx.chainMm, caneM, 6);
      return b;
    }

    case "bakara-cage": {
      // 35091 BAKARA CAGE — Tall black vertical-bar birdcage (40 bars, domed top, 3 hoop rings, scalloped bottom) enclosing full Baccarat crystal candle chandelier
      const cageH = H * 0.92;
      const domeZ = cageH * 0.72;
      const botZ = H * 0.05;
      // 40 vertical black birdcage bars + dome curving to top ring + 4 horizontal hoop rings
      const nBars = 40;
      for (let i = 0; i < nBars; i++) {
        const a = rad(i * (360 / nBars));
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const pts: Vec3[] = [
          vec3(R * ca, R * sa, botZ),
          vec3(R * ca, R * sa, domeZ),
          vec3(R * 0.88 * ca, R * 0.88 * sa, domeZ + (cageH - domeZ) * 0.45),
          vec3(R * 0.52 * ca, R * 0.52 * sa, domeZ + (cageH - domeZ) * 0.82),
          vec3(R * 0.18 * ca, R * 0.18 * sa, cageH),
        ];
        b.parts.push(tagged("frame", tubePart(pts, 4.5, vec3(0, 0, 0), BLACK_M, { radialSegments: 5, tubularSegments: 14 })));
      }
      for (const zRing of [botZ, botZ + (domeZ - botZ) * 0.35, botZ + (domeZ - botZ) * 0.7, domeZ]) {
        b.parts.push(tagged("frame", torus(R, 9, vec3(0, 0, zRing), BLACK_M, { segments: 40 })));
      }
      b.parts.push(tagged("crown", torus(R * 0.18, 9, vec3(0, 0, cageH), BLACK_M, { segments: 20 })));
      // Inner full Baccarat crystal chandelier (cut-glass column + curved arms + 15 candles + dense crystal drops + crystal spire & tail)
      const innerR = R * 0.68;
      const chZ = botZ + (domeZ - botZ) * 0.56;
      b.parts.push(tagged("column", lathe([{ r: 16, z: botZ + 120 }, { r: 44, z: chZ - 140 }, { r: 62, z: chZ }, { r: 34, z: chZ + 160 }, { r: 48, z: domeZ - 60 }, { r: 14, z: cageH - 60 }], vec3(0, 0, 0), CRYSTAL, { segments: 18 })));
      const nArms = Math.max(12, Math.round(ctx.count) || 15);
      for (let i = 0; i < nArms; i++) {
        const p = polar(innerR, i * (360 / nArms));
        addScrollArm(b, vec3(0, 0, chZ - 40), vec3(p.x, p.y, chZ + 20), 6, 90, CRYSTAL);
        addCandle(b, p.x, p.y, chZ + 20, 11, 88, WHITE_M, CRYSTAL);
        // Long dense crystal teardrop strands hanging below each arm
        for (let j = 1; j <= 4; j++) {
          b.parts.push(tagged("crystal", sphere(12 + j * 2, vec3(p.x * (1 - j * 0.1), p.y * (1 - j * 0.1), chZ - 40 - j * 55), CRYSTAL, 6)));
        }
      }
      // Long central crystal tail descending through lower cage
      for (let k = 0; k < 6; k++) {
        b.parts.push(tagged("crystal", sphere(24 - k * 2, vec3(0, 0, chZ - 180 - k * 65), CRYSTAL, 6)));
      }
      addChain(b, cageH, ctx.chainMm, BLACK_M, 8);
      return b;
    }

    case "antler-chandelier": {
      // 15774 קרני צבי ארמאני — deer antlers round a brown hub, a candle standing on every antler.
      // Wave 2 round 2 2026-12-29 (Ravid: "not good enough, start it over. From the photo it seems to have
      // two layers, each with 6 horns facing up"): TWO rings of SIX antlers, the upper ring turned 30° so
      // its antlers sit between the lower ones. Each antler lies on its side as in the photo — a thick
      // beam out from the hub, nearly level (the lower ring sags a little first), turning UP at its end,
      // with its tines standing up and out off its back — so the crown is wide and open, its points all
      // facing up, not a bowl of spikes. Round 3 (Ravid: "take real measurements of real deer antlers"):
      // every antler is a red deer's, to the measured proportions in ANTLER, scaled to this crown — the
      // lower ring's beams 1.1 R long (0.76 of a real 86 cm beam at Ø120), the upper ring's 0.86 R. A brown column through the middle, a bronze cup under it. Every
      // candle stands in its cup on its antler's beam (Ravid's round 1 note). The beams are the row's colour
      // (its "קרן טבעית" brown, or its silver), their points pale.
      const beamM: MaterialRef = { colour: /^#[0-9a-f]{6}$/i.test(tone) ? tone : "#8a6a48", kind: "matte" };
      const tipM: MaterialRef = { colour: "#e3d6bf", kind: "matte" };
      const crownZ = H * 0.42;
      const tierGap = Math.min(170, H * 0.13);
      // The column the antlers grow from, and the bronze cup under it.
      b.parts.push(tagged("arms", cyl(R * 0.045, tierGap + 120, vec3(0, 0, crownZ - 30), beamM, R * 0.04, 12)));
      b.parts.push(tagged("frame", lathe([{ r: 6, z: -70 }, { r: R * 0.05, z: -50 }, { r: R * 0.09, z: -20 }, { r: R * 0.07, z: 0 }, { r: R * 0.05, z: 10 }], vec3(0, 0, crownZ), BRONZE_M, { segments: 18 })));
      const seats: Vec3[] = [];
      for (let i = 0; i < 6; i++) {
        const a = i * 60;
        const o = polar(R * 0.05, a);
        seats.push(antlerBeam(b, vec3(o.x, o.y, crownZ + 10), a, R * 1.1, -0.1, 0.5, beamM, tipM, i));
      }
      for (let i = 0; i < 6; i++) {
        const a = i * 60 + 30;
        const o = polar(R * 0.04, a);
        seats.push(antlerBeam(b, vec3(o.x, o.y, crownZ + 10 + tierGap), a, R * 0.86, 0.05, 0.42, beamM, tipM, i + 6));
      }
      // The candles stand ON the beams: a cup on the beam's back, the sleeve and its flame above it. Their
      // flames are small lights: at full strength twelve of them washed the brown antlers out to cream.
      const nCandles = Math.min(seats.length, Math.max(6, Math.round(ctx.count) || 12));
      const firstFlame = b.emitters.length;
      for (let i = 0; i < nCandles; i++) {
        const s = seats[(i % 2) * 6 + Math.floor(i / 2)]; // lower and upper ring in turn
        addCandle(b, s.x, s.y, s.z, 11, 70, { colour: "#efe6d4", kind: "matte" }, BRONZE_M);
      }
      for (let k = firstFlame; k < b.emitters.length; k++) b.emitters[k] = { ...b.emitters[k], strength: b.emitters[k].strength * 0.35 };
      const hubTop = crownZ - 30 + tierGap + 120;
      b.parts.push(tagged("chain", cyl(6, Math.max(80, H - hubTop), vec3(0, 0, hubTop), BRONZE_M, 6, 8)));
      addChain(b, H, ctx.chainMm, BRONZE_M, 6);
      return b;
    }

    case "floating-candle": {
      // 16895 נר לד מרחף — Very slender white LED taper candle (25mm x 300mm) with bright warm flame tip on near-invisible fishing line
      const cr = clamp(R, 10, 16);
      const bodyH = H * 0.85;
      const flameH = H * 0.15;
      b.parts.push(tagged("candles", cyl(cr, bodyH, vec3(0, 0, 0), { colour: "#faf7f0", kind: "matte" }, cr * 0.9, 14)));
      b.parts.push(tagged("candles", lathe([{ r: cr * 0.35, z: 0 }, { r: cr * 0.85, z: flameH * 0.32 }, { r: cr * 0.55, z: flameH * 0.68 }, { r: 1, z: flameH }], vec3(0, 0, bodyH), emissiveMaterial(ENVELOPE.bulb), { segments: 12 })));
      b.emitters.push({ at: vec3(0, 0, bodyH + flameH * 0.45), radiusMm: cr * 5, colour: ENVELOPE.bulb, strength: 0.9 });
      return b;
    }

    case "victorian-lantern": {
      // 16691 single white Victorian street lantern / 16693 trio on ornate S-scroll horizontal bar
      const whiteMetal: MaterialRef = { colour: "#f2f0ec", kind: "gloss" };
      if (variant === "trio") {
        victorianStarTrio(b, W, H, topWithChain, whiteMetal);
        return b;
      }
      // Wave 2 2026-12-28 (Ravid: "the top is smaller than the bottom"): the single lantern has its own
      // head, read off its photo (victorianSingleHead); the trio keeps addVictorianHead.
      victorianSingleHead(b, R, H * 0.94, whiteMetal);
      addChain(b, H * 0.94, ctx.chainMm, whiteMetal, 6);
      return b;
    }

    case "fairy-curtain": {
      // 34906 שנדליר כריסמס — Square cube frame on top from which dense glowing curtains of warm-white fairy lights drop down the full 3m height
      const topZ = H * 0.96;
      const sideW = Math.max(W, D) * 0.92;
      const half = sideW / 2;
      const strandM: MaterialRef = { colour: "#ffe9b8", kind: "emissive", opacity: 0.78 };
      const dotM: MaterialRef = { colour: "#fff3d1", kind: "emissive" };
      // White metal square frame at top
      b.parts.push(tagged("frame", box(sideW, 24, 24, vec3(0, half, topZ), WHITE_M)));
      b.parts.push(tagged("frame", box(sideW, 24, 24, vec3(0, -half, topZ), WHITE_M)));
      b.parts.push(tagged("frame", box(24, sideW, 24, vec3(half, 0, topZ), WHITE_M)));
      b.parts.push(tagged("frame", box(24, sideW, 24, vec3(-half, 0, topZ), WHITE_M)));
      // Dense glowing curtains along all 4 sides (14 strands per side, beads every 220mm)
      const perSide = 14;
      const dropH = topZ * 0.95;
      for (let i = 0; i < perSide; i++) {
        const s = -half + ((i + 0.5) / perSide) * sideW;
        const pts: [number, number][] = [
          [s, half],
          [s, -half],
          [half, s],
          [-half, s],
        ];
        for (const [px, py] of pts) {
          b.parts.push(tagged("crystal", cyl(2.2, dropH, vec3(px, py, topZ - dropH), strandM, 2.2, 4)));
          for (let k = 0; k < 8; k++) {
            const kz = topZ - (k + 0.5) * (dropH / 8) - ((i * 29) % 40);
            b.parts.push(tagged("bulb", sphere(12, vec3(px, py, Math.max(10, kz)), dotM, 6)));
          }
        }
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: half * 1.1, colour: "#ffe7b3", strength: 1.8 });
      addChain(b, H, ctx.chainMm, WHITE_M, 6);
      return b;
    }

    case "crystal-mini-pendant": {
      // 34953 תליון נטיפי קריסטל — Slim 3-tier miniature crystal chandelier pendant with cut-glass knops, tiny bulbs & faceted prism drops
      b.parts.push(tagged("column", lathe([{ r: 4, z: 0 }, { r: 16, z: H * 0.14 }, { r: 10, z: H * 0.4 }, { r: 16, z: H * 0.65 }, { r: 8, z: H * 0.95 }], vec3(0, 0, 0), CRYSTAL, { segments: 14 })));
      for (const [zf, rf, cnt] of [
        [0.24, 0.55, 6],
        [0.52, 0.85, 8],
        [0.78, 0.65, 6],
      ] as const) {
        const rr = R * rf;
        const zz = H * zf;
        b.parts.push(tagged("frame", torus(rr, 3, vec3(0, 0, zz), CHROME_M, { segments: 36 })));
        // A row of beads round the hoop, prisms hung close under it and swags of beads up to the stem.
        const w = clamp(R * 0.14, 10, 18);
        curtain(b, { r: rr, z: zz, lenMm: H * 0.19, widthMm: w, hang: "prism", material: CRYSTAL, backed: false });
        curtain(b, { r: rr * 0.62, z: zz + H * 0.03, lenMm: H * 0.2, widthMm: w * 0.8, hang: "beads", material: CRYSTAL, backed: false });
        for (let i = 0; i < cnt; i++) {
          const p = polar(1, i * (360 / cnt));
          for (let k = 1; k < 9; k++) {
            const t = k / 9;
            const q = 10 + (rr - 10) * t;
            b.instanced.push(octagonBead(w * 0.36, { at: vec3(p.x * q, p.y * q, zz + H * 0.13 * (1 - t) * (1 - t) + 4), material: CRYSTAL, piece: "crystal" }));
          }
        }
        b.parts.push(tagged("bulb", sphere(12, vec3(0, 0, zz + 16), WARM_GLOW, 8)));
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.4, colour: ENVELOPE.bulb, strength: 0.9 });
      addChain(b, H, ctx.chainMm, CHROME_M, 3);
      return b;
    }

    case "flower-ceiling-chand": {
      // 34926 תקרת פרחים מלאכותיים עם נברשות — Dense 3m canopy of cascading white wisteria strands + pink blooms radiating around a central crystal chandelier
      const topZ = H * 0.88;
      const whitePetal: MaterialRef = { colour: "#f7f4f8", kind: "petal" };
      const pinkPetal: MaterialRef = { colour: "#e8a0b8", kind: "petal" };
      const leafM = foliageMaterial("#6b8c5e");
      // Full-disc ceiling backing ring & grid
      b.parts.push(tagged("frame", torus(R * 0.95, 22, vec3(0, 0, topZ), WHITE_M, { segments: 36 })));
      b.parts.push(tagged("flowers", cyl(R * 0.95, 45, vec3(0, 0, topZ), leafM, R * 0.95, 28)));
      // Radiating dense cascading wisteria strands across the entire 3m disc (leaving central well for chandelier)
      const nStrands = 72;
      for (let i = 0; i < nStrands; i++) {
        const frac = 0.34 + 0.64 * Math.sqrt((i + 0.5) / nStrands);
        const p = polar(R * frac, i * 137.508);
        const len = H * (0.42 + 0.44 * (1 - frac * 0.5)) * (0.8 + 0.35 * ((i * 7) % 4) / 3);
        const mat = i % 5 === 0 ? pinkPetal : whitePetal;
        for (let k = 0; k < 5; k++) {
          const t = (k + 0.5) / 5;
          const br = clamp(55 * (1 - 0.55 * t), 22, 65);
          b.parts.push(tagged("flowers", { shape: "blob", r: br, at: vec3(p.x, p.y, topZ - t * len), seed: i * 13 + k + 1, lumps: 5, rough: 0.25, squash: 1.2, detail: 1, material: mat }));
        }
      }
      // Central sparkling crystal chandelier in the hub
      const chR = R * 0.28;
      const chTop = topZ;
      const chBot = H * 0.22;
      b.parts.push(tagged("column", cyl(18, chTop - chBot, vec3(0, 0, chBot), CRYSTAL, 14, 12)));
      for (const [rf, zf, cnt] of [[1, 0.58, 12], [0.65, 0.76, 8]] as const) {
        const rr = chR * rf;
        const zz = H * zf;
        b.parts.push(tagged("frame", torus(rr, 8, vec3(0, 0, zz), GOLD_M, { segments: 24 })));
        for (let k = 0; k < cnt; k++) {
          const cp = polar(rr, k * (360 / cnt));
          addCandle(b, cp.x, cp.y, zz, 10, 75, WHITE_M, CRYSTAL);
          b.parts.push(tagged("crystal", sphere(16, vec3(cp.x, cp.y, zz - 65), CRYSTAL, 6)));
        }
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.55), radiusMm: R * 0.75, colour: ENVELOPE.bulb, strength: 1.5 });
      addChain(b, H, ctx.chainMm, WHITE_M, 8);
      return b;
    }

    case "festoon-string": {
      const L = Math.max(W, 1000);
      if (variant === "bar-drops") {
        // 15805 פס נורות ליבון 3.2m — 3.2m black bar at top with 15 cables dropping up to 1.4m to large glowing G95 globe bulbs in dark sockets
        const barZ = H * 0.94;
        b.parts.push(tagged("frame", box(L, 42, 42, vec3(0, 0, barZ), BLACK_M)));
        const n = Math.max(8, Math.round(ctx.count) || 15);
        for (let i = 0; i < n; i++) {
          const x = -L * 0.46 + (i / (n - 1)) * (L * 0.92);
          // Every cable one length: the bulbs hang at ONE height, in one straight line under the bar
          // (Ravid's W1 note, 2026-12-28: "should be the same height and in one line").
          const drop = H * 0.8;
          b.parts.push(tagged("chain", cyl(3, drop, vec3(x, 0, barZ - drop), BLACK_M, 3, 6)));
          addEdisonBulb(b, x, 0, barZ - drop, 48, BLACK_M, true);
        }
        for (const sx of [-L * 0.38, L * 0.38]) b.parts.push(tagged("chain", cyl(3.5, Math.max(80, topWithChain - barZ), vec3(sx, 0, barZ + 42), BLACK_M, 3.5, 6)));
        return b;
      }
      // 16674 גרלנדת תאורה — Slack catenary black cable per metre with 3 large glowing warm globe bulbs on drop sockets
      const sag = Math.max(120, H * 0.9);
      const topZ = sag + 80;
      const pts: Vec3[] = [];
      for (let i = 0; i <= 16; i++) {
        const u = (i / 16) * 2 - 1;
        pts.push(vec3(u * (L / 2), 0, topZ - (1 - u * u) * sag));
      }
      b.parts.push(tagged("frame", tubePart(pts, 5, vec3(0, 0, 0), BLACK_M, { radialSegments: 6, tubularSegments: 20 })));
      for (const u of [-0.66, 0, 0.66]) {
        const pz = topZ - (1 - u * u) * sag;
        b.parts.push(tagged("frame", cyl(3.5, 36, vec3(u * (L / 2), 0, pz - 36), BLACK_M, 3.5, 6)));
        addEdisonBulb(b, u * (L / 2), 0, pz - 32, 32, BLACK_M, true);
      }
      return b;
    }

    case "molecule-branch": {
      // 34921 מולקולות 9 קנים — 2m linear branching black rod network with Y/T hub joints, chrome collars & 9 large amber G125 Edison globe bulbs
      const L = Math.max(W, 1800);
      const midZ = H * 0.56;
      // Spine + branching angled nodes along 2m span
      const hubs: Vec3[] = [
        vec3(-L * 0.34, -40, midZ + 20),
        vec3(-L * 0.12, 35, midZ - 15),
        vec3(L * 0.12, -30, midZ + 15),
        vec3(L * 0.34, 40, midZ - 20),
      ];
      for (let i = 1; i < hubs.length; i++) b.parts.push(tagged("arms", rod(hubs[i - 1], hubs[i], 8, BLACK_M, 8)));
      for (const hb of hubs) b.parts.push(tagged("frame", sphere(16, hb, BLACK_M, 10)));
      // 2 suspension rods up to canopy bar
      b.parts.push(tagged("chain", cyl(7, H - midZ, vec3(-L * 0.18, 0, midZ), BLACK_M, 7, 8)));
      b.parts.push(tagged("chain", cyl(7, H - midZ, vec3(L * 0.18, 0, midZ), BLACK_M, 7, 8)));
      b.parts.push(tagged("crown", box(L * 0.45, 70, 22, vec3(0, 0, H - 22), BLACK_M)));
      // 9 branching arms ending in black sockets + chrome collar rings + large amber G125 globe bulbs
      const branches: [number, number, number, number][] = [
        [0, -L * 0.48, -140, midZ + 110],
        [0, -L * 0.38, 170, midZ - 120],
        [1, -L * 0.22, -180, midZ - 130],
        [1, -L * 0.06, 160, midZ + 130],
        [1, 0, -20, midZ - 165],
        [2, L * 0.08, 175, midZ - 115],
        [2, L * 0.2, -165, midZ + 125],
        [3, L * 0.36, -155, midZ - 130],
        [3, L * 0.48, 145, midZ + 115],
      ];
      for (const [hi, tx, ty, tz] of branches) {
        const hb = hubs[hi];
        const tip = vec3(tx, ty, tz);
        b.parts.push(tagged("arms", rod(hb, tip, 7, BLACK_M, 8)));
        b.parts.push(tagged("frame", cyl(22, 42, vec3(tx, ty, tz - 20), BLACK_M, 22, 12)));
        b.parts.push(tagged("frame", cyl(24, 12, vec3(tx, ty, tz - 26), CHROME_M, 24, 14)));
        addBulb(b, {
          at: vec3(tx, ty, tz - 146),
          topZ: tz - 18,
          shape: "g125",
          radiusMm: 64,
          heightMm: 128,
          filament: "hairpin",
          today: {
            envelope: tagged("bulb", sphere(64, vec3(tx, ty, tz - 82), { colour: "#e8b458", kind: "glass", opacity: 0.42 }, 16)),
            filament: tagged("bulb", cyl(3, 62, vec3(tx, ty, tz - 112), FILAMENT, 3, 6)),
            emitter: { at: vec3(tx, ty, tz - 82), radiusMm: 160, colour: ENVELOPE.bulb, strength: 0.75 },
          },
        });
      }
      return b;
    }

    case "architect-spider": {
      if (variant === "aquarium") {
        // 42313 AQUARIUM — Dark bronze industrial cage of arched bars + 2 flat rings + 14 bare Edison bulbs standing on sockets + 7 clear glass jars hanging below
        const ring1Z = H * 0.38;
        const ring2Z = H * 0.64;
        const r1 = R * 0.96;
        const r2 = R * 0.62;
        b.parts.push(tagged("frame", torus(r1, 14, vec3(0, 0, ring1Z), BRONZE_M, { segments: 36 })));
        b.parts.push(tagged("frame", torus(r2, 12, vec3(0, 0, ring2Z), BRONZE_M, { segments: 32 })));
        b.parts.push(tagged("crown", cyl(42, 40, vec3(0, 0, H * 0.9), BRONZE_M, 32, 16)));
        for (let i = 0; i < 6; i++) {
          const a = rad(i * 60);
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          b.parts.push(tagged("frame", tubePart([vec3(r1 * ca, r1 * sa, ring1Z), vec3(r2 * 1.02 * ca, r2 * 1.02 * sa, ring2Z), vec3(28 * ca, 28 * sa, H * 0.9)], 7, vec3(0, 0, 0), BRONZE_M)));
        }
        // Standing bare Edison bulbs on sockets around both rings (8 lower, 6 upper)
        for (const [rr, zz, cnt] of [[r1, ring1Z, 8], [r2, ring2Z, 6]] as const) {
          for (let i = 0; i < cnt; i++) {
            const p = polar(rr, i * (360 / cnt) + 15);
            b.parts.push(tagged("frame", cyl(18, 42, vec3(p.x, p.y, zz + 10), BLACK_M, 18, 12)));
            addBulb(b, {
              at: vec3(p.x, p.y, zz + 50),
              topZ: zz + 118,
              shape: "globe",
              radiusMm: 34,
              heightMm: 68,
              filament: "hairpin",
              today: {
                envelope: tagged("bulb", sphere(34, vec3(p.x, p.y, zz + 84), { colour: "#f4d18c", kind: "glass", opacity: 0.38 }, 12)),
                filament: tagged("bulb", cyl(2.5, 42, vec3(p.x, p.y, zz + 62), FILAMENT, 2.5, 6)),
              },
            });
          }
        }
        // 7 clear glass aquarium jars hanging in U-cradles below the rings (4 lower, 3 upper)
        for (const [rr, zz, cnt] of [[r1 * 0.85, ring1Z, 4], [r2 * 0.78, ring2Z, 3]] as const) {
          for (let i = 0; i < cnt; i++) {
            const p = polar(rr, i * (360 / cnt) + 45);
            const jh = clamp(H * 0.24, 150, 210);
            const jr = clamp(R * 0.14, 52, 72);
            b.parts.push(tagged("globes", lathe([{ r: 4, z: 0 }, { r: jr * 0.9, z: 16 }, { r: jr, z: 36 }, { r: jr, z: jh }], vec3(p.x, p.y, zz - jh - 18), CLEAR_GLASS, { segments: 20 })));
            b.parts.push(tagged("frame", torus(jr + 3, 4, vec3(p.x, p.y, zz - 18), BRONZE_M, { segments: 20 })));
          }
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.55), radiusMm: R * 0.85, colour: ENVELOPE.bulb, strength: 1.1 });
        addChain(b, H * 0.94, ctx.chainMm, BRONZE_M, 7);
        return b;
      }
      // 34920 ספיידר משרדי — Open black hoop ring on 4 cables + 16 jointed parallelogram architect desk-lamp arms with black dome shades aimed outward
      const ringR = R * 0.32;
      const ringZ = H * 0.32;
      b.parts.push(tagged("frame", lathe([{ r: ringR, z: 0 }, { r: ringR, z: 68 }], vec3(0, 0, ringZ), BLACK_M, { segments: 32 })));
      for (let i = 0; i < 4; i++) {
        const p = polar(ringR, i * 90);
        b.parts.push(tagged("chain", cyl(2.5, H - ringZ, vec3(p.x, p.y, ringZ + 68), BLACK_M, 2.5, 6)));
      }
      const nArms = Math.max(12, Math.round(ctx.count) || 16);
      for (let i = 0; i < nArms; i++) {
        const a = rad(i * (360 / nArms));
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const hi = i % 2 === 0;
        const elbowR = R * (hi ? 0.58 : 0.64);
        const elbowZ = ringZ + H * (hi ? 0.44 : 0.24);
        const tipR = R * (hi ? 0.92 : 0.98);
        const tipZ = ringZ + H * (hi ? 0.52 : 0.14);
        // Parallel lower & upper architect bars + elbow knuckle
        const p0 = vec3(ringR * ca, ringR * sa, ringZ + 34);
        const pElb = vec3(elbowR * ca, elbowR * sa, elbowZ);
        const pTip = vec3(tipR * ca, tipR * sa, tipZ);
        b.parts.push(tagged("arms", rod(p0, pElb, 5, BLACK_M, 6)));
        b.parts.push(tagged("arms", rod(vec3(p0.x, p0.y, p0.z + 24), vec3(pElb.x, pElb.y, pElb.z + 24), 4, BLACK_M, 6)));
        b.parts.push(tagged("frame", sphere(12, pElb, BLACK_M, 8)));
        b.parts.push(tagged("arms", rod(pElb, pTip, 5, BLACK_M, 6)));
        // Architect dome desk-lamp shade + glowing white underside
        const shR = clamp(R * 0.11, 75, 115);
        b.parts.push(tagged("armShades", lathe([{ r: shR, z: 0 }, { r: shR * 0.88, z: shR * 0.65 }, { r: shR * 0.36, z: shR * 1.15 }], vec3(pTip.x, pTip.y, pTip.z - shR), { ...BLACK_M, twoSided: true }, { segments: 18 })));
        b.parts.push(tagged("bulb", sphere(shR * 0.35, vec3(pTip.x, pTip.y, pTip.z - shR * 0.72), WARM_GLOW, 8)));
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 0.9, colour: ENVELOPE.bulb, strength: 1.2 });
      addChain(b, H, ctx.chainMm, BLACK_M, 5);
      return b;
    }

    case "lens-hoop": {
      // 34923 חישוק DECORATION LAMP — Flat black iron hoop on 4 rigid black rods to brass-capped hub + 12 brass candle cups fronted by ribbed clear glass Fresnel lens discs
      const hoopZ = H * 0.18;
      const hubZ = H * 0.88;
      // Flat black iron band hoop
      b.parts.push(tagged("frame", lathe([{ r: R, z: 0 }, { r: R, z: 48 }], vec3(0, 0, hoopZ), BLACK_M, { segments: 44 })));
      b.parts.push(tagged("frame", torus(R, 8, vec3(0, 0, hoopZ), BLACK_M, { segments: 44 })));
      b.parts.push(tagged("frame", torus(R, 8, vec3(0, 0, hoopZ + 48), BLACK_M, { segments: 44 })));
      // 4 rigid straight black rods up to central brass-capped hub
      b.parts.push(tagged("crown", cyl(32, 62, vec3(0, 0, hubZ - 30), BLACK_M, 24, 16)));
      b.parts.push(tagged("crown", sphere(20, vec3(0, 0, hubZ + 36), BRASS_M, 12)));
      for (let i = 0; i < 4; i++) {
        const p = polar(R * 0.98, i * 90 + 45);
        b.parts.push(tagged("frame", rod(vec3(p.x, p.y, hoopZ + 48), vec3(0, 0, hubZ), 7, BLACK_M, 8)));
      }
      // 12 antique-brass candle cups + flame bulbs + outward-facing concentric ribbed Fresnel glass lens discs
      const nLights = Math.max(8, Math.round(ctx.count) || 12);
      const lensR = clamp(R * 0.145, 52, 74);
      for (let i = 0; i < nLights; i++) {
        const degA = i * (360 / nLights);
        const p = polar(R * 0.92, degA);
        addCandle(b, p.x, p.y, hoopZ + 42, 9, 55, BRASS_M, BRASS_M);
        const lp = polar(R * 1.07, degA);
        b.parts.push(tagged("globes", { shape: "cylinder", rTop: lensR, rBottom: lensR, h: 14, at: vec3(lp.x, lp.y, hoopZ + 95), rotDeg: degA - 90, tiltDeg: 90, segments: 24, material: CLEAR_GLASS }));
        b.parts.push(tagged("frame", torus(lensR, 4, vec3(lp.x, lp.y, hoopZ + 95), BRASS_M, { segments: 20, rotDeg: degA - 90, tiltDeg: 90 })));
      }
      b.emitters.push({ at: vec3(0, 0, hoopZ + 90), radiusMm: R * 0.95, colour: ENVELOPE.bulb, strength: 1.1 });
      addChain(b, hubZ + 48, ctx.chainMm, BLACK_M, 7);
      return b;
    }

    case "orbit-bulbs": {
      // 46356 ORBIT 3 קומות — 3 dark-bronze rings stacked close together in shallow cake on spider rods from central hub, ringed by ~96 exposed glowing teardrop bulbs
      const topZ = H * 0.62;
      const hubZ = H * 0.92;
      const rings: [number, number, number][] = [
        [R, topZ, 40],
        [R * 0.72, topZ - R * 0.16, 32],
        [R * 0.44, topZ - R * 0.32, 22],
      ];
      const orbitM = frameMetalOr(frame, BRONZE_M);
      b.parts.push(tagged("crown", cyl(48, 56, vec3(0, 0, hubZ - 28), orbitM, 34, 18)));
      b.parts.push(tagged("column", cyl(12, H * 0.72, vec3(0, 0, topZ - R * 0.44), orbitM, 12, 10)));
      b.parts.push(tagged("frame", sphere(26, vec3(0, 0, topZ - R * 0.46), orbitM, 12)));
      for (let i = 0; i < 8; i++) {
        const p = polar(R, i * 45);
        b.parts.push(tagged("frame", rod(vec3(0, 0, hubZ), vec3(p.x, p.y, topZ), 6, orbitM, 6)));
      }
      for (const [rr, zz, cnt] of rings) {
        b.parts.push(tagged("frame", torus(rr, 14, vec3(0, 0, zz), orbitM, { segments: 44 })));
        for (let i = 0; i < cnt; i++) {
          const p = polar(rr, i * (360 / cnt));
          b.parts.push(tagged("frame", cyl(8, 22, vec3(p.x, p.y, zz - 26), orbitM, 8, 8)));
          b.parts.push(tagged("bulb", sphere(20, vec3(p.x, p.y, zz - 48), WARM_GLOW, 8)));
        }
        b.emitters.push({ at: vec3(0, 0, zz - 45), radiusMm: rr * 0.9, colour: ENVELOPE.bulb, strength: 0.9 });
      }
      addChain(b, hubZ + 28, ctx.chainMm, orbitM, 9);
      return b;
    }

    case "tiffany-ring": {
      // 15632 6-light / 15635 7-light embossed brown iron ring + scrolled arms + leaded stained-glass teardrops (+ large central Tiffany bell on 7-light) / 15631 single Tiffany pear
      const redJewel: MaterialRef = { colour: "#b8242e", kind: "glass", opacity: 0.8 };
      const greenJewel: MaterialRef = { colour: "#2f7a44", kind: "glass", opacity: 0.8 };
      const addTiffanyTeardrop = (cx: number, cy: number, topZ: number, tr: number, th: number) => {
        const z0 = topZ - th;
        // Leaded panes (measured off 15631's photograph, 2026-12-31): amber scrolls and red buds on a green and
        // cream ground round the belly, cream panes up the long neck.
        const cream = ["#f3dfae", "#efd59a"];
        const belly = curved([{ r: tr * 0.16, z: 0 }, { r: tr * 0.62, z: th * 0.09 }, { r: tr * 0.93, z: th * 0.24 }, { r: tr, z: th * 0.36 }], 6);
        const neck = curved([{ r: tr * 0.97, z: th * 0.39 }, { r: tr * 0.7, z: th * 0.52 }, { r: tr * 0.42, z: th * 0.72 }, { r: tr * 0.2, z: th }], 6);
        const round = tr > 160 ? 28 : 16;
        leaded(b, belly, vec3(cx, cy, z0), round, [["#e8a13a", "#f0cf8a"], ["#f3e2b8", "#d9822b", "#f3e2b8", "#7f9a5a"], ["#d9822b", "#f3e2b8", "#b3262c", "#f3e2b8"], ["#8aa36a", "#efd59a", "#c98a2e", "#efd59a"]], BRONZE_M, clamp(tr * 0.009, 1.2, 2.4));
        leaded(b, neck, vec3(cx, cy, z0), round, [["#c23a34", "#e8a13a", "#7f9a5a", "#e8a13a"], cream, cream, ["#efd59a", "#d9a24a"], cream, cream], BRONZE_M, clamp(tr * 0.009, 1.2, 2.4));
        // The rim between them, cast bronze set with jewels.
        b.parts.push(tagged("frame", lathe([{ r: tr, z: 0 }, { r: tr * 1.03, z: th * 0.008 }, { r: tr * 1.03, z: th * 0.024 }, { r: tr * 0.97, z: th * 0.034 }], vec3(cx, cy, z0 + th * 0.358), BRONZE_M, { segments: 48 })));
        for (let k = 0; k < 12; k++) {
          const jp = polar(tr * 1.03, k * 30);
          b.parts.push(tagged("crystal", sphere(clamp(tr * 0.035, 4, 10), vec3(cx + jp.x, cy + jp.y, z0 + th * 0.374), k % 2 === 0 ? redJewel : greenJewel, 12)));
        }
        b.parts.push(tagged("frame", lathe(curved([{ r: 2, z: 0 }, { r: tr * 0.05, z: th * 0.03 }, { r: tr * 0.03, z: th * 0.05 }, { r: tr * 0.17, z: th * 0.085 }], 4), vec3(cx, cy, z0 - th * 0.08), BRONZE_M, { segments: 20 })));
        b.parts.push(tagged("frame", lathe([{ r: tr * 0.21, z: 0 }, { r: tr * 0.22, z: th * 0.02 }, { r: tr * 0.08, z: th * 0.07 }], vec3(cx, cy, z0 + th * 0.985), BRONZE_M, { segments: 20 })));
      };
      if (variant === "single") {
        // 15631 single large Tiffany stained-glass pear pendant with curly iron hanger & bronze filigree crown band
        addTiffanyTeardrop(0, 0, H * 0.82, R * 0.95, H * 0.68);
        for (let i = 0; i < 4; i++) {
          const a = rad(i * 90);
          b.parts.push(tagged("frame", tubePart([vec3(R * 0.16 * Math.cos(a), R * 0.16 * Math.sin(a), H * 0.83), vec3(R * 0.3 * Math.cos(a), R * 0.3 * Math.sin(a), H * 0.9), vec3(12 * Math.cos(a), 12 * Math.sin(a), H)], 6, vec3(0, 0, 0), BRONZE_M)));
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.45), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
        addChain(b, H, ctx.chainMm, BRONZE_M, 6);
        return b;
      }
      // 6-light or 7-light embossed brown iron ring on heavy chains
      const hasCenter = variant === "7light" || (ctx.count ?? 6) >= 7;
      const ringZ = hasCenter ? H * 0.62 : H * 0.56;
      const ringR = R * 0.68;
      b.parts.push(tagged("frame", lathe([{ r: ringR, z: 0 }, { r: ringR, z: 85 }], vec3(0, 0, ringZ), BRONZE_M, { segments: 32, relief: { kind: "ribbed", count: 24, depthMm: 4 } })));
      b.parts.push(tagged("frame", torus(ringR, 10, vec3(0, 0, ringZ), BRONZE_M, { segments: 32 })));
      b.parts.push(tagged("frame", torus(ringR, 10, vec3(0, 0, ringZ + 85), BRONZE_M, { segments: 32 })));
      for (let i = 0; i < 6; i++) {
        const degA = i * 60;
        const pIn = polar(ringR, degA);
        const pOut = polar(R * 0.92, degA);
        b.parts.push(tagged("arms", tubePart([vec3(pIn.x, pIn.y, ringZ + 42), vec3(pOut.x * 0.9, pOut.y * 0.9, ringZ + 125), vec3(pOut.x, pOut.y, ringZ + 55)], 8, vec3(0, 0, 0), BRONZE_M)));
        addTiffanyTeardrop(pOut.x, pOut.y, ringZ + 50, clamp(R * 0.21, 95, 140), clamp(R * 0.21, 95, 140) * 2.5);
        if (i % 2 === 0) b.parts.push(tagged("chain", rod(vec3(pIn.x, pIn.y, ringZ + 85), vec3(0, 0, H * 0.95), 6, BRONZE_M, 6)));
      }
      if (hasCenter) {
        // Large central Tiffany bell shade hanging below the ring on scrolled bracket
        const bellR = R * 0.44;
        const bellH = H * 0.32;
        const bellZ = H * 0.08;
        addTiffanyTeardrop(0, 0, bellZ + bellH, bellR, bellH * 1.15);
        b.parts.push(tagged("column", cyl(10, ringZ - (bellZ + bellH) + 60, vec3(0, 0, bellZ + bellH), BRONZE_M, 10, 10)));
      }
      b.emitters.push({ at: vec3(0, 0, ringZ - 40), radiusMm: R * 0.9, colour: ENVELOPE.bulb, strength: 1.2 });
      addChain(b, H * 0.95, ctx.chainMm, BRONZE_M, 8);
      return b;
    }

    case "bamboo-crescent": {
      // 34974 סהרון במבוק — Open 180° half-ring (crescent 4.7m x 2.35m) hanging thick knotted natural bamboo poles + bare Edison bulbs
      const arcR = W / 2;
      const topZ = H * 0.95;
      // Open half-ring arc tube (-90° to +90° shifted so it sits cleanly inside W x D)
      const arcPts: Vec3[] = [];
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI; // 0..pi
        arcPts.push(vec3(Math.cos(a) * arcR, Math.sin(a) * D - D * 0.5, topZ));
      }
      b.parts.push(tagged("frame", tubePart(arcPts, 18, vec3(0, 0, 0), BRONZE_M, { radialSegments: 8, tubularSegments: 32 })));
      // 42 bamboo canes hanging along the open crescent arc, every one the same length on its short wire,
      // their feet in one level (Ravid's W1 note, 2026-12-28: "its במבוק we should add, should be the
      // same height"): a cane is bamboo — a satin straw-gold culm, a raised ridge at every node — never
      // the plank-textured wood cylinder it was (bambooCane).
      const nPoles = 42;
      const wireMm = 70;
      const caneLen = H * 0.82;
      for (let i = 0; i < nPoles; i++) {
        const a = (i / (nPoles - 1)) * Math.PI;
        const px = Math.cos(a) * arcR;
        const py = Math.sin(a) * D - D * 0.5;
        const pR = 28 + (i % 3) * 4;
        b.parts.push(tagged("chain", cyl(2, wireMm, vec3(px, py, topZ - wireMm), BLACK_M, 2, 4)));
        bambooCane(b, px, py, topZ - wireMm, caneLen, pR, i);
      }
      // 12 bare Edison bulbs on cords between the canes, all at one height in the canes' upper third
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) / 12) * Math.PI;
        const px = Math.cos(a) * (arcR * 0.92);
        const py = Math.sin(a) * (D * 0.92) - D * 0.46;
        const drop = H * 0.3;
        b.parts.push(tagged("chain", cyl(3, drop, vec3(px, py, topZ - drop), BLACK_M, 3, 5)));
        addEdisonBulb(b, px, py, topZ - drop, 46, BLACK_M, true);
      }
      addChain(b, topZ, ctx.chainMm, BRONZE_M, 8);
      return b;
    }

    case "bamboo-field": {
      const poleM = materialRefOf("wood", "#c69e5d");
      const nodeM = materialRefOf("wood", "#8c6530");
      const shadeM = materialRefOf("rattan", "#d4b074");
      const topZ = H * 0.95;
      if (variant === "round-2ring") {
        // 34973 שנדליר במבוק עגול 4.5m — 2 concentric rings of thick bamboo poles (inner ring hangs lower) + glowing Edison globes + monstera leaves
        const leafM = foliageMaterial("#3a6e34");
        for (const [tr, drop, pLen, cnt] of [
          [R, 0, H * 0.62, 56],
          [R * 0.66, H * 0.24, H * 0.68, 38],
        ] as const) {
          b.parts.push(tagged("frame", torus(tr, 18, vec3(0, 0, topZ - drop), BRONZE_M, { segments: 44 })));
          for (let i = 0; i < cnt; i++) {
            const p = polar(tr, i * (360 / cnt));
            const len = pLen * (0.86 + 0.2 * (((i * 3) % 4) / 3));
            const pr = 26 + (i % 3) * 4;
            b.parts.push(tagged("crystal", cyl(pr, len, vec3(p.x, p.y, topZ - drop - len), poleM, pr * 0.92, 8)));
            b.parts.push(tagged("crystal", torus(pr + 2, 3.5, vec3(p.x, p.y, topZ - drop - len * 0.5), nodeM, { segments: 8 })));
          }
        }
        // Monstera foliage fronds woven around the top ring
        for (let i = 0; i < 16; i++) {
          const p = polar(R * 0.98, i * 22.5);
          b.parts.push(tagged("flowers", { shape: "frond", len: 360, w: 240, at: vec3(p.x, p.y, topZ - 60), rotDeg: i * 22.5 - 90, liftDeg: -10, droopDeg: 35, leaflets: 7, material: leafM }));
        }
        // 15 glowing Edison globe bulbs at staggered heights inside
        for (let i = 0; i < 15; i++) {
          const p = polar(R * (0.2 + 0.62 * (i / 15)), i * 137.508);
          const drop = H * (0.25 + 0.55 * (((i * 5) % 5) / 4));
          b.parts.push(tagged("chain", cyl(3, drop, vec3(p.x, p.y, topZ - drop), BLACK_M, 3, 5)));
          addEdisonBulb(b, p.x, p.y, topZ - drop, 58, BLACK_M, true);
        }
        addChain(b, topZ, ctx.chainMm, BRONZE_M, 10);
        return b;
      }
      // 34972 שנדליר במבוק מלבן 6x3m — Full field of thick bamboo poles across the entire 6x3m rectangle + ~18 woven straw teardrop/cone shades with Edison bulbs
      b.parts.push(tagged("frame", box(W, 32, 32, vec3(0, D / 2, topZ), BRONZE_M)));
      b.parts.push(tagged("frame", box(W, 32, 32, vec3(0, -D / 2, topZ), BRONZE_M)));
      b.parts.push(tagged("frame", box(32, D, 32, vec3(W / 2, 0, topZ), BRONZE_M)));
      b.parts.push(tagged("frame", box(32, D, 32, vec3(-W / 2, 0, topZ), BRONZE_M)));
      // Grid of 72 bamboo poles distributed throughout the entire 6x3m ceiling area
      const nx = 12;
      const ny = 6;
      for (let ix = 0; ix < nx; ix++) {
        for (let iy = 0; iy < ny; iy++) {
          const px = -W * 0.46 + (ix / (nx - 1)) * (W * 0.92) + (((ix * 13 + iy * 7) % 5) - 2) * 35;
          const py = -D * 0.44 + (iy / (ny - 1)) * (D * 0.88) + (((ix * 7 + iy * 11) % 5) - 2) * 35;
          const pLen = H * (0.48 + 0.46 * (((ix * 5 + iy * 3) % 6) / 5));
          b.parts.push(tagged("crystal", cyl(26, pLen, vec3(px, py, topZ - pLen), poleM, 24, 8)));
        }
      }
      // 18 woven straw bell/cone shades with glowing Edison bulbs scattered throughout
      for (let i = 0; i < 18; i++) {
        const ix = i % 6;
        const iy = Math.floor(i / 6);
        const px = -W * 0.4 + (ix / 5) * (W * 0.8);
        const py = -D * 0.32 + (iy / 2) * (D * 0.64);
        const drop = H * (0.28 + 0.46 * (((i * 7) % 5) / 4));
        const sz = topZ - drop;
        b.parts.push(tagged("chain", cyl(3, drop, vec3(px, py, sz), BLACK_M, 3, 5)));
        b.parts.push(tagged("globes", lathe([{ r: 165, z: 0 }, { r: 130, z: 120 }, { r: 42, z: 240 }], vec3(px, py, sz - 240), { ...shadeM, twoSided: true }, { segments: 18 })));
        addEdisonBulb(b, px, py, sz - 40, 44, BLACK_M, true);
      }
      addChain(b, topZ, ctx.chainMm, BRONZE_M, 10);
      return b;
    }

    case "sleeper-beam": {
      // 15806 קורת אדן רכבת — Heavy chunky reclaimed timber sleeper beam (~20x20cm) hung on iron straps + 15 black cables looping over & dropping to varied lengths with large Edison teardrop bulbs
      const L = Math.max(W, 1100);
      const beamH = clamp(D, 170, 220);
      const beamZ = H * 0.82;
      const timberM = materialRefOf("wood", "#5a3d24");
      b.parts.push(tagged("frame", box(L, beamH, beamH, vec3(0, 0, beamZ), timberM)));
      // Iron mounting straps & rods up to ceiling
      for (const sx of [-L * 0.36, L * 0.36]) {
        b.parts.push(tagged("frame", box(28, beamH + 14, beamH + 14, vec3(sx, 0, beamZ - 7), BLACK_M)));
        b.parts.push(tagged("chain", cyl(7, Math.max(120, topWithChain - (beamZ + beamH)), vec3(sx, 0, beamZ + beamH), BLACK_M, 7, 8)));
      }
      // 15 cables looping over the sleeper and dropping to strongly varied heights (0.3m .. 1.2m) with large Edison teardrop bulbs
      const n = Math.max(10, Math.round(ctx.count) || 15);
      for (let i = 0; i < n; i++) {
        const px = -L * 0.44 + (i / (n - 1)) * (L * 0.88);
        const sideY = (i % 2 === 0 ? 1 : -1) * (beamH * 0.54);
        const drop = H * (0.2 + 0.56 * (((i * 7) % 6) / 5));
        b.parts.push(tagged("frame", torus(beamH * 0.54, 4.5, vec3(px, 0, beamZ + beamH * 0.5), BLACK_M, { segments: 18, tiltDeg: 90, rotDeg: 90 })));
        b.parts.push(tagged("chain", cyl(3.5, drop, vec3(px, sideY, beamZ - drop), BLACK_M, 3.5, 6)));
        addEdisonBulb(b, px, sideY, beamZ - drop, 38, BLACK_M, false);
      }
      return b;
    }

    case "edison-wheel": {
      if (variant === "boat-cloud") {
        // 34925 בוט מנורות ליבון (2x0.8m) — Rectangular frame with ~56 Edison bulbs filling the whole rectangle, longest down the centre forming a boat/keel profile
        const topZ = H * 0.95;
        b.parts.push(tagged("frame", box(W, 24, 24, vec3(0, D / 2, topZ), BLACK_M)));
        b.parts.push(tagged("frame", box(W, 24, 24, vec3(0, -D / 2, topZ), BLACK_M)));
        b.parts.push(tagged("frame", box(24, D, 24, vec3(W / 2, 0, topZ), BLACK_M)));
        b.parts.push(tagged("frame", box(24, D, 24, vec3(-W / 2, 0, topZ), BLACK_M)));
        const cols = 12;
        const rowsN = 5;
        for (let ix = 0; ix < cols; ix++) {
          for (let iy = 0; iy < rowsN; iy++) {
            const fx = (ix / (cols - 1)) * 2 - 1;
            const fy = (iy / (rowsN - 1)) * 2 - 1;
            const px = fx * (W * 0.45);
            const py = fy * (D * 0.44);
            // Every bulb at ONE height (Ravid's W1 note, 2026-12-28: "should be at the same height") —
            // the keel of longer cords down the middle was the classification's reading, not the photo's.
            const drop = H * 0.86;
            b.parts.push(tagged("chain", cyl(2.2, drop, vec3(px, py, topZ - drop), BLACK_M, 2.2, 5)));
            addEdisonBulb(b, px, py, topZ - drop, 28, BLACK_M, false);
          }
        }
        addChain(b, topZ, ctx.chainMm, BLACK_M, 6);
        return b;
      }
      // 15802 מובייל אדיסון 2m — 2m black iron wheel (hoop + X spokes + fan wires to central rod) with 48 Edison bulbs filling the wheel in an inverted cone
      const wheelZ = H * 0.72;
      const hubZ = H * 0.96;
      b.parts.push(tagged("frame", torus(R, 16, vec3(0, 0, wheelZ), BLACK_M, { segments: 44 })));
      b.parts.push(tagged("frame", torus(R * 0.54, 10, vec3(0, 0, wheelZ), BLACK_M, { segments: 32 })));
      for (let i = 0; i < 4; i++) {
        const p = polar(R, i * 90);
        b.parts.push(tagged("frame", rod(vec3(-p.x, -p.y, wheelZ), vec3(p.x, p.y, wheelZ), 9, BLACK_M, 6)));
      }
      // Fan of 12 suspension wires from wheel to upper central rod
      b.parts.push(tagged("column", cyl(12, H * 0.28, vec3(0, 0, wheelZ), BLACK_M, 12, 10)));
      for (let i = 0; i < 12; i++) {
        const p = polar(R, i * 30);
        b.parts.push(tagged("chain", rod(vec3(p.x, p.y, wheelZ), vec3(0, 0, hubZ), 3, BLACK_M, 5)));
      }
      // 48 Edison bulbs across entire wheel forming inverted cone (outer short, inner long)
      const nBulbs = 48;
      for (let i = 0; i < nBulbs; i++) {
        const frac = Math.sqrt((i + 0.5) / nBulbs);
        const p = polar(R * 0.94 * frac, i * 137.508);
        const drop = H * (0.14 + 0.52 * (1 - frac * 0.85));
        b.parts.push(tagged("chain", cyl(2.2, drop, vec3(p.x, p.y, wheelZ - drop), BLACK_M, 2.2, 5)));
        addEdisonBulb(b, p.x, p.y, wheelZ - drop, 32, BLACK_M, false);
      }
      addChain(b, hubZ, ctx.chainMm, BLACK_M, 8);
      return b;
    }

    case "clam-shell": {
      // 16675 aluminium & 15783 copper — Elongated 2:1 almond/clam shell split diagonally open with glowing white inner shell on thin cables
      const L = Math.max(W, 560);
      // Second try on 16675 (Ravid: "the shape needs to be like an (American) football, not a soccer
      // ball"): read off the photo, each shell is ~2.4 times as long as it is across, its cross-section
      // about as wide as it is high — so the aluminium one is 0.42 of its length across, not 0.68
      // (end-on it read round). Copper (15783) as it was.
      const dep = Math.min(D, L * (variant === "copper" ? 0.68 : 0.42));
      const halfL = L / 2;
      const halfD = dep / 2;
      // Wave 2 2026-12-28 (Ravid on 16675: "the top needs to be silver"): CHROME_M's pale tint read white in
      // the product's lit room; the aluminium shell is a darker, mirror-polished silver. Copper unchanged.
      const outerM = variant === "copper" ? COPPER_M : { ...metalMaterial("#a4aab2"), shine: "gloss" as const };
      const innerGlow: MaterialRef = { colour: "#fff6e6", kind: "emissive", opacity: 0.95 };
      const uN = 18;
      const vN = 10;
      const topRows: Vec3[][] = [];
      const botRows: Vec3[][] = [];
      for (let v = 0; v <= vN; v++) {
        const phi = (v / vN) * Math.PI; // across arch
        const rowTop: Vec3[] = [];
        const rowBot: Vec3[] = [];
        for (let u = 0; u <= uN; u++) {
          const s = (u / uN) * 2 - 1; // -1..1 pointed ends
          const almond = Math.max(0.02, 1 - s * s);
          const x = s * halfL;
          // Top polished shell tilted open toward +y
          const yT = Math.cos(phi) * halfD * almond;
          const zT = H * 0.5 + Math.sin(phi) * (H * 0.46) * almond + Math.max(0, yT / halfD) * H * 0.14;
          rowTop.push(vec3(x, yT, zT));
          // Lower white glowing inner shell nested & gaping open on +y side
          const yB = Math.cos(phi) * halfD * 0.88 * almond;
          const zB = H * 0.44 - Math.sin(phi) * (H * 0.36) * almond - Math.max(0, yB / halfD) * H * 0.1;
          rowBot.push(vec3(x, yB, zB));
        }
        topRows.push(rowTop);
        botRows.push(rowBot);
      }
      b.parts.push(tagged("globes", { shape: "sheet", rows: topRows, at: vec3(0, 0, 0), material: { ...outerM, twoSided: true } }));
      b.parts.push(tagged("bulb", { shape: "sheet", rows: botRows, at: vec3(0, 0, 0), material: { ...innerGlow, twoSided: true } }));
      b.emitters.push({ at: vec3(0, halfD * 0.3, H * 0.46), radiusMm: halfL * 0.8, colour: ENVELOPE.bulb, strength: 1.1 });
      // Thin suspension cables (no bulky canopy sitting on shell)
      b.parts.push(tagged("chain", cyl(2.2, Math.max(120, topWithChain - H * 0.92), vec3(-halfL * 0.28, 0, H * 0.88), BLACK_M, 2.2, 6)));
      b.parts.push(tagged("chain", cyl(2.2, Math.max(120, topWithChain - H * 0.92), vec3(halfL * 0.28, 0, H * 0.88), BLACK_M, 2.2, 6)));
      return b;
    }

    case "starburst-discs": {
      // 42693 מנורת כלוב צלחות מרחף — Airy starburst of wide flat radial-wire discs + nested downward wire cones + central cluster of candle & globe bulbs on twisted rope
      // Wave 2 2026-12-28 (Ravid: "not the same shape at all, complicated"), measured from the photo's
      // middle lamp (its fan disc = the 85 cm width, the dish's rim = its top, the last skirt = its
      // bottom). Five wire layers round one hub two thirds up:
      //  1. a DISH opening UPWARD over the hub (rim 0.79 R, at the top);
      //  2. a wide, nearly flat FAN disc at the hub (rim R, drooping a little);
      //  3–5. three nested downward SKIRTS, each narrower and longer than the last: a wide lampshade cone
      //       (rim 0.8 R at 0.30 H), a deeper cone (0.51 R at 0.11 H) and a near-cylinder (0.25 R to the bottom).
      // Dense radial wires (the photo's are ~1.5 cm apart at the rims), a ring at every rim and one half way
      // out; candle bulbs standing in a cluster on the hub, small globes on short arms round it, one bulb
      // down inside the skirts, the rope through the dish to the hub.
      const wireM = frameMetalOr(frame, BRASS_M);
      const hubZ = H * 0.67;
      const wr = 2.2;
      const radial = (n: number, r0: number, z0: number, r1: number, z1: number, off = 0) => {
        for (let i = 0; i < n; i++) {
          const a = i * (360 / n) + off;
          const p0 = polar(r0, a);
          const p1 = polar(r1, a);
          b.parts.push(tagged("globes", rod(vec3(p0.x, p0.y, z0), vec3(p1.x, p1.y, z1), wr, wireM, 4)));
        }
        b.parts.push(tagged("globes", torus(r1, 3.2, vec3(0, 0, z1), wireM, { segments: 48 })));
        const rm = (r0 + r1) / 2;
        b.parts.push(tagged("globes", torus(rm, 2.6, vec3(0, 0, (z0 + z1) / 2), wireM, { segments: 40 })));
      };
      // 1. the upward dish
      radial(56, R * 0.07, hubZ + H * 0.04, R * 0.79, H * 0.97);
      // 2. the fan disc
      radial(64, R * 0.08, hubZ, R, hubZ - H * 0.045, 2.8);
      // 3–5. the skirts (vertical-ish wires from a ring near the hub out and down to each rim)
      radial(56, R * 0.12, hubZ - H * 0.03, R * 0.8, H * 0.3, 1.6);
      radial(44, R * 0.14, H * 0.52, R * 0.51, H * 0.11, 4);
      radial(32, R * 0.2, H * 0.3, R * 0.25, 0, 5.6);
      // The hub
      b.parts.push(tagged("frame", cyl(R * 0.08, H * 0.05, vec3(0, 0, hubZ - H * 0.025), wireM, R * 0.08, 20)));
      // A cluster of 4 candle bulbs standing on the hub
      for (let i = 0; i < 4; i++) {
        const p = polar(i === 0 ? 0 : R * 0.055, i * 120);
        addCandle(b, p.x, p.y, hubZ + H * 0.025, 8, i === 0 ? 70 : 50, WHITE_M, BRASS_M);
      }
      // 8 small globes on short arms round the hub
      for (let i = 0; i < 8; i++) {
        const gp = polar(R * 0.26, i * 45 + 22.5);
        b.parts.push(tagged("arms", rod(vec3(0, 0, hubZ), vec3(gp.x, gp.y, hubZ - 8), 4, wireM, 6)));
        b.parts.push(tagged("bulb", sphere(22, vec3(gp.x, gp.y, hubZ - 8), WARM_GLOW, 10)));
      }
      // One bulb down inside the skirts
      b.parts.push(tagged("frame", cyl(4, hubZ - H * 0.42, vec3(0, 0, H * 0.42), wireM, 4, 6)));
      addEdisonBulb(b, 0, 0, H * 0.42, 30, BRASS_M, false);
      b.emitters.push({ at: vec3(0, 0, hubZ), radiusMm: R * 0.8, colour: ENVELOPE.bulb, strength: 1.2 });
      // The rope down through the dish to the hub
      b.parts.push(tagged("chain", cyl(8, H - hubZ, vec3(0, 0, hubZ), clothMaterial("#9e845c"), 8, 8)));
      addChain(b, H, ctx.chainMm, clothMaterial("#9e845c"), 8);
      return b;
    }

    case "snail-veneer": {
      // 34924 מנורת שבלול עץ — ~18 wide curved translucent wood-veneer ribbons fanned in a glowing nautilus spiral
      const veneerM: MaterialRef = { ...materialRefOf("wood", "#b85c28"), twoSided: true };
      const innerGlow: MaterialRef = { colour: "#ffbe64", kind: "emissive", opacity: 0.85 };
      const cz = H * 0.5;
      const nRibs = 18;
      for (let i = 0; i < nRibs; i++) {
        const degA = i * (360 / nRibs);
        const a0 = rad(degA);
        const a1 = rad(degA + 42);
        const rows: Vec3[][] = [];
        for (let u = 0; u <= 8; u++) {
          const t = u / 8;
          const phi = -Math.PI * 0.45 + t * Math.PI * 0.9;
          const rOut = R * Math.cos(phi) * (0.85 + 0.18 * Math.sin(rad(degA * 1.5)));
          const rIn = rOut * 0.62;
          const z = cz + R * 0.85 * Math.sin(phi);
          const ang = a0 + (a1 - a0) * t;
          rows.push([
            vec3(rIn * Math.cos(ang), rIn * Math.sin(ang), z),
            vec3(rOut * Math.cos(ang + 0.14), rOut * Math.sin(ang + 0.14), z),
          ]);
        }
        b.parts.push(tagged("globes", { shape: "sheet", rows, at: vec3(0, 0, 0), material: veneerM }));
      }
      b.parts.push(tagged("bulb", sphere(R * 0.42, vec3(0, 0, cz), innerGlow, 14)));
      b.emitters.push({ at: vec3(0, 0, cz), radiusMm: R * 0.95, colour: ENVELOPE.bulb, strength: 1.3 });
      addChain(b, H, ctx.chainMm, BLACK_M, 3);
      return b;
    }

    case "gem-cage": {
      // Faceted polyhedra & architectural wire cages:
      // terrarium (34922), flower-gem (34929), black-diamond (16677), queen (34916), king-hex (34917), star-rings (34912), spike-skirt (34914), mesh-sphere (38385), pear-tier (34911), pagoda-badi (34909), lopez (16681), samantha (16678), fox (16679), raphael (16680), birdcage-gold (16676), shelter-work (16694)
      const metalM = variant === "terrarium" || variant === "star-rings" || variant === "spike-skirt" || variant === "birdcage-gold"
        ? GOLD_M
        : variant === "flower-gem"
          ? metalMaterial("#d08b6e")
          : variant === "mesh-sphere"
            ? BRONZE_M
            : variant === "pear-tier" || variant === "lopez" || variant === "fox" || variant === "raphael"
              ? metalMaterial("#e6dfd2")
              : BLACK_M;

      if (variant === "black-diamond") {
        // 16677 — Wave 2 2026-12-28 (Ravid: "not the same shape"), traced from the photo: NOT a squat
        // bipyramid but a tall diamond as wide as it is high. Six rods fall from the apex to a wide hexagonal
        // girdle a quarter up; a second hub on the stem, under the apex, drops six steeper rods to a smaller
        // inner hexagon at the girdle's height (turned 30°); below the girdle a zigzag band closes onto a
        // smaller bottom hexagon (0.74 of the girdle, turned 30°), which the inner hexagon's corners also
        // reach. A black stem runs from the apex down to the socket, the globe bulb under it.
        const Hc = H;
        const Rg = Math.min(R, Hc * 0.5);
        const zG = Hc * 0.26;
        const zHub = Hc * 0.72;
        const zTop = Hc;
        const wire = 3.5;
        const hex = (r: number, z: number, off: number) => Array.from({ length: 6 }, (_, i) => {
          const p = polar(r, i * 60 + off);
          return vec3(p.x, p.y, z);
        });
        const girdle = hex(Rg, zG, 0);
        const inner = hex(Rg * 0.6, zG + Hc * 0.02, 30);
        const bottom = hex(Rg * 0.74, 0, 30);
        const apex = vec3(0, 0, zTop);
        const hub = vec3(0, 0, zHub);
        for (let i = 0; i < 6; i++) {
          const j = (i + 1) % 6;
          b.parts.push(tagged("frame", rod(girdle[i], girdle[j], wire, metalM, 6)));
          b.parts.push(tagged("frame", rod(apex, girdle[i], wire, metalM, 6)));
          b.parts.push(tagged("frame", rod(bottom[i], bottom[j], wire, metalM, 6)));
          // the zigzag: bottom corner i sits between girdle corners i and i+1
          b.parts.push(tagged("frame", rod(girdle[i], bottom[i], wire, metalM, 6)));
          b.parts.push(tagged("frame", rod(girdle[j], bottom[i], wire, metalM, 6)));
          b.parts.push(tagged("frame", rod(inner[i], inner[j], wire, metalM, 6)));
          b.parts.push(tagged("frame", rod(hub, inner[i], wire, metalM, 6)));
          b.parts.push(tagged("frame", rod(inner[i], bottom[i], wire, metalM, 6)));
        }
        b.parts.push(tagged("frame", cyl(6, zTop - Hc * 0.6, vec3(0, 0, Hc * 0.6), metalM, 6, 10)));
        b.parts.push(tagged("frame", cyl(10, 14, vec3(0, 0, zHub - 7), metalM, 10, 12)));
        b.parts.push(tagged("frame", cyl(10, 14, vec3(0, 0, zTop - 10), metalM, 10, 12)));
        addEdisonBulb(b, 0, 0, Hc * 0.6, clamp(Rg * 0.26, 34, 52), BLACK_M, true);
        addChain(b, zTop, ctx.chainMm, BLACK_M, 3.5);
        return b;
      }

      if (variant === "terrarium" || variant === "flower-gem") {
        // Faceted hexagonal bipyramid / gem polyhedron with crisp straight edges
        const sides = 6;
        const girdleZ = H * 0.5;
        const botZ = H * 0.04;
        const topZ = H * 0.94;
        const wire = 4;
        const ringPts = Array.from({ length: sides }, (_, i) => polar(R, i * (360 / sides)));
        for (let i = 0; i < sides; i++) {
          const p1 = ringPts[i];
          const p2 = ringPts[(i + 1) % sides];
          b.parts.push(tagged("frame", rod(vec3(p1.x, p1.y, girdleZ), vec3(p2.x, p2.y, girdleZ), wire, metalM, 6)));
          b.parts.push(tagged("frame", rod(vec3(p1.x, p1.y, girdleZ), vec3(0, 0, topZ), wire, metalM, 6)));
          b.parts.push(tagged("frame", rod(vec3(p1.x, p1.y, girdleZ), vec3(0, 0, botZ), wire, metalM, 6)));
        }
        if (variant === "terrarium") {
          // Clear faceted glass panes
          b.parts.push(tagged("globes", lathe([{ r: 1, z: botZ }, { r: R * 0.98, z: girdleZ }, { r: 1, z: topZ }], vec3(0, 0, 0), CLEAR_GLASS, { segments: sides, faceted: true })));
        }
        if (variant === "flower-gem") {
          // Sunflowers + green ivy + cascading white wisteria strands wrapping the rose-gold gem
          const leafM = foliageMaterial("#487338");
          const sunM: MaterialRef = { colour: "#f0be28", kind: "petal" };
          const wisteriaM: MaterialRef = { colour: "#f7f5f2", kind: "petal" };
          for (let i = 0; i < 6; i++) {
            const p = ringPts[i];
            b.parts.push(tagged("flowers", { shape: "blob", r: 42, at: vec3(p.x, p.y, girdleZ + 15), seed: i + 1, lumps: 5, rough: 0.3, material: leafM }));
            if (i % 2 === 0) b.parts.push(tagged("flowers", { shape: "bloom", form: "peony", r: 48, at: vec3(p.x * 1.05, p.y * 1.05, girdleZ + 30), seed: i + 7, material: sunM }));
            // Trailing white wisteria drop
            for (let k = 1; k <= 3; k++) b.parts.push(tagged("flowers", { shape: "blob", r: 22 - k * 4, at: vec3(p.x * 0.9, p.y * 0.9, girdleZ - k * 55), seed: i * 5 + k, lumps: 4, material: wisteriaM }));
          }
        }
        addEdisonBulb(b, 0, 0, topZ - H * 0.2, clamp(R * 0.24, 34, 52), BLACK_M, true);
        addChain(b, topZ, ctx.chainMm, BLACK_M, 3.5);
        return b;
      }

      if (variant === "queen") {
        // 34916 Queen — a tall octagonal neck of flat black straps over a cut-diamond base. Wave 2 2026-12-28
        // (Ravid: "almost, more details: the base is almost full black"), measured on the photo: the neck from
        // 0.25 R at the top to 0.37 R at 0.49 of the height, then a shoulder ring (0.61 R at 0.31), the girdle
        // (the full width at 0.185, a double band), a lower ring (0.95 R at 0.086) and the foot ring (0.6 R at
        // the bottom); eight straps down through all of them, every one a FLAT bar ~16 mm wide; and the steel
        // the photo's matte black, so the base reads as black bands with the light between, not gold-lit wire.
        const sides = 8;
        // Black steel as METAL, satin: a metal has no diffuse, so the faces turned to the bulb no longer catch
        // its light and read cream (Wave 2 review 2026-12-28: "make the inner faces of the black straps dark").
        const matteBlack: MaterialRef = { colour: "#141416", kind: "metal", shine: "satin" };
        const levels: [number, number][] = [[0.25, 0.96], [0.37, 0.49], [0.61, 0.31], [1, 0.185], [0.95, 0.086], [0.6, 0.012]];
        const strap = 8;
        // A strap is a flat bar facing out: a box per segment, laid as a rod is (cage.ts rod — turned to its
        // plan direction, leaned along it), so its width runs round the lamp and its thickness out.
        const flatBar = (a: Vec3, c: Vec3, wide: number, thick: number) => {
          const asRod = rod(a, c, 1, matteBlack, 4) as Extract<Part, { shape: "cylinder" }>;
          b.parts.push(tagged("frame", { shape: "box", w: wide, d: thick, h: asRod.h, at: a, material: matteBlack, ...(asRod.rotDeg !== undefined ? { rotDeg: asRod.rotDeg } : {}), ...(asRod.tiltDeg !== undefined ? { tiltDeg: asRod.tiltDeg } : {}) }));
        };
        for (let i = 0; i < sides; i++) {
          const deg = i * (360 / sides);
          const pts = levels.map(([rf, zf]) => {
            const p = polar(R * rf, deg);
            return vec3(p.x, p.y, H * zf);
          });
          for (let k = 0; k + 1 < pts.length; k++) flatBar(pts[k], pts[k + 1], strap * 2, 3);
        }
        for (const [rf, zf] of levels) b.parts.push(tagged("frame", torus(R * rf, strap * 0.9, vec3(0, 0, H * zf), matteBlack, { segments: sides })));
        // The girdle's second band, just under it
        b.parts.push(tagged("frame", torus(R * 0.99, strap * 0.9, vec3(0, 0, H * 0.185 - strap * 2.2), matteBlack, { segments: sides })));
        addEdisonBulb(b, 0, 0, H * 0.49, clamp(R * 0.26, 40, 62), BLACK_M, true);
        addChain(b, H * 0.96, ctx.chainMm, BLACK_M, 6);
        return b;
      }

      if (variant === "queen" || variant === "king-hex") {
        // 34916 Queen (tall octagonal neck + cut-diamond flat steel straps) / 34917 King (hexagonal flat-strap lantern with arched crown)
        const sides = variant === "queen" ? 8 : 6;
        const neckZ = variant === "queen" ? H * 0.52 : H * 0.72;
        const girdleZ = variant === "queen" ? H * 0.28 : H * 0.08;
        const botZ = H * 0.04;
        const topR = variant === "queen" ? R * 0.2 : R * 0.28;
        const neckR = variant === "queen" ? R * 0.42 : R;
        const strapW = 8;
        for (let i = 0; i < sides; i++) {
          const pTop = polar(topR, i * (360 / sides));
          const pNeck = polar(neckR, i * (360 / sides));
          const pGird = polar(R, i * (360 / sides));
          const pBot = polar(variant === "queen" ? R * 0.48 : R, i * (360 / sides));
          b.parts.push(tagged("frame", tubePart([vec3(pTop.x, pTop.y, H * 0.96), vec3(pNeck.x, pNeck.y, neckZ), vec3(pGird.x, pGird.y, girdleZ), vec3(pBot.x, pBot.y, botZ)], strapW, vec3(0, 0, 0), BLACK_M, { radialSegments: 4, tubularSegments: 10 })));
        }
        for (const [rr, zz] of [[topR, H * 0.96], [neckR, neckZ], [R, girdleZ], [variant === "queen" ? R * 0.48 : R, botZ]] as const) {
          b.parts.push(tagged("frame", torus(rr, strapW * 0.9, vec3(0, 0, zz), BLACK_M, { segments: sides })));
        }
        addEdisonBulb(b, 0, 0, neckZ, clamp(R * 0.26, 40, 62), BLACK_M, true);
        addChain(b, H * 0.96, ctx.chainMm, BLACK_M, 6);
        return b;
      }

      if (variant === "spike-skirt") {
        // 34914 (Sami 141) — gold rods from a top ring, out over a rounded shoulder, down the widest part,
        // then in to a narrow waist low on the lamp; at the waist a sunburst of spikes rising OUTWARD and UP,
        // and below it a narrow bundle of straight rods. Wave 1g (2026-12-28, Ravid: "the middle part should
        // face up and not down, and should be narrow in the bottom part"), measured on the photo with the
        // spike span as the 750 mm diameter: top ring r 0.45R, shoulder 0.55R at 0.07 down, widest 0.57R
        // from 0.3 to 0.55 down, waist 0.28R at 0.8 down; spike tips at R, 0.66–0.76 down (about 20° up);
        // the bottom rods r 0.3R from 0.74 down to the foot; the bulb at 0.58 down.
        const nRods = 36;
        const topZ = H * 0.94;
        const footZ = H * 0.02;
        const zAt = (f: number) => topZ - f * (topZ - footZ);
        const body: [number, number][] = [[0.45, 0], [0.55, 0.07], [0.57, 0.3], [0.57, 0.55], [0.28, 0.8]];
        b.parts.push(tagged("frame", torus(R * 0.45, 5, vec3(0, 0, topZ), GOLD_M, { segments: 32 })));
        b.parts.push(tagged("frame", torus(R * 0.28, 5, vec3(0, 0, zAt(0.8)), GOLD_M, { segments: 24 })));
        for (let i = 0; i < nRods; i++) {
          const a = rad(i * (360 / nRods));
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const at = ([r, f]: [number, number]) => vec3(R * r * ca, R * r * sa, zAt(f));
          for (let k = 1; k < body.length; k++) b.parts.push(tagged("globes", rod(at(body[k - 1]), at(body[k]), 3, GOLD_M, 5)));
          // The spikes, each a little higher or lower at its tip, so the sunburst reads as a fan.
          const tipF = 0.66 + ((i * 7) % 3) * 0.05;
          const a2 = a + rad(180 / nRods);
          b.parts.push(tagged("globes", rod(vec3(R * 0.28 * Math.cos(a2), R * 0.28 * Math.sin(a2), zAt(0.81)), vec3(R * Math.cos(a2), R * Math.sin(a2), zAt(tipF)), 3.2, GOLD_M, 5)));
          b.parts.push(tagged("globes", rod(at([0.3, 0.74]), at([0.3, 1]), 3, GOLD_M, 5)));
        }
        addEdisonBulb(b, 0, 0, zAt(0.5), clamp(R * 0.18, 36, 56), GOLD_M, true);
        addChain(b, topZ, ctx.chainMm, GOLD_M, 5);
        return b;
      }

      if (variant === "star-rings") {
        // 34912 geometric 3 rotated zigzag star rings
        const nRods = 36;
        const topZ = H * 0.94;
        const midZ = H * 0.46;
        b.parts.push(tagged("frame", torus(R * 0.56, 6, vec3(0, 0, topZ), GOLD_M, { segments: 32 })));
        for (let i = 0; i < nRods; i++) {
          const a = rad(i * (360 / nRods));
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          b.parts.push(tagged("globes", rod(vec3(R * 0.56 * ca, R * 0.56 * sa, topZ), vec3(R * 0.44 * ca, R * 0.44 * sa, H * 0.08), 3, GOLD_M, 5)));
        }
        {
          // 3 stacked rotated 10-point zigzag wire star rings around mid-body
          for (let layer = 0; layer < 3; layer++) {
            const lz = midZ + (layer - 1) * H * 0.1;
            const starPts: Vec3[] = [];
            for (let k = 0; k < 20; k++) {
              const ang = k * 18 + layer * 12;
              const sr = k % 2 === 0 ? R : R * 0.52;
              const sp = polar(sr, ang);
              starPts.push(vec3(sp.x, sp.y, lz));
            }
            b.parts.push(tagged("globes", tubePart(starPts, 4, vec3(0, 0, 0), GOLD_M, { closed: true, radialSegments: 5, tubularSegments: 40 })));
          }
        }
        addEdisonBulb(b, 0, 0, midZ + 120, clamp(R * 0.18, 36, 56), GOLD_M, true);
        addChain(b, topZ, ctx.chainMm, GOLD_M, 5);
        return b;
      }

      if (variant === "mesh-sphere") {
        // 38385 antique expanded-metal mesh sphere girded by wide flat riveted brass straps
        const sr = Math.min(R, H * 0.46);
        const cz = sr + 15;
        b.parts.push(tagged("globes", sphere(sr * 0.96, vec3(0, 0, cz), { colour: "#382c22", kind: "metal", opacity: 0.48 }, 24)));
        // Equator + top/bottom flat brass straps + 8 meridian straps studded with rivets
        b.parts.push(tagged("frame", cyl(sr * 1.01, 28, vec3(0, 0, cz - 14), BRASS_M, sr * 1.01, 32)));
        for (let i = 0; i < 8; i++) {
          b.parts.push(tagged("frame", torus(sr, 7, vec3(0, 0, cz), BRASS_M, { segments: 32, tiltDeg: 90, rotDeg: i * 22.5 })));
          const rp = polar(sr * 1.02, i * 45);
          b.parts.push(tagged("frame", sphere(6, vec3(rp.x, rp.y, cz), GOLD_M, 6)));
        }
        addEdisonBulb(b, 0, 0, cz + sr * 0.45, clamp(sr * 0.28, 38, 56), BLACK_M, true);
        addChain(b, cz + sr, ctx.chainMm, BLACK_M, 5);
        return b;
      }

      // Vertical-only sculptural wire cages: birdcage-gold (16676), pagoda-badi (34909), pear-tier (34911), lopez (16681), samantha (16678), fox (16679), raphael (16680), shelter-work (16694)
      const profMap: Record<string, [number, number][]> = {
        "birdcage-gold": [[0.96, 0.04], [0.96, 0.66], [0.85, 0.8], [0.5, 0.92], [0.16, 0.98]],
        "pagoda-badi": [[0.58, 0.04], [0.95, 0.3], [0.55, 0.5], [1, 0.72], [0.35, 0.96]],
        "pear-tier": [[0.18, 0.02], [0.45, 0.24], [0.92, 0.54], [1, 0.72], [0.65, 0.88], [0.22, 0.98]],
        lopez: [[0.92, 0.05], [0.55, 0.25], [1, 0.56], [0.42, 0.76], [0.52, 0.86], [0.26, 0.96]],
        samantha: [[0.55, 0.04], [1, 0.26], [0.88, 0.46], [0.34, 0.58], [0.46, 0.72], [0.36, 0.84], [0.24, 0.96]],
        fox: [[0.52, 0.04], [1, 0.24], [0.56, 0.44], [0.76, 0.58], [0.3, 0.76], [0.42, 0.88], [0.2, 0.97]],
        raphael: [[0.45, 0.04], [1, 0.24], [0.55, 0.5], [0.66, 0.64], [0.4, 0.76], [0.55, 0.88], [0.25, 0.97]],
        "shelter-work": [[0.42, 0.05], [0.96, 0.32], [1, 0.62], [0.55, 0.88]],
      };
      const rawProf = profMap[variant] ?? profMap["birdcage-gold"];
      const nBars = variant === "birdcage-gold" ? 44 : variant === "shelter-work" ? 10 : 28;
      const wireR = variant === "birdcage-gold" ? 3 : 3.5;
      for (let i = 0; i < nBars; i++) {
        const a = rad(i * (360 / nBars));
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const pts = rawProf.map(([rf, zf]) => vec3(R * rf * ca, R * rf * sa, H * zf));
        b.parts.push(tagged("globes", tubePart(pts, wireR, vec3(0, 0, 0), metalM, { radialSegments: 5, tubularSegments: 16 })));
      }
      // Accent flat band rings at structural rims (never a cluttered horizontal basket grid)
      for (const idx of [0, Math.floor(rawProf.length / 2), rawProf.length - 1]) {
        const [rf, zf] = rawProf[idx];
        const bandH = variant === "birdcage-gold" || variant === "pagoda-badi" || variant === "pear-tier" ? 18 : 7;
        if (variant === "birdcage-gold" && idx === 0) {
          // Wave 2 2026-12-28 (Ravid: "the bottom is open"): the birdcage's foot is a RING, open below — a
          // band of sheet (an open lathe), not the capped cylinder, which read as a floor.
          // Second try (Ravid: "the bottom line should be wider"): read off the photo, the foot band is a
          // broad flat strip, ~45 mm high (it was 18), standing a little OUTSIDE the bars (×1.05 of their
          // radius), from the cage's very bottom up past the bars' feet.
          const rr = R * rf * 1.05;
          b.parts.push(tagged("frame", lathe([{ r: rr, z: 0 }, { r: rr, z: 45 }], vec3(0, 0, 0), { ...metalM, twoSided: true }, { segments: 48 })));
          continue;
        }
        b.parts.push(tagged("frame", cyl(R * rf + 2, bandH, vec3(0, 0, H * zf - bandH / 2), metalM, R * rf + 2, 32)));
      }
      if (variant === "fox" || variant === "raphael") {
        // Glowing white fabric cylinder inside the bottom bulb!
        b.parts.push(tagged("bulb", cyl(R * 0.56, H * 0.32, vec3(0, 0, H * 0.1), { colour: "#fff3db", kind: "emissive", opacity: 0.92 }, R * 0.56, 20)));
        b.emitters.push({ at: vec3(0, 0, H * 0.26), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
      } else {
        addEdisonBulb(b, 0, 0, H * (variant === "samantha" ? 0.52 : 0.72), clamp(R * 0.28, 32, 58), BLACK_M, variant !== "shelter-work");
      }
      addChain(b, H * 0.98, ctx.chainMm, metalM, 4);
      return b;
    }

    case "moroccan-pierced": {
      // Pierced antique-gold / silver / copper Moroccan lanterns:
      // elias (34956), sana (34959), egg-gold-crystals (15628), bilal-totem (34955), sofia-jug (34961), maryan-capsule (34960), sahara-oct (45784), arabesque-bowl (34954), lafita-bell (34958)
      const isSilver = variant === "sana" || variant === "sofia-jug";
      const shellM = isSilver ? CHROME_M : variant === "lafita-bell" ? COPPER_M : variant === "arabesque-bowl" ? BLACK_M : metalMaterial("#b5893a");
      const warmCore: MaterialRef = { colour: "#ffb84d", kind: "emissive", opacity: 0.92 };
      // A pierced sheet, its holes lit from inside: a cut relief pressed the metal into big flat facets.
      const pierced = (m: MaterialRef): MaterialRef => ({ ...m, shine: "satin", pattern: { kind: "pierced", holeMm: clamp(R * 0.021, 3, 6.5), pitchMm: clamp(R * 0.055, 10, 18), glow: "#ffcf80" } });
      if (variant === "sahara-oct") {
        // 45784 SAHARA — 3-tier octagonal pierced gold Moroccan lantern: wide shallow top drum, waist ring of box lanterns, narrower lower drum
        const topH = H * 0.24;
        const midH = H * 0.28;
        const botH = H * 0.42;
        for (const [rr, zz, hh] of [[R, H - topH, topH], [R * 0.78, botH, midH], [R * 0.56, 0, botH]] as const) {
          b.parts.push(tagged("globes", lathe([{ r: rr * 0.96, z: 0 }, { r: rr * 0.96, z: hh }], vec3(0, 0, zz), { colour: "#f6dcc4", kind: "lit" }, { segments: 8, faceted: true, phiStartDeg: 22.5 })));
          b.parts.push(tagged("frame", torus(rr, 9, vec3(0, 0, zz), GOLD_M, { segments: 8 })));
          b.parts.push(tagged("frame", torus(rr, 9, vec3(0, 0, zz + hh), GOLD_M, { segments: 8 })));
          for (let i = 0; i < 8; i++) {
            const p = polar(rr, i * 45 + 22.5);
            b.parts.push(tagged("frame", cyl(7, hh, vec3(p.x, p.y, zz), GOLD_M, 7, 6)));
          }
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.2 });
        addChain(b, H, ctx.chainMm, BRASS_M, 8);
        return b;
      }
      if (variant === "bilal-totem") {
        // 34955 BILAL — One LARGE pierced antique-gold globe (50cm) with dome cap & cone underside + descending smaller pierced balls on knopped rod
        const mainR = R * 0.95;
        const mainZ = H * 0.62;
        b.parts.push(tagged("globes", lathe(curved([{ r: 16, z: -mainR * 1.1 }, { r: mainR * 0.82, z: -mainR * 0.55 }, { r: mainR, z: 0 }, { r: mainR * 0.82, z: mainR * 0.55 }, { r: mainR * 0.35, z: mainR * 0.95 }]), vec3(0, 0, mainZ), pierced(shellM), { segments: 48 })));
        b.parts.push(tagged("frame", cyl(mainR * 1.03, 24, vec3(0, 0, mainZ - 12), GOLD_M, mainR * 1.03, 28)));
        b.parts.push(tagged("column", cyl(10, H * 0.92, vec3(0, 0, H * 0.04), GOLD_M, 10, 10)));
        for (const [br, bz] of [[mainR * 0.36, H * 0.28], [mainR * 0.24, H * 0.14], [mainR * 0.14, H * 0.05]] as const) {
          b.parts.push(tagged("globes", sphere(br, vec3(0, 0, bz), pierced(shellM), 32)));
        }
        b.parts.push(tagged("bulb", sphere(clamp(R * 0.14, 18, 40), vec3(0, 0, mainZ), warmCore, 16)));
        b.emitters.push({ at: vec3(0, 0, mainZ), radiusMm: mainR * 1.2, colour: ENVELOPE.bulb, strength: 1.1 });
        addChain(b, H, ctx.chainMm, GOLD_M, 6);
        return b;
      }
      if (variant === "egg-gold-crystals") {
        // 15628 — Oblate wide gold pierced egg (1.35:1) + bottom ring + dense skirt of clear & jewel-toned crystals (amber/green/red)
        const bodyZ = H * 0.34;
        const bodyH = H * 0.6;
        b.parts.push(tagged("globes", lathe(curved([{ r: R * 0.36, z: 0 }, { r: R * 0.88, z: bodyH * 0.22 }, { r: R, z: bodyH * 0.5 }, { r: R * 0.82, z: bodyH * 0.82 }, { r: R * 0.26, z: bodyH }]), vec3(0, 0, bodyZ), pierced(shellM), { segments: 48 })));
        b.parts.push(tagged("frame", torus(R * 0.42, 8, vec3(0, 0, bodyZ), GOLD_M, { segments: 24 })));
        const jewelCols = ["#eef6fc", "#e69a28", "#2d8a4e", "#c82432"];
        for (let i = 0; i < 24; i++) {
          const p = polar(R * 0.38, i * 15);
          const len = H * (0.2 + 0.12 * (i % 3) / 2);
          b.parts.push(tagged("crystal", cyl(4, len, vec3(p.x, p.y, bodyZ - len), CRYSTAL, 4, 6)));
          b.parts.push(tagged("crystal", sphere(12, vec3(p.x, p.y, bodyZ - len - 8), { colour: jewelCols[i % 4], kind: "crystal", opacity: 0.78 }, 8)));
        }
        b.parts.push(tagged("bulb", sphere(clamp(R * 0.14, 18, 40), vec3(0, 0, bodyZ + bodyH * 0.48), warmCore, 16)));
        b.emitters.push({ at: vec3(0, 0, bodyZ + bodyH * 0.48), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.2 });
        addChain(b, H, ctx.chainMm, GOLD_M, 6);
        return b;
      }
      if (variant === "sofia-jug") {
        // 34961 SOFIA — Silver jug lantern: wide flared funnel neck on top, spherical pierced body set with red glass stones, pointed tiered tip below
        b.parts.push(
          tagged(
            "globes",
            lathe(
              curved([
                { r: 4, z: 0 },
                { r: R * 0.28, z: H * 0.16 },
                { r: R * 0.92, z: H * 0.38 },
                { r: R, z: H * 0.52 },
                { r: R * 0.42, z: H * 0.72 },
                { r: R * 0.94, z: H * 0.96 },
              ]),
              vec3(0, 0, 0),
              pierced(CHROME_M),
              { segments: 48 },
            ),
          ),
        );
        for (let i = 0; i < 12; i++) {
          const p = polar(R * 1.01, i * 30);
          b.parts.push(tagged("crystal", sphere(11, vec3(p.x, p.y, H * 0.52), { colour: "#c61f2e", kind: "glass", opacity: 0.85 }, 8)));
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.52), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1 });
        addChain(b, H * 0.96, ctx.chainMm, CHROME_M, 5);
        return b;
      }
      if (variant === "lafita-bell") {
        // 34958 LAFITA — Pointed copper onion cupola over wide shallow domed brim
        b.parts.push(
          tagged(
            "globes",
            lathe(
              curved([
                { r: R, z: 0 },
                { r: R * 0.98, z: H * 0.1 },
                { r: R * 0.86, z: H * 0.24 },
                { r: R * 0.62, z: H * 0.37 },
                { r: R * 0.36, z: H * 0.45 },
                { r: R * 0.27, z: H * 0.5 },
                { r: R * 0.33, z: H * 0.6 },
                { r: R * 0.32, z: H * 0.7 },
                { r: R * 0.2, z: H * 0.84 },
                { r: R * 0.07, z: H * 0.94 },
                { r: 4, z: H },
              ]),
              vec3(0, 0, 0),
              pierced(COPPER_M),
              { segments: 48 },
            ),
          ),
        );
        // Its rolled rim, the plain band over it and the collar under the onion.
        for (const [r, z, t] of [[1, 0, 0.022], [0.985, 0.075, 0.012], [0.275, 0.5, 0.03]] as const) b.parts.push(tagged("frame", torus(R * r, R * t, vec3(0, 0, H * z), COPPER_M, { segments: 56 })));
        b.parts.push(tagged("bulb", sphere(clamp(R * 0.14, 18, 40), vec3(0, 0, H * 0.22), warmCore, 16)));
        b.emitters.push({ at: vec3(0, 0, H * 0.22), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1 });
        addChain(b, H, ctx.chainMm, BLACK_M, 4);
        return b;
      }
      if (variant === "arabesque-bowl") {
        // 34954 — Black outside, glowing gold inside pierced onion bowl
        b.parts.push(tagged("globes", lathe(curved([{ r: R * 0.78, z: 0 }, { r: R, z: H * 0.34 }, { r: R * 0.88, z: H * 0.7 }, { r: R * 0.28, z: H }]), vec3(0, 0, 0), { ...pierced(BLACK_M), side: "front" }, { segments: 48 })));
        b.parts.push(tagged("bulb", lathe(curved([{ r: R * 0.75, z: 2 }, { r: R * 0.96, z: H * 0.34 }, { r: R * 0.84, z: H * 0.7 }, { r: R * 0.26, z: H - 2 }]), vec3(0, 0, 0), { ...GOLD_M, side: "back" }, { segments: 48 })));
        addEdisonBulb(b, 0, 0, H * 0.65, clamp(R * 0.26, 28, 42), BLACK_M, false);
        addChain(b, H, ctx.chainMm, BLACK_M, 4);
        return b;
      }
      // elias (onion + dome lid + pointed spike), sana (pierced silver egg + plain mid band), maryan (domed capsule + bands + acorn finial)
      const prof: { r: number; z: number }[] =
        variant === "sana"
          ? [{ r: 4, z: 0 }, { r: R * 0.72, z: H * 0.16 }, { r: R, z: H * 0.5 }, { r: R * 0.72, z: H * 0.84 }, { r: 6, z: H }]
          : variant === "maryan"
            ? [{ r: 3, z: 0 }, { r: R * 0.2, z: H * 0.12 }, { r: R * 0.85, z: H * 0.24 }, { r: R, z: H * 0.34 }, { r: R, z: H * 0.74 }, { r: R * 0.82, z: H * 0.88 }, { r: 6, z: H }]
            : [{ r: 3, z: 0 }, { r: R * 0.14, z: H * 0.22 }, { r: R * 0.86, z: H * 0.42 }, { r: R, z: H * 0.62 }, { r: R * 0.72, z: H * 0.78 }, { r: R * 0.58, z: H * 0.9 }, { r: 6, z: H }];
      b.parts.push(tagged("globes", lathe(curved(prof), vec3(0, 0, 0), pierced(shellM), { segments: 48 })));
      b.parts.push(tagged("frame", cyl(R * 1.02, 24, vec3(0, 0, H * 0.5 - 12), shellM, R * 1.02, 28)));
      b.parts.push(tagged("bulb", sphere(clamp(R * 0.14, 18, 40), vec3(0, 0, H * 0.5), warmCore, 16)));
      b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1 });
      addChain(b, H, ctx.chainMm, shellM, 5);
      return b;
    }

    case "opal-cascada": {
      // 46365 CASCADA — Tight inverted-cone rings of large glowing opal globes, each girdled by a thin black equator ring
      const gr = clamp(R * 0.22, 95, 145);
      const layers: [number, number, number][] = [
        [R - gr, H * 0.78, 8],
        [(R - gr) * 0.62, H * 0.46, 5],
        [0, H * 0.16, 1],
      ];
      b.parts.push(tagged("crown", cyl(R * 0.48, 26, vec3(0, 0, H - 26), BLACK_M, R * 0.48, 24)));
      for (const [ringR, lz, cnt] of layers) {
        for (let i = 0; i < cnt; i++) {
          const p = cnt === 1 ? { x: 0, y: 0 } : polar(ringR, i * (360 / cnt));
          b.parts.push(tagged("chain", cyl(2.5, Math.max(20, H - 26 - (lz + gr)), vec3(p.x, p.y, lz + gr), BLACK_M, 2.5, 5)));
          b.parts.push(tagged("globes", sphere(gr, vec3(p.x, p.y, lz), { colour: "#fff7ea", kind: "lit" }, 20)));
          b.parts.push(tagged("frame", torus(gr * 1.02, 6, vec3(p.x, p.y, lz), BLACK_M, { segments: 24 })));
        }
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.52), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.4 });
      addChain(b, H, ctx.chainMm, BLACK_M, 6);
      return b;
    }

    case "brasserie-globe": {
      // 15787 / 15790 / 15788 — Horizontally ribbed Holophane prismatic glass globe + wide metal equator belt + ornate crown cap + pointed bottom finial
      const metalM = variant === "silver" ? CHROME_M : variant === "antique" ? BRONZE_M : BRASS_M;
      const gr = Math.min(R, H * 0.36);
      const cz = H * 0.48;
      addHolophane(b, 0, 0, cz, gr, metalM, metalM);
      b.parts.push(tagged("chain", cyl(5, Math.max(60, topWithChain - (cz + gr * 1.3)), vec3(0, 0, cz + gr * 1.3), metalM, 5, 8)));
      return b;
    }

    case "disco-ball": {
      // 16901 faceted square-tile disco ball on silver chain / 39679, 38083, 39678, 39680 giant complete mirror spheres on thin wire with tiny eyelet (NO lamp cap!)
      const sr = Math.min(R, H / 2);
      const cz = sr;
      if (variant === "mirror-sphere") {
        // A coloured mirror ball (red 39679, gold 38083, blue 39678, iridescent 39680) is a metal of
        // ITS colour: `materialRefOf("mirror", c)` is always the plain silver mirror, whatever `c`
        // says — and all four came out chrome (fix cycle 2 R1). No accent = the silver ball.
        // Its kind of glass is a mirror (Track G): the recipe IS a mirror ball, whatever its colour.
        const mat: MaterialRef = { ...(accent ? metalMaterial(accent) : materialRefOf("mirror")), glass: "mirror" };
        b.parts.push(tagged("globes", sphere(sr, vec3(0, 0, cz), mat, 40)));
        // Tiny eyelet ring only (no lamp cap!)
        b.parts.push(tagged("frame", torus(12, 3, vec3(0, 0, cz + sr + 8), CHROME_M, { segments: 14, tiltDeg: 90 })));
        b.parts.push(tagged("chain", cyl(2, Math.max(120, topWithChain - (cz + sr + 16)), vec3(0, 0, cz + sr + 16), CHROME_M, 2, 6)));
        return b;
      }
      // A disco mirror ball of SQUARE tiles (Ravid, SRV1 2026-12-27: "the pattern is not the same, should be
      // squares" — the cut relief pressed triangles). Rows of latitude, each one flat-faceted ring whose
      // own count makes its tiles as wide as a row is tall (fewer toward the poles, as a real ball's), each
      // row turned a little against the last; a hair of dark grout between the rows over a dark core.
      const rows = 28;
      const rowRad = Math.PI / rows;
      const tileMm = sr * rowRad;
      const grout = Math.min(1.5, tileMm * 0.06);
      const tileM = materialRefOf("mirror", "#dfe4ea");
      b.parts.push(tagged("globes", sphere(sr * 0.985, vec3(0, 0, cz), { colour: "#2a2c30", kind: "matte" }, 24)));
      for (let k = 0; k < rows; k++) {
        const a0 = -Math.PI / 2 + k * rowRad;
        const a1 = a0 + rowRad;
        const z0 = cz + sr * Math.sin(a0) + grout / 2;
        const z1 = cz + sr * Math.sin(a1) - grout / 2;
        const r0 = Math.max(2, sr * Math.cos(a0));
        const r1 = Math.max(2, sr * Math.cos(a1));
        const rMid = sr * Math.cos((a0 + a1) / 2);
        const count = Math.max(6, Math.round((2 * Math.PI * rMid) / tileMm));
        b.parts.push(tagged("globes", lathe([{ r: r0, z: z0 }, { r: r1, z: z1 }], vec3(0, 0, 0), tileM, { segments: count, faceted: true, phiStartDeg: (k * 137.5) % (360 / count) })));
      }
      b.parts.push(tagged("frame", torus(14, 3.5, vec3(0, 0, cz + sr + 10), CHROME_M, { segments: 14, tiltDeg: 90 })));
      b.parts.push(tagged("chain", cyl(3.5, Math.max(120, topWithChain - (cz + sr + 18)), vec3(0, 0, cz + sr + 18), CHROME_M, 3.5, 6)));
      return b;
    }

    case "crystal-studded-ball": {
      // 15618 — Chrome sphere studded all over in dense rows of faceted crystal cabochons, glowing warm champagne-silver on chain
      // Rows of cut stones side by side all over it, small enough to read as a skin (2026-12-31: nine rows of
      // big stones stood on it like pegs). A row in a metal of its own (15789 gold, 15786 silver) wears the frame
      // the photographs show: the strings, the hoops and a belt round the middle.
      const sr = Math.min(R, H / 2);
      const cz = H > 2 * R * 1.05 ? H / 2 : sr;
      const metal = frameMetalOr(frame, CHROME_M);
      const wired = H > 2 * R * 1.05;
      const tall = wired ? H / 2 / sr : 1;
      const ball = Array.from({ length: 25 }, (_, i) => {
        const a = rad(-84 + i * 7);
        return { r: sr * 0.97 * Math.cos(a), z: cz + sr * tall * 0.97 * Math.sin(a) };
      });
      b.parts.push(tagged("frame", sphere(sr * 0.9, vec3(0, 0, cz), { ...metalMaterial("#8a7a62") }, 32)));
      studded(b, ball, vec3(0, 0, 0), { round: clamp(Math.round((2 * Math.PI * sr) / 34), 30, 64), crystal: { colour: "#fff0d8", kind: "crystal", opacity: 1 }, ...(wired ? { wire: metal, wireMm: 2 } : {}) });
      if (wired) b.parts.push(tagged("frame", cyl(sr * 1.015, sr * 0.07, vec3(0, 0, cz - sr * 0.035), metal, sr * 1.015, 48)));
      b.parts.push(tagged("frame", torus(sr * 0.07, 3, vec3(0, 0, cz + sr * tall), metal, { segments: 18, tiltDeg: 90 })));
      b.emitters.push({ at: vec3(0, 0, cz), radiusMm: sr * 1.2, colour: ENVELOPE.bulb, strength: 1.1 });
      addChain(b, cz + sr * tall, ctx.chainMm, CHROME_M, 5);
      return b;
    }

    case "dior-strap-drum": {
      // 41804 אהיל דיור — Glowing warm-white fabric cylinder/drum overlaid with bronze-gold diamond geometric strapwork + wide gold hem band
      const glowFabric: MaterialRef = { colour: "#faf2e2", kind: "lit" };
      const strapM = metalMaterial("#b5893a");
      b.parts.push(tagged("globes", lathe([{ r: R * 0.98, z: 0 }, { r: R * 0.98, z: H }], vec3(0, 0, 0), glowFabric, { segments: 40 })));
      // Wave 1 2026-12-28 (Ravid: "the pattern doesn't match"), the strapwork read off the photo's tall
      // cylinders, in place of a lattice of crossing diagonals: a wide gold band at the hem (0.06 H) and a thin
      // rim at the top; straps standing straight up the shade every ~29 cm round it; between each two, a small
      // square at mid-height; from the top and the foot of each upright a strap running in to the near corner
      // of the square on either side (an hourglass between every two uprights); and a strap round the middle
      // from square to square, through the uprights.
      const bandH = Math.max(36, H * 0.06);
      const rimH = 18;
      b.parts.push(tagged("frame", cyl(R * 1.01, bandH, vec3(0, 0, 0), strapM, R * 1.01, 40)));
      b.parts.push(tagged("frame", cyl(R * 1.01, rimH, vec3(0, 0, H - rimH), strapM, R * 1.01, 40)));
      const sr = R + 4;
      const on = (deg: number, z: number): Vec3 => vec3(sr * Math.cos(rad(deg)), sr * Math.sin(rad(deg)), z);
      const strap = (a: [number, number], c: [number, number]) => {
        const steps = Math.max(2, Math.ceil(Math.abs(c[0] - a[0]) / 6));
        const pts = Array.from({ length: steps + 1 }, (_, k) => on(a[0] + ((c[0] - a[0]) * k) / steps, a[1] + ((c[1] - a[1]) * k) / steps));
        b.parts.push(tagged("frame", tubePart(pts, 5, vec3(0, 0, 0), strapM, { radialSegments: 5, tubularSegments: steps * 2 })));
      };
      const modules = Math.max(4, Math.round((2 * Math.PI * R) / 290));
      const step = 360 / modules;
      const zMid = H * 0.49;
      const zTop = H - rimH;
      const half = Math.min(R * 0.17, H * 0.045, 50);
      const halfDeg = (half / sr) * (180 / Math.PI);
      for (let k = 0; k < modules; k++) {
        const up = k * step;
        const c = up + step / 2;
        strap([up, bandH], [up, zTop]);
        // The square at mid-height, and the strap round the middle to the next one.
        strap([c - halfDeg, zMid - half], [c + halfDeg, zMid - half]);
        strap([c + halfDeg, zMid - half], [c + halfDeg, zMid + half]);
        strap([c + halfDeg, zMid + half], [c - halfDeg, zMid + half]);
        strap([c - halfDeg, zMid + half], [c - halfDeg, zMid - half]);
        strap([c + halfDeg, zMid], [c + step - halfDeg, zMid]);
        // The hourglass: from each upright's top and foot in to the square's near corners.
        strap([up, zTop], [c - halfDeg, zMid + half]);
        strap([up + step, zTop], [c + halfDeg, zMid + half]);
        strap([up, bandH], [c - halfDeg, zMid - half]);
        strap([up + step, bandH], [c + halfDeg, zMid - half]);
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.45), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.2 });
      addChain(b, H, ctx.chainMm, strapM, 4);
      return b;
    }

    case "boho-shade": {
      // Rich bohemian / Victorian / striped / scalloped / fringed / pleated fabric & coolie shades:
      // cabaret (46196/46193/46195/46194), bella-vista (46010), marina (46339), soul (46338), solis (46327), safira (46177),
      // noma (46328), norma (46329), riva (46336), rival (46337), terra (46330), ombrella (45786), pink-fringe (41803), japanika (34981), sunny-coolie (16685)
      if (variant === "cabaret-open") {
        // 46196 CABARET שמנת alone (wave 2, Ravid: "the opening needs to be more open") — cabaretOpenShade.
        cabaretOpenShade(b, R, H, ctx.chainMm, spec, accent ?? tone);
        return b;
      }
      if (variant === "sunny-coolie") {
        // 16685 — Matte-black flat shallow petal-scalloped metal coolie shade + large exposed clear ST64 Edison bulb below
        const matteBlk: MaterialRef = { colour: "#1e1e20", kind: "matte", twoSided: true };
        const rimZ = H * 0.56;
        b.parts.push(tagged("globes", lathe([{ r: R, z: 0 }, { r: R * 0.55, z: H * 0.16 }, { r: 24, z: H * 0.28 }], vec3(0, 0, rimZ), matteBlk, { segments: 32, relief: { kind: "ribbed", count: 16, depthMm: 8 } })));
        b.parts.push(tagged("frame", cyl(22, H * 0.24, vec3(0, 0, rimZ + H * 0.22), matteBlk, 20, 14)));
        addEdisonBulb(b, 0, 0, rimZ + 22, clamp(R * 0.24, 38, 56), matteBlk, false);
        addChain(b, H, ctx.chainMm, BRONZE_M, 3.5);
        return b;
      }
      if (variant === "japanika") {
        // 34981 JAPANIKA — Oblate glowing amber Hoi An silk pumpkin with 16 thin dark bamboo ribs + black wood base fitting + hanging bead & tassel
        // Wave 2 2026-12-28 (Ravid: "the shape is off, add the hang thing — not the same shape and not the
        // same colour — black"), from the photo: not a round pumpkin but the Hoi An onion — a long, gently
        // convex cone falling from a high, fairly crisp shoulder to a small cream collar, under a domed top;
        // the ribs follow the body. Under the collar the hanging piece is BLACK: a turned black finial, a
        // short black cord, a black bead and a black tassel (it was a red cone). A black cap and cord on top.
        const silkGlow: MaterialRef = { colour: "#f0b464", kind: "lit", pattern: { kind: "linen", fine: true } };
        const hangH = H * 0.3;
        const bodyZ = hangH;
        const bodyH = H * 0.66;
        const shoulder = 0.58;
        // fractions of R (r) and of bodyH (z): the collar, the long lower cone, the rounded shoulder, the dome
        const SHAPE: [number, number][] = [
          [0.17, 0], [0.3, 0.06], [0.45, 0.14], [0.6, 0.24], [0.74, 0.34], [0.86, 0.44], [0.95, 0.52], [1, shoulder], [0.99, 0.63], [0.94, 0.7], [0.84, 0.78], [0.68, 0.86], [0.48, 0.93], [0.28, 0.98], [0.14, 1],
        ];
        const prof = SHAPE.map(([r, z]) => ({ r: r * R, z: z * bodyH }));
        b.parts.push(tagged("globes", lathe(prof, vec3(0, 0, bodyZ), silkGlow, { segments: 48 })));
        for (let i = 0; i < 16; i++) {
          const a = rad(i * 22.5);
          b.parts.push(tagged("frame", tubePart(prof.map((q) => vec3((q.r + 3) * Math.cos(a), (q.r + 3) * Math.sin(a), bodyZ + q.z)), 3, vec3(0, 0, 0), BLACK_M, { radialSegments: 4, tubularSegments: 28 })));
        }
        // The cream collar at the foot of the silk, then the black finial under it
        const collarR = R * 0.19;
        b.parts.push(tagged("frame", cyl(collarR, bodyH * 0.035, vec3(0, 0, bodyZ - bodyH * 0.025), { colour: "#e9e0cc", kind: "matte" }, collarR, 24)));
        const finH = hangH * 0.22;
        const finTop = bodyZ - bodyH * 0.025;
        b.parts.push(tagged("frame", lathe([{ r: 3, z: 0 }, { r: collarR * 0.35, z: finH * 0.2 }, { r: collarR * 0.75, z: finH * 0.55 }, { r: collarR * 0.9, z: finH * 0.85 }, { r: collarR * 0.95, z: finH }], vec3(0, 0, finTop - finH), BLACK_M, { segments: 20 })));
        // The black cord, bead and tassel
        const cordTop = finTop - finH;
        const beadR = Math.max(10, R * 0.05);
        const cordLen = hangH * 0.3;
        b.parts.push(tagged("frame", cyl(1.6, cordLen, vec3(0, 0, cordTop - cordLen), BLACK_M, 1.6, 6)));
        b.parts.push(tagged("frame", sphere(beadR, vec3(0, 0, cordTop - cordLen - beadR), BLACK_M, 14)));
        const tasselTop = cordTop - cordLen - beadR * 2;
        // The tassel is built here, not by addTassel (which tags it "globes", the shade's piece): a fabric
        // black took the lamp's own light and read beige in the Phase 2 shot. Ravid's note says the
        // hanging piece is black, so the tassel is the bead's black.
        const tasselR = beadR * 0.7;
        const tasselLen = Math.max(20, tasselTop);
        const tasselHeadH = Math.min(tasselLen * 0.24, tasselR * 2.2);
        const tasselM = BLACK_M;
        b.parts.push(tagged("frame", sphere(tasselR * 0.85, vec3(0, 0, tasselTop - tasselHeadH * 0.5), tasselM, 8)));
        b.parts.push(tagged("frame", cyl(tasselR * 1.35, tasselLen - tasselHeadH, vec3(0, 0, tasselTop - tasselLen), tasselM, tasselR * 0.7, 10)));
        // The black cap and cord on top
        b.parts.push(tagged("frame", cyl(R * 0.15, 16, vec3(0, 0, bodyZ + bodyH - 4), BLACK_M, R * 0.1, 16)));
        b.parts.push(tagged("chain", cyl(2.5, Math.max(1, H - (bodyZ + bodyH + 12)), vec3(0, 0, bodyZ + bodyH + 12), BLACK_M, 2.5, 6)));
        b.emitters.push({ at: vec3(0, 0, bodyZ + bodyH * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
        addChain(b, H, ctx.chainMm, BLACK_M, 3);
        return b;
      }
      if (variant === "pink-fringe") {
        // 41803 — Narrow dark bronze metal top band (~16% H) + 2 long dusty-rose fringe curtains (lower 90% width).
        // Wave 1 2026-12-28 (Ravid: "the colour and the texture are off, should be פרנזים"): the photo's dusty
        // salmon-rose, not a candy pink; the band its dark brown bronze; and each curtain REAL FRINGE — fine
        // strands with a ragged hem (FringePattern), as CALMA's. Wave 1b ("more see-through + the bulb
        // inside"): one sheer, glowing curtain each, and a small bulb hanging inside the upper one. Wave 1c
        // ("see the overlap", measured from the photo): the upper curtain's hem at 0.35 of the height hangs
        // OVER the lower curtain, which hangs from its own thin bronze ring at 0.47 — the dark line the
        // photo shows through the upper fringe — so the two overlap by 0.12 of the height.
        const bandH = H * 0.16;
        const bandZ = H - bandH;
        const bronzeM = metalMaterial("#5e4232");
        b.parts.push(tagged("frame", lathe([{ r: R, z: 0 }, { r: R, z: bandH }], vec3(0, 0, bandZ), bronzeM, { segments: 44 })));
        const ring = (rr: number) => Array.from({ length: 49 }, (_, i) => ({ x: Math.sin((i / 48) * Math.PI * 2) * rr, y: Math.cos((i / 48) * Math.PI * 2) * rr }));
        const lowerTop = H * 0.47;
        const curtains: [number, number, number][] = [
          [R * 0.99, H * 0.35, bandZ - H * 0.35],
          [R * 0.88, 0, lowerTop],
        ];
        b.parts.push(tagged("frame", torus(R * 0.88, 4, vec3(0, 0, lowerTop), bronzeM, { segments: 44 })));
        // Wave 1d ("less see-through"): a full curtain. Wave 1e: no glow band at the bulb's height (Ravid).
        const bulbDown = Math.round(H * 0.2);
        for (const [cr, cz, ch] of curtains) {
          const len = Math.round(ch);
          const sheer: MaterialRef = { colour: "#c98272", kind: "lit", twoSided: true, pattern: { kind: "fringe", lengthMm: len } };
          b.parts.push(tagged("globes", { shape: "ribbon", path: ring(cr), h: len, at: vec3(0, 0, cz + ch - len), pleatMm: 10, amplitudeMm: 4, material: sheer }));
        }
        const bulbR = clamp(R * 0.09, 32, 55);
        const bulbZ = bandZ - bulbDown;
        b.parts.push(tagged("chain", rod(vec3(0, 0, bandZ + bandH * 0.5), vec3(0, 0, bulbZ + bulbR), 2, BLACK_M, 5)));
        b.parts.push(tagged("bulb", sphere(bulbR, vec3(0, 0, bulbZ), WARM_GLOW, 12)));
        b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 0.9, colour: ENVELOPE.bulb, strength: 1 });
        addChain(b, H, ctx.chainMm, GOLD_M, 4);
        return b;
      }
      if (variant === "bella-vista") {
        // 46010 BELLA VISTA — Terracotta cap + shallow straight conical linen roof + vertical glowing linen drum band + long dusty-rose fringe curtain.
        // Wave 2 2026-12-28 (Ravid: "the texture is off, and the length"), measured on the photo's lamps (the
        // fringe and the drum stand upright, so a view from above shortens both alike): the fringe about 1.9
        // times the drum and about a third of the width — 0.37 of the height, the drum 0.195, the roof 0.245
        // and the cap 0.19 over it (it was 0.48 / 0.22 / 0.2 / 0.1) — the cap widening UP from the roof's
        // top (0.14 R) to 0.255 R as the photo's; the fringe REAL fringe (FringePattern, as 053's), its
        // strands lit by the drum over them; the drum band and the roof the photo's woven linen.
        const fringeH = H * 0.37;
        const drumH = H * 0.195;
        const roofH = H * 0.245;
        const capH = H * 0.19;
        const drumZ = fringeH;
        const roofZ = drumZ + drumH;
        const capZ = roofZ + roofH;
        const linenGlow: MaterialRef = { colour: "#f5dec0", kind: "lit", pattern: { kind: "linen" } };
        const terraM = clothMaterial("#b85d40");
        const fringeLen = Math.round(fringeH);
        const roseFringe: MaterialRef = { colour: "#c87f82", kind: "lit", twoSided: true, pattern: { kind: "fringe", lengthMm: fringeLen } };
        b.parts.push(tagged("globes", lathe([{ r: R, z: 0 }, { r: R, z: drumH }], vec3(0, 0, drumZ), linenGlow, { segments: 44 })));
        b.parts.push(tagged("globes", lathe([{ r: R, z: 0 }, { r: R * 0.14, z: roofH }], vec3(0, 0, roofZ), { ...clothMaterial("#e4d2b4"), pattern: { kind: "linen" } }, { segments: 44 })));
        b.parts.push(tagged("frame", lathe([{ r: R * 0.14, z: 0 }, { r: R * 0.255, z: capH }, { r: R * 0.2, z: capH }], vec3(0, 0, capZ), terraM, { segments: 24 })));
        const ring = Array.from({ length: 49 }, (_, i) => ({ x: Math.sin((i / 48) * Math.PI * 2) * R, y: Math.cos((i / 48) * Math.PI * 2) * R }));
        b.parts.push(tagged("globes", { shape: "ribbon", path: ring, h: fringeLen, at: vec3(0, 0, 0), pleatMm: 10, amplitudeMm: 3.5, material: roseFringe }));
        b.emitters.push({ at: vec3(0, 0, drumZ + drumH * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.2 });
        addChain(b, H, ctx.chainMm, BLACK_M, 4);
        return b;
      }
      if (variant === "safira") {
        // 46177 SAFIRA — 2-stage bohemian lantern: gathered cream chiffon cone -> wide drum wrapped in red kilim band + 12 dusky-rose tassels -> lower small red-banded drum + glowing beaded curtain
        const lowerH = H * 0.28;
        const drumH = H * 0.26;
        const coneH = H * 0.4;
        const drumZ = lowerH;
        const coneZ = drumZ + drumH;
        const creamGlow: MaterialRef = { colour: "#f5ebd8", kind: "lit" };
        const redM: MaterialRef = { colour: "#a2242a", kind: "lit", twoSided: true };
        const kilimM: MaterialRef = { colour: "#c86832", kind: "lit", twoSided: true };
        const tasselM = clothMaterial("#b5645c");
        b.parts.push(tagged("globes", lathe([{ r: R, z: 0 }, { r: R * 0.28, z: coneH }], vec3(0, 0, coneZ), creamGlow, { segments: 36, relief: { kind: "fluted", count: 36, depthMm: 4 } })));
        b.parts.push(tagged("globes", lathe([{ r: R, z: 0 }, { r: R, z: drumH }], vec3(0, 0, drumZ), redM, { segments: 36 })));
        b.parts.push(tagged("frame", cyl(R + 3, drumH * 0.28, vec3(0, 0, drumZ + 12), kilimM, R + 3, 36)));
        for (let i = 0; i < 12; i++) {
          const p = polar(R * 1.01, i * 30);
          addTassel(b, p.x, p.y, drumZ, 12, 85, tasselM);
        }
        // Lower small red-banded drum + dense glowing bead curtain
        const subR = R * 0.52;
        b.parts.push(tagged("frame", cyl(subR, 38, vec3(0, 0, lowerH - 38), redM, subR, 24)));
        for (let i = 0; i < 24; i++) {
          const p = polar(subR * 0.96, i * 15);
          b.parts.push(tagged("crystal", cyl(3, lowerH - 42, vec3(p.x, p.y, 6), { colour: "#ffe5b5", kind: "emissive", opacity: 0.85 }, 3, 5)));
        }
        b.emitters.push({ at: vec3(0, 0, drumZ), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.2 });
        addChain(b, H, ctx.chainMm, BLACK_M, 5);
        return b;
      }
      // Cabaret, Marina, Soul, Solis, Noma, Norma, Riva, Rival, Terra, Ombrella:
      // Wide scalloped/piped umbrella or tulip dome + optional collar + optional vertical cabana stripes + long 1/2/3-layer fringe + optional tassels
      const isCabaret = variant === "cabaret";
      const isStriped = variant === "marina" || variant === "soul";
      const isTulip = variant === "norma" || variant === "soul";
      const isLongFringe = variant === "rival" || variant === "solis" || variant === "ombrella";
      const fringeH = isLongFringe ? H * 0.52 : isCabaret ? H * 0.28 : H * 0.36;
      const collarH = isCabaret ? H * 0.22 : 0;
      // A closed dome hangs by a brass cap and its loop, inside the row's own height.
      const capH = isCabaret || isTulip ? 0 : H * 0.075;
      const domeH = H - fringeH - collarH - capH;
      const domeZ = fringeH;
      const mainCol = accent ?? tone;
      // A shade in its own cloth (LampSpec.cloth — 068's velvet, wave 2 2026-12-28) wears it; absent = as it was.
      // Lit from within: as plain cloth the photo studio's key took a deep red to coral and navy to sky blue.
      const lamplit = (colour: string): MaterialRef => bulbThrough({ colour, kind: "lit", twoSided: true }, domeZ, domeZ + domeH);
      const mainM: MaterialRef = { ...lamplit(mainCol), ...(spec.cloth ? { pattern: { kind: spec.cloth } } : {}) };
      const altM = lamplit("#f6f2e8");
      // CUT IN WAVES (wave 2 2026-12-28 — 068 CABARET אדום and 056 MARINA, Ravid: "the texture and the waves
      // cut at the bottom"; the row's LampSpec.scallop with a depth — Riva and Rival's tassel scallops carry
      // none and stay as they were): the cloth goes on below the dome's foot in one round lobe a wave, the
      // waves' points on the ribs (a wave from +x, as the ribs), the piping along the lobed edge, and the
      // fringe — REAL fringe (FringePattern, as 053's), lit by the bulb — hung from the lobes, so its hem
      // is the same waves. Absent = the straight hem.
      const nRibs = spec.ribs?.count ?? 8;
      const waves = { count: spec.scallop?.count ?? nRibs, depthMm: spec.scallop?.depthMm ?? Math.min(32, R * 0.09) };
      const waveDip = (a: number) => waves.depthMm * Math.abs(Math.sin((a * waves.count) / 2));
      const ringFromX = (rr: number) => Array.from({ length: 97 }, (_, i) => ({ x: Math.cos((i / 96) * Math.PI * 2) * rr, y: Math.sin((i / 96) * Math.PI * 2) * rr }));
      const pipeCol = spec.ribs?.colour ?? spec.trim ?? "#1f1f1f";
      const pipeM = clothMaterial(pipeCol);
      const prof: { r: number; z: number }[] = isTulip
        ? curved([{ r: R, z: 0 }, { r: R * 0.96, z: domeH * 0.45 }, { r: R * 0.72, z: domeH * 0.75 }, { r: R * 0.26, z: domeH * 0.88 }, { r: R * 0.42, z: domeH }], 5)
        : isCabaret
          ? curved([{ r: R, z: 0 }, { r: R * 0.955, z: domeH * 0.35 }, { r: R * 0.83, z: domeH * 0.68 }, { r: R * 0.68, z: domeH * 0.88 }, { r: R * 0.51, z: domeH }], 5)
          : curved([{ r: R, z: 0 }, { r: R * 0.985, z: domeH * 0.2 }, { r: R * 0.93, z: domeH * 0.42 }, { r: R * 0.82, z: domeH * 0.62 }, { r: R * 0.65, z: domeH * 0.79 }, { r: R * 0.42, z: domeH * 0.92 }, { r: R * 0.2, z: domeH * 0.985 }, { r: R * 0.06, z: domeH }], 4);
      if (isStriped) {
        // Striped cloth cut in panels (46339, measured off its photograph 2026-12-31): each panel is a piece of
        // the same upright stripes, so the middle stripe runs to the top and the outer ones run out into the
        // seams. The cloth is stretched from rib to rib, a little flatter between them than the round.
        const stripes = variant === "marina" ? [-0.5, -0.4, -0.15, 0.15, 0.4, 0.5] : [-0.5, -0.17, 0.17, 0.5];
        const half = Math.PI / nRibs;
        const at = (q: { r: number; z: number }, mid: number, f: number, foot: boolean) => {
          const d = f * 2 * half;
          const flat = 0.6 * (1 - Math.cos(half) / Math.cos(d)) * Math.min(1, q.z / (domeH * 0.25));
          return vec3(q.r * (1 - flat) * Math.cos(mid + d), q.r * (1 - flat) * Math.sin(mid + d), domeZ + q.z - (foot ? waveDip(mid + d) : 0));
        };
        for (let i = 0; i < nRibs; i++) {
          const mid = (2 * i + 1) * half;
          for (let k = 1; k < stripes.length; k++) {
            // How wide the panel is at a height, and where a stripe's edge falls in it.
            const edge = (f: number, q: { r: number }) => (Math.abs(f) === 0.5 ? f : clamp(f / Math.pow(Math.max(0.02, q.r / R), 0.55), -0.5, 0.5));
            const upTo = prof.findIndex((q) => edge(stripes[k], q) - edge(stripes[k - 1], q) < 0.004);
            const run = upTo < 0 ? prof : prof.slice(0, upTo + 1);
            if (run.length < 2) continue;
            const rows = run.map((q, j) => Array.from({ length: 3 }, (_, c) => at(q, mid, edge(stripes[k - 1], q) + ((edge(stripes[k], q) - edge(stripes[k - 1], q)) * c) / 2, j === 0)));
            b.parts.push(tagged("globes", { shape: "sheet", rows, at: vec3(0, 0, 0), material: k % 2 === 1 ? mainM : altM }));
          }
        }
      } else {
        b.parts.push(tagged("globes", lathe(prof, vec3(0, 0, domeZ), mainM, { segments: 64 })));
        b.parts.push(tagged("globes", { shape: "ribbon", path: ringFromX(R), h: 8, at: vec3(0, 0, domeZ - 2), scallop: { ...waves, level: true }, material: mainM }));
      }
      if (capH) hangerCap(b, domeZ + domeH - 4, H, clamp(R * 0.13, 22, 60), metalMaterial("#9c7a40"));
      // Top fringed fabric collar (Cabaret)
      if (isCabaret) {
        const colR = R * 0.52;
        b.parts.push(tagged("globes", lathe([{ r: colR, z: 0 }, { r: colR, z: collarH }], vec3(0, 0, domeZ + domeH), mainM, { segments: 32 })));
        const cRing = Array.from({ length: 33 }, (_, i) => ({ x: Math.sin((i / 32) * Math.PI * 2) * (colR + 3), y: Math.cos((i / 32) * Math.PI * 2) * (colR + 3) }));
        // With the waves the collar's fringe is real fringe too (the photo's collar is all strands).
        const collarLen = Math.round(collarH * 0.92);
        const collarM: MaterialRef = { colour: spec.fringe?.colour ?? mainCol, kind: "lit", twoSided: true, pattern: { kind: "fringe", lengthMm: collarLen } };
        b.parts.push(tagged("globes", { shape: "ribbon", path: cRing, h: collarLen, at: vec3(0, 0, domeZ + domeH + 4), pleatMm: 9, amplitudeMm: 3, material: collarM }));
      }
      // Horizontal bands (Terra)
      if (spec.bands) {
        for (const bd of spec.bands) {
          const bz = domeZ + bd.z * domeH;
          b.parts.push(tagged("frame", cyl(R * 0.96, bd.h * domeH, vec3(0, 0, bz), clothMaterial(bd.colour), R * 0.94, 36)));
        }
      }
      // Piped ribs & scalloped/pointed hem
      const pipeR = clamp(R * 0.009, 2.5, 5);
      // The piping lies ON the cloth: out along its own slope, not only outward.
      const over = prof.map((q, i) => {
        const [p0, p1] = [prof[Math.max(0, i - 1)], prof[Math.min(prof.length - 1, i + 1)]];
        const l = Math.hypot(p1.r - p0.r, p1.z - p0.z) || 1;
        return { r: q.r + ((p1.z - p0.z) / l) * 2, z: q.z - ((p1.r - p0.r) / l) * 2 };
      });
      for (let i = 0; i < nRibs; i++) {
        const a = rad(i * (360 / nRibs));
        b.parts.push(tagged("frame", { ...tubePart(over.map((q) => vec3(q.r * Math.cos(a), q.r * Math.sin(a), domeZ + q.z)), pipeR, vec3(0, 0, 0), pipeM, { radialSegments: 6 }), smooth: false } as Part));
      }
      const scPts: Vec3[] = [];
      const scN = waves.count * 10;
      for (let i = 0; i < scN; i++) {
        const a = (i / scN) * Math.PI * 2;
        scPts.push(vec3((R + 3) * Math.cos(a), (R + 3) * Math.sin(a), domeZ - waveDip(a)));
      }
      b.parts.push(tagged("frame", { ...tubePart(scPts, pipeR * 1.15, vec3(0, 0, 0), pipeM, { closed: true, radialSegments: 6 }), smooth: false } as Part));
      // Tassels at points (Riva, Rival)
      if (spec.scallop?.tassels) {
        const tm = clothMaterial(spec.scallop.tassels);
        for (let i = 0; i < nRibs; i++) {
          const p = polar(R + 4, (i + 0.5) * (360 / nRibs));
          addTassel(b, p.x, p.y, domeZ - 26, 11, 75, tm);
        }
      }
      // 1, 2 or 3 layers of long fringe, every one of them strands lit by the bulb over it, its head following
      // the waves it hangs from.
      const strands = (colour: string, rr: number, top: number, len: number) => {
        const lengthMm = Math.round(len);
        b.parts.push(tagged("globes", { shape: "ribbon", path: ringFromX(rr), h: lengthMm, at: vec3(0, 0, top - lengthMm), pleatMm: 10, amplitudeMm: 4, scallop: waves, material: { colour, kind: "lit", twoSided: true, pattern: { kind: "fringe", lengthMm } } }));
      };
      const fringe1 = spec.fringe?.colour ?? mainCol;
      const drop = fringeH - waves.depthMm;
      if (variant === "solis") for (let t = 2; t >= 0; t--) strands(fringe1, R * (0.98 - t * 0.04), fringeH - (drop * t) / 3.4, drop * (t === 2 ? 1 - 2 / 3.4 : 0.42));
      else if (spec.fringe2) {
        strands(spec.fringe2.colour ?? "#ede3cf", R * 0.94, fringeH, drop);
        strands(fringe1, R * 0.98, fringeH, drop * 0.54);
      } else strands(fringe1, R * 0.98, fringeH, drop);
      b.parts.push(tagged("bulb", cyl(R * 0.65, 12, vec3(0, 0, domeZ + 12), WARM_GLOW, R * 0.65, 24)));
      b.emitters.push({ at: vec3(0, 0, domeZ + domeH * 0.35), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
      addChain(b, H, ctx.chainMm, BRASS_M, 5);
      return b;
    }

    case "velora-petals": {
      if (variant === "tiffany-leaf") {
        // 46355 TIFFANY — Tall continuous tapering cone of overlapping pointed frosted-glass leaf scales under stacked gold rings
        const leafM: MaterialRef = { ...CRYSTAL, colour: "#ffe0a6" };
        for (let k = 0; k < 6; k++) b.parts.push(tagged("frame", torus(R * (0.98 - k * 0.04), 7, vec3(0, 0, H * (0.86 + k * 0.025)), GOLD_M, { segments: 32 })));
        const nRows = 11;
        for (let rIdx = 0; rIdx < nRows; rIdx++) {
          const t = rIdx / (nRows - 1);
          const rr = R * (0.96 - 0.8 * t);
          const zz = H * (0.86 - 0.72 * t);
          const nLeaves = Math.max(6, Math.round((2 * Math.PI * rr) / clamp(R * 0.17, 24, 60)));
          const lh = H * 0.16;
          const lw = clamp((2 * Math.PI * rr) / nLeaves * 0.62, 22, 68);
          for (let i = 0; i < nLeaves; i++) {
            const p = polar(rr, i * (360 / nLeaves) + rIdx * 11);
            b.instanced.push(prismDrop(Math.round(lw * 1.5), lh, { at: vec3(p.x, p.y, zz), material: leafM, piece: "crystal" }));
          }
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.3 });
        addChain(b, H, ctx.chainMm, GOLD_M, 6);
        return b;
      }
      // 46526 VELORA — 7 arched brass petals carrying overlapping fans of frosted glass rods over 3 stepped tiers of dense frosted rods
      const frostedRodM: MaterialRef = { ...CRYSTAL, colour: "#ffe3b0" };
      const rodW = clamp(Math.round(R * 0.045), 12, 26);
      const crownZ = H * 0.62;
      const archH = H * 0.34;
      const RODS = Math.max(8, Math.round((R * rad(48)) / (rodW * 1.1)));
      for (let i = 0; i < 7; i++) {
        const aMid = rad(i * (360 / 7));
        const aSpan = rad(24);
        const archPts: Vec3[] = [];
        for (let k = 0; k <= RODS; k++) {
          const s = (k / RODS) * 2 - 1;
          const ang = aMid + s * aSpan;
          const zz = crownZ + Math.cos(s * Math.PI * 0.5) * archH;
          archPts.push(vec3(R * Math.cos(ang), R * Math.sin(ang), zz));
          // Dense hanging frosted glass rods along the arch
          const rLen = H * 0.32;
          b.instanced.push(barDrop(rodW, rLen, { at: vec3(R * 0.98 * Math.cos(ang), R * 0.98 * Math.sin(ang), zz), material: frostedRodM, piece: "crystal" }));
        }
        b.parts.push(tagged("frame", tubePart(archPts, 10, vec3(0, 0, 0), BRASS_M, { radialSegments: 6, tubularSegments: 36 })));
      }
      // 3 lower stepped circular tiers of dense frosted glass rods
      for (const [rf, zf, th] of [[0.76, 0.34, 0.28], [0.52, 0.16, 0.24], [0.28, 0.02, 0.18]] as const) {
        b.parts.push(tagged("frame", torus(R * rf, 8, vec3(0, 0, H * (zf + th)), BRASS_M, { segments: 32 })));
        curtain(b, { r: R * rf, z: H * (zf + th), lenMm: H * th * 1.1, widthMm: rodW, hang: "bar", material: frostedRodM });
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.3 });
      addChain(b, H, ctx.chainMm, BRASS_M, 7);
      return b;
    }

    case "renaissance-basket":
      return renaissanceBasket(ctx, frame);
    case "pearl-empire-bell": {
      // Tall concave bell-over-bowl chain/crystal/wood-bead empires:
      // chrome-chain (46205), coffee-chain (46183), black-chain (46206), gala-lattice (46190), oblong-champagne (46187), flat-crystal-bell (42962), wood-bead-empire (41805/42689)
      if (variant === "oblong-champagne") {
        // 46187 — Oblong wavy champagne metal top rim + dense catenary veil of champagne chains sweeping inward + long central chain tail
        const rimZ = H * 0.88;
        const bowlZ = H * 0.42;
        const champM = metalMaterial("#d8be92");
        const rimPts: Vec3[] = [];
        for (let i = 0; i <= 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          const wave = Math.sin(a * 6) * 26;
          rimPts.push(vec3(Math.cos(a) * (W / 2), Math.sin(a) * (D / 2), rimZ + wave));
        }
        b.parts.push(tagged("frame", tubePart(rimPts, 14, vec3(0, 0, 0), champM, { closed: true, radialSegments: 7, tubularSegments: 48 })));
        // Sweeping inward catenary curtain of fine champagne chains + long central tail
        for (let i = 0; i < 150; i++) {
          const a = (i / 150) * Math.PI * 2;
          const x0 = Math.cos(a) * (W / 2);
          const y0 = Math.sin(a) * (D / 2);
          const pts: Vec3[] = [
            vec3(x0, y0, rimZ),
            vec3(x0 * 0.72, y0 * 0.72, (rimZ + bowlZ) * 0.5),
            vec3(x0 * 0.16, y0 * 0.16, bowlZ),
          ];
          b.parts.push(tagged("crystal", tubePart(pts, 2.6, vec3(0, 0, 0), champM, { radialSegments: 4, tubularSegments: 14 })));
        }
        // Long dense central chain tail descending to z = 0
        const tail = Math.min(W, D);
        for (const [q, n] of [[1, 54], [0.7, 32]] as const) strands(b, [{ r: tail * 0.13 * q, z: 0 }, { r: tail * 0.14 * q, z: bowlZ * 0.5 }, { r: tail * 0.18 * q, z: bowlZ }], vec3(0, 0, 0), { count: n, mm: 2.4, material: champM });
        b.parts.push(tagged("bulb", sphere(65, vec3(0, 0, H * 0.65), WARM_GLOW, 10)));
        b.emitters.push({ at: vec3(0, 0, H * 0.65), radiusMm: W * 0.6, colour: ENVELOPE.bulb, strength: 1.2 });
        addChain(b, rimZ + 25, ctx.chainMm, champM, 6);
        return b;
      }
      if (variant === "gala-lattice") {
        // 46190 GALA, measured off its photograph (2026-12-31, Alik): a pleated palm crown, a studded ball, a
        // brass collar, a neck that flares down to the belt a third of the way up, a round bowl and a small
        // finial. All of it but the brass is square windows of cut crystal in a brass frame.
        const crystal: MaterialRef = { colour: "#fff0d8", kind: "crystal", opacity: 1 };
        const brass = metalMaterial("#a98548");
        const footZ = H * 0.085;
        const beltZ = H * 0.33;
        const collarZ = H * 0.765;
        const ballR = R * 0.4;
        const ballZ = collarZ + H * 0.045 + ballR * 0.92;
        // The bowl, the bell over the belt, the ball.
        const bowl = Array.from({ length: 13 }, (_, i) => {
          const t = i / 12;
          return { r: R * (0.36 + 0.62 * Math.sin((t * Math.PI) / 2)), z: footZ + (beltZ - footZ) * (1 - Math.cos((t * Math.PI) / 2)) };
        });
        const bell = curved([{ r: R * 0.98, z: beltZ + H * 0.012 }, { r: R * 0.72, z: H * 0.43 }, { r: R * 0.5, z: H * 0.54 }, { r: R * 0.38, z: H * 0.65 }, { r: R * 0.33, z: collarZ }]);
        const how = { round: 44, crystal, wire: brass, wireMm: 1.8 };
        studded(b, bowl, vec3(0, 0, 0), how);
        studded(b, bell, vec3(0, 0, 0), { ...how, leastMm: 18 });
        const ball = Array.from({ length: 13 }, (_, i) => {
          const a = rad(-66 + i * 11);
          return { r: ballR * Math.cos(a), z: ballZ + ballR * Math.sin(a) };
        });
        studded(b, ball, vec3(0, 0, 0), { ...how, round: 26, leastMm: 14 });
        // The belt, the collar and the foot, each a turned moulding.
        b.parts.push(tagged("frame", lathe([{ r: R * 0.97, z: -20 }, { r: R, z: -17 }, { r: R * 1.0, z: -8 }, { r: R * 0.985, z: -4 }, { r: R * 0.985, z: 6 }, { r: R, z: 10 }, { r: R * 1.0, z: 17 }, { r: R * 0.97, z: 20 }], vec3(0, 0, beltZ), brass, { segments: 64 })));
        const cH = H * 0.045;
        b.parts.push(tagged("frame", lathe([{ r: R * 0.33, z: 0 }, { r: R * 0.37, z: cH * 0.12 }, { r: R * 0.37, z: cH * 0.4 }, { r: R * 0.345, z: cH * 0.48 }, { r: R * 0.37, z: cH * 0.58 }, { r: R * 0.36, z: cH * 0.88 }, { r: R * 0.2, z: cH }], vec3(0, 0, collarZ), brass, { segments: 40 })));
        b.parts.push(tagged("frame", lathe(curved([{ r: 3, z: 0 }, { r: R * 0.05, z: H * 0.012 }, { r: R * 0.03, z: H * 0.026 }, { r: R * 0.08, z: H * 0.04 }, { r: R * 0.06, z: H * 0.052 }, { r: R * 0.2, z: H * 0.062 }, { r: R * 0.37, z: H * 0.078 }, { r: R * 0.38, z: footZ + 4 }], 4), vec3(0, 0, 0), brass, { segments: 40 })));
        // The palm crown: a pleated collar opening up and out, its lip in waves.
        const crownZ = ballZ + ballR * 0.9;
        const crownH = Math.max(20, H - crownZ - H * 0.02);
        b.parts.push(tagged("crown", lathe(curved([{ r: R * 0.17, z: 0 }, { r: R * 0.17, z: crownH * 0.3 }, { r: R * 0.24, z: crownH * 0.62 }, { r: R * 0.42, z: crownH * 0.9 }, { r: R * 0.4, z: crownH }, { r: R * 0.16, z: crownH * 0.8 }], 5), vec3(0, 0, crownZ), { ...brass, twoSided: true }, { segments: 72, relief: { kind: "fluted", count: 18, depthMm: 6, rim: "scalloped", rimCount: 18, rimDepthMm: 6 } })));
        b.parts.push(tagged("crown", cyl(R * 0.05, H - crownZ - crownH * 0.6, vec3(0, 0, crownZ + crownH * 0.6), brass, R * 0.035, 16)));
        // Its candles stand inside, seen through the neck and the belly.
        for (let i = 0; i < 6; i++) {
          const p = polar(R * 0.42, i * 60);
          b.parts.push(tagged("bulb", lathe([{ r: 4, z: 0 }, { r: 11, z: 14 }, { r: 9, z: 34 }, { r: 1, z: 56 }], vec3(p.x, p.y, beltZ + H * 0.03), WARM_GLOW, { segments: 10 })));
        }
        b.emitters.push({ at: vec3(0, 0, beltZ + 40), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.2 });
        addChain(b, H, ctx.chainMm, brass, 5);
        return b;
      }
      if (variant === "flat-crystal-bell") {
        // 42962 CRYSTAL BELL — Flat top broad brass rim (NO conical tent above!) + dense warm-glowing amber crystal basket.
        // Wave 2 2026-12-28 (Ravid: "the texture: it is small glass stones"): the basket is SMALL GLASS STONES,
        // not a shell — measured on the photo, 17 rows from the rim to the tip, 64 to a row, each a little
        // cut-crystal block as tall as its row and as wide as its place on the ring (the strings converge to
        // the tip, so the stones narrow with the bell), every row turned half a stone from the one above; a
        // dark string up between every second column; behind them the warm glow of the lit basket.
        const rimZ = H * 0.88;
        b.parts.push(tagged("frame", cyl(R, H * 0.12, vec3(0, 0, rimZ), BRASS_M, R, 36)));
        const bell = [{ r: R * 0.14, z: 0 }, { r: R * 0.65, z: H * 0.28 }, { r: R * 0.94, z: H * 0.68 }, { r: R * 0.98, z: rimZ }];
        const bellR = (z: number) => {
          let k = 1;
          while (k < bell.length - 1 && bell[k].z < z) k++;
          const t = clamp((z - bell[k - 1].z) / (bell[k].z - bell[k - 1].z), 0, 1);
          return bell[k - 1].r + (bell[k].r - bell[k - 1].r) * t;
        };
        // Inside, BULBS — no glowing basket (Wave 2e, Ravid: "it needs to be a bit see-through; the 'yellow' inside
        // is from the bulbs"): the bell is open space, lit by a ring of five warm globe bulbs hung from the rim and
        // one lower in the middle, the bright points the photo shows through the crystal.
        for (let i = 0; i < 5; i++) {
          const p = polar(R * 0.42, i * 72 + 18);
          addEdisonBulb(b, p.x, p.y, rimZ, 30, BRASS_M, true);
        }
        addEdisonBulb(b, 0, 0, rimZ - 110, 32, BRASS_M, true);
        b.parts.push(tagged("frame", cyl(4, 110, vec3(0, 0, rimZ - 110), BRASS_M, 4, 8)));
        // The stones are CLEAR CUT CRYSTAL BEADS (Wave 2c/2d, Ravid: "almost — more like Swarovski"; flat boxes
        // read as white tiles, the 0.7 bead sheet as milky pearls): many small six-segment beads, packed round each
        // row and every row turned half a bead, in this product's own CLEAR crystal — the approved 178/179 balls'
        // (lamps.ts wall-swarovski-lattice): crystalMaterial at 0.4, under SEE_THROUGH, so a product's own room
        // draws it as physical glass and the warm core shows through. Never the shared CRYSTAL_M object.
        // Wave 2e: clearer still (0.3, physical glass with no cloud at all) and a gap round every bead, so the eye
        // goes INTO the bell to the bulbs.
        const stoneM: MaterialRef = { ...crystalMaterial(), opacity: 0.3 };
        const perRow = 64; // the strings' spacing (two columns of the old stones to a string)
        const rowsN = 24;
        const z0 = H * 0.03;
        const pitch = (rimZ - z0) / rowsN;
        const beadR = pitch * 0.42;
        for (let row = 0; row < rowsN; row++) {
          const z = z0 + (row + 0.5) * pitch;
          const rr = bellR(z);
          const n = Math.min(96, Math.floor((2 * Math.PI * rr) / (beadR * 2.4)));
          if (n < 6) continue;
          for (let i = 0; i < n; i++) {
            const p = polar(rr - 1, ((i + (row % 2) * 0.5) * 360) / n);
            b.parts.push(tagged("crystal", { shape: "sphere", r: beadR, at: vec3(p.x, p.y, z), segments: 6, material: stoneM }));
          }
        }
        for (let i = 0; i < perRow / 2; i++) {
          const deg = ((i * 2 + 0.75) * 360) / perRow;
          const pts = bell.map((q) => {
            const p = polar(q.r + 2, deg);
            return vec3(p.x, p.y, q.z);
          });
          b.parts.push(tagged("frame", tubePart(pts, 1.2, vec3(0, 0, 0), metalMaterial("#5a4630"), { radialSegments: 4, tubularSegments: 12 })));
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.2 });
        addChain(b, H, ctx.chainMm, BRASS_M, 6);
        return b;
      }
      // Tall concave bell chain/wood-bead empires (46205 chrome, 46183 coffee, 46206 black, 41805/42689 wood-bead)
      const isWood = variant === "wood-bead";
      const hasTassel = variant === "chrome-chain" || variant === "black-chain";
      const bandM = variant === "coffee-chain" ? GOLD_M : isWood ? metalMaterial("#5c5a58") : CHROME_M;
      const veilM: MaterialRef = isWood
        ? { ...materialRefOf("wood", "#9e7348"), twoSided: true }
        : variant === "coffee-chain"
          ? { colour: "#4a3022", kind: "metal", twoSided: true }
          : variant === "black-chain"
            ? { colour: "#1e1e20", kind: "metal", twoSided: true }
            : { colour: "#d4d9e0", kind: "metal", twoSided: true };
      const tailH = hasTassel ? H * 0.25 : 0;
      const bowlH = H * 0.22;
      const bandZ = tailH + bowlH;
      const bellH = H - bandZ;
      // Strings, never a pleated shell (2026-12-31): the lamp shows between them. They hang from the crown in the
      // slack curve a chain takes and sweep under the belt to the middle.
      const beadMm = isWood ? clamp(Math.round(R * 0.1), 16, 34) : undefined;
      const count = beadMm ? Math.round((2 * Math.PI * R) / (beadMm * 1.35)) : 96;
      const mm = isWood ? 1.5 : clamp(R * 0.008, 2, 4.5);
      const bell = curved([{ r: R * 0.98, z: 0 }, { r: R * 0.66, z: bellH * 0.26 }, { r: R * 0.42, z: bellH * 0.58 }, { r: R * 0.28, z: bellH * 0.84 }, { r: R * 0.24, z: bellH }], 3);
      const bowl = curved([{ r: R * 0.16, z: 0 }, { r: R * 0.52, z: bowlH * 0.16 }, { r: R * 0.84, z: bowlH * 0.5 }, { r: R * 0.98, z: bowlH }], 3);
      const line = { mm, material: veilM, ...(beadMm ? { beadMm } : {}) };
      strands(b, bell, vec3(0, 0, bandZ), { ...line, count });
      strands(b, bowl, vec3(0, 0, tailH), { ...line, count, turn: 0.5 });
      if (!beadMm) {
        // A second, deeper swag under the first, as the chain pieces are hung.
        strands(b, bowl.map((q) => ({ r: q.r * 0.86, z: q.z * 0.9 })), vec3(0, 0, tailH), { ...line, count: 64 });
        strands(b, bell.map((q) => ({ r: q.r * 0.9, z: q.z })), vec3(0, 0, bandZ), { ...line, count: 64, turn: 0.5 });
      }
      // The belt and the crown, each a turned moulding.
      const bh = clamp(H * 0.05, 30, 60);
      b.parts.push(tagged("frame", lathe([{ r: R * 0.98, z: 0 }, { r: R * 1.03, z: bh * 0.08 }, { r: R * 1.03, z: bh * 0.22 }, { r: R, z: bh * 0.3 }, { r: R, z: bh * 0.7 }, { r: R * 1.03, z: bh * 0.78 }, { r: R * 1.03, z: bh * 0.92 }, { r: R * 0.98, z: bh }], vec3(0, 0, bandZ - bh / 2), bandM, { segments: 56 })));
      b.parts.push(tagged("crown", lathe([{ r: R * 0.25, z: 0 }, { r: R * 0.28, z: 6 }, { r: R * 0.27, z: 26 }, { r: R * 0.2, z: 34 }, { r: R * 0.05, z: 40 }], vec3(0, 0, H - 40), bandM, { segments: 32 })));
      if (hasTassel) {
        strands(b, [{ r: R * 0.05, z: 0 }, { r: R * 0.11, z: tailH * 0.5 }, { r: R * 0.17, z: tailH }], vec3(0, 0, 0), { ...line, count: 30 });
        strands(b, [{ r: R * 0.12, z: tailH * 0.22 }, { r: R * 0.17, z: tailH * 0.6 }, { r: R * 0.24, z: tailH * 1.05 }], vec3(0, 0, 0), { ...line, count: 40 });
      }
      for (let i = 0; i < 5; i++) {
        const p = polar(R * 0.4, i * 72);
        b.parts.push(tagged("bulb", lathe([{ r: 5, z: 0 }, { r: 14, z: 18 }, { r: 11, z: 40 }, { r: 1, z: 66 }], vec3(p.x, p.y, bandZ + bh * 0.4), WARM_GLOW, { segments: 10 })));
      }
      b.emitters.push({ at: vec3(0, 0, bandZ + bellH * 0.2), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.2 });
      addChain(b, H, ctx.chainMm, bandM, 6);
      return b;
    }

    case "prism-cascade": {
      // Bespoke sculptural crystal prism cascades:
      // dubai-diamond (46168), prestige (46173), organic-serpentine (46189), k9-icicle (45978/45977), gold-crystal-bands (34948/46192), rect-gold-crystal (34950), rect-chrome-chains (46186), halo-graduated (46354), varcheli-chains (46325)
      const sparkleM: MaterialRef = { colour: "#fff0d8", kind: "crystal", opacity: 1 };
      if (variant === "dubai-diamond") {
        // 46168 DUBAI, measured off its photograph (2026-12-31, Alik): seven tiers opening to the widest and ten
        // closing under it, each a hoop hung with bell-cut prisms that cover the next hoop down.
        const crystal: MaterialRef = { colour: "#ffeccd", kind: "crystal", opacity: 1 };
        const wide = clamp(R * 0.075, 20, 60);
        const top = [0.2, 0.36, 0.5, 0.62, 0.74, 0.87, 1];
        const under = [0.9, 0.81, 0.72, 0.63, 0.54, 0.45, 0.36, 0.27, 0.18, 0.08];
        const pitchUp = (H * 0.46) / top.length;
        const lastLen = H * 0.07;
        const beltZ = H * 0.98 - pitchUp * (top.length - 1);
        const pitchDown = (beltZ - lastLen) / under.length;
        prismTiers(b, [...top.map((r, i) => ({ r: (R - wide / 2) * r, z: H * 0.98 - pitchUp * i, lenMm: pitchUp * 1.35 })), ...under.map((r, i) => ({ r: (R - wide / 2) * r, z: beltZ - pitchDown * (i + 1), lenMm: Math.max(lastLen, pitchDown * 1.4) }))], wide, crystal, CHROME_M);
        b.parts.push(tagged("frame", cyl(R * 0.018, H * 0.9, vec3(0, 0, H * 0.1), CHROME_M, R * 0.018, 12)));
        for (let i = 0; i < 8; i++) {
          const p = polar(R * 0.45, i * 45);
          b.parts.push(tagged("bulb", sphere(R * 0.04, vec3(p.x, p.y, beltZ), WARM_GLOW, 10)));
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.4 });
        addChain(b, H, ctx.chainMm, CHROME_M, 6);
        return b;
      }
      if (variant === "prestige") {
        // 46173 PRESTIGE — Very wide flat rose-gold crown ring (100% R) over 4 narrow tall double-row prism cylinders stepping slightly in
        const roseM = metalMaterial("#c98a6b");
        const tiers: [number, number, number][] = [
          [R * 0.97, H * 0.8, H * 0.18],
          [R * 0.56, H * 0.58, H * 0.24],
          [R * 0.46, H * 0.38, H * 0.22],
          [R * 0.36, H * 0.19, H * 0.21],
          [R * 0.25, H * 0.01, H * 0.19],
        ];
        // Straight glass bars side by side, two rows deep, under a rose-gold hoop a tier.
        const barW = clamp(R * 0.05, 14, 34);
        for (const [tr, tz, th] of tiers) {
          b.parts.push(tagged("frame", torus(tr, 7, vec3(0, 0, tz + th), roseM, { segments: 56 })));
          b.parts.push(tagged("frame", torus(tr - barW * 0.9, 4, vec3(0, 0, tz + th * 0.98), roseM, { segments: 48 })));
          curtain(b, { r: tr, z: tz + th - 3, lenMm: th, widthMm: barW, hang: "bar", material: sparkleM });
        }
        // The spokes that carry the wide crown, and the stem the tiers hang on.
        for (let i = 0; i < 6; i++) {
          const p = polar(R * 0.97, i * 60);
          b.parts.push(tagged("frame", rod(vec3(0, 0, H * 0.98), vec3(p.x, p.y, H * 0.98), 6, roseM, 8)));
        }
        b.parts.push(tagged("frame", cyl(10, H * 0.8, vec3(0, 0, H * 0.2), roseM, 10, 12)));
        b.emitters.push({ at: vec3(0, 0, H * 0.55), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.3 });
        addChain(b, H, ctx.chainMm, roseM, 6);
        return b;
      }
      if (variant === "organic-serpentine") {
        // 46189 — Wavy serpentine black metal ribbon with dense clear glass rods rising above & cascading down into a long tail
        const midZ = H * 0.64;
        const ribPts: Vec3[] = [];
        const ribTops: [Vec3, number][] = [];
        const barW = clamp(R * 0.045, 14, 30);
        const ribN = 110;
        for (let i = 0; i <= ribN; i++) {
          const a = (i / ribN) * Math.PI * 2;
          const rr = R * (0.78 + 0.22 * Math.sin(a * 3));
          const zz = midZ + Math.cos(a * 4) * 55;
          ribPts.push(vec3(rr * Math.cos(a), rr * Math.sin(a), zz));
          // Rising rod above ribbon + hanging rod below
          const upH = H * (0.12 + 0.16 * ((i * 5) % 4) / 3);
          const dnH = H * (0.14 + 0.14 * ((i * 7) % 5) / 4);
          ribTops.push([vec3(rr * Math.cos(a), rr * Math.sin(a), zz + upH), upH + dnH]);
        }
        b.parts.push(tagged("frame", tubePart(ribPts, 14, vec3(0, 0, 0), BLACK_M, { closed: true, radialSegments: 8, tubularSegments: 120 })));
        for (const [top, len] of ribTops.slice(0, ribN)) curtainAlong(b, [top], { lenMm: len, widthMm: barW, hang: "bar", material: sparkleM });
        // A shorter ring inside it, so the middle is never empty.
        curtain(b, { r: R * 0.52, z: midZ + H * 0.16, lenMm: H * 0.52, widthMm: barW, hang: "bar", material: sparkleM, ragged: 0.3 });
        curtain(b, { r: R * 0.74, z: midZ + H * 0.08, lenMm: H * 0.34, widthMm: barW, hang: "bar", material: sparkleM, ragged: 0.3 });
        // Long tapering central tail of extra-long glass rods
        for (let i = 0; i < 30; i++) {
          const p = polar(R * (0.05 + 0.3 * (i / 30)), i * 137.5);
          const len = H * (0.3 + 0.33 * (1 - i / 30));
          curtainAlong(b, [vec3(p.x, p.y, midZ)], { lenMm: len, widthMm: barW, hang: "bar", material: sparkleM });
        }
        b.emitters.push({ at: vec3(0, 0, midZ), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.3 });
        addChain(b, H, ctx.chainMm, BLACK_M, 6);
        return b;
      }
      if (variant === "halo-graduated") {
        // 46354 HALO — Brass crown ring + clear glass rods hanging at graduated lengths dipping to a pointed bottom (NO beads!)
        const crownZ = H * 0.88;
        b.parts.push(tagged("frame", cyl(R, H * 0.12, vec3(0, 0, crownZ), BRASS_M, R, 28)));
        const nRods = Math.max(28, Math.round((2 * Math.PI * R) / 24));
        for (let i = 0; i < nRods; i++) {
          const a = (i / nRods) * Math.PI * 2;
          const grad = 0.82 + 0.18 * (((i * 7) % 5) / 4);
          const rLen = crownZ * grad;
          curtainAlong(b, [vec3(R * 0.95 * Math.cos(a), R * 0.95 * Math.sin(a), crownZ + 4)], { lenMm: rLen, widthMm: 18, hang: "bar", material: sparkleM });
        }
        b.parts.push(tagged("bulb", sphere(R * 0.32, vec3(0, 0, crownZ - 65), WARM_GLOW, 10)));
        b.emitters.push({ at: vec3(0, 0, H * 0.55), radiusMm: R * 1.4, colour: ENVELOPE.bulb, strength: 1 });
        addChain(b, H, ctx.chainMm, BLACK_M, 3.5);
        return b;
      }
      if (variant === "rect-gold-crystal" || variant === "rect-chrome-chains") {
        // 34950 (gold skyline tubes over clear crystal prism skirt on braided white ropes) / 46186 (clear petal crown over layered chrome chain curtains)
        const isGold = variant === "rect-gold-crystal";
        const topZ = H * 0.56;
        const upH = H * 0.36;
        const dnH = H * 0.52;
        const perimPts: [number, number][] = [];
        const nx = Math.max(18, Math.round(W / 32));
        const ny = Math.max(6, Math.round(D / 32));
        for (let i = 0; i < nx; i++) {
          const x = -W / 2 + (i / (nx - 1)) * W;
          perimPts.push([x, D / 2], [x, -D / 2]);
        }
        for (let j = 1; j < ny - 1; j++) {
          const y = -D / 2 + (j / (ny - 1)) * D;
          perimPts.push([W / 2, y], [-W / 2, y]);
        }
        perimPts.forEach(([px, py], i) => {
          if (isGold) {
            const stagger = upH * (0.7 + 0.3 * ((i * 5) % 4) / 3);
            b.parts.push(tagged("frame", cyl(15, stagger, vec3(px, py, topZ), GOLD_M, 15, 12)));
            const cLen = dnH * (0.8 + 0.2 * ((i * 3) % 3) / 2);
            curtainAlong(b, [vec3(px, py, topZ), vec3(px * 0.92, py * 0.86, topZ)], { lenMm: cLen, widthMm: 26, hang: "bar", material: sparkleM });
          } else {
            // Scalloped glass petal crown + layered chrome chains
            b.parts.push(tagged("frame", cyl(22, upH * 0.55, vec3(px, py, topZ), CLEAR_GLASS, 14, 6)));
            const cLen = dnH * (0.65 + 0.35 * ((i * 7) % 5) / 4);
            b.parts.push(tagged("crystal", cyl(5, cLen, vec3(px, py, topZ - cLen), CHROME_M, 5, 5)));
          }
        });
        for (const sx of [-W * 0.36, W * 0.36]) b.parts.push(tagged("chain", cyl(8, Math.max(120, topWithChain - H), vec3(sx, 0, H * 0.9), isGold ? WHITE_M : CHROME_M, 8, 8)));
        b.emitters.push({ at: vec3(0, 0, H * 0.45), radiusMm: W * 0.55, colour: ENVELOPE.bulb, strength: 1.2 });
        return b;
      }
      // K9 wavy chrome crown icicle mass (45978/45977) OR alternating gold/bronze tube + crystal prism bands (34948/46192) OR Varcheli overlapping crystal bead chains (46325)
      const isK9 = variant === "k9-icicle" || variant === "k9-tall";
      const isAlternating = variant === "gold-crystal-bands";
      const nTiers = variant === "k9-tall" ? 5 : isAlternating ? (H > 1000 ? 5 : 2) : isK9 ? 4 : 7;
      const pieceW = clamp(R * 0.05, 14, 32);
      for (let k = 0; k < nTiers; k++) {
        const t = k / Math.max(1, nTiers - 1);
        const rr = R * (1 - (isAlternating && nTiers > 2 ? 0.72 : 0.62) * t) - pieceW / 2;
        const step = (H * 0.94) / nTiers;
        const topZ = H * 0.98 - k * step;
        const ringM = isK9 ? CHROME_M : GOLD_M;
        b.parts.push(tagged("frame", torus(rr, 7, vec3(0, 0, topZ), ringM, { segments: 56 })));
        if (isAlternating) {
          // A band of metal tubes, and out of it a longer fall of glass.
          const tubeM = k % 2 === 1 && nTiers > 2 ? BRONZE_M : GOLD_M;
          curtain(b, { r: rr, z: topZ, lenMm: step * 0.46, widthMm: pieceW, hang: "bar", material: tubeM, piece: "frame", backed: false });
          curtain(b, { r: rr - pieceW, z: topZ - step * 0.16, lenMm: step * 1.04, widthMm: pieceW, hang: "prism", material: sparkleM, ragged: 0.08 });
        } else if (isK9) {
          curtain(b, { r: rr, z: topZ, lenMm: step * 1.12, widthMm: pieceW, hang: "prism", material: sparkleM, ragged: 0.18 });
          curtain(b, { r: Math.max(pieceW, rr - pieceW * 2), z: topZ, lenMm: step * 1.3, widthMm: pieceW, hang: "bar", material: sparkleM, ragged: 0.15, backed: false });
        } else {
          // Chains of beads side by side, gathered by a thin gold hoop half way.
          curtain(b, { r: rr, z: topZ, lenMm: step * 1.12, widthMm: pieceW * 0.8, hang: "beads", material: sparkleM });
          b.parts.push(tagged("frame", torus(rr + 2, 4, vec3(0, 0, topZ - step * 0.5), ringM, { segments: 56 })));
        }
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.3 });
      addChain(b, H, ctx.chainMm, isK9 ? CHROME_M : GOLD_M, 7);
      return b;
    }

    case "bamboo-specialty": {
      // Bespoke bamboo/rattan/wood slat shades (15 distinct architectural constructions):
      const strawM = materialRefOf("rattan", variant === "liroy" || variant === "pinki" || variant === "brick-egg" ? "#6c4828" : "#c89d58");
      const darkRimM = materialRefOf("wood", "#4a301a");
      if (variant === "ring-strip") {
        // 38146 RING STRIP — Straight vertical stick cylinder (58% W) sitting on much wider squat onion ring of bowed bamboo hoops below + dark rattan waist band
        const cylR = R * 0.58;
        const onionH = H * 0.44;
        const cylH = H * 0.54;
        // Wave 2 2026-12-28 (Ravid: "you missed the closed brown ring"): the photo closes the onion's foot
        // with a brown rattan ring a little wider than the cylinder (0.56 of the width's half, read off
        // the photo); every hoop ends on it. Second try (Ravid: "the bottom ring should be outside"): the ring
        // is a flat brown band 18 mm high, 0.52–0.57 of the half-width, OUTSIDE the hoops, which come down
        // inside it and end on its top edge at 0.53 (read off the photo).
        const footR = R * 0.53;
        const footZ = 18;
        for (let i = 0; i < 42; i++) {
          const a = rad(i * (360 / 42));
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          b.parts.push(tagged("globes", cyl(3.5, cylH, vec3(cylR * ca, cylR * sa, onionH), strawM, 3.5, 6)));
          // Bowed onion hoop below
          b.parts.push(tagged("globes", tubePart([vec3(cylR * ca, cylR * sa, onionH), vec3(R * ca, R * sa, onionH * 0.52), vec3(footR * ca, footR * sa, footZ)], 3.8, vec3(0, 0, 0), strawM, { radialSegments: 5, tubularSegments: 10 })));
        }
        {
          const ro = R * 0.57;
          const ri = R * 0.52;
          b.parts.push(tagged("frame", lathe([{ r: ri, z: 0 }, { r: ro, z: 0 }, { r: ro, z: footZ }, { r: ri, z: footZ }, { r: ri, z: 0 }], vec3(0, 0, 0), { ...darkRimM, twoSided: true }, { segments: 48 })));
        }
        b.parts.push(tagged("frame", torus(cylR, 9, vec3(0, 0, onionH), darkRimM, { segments: 32 })));
        b.parts.push(tagged("frame", torus(cylR, 8, vec3(0, 0, onionH + cylH), darkRimM, { segments: 32 })));
        addEdisonBulb(b, 0, 0, onionH + cylH * 0.3, 46, BRASS_M, true);
        addChain(b, H, ctx.chainMm, BLACK_M, 3);
        return b;
      }
      if (variant === "strip-bell") {
        // 38261 STRIP BELL — 4-part vertical stick lantern: a collar flaring OUT going down from a top ring as narrow as
        // the cylinder (a little roof — Ravid, SRV1 2026-12-27: "the top part is flipped"), narrow cyl, wide short drum
        // (100%), inverted cone narrowing to 50% bottom ring
        const parts4: [number, number, number, number][] = [
          [R * 0.5, R, 0, H * 0.34],
          [R, R, H * 0.34, H * 0.54],
          [R * 0.38, R * 0.38, H * 0.54, H * 0.78],
          [R * 0.56, R * 0.38, H * 0.78, H * 0.98],
        ];
        for (const [r0, r1, z0, z1] of parts4) {
          b.parts.push(tagged("frame", torus(r0, 6, vec3(0, 0, z0), darkRimM, { segments: 32 })));
          b.parts.push(tagged("frame", torus(r1, 6, vec3(0, 0, z1), darkRimM, { segments: 32 })));
          for (let i = 0; i < 40; i++) {
            const p0 = polar(r0, i * 9);
            const p1 = polar(r1, i * 9);
            // One lantern of 160 strips that never touch (Part.copy): one globe to the shell pass.
            b.parts.push({ ...tagged("globes", rod(vec3(p0.x, p0.y, z0), vec3(p1.x, p1.y, z1), 3, strawM, 5)), copy: 0 });
          }
        }
        addEdisonBulb(b, 0, 0, H * 0.55, 48, BLACK_M, true);
        addChain(b, H, ctx.chainMm, BLACK_M, 3);
        return b;
      }
      if (variant === "strip-level") {
        // 38262 STRIP LEVEL — 4 telescoped vertical-stick cylinders with crisp dark rims: 50% (bot), 68%, 100%, 50% (top)
        const tiers4: [number, number, number][] = [
          [R * 0.5, 0, H * 0.28],
          [R * 0.68, H * 0.24, H * 0.28],
          [R, H * 0.48, H * 0.3],
          [R * 0.52, H * 0.74, H * 0.24],
        ];
        for (const [tr, tz, th] of tiers4) {
          b.parts.push(tagged("frame", torus(tr, 7, vec3(0, 0, tz), BLACK_M, { segments: 36 })));
          b.parts.push(tagged("frame", torus(tr, 7, vec3(0, 0, tz + th), BLACK_M, { segments: 36 })));
          for (let i = 0; i < 48; i++) {
            const p = polar(tr, i * 7.5);
            b.parts.push(tagged("globes", cyl(3, th, vec3(p.x, p.y, tz), strawM, 3, 5)));
          }
        }
        addEdisonBulb(b, 0, 0, H * 0.68, 52, BLACK_M, true);
        addChain(b, H, ctx.chainMm, BLACK_M, 3);
        return b;
      }
      if (variant === "sombrero") {
        // 38259 SOMBRERO — Open diagonal lattice crown + wide FLAT horizontal brim with upturned rim + glowing globe bulb peeking BELOW the brim
        const brimZ = H * 0.36;
        const crownR = R * 0.48;
        b.parts.push(tagged("globes", lathe([{ r: R, z: brimZ + 12 }, { r: R * 0.96, z: brimZ }, { r: crownR, z: brimZ }], vec3(0, 0, 0), { ...strawM, twoSided: true }, { segments: 36 })));
        for (let i = 0; i < 20; i++) {
          const a0 = rad(i * 18);
          const a1 = rad(i * 18 + 36);
          b.parts.push(tagged("globes", rod(vec3(crownR * Math.cos(a0), crownR * Math.sin(a0), brimZ), vec3(crownR * 0.58 * Math.cos(a1), crownR * 0.58 * Math.sin(a1), H), 3, strawM, 5)));
          b.parts.push(tagged("globes", rod(vec3(crownR * Math.cos(a1), crownR * Math.sin(a1), brimZ), vec3(crownR * 0.58 * Math.cos(a0), crownR * 0.58 * Math.sin(a0), H), 3, strawM, 5)));
        }
        // Wave 2 2026-12-28 (Ravid: "put the bulb more inside"): the globe up in the crown, its centre half
        // its radius over the brim, so only its lower quarter shows under the brim as in the photo
        // (addEdisonBulb hangs the globe's centre sockH + 0.88·br under the socket's top).
        const bulbR = 44;
        addEdisonBulb(b, 0, 0, brimZ + bulbR * 0.5 + clamp(bulbR * 0.95, 22, 48) + bulbR * 0.88, bulbR, BLACK_M, true);
        addChain(b, H, ctx.chainMm, BLACK_M, 3);
        return b;
      }
      if (variant === "ratten-ball") {
        // 38258 RATTEN BALL — Near-round pale straw bird's-nest chaotic tangle of rattan strands on black cord
        // Wave 1b 2026-12-28, Ravid's own words: dried rattan or coarse twine — dry, fibrous, matte, raw and
        // rough, small flaws and stray ends; strands wrapping RANDOMLY ROUND the sphere, overlapping at every
        // angle, a bird's nest or a tangled globe, never a grid or a basket; uneven gaps — irregular triangles
        // and polygons — that let the light straight through. So: a hundred and ten long thin strands, each a
        // third to three quarters of the way round, its plane drifting as it goes so no two follow one circle, its run
        // wavering in and out of the shell; in four straw tones, a dry cane's grain along each (texture
        // "wood"); some ends lifting off the ball, and here and there a short stray end sticking out.
        // Seeded, so the ball is the same every time; one copy to the shell pass.
        const sr = Math.min(R, H * 0.48);
        const cz = sr;
        const canes: MaterialRef[] = ["#cfb07a", "#c2a068", "#dcc492", "#b38f58"].map((c) => ({ colour: c, kind: "matte", texture: "wood" }));
        let seed = 38258;
        const rnd = () => {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        type V = [number, number, number];
        const unit = (x: number, y: number, z: number): V => {
          const l = Math.hypot(x, y, z) || 1;
          return [x / l, y / l, z / l];
        };
        const onSphere = (): V => {
          const z0 = rnd() * 2 - 1;
          const t0 = rnd() * Math.PI * 2;
          const s0 = Math.sqrt(1 - z0 * z0);
          return [s0 * Math.cos(t0), s0 * Math.sin(t0), z0];
        };
        const STEP = rad(8);
        for (let i = 0; i < 110; i++) {
          const u = onSphere();
          // A direction across u: any vector, less its share along u; n, square to both, is the plane's own.
          const q = onSphere();
          const d = q[0] * u[0] + q[1] * u[1] + q[2] * u[2];
          const v = unit(q[0] - d * u[0], q[1] - d * u[1], q[2] - d * u[2]);
          const n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          const span = rad(110 + rnd() * 160);
          const drift = (rnd() - 0.5) * 0.7;
          const wave = { k: 2 + rnd() * 3, ph: rnd() * Math.PI * 2, amp: 0.02 + rnd() * 0.025 };
          const shell = sr * (0.9 + rnd() * 0.1);
          const lift = [rnd() < 0.3 ? 0.05 + rnd() * 0.06 : 0, rnd() < 0.3 ? 0.05 + rnd() * 0.06 : 0];
          const steps = Math.max(8, Math.ceil(span / STEP));
          const pts = Array.from({ length: steps + 1 }, (_, k) => {
            const t = k / steps;
            const a = span * t;
            const tilt = drift * (t - 0.5) * 2;
            const dir = unit(u[0] * Math.cos(a) + v[0] * Math.sin(a) + n[0] * tilt, u[1] * Math.cos(a) + v[1] * Math.sin(a) + n[1] * tilt, u[2] * Math.cos(a) + v[2] * Math.sin(a) + n[2] * tilt);
            const end = Math.max(0, 1 - t / 0.12) * lift[0] + Math.max(0, 1 - (1 - t) / 0.12) * lift[1];
            const r = shell * (1 + wave.amp * Math.sin(t * wave.k * Math.PI * 2 + wave.ph) + end);
            return vec3(dir[0] * r, dir[1] * r, dir[2] * r);
          });
          const cane = canes[Math.floor(rnd() * canes.length)];
          b.parts.push({ ...tagged("globes", tubePart(pts, 1.6 + rnd() * 1.2, vec3(0, 0, cz), cane, { radialSegments: 5, tubularSegments: steps * 2 })), copy: 0 });
          // A stray end: a short thin split of the cane, carrying on past its end and out off the ball.
          if (rnd() < 0.35) {
            const [p0, p1] = [pts[steps - 1], pts[steps]];
            const along = unit(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
            const out = unit(p1.x, p1.y, p1.z);
            const len = 15 + rnd() * 25;
            const tip = vec3(p1.x + (along[0] * 0.7 + out[0] * 0.5) * len, p1.y + (along[1] * 0.7 + out[1] * 0.5) * len, p1.z + (along[2] * 0.7 + out[2] * 0.5) * len);
            b.parts.push({ ...tagged("globes", tubePart([p1, tip], 0.9 + rnd() * 0.6, vec3(0, 0, cz), cane, { radialSegments: 4, tubularSegments: 2 })), copy: 0 });
          }
        }
        addEdisonBulb(b, 0, 0, cz + sr * 0.4, 38, BLACK_M, true);
        addChain(b, cz + sr, ctx.chainMm, BLACK_M, 3);
        return b;
      }
      if (variant === "tulum-raffia") {
        // 46348 TULUM — Coiled raffia bell cap (top 30%) + long shaggy natural raffia fringe skirt (bottom 70%)
        const capH = H * 0.3;
        const skirtH = H * 0.7;
        const raffiaM: MaterialRef = { ...clothMaterial("#d8be88"), twoSided: true };
        b.parts.push(tagged("globes", lathe([{ r: R * 0.94, z: 0 }, { r: R * 0.84, z: capH * 0.45 }, { r: R * 0.36, z: capH }], vec3(0, 0, skirtH), strawM, { segments: 36 })));
        const ring = (rr: number) => Array.from({ length: 49 }, (_, i) => ({ x: Math.sin((i / 48) * Math.PI * 2) * rr, y: Math.cos((i / 48) * Math.PI * 2) * rr }));
        b.parts.push(tagged("globes", { shape: "ribbon", path: ring(R * 0.96), h: skirtH, at: vec3(0, 0, 0), pleatMm: 14, amplitudeMm: 8, material: raffiaM }));
        b.parts.push(tagged("globes", { shape: "ribbon", path: ring(R * 0.84), h: skirtH * 0.92, at: vec3(0, 0, skirtH * 0.08), pleatMm: 12, amplitudeMm: 7, material: raffiaM }));
        b.emitters.push({ at: vec3(0, 0, skirtH * 0.6), radiusMm: R * 0.9, colour: ENVELOPE.bulb, strength: 1 });
        addChain(b, H, ctx.chainMm, BLACK_M, 3.5);
        return b;
      }
      // Dense vertical-slat / birdcage / Tippy / Pinki / Witch / Bee-Trap / Target / Wood-slat onion shades
      const isTippyLeather = variant === "tippy-leather";
      const isTippy = variant === "tippy" || isTippyLeather;
      const isPinki = variant === "pinki";
      const isIndian = variant === "indian-cage";
      const isTarget = variant === "target";
      const isWitch = variant === "witch";
      const isBeeTrap = variant === "bee-trap";
      const prof: [number, number][] = isWitch
        ? [[1, 0], [0.58, 0.25], [0.34, 0.58], [0.16, 0.86], [0.16, 1]]
        : isBeeTrap
          ? [[0.92, 0.02], [1, 0.45], [0.96, 0.68], [0.48, 0.86], [0.46, 1]]
          : isTarget
            ? [[0.96, 0], [1, 0.45], [0.76, 0.72], [0.18, 0.82], [0.18, 1]]
            : isTippy
              ? [[1, 0], [0.94, 0.35], [0.72, 0.74], [0.34, 0.96]]
              : variant === "wood-slat-onion"
                ? [[0.58, 0], [1, 0.34], [0.82, 0.72], [0.22, 0.98]]
                : [[0.84, 0.02], [0.88, 0.45], [1, 0.78], [0.68, 0.92], [0.24, 0.98]];
      const nSlats = isTippy || isPinki || isIndian || variant === "birdcage" || variant === "liroy" ? 56 : 32;
      for (let i = 0; i < nSlats; i++) {
        const a = rad(i * (360 / nSlats));
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const dropJitter = isTippy || isPinki ? -((i % 3) * 14) : 0;
        const pts = prof.map(([rf, zf], idx) => vec3(R * rf * ca, R * rf * sa, Math.max(0, H * zf + (idx === 0 ? dropJitter : 0))));
        b.parts.push(tagged("globes", tubePart(pts, isTippy ? 4.5 : 3.2, vec3(0, 0, 0), strawM, { radialSegments: 4, tubularSegments: 12 })));
      }
      if (isTippyLeather) {
        // Thick turned wood collar wrapped with dark brown leather strap
        b.parts.push(tagged("crown", cyl(R * 0.36, H * 0.16, vec3(0, 0, H * 0.86), materialRefOf("wood", "#c8a06a"), R * 0.32, 24)));
        b.parts.push(tagged("frame", cyl(R * 0.37, H * 0.08, vec3(0, 0, H * 0.9), darkRimM, R * 0.36, 24)));
      } else if (isPinki) {
        // Twisted pink-red lashing cords
        const pinkCord = clothMaterial("#d8385a");
        b.parts.push(tagged("frame", torus(R * 0.94, 5, vec3(0, 0, H * 0.22), pinkCord, { segments: 32 })));
        b.parts.push(tagged("frame", torus(R * 0.68, 5, vec3(0, 0, H * 0.64), pinkCord, { segments: 32 })));
      } else if (isIndian) {
        // Colourful chevron bead band + 3 bright pink hanging strings
        b.parts.push(tagged("frame", cyl(R * 1.01, 24, vec3(0, 0, H * 0.68), clothMaterial("#2d8a4e"), R * 1.01, 32)));
        b.parts.push(tagged("frame", cyl(R * 1.02, 10, vec3(0, 0, H * 0.72), clothMaterial("#d63242"), R * 1.02, 32)));
        for (let i = 0; i < 3; i++) {
          const p = polar(R * 0.62, i * 120);
          b.parts.push(tagged("chain", rod(vec3(p.x, p.y, H * 0.88), vec3(0, 0, H * 1.08), 3, clothMaterial("#e84288"), 5)));
        }
      } else if (isBeeTrap) {
        // Side round funnel entrance on lower front
        b.parts.push(tagged("frame", { shape: "cylinder", rTop: R * 0.24, rBottom: R * 0.42, h: 48, at: vec3(0, R * 0.92, H * 0.32), tiltDeg: 90, segments: 18, material: darkRimM }));
      } else if (isTarget) {
        for (const zf of [0.18, 0.38, 0.56, 0.7]) b.parts.push(tagged("frame", torus(R * (zf > 0.6 ? 0.85 : 0.99), 6, vec3(0, 0, H * zf), strawM, { segments: 32 })));
      } else {
        b.parts.push(tagged("frame", torus(R * prof[0][0], 7, vec3(0, 0, H * prof[0][1]), darkRimM, { segments: 32 })));
        b.parts.push(tagged("crown", lathe([{ r: R * 0.22, z: 0 }, { r: R * 0.28, z: 24 }, { r: 6, z: 54 }], vec3(0, 0, H * 0.94), darkRimM, { segments: 14 })));
      }
      addEdisonBulb(b, 0, 0, H * 0.62, clamp(R * 0.24, 34, 52), BLACK_M, true);
      addChain(b, H, ctx.chainMm, BLACK_M, 3.5);
      return b;
    }

    case "tassel-hoop": {
      // 15773 נברשת גדילים — 3 stepped silver rings + staggered copper-orange fabric tassels + bare glowing bulbs on cables + clear glass globes at top ring
      const tiers: [number, number, number][] = [
        [R, H * 0.86, 26],
        [R * 0.72, H * 0.6, 20],
        [R * 0.44, H * 0.36, 14],
      ];
      const copperTassel = clothMaterial("#c46030");
      for (const [tr, tz, cnt] of tiers) {
        b.parts.push(tagged("frame", torus(tr, 10, vec3(0, 0, tz), CHROME_M, { segments: 36 })));
        for (let i = 0; i < cnt; i++) {
          const p = polar(tr, i * (360 / cnt));
          const drop = H * (0.14 + 0.16 * (((i * 5) % 4) / 3));
          b.parts.push(tagged("chain", cyl(2, drop, vec3(p.x, p.y, tz - drop), CHROME_M, 2, 5)));
          addTassel(b, p.x, p.y, tz - drop, 16, 130, copperTassel, "crystal");
          if (i % 3 === 0) {
            const bDrop = drop + 85;
            b.parts.push(tagged("chain", cyl(2, bDrop, vec3(p.x * 0.88, p.y * 0.88, tz - bDrop), BLACK_M, 2, 5)));
            b.parts.push(tagged("bulb", sphere(24, vec3(p.x * 0.88, p.y * 0.88, tz - bDrop - 24), WARM_GLOW, 8)));
          }
        }
      }
      // Clear glass globes around top ring
      for (let i = 0; i < 8; i++) {
        const p = polar(R * 0.86, i * 45 + 22);
        b.parts.push(tagged("crystal", sphere(75, vec3(p.x, p.y, H * 0.78), CLEAR_GLASS, 14)));
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.52), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.3 });
      addChain(b, H, ctx.chainMm, CHROME_M, 7);
      return b;
    }

    case "macrame-tiers": {
      // 39892 macramé knotted dome + diamond band + V-scallops + long rope fringe / 42699, 46342, 46345 pure 3-tier overlapping fringe curtains (NO solid drum!) + black ceiling plate & fanning cables
      const fringeCol = spec.fringe?.colour ?? accent ?? "#e4d6be";
      const ropeM: MaterialRef = { ...clothMaterial(fringeCol), twoSided: true };
      const ring = (rr: number) => Array.from({ length: 49 }, (_, i) => ({ x: Math.sin((i / 48) * Math.PI * 2) * rr, y: Math.cos((i / 48) * Math.PI * 2) * rr }));
      if (variant === "macrame") {
        // 39892 — Small knotted dome crown + open diamond macramé band + 2 long rope fringe tiers
        const bandZ = H * 0.56;
        const crownZ = H * 0.82;
        b.parts.push(tagged("globes", lathe([{ r: R * 0.85, z: 0 }, { r: R * 0.52, z: H * 0.1 }, { r: R * 0.2, z: H * 0.16 }], vec3(0, 0, crownZ), ropeM, { segments: 32 })));
        // Open diamond knotwork lattice band
        for (let i = 0; i < 24; i++) {
          const a0 = rad(i * 15);
          const a1 = rad((i + 2) * 15);
          b.parts.push(tagged("globes", rod(vec3(R * Math.cos(a0), R * Math.sin(a0), crownZ), vec3(R * Math.cos(a1), R * Math.sin(a1), bandZ), 4, ropeM, 5)));
          b.parts.push(tagged("globes", rod(vec3(R * Math.cos(a1), R * Math.sin(a1), crownZ), vec3(R * Math.cos(a0), R * Math.sin(a0), bandZ), 4, ropeM, 5)));
        }
        b.parts.push(tagged("globes", { shape: "ribbon", path: ring(R), h: H * 0.42, at: vec3(0, 0, bandZ - H * 0.42), pleatMm: 12, amplitudeMm: 6, material: ropeM }));
        b.parts.push(tagged("globes", { shape: "ribbon", path: ring(R * 0.78), h: H * 0.46, at: vec3(0, 0, 0), pleatMm: 12, amplitudeMm: 6, material: ropeM }));
        b.parts.push(tagged("bulb", sphere(R * 0.28, vec3(0, 0, H * 0.52), WARM_GLOW, 10)));
        b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
        addChain(b, H, ctx.chainMm, ropeM, 6);
        return b;
      }
      // 42699 / 46342 / 46345 CALMA & 3-tier rope fringe — 3 overlapping pure fringe tiers from thin hoops + black ceiling plate + 6 fanning cables (NO solid drum!)
      const topZ = H * 0.88;
      b.parts.push(tagged("crown", cyl(R * 0.24, 22, vec3(0, 0, H - 22), BLACK_M, R * 0.24, 20)));
      for (let i = 0; i < 6; i++) {
        const p = polar(R, i * 60);
        b.parts.push(tagged("chain", rod(vec3(0, 0, H - 20), vec3(p.x, p.y, topZ), 2.5, BLACK_M, 5)));
      }
      // CALMA (46345 שמנת, 46342 בז׳ — variant "calma"; Ravid, SRV1 2026-12-27: "the texture should be fringes,
      // and the bottom ring looks thinner"; wave 1 2026-12-28, second try: "might need to develop how to draw
      // פרנזים better" / "you don't draw the פרנזים correctly"): the tiers as wide as the photos' (the top's
      // full width, the middle 0.74 of it, the bottom half), each hung from a hoop in the cord's own colour,
      // and every tier REAL FRINGE — a curtain of fine strands (FringePattern), its hem ragged strand by
      // strand. Wave 1b (Ravid: "better, it needs to be more see-through + the bulb inside"): ONE sheer
      // curtain a tier, glowing as a lit shade does, and a bulb hanging inside each of the two upper tiers
      // on a cord from the plate, seen through the strands as in the photos. The other rope-fringe rows are
      // as they were.
      const calma = variant === "calma";
      const tiers3: [number, number, number][] = [
        [R, topZ - H * 0.36, H * 0.36],
        [R * (calma ? 0.74 : 0.84), topZ - H * 0.64, H * 0.36],
        [R * (calma ? 0.52 : 0.68), 0, H * 0.36],
      ];
      for (const [i, [tr, tz, th]] of tiers3.entries()) {
        b.parts.push(tagged("frame", torus(tr, 5, vec3(0, 0, tz + th), calma ? ropeM : BLACK_M, { segments: 36 })));
        const len = Math.round(th);
        // Wave 1d ("less see-through"): a full curtain; the two upper tiers' bulbs (at half their height) glow through.
        const sheer: MaterialRef = { colour: fringeCol, kind: "lit", twoSided: true, pattern: { kind: "fringe", lengthMm: len, ...(i < 2 ? { glowAtMm: Math.round(th * 0.5) } : {}) } };
        b.parts.push(tagged("globes", { shape: "ribbon", path: ring(tr), h: len, at: vec3(0, 0, tz + th - len), pleatMm: 9, amplitudeMm: 4.5, material: sheer }));
      }
      {
        const bulbR = clamp(R * 0.09, 32, 55);
        const bulbZ = tiers3.slice(0, 2).map(([, tz, th]) => tz + th * 0.5);
        b.parts.push(tagged("chain", rod(vec3(0, 0, H - 22), vec3(0, 0, bulbZ[1] + bulbR), 2, BLACK_M, 5)));
        for (const z of bulbZ) b.parts.push(tagged("bulb", sphere(bulbR, vec3(0, 0, z), WARM_GLOW, 12)));
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.45), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
      addChain(b, H, ctx.chainMm, BLACK_M, 5);
      return b;
    }

    case "wood-bead-isla": {
      const woodBeadM = materialRefOf("wood", variant === "3tier-dome" ? "#7a5232" : "#b88246");
      if (variant === "3tier-dome") {
        // 42690 — Dark brown wood-bead dome + wide cream painted band + 3 stepped dense cylindrical curtains of round wooden beads
        const bandZ = H * 0.68;
        const bandH = H * 0.08;
        // Bead dome converging to top crown
        for (let i = 0; i < 28; i++) {
          const a = rad(i * (360 / 28));
          for (let k = 0; k < 5; k++) {
            const t = k / 4;
            const rr = R * (0.98 - 0.78 * t);
            b.parts.push(tagged("crystal", sphere(16, vec3(rr * Math.cos(a), rr * Math.sin(a), bandZ + bandH + t * (H - bandZ - bandH - 20)), woodBeadM, 7)));
          }
        }
        b.parts.push(tagged("frame", cyl(R * 1.01, bandH, vec3(0, 0, bandZ), clothMaterial("#e8dfc8"), R * 1.01, 32)));
        for (const [tr, tz, th, cnt] of [[R * 0.96, H * 0.44, H * 0.24, 34], [R * 0.74, H * 0.22, H * 0.24, 28], [R * 0.52, 0, H * 0.24, 20]] as const) {
          b.parts.push(tagged("frame", torus(tr, 6, vec3(0, 0, tz + th), BRONZE_M, { segments: 32 })));
          for (let i = 0; i < cnt; i++) {
            const p = polar(tr, i * (360 / cnt));
            const nBeads = 6;
            for (let j = 0; j < nBeads; j++) {
              b.parts.push(tagged("crystal", sphere(15, vec3(p.x, p.y, tz + (j + 0.5) * (th / nBeads)), woodBeadM, 7)));
            }
          }
        }
        b.emitters.push({ at: vec3(0, 0, H * 0.45), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
        addChain(b, H, ctx.chainMm, BRONZE_M, 6);
        return b;
      }
      // 46344 ISLA — Brass hoop on 4 chains + V-profile strings of large round honey wood beads (5cm) each ending in a long gold-amber silk tassel
      const hoopZ = H * 0.72;
      const tasselM = clothMaterial("#c8983e");
      b.parts.push(tagged("frame", torus(R, 8, vec3(0, 0, hoopZ), BRASS_M, { segments: 36 })));
      for (let i = 0; i < 4; i++) {
        const p = polar(R, i * 90);
        b.parts.push(tagged("chain", rod(vec3(p.x, p.y, hoopZ), vec3(0, 0, H * 0.96), 4, BRASS_M, 6)));
      }
      const nStrands = 24;
      for (let i = 0; i < nStrands; i++) {
        const a = (i / nStrands) * Math.PI * 2;
        const p = { x: Math.cos(a) * R, y: Math.sin(a) * R };
        // Shorter beads at front/back, longer on sides (V-profile), evening out with long gold tassels
        const nBeads = 3 + Math.round(3 * Math.abs(Math.cos(a)));
        const beadR = 23;
        for (let k = 0; k < nBeads; k++) {
          b.parts.push(tagged("crystal", sphere(beadR, vec3(p.x, p.y, hoopZ - (k + 0.6) * (beadR * 1.95)), woodBeadM, 8)));
        }
        const beadBot = hoopZ - nBeads * (beadR * 1.95) - 10;
        addTassel(b, p.x, p.y, beadBot, 16, Math.max(140, beadBot), tasselM);
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.48), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1 });
      addChain(b, H * 0.96, ctx.chainMm, BRASS_M, 6);
      return b;
    }

    case "melted-glass": {
      // 46191 CHROME GLASS & 42701 GOLD GLASS — Cluster of organic lumpy molten-glass Melt blobs in semi-transparent chrome or copper-gold with glowing bulbs visible inside
      const isGold = variant === "gold";
      const nBlobs = isGold ? 3 : 5;
      // Metallised glass — a mirror skin you half see through (smoky chrome, copper-gold), never frosted
      // glass: as glass the chrome row read milky white-blue (127, fix cycle 2 R1). At 0.7 it is over
      // SEE_THROUGH (components/scene/scene-rules.ts shadowShare), so it casts a SOLID shadow, on purpose:
      // a mirror skin stops most of the light, and what lies inside it is the bulbs' own glow.
      const shellM: MaterialRef = isGold
        ? { colour: "#c88a52", kind: "metal", opacity: 0.72 }
        : { colour: "#7d848e", kind: "metal", opacity: 0.7 };
      b.parts.push(tagged("crown", cyl(R * 0.65, 22, vec3(0, 0, H - 22), isGold ? BLACK_M : CHROME_M, R * 0.65, 24)));
      for (let i = 0; i < nBlobs; i++) {
        const p = i === 0 ? { x: 0, y: 0 } : polar(R * 0.58, (i - 1) * (360 / (nBlobs - 1)) + 20);
        const br = clamp(R * (nBlobs === 3 ? 0.44 : 0.36) * (0.85 + 0.25 * (i % 2)), 95, 180);
        const bz = br + H * 0.08 + ((i * 3) % nBlobs) * (H * 0.1);
        b.parts.push(tagged("chain", cyl(2.5, Math.max(20, H - 22 - (bz + br * 0.85)), vec3(p.x, p.y, bz + br * 0.85), BLACK_M, 2.5, 6)));
        b.parts.push(tagged("globes", { shape: "blob", r: br, at: vec3(p.x, p.y, bz), seed: i * 19 + 7, lumps: 6, rough: 0.34, squash: 0.92, detail: 2, material: shellM }));
        b.parts.push(tagged("bulb", sphere(br * 0.34, vec3(p.x, p.y, bz), WARM_GLOW, 10)));
        b.emitters.push({ at: vec3(p.x, p.y, bz), radiusMm: br * 1.4, colour: ENVELOPE.bulb, strength: 0.85 });
      }
      addChain(b, H, ctx.chainMm, BLACK_M, 4);
      return b;
    }

    case "totem-rod": {
      // 46364 ALGERO (cyl -> small split sphere -> LARGE slotted sphere -> small split sphere -> cyl) / 46363 ALGO (small -> LARGE -> small ribbed cream spheres with glowing slots)
      const creamM: MaterialRef = { colour: "#efe8da", kind: "matte" };
      const slotGlow: MaterialRef = { colour: "#ffe8b8", kind: "emissive" };
      b.parts.push(tagged("crown", cyl(65, 20, vec3(0, 0, H - 20), BLACK_M, 65, 20)));
      b.parts.push(tagged("column", cyl(9, H * 0.96, vec3(0, 0, H * 0.02), variant === "algero" ? BLACK_M : BRONZE_M, 9, 12)));
      if (variant === "algero") {
        // 46364 ALGERO: ribbed cyl (bot), small split sphere, LARGE slotted sphere, small split sphere, ribbed cyl (top)
        const cR = R * 0.54;
        b.parts.push(tagged("globes", lathe([{ r: cR, z: 0 }, { r: cR, z: H * 0.16 }], vec3(0, 0, H * 0.04), creamM, { segments: 24, relief: { kind: "ribbed", count: 24, depthMm: 4 } })));
        b.parts.push(tagged("globes", sphere(R * 0.68, vec3(0, 0, H * 0.3), creamM, 20)));
        b.parts.push(tagged("bulb", cyl(R * 0.7, 14, vec3(0, 0, H * 0.3 - 7), slotGlow, R * 0.7, 20)));
        b.parts.push(tagged("globes", sphere(R, vec3(0, 0, H * 0.5), creamM, 24)));
        b.parts.push(tagged("bulb", cyl(R * 1.02, 18, vec3(0, 0, H * 0.5 - 9), slotGlow, R * 1.02, 24)));
        b.parts.push(tagged("globes", sphere(R * 0.68, vec3(0, 0, H * 0.7), creamM, 20)));
        b.parts.push(tagged("bulb", cyl(R * 0.7, 14, vec3(0, 0, H * 0.7 - 7), slotGlow, R * 0.7, 20)));
        b.parts.push(tagged("globes", lathe([{ r: cR, z: 0 }, { r: cR, z: H * 0.16 }], vec3(0, 0, H * 0.8), creamM, { segments: 24, relief: { kind: "ribbed", count: 24, depthMm: 4 } })));
      } else {
        // 46363 ALGO: small -> LARGE -> small ribbed cream spheres filling ~62% of height with glowing horizontal slots
        const specs: [number, number][] = [
          [R * 0.62, H * 0.16],
          [R, H * 0.42],
          [R * 0.62, H * 0.68],
        ];
        for (const [sr, sz] of specs) {
          const sProf = Array.from({ length: 13 }, (_, i) => {
            const a = -Math.PI / 2 + (i / 12) * Math.PI;
            return { r: Math.max(2, sr * Math.cos(a)), z: sr * (1 + Math.sin(a)) };
          });
          b.parts.push(tagged("globes", lathe(sProf, vec3(0, 0, sz - sr), creamM, { segments: 28, relief: { kind: "ribbed", count: 28, depthMm: 4 } })));
          b.parts.push(tagged("bulb", cyl(sr * 1.02, 14, vec3(0, 0, sz - 7), slotGlow, sr * 1.02, 24)));
        }
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.46), radiusMm: R * 1.4, colour: ENVELOPE.bulb, strength: 1.1 });
      addChain(b, H, ctx.chainMm, BLACK_M, 5);
      return b;
    }

    case "glass-chimney": {
      // Sculpted clear-glass chimneys & oversized LED filament bulbs:
      // martin (15791), neo-2bulb (15794), hilton-rings (34946), whisky-decanter (17236), giant-bulb (34919/34918)
      if (variant === "coal-pear") {
        // 34919 COAL — Wave 2 2026-12-28 (Ravid: "the shape is off"), traced from the photo: a smooth PEAR,
        // not six straight facets — a long narrow neck under the cap swelling slowly, then fast, to its
        // widest a third of the way up, and a full round bottom. The glass 1.48× as tall as it is wide;
        // a black cap over a brass collar, the cord above. 2 rows of vertical LED filaments round a stem.
        const amberGlass: MaterialRef = { colour: "#e8b45c", kind: "glass", opacity: 0.34 };
        const PEAR: [number, number][] = [
          [0.04, 0], [0.26, 0.02], [0.48, 0.05], [0.7, 0.1], [0.86, 0.17], [0.96, 0.24], [1, 0.32], [0.97, 0.4], [0.9, 0.47], [0.78, 0.53], [0.64, 0.6], [0.47, 0.68], [0.36, 0.75], [0.3, 0.83], [0.25, 0.92], [0.24, 1],
        ];
        const capH = R * 0.36;
        const bulbH = Math.min(H - capH, R * 2.96);
        addBulb(b, { at: vec3(0, 0, 0), topZ: bulbH, shape: "edison", radiusMm: R, heightMm: bulbH, filament: "cage", today: { envelope: tagged("globes", lathe(PEAR.map(([r, z]) => ({ r: r * R, z: z * bulbH })), vec3(0, 0, 0), amberGlass, { segments: 48 })) } });
        b.parts.push(tagged("frame", cyl(R * 0.23, capH * 0.6, vec3(0, 0, bulbH - 6), BRASS_M, R * 0.22, 24)));
        b.parts.push(tagged("frame", cyl(R * 0.21, capH * 0.46, vec3(0, 0, bulbH - 6 + capH * 0.6), BLACK_M, R * 0.19, 24)));
        const capTop = bulbH - 6 + capH * 1.06;
        if (H > capTop) b.parts.push(tagged("chain", cyl(3, H - capTop, vec3(0, 0, capTop), BLACK_M, 3, 6)));
        b.parts.push(tagged("bulb", cyl(4, bulbH * 0.7, vec3(0, 0, bulbH * 0.12), CLEAR_GLASS, 4, 8)));
        for (const zf of [0.14, 0.4]) {
          for (let i = 0; i < 6; i++) {
            const p = polar(R * 0.23, i * 60);
            b.parts.push(tagged("bulb", cyl(2.6, bulbH * 0.21, vec3(p.x, p.y, bulbH * zf), FILAMENT, 2.6, 5)));
          }
        }
        b.emitters.push({ at: vec3(0, 0, bulbH * 0.4), radiusMm: R * 1.4, colour: ENVELOPE.bulb, strength: 1.2 });
        addChain(b, H, ctx.chainMm, BLACK_M, 3);
        return b;
      }
      if (variant === "giant-bulb") {
        // 34919 COAL / 34918 MEGA — Oversized bare honey-tinted pear LED filament bulb with 2 stacked rows of bright glowing vertical LED filaments on black cord (NO canopy/cage!)
        const amberGlass: MaterialRef = { colour: "#e8b45c", kind: "glass", opacity: 0.34 };
        const bulbH = H * 0.84;
        const sockH = H * 0.16;
        // The glass IS the bulb (./bulbs.ts addBulb): its filaments are laid below, after its socket.
        addBulb(b, { at: vec3(0, 0, 0), topZ: bulbH, shape: "edison", radiusMm: R, heightMm: bulbH, filament: "cage", today: { envelope: tagged("globes", lathe(EDISON_PROF.map((p) => ({ r: p.r * R, z: p.z * bulbH })), vec3(0, 0, 0), amberGlass, { segments: 32 })) } });
        b.parts.push(tagged("frame", cyl(R * 0.32, sockH, vec3(0, 0, bulbH - 8), BLACK_M, R * 0.28, 18)));
        b.parts.push(tagged("frame", cyl(R * 0.34, 14, vec3(0, 0, bulbH - 12), BRASS_M, R * 0.34, 18)));
        // Central glass stem + 2 stacked rings of 6 bright glowing vertical LED filaments
        b.parts.push(tagged("bulb", cyl(4, bulbH * 0.68, vec3(0, 0, bulbH * 0.16), CLEAR_GLASS, 4, 8)));
        for (const zf of [0.22, 0.52]) {
          for (let i = 0; i < 6; i++) {
            const p = polar(R * 0.22, i * 60);
            b.parts.push(tagged("bulb", cyl(2.6, bulbH * 0.24, vec3(p.x, p.y, bulbH * zf), FILAMENT, 2.6, 5)));
          }
        }
        b.emitters.push({ at: vec3(0, 0, bulbH * 0.45), radiusMm: R * 1.4, colour: ENVELOPE.bulb, strength: 1.2 });
        addChain(b, H, ctx.chainMm, BLACK_M, 3);
        return b;
      }
      if (variant === "hilton-rings") {
        // 34946 HILTON — Stack of 8 graduated thick clear glass flanged rings forming a pointed spinning-top pagoda + amber bulb
        const rings8: [number, number][] = [
          [0.18, 0.04], [0.46, 0.14], [0.78, 0.26], [1, 0.4], [0.96, 0.54], [0.76, 0.68], [0.48, 0.82], [0.22, 0.94],
        ];
        for (const [rf, zf] of rings8) {
          // Eight rings stacked into one pagoda (Part.copy): one globe to the shell pass.
          b.parts.push({ ...tagged("globes", lathe(curved([{ r: R * rf * 0.72, z: 0 }, { r: R * rf, z: H * 0.05 }, { r: R * rf * 0.78, z: H * 0.11 }], 4), vec3(0, 0, H * zf), CLEAR_GLASS, { segments: 48 })), copy: 0 });
        }
        addEdisonBulb(b, 0, 0, H * 0.72, clamp(R * 0.28, 34, 48), BLACK_M, false);
        addChain(b, H, ctx.chainMm, BLACK_M, 3);
        return b;
      }
      if (variant === "whisky-decanter") {
        // 17236 — Tall water-clear cut-crystal whisky decanter with diamond/hobnail cuts + gold socket + braided brown cord
        whiskyBottle(b, R, H, ctx.resolved?.variant?.name ?? "");
        addChain(b, H, ctx.chainMm, BRONZE_M, 3.5);
        return b;
      }
      // 15791 MARTIN (hourglass single belly+waist) & 15794 NEO (2 bellies + waist + 2 stacked Edison bulbs on central brass rod)
      const isNeo = variant === "neo-2bulb";
      const chProf = isNeo
        ? [{ r: R * 0.72, z: 0 }, { r: R * 0.72, z: H * 0.14 }, { r: R, z: H * 0.32 }, { r: R * 0.58, z: H * 0.5 }, { r: R * 0.96, z: H * 0.7 }, { r: R * 0.48, z: H * 0.88 }, { r: R * 0.76, z: H }]
        : [{ r: R * 0.58, z: 0 }, { r: R, z: H * 0.24 }, { r: R * 0.46, z: H * 0.52 }, { r: R * 0.86, z: H * 0.78 }, { r: R * 0.48, z: H }];
      b.parts.push(tagged("globes", lathe(curved(chProf), vec3(0, 0, 0), CLEAR_GLASS, { segments: 48 })));
      b.parts.push(tagged("column", cyl(4.5, H * 0.76, vec3(0, 0, H * 0.24), BRASS_M, 4.5, 8)));
      addEdisonBulb(b, 0, 0, H * 0.44, clamp(R * 0.4, 24, 40), BRASS_M, false);
      if (isNeo) addEdisonBulb(b, 0, 0, H * 0.82, clamp(R * 0.38, 24, 38), BRASS_M, false);
      addChain(b, H, ctx.chainMm, BRASS_M, 3.5);
      return b;
    }

    case "glass-bell-tassel": {
      // 15796 clear glass bell + ornate brass leaf crown + crystal knob + braided gold side ropes + large gold tassel / 15795 clear flared bell + domed bronze cap + chain + Edison bulb
      const hasTassel = variant !== "plain-bell";
      const bellZ = hasTassel ? H * 0.44 : 0;
      const bellH = hasTassel ? H * 0.42 : H * 0.76;
      const crownZ = bellZ + bellH;
      const crownM = hasTassel ? BRASS_M : BRONZE_M;
      b.parts.push(tagged("globes", lathe(curved([{ r: R, z: 0 }, { r: R * 0.87, z: bellH * 0.07 }, { r: R * 0.8, z: bellH * 0.24 }, { r: R * 0.76, z: bellH * 0.62 }, { r: R * 0.64, z: bellH * 0.86 }, { r: R * 0.36, z: bellH }]), vec3(0, 0, bellZ), CLEAR_GLASS, { segments: 56 })));
      // Ornate domed crown cap
      b.parts.push(tagged("crown", lathe([{ r: R * 0.46, z: 0 }, { r: R * 0.42, z: H * 0.06 }, { r: R * 0.18, z: H * 0.12 }], vec3(0, 0, crownZ), crownM, { segments: 20, relief: { kind: "ribbed", count: 14, depthMm: 3 } })));
      if (hasTassel) {
        b.parts.push(tagged("crystal", sphere(R * 0.2, vec3(0, 0, crownZ + H * 0.12), CRYSTAL, 10)));
        // Braided gold side ropes running down both sides and knotting below into a large gold tassel
        const goldRope = clothMaterial("#c8a248");
        for (const sx of [-1, 1]) {
          b.parts.push(tagged("frame", tubePart([vec3(sx * R * 0.38, 0, crownZ), vec3(sx * R * 0.92, 0, bellZ + bellH * 0.25), vec3(sx * R * 0.45, 0, bellZ - 18), vec3(0, 0, bellZ - 32)], 5, vec3(0, 0, 0), goldRope)));
        }
        addTassel(b, 0, 0, bellZ - 26, R * 0.26, bellZ - 30, goldRope);
      }
      addEdisonBulb(b, 0, 0, crownZ - 8, clamp(R * 0.28, 24, 38), crownM, false);
      addChain(b, H, ctx.chainMm, crownM, 4);
      return b;
    }

    case "trio-cluster": {
      // Multi-purpose specialty pendant cluster & bespoke single shells:
      // trio-cones (16909), quattro-cones (16910), sequin-egg (34899), beat-fat (34902), leather-clips (46340), urban-plaster (46009)
      if (variant === "sequin-egg") {
        // 34899 — Closed egg/cocoon shingled in sparkling metallic gold/silver sequins glowing from inside
        const seqM: MaterialRef = { colour: accent ?? tone ?? "#d4b058", kind: "metal", opacity: 0.88 };
        const prof = Array.from({ length: 15 }, (_, i) => {
          const a = -Math.PI / 2 + (i / 14) * Math.PI;
          return { r: Math.max(4, R * Math.cos(a)), z: H * 0.5 * (1 + Math.sin(a)) };
        });
        b.parts.push(tagged("globes", lathe(prof, vec3(0, 0, 0), seqM, { segments: 32, relief: { kind: "hobnail", count: 32, depthMm: 6 } })));
        b.parts.push(tagged("bulb", sphere(R * 0.5, vec3(0, 0, H * 0.5), WARM_GLOW, 10)));
        b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.2 });
        addChain(b, H, ctx.chainMm, BLACK_M, 3.5);
        return b;
      }
      if (variant === "beat-fat") {
        // 34902 Beat — Matte-black spun metal barrel (widest at mid-height, tucked bottom) with glowing hammered copper-gold interior
        const matteBlk: MaterialRef = { colour: "#1c1c1e", kind: "matte", side: "front" };
        const copperIn: MaterialRef = { colour: "#e49642", kind: "metal", side: "back" };
        const prof = [{ r: R * 0.84, z: 0 }, { r: R, z: H * 0.38 }, { r: R * 0.9, z: H * 0.68 }, { r: R * 0.34, z: H * 0.92 }, { r: R * 0.16, z: H }];
        b.parts.push(tagged("globes", lathe(prof, vec3(0, 0, 0), matteBlk, { segments: 36 })));
        b.parts.push(tagged("bulb", lathe(prof.map((q) => ({ r: Math.max(2, q.r - 4), z: q.z })), vec3(0, 0, 0), copperIn, { segments: 36 })));
        b.parts.push(tagged("bulb", sphere(R * 0.32, vec3(0, 0, H * 0.36), WARM_GLOW, 10)));
        b.emitters.push({ at: vec3(0, 0, H * 0.3), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
        addChain(b, H, ctx.chainMm, BLACK_M, 3.5);
        return b;
      }
      if (variant === "leather-clips") {
        // 46340 LEATHER SHADE — Rich reddish-cognac leather tapered drum with 8 brass top/bottom rim clips & mid rivets + warm glowing underside on long brass rod
        const leatherM: MaterialRef = { ...materialRefOf("leather", "#7e3b20"), twoSided: true };
        const shH = H * 0.86;
        b.parts.push(tagged("globes", lathe([{ r: R, z: 0 }, { r: R * 0.72, z: shH }], vec3(0, 0, 0), leatherM, { segments: 36 })));
        for (let i = 0; i < 8; i++) {
          const pBot = polar(R + 3, i * 45);
          const pTop = polar(R * 0.72 + 3, i * 45);
          const pMid = polar(R * 0.9 + 3, i * 45 + 22.5);
          b.parts.push(tagged("frame", box(12, 10, 24, vec3(pBot.x, pBot.y, 0), BRASS_M, i * 45)));
          b.parts.push(tagged("frame", box(12, 10, 22, vec3(pTop.x, pTop.y, shH - 18), BRASS_M, i * 45)));
          b.parts.push(tagged("frame", sphere(5.5, vec3(pMid.x, pMid.y, shH * 0.36), BRASS_M, 6)));
        }
        b.parts.push(tagged("bulb", cyl(R * 0.84, 12, vec3(0, 0, 14), WARM_GLOW, R * 0.84, 24)));
        b.emitters.push({ at: vec3(0, 0, shH * 0.35), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
        b.parts.push(tagged("chain", cyl(7, Math.max(120, topWithChain - shH), vec3(0, 0, shH), BRASS_M, 7, 10)));
        return b;
      }
      if (variant === "urban-plaster") {
        // 46009 URBAN DOME — True hemispherical coarse grey-taupe plaster dome with thick visible rim & warm brown interior
        const plasterM: MaterialRef = { ...materialRefOf("concrete", "#8a8076"), side: "front" };
        const brownIn: MaterialRef = { colour: "#5a4332", kind: "matte", side: "back" };
        const prof = Array.from({ length: 13 }, (_, i) => {
          const a = (i / 12) * (Math.PI / 2);
          return { r: Math.max(8, R * Math.cos(a)), z: H * Math.sin(a) };
        });
        b.parts.push(tagged("globes", lathe(prof, vec3(0, 0, 0), plasterM, { segments: 40, relief: { kind: "hobnail", count: 44, depthMm: 3 } })));
        b.parts.push(tagged("globes", lathe(prof.map((q) => ({ r: Math.max(6, q.r - 16), z: q.z })), vec3(0, 0, 0), brownIn, { segments: 36 })));
        b.parts.push(tagged("frame", torus(R - 8, 12, vec3(0, 0, 6), plasterM, { segments: 40 })));
        b.parts.push(tagged("bulb", sphere(R * 0.16, vec3(0, 0, H * 0.45), WARM_GLOW, 10)));
        b.emitters.push({ at: vec3(0, 0, H * 0.35), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1 });
        addChain(b, H, ctx.chainMm, BLACK_M, 4);
        return b;
      }
      // 16909 trio & 16910 quattro — Tightly bunched, overlapping steeply-tapered warm-glowing cream fabric cones hung on cables from canopy
      const isQuattro = variant === "quattro" || (ctx.count ?? 3) >= 4;
      const warmCream: MaterialRef = { colour: "#faecd4", kind: "lit" };
      const canopyZ = H - 22;
      if (!isQuattro) {
        trioOfTiltedShades(b, R, H, canopyZ, warmCream);
        addChain(b, H, ctx.chainMm, BLACK_M, 4);
        return b;
      }
      b.parts.push(tagged("crown", cyl(R * 0.28, 22, vec3(0, 0, canopyZ), BLACK_M, R * 0.28, 20)));
      const specs: [number, number, number, number, number][] = [
        [-R * 0.38, -R * 0.18, H * 0.18, R * 0.42, H * 0.56],
        [R * 0.34, -R * 0.24, H * 0.04, R * 0.46, H * 0.62],
        [-R * 0.22, R * 0.32, H * 0.28, R * 0.38, H * 0.5],
        [R * 0.28, R * 0.26, H * 0.14, R * 0.4, H * 0.54],
      ];
      for (const [cx, cy, cz, sr, sh] of specs) {
        // Steep cone (top ~50% of bottom)
        b.parts.push(tagged("globes", lathe([{ r: sr, z: 0 }, { r: sr * 0.5, z: sh }], vec3(cx, cy, cz), warmCream, { segments: 32 })));
        b.parts.push(tagged("frame", torus(sr * 0.99, 3, vec3(cx, cy, cz + 26), WHITE_M, { segments: 32 })));
        b.parts.push(tagged("chain", rod(vec3(cx, cy, cz + sh), vec3(cx * 0.3, cy * 0.3, canopyZ), 2.5, BLACK_M, 5)));
        b.emitters.push({ at: vec3(cx, cy, cz + sh * 0.4), radiusMm: sr * 1.1, colour: ENVELOPE.bulb, strength: 0.75 });
      }
      addChain(b, H, ctx.chainMm, BLACK_M, 4);
      return b;
    }

    case "wisteria-hoop": {
      // 16687 חישוק פרחים תלוי (ויסטריה) — Wide hoop with hundreds of long coral-red, magenta & cream cascading wisteria racemes + glowing warm fairy bulbs
      const hoopZ = H * 0.88;
      const coralM: MaterialRef = { colour: "#c62c42", kind: "petal" };
      const magentaM: MaterialRef = { colour: "#a82458", kind: "petal" };
      const creamTipM: MaterialRef = { colour: "#f5dde6", kind: "petal" };
      b.parts.push(tagged("frame", torus(R, 16, vec3(0, 0, hoopZ), BRONZE_M, { segments: 40 })));
      b.parts.push(tagged("frame", torus(R * 0.72, 12, vec3(0, 0, hoopZ), BRONZE_M, { segments: 32 })));
      // Dense cascading wisteria racemes hanging straight down around the wide hoop
      const nRacemes = 54;
      for (let i = 0; i < nRacemes; i++) {
        const ring = i % 3 === 0 ? R * 0.76 : R * (0.94 + (i % 2) * 0.08);
        const p = polar(ring, i * (360 / nRacemes) + (i % 3) * 7);
        const len = H * (0.58 + 0.3 * (((i * 7) % 5) / 4));
        for (let k = 0; k < 5; k++) {
          const t = (k + 0.4) / 5;
          const mat = k === 4 ? creamTipM : i % 2 === 0 ? coralM : magentaM;
          const br = clamp(42 * (1 - 0.55 * t), 16, 48);
          b.parts.push(tagged("flowers", { shape: "blob", r: br, at: vec3(p.x, p.y, hoopZ - t * len), seed: i * 11 + k + 1, lumps: 5, rough: 0.28, squash: 1.25, detail: 1, material: mat }));
        }
        // Threaded glowing warm fairy bulbs among the racemes
        if (i % 2 === 0) {
          b.parts.push(tagged("bulb", sphere(14, vec3(p.x * 0.96, p.y * 0.96, hoopZ - len * 0.45), WARM_GLOW, 6)));
        }
      }
      b.emitters.push({ at: vec3(0, 0, H * 0.5), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.3 });
      for (let i = 0; i < 4; i++) {
        const p = polar(R, i * 90);
        b.parts.push(tagged("chain", rod(vec3(p.x, p.y, hoopZ), vec3(0, 0, H + (ctx.chainMm ?? 120)), 3.5, BRONZE_M, 5)));
      }
      return b;
    }

    default:
      return null;
  }
}

// ── Fix wave 1 of 2026-12-28 (Ravid's review notes, F3: counts, heights and layout) ──────────────────

/** 17236 בקבוק ויסקי's three bottles (Ravid's W1 answer, 2026-12-28: option b, "those are 3 different
 *  shapes"): one bottle per piece, its SHADE the bottle the designer picks — the supplier's photograph
 *  labels them A, B, C with their sizes, and the row's look names them "קנקן עגול, מרובע, טיפה". Each
 *  traced off that photograph, in cm (radius, height from its foot), at the row's 13 × 25 cm scaled
 *  to the piece's own size; its top always at the cord, so a shorter bottle hangs as high:
 *  - "טיפה" (A, 13 × 21): a bell carafe, widest just above its foot, drawn in to a long narrow neck
 *    and a flared lip;
 *  - "מרובע" (B, 10 wide): a SQUARE bottle, a cut-crystal box to three quarters of its height
 *    (`squareCutBody`), a domed shoulder, a short neck and lip, its socket hanging into mid-body. The photograph's figure says 25 cm tall, its own outline 2 : 1 — traced as drawn,
 *    20 cm;
 *  - "קנקן עגול" (C, 10 × 20): a round decanter, a straight drum to half its height, a rounded shoulder,
 *    a ringed neck and lip.
 *  Any other shade name (the row's old שקוף) is the טיפה. All three in the same cut crystal, a gold
 *  socket inside at the neck. */
const WHISKY_BOTTLES: Record<"drop" | "square" | "round", { body: [number, number][]; neckZ: number; square?: { side: number; h: number } }> = {
  drop: { body: [[5.6, 0], [6.3, 0.8], [6.5, 2.5], [6.2, 4.5], [5.2, 6.5], [3.6, 8.5], [2.3, 10.3], [1.7, 12.5], [1.6, 17], [1.9, 19.5], [2.5, 20.6], [2.4, 21]], neckZ: 10.3 },
  // The square one's socket hangs from its shoulder (15 cm) into the middle of the box, as photographed.
  square: { body: [[5, 15], [4.4, 16.6], [2.8, 18], [1.8, 18.7], [1.8, 19.5], [2.3, 19.8], [2.2, 20.2]], neckZ: 15, square: { side: 10, h: 15 } },
  round: { body: [[4.7, 0], [5, 0.6], [5, 9], [4.8, 10.5], [4, 12], [2.6, 13.4], [1.8, 14.2], [1.6, 15.5], [2, 16.5], [1.6, 17.5], [1.7, 19], [2.3, 19.6], [2.2, 20]], neckZ: 13.4 },
};

/** Which of the three bottles a shade is, by its name. */
const whiskyBottleOf = (shade: string): keyof typeof WHISKY_BOTTLES => (shade.includes("מרובע") ? "square" : shade.includes("עגול") ? "round" : "drop");

function whiskyBottle(b: ItemBuild, R: number, H: number, shade: string): void {
  const bottle = WHISKY_BOTTLES[whiskyBottleOf(shade)];
  // The row is 13 cm across and 25 cm tall: a cm of the photograph is R / 6.5 mm across, H / 25 mm up.
  const kx = R / 6.5;
  const kz = H / 25;
  const top = bottle.body[bottle.body.length - 1][1];
  const z0 = H - top * kz;
  const cut = { kind: "cut" as const, count: 16, depthMm: 4 };
  if (bottle.square) {
    const side = bottle.square.side * kx;
    squareCutBody(b, side, bottle.square.h * kz, z0, bottle.body[0][0] * kx);
  }
  b.parts.push(tagged("globes", lathe(bottle.body.map(([r, z]) => ({ r: r * kx, z: z * kz })), vec3(0, 0, z0), { ...CRYSTAL, opacity: 0.34, glass: "clear-wall" }, { segments: 48, relief: cut })));
  addEdisonBulb(b, 0, 0, z0 + (bottle.neckZ + 2) * kz, clamp(R * 0.45, 20, 32), GOLD_M, false);
}

/** The square whisky bottle's body (17236 מרובע, photograph B): four faces of cut crystal, `side` square
 *  and `h` tall from `z0`, its corners chamfered. Each face as photographed: a band of diamond cuts
 *  round the foot (its lowest 0.3), a FAN of 13 cut rays opening from just above the foot's middle over
 *  150° and up to 0.62 of the box, and plain glass above it; then a top closing the square onto the
 *  shoulder's round foot (`shoulderR`); open underneath, as the round bottles' lathes are. A box cannot be
 *  cut (its flat faces read milky-white in the room, W1d), so each face is a sheet whose points are
 *  pressed in and out. A sheet is drawn from both its faces, so the far wall's inside shows through the
 *  near one: each is half as opaque as the round bottles' one-sided crystal, so the two read as one. */
function squareCutBody(b: ItemBuild, side: number, h: number, z0: number, shoulderR: number): void {
  const half = side / 2;
  const chamfer = Math.min(6, half * 0.12);
  const depth = 4;
  const cell = 12;
  const across = 36;
  const rowsN = Math.max(12, Math.round(h / 3));
  const fanZ = h * 0.12;
  const fanR = h * 0.62;
  const fanHalf = rad(75);
  const rays = 13;
  const frac = (v: number) => v - Math.floor(v);
  /** How far a face's point (s across from its middle, z up from the foot) is pressed out, mm. */
  const press = (sx: number, z: number): number => {
    const edge = Math.min(1, Math.max(0, (half - chamfer - Math.abs(sx)) / 6));
    let d = 0;
    if (z < h * 0.3) {
      const u = sx / cell;
      const v = z / cell;
      const a = frac(u + v) - 0.5;
      const c = frac(u - v) - 0.5;
      d = depth * (1 - 2 * Math.max(Math.abs(a), Math.abs(c)));
    }
    const dz = z - fanZ;
    const rr = Math.hypot(sx, dz);
    const th = Math.atan2(sx, dz);
    if (dz > 0 && rr < fanR && Math.abs(th) < fanHalf) {
      const t = ((th + fanHalf) / (2 * fanHalf)) * rays;
      const fade = Math.min(1, rr / 10) * Math.min(1, (fanR - rr) / 12);
      d = Math.max(d * (1 - fade), depth * (1 - 2 * Math.abs(frac(t) - 0.5)) * fade);
    }
    return d * edge;
  };
  // One ring of the four faces at height z, pressed: face k's outward normal at 90k°, its points from
  // its right corner's chamfer to its left's; the ring closes on its first point.
  const ring = (z: number, pressed = true): Vec3[] => {
    const pts: Vec3[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      for (let i = 0; i < across; i++) {
        const sx = -(half - chamfer) + ((2 * (half - chamfer)) * i) / (across - 1);
        const out = half + (pressed ? press(sx, z) : 0);
        pts.push(vec3(nx * out - ny * sx, ny * out + nx * sx, z0 + z));
      }
    }
    pts.push(pts[0]);
    return pts;
  };
  const glass: MaterialRef = { ...CRYSTAL, opacity: 1 - Math.sqrt(1 - (CRYSTAL.opacity ?? 0.78)) };
  const rows = Array.from({ length: rowsN + 1 }, (_, j) => ring((h * j) / rowsN));
  b.parts.push(tagged("globes", { shape: "sheet", rows, at: vec3(0, 0, 0), material: glass }));
  // Its top, from the square's rim to the shoulder's round foot.
  const rim = ring(h, false);
  const onCircle = rim.map((q) => {
    const r = Math.hypot(q.x, q.y) || 1;
    return vec3((q.x / r) * shoulderR, (q.y / r) * shoulderR, q.z);
  });
  b.parts.push(tagged("globes", { shape: "sheet", rows: [rim, onCircle], at: vec3(0, 0, 0), material: glass }));
}

/** 16909 אשכול אהילי בד טריו — Ravid's W1 notes (2026-12-28): "should be 3 together but not in each other
 *  — it is with angle", then "make them touch but not collide". Three tapered cloth shades in a triangle
 *  round the cord, each hung from its top and LEANING OUT of the cluster as the photograph's side shades
 *  splay; the front one (+y) hangs a little lower. They TOUCH: each shade's distance from the cord is
 *  solved (`trioTouching`) so that the two back shades meet each other and the front one meets both,
 *  TRIO_CLEAR_MM apart at the closest, so their wire rims (2 + 3 mm proud) meet and the cloth never
 *  passes through. A lathe cannot lean, so each shade is a sheet: a cone's rows of points turned about
 *  its top. */
function trioOfTiltedShades(b: ItemBuild, R: number, H: number, canopyZ: number, mat: MaterialRef): void {
  const sr = R * 0.37;
  const topR = sr * 0.72;
  const sh = H * 0.72;
  const lean = rad(11);
  const shadeM: MaterialRef = { ...mat, twoSided: true };
  b.parts.push(tagged("crown", cyl(R * 0.16, 22, vec3(0, 0, canopyZ), BLACK_M, R * 0.16, 20)));
  const cone = { sr, topR, sh, lean };
  const front = { deg: 90, lift: 0 };
  const back = { deg: 210, lift: H * 0.12 };
  const back2 = { deg: 330, lift: H * 0.12 };
  // The two back shades meet each other, then the front one meets them.
  const rhoBack = trioTouching(cone, (rho) => [{ ...back, rho }, { ...back2, rho }], R * 2);
  const rhoFront = trioTouching(cone, (rho) => [{ ...front, rho }, { ...back, rho: rhoBack }], R * 2);
  const shades = [{ ...front, rho: rhoFront }, { ...back, rho: rhoBack }, { ...back2, rho: rhoBack }];
  const uN = 40;
  const vN = 6;
  for (const s of shades) {
    const place = trioPlace(cone, s);
    const ring = (t: number, grow = 0): Vec3[] => Array.from({ length: uN + 1 }, (_, u) => place(sr + (topR - sr) * t + grow, (u / uN) * Math.PI * 2, -sh * (1 - t)));
    const rows = Array.from({ length: vN + 1 }, (_, v) => ring(v / vN));
    b.parts.push(tagged("globes", { shape: "sheet", rows, at: vec3(0, 0, 0), material: shadeM }));
    // Its two wire rims, white as the shade's piping
    for (const t of [0, 1]) b.parts.push(tagged("frame", tubePart(ring(t, 2).slice(0, uN), 3, vec3(0, 0, 0), WHITE_M, { closed: true, radialSegments: 5, tubularSegments: uN })));
    b.parts.push(tagged("chain", rod(place(0, 0, 0), vec3(0, 0, canopyZ), 2.5, BLACK_M, 5)));
    b.emitters.push({ at: place(0, 0, -sh * 0.45), radiusMm: sr * 1.1, colour: ENVELOPE.bulb, strength: 0.75 });
  }
}

/** How far apart two of the trio's shades stand at their closest, mm: their cloth never closer, so the
 *  rims (2 mm out, 3 mm thick) meet rather than pass. */
const TRIO_CLEAR_MM = 6;

type TrioCone = { sr: number; topR: number; sh: number; lean: number };
type TrioShade = { deg: number; lift: number; rho: number };

/** A point of a trio shade (radius r at angle phi, dz below its top) as it hangs: its top `rho` out from
 *  the cord toward `deg` and `lift` + its height up, the cone leant out about its top. */
function trioPlace(c: TrioCone, s: TrioShade): (r: number, phi: number, dz: number) => Vec3 {
  const ux = Math.cos(rad(s.deg));
  const uy = Math.sin(rad(s.deg));
  const top = vec3(s.rho * ux, s.rho * uy, s.lift + c.sh);
  return (r, phi, dz) => {
    const lx = r * Math.cos(phi);
    const ly = r * Math.sin(phi);
    const pr = lx * ux + ly * uy;
    const pt = -lx * uy + ly * ux;
    const pr2 = pr * Math.cos(c.lean) - dz * Math.sin(c.lean);
    const pz2 = pr * Math.sin(c.lean) + dz * Math.cos(c.lean);
    return vec3(top.x + pr2 * ux - pt * uy, top.y + pr2 * uy + pt * ux, top.z + pz2);
  };
}

/** How far a world point stands OUTSIDE a trio shade's cone, mm, measured across its axis (negative
 *  inside); null above its top or below its foot. */
function trioOutside(c: TrioCone, s: TrioShade, q: Vec3): number | null {
  const ux = Math.cos(rad(s.deg));
  const uy = Math.sin(rad(s.deg));
  const dx = q.x - s.rho * ux;
  const dy = q.y - s.rho * uy;
  const dz0 = q.z - (s.lift + c.sh);
  const pr2 = dx * ux + dy * uy;
  const pt = -dx * uy + dy * ux;
  // Undo the lean (a turn by −lean in the radial–vertical plane).
  const pr = pr2 * Math.cos(c.lean) + dz0 * Math.sin(c.lean);
  const dz = -pr2 * Math.sin(c.lean) + dz0 * Math.cos(c.lean);
  if (dz > 0 || dz < -c.sh) return null;
  const t = 1 + dz / c.sh;
  return Math.hypot(pr, pt) - (c.sr + (c.topR - c.sr) * t);
}

/** The smallest distance from the cord (mm, up to `most`) at which `pair(rho)`'s two shades stand
 *  TRIO_CLEAR_MM apart or more at their closest: no point of either within that of the other's cone. */
function trioTouching(c: TrioCone, pair: (rho: number) => [TrioShade, TrioShade], most: number): number {
  const clear = (rho: number): boolean => {
    const [a, b] = pair(rho);
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const place = trioPlace(c, x);
      for (let v = 0; v <= 24; v++) {
        const t = v / 24;
        const r = c.sr + (c.topR - c.sr) * t;
        for (let u = 0; u < 72; u++) {
          const d = trioOutside(c, y, place(r, (u / 72) * Math.PI * 2, -c.sh * (1 - t)));
          if (d !== null && d < TRIO_CLEAR_MM) return false;
        }
      }
    }
    return true;
  };
  let lo = 0;
  let hi = most;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (clear(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** A hanging bamboo cane, its top at `topZ`, `len` long, `r` its radius at the foot (34974 סהרון במבוק —
 *  Ravid's W1 note, 2026-12-28: "its במבוק"): a satin straw-gold culm narrowing a little upward, a
 *  raised double ridge at each of its five nodes with a darker ring in it, its cut foot dark. `seed`
 *  staggers the nodes from cane to cane, as grown canes never line up. */
function bambooCane(b: ItemBuild, x: number, y: number, topZ: number, len: number, r: number, seed: number): void {
  const culm: MaterialRef = { colour: "#d3b06a", kind: "matte", texture: "timber", shine: "satin" };
  const nodeM: MaterialRef = { colour: "#8a6a34", kind: "matte", shine: "satin" };
  const nodes = 5;
  const off = (((seed * 37) % 7) / 7) * 0.35;
  const rAt = (t: number) => r * (0.88 + 0.12 * t);
  const pts: Vec3[] = [vec3(x, y, topZ)];
  const radii: number[] = [rAt(0)];
  for (let k = 0; k < nodes; k++) {
    const t = (k + 0.55 + off) / (nodes + 0.6);
    const zn = topZ - t * len;
    const rn = rAt(t);
    for (const [dz, f] of [
      [16, 1],
      [6, 1.1],
      [-6, 1.1],
      [-16, 1],
    ] as const) {
      pts.push(vec3(x, y, zn + dz));
      radii.push(rn * f);
    }
    b.parts.push(tagged("crystal", torus(rn * 1.06, 2.2, vec3(x, y, zn), nodeM, { segments: 12 })));
  }
  pts.push(vec3(x, y, topZ - len));
  radii.push(rAt(1));
  b.parts.push(tagged("crystal", tubePart(pts, r, vec3(0, 0, 0), culm, { radii, radialSegments: 12, tubularSegments: pts.length * 3 })));
  b.parts.push(tagged("crystal", cyl(rAt(1) * 0.9, 3, vec3(x, y, topZ - len - 1), nodeM, rAt(1) * 0.9, 12)));
}

/** 16693 פנס רחוב תלוי טריו — Ravid's W1 note (2026-12-28): "it is not straight, its star with 3 זרועות".
 *  Three arms out of a turned hub at 120° — one straight back (−y), two toward the front-left and the
 *  front-right — a white Victorian lantern hanging under each arm's end, all at one height. From the
 *  front (+y) the back lantern hangs in the middle under the hub and the two front ones either side,
 *  as the photograph shows it. Each arm carries its scrolled cresting, an urn finial over its lantern
 *  and an up-curled tip. Its size is read off the WIDTH alone (the lanterns ~0.31 W across), so the row's
 *  depth only places it on the plan; the star is centred on the item's box (`oy`). */
function victorianStarTrio(b: ItemBuild, W: number, H: number, topWithChain: number, whiteMetal: MaterialRef): void {
  const headR = clamp(W * 0.155, 110, 145);
  const reach = clamp((W / 2 - headR) / Math.cos(rad(30)), 200, 420);
  const barZ = H * 0.78;
  const headH = barZ - 20;
  const oy = reach * 0.25;
  // The hub: a turned post through the arms' meeting, a knob under it, its cap above.
  b.parts.push(tagged("crown", lathe([{ r: 6, z: 0 }, { r: 26, z: 28 }, { r: 18, z: 52 }, { r: 30, z: 80 }, { r: 30, z: 150 }, { r: 20, z: 172 }, { r: 28, z: 188 }, { r: 8, z: 215 }], vec3(0, oy, barZ - 80), whiteMetal, { segments: 14 })));
  for (const deg of [-90, 30, 150]) {
    const u = polar(1, deg);
    const at = (along: number, z: number) => vec3(u.x * along, oy + u.y * along, z);
    // The flat arm out to the lantern, its tip curled up past the finial
    b.parts.push(tagged("frame", rod(at(24, barZ), at(reach + 30, barZ), 12, whiteMetal, 8)));
    b.parts.push(tagged("frame", tubePart([at(reach + 28, barZ + 2), at(reach + 62, barZ + 26), at(reach + 52, barZ + 56), at(reach + 30, barZ + 50)], 6, vec3(0, 0, 0), whiteMetal, { radialSegments: 6, tubularSegments: 12 })));
    // The scrolled cresting over the arm near the hub
    b.parts.push(tagged("frame", tubePart([at(30, barZ + 14), at(reach * 0.22, barZ + 92), at(reach * 0.42, barZ + 96), at(reach * 0.5, barZ + 62), at(reach * 0.42, barZ + 44), at(reach * 0.36, barZ + 58)], 7, vec3(0, 0, 0), whiteMetal, { radialSegments: 6, tubularSegments: 20 })));
    b.parts.push(tagged("frame", tubePart([at(reach * 0.5, barZ + 14), at(reach * 0.62, barZ + 58), at(reach * 0.74, barZ + 48), at(reach * 0.7, barZ + 30)], 6, vec3(0, 0, 0), whiteMetal, { radialSegments: 6, tubularSegments: 12 })));
    // The urn finial standing on the arm over the lantern
    const end = at(reach, barZ);
    b.parts.push(tagged("frame", lathe([{ r: 14, z: 0 }, { r: 20, z: 18 }, { r: 10, z: 34 }, { r: 16, z: 50 }, { r: 3, z: 80 }], vec3(end.x, end.y, barZ + 24), whiteMetal, { segments: 12 })));
    // The lantern under the arm's end, on a short collar
    b.parts.push(tagged("frame", cyl(9, 22, vec3(end.x, end.y, barZ - 22), whiteMetal, 9, 10)));
    addVictorianHead(b, end.x, end.y, 0, headR, headH, whiteMetal);
  }
  b.parts.push(tagged("chain", cyl(5, Math.max(40, topWithChain - (barZ + 135)), vec3(0, oy, barZ + 135), whiteMetal, 5, 8)));
}

/** 46196 CABARET שמנת alone (wave 2, 2026-12-28; Ravid: "the opening needs to be more open"). Read off
 *  its photo, the shade is far squatter than the row's 60 × 60 cm: 0.71 of its width high, collar,
 *  dome and fringe included (collar 0.19, dome 0.55, fringe 0.26 of that), the collar 0.41 of the
 *  half-width and the dome flaring from 0.45 of it — so its hem opens wide, an umbrella, not a bell.
 *  The rest of the row's 60 cm is the brass chain the photo hangs it on, down to the collar. */
function cabaretOpenShade(b: ItemBuild, R: number, H: number, chainMm: number | undefined, spec: NonNullable<ItemContext["lamp"]>, mainCol: string): void {
  const shadeH = Math.min(H, R * 2 * 0.71);
  const fringeH = shadeH * 0.26;
  const domeH = shadeH * 0.55;
  const collarH = shadeH - fringeH - domeH;
  const domeZ = fringeH;
  const mainM: MaterialRef = { ...clothMaterial(mainCol), twoSided: true };
  const pipeM = clothMaterial(spec.ribs?.colour ?? spec.trim ?? "#1f1f1f");
  const prof = [
    { r: R, z: 0 },
    { r: R * 0.93, z: domeH * 0.38 },
    { r: R * 0.75, z: domeH * 0.71 },
    { r: R * 0.45, z: domeH },
  ];
  // Second try (Ravid: "just the wave cut of the fringe, and the waves of the top part should be
  // filled"): the dome's cloth runs down INTO each scallop — its hem row follows the scallop's curve
  // (dip, as the piping), so no gap shows between the cloth and the piped edge; and the fringe hangs
  // from that wavy hem, its own foot cut in the same waves.
  // Third try (Ravid: "more small waves"): twice the row's rib count in scallops (16), each smaller
  // and shallower. Fourth (Ravid: "each wave is a piece with his line to the top"): the shade is
  // sewn from as many panels as waves — a rib runs from every peak up to the collar, so each panel
  // ends in exactly one scallop, and the cloth is drawn in a little at each seam so the panels read.
  const nWaves = (spec.ribs?.count ?? 8) * 2;
  const DIP = 16;
  const dipAt = (t: number) => Math.abs(Math.sin(t * Math.PI * nWaves)) * DIP;
  // How far the cloth is drawn in at a seam (0 mid-panel), easing out to nothing at the collar.
  const PINCH = 0.025;
  const pinchW = [1, 1, 0.6, 0];
  const pinchAt = (t: number, k: number) => 1 - PINCH * pinchW[k] * (1 - Math.abs(Math.sin(t * Math.PI * nWaves)));
  const cols = nWaves * 12;
  const domeRows: Vec3[][] = prof.map((q, k) =>
    Array.from({ length: cols + 1 }, (_, i) => {
      const t = i / cols;
      const a = t * Math.PI * 2;
      const r = q.r * pinchAt(t, k);
      return vec3(r * Math.cos(a), r * Math.sin(a), domeZ + q.z - (k === 0 ? dipAt(t) : 0));
    }),
  );
  b.parts.push(tagged("globes", { shape: "sheet", rows: domeRows, at: vec3(0, 0, 0), material: mainM }));
  const colR = R * 0.41;
  b.parts.push(tagged("globes", lathe([{ r: R * 0.45, z: 0 }, { r: colR, z: 4 }, { r: colR, z: collarH }], vec3(0, 0, domeZ + domeH), mainM, { segments: 32 })));
  // The braided cord where the collar meets the dome.
  b.parts.push(tagged("frame", torus(R * 0.45, 5, vec3(0, 0, domeZ + domeH), pipeM, { segments: 32 })));
  for (let i = 0; i < nWaves; i++) {
    const a = rad(i * (360 / nWaves));
    b.parts.push(tagged("frame", tubePart(prof.map((q, k) => vec3((q.r * (1 - PINCH * pinchW[k]) + 3) * Math.cos(a), (q.r * (1 - PINCH * pinchW[k]) + 3) * Math.sin(a), domeZ + q.z)), 4, vec3(0, 0, 0), pipeM, { radialSegments: 5, tubularSegments: 10 })));
  }
  const scPts: Vec3[] = [];
  for (let i = 0; i <= nWaves * 6; i++) {
    const a = (i / (nWaves * 6)) * Math.PI * 2;
    const rr = R * pinchAt(i / (nWaves * 6), 0) + 3;
    scPts.push(vec3(rr * Math.cos(a), rr * Math.sin(a), domeZ - dipAt(i / (nWaves * 6))));
  }
  b.parts.push(tagged("frame", tubePart(scPts, 4.5, vec3(0, 0, 0), pipeM, { closed: true, radialSegments: 5, tubularSegments: 96 })));
  // The fringe: a pleated curtain (10 mm pleats, 4 mm deep, as the ribbon it replaces) hung from the
  // wavy hem just inside the piping, as long below it everywhere, so its foot is cut in the same waves.
  const fringeM: MaterialRef = { ...clothMaterial(spec.fringe?.colour ?? mainCol), twoSided: true };
  const fringeLen = fringeH - DIP;
  const fCols = Math.round((2 * Math.PI * R) / 2.5);
  const fringeRow = (drop: number): Vec3[] =>
    Array.from({ length: fCols + 1 }, (_, i) => {
      const t = i / fCols;
      const a = t * Math.PI * 2;
      const rr = R * 0.965 + 4 * Math.sin(((t * 2 * Math.PI * R) / 10) * Math.PI * 2);
      return vec3(rr * Math.cos(a), rr * Math.sin(a), domeZ + 2 - dipAt(t) - drop);
    });
  b.parts.push(tagged("globes", { shape: "sheet", rows: [fringeRow(0), fringeRow(fringeLen + 2)], at: vec3(0, 0, 0), material: fringeM }));
  b.parts.push(tagged("bulb", cyl(R * 0.65, 12, vec3(0, 0, domeZ + 12), WARM_GLOW, R * 0.65, 24)));
  b.emitters.push({ at: vec3(0, 0, domeZ + domeH * 0.35), radiusMm: R * 1.1, colour: ENVELOPE.bulb, strength: 1.1 });
  // The brass cap on the collar and the chain from it up to the row's height, then the hanging chain.
  b.parts.push(tagged("frame", cyl(colR * 0.3, 14, vec3(0, 0, shadeH), BRASS_M, colR * 0.22, 16)));
  if (H - shadeH - 14 > 1) b.parts.push(tagged("chain", cyl(5, H - shadeH - 14, vec3(0, 0, shadeH + 14), BRASS_M, 5, 8)));
  addChain(b, H, chainMm, BRASS_M, 5);
}

/** 16691 פנס רחוב תלוי סינגל's own head (wave 2, 2026-12-28; Ravid: "the top is smaller than the
 *  bottom"), read off its photo as fractions of the head's height and of R, the carved tray's
 *  half-width (its widest): a carved tail to 0.24, a carved bowl flaring to the tray at 0.34–0.41,
 *  the clear barrel to 0.88 (0.85 → 0.90 → 0.74 of R), then the roof — a flat rim only 0.63 of R and
 *  a ribbed cap narrowing to the finial. The trio (16693) keeps addVictorianHead. */
function victorianSingleHead(b: ItemBuild, R: number, H: number, frameM: MaterialRef): void {
  const at = (q: [number, number][]) => q.map(([r, z]) => ({ r: R * r, z: H * z }));
  b.parts.push(tagged("frame", lathe(at([[0.03, 0], [0.09, 0.02], [0.07, 0.05], [0.17, 0.09], [0.2, 0.13], [0.15, 0.18], [0.2, 0.24]]), vec3(0, 0, 0), frameM, { segments: 16 })));
  b.parts.push(tagged("frame", lathe(at([[0.2, 0.24], [0.45, 0.27], [0.72, 0.31], [0.84, 0.34]]), vec3(0, 0, 0), frameM, { segments: 24, relief: { kind: "ribbed", count: 16, depthMm: 4 } })));
  b.parts.push(tagged("frame", lathe(at([[0.84, 0.34], [1, 0.355], [1, 0.375], [0.92, 0.39], [0.9, 0.41], [0.82, 0.41]]), vec3(0, 0, 0), frameM, { segments: 32 })));
  // Second try (Ravid: "the top doesn't seem connected"): the barrel's shoulder turns in under the roof
  // as the photo's does (0.88 at 0.8, 0.8 at 0.855) and meets the roof's rim at 0.62, so the ribs end
  // on the rim and the roof sits ON the lantern.
  const glass: [number, number][] = [[0.85, 0.41], [0.9, 0.6], [0.88, 0.8], [0.8, 0.855], [0.62, 0.88]];
  b.parts.push(tagged("globes", lathe(at(glass), vec3(0, 0, 0), CLEAR_GLASS, { segments: 24 })));
  const wire = Math.max(5, R * 0.06);
  for (let i = 0; i < 6; i++) {
    const a = rad(i * 60);
    b.parts.push(tagged("frame", tubePart(glass.map(([r, z]) => vec3((R * r + wire * 0.5) * Math.cos(a), (R * r + wire * 0.5) * Math.sin(a), H * z)), wire, vec3(0, 0, 0), frameM, { radialSegments: 6, tubularSegments: 10 })));
  }
  addEdisonBulb(b, 0, 0, H * 0.875, clamp(R * 0.28, 22, 42), frameM, false);
  b.parts.push(tagged("frame", cyl(R * 0.68, H * 0.015, vec3(0, 0, H * 0.877), frameM, R * 0.68, 32)));
  b.parts.push(tagged("frame", lathe(at([[0.58, 0.89], [0.5, 0.92], [0.36, 0.955], [0.18, 0.985]]), vec3(0, 0, 0), frameM, { segments: 18, relief: { kind: "ribbed", count: 12, depthMm: 4 } })));
  b.parts.push(tagged("frame", cyl(R * 0.1, H * 0.015, vec3(0, 0, H * 0.985), frameM, R * 0.08, 12)));
}
