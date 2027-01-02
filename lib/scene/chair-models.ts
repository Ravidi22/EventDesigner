// THE MEASURED CHAIRS — one recipe to a `ChairDesign.model`, each read off its supplier's photographs with
// the 3D laid over them (2027-01-02; docs/decisions/scene-part-shapes.md "A chair is measured by laying it over its
// photograph"). Every recipe is written in the real chair's millimetres, in the frame lib/scene/chairs.ts
// describes — its back along −y, its front along +y — and carried to the row's size by `frameOf`.
//
// Pure: no React, no three.
import type { ChairDesign, ChairModel } from "@/lib/catalog/chair";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { Point } from "@/lib/studio/hall";
import { along, arch, atZ, backPad, bandAlong, bar, barSection, board, curveAt, drum, type Frame, frameOf, inset, lerp, lerp3, pad, ringPoints, rodAlong, type RodOpts, seatOutline, type SeatShape, side, SIDES, type Size, turnedAlong, turnedRod, uAtZ, web, welt, welt3 } from "./chair-kit";
import { namedLegs } from "./chair-legs";
import type { ChairLook } from "./chairs";
import { cyl, lathe, matte, rad, sphere } from "./item-primitives";
import { metalMaterial } from "./materials";
import { type MaterialRef, type Part, tagged, tagRest, type Vec3, vec3 } from "./types";

/** What a recipe builds with. */
interface Kit {
  w: number;
  d: number;
  h: number;
  seatZ: number;
  L: ChairLook;
  D: ChairDesign;
  /** The bare seat pan: a supplier's is the frame's, Eve's own says its seat's colour. */
  pan: MaterialRef;
  panel: MaterialRef;
  lite: boolean;
  add: (piece: PartKey | null, ...ps: Part[]) => void;
}

// ── the chiavari and its family: turned bamboo legs, three tiers of rungs, a shield of a seat ──

const CHIAVARI: Size = [414, 459, 920, 430, -21];
const MEDALLION: Size = [400, 474, 920, 430, -29];
/** A chiavari's rear member from its foot to its top: kicked back under the seat, leaning out and back over it. */
const CHIAVARI_REAR = (F: Frame, top = 896): Vec3[] => [F.at(190, -217, 0), F.at(170, -182, 245), F.at(160, -172, 400), F.at(150, -190, 560), F.at(157, -213, 740), F.at(172, -233, top)];
const CHIAVARI_SEAT: SeatShape = { wf: 398, wb: 326, yf: 208, yb: -182, bow: 20, belly: 6, rf: 62, rb: 10, notch: [32, 26] };

interface Base {
  F: Frame;
  rear: Vec3[];
  rod: (pts: readonly Vec3[], r: RodOpts["r"], rings?: readonly number[], mat?: MaterialRef, more?: Partial<RodOpts>) => Part;
  across: (z: number, r: number, rings: readonly number[]) => Part;
}
/** The base the whole family stands on. `plain`: the wooden ones whose rear legs carry no rings. */
function chiavariBase(K: Kit, rear: (F: Frame) => Vec3[], seat: MaterialRef, o: { top?: number; plain?: boolean; oneFront?: boolean; r?: number; postR?: readonly number[]; size?: Size } = {}): Base {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, o.size ?? CHIAVARI);
  const R = rear(F);
  const r = o.r ?? 16.5;
  const rod: Base["rod"] = (pts, rr, rings = [], mat = L.frame, more = {}) => rodAlong(pts, mat, { r: rr, rings, lite, ...more });
  const under = F.z(430) - 24;
  const front = [F.at(176, 183, 0), F.at(170, 170, 418)];
  const zs = (pts: readonly Vec3[], list: readonly number[]) => list.map((z) => uAtZ(pts, F.z(z)));
  const seam = uAtZ(R, F.z(418));
  for (const sx of SIDES) {
    add("legs", rod(side(front, sx), [r * 0.93, r], zs(front, o.plain ? [300, 336] : [155, 240, 318, 392]), L.legs, { roundStart: true, sides: lite ? 7 : 10 }));
    add("legs", rod(side(R, sx), [r * 0.93, r, r], o.plain ? [] : zs(R, [160, 245, 322, 396]), L.legs, { to: seam, roundStart: true, sides: lite ? 7 : 10, steps: 9 }));
    // Each side's two rungs, level, from leg to leg.
    for (const z of o.plain ? [330, 264] : [323, 245]) add(null, rod([atZ(side(front, sx), F.z(z)), atZ(side(R, sx), F.z(z))], 9.5, o.plain ? [0.28, 0.72] : [0.2, 0.4, 0.6, 0.8]));
  }
  const over = (pts: readonly Vec3[], z: number, rr: number, rings: readonly number[]) => rod([atZ(side(pts, -1), F.z(z)), atZ(pts, F.z(z))], rr, rings);
  if (o.oneFront) add(null, over(front, 216, 9.5, [0.5]));
  else for (const z of [288, 192]) add(null, over(front, z, 9.5, [0.2, 0.4, 0.6, 0.8]));
  add(null, over(R, 283, 9.5, [0.2, 0.4, 0.6, 0.8]));
  add("seat", board(seatOutline(F, CHIAVARI_SEAT), under, 24, seat, 7, lite));
  if (o.top) for (const sx of SIDES) add(null, rod(side(R, sx), o.postR ?? [r, r, r * 0.97], o.plain ? [] : zs(R, [520, 622, 702, 815]), L.frame, { from: seam, to: uAtZ(R, F.z(o.top)), sides: lite ? 7 : 10, steps: 11 }));
  return { F, rear: R, rod, across: (z, rr, rings) => over(R, z, rr, rings) };
}
/** The cushion tied on a chiavari: a boxed pad the seat's own shape, welted at both edges. */
function chiavariCushion(K: Kit, F: Frame, thick = 40) {
  if (!K.L.cushion) return;
  const line = seatOutline(F, { ...CHIAVARI_SEAT, wf: 396, wb: 330, yb: -158, rf: 66, rb: 30, notch: undefined });
  const m = K.L.cushion.material;
  K.add("cushion", pad(line, F.z(430), thick, 12, m, { edge: 15 }));
  if (!K.lite) K.add("cushion", welt(inset(line, 3), F.z(430) + thick - 7, 2.6, m));
}
/** The turned knob on a chiavari's post. */
const finial = (at: Vec3, r: number, mat: MaterialRef, lite = false): Part =>
  ({ ...lathe([{ r: r * 1.0, z: -3 }, { r: r * 1.1, z: 0 }, { r: r * 0.94, z: 2.5 }, { r: r * 0.94, z: 6 }, { r: r * 1.1, z: 9 }, { r: r * 1.12, z: 17 }, { r: r * 1.0, z: 23 }, { r: r * 0.6, z: 27 }, { r: 0, z: 28 }], at, mat), ...(lite ? { segments: 7 } : {}) }) as Part;

function chiavari(K: Kit, model: "chiavari" | "wash" | "chiavari-cane") {
  const { L, add, lite } = K;
  const cane = model === "chiavari-cane";
  const B = chiavariBase(K, (F) => CHIAVARI_REAR(F), model === "chiavari" ? K.pan : L.seat, { top: 896 });
  const { F, rear, rod } = B;
  for (const sx of SIDES) add(null, finial(atZ(side(rear, sx), F.z(892)), 16.5, L.frame, lite));
  const rings5 = [0.14, 0.32, 0.5, 0.68, 0.86];
  if (!cane) {
    add(null, B.across(886, 10, rings5), B.across(740, 10, rings5), B.across(661, 9.5, rings5), B.across(584, 9.5, rings5));
    const [lo, hi] = [atZ(rear, F.z(740)), atZ(rear, F.z(886))];
    for (const k of [-2, -1, 0, 1, 2]) add(null, rod([vec3((lo.x * k * 0.68) / 2, lo.y, lo.z), vec3((hi.x * k * 0.71) / 2, hi.y, hi.z)], [5, 7.5, 8.5, 7.5, 5], [0.3, 0.68], L.frame, { proud: 1.22, half: 7, steps: 4, sides: 8 }));
    chiavariCushion(K, F);
    return;
  }
  // The cane one: a moulded frame between two turned rails, the cane let into it.
  add(null, B.across(886, 9.5, [0.2, 0.4, 0.6, 0.8]), B.across(586, 9.5, [0.2, 0.4, 0.6, 0.8]));
  const [zl, zh] = [F.z(609), F.z(864)];
  const corner = (z: number, by: number) => {
    const p = atZ(rear, z);
    return vec3(p.x - 15 - by, p.y, z);
  };
  const [bl, tl] = [corner(zl, 9), corner(zh, 9)];
  const frameBar = (a: Vec3, b: Vec3) => bandAlong([a, b], () => barSection(20, 22, 0.25, 1), L.frame);
  add(null, frameBar(bl, tl), frameBar(vec3(-bl.x, bl.y, bl.z), vec3(-tl.x, tl.y, tl.z)), frameBar(vec3(-bl.x - 10, bl.y, zl), vec3(bl.x + 10, bl.y, zl)), frameBar(vec3(-tl.x - 10, tl.y, zh), vec3(tl.x + 10, tl.y, zh)));
  add("backPanel", web((v) => lerp(bl.x, tl.x, v), (x, v) => vec3(x, lerp(bl.y, tl.y, v), lerp(bl.z, tl.z, v)), K.panel));
  if (L.cushion && !lite) {
    // The white one's own cushion: a deep pillow, no welt.
    add("cushion", pad(seatOutline(F, { ...CHIAVARI_SEAT, wf: 402, wb: 330, yb: -158, rf: 74, rb: 34, notch: undefined }), F.z(430), 30, 20, L.cushion.material, { edge: 24 }));
  } else chiavariCushion(K, F);
}

