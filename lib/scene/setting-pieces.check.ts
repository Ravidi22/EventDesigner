// npm run check:scene-setting-pieces — the self-check of ./setting-pieces.ts (EVE-132): a table's
// PLACE SETTING built in the room from its catalog rows, one instanced geometry per piece kind.
import type { Product } from "../catalog/types";
import type { PlaceSetting } from "../design-document/types";
import { fromSeat, pieceRotation, type SeatFrame } from "../design-document/place-setting";
import { piecePartsOf, settingInstances } from "./setting-pieces";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("  ok   " + m);
};

const row = (id: string, category: string, dimensions: Partial<Product["dimensions"]>, appearance: Record<string, unknown> = {}) =>
  ({ id, name: id, category, layer: "table", dimensions: { heightMm: 20, ...dimensions }, appearance: { content: "none", ...appearance }, variants: [] }) as unknown as Product;
const plateProfile = [
  { r: 0, z: 0 },
  { r: 0.62, z: 0 },
  { r: 0.7, z: 0.35 },
  { r: 0.93, z: 1 },
  { r: 1, z: 1 },
];
const ROWS: Record<string, Product> = {
  charger: row("charger", "plates", { diameterMm: 330, heightMm: 20 }, { material: "metal", style: { fill: "#c9a75c" }, revolve: plateProfile }),
  dinner: row("dinner", "plates", { diameterMm: 270, heightMm: 25 }, { material: "ceramic", revolve: plateProfile }),
  napkin: row("napkin", "napkins", { widthMm: 120, depthMm: 200, heightMm: 20 }, { material: "linen" }),
  fork: row("fork", "cutlery", { widthMm: 25, depthMm: 200, heightMm: 15 }, { symbolStyle: "fork", material: "metal" }),
  knife: row("knife", "cutlery", { widthMm: 22, depthMm: 230, heightMm: 10 }, { symbolStyle: "knife", material: "metal" }),
  spoon: row("spoon", "cutlery", { widthMm: 40, depthMm: 190, heightMm: 20 }, { symbolStyle: "spoon", material: "metal" }),
  water: row("water", "tableware", { diameterMm: 85, heightMm: 180 }, { material: "glass-clear" }),
  wine: row("wine", "tableware", { diameterMm: 80, heightMm: 200 }, { material: "glass-clear" }),
  ring: row("ring", "napkin-rings", { diameterMm: 50, heightMm: 40 }, { material: "metal" }),
  menu: row("menu", "menus", { widthMm: 100, depthMm: 210, heightMm: 2 }, { material: "paper" }),
  mat: row("mat", "placemats", { diameterMm: 380, heightMm: 0 }, { material: "rattan" }),
};
const look = (v: string) => (ROWS[v] ? { product: ROWS[v] } : undefined);

for (const [k, p] of Object.entries(ROWS)) assert(piecePartsOf(p, k).length > 0, `${k} is built of parts`);
assert(piecePartsOf(ROWS.napkin, "napkin", "ring").length !== piecePartsOf(ROWS.napkin, "napkin").length || JSON.stringify(piecePartsOf(ROWS.napkin, "napkin", "ring")) !== JSON.stringify(piecePartsOf(ROWS.napkin, "napkin")), "a napkin in a ring is built otherwise than a flat one");
const zTop = (parts: ReturnType<typeof piecePartsOf>) => Math.max(...parts.map((q) => ("h" in q ? q.at.z + q.h : q.shape === "lathe" ? q.at.z + Math.max(...q.profile.map((p) => p.z)) : q.at.z)));
assert(zTop(piecePartsOf(ROWS.water, "water")) > 150, "a water glass stands its height");
assert(zTop(piecePartsOf(ROWS.fork, "fork")) < 30, "cutlery lies flat");

const classic: PlaceSetting = {
  pieces: [
    { id: "c", variantId: "charger", x: 0, y: 180, rotationDeg: 0, venue: true },
    { id: "d", variantId: "dinner", x: 0, y: 180, rotationDeg: 0, venue: true, on: "c" },
    { id: "n", variantId: "napkin", x: 0, y: 180, rotationDeg: 0, on: "d" },
    { id: "f", variantId: "fork", x: -195, y: 180, rotationDeg: 0 },
    { id: "k", variantId: "knife", x: 195, y: 180, rotationDeg: 0 },
    { id: "s", variantId: "spoon", x: 235, y: 180, rotationDeg: 0 },
    { id: "w", variantId: "water", x: 125, y: 405, rotationDeg: 0 },
    { id: "v", variantId: "wine", x: 205, y: 365, rotationDeg: 0 },
    { id: "x", variantId: "gone-row", x: 0, y: 0, rotationDeg: 0 },
  ],
};
// Twelve places round a 1.8 m round at the origin, each looking at the middle.
const frames: SeatFrame[] = Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30 * Math.PI) / 180;
  return { origin: { x: Math.cos(a) * 900, y: Math.sin(a) * 900 }, angleDeg: i * 30 + 180 };
});
const reqs = settingInstances(classic, frames, 750, look);
const keys = new Set(reqs.map((r) => r.key));
assert(keys.size === 8, `one geometry per piece kind — 8 kinds, the missing row skipped (${keys.size})`);
assert(reqs.length === 8 * 12, `…an instance of each at every place (${reqs.length})`);
const twenty = settingInstances(classic, [...frames, ...frames.map((f) => ({ ...f, origin: { x: f.origin.x + 2500, y: f.origin.y } }))], 750, look);
assert(new Set(twenty.map((r) => r.key)).size === 8 && twenty.length === 8 * 24, "a second table adds instances, never geometries");

const at = (pieceId: string, place: number) => reqs.find((r) => r.pieceId === pieceId && r.place === place)!.at;
const f0 = frames[3];
const fork = classic.pieces[3];
const want = fromSeat(f0, fork);
assert(Math.abs(at("f", 3).at.x - want.x) < 1e-6 && Math.abs(at("f", 3).at.y - want.y) < 1e-6, "a piece stands where the sketch draws it (fromSeat)");
assert(Math.abs(at("f", 3).rotationDeg - pieceRotation(f0, fork)) < 1e-6, "…turned as the sketch turns it");
assert(at("c", 0).at.z === 750 && at("d", 0).at.z > 750 && at("n", 0).at.z > at("d", 0).at.z, "the plate stands on the charger, the napkin on the plate");
assert(reqs.every((r) => r.castShadow === false), "no piece casts a shadow");
console.log("scene-setting-pieces: all good");
