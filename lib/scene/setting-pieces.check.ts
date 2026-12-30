// npm run check:scene-setting-pieces — the self-check of ./setting-pieces.ts (EVE-132): a table's
// PLACE SETTING built in the room from its catalog rows, one instanced geometry per piece kind.
import type { Product } from "../catalog/types";
import type { PlaceSetting } from "../design-document/types";
import { fromSeat, pieceRotation, type SeatFrame } from "../design-document/place-setting";
import { cutleryOutline, METAL_HEX } from "../catalog/piece-look";
import { withResolved } from "../studio/catalog-resolver";
import { hasItemScene } from "./has-item-scene";
import { ITEM_ID, itemScene } from "./item-scene";
import { pieceBuild, piecePartsOf, setBuild, settingInstances } from "./setting-pieces";
import type { Part } from "./types";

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

// ── round 2 (EVE-147): the pieces built from their design ──
const designed = (p: Product, piece: Record<string, unknown>) => ({ ...p, appearance: { ...p.appearance!, piece } }) as Product;
type Skin = Extract<Part, { shape: "sheet" }>;
const skins = (parts: Part[]) => parts.filter((q): q is Skin => q.shape === "sheet");
const [beads] = skins(piecePartsOf(designed(ROWS.charger, { rim: "beaded" }), "charger"));
assert(!!beads && beads.closed === true && beads.rows.length >= 4 * 40, `a beaded charger has its bead ring, one skin (${beads?.rows.length})`);
assert(beads.rows.flat().every((q) => Math.hypot(q.x, q.y) > 165 * 0.85), "…round its flange");
const banded = piecePartsOf(designed(ROWS.dinner, { band: "gold" }), "dinner");
const torus = banded.find((q) => q.shape === "torus");
assert(!!torus && torus.material?.kind === "metal" && torus.material.colour === METAL_HEX.gold, "a gold-banded plate has a gold metal torus");
assert(!!torus && torus.shape === "torus" && torus.at.z + torus.tube >= 25 * 0.9 && torus.r > 135 * 0.9, "…at its lip");
const scal = piecePartsOf(designed(ROWS.dinner, { rim: "scalloped" }), "dinner").find((q) => q.shape === "lathe");
assert(!!scal && scal.shape === "lathe" && scal.relief?.rim === "scalloped" && (scal.relief.rimDepthMm ?? 0) >= 2, "a scalloped plate's lathe has a scalloped lip, deep enough to see");
const forkParts = piecePartsOf(ROWS.fork, "fork");
assert(skins(forkParts).length === 5 && forkParts.every((q) => q.shape === "sheet" && q.closed), "a fork is its handle and four tines, each a solid");
{
  // In plan it keeps to the outline the sketch draws; from the side it is a curve, not a plate of metal.
  const all = skins(forkParts).flatMap((q) => q.rows.flat());
  const plan = cutleryOutline("fork", "classic", 25, 200);
  assert(Math.max(...all.map((q) => Math.abs(q.x))) <= Math.max(...plan.map((q) => q.x)) + 0.6 && Math.abs(Math.min(...all.map((q) => q.y)) + 100) < 1 && Math.abs(Math.max(...all.map((q) => q.y)) - 100) < 1, "…as wide and as long as the plan's outline");
  const zs = all.map((q) => q.z);
  assert(Math.min(...zs) >= -0.01 && Math.max(...zs) > 6 && Math.max(...zs) < 16, `…resting on the table and arched over it (${Math.max(...zs).toFixed(1)})`);
}
assert(forkParts[0].material?.kind === "metal" && forkParts[0].material.colour === METAL_HEX.silver, "…in silver metal");
const goldFork = piecePartsOf(ROWS.fork, "fork", undefined, "#c9a24a")[0];
assert(goldFork.material?.colour === METAL_HEX.gold, "the same fork in a gold shade is gold (DECIDE 5)");
const matte = piecePartsOf(designed(ROWS.fork, { shine: "matte" }), "fork")[0];
assert(matte.material?.shine === "matte", "a matte fork is matte");
const fluteRow = row("flute", "tableware", { diameterMm: 70, heightMm: 230 }, { material: "glass-clear", piece: { form: "flute" } });
const fl = piecePartsOf(fluteRow, "flute").find((q) => q.shape === "lathe") as Extract<Part, { shape: "lathe" }>;
assert(Math.max(...fl.profile.map((q) => q.z)) >= 0.9 * 230 && Math.max(...fl.profile.map((q) => q.r)) <= 35 + 1e-9, "a flute stands its height inside its ⌀");
assert(fl.material?.kind === "glass" || fl.material?.kind === "crystal", "…in glass");
const goldGlass = piecePartsOf(designed(ROWS.wine, { band: "gold" }), "wine").some((q) => q.shape === "torus" && q.material?.colour === METAL_HEX.gold);
assert(goldGlass, "a gold-rimmed glass wears its band");
const ribbed = piecePartsOf({ ...ROWS.water, appearance: { ...ROWS.water.appearance!, glass: { relief: "ribbed" } } } as Product, "water").find((q) => q.shape === "lathe");
assert(!!ribbed && ribbed.shape === "lathe" && ribbed.relief?.kind === "ribbed", "a ribbed glass is pressed (GlassSpec relief)");
const beadedRing = piecePartsOf(row("ring2", "napkin-rings", { diameterMm: 50, heightMm: 40 }, { material: "metal", piece: { form: "beaded" } }), "ring2");
assert(skins(beadedRing).length === 3 && skins(beadedRing)[1].rows.length > 4 * 12, "a beaded napkin ring is two rows of beads on a hoop");
const nothing = piecePartsOf(row("p0", "plates", { diameterMm: 0, heightMm: 0 }), "p0");
assert(JSON.stringify(nothing).indexOf("null") < 0 && !/NaN/.test(JSON.stringify(nothing)), "a plate of no size builds no NaN (Review Focus 3)");

