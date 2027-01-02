// Category registry (F-4.3): a structured field exists ONLY when it multiplies quantities in
// the packing list — chandelier/candlestick arms (candles = fixtures × arms), standard chairs
// per table type. Every other trait lives in the product's free-text spec.
import {
  Armchair,
  Table2,
  Lightbulb,
  Flame,
  Frame,
  Square,
  Flower2,
  Boxes,
  Grid2x2,
  Footprints,
  PanelBottom,
  RectangleHorizontal,
  Fence,
  PanelTop,
  Accessibility,
  Layers2,
  Wine,
  Tent,
  Blinds,
  Rainbow,
  Milestone,
  Sprout,
  Sofa,
  Droplets,
  Shapes,
  Amphora,
  GlassWater,
  TreeDeciduous,
  Flower,
  Leaf,
  Wheat,
  Combine,
  Lamp,
  DoorOpen,
  Minus,
  type LucideIcon,
} from "lucide-react";
import type { Layer, ResizeSpec, StockKind } from "./types";
import { CHANDELIER_H_MM } from "./chandelier";
import { Columns3 } from "lucide-react";
import type { RailType } from "@/lib/studio/rail";
import { Monitor, Zap } from "lucide-react";
import type { PriceUnit } from "./types";
import { Sailboat, Waves } from "lucide-react";
import { Grid3x3 } from "lucide-react";
import { GalleryVerticalEnd } from "lucide-react";
import { Route } from "lucide-react";
import { Dices } from "lucide-react";
import { Disc, Utensils, Circle, ScrollText, LayoutGrid } from "lucide-react";

export interface CategoryField {
  key: string;
  label: string;
  suffix?: string; // what the multiplication yields ("נרות")
}

/** What a NEW product of this category starts out drawn as: "round" seeds a circle, the other two
 *  a rectangle. It is a seed and nothing more.
 *
 *  It used to decide which size FIELDS the drawer showed, and that is how a product could carry a
 *  diameter while being drawn as a rectangle that read neither of its numbers — the footprint fell
 *  back to MIN_FOOTPRINT_MM and drew a 60×60 box no measurement in the form could change. The SHAPE
 *  picks the fields now (app/(app)/catalog/product-drawer.tsx), so a product's dimensions are always
 *  measurements of the thing it is drawn as. */
export type DimsMode = "round" | "box" | "both";

// The department a designer browses by (F-4.3 catalog UX) — coarser than CategoryDef, which
// stays the real, structural unit (studio icon, dims mode, count-multiplier fields). A handful
// of fine categories share one department (e.g. tablecloths/centerpieces/candlesticks all live
// under "table design"), so this is a many-to-one label on top of CATEGORIES, not a replacement
// for it — existing products keep their exact `category`, only the catalog filter groups by this.
export type CategoryGroupId =
  | "grp-seating"
  | "grp-stages"
  | "grp-bars"
  | "grp-chuppahs"
  | "grp-florals"
  | "grp-table-design"
  | "grp-ceiling-design"
  | "grp-flowers"
  | "grp-scenery"
  | "grp-accessories"
  | "grp-composites";

export interface CategoryGroup {
  id: CategoryGroupId;
  label: string;
}

export const CATEGORY_GROUPS: CategoryGroup[] = [
  { id: "grp-seating", label: "הושבה" },
  { id: "grp-stages", label: "במות" },
  { id: "grp-bars", label: "ברים ומזנונים" },
  { id: "grp-chuppahs", label: "חופות" },
  // FLOWERS, wherever they stand (2026-11-13, the user: "it is all related to סידורי פרחים and it is
  // an on-table design by definition — it can be floor, ceiling — might be good to define it פרחים"):
  // a centrepiece on a table, a wall, an arch or a sleeve on the floor, a cloud or a hoop overhead.
  // A department of its own, so a flower wall is not filed under "עיצוב שולחן"; WHERE a row stands
  // is the row's layer, asked first (CategoryDef.places).
  { id: "grp-florals", label: "פרחים" },
  { id: "grp-table-design", label: "עיצוב שולחן" },
  { id: "grp-ceiling-design", label: "עיצובי תקרה" },
  // The flowers THEMSELVES — stems, greens, dried — as a florist sells them: what a supplier
  // publishes on the marketplace, and what an arrangement's spec rows are picked from. Every
  // category in it is `supplierOnly`, so a STUDIO never sees this department (shownGroups).
  { id: "grp-flowers", label: "פרחי קטיף וירק" },
  // SCENERY (Backdrops S2): what stands behind the scene and is seen from the front — a backdrop
  // wall of panels, an arch, a wave. Drawn on the FRONT plane (the shape editor's חזית), not from above.
  { id: "grp-scenery", label: "תפאורה" },
  { id: "grp-accessories", label: "מוצרים נלווים" },
  // Items MADE OF other items (lib/catalog/composition.ts) — a dressed head table, a lounge corner.
  // A department of their own: they are found by what they are for, not by any one of their parts.
  { id: "grp-composites", label: "פריטים מורכבים" },
];

// What a placed item of this category attaches to, and therefore how it is drawn and moved:
//
//   free   — an object standing somewhere. It has a position and that is all. (Every category
//            that isn't one of the two below.)
//   wall   — a drape. It hangs ON a wall of the venue, spanning some run of it, and follows that
//            wall if the plan is later redrawn. Dropping one lands it across the whole wall.
//   table  — a cloth. It covers ONE table, and is drawn as that table's surface rather than as an
//            object sitting on it — which is also why it consumes no table area (catalog-resolver).
export type Anchor = "free" | "wall" | "table";

