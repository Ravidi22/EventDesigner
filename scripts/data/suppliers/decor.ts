// דקור ליין — א.י דקור בע״מ (decor-ltd.co.il), Beit Shemesh: import of event decor. Two of their
// departments, as the user asked: פמוטים (19) and כלי זכוכית (91; one product is in both), read off
// their shop on 2026-11-21 (decor-source.json, keyed by the supplier's SKU).
//
// Every vessel and candlestick carries its SIDE PROFILE traced off the supplier's photograph — the
// base's `revolve`, fractions of the widest radius (r) and the height (z), floor to top — so the
// room turns each piece to its own silhouette (lib/scene/items.ts vaseBody / turnedCandlestick)
// rather than the category's generic vase. Sizes are the supplier's (גובה × מפתח) where they give
// them; the candlesticks have none on the site and are marked estimated.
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

// ── profiles, traced off the photographs ───────────────────────────────────────────────────────
const P = {
  // drinking glasses
  tulipWine: [[0.72, 0], [0.72, 0.015], [0.14, 0.04], [0.07, 0.1], [0.07, 0.42], [0.22, 0.5], [0.72, 0.62], [1, 0.8], [0.9, 1]] as Pf,
  tallWine: [[0.68, 0], [0.68, 0.012], [0.1, 0.035], [0.06, 0.45], [0.35, 0.5], [0.88, 0.6], [1, 0.75], [0.85, 1]] as Pf,
  stemless: [[0.75, 0], [0.92, 0.12], [1, 0.45], [0.95, 0.78], [0.86, 1]] as Pf,
  coupe: [[0.6, 0], [0.6, 0.02], [0.1, 0.05], [0.06, 0.55], [0.15, 0.62], [0.72, 0.74], [0.97, 0.92], [1, 1]] as Pf,
  martini: [[0.55, 0], [0.55, 0.02], [0.08, 0.05], [0.05, 0.5], [0.1, 0.56], [1, 1]] as Pf,
  highball: [[0.94, 0], [1, 0.04], [1, 1]] as Pf,
  footedGoblet: [[0.72, 0], [0.72, 0.03], [0.3, 0.08], [0.2, 0.28], [0.45, 0.36], [0.92, 0.55], [1, 1]] as Pf,
  tumbler: [[0.82, 0], [0.98, 0.25], [1, 0.7], [0.95, 1]] as Pf,
  // crystal-look vessels
  compote: [[0.45, 0], [0.45, 0.05], [0.28, 0.12], [0.24, 0.3], [0.45, 0.4], [0.82, 0.55], [0.96, 0.8], [1, 1]] as Pf,
  echoFooted: [[0.85, 0], [0.85, 0.04], [0.4, 0.12], [0.34, 0.2], [0.68, 0.25], [0.74, 0.35], [0.9, 0.8], [1, 0.88], [0.78, 0.95], [0.82, 1]] as Pf,
  echo: [[0.62, 0], [0.75, 0.3], [0.95, 0.75], [1, 0.85], [0.8, 0.95], [0.85, 1]] as Pf,
  bottle: [[1, 0], [1, 0.64], [0.8, 0.74], [0.36, 0.84], [0.36, 1]] as Pf,
  linoy: [[0.75, 0], [0.75, 0.03], [0.35, 0.1], [0.3, 0.18], [0.6, 0.22], [0.7, 0.3], [0.86, 0.8], [1, 1]] as Pf,
  marcoPolo: [[0.5, 0], [0.5, 0.04], [0.3, 0.12], [0.25, 0.2], [0.55, 0.28], [0.7, 0.4], [0.8, 0.65], [1, 0.9], [1, 1]] as Pf,
  celio: [[0.55, 0], [0.55, 0.04], [0.25, 0.1], [0.3, 0.18], [0.62, 0.27], [0.55, 0.42], [0.5, 0.5], [0.7, 0.75], [1, 1]] as Pf,
  trapeze: [[0.4, 0], [0.4, 0.05], [0.22, 0.15], [0.2, 0.42], [0.5, 0.52], [1, 0.96], [1, 1]] as Pf,
  urnWide: [[0.45, 0], [0.45, 0.05], [0.3, 0.15], [0.35, 0.3], [0.75, 0.45], [0.86, 0.7], [1, 0.9], [1, 1]] as Pf,
  cakeStand: [[0.32, 0], [0.32, 0.05], [0.15, 0.2], [0.12, 0.8], [0.22, 0.88], [1, 0.93], [1, 1]] as Pf,
  crownBowlStand: [[0.35, 0], [0.35, 0.05], [0.18, 0.2], [0.2, 0.45], [0.6, 0.6], [0.9, 0.75], [1, 1]] as Pf,
  deepBowlFoot: [[0.45, 0], [0.45, 0.05], [0.25, 0.15], [0.25, 0.35], [0.75, 0.5], [0.95, 0.75], [1, 1]] as Pf,
  boatBowl: [[0.3, 0], [0.3, 0.05], [0.15, 0.15], [0.15, 0.35], [0.5, 0.5], [0.9, 0.75], [1, 1]] as Pf,
  // tall vases
  bionce: [[1, 0], [1, 0.02], [0.4, 0.06], [0.3, 0.12], [0.5, 0.14], [0.55, 0.2], [0.9, 0.95], [1, 1]] as Pf,
  coni: [[0.42, 0], [0.42, 0.015], [0.1, 0.04], [0.08, 0.5], [0.2, 0.85], [1, 1]] as Pf,
  daVinci: [[0.6, 0], [0.58, 0.03], [0.3, 0.1], [0.28, 0.17], [0.4, 0.2], [0.3, 0.23], [0.55, 0.3], [0.35, 0.38], [0.3, 0.45], [0.42, 0.75], [1, 1]] as Pf,
  venezia: [[0.42, 0], [0.42, 0.015], [0.12, 0.05], [0.1, 0.15], [0.3, 0.2], [0.1, 0.25], [0.13, 0.5], [0.4, 0.8], [1, 1]] as Pf,
  bellFoot: [[0.55, 0], [0.5, 0.05], [0.3, 0.15], [0.15, 0.25], [0.2, 0.3], [0.15, 0.4], [0.3, 0.7], [1, 1]] as Pf,
  cylinder: [[1, 0], [1, 1]] as Pf,
  tulipGuard: [[0.4, 0], [0.55, 0.15], [0.62, 0.45], [0.75, 0.8], [1, 1]] as Pf,
  // candle holders (a turned body, the candle stands on its top)
  taperTall: [[1, 0], [1, 0.02], [0.2, 0.05], [0.1, 0.1], [0.08, 0.86], [0.3, 0.9], [0.35, 1]] as Pf,
  ribbedMini: [[0.8, 0], [1, 0.3], [0.9, 0.45], [0.5, 0.52], [0.45, 1]] as Pf,
  royal: [[1, 0], [1, 0.04], [0.5, 0.1], [0.3, 0.2], [0.42, 0.45], [0.25, 0.75], [0.2, 0.85], [0.45, 0.9], [0.4, 1]] as Pf,
  mini: [[1, 0], [0.9, 0.3], [0.5, 0.5], [0.6, 0.8], [0.5, 1]] as Pf,
  hobnail: [[0.9, 0], [0.9, 0.04], [0.4, 0.1], [0.3, 0.2], [0.35, 0.3], [0.62, 0.42], [0.62, 0.58], [0.35, 0.68], [0.28, 0.85], [1, 0.95], [1, 1]] as Pf,
  golden: [[0.8, 0], [0.8, 0.04], [0.35, 0.12], [0.35, 0.22], [0.75, 0.35], [0.9, 0.5], [0.6, 0.7], [0.3, 0.85], [1, 0.95], [1, 1]] as Pf,
  horizon: [[0.9, 0], [0.9, 0.04], [0.5, 0.08], [0.45, 0.85], [0.6, 0.9], [0.55, 1]] as Pf,
  vista: [[0.8, 0], [0.8, 0.04], [0.3, 0.1], [0.3, 0.3], [0.5, 0.4], [0.3, 0.5], [0.3, 0.7], [0.5, 0.78], [0.3, 0.85], [1, 0.95], [1, 1]] as Pf,
  oasis: [[1, 0], [0.9, 0.15], [0.5, 0.25], [0.5, 0.45], [0.7, 0.55], [0.5, 0.65], [0.5, 0.8], [1, 0.92], [1, 1]] as Pf,
  haven: [[0.8, 0], [0.8, 0.05], [0.4, 0.12], [0.4, 0.3], [0.8, 0.5], [0.4, 0.7], [0.4, 0.85], [1, 0.95], [1, 1]] as Pf,
  seattle: [[0.85, 0], [0.85, 0.04], [0.4, 0.1], [0.5, 0.25], [0.35, 0.35], [0.6, 0.48], [0.35, 0.6], [0.5, 0.72], [0.35, 0.82], [1, 0.95], [1, 1]] as Pf,
  grace: [[0.85, 0], [0.85, 0.04], [0.45, 0.1], [0.35, 0.2], [0.5, 0.6], [0.3, 0.8], [0.35, 0.88], [1, 0.95], [1, 1]] as Pf,
  // the candelabra's turned crystal stem: a round foot, a knop, a long baluster to the arms' hub
  // (fractions of the piece's whole radius: the foot a third of it, the shaft a tenth)
  crystalStem: [[0.36, 0], [0.36, 0.03], [0.16, 0.08], [0.1, 0.18], [0.17, 0.3], [0.09, 0.45], [0.11, 0.7], [0.08, 0.85], [0.1, 1]] as Pf,
};

