// npm run check:rug-print — the self-check of ./rug-print.ts (EVE-129).
import type { Placement } from "@/lib/design-document/types";
import { apply as applyAction } from "@/lib/design-document/actions";
import { cleanPrint, holdOnRug, newPrint, printClip, printCorners, printDepthMm, printUrlOk, rugLocalOutline } from "./rug-print";
import { ellipseOutline } from "./rug-shape";
import { printBody } from "@/lib/scene/rug-print";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;
const area = (poly: readonly { x: number; y: number }[]) => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a / 2);
};

// A first print: centred, upright, its proportion kept, 60% of what fits.
const wide = newPrint("/api/files/o/product/a.png", 0.5, { widthMm: 3000, depthMm: 2000 });
assert(wide.xMm === 0 && wide.yMm === 0 && wide.rotation === 0, "centred and upright");
assert(wide.widthMm === 1800 && printDepthMm(wide) === 900, `60% of the rug's width (${wide.widthMm})`);
const tall = newPrint("/api/files/o/product/a.png", 2, { widthMm: 3000, depthMm: 2000 });
assert(tall.widthMm === 600 && printDepthMm(tall) === 1200, `a tall picture fits the rug's depth (${tall.widthMm})`);

// Corners turn with it.
const turned = printCorners({ ...wide, rotation: 90 });
assert(near(turned[0].x, 450) && near(turned[0].y, -900), `turned a quarter (${JSON.stringify(turned[0])})`);

// Held on the rug.
const off = holdOnRug({ ...wide, xMm: 5000, yMm: -40 }, { widthMm: 3000, depthMm: 2000 });
assert(off.xMm === 1500 && off.yMm === -40, "its centre never leaves the rug");
const on = { ...wide, xMm: 10 };
assert(holdOnRug(on, { widthMm: 3000, depthMm: 2000 }) === on, "a print on the rug is the same object");

// Only a picture this app serves, numbers finite, a turn folded into (−180, 180].
assert(printUrlOk("/api/files/x/product/y.png") && printUrlOk("https://files.example/y.webp"), "own route and https");
assert(!printUrlOk("javascript:alert(1)") && !printUrlOk("data:image/png;base64,AA") && !printUrlOk("//evil/x.png") && !printUrlOk("http://x/y.png"), "never script, data, protocol-relative or http");
assert(cleanPrint({ ...wide, url: "javascript:1" }) === null, "a bad url is no print");
assert(cleanPrint({ ...wide, aspect: 0 }) === null && cleanPrint({ ...wide, xMm: Number.NaN }) === null, "bad numbers are no print");
const c = cleanPrint({ ...wide, widthMm: 1, rotation: 270 })!;
assert(c.widthMm === 50 && c.rotation === -90, `held to its range (${c.widthMm}, ${c.rotation})`);

// Clipped to the rug: a print on a rectangle wholly inside keeps its whole box; on a disc its corners go.
const rect = { id: "r", variantId: "rug", layer: "floor", quantity: 1, scale: 1, position: { x: 0, y: 0 }, rotation: 0 } as Placement;
const inside = printClip(wide, rugLocalOutline(rect, { widthMm: 3000, depthMm: 2000 }));
assert(near(area(inside), 1800 * 900, 10), `wholly on the rug (${area(inside)})`);
const disc = { ...rect, outline: ellipseOutline(2000, 2000).outline, edgeCurves: ellipseOutline(2000, 2000).edgeCurves } as Placement;
const square = { url: "/x.png", xMm: 0, yMm: 0, widthMm: 2000, aspect: 1, rotation: 0 };
const cut = printClip(square, rugLocalOutline(disc, { widthMm: 2000, depthMm: 2000 }));
assert(near(area(cut), Math.PI * 1000 * 1000, 2e4), `a square print on a round rug is the disc (${area(cut)})`);
const away = printClip({ ...square, xMm: 5000 }, rugLocalOutline(rect, { widthMm: 3000, depthMm: 2000 }));
assert(away.length < 3, "a print off the rug draws nothing");

// The reducer: laid, cleaned, taken off.
const doc = { tables: [], placements: [rect] } as never;
const laid = applyAction(doc, { type: "setPlacementPrint", id: "r", print: { ...wide, rotation: 400 } }) as { placements: Placement[] };
assert(laid.placements[0].print?.rotation === 40, "laid through cleanPrint");
const bad = applyAction(doc, { type: "setPlacementPrint", id: "r", print: { ...wide, url: "javascript:1" } });
assert(bad === doc, "a bad print changes nothing");
const off2 = applyAction(laid as never, { type: "setPlacementPrint", id: "r", print: null }) as { placements: Placement[] };
assert(!("print" in off2.placements[0]), "null takes it off");
console.log("rug-print: ok");

// The room: a film in the print's frame, the picture over the print's whole box even where the rug cuts it.
{
  const at = { at: { x: 1000, y: 500, z: 0 }, rotationDeg: 30 };
  const round = { ...disc, print: { ...square, xMm: 200, rotation: 15 } } as Placement;
  const film = printBody(round, { widthMm: 2000, depthMm: 2000 }, at, 12)!;
  assert(!!film && film.material.image?.fit === "stretch", "a stretched picture");
  assert(film.material.imageFrameMm?.w === 2000 && film.material.imageFrameMm.d === 2000, "spread over the print's own box");
  assert(near(film.at.rotationDeg, 45, 1e-6) && film.at.at.z > 12, `turned with the rug, over its top (${film.at.rotationDeg}, ${film.at.at.z})`);
  const part = film.parts[0];
  assert(part.shape === "extrude" && area(part.outline.outline) < 2000 * 2000 - 1e4, "cut by the rug's edge");
  assert(printBody({ ...round, print: { ...square, url: "data:x" } } as Placement, { widthMm: 2000, depthMm: 2000 }, at, 12) === null, "no film for a picture it may not show");
  assert(printBody(rect, { widthMm: 3000, depthMm: 2000 }, at, 12) === null, "no print, no film");
  console.log("rug-print (room): ok");
}
