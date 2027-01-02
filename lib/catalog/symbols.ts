// What a catalog item LOOKS LIKE on the plan, by category — a candelabrum seen from above, a bunch
// of flowers, a chair with its backrest, a sofa with its arms — rather than the bare outline of its
// footprint with a name or an icon written inside it.
//
// The outline was honest and said nothing: a 25cm circle with a flame icon in it is "something round
// on the table", and a centrepiece, a candlestick and a vase were three identical circles. A plan the
// client is shown has to be legible as a ROOM at a glance, and that is what the architectural symbol
// is for — the convention every furniture plan already uses.
//
// The picture is DERIVED, like the footprint: from the category, the item's own measurements and,
// where one exists, its count-multiplier (a five-arm candelabrum draws five candles). Nothing is
// stored but the designer's one opt-out (MapAppearance.symbol === false), which brings back the
// outline + name/icon they chose — for the item the category's picture gets wrong.
//
// THE PICTURE BELONGS TO THE ITEM'S FIRST SHAPE (./picture-frame.ts, 2026-11-13): it is laid into
// that shape's box — a hexagon, a half-round, a hand-drawn outline as well as a circle or a rectangle
// — with the shape's outline round it and every added shape drawn beside it as itself. Only a first
// shape that is mostly air (a ring, an arc, lines) has no box: a symbol laid into it would draw a
// sofa across the hole in the middle. A BAR is laid along its band instead (lib/catalog/bar-draw.ts),
// and a banquette, a pergola, a chuppah and a dance floor follow their outlines by their own rules.
import type { Product } from "./types";
import { isRunner } from "./categories";
import type { Footprint } from "@/lib/studio/footprint";
import { PERGOLA_ROOF_HINT, PERGOLA_ROOF_LABEL, PERGOLA_ROOFS, type PergolaRoof } from "@/lib/venues/pergola";
import { hasFront } from "@/lib/element/front";
import { pictureFrame } from "./picture-frame";

export type SymbolKind =
  | "candlestick"
  | "flowers"
  | "centerpiece"
  | "vase"
  | "tree"
  | "chair"
  | "sofa"
  | "chandelier"
  | "column"
  | "fountain"
  | "arch"
  | "chuppah"
  | "bar"
  | "runner"
  | "stairs"
  | "ramp"
  | "bench"
  | "lamp"
  | "gate"
  /** An LED strip (spec 2026-11-07 §7.1) — a line of light: the card's and the drag image's short
   *  glowing line. On the plan a strip is drawn along its RAIL (components/led-glyph.tsx), not in a
   *  footprint. */
  | "led"
  /** An LED screen (§7.2) — a thick dark bar with a fine pixel grid, its front (+y) marked. */
  | "screen"
  | "pergola"
  /** A curtain's cloth — never a picture of its own (a drape is drawn along its rail, not in a
   *  footprint, so no category maps here); the key its versions (SYMBOL_STYLES.curtain) hang on. */
  | "curtain"
  /** A sail (מפרש) and a ceiling drape (בד תקרה) as a CARD or a drag image draws them — a quad of
   *  cloth on its ties, a scalloped band. On the plan each is drawn along its rail
   *  (lib/studio/ceiling-cloth.ts), never in a footprint. */
  | "sail"
  | "ceiling-drape"
  /** A dance floor (lib/catalog/dance-floor.ts) — its panels, every other one a shade off, a seam
   *  between each, an edge trim round it. On the plan it is laid as a rug is (CarpetNode, the printed
   *  map's stretch path), which draws the same panels by its category; this is the card's and the
   *  drag image's. */
  | "dance-floor"
  /** A billiard table (lib/catalog/game-tables.ts) — its wooden rails round the cloth, six pockets,
   *  the sights, the head string and the foot spot. */
  | "billiard"
  /** A product an AI designed, in a category with no picture (./model-plan.ts planSymbolOf). */
  | "design";