const CLEAR = "#EEF3F6";
const clear = (sku: string, material?: MaterialName): ShadeDef => ({ key: "clear", name: "שקוף", swatch: CLEAR, photo: src(sku).photos[0], ...(material ? { material } : {}) });

interface VesselSpec {
  sku: string;
  name?: string; // absent = the supplier's
  d: number; // widest diameter, mm
  h: number; // mm
  depth?: number; // an oval: the other axis
  profile: Pf;
  style: string; // the plan's vase picture: vase · cylinder · trumpet · urn · pedestal · bowl
  material: MaterialName;
  look: string;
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
    spec: [v.look, s.text, `מק״ט ${v.sku}`, s.url].filter(Boolean).join(" · "),
    tags: v.tags ?? (v.material === "crystal" ? ["זוהר", "קלאסי"] : ["מודרני"]),
    shades: v.shades ?? [clear(v.sku, v.material)],
    stockKind: "owned",
    gaps: [...(v.gaps ?? []), ...(v.material === "glass-clear" || v.material === "crystal" ? ["glass-pane-contrast"] : [])],
  };
}

/** A candle holder turned to its profile, one candle on its top (style "ring", one arm). A SET of
 *  pieces at several heights: the tallest is the base, the others shapes beside it at their own
 *  heights, each turned to the same family's profile (`parts`). */
