// A zone's colour in the calendar: one per zone, so a month says which zone is taken without reading.
//
// A palette KEY is stored (`zones.colour`), never a hex: the same zone is a soft tint by day and a deep
// one at night (app/globals.css `--color-zone-*`), and every pair holds its inks (`check:theme`). Null =
// automatic: the zone's place in the venue, in the order the zones were drawn, so neighbours differ
// without anybody choosing. One colour per zone for everyone who works at the venue.
//
// A חופה and an open area have one like a hall (an event can be only there); a service area has none.
//
// Pure: `npm run check:zone-colour`.
import type { ZoneKind } from "./zone";

/** In the order they are handed out: neighbours in the list are far apart to the eye, and lilac, the
 *  furthest from the brand's blue and chocolate, comes last. */
export const ZONE_COLOURS = ["sky", "blush", "mocha", "sage", "peach", "mist", "dusk", "lilac"] as const;
export type ZoneColour = (typeof ZONE_COLOURS)[number];

export const ZONE_COLOUR_LABEL: Record<ZoneColour, string> = {
  sky: "תכלת",
  blush: "ורוד עתיק",
  mocha: "מוקה",
  lilac: "לילך",
  sage: "זית",
  peach: "אפרסק",
  mist: "ירוק ים",
  dusk: "כחול ערב",
};

export const isZoneColour = (v: unknown): v is ZoneColour => typeof v === "string" && (ZONE_COLOURS as readonly string[]).includes(v);

/** What a calendar needs to know of a zone: never its walls. */
export interface ZoneTag {
  id: string;
  venueId: string;
  name: string;
  kind: ZoneKind;
  /** Null = automatic. */
  chosen: ZoneColour | null;
  createdAt: number;
}

export interface ColouredZone extends ZoneTag {
  colour: ZoneColour;
}

/** The zones with the colour each wears, in the order they were drawn. A chosen colour is the zone's;
 *  an automatic zone keeps the one of its own place unless a neighbour chose it, and only then takes
 *  the first nobody wears, so choosing for one zone never recolours the rest. */
export function withColours(rows: readonly ZoneTag[]): ColouredZone[] {
  const zones = rows.filter((h) => h.kind !== "service").sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const out = new Map<string, ZoneColour>();
  for (const venueId of new Set(zones.map((h) => h.venueId))) {
    const here = zones.filter((h) => h.venueId === venueId);
    const worn = new Set<ZoneColour>();
    for (const h of here) {
      if (!h.chosen) continue;
      out.set(h.id, h.chosen);
      worn.add(h.chosen);
    }
    const own = (i: number) => ZONE_COLOURS[i % ZONE_COLOURS.length];
    here.forEach((h, i) => {
      if (h.chosen || worn.has(own(i))) return;
      out.set(h.id, own(i));
      worn.add(own(i));
    });
    here.forEach((h, i) => {
      if (out.has(h.id)) return;
      const colour = ZONE_COLOURS.find((c) => !worn.has(c)) ?? own(i);
      out.set(h.id, colour);
      worn.add(colour);
    });
  }
  return zones.map((h) => ({ ...h, colour: out.get(h.id)! }));
}
