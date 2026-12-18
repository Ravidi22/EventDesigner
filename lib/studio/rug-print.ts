// A PRINT ON A RUG (EVE-129, 2026-12-18; spec docs/superpowers/specs/2026-12-18-rugs-round-design.md §4).
// A rug may carry ONE picture (DECIDE 7) — a logo, a monogram, a printed design — uploaded on its bar
// and placed, sized and turned on it (`Placement.print`). Its centre is an offset in the rug's OWN
// frame, so it rides the rug when the rug is moved or turned; its width is on the floor; its depth is
// the picture's own proportion (`aspect`), never stretched.
//
// Every surface clips it to the rug's shape: the plan and the placement map through an SVG clip on
// the rug's footprint, the 3D room by `printClip` (the rug's outline cut to the print's box, in the
// print's own frame, so the picture is spread over the box and never squeezed by the cut).
//
// Pure; self-checked: npm run check:rug-print.
import type { Placement, Point, RugPrint } from "@/lib/design-document/types";
import { carpetPolygon, carpetShape } from "./cover";
import { rugPolygon, rugShapeOf } from "./rug-shape";
import { clipToBox } from "./stage-rim";

/** The smallest print, mm on the floor. */
export const PRINT_MIN_MM = 50;
/** The largest: no picture is printed past this, mm. */
export const PRINT_MAX_MM = 30000;
/** A new print takes this share of the rug's room. */
const FIRST_SHARE = 0.6;

const RAD = Math.PI / 180;

/** A print's depth on the floor, mm. */
export function printDepthMm(p: RugPrint): number {
  return p.widthMm * p.aspect;
}

/** A picture laid on a rug for the first time: centred, upright, as wide as fits in 60% of it. */
export function newPrint(url: string, aspect: number, size: { widthMm: number; depthMm: number }): RugPrint {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  const fit = Math.min(size.widthMm, size.depthMm / a) * FIRST_SHARE;
  const widthMm = Math.max(PRINT_MIN_MM, Math.round(fit / 10) * 10);
  return { url, xMm: 0, yMm: 0, widthMm, aspect: a, rotation: 0 };
}

/** A print's four corners in the RUG's frame: top-left, top-right, bottom-right, bottom-left of the
 *  picture as it is turned. */
export function printCorners(p: RugPrint): Point[] {
  const hw = p.widthMm / 2;
  const hd = printDepthMm(p) / 2;
  const t = p.rotation * RAD;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [
    { x: -hw, y: -hd },
    { x: hw, y: -hd },
    { x: hw, y: hd },
    { x: -hw, y: hd },
  ].map((q) => ({ x: p.xMm + q.x * c - q.y * s, y: p.yMm + q.x * s + q.y * c }));
}

/** Its centre held on the rug: never past the rug's box, so a print dragged off is never lost. */
export function holdOnRug(p: RugPrint, size: { widthMm: number; depthMm: number }): RugPrint {
  const hx = size.widthMm / 2;
  const hy = size.depthMm / 2;
  const xMm = Math.round(Math.max(-hx, Math.min(hx, p.xMm)));
  const yMm = Math.round(Math.max(-hy, Math.min(hy, p.yMm)));
  return xMm === p.xMm && yMm === p.yMm ? p : { ...p, xMm, yMm };
}

/** A print as stored, from whatever a browser handed in: a picture this app serves (a path of its own,
 *  or https), finite numbers, a width in range, a turn in (−180, 180]. Null for what cannot be one. */
export function cleanPrint(x: unknown): RugPrint | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const url = typeof o.url === "string" ? o.url.trim() : "";
  if (!printUrlOk(url)) return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const xMm = num(o.xMm);
  const yMm = num(o.yMm);
  const widthMm = num(o.widthMm);
  const aspect = num(o.aspect);
  const rotation = num(o.rotation) ?? 0;
  if (xMm === null || yMm === null || widthMm === null || aspect === null || aspect <= 0 || aspect > 100) return null;
  let turn = ((rotation % 360) + 360) % 360;
  if (turn > 180) turn -= 360;
  return {
    url,
    xMm: Math.round(xMm),
    yMm: Math.round(yMm),
    widthMm: Math.round(Math.max(PRINT_MIN_MM, Math.min(PRINT_MAX_MM, widthMm))),
    aspect,
    rotation: Math.round(turn * 10) / 10,
  };
}

/** A picture's address a print may hold: this app's own file route, or https. Never a data: or a
 *  javascript: URL. */
export function printUrlOk(url: string): boolean {
  return url.length > 0 && url.length < 2048 && (/^\/(?!\/)/.test(url) || /^https:\/\//i.test(url));
}

/** The rug's outline in its OWN frame (about its position, before its turn), curves sampled. */
export function rugLocalOutline(p: Placement, size: { widthMm: number; depthMm: number }): Point[] {
  const carpet = carpetShape(p);
  return carpet ? carpetPolygon(carpet) : rugPolygon(size.widthMm, size.depthMm, rugShapeOf(p));
}

/** What of the print lies on the rug, in the PRINT's own frame (centred on its middle, unturned): the
 *  rug's outline cut to the print's box. Empty when the print is off the rug. */
export function printClip(print: RugPrint, rugLocal: readonly Point[]): Point[] {
  const t = -print.rotation * RAD;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const inPrint = rugLocal.map((q) => {
    const dx = q.x - print.xMm;
    const dy = q.y - print.yMm;
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  });
  const hw = print.widthMm / 2;
  const hd = printDepthMm(print) / 2;
  return clipToBox(inPrint, { x0: -hw, y0: -hd, x1: hw, y1: hd });
}