// Whether the catalog knows this item's size:
//
//   fixed   — it is a thing of a size. A 1.8m round cloth fits a 1.8m round table and nothing else.
//   stretch — it is cut/laid to fit: the size is drawn per placement and the catalog stores none.
//             These are the ones priced by the metre or the m² (Product.priceUnit).
export type Sizing = "fixed" | "stretch";

export interface CategoryDef {
  id: string;
  label: string;
  group: CategoryGroupId;
  defaultLayer: Layer;
  icon: LucideIcon;
  dims: DimsMode;
  /** Seeded round, yet often made longer than wide (a lamp on an arm, an oval chandelier over a bar): an AI may give
   *  its width and depth in place of a diameter. */
  oblong?: true;
  fields: CategoryField[]; // count-multipliers only (F-4.3); always numeric
  anchor?: Anchor; // absent = "free"
  sizing?: Sizing; // absent = "fixed"
  /** What a NEW product of this category starts as in the procurement model — absent = "owned",
   *  which is most of a designer's catalog. It is a SEED for the drawer, not a lookup: the value is
   *  then stored on the product, so a studio that rents its chairs rather than owning them can say
   *  so without the category disagreeing with the row. */
  defaultStock?: StockKind;
  /** פחת for a consumable of this category when the row sets none (Product.spareRate): cut flowers
   *  and the arrangements made of them lose stems to the bucket, so the florist's order is always a
   *  little over the count. Whole percent. */
  defaultSpareRate?: number;
  /** Absent/true = the drawer asks for height and will not save without one (most of the catalog —
   *  it is what the 3D visualisation stands the item up with). False = this category has no height
   *  of its own to ask for: a cloth drapes over its table's height rather than carrying one, and a
   *  rug lies flat on the floor it is drawn onto. Independent of `sizing: "stretch"` — a stretch
   *  drape's height is its DROP, the one thing that still tells two rolls of curtain apart, so that
   *  category keeps asking. */
  needsHeight?: boolean;
  /** SIZE IS NO FACT of these rows (the user on napkins, 2027-01-01: "the napkins size isnt relevant -
   *  should be only color and texture"): never asked, never shown, and every one is drawn and stored at
   *  this. Implies no height to ask for. */
  usualSize?: { widthMm: number; depthMm: number; heightMm: number };
  /** The height a NEW product of this category starts with, in mm — a seed for the drawer like
   *  `defaultStock`, stored on the row and editable. Absent = the drawer starts empty and asks. Only
   *  where nearly every row agrees: an event table is 75cm (the base library's tables are too). */
  defaultHeightMm?: number;
  /** Clicking this item on the studio's rail arms it for ONE placement rather than keeping it armed
   *  until Escape (see `placesOnce`). For the things an event has one of — a stage, a chuppah —
   *  where the click after the first is far likelier to be "now let me edit it" than "another one". */
  placeOnce?: boolean;
  /** This category's products carry a flower spec (Product.flowers): rows of flower × stems, edited
   *  in the drawer, summed into the `stems` count-multiplier, and fanned out per flower on the
   *  packing list and the florist's order. A category with this MUST also have the `stems` field —
   *  the list is what fills it. Turn it on for an arch or a chuppah the day a studio specs those by
   *  the stem; nothing else needs to change. */
  flowers?: boolean;
  /** How the plan may stretch a product of this category that says nothing about it itself
   *  (Product.resize absent): a banquette is a run along a stage or a wall and is laid to the length
   *  the room needs, and asking every studio to switch that on row by row is asking them to type what
   *  the category already knows. The row's own `resize` wins when set — this is the default under
   *  it, read through `resizeSpecOf` (lib/studio/footprint.ts). */
  defaultResize?: ResizeSpec;
  /** Which RAILS a row of this category may hang on (lib/studio/rail.ts — spec 2026-11-07 §1): a
   *  curtain on a wall, on a side of a tall thing, on a free-standing rod. Absent = none. `anchor:
   *  "wall"` still says "this hangs on a rail" to every reader that sorts drapes from objects; this
   *  says which kinds of rail the placing offers. */
  rails?: RailType[];
  /** BUILT-IN ONLY (docs/superpowers/specs/2026-11-07-built-in-kit-design.md): the category's one row is
   *  the studio's built-in (lib/catalog/standard/items.ts, installed at sign-up), so a studio's new-item
   *  form and CSV import never offer it. Absent = an ordinary category, created by hand. */
  builtIn?: true;
  /** A SUPPLIER'S category (2026-11-07, the user: "remove the flower category, keep סידורי פרחים"):
   *  what a florist sells and a designer never stocks as a row of its own — a cut stem reaches a
   *  studio only as a line of an arrangement's spec (Product.flowers, picked from the marketplace's
   *  stems through knownFlowersOf). A studio's catalog filter, drawer, rail and CSV import leave it
   *  out, saveProduct/importProducts refuse a new row in it, and the marketplace copies none; a
   *  supplier organisation makes and publishes rows in it as before. Absent = everyone's. The rules
   *  are lib/catalog/built-in.ts (isSupplierCategory, creatableCategories, shownGroups). */
  supplierOnly?: true;
  /** What a NEW product of this category is priced per (Product.priceUnit) — a seed for the drawer,
   *  like `defaultStock`, stored on the row and editable. Absent = per unit. A sail is sold by the
   *  square metre of its polygon, a ceiling drape by the metre of its runs (spec 2026-11-07 §6.3/§6.4);
   *  a curtain by the metre, a rug by the m² (2027-01-02): per unit, any size of one was billed as 1. */
  defaultPriceUnit?: PriceUnit;
  /** A row of this category stands WHEREVER the designer says — on a table, on the floor, hung from
   *  the ceiling — and none of the three is "the" one (flowers: a centrepiece, a wall, a cloud). The
   *  new-item picker offers a tile per place (PLACES) and the form asks it beside the name; the answer
   *  is the row's `layer`, which every reader already goes by (landing, planes, the quote's sections).
   *  `defaultLayer` is only what a CSV line or a script starts from. */
  places?: true;
  /** Names this category went by before, still matched by a CSV import and the catalog's search. */
  aliases?: readonly string[];
  /** A NEW row of this category starts as a FRONT panel (Backdrops S2): its first shape is drawn on
   *  the front plane — a face width × height, a thickness — rather than a footprint seen from above
   *  (the drawer's `blankProduct` seeds `appearance.plane = "front"` and a FRONT_THICK_MM depth). A
   *  seed like `defaultHeightMm`: the row is free to be redrawn afterwards. Absent = a plan shape. */
  front?: true;
}

