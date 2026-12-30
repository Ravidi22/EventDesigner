// npm run check:scene — the fixture (./fixture.ts) built by ./build.ts, asserted by hand. Its own
// file because the fixture primes the catalog, which nothing a page imports may do — build.ts is
// imported by the scene screens, this is imported by nobody.
//
// Each module also checks itself (check:envelope, check:tables, check:items, check:flowers,
// check:floor-kinds, check:overhead, check:stage). This one checks the WIRING: that the build hands
// every placement to the right builder, at the right height, and that the pieces agree — a chair
// on a banquette shares its geometry with the chairs round the tables, a vase on a banquette stands
// on its top, a chandelier hangs where its row says.
// (Kept as a *.check.ts so it never ships in the browser bundle — EVE-54.)
import { buildScene, wallCurtainTop } from "./build";
import { FIXTURE_PRODUCTS, fixtureInput, SECRET_PRICE } from "./fixture";
import { primeCatalog } from "@/lib/catalog/storage";
import { DEFAULT_SETTINGS, DOOR_HEIGHT_MM, KERB_MM, transform, vec3, type BodyNode } from "./types";
import { chairLookOfRow, chairRequest } from "./items";
import { emptyDocument, type Placement } from "@/lib/design-document/types";
import { EMPTY_PLAN } from "@/lib/events/plan";
import type { Product } from "@/lib/catalog/types";
import { resolve, withResolved } from "@/lib/studio/catalog-resolver";
import { itemProductId } from "@/lib/venues/item";
import { bulgeToCurve } from "@/lib/studio/geometry";
import { newItemFeature } from "@/lib/venues/structure";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const near = (a: number, b: number, eps = 1) => Math.abs(a - b) < eps;
const scene = buildScene(fixtureInput(true));
const bodies = scene.nodes.filter((n): n is BodyNode => n.kind === "body");
const byType = (type: string) => bodies.filter((b) => b.tag.type === type);
const ofId = (id: string) => bodies.filter((b) => b.id === id || b.tag.id === id);
const minZ = (parts: { at: { z: number } }[]) => Math.min(...parts.map((q) => q.at.z));
const topOf = (part: { shape: string; at: { z: number }; h?: number }) => part.at.z + (part.h ?? 0);

// ── the envelope ──────────────────────────────────────────────────────────────────────────────
assert(byType("floor").length === 2, `two zone floors (got ${byType("floor").length})`);
assert(byType("ground").length === 1, "one ground plane");
assert(byType("ceiling").length === 1 && scene.roofedMm === 4000, "the hall has one ceiling at 4 m and it is the tallest roofed zone");
const wallTops = byType("wall").flatMap((b) => b.parts.map(topOf));
assert(wallTops.some((h) => near(h, 4000)), "the hall's walls stand 4 m");
assert(wallTops.some((h) => near(h, KERB_MM)), "the terrace's edges are kerbs");
// The same walls are handed to the camera, at the heights they are built (camera-rules.ts uprightEye).
const shared = scene.walls?.find((w) => near(w.a.x, 20000) && near(w.b.x, 20000));
assert(scene.walls?.length === 7 && shared?.topMm === 4000, "the camera is handed every wall, the one between the hall and the terrace at 4 m");
assert(scene.walls!.filter((w) => near(w.topMm, KERB_MM)).length === 3, "the terrace's edges reach the camera as kerbs it passes over");
const bowed = fixtureInput(true);
bowed.structure = { ...bowed.structure, walls: bowed.structure.walls.map((w) => (w.id === "w-shared" ? { ...w, curve: bulgeToCurve({ x: 20000, y: 0 }, { x: 20000, y: 12000 }, { x: 21500, y: 6000 }) } : w)) };
assert((buildScene(bowed).walls?.length ?? 0) > 10, "a bowed wall reaches the camera as its chords");
const door = byType("door");
// The wall over the door is the wall's own face, cut from the floor to 2.1 m (EVE-168): no lintel body.
const faces = byType("wall").flatMap((b) => b.parts).flatMap((q) => (q.shape === "panel" ? q.face.flatMap((o) => o.outline.map((p) => q.faceHeightMm / 2 - p.y)) : []));
assert(faces.some((up) => near(up, DOOR_HEIGHT_MM)), "the wall is cut round the door up to 2.1 m");
assert(!bodies.some((b) => b.id.startsWith("door:")), "the wall over the door is the wall's own face, no lintel body");
assert(door.filter((b) => b.id.startsWith("door-leaf")).flatMap((b) => b.parts).length === 2, "the double door stands open on two leaves");
// The terrace's pool is cut out of the lawn it lies in; the hall's floor is whole.
const terrace = ofId("z-terrace").find((b) => b.tag.type === "floor")!;
const hall = ofId("z-hall").find((b) => b.tag.type === "floor")!;
const holes = (b: BodyNode) => b.parts.reduce((n, q) => n + (q.shape === "plane" ? (q.holes?.length ?? 0) : 0), 0);
assert(holes(terrace) === 1 && holes(hall) === 0, "the pool is a hole in the terrace's floor and nowhere else");
// The venue's tree and palm are instanced plants; its chair rows are twelve dining chairs.
assert(bodies.some((b) => b.id.startsWith("i:plant:tree")) && bodies.some((b) => b.id.startsWith("i:plant:palm")), "the venue's tree and palm stand on the terrace");

