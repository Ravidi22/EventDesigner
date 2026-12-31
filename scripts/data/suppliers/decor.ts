// דקור ליין — א.י דקור בע״מ (decor-ltd.co.il), Beit Shemesh: import of event decor. Two of their
// departments, as the user asked: פמוטים (20) and כלי זכוכית (80), read off their shop on
// 2026-11-21 (decor-source.json, keyed by the supplier's SKU).
//
// Every vessel, drinking glass, bowl, stand and candlestick carries its exact side profile traced
// off the supplier's reference photograph, with zone-accurate relief (`zMin`/`zMax` on
// `body.outside`), true open-ended hurricane sleeves (`openBottom`), accurate interior cavity floors
// (`floorZ`), distinct per-piece profiles across multi-piece candlestick sets, smooth 3D swept tube
// candelabra arms, bobeche drip cups, and hanging faceted crystal drops.
import type { AppearanceDef, MaterialName, PartDef, ProductDef, ShadeDef, SupplierDef } from "./types";
import type { RevolvePoint } from "@/lib/catalog/types";
import type { GlassSpec } from "@/lib/catalog/glass";
import type { PartForm } from "@/lib/catalog/part-forms";
import source from "./decor-source.json";

const SRC = source as Record<string, { name: string; url: string; text: string; photos: string[] }>;
const src = (sku: string) => {
  const s = SRC[sku];
  if (!s) throw new Error(`decor: no source row ${sku}`);
  return s;
};

type Pf = [number, number][];
const prof = (p: Pf): RevolvePoint[] => p.map(([r, z]) => ({ r, z }));

// ── turned-profile helpers (cycle 4, Decor candlesticks R5) ─────────────────────────────────────
// A profile point for `smooth`: plain, a sharp corner it keeps (`"k"` — a foot's edge, a plate's, a
// collar's), or a point a curve already samples finely (`"o"` — a `ball`'s: run straight to the next).
type Pp = [number, number] | [number, number, "k" | "o"];
/** A sharp corner `smooth` keeps. */
function K(r: number, z: number): Pp {
  return [r, z, "k"];
}

/** A TRUE circle (a glass ball) in the profile's frame — r a fraction of the piece's half-width R (mm),
 *  z of its height H (mm), so its z half-span is `rShare·R/H`, not `rShare` (a ball typed as [r, z]
 *  fractions came out an egg). `rz` overrides that half-span for an oval. Sampled every 10°, cut at
 *  `zLo`/`zHi` where a collar meets it — never nearer its poles than 25° (r ≥ 0.42·rShare), so a span
 *  wider than the circle leaves a short neck, never a pinch to the axis. */
function ball(rShare: number, zc: number, zLo: number, zHi: number, H: number, R: number, rz?: number): Pp[] {
  const half = rz ?? (rShare * R) / H;
  const lim = half * Math.cos((25 * Math.PI) / 180);
  const lo = Math.max(zLo, zc - lim);
  const hi = Math.min(zHi, zc + lim);
  const at = (z: number): Pp => [rShare * Math.sqrt(Math.max(0, 1 - ((z - zc) / half) ** 2)), z, "o"];
  const out: Pp[] = [at(lo)];
  for (let deg = -80; deg <= 80; deg += 10) {
    const z = zc + half * Math.sin((deg * Math.PI) / 180);
    if (z > lo + 1e-4 && z < hi - 1e-4) out.push(at(z));
  }
  out.push(at(hi));
  return out;
}

/** A profile through its points as a centripetal Catmull-Rom curve, 4 samples a segment, kept sharp
 *  at every `"k"` point and at the indices in `corners`; straight between two `"o"` points (already
 *  fine). Heights are held rising (a lathe's z never goes back), 4 decimals. */