/** Whether click-to-place lets go after one placement. Everything else stays armed until Escape,
 *  because the catalog is mostly things laid in runs: forty tables, forty cloths, a row of columns.
 *
 *  Stretch items let go too, without a flag: a rug or a drape is drawn to its size the moment it
 *  lands, and that needs it selected with its handles up — not a second one stamped beside it.
 *  Shift on the click keeps any of them armed for the one event that really does want two. */
export function placesOnce(c: CategoryDef | undefined): boolean {
  return !!c && (c.placeOnce === true || c.sizing === "stretch");
}

export const CATEGORIES: CategoryDef[] = [
  { id: "tables", label: "שולחנות", group: "grp-seating", defaultLayer: "floor", icon: Table2, dims: "both", defaultHeightMm: 750, fields: [{ key: "seats", label: "כמות כסאות תקנית", suffix: "כסאות" }] },
  { id: "chairs", label: "כיסאות", group: "grp-seating", defaultLayer: "floor", icon: Armchair, dims: "box", fields: [] },
  // Lounge seating — a corner of sofas and armchairs round a low table, not a place laid for dinner.
  // Its seat field (U6) is what the studio's seating readout counts a sofa as — blank = the cushions
  // the plan draws on it (lib/catalog/sofa.ts). No `suffix`, so it multiplies nothing: a sofa is still
  // one sofa on the packing list and packs no chairs.
  { id: "sofas", label: "ספות", group: "grp-seating", defaultLayer: "floor", icon: Sofa, dims: "box", fields: [{ key: "seats", label: "מקומות ישיבה" }] },
  // A lounge's game table — billiards (2026-11-20, the user: "I want to be able to add a pool table"),
  // drawn as the table itself on the plan and in the room (lib/catalog/game-tables.ts). Furniture of
  // the hall pass, beside the sofas; never a dining table (no seats, no number, nothing dressed).
  { id: "game-tables", label: "שולחנות משחק", group: "grp-seating", defaultLayer: "floor", icon: Dices, dims: "box", defaultHeightMm: 790, fields: [] },
  { id: "tablecloths", label: "מפות", group: "grp-table-design", defaultLayer: "table", icon: Square, dims: "both", fields: [], anchor: "table", needsHeight: false },
  // A קאנט (bug round 2026-11-21 §7.1, lib/catalog/kant.ts): a band hung round a table's edge over
  // its cloth — worn WITH the cloth, never in its place (anchor "free": an item on the table), along
  // the sides it runs on, billed by their metres.
  { id: "table-edges", label: "קאנטים", group: "grp-table-design", defaultLayer: "table", icon: Square, dims: "both", fields: [], needsHeight: false, defaultPriceUnit: "m" },
  // The one category that defaults to consumable: a centrepiece is flowers far more often than it
  // is the vase they stand in, and a designer who stocks reusable pieces changes one field.
  { id: "centerpieces", label: "מרכזי שולחן", group: "grp-table-design", defaultLayer: "table", icon: Flower2, dims: "round", fields: [], defaultStock: "consumable" },
  // Flowers, bought by the stem and arranged into one piece. The stem count is a count-multiplier
  // like a chandelier's arms and behaves as one everywhere: the packing list prints "גבעולים ×
  // arrangements" and procurement orders that many (lib/suppliers/actions.ts). It is DERIVED when
  // the arrangement carries a flower spec (`flowers` — rows of flower × stems, lib/catalog/
  // flowers.ts) and typed only when it carries none. How many stems the supplier sells in a bunch
  // is a different question, and it stays where it lives — orderUnit.
  //
  // "פרחים" since 2026-11-13 (was "סידורי פרחים" under עיצוב שולחן; the id is kept — rows point at it):
  // the same row stands on a table, on the floor (a wall, an arch, a sleeve round a column) or hangs
  // (a cloud, a hoop), so the place is asked per row (`places`) and the department is its own.
  { id: "flower-arrangements", label: "פרחים", group: "grp-florals", defaultLayer: "table", icon: Sprout, dims: "round", fields: [{ key: "stems", label: "כמות גבעולים בסידור", suffix: "גבעולים" }], defaultStock: "consumable", defaultSpareRate: 10, flowers: true, places: true, aliases: ["סידורי פרחים"] },
  // The VESSEL — a vase, an urn, a footed bowl, a glass cylinder — as the studio stocks it: bought
  // once and set again at every event, so owned. Not a centrepiece: that is what is arranged in it,
  // used up and priced as a design, and a catalog that filed the 80cm gold vase there would count it
  // as consumed every time it went out.
  { id: "vases", label: "אגרטלים וכלים", group: "grp-table-design", defaultLayer: "table", icon: Amphora, dims: "round", fields: [] },
  // What a diner drinks from and eats off (the supplier gaps round 7 — דקור ליין's wine, martini and
  // highball glasses): a glass, a goblet, a plate, a charger. Drawn and built as a turned vessel (its
  // body is its silhouette, its glass the "זכוכית" group), placed on a table like any table item.
  // Since EVE-132 (2026-12-18) only the GLASSES: a place setting's other pieces have categories of
  // their own (below). The id is kept — renaming one breaks every catalog — and the old name files here.
  { id: "tableware", label: "כוסות", aliases: ["כלי שולחן וכוסות", "כלי שולחן"], group: "grp-table-design", defaultLayer: "table", icon: GlassWater, dims: "round", fields: [] },
  // THE PLACE SETTING (EVE-132, spec docs/superpowers/specs/2026-12-18-table-setting-design.md): what
  // stands in front of one chair, a category per kind of piece. A row of these dropped on a seated
  // table joins the table's setting (DesignTable.setting) and is laid at every seat. Cutlery says
  // WHICH piece by its picture style (fork / knife / spoon / dessert-spoon) — categoryFields are
  // count multipliers only.
  { id: "plates", label: "צלחות ותחתיות", group: "grp-table-design", defaultLayer: "table", icon: Disc, dims: "round", fields: [] },
  { id: "cutlery", label: "סכו״ם", aliases: ["סכום", "סכו\"ם"], group: "grp-table-design", defaultLayer: "table", icon: Utensils, dims: "box", fields: [] },
  { id: "napkins", label: "מפיות", group: "grp-table-design", defaultLayer: "table", icon: Square, dims: "box", fields: [], needsHeight: false, usualSize: { widthMm: 120, depthMm: 200, heightMm: 20 }, defaultStock: "consumable" },
  { id: "napkin-rings", label: "חבקים", aliases: ["חבקי מפית"], group: "grp-table-design", defaultLayer: "table", icon: Circle, dims: "round", fields: [] },
  { id: "menus", label: "תפריטים וכרטיסי שם", aliases: ["תפריטים", "כרטיסי שם"], group: "grp-table-design", defaultLayer: "table", icon: ScrollText, dims: "box", fields: [], defaultStock: "consumable" },
  { id: "placemats", label: "פלייסמטים", aliases: ["פלייסמט"], group: "grp-table-design", defaultLayer: "table", icon: RectangleHorizontal, dims: "both", fields: [], needsHeight: false },
  // A SAVED place setting: its pieces and where each stands are its recipe (MapAppearance.setting);
  // worn by a table as a copy. Never a piece itself.
  { id: "place-settings", label: "סטי כלי שולחן", group: "grp-table-design", defaultLayer: "table", icon: LayoutGrid, dims: "box", fields: [], needsHeight: false },
  // One flower, as the florist sells it: a cut stem, a sprig of greenery, a dried plume. The size
  // is the HEAD seen from above (what the plan draws — lib/catalog/flower-kinds.ts knows the
  // usual one per kind), the height the stem's length, neither required. Consumable, and what an
  // arrangement's spec rows are made of; a supplier organisation publishes these on the
  // marketplace. SUPPLIER ONLY: a studio has no stem rows of its own (its פרחים are its סידורי
  // פרחים) — a copy made before 2026-11-07 keeps its category and still draws as a single head.
  { id: "flowers", label: "פרחי קטיף", group: "grp-flowers", defaultLayer: "table", icon: Flower, dims: "round", fields: [], needsHeight: false, defaultStock: "consumable", defaultSpareRate: 10, supplierOnly: true },
  { id: "greenery", label: "ירק וענפים", group: "grp-flowers", defaultLayer: "table", icon: Leaf, dims: "round", fields: [], needsHeight: false, defaultStock: "consumable", defaultSpareRate: 10, supplierOnly: true },
  { id: "dried-flowers", label: "פרחים יבשים", group: "grp-flowers", defaultLayer: "table", icon: Wheat, dims: "round", fields: [], needsHeight: false, defaultStock: "consumable", defaultSpareRate: 10, supplierOnly: true },
  // A new chandelier starts at the height its 3D is built at when it has none (CHANDELIER_H_MM), so
  // חזית opens on a silhouette to drag instead of a box 0 high (EVE-121).
  { id: "chandeliers", label: "שנדליירים", group: "grp-ceiling-design", defaultLayer: "ceiling", icon: Lightbulb, dims: "round", oblong: true, defaultHeightMm: CHANDELIER_H_MM, fields: [{ key: "arms", label: "כמות קנים", suffix: "נרות" }] },
  // Cloth in the air (spec 2026-11-07 §6.3/§6.4, lib/studio/ceiling-cloth.ts): a SAIL tied at three or
  // four corners — a wall, a corner of a thing, a post of its own — billed by the square metre of its
  // polygon; a CEILING DRAPE swagged from A to B, or laid over an area as parallel swags, billed by
  // the metre of its runs. Each hangs on its own rail kinds only (`rails`) and is drawn to fit, so
  // `sizing: "stretch"` and no height of its own to ask — its heights are its rail's. `anchor: "wall"`
  // is the curtains' "this hangs on a rail" to every reader that sorts drapes from objects.
  { id: "sails", label: "מפרשים", group: "grp-ceiling-design", defaultLayer: "ceiling", icon: Sailboat, dims: "box", fields: [], anchor: "wall", sizing: "stretch", needsHeight: false, rails: ["sail"], defaultPriceUnit: "m2", builtIn: true },
  { id: "ceiling-drapes", label: "בדי תקרה", group: "grp-ceiling-design", defaultLayer: "ceiling", icon: Waves, dims: "box", fields: [], anchor: "wall", sizing: "stretch", needsHeight: false, rails: ["run", "canopy", "star"], defaultPriceUnit: "m", builtIn: true },
  { id: "candlesticks", label: "פמוטים", group: "grp-table-design", defaultLayer: "table", icon: Flame, dims: "box", fields: [{ key: "arms", label: "כמות קנים", suffix: "נרות" }] },
  // Table lamps — a turned base under a linen shade, set along a knights table like candlesticks.
  // Not a candlestick: nothing burns and nothing is packed per arm, so no count-multiplier.
  { id: "lamps", label: "מנורות", aliases: ["מנורות ואהילים"], group: "grp-table-design", defaultLayer: "table", icon: Lamp, dims: "round", oblong: true, fields: [] },
  { id: "rugs", label: "שטיחים", group: "grp-accessories", defaultLayer: "floor", icon: Frame, dims: "box", fields: [], sizing: "stretch", needsHeight: false, defaultPriceUnit: "m2" },
  // A dance floor (רחבת ריקודים — the built-in kit, spec 2026-11-07 §2): laid, stretched, rounded at
  // its corners and stacked exactly as a rug is (a stretch floor row is the canvas's CarpetNode), drawn
  // as its panels (lib/catalog/dance-floor.ts), billed by the square metre of its real outline.
  { id: "dance-floors", label: "רחבות ריקודים", group: "grp-accessories", defaultLayer: "floor", icon: Grid3x3, dims: "box", fields: [], sizing: "stretch", needsHeight: false, defaultPriceUnit: "m2", builtIn: true },
  { id: "stages", label: "במות", group: "grp-stages", defaultLayer: "floor", icon: Boxes, dims: "box", fields: [], placeOnce: true },
  // The loose modules a stage is built from — a 244×122 sheet, the 244×80/60/40 strips that finish a row's depth.
  // The stage-fill tool (lib/studio/stage-fill.ts) builds from these AND from the studio's own
  // platforms in "stages": a studio that owns a 400×300 builds a 7×4 from it and a few decks.
  { id: "stage-decks", label: "פלטות במה", group: "grp-stages", defaultLayer: "floor", icon: Grid2x2, dims: "box", fields: [] },
  // What a stage needs besides its decks, counted off the stage itself (lib/design-document/stage.ts)
  // rather than placed by hand: a flight of STAIRS per opening the designer put on the plan, and the
  // SKIRT that hides the legs along every open side — measured, so a skirt is usually priced למטר.
  { id: "stage-stairs", label: "מדרגות במה", group: "grp-stages", defaultLayer: "floor", icon: Footprints, dims: "box", fields: [], builtIn: true },
  { id: "stage-skirts", label: "חצאיות במה", group: "grp-stages", defaultLayer: "floor", icon: PanelBottom, dims: "box", fields: [], builtIn: true },
  // The other two ways an open stage edge is finished (StageEdgeKind): a banquette people sit on
  // along the outside of the edge, and a barrier on it. Both counted by the metre off the stage.
  //
  // A banquette also stands FREE on the floor (Placement.bench, lib/design-document/bench.ts): a run
  // of chairs along its back with its top as their table, or a sofa sat on facing the room, numbered
  // like a table. No count-multiplier field, deliberately — its chairs come from the PLAN (how long
  // it was stretched to, which sides are laid), never from a number typed on the row. Table height,
  // and stretched along its length by default: 60cm to 12m in 10cm steps, its depth fixed.
  {
    id: "stage-benches",
    label: "בנקטים",
    group: "grp-stages",
    defaultLayer: "floor",
    icon: RectangleHorizontal,
    dims: "box",
    fields: [],
    defaultHeightMm: 750,
    // …and its depth in 5cm: seat-deep (45) on its own, table-deep (60) once chairs sit at it
    // (lib/design-document/bench.ts BENCH_TABLE_DEPTH_MM), or whatever the crew's modules make.
    defaultResize: { stepMm: 100, width: { minMm: 600, maxMm: 12000 }, depth: { minMm: 300, maxMm: 1500, stepMm: 50 } },
    builtIn: true,
  },
  { id: "stage-barriers", label: "מחסומי במה", group: "grp-stages", defaultLayer: "floor", icon: Fence, dims: "box", fields: [], builtIn: true },
  // A wall standing on a stage edge (a flower wall, a draped frame) by the metre; a ramp by the ramp;
  // and what covers the deck (carpet, dance floor) by the square metre of stage.
  { id: "stage-backdrops", label: "קירות רקע לבמה", group: "grp-stages", defaultLayer: "floor", icon: PanelTop, dims: "box", fields: [], builtIn: true },
  { id: "stage-ramps", label: "רמפות נגישות", group: "grp-stages", defaultLayer: "floor", icon: Accessibility, dims: "box", fields: [], builtIn: true },
  { id: "stage-surfaces", label: "משטחי במה", group: "grp-stages", defaultLayer: "floor", icon: Layers2, dims: "box", fields: [], needsHeight: false, builtIn: true },
  { id: "bars", label: "ברים", group: "grp-bars", defaultLayer: "floor", icon: Wine, dims: "both", fields: [] },
  { id: "chuppahs", label: "חופות", group: "grp-chuppahs", defaultLayer: "floor", icon: Tent, dims: "both", fields: [], placeOnce: true },
  // A hired PERGOLA (lib/venues/pergola.ts — the venue's own is a feature of the same definition):
  // posts at its corners, beams along its sides, a roof of slats, a deck, a cloth or nothing — the
  // roof is the row's drawing style (SYMBOL_STYLES.pergola), the post its `postMm` (mm; no suffix,
  // so it multiplies nothing on the packing list). Beside the חופות it stands in for. Laid to the
  // size the event needs by its handles (defaultResize, not `sizing: "stretch"`: a stretch row is
  // drawn and stacked as a rug and kept out of the clearance check) — and stretched, it keeps its
  // post and slat spacing in millimetres, only gaining slats.
  { id: "pergolas", label: "פרגולות", group: "grp-chuppahs", defaultLayer: "floor", icon: Columns3, dims: "box", fields: [{ key: "postMm", label: "עובי עמוד (מ״מ)" }], defaultHeightMm: 2600, defaultResize: { stepMm: 100, width: { minMm: 1500, maxMm: 20000 }, depth: { minMm: 1500, maxMm: 20000 } }, builtIn: true },
  // AN AISLE (שדרה — lib/catalog/aisle.ts; 2026-11-13, the user: "need to add new category שדרה"): the
  // walk to the chuppah as ONE row and one placement — a rectangle stretched to the length the event
  // needs (defaultResize: its length, and its width across), lined down both sides with a PIECE of the
  // same catalog (`categoryFields.piece`: a flower box, a column, a lantern) at a step, a runner down
  // the middle. The pieces are derived on every read and counted, quoted and ordered as N of their own
  // row; the aisle has no height of its own to ask (its pieces' is theirs). Beside the חופות it leads to.
  { id: "aisles", label: "שדרות", group: "grp-chuppahs", defaultLayer: "floor", icon: Route, dims: "box", fields: [], needsHeight: false, placeOnce: true, defaultResize: { stepMm: 100, width: { minMm: 1000, maxMm: 60000 }, depth: { minMm: 800, maxMm: 15000 } } },
  { id: "curtains", label: "ווילונות", group: "grp-accessories", defaultLayer: "ceiling", icon: Blinds, dims: "box", fields: [], anchor: "wall", sizing: "stretch", rails: ["wall", "side", "rod"], defaultPriceUnit: "m" },
  // The ROD a curtain on a free-standing rod hangs from (spec 2026-11-07 §6.2), billed by the metre
  // off the curtain itself (MeasureContext.rodOf — the studio's first row here), as a stage's skirt
  // is off the stage. Since 2026-11-13 it is PLACED on its own too (the user: "the curtain cannot be
  // placed on the new מוט וילון"): dropped, it is a BARE ROD — a placement on a `rod` rail with no
  // cloth (lib/studio/rail.ts isRodRow), billed by its own metres — and a curtain let go on it is hung
  // there (curtainDrop "adopt": the rod's placement becomes the curtain's, its rod kept). It rides the
  // drapes' pipeline (`anchor: "wall"`), on a rod alone; not `sizing: "stretch"`, so the drawer still
  // asks its size: the row's width is the length a new rod is laid at, its depth the rod's thickness.
  { id: "curtain-rods", label: "מוטות וילון", group: "grp-accessories", defaultLayer: "ceiling", icon: Minus, dims: "box", fields: [], needsHeight: false, builtIn: true, anchor: "wall", rails: ["rod"] },
  // A line of LIGHT on a rail (spec 2026-11-07 §7.1, lib/venues/led.ts): along a wall at a height,
  // along a side of a stage, a bar or a building, or a free run between two points. It hangs on a
  // rail exactly as a drape does (`anchor: "wall"` sorts it with the drapes for every reader that
  // asks "is this a thing on a rail"), is billed by the metre of its lines like one, and draws as a
  // line of its shade's colour with a glow — never as cloth. No height of its own: the rail says it.
  { id: "led-strips", label: "פסי לד", group: "grp-accessories", defaultLayer: "ceiling", icon: Zap, dims: "box", fields: [], anchor: "wall", sizing: "stretch", needsHeight: false, rails: ["wall", "side", "run"], defaultPriceUnit: "m", builtIn: true },
  // An LED wall (§7.2): a free floor item like a stage backdrop — a 4 × 0.1 × 2.5 panel standing on a
  // stage or the floor, its FRONT the +y face that lights. Counted per unit.
  { id: "led-screens", label: "מסכי לד", group: "grp-accessories", defaultLayer: "floor", icon: Monitor, dims: "box", fields: [], builtIn: true },
  // A BACKDROP (קיר רקע — Backdrops S2): a wall of panels, an arch, a wave standing behind a
  // chuppah, a stage or a photo corner, drawn from the FRONT (`front`: the first shape is a face 2.4m
  // high and FRONT_THICK_MM thick) and priced per unit. Not the stage's backdrop EDGE (stage-backdrops,
  // a built-in counted by the metre off the stage): this one is a row a studio makes as many of as it
  // stocks, placed and dressed like any floor piece.
  { id: "backdrops", label: "קירות רקע", group: "grp-scenery", defaultLayer: "floor", icon: GalleryVerticalEnd, dims: "box", fields: [], defaultHeightMm: 2400, front: true },
  { id: "arches", label: "קשתות", group: "grp-accessories", defaultLayer: "floor", icon: Rainbow, dims: "box", fields: [] },
  // A gate — two columns joined overhead by a lintel (a square entrance) or an arch (a round one),
  // set where the guests come in or at the head of the aisle. Not an arch: an arch is a dressed
  // frame, a gate is built — and the plan has to show the passage between its columns.
  { id: "gates", label: "שערים", group: "grp-accessories", defaultLayer: "floor", icon: DoorOpen, dims: "box", fields: [] },
  // Columns and pillars — a Roman column, a display plinth, a pedestal a bust stands on.
  { id: "columns", label: "עמודים", group: "grp-accessories", defaultLayer: "floor", icon: Milestone, dims: "round", fields: [] },
  // Water features: a fountain is round far more often than not.
  { id: "fountains", label: "מזרקות", group: "grp-accessories", defaultLayer: "floor", icon: Droplets, dims: "round", fields: [] },
  // Trees and standing greenery — an artificial blossom tree, an olive in a planter. Measured by its
  // CANOPY, because that is what the plan has to keep clear of tables and what the client sees.
  { id: "trees", label: "עצים וצמחייה", group: "grp-accessories", defaultLayer: "floor", icon: TreeDeciduous, dims: "round", fields: [] },
  // The long tail. "אחר" is the box for the thing the catalog has no name for yet — a prop, a sign,
  // a sculpture, a photo booth — so it is drawn on the plan at its measured size and counted on the
  // packing list rather than left off both for want of a category. Both shapes, because it is
  // whatever it is.
  { id: "other", label: "אחר", group: "grp-accessories", defaultLayer: "floor", icon: Shapes, dims: "both", fields: [] },
  // A composite (Product.composition): never placed itself — placing one pastes its parts — so it
  // has no height, no price of its own and nothing that multiplies.
  { id: "composites", label: "פריטים מורכבים", group: "grp-composites", defaultLayer: "floor", icon: Combine, dims: "box", fields: [], needsHeight: false },
];