// ── the dressed tables ────────────────────────────────────────────────────────────────────────
const tops = byType("table");
assert(tops.length === 3, `three table bodies (got ${tops.length})`);
const round = tops.find((b) => b.tag.id === "t1")!;
assert(round.parts.some((q) => q.shape === "extrude" && near(q.at.z, 720)), "the round table's top is a 30 mm slab whose face is at 750");
assert(near(round.instances[0].at.x, 5000) && near(round.instances[0].at.y, 5000), "…standing where the document puts it");
// Top, קונטור and skirt are the cloth's three bodies (EVE-130); the skirt is what reaches the floor.
const cloth = byType("cloth");
assert(cloth.length === 3 && minZ(cloth.find((b) => b.id.startsWith("cloth-skirt:"))!.parts) < 1, "the cloth is three parts, its skirt falling to the floor");
for (const id of ["p-ring", "p-cluster", "p-lamp"]) {
  const b = bodies.find((x) => x.tag.id === id && x.instances.length === 1);
  assert(!!b && near(b.instances[0].at.z, 750), `${id} stands on the table top`);
}
assert(bodies.some((b) => b.id.startsWith("i:flower:")), "the arrangement has flowers");
assert(!scene.nodes.some((n) => n.kind === "label"), "no table numbers in the room, not even for the author");

// ── chairs: one geometry per style × colour × size, whoever they belong to ───────────────────
const chiavari = bodies.find((b) => b.id === "i:chair:chiavari:#f7f6fc:450x500x900");
const dining = bodies.find((b) => b.id === "i:chair:dining:#f7f6fc:450x500x900");
// 10 round table 1, 16 round the block of 2 and 3, 10 in the ceremony rows, 5 behind the
// banquette (3 m of it, one per 60 cm) — all the studio's ivory chiavari.
assert(!!chiavari && chiavari.instances.length === 10 + 16 + 10 + 5, `one chiavari body for the tables, the rows and the banquette (got ${chiavari?.instances.length})`);
const onDeck = chiavari!.instances.filter((t) => near(t.at.z, 600));
assert(onDeck.length === 5, `the banquette's chairs stand on the 600 mm deck (got ${onDeck.length})`);
assert(!!dining && dining.instances.length === 12 && dining.instances.every((t) => near(t.at.z, 0)), "the venue's own rows: twelve dining chairs on the floor");
// …and when the default chair has a LOOK (its parts in their finishes — here a velvet row), the
// banquette's chairs wear it too: still one body with the chairs round the tables (PR #8 review — the
// banquette built its chairs in the bare tone, a second geometry beside the tables' velvet ones).
{
  const input = fixtureInput(true);
  primeCatalog(FIXTURE_PRODUCTS.map((p) => (p.id === "chair" ? { ...p, appearance: { ...p.appearance!, material: "velvet" } } : p)));
  const velvet = buildScene(input).nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type === "chair");
  primeCatalog(FIXTURE_PRODUCTS);
  const dressed = velvet.find((b) => b.id.startsWith("i:chair:chiavari:") && b.id !== chiavari!.id);
  assert(!!dressed && dressed.instances.length === 10 + 16 + 10 + 5, `a chair row with a look: one chiavari body in it for the tables, the rows and the banquette (got ${velvet.map((b) => `${b.id}×${b.instances.length}`).join(", ")})`);
  assert(dressed!.instances.filter((t) => near(t.at.z, 600)).length === 5, "…the banquette's five among them, on the deck");
}

