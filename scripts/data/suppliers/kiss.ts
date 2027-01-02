// כיס-אות (kiss-ot.com) — event chair rental, Rehovot. Their shop (WooCommerce, read 2026-11-21) lists
// 83 products; most are one MODEL in several colours, so a model is one row here and every colour is
// a shade carrying its own photograph (kiss-source.json, keyed by the shop's product id).
//
// The shop publishes NO sizes. Every row's size is the usual size of that kind of chair, marked
// "מידות משוערות" in its spec and `estimated`, until the supplier gives theirs.
import type { Finish } from "@/lib/catalog/finish";
import type { AppearanceDef, MaterialName, PieceLooksDef, ProductDef, ShadeDef, SupplierDef } from "./types";
import source from "./kiss-source.json";

const SRC = source as Record<string, { name: string; url: string; photos: string[] }>;
const photo = (id: number): string => SRC[String(id)].photos[0];

// The colours the photographs show (calibrated 2026-12 QA pass).
const C = {
  white: "#F4F2EE",
  coolWhite: "#EFEFF2",
  offWhite: "#ECE8E1",
  oatmeal: "#DCD3C6",
  champagne: "#E5DDD4",
  black: "#1D1D1D",
  glossBlack: "#161616",
  gold: "#D9B04A",
  /** The gilt paint of the chiavari and the gold Napoleon: older and browner than polished gold. */
  gilt: "#C2A275",
  /** The brushed tube of the Vegas, and the pale polished one of the Belmond. */
  brushedGold: "#CDA872",
  paleGold: "#FFD092",
  /** The solid moulded gold of Venezia and Chanel: redder than the gilt of the chiavari. */
  mouldedGold: "#F2B264",
  silver: "#D0D4D8",
  clear: "#E9EFF2",
  beige: "#DCCFBD",
  mocha: "#E2D7C7",
  wood: "#A87D52",
  lightOak: "#C7965F",
  paleRattan: "#E3C6A6",
  honeyOak: "#A26B38",
  safariOak: "#94602F",
  safariCord: "#DF9D58",
  caramelWood: "#B67B43",
  honeyTeak: "#8F6C4B",
  goldenCane: "#D2A459",
  rubbed: "#A69788",
  brushedWood: "#8C7668",
  paleOak: "#B98F6B",
  limedOak: "#BD966A",
  paperCord: "#DDBF93",
  washOak: "#A69076",
  darkWood: "#6E4B3C",
  bamboo: "#B87634",
  burgundy: "#6E1E2E",
  lightBlue: "#A9C3D9",
  navy: "#24407A",
  velvetGreen: "#7E8A3C",
  mustard: "#C99A2E",
  red: "#A3182A",
  stGreen: "#9DB46B",
  stYellow: "#E8B23A",
};

function shade(key: string, name: string, swatch: string, id: number, material?: MaterialName): ShadeDef {
  return { key, name, swatch, photo: photo(id), ...(material ? { material } : {}) };
}

/** The San Tropez striped fabric, read off the eight striped shades' photographs (2026-11-30 — the
 *  item editor round's proof): a band in the shade's colour and a cream one, 41 and 16 mm against a
 *  44 cm seat, the same fabric on both chairs. On the seat, so the back — which inherits the seat —
 *  is striped too. The photographs run them front to back over the seat (down its rim as gores) and
 *  top to bottom down the back pad. Since the pattern direction rule (components/scene/
 *  scene-geometry.ts patternFrame, pinned by check:scene-geometry) a direction is read in the ITEM's
 *  frame, and the two parts need opposite words: the seat is a horizontal face, where "along" is
 *  front to back (the side as gores meeting at the front) and "around" side to side, round the
 *  cushion as rings; the back pad is a rod lying across the chair, where "around" is rings round
 *  the rod — top to bottom as the back is seen — and "along" side to side. So the seat is seeded
 *  "along" and the back, which would otherwise inherit the seat's, its own "around" (2026-12-01,
 *  checked beside the photographs in the editor's 3D: seeded "around" on the seat alone, the seat
 *  ran 90° off them). */
const ST_CREAM = "#e2ded4";
const ST_STRIPE_MM = [41, 16];
function stripes(colour: `#${string}`, direction: "along" | "around"): Finish {
  return { pattern: { kind: "stripes", colours: [colour, ST_CREAM], widthsMm: ST_STRIPE_MM, direction } };
}
function stSeat(colour: `#${string}`): Record<string, Finish> {
  return { seat: stripes(colour, "along"), back: stripes(colour, "around") };
}
/** A striped shade: its colour band read off its own photographs (the dining and the bar chair's,
 *  back and seat, averaged). The BAR chair's scalloped skirt is plain in the shade's colour in every
 *  striped photograph (seen 2026-11-30), so its shades stop the seat's stripes there with the finish
 *  model's explicit "plain" (`skirt: "plain"`); the dining chair's striped photographs show no skirt
 *  at all, so its skirt is left as it was. */
const ST_BAND = { beige: "#bdab92", black: "#2a2927", yellow: "#e8b255", green: "#a2af74" } as const;
function stStriped(key: keyof typeof ST_BAND, name: string, swatch: string, id: number, opts: { skirt?: "plain" } = {}): ShadeDef {
  const finishes = stSeat(ST_BAND[key]);
  if (opts.skirt === "plain") finishes.skirt = { pattern: { kind: "plain" } };
  return { ...shade(`${key}-stripes`, name, swatch, id), finishes };
}