export const CATEGORY_BY_ID: Record<string, CategoryDef> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
);

/** A RUNNER — a strip of fabric laid along a table, over its cloth — is filed with the cloths
 *  (מפות), but it is not the table's cloth: a table wears one cloth AND a runner on top of it. Told
 *  apart by its shape, which no cloth has: a strip, at most 70cm wide and at least two and a half
 *  times as long (an organza runner is 300×40; the narrowest cloth is the table's own width plus its
 *  drop). A row with no measurements is read by its name. Derived rather than a category of its own,
 *  so the runners already in a catalog are runners without anyone moving them. */
export function isRunner(p: { category: string; name: string; dimensions: { widthMm?: number; depthMm?: number } }): boolean {
  if (p.category !== "tablecloths") return false;
  const { widthMm: w, depthMm: d } = p.dimensions;
  if (w && d) return Math.min(w, d) <= 700 && Math.max(w, d) >= 2.5 * Math.min(w, d);
  return /ראנר|רנר|runner/i.test(p.name);
}

/** Where a product sits on the plan — its category's anchor, except that a runner is not the table's
 *  cover but an item laid ON the table, so it is "free" (an item on the table's top, like a
 *  centrepiece) and never replaces or is replaced by the cloth. */
export function anchorOf(p: { category: string; name: string; dimensions: { widthMm?: number; depthMm?: number } }): Anchor {
  if (isRunner(p)) return "free";
  return CATEGORY_BY_ID[p.category]?.anchor ?? "free";
}