// ── place settings: one per TABLE seat — never at the ceremony rows or the banquette ─────────────
// Each is laid in two: the plates, and what lies beside them (./tableware.ts).
const settings = bodies.filter((b) => b.tag.type === "tableware" && !b.tag.loose).flatMap((b) => b.instances);
assert(settings.length === 10 + 16, `a place setting at every table seat (got ${settings.length})`);
assert(bodies.filter((b) => b.tag.type === "tableware" && b.tag.loose).flatMap((b) => b.instances).length === settings.length, "…with its cutlery and glasses beside it");
assert(settings.every((t) => near(t.at.z, 750)), "…on the table tops");
const round1 = settings.filter((t) => Math.hypot(t.at.x - 5000, t.at.y - 5000) < 900);
assert(round1.length === 10 && round1.every((t) => Math.hypot(t.at.x - 5000, t.at.y - 5000) > 500), "…inside the rim, round the round table");
// The fit (./tableware.ts laySettings): no two settings' chargers-and-cutlery meet, at any seat.
const clash = settings.some((a, i) => settings.some((b, j) => j > i && Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) < 205 * ((a.scale ?? 1) + (b.scale ?? 1)) - 1));
assert(!clash, "…and no two of them meet");
const off = buildScene({ ...fixtureInput(false), settings: { ...fixtureInput(false).settings, tableware: false } });
assert(!off.nodes.some((n) => n.kind === "body" && n.tag.type === "tableware"), "…and none when the designer switches them off");

// ── the stage ─────────────────────────────────────────────────────────────────────────────────
const stage = ofId("p-stage");
const decks = stage.filter((b) => b.tag.type === "deck");
assert(decks.length > 0 && decks.flatMap((b) => b.parts).some((q) => near(topOf(q), 600)), "the stage's decks top out at 600");
assert(stage.some((b) => b.tag.type === "skirt"), "the stage wears a skirt on its open sides");
const edges = byType("edge").map((b) => b.tag.id);
assert(["flight-1", "bench-1", "barrier-1"].every((id) => edges.includes(id)), `every edge item is built (${edges.join(",")})`);
const flight = byType("edge").find((b) => b.tag.id === "flight-1")!;
assert(flight.parts.length >= 2 && Math.max(...flight.parts.map(topOf)) < 600, "the flight's treads climb toward the deck, the last under it");
const perched = ofId("p-perched-vase").find((b) => b.instances.length === 1)!;
assert(!!perched && near(perched.instances[0].at.z, 600 + 750), "a vase perched on the banquette stands on its top: deck + 750");