function holder(o: { sku: string; name?: string; profile: Pf; heights: number[]; d: number; look: string; gaps?: string[]; estimated?: boolean; candle?: "taper" | "pillar" }): ProductDef {
  const s = src(o.sku);
  const [tallest, ...rest] = [...o.heights].sort((a, b) => b - a);
  const gap = Math.round(o.d * 0.25);
  const parts: PartDef[] = rest.map((h, i) => ({
    id: `piece-${i + 2}`,
    shape: "circle",
    diameterMm: o.d,
    widthMm: o.d,
    depthMm: o.d,
    x: (i % 2 === 0 ? 1 : -1) * (o.d + gap) * Math.ceil((i + 1) / 2),
    y: 0,
    rotation: 0,
    heightMm: h,
    revolve: prof(o.profile),
    material: "glass-clear",
  }));
  const appearance: AppearanceDef = {
    shape: "circle",
    content: "none",
    symbolStyle: "ring",
    revolve: prof(o.profile),
    material: "glass-clear",
    // The candle it holds (lib/catalog/candles.ts, bug round E): a taper in a cup, a pillar on a plate.
    // Decor's figure is the holder's own height: its candle stands above it (the supplier gaps round 6).
    // A set's every holder carries its candle (CandleSpec.holderSet — PR #8 review).
    candles: { kind: o.candle ?? "pillar", holderOnly: true, ...(parts.length ? { holderSet: true } : {}) },
    ...(parts.length ? { parts } : {}),
  };
  const set = o.heights.length > 1 ? `סט של ${o.heights.length} — גבהים ${o.heights.map((h) => h / 10).join(" / ")} ס״מ` : "";
  return {
    key: o.sku,
    name: o.name ?? s.name,
    category: "candlesticks",
    layer: "table",
    dimensions: { diameterMm: o.d, heightMm: tallest },
    categoryFields: { arms: 1 },
    appearance,
    spec: [o.look, set, s.text, o.estimated ? "מידות משוערות (הספק לא פרסם מידות)" : "", `מק״ט ${o.sku}`, s.url].filter(Boolean).join(" · "),
    tags: ["קלאסי"],
    shades: [clear(o.sku, "glass-clear")],
    stockKind: "owned",
    estimated: o.estimated,
    // A set is one row of several turned holders, each with its candle (round 6); the holder stands at
    // its own height — neither is a gap any more.
    gaps: ["glass-pane-contrast", ...(o.estimated ? ["sizes-estimated"] : []), ...(o.gaps ?? [])],
  };
}

/** A crystal candelabrum: the candlestick picture in a style, its arms counted — on a TURNED crystal
 *  stem where the photograph shows one (`profile`; the hard pass of 2026-11-26: a thin white rod stood
 *  in for every baluster). */
function candelabrum(o: { sku: string; style: string; arms: number; w: number; d?: number; h: number; look: string; gaps: string[]; candles: Record<string, unknown>; profile?: Pf }): ProductDef {
  const s = src(o.sku);
  const round = o.d === undefined;
  return {
    key: o.sku,
    name: s.name.replace(/\s+/g, " ").trim(),
    category: "candlesticks",
    layer: "table",
    dimensions: round ? { diameterMm: o.w, heightMm: o.h } : { widthMm: o.w, depthMm: o.d, heightMm: o.h },
    categoryFields: { arms: o.arms },
    appearance: { shape: round ? "circle" : "rect", content: "none", symbolStyle: o.style, material: "crystal", candles: o.candles, ...(o.profile ? { revolve: prof(o.profile) } : {}) },
    spec: [o.look, s.text, "מידות משוערות (הספק לא פרסם מידות)", `מק״ט ${o.sku}`, s.url].filter(Boolean).join(" · "),
    tags: ["זוהר", "קלאסי"],
    shades: [{ key: "clear", name: "קריסטל שקוף", swatch: CLEAR, photo: s.photos[0], material: "crystal" }],
    stockKind: "owned",
    estimated: true,
    gaps: ["sizes-estimated", "glass-pane-contrast", ...o.gaps],
  };
}

