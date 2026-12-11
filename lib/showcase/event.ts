// The invented event the landing page's film is shot in (spec docs/superpowers/specs/2026-12-11-
// landing-dive-design.md §1): a 30×18 m hall, fifteen round tables of ten, a dance floor in the
// middle, a chuppah at the far short wall, a bar along a long one, chandeliers over the dance floor
// and over every third table. It is ONE design document the film DRESSES by taking placements away:
// the same drawing is the bare room, the sketch's tables, and the finished hall (`showcaseInput`).
//
// It is not a venue: no name, no real address — an invented name may be someone's real hall, so the
// caption says only "אולם 30×18". Products carry the client's price alone (`unitPrice`), like every
// fixture; nothing of the studio's cost, supplier or order is named here, and the scene reads none.
import type { Product } from "@/lib/catalog/types";
import { primeCatalog } from "@/lib/catalog/storage";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import type { Mood, SceneInput } from "@/lib/scene/types";
import { DEFAULT_SETTINGS } from "@/lib/scene/types";
import { arrangedStructure } from "@/lib/design-document/features";
import { eventPlan } from "@/lib/events/plan";
import { NEW_COLUMN, type StructureEntrance, type StructureFeature, type VenueStructure, type Wall } from "@/lib/venues/structure";
import type { VenueGeometry } from "@/lib/venues/types";
import type { Zone } from "@/lib/venues/zone";

export const SHOWCASE_CEILING_MM = 4500;
export const SHOWCASE_BOUNDS = { minX: 0, minY: 0, maxX: 30000, maxY: 18000 } as const;

const HALL_W = SHOWCASE_BOUNDS.maxX;
const HALL_D = SHOWCASE_BOUNDS.maxY;
const VENUE_ID = "showcase-venue";
const ZONE_ID = "showcase-hall";

export interface ShowcaseState {
  /** 0..1 — the share of `DRESS_ORDER` that is dressed (a cloth, flowers, a candle piece and its chairs). */
  dressed: number;
  /** 0..SHOWCASE_CEILING_MM — how high the walls and columns stand; the ceiling's height means "as a real hall". */
  wallsMm: number;
  mood: Mood;
}

// --- the catalog ---------------------------------------------------------------------------------

// The dressing (Task 4b): a warm, light evening wedding — a light stone floor, ivory curtains on
// every wall, gold chiavari chairs, ivory linen with a gold hem, centrepieces with height (a tall
// arrangement on a gold stand on every other table, a low one beside a candelabrum on the rest), a
// white gloss dance floor, a flowered chuppah on an ivory rug, and a runner lined with lanterns from
// the dance floor to the chuppah. Every piece is a catalog row the app already draws.
const GOLD = "#c9a24a";
const IVORY = "#f3ede2";
const BLUSH = "#ecc9cf";

