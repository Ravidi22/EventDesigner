// READY ARRANGEMENTS: what a new סידור פרחים may start from, one for every place an event sets flowers.
//
// Modelled on photographs of real Israeli events (2027-01-02): the big loose white piece on a tall vase,
// the tight rose dome on ribbed glass, the low bowl, the orchids, blossom branches over a round of
// flowers. Each is an ordinary row once picked: its flowers are its spec (counted, packed, ordered), its
// size, form and envelope are the editor's own, and nothing remembers where it came from.
//
// No price and no photograph: both are the studio's. `npm run check:ready-arrangements`.
import { cleanFlowers, flowerPickPatch, knownFlowersOf } from "./flowers";
import { FLOWER_PROFILES, type FlowerProfileForm } from "./flower-draw";
import type { ArrangementSpec, FlowerLine, MapAppearance, Product, RevolvePoint } from "./types";

/** Where an event sets it: how the picker groups them. */
export type ReadyPlace = "guest" | "long" | "tall" | "chuppah" | "entrance" | "bar";

export const READY_PLACES: readonly { id: ReadyPlace; label: string }[] = [
  { id: "guest", label: "שולחן אורחים" },
  { id: "long", label: "שולחן ארוך" },
  { id: "tall", label: "אגרטל גבוה" },
  { id: "chuppah", label: "חופה" },
  { id: "entrance", label: "כניסה" },
  { id: "bar", label: "בר" },
];

export interface ReadyArrangement {
  /** Stable: the picker's and the check's name for it. Never stored on a row. */
  key: string;
  place: ReadyPlace;
  name: string;
  /** What it stands in or on, in a few words. */
  hint: string;
  layer: Product["layer"];
  dimensions: Product["dimensions"];
  /** Name (as the flower library spells it), stems, and the colour it keeps in every shade. */
  flowers: readonly (readonly [name: string, stems: number, colour?: string])[];
  /** Its shades; the first is what the photograph shows. */
  shades: readonly { name: string; swatch: string }[];
  form?: MapAppearance["symbolStyle"];
  profile?: FlowerProfileForm | RevolvePoint[];
  arrangement?: ArrangementSpec;
  /** A ring: how wide its band of flowers is, the middle left open. */
  bandMm?: number;
}

const WHITE = { name: "לבן", swatch: "#FFFFFF" };
const CREAM = { name: "שמנת", swatch: "#F4EAD8" };
const BLUSH = { name: "ורוד פודרה", swatch: "#EBC9CC" };
const PEACH = { name: "אפרסק", swatch: "#F2C4A4" };

/** The loose piece of the photographs: a wide mound, fullest low down, spilling a little under its widest. */
const LOOSE: RevolvePoint[] = [
  { r: 0.3, z: 0 },
  { r: 0.72, z: 0.02 },
  { r: 0.94, z: 0.16 },
  { r: 1, z: 0.36 },
  { r: 0.93, z: 0.6 },
  { r: 0.72, z: 0.82 },
  { r: 0.4, z: 0.96 },
  { r: 0.02, z: 1 },
];

