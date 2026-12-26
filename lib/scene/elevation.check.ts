// npm run check:elevation — the self-check of ./elevation.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Point } from "@/lib/studio/hall";
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent, Placement } from "@/lib/design-document/types";
import { rectOutline } from "@/lib/design-document/stage";
import { primeCatalog } from "@/lib/catalog/storage";
import { elevationOf, RUG_MM } from "./elevation";
import { pointInPolygon } from "@/lib/venues/faces";

// ponytail: self-check. Run: npm run check:elevation
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const podium: Product = { id: "podium", name: "פודיום עגול", category: "other", layer: "floor", dimensions: { diameterMm: 1500, heightMm: 300 }, categoryFields: {}, styleTags: [], variants: [] };
const rug: Product = { id: "rug", name: "שטיח", category: "rugs", layer: "floor", dimensions: { widthMm: 3000, depthMm: 2000, heightMm: 10 }, categoryFields: {}, styleTags: [], variants: [] };
const partition: Product = { id: "wall", name: "מחיצה", category: "other", layer: "floor", dimensions: { widthMm: 3000, depthMm: 100, heightMm: 2400 }, categoryFields: {}, styleTags: [], variants: [] };
primeCatalog([podium, rug, partition]);
const floor = (id: string, variantId: string, x: number, y: number): Placement => ({ id, variantId, layer: "floor", quantity: 1, position: { x, y }, rotation: 0, scale: 1 });
const stage: Placement = { ...floor("s", "", 0, 0), stage: { outline: rectOutline(6000, 4000), front: 0, heightMm: 500, decks: [] } };
const doc: DesignDocumentContent = {
  calibration: { mmPerUnit: 1 },
  tables: [],
  // The rug brought to the FRONT of the stage on the plan: it lies on the deck.
  placements: [stage, floor("pod", "podium", 1500, 0), { ...floor("rug", "rug", -1500, 0), order: 2_000_000 }, floor("part", "wall", 0, 5000)],
};
const terrace = { id: "terrace", kind: "structure", label: "", x: 20000, y: 0, widthMm: 4000, depthMm: 4000, heightMm: 1000, shape: "rect", rotationDeg: 0 } as const;
const el = elevationOf(doc, { nodes: [], walls: [], entrances: [], features: [terrace, { ...terrace, id: "tower", x: 30000, heightMm: 6000 }] });
const square = (x: number, y: number, s = 400): Point[][] => [[{ x: x - s / 2, y: y - s / 2 }, { x: x + s / 2, y: y - s / 2 }, { x: x + s / 2, y: y + s / 2 }, { x: x - s / 2, y: y + s / 2 }]];
assert(el.floorUnder(square(0, 1000)) === 500, "a thing on a stage stands on its deck");
assert(el.floorUnder(square(0, 3000)) === 0, "…and off it, on the floor");
assert(el.floorUnder(square(1500, 0)) === 800, "a thing on a podium on a stage stands on the podium's top: deck + podium");
assert(el.floorUnder(square(1500, 0, 1500), "pod") === 500, "…and the podium itself stands on the deck, never on its own top");
assert(el.floorUnder(square(-1500, 0)) === 500 + RUG_MM, "a rug on a stage adds its thickness");
assert(el.floorUnder(square(-2950, 1500, 400)) === 500, "more than half on the deck: on it");
assert(el.floorUnder(square(-3100, 1500, 400)) === 0, "a quarter on the deck: on the floor");
assert(el.floorUnder(square(20000, 0)) === 1000 && el.floorUnder(square(30000, 0)) === 0, "a low built terrace is a floor; a tall building is not stood on");
assert(el.floorUnder(square(0, 5000)) === 0, "a tall partition is not a platform");
// A carpet laid to an OUTLINE (lib/studio/cover.ts) — an L over the stage, its notch bare: read by
// the outline, not by its box.
const ell: Placement = {
  ...floor("ell", "rug", 0, 0),
  cover: { stageId: "s" }, // laid ON the stage: on its deck, though the plan's band would put it under
  sizeMm: { widthMm: 6000, depthMm: 4000 },
  outline: [{ x: -3000, y: -2000 }, { x: 3000, y: -2000 }, { x: 3000, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 2000 }, { x: -3000, y: 2000 }],
};
const onEll = elevationOf({ ...doc, placements: [stage, ell] }, { nodes: [], walls: [], entrances: [], features: [] });
assert(onEll.floorUnder(square(-1500, 1000)) === 500 + RUG_MM && onEll.floorUnder(square(1500, 1000)) === 500, "on an outline carpet a thing stands a rug higher; in its notch, on the bare deck");
assert(onEll.rugBase("ell") === 500, "a carpet laid on a stage lies on its deck");
assert(el.rugBase("rug") === 500 && el.rugBase("pod") === undefined, "a rug the plan paints over a stage lies on its deck");