const glass = (sku: string, d: number, h: number, profile: Pf, style: string, look: string, gaps: string[] = [], material: MaterialName = "glass-clear", name?: string, shades?: ShadeDef[]): ProductDef =>
  vessel({ sku, d, h, profile, style, material, look, gaps: ["glass-tableware", ...gaps], name, shades });

const crystal = (sku: string, d: number, h: number, profile: Pf, style: string, look: string, gaps: string[] = ["glass-relief"], name?: string): ProductDef =>
  vessel({ sku, d, h, profile, style, material: "crystal", look, gaps, name });

const cyl = (sku: string, d: number, h: number, name?: string): ProductDef =>
  vessel({ sku, d, h, profile: P.cylinder, style: "cylinder", material: "glass-clear", look: "צילינדר זכוכית שקופה ישר", name });

/** A hurricane sleeve (open at both ends), its tints and its ribbed version as shades of one size. */
function hurricane(key: string, d: number, h: number, versions: { sku: string; key: string; name: string; swatch: string; material: MaterialName }[]): ProductDef {
  const first = src(versions[0].sku);
  const codes = versions.map((v) => v.sku).join(", ");
  return {
    key,
    name: `הוריקן פתוח 2 כיוונים ${d / 10}×${h / 10}`,
    category: "vases",
    layer: "table",
    dimensions: { diameterMm: d, heightMm: h },
    appearance: { shape: "circle", content: "none", symbolStyle: "cylinder", revolve: prof(P.cylinder), material: "glass-clear" },
    spec: [`שרוול זכוכית פתוח משני הצדדים, קוטר ${d / 10} ס״מ, גובה ${h / 10} ס״מ`, `מק״ט ${codes}`, first.url].join(" · "),
    tags: ["מודרני"],
    shades: versions.map((v) => ({ key: v.key, name: v.name, swatch: v.swatch, photo: src(v.sku).photos[0], material: v.material })),
    stockKind: "owned",
    gaps: ["glass-open-sleeve", ...(versions.some((v) => v.material === "glass-tinted") ? ["glass-tint-lustre"] : []), ...(versions.some((v) => v.key === "ribbed") ? ["glass-relief"] : [])],
  };
}

const CLR = { key: "clear", name: "שקוף", swatch: CLEAR, material: "glass-clear" as MaterialName };
const RIB = { key: "ribbed", name: "פסים", swatch: CLEAR, material: "glass-clear" as MaterialName };
const GREY = { key: "grey", name: "אפור", swatch: "#6E7277", material: "glass-tinted" as MaterialName };
const HONEY = { key: "honey", name: "דבש", swatch: "#C9A15A", material: "glass-tinted" as MaterialName };

