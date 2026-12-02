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

// The colours the photographs show.
const C = {
  white: "#F4F2EE",
  black: "#1F1F1F",
  gold: "#C9A24A",
  silver: "#C0C4C8",
  clear: "#E9EFF2",
  beige: "#DCCFBD",
  mocha: "#CDBBA3",
  wood: "#B98C5E",
  rubbed: "#B8A48C",
  // the ווש chair's rubbed oak is a grey-brown, darker than the pale rubbed tone (the hard pass of 2026-11-26)
  washOak: "#9E7F62",
  darkWood: "#8B5A2B",
  bamboo: "#C8873F",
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
const ST_BAND = { beige: "#ccbdaa", black: "#2a2927", yellow: "#e8b255", green: "#a2af74" } as const;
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
const PIECES: Record<string, { pieces?: PieceLooksDef; cushion?: "seat" | "seat-back"; shades?: Record<string, PieceLooksDef> }> = {
  // A white cushion on every frame; the black chair's is black, the clear one's white.
  chiavari: { cushion: "seat", pieces: { cushion: { colour: C.white, material: "velvet" } }, shades: { black: { cushion: { colour: C.black } } } },
  "chiavari-white-cane": { cushion: "seat", pieces: { cushion: { colour: C.beige, material: "velvet" } } },
  // The black one with its black cushion built in; the gold one with a velvet seat.
  napoleon: { cushion: "seat", pieces: { cushion: { colour: C.white, material: "velvet" } }, shades: { black: { cushion: { colour: C.black } }, "gold-velvet": { cushion: { colour: C.beige } } } },
  venezia: { cushion: "seat", pieces: { cushion: { colour: C.white, material: "velvet" } }, shades: { black: { cushion: { colour: C.black } } } },
  chanel: { cushion: "seat", pieces: { cushion: { colour: C.white, material: "velvet" } }, shades: { black: { cushion: { colour: C.black } } } },
  ixim: { cushion: "seat", pieces: { cushion: { colour: C.white, material: "velvet" } }, shades: { black: { cushion: { colour: C.black } } } },
  vienna: { cushion: "seat", pieces: { cushion: { colour: C.white, material: "velvet" } } },
  // A metal frame round velvet in the shade's colour — gold, and SILVER under the white velvet (its
  // photograph); the back is an upholstered pad above the X (the hard pass of 2026-11-26).
  vegas: { cushion: "seat-back", pieces: { frame: { colour: C.gold, material: "metal" }, cushion: { material: "velvet" } }, shades: { white: { frame: { colour: C.silver } } } },
  // The frame's colour is in the shade's name; the velvet is the shade's swatch.
  belmond: {
    pieces: { frame: { material: "metal" } },
    shades: Object.fromEntries(
      [
        ["white-white", C.white], ["white-lightblue", C.white], ["white-blue", C.white], ["white-green", C.white],
        ["black-black", C.black], ["black-green", C.black],
        ["gold-burgundy", C.gold], ["gold-white", C.gold], ["gold-black", C.gold], ["gold-lightblue", C.gold],
      ].map(([k, c]) => [k, { frame: { colour: c } }]),
    ),
  },
  "belmond-boucle": { pieces: { frame: { colour: C.black, material: "metal" } } },
  madonna: {
    pieces: { frame: { material: "wood" } },
    shades: Object.fromEntries(
      ["white", "mustard", "lightblue", "green", "black", "burgundy"].flatMap((v) => [
        [`white-${v}`, { frame: { colour: C.white } }],
        [`natural-${v}`, { frame: { colour: C.bamboo } }],
      ]),
    ),
  },
  "bistro-paris": { pieces: { frame: { colour: C.darkWood, material: "wood" } } },
  "saint-tropez": { pieces: { frame: { colour: C.black, material: "metal" } } },
  "saint-tropez-bar": { pieces: { frame: { colour: C.black, material: "metal" } } },
  romeo: { cushion: "seat", pieces: { cushion: { colour: C.black, material: "velvet" } } },
};

/** Each model's BACK and construction (lib/catalog/chair.ts — the supplier gaps round 5), read off its
 *  photographs: the back style, the seat height and shape, a skirt, folding legs, the fabric's
 *  pattern — and the gaps they close. */
const BUILT: Record<string, { style?: string; chair?: Record<string, unknown>; closes: string[] }> = {
  venezia: { style: "ring", closes: ["chair-back-ring"] },
  // The hard pass of 2026-11-26: a cane PANEL fills the oval ring / the bentwood loop / the chiavari
  // frame (ChairDesign.backPanel); belmond and saint-tropez are the floating PAD back.
  vienna: { style: "ring", chair: { pattern: "cane", backPanel: true }, closes: ["chair-back-ring", "chair-fabric-pattern"] },
  nairobi: { style: "bentwood", chair: { pattern: "cane", backPanel: true }, closes: ["chair-back-ring", "chair-bentwood", "chair-fabric-pattern"] },
  chanel: { style: "loops", closes: ["chair-back-loops"] },
  diamond: { style: "ring", closes: ["chair-back-loops"] },
  "art-deco": { style: "loops", closes: ["chair-back-loops"] },
  napoleon: { style: "napoleon", closes: ["chair-back-napoleon"] },
  ixim: { style: "lattice", closes: ["chair-back-lattice"] },
  australian: { style: "bentwood", chair: { seat: "round" }, closes: ["chair-bentwood", "chair-round-seat"] },
  safari: { style: "bentwood", chair: { pattern: "cane", backPanel: true }, closes: ["chair-bentwood", "chair-fabric-pattern"] },
  "bistro-paris": { style: "bentwood", chair: { pattern: "chevron", patternColour: "#F4F2EE", backPanel: true }, closes: ["chair-bentwood", "chair-fabric-pattern"] },
  viking: { style: "wishbone", chair: { pattern: "cane" }, closes: ["chair-wishbone", "chair-fabric-pattern"] },
  romeo: { style: "scroll", chair: { seat: "round" }, closes: ["chair-iron-scroll", "chair-round-seat"] },
  madonna: { style: "bolster", closes: ["chair-bolster"] },
  belmond: { style: "pad", chair: { seat: "round" }, closes: ["chair-round-seat"] },
  "belmond-boucle": { style: "pad", chair: { seat: "round", pattern: "boucle" }, closes: ["chair-round-seat", "chair-boucle"] },
  // Stripes are some of its SHADES — each striped shade carries its own pattern (stStriped).
  "saint-tropez": { style: "pad", chair: { seat: "round", skirt: "scalloped" }, closes: ["chair-round-seat", "chair-skirt"] },
  "saint-tropez-bar": { style: "pad", chair: { seat: "round", skirt: "scalloped", seatMm: 750 }, closes: ["chair-round-seat", "chair-skirt", "chair-bar-height"] },
  "chiavari-wood-cane": { chair: { pattern: "cane", backPanel: true }, closes: ["chair-fabric-pattern"] },
  "chiavari-white-cane": { chair: { pattern: "cane", backPanel: true }, closes: ["chair-fabric-pattern"] },
  "cross-light": { chair: { pattern: "cane" }, closes: ["chair-fabric-pattern"] },
  versailles: { chair: { pattern: "cane", legs: "cross" }, closes: ["chair-fabric-pattern", "chair-folding-detail"] },
  "bamboo-folding": { chair: { legs: "cross" }, closes: ["chair-folding-detail"] },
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
  const shades = made?.shades ? s.shades.map((sh) => (made.shades![sh.key] ? { ...sh, pieces: made.shades![sh.key] } : sh)) : s.shades;
  const codes = s.ids.map((id) => `#${id}`).join(" ");
  return {
    key: s.key,
    name: s.name,
    category: "chairs",
    layer: "floor",
    dimensions: { widthMm: s.w, depthMm: s.d, heightMm: s.h },
    appearance,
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
    w: 400,
    d: 410,
    h: 920,
    look: "צ׳יברי (טיפאני) — מוטות במבוק, גב סולם, כרית מושב לבנה (בשחור: כרית שחורה)",
    shades: [
      shade("gold", "זהב", C.gold, 258, "metal"),
      shade("silver", "כסף", C.silver, 262, "metal"),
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
    w: 400,
    d: 410,
    h: 920,
    material: "wood",
    look: "צ׳יברי עץ טבעי, גב רשת קש (cane), מושב עץ",
    shades: [shade("natural", "עץ טבעי", C.bamboo, 259)],
    gaps: ["chair-fabric-pattern"],
    ids: [259],
  }),
  chair({
    key: "chiavari-white-cane",
    tags: ["כפרי", "רומנטי"],
    name: "כיסא צ׳יברי עץ לבן גב רשת",
    style: "chiavari",
    w: 400,
    d: 410,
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
    w: 400,
    d: 410,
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
    w: 410,
    d: 460,
    h: 920,
    look: "נפוליאון — משענת עליונה מקושתת וגב מוטות; השחור עם כרית שחורה מובנית, הזהב עם מושב קטיפה",
    shades: [
      shade("black", "שחור", C.black, 266),
      shade("white", "לבן", C.white, 264),
      shade("clear", "שקוף", C.clear, 265, "acrylic"),
      shade("gold-velvet", "זהב · מושב קטיפה", C.gold, 1756, "metal"),
    ],
    gaps: ["chair-back-napoleon", "chair-cushion", "chair-clear-shade", "chair-two-tone"],
    ids: [266, 264, 265, 1756],
  }),
  chair({
    key: "venezia",
    tags: ["מודרני", "זוהר"],
    name: "כיסא ונציה",
    style: "dining",
    w: 440,
    d: 480,
    h: 940,
    look: "גב טבעת אליפסה פתוחה על רגלי צ׳יברי, כרית מושב",
    shades: [
      shade("gold", "זהב", C.gold, 271, "metal"),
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
    w: 440,
    d: 480,
    h: 950,
    look: "גב שתי לולאות משולבות (פניקס) על רגלי צ׳יברי, כרית מושב",
    shades: [
      shade("gold", "זהב", C.gold, 278, "metal"),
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
    d: 460,
    h: 930,
    look: "גב סריג איקסים (מעויינים) על רגלי צ׳יברי, כרית מושב",
    shades: [
      shade("white", "לבן", C.white, 272),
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
    w: 440,
    d: 500,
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
    w: 440,
    d: 500,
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
    w: 450,
    d: 520,
    h: 930,
    material: "wood",
    look: "עץ מכופף, גב אליפסה ומושב ברשת קש",
    shades: [shade("wood", "עץ", C.bamboo, 281)],
    gaps: ["chair-back-ring", "chair-bentwood", "chair-fabric-pattern"],
    ids: [281],
  }),
  chair({
    key: "safari",
    tags: ["כפרי", "טרופי"],
    name: "כיסא עץ ספארי",
    style: "dining",
    w: 450,
    d: 520,
    h: 920,
    material: "wood",
    look: "עץ מכופף, לוח גב ומושב בקליעת קש",
    shades: [shade("wood", "עץ", C.bamboo, 282)],
    gaps: ["chair-bentwood", "chair-fabric-pattern"],
    ids: [282],
  }),
  chair({
    key: "cross-light",
    tags: ["כפרי"],
    name: "כיסא עץ קרוס בהיר",
    style: "crossback",
    w: 450,
    d: 500,
    h: 890,
    material: "wood",
    look: "קרוס־בק עץ בהיר, מושב קש",
    shades: [shade("light", "עץ בהיר", C.wood, 1536)],
    gaps: ["chair-fabric-pattern"],
    ids: [1536],
  }),
  chair({
    key: "australian",
    tags: ["כפרי", "קלאסי"],
    name: "כיסא אוסטרלי",
    style: "dining",
    w: 420,
    d: 520,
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
    d: 520,
    h: 900,
    material: "velvet",
    look: "מסגרת מתכת זהב או כסוף עם X ומדליון בגב, משענת ומושב מרופדים קטיפה",
    shades: [
      shade("white", "ריפוד לבן", C.white, 1745),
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
    w: 450,
    d: 500,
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
    w: 550,
    d: 510,
    h: 760,
    material: "wood",
    look: "וישבון — משענת־ידיים מעוגלת ותמיכת Y, מושב קליעת חבל",
    shades: [shade("rubbed", "עץ משופשף", C.rubbed, 1758)],
    gaps: ["chair-wishbone", "chair-fabric-pattern"],
    ids: [1758],
  }),
  chair({
    key: "romeo",
    tags: ["רומנטי"],
    name: "כיסא רומיאו ברזל שחור",
    style: "dining",
    w: 420,
    d: 480,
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
    w: 500,
    d: 550,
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
    w: 500,
    d: 550,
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
    w: 460,
    d: 500,
    h: 800,
    material: "velvet",
    look: "גב גליל קטיפה על שני לוחות אנכיים, מושב מרופד; מסגרת עץ לבנה או טבעית",
    shades: [
      shade("white-white", "מסגרת לבנה · לבן", C.white, 1828),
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
    d: 500,
    h: 800,
    material: "wood",
    look: "עץ מתקפל, גב ומושב ברשת קש (cane)",
    shades: [shade("wood", "עץ", C.wood, 1804)],
    gaps: ["chair-folding-detail", "chair-fabric-pattern"],
    ids: [1804],
  }),
  chair({
    key: "art-deco",
    tags: ["קלאסי"],
    name: "כיסא ארט דקו עץ מוברש",
    style: "dining",
    w: 450,
    d: 500,
    h: 900,
    material: "wood",
    look: "עץ מוברש אפרפר, גב אליפסות משולבות, מושב עץ",
    shades: [shade("brushed", "עץ מוברש", C.rubbed, 1830)],
    gaps: ["chair-back-loops"],
    ids: [1830],
  }),
  chair({
    key: "bistro-paris",
    tags: ["שחור-לבן"],
    name: "כיסא ביסטרו פריז עץ",
    style: "dining",
    w: 450,
    d: 520,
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
    w: 440,
    d: 500,
    h: 920,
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
    w: 440,
    d: 460,
    h: 1050,
    material: "velvet",
    look: "כיסא בר — מסגרת ברזל שחורה, טבעת רגליים, משענת עגולה וכרית מושב עגולה עם חצאית גלית בגובה ~75 ס״מ; חלק מהגוונים בפסים",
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
