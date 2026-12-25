// The base library — the items a studio has because every hall has them.
//
// A 1.80m round table is not a designer's product. It is furniture with a standard size, and asking
// each studio to type in the seven tables stacked against the wall of every catering hall in the
// country is asking them to re-enter the numbers everyone else has already entered. So the app
// ships with them, and a new studio opens a catalog that already knows what an עגול 180 is.
//
// EACH STUDIO GETS ITS OWN COPY — a row in its own organisation, not one shared row read across
// organisations (see ./install.ts). That is the whole design decision, and it is what makes the
// base library cost nothing anywhere else in the app:
//
//   • a placement always points at a row inside its own studio, so no design can be broken by
//     another studio's edit, and the cross-org read that the schema note on `products.visibility`
//     deliberately defers is not needed in order to ship this;
//   • the price and the stock count belong to the studio, which they must — one designer owns their
//     tables and the next one rents them;
//   • every screen still reads exactly one catalog.
//
// The copies are flagged `public`, because that is honestly what these items are: nothing in this
// file is anyone's design. It is also what makes them recognisable in the catalog — the product
// card already badges a public item.
//
// The list is data. A new department is a new array below and one more run of the install.
import type { MapAppearance, Product } from "../types";

export interface StandardItem {
  /** Stable forever. Each studio's copy derives its id from this (./id.ts), so renaming a key mints
   *  a SECOND copy of the same table in every catalog that already has the first. Names may change;
   *  keys may not. */
  key: string;
  /** Everything but the id and the shades. A base item has no variants on purpose: a shade is a
   *  studio's own stock, and a bare table is the same table everywhere. */
  product: Omit<Product, "id" | "variants">;
  /** One of the studio's BUILT-INS (docs/superpowers/specs/2026-11-07-built-in-kit-design.md): never
   *  deleted or duplicated, pinned on the rail; otherwise the designer's to edit like any row. */
  builtIn?: true;
}

/** One studio's copy of a base item. The id comes from the caller — the install derives a stable
 *  one per organisation (./id.ts) and nothing else should be minting these. */
export function standardProduct(item: StandardItem, id: string): Product {
  return { ...item.product, id, variants: [] };
}

// ── שולחנות ────────────────────────────────────────────────────────────────────────────────────

export const TABLE_HEIGHT_MM = 750; // every event table in the country, within a centimetre

// ⚠ `seats` is a MULTIPLIER, not a note: the packing list counts chairs as tables × seats (F-4.3),
// so these numbers reach a real order. They are the ordinary Israeli event settings — roughly 60cm
// of edge per seat, with the short ends of a rectangle laid where they are normally laid — and a
// studio that seats a 180 round at ten changes one field in the drawer.
function table(
  key: string,
  name: string,
  dimensions: { diameterMm?: number; widthMm?: number; depthMm?: number },
  seats: number,
  appearance?: MapAppearance,
): StandardItem {
  return {
    key,
    product: {
      name,
      category: "tables",
      layer: "floor",
      dimensions: { ...dimensions, heightMm: TABLE_HEIGHT_MM },
      categoryFields: { seats },
      styleTags: [],
      visibility: "public",
      // The tables draw EMPTY — the footprint, and nothing written inside it. `content: "none"` is
      // what says so: left absent it would default to "name", and every table in the room would
      // carry its own size as a label, which on a true-scale plan is one word repeated forty times
      // to say what the shape is already saying. The designer who wants the label back sets it on
      // their own copy, in the drawer.
      //
      // The SHAPE is still derived from the dimensions — the rule here is resolveFootprint's own
      // (a diameter means a circle, anything else a rectangle), written out only because a
      // MapAppearance cannot state a content without also stating a shape.
      appearance: appearance ?? { shape: dimensions.diameterMm ? "circle" : "rect", content: "none" },
    },
  };
}

// חצי עיגול — the one table here that its two numbers alone would get wrong. Derived by the old
// rule (a diameter is a circle, anything else a rectangle) a half round is a 120×60 box, which is
// the wrong table on the plan and the wrong thing entirely where two of them cap a head table. So
// it NAMES its shape, and lib/studio/footprint.ts builds the outline — the chord and the two
// quarter-arcs back over the top — from the same 120×60 the row already carries.
//
// It used to spell that outline out here, by hand, at a fixed 600mm radius. The built one is the
// same table to the millimetre (check:footprint asserts precisely that against these numbers), and
// unlike the hand-written one it FOLLOWS the dimensions instead of ignoring them: a studio whose
// half rounds are 140×70 changes two fields rather than needing a new outline drawn.
const HALF_ROUND: MapAppearance = { shape: "half-circle", content: "none" };