// The meeting draws the room in two passes (lib/meeting/steps.ts), and each one wants a different
// half of the catalog on the rail: first the furniture that decides where people sit and look, then
// the design that goes on top of it. Departments, not fine categories — the split is about what the
// designer is thinking about, and it stays coarse enough to hold new categories without edits here.
//
// Chuppahs sit in the design pass on purpose: it is the object the client picked out of the gallery
// a moment earlier, not a piece of furniture the seating plan works around.
//
// Composites are in both: a dressed head table is the hall pass's table and the design pass's
// dressing at once, and placing one never leaves a composite row on the plan to be filtered by pass.
export const HALL_PASS_GROUPS: CategoryGroupId[] = ["grp-seating", "grp-stages", "grp-bars", "grp-composites"];
/** Categories that belong to the HALL pass though their department does not: a rug is laid under
 *  the tables when the room is set out, not when it is dressed (2026-10-31, the user: "a rug is not
 *  a design — it's related to the table sketch"). Offered in the hall pass's rail, drawn on its
 *  canvas, and taken off the design pass's rail. */
export const HALL_PASS_CATEGORIES: string[] = ["rugs", "dance-floors"];

/** The categories a stage may be built from: what the stage tool, and draw_stage, lay. */
export const STAGE_PIECE_CATEGORIES: readonly string[] = ["stages", "stage-decks"];