interface ChairSpec {
  key: string;
  name: string;
  style: string;
  w: number;
  d: number;
  h: number;
  material?: MaterialName;
  shades: ShadeDef[];
  /** What the photograph shows (the spec text), before the code and the source. */
  look: string;
  gaps?: string[];
  ids: number[];
  /** Style tags (lib/catalog/categories.ts STYLE_TAGS). */
  tags: string[];
}

/** What each model is made of, piece by piece (lib/catalog/pieces.ts — the supplier gaps round 1),
 *  read off its photographs: the frame and the seat in their own colour and material, the cushion,
 *  and what a shade changes (`shades`: shade key → its pieces). */
const PIECES: Record<
  string,
  {
    pieces?: PieceLooksDef;
    finishes?: Record<string, Finish>;
    cushion?: "seat" | "seat-back";
    shades?: Record<string, PieceLooksDef>;
    shadeFinishes?: Record<string, Record<string, Finish>>;
  }
> = {
  // A white cushion on every frame; the black chair's is black, the clear one's white.
  chiavari: { cushion: "seat", pieces: { cushion: { colour: C.white, material: "velvet" } }, shades: { black: { cushion: { colour: C.black } } }, shadeFinishes: { gold: { frame: { shine: "satin" } }, silver: { frame: { shine: "satin" } } } },
  // A wash of pale paint rubbed back on warm oak, the turned edges worn through to cream.
  wash: { finishes: { frame: { colour: "#9C7650", material: "wood", grain: "washed" }, seat: { colour: "#CBA478", material: "wood", grain: "washed" } } },
  // Natural caramel wood Chiavari: solid smooth wood seat (NO cane on seat), open-weave cane ONLY on upper back panel!
  "chiavari-wood-cane": {
    finishes: {
      frame: { colour: "#BF7A42", material: "wood" },
      seat: { colour: "#C98A55", material: "wood" },
      backPanel: { colour: "#C48A4C", material: "velvet", pattern: { kind: "cane", colour: "#47200B" } },
    },
  },
  // White wood Chiavari: smooth white seat rail (NO cane on seat), bright white cane on upper back panel, domed oatmeal-linen cushion!
  "chiavari-white-cane": {
    cushion: "seat",
    pieces: { cushion: { colour: C.oatmeal, material: "velvet" } },
    finishes: {
      frame: { colour: C.white, material: "ceramic", shine: "satin" },
      seat: { colour: C.white, material: "ceramic", shine: "satin" },
      backPanel: { colour: "#F3F2EE", material: "linen", pattern: { kind: "cane", colour: "#A29E97" } },
      cushion: { colour: "#D2C6B6", material: "linen" },
    },
  },
  // Napoleon III: glossy black resin frame + satin black built-in cushion; gold shade with beige velvet seat.
  napoleon: {
    cushion: "seat",
    pieces: { cushion: { colour: C.white, material: "velvet" } },
    shades: { black: { cushion: { colour: "#232323" } }, "gold-velvet": { cushion: { colour: C.beige } } },
    shadeFinishes: {
      "gold-velvet": { frame: { shine: "satin" } },
      black: { frame: { colour: C.glossBlack, material: "ceramic", shine: "gloss" }, cushion: { colour: "#101011", material: "leather", shine: "satin" } },
    },
  },
  // Venezia & Chanel: reference gold photographs show bare solid moulded gold seats (no white cushion).
  venezia: {
    finishes: { frame: { shine: "satin" } },
  },
  chanel: {
    finishes: { frame: { shine: "satin" } },
  },
  // Diamond: oiled oak, its open grain plain on the seat, the turned parts redder.
  diamond: {
    finishes: { frame: { colour: "#9C6A40", material: "wood" }, seat: { colour: "#C09068", material: "wood" } },
  },
  ixim: {
    cushion: "seat",
    pieces: { cushion: { colour: "#F2F2F0", material: "velvet" } },
    shades: { black: { cushion: { colour: C.black } } },
    shadeFinishes: {
      white: { frame: { colour: C.coolWhite, material: "ceramic", shine: "gloss" } },
      black: { frame: { colour: C.glossBlack, material: "ceramic", shine: "gloss" } },
    },
  },
  // Vienna: all-white smooth resin frame & seat rail (NO cane on seat rail!), white open cane ONLY in back oval!
  vienna: {
    cushion: "seat",
    pieces: { cushion: { colour: "#F6F6F7", material: "velvet" } },
    finishes: {
      frame: { colour: "#F3F3F1", material: "ceramic", shine: "satin" },
      seat: { colour: "#F3F3F1", material: "ceramic", shine: "satin" },
      backPanel: { colour: "#F3F3F1", material: "linen", pattern: { kind: "cane", colour: "#A5A5A1" } },
    },
  },
  // Vegas: brushed silver/gold round metal frame + velvet seat & upper pad above the X + rosette!
  vegas: {
    cushion: "seat-back",
    pieces: { frame: { colour: C.brushedGold, material: "metal" }, cushion: { material: "velvet" } },
    finishes: { frame: { shine: "satin" }  },
    shades: { white: { frame: { colour: C.silver } } },
    shadeFinishes: { white: { frame: { colour: C.silver, material: "metal", shine: "satin" } } },
  },
  // Belmond: powder-coated white/black frames use ceramic/satin so white reads crisp white (not grey metal!), gold keeps metal!
  belmond: {
    pieces: { frame: { material: "metal" } },
    shades: Object.fromEntries(
      [
        ["white-white", C.white, "ceramic"], ["white-lightblue", C.white, "ceramic"], ["white-blue", C.white, "ceramic"], ["white-green", C.white, "ceramic"],
        ["black-black", C.black, "ceramic"], ["black-green", C.black, "ceramic"],
        ["gold-burgundy", C.paleGold, "metal"], ["gold-white", C.paleGold, "metal"], ["gold-black", C.paleGold, "metal"], ["gold-lightblue", C.paleGold, "metal"],
      ].map(([k, c, mat]) => [k, { frame: { colour: c, material: mat as MaterialName } }]),
    ),
    shadeFinishes: Object.fromEntries(
      ["white-white", "white-lightblue", "white-blue", "white-green", "black-black", "black-green", "gold-burgundy", "gold-white", "gold-black", "gold-lightblue"].map((k) => [
        k,
        { frame: { shine: "satin" as const } },
      ]),
    ),
  },
  "belmond-boucle": {
    pieces: { frame: { colour: C.black, material: "ceramic" } },
    finishes: { frame: { colour: "#1A1A1A", material: "ceramic", shine: "satin" } },
    shadeFinishes: { mocha: { seat: { colour: "#E8D4BD" }, back: { colour: "#E8D4BD" } } },
  },
  madonna: {
    pieces: { frame: { material: "wood" } },
    shades: Object.fromEntries(
      ["white", "mustard", "lightblue", "green", "black", "burgundy"].flatMap((v) => [
        [`white-${v}`, { frame: { colour: "#F5F4F1", material: "ceramic" as MaterialName } }],
        [`natural-${v}`, { frame: { colour: C.paleOak, material: "wood" as MaterialName } }],
      ]),
    ),
    shadeFinishes: Object.fromEntries(
      ["white", "mustard", "lightblue", "green", "black", "burgundy"].flatMap((v) => [
        [`white-${v}`, { frame: { colour: "#F5F4F1", material: "ceramic" as const, shine: "matte" as const }, ...(v === "white" && { seat: { colour: "#EEECE5", material: "linen" as const }, back: { colour: "#EEECE5", material: "linen" as const } }) }],
        [`natural-${v}`, { frame: { colour: C.paleOak, material: "wood" as const, grain: "figured" as const }, ...(v === "white" && { seat: { colour: "#EEECE5", material: "linen" as const }, back: { colour: "#EEECE5", material: "linen" as const } }) }],
      ]),
    ),
  },
  // Bistro Paris: dark walnut frame + bold black/white chevron V weave on seat & tall oval back!
  "bistro-paris": {
    pieces: { frame: { colour: C.darkWood, material: "wood" } },
    finishes: {
      frame: { colour: C.darkWood, material: "wood", grain: "figured" },
      seat: { colour: "#222222", material: "linen", pattern: { kind: "chevron", colours: ["#1e1e1e", "#eee5d6"], sizeMm: 155, direction: "along" } },
      backPanel: { colour: "#222222", material: "linen", pattern: { kind: "chevron", colours: ["#1e1e1e", "#eee5d6"], sizeMm: 145, direction: "along" } },
    },
  },
  // Australian: distressed grey-taupe/mushroom frame with slightly warmer tan seat center!
  australian: {
    shadeFinishes: {
      black: { frame: { colour: "#2B2A2E", material: "wood", grain: "figured" }, seat: { colour: "#2B2A2E", material: "wood", grain: "figured" } },
      rubbed: { frame: { colour: "#A79081", material: "wood", grain: "limed" }, seat: { colour: "#9C877B", material: "wood" } },
    },
  },
  // Nairobi: honey oak frame + tight woven rattan seat inset + open octagonal cane back medallion!
  nairobi: {
    finishes: {
      frame: { colour: C.honeyOak, material: "wood", grain: "figured" },
      seat: { colour: "#E08F4A", material: "rattan" },
      backPanel: { colour: "#C69A66", material: "linen", pattern: { kind: "cane", colour: "#4A2A12" } },
    },
  },
  // Safari: honey-brown oak frame + tight rattan seat inset + lighter tan twisted paper-cord back!
  safari: {
    finishes: {
      frame: { colour: C.safariOak, material: "wood", grain: "figured" },
      seat: { colour: "#E08F4A", material: "rattan" },
      backPanel: { colour: C.safariCord, material: "linen" },
    },
  },
  // Cross-light: light natural oak frame + pale natural straw rattan seat inset!
  "cross-light": {
    finishes: {
      frame: { colour: C.lightOak, material: "wood", grain: "figured" },
      seat: { colour: C.paleRattan, material: "rattan" },
    },
  },
  // Viking (Wishbone): limed light oak frame + natural paper-cord woven seat!
  viking: {
    finishes: {
      frame: { colour: C.limedOak, material: "wood", grain: "limed" },
      seat: { colour: C.paperCord, material: "rattan" },
    },
  },
  // Art Deco: mid grey-brown wood under heavy white brushing, frame and seat alike!
  "art-deco": {
    finishes: {
      frame: { colour: C.brushedWood, material: "wood", grain: "brushed" },
      seat: { colour: "#937A6A", material: "wood", grain: "brushed" },
    },
  },
  // Bamboo folding: glossy honey-amber tortoise bamboo with dark burn spots (C.bamboo is its shade's swatch)!
  "bamboo-folding": {
    finishes: { frame: { colour: "#B8662B", material: "wood", grain: "tortoise", shine: "gloss" }, seat: { colour: "#CE8D48", material: "wood" }, back: { colour: "#CB8743", material: "wood" } },
  },
  // Versailles folding: honey teak timber frame + golden open cane seat & back inserts!
  versailles: {
    finishes: {
      frame: { colour: C.honeyTeak, material: "wood" },
      seat: { colour: C.goldenCane, material: "linen", pattern: { kind: "cane", colour: "#6A4216" } },
      backPanel: { colour: C.goldenCane, material: "linen", pattern: { kind: "cane", colour: "#6A4216" } },
    },
  },
  // San Tropez dining & bar: matte/satin black wrought-iron frame; satin white leatherette on white shade!
  "saint-tropez": {
    pieces: { frame: { colour: C.black, material: "ceramic" } },
    finishes: { frame: { colour: "#1A1A1A", material: "ceramic", shine: "satin" } },
    shadeFinishes: { white: { seat: { shine: "satin" }, back: { shine: "satin" } } },
  },
  "saint-tropez-bar": {
    pieces: { frame: { colour: C.black, material: "ceramic" } },
    finishes: { frame: { colour: "#1A1A1A", material: "ceramic", shine: "satin" } },
    shadeFinishes: { white: { seat: { shine: "satin" }, back: { shine: "satin" } } },
  },
  // Romeo: matte satin black wrought iron + matte woven black fabric cushion!
  romeo: {
    cushion: "seat",
    pieces: { frame: { colour: "#1C1C1C", material: "ceramic" }, cushion: { colour: "#1E1E1E", material: "velvet" } },
    finishes: { frame: { colour: "#1C1C1C", material: "ceramic", shine: "satin" }, cushion: { colour: "#1F1F1F", material: "linen", shine: "matte" } },
  },
};