export const STANDARD_TABLES: StandardItem[] = [
  table("table-round-180", "עגול 180", { diameterMm: 1800 }, 12),
  table("table-square-160", "מרובע 160×160", { widthMm: 1600, depthMm: 1600 }, 12),
  table("table-rect-180x120", "מלבן 180×120", { widthMm: 1800, depthMm: 1200 }, 8),
  table("table-rect-240x120", "מלבן 240×120", { widthMm: 2400, depthMm: 1200 }, 12),
  // 2026-11-30 evaluation: the long banquet table — nine down each long side, two at each end.
  table("table-rect-480x120", "מלבן 480×120", { widthMm: 4800, depthMm: 1200 }, 22),
  table("table-square-120", "מרובע 120×120", { widthMm: 1200, depthMm: 1200 }, 6),
  table("table-half-round-120", "חצי עיגול 120×60", { widthMm: 1200, depthMm: 600 }, 4, HALF_ROUND),
  table("table-round-244", "עגול 244", { diameterMm: 2440 }, 16),
];

// ── פלטות במה ───────────────────────────────────────────────────────────────

// The deck a hall stacks in its store room — the 244×122 sheet (8×4 feet) on adjustable legs — and
// the three strips of the same 244cm length, 80, 60 and 40cm deep, that make up a stage's depth
// where whole sheets do not divide it: 122+122+60 is a 3.04m stage, not a 2.44m one with a bare
// strip behind it. A strip shares the sheet's long side exactly, which is what lets the fill lay the
// four as ONE platform (families in lib/studio/stage-fill.ts) although they share no 10cm module.
// The metric 200×100 / 100×100 pair shipped here before them; the user asked for only these four,
// so those keys are retired below (never reused). Sized stages are not in this list either: a stage
// is drawn as an area and built from these, or from any platform the studio adds under "במות", so
// it can be any size the event needs. The height is the one number a studio routinely changes: 60cm
// is where a band or a chuppah usually ends up, and the same legs go down to 20 and up to 80.
const DECK_HEIGHT_MM = 600;
const DECK_SPEC = "רגליים מתכווננות 20–80 סמ";

function deck(key: string, name: string, widthMm: number, depthMm: number): StandardItem {
  return {
    key,
    product: {
      name,
      category: "stage-decks",
      layer: "floor",
      dimensions: { widthMm, depthMm, heightMm: DECK_HEIGHT_MM },
      categoryFields: {},
      spec: DECK_SPEC,
      styleTags: [],
      visibility: "public",
      appearance: { shape: "rect", content: "none" },
    },
  };
}

export const STANDARD_DECKS: StandardItem[] = [
  deck("deck-244x122", "פלטת במה 244×122", 2440, 1220),
  deck("deck-244x80", "פלטת במה 244×80", 2440, 800),
  deck("deck-244x60", "פלטת במה 244×60", 2440, 600),
  deck("deck-244x40", "פלטת במה 244×40", 2440, 400),
];

/** What a stage is finished with — one flight of stairs, and the skirt round its open sides. The
 *  stage counts both off itself (lib/design-document/stage.ts): how many flights the designer put on
 *  the plan, and how many metres of side are not against a wall. The skirt is priced by the metre
 *  because that is how it is hung; the stairs by the flight. */