// ── the floor and the ceiling ─────────────────────────────────────────────────────────────────
const bar = ofId("p-bar").find((b) => b.tag.type === "item")!;
assert(bar.parts.some((q) => q.shape === "box" && near(q.at.z, 1100)), "the bar's counter top sits on its 1100 body");
assert(bodies.some((b) => b.id.startsWith("i:bottle:")), "…with bottles on its shelf");
assert(ofId("p-sofa")[0].parts.length > 3, "the sofa is a sofa, not a box");
const rug = ofId("p-rug")[0];
assert(rug.parts[0].shape === "box" && (rug.parts[0] as { h: number }).h === 12, "the rug is a 12 mm slab");
// Its contour (lib/catalog/border.ts): two flat rings on the slab in their colours, the gold one at
// the edge, the cream one inside it — each its outer edge with its inner cut out.
const rings = rug.parts.filter((q): q is Extract<typeof q, { shape: "extrude" }> => q.shape === "extrude" && near(q.at.z, 12));
assert(rings.length === 2 && rings.every((q) => (q.holes?.length ?? 0) === 1), "the rug's contour is two rings on its top");
assert(rings[0].material?.colour === "#c9a24a" && rings[1].material?.colour === "#f5efe0", "…in the contour's colours, the edge band first");
// A carpet laid OVER the stage (lib/studio/cover.ts): its outline extruded, on the 600 deck.
const onStage = ofId("p-stage-rug")[0];
const slab = onStage?.parts[0];
assert(!!onStage && slab?.shape === "extrude" && slab.outline.outline.length === 4 && near(onStage.instances[0].at.z, 600), "the carpet over the stage is its outline, lying on the deck");
// The dance floor (lib/scene/dance-floor.ts): a gloss slab of its rounded outline, the other panels a
// hair proud of it in a lighter gloss, and the metal trim round its edge — lying on the floor.
const dance = ofId("p-dance")[0];
const danceSlab = dance?.parts[0];
assert(!!dance && dance.material.kind === "gloss" && dance.material.colour === "#1c1b20" && danceSlab?.shape === "extrude" && !!danceSlab.outline.edgeCurves?.some(Boolean) && near(dance.instances[0].at.z, 0), "the dance floor is a black gloss slab of its rounded outline, on the floor");
const panels = dance.parts.filter((q) => q.shape === "extrude" && near(q.at.z, 12) && q.material?.kind === "gloss");
assert(panels.length > 4 && panels.every((q) => q.material!.colour !== "#1c1b20"), `…its other panels a shade off on top (${panels.length})`);
assert(dance.parts.some((q) => q.shape === "extrude" && q.material?.kind === "metal" && (q.holes?.length ?? 0) === 1), "…and a metal trim round its edge");
// The cloth's OLD contour (a gold band at the floor) is its קונטור now (EVE-130): the band at the
// table's edge, in that gold, flat; the skirt below it in the cloth's own fabric; no hem at the floor.
const contour = bodies.find((b) => b.id === "cloth-contour:p-cloth");
const skirt = bodies.find((b) => b.id === "cloth-skirt:p-cloth");
assert(!!contour && contour.material.colour === "#c9a24a" && !contour.material.image && !contour.material.texture && contour.parts[0]?.shape === "drape", "an old cloth contour's gold is the קונטור's colour");
assert(!!skirt && skirt.material.colour !== "#c9a24a" && !bodies.some((b) => b.id.startsWith("cloth-hem:")), "…the skirt in the cloth's own colour, and no hem band left at the floor");
const chuppah = ofId("p-chuppah").find((b) => b.tag.type === "item")!;
assert(chuppah.parts.filter((q) => q.shape === "cylinder" && near(topOf(q), 2600)).length === 4, "the chuppah stands on four poles to 2600");
const chandelier = ofId("p-chandelier")[0];
assert(near(chandelier.instances[0].at.z, 2600), "the chandelier hangs at its row's 2600");
// Its chain runs from its top (2600 + 600) to the hall's 4 m ceiling.
assert(chandelier.parts.some((q) => q.shape === "cylinder" && near(topOf(q) + 2600, 4000)), "…on a chain that reaches the ceiling");
const curtain = ofId("p-curtain")[0];
const ribbon = curtain.parts.find((q) => q.shape === "ribbon");
assert(!!ribbon && near((ribbon as { h: number }).h, 4000), "the curtain falls the hall's full 4 m along its wall");
assert(ribbon!.shape === "ribbon" && ribbon!.path.every((q) => q.x > 100), "…hung on the room's side of the wall, not inside it");
// 2026-11-07: a wall with a typed height lower than the room's ceiling caps the curtain on it.
const lowWall = fixtureInput(true);
const capped = buildScene({ ...lowWall, structure: { ...lowWall.structure, walls: lowWall.structure.walls.map((w) => (w.id === "w-left" ? { ...w, heightMm: 3200 } : w)) } });
const cappedRibbon = capped.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.id === "p-curtain").flatMap((b) => b.parts).find((q) => q.shape === "ribbon");
assert(!!cappedRibbon && near((cappedRibbon as { h: number }).h, 3200), "a curtain hangs from the lower of the ceiling and its wall's own height");
assert(wallCurtainTop(4000, 3200) === 3200 && wallCurtainTop(0, 2800) === 2800 && wallCurtainTop(4000, undefined) === 4000 && wallCurtainTop(0, undefined) === undefined, "…the lower of the two; open sky and no height leaves it to the row");
// A curtain on a ROD (lib/studio/rail.ts): under the rod at its 2.4 m, a post at its start and its
// bend, none under the ר's arm.
const rodCurtain = ofId("p-rod-curtain")[0];
const rodCloth = rodCurtain?.parts.find((q) => q.shape === "ribbon");
assert(!!rodCloth && near((rodCloth as { h: number }).h, 2400), "a rod's curtain falls from the rod's 2.4 m");
const rodPosts = rodCurtain.parts.filter((q) => q.shape === "box");
assert(rodPosts.length === 2 && !rodPosts.some((q) => near(q.at.y, 9500)), `two posts, none under the cantilevered arm (got ${rodPosts.length})`);
// PERGOLAS (lib/venues/pergola.ts, 2026-11-07): the venue's on the terrace and a hired one in the
// hall are one body (./floor-kinds.ts pergolaBody) — posts, beams, a roof — at their heights.
const venuePergola = ofId("feature:f-pergola")[0];
const pergolaTop = (b: BodyNode) => Math.max(...b.parts.map((q) => topOf(q as { shape: string; at: { z: number }; h?: number })));
assert(!!venuePergola && venuePergola.parts.filter((q) => q.shape === "box" && q.w === 150 && q.d === 150).length === 4 && near(pergolaTop(venuePergola), 2600), "the terrace's pergola: four posts, its slats ending at 2.6 m");
const hiredPergola = ofId("p-pergola").find((b) => b.tag.type === "item")!;
assert(!!hiredPergola && hiredPergola.parts.filter((q) => q.shape === "box" && q.w === 120 && q.d === 120).length === 4 && hiredPergola.parts.some((q) => q.shape === "plane"), "the hired pergola: its row's 12cm posts, laid 4 × 3, under its cloth");
// What is overhead decides the chain (lib/venues/roofs.ts): under the terrace's pergola an
// arrangement hangs 1.2 m under its 2.6 m top and is chained to it — never to the hall's 4 m roof.
const hung = ofId("p-hung")[0];
assert(!!hung && near(hung.instances[0].at.z, 2600 - 1200) && hung.parts.some((q) => q.shape === "cylinder" && near(topOf(q) + hung.instances[0].at.z, 2600)), "an arrangement hung under the pergola is chained to the pergola");
// A curtain on the pergola's front side (a SIDE rail): from its 2.6 m, a hand outside it.
const pergolaCloth = ofId("p-pergola-curtain")[0]?.parts.find((q) => q.shape === "ribbon");
assert(!!pergolaCloth && pergolaCloth.shape === "ribbon" && near(pergolaCloth.h, 2600) && pergolaCloth.path.every((q) => q.y < 5600 - 1500), "a curtain on the pergola's side falls from its top, outside it");