/** Each model's BACK and construction (lib/catalog/chair.ts — the supplier gaps round 5 + 2026-12
 *  QA bespoke models): exact structural model, seat height/shape, skirt, folding legs, pattern. */
const BUILT: Record<string, { style?: string; chair?: Record<string, unknown>; closes: string[] }> = {
  chiavari: { chair: { model: "chiavari" }, closes: [] },
  wash: { chair: { model: "wash" }, closes: [] },
  venezia: { style: "ring", chair: { model: "venezia" }, closes: ["chair-back-ring"] },
  vienna: { style: "ring", chair: { model: "vienna", backPanel: true }, closes: ["chair-back-ring", "chair-fabric-pattern"] },
  nairobi: { style: "bentwood", chair: { model: "nairobi", backPanel: true }, closes: ["chair-back-ring", "chair-bentwood", "chair-fabric-pattern"] },
  chanel: { style: "loops", chair: { model: "chanel" }, closes: ["chair-back-loops"] },
  diamond: { style: "ring", chair: { model: "diamond" }, closes: ["chair-back-loops"] },
  "art-deco": { style: "loops", chair: { model: "art-deco" }, closes: ["chair-back-loops"] },
  napoleon: { style: "napoleon", chair: { model: "napoleon" }, closes: ["chair-back-napoleon"] },
  ixim: { style: "lattice", chair: { model: "ixim" }, closes: ["chair-back-lattice"] },
  australian: { style: "bentwood", chair: { model: "australian", seat: "round" }, closes: ["chair-bentwood", "chair-round-seat"] },
  vegas: { chair: { model: "vegas" }, closes: [] },
  safari: { style: "bentwood", chair: { model: "safari", backPanel: true }, closes: ["chair-bentwood", "chair-fabric-pattern"] },
  "bistro-paris": { style: "bentwood", chair: { model: "bistro-paris", backPanel: true }, closes: ["chair-bentwood", "chair-fabric-pattern"] },
  viking: { style: "wishbone", chair: { model: "viking", seatMm: 440 }, closes: ["chair-wishbone", "chair-fabric-pattern"] },
  romeo: { style: "scroll", chair: { model: "romeo", seat: "round" }, closes: ["chair-iron-scroll", "chair-round-seat"] },
  madonna: { style: "bolster", chair: { model: "madonna" }, closes: ["chair-bolster"] },
  belmond: { style: "pad", chair: { model: "belmond", seat: "round", seatMm: 450 }, closes: ["chair-round-seat"] },
  "belmond-boucle": { style: "pad", chair: { model: "belmond", seat: "round", pattern: "boucle", seatMm: 450 }, closes: ["chair-round-seat", "chair-boucle"] },
  // Stripes are some of its SHADES — each striped shade carries its own pattern (stStriped).
  "saint-tropez": { style: "pad", chair: { model: "saint-tropez", seat: "round", skirt: "scalloped" }, closes: ["chair-round-seat", "chair-skirt"] },
  "saint-tropez-bar": { style: "pad", chair: { model: "saint-tropez", seat: "round", skirt: "scalloped", seatMm: 710, piping: "self" }, closes: ["chair-round-seat", "chair-skirt", "chair-bar-height"] },
  "chiavari-wood-cane": { chair: { model: "chiavari-cane", backPanel: true }, closes: ["chair-fabric-pattern"] },
  "chiavari-white-cane": { chair: { model: "chiavari-cane", backPanel: true }, closes: ["chair-fabric-pattern"] },
  "cross-light": { chair: { model: "cross-light" }, closes: ["chair-fabric-pattern"] },
  versailles: { chair: { model: "versailles", legs: "cross", backPanel: true }, closes: ["chair-fabric-pattern", "chair-folding-detail"] },
  "bamboo-folding": { chair: { model: "bamboo-folding", legs: "cross" }, closes: ["chair-folding-detail"] },
};