/** The categories that have a picture, and which one. A category not here draws as it always did. */
export const SYMBOL_BY_CATEGORY: Record<string, SymbolKind> = {
  candlesticks: "candlestick",
  // A table lamp: its shade seen from above, lit from inside.
  lamps: "lamp",
  "flower-arrangements": "flowers",
  centerpieces: "centerpiece",
  // A stem on its own — the marketplace's cut flowers, greens and dried plumes — is one head of
  // its kind (lib/catalog/flower-spec.ts), the same drawing an arrangement is made of.
  flowers: "flowers",
  greenery: "flowers",
  "dried-flowers": "flowers",
  vases: "vase",
  tableware: "vase",
  trees: "tree",
  chairs: "chair",
  sofas: "sofa",
  chandeliers: "chandelier",
  columns: "column",
  fountains: "fountain",
  arches: "arch",
  // Two columns joined overhead — a straight lintel or an arch — that guests walk through.
  gates: "gate",
  // Posts, beams and a roof across them (lib/venues/pergola.ts) — the venue's own pergola too.
  pergolas: "pergola",
  chuppahs: "chuppah",
  bars: "bar",
  // A flight or a ramp standing on its own (lib/studio/climb-item.ts): its step edges and the line
  // it is walked up, as the venue's own stairs are drawn (components/climb-glyph.tsx).
  "stage-stairs": "stairs",
  "stage-ramps": "ramp",
  // A banquette standing on its own (lib/design-document/bench.ts): its top, the chairs along a
  // chairs side, the cushions of a sofa side. A stage's edge banquette is drawn by the stage itself.
  "stage-benches": "bench",
  // A line of light, and the panel that lights (spec 2026-11-07 §7).
  "led-strips": "led",
  "led-screens": "screen",
  // Cloth in the air (spec 2026-11-07 §6.3/§6.4): its card and its drag image.
  sails: "sail",
  "ceiling-drapes": "ceiling-drape",
  // Panels clicked together (the built-in kit, spec 2026-11-07 §2).
  "dance-floors": "dance-floor",
  // The game table of a lounge (lib/catalog/game-tables.ts).
  "game-tables": "billiard",
};

/** Whether the category has a picture at all — what the appearance editor's switch is offered for. */
export function categoryHasSymbol(category: string): boolean {
  return category in SYMBOL_BY_CATEGORY;
}

/** The picture this item is drawn as, or null for "the outline and its name/icon, as before".
 *  `footprint` is the shape it is drawn at (stretched, when the placement stretched it). */
/** The pictures a FRONT DRAWING replaces (backdrops S2, spec 2026-11-09 DECIDE 6): an arch's curve, a
 *  gate's lintel, a chuppah's frame are already a drawing from the front — a row that draws one stands
 *  as drawn, on the plan (its bands) and in the room (its panels). Every other picture keeps its
 *  drawing, and a front shape is added to it in the room. */
export const FRONT_REPLACES_PICTURE: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["arch", "gate", "chuppah"]);

/** Whether this row's front drawing stands in for its category's picture (FRONT_REPLACES_PICTURE): an
 *  arch, a gate or a chuppah with any shape drawn on the front plane. Then a base drawn on the PLAN is
 *  the item's outline only (lib/element/adapter.ts) — what carried the picture is now the reach of
 *  the drawing, never a solid the size of the chuppah. */
export function frontReplacesPicture(product: Product): boolean {
  const kind = SYMBOL_BY_CATEGORY[product.category];
  return !!kind && FRONT_REPLACES_PICTURE.has(kind) && hasFront(product);
}