// LED (spec 2026-11-07 §7, ./led.ts): a hired strip at the floor line of the hall's top wall, on its
// room face; the venue's strip along its pergola's beam, just under the top; a hired screen and the
// venue's — each glowing through its material alone (the emitter count below is unchanged).
const ledRib = ofId("p-led")[0]?.parts.find((q) => q.shape === "ribbon");
assert(!!ledRib && ledRib.shape === "ribbon" && ofId("p-led")[0].material.kind === "glow" && ofId("p-led")[0].material.colour === "#ffb347", "the hired strip is a glowing ribbon in its shade");
assert(!!ledRib && ledRib.shape === "ribbon" && ledRib.at.z < 100 && ledRib.path.every((q) => q.y > 0 && q.y < 200) && near(Math.abs(ledRib.path[ledRib.path.length - 1].x - ledRib.path[0].x), 10000), "…10 m of it at the floor line, on the hall's face of the wall");
const venueRib = ofId("feature:f-led:0")[0]?.parts.find((q) => q.shape === "ribbon");
assert(!!venueRib && venueRib.shape === "ribbon" && venueRib.at.z > 2400 && venueRib.at.z < 2600 && ofId("feature:f-led:0")[0].material.colour === "#7fd4ff", "the venue's strip runs the pergola's beam just under its 2.6 m top");
const screenFace = (b: BodyNode | undefined) => b?.parts.find((q) => q.material?.kind === "glow");
const hiredScreen = ofId("p-screen").find((b) => b.tag.type === "item");
assert(!!hiredScreen && hiredScreen.parts.some((q) => q.shape === "box" && q.h === 2500) && !!screenFace(hiredScreen), "the hired screen stands 2.5 m with a glowing face");
assert(!!screenFace(ofId("feature:f-screen")[0]), "…and so does the venue's own");
// ── cloth in the air (2026-11-07, lib/studio/ceiling-cloth.ts) ───────────────────────────────────
// The sail: tied twice to the north wall's line at 3.6 m, on two poles of its own at 2.8 m.
const sailBodies = ofId("p-sail");
const sailSheet = sailBodies.flatMap((b) => b.parts).find((q): q is Extract<typeof q, { shape: "sheet" }> => q.shape === "sheet");
assert(!!sailSheet && near(sailSheet.rows[0][0].y, 0) && near(sailSheet.rows[0][0].z, 3600) && near(sailSheet.rows[0][0].x, 6000), "the sail's corner hangs on the wall at its tie's 3.6 m");
assert(sailBodies[0]?.material.colour === "#e9dfc9", "…in its shade");
assert(sailBodies.flatMap((b) => b.parts).filter((q) => q.shape === "cylinder").length === 2, "…and stands on its two poles");
// The swag and the canopy: one sheet each run, sagging below their height.
const swagSheets = ofId("p-swag").flatMap((b) => b.parts).filter((q) => q.shape === "sheet");
assert(swagSheets.length === 1, "the swag is one cloth");
const canopySheets = ofId("p-canopy").flatMap((b) => b.parts).filter((q): q is Extract<typeof q, { shape: "sheet" }> => q.shape === "sheet");
assert(canopySheets.length === 2 && canopySheets.every((s) => s.rows.flat().every((q) => q.z <= 3600 + 1e-6) && s.rows.flat().some((q) => q.z < 3600 - 100)), "the canopy's 1.8 m at 1.2 m is two swags, hung at 3.6 m and sagging");
assert(!ofId("p-swag").some((b) => b.parts.some((q) => q.shape === "ribbon")), "…never a curtain's ribbon");

