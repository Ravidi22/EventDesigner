// SOFAS (2027-01-02, Alik's list of what looks rough in the 3D): each of the six the plan draws
// (lib/catalog/symbols.ts SofaStyle, components/item-symbol.tsx) upholstered — every cushion a stuffed skin
// with a round edge and a swollen middle, on a base with legs — where all six were one set of square boxes.
// The plan's own measures: where its back, arms and cushions lie is where they stand here.
//
// A skin is a few hundred triangles: a lounge has twenty of these. Pure. Run: npm run check:scene-sofas
import type { Point } from "@/lib/studio/hall";
import type { SofaStyle } from "@/lib/catalog/symbols";
import { sofaArmMm, sofaCushionCount } from "@/lib/catalog/sofa";
import { darkened } from "./item-primitives";
import { type MaterialRef, type Part, type Vec3, vec3 } from "./types";

export const SOFA_SEAT_Z_MM = 450;
const SOFA_CUSHION_MM = 165;
const LEG_MM = 90;
const LEG_WOOD = "#4a3526";
const GAP_MM = 8;

type Place = (x: number, y: number, z: number) => Vec3;
const onFloor = (cx: number, cy: number, z0: number): Place => (x, y, z) => vec3(cx + x, cy + y, z0 + z);

interface Pad {
  w: number;
  d: number;
  h: number;
  /** Its corner seen from above, how round its edges are, and how far its middle swells over them. */
  corner?: number;
  edge?: number;
  crown?: number;
  /** Cuts along its long sides, for one that is bent round an arc. */
  cuts?: number;
}

/** A stuffed block `w` × `d` × `h`, its top's middle exactly at `h`: one closed skin, laid out along the cloth so
 *  a quilting keeps its size over the edge. */
export function pad(p: Pad, place: Place, material: MaterialRef): Part {
  const small = Math.min(p.w, p.d);
  const edge = Math.min(p.edge ?? 40, p.h * 0.48, small * 0.3);
  const corner = Math.max(edge, Math.min(p.corner ?? edge * 1.3, small / 2));
  const crown = Math.min(p.crown ?? 0, p.h * 0.5);
  const side = p.h - crown;
  const cuts = p.cuts ?? 2;
  const loop = (inset: number, share: number): Point[] => {
    const [x, y, r] = [p.w / 2 - inset, p.d / 2 - inset, Math.max(2, corner - inset)];
    const out: Point[] = [];
    const quarter = (cx: number, cy: number, from: number) => {
      for (let i = 0; i <= 3; i++) {
        const a = ((from + i * 30) * Math.PI) / 180;
        out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
      }
    };
    const straight = (a: Point, b: Point, n: number) => {
      for (let i = 1; i < n; i++) out.push({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n });
    };
    quarter(x - r, y - r, 0);
    straight({ x: x - r, y }, { x: r - x, y }, cuts);
    quarter(r - x, y - r, 90);
    straight({ x: -x, y: y - r }, { x: -x, y: r - y }, 2);
    quarter(r - x, r - y, 180);
    straight({ x: r - x, y: -y }, { x: x - r, y: -y }, cuts);
    quarter(x - r, r - y, 270);
    straight({ x, y: r - y }, { x, y: y - r }, 2);
    // A long one is drawn in to a line along its middle, never to a point its bend would cut across.
    return out.map((q) => ({ x: q.x * (cuts > 6 ? 1 - (1 - share) * 0.02 : share), y: q.y * share }));
  };
  const round = (k: number) => ({ inset: edge * (1 - Math.sin((k * Math.PI) / 2)), up: edge * Math.cos((k * Math.PI) / 2) });
  // From under its middle, round the lower edge, up, round the upper one and over the swell.
  const rings: { inset: number; share: number; z: number; swell?: true }[] = [{ inset: edge, share: 0.02, z: 0 }];
  for (const k of [0, 0.4, 0.75, 1]) rings.push({ inset: round(k).inset, share: 1, z: edge - round(k).up });
  for (const k of [1, 0.75, 0.4, 0]) rings.push({ inset: round(k).inset, share: 1, z: side - edge + round(k).up });
  for (const share of [0.86, 0.6, 0.3, 0.02]) rings.push({ inset: edge, share, z: side, swell: true });
  // The swell falls away to all four edges at once, as a filled cushion's does: no ridge from its corners.
  const fall = (t: number, half: number) => 1 - Math.min(1, Math.abs(t) / half) ** 2.6;
  const rows = rings.map((g) => loop(g.inset, g.share).map((q) => place(q.x, q.y, g.z + (g.swell ? crown * fall(q.x, p.w / 2 - edge) * fall(q.y, p.d / 2 - edge) : 0))));
  const laid = rings.map((g) => {
    // The cloth runs down over the edge by what it has gone round.
    const down = Math.max(0, side - g.z);
    return loop(g.inset, g.share).map((q) => {
      const len = Math.hypot(q.x / (p.w / 2), q.y / (p.d / 2)) || 1;
      const [nx, ny] = Math.abs(q.x) / p.w > Math.abs(q.y) / p.d ? [Math.sign(q.x), 0] : [0, Math.sign(q.y)];
      return len < 0.1 ? q : { x: q.x + nx * down, y: q.y + ny * down };
    });
  });
  return { shape: "sheet", closed: true, rows, laid, at: vec3(0, 0, 0), material };
}

