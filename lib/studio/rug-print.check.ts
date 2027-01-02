// npm run check:rug-print — the self-check of ./rug-print.ts (EVE-129).
import { emptyDocument, type Placement } from "@/lib/design-document/types";
import { apply as applyAction } from "@/lib/design-document/actions";
import { existsSync } from "node:fs";
import { READY_PRINTS, readyPrint, cleanPrint, holdOnRug, newPrint, printClip, printCorners, printDepthMm, printUrlOk, rugLocalOutline } from "./rug-print";
import { ellipseOutline } from "./rug-shape";
import { rugInRoom } from "./rug-join";
import { printBody } from "@/lib/scene/rug-print";
import { buildScene } from "@/lib/scene/build";
import { fixtureInput } from "@/lib/scene/fixture";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RugPrintImage } from "@/components/rug-print-image";
import { ItemSurface } from "@/components/surface-fill";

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
assert(READY_PRINTS.every((p) => printUrlOk(p.url) && existsSync(`public${p.url}`)) && !printUrlOk("/prints/other.webp") && !printUrlOk("/prints/medallion.webp?x=1"), "Eve's own prints, and no other path of the site");
assert(readyPrint("medallion", { widthMm: 6400, depthMm: 5000 }).widthMm === 5000 && !!cleanPrint(readyPrint("medallion", { widthMm: 6400, depthMm: 5000 })), "a ready print covers the rug");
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
  // A JPEG has no clear pixels, but its film lies over the rug all the same (EVE-169): the rug shows
  // through it until the photo is in — it drew a near-black rectangle while it loaded.
  const jpeg = printBody({ ...round, print: { ...round.print!, url: OWN.replace(".png", ".jpg") } }, { widthMm: 2000, depthMm: 2000 }, at, 12)!;
  assert(!!jpeg && jpeg.material.imageAlpha === true, "a JPEG print: a film over the rug too — the rug, never black, until its picture is in");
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

// A MIRRORED rug on the PLAN (EVE-184, Ravid 2026-12-26: a printed picture is on one face and never
// reads backwards; mirroring a rug turns its SHAPE over only). The studio's CarpetNode and the printed
// map draw a mirrored rug inside a mirrored <g>, so the outline, the contour and the print's FRAME go
// where the mirror puts them — and each picture is turned back across its own box inside it.
{
  const markup = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement("svg", null, el));
  const flippedImage = (html: string, transform: string) => new RegExp(`<image[^>]*transform="${transform.replace(/[()]/g, "\\$&")}"`).test(html);
  const unturned = (html: string) => /<image/.test(html) && !/<image[^>]*transform=/.test(html);
  const clip = rugLocalOutline(rect, { widthMm: 3000, depthMm: 2000 });
  const print = { ...square, xMm: 600, widthMm: 1000, rotation: 20 };
  const plainPrint = markup(createElement(RugPrintImage, { print, clip }));
  const mirroredPrint = markup(createElement(RugPrintImage, { print, clip, mirrored: true }));
  assert(unturned(plainPrint), "a plain rug's print is drawn as it is");
  assert(flippedImage(mirroredPrint, "scale(-1 1)"), "a mirrored rug's print is turned back across its own box: it reads as printed");
  assert(mirroredPrint.includes('transform="translate(600 0) rotate(20)"'), "…in the same frame, which the rug's mirrored <g> carries to where the mirror puts it");
  const mono = markup(createElement(RugPrintImage, { print, clip, mono: true, mirrored: true }));
  assert(flippedImage(mono, "scale(-1 1)"), "the B&W map's grey print reads as printed too");
  // Its own surface picture (MapAppearance.textureImage), stretched over the rug: turned back across
  // the box; tiled: each copy across its own cell.
  const surface = (fit: "stretch" | "tile", mirrored: boolean) =>
    markup(createElement(ItemSurface, { appearance: { textureImage: { url: OWN, fit, tileMm: 400 } }, footprint: { kind: "rect", widthMm: 3000, depthMm: 2000 }, seed: "r", mirrored }));
  assert(unturned(surface("stretch", false)) && unturned(surface("tile", false)), "a plain rug's own picture is drawn as it is");
  assert(flippedImage(surface("stretch", true), "translate(3000 0) scale(-1 1)"), "a mirrored rug's own stretched picture is turned back across its box");
  assert(flippedImage(surface("tile", true), "translate(400 0) scale(-1 1)"), "a mirrored rug's tiled picture: each copy turned back across its own cell");
  // A mirrored FREE rug's side bent on the plan is bent in its own frame (`ownFrame`): it stays mirrored,
  // its print where it was. An outline drawn anew in the room comes the way it was drawn: the mirror goes.
  const free = { ...rect, mirrored: true, outline: [{ x: -1500, y: -1000 }, { x: 1500, y: -1000 }, { x: 0, y: 1000 }], sizeMm: { widthMm: 3000, depthMm: 2000 }, print: { ...print, rotation: 0, widthMm: 400 } } as Placement;
  const d0 = { ...emptyDocument(), placements: [free] };
  const bent = applyAction(d0, { type: "setPlacementOutline", id: "r", shape: { outline: free.outline!, edgeCurves: [{ c1: { x: -500, y: -1400 }, c2: { x: 500, y: -1400 } }, null, null] }, position: free.position, rotation: 0, ownFrame: true }) as { placements: Placement[] };
  assert(bent !== d0 && bent.placements[0].mirrored === true && bent.placements[0].print?.xMm === 600, "a mirrored rug's side bent on the plan keeps its mirror and its print");
  // An UNEVEN bend moves the box round the curves (its cx), and the rug is recentred on it: a mirrored
  // rug is carried by that centre AS MIRRORED, so nothing but the bent side moves in the room — every
  // corner stays where it was (PR #169's review: carried unmirrored, it slid sideways by 2·cx).
  const turned = { ...free, position: { x: 4000, y: -1500 }, rotation: 30 } as Placement;
  const before = rugInRoom(turned, turned.sizeMm!);
  const outward = [null, { c1: { x: 3000, y: 1167 }, c2: { x: 2500, y: 1833 } }, null];
  const dT = { ...emptyDocument(), placements: [turned] };
  const unevenly = (applyAction(dT, { type: "setPlacementOutline", id: "r", shape: { outline: turned.outline!, edgeCurves: outward }, position: turned.position, rotation: 30, ownFrame: true }) as { placements: Placement[] }).placements[0];
  const after = rugInRoom(unevenly, unevenly.sizeMm!);
  const moved = before.map((q) => Math.min(...after.map((r) => Math.hypot(r.x - q.x, r.y - q.y))));
  assert(
    unevenly.mirrored === true && Math.abs(unevenly.outline![0].x - turned.outline![0].x) > 100 && moved.every((d) => d < 1),
    `a mirrored rug bent unevenly stays where it was: its corners do not move in the room (moved ${moved.map((d) => d.toFixed(0)).join(", ")} mm)`,
  );
  const drawn = applyAction(d0, { type: "setPlacementOutline", id: "r", shape: { outline: [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 0, y: 1500 }] }, position: { x: 0, y: 0 }, rotation: 0 }) as { placements: Placement[] };
  assert(!drawn.placements[0].mirrored, "an outline drawn anew in the room is laid as drawn: no mirror");
  console.log("rug-print (mirrored, plan): ok");
}