/** A trellis between two turned rails: three lozenges across and two up, each rod turned at its middle. */
function ixim(K: Kit) {
  const { L, add } = K;
  const B = chiavariBase(K, (F) => CHIAVARI_REAR(F), K.pan, { top: 896 });
  const { F, rear, rod } = B;
  for (const sx of SIDES) add(null, finial(atZ(side(rear, sx), F.z(892)), 15, L.frame, K.lite));
  add(null, B.across(903, 8, [0.17, 0.5, 0.83]), B.across(552, 8, [0.17, 0.5, 0.83]));
  const at = (c: number, r: number): Vec3 => {
    const z = F.z(lerp(552, 903, r / 4));
    const p = atZ(rear, z);
    return vec3((p.x - 12) * (c / 3), p.y, z);
  };
  // Three lozenges across and two up, on a net of half-lozenges: every rod runs until it meets a rail or a post.
  for (const way of [1, -1])
    for (const c0 of [-2, 0, 2]) {
      const n = Math.min(4, 3 - way * c0);
      const o = { proud: 1.45, half: 9, sides: 6 };
      const rings = Array.from({ length: n }, (_, i) => (i + 0.5) / n);
      add(null, rod([at(c0, 0), at(c0 + way * n, n)], 4.6, rings, L.frame, o));
      // Its twin from the top rail, unless the one rod ran all the way up.
      if (n < 4) add(null, rod([at(-c0, 4), at(-c0 - way * n, 4 - n)], 4.6, rings, L.frame, o));
    }
  chiavariCushion(K, F);
}

/** The medallion chairs: the chiavari's base, its rear legs running on up into the side of an upright oval. */
function medallion(K: Kit, model: "vienna" | "venezia" | "chanel" | "diamond") {
  const { L, add, lite } = K;
  const M = {
    venezia: { rx: 171, lo: 482, hi: 920, band: 46, deep: 30 },
    chanel: { rx: 171, lo: 474, hi: 920, band: 31, deep: 24 },
    vienna: { rx: 166, lo: 493, hi: 920, band: 42, deep: 26 },
    diamond: { rx: 166, lo: 527, hi: 920, band: 28, deep: 24 },
  }[model];
  const cz0 = (M.lo + M.hi) / 2;
  const rz0 = (M.hi - M.lo) / 2;
  const lean = (z: number) => (model === "venezia" ? -184 : -194) - (z - 480) * 0.125;
  // Where the post runs into the oval: its side, well under the middle.
  const a = rad(-37);
  const jx = (M.rx - M.band / 2) * Math.cos(a);
  const jz = cz0 + (rz0 - M.band / 2) * Math.sin(a);
  const B = chiavariBase(K, (F) => [F.at(183, -220, 0), F.at(166, -184, 220), F.at(152, -168, 380), F.at(140, -172, 470), F.at(132, lean(526) + 2, 526), F.at(jx + 1, lean(jz), jz)], model === "diamond" ? L.seat : K.pan, {
    top: jz - 1,
    plain: model === "diamond",
    oneFront: model === "diamond",
    r: 15.5,
    size: MEDALLION,
    postR: [15.5, 15, 12],
  });
  const { F } = B;
  const yAt = (z: number) => F.y(lean(430 + ((z - K.seatZ) * 490) / Math.max(1, K.h - K.seatZ)));
  const [cz, rz] = [F.z(cz0), (F.z(M.hi) - F.z(M.lo)) / 2];
  const rx = F.x(M.rx);
  const line = ringPoints(rx - M.band / 2, rz - M.band / 2, cz, yAt, lite ? 32 : 48);
  // Venezia's ring is a moulding: a broad face falling away to a thin inner lip.
  const section: [number, number][] =
    model === "venezia"
      ? [[0, -15], [-16, -13], [-22, -6], [-23, 2], [-19, 7], [-12, 9], [0, 14], [10, 15], [18, 11], [23, 3], [22, -7], [15, -14]]
      : model === "chanel"
        ? [[0, -11], [-12, -9], [-15, -2], [-13, 5], [-7, 7], [-5, 11], [4, 12], [12, 9], [15, 2], [14, -6], [9, -11]]
        : barSection(M.band, M.deep, 0.3, 2);
  add(null, bandAlong(line, () => section, L.frame, { closed: true }));
  if (model === "vienna") {
    const [ix, iz] = [rx - M.band + 5, rz - M.band + 5];
    const z = (v: number) => cz - iz + 2 * iz * v;
    add("backPanel", web((v) => Math.max(0.5, ix * Math.sqrt(1 - (2 * v - 1) ** 2)), (x, v) => vec3(x, yAt(z(v)), z(v)), K.panel, 28, 2));
  }
  const [ix, iz] = [rx - M.band, rz - M.band];
  const P = (u: number, v: number, y = 0): Vec3 => vec3(u * ix, yAt(cz + v * iz) + y, cz + v * iz);
  if (model === "chanel") {
    // One bent rod: from a ball low on the left it sags to the right, rises round an upright loop that
    // touches the ring's top, and comes down to sag to a ball on the right.
    const ctrl: [number, number][] = [[-0.86, -0.37], [-0.64, -0.52], [-0.32, -0.57], [0, -0.5], [0.36, -0.28], [0.6, 0.06], [0.64, 0.46], [0.44, 0.82], [0, 1], [-0.44, 0.82], [-0.64, 0.46], [-0.6, 0.06], [-0.36, -0.28], [0, -0.5], [0.32, -0.57], [0.64, -0.52], [0.86, -0.37]];
    const line2 = ctrl.map(([u, v], i) => P(u, v, 5 * Math.cos((i / (ctrl.length - 1)) * Math.PI)));
    const n = lite ? 48 : 84;
    add(null, bandAlong(Array.from({ length: n + 1 }, (_, i) => curveAt(line2, i / n)), () => barSection(17, 14, 0.45, 2), L.frame), sphere(11, line2[0], L.frame), sphere(11, line2[line2.length - 1], L.frame));
  }
  if (model === "diamond") {
    // Four curved boards meeting the ring at its four points, broad where they meet it.
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const n = 12;
      const pts = Array.from({ length: n + 1 }, (_, i) => {
        const q = ((Math.PI / 2) * i) / n;
        // A quarter of a circle about the ring's corner.
        return P(sx * (1.02 - 1.0 * Math.sin(q)), sz * (1.02 - 1.0 * Math.cos(q)));
      });
      add(null, bandAlong(pts, (k) => barSection(17 + 24 * Math.abs((k / n) * 2 - 1) ** 3, 20, 0.2, 1), L.frame));
    }
  }
  chiavariCushion(K, F);
}

// ── the napoleon: turned front legs, sabre rear ones, a wavy crest on six fanned balusters ──

function napoleon(K: Kit) {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, [424, 486, 920, 440, -38]);
  const frame = L.frame;
  const sides = lite ? 7 : 10;
  const under = 410;
  const turned: [number, number][] = [[0, 10], [0.01, 11], [0.42, 15.5], [0.435, 17], [0.45, 12], [0.465, 17], [0.48, 12], [0.495, 17], [0.51, 12.5], [0.53, 16], [0.64, 16.5], [0.67, 17], [0.79, 17], [0.805, 11.5], [0.82, 17], [0.835, 12], [0.855, 18], [0.875, 12], [0.89, 18], [0.905, 12], [0.92, 17], [1, 17.5]];
  for (const sx of SIDES) add("legs", turnedRod(F.at(sx * 181, 169, 0), F.at(sx * 180, 168.5, under + 4), turned, L.legs, sides));
  // The rear leg: a square sabre, and the back's post from one piece with it up to the lower rail.
  const rear = [F.at(212, -228, 0), F.at(188, -208, 140), F.at(170, -193, 290), F.at(165, -185, 440), F.at(168, -198, 540), F.at(173, -208, 592)];
  const seam = uAtZ(rear, F.z(425));
  for (const sx of SIDES) {
    add("legs", bar(along(side(rear, sx), 10, 0, seam), [25, 31, 33], [26, 32, 34], L.legs, { round: 0.22 }));
    add(null, bar(along(side(rear, sx), 6, seam, 1), [33, 32], [34, 31], frame, { round: 0.22 }));
  }
  const yAt = (z: number) => lerp(-208, -228, (z - 592) / 248);
  const baluster = (x0: number, x1: number, z0: number, z1: number, k: number) => {
    const at = (x: number, z: number) => F.at(x, yAt(z), z);
    const st: [number, number][] = [[0, 9], [0.06, 9], [0.08, 7], [0.1, 10], [0.12, 7], [0.2, 9], [0.3, 11], [0.36, 8], [0.38, 11], [0.4, 8], [0.425, 11], [0.45, 8], [0.475, 11], [0.5, 8], [0.56, 12], [0.64, 10.5], [0.68, 7.5], [0.7, 10.5], [0.725, 7.5], [0.75, 10], [0.775, 7], [0.93, 9], [0.95, 7.5], [0.97, 10.5], [1, 9]];
    return turnedRod(at(x0, z0), at(x1, z1), st.map(([u, r]) => [u, r * k] as const), frame, lite ? 6 : 8);
  };
  for (const sx of SIDES) add(null, baluster(sx * 173, sx * 191, 588, 848, 1.5));
  for (const k of [-1.5, -0.5, 0.5, 1.5]) add(null, baluster(k * 57, k * 77, 566, 850, 0.92));
  // The lower rail: straight under, a rise at each baluster's foot.
  const n = lite ? 36 : 72;
  const xs = Array.from({ length: n + 1 }, (_, i) => (i / n) * 2 - 1);
  const wave = (x: number, of: readonly number[], wide: number) => Math.max(...of.map((c) => Math.max(0, 1 - Math.abs(x - c) / wide)));
  const rail = xs.map((u) => {
    const x = u * 164;
    const top = 556 + 12 * wave(x, [-85.5, -28.5, 28.5, 85.5], 17) ** 0.6 + 26 * Math.max(0, (Math.abs(x) - 128) / 36) ** 0.7;
    return { x, lo: 523, top };
  });
  const plate = (list: { x: number; lo: number; top: number }[], t: number) => bandAlong(list.map((q) => F.at(q.x, yAt((q.lo + q.top) / 2), (q.lo + q.top) / 2)), (k) => barSection(F.z(list[k].top) - F.z(list[k].lo), t, 0.3, 1), frame, { caps: true });
  add(null, plate(rail, 24));
  const crest = xs.map((u) => {
    const x = u * 202;
    const a = Math.abs(x);
    const end = Math.max(0, (a - 179) / 23);
    const swell = a < 62 ? 910 + 10 * Math.cos((a / 62) * (Math.PI / 2)) ** 1.5 : a < 190 ? 910 + 4 * Math.sin(((a - 62) / 110) * Math.PI) : 905;
    // Round arches between the balusters' heads, and a deep one to each post.
    const arch5 = 868 - 22 * (Math.abs(((a + 38.5) % 77) - 38.5) / 38.5) ** 3.2;
    const foot = a > 154 ? 868 - 36 * Math.min(1, (a - 154) / 26) ** 2.4 : arch5;
    return { x, lo: foot + 5 * end ** 6, top: swell - 12 * end ** 4 };
  });
  add(null, plate(crest, 30));
  const rung: [number, number][] = [[0, 8], [0.16, 9], [0.18, 7], [0.2, 10.5], [0.23, 7], [0.26, 10.5], [0.3, 7.5], [0.46, 11.5], [0.48, 8], [0.5, 12], [0.52, 8], [0.54, 11.5], [0.7, 7.5], [0.74, 10.5], [0.77, 7], [0.8, 10.5], [0.82, 7], [0.84, 9], [1, 8]];
  add(null, turnedRod(F.at(-180, 170, 322), F.at(180, 170, 322), rung, frame, 8));
  for (const sx of SIDES) add(null, turnedRod(F.at(sx * 181, 168, 298), F.at(sx * 169, -192, 282), rung, frame, 8));
  // The apron the seat is stuffed over.
  const seat: SeatShape = { wf: 404, wb: 336, yf: 206, yb: -184, bow: 20, belly: 6, rf: 46, rb: 14, notch: [22, 20] };
  add("seat", board(seatOutline(F, seat), F.z(under), F.z(440) - F.z(under), K.pan, 6, lite));
  if (L.cushion) {
    const line = seatOutline(F, { ...seat, wf: 442, wb: 326, yf: 220, yb: -176, rf: 60, rb: 26, notch: undefined });
    add("cushion", pad(line, F.z(438), 31, 23, L.cushion.material, { edge: 20, tuck: 4 }));
    if (!lite) add("cushion", welt(inset(line, -1), F.z(438) + 7, 3, L.cushion.material));
  }
}

