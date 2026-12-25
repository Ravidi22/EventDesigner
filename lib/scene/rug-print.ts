// A RUG'S PRINT in the room (EVE-129; lib/studio/rug-print.ts): the picture laid on the rug's top as
// a thin film, cut to the rug's shape. Built in the PRINT's own frame — the rug's frame moved to the
// print's middle and turned by its turn — so the film is the rug's outline cut to the print's box
// (`printClip`), and the picture is spread over that whole box (`MaterialRef.imageFrameMm`), never
// squeezed into what the cut left.
//
// Pure; held by npm run check:rug-print.
import type { Placement, RugPrint } from "@/lib/design-document/types";
import { printClip, printDepthMm, printUrlOk, rugLocalOutline } from "@/lib/studio/rug-print";
import { compose } from "./frame";
import { transform, vec3, type MaterialRef, type Part, type Transform } from "./types";

/** How far above the rug's top the film lies, and how thick it is, mm. */
const PRINT_LIFT_MM = 0.5;
const PRINT_FILM_MM = 1;

export interface PrintBody {
  material: MaterialRef;
  parts: Part[];
  /** The print's frame in the room: the rug's, moved and turned. */
  at: Transform;
}

/** The film a rug's print lies as, or null when it has none, its picture is not one it may show, or
 *  it lies off the rug. `rugAt` is the rug's own transform in the room; `topMm` its top. */
export function printBody(p: Placement, size: { widthMm: number; depthMm: number }, rugAt: Transform, topMm: number): PrintBody | null {
  const print: RugPrint | undefined = p.print;
  if (!print || !printUrlOk(print.url)) return null;
  const clip = printClip(print, rugLocalOutline(p, size));
  if (clip.length < 3) return null;
  // `imageAlpha`: the film lies OVER the rug — a logo on a clear background shows the rug round it,
  // never a black square (2026-12-23), and every print, a JPEG's too, shows the rug until its picture
  // is in, never a near-black rectangle (EVE-169).
  const material: MaterialRef = { colour: "#ffffff", kind: "fabric", image: { url: print.url, fit: "stretch" }, imageFrameMm: { w: print.widthMm, d: printDepthMm(print) }, imageAlpha: true };
  return {
    material,
    parts: [{ shape: "extrude", outline: { outline: clip }, h: PRINT_FILM_MM, at: vec3(0, 0, 0) }],
    at: compose(rugAt, transform(vec3(print.xMm, print.yMm, topMm + PRINT_LIFT_MM), print.rotation, false, 1)),
  };
}