// A RUG UNDER A STAGE (EVE-124). Left in its band, the plan paints the stage over it: the rug lies
// on the floor beneath the stage, a thing on the deck over it stands on the deck — not a rug's
// thickness above it — and a thing on the part of the rug that shows stands on the rug.
const under = elevationOf(
  { ...doc, placements: [stage, floor("rug", "rug", -1500, 0), { ...floor("half", "rug", -3500, 0) }] },
  { nodes: [], walls: [], entrances: [], features: [] },
);
assert(under.rugBase("rug") === 0, "a rug wholly under a stage lies on the floor beneath it");
assert(under.rugBase("half") === 0, "…and so does one running out from under it");
assert(under.floorUnder(square(-1500, 0)) === 500 && under.floorZ({ x: -1500, y: 0 }) === 500, "a thing on the deck over the rug stands on the deck");
assert(under.floorUnder(square(-4500, 0)) === RUG_MM && under.floorZ({ x: -4500, y: 0 }) === RUG_MM, "a thing on the part of the rug that shows stands on the rug");
// The same rug brought in front of the stage lies on its deck, and lifts what stands on it there.
const over = elevationOf({ ...doc, placements: [stage, { ...floor("rug", "rug", -1500, 0), order: 2_000_000 }] }, { nodes: [], walls: [], entrances: [], features: [] });
assert(over.rugBase("rug") === 500 && over.floorUnder(square(-1500, 0)) === 500 + RUG_MM, "a rug brought in front of the stage lies on the deck");
// A rug on a rug lies a rug higher, and what stands on both stands on the top one.
const pile = elevationOf(
  { ...doc, placements: [{ ...floor("big", "rug", 0, 20000), sizeMm: { widthMm: 6000, depthMm: 6000 } }, floor("small", "rug", 0, 20000)] },
  { nodes: [], walls: [], entrances: [], features: [] },
);
assert(pile.rugBase("big") === 0 && pile.rugBase("small") === RUG_MM, "a rug laid over another lies a rug higher");
assert(pile.floorUnder(square(0, 20000)) === 2 * RUG_MM && pile.floorUnder(square(2500, 20000)) === RUG_MM, "…and a thing on both stands on the top one");
// The box asked before the polygon (2026-12-11, EVE-116) changes no answer: off the rug, every
// point's floor is the highest platform holding it, asked polygon by polygon — right at the
// platforms' corners and edges too, where a box and its polygon meet.
const brute = (p: Point) => el.platforms.reduce((z, s) => (s.topMm > z && pointInPolygon(p, s.outline) ? s.topMm : z), 0);
const probes: Point[] = [];
for (const s of el.platforms) for (const c of s.outline) for (const dx of [-1.5, -1, -0.5, 0, 0.5, 1, 1.5]) for (const dy of [-1.5, 0, 1.5]) probes.push({ x: c.x + dx, y: c.y + dy });
for (let x = -4000; x <= 33000; x += 250) for (let y = -6000; y <= 6000; y += 250) probes.push({ x, y });
const offRug = (p: Point) => !(p.x >= -3001 && p.x <= 1 && p.y >= -1001 && p.y <= 1001);
for (const p of probes.filter(offRug)) assert(el.floorZ(p) === brute(p), `floorZ asks the box first and answers as the polygons do (${p.x}, ${p.y})`);
// A MIRRORED rug lies mirrored, as the room and the plan draw it (EVE-184): its bowed side is on the
// other side, and a thing standing there stands on the rug.
const bowed = (mirrored: boolean) =>
  elevationOf({ ...doc, placements: [{ ...floor("bow", "rug", 0, 20000), bows: [0, 0.25, 0, 0], ...(mirrored ? { mirrored: true } : {}) }] }, { nodes: [], walls: [], entrances: [], features: [] });
assert(bowed(false).floorUnder(square(1800, 20000, 200)) === RUG_MM && bowed(false).floorUnder(square(-1800, 20000, 200)) === 0, "a rug bowed on its right lifts what stands on the bow");
assert(bowed(true).floorUnder(square(-1800, 20000, 200)) === RUG_MM && bowed(true).floorUnder(square(1800, 20000, 200)) === 0, "a MIRRORED bowed rug lifts what stands on its bow, now on its left");
console.log("scene elevation ok");