function smooth(points: Pp[], corners: number[] = []): Pf {
  const sharp = (i: number) => i === 0 || i === points.length - 1 || points[i][2] === "k" || corners.includes(i);
  const P = points.map(([r, z]) => ({ x: r, y: z }));
  const out: { x: number; y: number }[] = [P[0]];
  let a = 0;
  for (let i = 0; i < P.length - 1; i++) {
    if (sharp(i)) a = i;
    let b = i + 1;
    while (!sharp(b)) b++;
    const p1 = P[i];
    const p2 = P[i + 1];
    const fine = points[i][2] === "o" && points[i + 1][2] === "o";
    if (!fine) {
      const p0 = i > a ? P[i - 1] : { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y };
      const p3 = i + 1 < b ? P[i + 2] : { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
      const d = (u: { x: number; y: number }, v: { x: number; y: number }) => Math.max(1e-6, Math.sqrt(Math.hypot(v.x - u.x, v.y - u.y)));
      const t1 = d(p0, p1);
      const t2 = t1 + d(p1, p2);
      const t3 = t2 + d(p2, p3);
      const lerp = (u: { x: number; y: number }, v: { x: number; y: number }, ta: number, tb: number, t: number) => ({
        x: ((tb - t) * u.x + (t - ta) * v.x) / (tb - ta),
        y: ((tb - t) * u.y + (t - ta) * v.y) / (tb - ta),
      });
      for (let k = 1; k < 4; k++) {
        const t = t1 + ((t2 - t1) * k) / 4;
        const A1 = lerp(p0, p1, 0, t1, t);
        const A2 = lerp(p1, p2, t1, t2, t);
        const A3 = lerp(p2, p3, t2, t3, t);
        const B1 = lerp(A1, A2, 0, t2, t);
        const B2 = lerp(A2, A3, t1, t3, t);
        out.push(lerp(B1, B2, t1, t2, t));
      }
    }
    out.push(p2);
  }
  let zMax = 0;
  return out.map(({ x, y }) => {
    zMax = Math.max(zMax, Math.min(1, Math.max(0, y)));
    return [Math.round(Math.min(1, Math.max(0.02, x)) * 1e4) / 1e4, Math.round(zMax * 1e4) / 1e4] as [number, number];
  });
}

/** A profile typed in MILLIMETRES (r from the axis, z from the floor) as fractions of a piece R mm
 *  across its half-width and H mm high — corners kept as typed. */
function mm(R: number, H: number, points: Pp[]): Pp[] {
  return points.map((p) => (p.length === 3 ? [p[0] / R, p[1] / H, p[2]] : [p[0] / R, p[1] / H]));
}

/** Where each piece of a set stands, in mm, tallest first (the tallest at 0, 0): `order` lists the
 *  pieces left to right as the photograph does (indices into `ds`, tallest first), `ds` their
 *  diameters, `forward` how far a piece stands toward the camera (+y on the plan). The gap between
 *  two neighbours is a quarter of their mean diameter. */
function lineUp(order: number[], ds: number[], forward: Record<number, number> = {}): { x: number; y: number }[] {
  const xs: number[] = [];
  let x = 0;
  order.forEach((piece, k) => {
    if (k > 0) {
      const prev = ds[order[k - 1]];
      x += (prev + ds[piece]) / 2 + Math.round(((prev + ds[piece]) / 2) * 0.25);
    }
    xs[piece] = x;
  });
  return ds.map((_, i) => ({ x: xs[i] - xs[0], y: forward[i] ?? 0 }));
}

/** A rod part's form for a candelabrum arm from its line as photographed, in the arm's own vertical
 *  plane: `pts` [s, z] mm (s out from the column's axis, z above the hub), ending at the cup `reach`
 *  mm out and `rise` mm above the hub. Mapped into the arm's CHORD frame as built (lib/scene/items.ts
 *  `arm`: from 10 mm out at the hub to the cup — lib/scene/rod-forms.ts), Catmull-Rom → cubic edges.
 *  The line ends at (1, 0), so the cup and what rides it stay where the tier puts them. */
function armForm(reach: number, rise: number, pts: [number, number][], thickMm: [number, number]) {
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const A = { x: 10 / reach, y: 0 };
  const B = { x: 1, y: rise / reach };
  const ux = B.x - A.x;
  const uy = B.y - A.y;
  const L2 = ux * ux + uy * uy;
  const tf = (p: { x: number; y: number }) => {
    const dx = p.x - A.x;
    const dy = p.y - A.y;
    return { x: r3((dx * ux + dy * uy) / L2), y: r3((-dx * uy + dy * ux) / L2) };
  };
  const P = [A, ...pts.map(([s, z]) => ({ x: s / reach, y: z / reach })), B];
  const edgeCurves = P.slice(0, -1).map((p1, i) => {
    const p0 = P[Math.max(0, i - 1)];
    const p2 = P[i + 1];
    const p3 = P[Math.min(P.length - 1, i + 2)];
    return {
      c1: tf({ x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }),
      c2: tf({ x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }),
    };
  });
  return { path: P.map(tf), edgeCurves, thickMm };
}

// ── exact photo-traced side profiles ───────────────────────────────────────────────────────────
const P = {
  // ── drinking glasses (tableware) ──
  madridStemless: [
    [0.68, 0], [0.76, 0.04], [0.88, 0.12], [0.96, 0.24], [1, 0.42],
    [0.98, 0.62], [0.92, 0.82], [0.84, 1],
  ] as Pf,
  berlinWine: [
    [0.84, 0], [0.84, 0.022], [0.54, 0.045], [0.16, 0.075], [0.12, 0.16],
    [0.14, 0.3], [0.18, 0.41], [0.13, 0.45], [0.24, 0.48], [0.68, 0.54],
    [0.88, 0.64], [0.93, 0.78], [0.96, 0.9], [1, 1],
  ] as Pf,
  madridWine: [
    [0.82, 0], [0.82, 0.02], [0.52, 0.042], [0.14, 0.07], [0.09, 0.14],
    [0.09, 0.42], [0.18, 0.47], [0.66, 0.54], [0.92, 0.64], [1, 0.74],
    [0.96, 0.88], [0.86, 1],
  ] as Pf,
  greeceGoblet: [
    [0.84, 0], [0.84, 0.032], [0.64, 0.055], [0.24, 0.08], [0.21, 0.12],
    [0.21, 0.32], [0.3, 0.36], [0.68, 0.4], [0.8, 0.52], [0.9, 0.72],
    [0.97, 0.9], [1, 1],
  ] as Pf,
  barcelonaCoupe: [
    [0.8, 0], [0.8, 0.025], [0.52, 0.05], [0.14, 0.085], [0.09, 0.16],
    [0.09, 0.54], [0.16, 0.6], [0.84, 0.64], [0.96, 0.69], [0.98, 0.82], [1, 1],
  ] as Pf,
  hawaiiCoupe: [
    [0.8, 0], [0.8, 0.028], [0.5, 0.055], [0.15, 0.09], [0.12, 0.22],
    [0.17, 0.38], [0.13, 0.49], [0.26, 0.54], [0.76, 0.59], [0.92, 0.68],
    [0.97, 0.84], [1, 1],
  ] as Pf,
  ibizaMartini: [
    [0.74, 0], [0.74, 0.025], [0.46, 0.05], [0.12, 0.08], [0.08, 0.16],
    [0.08, 0.52], [0.16, 0.55], [0.13, 0.57], [0.44, 0.72], [0.74, 0.86], [1, 1],
  ] as Pf,
  classicHighball: [
    [0.88, 0], [0.91, 0.02], [0.92, 0.09], [0.95, 0.45], [0.98, 0.78], [1, 1],
  ] as Pf,
  luxeHighball: [
    [0.89, 0], [0.92, 0.025], [0.93, 0.12], [0.96, 0.5], [0.98, 0.8], [1, 1],
  ] as Pf,
  tetaHighball: [
    [0.8, 0], [0.86, 0.04], [0.97, 0.12], [1, 0.22], [0.96, 0.32],
    [0.93, 0.38], [0.96, 0.68], [1, 1],
  ] as Pf,
  vermontHighball: [
    [0.87, 0], [0.9, 0.03], [0.92, 0.15], [0.96, 0.55], [1, 1],
  ] as Pf,
  seraGoblet: [
    [0.84, 0], [0.84, 0.03], [0.56, 0.055], [0.18, 0.085], [0.15, 0.18],
    [0.19, 0.34], [0.27, 0.4], [0.2, 0.45], [0.56, 0.48], [0.86, 0.54],
    [0.93, 0.66], [0.96, 0.85], [1, 1],
  ] as Pf,
  vermontGoblet: [
    [0.78, 0], [0.78, 0.028], [0.5, 0.055], [0.15, 0.09], [0.13, 0.26],
    [0.24, 0.31], [0.27, 0.35], [0.22, 0.39], [0.18, 0.42], [0.46, 0.48],
    [0.72, 0.62], [0.9, 0.82], [1, 1],
  ] as Pf,
  diamondGoblet: [
    [0.8, 0], [0.8, 0.035], [0.56, 0.065], [0.2, 0.11], [0.16, 0.17],
    [0.29, 0.23], [0.29, 0.28], [0.17, 0.33], [0.22, 0.39], [0.62, 0.45],
    [0.88, 0.56], [0.97, 0.72], [0.99, 0.88], [1, 1],
  ] as Pf,
  whiskey24134: [
    [0.78, 0], [0.86, 0.06], [0.95, 0.16], [1, 0.32], [1, 0.64], [0.97, 0.86], [0.94, 1],
  ] as Pf,
  goblet24133: [
    [0.76, 0], [0.76, 0.03], [0.48, 0.055], [0.15, 0.09], [0.15, 0.22],
    [0.22, 0.36], [0.36, 0.44], [0.33, 0.48], [0.56, 0.56], [0.52, 0.6],
    [0.76, 0.7], [0.74, 0.75], [0.9, 0.84], [0.96, 0.94], [1, 1],
  ] as Pf,
  goblet24132: [
    [0.78, 0], [0.78, 0.028], [0.48, 0.055], [0.16, 0.09], [0.15, 0.22],
    [0.19, 0.38], [0.25, 0.44], [0.2, 0.47], [0.54, 0.52], [0.78, 0.62],
    [0.88, 0.76], [0.95, 0.9], [1, 1],
  ] as Pf,
  gold23343: [
    [0.8, 0], [0.8, 0.025], [0.5, 0.048], [0.14, 0.075], [0.11, 0.16],
    [0.11, 0.41], [0.18, 0.445], [0.14, 0.46], [0.18, 0.48], [0.15, 0.5],
    [0.44, 0.54], [0.64, 0.64], [0.76, 0.76], [0.88, 0.9], [1, 1],
  ] as Pf,
  unicGoblet: [
    [0.82, 0], [0.82, 0.038], [0.58, 0.07], [0.22, 0.12], [0.19, 0.17],
    [0.31, 0.21], [0.2, 0.25], [0.22, 0.34], [0.56, 0.4], [0.84, 0.5],
    [0.96, 0.64], [1, 0.8], [0.98, 1],
  ] as Pf,

  // ── crystal-look bowls, vases, stands ──
  compote: [
    [0.5, 0], [0.5, 0.04], [0.42, 0.09], [0.26, 0.16], [0.2, 0.22],
    [0.26, 0.28], [0.19, 0.34], [0.42, 0.39], [0.74, 0.46], [0.88, 0.54],
    [0.91, 0.62], [0.91, 0.84], [0.95, 0.9], [1, 0.96], [0.98, 1],
  ] as Pf,
  echoFooted: [
    [0.82, 0], [0.82, 0.03], [0.68, 0.06], [0.46, 0.1], [0.3, 0.15],
    [0.32, 0.18], [0.68, 0.2], [0.7, 0.24], [0.8, 0.5], [0.92, 0.74],
    [1, 0.86], [0.88, 0.91], [0.84, 0.94], [0.84, 1],
  ] as Pf,
  echo: [
    [0.6, 0], [0.64, 0.035], [0.7, 0.22], [0.82, 0.5], [0.96, 0.76],
    [1, 0.83], [0.88, 0.89], [0.83, 0.92], [0.83, 1],
  ] as Pf,
  bottle: [
    [0.95, 0], [1, 0.03], [1, 0.65], [0.82, 0.7], [0.52, 0.74],
    [0.34, 0.77], [0.34, 0.95], [0.41, 0.97], [0.41, 1],
  ] as Pf,
  linoy: [
    [0.78, 0], [0.78, 0.03], [0.56, 0.065], [0.32, 0.11], [0.24, 0.15],
    [0.24, 0.2], [0.64, 0.22], [0.64, 0.25], [0.48, 0.27], [0.66, 0.42],
    [0.84, 0.6], [0.97, 0.78], [1, 0.9], [0.95, 1],
  ] as Pf,
  marcoPolo: [
    [0.54, 0], [0.54, 0.04], [0.38, 0.09], [0.22, 0.16], [0.22, 0.23],
    [0.34, 0.27], [0.54, 0.32], [0.7, 0.4], [0.72, 0.52], [0.68, 0.64],
    [0.76, 0.78], [0.9, 0.92], [1, 0.97], [0.98, 1],
  ] as Pf,
  celio: [
    [0.56, 0], [0.56, 0.038], [0.4, 0.075], [0.24, 0.13], [0.22, 0.19],
    [0.36, 0.24], [0.34, 0.27], [0.56, 0.32], [0.7, 0.39], [0.72, 0.46],
    [0.64, 0.51], [0.58, 0.54], [0.6, 0.59], [0.66, 0.7], [0.76, 0.82],
    [0.9, 0.93], [1, 0.98], [1, 1],
  ] as Pf,
  trapeze: [
    [0.44, 0], [0.44, 0.045], [0.32, 0.12], [0.18, 0.22], [0.18, 0.36],
    [0.32, 0.4], [0.58, 0.43], [0.64, 0.48], [0.76, 0.64], [0.89, 0.82],
    [1, 0.96], [0.99, 1],
  ] as Pf,
  urnWide: [
    [0.52, 0], [0.52, 0.05], [0.38, 0.11], [0.24, 0.18], [0.24, 0.26],
    [0.36, 0.31], [0.58, 0.39], [0.84, 0.52], [0.9, 0.64], [0.84, 0.76],
    [0.76, 0.84], [0.92, 0.92], [1, 0.97], [0.96, 1],
  ] as Pf,
  // A FLAT plate with a short upturned rim on a fluted stem and a wide stepped foot (Decor 51, 52, 54,
  // read off their photos): the last cycle redrew it as a flared bowl 36 % of the height deep (R1).
  cakeStand: [
    [0.37, 0], [0.38, 0.04], [0.31, 0.09], [0.2, 0.17], [0.12, 0.29], [0.1, 0.42],
    [0.12, 0.55], [0.18, 0.64], [0.3, 0.7], [0.7, 0.76], [0.97, 0.8], [1, 0.86], [1, 1],
  ] as Pf,
  crownBowlStand: [
    [0.36, 0], [0.36, 0.05], [0.26, 0.14], [0.15, 0.28], [0.15, 0.39],
    [0.48, 0.42], [0.48, 0.52], [0.68, 0.6], [0.86, 0.74], [0.96, 0.88], [1, 1],
  ] as Pf,
  deepBowlFoot: [
    [0.44, 0], [0.44, 0.05], [0.32, 0.12], [0.18, 0.22], [0.18, 0.33],
    [0.48, 0.36], [0.48, 0.41], [0.64, 0.46], [0.84, 0.58], [0.96, 0.74],
    [1, 0.88], [0.98, 1],
  ] as Pf,
  boatBowl: [
    [0.38, 0], [0.38, 0.05], [0.26, 0.13], [0.16, 0.22], [0.16, 0.34],
    [0.46, 0.37], [0.46, 0.42], [0.68, 0.48], [0.88, 0.64], [0.98, 0.82],
    [1, 0.92], [0.98, 1],
  ] as Pf,
  // rectangular tray round pedestal foot (049)
  rectTrayBellFoot: [
    [1, 0], [1, 0.08], [0.76, 0.22], [0.46, 0.46], [0.34, 0.7], [0.38, 0.86], [0.58, 1],
  ] as Pf,

  // ── tall vases ──
  bionce: [
    [0.98, 0], [0.96, 0.02], [0.64, 0.055], [0.38, 0.095], [0.32, 0.125],
    [0.44, 0.145], [0.38, 0.165], [0.76, 0.185], [0.8, 0.32], [0.88, 0.62],
    [0.96, 0.88], [1, 1],
  ] as Pf,
  // VZ399-65 alone (QA cycle 4, Ravid 2026-12-28: "the base should be longer, focus on the curve"),
  // traced from its photo — foot ⌀179 px = the row's ⌀150, so 1 is the FOOT and the rim is 157/179:
  // a thin disc, a long concave trumpet flare to a slight waist, a straight stem with a ring under
  // the body, the body's bottom at a quarter of the height. VZ399-90/-80 keep `bionce`.
  bionce65: smooth([
    K(1, 0), K(1, 0.008), [0.9, 0.014], [0.76, 0.022], [0.64, 0.033], [0.56, 0.047], [0.49, 0.062],
    [0.43, 0.077], [0.39, 0.093], [0.355, 0.11], [0.335, 0.13], [0.34, 0.148], K(0.36, 0.163),
    K(0.36, 0.217), K(0.42, 0.222), K(0.42, 0.236), [0.55, 0.241], [0.63, 0.245], K(0.655, 0.25),
    [0.676, 0.32], [0.72, 0.45], [0.78, 0.58], [0.82, 0.71], [0.85, 0.84], [0.87, 0.95], K(0.877, 1),
  ]),
  coni: [
    [0.7, 0], [0.7, 0.018], [0.42, 0.03], [0.16, 0.045], [0.22, 0.25],
    [0.3, 0.55], [0.38, 0.82], [0.54, 0.9], [0.8, 0.96], [1, 1],
  ] as Pf,
  daVinci: [
    [0.9, 0], [0.88, 0.02], [0.64, 0.06], [0.36, 0.11], [0.26, 0.16],
    [0.36, 0.18], [0.3, 0.2], [0.4, 0.225], [0.28, 0.25], [0.56, 0.29],
    [0.66, 0.33], [0.56, 0.37], [0.34, 0.395], [0.28, 0.42], [0.36, 0.58],
    [0.52, 0.76], [0.76, 0.9], [1, 1],
  ] as Pf,
  venezia: [
    [0.72, 0], [0.72, 0.02], [0.42, 0.032], [0.16, 0.045], [0.16, 0.13],
    [0.38, 0.17], [0.48, 0.21], [0.38, 0.25], [0.2, 0.27], [0.3, 0.295],
    [0.24, 0.31], [0.3, 0.325], [0.16, 0.34], [0.32, 0.52], [0.58, 0.74],
    [0.84, 0.92], [1, 1],
  ] as Pf,
  bellFoot: [
    [0.9, 0], [0.88, 0.025], [0.7, 0.07], [0.44, 0.12], [0.24, 0.16],
    [0.35, 0.2], [0.38, 0.245], [0.32, 0.28], [0.24, 0.3], [0.33, 0.318],
    [0.22, 0.335], [0.26, 0.45], [0.38, 0.66], [0.56, 0.84], [0.8, 0.94], [1, 1],
  ] as Pf,
  cylinder: [[0.98, 0], [1, 0.015], [1, 1]] as Pf,
  openCylinder: [[1, 0], [1, 1]] as Pf,
  tulipGuard: [
    [0.44, 0], [0.44, 0.04], [0.64, 0.12], [0.86, 0.24], [0.92, 0.38],
    [0.86, 0.52], [0.78, 0.68], [0.76, 0.78], [0.84, 0.9], [1, 1],
  ] as Pf,
};

// ── candlestick holders, re-traced (cycle 4, Decor candlesticks batch A) ────────────────────────
// Each profile is [r, z]: r a fraction of the piece's own half-width (its widest — the foot, or the
// plate where that is wider), z of its own height. Every holder's top is CLOSED (R1: a lathe ends
// `[r, 1], [0.02, 1]` — `cleanRevolve` keeps the order of points at one height, so the last ring runs
// in to the axis) and every plate has a FLAT underside (two points at one height): a holder's top is a
// shallow closed cup, never a deep hole (Ravid, 2026-12-26 — only a hurricane is open at both ends; the
// socket's shallow depth is batch B's). Balls are true circles (`ball`), knops rounded (`smooth`).
// A foot's first point [0.02, 0] closes the bottom of the set's other pieces (element-model lathes).
const TOP = K(0.02, 1);
const HP = {
  // 045 votive (J25022), h 95: widest at z 0.71, tucked to r 0.70 at z 0.2 on a thick base ring.
  votiveRibbed: smooth([
    [0.56, 0], [0.62, 0.02], [0.63, 0.08], [0.64, 0.11], [0.69, 0.16], [0.78, 0.23], [0.87, 0.31], [0.93, 0.39],
    [0.97, 0.47], [0.99, 0.56], [1, 0.66], [1, 0.76], [0.985, 0.84], [0.96, 0.91], [0.93, 0.96], [0.9, 1],
  ]),
  // 061 EPIC (C16784), foot ⌀125: solid glass (Ravid: not hollow, the arch is no hole), a thin flat
  // plate, a cut ball between collars, a rounded knop under the socket cup.
  epicTall: smooth([
    [0.02, 0], K(0.97, 0), [1, 0.012], [0.99, 0.025], [0.9, 0.035], [0.6, 0.06], [0.4, 0.08], [0.31, 0.1],
    [0.37, 0.135], [0.29, 0.19], [0.37, 0.25], [0.37, 0.28], [0.3, 0.36], [0.24, 0.42], [0.2, 0.455],
    K(0.3, 0.47), K(0.3, 0.48), ...ball(0.57, 0.583, 0.488, 0.678, 330, 62.5), K(0.23, 0.7),
    [0.18, 0.72], [0.18, 0.73], [0.35, 0.77], [0.38, 0.783], [0.35, 0.8], [0.22, 0.85],
    [0.32, 0.867], [0.39, 0.933], K(0.39, 0.97), K(0.87, 0.97), [0.88, 0.985], K(0.87, 1), TOP,
  ]),
  epicShort: smooth([
    [0.02, 0], K(0.97, 0), [1, 0.016], [0.99, 0.033], [0.9, 0.046], [0.6, 0.079], [0.4, 0.106], [0.3, 0.12],
    [0.34, 0.16], [0.26, 0.24], [0.3, 0.3], K(0.32, 0.33), K(0.32, 0.36), ...ball(0.58, 0.467, 0.367, 0.567, 250, 62.5),
    K(0.32, 0.6), [0.19, 0.62], [0.19, 0.67], [0.35, 0.715], [0.38, 0.733], [0.35, 0.75], [0.24, 0.8], [0.24, 0.82],
    [0.32, 0.85], [0.39, 0.92], K(0.39, 0.96), K(0.9, 0.96), [0.91, 0.98], K(0.9, 1), TOP,
  ]),
  // 066 JIMMY (C16785), ⌀100: not 061's form — no knop above the ball, the ball higher, a longer baluster.
  jimmyTall: smooth([
    [0.02, 0], K(0.96, 0), [1, 0.015], [0.98, 0.03], [0.85, 0.06], [0.55, 0.1], [0.4, 0.14], [0.37, 0.18], [0.37, 0.2],
    [0.27, 0.25], [0.37, 0.3], [0.37, 0.34], [0.3, 0.44], [0.21, 0.54], [0.21, 0.56], K(0.26, 0.575),
    ...ball(0.59, 0.69, 0.58, 0.8, 300, 50), K(0.22, 0.82), K(0.22, 0.86), K(0.34, 0.88), K(0.34, 0.965),
    K(0.88, 0.965), [0.89, 0.982], K(0.88, 1), TOP,
  ]),
  jimmyShort: smooth([
    [0.02, 0], K(0.96, 0), [1, 0.0225], [0.98, 0.045], [0.85, 0.09], [0.55, 0.15], [0.36, 0.16], [0.34, 0.22], [0.24, 0.36],
    K(0.26, 0.39), ...ball(0.6, 0.54, 0.4, 0.68, 200, 50), K(0.22, 0.71), K(0.22, 0.76), K(0.34, 0.8), K(0.34, 0.95),
    K(0.88, 0.95), [0.89, 0.975], K(0.88, 1), TOP,
  ]),
  // 062 GOLDEN (J24127), one recipe scaled in z: a stepped disc foot, spool knops, ring collars round an
  // oval ball, a thin plate.
  golden: smooth([
    [0.02, 0], K(0.95, 0), K(0.95, 0.03), K(0.8, 0.045), K(0.8, 0.07), [0.45, 0.11], [0.3, 0.18], [0.43, 0.24], [0.3, 0.3],
    K(0.36, 0.33), K(0.36, 0.36), ...ball(0.66, 0.49, 0.36, 0.62, 300, 55, 0.14), K(0.36, 0.62), K(0.36, 0.65),
    [0.3, 0.7], [0.43, 0.76], [0.3, 0.82], [0.38, 0.9], K(0.42, 0.955), K(1, 0.955), K(1, 1), TOP,
  ]),
  // 063 GRACE (C8697), one recipe scaled in z: a domed stepped foot, a ball knop, a fluted baluster
  // widest low, a pointed ring knop, a socket bowl flaring up to the plate. Re-traced off the photo
  // (the spec's trace read as a near-straight column: baluster r .34, no ball knop).
  grace: smooth([
    [0.02, 0], K(1, 0), K(1, 0.02), [0.92, 0.04], [0.7, 0.08], [0.5, 0.12], [0.36, 0.155], K(0.3, 0.165),
    ...ball(0.4, 0.21, 0.165, 0.255, 1, 1, 0.05), K(0.26, 0.26), [0.36, 0.32], [0.45, 0.42], [0.44, 0.52],
    [0.36, 0.64], [0.26, 0.72], [0.22, 0.76], K(0.3, 0.78), [0.44, 0.805], K(0.3, 0.83), [0.24, 0.845],
    [0.34, 0.87], [0.48, 0.9], [0.55, 0.93], K(0.56, 0.94), K(0.97, 0.94), [0.98, 0.97], K(0.97, 1), TOP,
  ]),
  // 064 HAVEN (C14437), normalised to the plate: true balls between ring collars, a thick plate.
  havenTall: smooth([
    [0.02, 0], K(0.97, 0), K(0.97, 0.03), [0.8, 0.07], [0.45, 0.13], K(0.45, 0.14), K(0.45, 0.16),
    ...ball(0.55, 0.27, 0.16, 0.395, 200, 50), K(0.36, 0.4), K(0.42, 0.41), K(0.42, 0.43), K(0.36, 0.44),
    ...ball(0.55, 0.53, 0.44, 0.615, 200, 50), K(0.4, 0.62), K(0.4, 0.66), K(0.31, 0.67), K(0.37, 0.87),
    K(1, 0.87), K(1, 1), TOP,
  ]),
  havenShort: smooth([
    [0.02, 0], K(0.97, 0), K(0.97, 0.04), [0.45, 0.16], K(0.45, 0.17), K(0.45, 0.2), ...ball(0.53, 0.38, 0.2, 0.56, 140, 50),
    K(0.4, 0.57), K(0.4, 0.62), K(0.31, 0.63), K(0.37, 0.82), K(1, 0.82), K(1, 1), TOP,
  ]),
  // 065 HORIZON (J24128), normalised to each piece's foot: a stepped domed foot, a fluted skirt, a
  // reeded shaft, a double ring collar, a tulip bulb cup with a rolled lip.
  horizon: smooth([
    [0.02, 0], K(1, 0), K(1, 0.02), K(0.88, 0.035), K(0.88, 0.05), [0.55, 0.1], [0.4, 0.14], [0.3, 0.19], [0.27, 0.22],
    [0.25, 0.7], K(0.33, 0.72), K(0.33, 0.74), [0.28, 0.75], K(0.33, 0.76), K(0.33, 0.78), [0.24, 0.8], [0.34, 0.86],
    [0.36, 0.91], [0.3, 0.96], [0.34, 0.985], K(0.36, 1), TOP,
  ]),
  // 067 OASIS (C14737): the profiles stored today, kept (cycle 4). The re-traced ones (closed top,
  // true cut balls, the 15 mm tray wall) built 125–150 k vertices under the cut relief, over
  // check:scene-geometry-sweep's budget; they wait for batch D's cellMm (commit 76cbb333 has them).
  // Re-traced off the photograph (2026-12-31): the old top flared open like horns. A bell foot, the balls between
  // short necks, a flared socket, and a flat dish with an upright rim that the candle stands in.
  oasis3: smooth([
    [0.02, 0], K(0.89, 0), [0.92, 0.02], [0.88, 0.055], [0.67, 0.115], [0.46, 0.175], [0.33, 0.235], K(0.28, 0.265), K(0.22, 0.275),
    ...ball(0.34, 0.345, 0.285, 0.41, 180, 40), K(0.22, 0.42), ...ball(0.34, 0.49, 0.43, 0.555, 180, 40), K(0.22, 0.565), ...ball(0.34, 0.635, 0.575, 0.7, 180, 40),
    K(0.22, 0.725), K(0.39, 0.75), [0.4, 0.77], [0.35, 0.81], [0.38, 0.87], K(0.4, 0.88), K(0.95, 0.885), [1, 0.9], K(1, 1), K(0.93, 1), K(0.93, 0.93), K(0.02, 0.93),
  ]),
  oasis2: smooth([
    [0.02, 0], K(0.86, 0), [0.88, 0.025], [0.84, 0.065], [0.64, 0.14], [0.44, 0.21], [0.33, 0.28], K(0.28, 0.315), K(0.22, 0.325),
    ...ball(0.34, 0.41, 0.34, 0.485, 150, 40), K(0.22, 0.495), ...ball(0.34, 0.58, 0.51, 0.655, 150, 40),
    K(0.22, 0.69), K(0.38, 0.715), [0.4, 0.735], [0.35, 0.785], [0.37, 0.855], K(0.39, 0.865), K(0.95, 0.872), [1, 0.89], K(1, 1), K(0.93, 1), K(0.93, 0.92), K(0.02, 0.92),
  ]),
  oasis1: smooth([
    [0.02, 0], K(0.86, 0), [0.9, 0.03], [0.85, 0.085], [0.65, 0.18], [0.45, 0.27], [0.34, 0.35], K(0.28, 0.385), K(0.22, 0.395),
    ...ball(0.32, 0.49, 0.41, 0.575, 120, 40), K(0.22, 0.6), K(0.36, 0.625), [0.38, 0.65], [0.33, 0.7], [0.34, 0.77], K(0.36, 0.785), K(0.95, 0.795), [1, 0.82], K(1, 1), K(0.93, 1), K(0.93, 0.87), K(0.02, 0.87),
  ]),
  // 068 ROYAL (C17213), normalised to each foot — re-traced off the photograph (the spec's knop and
  // teardrop sat 0.1 too low and 0.15 too thin): a domed foot, a fat round knop, a fluted body (a long
  // teardrop / a vase / a near-round bulb), a ring collar, the socket cup with a rolled lip.
  royalTall: smooth([
    [0.02, 0], K(1, 0), K(1, 0.025), [0.88, 0.06], [0.7, 0.09], [0.55, 0.12], [0.42, 0.15], [0.31, 0.18],
    ...ball(0.37, 0.235, 0.195, 0.275, 250, 50), [0.28, 0.29], [0.34, 0.31], [0.42, 0.345], [0.47, 0.4], [0.46, 0.45],
    [0.41, 0.52], [0.35, 0.59], [0.3, 0.66], [0.245, 0.735], [0.215, 0.79], [0.27, 0.84], [0.41, 0.872], [0.36, 0.893],
    K(0.34, 0.905), K(0.34, 0.96), [0.44, 0.975], K(0.44, 1), TOP,
  ]),
  royalMed: smooth([
    [0.02, 0], K(1, 0), K(1, 0.035), [0.88, 0.08], [0.66, 0.13], [0.5, 0.18], [0.4, 0.23],
    ...ball(0.38, 0.31, 0.27, 0.35, 180, 50), [0.29, 0.375], [0.36, 0.4], [0.42, 0.43], [0.44, 0.48], [0.43, 0.53],
    [0.38, 0.58], [0.31, 0.64], [0.25, 0.7], [0.21, 0.76], [0.25, 0.81], [0.4, 0.855], [0.37, 0.88], K(0.35, 0.89),
    K(0.35, 0.95), [0.44, 0.97], K(0.44, 1), TOP,
  ]),
  royalShort: smooth([
    [0.02, 0], K(1, 0), K(1, 0.05), [0.88, 0.12], [0.62, 0.18], [0.5, 0.23], [0.38, 0.27],
    ...ball(0.38, 0.34, 0.29, 0.39, 130, 43), [0.3, 0.415], [0.36, 0.44], [0.4, 0.48], [0.4, 0.51], [0.36, 0.55],
    [0.29, 0.6], [0.21, 0.64], [0.2, 0.68], [0.24, 0.72], [0.32, 0.76], K(0.39, 0.78), K(0.39, 0.8), K(0.33, 0.82),
    K(0.33, 0.93), [0.44, 0.96], K(0.44, 1), TOP,
  ]),
  // 069 SEATTLE (C15506), normalised to the plate — re-traced off the photograph (the spec's balls and
  // knops sat ~0.05 high): a thin foot disc, true balls between ring collars (2 on the tall, 1 on the
  // short), two rounded disc knops, a concave trumpet neck to a thin plate.
  seattleTall: smooth([
    [0.02, 0], K(0.87, 0), K(0.87, 0.02), [0.5, 0.06], [0.4, 0.1], [0.37, 0.13], ...ball(0.49, 0.205, 0.14, 0.27, 300, 50),
    [0.33, 0.285], [0.36, 0.3], [0.32, 0.315], ...ball(0.48, 0.39, 0.32, 0.46, 300, 50), [0.29, 0.48], [0.32, 0.5],
    [0.26, 0.52], [0.41, 0.555], [0.44, 0.57], [0.41, 0.585], [0.27, 0.62], [0.25, 0.64], [0.26, 0.67], [0.53, 0.705],
    [0.56, 0.72], [0.53, 0.735], [0.3, 0.77], [0.27, 0.8], [0.27, 0.82], [0.33, 0.86], [0.42, 0.89], [0.55, 0.92],
    K(0.6, 0.955), K(1, 0.955), K(1, 1), TOP,
  ]),
  seattleShort: smooth([
    [0.02, 0], K(0.92, 0), K(0.92, 0.025), [0.4, 0.09], [0.36, 0.13], ...ball(0.54, 0.26, 0.17, 0.35, 270, 50),
    [0.31, 0.36], [0.36, 0.385], [0.28, 0.43], [0.44, 0.47], [0.47, 0.485], [0.44, 0.5], [0.25, 0.56], [0.25, 0.6],
    [0.53, 0.665], [0.56, 0.68], [0.53, 0.695], [0.25, 0.76], [0.25, 0.78], [0.32, 0.85], [0.44, 0.89],
    K(0.55, 0.955), K(1, 0.955), K(1, 1), TOP,
  ]),
  // 070 VISTA (C15993), normalised to the plate — re-traced off the photograph (the spec's first "ball"
  // is a ring disc and its balls were 0.07 too wide): a stepped foot, a fat knop, a fluted vase body
  // widest low, a ring disc, two round balls under a flat plate.
  vistaTall: smooth([
    [0.02, 0], K(0.95, 0), K(0.95, 0.025), [0.62, 0.08], [0.5, 0.12], ...ball(0.38, 0.175, 0.135, 0.215, 300, 50),
    [0.32, 0.225], [0.41, 0.26], [0.46, 0.3], [0.43, 0.34], [0.36, 0.42], [0.27, 0.5], [0.21, 0.58], [0.25, 0.625],
    [0.35, 0.65], [0.38, 0.66], [0.35, 0.67], [0.22, 0.7], ...ball(0.34, 0.745, 0.705, 0.785, 300, 50), [0.26, 0.8],
    ...ball(0.36, 0.845, 0.805, 0.885, 300, 50), [0.28, 0.9], [0.29, 0.92], K(0.31, 0.955), K(1, 0.955), K(1, 1), TOP,
  ]),
  vistaMed: smooth([
    [0.02, 0], K(0.92, 0), K(0.92, 0.025), [0.7, 0.09], [0.5, 0.14], [0.41, 0.18], ...ball(0.35, 0.22, 0.19, 0.25, 240, 50),
    [0.27, 0.26], [0.34, 0.28], [0.39, 0.32], [0.37, 0.36], [0.3, 0.41], [0.22, 0.46], [0.17, 0.5], [0.22, 0.54],
    [0.33, 0.57], [0.36, 0.58], [0.33, 0.59], [0.23, 0.62], ...ball(0.35, 0.685, 0.63, 0.742, 240, 50), [0.23, 0.747],
    ...ball(0.35, 0.8, 0.752, 0.86, 240, 50), [0.27, 0.865], [0.3, 0.9], K(0.31, 0.945), K(1, 0.945), K(1, 1), TOP,
  ]),
  vistaShort: smooth([
    [0.02, 0], K(0.93, 0), K(0.93, 0.03), [0.6, 0.1], [0.47, 0.15], [0.33, 0.185], ...ball(0.35, 0.225, 0.2, 0.25, 200, 50),
    [0.28, 0.26], [0.36, 0.3], [0.38, 0.32], [0.34, 0.36], [0.25, 0.4], [0.18, 0.44], [0.24, 0.48], [0.31, 0.495],
    [0.33, 0.51], [0.3, 0.525], [0.22, 0.565], ...ball(0.34, 0.635, 0.585, 0.69, 200, 50), [0.23, 0.7],
    ...ball(0.35, 0.775, 0.71, 0.835, 200, 50), [0.29, 0.86], [0.3, 0.9], K(0.31, 0.94), K(1, 0.94), K(1, 1), TOP,
  ]),
  // 071 trio (J25021), each piece scaled to its height: a thin foot disc, a long trumpet stem widening
  // to the foot, a doughnut collar, a cup ⌀ ~30 mm.
  taperTrio: smooth([
    [0.02, 0], K(1, 0), K(1, 0.015), [0.55, 0.05], [0.3, 0.1], [0.2, 0.5], [0.16, 0.8], [0.4, 0.82], [0.51, 0.85],
    [0.4, 0.87], K(0.43, 0.89), K(0.43, 1), TOP,
  ]),
  // 072 MINI ribbed (J25023): a base ring, a crisp double-cone ridge, a tall collar.
  ribbedMini: smooth([
    [0.02, 0], K(0.7, 0), K(0.7, 0.17), [0.72, 0.19], [0.83, 0.26], [0.96, 0.34], K(1, 0.385), [0.95, 0.43], [0.85, 0.52],
    [0.7, 0.59], [0.55, 0.645], K(0.49, 0.665), K(0.49, 1), TOP,
  ]),
  // 073 MINI (C1594), ⌀40: a domed foot, a bell, a waist, a rolled lip.
  miniSmooth: smooth([
    [0.02, 0], K(1, 0), K(1, 0.04), [0.7, 0.12], [0.51, 0.33], [0.8, 0.43], [0.8, 0.5], [0.55, 0.7], [0.55, 0.73],
    [0.77, 0.9], K(0.77, 1), TOP,
  ]),
};

// ── crystal candelabra stems, re-traced in mm (cycle 4) — r of the piece's half-width, z of the stem
// (stemShare × h); the crown cup stands on its top. ──
const CP = {
  // 074 FLORIDA (cla300), R 275, stem 970: a hexagonal crystal block foot ⌀152 (turned round here; the
  // six facets are batch C), a collar, a column tapering DOWN from ⌀46 to ⌀31, a flared capital, a rod,
  // a disc under the lower hub ring ⌀60, a rod, a disc under the upper hub ring ⌀50, a cone, a rod ⌀22.
  floridaStem: smooth(mm(275, 970, [
    [5.5, 0], K(72, 0), K(72, 26), K(22, 50), [20, 53], K(20, 84), K(16, 86), K(16, 94), K(15.5, 96), K(23, 466),
    K(32.5, 468), K(32.5, 472), K(13, 486), K(13, 524), K(31.5, 525), K(31.5, 541), K(30, 542), K(30, 557), K(14, 558),
    K(14, 672), K(23, 673), K(23, 689), K(25, 690), K(25, 705), [22, 707], K(11, 738), K(11, 970), K(5.5, 970),
  ])),
  // 075 MIAMI (clt327c), round ⌀350, stem 775: a two-tier clear disc foot ⌀119 / ⌀71, a collar, a round
  // column ⌀29, the lower hub ring ⌀69, the upper ring ⌀50.
  miamiStem: smooth(mm(175, 775, [
    [3.5, 0], K(59.5, 0), K(59.5, 22), K(35.5, 22), K(35.5, 35), K(15, 35), K(15, 50), K(14.5, 51), K(14.5, 459),
    K(34.5, 461), K(34.5, 491), K(14.5, 493), K(14.5, 544), K(25, 545), K(25, 560), K(14.5, 561), K(14.5, 775), K(3.5, 775),
  ])),
  // 076 NEW YORK 5 (CLT108), R 235, stem 580: a stepped domed foot ⌀128, a waist, a ring, an urn knop
  // ⌀71, a ring, a neck, a collar, a column ⌀43 to the hub ring ⌀70, a spindle to the crown.
  ny5Stem: smooth(mm(235, 580, [
    [4.7, 0], K(64, 0), K(64, 10), [60, 16], [48, 24], [34, 40], [26, 55], [24, 62], [22, 68], [21, 88], K(27, 92),
    K(27, 100), [21, 104], [18, 110], [30, 120], [35.5, 131], [33, 150], [24, 175], [14, 198], [13.5, 205], K(30, 217),
    K(30, 233), K(19, 239), [19, 266], [24, 285], K(35, 290), K(35, 306), K(21.5, 307), K(21.5, 357), K(35, 358),
    K(35, 379), K(18, 380), [18, 540], K(16, 580), K(4.7, 580),
  ])),
  // 077 QUEENS (CLT193L), R 225, stem 619: a cut-cone foot ⌀133, a ringed neck, a faceted shaft WIDEST
  // LOW (⌀53 at 160 mm, ⌀29 under the knop — the facets are batch C), a ring stack, a cut knop ⌀66, the
  // hub ring ⌀65, a vase spindle, a ring, to the crown.
  queensStem: smooth(mm(225, 619, [
    [4.5, 0], K(66, 0), K(66, 13), K(22, 54), [22, 56], [24, 62], [20, 66], [22, 70], K(19, 76), [17.5, 80], [22, 110],
    [26.5, 161], [24, 230], [19, 300], [15, 378], K(14.5, 392), K(19.5, 393), K(19.5, 424), K(29, 425), [33, 440],
    K(33, 454), K(32.5, 455), K(32.5, 469), K(10, 470), [12, 480], [16.5, 493], [14, 530], [10, 570], K(9.5, 586),
    K(13, 587), K(13, 596), K(9, 597), K(9, 619), K(4.5, 619),
  ])),
  // 078 NEW YORK 9 (CLT149L), R 225, stem 693: a stepped domed foot ⌀117, a waist, a flare ring ⌀70, a
  // bulb knop, a neck, a ring stack, an urn ⌀69, a collar, a shaft ⌀33–40, the two hub rings.
  ny9Stem: smooth(mm(225, 693, [
    [4.5, 0], K(58.5, 0), K(58.5, 10), [50, 20], [32, 38], [22, 52], [19, 60], [21, 70], K(35, 76), K(35, 94), [28, 100],
    [26, 116], [20, 132], [13.5, 141], K(23, 146), K(23, 160), K(26, 162), K(26, 170), K(20, 179), [20, 182], [28, 195],
    [34.5, 210], [30, 235], [20, 260], [17.5, 270], K(25, 280), K(25, 301), K(16, 302), [17, 350], K(20, 410),
    K(30, 411), K(30, 425), K(17, 426), K(17, 480), K(26, 482), K(26, 496), K(15, 497), K(15, 693), K(4.5, 693),
  ])),
};

/** NEW YORK's festoon chains (076, 078): nine 10 mm octagons and a 30 mm pear, ≈147 mm (batch C makes
 *  them eight a cup, long and short in turn). */
/** NEW YORK 5's chains (076, Ravid 2026-12-28: "just the hanging stones are off"), off its own photograph at
 *  1.135 px/mm: seven 10 mm octagon links and a 30 mm pear, ≈121 mm; every second one short (`shortShare`
 *  0.86: five links and the pear, ≈95 mm) — the photograph's strands run 91–126 mm. Eight round each
 *  bobeche, from its rim. */
const NY_STRAND = { run: [{ stone: { shape: "octagon" as const, sizeMm: 10 }, count: 7 }], end: { shape: "pear" as const, sizeMm: 30 }, gapMm: 3 };
/** NEW YORK 9's chains (078, Ravid 2026-12-28: "the hanging stones are not like this"), off the photograph
 *  at 1.667 px/mm: six 9 mm octagon links, a 28 mm pear, two 10 mm octagons and a 30 mm pear, ≈159 mm;
 *  every second one is short (`shortShare` 0.6: five links and the pear, ≈90 mm). Eight round each
 *  bobeche, from its rim. */
const NY9_STRAND = {
  run: [
    { stone: { shape: "octagon" as const, sizeMm: 9 }, count: 6 },
    { stone: { shape: "pear" as const, sizeMm: 28 }, count: 1 },
    { stone: { shape: "octagon" as const, sizeMm: 10 }, count: 2 },
  ],
  end: { shape: "pear" as const, sizeMm: 30 },
  gapMm: 3,
};

const CLEAR = "#EEF3F6";
const clear = (sku: string, material?: MaterialName): ShadeDef => ({
  key: "clear",
  name: "שקוף",
  swatch: CLEAR,
  photo: src(sku).photos[0],
  ...(material ? { material } : {}),
});

interface VesselSpec {
  sku: string;
  name?: string;
  d: number;
  h: number;
  depth?: number;
  profile: Pf;
  style: string;
  material: MaterialName;
  look: string;
  glass?: GlassSpec;
  gaps?: string[];
  shades?: ShadeDef[];
  category?: string;
  tags?: string[];
}

function vessel(v: VesselSpec): ProductDef {
  const s = src(v.sku);
  const oval = v.depth !== undefined;
  const appearance: AppearanceDef = {
    shape: oval ? "ellipse" : "circle",
    content: "none",
    symbolStyle: v.style,
    revolve: prof(v.profile),
    material: v.material,
  };
  return {
    key: v.sku,
    name: v.name ?? s.name,
    category: v.category ?? "vases",
    layer: "table",
    dimensions: oval ? { widthMm: v.d, depthMm: v.depth, heightMm: v.h } : { diameterMm: v.d, heightMm: v.h },
    appearance,
    // Put relief on `body.outside` so the inner glass wall stays 100% smooth (zero clipping shards or ghosting).
    ...(v.glass ? { finishes: { "body.outside": { relief: v.glass } } } : {}),
    spec: [v.look, s.text, `מק״ט ${v.sku}`, s.url].filter(Boolean).join(" · "),
    tags: v.tags ?? (v.material === "crystal" ? ["זוהר", "קלאסי"] : ["מודרני"]),
    shades: v.shades ?? [clear(v.sku, v.material)],
    stockKind: "owned",
    gaps: v.gaps ?? [],
  };
}

/** A glass candlestick holder (or set of holders at distinct heights & per-piece profiles), empty as
 *  photographed (`bare: true`, clean crystal-clear glass with zero oversized wax candles or grey nozzles). */
function holder(o: {
  sku: string;
  name?: string;
  profile: Pf;
  profiles?: Pf[];
  heights: number[];
  d: number;
  look: string;
  glass?: GlassSpec;
  material?: MaterialName;
  gaps?: string[];
  estimated?: boolean;
  hollow?: boolean;
  /** Each piece's own diameter, mm, in the order of `heights` (R7) — absent = every piece `d`. */
  diameters?: number[];
  /** Where each piece stands, mm, tallest first, the tallest at (0, 0) (R6; `lineUp`) — absent = the
   *  tallest in the middle and the rest alternating either side of it, as before. */
  place?: { x: number; y: number }[];
}): ProductDef {
  const s = src(o.sku);
  const mat = o.material ?? "glass-clear";
  // Pair each height with its own photo-traced profile and diameter (tallest first).
  const items = o.heights
    .map((h, i) => ({ h, p: o.profiles?.[i] ?? o.profile, d: o.diameters?.[i] ?? o.d }))
    .sort((a, b) => b.h - a.h);
  const [first, ...rest] = items;
  const gap = Math.round(o.d * 0.25);
  const parts: PartDef[] = rest.map((it, i) => ({
    id: `piece-${i + 2}`,
    shape: "circle",
    diameterMm: it.d,
    widthMm: it.d,
    depthMm: it.d,
    x: o.place ? o.place[i + 1].x : (i % 2 === 0 ? 1 : -1) * (o.d + gap) * Math.ceil((i + 1) / 2),
    y: o.place ? o.place[i + 1].y : 0,
    rotation: 0,
    heightMm: it.h,
    revolve: prof(it.p),
    material: mat,
  }));
  const appearance: AppearanceDef = {
    shape: "circle",
    content: "none",
    symbolStyle: "ring",
    revolve: prof(first.p),
    material: mat,
    candles: {
      holderOnly: true,
      bare: true,
      ...(o.hollow ? { hollow: true } : {}),
      ...(parts.length ? { holderSet: true } : {}),
    },
    ...(o.glass ? { glass: o.glass as AppearanceDef["glass"] } : {}),
    ...(parts.length ? { parts } : {}),
  };
  const set = o.heights.length > 1 ? `סט של ${o.heights.length} — גבהים ${o.heights.map((h) => h / 10).join(" / ")} ס״מ` : "";
  return {
    key: o.sku,
    name: o.name ?? s.name,
    category: "candlesticks",
    layer: "table",
    dimensions: { diameterMm: first.d, heightMm: first.h },
    categoryFields: { arms: 1 },
    appearance,
    spec: [o.look, set, s.text, o.estimated ? "מידות משוערות (הספק לא פרסם מידות)" : "", `מק״ט ${o.sku}`, s.url].filter(Boolean).join(" · "),
    tags: ["קלאסי"],
    shades: [clear(o.sku, mat)],
    stockKind: "owned",
    estimated: o.estimated,
    gaps: [...(o.estimated ? ["sizes-estimated"] : []), ...(o.gaps ?? [])],
  };
}

/** A crystal candelabrum: curved 3D tube crystal arms, bobeche drip cups, tulip or straight glass
 *  wind guards, and faceted hanging crystal drops on a sculpted crystal baluster stem. */
function candelabrum(o: {
  sku: string;
  style: string;
  arms: number;
  w: number;
  d?: number;
  h: number;
  look: string;
  gaps: string[];
  candles: Record<string, unknown>;
  profile?: Pf;
  /** Its parts' own forms — an arm's traced line, a drop strand (lib/catalog/part-forms.ts). */
  forms?: Record<string, PartForm>;
}): ProductDef {
  const s = src(o.sku);
  const round = o.d === undefined;
  return {
    key: o.sku,
    name: s.name.replace(/\s+/g, " ").trim(),
    category: "candlesticks",
    layer: "table",
    dimensions: round ? { diameterMm: o.w, heightMm: o.h } : { widthMm: o.w, depthMm: o.d, heightMm: o.h },
    categoryFields: { arms: o.arms },
    appearance: {
      shape: round ? "circle" : "rect",
      content: "none",
      symbolStyle: o.style,
      material: "crystal",
      candles: o.candles,
      ...(o.profile ? { revolve: prof(o.profile) } : {}),
      ...(o.forms ? { forms: o.forms } : {}),
    },
    spec: [o.look, s.text, "מידות משוערות (הספק לא פרסם מידות)", `מק״ט ${o.sku}`, s.url].filter(Boolean).join(" · "),
    tags: ["זוהר", "קלאסי"],
    shades: [{ key: "clear", name: "קריסטל שקוף", swatch: CLEAR, photo: s.photos[0], material: "crystal" }],
    stockKind: "owned",
    estimated: true,
    gaps: ["sizes-estimated", ...o.gaps],
  };
}

const glassItem = (
  sku: string,
  d: number,
  h: number,
  profile: Pf,
  style: string,
  look: string,
  glass?: GlassSpec,
  material: MaterialName = "glass-clear",
  name?: string,
  shades?: ShadeDef[],
): ProductDef =>
  vessel({ sku, d, h, profile, style, material, look, glass, category: "tableware", name, shades });

const crystal = (
  sku: string,
  d: number,
  h: number,
  profile: Pf,
  style: string,
  look: string,
  glass?: GlassSpec,
  name?: string,
): ProductDef =>
  vessel({ sku, d, h, profile, style, material: "crystal", look, glass, name });

const cyl = (sku: string, d: number, h: number, name?: string, glass: GlassSpec = { floorZ: 0.05, wallMm: 2.5 }): ProductDef =>
  vessel({
    sku,
    d,
    h,
    profile: P.cylinder,
    style: "cylinder",
    material: "glass-clear",
    look: "צילינדר זכוכית שקופה ישר",
    glass,
    name,
  });

/** A hurricane glass sleeve (OPEN AT BOTH ENDS — no base slab!), with clear, ribbed, grey & honey shades. */
function hurricane(
  key: string,
  d: number,
  h: number,
  versions: { sku: string; key: string; name: string; swatch: string; material: MaterialName }[],
): ProductDef {
  const first = src(versions[0].sku);
  const codes = versions.map((v) => v.sku).join(", ");
  const openBase: GlassSpec = { openBottom: true, wallMm: 2.2 };
  return {
    key,
    name: `הוריקן פתוח 2 כיוונים ${d / 10}×${h / 10}`,
    category: "vases",
    layer: "table",
    dimensions: { diameterMm: d, heightMm: h },
    appearance: {
      shape: "circle",
      content: "none",
      symbolStyle: "cylinder",
      revolve: prof(P.openCylinder),
      material: "glass-clear",
    },
    finishes: { "body.outside": { relief: openBase } },
    spec: [`שרוול זכוכית פתוח משני הצדדים, קוטר ${d / 10} ס״מ, גובה ${h / 10} ס״מ`, `מק״ט ${codes}`, first.url].join(" · "),
    tags: ["מודרני"],
    shades: versions.map((v) => ({
      key: v.key,
      name: v.name,
      swatch: v.swatch,
      photo: src(v.sku).photos[0],
      material: v.material,
      ...(v.key === "ribbed"
        ? {
            finishes: {
              "body.outside": {
                relief: { relief: "ribbed", count: 22, depthMm: 1.5, openBottom: true, wallMm: 2.2, zMin: 0.02, zMax: 0.98 },
              },
            },
          }
        : {}),
    })),
    stockKind: "owned",
    gaps: [],
  };
}

const CLR = { key: "clear", name: "שקוף", swatch: CLEAR, material: "glass-clear" as MaterialName };
const RIB = { key: "ribbed", name: "פסים", swatch: CLEAR, material: "glass-clear" as MaterialName };
const GREY = { key: "grey", name: "אפור", swatch: "#6E7277", material: "glass-tinted" as MaterialName };
const HONEY = { key: "honey", name: "דבש", swatch: "#C9A15A", material: "glass-tinted" as MaterialName };

/** MIAMI's coloured tapers (075, Ravid 2026-12-28: "keep the colourful candles"), one a cup in the order the
 *  tiered piece builds them: the lower ring from −60° round by 60° (+y toward the camera: back right, right,
 *  front right, front left, left, back left), the upper ring the same, then the crown — as photographed:
 *  low taupe, peach, sage, brick, green, black; high grey-brown (hidden), black, brick, rose, aubergine,
 *  navy; the crown taupe. */
const MIAMI_TAPERS = [
  "#a68472", "#c89d7c", "#8a9486", "#7a3040", "#3e5641", "#2f2c2b",
  "#6e5c55", "#2f2c2b", "#7a3040", "#b87a74", "#5c2733", "#243b55",
  "#9d8370",
];

const products: ProductDef[] = [
  // ── פמוטים: glass holders and multi-piece sets (empty, crystal-clear, distinct per-piece profiles) ──
  // Each set stands as photographed, left to right (R6 — `lineUp`, +y toward the camera).
  holder({
    sku: "J25021-SET",
    profile: HP.taperTrio,
    heights: [260, 230, 200],
    d: 80,
    // Medium left, short in front in the middle, tall right.
    place: lineUp([1, 2, 0], [80, 80, 80], { 2: 40 }),
    look: "שלושה פמוטי נר דק על רגל דקה ובסיס עגול שטוח, זכוכית שקופה",
  }),
  holder({
    sku: "J25023",
    profile: HP.ribbedMini,
    heights: [50],
    d: 90,
    material: "crystal",
    glass: { relief: "ribbed", count: 28, depthMm: 1.8, zMin: 0.04, zMax: 0.96 },
    look: "פמוט נמוך דמוי קריסטל בפסים, שתי קומות",
    estimated: true,
  }),
  holder({
    sku: "C17213-SET",
    profile: HP.royalTall,
    profiles: [HP.royalTall, HP.royalMed, HP.royalShort],
    heights: [250, 180, 130],
    d: 100,
    diameters: [100, 100, 86],
    place: lineUp([0, 1, 2], [100, 100, 86]),
    glass: { relief: "fluted", count: 10, depthMm: 1.5, zMin: 0.22, zMax: 0.76 },
    look: "שלושה פמוטי נר דק בצורת בלוסטר מחורץ",
    estimated: true,
  }),
  holder({
    sku: "C1594",
    profile: HP.miniSmooth,
    heights: [50],
    d: 40,
    look: "פמוט זכוכית קטן לנר דק",
    estimated: true,
  }),
  holder({
    sku: "C16785-SET",
    profile: HP.jimmyTall,
    profiles: [HP.jimmyTall, HP.jimmyShort],
    heights: [300, 200],
    d: 100,
    place: lineUp([0, 1], [100, 100]),
    glass: { relief: "hobnail", count: 16, depthMm: 2.0, zMin: 0.44, zMax: 0.68 },
    look: "שני פמוטים לנר עבה עם כדור נקודות (hobnail) באמצע",
    estimated: true,
  }),
  holder({
    sku: "J24127-SET",
    profile: HP.golden,
    heights: [300, 260, 220],
    d: 110,
    // Tall left, short in the middle set forward, medium right.
    place: lineUp([0, 2, 1], [110, 110, 110], { 2: 60 }),
    look: "שלושה פמוטים לנר עבה, בטן בלוסטר רחבה",
    estimated: true,
  }),
  holder({
    sku: "J24128-SET",
    profile: HP.horizon,
    heights: [300, 250, 180],
    d: 125,
    diameters: [125, 96, 77],
    // Tall left, short in the middle set forward, medium right.
    place: lineUp([0, 2, 1], [125, 96, 77], { 2: 50 }),
    glass: { relief: "ribbed", count: 16, depthMm: 1.6, zMin: 0.1, zMax: 0.76 },
    look: "שלושה פמוטי נר דק — עמוד זכוכית מחורץ על בסיס מדורג",
    estimated: true,
  }),
  holder({
    sku: "C16784-SET",
    profile: HP.epicTall,
    profiles: [HP.epicTall, HP.epicShort],
    heights: [330, 250],
    d: 125,
    place: lineUp([0, 1], [125, 125]),
    glass: { relief: "hobnail", count: 16, depthMm: 2.1, zMin: 0.44, zMax: 0.68 },
    look: "שני פמוטים לנר עבה עם כדור נקודות (hobnail)",
    estimated: true,
  }),
  holder({
    sku: "C15993-SET",
    profile: HP.vistaTall,
    profiles: [HP.vistaTall, HP.vistaMed, HP.vistaShort],
    heights: [300, 240, 200],
    d: 100,
    place: lineUp([0, 1, 2], [100, 100, 100]),
    glass: { relief: "fluted", count: 12, depthMm: 1.4, zMin: 0.22, zMax: 0.56 },
    look: "שלושה פמוטים לנר עבה — שני כדורים חלקים מעל עמוד בלוסטר מחורץ",
    estimated: true,
  }),
  holder({
    sku: "C14737-SET",
    profile: HP.oasis3,
    profiles: [HP.oasis3, HP.oasis2, HP.oasis1],
    heights: [150, 120, 100],
    d: 80,
    place: lineUp([0, 1, 2], [80, 80, 80]),
    look: "שלושה פמוטים נמוכים לנר עבה — 3/2/1 כדורי חריטת קריסטל על רגל פעמון",
    estimated: true,
  }),
  holder({
    sku: "C14437-SET",
    profile: HP.havenTall,
    profiles: [HP.havenTall, HP.havenShort],
    heights: [200, 140],
    d: 100,
    place: lineUp([0, 1], [100, 100]),
    look: "שני פמוטים לנר עבה — 2 כדורים בגבוה וכדור אחד בנמוך",
    estimated: true,
  }),
  holder({
    sku: "C15506-SET",
    profile: HP.seattleTall,
    profiles: [HP.seattleTall, HP.seattleShort],
    heights: [300, 270],
    d: 100,
    place: lineUp([0, 1], [100, 100]),
    look: "שני פמוטים לנר עבה — כדורים חלקים וטבעות דיסק בעמוד",
    estimated: true,
  }),
  holder({
    sku: "C8697-SET",
    profile: HP.grace,
    heights: [300, 220, 200],
    d: 100,
    place: lineUp([0, 1, 2], [100, 100, 100]),
    glass: { relief: "fluted", count: 12, depthMm: 1.5, zMin: 0.22, zMax: 0.74 },
    look: "שלושה פמוטים לנר עבה, עמוד בלוסטר מחורץ מתרחב",
    estimated: true,
  }),

  // ── crystal candelabra (smooth 3D curved tube arms, bobeche cups, tulip/cylinder guards & drops) ──
  // Cycle 4 (batch A): heights, hubs, reaches and each arm's line re-traced off the photographs (Ravid:
  // the arms' curve and the base were off). A tier's `offsetDeg` turns its arms as the photograph does,
  // +y toward the camera. The chrome hub rings, a faceted foot, nozzles and the scalloped chimneys
  // are code (batch C); until then the hubs and feet are turned into the stem in clear crystal.
  candelabrum({
    sku: "CLT149L",
    style: "tiered",
    arms: 9,
    w: 450,
    h: 900,
    look: "9 קנים בשתי קומות, זכוכית מגן צבעוני על כל קנה, טיפות קריסטל תלויות, עמוד קריסטל",
    gaps: [],
    candles: {
      bare: true,
      guard: "tulip",
      guardDiameterMm: 72,
      guardHeightMm: 195,
      drops: "full",
      // The cut pan under each cup is ⌀ 90 in the photograph, its chains hung from its rim, long and
      // short in turn, eight a pan (Ravid, 2026-12-28).
      bobecheMm: 90,
      dropsPer: 8,
      shortShare: 0.6,
      armShape: "curve",
      bobeche: true,
      stemShare: 0.77,
      tiers: [
        { count: 4, reachShare: 0.756, zShare: 0.54, hubShare: 0.465 },
        { count: 4, reachShare: 0.67, zShare: 0.617, hubShare: 0.543, offsetDeg: 45 },
      ],
    },
    profile: CP.ny9Stem,
    forms: {
      // Out of the hub over a hump, down into a deep dip below it, up to the cup (both tiers, scaled).
      arms: armForm(170, 67.5, [[22, 12], [43, 33], [60, 30], [85, 9], [105, -22], [122, -39], [140, -38], [155, -28], [166, -10], [170, 10], [170, 33]], [16, 14]),
      drops: { strand: NY9_STRAND },
    },
  }),
  candelabrum({
    sku: "CLT304",
    style: "rods",
    arms: 6,
    w: 300,
    d: 150,
    h: 1000,
    look: "שישה מוטות אקריליק/קריסטל בגבהים מדורגים ב-2×3 על בסיס מלבני, צילינדר זכוכית על כל מוט",
    gaps: [],
    candles: {
      bare: true,
      layout: "grid2x3",
      guard: "cylinder",
      guardDiameterMm: 62,
      guardHeightMm: 230,
      heights: "typed",
      // The back row (left → right), then the front row directly before it, at the photograph's heights
      // (Ravid: one row behind the other, not staggered).
      stepHeightsMm: [781, 636, 741, 577, 479, 433],
    },
  }),
  candelabrum({
    sku: "CLT108",
    style: "sleeves",
    arms: 5,
    w: 470,
    h: 800,
    look: "5 קנים — מרכזי גבוה וארבעה סביבו, מגן זכוכית צבעוני, טיפות קריסטל",
    gaps: [],
    candles: {
      bare: true,
      guard: "tulip",
      guardDiameterMm: 84,
      guardHeightMm: 218,
      drops: "full",
      // The cut pan under each cup is ⌀ ~105 in the photograph, its chains hung from its rim, long and
      // short in turn, eight a pan (Ravid, 2026-12-28).
      bobecheMm: 106,
      dropsPer: 8,
      shortShare: 0.86,
      armShape: "curve",
      bobeche: true,
      stemShare: 0.725,
      tiers: [{ count: 4, reachShare: 0.851, zShare: 0.541, hubShare: 0.461, offsetDeg: -23.6 }],
    },
    profile: CP.ny5Stem,
    forms: {
      // Up out of the hub over a hump, down through an S below it, up under the cup's stack.
      arms: armForm(200, 64, [[23, 5], [37, 33], [57, 42], [81, 38], [106, 18], [122, 1], [136, -22], [153, -33], [171, -27], [183, -14], [192, 3], [198, 12], [200, 32]], [16, 13]),
      drops: { strand: NY_STRAND },
    },
  }),
  candelabrum({
    sku: "CLT193L",
    style: "sleeves",
    arms: 5,
    w: 450,
    h: 850,
    look: "5 קנים על זרועות מעוגלות, צילינדר זכוכית גבוה על כל קנה, עמוד קריסטל",
    gaps: [],
    candles: {
      bare: true,
      guard: "cylinder",
      guardDiameterMm: 78,
      guardHeightMm: 225,
      armShape: "curve",
      bobeche: true,
      stemShare: 0.728,
      tiers: [{ count: 4, reachShare: 0.827, zShare: 0.65, hubShare: 0.545, offsetDeg: 30 }],
    },
    profile: CP.queensStem,
    forms: {
      // One plain S (Ravid, 2026-12-28: "the arm should be a simple S shape" — no loop at its foot): up out
      // of the hub over a hump, down into one dip under it, up through the knop to the cup. Off the
      // photograph (~0.95 px/mm): the hump's top 61 mm out and 51 up, the dip's bottom 133 out and 28 under.
      arms: armForm(186, 89, [[22, 14], [40, 38], [61, 51], [80, 42], [96, 16], [114, -12], [133, -28], [155, -27], [173, -10], [184, 20]], [15, 13]),
    },
  }),
  candelabrum({
    sku: "clt327c",
    style: "tiered",
    arms: 13,
    w: 350,
    h: 1000,
    look: "13 קנים בשלוש קומות — 6, 6 ואחד ישר במרכז — על זרועות קריסטל מעוגלות לנרות דקים, עמוד קריסטל עגול גבוה",
    gaps: [],
    candles: {
      kind: "taper",
      heightMm: 230,
      // Built like FLORIDA (Ravid, 2026-12-26): a round column, a ring of 6 J/U arms, a ring of 6 clearly
      // higher, one straight crown candle. Each tier's own J: out level from its hub, up at full reach
      // (`dipShare` 0 — no dip under the hub).
      armShape: "curve",
      bobeche: true,
      stemShare: 0.775,
      tiers: [
        { count: 6, reachShare: 0.937, zShare: 0.571, hubShare: 0.476, offsetDeg: 30, dipShare: 0 },
        { count: 6, reachShare: 0.63, zShare: 0.712, hubShare: 0.552, offsetDeg: 30, dipShare: 0 },
      ],
      taperPalette: MIAMI_TAPERS,
    },
    profile: CP.miamiStem,
  }),
  candelabrum({
    sku: "cla300",
    style: "tiered",
    arms: 13,
    w: 550,
    h: 1000,
    look: "13 קנים עם כוסות בובש קריסטל, זרועות מעוגלות בשתי קומות",
    gaps: [],
    candles: {
      bare: true,
      armShape: "curve",
      bobeche: true,
      stemShare: 0.97,
      // The two rings stand one above the other (each upper arm over a lower one), turned 15° off the
      // camera as photographed.
      tiers: [
        { count: 6, reachShare: 0.68, zShare: 0.743, hubShare: 0.55, offsetDeg: 15 },
        { count: 6, reachShare: 0.527, zShare: 0.855, hubShare: 0.697, offsetDeg: 15 },
      ],
    },
    profile: CP.floridaStem,
    forms: {
      // J/U: out of the hub level, curving up to vertical at full reach, straight up to the cup.
      arms: armForm(187, 193, [[26, 0], [65, 5], [104, 14], [135, 29], [159, 52], [175, 80], [184, 119], [186.5, 160]], [15, 14]),
    },
  }),

  // ── כוסות (19 tableware products) ──────────────────────────────────────────────────────────
  glassItem("ES8040A", 70, 115, P.madridStemless, "vase", "כוס יין ללא רגל, דופן עם פסים עדינים", {
    relief: "ribbed", count: 28, depthMm: 1.0, zMin: 0.1, zMax: 0.95, floorZ: 0.08, wallMm: 2.0,
  }),
  glassItem("DSJ0315", 90, 215, P.berlinWine, "trumpet", "כוס יין על רגל, גביע שקוף בחריטת קריסטל", {
    relief: "cut", count: 14, depthMm: 2.2, zMin: 0.48, zMax: 0.78, floorZ: 0.48, wallMm: 2.2,
  }, "crystal"),
  glassItem("EJ8035A", 75, 200, P.madridWine, "trumpet", "כוס יין על רגל, גביע גבוה בפסים עדינים", {
    relief: "ribbed", count: 28, depthMm: 1.1, zMin: 0.48, zMax: 0.96, floorZ: 0.46, wallMm: 2.0,
  }),
  glassItem(
    "KB171-3N",
    80,
    170,
    P.greeceGoblet,
    "trumpet",
    "גביע על רגל קצרה, זכוכית כחולה־אפורה שקופה בתבליט גלים",
    { relief: "swirl", count: 18, depthMm: 1.8, zMin: 0.38, zMax: 0.93, floorZ: 0.37, wallMm: 2.6 },
    "glass-tinted",
    undefined,
    [{ key: "blue", name: "כחול אפרפר", swatch: "#526d88", photo: src("KB171-3N").photos[0], material: "glass-tinted" }],
  ),
  glassItem("DSJ0231", 100, 165, P.barcelonaCoupe, "trumpet", "כוס קופה (מרטיני) — קערה רדודה מחורצת על רגל", {
    relief: "ribbed", count: 24, depthMm: 1.8, zMin: 0.65, zMax: 0.96, floorZ: 0.64, wallMm: 2.2,
  }, "crystal"),
  glassItem("DSJ0324", 100, 145, P.hawaiiCoupe, "trumpet", "כוס קופה נמוכה, קערה בחריטת קריסטל", {
    relief: "cut", count: 14, depthMm: 2.0, zMin: 0.56, zMax: 0.82, floorZ: 0.55, wallMm: 2.4,
  }, "crystal"),
  glassItem("DSJ0123", 115, 170, P.ibizaMartini, "trumpet", "כוס מרטיני — חרוט בחריטת קריסטל על רגל", {
    relief: "cut", count: 14, depthMm: 1.8, zMin: 0.57, zMax: 0.8, floorZ: 0.57, wallMm: 2.0,
  }, "crystal"),
  glassItem("60138", 59, 137, P.classicHighball, "cylinder", "כוס הייבול חלקה", {
    floorZ: 0.09, wallMm: 2.0,
  }),
  glassItem("J25125", 70, 130, P.luxeHighball, "cylinder", "כוס הייבול בחריטת קריסטל", {
    relief: "cut", count: 14, depthMm: 2.2, zMin: 0.06, zMax: 0.68, floorZ: 0.09, wallMm: 2.4,
  }, "crystal"),
  glassItem("J25124", 65, 125, P.tetaHighball, "cylinder", "כוס הייבול, בסיס יהלומים", {
    relief: "cut", count: 14, depthMm: 2.4, zMin: 0.06, zMax: 0.34, floorZ: 0.09, wallMm: 2.4,
  }, "crystal"),
  glassItem("J25123", 65, 140, P.vermontHighball, "cylinder", "כוס הייבול בפסים", {
    relief: "ribbed", count: 18, depthMm: 1.4, zMin: 0.06, zMax: 0.96, floorZ: 0.09, wallMm: 2.2,
  }),
  glassItem("J25122", 70, 185, P.seraGoblet, "trumpet", "כוס על רגל, גביע צר ב-10 פאנלים", {
    relief: "fluted", count: 10, depthMm: 3.2, zMin: 0.48, zMax: 0.97, floorZ: 0.47, wallMm: 2.4,
  }, "crystal"),
  glassItem("VZ8185", 90, 185, P.vermontGoblet, "trumpet", "כוס גביע על רגל עם טבעת כדור, פסים", {
    relief: "ribbed", count: 16, depthMm: 1.6, zMin: 0.46, zMax: 0.94, floorZ: 0.46, wallMm: 2.4,
  }),
  glassItem("J25120", 80, 155, P.diamondGoblet, "trumpet", "גביע על רגל עם כפתור, חריטת יהלומים", {
    relief: "cut", count: 10, depthMm: 2.6, zMin: 0.43, zMax: 0.93, floorZ: 0.42, wallMm: 2.6,
  }, "crystal"),
  glassItem("J24134", 85, 100, P.whiskey24134, "vase", "כוס וויסקי בחריטת קריסטל", {
    relief: "cut", count: 14, depthMm: 2.4, zMin: 0.1, zMax: 0.92, floorZ: 0.14, wallMm: 3.0,
  }, "crystal"),
  glassItem("J24133", 85, 200, P.goblet24133, "trumpet", "גביע גבוה מדורג בחריטת קריסטל", {
    relief: "cut", count: 12, depthMm: 2.5, zMin: 0.36, zMax: 0.86, floorZ: 0.4, wallMm: 2.4,
  }, "crystal"),
  glassItem("J24132", 85, 200, P.goblet24132, "trumpet", "כוס יין על רגל, גביע מחורץ מתרחב", {
    relief: "fluted", count: 14, depthMm: 3.2, zMin: 0.48, zMax: 0.95, floorZ: 0.48, wallMm: 2.4,
  }, "crystal"),
  glassItem("J23343-A", 90, 200, P.gold23343, "trumpet", "כוס יין חלקה מתרחבת עם שפת זהב וזוג טבעות זהב ברגל", {
    rimBand: "#d4af37",
    bands: [
      { z: 0.445, colour: "#d4af37", thickMm: 2.6 },
      { z: 0.48, colour: "#d4af37", thickMm: 2.6 },
    ],
    floorZ: 0.5,
    wallMm: 2.0,
  }),
  vessel({
    sku: "J24124-PURPLE",
    name: "כוס דגם UNIC",
    category: "tableware",
    d: 85,
    h: 150,
    profile: P.unicGoblet,
    style: "trumpet",
    material: "glass-tinted",
    look: "גביע על רגל בתבליט, זכוכית צבעונית שקופה",
    glass: { relief: "fluted", count: 12, depthMm: 2.0, zMin: 0.4, zMax: 0.94, floorZ: 0.4, wallMm: 2.6 },
    shades: [
      { key: "purple", name: "סגול", swatch: "#7a5562", photo: src("J24124-PURPLE").photos[0], material: "glass-tinted" },
      { key: "blue", name: "כחול", swatch: "#4e738f", photo: src("J24124-BLUE").photos[0], material: "glass-tinted" },
      { key: "green", name: "ירוק בהיר", swatch: "#8f9d64", photo: src("J24124-GREEN").photos[0], material: "glass-tinted" },
    ],
  }),

  // ── דמוי קריסטל: bowls, vases, stands, votive ────────────────────────────────────────────
  crystal("J25020-S", 195, 150, P.compote, "pedestal", "קערה פחוסה על רגל, חריטת יהלומים — קטנה מתוך סט", {
    relief: "cut", count: 20, depthMm: 2.6, zMin: 0.5, zMax: 0.86, floorZ: 0.42, wallMm: 3.2,
  }),
  crystal("J25020-L", 250, 180, P.compote, "pedestal", "קערה פחוסה על רגל, חריטת יהלומים — גדולה מתוך סט", {
    relief: "cut", count: 22, depthMm: 3.0, zMin: 0.5, zMax: 0.86, floorZ: 0.42, wallMm: 3.4,
  }),
  holder({
    sku: "J25022",
    profile: HP.votiveRibbed,
    heights: [95],
    d: 75,
    material: "crystal",
    hollow: true,
    // Rounded convex lobes meeting in fine grooves (`fluted`), not narrow ribs on flat valleys.
    glass: { relief: "fluted", count: 30, depthMm: 2.4, zMin: 0.08, zMax: 0.94 },
    look: "כוס לנר בפסים — כוס ווטיב חביתית מחורצת",
  }),
  crystal("J251001-B", 110, 340, P.echoFooted, "vase", "ואזה על רגל ECHO — פסים, צוואר מצר וצווארון, רגל מחורצת", {
    relief: "ribbed", count: 18, depthMm: 3.2, zMin: 0.04, zMax: 0.9, floorZ: 0.22, wallMm: 3.0,
  }),
  crystal("J251001-S", 135, 400, P.echoFooted, "vase", "ואזה על רגל ECHO — פסים, צוואר מצר וצווארון, רגל מחורצת", {
    relief: "ribbed", count: 18, depthMm: 3.4, zMin: 0.04, zMax: 0.9, floorZ: 0.22, wallMm: 3.0,
  }),
  crystal("J251002-B", 135, 300, P.echo, "vase", "ואזה ECHO — פסים, מתרחבת לכתף ונסגרת לצוואר חלק", {
    relief: "ribbed", count: 18, depthMm: 3.6, zMin: 0.04, zMax: 0.88, floorZ: 0.08, wallMm: 3.0,
  }),
  crystal("J251002-S", 110, 240, P.echo, "vase", "ואזה ECHO — פסים, מתרחבת לכתף ונסגרת לצוואר חלק", {
    relief: "ribbed", count: 18, depthMm: 3.2, zMin: 0.04, zMax: 0.88, floorZ: 0.08, wallMm: 2.8,
  }),
  crystal("J251004", 60, 125, P.bottle, "vase", "בקבוק פסים, פיה צרה 2.5 ס״מ, 200 מ״ל", {
    relief: "ribbed", count: 24, depthMm: 2.0, zMin: 0.03, zMax: 0.65, floorZ: 0.08, wallMm: 2.4,
  }),
  crystal("J251006", 130, 360, P.linoy, "trumpet", "ואזה גבוהה על רגל, פסים, שפה משוננת", {
    relief: "fluted", count: 14, depthMm: 3.2, rim: "scalloped", rimCount: 14, rimDepthMm: 9, zMin: 0.04, zMax: 0.98, floorZ: 0.27, wallMm: 3.0,
  }),
  crystal("J251007-29", 180, 290, P.marcoPolo, "urn", "מרקו פולו — גביע מחורץ על רגל, שפה פתוחה", {
    relief: "fluted", count: 18, depthMm: 3.2, zMin: 0.05, zMax: 0.94, floorZ: 0.32, wallMm: 3.2,
  }),
  crystal("J251007-23", 150, 230, P.marcoPolo, "urn", "מרקו פולו — גביע מחורץ על רגל, שפה פתוחה", {
    relief: "fluted", count: 18, depthMm: 2.8, zMin: 0.05, zMax: 0.94, floorZ: 0.32, wallMm: 3.0,
  }),
  crystal("J251007-19", 120, 190, P.marcoPolo, "urn", "מרקו פולו — גביע מחורץ על רגל, שפה פתוחה", {
    relief: "fluted", count: 18, depthMm: 2.4, zMin: 0.05, zMax: 0.94, floorZ: 0.32, wallMm: 2.8,
  }),
  crystal("J251008-S", 125, 240, P.celio, "trumpet", "אגרטל celio — בטן עלים עגולה, טבעת חרוזים, צוואר חצוצרה מחורץ על רגל פעמון", {
    relief: "fluted", count: 18, depthMm: 3.0, zMin: 0.05, zMax: 0.96, floorZ: 0.28, wallMm: 3.0, beadRing: { z: 0.54, count: 10, radiusMm: 4.5 },
  }),
  crystal("J251008-L", 150, 300, P.celio, "trumpet", "אגרטל celio — בטן עלים עגולה, טבעת חרוזים, צוואר חצוצרה מחורץ על רגל פעמון", {
    relief: "fluted", count: 18, depthMm: 3.4, zMin: 0.05, zMax: 0.96, floorZ: 0.28, wallMm: 3.2, beadRing: { z: 0.54, count: 10, radiusMm: 5.5 },
  }),
  crystal("J251009-14", 130, 140, P.trapeze, "pedestal", "קערה טרפז על רגל, פסים, שפה משוננת", {
    relief: "ribbed", count: 22, depthMm: 2.6, rim: "scalloped", rimCount: 22, rimDepthMm: 5, zMin: 0.06, zMax: 0.98, floorZ: 0.45, wallMm: 3.0,
  }),
  crystal("J251009-21", 255, 210, P.trapeze, "pedestal", "קערה טרפז על רגל, פסים, שפה משוננת", {
    relief: "ribbed", count: 24, depthMm: 3.2, rim: "scalloped", rimCount: 24, rimDepthMm: 7, zMin: 0.06, zMax: 0.98, floorZ: 0.45, wallMm: 3.2,
  }),
  crystal("VZ1441-25", 200, 250, P.urnWide, "urn", "מרקו פולו פחוס — כד רחב על רגל קצרה, שפה מגולגלת", {
    relief: "fluted", count: 18, depthMm: 3.6, zMin: 0.06, zMax: 0.9, floorZ: 0.36, wallMm: 3.2,
  }),
  crystal("VZ1441-19", 150, 190, P.urnWide, "urn", "מרקו פולו פחוס — כד רחב על רגל קצרה, שפה מגולגלת", {
    relief: "fluted", count: 18, depthMm: 3.2, zMin: 0.06, zMax: 0.9, floorZ: 0.36, wallMm: 3.0,
  }),
  crystal("VZ1441", 130, 100, P.urnWide, "urn", "מרקו פולו פחוס קטן — כד רחב על רגל קצרה", {
    relief: "fluted", count: 18, depthMm: 2.6, zMin: 0.06, zMax: 0.9, floorZ: 0.36, wallMm: 2.8,
  }),
  crystal("J251015", 290, 120, P.cakeStand, "pedestal", "מגש עוגה עגול שטוח על רגל, פסים רדיאליים", {
    relief: "ribbed", count: 36, depthMm: 2.2, zMin: 0.06, zMax: 0.98, floorZ: 0.84, wallMm: 3.2,
  }, "מגש עגול דמוי קריסטל על רגל 29 — שטוח"),
  crystal("J251011", 290, 120, P.crownBowlStand, "pedestal", "קערה רדודה עם שפת כתר על רגל", {
    relief: "fluted", count: 24, depthMm: 3.2, rim: "scalloped", rimCount: 24, rimDepthMm: 9, zMin: 0.06, zMax: 0.98, floorZ: 0.56, wallMm: 3.2,
  }, "מגש עגול דמוי קריסטל על רגל 29 — שפת כתר"),
  crystal("J251016", 220, 200, P.deepBowlFoot, "pedestal", "קערה עגולה עמוקה על רגל, תבליט עלי כותרת ושפת כתר משוננת", {
    relief: "fluted", count: 20, depthMm: 3.6, rim: "scalloped", rimCount: 20, rimDepthMm: 12, zMin: 0.06, zMax: 0.98, floorZ: 0.44, wallMm: 3.4,
  }),
  vessel({
    sku: "J251008",
    d: 280,
    depth: 215,
    h: 140,
    profile: P.boatBowl,
    style: "pedestal",
    material: "crystal",
    look: "קערה אובלית (סירה) על רגל, שפה משוננת",
    glass: { relief: "fluted", count: 20, depthMm: 3.6, rim: "scalloped", rimCount: 20, rimDepthMm: 11, zMin: 0.06, zMax: 0.98, floorZ: 0.44, wallMm: 3.4 },
  }),
  crystal("J251010", 225, 120, P.cakeStand, "pedestal", "מגש עוגה עגול על רגל, פסים רדיאליים", {
    relief: "ribbed", count: 32, depthMm: 2.0, zMin: 0.06, zMax: 0.98, floorZ: 0.84, wallMm: 3.0,
  }),
  crystal("J251017", 320, 125, P.cakeStand, "pedestal", "מגש עוגה עגול גדול על רגל, פסים רדיאליים", {
    relief: "ribbed", count: 38, depthMm: 2.4, zMin: 0.06, zMax: 0.98, floorZ: 0.84, wallMm: 3.4,
  }),
  // Named by the leg (Ravid, 2026-12-26: the supplier calls both "מגש מלבן דמוי קריסטל על רגל").
  trayOnFoot("J251012-38", 380, 170, 120, "round", "מגש מלבן דמוי קריסטל על רגל עגולה"),
  trayOnFoot("J251012-34", 340, 170, 90, "square", "מגש מלבן דמוי קריסטל על רגל מרובעת"),

  // ── tall vases ────────────────────────────────────────────────────────────────────────────
  crystal("VZ399-90", 150, 900, P.bionce, "trumpet", "ואזה bionce — צינור מחורץ על רגל פעמון", {
    relief: "ribbed", count: 20, depthMm: 2.8, zMin: 0.19, zMax: 0.99, floorZ: 0.19, wallMm: 3.0,
  }),
  crystal("VZ399-80", 150, 800, P.bionce, "trumpet", "ואזה bionce — צינור מחורץ על רגל פעמון", {
    relief: "ribbed", count: 20, depthMm: 2.8, zMin: 0.19, zMax: 0.99, floorZ: 0.19, wallMm: 3.0,
  }),
  crystal("VZ399-65", 150, 650, P.bionce65, "trumpet", "ואזה bionce — צינור מחורץ על רגל פעמון", {
    relief: "ribbed", count: 20, depthMm: 2.8, zMin: 0.255, zMax: 0.99, floorZ: 0.255, wallMm: 3.0,
  }),
  vessel({
    sku: "VZ1088-100",
    d: 270,
    h: 1000,
    profile: P.coni,
    style: "trumpet",
    material: "glass-clear",
    look: "ואזת חצוצרה — גבעול צר ופה רחב על רגל עגולה",
    glass: { floorZ: 0.06, wallMm: 2.4 },
  }),
  vessel({
    sku: "VZ1088-76",
    d: 270,
    h: 760,
    profile: P.coni,
    style: "trumpet",
    material: "glass-clear",
    look: "ואזת חצוצרה — גבעול צר ופה רחב על רגל עגולה",
    glass: { floorZ: 0.06, wallMm: 2.4 },
  }),
  crystal("bb700-80", 230, 800, P.daVinci, "trumpet", "ואזה דה וינצ׳י — חצוצרה מחורצת עם כדור קריסטל, רגל פעמון", {
    relief: "fluted", count: 14, depthMm: 3.0, zMin: 0.42, zMax: 0.99, floorZ: 0.42, wallMm: 3.0,
  }),
  crystal("bb700-100", 230, 1000, P.daVinci, "trumpet", "ואזה דה וינצ׳י — חצוצרה מחורצת עם כדור קריסטל, רגל פעמון", {
    relief: "fluted", count: 14, depthMm: 3.0, zMin: 0.42, zMax: 0.99, floorZ: 0.42, wallMm: 3.0,
  }),
  vessel({
    sku: "VZ318-100",
    d: 240,
    h: 1000,
    profile: P.venezia,
    style: "trumpet",
    material: "glass-clear",
    look: "ואזה ונציה — חצוצרה עם כדור בגבעול, בסיס 18",
    glass: { floorZ: 0.34, wallMm: 2.4 },
  }),
  vessel({
    sku: "VZ318-80",
    d: 240,
    h: 800,
    profile: P.venezia,
    style: "trumpet",
    material: "glass-clear",
    look: "ואזה ונציה — חצוצרה עם כדור בגבעול, בסיס 16",
    glass: { floorZ: 0.34, wallMm: 2.4 },
  }),
  vessel({
    sku: "177-100",
    d: 260,
    h: 1000,
    profile: P.bellFoot,
    style: "trumpet",
    material: "glass-clear",
    look: "ואזת חצוצרה על רגל פעמון כבדה, בסיס 24",
    glass: { floorZ: 0.35, wallMm: 2.6 },
  }),
  vessel({
    sku: "177-76",
    d: 260,
    h: 760,
    profile: P.bellFoot,
    style: "trumpet",
    material: "glass-clear",
    look: "ואזת חצוצרה על רגל פעמון כבדה, בסיס 24",
    glass: { floorZ: 0.35, wallMm: 2.6 },
  }),

  // ── cylinders (closed heavy glass bottom, parallel inner wall) ────────────────────────────
  cyl("vz587-80", 90, 800),
  cyl("vz587-70", 90, 700),
  cyl("vz587-60", 90, 600),
  cyl("vz587-50", 90, 500),
  cyl("vz587-40", 90, 400),
  cyl("vz587-30", 90, 300),
  cyl("vz086-25", 90, 250),
  cyl("yz086-18", 90, 180),
  cyl("vz841-60", 150, 600),
  cyl("vz841-50", 150, 500),
  cyl("vz841-40", 150, 400),
  cyl("vz841-30", 150, 300),
  // Its heavy pressed base as photographed, ~14 mm, the inside rounding down onto it (Ravid, 2026-12-28:
  // "the bottom should be closed").
  cyl("vz841-20", 150, 200, undefined, { floorZ: 0.07, wallMm: 2.5, floorRoundMm: 8 }),

  // ── hurricanes (open BOTH ends — thin glass wall, no base slab!) ──────────────────────────
  hurricane("YZ100-5-30", 50, 300, [
    { sku: "YZ100-5-30", ...CLR },
    { sku: "YZ100-5-30s", ...RIB },
    { sku: "YZ100-5-30GRAY", ...GREY },
    { sku: "YZ100-5-30HONEY", ...HONEY },
  ]),
  hurricane("YZ100-6-30", 60, 300, [{ sku: "YZ100-6-30", ...CLR }]),
  hurricane("YZ100-8-15", 80, 150, [
    { sku: "YZ100-8-15", ...CLR },
    { sku: "YZ100-8-15s", ...RIB },
    { sku: "YZ100-8-15GRAY", ...GREY },
    { sku: "YZ100-8-15HONEY", ...HONEY },
  ]),
  hurricane("YZ100-8-20", 80, 200, [{ sku: "YZ100-8-20", ...CLR }]),
  hurricane("YZ100-8-30", 80, 300, [
    { sku: "YZ100-8-30", ...CLR },
    { sku: "YZ100-8-30s", ...RIB },
  ]),
  hurricane("YZ100-8-40", 80, 400, [{ sku: "YZ100-8-40", ...CLR }]),
  hurricane("YZ100-10-15", 100, 150, [{ sku: "YZ100-10-15", ...CLR }]),
  hurricane("YZ100-10-20", 100, 200, [{ sku: "YZ100-10-20", ...CLR }]),
  hurricane("YZ100-10-30", 100, 300, [{ sku: "YZ100-10-30", ...CLR }]),
  vessel({
    sku: "glass cover for CLT193",
    name: "הוריקן צבעוני לפמוט NEW YORK",
    d: 110,
    h: 250,
    profile: P.tulipGuard,
    style: "vase",
    material: "glass-clear",
    look: "זכוכית מגן בצורת צבעוני פתוחה משני הצדדים עם שפה גלית — חלף לפמוט NEW YORK",
    glass: { openBottom: true, wallMm: 2.2, rim: "wavy", rimCount: 6, rimDepthMm: 9 },
  }),
  vessel({
    sku: "glass cylinder for CLT327C",
    name: "צילינדר זכוכית לפמוט MIAMI",
    d: 50,
    h: 300,
    // Closed, its thick base as photographed (Ravid, 2026-12-26 "closed"; 2026-12-28 "the bottom should be
    // closed"): ~7 mm, the inside rounding down onto it.
    profile: P.cylinder,
    style: "cylinder",
    material: "glass-clear",
    look: "צילינדר זכוכית צר עם תחתית סגורה עבה — חלף לפמוט MIAMI",
    glass: { floorZ: 0.023, wallMm: 2.0, floorRoundMm: 5 },
    gaps: ["sizes-estimated"],
  }),
];

/** A rectangular crystal serving tray on a sculpted pedestal foot (`round` fluted bell foot for
 *  J251012-38, `square` stepped pyramidal foot for J251012-34), with a hollow multi-step flared
 *  rectangular gallery rim in clear glass. */
function trayOnFoot(sku: string, w: number, d: number, h: number, footKind: "round" | "square", name?: string): ProductDef {
  const s = src(sku);
  const footH = Math.round(h * 0.64);
  const trayH = h - footH;
  const mat: MaterialName = "glass-clear";
  const footParts: PartDef[] =
    footKind === "round"
      ? [
          {
            id: "foot",
            shape: "circle",
            diameterMm: Math.round(d * 0.72),
            widthMm: Math.round(d * 0.72),
            depthMm: Math.round(d * 0.72),
            x: 0,
            y: 0,
            rotation: 0,
            zMm: 0,
            heightMm: footH,
            revolve: prof(P.rectTrayBellFoot),
            material: mat,
          },
        ]
      : [
          { id: "foot-base", shape: "rect", widthMm: 102, depthMm: 102, x: 0, y: 0, rotation: 0, zMm: 0, heightMm: 10, material: mat },
          { id: "foot-step1", shape: "rect", widthMm: 86, depthMm: 86, x: 0, y: 0, rotation: 0, zMm: 10, heightMm: 12, material: mat },
          { id: "foot-step2", shape: "rect", widthMm: 64, depthMm: 64, x: 0, y: 0, rotation: 0, zMm: 22, heightMm: 14, material: mat },
          { id: "foot-neck", shape: "rect", widthMm: 46, depthMm: 46, x: 0, y: 0, rotation: 0, zMm: 36, heightMm: Math.max(10, footH - 44), material: mat },
          { id: "foot-collar", shape: "rect", widthMm: 58, depthMm: 58, x: 0, y: 0, rotation: 0, zMm: footH - 8, heightMm: 8, material: mat },
        ];
  const basePlateH = 8;
  const rimStepH = Math.max(8, Math.round((trayH - basePlateH) / 3));
  const trayParts: PartDef[] = [
    // Inner flat recessed platter floor
    { id: "tray-floor", shape: "rect", widthMm: w - 34, depthMm: d - 34, x: 0, y: 0, rotation: 0, zMm: footH, heightMm: basePlateH, material: mat },
    // Three progressively flared hollow rectangular crystal gallery walls
    { id: "tray-wall-1", shape: "rect", widthMm: w - 24, depthMm: d - 24, x: 0, y: 0, rotation: 0, zMm: footH + basePlateH, heightMm: rimStepH, hollow: { bandMm: 7 }, material: mat },
    { id: "tray-wall-2", shape: "rect", widthMm: w - 12, depthMm: d - 12, x: 0, y: 0, rotation: 0, zMm: footH + basePlateH + rimStepH, heightMm: rimStepH, hollow: { bandMm: 7 }, material: mat },
    { id: "tray-wall-3", shape: "rect", widthMm: w, depthMm: d, x: 0, y: 0, rotation: 0, zMm: footH + basePlateH + rimStepH * 2, heightMm: Math.max(8, h - (footH + basePlateH + rimStepH * 2)), hollow: { bandMm: 7 }, material: mat },
  ];
  return {
    key: sku,
    name: name ?? s.name,
    category: "other",
    layer: "table",
    dimensions: { widthMm: w, depthMm: d, heightMm: h },
    appearance: {
      shape: "rect",
      content: "none",
      body: "none",
      material: mat,
      ...(footKind === "round" ? { glass: { relief: "fluted", count: 16, depthMm: 2.2, zMin: 0.06, zMax: 0.9 } as AppearanceDef["glass"] } : {}),
      parts: [...footParts, ...trayParts],
    },
    spec: [
      footKind === "round" ? "מגש מלבני דמוי קריסטל עם דפנות משופעות על רגל פעמון עגולה מחורצת" : "מגש מלבני דמוי קריסטל עם דפנות משופעות על רגל מרובעת מדורגת",
      s.text,
      `מק״ט ${sku}`,
      s.url,
    ].filter(Boolean).join(" · "),
    tags: ["זוהר"],
    shades: [clear(sku, mat)],
    stockKind: "owned",
    gaps: [],
  };
}

export const DECOR_SOURCE_SKUS = Object.keys(SRC);

/** Helper kept exported for compatibility with supplier tests: returns the row's glass spec. */
export function glassOf(p: ProductDef): GlassSpec | undefined {
  return (p.finishes?.["body.outside"]?.relief ?? (p.appearance?.glass as GlassSpec | undefined)) || undefined;
}

export const DECOR: SupplierDef = {
  key: "decor",
  domain: "decor-ltd.co.il",
  name: "דקור ליין — א.י דקור בע״מ",
  profile: {
    phone: "02-6454883",
    email: "mail@decor-line.co.il",
    address: "הסלע 4, א.ת. בית שמש",
    instagram: "a.y.decor_ltd",
    logo: "https://www.decor-ltd.co.il/wp-content/uploads/2024/01/לוגו.png",
  },
  login: { email: "decor@decor-line.dev", password: "decor-line-2026", name: "דקור ליין (dev)" },
  products,
};

export function decorCoverage(): string[] {
  const used = new Set<string>();
  for (const p of products) for (const s of p.shades) for (const [sku, v] of Object.entries(SRC)) if (v.photos[0] === s.photo) used.add(sku);
  return DECOR_SOURCE_SKUS.filter((s) => !used.has(s));
}