// ── what glows ────────────────────────────────────────────────────────────────────────────────
const emitters = scene.nodes.filter((n) => n.kind === "emitter");
// 5 + 7 + 9 candles and a lamp on the tables, 8 bulbs on the chandelier.
assert(emitters.length === 5 + 7 + 9 + 1 + 8, `every candle, the lamp and the chandelier's bulbs glow (got ${emitters.length})`);
assert(emitters.every((e) => e.at.z > 750), "…all above the table tops");

// ── privacy ───────────────────────────────────────────────────────────────────────────────────
const json = JSON.stringify(scene);
for (const word of ["unitPrice", "supplierId", String(SECRET_PRICE)]) {
  assert(!json.includes(word), `the scene carries no ${word}`);
}
const client = buildScene(fixtureInput(false));
assert(!client.nodes.some((n) => n.kind === "label"), "a client sees no labels");

// ── the venue's own catalog items (lib/venues/item.ts) ──────────────────────────────────────────
// A sofa and a chandelier put down at /halls: each built from the copy the feature keeps, as a
// placement of its row would be — the chandelier hung with its bulbs — with no price anywhere and
// the copy resolving for the build alone.
const sofaRow: Product = { id: "row-sofa", name: "ספת קטיפה", category: "sofas", layer: "floor", dimensions: { widthMm: 2200, depthMm: 900, heightMm: 800 }, categoryFields: {}, styleTags: [], variants: [{ id: "v-sofa", name: "ירוק", swatch: "#2f5d50" }], unitPrice: SECRET_PRICE };
const chandRow: Product = { id: "row-chand", name: "נברשת המקום", category: "chandeliers", layer: "ceiling", dimensions: { diameterMm: 1000, heightMm: 700 }, categoryFields: { arms: 6, hangHeightMm: 3000 }, styleTags: [], variants: [{ id: "v-c", name: "זהב", swatch: "#c9a24a" }], unitPrice: SECRET_PRICE };
const base = fixtureInput(true);
const withItems = buildScene({
  ...base,
  structure: {
    ...base.structure,
    features: [...base.structure.features, { id: "vi-sofa", ...newItemFeature(sofaRow, { x: 3000, y: 3000 }) }, { id: "vi-chand", ...newItemFeature(chandRow, { x: 9000, y: 3000 }) }],
  },
});
const itemBodies = withItems.nodes.filter((n): n is BodyNode => n.kind === "body");
assert(itemBodies.some((b) => b.tag.id === "vi-sofa"), "the venue's sofa is built in the room");
const venueChand = itemBodies.filter((b) => b.tag.id === "vi-chand");
assert(venueChand.length > 0 && venueChand.flatMap((b) => b.instances).every((t) => t.at.z > 1500), "…and its chandelier hangs, high up");
assert(withItems.nodes.filter((n) => n.kind === "emitter").length === scene.nodes.filter((n) => n.kind === "emitter").length + 6, "…its six bulbs glowing");
assert(!JSON.stringify(withItems).includes(String(SECRET_PRICE)), "…and no price came with either");
assert(resolve(itemProductId("vi-sofa")) === undefined && resolve("venue-item:vi-sofa:shade") === undefined, "the copies resolved for the build alone");

