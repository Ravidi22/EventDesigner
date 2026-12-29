// THE SAMPLE (EVE-37, spec docs/superpowers/specs/2026-12-25-first-run-design.md §2): one venue and one
// evening drawn on it, so a studio that has just signed up opens a finished drawing on day one instead
// of a blank plane. Pure: ids and catalog rows are handed in, nothing is read or written here
// (./sample-write.ts does both). `npm run check:onboarding` holds everything inside its zone and apart.
//
// Everything on the plan is the base catalog's own (lib/catalog/standard/items.ts), so it is drawn, packed
// and built in 3D exactly as the studio's own work will be. A row the studio archived or deleted is
// handed in as undefined and its pieces are left out.
import { emptyDocument, type DesignDocumentContent, type DesignTable, type Placement, type Point } from "@/lib/design-document/types";
import { chairRowsCount } from "@/lib/design-document/chair-rows";
import { presetSetting, type PresetRole } from "@/lib/design-document/place-setting";
import type { Product } from "@/lib/catalog/types";
import type { EventSummary } from "@/lib/events/types";
import { labelForZones } from "@/lib/events/zone-selection";
import { DEFAULT_LAYOUT, type QuoteLayout } from "@/lib/quotes/layout";
import { newFeature, type StructureFeature, type VenueStructure } from "@/lib/venues/structure";
import { emptyPlan, type Venue } from "@/lib/venues/types";
import type { Zone } from "@/lib/venues/zone";

export const SAMPLE_VENUE_NAME = "אולם לדוגמה";
export const SAMPLE_EVENT_NAME = "אירוע לדוגמה";

export interface SampleIds {
  venueId: string;
  hallId: string;
  gardenId: string;
  eventId: string;
}

/** The hall, millimetres: its walls run from the plan's origin, and the garden lies under it. */
export const HALL = { widthMm: 32_000, depthMm: 20_000 };
export const GARDEN = { topMm: 20_000, bottomMm: 37_000 };

const at = (x: number, y: number): Point => ({ x, y });

export function sampleStructure(): VenueStructure {
  const { widthMm: w, depthMm: d } = HALL;
  const features: Omit<StructureFeature, "id">[] = [
    // A paved apron from the doors to the lawn, and the planting round it.
    { ...newFeature("surface", at(16_000, 21_500), "paving"), widthMm: 9_000, depthMm: 3_000 },
    ...[2_000, 30_000].flatMap((x) => [24_500, 29_500, 34_500].map((y) => newFeature("plant", at(x, y), "tree"))),
    ...[10_500, 21_500].map((x) => newFeature("plant", at(x, 21_500), "pot")),
    { ...newFeature("pergola", at(24_000, 28_000)), widthMm: 7_000, depthMm: 5_000 },
  ];
  return {
    nodes: [
      { id: "n1", x: 0, y: 0 },
      { id: "n2", x: w, y: 0 },
      { id: "n3", x: w, y: d },
      { id: "n4", x: 0, y: d },
    ],
    walls: [
      { id: "north", a: "n1", b: "n2", kind: "wall" },
      { id: "east", a: "n2", b: "n3", kind: "wall" },
      { id: "south", a: "n3", b: "n4", kind: "wall" },
      { id: "west", a: "n4", b: "n1", kind: "wall" },
    ],
    entrances: [
      { id: "garden-door", wallId: "south", distanceMm: w / 2, widthMm: 3_000, swingInward: false, doubleDoor: true },
      { id: "side-door", wallId: "west", distanceMm: d / 2, widthMm: 2_000, swingInward: false, doubleDoor: true },
      // Glass from the floor, on the garden's side.
      { id: "glass-east", wallId: "south", distanceMm: 7_000, widthMm: 6_000, swingInward: false, doubleDoor: false, kind: "window" },
      { id: "glass-west", wallId: "south", distanceMm: w - 7_000, widthMm: 6_000, swingInward: false, doubleDoor: false, kind: "window" },
    ],
    features: features.map((f, i) => ({ ...f, id: `sample-feature-${i + 1}` })),
  };
}

export function sampleVenue(ids: SampleIds, now: number): { venue: Venue; zones: Zone[]; structure: VenueStructure } {
  const { widthMm: w } = HALL;
  return {
    venue: { id: ids.venueId, name: SAMPLE_VENUE_NAME, plan: emptyPlan() },
    zones: [
      {
        id: ids.hallId,
        venueId: ids.venueId,
        name: "אולם",
        kind: "hall",
        source: { type: "face", anchor: at(w / 2, 5_000) },
        ceilingHeightMm: 5_500,
        capacity: { seated: 350, standing: 500 },
        createdAt: now,
      },
      {
        id: ids.gardenId,
        venueId: ids.venueId,
        name: "גן",
        kind: "open",
        source: { type: "region", boundary: [at(0, GARDEN.topMm), at(w, GARDEN.topMm), at(w, GARDEN.bottomMm), at(0, GARDEN.bottomMm)] },
        ceilingHeightMm: 0,
        capacity: { standing: 400 },
        surface: "grass",
        createdAt: now + 1,
      },
    ],
    structure: sampleStructure(),
  };
}