const products: ProductDef[] = [
  // ── פמוטים: holders and sets ───────────────────────────────────────────────────────────────
  holder({ sku: "J25021-SET", profile: P.taperTall, heights: [260, 230, 200], d: 80, candle: "taper", look: "שלושה פמוטי נר דק על רגל דקה ובסיס עגול שטוח, זכוכית שקופה" }),
  holder({ sku: "J25023", profile: P.ribbedMini, heights: [50], d: 90, candle: "taper", look: "פמוט נמוך דמוי קריסטל בפסים, שתי קומות", estimated: true, gaps: ["glass-relief"] }),
  holder({ sku: "C17213-SET", profile: P.royal, heights: [250, 180, 130], d: 90, candle: "taper", look: "שלושה פמוטי נר דק בצורת בלוסטר", estimated: true }),
  holder({ sku: "C1594", profile: P.mini, heights: [50], d: 60, candle: "taper", look: "פמוט זכוכית קטן לנר דק", estimated: true }),
  holder({ sku: "C16785-SET", profile: P.hobnail, heights: [300, 200], d: 100, look: "שני פמוטים לנר עבה עם כדור נקודות (hobnail) באמצע", estimated: true, gaps: ["glass-relief"] }),
  holder({ sku: "J24127-SET", profile: P.golden, heights: [300, 260, 220], d: 110, look: "שלושה פמוטים לנר עבה, בטן בלוסטר רחבה", estimated: true }),
  holder({ sku: "J24128-SET", profile: P.horizon, heights: [300, 250, 180], d: 80, candle: "taper", look: "שלושה פמוטי נר דק — עמוד זכוכית מחורץ", estimated: true, gaps: ["glass-relief"] }),
  holder({ sku: "C16784-SET", profile: P.hobnail, heights: [330, 250], d: 110, look: "שני פמוטים לנר עבה עם כדור נקודות (hobnail)", estimated: true, gaps: ["glass-relief"] }),
  holder({ sku: "C15993-SET", profile: P.vista, heights: [300, 240, 200], d: 100, look: "שלושה פמוטים לנר עבה, עמוד עם טבעות חרוז", estimated: true }),
  holder({ sku: "C14737-SET", profile: P.oasis, heights: [150, 120, 100], d: 100, look: "שלושה פמוטים נמוכים לנר עבה, בסיס חרוט קריסטל", estimated: true, gaps: ["glass-relief"] }),
  holder({ sku: "C14437-SET", profile: P.haven, heights: [200, 140], d: 100, look: "שני פמוטים לנר עבה, כדור באמצע העמוד", estimated: true }),
  holder({ sku: "C15506-SET", profile: P.seattle, heights: [300, 270], d: 100, look: "שני פמוטים לנר עבה, עמוד כדורים מוערמים", estimated: true }),
  holder({ sku: "C8697-SET", profile: P.grace, heights: [300, 220, 200], d: 100, look: "שלושה פמוטים לנר עבה, עמוד בלוסטר מתרחב", estimated: true }),
  // ── crystal candelabra ─────────────────────────────────────────────────────────────────────
  candelabrum({ sku: "CLT149L", style: "tiered", arms: 9, w: 450, h: 900, look: "9 קנים בשתי קומות, זכוכית מגן צבעוני על כל קנה, טיפות קריסטל תלויות, עמוד קריסטל", gaps: [], candles: { kind: "taper", guard: "tulip", drops: "full", heights: "centre" }, profile: P.crystalStem }),
  candelabrum({ sku: "CLT304", style: "sleeves", arms: 6, w: 300, d: 150, h: 1000, look: "שישה מוטות אקריליק/קריסטל בגבהים מדורגים על בסיס, צילינדר זכוכית על כל מוט", gaps: [], candles: { kind: "pillar", guard: "cylinder", guardDiameterMm: 80, guardHeightMm: 250, heights: "stepped" } }),
  candelabrum({ sku: "CLT108", style: "sleeves", arms: 5, w: 420, h: 800, look: "5 קנים — מרכזי גבוה וארבעה סביבו, מגן זכוכית צבעוני, טיפות קריסטל", gaps: [], candles: { kind: "taper", guard: "tulip", drops: "full", heights: "centre", armShape: "s" }, profile: P.crystalStem }),
  candelabrum({ sku: "CLT193L", style: "sleeves", arms: 5, w: 450, h: 850, look: "5 קנים על זרועות S, צילינדר זכוכית גבוה על כל קנה, עמוד קריסטל", gaps: [], candles: { kind: "pillar", guard: "cylinder", guardDiameterMm: 90, guardHeightMm: 300, heights: "centre", armShape: "s" }, profile: P.crystalStem }),
  candelabrum({ sku: "clt327c", style: "fan", arms: 13, w: 500, d: 160, h: 1000, look: "13 קנים במניפה מדורגת לנרות דקים, עמוד קריסטל גבוה", gaps: ["candle-taper-colour"], candles: { kind: "taper", heights: "centre" } }),
  candelabrum({ sku: "cla300", style: "tiered", arms: 13, w: 550, h: 1000, look: "13 קנים עם כוסות קריסטל, זרועות מעוקלות בשתי קומות", gaps: [], candles: { kind: "taper", heights: "centre", armShape: "s" }, profile: P.crystalStem }),

  // ── כוסות ──────────────────────────────────────────────────────────────────────────────────
  glass("ES8040A", 70, 115, P.stemless, "vase", "כוס יין ללא רגל, דופן עם פסים עדינים", ["glass-relief"]),
  glass("DSJ0315", 90, 215, P.tulipWine, "trumpet", "כוס יין על רגל, גביע צבעוני בחריטת קריסטל", ["glass-relief"], "crystal"),
  glass("EJ8035A", 75, 200, P.tallWine, "trumpet", "כוס יין על רגל, גביע גבוה בפסים עדינים", ["glass-relief"]),
  glass("KB171-3N", 80, 170, P.footedGoblet, "trumpet", "גביע על רגל קצרה, זכוכית כחולה־אפורה בתבליט גלים", ["glass-relief", "glass-tint-lustre"], "glass-tinted", undefined, [{ key: "blue", name: "כחול אפרפר", swatch: "#4E6A86", photo: src("KB171-3N").photos[0], material: "glass-tinted" }]),
  glass("DSJ0231", 100, 165, P.coupe, "trumpet", "כוס קופה (מרטיני) — קערה רדודה בחריטת קריסטל על רגל", ["glass-relief"], "crystal"),
  glass("DSJ0324", 100, 145, P.coupe, "trumpet", "כוס קופה נמוכה, קערה בחריטת קריסטל", ["glass-relief"], "crystal"),
  glass("DSJ0123", 115, 170, P.martini, "trumpet", "כוס מרטיני — חרוט בחריטת קריסטל על רגל", ["glass-relief"], "crystal"),
  glass("60138", 59, 137, P.highball, "cylinder", "כוס הייבול חלקה"),
  glass("J25125", 70, 130, P.highball, "cylinder", "כוס הייבול בחריטת קריסטל", ["glass-relief"], "crystal"),
  glass("J25124", 65, 125, P.highball, "cylinder", "כוס הייבול, בסיס יהלומים", ["glass-relief"], "crystal"),
  glass("J25123", 65, 140, P.highball, "cylinder", "כוס הייבול בפסים", ["glass-relief"]),
  glass("J25122", 70, 185, P.tulipWine, "trumpet", "כוס על רגל, גביע צר בפסים", ["glass-relief"]),
  glass("VZ8185", 90, 185, P.footedGoblet, "trumpet", "כוס גביע על רגל עם טבעת, פסים", ["glass-relief"]),
  glass("J25120", 80, 155, P.footedGoblet, "trumpet", "גביע על רגל, חריטת יהלומים", ["glass-relief"], "crystal"),
  glass("J24134", 85, 100, P.tumbler, "vase", "כוס וויסקי בחריטת קריסטל", ["glass-relief"], "crystal"),
  glass("J24133", 85, 200, P.footedGoblet, "trumpet", "גביע גבוה בחריטת קריסטל", ["glass-relief"], "crystal"),
  glass("J24132", 85, 200, P.tulipWine, "trumpet", "כוס יין על רגל, גביע מחורץ", ["glass-relief"], "crystal"),
  glass("J23343-A", 90, 200, P.tulipWine, "trumpet", "כוס יין חלקה עם שפת זהב וטבעת זהב ברגל", ["glass-gold-rim"]),
  vessel({
    sku: "J24124-PURPLE",
    name: "כוס דגם UNIC",
    d: 85,
    h: 150,
    profile: P.footedGoblet,
    style: "trumpet",
    material: "glass-tinted",
    look: "גביע על רגל בתבליט, זכוכית צבעונית",
    gaps: ["glass-tableware", "glass-relief", "glass-tint-lustre"],
    shades: [
      { key: "purple", name: "סגול", swatch: "#8B6070", photo: src("J24124-PURPLE").photos[0], material: "glass-tinted" },
      { key: "blue", name: "כחול", swatch: "#4F7590", photo: src("J24124-BLUE").photos[0], material: "glass-tinted" },
      { key: "green", name: "ירוק בהיר", swatch: "#97A56A", photo: src("J24124-GREEN").photos[0], material: "glass-tinted" },
    ],
  }),

  // ── דמוי קריסטל: bowls, vases, stands ─────────────────────────────────────────────────────
  crystal("J25020-S", 195, 150, P.compote, "pedestal", "קערה פחוסה על רגל, חריטת יהלומים — קטנה מתוך סט", ["glass-relief"]),
  crystal("J25020-L", 250, 180, P.compote, "pedestal", "קערה פחוסה על רגל, חריטת יהלומים — גדולה מתוך סט", ["glass-relief"]),
  {
    ...crystal("J25022", 75, 95, P.cylinder, "cylinder", "כוס לנר בפסים"),
    category: "candlesticks",
    categoryFields: { arms: 1 },
    appearance: { shape: "circle", content: "none", symbolStyle: "cluster", material: "crystal" },
    tags: ["קלאסי"],
  },
  crystal("J251001-B", 110, 340, P.echoFooted, "vase", "ואזה על רגל ECHO — פסים, צוואר מצר וצווארון, רגל מחורצת"),
  crystal("J251001-S", 135, 400, P.echoFooted, "vase", "ואזה על רגל ECHO — פסים, צוואר מצר וצווארון, רגל מחורצת"),
  crystal("J251002-B", 135, 300, P.echo, "vase", "ואזה ECHO — פסים, מתרחבת לכתף ונסגרת לצוואר", ["glass-relief", "glass-rim"]),
  crystal("J251002-S", 110, 240, P.echo, "vase", "ואזה ECHO — פסים, מתרחבת לכתף ונסגרת לצוואר", ["glass-relief", "glass-rim"]),
  crystal("J251004", 60, 125, P.bottle, "vase", "בקבוק פסים, פיה צרה 2.5 ס״מ, 200 מ״ל"),
  crystal("J251006", 130, 360, P.linoy, "trumpet", "ואזה גבוהה על רגל, פסים, שפה משוננת", ["glass-relief", "glass-rim"]),
  crystal("J251007-29", 180, 290, P.marcoPolo, "urn", "מרקו פולו — גביע מחורץ על רגל, שפה פתוחה"),
  crystal("J251007-23", 150, 230, P.marcoPolo, "urn", "מרקו פולו — גביע מחורץ על רגל, שפה פתוחה"),
  crystal("J251007-19", 120, 190, P.marcoPolo, "urn", "מרקו פולו — גביע מחורץ על רגל, שפה פתוחה"),
  crystal("J251008-S", 125, 240, P.celio, "trumpet", "אגרטל celio — בטן עלים, צוואר חצוצרה, על רגל"),
  crystal("J251008-L", 150, 300, P.celio, "trumpet", "אגרטל celio — בטן עלים, צוואר חצוצרה, על רגל"),
  crystal("J251009-14", 130, 140, P.trapeze, "pedestal", "קערה טרפז על רגל, פסים, שפה משוננת", ["glass-relief", "glass-rim"]),
  crystal("J251009-21", 255, 210, P.trapeze, "pedestal", "קערה טרפז על רגל, פסים, שפה משוננת", ["glass-relief", "glass-rim"]),
  crystal("VZ1441-25", 200, 250, P.urnWide, "urn", "מרקו פולו פחוס — כד רחב על רגל קצרה, שפה מגולגלת"),
  crystal("VZ1441-19", 150, 190, P.urnWide, "urn", "מרקו פולו פחוס — כד רחב על רגל קצרה, שפה מגולגלת"),
  crystal("VZ1441", 130, 100, P.urnWide, "urn", "מרקו פולו פחוס קטן — כד רחב על רגל קצרה"),
  crystal("J251015", 290, 120, P.cakeStand, "pedestal", "מגש עוגה עגול שטוח על רגל, פסים רדיאליים", ["glass-relief"], "מגש עגול דמוי קריסטל על רגל 29 — שטוח"),
  crystal("J251011", 290, 120, P.crownBowlStand, "pedestal", "קערה רדודה עם שפת כתר על רגל", ["glass-relief", "glass-rim"], "מגש עגול דמוי קריסטל על רגל 29 — שפת כתר"),
  crystal("J251016", 220, 200, P.deepBowlFoot, "pedestal", "קערה עמוקה על רגל, תבליט עלי כותרת"),
  vessel({ sku: "J251008", d: 280, depth: 215, h: 140, profile: P.boatBowl, style: "pedestal", material: "crystal", look: "קערה אובלית (סירה) על רגל, שפה משוננת", gaps: ["glass-relief", "glass-rim"] }),
  crystal("J251010", 225, 120, P.cakeStand, "pedestal", "מגש עוגה עגול על רגל, פסים רדיאליים", ["glass-relief"]),
  crystal("J251017", 320, 125, P.cakeStand, "pedestal", "מגש עוגה עגול גדול על רגל, פסים רדיאליים", ["glass-relief"]),
  trayOnFoot("J251012-38", 380, 170, 120),
  trayOnFoot("J251012-34", 340, 170, 90),

  // ── tall vases ────────────────────────────────────────────────────────────────────────────
  crystal("VZ399-90", 150, 900, P.bionce, "trumpet", "ואזה bionce — צינור מחורץ על רגל קטנה", ["glass-relief"]),
  crystal("VZ399-80", 150, 800, P.bionce, "trumpet", "ואזה bionce — צינור מחורץ על רגל קטנה", ["glass-relief"]),
  crystal("VZ399-65", 150, 650, P.bionce, "trumpet", "ואזה bionce — צינור מחורץ על רגל קטנה", ["glass-relief"]),
  vessel({ sku: "VZ1088-100", d: 270, h: 1000, profile: P.coni, style: "trumpet", material: "glass-clear", look: "ואזת חצוצרה — גבעול דק ופה רחב על רגל עגולה (הצללית לפי התמונה)", gaps: [] }),
  vessel({ sku: "VZ1088-76", d: 270, h: 760, profile: P.coni, style: "trumpet", material: "glass-clear", look: "ואזת חצוצרה — גבעול דק ופה רחב על רגל עגולה (הצללית לפי התמונה)", gaps: [] }),
  crystal("bb700-80", 230, 800, P.daVinci, "trumpet", "ואזה דה וינצ׳י — חצוצרה מחורצת עם כפתור, רגל פעמון", ["glass-relief"]),
  crystal("bb700-100", 230, 1000, P.daVinci, "trumpet", "ואזה דה וינצ׳י — חצוצרה מחורצת עם כפתור, רגל פעמון", ["glass-relief"]),
  vessel({ sku: "VZ318-100", d: 240, h: 1000, profile: P.venezia, style: "trumpet", material: "glass-clear", look: "ואזה ונציה — חצוצרה עם כדור בגבעול, בסיס 18" }),
  vessel({ sku: "VZ318-80", d: 240, h: 800, profile: P.venezia, style: "trumpet", material: "glass-clear", look: "ואזה ונציה — חצוצרה עם כדור בגבעול, בסיס 16" }),
  vessel({ sku: "177-100", d: 260, h: 1000, profile: P.bellFoot, style: "trumpet", material: "glass-clear", look: "ואזת חצוצרה על רגל פעמון כבדה, בסיס 24" }),
  vessel({ sku: "177-76", d: 260, h: 760, profile: P.bellFoot, style: "trumpet", material: "glass-clear", look: "ואזת חצוצרה על רגל פעמון כבדה, בסיס 24" }),

  // ── cylinders ─────────────────────────────────────────────────────────────────────────────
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

  // ── hurricanes (open both ends), a size per row, its tints and ribbing as shades ───────────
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
  vessel({ sku: "glass cover for CLT193", name: "הוריקן צבעוני לפמוט NEW YORK", d: 110, h: 250, profile: P.tulipGuard, style: "vase", material: "glass-clear", look: "זכוכית מגן בצורת צבעוני עם שפה גלית — חלף לפמוט NEW YORK", gaps: ["glass-rim", "glass-open-sleeve"] }),
  vessel({ sku: "glass cylinder for CLT327C", name: "צילינדר זכוכית לפמוט MIAMI", d: 50, h: 300, profile: P.cylinder, style: "cylinder", material: "glass-clear", look: "צילינדר זכוכית צר — חלף לפמוט MIAMI", gaps: ["glass-open-sleeve", "sizes-estimated"] }),
];