// ── bentwood: sabre legs, a round-fronted seat, an arch under each of its sides ──

interface Bent {
  F: Frame;
  rear: Vec3[];
  seam: number;
}
/** The base of the bentwood chairs. `top` is the seat's top, `thick` its rim. */
function bentBase(K: Kit, size: Size, o: { front: readonly (readonly [number, number, number])[]; rear: readonly (readonly [number, number, number])[]; seat?: SeatShape; round?: [number, number]; thick: number; top: number; r?: number; woven?: boolean }): Bent {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, size);
  const r = o.r ?? 15;
  const front = o.front.map(([x, y, z]) => F.at(x, y, z));
  const rear = o.rear.map(([x, y, z]) => F.at(x, y, z));
  const under = o.top - o.thick;
  const seam = uAtZ(rear, F.z(under + 4));
  for (const sx of SIDES) {
    add("legs", rodAlong(side(front, sx), L.legs, { r: [r * 0.92, r, r * 1.02], lite, steps: 10, sides: lite ? 7 : 10 }));
    add("legs", rodAlong(side(rear, sx), L.legs, { r: [r * 0.92, r, r * 1.02], to: seam, lite, steps: 10, sides: lite ? 7 : 10 }));
  }
  const foot = (pts: readonly Vec3[], sx: number, z: number) => atZ(side(pts, sx), F.z(z));
  const at = F.z(under) - 9;
  const brace = (a: Vec3, b: Vec3) => arch(a, b, at, 10, L.frame, r + 7, lite);
  add(null, brace(foot(front, -1, 232), foot(front, 1, 232)), brace(foot(rear, -1, 250), foot(rear, 1, 250)), ...SIDES.map((sx) => brace(foot(front, sx, 240), foot(rear, sx, 240))));
  const line = o.round ? Array.from({ length: 44 }, (_, i): Point => ({ x: F.x(o.round![0] * Math.cos((i / 44) * Math.PI * 2)), y: F.y(o.round![1] + o.round![0] * Math.sin((i / 44) * Math.PI * 2)) })) : seatOutline(F, o.seat!);
  const thick = F.z(o.top) - F.z(under);
  if (!o.woven) {
    add("seat", board(line, F.z(under), thick, K.pan, 9, lite));
    // The line turned into its top.
    if (!lite) add("seat", welt(inset(line, 26), F.z(o.top) - 0.6, 1.6, L.frame, true));
    return { F, rear, seam };
  }
  add(null, board(line, F.z(under), thick, L.frame, 9, lite));
  // The woven middle, drawn tight over the frame and swelling.
  add("seat", pad(inset(line, 36), F.z(o.top) - 3, 5, 15, L.seat, { edge: 4, under: false }));
  return { F, rear, seam };
}
/** A dark bolt's head, looking along ±y. */
const bolt = (at: Vec3, y: number, r = 5): Part => ({ shape: "cylinder", rTop: r, rBottom: r, h: 3, at: vec3(at.x, at.y + y - 1.5, at.z), tiltDeg: 90, segments: 10, material: matte("#2b211a") });
const BENT_SEAT: SeatShape = { wf: 402, wb: 306, yf: 212, yb: -172, bow: 44, belly: 20, rf: 118, rb: 54 };

function nairobi(K: Kit) {
  const { L, add, lite } = K;
  const { F, rear, seam } = bentBase(K, [446, 474, 900, 435, -29], {
    front: [[194, 188, 0], [176, 178, 70], [154, 162, 190], [141, 152, 405]],
    rear: [[204, -226, 0], [182, -205, 80], [156, -180, 210], [143, -168, 340], [141, -170, 440], [146, -181, 520], [156, -190, 590]],
    seat: BENT_SEAT,
    top: 435,
    thick: 36,
    woven: true,
  });
  const yAt = (z: number) => F.y(-176 - ((z - K.seatZ) / Math.max(1, K.h - K.seatZ)) * 62);
  // The flat oval, and its two feet run down into the legs.
  const [rx, band] = [F.x(192), 44];
  const [lo, hi] = [F.z(458), F.z(900)];
  const [cz, rz] = [(lo + hi) / 2, (hi - lo) / 2];
  add(null, bandAlong(ringPoints(rx - band / 2, rz - band / 2, cz, yAt, lite ? 32 : 48), () => barSection(band, 27, 0.22, 2), L.frame, { closed: true }));
  for (const sx of SIDES) add(null, bar([...along(side(rear, sx), 8, seam - 0.02, 1), ...[[166, 636], [170, 690]].map(([x, z]) => vec3(F.x(sx * x), yAt(F.z(z)), F.z(z)))], [31, 32, 37, 41, 38], [31, 29, 27, 25, 22], L.frame, { round: 0.4, n: 3 }));
  const [ix, iz] = [rx - band + 3, rz - band + 3];
  const z = (v: number) => cz - iz + 2 * iz * v;
  add("backPanel", web((v) => Math.max(0.5, ix * Math.sqrt(1 - (2 * v - 1) ** 2)), (x, v) => vec3(x, yAt(z(v)), z(v)), K.panel, 28, 2));
  // The cane's bead round it.
  if (!lite) add(null, welt3(ringPoints(ix - 1, iz - 1, cz, (q) => yAt(q) + 6, 44), 3.4, L.frame));
}

/** A curved crest rail with round ends, `half` long each way, sagging `sag` at its middle. */
function crest(F: Frame, half: number, z: number, y: number, tall: number, thick: number, sag: number, hug: number, mat: MaterialRef, lite: boolean): Part {
  const n = lite ? 14 : 22;
  const end = tall / 2;
  const xs = [-half, -half + end * 0.04, -half + end * 0.14, -half + end * 0.35, -half + end * 0.66, ...Array.from({ length: n - 1 }, (_, i) => lerp(-half + end, half - end, i / (n - 2))), half - end * 0.66, half - end * 0.35, half - end * 0.14, half - end * 0.04, half];
  const tallAt = (x: number) => {
    const e = Math.max(0, (Math.abs(x) - (half - end)) / end);
    return tall * Math.max(0.16, Math.sqrt(Math.max(0, 1 - e * e)));
  };
  return bandAlong(xs.map((x) => F.at(x, y + hug * (x / half) ** 2, z - sag * (1 - (x / half) ** 2))), (k) => barSection(tallAt(xs[k]), thick, 0.42, 3), mat);
}

function safari(K: Kit) {
  const { L, add, lite } = K;
  const { F, rear, seam } = bentBase(K, [484, 480, 920, 440, -33], {
    front: [[192, 184, 0], [180, 172, 90], [166, 158, 210], [155, 148, 410]],
    rear: [[224, -214, 0], [204, -198, 100], [184, -182, 230], [170, -172, 380], [167, -176, 460], [172, -186, 620], [184, -204, 780], [198, -226, 914]],
    seat: { ...BENT_SEAT, wf: 424, wb: 326, yf: 208, yb: -176 },
    top: 448,
    thick: 36,
    woven: true,
  });
  for (const sx of SIDES) add(null, rodAlong(side(rear, sx), L.frame, { r: [15, 14.5, 14], from: seam, lite, steps: 9, sides: lite ? 7 : 10 }));
  const top = atZ(rear, F.z(886));
  add(null, crest(F, 241, 890, -246, 54, 26, 8, 30, L.frame, lite));
  if (!lite) for (const sx of SIDES) add(null, bolt(vec3(sx * top.x, top.y, F.z(892)), 14));
  // The cord: wound round both posts, and woven between them — three strands together each way.
  const cord = K.panel;
  const on = (u: number, z: number, out = 0): Vec3 => {
    const p = atZ(rear, F.z(z));
    return vec3(p.x * u, p.y - 16 * (1 - u * u) + out, p.z);
  };
  const wound = (sx: number) => {
    const n = lite ? 10 : 26;
    const us = Array.from({ length: n * 2 + 1 }, (_, i) => i / (n * 2));
    return turnedAlong(us.map((u) => on(sx, lerp(654, 868, u))), us.map((_, i) => 18 + (i % 2 ? 1.5 : -1)), cord, lite ? 6 : 8);
  };
  add("backPanel", wound(-1), wound(1));
  const flat = (pts: Vec3[], across: number) => bar(pts, across, 7, cord, { round: 0.5, n: 1 });
  const cols = 12;
  const rows = 7;
  const reach = 0.86;
  for (let c = 0; c < cols; c++) {
    const u = lerp(-reach, reach, c / (cols - 1));
    add("backPanel", flat(Array.from({ length: rows + 2 }, (_, j) => on(u * (1 - 0.0 * j), lerp(626 + 14 * u * u, 872 - 4 * (1 - u * u), j / (rows + 1)), (j + c) % 2 ? 4 : -4)), 17));
  }
  for (let j = 0; j < rows; j++) {
    const z = lerp(672, 846, j / (rows - 1));
    add("backPanel", flat(Array.from({ length: cols + 2 }, (_, c) => on(lerp(-1, 1, c / (cols + 1)), z, (j + c) % 2 ? 4 : -4)), 15));
  }
  // Packed close along its foot.
  add("backPanel", bar(Array.from({ length: 13 }, (_, i) => on(lerp(-1, 1, i / 12), 640 + 10 * (i / 6 - 1) ** 2)), 34, 13, cord, { round: 0.5 }));
}