/** Is a row of this category one of `pass`'s — in its rail, on its canvas? An unknown category is
 *  shown rather than guessed away. */
export function categoryInPass(category: string | undefined, pass: "hall" | "design"): boolean {
  const def = category ? CATEGORY_BY_ID[category] : undefined;
  if (!def) return true;
  const listed = HALL_PASS_CATEGORIES.includes(def.id);
  return pass === "hall" ? listed || HALL_PASS_GROUPS.includes(def.group) : !listed && DESIGN_PASS_GROUPS.includes(def.group);
}

/** The departments a pass's rail lets the designer narrow to: the pass's own, and — for the hall —
 *  the department each of its extra categories is filed under. */
export function passGroups(pass: "hall" | "design"): CategoryGroupId[] {
  if (pass === "design") return DESIGN_PASS_GROUPS;
  const extra = HALL_PASS_CATEGORIES.map((id) => CATEGORY_BY_ID[id]?.group).filter((g): g is CategoryGroupId => !!g);
  return [...HALL_PASS_GROUPS, ...extra.filter((g) => !HALL_PASS_GROUPS.includes(g))];
}
export const DESIGN_PASS_GROUPS: CategoryGroupId[] = [
  "grp-florals",
  "grp-table-design",
  "grp-ceiling-design",
  "grp-chuppahs",
  "grp-flowers",
  "grp-scenery",
  "grp-accessories",
  "grp-composites",
];

