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
import source from "./decor-source.json";

const SRC = source as Record<string, { name: string; url: string; text: string; photos: string[] }>;
const src = (sku: string) => {
  const s = SRC[sku];
  if (!s) throw new Error(`decor: no source row ${sku}`);
  return s;
};

type Pf = [number, number][];
const prof = (p: Pf): RevolvePoint[] => p.map(([r, z]) => ({ r, z }));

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

  // ── ribbed votive cup (J25022, 045) ──
  votiveRibbed: [
    [0.68, 0], [0.74, 0.05], [0.86, 0.16], [0.96, 0.34], [1, 0.56],
    [0.99, 0.78], [0.95, 0.92], [0.9, 1],
  ] as Pf,

  // ── candlestick holders (high-res smooth profiles, distinct per piece in sets!) ──
  taperTall: [
    [1, 0], [1, 0.025], [0.64, 0.045], [0.16, 0.07], [0.11, 0.18],
    [0.09, 0.66], [0.18, 0.71], [0.4, 0.745], [0.38, 0.775], [0.34, 0.79],
    [0.34, 1],
  ] as Pf,
  ribbedMini: [
    [0.62, 0], [0.66, 0.18], [0.82, 0.32], [1, 0.46], [0.84, 0.58],
    [0.48, 0.64], [0.46, 0.96], [0.44, 1],
  ] as Pf,
  miniSmooth: [
    [1, 0], [1, 0.14], [0.76, 0.24], [0.56, 0.34], [0.74, 0.48],
    [0.72, 0.64], [0.54, 0.78], [0.64, 0.92], [0.62, 1],
  ] as Pf,

  // ROYAL (tall / med / short fluted balusters)
  royalTall: [
    [1, 0], [1, 0.045], [0.88, 0.08], [0.64, 0.12], [0.34, 0.16],
    [0.42, 0.19], [0.32, 0.23], [0.48, 0.38], [0.44, 0.58], [0.32, 0.78],
    [0.42, 0.83], [0.32, 0.87], [0.42, 0.92], [0.44, 1],
  ] as Pf,
  royalMed: [
    [1, 0], [1, 0.055], [0.86, 0.1], [0.62, 0.15], [0.36, 0.2],
    [0.44, 0.24], [0.34, 0.28], [0.54, 0.46], [0.46, 0.66], [0.34, 0.78],
    [0.44, 0.84], [0.36, 0.88], [0.44, 0.94], [0.46, 1],
  ] as Pf,
  royalShort: [
    [1, 0], [1, 0.07], [0.86, 0.13], [0.6, 0.2], [0.36, 0.26],
    [0.54, 0.44], [0.56, 0.56], [0.36, 0.7], [0.46, 0.78], [0.38, 0.84],
    [0.46, 0.92], [0.48, 1],
  ] as Pf,

  // EPIC & JIMMY (tall has smooth baluster below hobnail sphere; short has compact stem below sphere)
  hobnailTall: [
    [0.94, 0], [0.94, 0.045], [0.7, 0.075], [0.36, 0.11], [0.32, 0.18],
    [0.42, 0.28], [0.38, 0.39], [0.3, 0.45], [0.44, 0.47], [0.34, 0.49],
    [0.6, 0.54], [0.68, 0.6], [0.6, 0.66], [0.34, 0.7], [0.44, 0.73],
    [0.32, 0.78], [0.4, 0.84], [0.36, 0.9], [1, 0.94], [1, 1],
  ] as Pf,
  hobnailShort: [
    [0.94, 0], [0.94, 0.055], [0.68, 0.095], [0.36, 0.14], [0.4, 0.24],
    [0.32, 0.34], [0.44, 0.37], [0.36, 0.4], [0.62, 0.47], [0.7, 0.54],
    [0.62, 0.61], [0.36, 0.66], [0.46, 0.7], [0.36, 0.76], [0.42, 0.84],
    [0.4, 0.9], [1, 0.94], [1, 1],
  ] as Pf,

  // GOLDEN (300 / 260 / 220 — plump ovoid baluster belly + double collars)
  goldenTall: [
    [0.94, 0], [0.94, 0.045], [0.66, 0.08], [0.36, 0.12], [0.42, 0.18],
    [0.32, 0.24], [0.46, 0.28], [0.34, 0.33], [0.68, 0.42], [0.78, 0.52],
    [0.7, 0.62], [0.38, 0.68], [0.48, 0.72], [0.34, 0.77], [0.46, 0.82],
    [0.36, 0.89], [1, 0.94], [1, 1],
  ] as Pf,
  goldenMed: [
    [0.94, 0], [0.94, 0.05], [0.66, 0.09], [0.38, 0.14], [0.44, 0.2],
    [0.36, 0.26], [0.7, 0.38], [0.8, 0.5], [0.7, 0.62], [0.38, 0.68],
    [0.48, 0.73], [0.36, 0.8], [0.42, 0.88], [1, 0.94], [1, 1],
  ] as Pf,
  goldenShort: [
    [0.94, 0], [0.94, 0.06], [0.66, 0.11], [0.38, 0.18], [0.36, 0.26],
    [0.72, 0.38], [0.82, 0.52], [0.72, 0.66], [0.42, 0.74], [0.48, 0.8],
    [0.4, 0.88], [1, 0.93], [1, 1],
  ] as Pf,

  // HORIZON (wide domed 2-step foot + tall reeded column + double collar + tulip cup)
  horizon: [
    [1, 0], [1, 0.055], [0.9, 0.095], [0.72, 0.13], [0.44, 0.18],
    [0.38, 0.23], [0.37, 0.74], [0.46, 0.77], [0.36, 0.795], [0.46, 0.82],
    [0.38, 0.85], [0.5, 0.91], [0.54, 0.96], [0.58, 1],
  ] as Pf,

  // VISTA (wide domed 2-step foot + fluted lower baluster + 2 distinct stacked spheres under plate)
  vistaTall: [
    [0.96, 0], [0.96, 0.045], [0.84, 0.08], [0.56, 0.12], [0.34, 0.16],
    [0.4, 0.19], [0.32, 0.23], [0.46, 0.36], [0.42, 0.5], [0.3, 0.6],
    [0.42, 0.63], [0.3, 0.66], [0.46, 0.71], [0.48, 0.75], [0.3, 0.79],
    [0.46, 0.84], [0.48, 0.88], [0.34, 0.92], [1, 0.95], [1, 1],
  ] as Pf,
  vistaMed: [
    [0.96, 0], [0.96, 0.055], [0.84, 0.095], [0.56, 0.14], [0.34, 0.19],
    [0.48, 0.32], [0.44, 0.46], [0.32, 0.55], [0.44, 0.59], [0.32, 0.62],
    [0.48, 0.68], [0.5, 0.73], [0.32, 0.77], [0.48, 0.83], [0.5, 0.87],
    [0.36, 0.91], [1, 0.95], [1, 1],
  ] as Pf,
  vistaShort: [
    [0.96, 0], [0.96, 0.065], [0.84, 0.11], [0.54, 0.17], [0.36, 0.22],
    [0.5, 0.34], [0.46, 0.44], [0.34, 0.5], [0.46, 0.54], [0.34, 0.58],
    [0.5, 0.64], [0.52, 0.7], [0.34, 0.75], [0.5, 0.81], [0.52, 0.86],
    [0.38, 0.91], [1, 0.94], [1, 1],
  ] as Pf,

  // OASIS (flared diamond trumpet foot + 3 / 2 / 1 stacked diamond balls + raised crystal tray wall)
  oasis3: [
    [0.88, 0], [0.84, 0.05], [0.64, 0.12], [0.42, 0.2], [0.32, 0.26],
    [0.48, 0.32], [0.5, 0.37], [0.3, 0.42], [0.48, 0.48], [0.5, 0.53],
    [0.3, 0.58], [0.48, 0.64], [0.5, 0.69], [0.32, 0.74], [0.44, 0.8],
    [0.44, 0.86], [0.96, 0.9], [1, 1],
  ] as Pf,
  oasis2: [
    [0.88, 0], [0.84, 0.06], [0.64, 0.15], [0.42, 0.25], [0.32, 0.32],
    [0.5, 0.4], [0.52, 0.46], [0.32, 0.52], [0.5, 0.6], [0.52, 0.66],
    [0.34, 0.72], [0.46, 0.8], [0.46, 0.86], [0.96, 0.9], [1, 1],
  ] as Pf,
  oasis1: [
    [0.88, 0], [0.84, 0.08], [0.62, 0.19], [0.42, 0.3], [0.32, 0.38],
    [0.52, 0.48], [0.54, 0.56], [0.34, 0.65], [0.48, 0.74], [0.48, 0.84],
    [0.96, 0.89], [1, 1],
  ] as Pf,

  // HAVEN (tall = 2 smooth glass balls; short = 1 smooth glass ball; wide flat foot & raised plate)
  haven2: [
    [0.94, 0], [0.94, 0.045], [0.66, 0.08], [0.34, 0.12], [0.58, 0.19],
    [0.64, 0.28], [0.58, 0.37], [0.32, 0.43], [0.42, 0.455], [0.32, 0.48],
    [0.58, 0.55], [0.64, 0.64], [0.58, 0.73], [0.34, 0.79], [0.38, 0.88],
    [1, 0.93], [1, 1],
  ] as Pf,
  haven1: [
    [0.94, 0], [0.94, 0.06], [0.64, 0.11], [0.34, 0.17], [0.6, 0.28],
    [0.66, 0.42], [0.6, 0.56], [0.36, 0.65], [0.4, 0.82], [1, 0.9], [1, 1],
  ] as Pf,

  // SEATTLE (tall = 2 smooth lower balls + 2 sharp disc knops; short = 1 smooth lower ball + 2 disc knops)
  seattle2: [
    [0.92, 0], [0.92, 0.04], [0.64, 0.07], [0.34, 0.1], [0.56, 0.17],
    [0.6, 0.24], [0.54, 0.31], [0.32, 0.35], [0.56, 0.42], [0.6, 0.48],
    [0.54, 0.54], [0.32, 0.58], [0.58, 0.62], [0.3, 0.66], [0.32, 0.71],
    [0.58, 0.75], [0.32, 0.79], [0.42, 0.88], [1, 0.94], [1, 1],
  ] as Pf,
  seattle1: [
    [0.92, 0], [0.92, 0.048], [0.64, 0.085], [0.34, 0.12], [0.58, 0.21],
    [0.62, 0.3], [0.56, 0.39], [0.34, 0.45], [0.6, 0.51], [0.32, 0.56],
    [0.34, 0.63], [0.6, 0.69], [0.34, 0.75], [0.44, 0.87], [1, 0.93], [1, 1],
  ] as Pf,

  // GRACE (tall / med / short fluted baluster pillar holders)
  graceTall: [
    [0.96, 0], [0.96, 0.045], [0.84, 0.08], [0.56, 0.12], [0.34, 0.16],
    [0.42, 0.19], [0.32, 0.23], [0.54, 0.38], [0.5, 0.56], [0.36, 0.76],
    [0.44, 0.81], [0.34, 0.86], [0.44, 0.9], [1, 0.94], [1, 1],
  ] as Pf,
  graceMed: [
    [0.96, 0], [0.96, 0.055], [0.84, 0.1], [0.56, 0.15], [0.36, 0.2],
    [0.54, 0.38], [0.5, 0.56], [0.36, 0.74], [0.46, 0.8], [0.38, 0.87],
    [1, 0.93], [1, 1],
  ] as Pf,
  graceShort: [
    [0.96, 0], [0.96, 0.065], [0.84, 0.12], [0.56, 0.18], [0.36, 0.24],
    [0.56, 0.42], [0.54, 0.58], [0.38, 0.72], [0.48, 0.8], [0.4, 0.88],
    [1, 0.93], [1, 1],
  ] as Pf,

  // ── crystal candelabra stems (fractions of whole piece radius) ──
  // Ornate NEW YORK baluster stem (stepped crystal foot + ball knop + waist + fluted collar + hub)
  nyStem: [
    [0.34, 0], [0.34, 0.035], [0.28, 0.07], [0.16, 0.11], [0.13, 0.16],
    [0.21, 0.24], [0.22, 0.32], [0.13, 0.4], [0.17, 0.46], [0.12, 0.54],
    [0.14, 0.68], [0.2, 0.75], [0.13, 0.82], [0.1, 0.92], [0.11, 1],
  ] as Pf,
  // Sleek tapered faceted column stem (QUEENS 5 & FLORIDA 13)
  sleekCrystalStem: [
    [0.34, 0], [0.34, 0.03], [0.26, 0.065], [0.14, 0.11], [0.09, 0.14],
    [0.12, 0.42], [0.11, 0.62], [0.09, 0.74], [0.16, 0.79], [0.14, 0.84],
    [0.09, 0.9], [0.1, 1],
  ] as Pf,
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
}): ProductDef {
  const s = src(o.sku);
  const mat = o.material ?? "glass-clear";
  // Pair each height with its own photo-traced profile (tallest first).
  const items = o.heights
    .map((h, i) => ({ h, p: o.profiles?.[i] ?? o.profile }))
    .sort((a, b) => b.h - a.h);
  const [first, ...rest] = items;
  const gap = Math.round(o.d * 0.25);
  const parts: PartDef[] = rest.map((it, i) => ({
    id: `piece-${i + 2}`,
    shape: "circle",
    diameterMm: o.d,
    widthMm: o.d,
    depthMm: o.d,
    x: (i % 2 === 0 ? 1 : -1) * (o.d + gap) * Math.ceil((i + 1) / 2),
    y: 0,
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
    dimensions: { diameterMm: o.d, heightMm: first.h },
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

const cyl = (sku: string, d: number, h: number, name?: string): ProductDef =>
  vessel({
    sku,
    d,
    h,
    profile: P.cylinder,
    style: "cylinder",
    material: "glass-clear",
    look: "צילינדר זכוכית שקופה ישר",
    glass: { floorZ: 0.05, wallMm: 2.5 },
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

const MIAMI_TAPERS = [
  "#3e5641", "#5c2733", "#b87a74", "#243b55", "#9d8370", "#2f2c2b",
  "#a68472", "#2f2c2b", "#7a3040", "#c49a89", "#4f6d5a", "#6e5c55", "#c89d7c",
];

const products: ProductDef[] = [
  // ── פמוטים: glass holders and multi-piece sets (empty, crystal-clear, distinct per-piece profiles) ──
  holder({
    sku: "J25021-SET",
    profile: P.taperTall,
    heights: [260, 230, 200],
    d: 80,
    look: "שלושה פמוטי נר דק על רגל דקה ובסיס עגול שטוח, זכוכית שקופה",
  }),
  holder({
    sku: "J25023",
    profile: P.ribbedMini,
    heights: [50],
    d: 90,
    material: "crystal",
    glass: { relief: "ribbed", count: 28, depthMm: 1.8, zMin: 0.04, zMax: 0.96 },
    look: "פמוט נמוך דמוי קריסטל בפסים, שתי קומות",
    estimated: true,
  }),
  holder({
    sku: "C17213-SET",
    profile: P.royalTall,
    profiles: [P.royalTall, P.royalMed, P.royalShort],
    heights: [250, 180, 130],
    d: 90,
    glass: { relief: "fluted", count: 12, depthMm: 1.5, zMin: 0.22, zMax: 0.76 },
    look: "שלושה פמוטי נר דק בצורת בלוסטר מחורץ",
    estimated: true,
  }),
  holder({
    sku: "C1594",
    profile: P.miniSmooth,
    heights: [50],
    d: 60,
    look: "פמוט זכוכית קטן לנר דק",
    estimated: true,
  }),
  holder({
    sku: "C16785-SET",
    profile: P.hobnailTall,
    profiles: [P.hobnailTall, P.hobnailShort],
    heights: [300, 200],
    d: 100,
    glass: { relief: "hobnail", count: 16, depthMm: 2.0, zMin: 0.44, zMax: 0.68 },
    look: "שני פמוטים לנר עבה עם כדור נקודות (hobnail) באמצע",
    estimated: true,
  }),
  holder({
    sku: "J24127-SET",
    profile: P.goldenTall,
    profiles: [P.goldenTall, P.goldenMed, P.goldenShort],
    heights: [300, 260, 220],
    d: 110,
    look: "שלושה פמוטים לנר עבה, בטן בלוסטר רחבה",
    estimated: true,
  }),
  holder({
    sku: "J24128-SET",
    profile: P.horizon,
    heights: [300, 250, 180],
    d: 80,
    glass: { relief: "ribbed", count: 16, depthMm: 1.6, zMin: 0.2, zMax: 0.76 },
    look: "שלושה פמוטי נר דק — עמוד זכוכית מחורץ על בסיס מדורג",
    estimated: true,
  }),
  holder({
    sku: "C16784-SET",
    profile: P.hobnailTall,
    profiles: [P.hobnailTall, P.hobnailShort],
    heights: [330, 250],
    d: 110,
    glass: { relief: "hobnail", count: 16, depthMm: 2.1, zMin: 0.44, zMax: 0.68 },
    look: "שני פמוטים לנר עבה עם כדור נקודות (hobnail)",
    estimated: true,
  }),
  holder({
    sku: "C15993-SET",
    profile: P.vistaTall,
    profiles: [P.vistaTall, P.vistaMed, P.vistaShort],
    heights: [300, 240, 200],
    d: 100,
    glass: { relief: "fluted", count: 12, depthMm: 1.4, zMin: 0.22, zMax: 0.56 },
    look: "שלושה פמוטים לנר עבה — שני כדורים חלקים מעל עמוד בלוסטר מחורץ",
    estimated: true,
  }),
  holder({
    sku: "C14737-SET",
    profile: P.oasis3,
    profiles: [P.oasis3, P.oasis2, P.oasis1],
    heights: [150, 120, 100],
    d: 100,
    material: "crystal",
    glass: { relief: "cut", count: 18, depthMm: 1.6, zMin: 0.04, zMax: 0.98 },
    look: "שלושה פמוטים נמוכים לנר עבה — 3/2/1 כדורי חריטת קריסטל על רגל פעמון",
    estimated: true,
  }),
  holder({
    sku: "C14437-SET",
    profile: P.haven2,
    profiles: [P.haven2, P.haven1],
    heights: [200, 140],
    d: 100,
    look: "שני פמוטים לנר עבה — 2 כדורים בגבוה וכדור אחד בנמוך",
    estimated: true,
  }),
  holder({
    sku: "C15506-SET",
    profile: P.seattle2,
    profiles: [P.seattle2, P.seattle1],
    heights: [300, 270],
    d: 100,
    look: "שני פמוטים לנר עבה — כדורים חלקים וטבעות דיסק בעמוד",
    estimated: true,
  }),
  holder({
    sku: "C8697-SET",
    profile: P.graceTall,
    profiles: [P.graceTall, P.graceMed, P.graceShort],
    heights: [300, 220, 200],
    d: 100,
    glass: { relief: "fluted", count: 12, depthMm: 1.5, zMin: 0.22, zMax: 0.74 },
    look: "שלושה פמוטים לנר עבה, עמוד בלוסטר מחורץ מתרחב",
    estimated: true,
  }),

  // ── crystal candelabra (smooth 3D curved tube arms, bobeche cups, tulip/cylinder guards & drops) ──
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
      guardDiameterMm: 96,
      guardHeightMm: 225,
      drops: "full",
      armShape: "curve",
      bobeche: true,
      stemShare: 0.68,
      tiers: [
        { count: 4, reachShare: 0.82, zShare: 0.49, hubShare: 0.44, dipShare: 0.44 },
        { count: 4, reachShare: 0.52, zShare: 0.58, hubShare: 0.52, offsetDeg: 45, dipShare: 0.36 },
      ],
    },
    profile: P.nyStem,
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
      stepHeightsMm: [480, 610, 740, 540, 670, 740],
    },
  }),
  candelabrum({
    sku: "CLT108",
    style: "sleeves",
    arms: 5,
    w: 420,
    h: 800,
    look: "5 קנים — מרכזי גבוה וארבעה סביבו, מגן זכוכית צבעוני, טיפות קריסטל",
    gaps: [],
    candles: {
      bare: true,
      guard: "tulip",
      guardDiameterMm: 105,
      guardHeightMm: 235,
      drops: "full",
      armShape: "curve",
      bobeche: true,
      stemShare: 0.65,
      tiers: [{ count: 4, reachShare: 0.78, zShare: 0.54, hubShare: 0.47, dipShare: 0.45 }],
    },
    profile: P.nyStem,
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
      guardHeightMm: 250,
      armShape: "curve",
      bobeche: true,
      stemShare: 0.63,
      tiers: [{ count: 4, reachShare: 0.8, zShare: 0.56, hubShare: 0.5, dipShare: 0.48 }],
    },
    profile: P.sleekCrystalStem,
  }),
  candelabrum({
    sku: "clt327c",
    style: "fan",
    arms: 13,
    w: 500,
    d: 160,
    h: 1000,
    look: "13 קנים במניפה מדורגת על זרועות קריסטל מעוגלות לנרות דקים, עמוד קריסטל גבוה",
    gaps: [],
    candles: {
      kind: "taper",
      heightMm: 230,
      heights: "centre",
      armShape: "curve",
      taperPalette: MIAMI_TAPERS,
    },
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
      stemShare: 0.93,
      tiers: [
        { count: 6, reachShare: 0.9, zShare: 0.72, hubShare: 0.52, dipShare: 0.46 },
        { count: 6, reachShare: 0.54, zShare: 0.85, hubShare: 0.66, offsetDeg: 30, dipShare: 0.36 },
      ],
    },
    profile: P.sleekCrystalStem,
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
    profile: P.votiveRibbed,
    heights: [95],
    d: 75,
    material: "crystal",
    hollow: true,
    glass: { relief: "ribbed", count: 28, depthMm: 2.2, zMin: 0.08, zMax: 0.94 },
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
  crystal("VZ399-65", 150, 650, P.bionce, "trumpet", "ואזה bionce — צינור מחורץ על רגל פעמון", {
    relief: "ribbed", count: 20, depthMm: 2.8, zMin: 0.19, zMax: 0.99, floorZ: 0.19, wallMm: 3.0,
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
  cyl("vz841-20", 150, 200),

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
    profile: P.openCylinder,
    style: "cylinder",
    material: "glass-clear",
    look: "צילינדר זכוכית צר פתוח משני הצדדים — חלף לפמוט MIAMI",
    glass: { openBottom: true, wallMm: 2.0 },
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
