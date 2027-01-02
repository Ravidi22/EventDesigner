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
import { isSafeKey, keyFromUrl } from "@/lib/files/keys";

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

function inside(q: Point, poly: readonly Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** Its centre held on the rug's SHAPE (`rugLocal`, its outline in its own frame — rugLocalOutline):
 *  a centre off the rug is brought to the nearest point of its edge, so a print dragged off — or
 *  left outside by a rug made smaller, rounder or reshaped — is never lost: at least a quarter of it
 *  still shows, and its grip is on the rug. The same object when it is on already. */
export function holdOnRug(p: RugPrint, rugLocal: readonly Point[]): RugPrint {
  if (rugLocal.length < 3) return p;
  const c = { x: p.xMm, y: p.yMm };
  if (inside(c, rugLocal)) return p;
  let best = rugLocal[0];
  let bestD = Infinity;
  for (let i = 0; i < rugLocal.length; i++) {
    const a = rugLocal[i];
    const b = rugLocal[(i + 1) % rugLocal.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L = dx * dx + dy * dy;
    const t = L > 0 ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / L)) : 0;
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = (q.x - c.x) ** 2 + (q.y - c.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  const xMm = Math.round(best.x);
  const yMm = Math.round(best.y);
  return xMm === p.xMm && yMm === p.yMm ? p : { ...p, xMm, yMm };
}

/** A rug as an edit leaves it, its print (if any) held on its new shape — for every edit that changes
 *  the rug's size or outline (a resize, bows, corners, a new form). A rug sized by its row (no
 *  `sizeMm`) is left as it is: its size is the catalog's, not known here. */
export function withPrintHeld(p: Placement): Placement {
  if (!p.print || !p.sizeMm) return p;
  const print = holdOnRug(p.print, rugLocalOutline(p, p.sizeMm));
  return print === p.print ? p : { ...p, print };
}

/** Two prints alike, field by field — a drag frame that moved nothing changes no document. */
export function samePrint(a: RugPrint | undefined, b: RugPrint | undefined): boolean {
  if (!a || !b) return a === b;
  return a.url === b.url && a.xMm === b.xMm && a.yMm === b.yMm && a.widthMm === b.widthMm && a.aspect === b.aspect && a.rotation === b.rotation;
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

/** The prints Eve brings with it: drawn for it, and the same for every studio (public/prints). */
export const READY_PRINTS = [{ id: "medallion", name: "מדליון מגולף", url: "/prints/medallion.webp", aspect: 1 }] as const;
export type ReadyPrint = (typeof READY_PRINTS)[number]["id"];
/** A ready print laid over the whole of a rug's room: it is the rug's own design, not a logo on it. */
export function readyPrint(id: ReadyPrint, size: { widthMm: number; depthMm: number }): RugPrint {
  const p = READY_PRINTS.find((x) => x.id === id)!;
  return { url: p.url, xMm: 0, yMm: 0, widthMm: Math.round(Math.min(PRINT_MAX_MM, size.widthMm, size.depthMm / p.aspect)), aspect: p.aspect, rotation: 0 };
}

/** A picture's address a print may hold: one of Eve's ready prints or one of THIS app's own files, and nothing else — the
 *  `/api/files/<key>` route exactly, or the file store's public base (keyFromUrl: the current one or a
 *  retired one), the key one this app could have minted (isSafeKey). Never another host: a print is
 *  shown to the client, and a third-party address would be a tracking pixel in their design (and a
 *  CORS failure in 3D). Never a data:, javascript: or protocol-relative URL (`/\\host` included). */
export function printUrlOk(url: string): boolean {
  if (url.length === 0 || url.length >= 2048) return false;
  if (READY_PRINTS.some((p) => p.url === url)) return true;
  const key = keyFromUrl(url);
  if (!key || !isSafeKey(key)) return false;
  return url === `/api/files/${key}` || (url.startsWith("https://") && !url.includes("/api/files/"));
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