export const LAYERS: { id: Layer; label: string }[] = [
  { id: "table", label: "שולחן" },
  { id: "floor", label: "רצפה" },
  { id: "ceiling", label: "תקרה" },
];

export const LAYER_LABEL: Record<Layer, string> = {
  table: "שולחן",
  floor: "רצפה",
  ceiling: "תקרה",
};

/** The three places a row of a `places` category may stand, in the words the picker and the form
 *  ask them in: `label` answers "איפה זה עומד?", `kinds` says what is usually made there. */
export const PLACES: readonly { layer: Layer; label: string; kinds: string }[] = [
  { layer: "table", label: "על שולחן", kinds: "סידור · מרכז · ראנר" },
  { layer: "floor", label: "על הרצפה", kinds: "קיר · קשת · עמוד · מיצב" },
  { layer: "ceiling", label: "תלוי מהתקרה", kinds: "תקרה · ענן · חישוק" },
];

/** A lamp this tall stands on the FLOOR: the category's own place is the table, and a floor lamp there
 *  could only be dropped on one. Read off the row's height wherever a row is read, so the lamps already
 *  in a catalog stand where they stand in the room without anyone re-filing them. */
export const FLOOR_LAMP_MM = 1200;
export const standingLayer = (category: string, layer: Layer, heightMm: number): Layer => (category === "lamps" && layer === "table" && heightMm >= FLOOR_LAMP_MM ? "floor" : layer);