export function symbolOf(product: Product | undefined, footprint: Footprint): SymbolKind | null {
  if (!product || product.appearance?.symbol === false) return null;
  // A runner is filed with the cloths but is drawn as itself: a strip of fabric on the table.
  const kind = isRunner(product) ? "runner" : SYMBOL_BY_CATEGORY[product.category];
  if (!kind) return null;
  if (frontReplacesPicture(product)) return null;
  // A climb is a straight run; a round "ramp" is a shape the steps cannot be drawn into. A banquette
  // is a band with two long sides, and is laid along whatever band it was drawn as (lib/design-
  // document/bench.ts benchLayoutFor) — only a circle has no long side to sit along.
  if (kind === "stairs" || kind === "ramp") return footprint.kind === "rect" ? kind : null;
  if (kind === "bench") return footprint.kind === "circle" ? null : kind;
  if (kind === "bar") return kind;
  // A pergola is posts on its OUTLINE's corners and a roof clipped to it, so any outline will do —
  // a hand-drawn one, bowed or rounded (lib/venues/pergola.ts).
  if (kind === "pergola") return kind;
  // A dance floor's panels are clipped to whatever outline it has (lib/catalog/dance-floor.ts).
  if (kind === "dance-floor") return kind;
  // A chuppah stands its posts on its outline's corners (lib/catalog/chuppah.ts) — a hexagon of timber
  // as well as a square; several shapes at once are not one chuppah.
  if (kind === "chuppah") return footprint.kind === "multi" ? null : kind;
  // Flowers FOLLOW whatever they are drawn as — a ring, an arc, a spiral, lines, several shapes
  // (lib/catalog/flower-cover.ts), the way a bar is laid along its band.
  if (kind === "flowers" || kind === "centerpiece") return kind;
  // Every other picture is laid into the box of the item's FIRST shape (./picture-frame.ts) — any
  // shape that fills its box enough to carry one.
  return pictureFrame(footprint) ? kind : null;
}

/** The most a picture draws: 24 — but an ARRANGED candlestick (its arms in סידור levels) counts its levels’
 *  arms and the centre candle on the row, up to the item's copies (ITEM_COPIES_MAX, lib/catalog/arrange.ts,
 *  `check:arrange` holds the two equal; not imported, to keep this module's graph small). Held at 24, a
 *  row of 20 + 5 arms and a centre candle reached the recipe as 24, under Σ 25, and the centre candle was
 *  not built (PR #60 review). */
export const ARRANGED_COUNT_MAX = 49;
function countMaxOf(product: Product, kind: SymbolKind): number {
  return kind === "candlestick" && product.appearance?.arrange?.arms?.levels?.length ? ARRANGED_COUNT_MAX : 24;
}

/** How many candles / arms / bulbs the picture draws — the category's own count-multiplier when the
 *  row has one, so the plan and the packing list agree on what a "5-arm" piece is. */
export function symbolCount(product: Product, kind: SymbolKind): number {
  const arms = Number(product.categoryFields?.arms);
  if (Number.isFinite(arms) && arms > 0) return Math.min(countMaxOf(product, kind), Math.round(arms));
  return kind === "chandelier" ? 8 : 1;
}

/** What KIND of chair a chair is — what it looks like from above (components/item-symbol.tsx). Set
 *  in the appearance editor (MapAppearance.symbolStyle); absent = a dining chair. */
/** …and the supplier gaps round 5's backs (כיס-אות's chairs): a ring, two loops, a Napoleon's
 *  spindles, a lattice of X's, bentwood (Thonet), a wishbone, iron scrolls, a bolster. */
export type ChairStyle = "dining" | "chiavari" | "crossback" | "ghost" | "folding" | "armchair" | "stool" | "bench" | "ring" | "loops" | "napoleon" | "lattice" | "bentwood" | "wishbone" | "scroll" | "bolster" | "pad";

export const CHAIR_STYLES: ChairStyle[] = ["dining", "chiavari", "crossback", "ghost", "folding", "armchair", "stool", "bench", "ring", "loops", "napoleon", "lattice", "bentwood", "wishbone", "scroll", "bolster", "pad"];