export const STANDARD_STAGE_PARTS: StandardItem[] = [
  {
    key: "stage-stairs-100",
    builtIn: true,
    product: {
      name: "מדרגות במה 100",
      category: "stage-stairs",
      layer: "floor",
      // Three treads of 28cm: the flight a 60cm stage needs (four risers of 15cm, the last one the
      // stage itself).
      dimensions: { widthMm: 1000, depthMm: 840, heightMm: DECK_HEIGHT_MM },
      categoryFields: {},
      spec: "3 שלבים · מתאים לבמה בגובה 40–80 סמ",
      styleTags: [],
      visibility: "public",
      appearance: { shape: "rect", content: "none" },
    },
  },
  {
    key: "stage-bench",
    builtIn: true,
    product: {
      name: "בנקט לבמה",
      category: "stage-benches",
      layer: "floor",
      // Table height: chairs stand at it and its top is their table (BENCH_TOP_MM). A sofa side's
      // seat height is the plan's (SOFA_SEAT_MM), not the row's.
      dimensions: { widthMm: 1000, depthMm: 450, heightMm: 750 },
      categoryFields: {},
      spec: "בנקט לאורך שפת הבמה או עומד חופשי · כיסאות לצידו או ספה עליו · משטח לעיצוב",
      priceUnit: "m",
      styleTags: [],
      visibility: "public",
      appearance: { shape: "rect", content: "none" },
    },
  },
  {
    key: "stage-barrier",
    builtIn: true,
    product: {
      name: "מחסום במה",
      category: "stage-barriers",
      layer: "floor",
      dimensions: { widthMm: 1000, depthMm: 60, heightMm: 1000 },
      categoryFields: {},
      spec: "מעקה בטיחות לשפת הבמה",
      priceUnit: "m",
      styleTags: [],
      visibility: "public",
      appearance: { shape: "rect", content: "none" },
    },
  },
  {
    key: "stage-backdrop",
    builtIn: true,
    product: {
      name: "קיר רקע לבמה",
      category: "stage-backdrops",
      layer: "floor",
      dimensions: { widthMm: 1000, depthMm: 120, heightMm: 2400 },
      categoryFields: {},
      spec: "מסגרת לבד או לקיר פרחים, על שפת הבמה",
      priceUnit: "m",
      styleTags: [],
      visibility: "public",
      appearance: { shape: "rect", content: "none" },
    },
  },
  {
    key: "stage-ramp",
    builtIn: true,
    product: {
      name: "רמפת נגישות",
      category: "stage-ramps",
      layer: "floor",
      dimensions: { widthMm: 1200, depthMm: 7200, heightMm: DECK_HEIGHT_MM },
      categoryFields: {},
      spec: "שיפוע 1:12 · רוחב 120 סמ",
      styleTags: [],
      visibility: "public",
      appearance: { shape: "rect", content: "none" },
    },
  },
  {
    key: "stage-carpet",
    builtIn: true,
    product: {
      name: "שטיח במה",
      category: "stage-surfaces",
      layer: "floor",
      dimensions: { widthMm: 1000, depthMm: 1000, heightMm: 10 },
      categoryFields: {},
      spec: "כיסוי לפלטות הבמה",
      priceUnit: "m2",
      styleTags: [],
      visibility: "public",
      appearance: { shape: "rect", content: "none" },
    },
  },
  {
    key: "stage-skirt",
    builtIn: true,
    product: {
      name: "חצאית במה",
      category: "stage-skirts",
      layer: "floor",
      dimensions: { widthMm: 1000, depthMm: 20, heightMm: DECK_HEIGHT_MM },
      categoryFields: {},
      spec: "בד קפלים שחור · נתלה על שפת הבמה",
      priceUnit: "m",
      styleTags: [],
      visibility: "public",
      appearance: { shape: "rect", content: "none" },
    },
  },
];

/** Base items the app no longer ships. New studios never get them; `npm run catalog:standard --
 *  --retire` ARCHIVES the copies older studios already have — archived, not deleted, because a
 *  design drawn with a במה 600×400 still has to resolve it (Product.archived). The keys stay here
 *  for exactly that reason: they are how the retire finds the rows. Never reuse one. */
export const RETIRED_STANDARD_KEYS: string[] = [
  // NOT the five sized stages (stage-200x100 … stage-800x400): they stopped shipping to NEW studios
  // when the decks did, but the studios that have them keep them: the stage tool builds from
  // them (a studio's own 400×300 is a platform it owns), so archiving them would take away the very
  // pieces a designer asked the tool to use. Their keys must still never be reused.
  //
  // The metric decks, replaced by the 244 sheet and its strips (2026-10-09). A stage already drawn
  // with them still lays with them — an archived row still resolves — but a new stage is offered
  // only what is unarchived.
  "deck-200x100",
  "deck-100x100",
];

// ── ברים ────────────────────────────────────────────────────────────────────

const BAR_HEIGHT_MM = 1100; // counter height — what you stand at, not what you sit at