/** Gaps round 1 closed for every chair (2026-11-25): a chair reads its material, its pieces and its
 *  cushion, a clear shade is acrylic. */
const CLOSED = new Set(["chair-material", "chair-two-tone", "chair-cushion", "chair-clear-shade"]);

function chair(s: ChairSpec): ProductDef {
  const made = PIECES[s.key];
  const built = BUILT[s.key];
  const chairSpec = { ...(made?.cushion ? { cushion: made.cushion } : {}), ...(built?.chair ?? {}) };
  const appearance: AppearanceDef = {
    shape: "rect",
    content: "none",
    symbolStyle: built?.style ?? s.style,
    ...(s.material ? { material: s.material } : {}),
    ...(made?.pieces ? { pieces: made.pieces } : {}),
    ...(Object.keys(chairSpec).length ? { chair: chairSpec } : {}),
  };
  const shades = s.shades.map((sh) => {
    const sp = made?.shades?.[sh.key];
    const sf = made?.shadeFinishes?.[sh.key];
    if (!sp && !sf) return sh;
    return {
      ...sh,
      ...(sp ? { pieces: sp } : {}),
      ...(sf ? { finishes: { ...(sh.finishes ?? {}), ...sf } } : {}),
    };
  });
  const codes = s.ids.map((id) => `#${id}`).join(" ");
  return {
    key: s.key,
    name: s.name,
    category: "chairs",
    layer: "floor",
    dimensions: { widthMm: s.w, depthMm: s.d, heightMm: s.h },
    appearance,
    ...(made?.finishes ? { finishes: made.finishes } : {}),
    spec: `${s.look} · מידות משוערות (הספק לא פרסם מידות) · מק״ט באתר ${codes} · ${SRC[String(s.ids[0])].url}`,
    tags: s.tags,
    shades,
    // The supplier OWNS its chairs; "rented" is what a studio's copy becomes (lib/marketplace).
    stockKind: "owned",
    estimated: true,
    gaps: ["sizes-estimated", ...(s.gaps ?? []).filter((g) => !CLOSED.has(g) && !built?.closes.includes(g))],
  };
}