/** A rectangular tray on a square foot: a round lathe cannot be laid on a rectangle, so it is two
 *  shapes at their own heights — the foot from the floor, the tray on top of it — under an outline
 *  that only says how far it reaches (`body: none`). */
function trayOnFoot(sku: string, w: number, d: number, h: number): ProductDef {
  const s = src(sku);
  const plate = 15;
  return {
    key: sku,
    name: s.name,
    category: "other",
    layer: "table",
    dimensions: { widthMm: w, depthMm: d, heightMm: h },
    appearance: {
      shape: "rect",
      content: "none",
      body: "none",
      material: "crystal",
      parts: [
        { id: "foot", shape: "rect", widthMm: Math.round(w * 0.3), depthMm: Math.round(d * 0.5), x: 0, y: 0, rotation: 0, zMm: 0, heightMm: h - plate, material: "crystal" },
        { id: "tray", shape: "rect", widthMm: w, depthMm: d, x: 0, y: 0, rotation: 0, zMm: h - plate, heightMm: plate, material: "crystal" },
      ],
    },
    spec: ["מגש מלבני דמוי קריסטל על רגל מרובעת", s.text, `מק״ט ${sku}`, s.url].join(" · "),
    tags: ["זוהר"],
    shades: [clear(sku, "crystal")],
    stockKind: "owned",
    gaps: ["glass-rect-pedestal", "glass-relief", "glass-rim", "glass-pane-contrast"],
  };
}