// בצורת ח. The shape a bar is mostly built in, and the one its two measurements alone would get
// most wrong: derived by the old rule a 360×180 ח is a solid 3.6×1.8m slab — 6.5 square metres of
// floor the plan says are gone, when the truth is a counter around an opening the staff stand in.
// So it NAMES its shape and lib/studio/footprint.ts builds the outline from those same two numbers,
// counter included (a third of the shorter side, which is 60cm on the sizes below).
const U_BAR: MapAppearance = { shape: "u-shape", content: "none" };

function bar(
  key: string,
  name: string,
  dimensions: { diameterMm?: number; widthMm?: number; depthMm?: number },
  appearance?: MapAppearance,
): StandardItem {
  return {
    key,
    product: {
      name,
      category: "bars",
      layer: "floor",
      dimensions: { ...dimensions, heightMm: BAR_HEIGHT_MM },
      categoryFields: {},
      styleTags: [],
      visibility: "public",
      // Empty, for the same reason the tables are (see above): drawn at true scale a ח says ח and a
      // 2m counter says counter, and on the hall plan the feature carries its own name beside it.
      appearance: appearance ?? { shape: dimensions.diameterMm ? "circle" : "rect", content: "none" },
    },
  };
}

export const STANDARD_BARS: StandardItem[] = [
  bar("bar-straight-200", "בר ישר 200×60", { widthMm: 2000, depthMm: 600 }),
  bar("bar-straight-300", "בר ישר 300×60", { widthMm: 3000, depthMm: 600 }),
  bar("bar-u-240", "בר בצורת ח 240×120", { widthMm: 2400, depthMm: 1200 }, U_BAR),
  bar("bar-u-360", "בר בצורת ח 360×180", { widthMm: 3600, depthMm: 1800 }, U_BAR),
  bar("bar-u-480", "בר בצורת ח 480×180", { widthMm: 4800, depthMm: 1800 }, U_BAR),
  bar("bar-round-150", "בר עגול 150", { diameterMm: 1500 }),
];

// ── רחבת ריקודים ─────────────────────────────────────────────────────────────

// The dance floor every studio is given (the built-in kit, docs/superpowers/specs/2026-11-07-built-
// in-kit-design.md §2): one row, laid and stretched on the plan like a rug, drawn as its panels in its
// shade, billed by the square metre of the floor it really covers. 6×6m is a first size for a hall of
// 300; the designer drags it to the room. No price and no shades: those are the studio's to add.
export const STANDARD_DANCE_FLOOR: StandardItem = {
  key: "builtin-dance-floor",
  builtIn: true,
  product: {
    name: "רחבת ריקודים",
    category: "dance-floors",
    layer: "floor",
    dimensions: { widthMm: 6000, depthMm: 6000, heightMm: 20 },
    categoryFields: {},
    priceUnit: "m2",
    styleTags: [],
    visibility: "public",
    appearance: { shape: "rect", content: "none" },
  },
};

// ── הערכה המובנית ───────────────────────────────────────────────────────────

// The studio's BUILT-INS (docs/superpowers/specs/2026-11-07-built-in-kit-design.md): things a designer
// does not make products OF — one LED strip, one sail, one ceiling drape is shaped where it is used,
// per placement — so the app installs exactly one row of each and its category is never offered for
// a new row (CategoryDef.builtIn). The row is the studio's from then on: name, photo, price, shades.
// No shades here (a base item has none — see StandardItem) and no price (the studio's own number).
//
// The stage's finishing parts above are built-ins too; this is the rest of the kit. A stretch item
// (strip, drape, sail, curtain) stores no width or depth — it is drawn to fit — and one whose
// category asks no height carries 0, as a cloth does (the column is NOT NULL).
const FLAT: MapAppearance = { shape: "rect", content: "none" };

type KitProduct = Omit<Product, "id" | "variants" | "styleTags" | "visibility" | "categoryFields" | "appearance"> & Partial<Pick<Product, "categoryFields">>;

function kit(key: string, product: KitProduct): StandardItem {
  return { key, builtIn: true, product: { categoryFields: {}, styleTags: [], visibility: "public", appearance: FLAT, ...product } };
}