/** A back cushion: a pad stood up, leaning against what is behind it. `y` is its front face's foot. */
const standing = (cx: number, yBack: number, z0: number, lean: number): Place => (x, y, z) => vec3(cx + x, yBack + z - (y * lean), z0 + y);

const leg = (x: number, y: number, material: MaterialRef): Part => ({ shape: "cylinder", rTop: 26, rBottom: 17, h: LEG_MM, at: vec3(x, y, 0), segments: 12, material });

export interface SofaAsk {
  style?: SofaStyle;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  tone: string;
}

/** The upholstery every style is covered in, unless its row says: a woven cloth, a Chesterfield's buttoned hide. */
export const sofaCloth = (ask: Pick<SofaAsk, "style" | "tone">): MaterialRef => (ask.style === "chesterfield" ? { colour: ask.tone, kind: "matte", shine: "satin" } : { colour: ask.tone, kind: "fabric", shaded: true });

export function sofaParts(ask: SofaAsk): Part[] {
  const { widthMm: w, depthMm: d, heightMm: h } = ask;
  const cloth = sofaCloth(ask);
  const wood: MaterialRef = { colour: LEG_WOOD, kind: "matte", shine: "satin" };
  const under: MaterialRef = { ...cloth, colour: darkened(ask.tone) };
  const buttoned: MaterialRef = { ...cloth, pattern: { kind: "quilted", style: "diamonds", sizeMm: 130 } };
  const seatZ = Math.min(SOFA_SEAT_Z_MM, h * 0.6);
  const foot = Math.min(LEG_MM, seatZ * 0.25);
  const thick = Math.min(SOFA_CUSHION_MM, seatZ * 0.4);
  const baseTop = seatZ - thick;
  const out: Part[] = [];
  const legs = (pts: Point[]) => out.push(...pts.map((q) => ({ ...leg(q.x, q.y, wood), h: foot }) as Part));
  const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, o: Partial<Pad> = {}, m = cloth) => {
    if (x1 - x0 > 20 && y1 - y0 > 20 && z1 - z0 > 10) out.push(pad({ w: x1 - x0, d: y1 - y0, h: z1 - z0, ...o }, onFloor((x0 + x1) / 2, (y0 + y1) / 2, z0), m));
  };
  /** Cushions along a run: `n` of them, each with its own swell. */
  const seats = (x0: number, x1: number, y0: number, y1: number, n: number, alongX: boolean) => {
    const each = ((alongX ? x1 - x0 : y1 - y0) - GAP_MM * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const a = (alongX ? x0 : y0) + i * (each + GAP_MM);
      if (alongX) block(a, a + each, y0, y1, baseTop, seatZ, { edge: 46, crown: 26 });
      else block(x0, x1, a, a + each, baseTop, seatZ, { edge: 46, crown: 26 });
    }
  };
  /** Cushions standing against a back along −y (or, `side`, along −x), from `a` to `b`. */
  const backs = (a: number, b: number, against: number, n: number, side = false) => {
    const tall = h - seatZ - 10;
    if (tall < 80) return;
    const each = (b - a - GAP_MM * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const c = a + i * (each + GAP_MM) + each / 2;
      const p: Pad = { w: each, d: tall, h: Math.min(190, tall * 0.6), edge: 60, corner: 80, crown: 50 };
      const at = standing(c, against, seatZ - 12 + tall / 2, 0.14);
      out.push(pad(p, side ? (x, y, z) => { const q = at(x, y, z); return vec3(q.y, 2 * c - q.x, q.z); } : at, cloth));
    }
  };
  const corners = (x0: number, x1: number, y0: number, y1: number, inset = 70): Point[] => [[x0 + inset, y0 + inset], [x1 - inset, y0 + inset], [x1 - inset, y1 - inset], [x0 + inset, y1 - inset]].map(([x, y]) => ({ x, y }));
  const top = -d / 2;

  switch (ask.style) {
    case "ottoman": {
      legs(corners(-w / 2, w / 2, -d / 2, d / 2, Math.min(70, d * 0.15)));
      block(-w / 2 + 8, w / 2 - 8, -d / 2 + 8, d / 2 - 8, foot, h * 0.58, { edge: 12 });
      block(-w / 2, w / 2, -d / 2, d / 2, h * 0.56, h, { edge: 55, crown: 18, cuts: 6 }, { ...cloth, pattern: { kind: "quilted", style: "diamonds", sizeMm: 200 } });
      return out;
    }
    case "chesterfield": {
      const back = Math.min(d * 0.24, 230);
      const arm = Math.min(w * 0.12, 220, d * 0.3);
      legs(corners(-w / 2, w / 2, top, d / 2));
      block(-w / 2 + 10, w / 2 - 10, top + 10, d / 2 - 14, foot, baseTop, { edge: 14 });
      // Its back and arms are one height, buttoned on the inside, a roll along their top.
      const roll = Math.min(95, back * 0.55, arm * 0.62);
      block(-w / 2 + arm * 0.5, w / 2 - arm * 0.5, top + 14, top + back - 6, foot + 20, h - roll, { edge: 24, cuts: 8 }, buttoned);
      for (const s of [-1, 1]) {
        const [a, b] = [s * (w / 2 - arm + 6), s * (w / 2 - 14)];
        block(Math.min(a, b), Math.max(a, b), top + 20, d / 2 - 10, foot + 20, h - roll, { edge: 24 }, buttoned);
      }
      const path = [vec3(-w / 2 + arm / 2, d / 2 - 4, h - roll), vec3(-w / 2 + arm / 2, top + back, h - roll), vec3(-w / 2 + arm, top + back / 2, h - roll), vec3(w / 2 - arm, top + back / 2, h - roll), vec3(w / 2 - arm / 2, top + back, h - roll), vec3(w / 2 - arm / 2, d / 2 - 4, h - roll)];
      out.push({ shape: "tube", points: path, r: roll, radialSegments: 16, tubularSegments: 72, at: vec3(0, 0, 0), material: cloth });
      for (const s of [-1, 1]) out.push({ shape: "sphere", r: roll * 0.98, at: vec3(s * (w / 2 - arm / 2), d / 2 - roll * 0.9, h - roll), segments: 16, material: cloth });
      const [x0, x1] = [-w / 2 + arm + 4, w / 2 - arm - 4];
      seats(x0, x1, top + back, d / 2 - 6, 1, true);
      return out;
    }
    case "corner": {
      const sd = Math.min(950, d * 0.55, w * 0.4);
      const back = Math.min(sd * 0.28, 260) * 0.75;
      const arm = Math.min(200, sd * 0.25);
      const left = -w / 2;
      const run = (len: number) => Math.max(1, Math.round(len / 650));
      legs([...corners(left, w / 2, top, top + sd), { x: left + 70, y: d / 2 - 70 }, { x: left + sd - 70, y: d / 2 - 70 }]);
      block(left + 6, w / 2 - 6, top + 6, top + sd - 10, foot, baseTop, { edge: 14 });
      block(left + 6, left + sd - 10, top + sd - 30, d / 2 - 6, foot, baseTop, { edge: 14 });
      block(left, w / 2, top, top + back, foot, h * 0.94, { edge: 46 });
      block(left, left + back, top + back * 0.4, d / 2, foot, h * 0.94, { edge: 46 });
      block(w / 2 - arm, w / 2, top + 10, top + sd, foot, h * 0.66, { edge: 50, crown: 12 });
      block(left, left + sd, d / 2 - arm, d / 2, foot, h * 0.66, { edge: 50, crown: 12 });
      const [r0, r1] = [left + sd + GAP_MM, w / 2 - arm - 4];
      const [l0, l1] = [top + sd + GAP_MM, d / 2 - arm - 4];
      seats(r0, r1, top + back, top + sd, run(r1 - r0), true);
      seats(left + back, left + sd, top + back, top + sd, 1, true);
      seats(left + back, left + sd, l0, l1, run(l1 - l0), false);
      backs(r0, r1, top + back * 0.9, run(r1 - r0));
      backs(left + back + 130, left + sd, top + back * 0.9, 1);
      backs(l0, l1, left + back * 0.9, run(l1 - l0), true);
      return out;
    }
    case "curved": {
      // The plan's band: an arc about the middle of its front edge.
      const sd = Math.min(d * 0.62, 900, w * 0.35);
      const back = Math.min(sd * 0.3, 240);
      const n = Math.max(2, Math.round((Math.PI * ((w / 2 - back + w / 2 - sd) / 2 + (d - back + d - sd) / 2)) / 2 / 700));
      const span = (w * 0.5 + d) * 0.5 * Math.PI - sd;
      /** Bent along the band: `x` along it from `from` (0–1 of the half turn), `deep` in from its outside. */
      const bent = (mid: number, deep: number, z0: number): Place => (x, y, z) => {
        const t = Math.PI * (1 - (mid + x / (span + sd)));
        const q = deep + y;
        return vec3((w / 2 - q) * Math.cos(t), d / 2 - (d - q) * Math.sin(t), z0 + z);
      };
      const whole = span + sd - 4;
      out.push(pad({ w: whole, d: sd - 24, h: baseTop - foot, edge: 14, cuts: 24 }, bent(0.5, sd / 2, foot), cloth));
      out.push(pad({ w: whole, d: back, h: h - foot, edge: Math.min(back * 0.3, 80), cuts: 24 }, bent(0.5, back / 2, foot), cloth));
      const each = whole / n;
      for (let i = 0; i < n; i++) out.push(pad({ w: each - GAP_MM, d: sd - back, h: thick, edge: 46, crown: 26, cuts: Math.ceil(24 / n) }, bent((i + 0.5) / n, back + (sd - back) / 2, baseTop), cloth));
      for (const u of [0.04, 0.35, 0.65, 0.96])
        for (const q of [80, sd - 90]) {
          const c = bent(u, q, 0)(0, 0, 0);
          legs([{ x: c.x, y: Math.min(c.y, d / 2 - 50) }]);
        }
      return out;
    }
    case "armless": {
      const back = Math.min(d * 0.28, 260);
      const n = Math.max(1, Math.round(w / 800));
      for (let i = 0; i < n; i++) {
        const [x0, x1] = [-w / 2 + (i * w) / n + 3, -w / 2 + ((i + 1) * w) / n - 3];
        legs(corners(x0, x1, top, d / 2, 60));
        block(x0, x1, top + 4, d / 2 - 6, foot, baseTop, { edge: 14 });
        block(x0, x1, top, top + back * 0.8, foot, h, { edge: 60, crown: 14 });
        seats(x0, x1, top + back * 0.8, d / 2, 1, true);
      }
      return out;
    }
    default: {
      const back = Math.min(d * 0.28, 260);
      const arm = sofaArmMm(w, d);
      const n = sofaCushionCount(w, d);
      const frame = back * 0.72;
      legs(corners(-w / 2, w / 2, top, d / 2));
      block(-w / 2 + 6, w / 2 - 6, top + 6, d / 2 - 12, foot, baseTop, { edge: 14 }, cloth);
      block(-w / 2 + arm * 0.4, w / 2 - arm * 0.4, top, top + frame, foot, h, { edge: 48, crown: 8 });
      for (const s of [-1, 1]) {
        const [a, b] = [s * (w / 2 - arm), (s * w) / 2];
        block(Math.min(a, b), Math.max(a, b), top + 6, d / 2, foot, h * 0.65, { edge: 62, crown: 14 });
      }
      const [x0, x1] = [-w / 2 + arm + 2, w / 2 - arm - 2];
      seats(x0, x1, top + frame, d / 2 - 2, n, true);
      backs(x0, x1, top + frame * 0.9, n);
      // What shows between them is in shade.
      block(x0, x1, top + frame, d / 2 - 40, baseTop - 2, baseTop + 20, { edge: 4 }, under);
      return out;
    }
  }
}
