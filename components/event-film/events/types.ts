import type { StaticImageData } from "next/image";

/** A picture in two sizes: the desktop's, and the phone's (a third of the bytes). */
export type Sizes = readonly [large: StaticImageData, small: StaticImageData];

/** What one picture needs to be played (shader.ts): the photograph, its line drawing, the map of WHEN, the
 *  glow of what is lit in it, and where a crystal may catch the light. */
export interface Plate {
  photo: Sizes;
  /** The same picture in the dark theme's colours, line for line over the day's (scripts/event-film/night.py). A
   *  piece that belongs in both (the chandelier) has none. */
  night?: Sizes;
  ink: Sizes;
  map: StaticImageData;
  bloom: StaticImageData;
  spark: StaticImageData;
}

/** One event's pictures. Adding an event: a folder beside 01 with the same files and a line in ./index.ts;
 *  how the maps are baked is in docs/decisions/first-run.md ("The event films"). */
export interface FilmEvent {
  id: string;
  hall: Plate;
  table: Plate;
  /** A cut-out: transparent photo; its bloom sheet holds the glow on top and the piece's shade below. */
  chandelier: Plate;
  plan: { ink: Sizes; map: StaticImageData };
  /** The hall with only its cloth up, and the rest still a drawing: the first steps' second picture. */
  draped: { photo: Sizes; night: Sizes };
}