function crossLight(K: Kit) {
  const { L, add, lite } = K;
  const { F, rear, seam } = bentBase(K, [506, 486, 890, 448, -30], {
    front: [[198, 194, 0], [184, 182, 80], [168, 165, 200], [155, 152, 410]],
    rear: [[208, -214, 0], [194, -198, 90], [178, -182, 220], [171, -173, 370], [171, -176, 460], [177, -190, 610], [192, -212, 760], [210, -232, 884]],
    seat: { ...BENT_SEAT, wf: 424, wb: 326, yf: 210, yb: -176 },
    top: 448,
    thick: 36,
    woven: true,
  });
  for (const sx of SIDES) add(null, bar(along(side(rear, sx), 10, seam, 1), [30, 28, 29], [28, 24, 22], L.frame, { round: 0.34 }));
  add(null, crest(F, 253, 854, -268, 66, 27, 2, 50, L.frame, lite));
  // Two long slats, from behind the crest's ends down across each other to the seat's back corners.
  for (const sx of SIDES) {
    const slat = [F.at(sx * 232, -240, 866), F.at(sx * 124, -262, 742), F.at(0, -252 - (sx > 0 ? 9 : 0), 598), F.at(-sx * 104, -208, 508), F.at(-sx * 162, -138, 444)];
    add(null, bar(along(slat, lite ? 8 : 12), [30, 32, 32, 30], 9, L.frame, { round: 0.3, n: 1 }));
    if (!lite) add(null, bolt(F.at(sx * 222, -226, 852), 1, 7), bolt(F.at(sx * 222, -266, 852), 1, 7));
  }
  if (!lite) add(null, bolt(F.at(0, -240, 598), 0), bolt(F.at(0, -264, 598), 0));
}

/** The café chair: a wide hoop and a narrow one inside it, both drawn in at the seat. */
function australian(K: Kit) {
  const { L, add, lite } = K;
  const { F, seam, rear } = bentBase(K, [420, 480, 890, 437, -17], {
    front: [[187, 176, 0], [168, 162, 110], [150, 148, 250], [143, 142, 407]],
    rear: [[202, -226, 0], [180, -200, 110], [158, -176, 250], [146, -163, 380], [146, -163, 460], [151, -174, 540], [163, -192, 640], [174, -210, 730]],
    round: [204, 19],
    top: 437,
    thick: 30,
    r: 13.5,
  });
  const hoop = [...along(rear, 8, seam, 1), ...[[175, -217, 768], [166, -226, 806], [144, -235, 838], [106, -242, 862], [56, -246, 875]].map(([x, y, z]) => F.at(x, y, z))];
  const loop = (half: readonly Vec3[], top: Vec3): Vec3[] => [...half, top, ...[...half].reverse().map((p) => vec3(-p.x, p.y, p.z))];
  add(null, rodAlong(loop(hoop, F.at(0, -247, 877)), L.frame, { r: 13, lite, steps: lite ? 34 : 52, sides: lite ? 7 : 10 }));
  const inner = [[54, -182, 420], [56, -184, 470], [62, -190, 540], [76, -204, 630], [92, -220, 710], [98, -230, 760], [92, -236, 800], [72, -241, 831], [38, -244, 848]].map(([x, y, z]) => F.at(x, y, z));
  add(null, rodAlong(loop(inner, F.at(0, -245, 852)), L.frame, { r: 11.5, lite, steps: lite ? 30 : 44, sides: lite ? 7 : 9 }));
}

// ── upholstered on metal ──

function vegas(K: Kit) {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, [460, 480, 900, 480, -30]);
  const rear = [F.at(164, -224, 0), F.at(158, -208, 200), F.at(157, -204, 430), F.at(160, -216, 560), F.at(165, -242, 748), F.at(167, -252, 800)];
  const seam = uAtZ(rear, F.z(430));
  const r = 12;
  for (const sx of SIDES) {
    add("legs", rodAlong([F.at(sx * 191, 184, 0), F.at(sx * 190, 176, 432)], L.legs, { r: [8.5, 13], roundStart: true, sides: 12 }));
    add("legs", rodAlong(side(rear, sx), L.legs, { r: [8.5, 11, 12.5], to: seam, roundStart: true, steps: 8, sides: 12 }));
    if (!lite) for (const foot of [F.at(sx * 191, 184, 0), side(rear, sx)[0]]) add("legs", cyl(8.9, 9, foot, matte("#1a1918"), 8.9, 12));
    add(null, rodAlong(side(rear, sx), L.frame, { r: [12.5, 12, 11.5], from: seam, steps: 7, sides: 12, rings: [uAtZ(rear, F.z(752))], half: 5 }));
    const ball = F.at(sx * 167, -256, 806);
    add(null, sphere(r, ball, L.frame));
    // The three leaves that hold the pad.
    if (!lite) for (const [dx, dz, turn] of [[0, 30, 0], [-28, 4, 62], [28, 4, -62]] as const) add(null, leaf(vec3(ball.x + dx, F.y(-228) - 33 + 56 * (Math.abs(ball.x + dx) / F.x(231)) ** 2, ball.z + dz), 14, 25, turn, L.frame));
  }
  const rail = (a: Vec3, b: Vec3) => bar([a, b], 26, 14, L.frame, { round: 0.15, n: 1, ...(a.y === b.y ? {} : { front: vec3(1, 0, 0) }) });
  add(null, rail(F.at(-157, -204, 420), F.at(157, -204, 420)), ...SIDES.map((sx) => rail(F.at(sx * 189, 172, 424), F.at(sx * 158, -202, 420))));
  // The cross and its rosette.
  for (const sx of SIDES) add(null, rodAlong([F.at(sx * 160, -242, 768), F.at(-sx * 148, -206, 436)], L.frame, { r: 4.2, sides: 7 }));
  const rose = F.at(0, -226, 608);
  add(null, { shape: "sphere", r: 9, at: vec3(rose.x, rose.y + 5, rose.z), segments: 10, material: L.frame });
  for (let i = 0; i < 8; i++) add(null, sphere(6.5, vec3(rose.x + 13 * Math.cos((i * Math.PI) / 4), rose.y + 1, rose.z + 13 * Math.sin((i * Math.PI) / 4)), L.frame));
  const cloth = L.cushion?.material ?? L.seat;
  const key: PartKey = L.cushion ? "cushion" : "seat";
  const line = seatOutline(F, { wf: 448, wb: 372, yf: 208, yb: -192, bow: 14, belly: 8, rf: 62, rb: 44 });
  add("seat", board(inset(line, 26), F.z(436), 9, L.cushion ? K.pan : L.seat, 3));
  add(key, pad(line, F.z(443), 42, 48, cloth, { edge: 43, tuck: 10 }));
  add(L.cushion?.back ? "cushion" : "back", backPad(F.x(462), F.z(900) - F.z(764), 46, 44, 56, 12, F.at(0, -228, 764), L.cushion?.back ? cloth : L.back, { lite, full: 0.5 }));
}
/** A leaf-shaped plate standing up, turned `turn` in its own plane. */
function leaf(at: Vec3, rx: number, rz: number, turn: number, mat: MaterialRef): Part {
  const q = rad(turn);
  const ring = (k: number, y: number) =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const [x, z] = [k * rx * Math.sin(a) * Math.abs(Math.sin(a)) ** 0.4, k * rz * Math.cos(a)];
      return vec3(at.x + x * Math.cos(q) - z * Math.sin(q), at.y + y, at.z + x * Math.sin(q) + z * Math.cos(q));
    });
  return { shape: "sheet", closed: true, rows: [ring(0.05, -1.5), ring(1, -1.5), ring(1, 1.5), ring(0.05, 1.5)], at: vec3(0, 0, 0), material: mat };
}

/** A drum of a seat and a bolster of a back on four round legs. */
function belmond(K: Kit) {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, [516, 526, 800, 450, -26]);
  for (const sx of SIDES) {
    const [foot, top] = [F.at(sx * 202, 201, 0), F.at(sx * 202, 201, 430)];
    add("legs", rodAlong([foot, top], L.legs, { r: 11.5, roundEnd: true, sides: 12 }));
    add("legs", rodAlong([F.at(sx * 133, -232, 0), F.at(sx * 133, -232, 405)], L.legs, { r: 11.5, sides: 12 }));
    add(null, rodAlong([F.at(sx * 133, -232, 404), F.at(sx * 130, -238, 700)], L.frame, { r: 11.5, sides: 12 }));
    if (!lite) for (const at of [foot, F.at(sx * 133, -232, 0)]) add("legs", cyl(11.9, 7, at, matte("#e9eaea"), 11.9, 12));
    // The arm that carries the seat, and its web.
    const inY = F.at(sx * 120, 120, 380);
    add(null, bar([F.at(sx * 200, 199, 382), inY], [34, 18], 10, L.frame, { round: 0.1, n: 1, front: vec3(1, -1, 0) }), bar([F.at(sx * 133, -226, 384), F.at(sx * 110, -150, 384)], [26, 16], 10, L.frame, { round: 0.1, n: 1, front: vec3(1, 0, 0) }));
  }
  const line = Array.from({ length: 48 }, (_, i): Point => ({ x: F.x(257 * Math.cos((i / 48) * Math.PI * 2)), y: F.y(12 + 226 * Math.sin((i / 48) * Math.PI * 2)) }));
  add("seat", pad(line, F.z(390), F.z(450) - F.z(390), L.seat.pattern?.kind === "boucle" ? 22 : 11, L.seat, { edge: 24, tuck: 2 }));
  if (!lite) add("seat", welt(inset(line, 2), F.z(450) - 15, 2, L.seat));
  const tall = F.z(798) - F.z(618);
  add("back", backPad(F.x(516), tall, 74, tall * 0.41, 34, 10, F.at(0, -222, 618), L.back, { lite, full: 0.62 }));
}