// One builder: the catalog viewer builds a piece as the room does.
const viewerParts = (p: Product) =>
  itemScene(p)
    .scene.nodes.filter((n) => n.kind === "body" && n.tag?.id === ITEM_ID)
    .flatMap((n) => (n.kind === "body" ? n.parts.filter((q) => (q.material ?? n.material).kind !== "contact") : []));
for (const k of ["charger", "fork", "water", "napkin"]) {
  const want = pieceBuild(ROWS[k], k).parts.filter((q) => q.material?.kind !== "contact").map((q) => q.shape).sort().join(",");
  const got = viewerParts({ ...ROWS[k], id: k }).map((q) => q.shape).sort().join(",");
  assert(got === want, `the viewer builds ${k} as the room does (${got} vs ${want})`);
}

// The napkin goes THROUGH its ring: the ring stands round the gathered waist, not on top of it.
{
  const through: PlaceSetting = { pieces: [{ id: "n", variantId: "napkin", x: 0, y: 180, rotationDeg: 0, fold: "ring" }, { id: "r", variantId: "ring", x: 0, y: 180, rotationDeg: 0, on: "n" }] };
  const laid = settingInstances(through, [frames[0]], 750, look);
  const ring = laid.find((q) => q.pieceId === "r")!;
  const waist = skins(laid.find((q) => q.pieceId === "n")!.parts)[0].rows.flat().filter((q) => Math.abs(q.y) < 6);
  const inner = Math.min(...skins(ring.parts)[0].rows.flat().map((q) => Math.hypot(q.x, q.z - 25)));
  assert(waist.length > 20 && waist.every((q) => Math.hypot(q.x, q.z + 750 - ring.at.at.z - 25) < inner + 1.5), "a napkin drawn through a ring passes inside it");
}
// Every solid is closed and faces out, and what nothing is laid on is marked so (scene-forms.ts).
for (const k of ["fork", "knife", "spoon", "napkin", "ring"]) for (const q of skins(piecePartsOf(ROWS[k], k))) assert(q.closed === true && q.rows.every((r) => r.length === q.rows[0].length && r.every((v) => Number.isFinite(v.x + v.y + v.z))), `${k}: a closed skin of even rows`);
assert(at("f", 0) && reqs.filter((r) => r.tag.loose).every((r) => ["f", "k", "s", "w", "v"].includes(r.pieceId)) && reqs.some((r) => r.tag.loose), "cutlery and glasses are loose, the stack is not");