const products: ProductDef[] = [
  chair({
    key: "chiavari",
    tags: ["קלאסי", "זוהר"],
    name: "כיסא צ׳יברי",
    style: "chiavari",
    w: 410,
    d: 460,
    h: 920,
    look: "צ׳יברי (טיפאני) — מוטות במבוק, גב סולם, כרית מושב לבנה (בשחור: כרית שחורה)",
    shades: [
      shade("gold", "זהב", C.gilt, 258, "metal"),
      shade("silver", "כסף", "#8F959C", 262, "metal"),
      shade("white", "לבן", C.white, 263),
      shade("black", "שחור", C.black, 261),
      shade("clear", "שקוף", C.clear, 260, "acrylic"),
    ],
    gaps: ["chair-cushion", "chair-clear-shade"],
    ids: [258, 262, 263, 261, 260],
  }),
  chair({
    key: "chiavari-wood-cane",
    tags: ["כפרי"],
    name: "כיסא עץ צ׳יברי רשת",
    style: "chiavari",
    w: 410,
    d: 460,
    h: 920,
    material: "wood",
    look: "צ׳יברי עץ טבעי, גב רשת קש (cane), מושב עץ",
    shades: [shade("natural", "עץ טבעי", C.caramelWood, 259)],
    gaps: ["chair-fabric-pattern"],
    ids: [259],
  }),
  chair({
    key: "chiavari-white-cane",
    tags: ["כפרי", "רומנטי"],
    name: "כיסא צ׳יברי עץ לבן גב רשת",
    style: "chiavari",
    w: 410,
    d: 460,
    h: 920,
    material: "wood",
    look: "צ׳יברי עץ צבוע לבן, גב רשת קש, כרית מושב בז׳",
    shades: [shade("white", "לבן", C.white, 1803)],
    gaps: ["chair-fabric-pattern", "chair-cushion"],
    ids: [1803],
  }),
  chair({
    key: "wash",
    tags: ["כפרי"],
    name: "כיסא עץ ווש משופשף",
    style: "chiavari",
    w: 410,
    d: 460,
    h: 920,
    material: "wood",
    look: "צ׳יברי עץ בגימור משופשף (ווש)",
    shades: [shade("rubbed", "עץ משופשף", C.washOak, 1396)],
    ids: [1396],
  }),
  chair({
    key: "napoleon",
    tags: ["קלאסי"],
    name: "כיסא נפוליאון",
    style: "chiavari",
    w: 425,
    d: 485,
    h: 920,
    look: "נפוליאון — משענת עליונה מקושתת וגב מוטות; השחור עם כרית שחורה מובנית, הזהב עם מושב קטיפה",
    shades: [
      shade("black", "שחור", C.black, 266),
      shade("white", "לבן", C.white, 264),
      shade("clear", "שקוף", C.clear, 265, "acrylic"),
      shade("gold-velvet", "זהב · מושב קטיפה", C.gilt, 1756, "metal"),
    ],
    gaps: ["chair-back-napoleon", "chair-cushion", "chair-clear-shade", "chair-two-tone"],
    ids: [266, 264, 265, 1756],
  }),
  chair({
    key: "venezia",
    tags: ["מודרני", "זוהר"],
    name: "כיסא ונציה",
    style: "dining",
    w: 410,
    d: 485,
    h: 940,
    look: "גב טבעת אליפסה פתוחה על רגלי צ׳יברי, כרית מושב",
    shades: [
      shade("gold", "זהב", C.mouldedGold, 271, "metal"),
      shade("white", "לבן", C.white, 268),
      shade("black", "שחור", C.black, 269),
      shade("clear", "שקוף", C.clear, 270, "acrylic"),
    ],
    gaps: ["chair-back-ring", "chair-cushion", "chair-clear-shade"],
    ids: [271, 268, 269, 270],
  }),
  chair({
    key: "chanel",
    tags: ["מודרני", "זוהר"],
    name: "כיסא שאנל",
    style: "dining",
    w: 415,
    d: 490,
    h: 950,
    look: "גב שתי לולאות משולבות (פניקס) על רגלי צ׳יברי, כרית מושב",
    shades: [
      shade("gold", "זהב", C.mouldedGold, 278, "metal"),
      shade("white", "לבן", C.white, 276),
      shade("black", "שחור", C.black, 277),
      shade("clear", "שקוף", C.clear, 275, "acrylic"),
    ],
    gaps: ["chair-back-loops", "chair-cushion", "chair-clear-shade"],
    ids: [278, 276, 277, 275],
  }),
  chair({
    key: "ixim",
    tags: ["מודרני"],
    name: "כיסא איקסים",
    style: "crossback",
    w: 420,
    d: 465,
    h: 930,
    look: "גב סריג איקסים (מעויינים) על רגלי צ׳יברי, כרית מושב",
    shades: [
      shade("white", "לבן", C.coolWhite, 272),
      shade("black", "שחור", C.black, 273),
      shade("clear", "שקוף", C.clear, 274, "acrylic"),
    ],
    gaps: ["chair-back-lattice", "chair-cushion", "chair-clear-shade"],
    ids: [272, 273, 274],
  }),
  chair({
    key: "vienna",
    tags: ["רומנטי"],
    name: "כיסא וינה",
    style: "dining",
    w: 405,
    d: 480,
    h: 930,
    look: "גב אליפסה ברשת קש, רגלי צ׳יברי, כרית מושב לבנה",
    shades: [shade("white", "לבן", C.white, 279)],
    gaps: ["chair-back-ring", "chair-fabric-pattern", "chair-cushion"],
    ids: [279],
  }),
  chair({
    key: "diamond",
    tags: ["כפרי"],
    name: "כיסא עץ דיימונד",
    style: "dining",
    w: 405,
    d: 480,
    h: 930,
    material: "wood",
    look: "עץ, גב עגול ובתוכו מעויין, רגליים עם חיזוקים",
    // light oak in the photograph, not walnut (the hard pass of 2026-11-26)
    shades: [shade("wood", "עץ", C.wood, 280)],
    gaps: ["chair-back-loops"],
    ids: [280],
  }),
  chair({
    key: "nairobi",
    tags: ["כפרי"],
    name: "כיסא עץ ניירובי",
    style: "dining",
    w: 460,
    d: 490,
    h: 930,
    material: "wood",
    look: "עץ מכופף, גב אליפסה ומושב ברשת קש",
    shades: [shade("wood", "עץ", C.honeyOak, 281)],
    gaps: ["chair-back-ring", "chair-bentwood", "chair-fabric-pattern"],
    ids: [281],
  }),
  chair({
    key: "safari",
    tags: ["כפרי", "טרופי"],
    name: "כיסא עץ ספארי",
    style: "dining",
    w: 485,
    d: 480,
    h: 920,
    material: "wood",
    look: "עץ מכופף, לוח גב ומושב בקליעת קש",
    shades: [shade("wood", "עץ", C.safariOak, 282)],
    gaps: ["chair-bentwood", "chair-fabric-pattern"],
    ids: [282],
  }),
  chair({
    key: "cross-light",
    tags: ["כפרי"],
    name: "כיסא עץ קרוס בהיר",
    style: "crossback",
    w: 505,
    d: 485,
    h: 890,
    material: "wood",
    look: "קרוס־בק עץ בהיר, מושב קש",
    shades: [shade("light", "עץ בהיר", C.lightOak, 1536)],
    gaps: ["chair-fabric-pattern"],
    ids: [1536],
  }),
  chair({
    key: "australian",
    tags: ["כפרי", "קלאסי"],
    name: "כיסא אוסטרלי",
    style: "dining",
    w: 420,
    d: 480,
    h: 890,
    material: "wood",
    look: "כיסא עץ מכופף (תונט) — גב שתי לולאות, טבעת בין הרגליים, מושב עגול",
    shades: [
      shade("rubbed", "עץ משופשף", C.rubbed, 1731),
      shade("black", "שחור", C.black, 1728),
      shade("white", "לבן", C.white, 1725),
    ],
    gaps: ["chair-bentwood", "chair-round-seat"],
    ids: [1731, 1728, 1725],
  }),
  chair({
    key: "vegas",
    tags: ["זוהר"],
    name: "כיסא וגאס",
    style: "crossback",
    w: 460,
    d: 480,
    h: 900,
    material: "velvet",
    look: "מסגרת מתכת זהב או כסוף עם X ומדליון בגב, משענת ומושב מרופדים קטיפה",
    shades: [
      shade("white", "ריפוד לבן", C.champagne, 1745),
      shade("blue", "ריפוד כחול", C.navy, 1742),
      shade("black", "ריפוד שחור", C.black, 1740),
      shade("light-blue", "ריפוד תכלת", C.lightBlue, 1738),
      shade("red", "ריפוד אדום", C.red, 1734),
    ],
    gaps: ["chair-two-tone"],
    ids: [1745, 1742, 1740, 1738, 1734],
  }),
  chair({
    key: "bamboo-folding",
    tags: ["טרופי"],
    name: "כיסא במבוק מתקפל",
    style: "folding",
    w: 480,
    d: 625,
    h: 850,
    material: "wood",
    look: "במבוק בגוון דבש, גב מוטות ומושב קנים, רגליים מוצלבות",
    shades: [shade("bamboo", "במבוק", C.bamboo, 1754)],
    gaps: ["chair-folding-detail"],
    ids: [1754],
  }),
  chair({
    key: "viking",
    tags: ["כפרי"],
    name: "כיסא ויקינג עץ משופשף",
    style: "dining",
    w: 575,
    d: 560,
    h: 760,
    material: "wood",
    look: "וישבון — משענת־ידיים מעוגלת ותמיכת Y, מושב קליעת חבל",
    shades: [shade("rubbed", "עץ משופשף", C.limedOak, 1758)],
    gaps: ["chair-wishbone", "chair-fabric-pattern"],
    ids: [1758],
  }),
  chair({
    key: "romeo",
    tags: ["רומנטי"],
    name: "כיסא רומיאו ברזל שחור",
    style: "dining",
    w: 405,
    d: 460,
    h: 880,
    material: "metal",
    look: "ברזל שחור, גב סלסולי לב, כרית מושב עגולה שחורה",
    shades: [shade("black", "שחור", C.black, 1760)],
    gaps: ["chair-iron-scroll", "chair-round-seat"],
    ids: [1760],
  }),
  chair({
    key: "belmond",
    tags: ["מודרני", "זוהר"],
    name: "כיסא בלמונד",
    style: "dining",
    w: 515,
    d: 525,
    h: 800,
    material: "velvet",
    look: "מושב כרית עגול ומשענת אליפסה מרופדים קטיפה, מסגרת צינור מתכת (זהב / לבן / שחור)",
    shades: [
      shade("white-white", "מסגרת לבנה · קטיפה לבנה", C.white, 1802),
      shade("white-lightblue", "מסגרת לבנה · קטיפה תכלת", C.lightBlue, 1801),
      shade("white-blue", "מסגרת לבנה · קטיפה כחולה", C.navy, 1795),
      shade("white-green", "מסגרת לבנה · קטיפה ירוקה", C.velvetGreen, 1794),
      shade("black-black", "מסגרת שחורה · קטיפה שחורה", C.black, 1800),
      shade("black-green", "מסגרת שחורה · קטיפה ירוקה", C.velvetGreen, 1780),
      shade("gold-burgundy", "מסגרת זהב · קטיפה בורדו", C.burgundy, 1799),
      shade("gold-white", "מסגרת זהב · קטיפה לבנה", C.white, 1798),
      shade("gold-black", "מסגרת זהב · קטיפה שחורה", C.black, 1797),
      shade("gold-lightblue", "מסגרת זהב · קטיפה תכלת", C.lightBlue, 1796),
    ],
    gaps: ["chair-two-tone", "chair-round-seat"],
    ids: [1802, 1801, 1795, 1794, 1800, 1780, 1799, 1798, 1797, 1796],
  }),
  chair({
    key: "belmond-boucle",
    tags: ["מודרני"],
    name: "כיסא בלמונד בוקלה",
    style: "dining",
    w: 515,
    d: 525,
    h: 800,
    material: "velvet",
    look: "מושב עגול ומשענת אליפסה בבד בוקלה, רגלי מתכת שחורות",
    shades: [
      shade("mocha", "מוקה", C.mocha, 1777),
      shade("white", "לבן", C.white, 1764),
      shade("black", "שחור", C.black, 1762),
    ],
    gaps: ["chair-boucle", "chair-two-tone", "chair-round-seat"],
    ids: [1777, 1764, 1762],
  }),
  chair({
    key: "madonna",
    tags: ["מודרני"],
    name: "כיסא מדונה",
    style: "dining",
    w: 490,
    d: 560,
    h: 800,
    material: "velvet",
    look: "גב גליל קטיפה על שני לוחות אנכיים, מושב מרופד; מסגרת עץ לבנה או טבעית",
    shades: [
      shade("white-white", "מסגרת לבנה · לבן", C.offWhite, 1828),
      shade("white-mustard", "מסגרת לבנה · חרדל", C.mustard, 1827),
      shade("white-lightblue", "מסגרת לבנה · תכלת", C.lightBlue, 1826),
      shade("white-green", "מסגרת לבנה · ירוק", C.velvetGreen, 1825),
      shade("white-black", "מסגרת לבנה · שחור", C.black, 1824),
      shade("white-burgundy", "מסגרת לבנה · בורדו", C.burgundy, 1823),
      shade("natural-white", "עץ טבעי · לבן", C.white, 1819),
      shade("natural-mustard", "עץ טבעי · חרדל", C.mustard, 1820),
      shade("natural-lightblue", "עץ טבעי · תכלת", C.lightBlue, 1818),
      shade("natural-green", "עץ טבעי · ירוק", C.velvetGreen, 1822),
      shade("natural-black", "עץ טבעי · שחור", C.black, 1821),
      shade("natural-burgundy", "עץ טבעי · בורדו", C.burgundy, 1805),
    ],
    gaps: ["chair-bolster", "chair-two-tone"],
    ids: [1828, 1827, 1826, 1825, 1824, 1823, 1819, 1820, 1818, 1822, 1821, 1805],
  }),
  chair({
    key: "versailles",
    tags: ["כפרי"],
    name: "כיסא עץ מתקפל ורסאי",
    style: "folding",
    w: 450,
    d: 480,
    h: 800,
    material: "wood",
    look: "עץ מתקפל, גב ומושב ברשת קש (cane)",
    shades: [shade("wood", "עץ", C.honeyTeak, 1804)],
    gaps: ["chair-folding-detail", "chair-fabric-pattern"],
    ids: [1804],
  }),
  chair({
    key: "art-deco",
    tags: ["קלאסי"],
    name: "כיסא ארט דקו עץ מוברש",
    style: "dining",
    w: 485,
    d: 470,
    h: 900,
    material: "wood",
    look: "עץ מוברש אפרפר, גב אליפסות משולבות, מושב עץ",
    shades: [shade("brushed", "עץ מוברש", C.brushedWood, 1830)],
    gaps: ["chair-back-loops"],
    ids: [1830],
  }),
  chair({
    key: "bistro-paris",
    tags: ["שחור-לבן"],
    name: "כיסא ביסטרו פריז עץ",
    style: "dining",
    w: 450,
    d: 480,
    h: 880,
    material: "rattan",
    look: "מסגרת במבוק/עץ מכופף חומה, גב ומושב קליעת שברון שחור־לבן",
    shades: [shade("bw", "שחור־לבן", "#3A3A3A", 1833)],
    gaps: ["chair-fabric-pattern", "chair-bentwood", "chair-two-tone"],
    ids: [1833],
  }),
  chair({
    key: "saint-tropez",
    tags: ["רומנטי"],
    name: "כיסא סן טרופז",
    style: "dining",
    w: 450,
    d: 500,
    h: 840,
    material: "velvet",
    look: "מסגרת ברזל שחורה דקה, משענת כרית עגולה, כרית מושב עגולה עם חצאית גלית; חלק מהגוונים בפסים",
    shades: [
      shade("white", "לבן", C.white, 1853),
      shade("beige", "בז׳", C.beige, 1852),
      shade("black", "שחור", C.black, 1851),
      shade("green", "ירוק", C.stGreen, 1834),
      stStriped("beige", "בז׳ פסים", C.beige, 1865),
      stStriped("black", "שחור פסים", C.black, 1864),
      stStriped("yellow", "צהוב פסים", C.stYellow, 1863),
      stStriped("green", "ירוק פסים", C.stGreen, 1862),
    ],
    gaps: ["chair-round-seat", "chair-skirt", "chair-fabric-pattern", "chair-two-tone"],
    ids: [1853, 1852, 1851, 1834, 1865, 1864, 1863, 1862],
  }),
  chair({
    key: "saint-tropez-bar",
    tags: ["רומנטי"],
    name: "כיסא בר סן טרופז",
    style: "dining",
    w: 425,
    d: 430,
    h: 1050,
    material: "velvet",
    look: "כיסא בר — מסגרת ברזל שחורה, טבעת רגליים, משענת עגולה וכרית מושב עגולה עם חצאית גלית בגובה ~71 ס״מ; חלק מהגוונים בפסים",
    shades: [
      shade("white", "לבן", C.white, 1856),
      shade("beige", "בז׳", C.beige, 1857),
      shade("black", "שחור", C.black, 1855),
      shade("green", "ירוק", C.stGreen, 1854),
      stStriped("beige", "בז׳ פסים", C.beige, 1861, { skirt: "plain" }),
      stStriped("black", "שחור פסים", C.black, 1860, { skirt: "plain" }),
      stStriped("yellow", "צהוב פסים", C.stYellow, 1859, { skirt: "plain" }),
      stStriped("green", "ירוק פסים", C.stGreen, 1858, { skirt: "plain" }),
    ],
    gaps: ["chair-bar-height", "chair-round-seat", "chair-skirt", "chair-fabric-pattern", "chair-two-tone"],
    ids: [1856, 1857, 1855, 1854, 1861, 1860, 1859, 1858],
  }),
];

