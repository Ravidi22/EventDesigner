// What a visitor of the home page may change in the hall (components/marketing/home/hall-chooser.tsx): three
// choices of three. Every combination has a picture, taken from the same 3D the visitor can walk into
// (./hall.ts; docs/decisions/first-run.md says how they are taken). No scene here: the page reads this file.

export const DRAPES = [
  { id: "brown", name: "קטיפה חומה" },
  { id: "navy", name: "כחול לילה" },
  { id: "cream", name: "שמנת" },
] as const;
export const LIGHTS = [
  { id: "both", name: "שתי הנברשות" },
  { id: "grand", name: "נברשת קנים" },
  { id: "bowls", name: "נברשת קערות" },
] as const;
export const FLOWERS = [
  { id: "white", name: "לבן" },
  { id: "pink", name: "ורוד" },
  { id: "wine", name: "אדום יין" },
] as const;

export interface HallChoice {
  drape: (typeof DRAPES)[number]["id"];
  light: (typeof LIGHTS)[number]["id"];
  flower: (typeof FLOWERS)[number]["id"];
}
export type ChoiceKey = keyof HallChoice;

export const CHOICES: { key: ChoiceKey; title: string; options: readonly { id: string; name: string }[] }[] = [
  { key: "drape", title: "בד", options: DRAPES },
  { key: "light", title: "תאורה", options: LIGHTS },
  { key: "flower", title: "פרחים", options: FLOWERS },
];

/** The hall the page opens on: the one in the film above it. */
export const FIRST_CHOICE: HallChoice = { drape: "brown", light: "both", flower: "white" };

export const hallPicture = (c: HallChoice): string => `/landing/hall/${c.drape}-${c.light}-${c.flower}.webp`;
/** The small picture on a choice's card. */
export const cardPicture = (key: ChoiceKey, id: string): string => `/landing/hall/card-${key}-${id}.webp`;
export const allChoices = (): HallChoice[] => DRAPES.flatMap((d) => LIGHTS.flatMap((l) => FLOWERS.map((f) => ({ drape: d.id, light: l.id, flower: f.id }))));

/** The hall in words, for whoever does not see the picture. */
export function hallInWords(c: HallChoice): string {
  const name = (list: readonly { id: string; name: string }[], id: string) => list.find((o) => o.id === id)?.name ?? "";
  return `אולם אירועים. בד: ${name(DRAPES, c.drape)}. תאורה: ${name(LIGHTS, c.light)}. פרחים: ${name(FLOWERS, c.flower)}.`;
}