// A set has a 3D: one place on a square of cloth.
const setRow = { id: "set", name: "set", category: "place-settings", layer: "table", dimensions: { widthMm: 600, depthMm: 450, heightMm: 0 }, appearance: { shape: "rect", content: "none", symbol: false, setting: classic }, categoryFields: {}, styleTags: [], variants: [] } as unknown as Product;
assert(hasItemScene(setRow) === true, "a set with pieces has a 3D");
assert(hasItemScene({ ...setRow, appearance: { ...setRow.appearance!, setting: undefined } }) === false, "…an empty one has none");
const sb = setBuild(setRow, look);
assert(sb.parts.length >= 1 && sb.instanced.length === 8, `a set's 3D: its cloth and one of each piece (${sb.instanced.length})`);
const rows = Object.entries(ROWS).map(([id, p]) => ({ ...p, id, variants: [] }) as Product);
assert(withResolved(rows, () => setBuild(setRow, (v) => (ROWS[v] ? { product: ROWS[v] } : undefined)).instanced.length) === 8, "…whoever resolves the rows");
// #85 review: the instance key names everything the body is built from.
{
  const keyOf = (product: Product) => settingInstances({ pieces: [{ id: "a", variantId: product.id, x: 0, y: 0, rotationDeg: 0 }] }, [{ origin: { x: 0, y: 0 }, angleDeg: 0 }], 750, () => ({ product }))[0].key;
  const base = row("cup", "plates", { diameterMm: 200, heightMm: 20 }, { material: "ceramic", style: { fill: "#ffffff" } });
  assert(keyOf(base) !== keyOf({ ...base, appearance: { ...base.appearance!, style: { fill: "#223344" } } }), "a row whose colour changed gets a new key");
  assert(keyOf(base) !== keyOf({ ...base, appearance: { ...base.appearance!, revolve: plateProfile } }), "…and one whose traced profile changed");
  // A stored piece the cleaner reduces to nothing keeps the row's own traced profile.
  const traced = row("traced", "tableware", { diameterMm: 80, heightMm: 200 }, { material: "glass-clear", revolve: [{ r: 0, z: 0 }, { r: 0.5, z: 0 }, { r: 1, z: 1 }] });
  const lathe = (p: Product) => JSON.stringify(piecePartsOf(p, p.id).find((q) => q.shape === "lathe"));
  assert(lathe({ ...traced, appearance: { ...traced.appearance!, piece: {} } }) === lathe(traced), "…a piece of {} is no design: the traced profile stays");
  // What stands on a plate built from its own profile stands on THAT profile's well.
  const well = row("well", "plates", { diameterMm: 270, heightMm: 30 }, { material: "ceramic", revolve: [{ r: 0, z: 0.2 }, { r: 0.6, z: 0.2 }, { r: 0.7, z: 0 }, { r: 1, z: 1 }, { r: 0.8, z: 0.5 }, { r: 0, z: 0.5 }] });
  const stack = settingInstances({ pieces: [{ id: "w", variantId: "well", x: 0, y: 0, rotationDeg: 0 }, { id: "n", variantId: "napkin", x: 0, y: 0, rotationDeg: 0, on: "w" }] }, [{ origin: { x: 0, y: 0 }, angleDeg: 0 }], 0, (v) => (v === "well" ? { product: well } : look(v)));
  const z = stack.find((s) => s.pieceId === "n")?.at.at.z;
  assert(z !== undefined && Math.abs(z - 15) < 0.5, `…a napkin on it stands on its own well, 15 mm up (got ${z})`);
}
console.log("scene-setting-pieces: all good");