export const SHOWCASE_PRODUCTS: Product[] = [
  { id: "sc-table-round", name: "שולחן עגול 180", category: "tables", layer: "floor", dimensions: { diameterMm: 1800, heightMm: 750 }, categoryFields: { seats: 10 }, styleTags: [], variants: [], unitPrice: 180 },
  { id: "sc-chair", name: "כיסא קיאווארי", category: "chairs", layer: "floor", dimensions: { widthMm: 420, depthMm: 460, heightMm: 920 }, categoryFields: {}, styleTags: [], appearance: { shape: "rect", content: "none", symbolStyle: "chiavari", material: "metal", chair: { cushion: "seat" } }, variants: [{ id: "v-sc-chair-gold", name: "זהב", swatch: GOLD }], unitPrice: 25 },
  { id: "sc-cloth", name: "מפה עגולה", category: "tablecloths", layer: "table", dimensions: { diameterMm: 3000, heightMm: 0 }, categoryFields: {}, styleTags: [], appearance: { shape: "circle", content: "none", border: { widthMm: 50, colour: GOLD } }, variants: [{ id: "v-sc-cloth-ivory", name: "שנהב", swatch: IVORY }], unitPrice: 45 },
  { id: "sc-stand", name: "אגרטל חצוצרה זהב", category: "vases", layer: "table", dimensions: { diameterMm: 240, heightMm: 600 }, categoryFields: {}, styleTags: [], appearance: { shape: "circle", content: "none", symbolStyle: "trumpet", material: "metal" }, variants: [{ id: "v-sc-stand-gold", name: "זהב", swatch: GOLD }], unitPrice: 60 },
  {
    id: "sc-arrangement",
    name: "סידור ורדים נמוך",
    category: "flower-arrangements",
    layer: "table",
    dimensions: { diameterMm: 500, heightMm: 320 },
    categoryFields: { stems: 45 },
    flowers: [
      { id: "l1", name: "ורד", qty: 20, kind: "rose" },
      { id: "l3", name: "ורד לבן", qty: 10, kind: "rose", colour: "#f8f4ee" },
      { id: "l2", name: "אקליפטוס", qty: 15, kind: "euca" },
    ],
    styleTags: [],
    variants: [{ id: "v-sc-arr-blush", name: "ורוד", swatch: BLUSH }],
    unitPrice: 320,
  },
  {
    id: "sc-arrangement-tall",
    name: "סידור ורדים על מעמד",
    category: "flower-arrangements",
    layer: "table",
    dimensions: { diameterMm: 750, heightMm: 450 },
    categoryFields: { stems: 70, vessel: "v-sc-stand-gold" },
    flowers: [
      { id: "l1", name: "ורד", qty: 30, kind: "rose" },
      { id: "l3", name: "ורד לבן", qty: 15, kind: "rose", colour: "#f8f4ee" },
      { id: "l2", name: "אקליפטוס", qty: 25, kind: "euca" },
    ],
    styleTags: [],
    variants: [{ id: "v-sc-arr-tall-blush", name: "ורוד", swatch: BLUSH }],
    unitPrice: 680,
  },
  { id: "sc-candles", name: "פמוט 5 קנים", category: "candlesticks", layer: "table", dimensions: { widthMm: 300, depthMm: 300, heightMm: 600 }, categoryFields: { arms: 5 }, styleTags: [], appearance: { shape: "circle", content: "none", symbolStyle: "ring" }, variants: [{ id: "v-sc-candle-gold", name: "זהב", swatch: GOLD }], unitPrice: 90 },
  { id: "sc-votives", name: "צילינדרים", category: "candlesticks", layer: "table", dimensions: { widthMm: 400, depthMm: 400, heightMm: 200 }, categoryFields: { arms: 7 }, styleTags: [], appearance: { shape: "circle", content: "none", symbolStyle: "cluster" }, variants: [], unitPrice: 40 },
  { id: "sc-lantern", name: "פנס", category: "candlesticks", layer: "floor", dimensions: { widthMm: 300, depthMm: 300, heightMm: 650 }, categoryFields: { arms: 1 }, styleTags: [], appearance: { shape: "rect", content: "none", symbolStyle: "lantern" }, variants: [{ id: "v-sc-lantern-gold", name: "זהב", swatch: GOLD }], unitPrice: 70 },
  { id: "sc-aisle", name: "שדרת פנסים", category: "aisles", layer: "floor", dimensions: { widthMm: 6400, depthMm: 2400, heightMm: 0 }, categoryFields: { piece: "v-sc-lantern-gold" }, styleTags: [], appearance: { shape: "rect", content: "none", aisle: { pitchMm: 1600, runner: { colour: "#fbf8f2" } } }, variants: [], unitPrice: 400 },
  { id: "sc-dance-floor", name: "רחבת ריקודים", category: "dance-floors", layer: "floor", dimensions: { widthMm: 6000, depthMm: 6000, heightMm: 20 }, categoryFields: {}, styleTags: [], priceUnit: "m2", variants: [{ id: "v-sc-dance-white", name: "לבן מבריק", swatch: "#f6f4f0" }], unitPrice: 85 },
  {
    id: "sc-chuppah",
    name: "חופה",
    category: "chuppahs",
    layer: "floor",
    dimensions: { widthMm: 3000, depthMm: 3000, heightMm: 2800 },
    categoryFields: {},
    styleTags: [],
    appearance: { shape: "rect", content: "none", symbolStyle: "canopy", chuppah: { finish: "gold", roof: "sheer", flowers: "corners", bloom: BLUSH, meadow: true, drapes: true } },
    variants: [{ id: "v-sc-chuppah-cream", name: "שמנת", swatch: "#fbf7f1" }],
    unitPrice: 4200,
  },
  { id: "sc-rug", name: "שטיח", category: "rugs", layer: "floor", dimensions: { widthMm: 3000, depthMm: 2000, heightMm: 0 }, categoryFields: {}, styleTags: [], appearance: { shape: "rect", content: "none", border: { widthMm: 90, colour: GOLD, inner: { widthMm: 30, gapMm: 70, colour: GOLD }, fringe: false } }, variants: [{ id: "v-sc-rug-ivory", name: "שנהב", swatch: "#f1ebe0" }], unitPrice: 600 },
  { id: "sc-bar", name: "בר ישר 300", category: "bars", layer: "floor", dimensions: { widthMm: 3000, depthMm: 600, heightMm: 1100 }, categoryFields: {}, styleTags: [], appearance: { shape: "rect", content: "none", texture: "marble" }, variants: [], unitPrice: 1500 },
  { id: "sc-curtain", name: "וילון", category: "curtains", layer: "ceiling", dimensions: { widthMm: 4000, depthMm: 220, heightMm: 4500 }, categoryFields: {}, styleTags: [], appearance: { shape: "rect", content: "none", symbolStyle: "swag" }, variants: [{ id: "v-sc-curtain-ivory", name: "שנהב", swatch: "#f5efe4" }], unitPrice: 60 },
  { id: "sc-chandelier", name: "נברשת", category: "chandeliers", layer: "ceiling", dimensions: { diameterMm: 1200, heightMm: 600 }, categoryFields: { arms: 8, hangHeightMm: 3200 }, styleTags: [], variants: [{ id: "v-chand-sc-gold", name: "זהב", swatch: GOLD }], unitPrice: 650 },
];