export const STANDARD_KIT: StandardItem[] = [
  kit("builtin-led-strip", { name: "פס לד", category: "led-strips", layer: "ceiling", dimensions: { heightMm: 0 }, spec: "פס תאורה על מסילה - קיר, צד של אלמנט או קו חופשי", priceUnit: "m" }),
  // Per UNIT, not per m²: a box item's m² is its FOOTPRINT (lib/design-document/measure.ts — width ×
  // depth), which for a 4m × 10cm screen is 0.4 m² of floor, not the 10 m² of picture it lights.
  kit("builtin-led-screen", { name: "מסך לד", category: "led-screens", layer: "floor", dimensions: { widthMm: 4000, depthMm: 100, heightMm: 2500 }, spec: "קיר לד 4×2.5 מ׳ - הצד הקדמי מאיר" }),
  kit("builtin-curtain-rod", { name: "מוט וילון", category: "curtain-rods", layer: "ceiling", dimensions: { widthMm: 3000, depthMm: 30, heightMm: 0 }, spec: "מוט עומד לווילון - מניחים אותו על התוכנית ותולים עליו וילון; מחויב לפי המטרים של המוט", priceUnit: "m" }),
  kit("builtin-ceiling-drape", { name: "בד תקרה", category: "ceiling-drapes", layer: "ceiling", dimensions: { heightMm: 0 }, spec: "בד בקשתות בין שתי נקודות, או על שטח", priceUnit: "m" }),
  kit("builtin-sail", { name: "מפרש", category: "sails", layer: "ceiling", dimensions: { heightMm: 0 }, spec: "בד מתוח בין שלוש או ארבע נקודות קשירה", priceUnit: "m2" }),
  // Slats are the roof a row with no drawing style has (SYMBOL_STYLES.pergola), so none is stored.
  kit("builtin-pergola", { name: "פרגולה", category: "pergolas", layer: "floor", dimensions: { widthMm: 4000, depthMm: 4000, heightMm: 2600 }, categoryFields: { postMm: 150 }, spec: "עמודי 15×15, רפפות" }),
  // Sized, because it is also laid as one: "שטיח מותאם…" lays it to the surface it covers.
  kit("builtin-rug", { name: "שטיח", category: "rugs", layer: "floor", dimensions: { widthMm: 3000, depthMm: 2000, heightMm: 0 }, priceUnit: "m2" }),
  // A drape's height is its DROP — the one number its category still asks.
  // The dance floor (above), laid like a rug and drawn as its panels.
  STANDARD_DANCE_FLOOR,
  kit("builtin-curtain", { name: "וילון", category: "curtains", layer: "ceiling", dimensions: { heightMm: 3000 }, spec: "נפילה 3.0 מ׳ - נמתח לאורך הקיר, הצד או המוט", priceUnit: "m" }),
];

// ── כיסאות ──────────────────────────────────────────────────────────────────

// EVE-140 (Ravid, 2026-12-18): a table's chair is picked in its ישיבה group from the studio's chairs
// (lib/catalog/chairs.ts) — and a studio with NONE saw no chair question at all, because there was
// nothing to pick. So the base library seats one: three ordinary event chairs, no price, no shades.
//
// The dining chair (DEFAULT_CHAIR_KEY) is the studio's default chair by NAME, not by position
// (./default-chair.ts — the catalog read has no ORDER BY, so "the first chairs row" moved whenever a
// row was updated), and it is drawn exactly as a table with no chair row always drew: 42×34, dining,
// untinted — a studio that had no chair and is backfilled sees the same plan. The other two are what
// a designer reaches for at a head table and a gala.
//
// Never given to a studio that already sits its tables in chairs of its own (installStandardCatalog
// asks first): with no ORDER BY on the catalog read, a new chair row could take the default from
// the studio's own and re-seat every table that names none.
function chair(key: string, name: string, dimensions: { widthMm: number; depthMm: number; heightMm: number }, symbolStyle?: string): StandardItem {
  return {
    key,
    product: {
      name,
      category: "chairs",
      layer: "floor",
      dimensions,
      categoryFields: {},
      styleTags: [],
      visibility: "public",
      appearance: { shape: "rect", content: "none", ...(symbolStyle ? { symbolStyle } : {}) },
    },
  };
}

/** The base chair that is the studio's default while it is live (./default-chair.ts). Never rename. */
export const DEFAULT_CHAIR_KEY = "chair-dining";