/** A wide stuffed seat on a boxed oak frame, a roll of a back on two boards. */
function madonna(K: Kit) {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, [488, 560, 800, 440, -40]);
  for (const sx of SIDES) {
    add("legs", bar([F.at(sx * 205, 218, 0), F.at(sx * 208, 212, 260), F.at(sx * 210, 208, 400)], [30, 42, 45], [30, 42, 45], L.legs, { round: 0.2 }));
    // Each board is one piece from the floor to the roll.
    const z = [0, 394, 700];
    const y = [-262, -226, -236];
    const at = (i: number) => F.at(sx * 64, y[i], z[i]);
    add("legs", bar(along([at(0), at(1)], 1), 86, 30, L.legs, { round: 0.12 }));
    add(null, bar(along([at(1), at(2)], 1), 86, 30, L.frame, { round: 0.12 }));
    add(null, bar([F.at(sx * 212, 206, 364), F.at(sx * 200, -196, 364)], 70, 26, L.frame, { round: 0.1, n: 1, front: vec3(1, 0, 0) }));
  }
  add(null, bar([F.at(-210, 212, 364), F.at(210, 212, 364)], 70, 28, L.frame, { round: 0.1, n: 1 }), bar([F.at(-200, -196, 364), F.at(200, -196, 364)], 70, 26, L.frame, { round: 0.1, n: 1 }));
  const line = seatOutline(F, { wf: 480, wb: 440, yf: 238, yb: -206, bow: 6, belly: 4, rf: 52, rb: 60 });
  add("seat", pad(line, F.z(398), F.z(440) - F.z(398), 48, L.seat, { edge: 41, tuck: 8 }));
  // The roll: a cylinder with soft ends, lying across the boards.
  const [half, r] = [F.x(217), (F.z(800) - F.z(652)) / 2];
  const mid = F.at(0, -214, 726);
  const ends = [[0, 0.002], [0, 0.6], [6, 0.82], [16, 0.94], [32, 1], [60, 1.01]] as const;
  const st = [...ends.map(([x, k]) => [-half + x, k] as const), ...[...ends].reverse().map(([x, k]) => [half - x, k] as const)];
  const n = lite ? 16 : 26;
  add("back", { shape: "sheet", closed: true, facing: "front", rows: st.map(([x, k]) => Array.from({ length: n }, (_, i) => vec3(mid.x + x, mid.y + r * 0.92 * k * Math.cos((i / n) * Math.PI * 2), mid.z + r * k * Math.sin((i / n) * Math.PI * 2)))), at: vec3(0, 0, 0), material: L.back });
}

// ── wishbone ──

function viking(K: Kit) {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, [574, 558, 760, 440, -58]);
  const S = lite ? 8 : 12;
  const rear = [F.at(194, -222, 0), F.at(188, -205, 220), F.at(184, -192, 420), F.at(182, -194, 530), F.at(194, -178, 602), F.at(224, -146, 656), F.at(260, -114, 700)];
  const seam = uAtZ(rear, F.z(430));
  for (const sx of SIDES) {
    add("legs", rodAlong([F.at(sx * 212, 202, 0), F.at(sx * 210, 189, 461)], L.legs, { r: [16, 19, 20], steps: 2, sides: S }));
    add("legs", rodAlong(side(rear, sx), L.legs, { r: [15.5, 19, 20], to: seam, steps: 7, sides: S }));
    add(null, rodAlong(side(rear, sx), L.frame, { r: [20, 19, 17.5, 15], from: seam, steps: 10, sides: S }));
    add(null, bar([F.at(sx * 210, 189, 300), F.at(sx * 188, -200, 322)], 36, 19, L.frame, { round: 0.25, front: vec3(1, 0, 0) }));
  }
  add(null, bar([F.at(-210, 190, 334), F.at(210, 190, 334)], 36, 19, L.frame, { round: 0.25 }), bar([F.at(-187, -203, 292), F.at(187, -203, 292)], 32, 18, L.frame, { round: 0.25 }));
  // One bent bow, its arms reaching forward over the seat: broad at the back, round at its ends.
  const half = [F.at(0, -322, 741), F.at(74, -315, 740), F.at(146, -288, 736), F.at(208, -240, 727), F.at(254, -168, 714), F.at(274, -84, 703), F.at(279, -6, 696), F.at(276, 34, 692)];
  const bow = along([...half.slice(1).reverse().map((p) => vec3(-p.x, p.y, p.z)), ...half], lite ? 30 : 48);
  const m = bow.length - 1;
  add(null, bandAlong(bow, (k) => {
    const e = Math.min(k, m - k);
    const tip = e === 0 ? 0.45 : e === 1 ? 0.9 : 1;
    const back = Math.sin((k / m) * Math.PI) ** 3;
    return barSection(lerp(27, 31, back) * tip, lerp(27, 21, back) * tip, 0.5, 3);
  }, L.frame, { front: (k) => vec3(-bow[k].x, -60 - bow[k].y, 0) }));
  // The Y: one board, split by a slot with a round foot.
  const ySplat = (z: number) => lerp(-200, -312, (z - 428) / 310);
  const stem = [428, 480, 530, 580].map((z) => F.at(0, ySplat(z), z));
  add(null, bar(stem, [52, 58, 68, 80], 11, L.frame, { round: 0.3, n: 1 }));
  for (const sx of SIDES) add(null, bar([578, 620, 680, 738].map((z, i) => F.at(sx * [25, 29, 37, 46][i], ySplat(z), z)), [31, 29, 27, 26], 11, L.frame, { round: 0.3, n: 1 }));
  // The seat: cord wound over four rails, its four fields meeting along the envelope's folds.
  const [yf, yb, xf, xb, top] = [206, -204, 228, 190, 440];
  const roll = (a: Vec3, b: Vec3, r: number) => rodAlong([a, b], L.seat, { r, sides: lite ? 8 : 12 });
  const rr = 15;
  add("seat", roll(F.at(-xf + 36, yf - 4, top - rr), F.at(xf - 36, yf - 4, top - rr), rr), roll(F.at(-xb + 24, yb + 8, top - rr), F.at(xb - 24, yb + 8, top - rr), rr), ...SIDES.map((sx) => roll(F.at(sx * (xf - 12), yf - 34, top - rr), F.at(sx * (xb - 2), yb + 28, top - rr), rr)));
  const c = [F.at(-xf + 12, yf - 4, top), F.at(xf - 12, yf - 4, top), F.at(xb - 2, yb + 8, top), F.at(-xb + 2, yb + 8, top)];
  const [e1, e2] = [F.at(0, 32, top - 7), F.at(0, -26, top - 7)];
  const field = (a: Vec3, b: Vec3, p: Vec3, q: Vec3): Part => ({ shape: "sheet", rows: Array.from({ length: 5 }, (_, j) => Array.from({ length: 5 }, (_, i) => lerp3(lerp3(a, b, i / 4), lerp3(p, q, i / 4), j / 4))), at: vec3(0, 0, 0), material: L.seat });
  add("seat", field(c[0], c[1], e1, e1), field(c[2], c[3], e2, e2), field(c[1], c[2], e1, e2), field(c[3], c[0], e2, e1));
  for (const [i, e] of [[0, e1], [1, e1], [2, e2], [3, e2]] as const) add("seat", rodAlong([c[i], e], L.seat, { r: 2.6, sides: 6 }));
  add("seat", board([c[0], c[1], c[2], c[3]].map((p) => ({ x: p.x * 0.97, y: p.y })), F.z(top) - 27, 12, L.seat, 2));
}

// ── iron ──

