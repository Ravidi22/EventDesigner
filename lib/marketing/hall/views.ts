// Where a visitor may stand in the home page's hall. The first is where its pictures are taken from.
import type { Viewpoint } from "@/lib/scene/types";

/** The hall in the page's two lights: the film's brown by day, its midnight blue by night. */
export type HallLook = "day" | "night";
/** Its pictures, public/landing/<this>-day.webp and -night.webp, taken in the room itself. */
export const HALL_PICTURE = "hall-3d";
export const hallPicture = (look: HallLook): string => `/landing/${HALL_PICTURE}-${look}.webp`;

/** The camera of the pictures, on the hall's plan (mm): every place in the hall is measured from it. */
export const EYE = { x: 13000, y: 19500 };

/** A view from `ex` metres right and `ed` metres ahead of the camera, at `ez` mm, toward such another point. */
const view = (id: string, name: string, [ex, ed, ez]: [number, number, number], [lx, ld, lz]: [number, number, number], fovDeg: number): Viewpoint => ({
  id,
  name,
  eye: { x: EYE.x + ex * 1000, y: EYE.y - ed * 1000, z: ez },
  look: { x: EYE.x + lx * 1000, y: EYE.y - ld * 1000, z: lz },
  fovDeg,
});

export const HALL_VIEWS: Viewpoint[] = [
  view("hall", "כל האולם", [0, 0.1, 1480], [0, 10, 2180], 50),
  view("light", "הנברשת", [-5.7, 4.5, 3000], [-5.7, 9.4, 4120], 34),
  view("table", "השולחן", [-1.7, 2.3, 1750], [-2.3, 6, 1130], 42),
  view("flowers", "הפרחים", [0.6, 0.6, 1750], [0.5, 3.4, 850], 44),
];
