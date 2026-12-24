// npm run check:rug-print — the self-check of ./rug-print.ts (EVE-129).
import type { Placement } from "@/lib/design-document/types";
import { apply as applyAction } from "@/lib/design-document/actions";
import { cleanPrint, holdOnRug, newPrint, printClip, printCorners, printDepthMm, printMayBeClear, printUrlOk, rugLocalOutline } from "./rug-print";
import { ellipseOutline } from "./rug-shape";
import { printBody } from "@/lib/scene/rug-print";
import { buildScene } from "@/lib/scene/build";
import { fixtureInput } from "@/lib/scene/fixture";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;
// One of this app's own files, as uploadFile names it: <org>/<kind>/<uuid>.<ext>.
const KEY = "0b6f3a52-1c1e-4b52-9f53-1e0c7a1d2b3c/product/7d2a9e14-5b6c-4f1a-8e3d-2c1b0a9f8e7d.png";
const OWN = `/api/files/${KEY}`;
process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://media.example.com";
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
const wide = newPrint(OWN, 0.5, { widthMm: 3000, depthMm: 2000 });
assert(wide.xMm === 0 && wide.yMm === 0 && wide.rotation === 0, "centred and upright");
assert(wide.widthMm === 1800 && printDepthMm(wide) === 900, `60% of the rug's width (${wide.widthMm})`);
const tall = newPrint(OWN, 2, { widthMm: 3000, depthMm: 2000 });
assert(tall.widthMm === 600 && printDepthMm(tall) === 1200, `a tall picture fits the rug's depth (${tall.widthMm})`);

// Corners turn with it.
const turned = printCorners({ ...wide, rotation: 90 });
assert(near(turned[0].x, 450) && near(turned[0].y, -900), `turned a quarter (${JSON.stringify(turned[0])})`);

// Held on the rug's SHAPE: a centre off it comes to the nearest point of its edge.
const box3x2 = rugLocalOutline({ id: "b", variantId: "rug", layer: "floor", quantity: 1, scale: 1, position: { x: 0, y: 0 }, rotation: 0 } as Placement, { widthMm: 3000, depthMm: 2000 });
const off = holdOnRug({ ...wide, xMm: 5000, yMm: -40 }, box3x2);
assert(off.xMm === 1500 && off.yMm === -40, "its centre never leaves the rug");
const on = { ...wide, xMm: 10 };
assert(holdOnRug(on, box3x2) === on, "a print on the rug is the same object");
{
  // On a round rug the box's corner is off the rug: held on the circle (PR #83 review).
  const ov = ellipseOutline(2000, 2000);
  const discLocal = rugLocalOutline({ id: "d", variantId: "rug", layer: "floor", quantity: 1, scale: 1, position: { x: 0, y: 0 }, rotation: 0, outline: ov.outline, edgeCurves: ov.edgeCurves, sizeMm: { widthMm: 2000, depthMm: 2000 } } as Placement, { widthMm: 2000, depthMm: 2000 });
  const held = holdOnRug({ ...wide, xMm: 950, yMm: 950 }, discLocal);
  assert(near(Math.hypot(held.xMm, held.yMm), 1000, 15), `a print in the box's corner comes onto the circle (${held.xMm}, ${held.yMm})`);
}

// Only a picture this app serves, numbers finite, a turn folded into (−180, 180].
assert(printUrlOk(OWN) && printUrlOk(`https://media.example.com/${KEY}`), "our own route and our own file store");
assert(!printUrlOk("javascript:alert(1)") && !printUrlOk("data:image/png;base64,AA") && !printUrlOk("//evil/x.png") && !printUrlOk("http://x/y.png"), "never script, data, protocol-relative or http");
// PR #83 review: a backslash is a slash to a browser; and no host but ours, however it is dressed.
assert(!printUrlOk("/\\evil.com/x.png") && !printUrlOk(`/\\evil.com/api/files/${KEY}`), "never /\\host (protocol-relative to a browser)");
assert(!printUrlOk("https://files.example/y.webp") && !printUrlOk(`https://evil.com/api/files/${KEY}`) && !printUrlOk(`https://media.example.com.evil.test/${KEY}`), "never another https host");
assert(!printUrlOk("/api/files/../../etc/passwd") && !printUrlOk("/api/files/x/product/y.png") && !printUrlOk(`${OWN}?x=1`), "only a key this app could have minted");
assert(cleanPrint({ ...wide, url: "javascript:1" }) === null, "a bad url is no print");
assert(cleanPrint({ ...wide, aspect: 0 }) === null && cleanPrint({ ...wide, xMm: Number.NaN }) === null, "bad numbers are no print");
const c = cleanPrint({ ...wide, widthMm: 1, rotation: 270 })!;
assert(c.widthMm === 50 && c.rotation === -90, `held to its range (${c.widthMm}, ${c.rotation})`);

// Clipped to the rug: a print on a rectangle wholly inside keeps its whole box; on a disc its corners go.
const rect = { id: "r", variantId: "rug", layer: "floor", quantity: 1, scale: 1, position: { x: 0, y: 0 }, rotation: 0 } as Placement;
const inside = printClip(wide, rugLocalOutline(rect, { widthMm: 3000, depthMm: 2000 }));
assert(near(area(inside), 1800 * 900, 10), `wholly on the rug (${area(inside)})`);
const disc = { ...rect, outline: ellipseOutline(2000, 2000).outline, edgeCurves: ellipseOutline(2000, 2000).edgeCurves } as Placement;
const square = { url: OWN, xMm: 0, yMm: 0, widthMm: 2000, aspect: 1, rotation: 0 };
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
assert(applyAction(laid as never, { type: "setPlacementPrint", id: "r", print: { ...laid.placements[0].print! } }) === laid, "the same print again changes nothing");