export const DECOR_SOURCE_SKUS = Object.keys(SRC);

/** What is pressed into each piece's glass and how its lip is cut (lib/catalog/glass.ts — the supplier
 *  gaps round 2), read off what its photograph shows (the spec's first line): diamonds, hobnail
 *  bumps, ribs, lobes, a scalloped or wavy lip, a gold rim, lustre. A hurricane's "ribbed" is a SHADE
 *  of a smooth row — a relief per shade is not built, so those keep their gap. */
export function glassOf(p: ProductDef): GlassSpec | undefined {
  const look = p.spec.split(" · ")[0];
  const g: GlassSpec = {};
  const perShade = p.shades.some((x) => x.key === "ribbed");
  // A rectangular tray is no turned body: its relief and lip are not built (glass-rect-pedestal).
  if (p.appearance?.shape === "rect") return undefined;
  if (!perShade) {
    if (/יהלומ|DIAMOND|חריטת קריסטל|חרוט קריסטל/.test(look)) g.relief = "cut";
    else if (/hobnail|נקודות/.test(look)) g.relief = "hobnail";
    else if (/בטן עלים|עלי כותרת/.test(look)) g.relief = "fluted";
    else if (/תבליט גלים/.test(look)) g.relief = "swirl";
    else if (/פסים רדיאליים/.test(look)) g.relief = "ribbed";
    else if (/פסים|מחורץ|מחורצת|בתבליט/.test(look)) g.relief = "ribbed";
    else if (/מרקו פולו/.test(p.name)) g.relief = "ribbed";
    // The rest of the crystal-look line ("דמוי קריסטל") is cut glass.
    else if (/דמוי קריסטל/.test(p.name) && p.gaps?.includes("glass-relief")) g.relief = "cut";
    if (g.relief === "ribbed" && /עדינים/.test(look)) g.count = 40;
  }
  if (/שפה משוננת|שפת כתר/.test(look)) g.rim = "scalloped";
  else if (/שפה גלית/.test(look)) g.rim = "wavy";
  else if (p.gaps?.includes("glass-rim")) g.rim = "scalloped";
  if (/שפת זהב/.test(look)) g.rimBand = "#c9a24a";
  if (!perShade && p.gaps?.includes("glass-tint-lustre")) g.lustre = true;
  return Object.keys(g).length ? g : undefined;
}

/** Gaps the supplier gaps round 2 closed: the pane shows glass on black; relief, lip, gold rim and
 *  lustre are built where the row now says them. */
function closedGlass(p: ProductDef, g: GlassSpec | undefined): string[] {
  const out = ["glass-pane-contrast"];
  if (g?.relief) out.push("glass-relief");
  if (g?.rim) out.push("glass-rim");
  if (g?.rimBand) out.push("glass-gold-rim");
  if (g?.lustre) out.push("glass-tint-lustre");
  return out;
}

for (const p of products) {
  // Drinking glasses have a category of their own now (כלי שולחן וכוסות — the supplier gaps round 7).
  if (p.gaps?.includes("glass-tableware")) {
    p.category = "tableware";
    p.gaps = p.gaps.filter((x) => x !== "glass-tableware");
  }
  const g = glassOf(p);
  if (g) p.appearance = { ...(p.appearance ?? { shape: "circle", content: "none" }), glass: g as AppearanceDef["glass"] };
  const closed = closedGlass(p, g);
  p.gaps = (p.gaps ?? []).filter((x) => !closed.includes(x));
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