// --- the room ------------------------------------------------------------------------------------

/** Walls and doors are written whole; `wallsMm` is laid over them per state (see `showcaseInput`). */
export const SHOWCASE_STRUCTURE: VenueStructure = (() => {
  const nodes = [
    { id: "n1", x: 0, y: 0 },
    { id: "n2", x: HALL_W, y: 0 },
    { id: "n3", x: HALL_W, y: HALL_D },
    { id: "n4", x: 0, y: HALL_D },
  ];
  const walls: Wall[] = [
    { id: "w-north", a: "n1", b: "n2", kind: "wall" },
    { id: "w-east", a: "n2", b: "n3", kind: "wall" },
    { id: "w-south", a: "n3", b: "n4", kind: "wall" },
    { id: "w-west", a: "n4", b: "n1", kind: "wall" },
  ];
  // Two double doors in the south wall; its a→b runs east to west, so the distance is from the east corner.
  const entrances: StructureEntrance[] = [
    { id: "d1", wallId: "w-south", distanceMm: 10500, widthMm: 2400, swingInward: true, doubleDoor: true },
    { id: "d2", wallId: "w-south", distanceMm: 19500, widthMm: 2400, swingInward: true, doubleDoor: true },
  ];
  // Six columns, three along each long wall; the bar takes the north wall between the first two.
  const features: StructureFeature[] = [];
  for (const [side, y] of [["n", 600], ["s", HALL_D - 600]] as const) {
    for (const x of [7500, 15000, 22500]) {
      features.push({ id: `f-col-${side}-${x}`, kind: "column", label: "עמוד", x, y, widthMm: 600, depthMm: 600, heightMm: SHOWCASE_CEILING_MM, shape: "rect", rotationDeg: 0, column: { ...NEW_COLUMN } });
    }
  }
  return { nodes, walls, entrances, features };
})();