export const CHAIR_STYLE_LABEL: Record<ChairStyle, string> = {
  dining: "כיסא אוכל",
  chiavari: "נפוליאון / טיפאני",
  crossback: "קרוס־בק (עץ)",
  ghost: "גוסט שקוף",
  folding: "מתקפל",
  armchair: "כורסה",
  stool: "שרפרף / בר",
  bench: "ספסל",
  ring: "גב טבעת",
  loops: "גב לולאות",
  napoleon: "נפוליאון (מוטות)",
  lattice: "סריג איקסים",
  bentwood: "עץ מכופף (תונט)",
  wishbone: "וישבון (Y)",
  scroll: "ברזל מסולסל",
  bolster: "גב גליל",
  // An upholstered oval pad floating on two thin posts, a round padded seat (the hard pass of
  // 2026-11-26 — כיס-אות's belmond and saint-tropez).
  pad: "גב כרית מרחפת",
};

/** A chair's style, or undefined for anything that is not a chair. */
export function chairStyleOf(product: Product | undefined): ChairStyle | undefined {
  if (!product || product.category !== "chairs") return undefined;
  const s = product.appearance?.symbolStyle;
  return s && (CHAIR_STYLES as string[]).includes(s) ? (s as ChairStyle) : "dining";
}

/** What KIND of candle piece a candlestick is, seen from above (components/item-symbol.tsx) — set in
 *  the appearance editor (MapAppearance.symbolStyle). Absent = by its footprint: a long piece is a row
 *  of candles on a bar, anything else its candles round a stem, which is what every row drew before
 *  there was a choice. The count is still the row's `arms` — candles, cylinders, glasses — so the
 *  plan and the packing list agree on how many there are. */
/** …and "fan" (the supplier gaps round 6): arms rising in a fan in one plane, the middle highest. */
export type CandleStyle = "ring" | "row" | "tiered" | "sleeves" | "rods" | "cluster" | "floating" | "pillars" | "powder" | "lantern" | "fire" | "fan";

export const CANDLE_STYLES: CandleStyle[] = ["ring", "row", "tiered", "sleeves", "rods", "cluster", "floating", "pillars", "powder", "lantern", "fire", "fan"];

export const CANDLE_STYLE_LABEL: Record<CandleStyle, string> = {
  ring: "קנים במעגל",
  row: "קנים בשורה",
  tiered: "קומות (קריסטל)",
  sleeves: "שרוולי זכוכית",
  rods: "מוטות על בסיס",
  cluster: "מקבץ צילינדרים",
  floating: "נר צף",
  pillars: "נרות עמוד במגש",
  powder: "נרות אבקה",
  lantern: "פנס",
  fire: "תעלת אש",
  fan: "מניפה",
};

export const CANDLE_STYLE_HINT: Record<CandleStyle, string> = {
  ring: "קנים שיוצאים מעמוד מרכזי לכל הכיוונים - פמוט פלורידה, קנדלברה עגולה",
  row: "קנים במישור אחד, כמו פמוט 5 קנים קלאסי - מלמעלה הם קו",
  tiered: "שתי טבעות נרות ונר במרכז, עם נטיפי קריסטל - פמוט 13 או 25 קנים",
  sleeves: "כל נר בתוך שרוול/הוריקן זכוכית",
  rods: "מוטות בגבהים שונים על בסיס אחד, נר בראש כל מוט - פמוט אקריליק מדורג",
  cluster: "צילינדרי זכוכית בגדלים שונים, נר עמוד בכל אחד - מקבץ סוליטר",
  floating: "צילינדר זכוכית עם מים ונר צף",
  pillars: "נרות עמוד על מגש או צלחת",
  powder: "כוסות מלאות שעווה גרגירית ופתיל",
  lantern: "פנס מרובע עם נר בתוכו",
  fire: "תעלה לאורך השולחן: אבנים ושורת נרות בכוסות, או מבער אש",
  fan: "קנים במניפה מדורגת במישור אחד - האמצעי הגבוה",
};

export const isCandleStyle = (s: string | undefined): s is CandleStyle => !!s && (CANDLE_STYLES as string[]).includes(s);

/** What KIND of chuppah, seen from above: four poles under a canopy (the default), or a round
 *  colonnade — columns on a ring under an entablature, draped at the back (a rotunda / "קוליסאום"). */
export type ChuppahStyle = "canopy" | "rotunda";