function romeo(K: Kit) {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, [404, 462, 880, 465, -27]);
  const S = lite ? 6 : 8;
  const iron = (pts: readonly Vec3[], r: number, steps: number) => rodAlong(pts, L.frame, { r, steps, sides: S, lite });
  const front = [F.at(182, 188, 0), F.at(178, 184, 60), F.at(164, 172, 150), F.at(157, 166, 215), F.at(150, 160, 320), F.at(147, 156, 418)];
  const rear = [F.at(170, -190, 0), F.at(167, -187, 60), F.at(154, -174, 150), F.at(148, -168, 215), F.at(142, -160, 320), F.at(140, -158, 424)];
  for (const pts of [front, rear])
    for (const sx of SIDES) {
      // Two rods side by side, bound near their top, on a flat ball of a foot.
      const p = side(pts, sx);
      for (const o of [-5.5, 5.5]) add(o < 0 ? "legs" : null, rodAlong(p.map((q) => vec3(q.x + o * 0.7, q.y - o * 0.7 * sx, q.z)), L.legs, { r: 5.8, steps: 8, sides: S, lite }));
      add("legs", lathe([{ r: 0, z: 0 }, { r: 10, z: 0 }, { r: 14, z: 5 }, { r: 13, z: 11 }, { r: 8, z: 14 }, { r: 0, z: 15 }], vec3(p[0].x, p[0].y, 0), L.legs));
      add(null, rodAlong([atZ(p, F.z(352)), atZ(p, F.z(370))], L.frame, { r: 10.5, sides: 10 }));
    }
  // From each leg a rod bends over under the seat to the next.
  const brace = (a: Vec3, b: Vec3) => {
    const z = [F.z(366), F.z(404), F.z(416)];
    return iron([vec3(a.x, a.y, z[0]), lerp3(vec3(a.x, a.y, z[1]), vec3(b.x, b.y, z[1]), 0.025), lerp3(vec3(a.x, a.y, z[2]), vec3(b.x, b.y, z[2]), 0.12), lerp3(vec3(a.x, a.y, z[2]), vec3(b.x, b.y, z[2]), 0.88), lerp3(vec3(a.x, a.y, z[1]), vec3(b.x, b.y, z[1]), 0.975), vec3(b.x, b.y, z[0])], 5, 20);
  };
  const [fl, fr, rl, rr] = [side(front, -1)[4], front[4], side(rear, -1)[4], rear[4]];
  add(null, brace(fl, fr), brace(rl, rr), brace(fl, rl), brace(fr, rr));
  const ring = (r: number) => Array.from({ length: 44 }, (_, i): Point => ({ x: F.x(r * Math.cos((i / 44) * Math.PI * 2)), y: F.y(4 + r * Math.sin((i / 44) * Math.PI * 2)) }));
  add(null, welt(ring(184), F.z(427), 7, L.frame, lite));
  // The hoop, narrow at the seat, and the heart inside it: one rod a side, rolled into a spiral.
  const y = (z: number) => lerp(-182, -250, (z - 420) / 460);
  const P = (x: number, z: number) => F.at(x, y(z), z);
  const halfHoop = [[134, 412], [138, 470], [152, 560], [168, 645], [173, 710], [166, 766], [142, 818], [102, 854], [52, 870]].map(([x, z]) => P(x, z));
  add(null, iron([...halfHoop, P(0, 874), ...[...halfHoop].reverse().map((p) => vec3(-p.x, p.y, p.z))], 7.5, lite ? 36 : 56));
  for (const sx of SIDES) {
    const heart = [[4, 420], [5, 500], [20, 545], [58, 604], [104, 668], [130, 726], [132, 776], [110, 820], [74, 838], [38, 826], [14, 798], [7, 768], [16, 742], [38, 730], [58, 742], [61, 764], [50, 779], [41, 772], [44, 764]];
    add(null, iron(heart.map(([x, z]) => P(sx * x, z)), 4.3, lite ? 44 : 76));
  }
  add(null, rodAlong([P(0, 492), P(0, 512)], L.frame, { r: 9, sides: 8 }), rodAlong([P(0, 776), P(0, 790)], L.frame, { r: 8, sides: 8 }));
  const seat = ring(198);
  add("seat", board(ring(182), F.z(426), 8, L.cushion ? K.pan : L.seat, 2));
  add(L.cushion ? "cushion" : "seat", drum(F.x(198), vec3(0, F.y(4), F.z(433)), 30, 13, L.cushion?.material ?? L.seat, { edge: 16, tuck: 2 }));
  if (!lite) add(L.cushion ? "cushion" : "seat", welt(inset(seat, 1), F.z(433) + 8, 2.4, L.cushion?.material ?? L.seat));
}

/** A welted drum and a welted disc between two iron posts with ball ends. */
function saintTropez(K: Kit) {
  const { L, D, add, lite } = K;
  const isBar = K.seatZ > 600;
  const M = isBar
    ? { size: [424, 430, 1050, 710, -18] as Size, f0: [204, 184], f1: [152, 138], r0: [165, -200], r1: [148, -176], top: [148, -222, 1034], disc: [144, 763, 1050], yd: [-186, -214], seat: [188, 26], thick: 52, ring: 642, hook: 800, flare: 0 }
    : { size: [448, 498, 840, 440, -22] as Size, f0: [174, 182], f1: [140, 142], r0: [177, -232], r1: [166, -182], top: [172, -258, 824], disc: [163, 530, 840], yd: [-208, -240], seat: [203, 22], thick: 66, ring: 366, hook: 572, flare: 4 };
  const F = frameOf(K.w, K.d, K.h, K.seatZ, M.size);
  const S = lite ? 7 : 9;
  const r = 7;
  const ball = (at: Vec3, mat: MaterialRef) => sphere(11, at, mat);
  const post = [F.at(M.r1[0], M.r1[1], M.ring), F.at(M.r1[0], M.r1[1] - 12, lerp(M.ring, M.top[2], 0.3)), F.at(M.r1[0] - 2, lerp(M.r1[1], M.top[1], 0.72), lerp(M.ring, M.top[2], 0.74)), F.at(M.top[0] - 2, M.top[1] + 6, M.top[2] - 46), F.at(M.top[0] + M.flare, M.top[1], M.top[2] - 4)];
  for (const sx of SIDES) {
    const legs = [[F.at(sx * M.f0[0], M.f0[1], 11), F.at(sx * M.f1[0], M.f1[1], M.ring)], [F.at(sx * M.r0[0], M.r0[1], 11), F.at(sx * M.r1[0], M.r1[1], M.ring)]];
    for (const [a, b] of legs) add("legs", rodAlong([vec3(a.x, a.y, 11), b], L.legs, { r, sides: S }), ball(vec3(a.x, a.y, 11), L.legs));
    add(null, rodAlong(side(post, sx), L.frame, { r: 6.5, steps: 12, sides: S }), ball(side(post, sx)[4], L.frame));
  }
  const circle = (q: number, n = 48) => Array.from({ length: n }, (_, i): Point => ({ x: F.x(q * Math.cos((i / n) * Math.PI * 2)), y: F.y(M.seat[1]) + F.x(q * Math.sin((i / n) * Math.PI * 2)) }));
  add(null, welt(circle(M.seat[0] - 7), F.z(M.ring) + 3, 7.5, L.frame, lite));
  // The drum, welted at both its edges.
  // Its welts are cream cord on every cover but the white one, where they are black (the eight photographs).
  const striped = L.seat.pattern?.kind === "stripes";
  const pale = [1, 3, 5].every((i) => parseInt(L.seat.colour.slice(i, i + 2), 16) > 232);
  const pipe = D.piping === "self" && !striped ? L.seat : pale && !striped ? L.frame : matte("#efebe0");
  const seat = circle(M.seat[0]);
  const low = F.z(M.ring) + 9;
  const high = F.z(isBar ? 696 : 440);
  add("seat", drum(F.x(M.seat[0]), vec3(0, F.y(M.seat[1]), low), high - low, L.seat.pattern ? 0 : 9, L.seat, { edge: 8 }));
  add(null, welt(inset(seat, 2), high - 5, 3, pipe), welt(inset(seat, 2), low + 4, 3, pipe));
  // The disc: two swollen faces and its two welts.
  const [lo, hi] = [F.z(M.disc[1]), F.z(M.disc[2])];
  const [cz, rz, rx] = [(lo + hi) / 2, (hi - lo) / 2, F.x(M.disc[0])];
  const yAt = (z: number) => lerp(F.y(M.yd[0]), F.y(M.yd[1]), (z - lo) / (hi - lo));
  const t = 21;
  const loop = (k: number, out: number, n = 44) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const z = cz + (rz - 3) * k * Math.sin(a);
    return vec3((rx - 3) * k * Math.cos(a), yAt(z) + out, z);
  });
  const rows = [loop(0.002, -t - 6), loop(0.6, -t - 4), loop(0.93, -t), loop(1, -t + 5), loop(1, t - 5), loop(0.93, t), loop(0.6, t + 4), loop(0.002, t + 6)];
  // A cloth "around" the back runs top to bottom, as it did on the rolled pads the saved rows were made on.
  const ways = L.back.pattern?.kind === "stripes" || L.back.pattern?.kind === "chevron";
  add("back", { shape: "sheet", closed: true, rows, ...(ways ? { laid: rows.map((row) => row.map((p) => ({ x: p.z, y: p.x }))) } : { facing: "front" as const }), at: vec3(0, 0, 0), material: L.back });
  add(null, welt3(loop(1.006, t - 3), 3, pipe), welt3(loop(1.006, -t + 3), 3, pipe));
  // A little hook each side holds it to its post.
  for (const sx of SIDES) {
    const z = F.z(M.hook);
    const p = atZ(post, z);
    const e = Math.asin(Math.max(-1, Math.min(1, (z + 8 - cz) / rz)));
    const x1 = rx * Math.cos(e);
    add(null, rodAlong([vec3(sx * p.x, p.y, z), vec3(sx * lerp(p.x, x1, 0.4), lerp(p.y, yAt(z), 0.5), z - 3), vec3(sx * lerp(p.x, x1, 0.75), yAt(z), z - 1), vec3(sx * (x1 - 1), yAt(z), z + 9)], L.frame, { r: 5, steps: 6, sides: 7 }));
    add(null, rodAlong([vec3(sx * atZ(post, cz).x, atZ(post, cz).y, cz), vec3(sx * (rx - 2), yAt(cz), cz)], L.frame, { r: 5, sides: 7 }));
  }
  if (isBar) {
    // The foot rail in front, and two bows back to back, touching in the middle.
    const leg = (sx: number, front: boolean, z: number) => lerp3(front ? F.at(sx * M.f0[0], M.f0[1], 0) : F.at(sx * M.r0[0], M.r0[1], 0), front ? F.at(sx * M.f1[0], M.f1[1], M.ring) : F.at(sx * M.r1[0], M.r1[1], M.ring), z / M.ring);
    add(null, rodAlong([leg(-1, true, 250), leg(1, true, 250)], L.frame, { r: 6, sides: S }));
    for (const front of [true, false]) {
      const [a, b] = [leg(-1, front, 290), leg(1, front, 290)];
      const y = F.y(front ? 4 : -8);
      const pts = Array.from({ length: 15 }, (_, i) => {
        const q = (Math.PI * i) / 14;
        return vec3(lerp(a.x, b.x, (1 - Math.cos(q)) / 2), lerp(a.y, y, Math.sin(q) ** 0.8), a.z);
      });
      add(null, rodAlong(pts, L.frame, { r: 6, steps: 20, sides: S }));
    }
  }
  if (D.skirt) add("skirt", scallops(F.x(M.seat[0]), F.y(M.seat[1]), F.z(M.ring) + 10, isBar ? 78 : 66, isBar ? 22 : 20, isBar ? 8 : 9, L.skirt ?? L.cushion?.material ?? L.seat));
}
/** A valance of round lobes hung under a round seat. */
function scallops(r: number, y: number, top: number, drop: number, least: number, n: number, mat: MaterialRef): Part {
  const cols = n * 12;
  const rows = Array.from({ length: 6 }, (_, j) =>
    Array.from({ length: cols + 1 }, (_, i) => {
      const a = (i / cols) * Math.PI * 2;
      const u = (i % 12) / 6 - 1;
      const fall = least + (drop - least) * Math.sqrt(Math.max(0, 1 - u * u));
      const v = j / 5;
      const out = r - 2 + 9 * v * v * (1 - 0.4 * u * u);
      return vec3(out * Math.cos(a), y + out * Math.sin(a), top - fall * v);
    }),
  );
  return { shape: "sheet", rows, at: vec3(0, 0, 0), material: { ...mat, twoSided: true } };
}