/** Ten weeks out, on a Thursday: far enough that no checkpoint of the runway is late on day one. */
export function sampleDate(now: number): string {
  const d = new Date(now + 70 * 86_400_000);
  d.setUTCDate(d.getUTCDate() + ((4 - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
}

export const SAMPLE_GUESTS = 300;

/** Never confirmed: procurement orders for what is (lib/suppliers), and this is nobody's wedding. */
export function sampleEvent(ids: SampleIds, zones: readonly Zone[], now: number): EventSummary {
  return {
    id: ids.eventId,
    clientName: SAMPLE_EVENT_NAME,
    phone: "",
    date: sampleDate(now),
    time: "19:30",
    venueId: ids.venueId,
    zoneIds: zones.map((z) => z.id),
    zonesLabel: labelForZones(zones),
    guests: SAMPLE_GUESTS,
    step: 0,
    eventType: "חתונה",
    createdAt: now,
  };
}

/** The base rows the drawing uses, by key (lib/catalog/standard). */
export const SAMPLE_KEYS = [
  "table-round-180",
  "table-rect-480x120",
  "builtin-dance-floor",
  "builtin-led-screen",
  "builtin-pergola",
  "bar-u-360",
  "bar-straight-300",
  "chair-napoleon",
  "setting-charger-gold",
  "setting-plate-dinner",
  "setting-fork",
  "setting-knife",
  "setting-spoon",
  "setting-dessert-spoon",
  "setting-glass-water",
  "setting-glass-wine",
  "setting-napkin-white",
] as const;
export type SampleKey = (typeof SAMPLE_KEYS)[number];
export type SampleRows = Partial<Record<SampleKey, Product>>;

const SETTING: Partial<Record<PresetRole, SampleKey>> = {
  charger: "setting-charger-gold",
  dinner: "setting-plate-dinner",
  fork: "setting-fork",
  knife: "setting-knife",
  spoon: "setting-spoon",
  "dessert-spoon": "setting-dessert-spoon",
  water: "setting-glass-water",
  wine: "setting-glass-wine",
  napkin: "setting-napkin-white",
};

/** Where the round tables stand: three columns either side of the dance floor, four rows deep. Right
 *  to left, the order the studio numbers a room in (DEFAULT_NUMBERING). */
export const ROUND_TABLES: Point[] = [3_200, 7_000, 10_800, 14_600].flatMap((y) => [29_100, 25_500, 21_900, 10_100, 6_500, 2_900].map((x) => at(x, y)));

const variantOf = (p: Product): string => p.variants[0]?.id ?? p.id;

export function sampleDrawing(rows: SampleRows, newId: () => string): DesignDocumentContent {
  const tables: DesignTable[] = [];
  const placements: Placement[] = [];
  const chair = rows["chair-napoleon"];
  const setting = () =>
    presetSetting(
      "classic",
      (role) => {
        const row = SETTING[role] && rows[SETTING[role]];
        return row ? { variantId: variantOf(row), categoryId: row.category } : undefined;
      },
      newId,
      (variantId) => Object.values(rows).find((r) => r && variantOf(r) === variantId)?.dimensions.diameterMm,
    );
  const table = (row: Product | undefined, position: Point, extra: Partial<DesignTable> = {}) => {
    if (!row) return;
    const d = row.dimensions;
    const laid = setting();
    tables.push({
      id: newId(),
      type: row.name,
      number: tables.length + 1,
      position,
      rotation: 0,
      variantId: variantOf(row),
      ...(d.diameterMm ? { diameterMm: d.diameterMm } : { widthMm: d.widthMm, depthMm: d.depthMm }),
      ...(Number(row.categoryFields?.seats) > 0 ? { seats: Number(row.categoryFields?.seats) } : {}),
      ...(chair ? { chairVariantId: variantOf(chair) } : {}),
      ...(laid.pieces.length ? { setting: laid } : {}),
      ...extra,
    });
  };
  const place = (row: Product | undefined, position: Point, extra: Partial<Placement> = {}) => {
    if (!row) return;
    placements.push({ id: newId(), variantId: variantOf(row), layer: "floor", position, rotation: 0, scale: 1, quantity: 1, ...extra });
  };

  for (const p of ROUND_TABLES) table(rows["table-round-180"], p);
  // The head table looks down the room, over the dance floor; it carries no number.
  table(rows["table-rect-480x120"], at(16_000, 3_000), { unnumbered: true });
  place(rows["builtin-led-screen"], at(16_000, 500));
  place(rows["builtin-dance-floor"], at(16_000, 10_000));
  place(rows["bar-u-360"], at(7_000, 18_300));
  place(rows["bar-u-360"], at(25_000, 18_300));

  // The garden: the ceremony on one side, the reception's bar under the pergola on the other.
  const ceremony = { rows: 7, perRow: 12, aisleMm: 1_500 };
  place(chair, at(10_000, 27_300), { rows: ceremony, quantity: chairRowsCount(ceremony) });
  place(rows["builtin-pergola"], at(10_000, 34_000));
  place(rows["bar-straight-300"], at(24_000, 28_000));

  return { ...emptyDocument(), tables, placements, layoutAdopted: true };
}

/** A typed total, because the base rows carry no prices: the quote opens as one a client could read. */
export function sampleQuote(newId: () => string): QuoteLayout {
  return {
    ...DEFAULT_LAYOUT,
    finalPrice: 86_000,
    concept:
      "ערב שמתחיל בגן ונמשך פנימה. הטקס על הדשא מול הפרגולה, קבלת הפנים ליד הבר, ואחריה ארוחה סביב רחבת הריקודים כך שכל האורחים קרובים למרכז האירוע.",
    extras: [{ id: newId(), label: "הובלה, הקמה ופירוק", price: 6_500 }],
  };
}