export const CHUPPAH_STYLES: ChuppahStyle[] = ["canopy", "rotunda"];

export const CHUPPAH_STYLE_LABEL: Record<ChuppahStyle, string> = {
  canopy: "4 עמודים וגגון",
  rotunda: "עמודים במעגל (רוטונדה)",
};

// The other pictures with more than one version. Each list starts with its DEFAULT — what the
// category drew before there was a choice, stored as no style at all — so no existing row changes
// by itself. Like a chair's style, it is what the thing looks like from above; never a count.

/** A chandelier: arms and bulbs round a hub (the default), crystal tiers, a hoop of lights, a
 *  sputnik, a cluster of pendant globes, a linear piece, a ring dressed in flowers — and the three
 *  the user's photographs asked for (2026-11-08): stacked drum shades, a cascade of crystal rods,
 *  an empire basket of bead strands (lib/catalog/chandelier.ts lays all three); and the next round's
 *  two: a raindrop spiral of crystal strands and floating rings, each leaned, a globe inside. */
export type ChandelierStyle = "arms" | "crystal" | "hoop" | "sputnik" | "pendants" | "linear" | "floral" | "drums" | "prisms" | "empire" | "spiral" | "rings";
/** A sofa: back, arms and cushions (the default), a buttoned Chesterfield, an L corner, a curved
 *  one, armless modules, a backless upholstered bench. */
export type SofaStyle = "classic" | "chesterfield" | "corner" | "curved" | "armless" | "ottoman";
/** A vessel — the 3D builder's own forms (lib/scene/items.ts VesselForm) plus the plain vase. */
export type VaseStyle = "vase" | "cylinder" | "trumpet" | "urn" | "pedestal" | "bowl";
export type TreeStyle = "canopy" | "olive" | "blossom" | "palm" | "cypress" | "topiary" | "potted";
export type ColumnStyle = "classic" | "smooth" | "square" | "pedestal";
export type FountainStyle = "classic" | "tiered" | "jets" | "bowl";
export type ArchStyle = "floral" | "corner" | "draped" | "bare";
export type LampStyle = "empire" | "drum" | "mushroom" | "globe";
/** A gate's ENTRANCE: square under a straight lintel, or round under an arch. */
export type GateStyle = "square" | "arched";
/** A pergola's roof (lib/venues/pergola.ts PergolaRoof) — slats, a solid deck, a stretched cloth, or
 *  the beams alone. */
export type PergolaStyle = PergolaRoof;
/** How a curtain's cloth is gathered (spec 2026-11-07 §6.5 — the drawing and the 3D only; the quote
 *  bills the rail's length whatever the style): waves (what every drape always drew), pinch (tight
 *  regular pleats), sheer (a straight soft band), swag (scallops), ruffle (a dense fine wave). */
export type CurtainStyle = "waves" | "pinch" | "sheer" | "swag" | "ruffle";
export const CURTAIN_STYLES: readonly CurtainStyle[] = ["waves", "pinch", "sheer", "swag", "ruffle"];
export function isCurtainStyle(s: unknown): s is CurtainStyle {
  return typeof s === "string" && (CURTAIN_STYLES as readonly string[]).includes(s);
}

export type DrawStyle =
  | CandleStyle
  | ChuppahStyle
  | ChandelierStyle
  | SofaStyle
  | VaseStyle
  | TreeStyle
  | ColumnStyle
  | FountainStyle
  | ArchStyle
  | LampStyle
  | GateStyle
  | PergolaStyle
  | CurtainStyle;

export interface SymbolStyleSet {
  /** The editor's heading over the tiles. */
  title: string;
  /** Every version, the default first. */
  styles: readonly DrawStyle[];
  label: Partial<Record<DrawStyle, string>>;
  hint?: Partial<Record<DrawStyle, string>>;
  /** What a tile draws the version at — a typical piece of it, not the row's own size, so a linear
   *  chandelier is long and a corner sofa is an L whatever the row being edited measures. */
  sample: (style: DrawStyle) => Footprint;
}