// ── the folding ones ──

function bamboo(K: Kit) {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, [478, 624, 850, 385, -30]);
  const cane = (a: Vec3, b: Vec3, r: number, knots: readonly number[], mat = L.frame, sides = 8) => rodAlong([a, b], mat, { r: [r, r * 0.96, r * 1.02, r * 0.97, r], rings: knots, proud: 1.12, half: 5, sides, steps: 4, lite });
  const long = (sx: number, z: number) => F.at(sx * 223, 200 - 0.464 * z, z);
  const rear = (sx: number, z: number) => F.at(sx * 205, -322 + 0.38 * z, z);
  for (const sx of SIDES) {
    add("legs", cane(long(sx, 0), long(sx, 392), 15.5, [0.28, 0.66], L.legs, 10));
    add(null, cane(long(sx, 390), long(sx, 832), 15, [0.3, 0.62], L.frame, 10));
    add("legs", cane(rear(sx, 0), rear(sx, 590), 13, [0.2, 0.46, 0.74], L.legs, 10));
  }
  const over = (at: (sx: number, z: number) => Vec3, z: number, r: number) => cane(at(-1, z), at(1, z), r, [0.3, 0.7]);
  add(null, over(long, 52, 8), over(long, 112, 8), over(long, 172, 8), over(rear, 84, 7.5), over(rear, 132, 7.5), over(rear, 352, 8));
  // The seat: a flat bamboo frame, open slats front to back, two laths across them.
  const [xf, xb, yf, yb] = [214, 194, 262, -168];
  const zs = (y: number) => 385 + ((y - 40) / 430) * 22;
  const S = (x: number, y: number, dz = 0) => F.at(x, y, zs(y) + dz);
  add(null, cane(S(-xf - 4, yf, -12), S(xf + 4, yf, -12), 15, [0.2, 0.5, 0.8], L.frame, 10), cane(S(-xb, yb, -12), S(xb, yb, -12), 12, [0.33, 0.67]), ...SIDES.map((sx) => cane(S(sx * xf, yf, -12), S(sx * xb, yb, -12), 13, [0.36, 0.7])));
  add(null, bar([S(-xf + 8, yf - 24, 0), S(xf - 8, yf - 24, 0)], 9, 34, L.frame, { round: 0.3, n: 1 }), bar([S(-xb + 6, yb + 22, 0), S(xb - 6, yb + 22, 0)], 9, 34, L.frame, { round: 0.3, n: 1 }), ...SIDES.map((sx) => bar([S(sx * (xf - 26), yf - 24, 0), S(sx * (xb - 20), yb + 22, 0)], 9, 34, L.frame, { round: 0.3, n: 1, front: vec3(1, 0, 0) })));
  const slats = lite ? 15 : 23;
  for (let i = 0; i < slats; i++) {
    const u = (i / (slats - 1)) * 2 - 1;
    add("seat", rodAlong([S(u * (xf - 46), yf - 36, 1), S(u * (xb - 40), yb + 34, 1)], L.seat, { r: 4.4, sides: 5 }));
  }
  for (const y of [110, -20]) add("seat", rodAlong([S(-xf + 40, y, -5), S(xf - 40, y, -5)], L.seat, { r: 5, sides: 6 }));
  // The back: an arched rail and a sagging one, two inner posts, a row of thin reeds.
  const y = (z: number) => 200 - 0.464 * z;
  const B = (x: number, z: number, out = 0) => F.at(x, y(z) + out, z);
  const railAt = (u: number, top: boolean) => (top ? 816 + 26 * (1 - u * u) : 600 - 18 * (1 - u * u));
  const rail = (top: boolean) => rodAlong([-1, -0.5, 0, 0.5, 1].map((u) => B(u * 223, railAt(u, top), -14 * (1 - u * u))), L.frame, { r: top ? 13.5 : 12, rings: [0.3, 0.5, 0.7], proud: 1.12, half: 5, steps: 12, sides: 10, lite });
  add(null, rail(true), rail(false));
  const wrap = L.back;
  const bind = (a: Vec3, b: Vec3, r: number) => {
    const n = 7;
    return turnedAlong(Array.from({ length: n * 2 + 1 }, (_, i) => lerp3(a, b, i / (n * 2))), Array.from({ length: n * 2 + 1 }, (_, i) => r + (i % 2 ? 1.6 : -0.6)), wrap, 9);
  };
  for (const sx of SIDES) {
    add(null, rodAlong([B(sx * 163, 606), B(sx * 163, 822)], L.frame, { r: 11.5, rings: [0.5], proud: 1.1, half: 5, sides: 9, lite }));
    if (lite) continue;
    add(null, bind(long(sx, 776), long(sx, 812), 17), bind(B(sx * 163, 612, -5), B(sx * 163, 640, -3), 13.6), bind(B(sx * 163, 784, -3), B(sx * 163, 812, -4), 13.6), bind(B(sx * 176, 594, -5), B(sx * 206, 598, -2), 14), bind(B(sx * 174, 824, -5), B(sx * 206, 819, -2), 15));
  }
  const reeds = lite ? 11 : 15;
  for (let i = 0; i < reeds; i++) {
    const u = ((i + 0.5) / reeds) * 2 - 1;
    const x = u * 148;
    const k = x / 223;
    add("back", rodAlong([B(x, railAt(k, false), -14 * (1 - k * k)), B(x, railAt(k, true), -14 * (1 - k * k))], L.back, { r: 4.2, sides: 5 }));
  }
}

function versailles(K: Kit) {
  const { L, add } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, [452, 482, 800, 432, -5]);
  const X = vec3(1, 0, 0);
  const long = (sx: number, z: number) => F.at(sx * 212, 218 - 0.54 * z, z);
  const rear = (sx: number, z: number) => F.at(sx * 187, -226 + 0.235 * z, z);
  const plank = (a: Vec3, b: Vec3, w: number, t: number, mat: MaterialRef, round = 0.12) => bar([a, b], w, t, mat, { round, n: 2, front: X });
  for (const sx of SIDES) {
    add("legs", plank(long(sx, 0), long(sx, 432), 44, 24, L.legs));
    add(null, plank(long(sx, 431), long(sx, 742), 44, 24, L.frame, 0.2));
    add("legs", plank(rear(sx, 0), rear(sx, 580), 40, 22, L.legs));
  }
  const board2 = (a: Vec3, b: Vec3, tall: number, t: number) => bar([a, b], tall, t, L.frame, { round: 0.15, n: 1 });
  add(null, board2(long(-1, 188), long(1, 188), 48, 20), board2(rear(-1, 150), rear(1, 150), 42, 20));
  // The seat: a mitred frame with cane let in.
  const seat: SeatShape = { wf: 396, wb: 372, yf: 222, yb: -166, rf: 20, rb: 20 };
  const line = seatOutline(F, seat);
  const thick = F.z(432) - F.z(392);
  add(null, { shape: "extrude", outline: { outline: line }, holes: [{ outline: [...inset(line, 34)].reverse() }], h: thick, at: vec3(0, 0, F.z(392)), bevel: { mm: 6, segments: 3 }, material: L.frame });
  const [y0, y1] = [F.y(-166) + 30, F.y(222) - 30];
  // The cane gives a little in its middle; so the seat has a depth, which a cut seat takes.
  add("seat", web((v) => lerp(F.x(186), F.x(198), v) - 30, (x, v) => vec3(x, lerp(y0, y1, v), F.z(432) - 3 - 16 * v * (1 - v)), L.seat, 4));
  // The back: its own small framed panel between the rails, leaning with them, rising past their ends.
  const lean = (z: number) => F.y(232 - 0.54 * z);
  const [lo, hi, half] = [F.z(622), F.z(798), F.x(197)];
  const c = 9;
  const P = (x: number, z: number, o = 0) => vec3(x, lean(0) + ((lean(800) - lean(0)) * ((z - K.seatZ) * (800 - 432)) / Math.max(1, K.h - K.seatZ) + (lean(800) - lean(0)) * 432) / 800 + o, z);
  const ring: Vec3[] = [];
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]] as const)
    for (let i = 0; i <= 5; i++) {
      const q = rad(a0 + i * 18);
      ring.push(P(sx * (half - 13 - c) + c * Math.cos(q), (sz > 0 ? hi - 13 - c : lo + 13 + c) + c * Math.sin(q)));
    }
  add(null, bandAlong(ring, () => barSection(26, 30, 0.16, 2), L.frame, { closed: true }));
  add("backPanel", web(() => half - 24, (x, v) => P(x, lerp(lo + 24, hi - 24, v), 4), K.panel));
}

// ── carved and woven ──