// A rug made smaller keeps its print on it (PR #83 review): every edit of size or shape holds it.
{
  const big = { ...rect, sizeMm: { widthMm: 3000, depthMm: 2000 }, print: { ...wide, xMm: 1200, yMm: 0 } } as Placement;
  const d0 = { tables: [], placements: [big] } as never;
  const small = (applyAction(d0, { type: "resizePlacement", id: "r", sizeMm: { widthMm: 1000, depthMm: 1000 } }) as { placements: Placement[] }).placements[0];
  assert(small.print!.xMm === 500 && small.print!.yMm === 0, `shrunk under an off-centre print: held on its edge (${small.print!.xMm})`);
  const rounded = (applyAction(d0, { type: "setPlacementCorners", id: "r", corners: [0, 900, 900, 0] }) as { placements: Placement[] }).placements[0];
  assert(!!rounded.print, "corners rounded: the print stays");
}

// An upload landing (PR #83 review): only its picture goes into the print the rug has NOW.
{
  const moved = { ...rect, print: { ...wide, xMm: 300, rotation: 30 } } as Placement;
  const d1 = { tables: [], placements: [moved] } as never;
  const NEW = OWN.replace(".png", ".webp");
  const swapped = (applyAction(d1, { type: "setPlacementPrintImage", id: "r", url: NEW, aspect: 1 }) as { placements: Placement[] }).placements[0].print!;
  assert(swapped.url === NEW && swapped.aspect === 1 && swapped.xMm === 300 && swapped.rotation === 30, "the picture changes; where it was moved and turned to stays");
  const removed = { tables: [], placements: [rect] } as never;
  assert(applyAction(removed, { type: "setPlacementPrintImage", id: "r", url: NEW, aspect: 1 }) === removed, "taken off while a replace uploaded: it stays off");
  const first = (applyAction(removed, { type: "setPlacementPrintImage", id: "r", url: NEW, aspect: 1, first: { ...wide, url: NEW } }) as { placements: Placement[] }).placements[0].print;
  assert(first?.url === NEW, "a first upload lays its new print");
  assert(applyAction(d1, { type: "setPlacementPrintImage", id: "r", url: "https://evil.com/x.png", aspect: 1 }) === d1, "a picture not ours lays nothing");
}
console.log("rug-print: ok");

// The room: a film in the print's frame, the picture over the print's whole box even where the rug cuts it.
{
  const at = { at: { x: 1000, y: 500, z: 0 }, rotationDeg: 30 };
  const round = { ...disc, print: { ...square, xMm: 200, rotation: 15 } } as Placement;
  const film = printBody(round, { widthMm: 2000, depthMm: 2000 }, at, 12)!;
  assert(!!film && film.material.image?.fit === "stretch", "a stretched picture");
  assert(film.material.imageAlpha === true, "its clear pixels show the rug — a logo on a clear PNG was a black square (2026-12-23)");
  // A JPEG has no clear pixels: its film's material is the one it always was, byte for byte.
  const jpeg = printBody({ ...round, print: { ...round.print!, url: OWN.replace(".png", ".jpg") } }, { widthMm: 2000, depthMm: 2000 }, at, 12)!;
  assert(!!jpeg && !("imageAlpha" in jpeg.material), "a JPEG print: no imageAlpha — its film draws exactly as before");
  assert(printMayBeClear(OWN) && printMayBeClear(OWN.replace(".png", ".webp")) && printMayBeClear(OWN.replace(".png", ".avif")), "a PNG, a WebP, an AVIF may be clear");
  assert(!printMayBeClear(OWN.replace(".png", ".jpg")) && !printMayBeClear(`https://media.example.com/${KEY.replace(".png", ".jpg")}`), "…a JPEG, on either address, never");
  assert(film.material.imageFrameMm?.w === 2000 && film.material.imageFrameMm.d === 2000, "spread over the print's own box");
  assert(near(film.at.rotationDeg, 45, 1e-6) && film.at.at.z > 12, `turned with the rug, over its top (${film.at.rotationDeg}, ${film.at.at.z})`);
  const part = film.parts[0];
  assert(part.shape === "extrude" && area(part.outline.outline) < 2000 * 2000 - 1e4, "cut by the rug's edge");
  assert(printBody({ ...round, print: { ...square, url: "data:x" } } as Placement, { widthMm: 2000, depthMm: 2000 }, at, 12) === null, "no film for a picture it may not show");
  assert(printBody(rect, { widthMm: 3000, depthMm: 2000 }, at, 12) === null, "no print, no film");
  // In the built room the film casts nothing (lib/scene/build.ts): a decal over the rug, whose own
  // shadow would lie under it, for the price of a depth program.
  const input = fixtureInput(true);
  const printed = { ...input, doc: { ...input.doc, placements: input.doc.placements.map((p) => (p.id === "p-rug" ? { ...p, print: square } : p)) } };
  const body = buildScene(printed).nodes.find((n) => n.kind === "body" && n.id === "p-rug~print");
  assert(body?.kind === "body" && body.castShadow === false && body.material.imageAlpha === true, "the room's film: cut along its clear pixels, casting no shadow");
  console.log("rug-print (room): ok");
}