export const STANDARD_CHAIRS: StandardItem[] = [
  // The plan's own chair (lib/studio/seating.ts STANDARD_CHAIR, 42×34) at the room's chair height
  // (lib/scene/tables.ts DEFAULT_CHAIR_HEIGHT_MM, 90cm). No symbolStyle = dining.
  chair(DEFAULT_CHAIR_KEY, "כיסא אוכל", { widthMm: 420, depthMm: 340, heightMm: 900 }),
  chair("chair-napoleon", "כיסא נפוליאון", { widthMm: 420, depthMm: 450, heightMm: 920 }, "napoleon"),
  chair("chair-armchair", "כורסה", { widthMm: 600, depthMm: 600, heightMm: 800 }, "armchair"),
];
export const STANDARD_CHAIR_KEYS: string[] = STANDARD_CHAIRS.map((i) => i.key);

// ── כלי שולחן — the place setting's starter rows (EVE-132, 3a) ─────────────────────────────────────

// One of each piece a preset needs (lib/design-document/place-setting.ts presetSetting), so a new
// studio can dress a place on day one. ORDINARY rows — priced, shaded, renamed, deleted like any
// other — never built-in. Plates and glasses are turned vessels: `revolve` is the side profile as
// fractions of the radius and the height (r 1 = the row's diameter / 2), floor to rim.
const PORCELAIN = "#f7f5f0";
const GOLD = "#c9a75c";
const SILVER = "#c8c8cc";