const circle = (diameterMm: number): Footprint => ({ kind: "circle", diameterMm });
const rect = (widthMm: number, depthMm: number): Footprint => ({ kind: "rect", widthMm, depthMm });

/** The pictures whose version the appearance editor offers as tiles (a chair's and a candlestick's
 *  have tiles of their own, an arrangement's form is lib/catalog/flower-draw.ts). */
export const SYMBOL_STYLES: Partial<Record<SymbolKind, SymbolStyleSet>> = {
  chuppah: {
    title: "סוג החופה",
    styles: CHUPPAH_STYLES,
    label: CHUPPAH_STYLE_LABEL,
    sample: () => circle(4200),
  },
  chandelier: {
    title: "סוג השנדליר",
    styles: ["arms", "crystal", "hoop", "sputnik", "pendants", "linear", "floral", "drums", "prisms", "empire", "spiral", "rings"],
    label: {
      arms: "קנים ונורות",
      crystal: "קריסטל בקומות",
      hoop: "טבעת אור",
      sputnik: "ספוטניק",
      // "תליונים ואהילים" (the supplier audit of 2026-11-25): a hanging SHADE — cloth, straw, metal — is
      // a pendant as much as a glass globe is; in a lighting supplier's catalogue "אהילים" are hung.
      pendants: "תליונים ואהילים",
      linear: "שנדליר אורך",
      floral: "טבעת פרחים",
      drums: "אהילי תוף",
      prisms: "מפל קריסטל",
      empire: "סל קריסטל",
      spiral: "ספירלת קריסטל",
      rings: "טבעות מרחפות",
    },
    hint: {
      arms: "זרועות מרכזיות ונורה או נר בקצה כל אחת - השנדליר הקלאסי",
      crystal: "טבעות של נטיפי קריסטל סביב הנורות",
      hoop: "חישוק אחד עם נורות לאורכו, תלוי בשלושה כבלים",
      sputnik: "כדור מרכזי ומוטות לכל הכיוונים עם נורה בקצה",
      pendants: "גוף תלוי אחד או קבוצה מאותה פלטה (גלובוס זכוכית, או אהיל בד, קש או מתכת) כל אחד על הכבל שלו",
      linear: "מוט ארוך עם מנורות בשורה - מעל שולחן אבירים",
      floral: "חישוק עטוף פרחים וירק",
      drums: "אהילי בד עגולים זה מתחת לזה, הרחב למעלה - מוארים מבפנים",
      prisms: "קומות של מוטות קריסטל תלויים, הרחבה למעלה ומצטמצמות לזנב",
      empire: "כתר, טבעת רחבה ומחרוזות חרוזים שיורדות פנימה - אמפייר; בכמה קומות - סלים זה מעל זה",
      spiral: "מחרוזות חרוזים מצלחת בתקרה, וכדורי הקריסטל בקצותיהן יורדים בספירלה",
      rings: "טבעות אור מוטות בגדלים יורדים, כדור זכוכית מואר בתוך כל טבעת",
    },
    sample: (s) => (s === "linear" ? rect(1400, 320) : circle(900)),
  },
  sofa: {
    title: "סוג הספה",
    styles: ["classic", "chesterfield", "corner", "curved", "armless", "ottoman"],
    label: {
      classic: "ספה קלאסית",
      chesterfield: "צ׳סטרפילד",
      corner: "ספה פינתית",
      curved: "ספה מעוגלת",
      armless: "מודולרית",
      ottoman: "ספסל מרופד",
    },
    hint: {
      classic: "גב, ידית בכל צד וכריות ישיבה",
      chesterfield: "ידיות בגובה הגב וריפוד מכופתר",
      corner: "צורת ר - גב לאורך שני צדדים",
      curved: "ספה בקשת, הגב בצד החיצוני",
      armless: "מודולים בלי ידיות, צמודים זה לזה",
      ottoman: "בלי גב - פוף ארוך או ספסל מרופד",
    },
    sample: (s) => (s === "corner" ? rect(2400, 1700) : s === "curved" ? rect(2600, 1100) : s === "ottoman" ? rect(1400, 600) : rect(2100, 900)),
  },
  vase: {
    // "סוג", not "צורת" — the first shape's body group is "צורת הכלי" (QA VS-9: two controls, one name).
    title: "סוג הכלי",
    styles: ["vase", "cylinder", "trumpet", "urn", "pedestal", "bowl"],
    label: {
      vase: "אגרטל",
      cylinder: "צילינדר",
      trumpet: "מרטיני",
      urn: "כד עם ידיות",
      pedestal: "קערה על רגל",
      bowl: "קערה",
    },
    hint: {
      cylinder: "צילינדר זכוכית ישר - רואים את התחתית דרכו",
      trumpet: "גביע רחב על רגל דקה - אגרטל מרטיני / חצוצרה",
      urn: "כד בטני עם שתי ידיות",
      pedestal: "קערה רדודה על רגל - קומפוט",
      bowl: "קערה נמוכה ורחבה",
    },
    sample: (s) => (s === "bowl" || s === "pedestal" ? circle(420) : s === "cylinder" ? circle(220) : circle(320)),
  },
  tree: {
    title: "סוג העץ",
    styles: ["canopy", "olive", "blossom", "palm", "cypress", "topiary", "potted"],
    label: {
      canopy: "עץ נוי",
      olive: "זית",
      blossom: "עץ פורח",
      palm: "דקל",
      cypress: "ברוש",
      topiary: "כדור גזום",
      potted: "צמח בעציץ",
    },
    hint: {
      canopy: "צמרת מלאה של אשכולות עלים",
      olive: "צמרת פתוחה וכסופה, גזע מפוצל",
      blossom: "צמרת מכוסה פריחה - דובדבן, שקד",
      palm: "כפות ארוכות מכתר אחד",
      cypress: "עץ צר וזקוף",
      topiary: "שיח גזום לכדור מושלם",
      potted: "עלים גדולים מעל עציץ",
    },
    sample: (s) => (s === "cypress" ? circle(900) : s === "topiary" || s === "potted" ? circle(1000) : circle(2400)),
  },
  column: {
    title: "סוג העמוד",
    styles: ["classic", "smooth", "square", "pedestal"],
    label: {
      classic: "עמוד רומי",
      smooth: "עמוד חלק",
      square: "עמוד מרובע",
      pedestal: "פודיום תצוגה",
    },
    hint: {
      classic: "פיר מחורץ על בסיס ריבועי",
      smooth: "פיר עגול חלק על בסיס עגול",
      square: "פיר מרובע עם כותרת",
      pedestal: "תיבה עם משטח עליון - לפסל, לעוגה או לסידור",
    },
    sample: (s) => (s === "square" || s === "pedestal" ? rect(450, 450) : circle(450)),
  },
  fountain: {
    title: "סוג המזרקה",
    styles: ["classic", "tiered", "jets", "bowl"],
    label: {
      classic: "אגן וקערה",
      tiered: "קומות",
      jets: "סילונים",
      bowl: "קערה גבוהה",
    },
    hint: {
      classic: "אגן מים וקערה במרכזו",
      tiered: "שלוש קערות זו מעל זו, המים יורדים ביניהן",
      jets: "בריכה עם סילונים בשורה",
      bowl: "קערה אחת על רגל, המים גולשים משפתה",
    },
    sample: (s) => (s === "jets" ? rect(2400, 1000) : s === "bowl" ? circle(1000) : circle(2000)),
  },
  arch: {
    title: "עיצוב הקשת",
    styles: ["floral", "corner", "draped", "bare"],
    label: {
      floral: "פרחים לכל האורך",
      corner: "פרחים בפינות",
      draped: "בד נשפך",
      bare: "שלד בלבד",
    },
    hint: {
      floral: "זר פרחים לאורך כל הקשת",
      corner: "מקבץ גדול בפינה אחת ומקבץ קטן בפינה שמנגד",
      draped: "בד שנשפך על הקשת בגלים",
      bare: "המסגרת עצמה - מתכת, עץ או ניאון",
    },
    sample: () => rect(2400, 600),
  },
  lamp: {
    title: "סוג האהיל",
    styles: ["empire", "drum", "mushroom", "globe"],
    label: {
      empire: "אהיל מתרחב",
      drum: "אהיל תוף",
      mushroom: "פטריה",
      globe: "גלובוס זכוכית",
    },
    hint: {
      empire: "אהיל צר למעלה ורחב למטה",
      drum: "אהיל ישר, אותו רוחב למעלה ולמטה",
      mushroom: "כיפה אטומה - מנורת פטריה",
      globe: "כדור זכוכית, הבסיס נראה דרכו",
    },
    sample: () => circle(400),
  },
  gate: {
    title: "צורת הכניסה",
    styles: ["square", "arched"],
    label: {
      square: "כניסה מרובעת",
      arched: "כניסה עגולה (קשת)",
    },
    hint: {
      square: "שני עמודים ומשקוף ישר ביניהם",
      arched: "שני עמודים וקשת עגולה ביניהם",
    },
    sample: () => rect(3000, 650),
  },
  // A pergola's roof: slats first — what a row with no style is drawn with, stored as none.
  pergola: {
    title: "גג הפרגולה",
    styles: PERGOLA_ROOFS,
    label: PERGOLA_ROOF_LABEL,
    hint: PERGOLA_ROOF_HINT,
    sample: () => rect(4000, 3000),
  },
  curtain: {
    title: "סוג הווילון",
    styles: CURTAIN_STYLES,
    label: {
      waves: "גלים",
      pinch: "קפלים צפופים",
      sheer: "וילון שקוף",
      swag: "קשתות",
      ruffle: "סלסול",
    },
    hint: {
      waves: "גלים רכים לאורך המסילה - הווילון הרגיל",
      pinch: "קפלים צרים וסדורים, תפורים למעלה",
      sheer: "בד שקוף ונופל ישר, כמעט בלי גלים",
      swag: "קשתות של בד בין נקודות התלייה",
      ruffle: "גל צפוף ודק לכל האורך",
    },
    sample: () => rect(2400, 320),
  },
};