export const SHOWCASE_ZONES: Zone[] = [
  { id: ZONE_ID, venueId: VENUE_ID, name: "האולם", kind: "hall", source: { type: "face", anchor: { x: HALL_W / 2, y: HALL_D / 2 } }, ceilingHeightMm: SHOWCASE_CEILING_MM, surface: "tile", style: { fill: "#bfb5a6" }, createdAt: 0 },
];

// --- the drawing ---------------------------------------------------------------------------------

const CHUPPAH = { x: 28000, y: 9000 };
// Twelve tables in three columns left of the dance floor, three right of it — none on the line
// y = 9000 from the dance floor to the chuppah, which the film's last push walks (an aisle, checked).
const TABLE_AT: { x: number; y: number }[] = [
  ...[2800, 5800, 8800].flatMap((x) => [4000, 7500, 11000, 14500].map((y) => ({ x, y }))),
  { x: 22500, y: 4500 },
  { x: 22500, y: 13500 },
  { x: 26700, y: 14000 },
];

const tables: DesignTable[] = TABLE_AT.map((at, i) => ({
  id: `t${i + 1}`,
  type: "round",
  number: i + 1,
  position: at,
  rotation: 0,
  diameterMm: 1800,
  seats: 10,
  variantId: "sc-table-round",
  chairVariantId: "v-sc-chair-gold",
}));

/** The tables in the order phase 2 dresses them: the farthest from the chuppah first, the nearest last. */
export const DRESS_ORDER: string[] = [...tables]
  .sort((a, b) => Math.hypot(b.position.x - CHUPPAH.x, b.position.y - CHUPPAH.y) - Math.hypot(a.position.x - CHUPPAH.x, a.position.y - CHUPPAH.y) || a.number - b.number)
  .map((t) => t.id);

const piece = (id: string, variantId: string, extra: Partial<Placement>): Placement => ({ id, variantId, layer: "floor", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, ...extra });

/** Every table: the ivory cloth, a ring of votives and one arrangement — a tall one on its gold
 *  stand on every other table, a low one beside a gold candelabrum on the rest, so the room has
 *  height and rhythm. Each table is one arrangement either way (SHOWCASE_COUNTS). */
const tall = (t: DesignTable) => t.number % 2 === 1;
const onTable = (t: DesignTable): Placement[] => [
  piece(`p-cloth-${t.id}`, "v-sc-cloth-ivory", { layer: "table", tableId: t.id }),
  piece(`p-arr-${t.id}`, tall(t) ? "v-sc-arr-tall-blush" : "v-sc-arr-blush", { layer: "table", tableId: t.id }),
  tall(t) ? piece(`p-votive-${t.id}`, "sc-votives", { layer: "table", tableId: t.id }) : piece(`p-candle-${t.id}`, "v-sc-candle-gold", { layer: "table", tableId: t.id }),
];

// Ivory curtains on every wall, the doors of the south wall left clear (a wall's from/to are
// fractions from its node a: north and south 30 m, east and west 18 m; the south wall runs east to
// west, its doors' middles at 10.5 m and 19.5 m from the east corner, 2.4 m wide).
const CURTAIN_SPANS: { wallId: string; from: number; to: number }[] = [
  { wallId: "w-north", from: 0, to: 1 },
  { wallId: "w-east", from: 0, to: 1 },
  { wallId: "w-west", from: 0, to: 1 },
  { wallId: "w-south", from: 0, to: 0.3 },
  { wallId: "w-south", from: 0.4, to: 0.6 },
  { wallId: "w-south", from: 0.7, to: 1 },
];
const curtains: Placement[] = CURTAIN_SPANS.map((s, i) => piece(`p-curtain-${i + 1}`, "v-sc-curtain-ivory", { layer: "ceiling", rail: { type: "wall", ...s } }));

/** The walk from the dance floor's edge (x 19 m) to the chuppah's rug (x 25.8 m), on y = 9000. */
const AISLE = { x0: 19000, x1: 25800, widthMm: 2400 };