function piece(key: string, name: string, category: string, dimensions: Product["dimensions"], appearance: Omit<MapAppearance, "content">, extra: Partial<Product> = {}): StandardItem {
  return { key, product: { name, category, layer: "table", dimensions, categoryFields: {}, styleTags: [], visibility: "public", appearance: { content: "none", ...appearance }, ...extra } };
}
// Every piece says its design (lib/catalog/piece-look.ts, EVE-147) — what the plan, the crew's card
// and the room draw it from; no hand-drawn profile beside it.
export const STANDARD_SETTING: StandardItem[] = [
  piece("setting-charger-gold", "תחתית זהב", "plates", { diameterMm: 330, heightMm: 20 }, { shape: "circle", material: "metal", style: { fill: GOLD }, piece: { role: "charger", rim: "beaded" } }),
  piece("setting-charger-glass", "תחתית זכוכית שפת זהב", "plates", { diameterMm: 330, heightMm: 15 }, { shape: "circle", material: "glass-clear", piece: { role: "charger", rim: "beaded", band: "gold" } }),
  piece("setting-plate-dinner", "צלחת ראשית לבנה", "plates", { diameterMm: 270, heightMm: 25 }, { shape: "circle", material: "ceramic", style: { fill: PORCELAIN }, piece: { role: "dinner", rim: "plain" } }),
  piece("setting-plate-side", "צלחת פתיחה לבנה", "plates", { diameterMm: 180, heightMm: 20 }, { shape: "circle", material: "ceramic", style: { fill: PORCELAIN }, piece: { role: "side", rim: "plain" } }),
  piece("setting-fork", "מזלג כסוף", "cutlery", { widthMm: 25, depthMm: 200, heightMm: 15 }, { shape: "rect", symbolStyle: "fork", material: "metal", style: { fill: SILVER }, piece: { piece: "fork", line: "classic", finish: "silver" } }),
  piece("setting-knife", "סכין כסופה", "cutlery", { widthMm: 22, depthMm: 230, heightMm: 10 }, { shape: "rect", symbolStyle: "knife", material: "metal", style: { fill: SILVER }, piece: { piece: "knife", line: "classic", finish: "silver" } }),
  piece("setting-spoon", "כף כסופה", "cutlery", { widthMm: 40, depthMm: 190, heightMm: 20 }, { shape: "rect", symbolStyle: "spoon", material: "metal", style: { fill: SILVER }, piece: { piece: "spoon", line: "classic", finish: "silver" } }),
  piece("setting-dessert-spoon", "כפית קינוח כסופה", "cutlery", { widthMm: 32, depthMm: 150, heightMm: 15 }, { shape: "rect", symbolStyle: "dessert-spoon", material: "metal", style: { fill: SILVER }, piece: { piece: "dessert-spoon", line: "classic", finish: "silver" } }),
  // Gold cutlery: rows of their own — a base item carries no shades (see StandardItem); a studio's
  // own gold shade on the silver row draws gold as well (DECIDE 5).
  piece("setting-fork-gold", "מזלג זהב", "cutlery", { widthMm: 25, depthMm: 200, heightMm: 15 }, { shape: "rect", symbolStyle: "fork", material: "metal", style: { fill: GOLD }, piece: { piece: "fork", line: "classic", finish: "gold" } }),
  piece("setting-knife-gold", "סכין זהב", "cutlery", { widthMm: 22, depthMm: 230, heightMm: 10 }, { shape: "rect", symbolStyle: "knife", material: "metal", style: { fill: GOLD }, piece: { piece: "knife", line: "classic", finish: "gold" } }),
  piece("setting-spoon-gold", "כף זהב", "cutlery", { widthMm: 40, depthMm: 190, heightMm: 20 }, { shape: "rect", symbolStyle: "spoon", material: "metal", style: { fill: GOLD }, piece: { piece: "spoon", line: "classic", finish: "gold" } }),
  piece("setting-glass-water", "כוס מים", "tableware", { diameterMm: 85, heightMm: 180 }, { shape: "circle", material: "glass-clear", piece: { form: "water" } }),
  piece("setting-glass-wine", "כוס יין", "tableware", { diameterMm: 80, heightMm: 200 }, { shape: "circle", material: "glass-clear", piece: { form: "wine" } }),
  piece("setting-glass-flute", "כוס שמפניה", "tableware", { diameterMm: 70, heightMm: 230 }, { shape: "circle", material: "glass-clear", piece: { form: "flute" } }),
  piece("setting-napkin-white", "מפית בד לבנה", "napkins", { widthMm: 120, depthMm: 200, heightMm: 20 }, { shape: "rect", material: "linen", style: { fill: "#f6f3ee" }, piece: { hem: "stitched", weave: "linen" } }, { stockKind: "owned" }),
  piece("setting-ring-gold", "חבק זהב", "napkin-rings", { diameterMm: 50, heightMm: 40 }, { shape: "circle", material: "metal", style: { fill: GOLD }, piece: { form: "band" } }),
  piece("setting-ring-beaded", "חבק חרוזים", "napkin-rings", { diameterMm: 50, heightMm: 40 }, { shape: "circle", material: "metal", style: { fill: GOLD }, piece: { form: "beaded" } }),
  piece("setting-menu-card", "כרטיס תפריט", "menus", { widthMm: 100, depthMm: 210, heightMm: 2 }, { shape: "rect", material: "paper", style: { fill: "#fbfaf6" }, piece: { border: "gold", stand: "flat" } }),
  piece("setting-placemat-round", "פלייסמט קש עגול", "placemats", { diameterMm: 380, heightMm: 0 }, { shape: "circle", material: "rattan", style: { fill: "#c8a97a" }, piece: { form: "round", weave: "rattan" } }),
];

/** The base items a stage is built and finished with — what the studio installs on its own the
 *  first time the stage tool finds none of them (installStageBasics, lib/catalog/actions.ts). */
export const STANDARD_STAGE_KEYS: string[] = [...STANDARD_DECKS, ...STANDARD_STAGE_PARTS].map((i) => i.key);
/** …and just the parts a stage is FINISHED with — stairs, skirt, banquette, barrier — for a studio
 *  that builds from its own stages and has never had them (installStageParts). */
export const STANDARD_STAGE_PART_KEYS: string[] = STANDARD_STAGE_PARTS.map((i) => i.key);

/** Everything the install writes. Concatenate the next department here. */
export const STANDARD_ITEMS: StandardItem[] = [...STANDARD_TABLES, ...STANDARD_CHAIRS, ...STANDARD_DECKS, ...STANDARD_STAGE_PARTS, ...STANDARD_BARS, ...STANDARD_KIT, ...STANDARD_SETTING];

/** What a studio is given of `items`: all of it, less the base chairs when it already has live
 *  chairs of its own (see STANDARD_CHAIRS — they would compete for its default chair). */
export function standardItemsFor(items: readonly StandardItem[], hasOwnChairs: boolean): StandardItem[] {
  return hasOwnChairs ? items.filter((i) => !STANDARD_CHAIR_KEYS.includes(i.key)) : [...items];
}