/** A curtain row's style (SYMBOL_STYLES.curtain), from its appearance — a drape has no footprint
 *  picture, so drawStyleOf's category lookup never reaches it. Undefined = waves. */
export function curtainStyleOf(product: Product | undefined): CurtainStyle | undefined {
  const s = product?.appearance?.symbolStyle;
  return product?.category === "curtains" && isCurtainStyle(s) && s !== "waves" ? s : undefined;
}

const FIRE_TROUGH_NAME = /תעל(ת|ות)\s+אש/;

/** The drawing style of any picture that has versions besides a chair's (chairStyleOf): a
 *  candlestick's, or one of SYMBOL_STYLES. Undefined = the category's default picture. */
export function drawStyleOf(product: Product | undefined): DrawStyle | undefined {
  const s = product?.appearance?.symbolStyle;
  // A row CALLED a fire trough is one before anyone picks its style: a name typed in the drawer, or by an
  // AI, has no style beside it, and was drawn as a bar of tall candles (2027-01-02).
  if (product && !s) return product.category === "candlesticks" && FIRE_TROUGH_NAME.test(product.name) ? "fire" : undefined;
  if (!product || !s) return undefined;
  if (product.category === "candlesticks") return isCandleStyle(s) ? s : undefined;
  const kind = SYMBOL_BY_CATEGORY[product.category];
  const set = kind ? SYMBOL_STYLES[kind] : undefined;
  return set && (set.styles as readonly string[]).includes(s) ? (s as DrawStyle) : undefined;
}

/** How far a cloth shows past the tabletop seen from above — the fall of the fabric, not its full
 *  drop to the floor, which hangs straight down and is invisible on a plan. A runner hanging over a
 *  table's end shows the same. */
export const CLOTH_DROP_MM = 90;