/** The categories a place setting is made of (EVE-132), in the order the rail lists them. */
export const SETTING_PIECE_CATEGORIES: readonly string[] = ["plates", "tableware", "cutlery", "napkins", "napkin-rings", "menus", "placemats"];

/** Is a row of this category a piece of a place setting — laid at every seat when dropped on a seated table? */
export function isSettingPiece(categoryId: string | undefined): boolean {
  return !!categoryId && SETTING_PIECE_CATEGORIES.includes(categoryId);
}

/** Does a NEW piece of this category start "של האולם" — drawn, never packed or quoted? What a hall
 *  brings to its own tables (plates, glasses, cutlery); the studio brings the rest (DECIDE 9 — the
 *  user: "mostly it will be the venue's"). */
export function venueByDefault(categoryId: string): boolean {
  return categoryId === "plates" || categoryId === "tableware" || categoryId === "cutlery";
}

/** Does `text` name this category — by its label or a name it went by before? */
export function categoryNamed(c: { label: string; aliases?: readonly string[] }, text: string): boolean {
  return c.label.includes(text) || !!c.aliases?.some((a) => a.includes(text));
}

/** The studio's style vocabulary — what the drawer offers when tagging a product, and what the
 *  catalog and the studio rail filter by.
 *
 *  It lives here, with the rest of the taxonomy, because it is not sample data: it survived the
 *  catalog's move to Postgres untouched, and the products that carry these tags are real rows now.
 *  It sat in the seed file only because that is where it was first written. */
export const STYLE_TAGS = ["קלאסי", "מודרני", "טרופי", "שחור-לבן", "כפרי", "זוהר", "רומנטי"];

/** The list above is a STARTING vocabulary, not the whole of it: the product drawer lets a designer
 *  type a tag of their own, so every surface that offers tags reads them off the catalog it is
 *  showing rather than off the constant — otherwise a tag exists on a product that nothing can
 *  filter by. Order is stable: the built-ins first, the studio's own after them. */
export const styleTagsOf = (products: readonly { styleTags: string[] }[]): string[] => [
  ...new Set([...STYLE_TAGS, ...products.flatMap((p) => p.styleTags)]),
];