/** Limed oak, a fret of an oval and two bows between square posts. */
function artDeco(K: Kit) {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, [486, 470, 900, 428, -26]);
  const S = lite ? 7 : 10;
  const front = [F.at(210, 176, 0), F.at(192, 158, 110), F.at(178, 144, 250), F.at(168, 134, 394)];
  const rear = [F.at(213, -236, 0), F.at(192, -208, 110), F.at(176, -185, 250), F.at(171, -174, 400), F.at(171, -180, 520), F.at(180, -204, 700), F.at(193, -240, 900)];
  const seam = uAtZ(rear, F.z(394));
  for (const sx of SIDES) {
    add("legs", rodAlong(side(front, sx), L.legs, { r: [13, 15, 15.5], steps: 9, sides: S }), rodAlong(side(rear, sx), L.legs, { r: [13, 15, 15.5], to: seam, steps: 9, sides: S }));
    add(null, bar(along(side(rear, sx), 9, seam, 1), 29, 29, L.frame, { round: 0.34 }));
    add(null, rodAlong([atZ(side(front, sx), F.z(266)), atZ(side(rear, sx), F.z(256))], L.frame, { r: 10, sides: 8 }));
  }
  add(null, rodAlong([atZ(side(front, -1), F.z(264)), atZ(front, F.z(264))], L.frame, { r: 10, sides: 8 }));
  const line = seatOutline(F, { wf: 482, wb: 396, yf: 196, yb: -188, bow: 40, belly: 24, rf: 150, rb: 40 });
  add("seat", board(line, F.z(392), F.z(428) - F.z(392), L.seat, 11));
  if (!lite) add("seat", welt(inset(line, 32), F.z(428) - 0.4, 1.6, L.seat, true));
  // The back's two rails and the fret between them: an oval, and a bow from each side crossing it.
  const [z0, z1] = [482, 882];
  const at = (z: number) => atZ(rear, F.z(z));
  const over = (z: number, r: number) => rodAlong([vec3(-at(z).x, at(z).y, at(z).z), at(z)], L.frame, { r, sides: 8 });
  add(null, over(z0, 11), over(z1, 11));
  const G = (u: number, v: number, o = 0): Vec3 => {
    const z = lerp(z0 + 16, z1 - 16, v);
    const p = at(z);
    return vec3(u * (p.x - 14), p.y + o, p.z);
  };
  const n = lite ? 26 : 40;
  const fret = (pts: Vec3[], closed = false) => bandAlong(pts, () => barSection(25, 17, 0.18, 1), L.frame, { closed });
  add(null, fret(Array.from({ length: n }, (_, i) => G(0.66 * Math.cos((i / n) * Math.PI * 2), 0.5 + 0.49 * Math.sin((i / n) * Math.PI * 2))), true));
  for (const sx of SIDES)
    add(null, fret(Array.from({ length: n / 2 + 1 }, (_, i) => {
      const v = i / (n / 2);
      const k = Math.abs(2 * v - 1);
      return G(sx * (0.26 + 0.74 * k ** 2.3), v, 1);
    })));
  // Each corner's upright against the post.
  for (const sx of SIDES) add(null, bar([G(sx * 0.985, 0), G(sx * 0.985, 0.5), G(sx * 0.985, 1)], 9, 16, L.frame, { round: 0.15, n: 1 }));
}

/** The Parisian café chair: a rolled woven seat, a woven shield in two rattan hoops. */
function bistro(K: Kit) {
  const { L, add, lite } = K;
  const F = frameOf(K.w, K.d, K.h, K.seatZ, [450, 480, 880, 440, -26]);
  const S = lite ? 7 : 10;
  const brass = metalMaterial("#6f5a3a");
  const black = matte("#1a1918");
  const under = 391;
  const stand = [
    [F.at(190, 176, 0), F.at(178, 168, under + 4)],
    [F.at(166, -212, 0), F.at(122, -176, under + 4)],
  ];
  for (const [a, b] of stand)
    for (const sx of SIDES) {
      const p = side([a, b], sx);
      const cap = 44 / Math.max(60, b.z);
      add("legs", rodAlong(p, L.legs, { r: [14.5, 20], sides: S + 2 }), rodAlong(p, brass, { r: [15, 16], to: cap, roundStart: true, sides: S + 2 }));
    }
  // A thin rattan brace from each front leg up to the seat's middle, and from each rear one.
  for (const [i, j] of [[0, 0], [1, 1], [0, 1]] as const)
    for (const sx of SIDES) {
      const q = (k: number, z: number, s: number) => atZ(side(stand[k], s), F.z(z));
      const a = vec3(q(i, 244, sx).x - sx * 21, q(i, 244, sx).y, F.z(244));
      const b = i === j ? vec3(sx * 40, a.y, F.z(under) - 5) : vec3(sx * lerp(Math.abs(a.x), Math.abs(q(1, 380, sx).x), 0.45), F.y(20), F.z(under) - 5);
      add(null, rodAlong([a, vec3(a.x, a.y, F.z(290)), lerp3(vec3(a.x, a.y, F.z(338)), vec3(b.x, b.y, F.z(338)), 0.16), vec3(lerp(a.x, b.x, 0.5), lerp(a.y, b.y, 0.5), F.z(370)), b], L.frame, { r: 6, steps: 10, sides: 7 }));
    }
  const line = seatOutline(F, { wf: 446, wb: 282, yf: 212, yb: -190, bow: 8, belly: 4, rf: 44, rb: 74 });
  const reach = (pts: readonly Point[]) => Math.max(...pts.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))));
  add("seat", pad(line, F.z(under), F.z(440) - F.z(under), 3, bistroWoven(L.seat, reach(line)), { edge: 24 }));
  const y = (z: number) => lerp(-190, -252, (z - 440) / 440);
  const P = (x: number, z: number, o = 0) => F.at(x, y(z) + o, z);
  const loop = (half: readonly Vec3[], top: Vec3): Vec3[] => [...half, top, ...[...half].reverse().map((p) => vec3(-p.x, p.y, p.z))];
  const outer = [[116, 410], [126, 470], [152, 545], [178, 620], [192, 690], [187, 750], [160, 802], [114, 840], [60, 858]].map(([x, z]) => P(x, z));
  add(null, rodAlong(loop(outer, P(0, 863)), L.frame, { r: 12.5, steps: lite ? 34 : 54, sides: S, lite }));
  const inner = [[98, 410], [104, 480], [118, 560], [130, 640], [134, 704], [126, 760], [102, 806], [64, 832], [30, 840]].map(([x, z]) => P(x, z, 4));
  add(null, rodAlong(loop(inner, P(0, 842, 4)), L.frame, { r: 10.5, steps: lite ? 30 : 48, sides: S, lite }));
  // The shield: fuller low down than an ellipse.
  const [lo, hi] = [F.z(468), F.z(828)];
  const [cz, rz, rx] = [(lo + hi) / 2, (hi - lo) / 2, F.x(119)];
  const cloth = bistroWoven(K.panel, Math.max(rx, rz));
  const shield = (k: number, out: number) => Array.from({ length: 44 }, (_, i) => {
    const a = (i / 44) * Math.PI * 2;
    const q = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / 2.5);
    const z = cz + rz * k * q(Math.sin(a));
    return vec3(rx * k * q(Math.cos(a)) * (1 + 0.06 * Math.sin(a)), F.y(lerp(-190, -252, (z - K.seatZ) / Math.max(1, K.h - K.seatZ)) + 4) + out, z);
  });
  add("backPanel", { shape: "sheet", closed: true, facing: "front", rows: [shield(0.002, -7), shield(0.96, -7), shield(1, -4), shield(1, 4), shield(0.96, 8), shield(0.002, 8)], at: vec3(0, 0, 0), material: cloth });
  // Black cane wound round the hoop at each side, and round both at the top.
  const wind = (a: number, b: number, sx: number, r: number, n: number) => turnedAlong(Array.from({ length: n * 2 + 1 }, (_, i) => atZ(side(outer, sx), F.z(lerp(a, b, i / (n * 2))))), Array.from({ length: n * 2 + 1 }, (_, i) => r + (i % 2 ? 0.9 : -0.6)), black, 9);
  for (const sx of SIDES) add(null, wind(530, 622, sx, 15, lite ? 5 : 12));
  const k = 8;
  add(null, bandAlong(Array.from({ length: k * 2 + 1 }, (_, i) => P(lerp(-21, 21, i / (k * 2)), 851 - 4 * (i / k - 1) ** 2, 2)), (i) => barSection(54 + (i % 2 ? 1.5 : -1), 34 + (i % 2 ? 1.5 : -1), 0.42, 2), black));
}

/** Kiss 003's bistro weave, read off its photo (Ravid's RV1, 2026-12-27: "too rough and thick"):
 *  about 8.4 mm a row of white strands and 6.9 mm a black warp (measured off the photo: a white float
 *  every 41 mm across a row), so a V repeats every 50 mm down the back (~7 on the back, ~9 on the seat). */
export const BISTRO_ROW_MM = 8.4;
export const BISTRO_UNIT_MM = 6.9;
/** A bistro chair's woven surface: a finish's CHEVRON (two colours and a size meant for a bold printed V)
 *  laid instead as the fine twill of the photo (types.ts TwillPattern), its two colours kept — the first
 *  the warps, the second the strands across; one V across a part reaching `halfMm` either side of x = 0,
 *  and a satin sheen unless the finish names its own. Anything else is the ref as it was. */
function bistroWoven(ref: MaterialRef, halfMm: number): MaterialRef {
  const p = ref.pattern;
  if (p?.kind !== "chevron") return ref;
  return { ...ref, pattern: { kind: "twill", colours: [p.colours[0], p.colours[1]], rowMm: BISTRO_ROW_MM, unitMm: BISTRO_UNIT_MM, spanMm: 2 * (Math.ceil(halfMm) + 20) }, shine: ref.shine ?? "satin" };
}

const BUILD: Record<ChairModel, (K: Kit) => void> = {
  chiavari: (K) => chiavari(K, "chiavari"),
  wash: (K) => chiavari(K, "wash"),
  "chiavari-cane": (K) => chiavari(K, "chiavari-cane"),
  ixim,
  vienna: (K) => medallion(K, "vienna"),
  venezia: (K) => medallion(K, "venezia"),
  chanel: (K) => medallion(K, "chanel"),
  diamond: (K) => medallion(K, "diamond"),
  napoleon,
  nairobi,
  safari,
  "cross-light": crossLight,
  australian,
  vegas,
  belmond,
  madonna,
  viking,
  romeo,
  "saint-tropez": saintTropez,
  "bamboo-folding": bamboo,
  versailles,
  "art-deco": artDeco,
  "bistro-paris": bistro,
};

/** A measured chair, each part tagged with the piece it is (untagged = the frame). */
export function chairModelParts(model: ChairModel, w: number, d: number, h: number, seatZ: number, L: ChairLook, D: ChairDesign): { parts: Part[]; material: MaterialRef } {
  const parts: Part[] = [];
  const add: Kit["add"] = (piece, ...ps) => {
    for (const p of ps) parts.push(piece ? tagged(piece, p) : p);
  };
  BUILD[model]({ w, d, h, seatZ, L, D, pan: D.model ? L.frame : L.seat, panel: L.backPanel ?? L.seat, lite: !D.model, add });
  return { parts: namedLegs(tagRest(parts, "frame")), material: L.seat };
}