const fixed: Placement[] = [
  piece("p-dance", "v-sc-dance-white", { position: { x: 15000, y: 9000 }, sizeMm: { widthMm: 8000, depthMm: 6000 } }),
  piece("p-aisle", "sc-aisle", { position: { x: (AISLE.x0 + AISLE.x1) / 2, y: 9000 }, sizeMm: { widthMm: AISLE.x1 - AISLE.x0, depthMm: AISLE.widthMm } }),
  piece("p-rug", "v-sc-rug-ivory", { position: { x: CHUPPAH.x - 200, y: CHUPPAH.y }, sizeMm: { widthMm: 4000, depthMm: 3600 } }),
  piece("p-chuppah", "v-sc-chuppah-cream", { position: CHUPPAH }),
  piece("p-bar", "sc-bar", { position: { x: 11250, y: 500 } }),
  piece("p-chand-dance-1", "v-chand-sc-gold", { layer: "ceiling", position: { x: 13000, y: 9000 } }),
  piece("p-chand-dance-2", "v-chand-sc-gold", { layer: "ceiling", position: { x: 17000, y: 9000 } }),
  // Over every third table.
  ...curtains,
  ...tables.filter((_, i) => i % 3 === 0).map((t) => piece(`p-chand-${t.id}`, "v-chand-sc-gold", { layer: "ceiling", position: t.position, over: t.id })),
];

export const SHOWCASE_DOC: DesignDocumentContent = {
  calibration: { mmPerUnit: 1 },
  tables,
  placements: [...tables.flatMap(onTable), ...fixed],
};

export const SHOWCASE_COUNTS = {
  seats: tables.reduce((n, t) => n + (t.seats ?? 0), 0),
  arrangements: SHOWCASE_DOC.placements.filter((p) => p.layer === "table" && p.variantId.startsWith("v-sc-arr")).length,
  lights: SHOWCASE_DOC.placements.filter((p) => p.variantId.startsWith("v-chand")).length,
};

/** No venue name: an invented one may be someone's real hall. */
export const SHOWCASE_CAPTION = `FIG. 01 — אולם 30×18, ${SHOWCASE_COUNTS.seats} מקומות`;

// --- one state of the film -----------------------------------------------------------------------

/** The tables the state has dressed: the first `floor(dressed × 15)` of `DRESS_ORDER`. */
export function dressedIds(dressed: number): Set<string> {
  const n = Math.floor(Math.max(0, Math.min(1, dressed)) * DRESS_ORDER.length + 1e-9);
  return new Set(DRESS_ORDER.slice(0, n));
}

/** Primes the catalog and returns the input `buildScene` takes. A table not yet dressed has no
 *  cloth, flowers or candles — and no chairs, which come with its seats. */
export function showcaseInput(state: ShowcaseState): SceneInput {
  primeCatalog(SHOWCASE_PRODUCTS);
  const dressed = dressedIds(state.dressed);
  const doc: DesignDocumentContent = {
    ...SHOWCASE_DOC,
    tables: SHOWCASE_DOC.tables.map((t) => (dressed.has(t.id) ? t : { ...t, seats: 0 })),
    placements: SHOWCASE_DOC.placements.filter((p) => p.layer !== "table" || (p.tableId !== undefined && dressed.has(p.tableId))),
  };
  // Never 0: a wall of height 0 reads as "unset" and falls back to the zone's.
  const height = Math.max(1, Math.round(Math.min(SHOWCASE_CEILING_MM, state.wallsMm)));
  const asHall = state.wallsMm >= SHOWCASE_CEILING_MM;
  const structure: VenueStructure = {
    ...SHOWCASE_STRUCTURE,
    walls: SHOWCASE_STRUCTURE.walls.map((w) => (asHall ? w : { ...w, heightMm: height })),
    features: SHOWCASE_STRUCTURE.features.map((f) => (f.kind === "column" ? { ...f, heightMm: height } : f)),
  };
  const geometry: VenueGeometry = { structure, zones: SHOWCASE_ZONES, mmPerUnit: 1, access: "granted" };
  const plan = eventPlan({ venueId: VENUE_ID, zoneIds: [ZONE_ID] }, geometry);
  return { doc, plan, structure: arrangedStructure(plan.structure, doc), settings: { ...DEFAULT_SETTINGS, mood: state.mood }, author: false };
}