export const READY_ARRANGEMENTS: readonly ReadyArrangement[] = [
  {
    key: "guest-low-bowl",
    place: "guest",
    name: "קערה נמוכה בלבן",
    hint: "נמוכה, רואים מעליה את מי שיושב ממול",
    layer: "table",
    dimensions: { diameterMm: 380, heightMm: 240 },
    flowers: [["הורטנזיה", 5], ["ורד", 14], ["פיאוני", 4], ["חרצית", 5], ["ליזיאנטוס", 6]],
    shades: [WHITE, CREAM, BLUSH],
  },
  {
    key: "guest-rose-dome",
    place: "guest",
    name: "כיפת ורדים",
    hint: "צפופה וחלקה, על אגרטל זכוכית מחורץ",
    layer: "table",
    dimensions: { diameterMm: 420, heightMm: 340 },
    flowers: [["ורד", 90]],
    shades: [WHITE, CREAM, BLUSH],
    profile: "ball",
  },
  {
    key: "guest-orchids",
    place: "guest",
    name: "סחלבים בקערה",
    hint: "קטן, לצד כיפות גבוהות יותר",
    layer: "table",
    dimensions: { diameterMm: 260, heightMm: 180 },
    flowers: [["הורטנזיה", 3], ["סחלב פלנופסיס", 14], ["אנטוריום", 2], ["אקליפטוס", 3]],
    shades: [WHITE, BLUSH],
  },
  {
    key: "guest-wreath",
    place: "guest",
    name: "זר טבעת לשולחן עגול",
    hint: "שוכב על השולחן, נרות ואגרטלים עומדים באמצע",
    layer: "table",
    dimensions: { diameterMm: 1500, heightMm: 200 },
    flowers: [["ורד", 50], ["הורטנזיה", 5], ["ליזיאנטוס", 18], ["סחלב פלנופסיס", 10, "#B26BC4"], ["קיסוס", 50], ["אקליפטוס", 16, "#4E7A48"], ["ליגוסטרום", 12]],
    shades: [BLUSH, WHITE, PEACH],
    bandMm: 320,
  },
  {
    key: "long-garland",
    place: "long",
    name: "ראנר פרחים לשולחן ארוך",
    hint: "לאורך השולחן, בין הנרות",
    layer: "table",
    dimensions: { widthMm: 1800, depthMm: 340, heightMm: 200 },
    flowers: [["ורד", 40], ["הורטנזיה", 10], ["ליזיאנטוס", 25], ["פלוקס", 10], ["אקליפטוס", 18]],
    shades: [WHITE, BLUSH, PEACH],
    form: "runner",
  },
  {
    key: "long-falling",
    place: "long",
    name: "פרחים נשפכים מקצה השולחן",
    hint: "יורדים מקצה השולחן עד הרצפה, לקצה של שולחן אבירים",
    layer: "table",
    dimensions: { widthMm: 900, depthMm: 420, heightMm: 280 },
    flowers: [["ורד", 50], ["הורטנזיה", 10], ["ליזיאנטוס", 30], ["אקליפטוס", 6]],
    shades: [BLUSH, WHITE, PEACH],
    form: "runner",
    arrangement: { fall: "end" },
  },
  {
    key: "tall-loose",
    place: "tall",
    name: "סידור לבן רחב ופרוע",
    hint: "על אגרטל גבוה, מעל הראשים",
    layer: "table",
    dimensions: { diameterMm: 800, heightMm: 620 },
    flowers: [["הורטנזיה", 12], ["ורד", 40], ["חרצית", 20], ["ליזיאנטוס", 20], ["לימוניום", 14, "#F4F1EC"], ["דלפיניום בלדונה", 16], ["אקליפטוס", 10]],
    shades: [WHITE, CREAM, BLUSH],
    profile: LOOSE,
  },
  {
    key: "tall-grasses",
    place: "tall",
    name: "כדור פרחים עם עשבים ואמרנטוס",
    hint: "בכד אבן: עשבים יוצאים מלמעלה ואמרנטוס נשפך על הכד",
    layer: "table",
    dimensions: { diameterMm: 750, heightMm: 720 },
    flowers: [["ורד", 60], ["הורטנזיה", 12], ["הורטנזיה", 4, "#C9CFA0"], ["ליזיאנטוס", 20], ["קיסוס", 20], ["ליגוסטרום", 14], ["אמרנטוס נשפך", 8, "#A9B84A"], ["זיף נוצה", 16, "#7A5563"]],
    shades: [{ name: "ורוד לילך", swatch: "#DFA9C4" }, BLUSH, WHITE],
    profile: "ball",
  },
  {
    key: "tall-branches",
    place: "tall",
    name: "ענפי פריחה מעל פרחים",
    hint: "ענפים גבוהים מעל עיגול של הורטנזיות וורדים",
    layer: "table",
    dimensions: { diameterMm: 650, heightMm: 900 },
    flowers: [["הורטנזיה", 9], ["ורד", 26], ["דליה", 8], ["לימוניום", 8, "#F4F1EC"], ["דלפיניום בלדונה", 22]],
    shades: [WHITE, CREAM],
    profile: LOOSE,
    arrangement: { branches: "up" },
  },
  {
    key: "chuppah-garland",
    place: "chuppah",
    name: "גרלנד לקורת החופה",
    hint: "תלוי לאורך הקורה, מלא מלמטה",
    layer: "ceiling",
    dimensions: { widthMm: 2400, depthMm: 480, heightMm: 360 },
    flowers: [["הורטנזיה", 24], ["ורד", 80], ["ליזיאנטוס", 40], ["לימוניום", 20, "#F4F1EC"], ["אקליפטוס", 24]],
    shades: [WHITE, CREAM, BLUSH],
    form: "runner",
  },
  {
    key: "chuppah-foot",
    place: "chuppah",
    name: "פרחים לרגלי החופה",
    hint: "על הרצפה, ליד כל עמוד",
    layer: "floor",
    dimensions: { diameterMm: 700, heightMm: 620 },
    flowers: [["הורטנזיה", 12], ["ורד", 34], ["חרצית", 12], ["לימוניום", 10, "#F4F1EC"], ["דלפיניום בלדונה", 20], ["אקליפטוס", 10]],
    shades: [WHITE, CREAM, BLUSH],
    profile: LOOSE,
    arrangement: { branches: "up" },
  },
  {
    key: "entrance-column",
    place: "entrance",
    name: "עמוד פרחים לכניסה",
    hint: "זוג, משני צדי הכניסה",
    layer: "floor",
    dimensions: { diameterMm: 520, heightMm: 1600 },
    flowers: [["הורטנזיה", 40], ["ורד", 110], ["ליזיאנטוס", 50], ["לימוניום", 26, "#F4F1EC"], ["אקליפטוס", 20]],
    shades: [WHITE, BLUSH, PEACH],
    profile: "tower",
  },
  {
    key: "entrance-meadow",
    place: "entrance",
    name: "גינה נמוכה לכניסה",
    hint: "על הרצפה, כאילו צמחה במקום",
    layer: "floor",
    dimensions: { widthMm: 1800, depthMm: 520, heightMm: 720 },
    flowers: [["הורטנזיה", 12], ["ורד", 40], ["חרצית", 24], ["ליזיאנטוס", 24], ["דלפיניום בלדונה", 24], ["שרך", 14]],
    shades: [WHITE, BLUSH, PEACH],
    form: "runner",
    arrangement: { branches: "up" },
  },
  {
    key: "bar-long",
    place: "bar",
    name: "סידור רחב לבר",
    hint: "על הדלפק, רחב ונמוך עם ענפים",
    layer: "table",
    dimensions: { widthMm: 1100, depthMm: 400, heightMm: 560 },
    flowers: [["הורטנזיה", 8], ["ורד", 26], ["פיאוני", 8], ["לימוניום", 10, "#F4F1EC"], ["דלפיניום בלדונה", 12], ["אקליפטוס", 10]],
    shades: [WHITE, BLUSH, PEACH],
    form: "runner",
    arrangement: { branches: "up" },
  },
];