// ── a block of chairs in rows (Placement.rows) — ONE chair, resolved once ─────────────────────────
// A 600-seat ceremony block is one instanced body of the chair its row builds alone (the same parts,
// in the shade's finishes) — and its look is resolved and its parts built ONCE for the block, not
// per chair (the final review of the item editor plan 1: 600 resolutions of a striped shade cost
// ~18 ms per build). The cost against one chair's look and parts is PRINTED, never asserted — a wall
// clock goes red on a busy CI runner (PR #8 review); measured 2026-11-30: ~450× before, ~4× after.
{
  const rowChair: Product = {
    id: "row-chair",
    name: "כיסא פסים",
    category: "chairs",
    layer: "floor",
    dimensions: { widthMm: 450, depthMm: 500, heightMm: 920 },
    categoryFields: {},
    styleTags: [],
    variants: [{ id: "v-st", name: "פסים", swatch: "#ccbdaa" }],
    appearance: {
      shape: "rect",
      content: "none",
      symbolStyle: "pad",
      material: "velvet",
      chair: { seat: "round", skirt: "scalloped" },
      shadeFinishes: { "v-st": { seat: { pattern: { kind: "stripes", colours: ["#ccbdaa", "#e2ded4"], widthsMm: [41, 16], direction: "around" } }, skirt: { pattern: { kind: "plain" } } } },
    } as unknown as Product["appearance"],
  };
  const block: Placement = { id: "rows-600", variantId: "v-st", layer: "floor", quantity: 600, position: { x: 0, y: 0 }, rotation: 0, scale: 1, rows: { rows: 20, perRow: 30 } };
  const doc = emptyDocument();
  doc.placements.push(block);
  const plan = { ...EMPTY_PLAN, bounds: { minX: -20000, minY: -20000, maxX: 20000, maxY: 20000, widthMm: 40000, heightMm: 40000 } };
  const buildBlock = () => withResolved([rowChair], () => buildScene({ doc, plan, structure: plan.structure, settings: DEFAULT_SETTINGS, author: true, railingAboveMm: null }));
  const chairs = buildBlock().nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type === "chair");
  const alone = chairRequest("pad", 450, 500, 920, chairLookOfRow(rowChair, "v-st", "#ccbdaa"), transform(vec3(0, 0, 0), 0), { type: "chair" });
  assert(chairs.length === 1 && chairs[0].instances.length === 600, `a 600-seat block is one chair body, 600 times (got ${chairs.length} bodies, ${chairs[0]?.instances.length} instances)`);
  assert(JSON.stringify(chairs[0].parts) === JSON.stringify(alone.parts) && JSON.stringify(chairs[0].material) === JSON.stringify(alone.material), "…the very chair its row builds alone, in the shade's finishes");
  const median = (f: () => unknown, n: number) => {
    for (let i = 0; i < 3; i++) f();
    const ts: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = performance.now();
      f();
      ts.push(performance.now() - t);
    }
    return ts.sort((a, b) => a - b)[n >> 1];
  };
  const perChair = median(() => chairRequest("pad", 450, 500, 920, chairLookOfRow(rowChair, "v-st", "#ccbdaa"), transform(vec3(0, 0, 0), 0), { type: "chair" }), 41);
  const whole = median(buildBlock, 15);
  console.log(`a 600-seat block builds in ${(whole / perChair).toFixed(1)}× one chair's look and parts (resolved per chair it was ~450×)`);
}

console.log(`scene ok: ${scene.stats.bodies} bodies, ${scene.stats.instances} instances, ${scene.stats.emitters} emitters`);