/** Every product id the shop lists is in exactly one row — checked by the seed. */
export const KISS_SOURCE_IDS = Object.keys(SRC).map(Number);

export const KISS: SupplierDef = {
  key: "kiss",
  domain: "kiss-ot.com",
  name: "כיס-אות — השכרת כיסאות לאירועים",
  profile: {
    phone: "052-8716143",
    email: "office@kiss-ot.com",
    address: "שרה ושמואל גוטהילף 18, רחובות",
    instagram: "",
    logo: "https://kiss-ot.com/wp-content/uploads/2023/04/LOGO-300x300.png",
  },
  login: { email: "kiss@kiss-ot.dev", password: "kiss-chairs-2026", name: "כיס-אות (dev)" },
  products,
};

export function kissCoverage(): { missing: number[]; twice: number[] } {
  const seen = new Map<number, number>();
  for (const p of products) for (const s of p.shades) {
    const id = KISS_SOURCE_IDS.find((i) => SRC[String(i)].photos[0] === s.photo);
    if (id !== undefined) seen.set(id, (seen.get(id) ?? 0) + 1);
  }
  return { missing: KISS_SOURCE_IDS.filter((i) => !seen.has(i)), twice: [...seen].filter(([, n]) => n > 1).map(([i]) => i) };
}