/** `blank` (an empty row of the category, as the drawer starts one) as this arrangement. */
export function readyProduct(ready: ReadyArrangement, blank: Product, newId: () => string): Product {
  const known = knownFlowersOf([]);
  const lines = ready.flowers.map(([name, qty, colour]): FlowerLine => {
    const line = { id: newId(), name, qty };
    const hit = known.find((k) => k.name === name);
    return { ...line, ...(hit ? flowerPickPatch(line, hit) : {}), ...(colour ? { colour } : {}) };
  });
  const profile = typeof ready.profile === "string" ? FLOWER_PROFILES[ready.profile] : ready.profile;
  return {
    ...blank,
    name: ready.name,
    layer: ready.layer,
    dimensions: { ...ready.dimensions },
    flowers: cleanFlowers(lines),
    variants: ready.shades.map((s) => ({ id: newId(), ...s })),
    appearance: {
      shape: ready.dimensions.diameterMm ? "circle" : "rect",
      content: "none",
      ...(ready.form ? { symbolStyle: ready.form } : {}),
      ...(ready.bandMm ? { hollow: { bandMm: ready.bandMm } } : {}),
      ...(profile ? { revolve: profile.map((p) => ({ ...p })) } : {}),
      ...(ready.arrangement ? { arrangement: ready.arrangement } : {}),
    },
  };
}
