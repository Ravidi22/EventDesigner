// npm run check:scene-infill — the self-check of ./infill-parts.ts (a shape's fill pattern in the room,
// EVE-134), kept beside it so it never ships in the browser bundle.
import type { Product, ShapeInfill } from "@/lib/catalog/types";
import { STONES_MAX } from "@/lib/catalog/strand-layout";
import { definitionOf, hasOwnBody } from "@/lib/element/adapter";
import { elementGeometry } from "@/lib/element/geometry";
import { panelPoint } from "@/lib/element/front";
import { dripBudget, dripGrid, faceDrips, planDrips, type Poly } from "@/lib/element/infill";
import { type MaterialRef, type Part } from "./types";
import { elementOf, elementParts, ownBodyParts } from "./element-body";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const body: MaterialRef = { colour: "#aabbcc", kind: "matte" };
const row = (over: Partial<Product>): Product => ({ id: "x", name: "בדיקה", category: "other", layer: "floor", dimensions: { widthMm: 1200, depthMm: 600, heightMm: 900 }, categoryFields: {}, styleTags: [], variants: [], ...over });
const build = (p: Product): Part[] => elementParts(elementOf(p, elementGeometry(definitionOf(p)).footprint)!.geometry, body);
const diamond: ShapeInfill = { kind: "diamond", sizeMm: 150, reliefMm: 10 };
const drips: ShapeInfill = { kind: "drips", spacingMm: 60, dropMm: 20 };

// Absent = the same build, to the byte.
{
  const plain = row({ appearance: { shape: "rect", content: "none" } });
  const withKey = row({ appearance: { shape: "rect", content: "none", infill: undefined } });
  assert(JSON.stringify(build(plain)) === JSON.stringify(build(withKey)), "no infill builds exactly what it built");
  assert(!hasOwnBody(plain), "…and says nothing of its own body");
  const junk = row({ appearance: { shape: "rect", content: "none", infill: { kind: "nope" } as unknown as ShapeInfill } });
  assert(JSON.stringify(build(plain)) === JSON.stringify(build(junk)) && !hasOwnBody(junk), "an infill that cleans to nothing is none");
}

// A diamond on a plan shape: the solid stays, piping and buttons on its top.
{
  const quilted = row({ appearance: { shape: "rect", content: "none", infill: diamond } });
  const parts = build(quilted);
  const solid = parts.filter((p) => p.shape === "extrude");
  const tubes = parts.filter((p) => p.shape === "tube");
  const buttons = parts.filter((p) => p.shape === "sphere");
  assert(solid.length === 1 && solid[0].shape === "extrude" && solid[0].h === 900, "a quilted top keeps its solid");
  assert(tubes.length > 10 && buttons.length > 10, `…and takes piping and buttons (${tubes.length} runs, ${buttons.length} buttons)`);
  assert(buttons.every((b) => b.at.z > 900 && b.at.z < 900 + 10) && tubes.every((t) => t.at.z > 900), "…on its top, standing proud");
  assert(buttons.every((b) => Math.abs(b.at.x) <= 600 && Math.abs(b.at.y) <= 300), "…inside its outline");
  assert(hasOwnBody(quilted), "a row with a fill says something of its own body");
}

// Drips on a plan shape: no solid, a plate, strands of crystal drops tagged as stones.
{
  const dripping = row({ appearance: { shape: "rect", content: "none", infill: drips } });
  const parts = build(dripping);
  const plate = parts.filter((p) => p.shape === "extrude");
  const stones = parts.filter((p) => p.stone);
  assert(plate.length === 1 && plate[0].shape === "extrude" && plate[0].h === 20 && plate[0].at.z === 880, "drips hang from a 2 cm plate at the top — no solid");
  assert(stones.length > 50 && stones.every((s) => s.stone?.shape === "drop" && s.stone.sizeMm === 20), `…their drops real-size crystal stones (${stones.length})`);
  assert(stones.every((s) => s.material?.kind === "crystal"), "…in crystal");
  assert(stones.length <= STONES_MAX, "…within the stone budget");
  // A big plate of fine drips is held to the budget.
  const big = row({ dimensions: { widthMm: 6000, depthMm: 4000, heightMm: 2000 }, appearance: { shape: "rect", content: "none", infill: { kind: "drips", spacingMm: 20, dropMm: 8 } } });
  const bigStones = build(big).filter((p) => p.stone);
  assert(bigStones.length <= STONES_MAX && bigStones.length > STONES_MAX / 2, `a fill past the budget is held to STONES_MAX (${bigStones.length})`);
  assert(bigStones.some((s) => s.stone?.trimmed), "…its cut strands marked trimmed");
}

// A front shape: the diamond on its FACE (+y), the drips along an arch.
{
  const wall = row({ dimensions: { widthMm: 2000, depthMm: 20, heightMm: 2400 }, appearance: { shape: "rect", content: "none", plane: "front", infill: diamond } });
  const parts = build(wall);
  const panel = parts.filter((p) => p.shape === "panel" && !p.stone);
  const buttons = parts.filter((p) => p.shape === "sphere");
  assert(panel.length === 1, "a quilted panel keeps its panel");
  assert(buttons.length > 50 && buttons.every((b) => b.at.y > 10 && b.at.y < 30), "…its buttons on its face, proud of it toward +y");
  assert(buttons.every((b) => b.at.z >= 0 && b.at.z <= 2400 && Math.abs(b.at.x) <= 1000), "…within the face");

  const arch = row({ dimensions: { diameterMm: 2000, depthMm: 20, heightMm: 1000 }, appearance: { shape: "half-circle", content: "none", plane: "front", infill: drips } });
  const ap = build(arch);
  assert(!ap.some((p) => p.shape === "panel" && !p.stone), "a dripping arch has no panel of its own (its drops are stones)");
  const rail = ap.filter((p) => p.shape === "tube" && !p.link);
  assert(rail.length >= 1, "…a rail along its top");
  const st = ap.filter((p) => p.stone);
  const midTop = Math.max(...st.filter((s) => Math.abs(s.at.x) < 40).map((s) => s.at.z));
  const sideTop = Math.max(...st.filter((s) => Math.abs(s.at.x) > 800).map((s) => s.at.z));
  assert(midTop > 900 && sideTop < midTop - 300, `…and the drips follow the arch (top ${Math.round(midTop)} in the middle, ${Math.round(sideTop)} at the side)`);

  // Bent: every button lies on the arc the panel is built along (its face, + the relief's lift).
  const bentWall = row({ dimensions: { widthMm: 2000, depthMm: 20, heightMm: 1200 }, appearance: { shape: "rect", content: "none", plane: "front", bendDeg: 90, infill: diamond } });
  const bp = build(bentWall).filter((p) => p.shape === "sphere");
  const A = panelPoint(-1000, 0, 2000, 20, 90);
  const B = panelPoint(1000, 0, 2000, 20, 90);
  const M = panelPoint(0, 0, 2000, 20, 90);
  assert(bp.length > 20 && Math.abs(A.y - B.y) < 1 && M.y !== A.y, "a bent panel's buttons are laid");
  const ys = bp.map((b) => b.at.y);
  assert(Math.max(...ys) - Math.min(...ys) > 100, "…round the arc, not on a flat line");
}

// A picture's base keeps its picture: the fill is laid over it by the model.
{
  const table = row({ category: "tables", appearance: { shape: "rect", content: "none", infill: diamond } });
  const fp = elementGeometry(definitionOf(table)).footprint;
  const own = ownBodyParts(table, fp, body);
  assert(!!own && own.whole && own.parts.some((p) => p.shape === "sphere") && !own.parts.some((p) => p.shape === "extrude"), "a picture's base keeps the picture; its lattice is the model's alone");
}
// ONE budget per item (review fix): the stones a picture already hangs count first.
{
  const table = row({ category: "tables", appearance: { shape: "rect", content: "none", infill: drips } });
  const fp = elementGeometry(definitionOf(table)).footprint;
  const stones = (ps: Part[] | undefined) => (ps ?? []).filter((p) => p.stone).length;
  const free = stones(ownBodyParts(table, fp, body)?.parts);
  const some = stones(ownBodyParts(table, fp, body, { stonesUsed: STONES_MAX - 50 })?.parts);
  const none = stones(ownBodyParts(table, fp, body, { stonesUsed: STONES_MAX })?.parts);
  assert(free > 50 && some <= 50 && none === 0, `drips take what the picture left: ${free} free, ${some} of 50 left, ${none} of none`);
}
// THE WORST CASE (PR #79 review): a 4 m plate of the finest drips (2 cm, ~40 000 strands) settles in a
// few lays, not the 25 a 10 % walk took — and on the same spacing the walk would have reached.
{
  const plate: Poly[] = [[{ x: -2000, y: -2000 }, { x: 2000, y: -2000 }, { x: 2000, y: 2000 }, { x: -2000, y: 2000 }]];
  let lays = 0;
  const t0 = performance.now();
  const fast = dripBudget((sp) => (lays++, dripGrid(plate, sp)), () => 880, 20, 8, STONES_MAX);
  const ms = performance.now() - t0;
  // The old walk, for the answer it reached: every 10 % from the typed spacing.
  let sp = 20;
  while (dripGrid(plate, sp).length * 3 > STONES_MAX) sp *= 1.1;
  assert(lays <= 6 && ms < 1500 && fast.strands.length * 3 <= STONES_MAX, `a 4 m plate of 2 cm drips: ${lays} lays, ${ms.toFixed(0)} ms, ${fast.strands.length} strands at ${fast.spacingMm.toFixed(0)} mm`);
  assert(Math.abs(fast.spacingMm - sp) < 1e-6, `…the spacing the 10 % walk lands on (${sp.toFixed(1)} mm)`);
  // The drawing and the room lay drips through one function each — the same answer for the same input.
  const face: Poly[] = [[{ x: -600, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 900 }, { x: -600, y: 900 }]];
  const lay = faceDrips(face, 20, 8, STONES_MAX);
  assert(lay.total <= STONES_MAX && JSON.stringify(planDrips(plate, 20, 8, 880, STONES_MAX).strands.slice(0, 3)) === JSON.stringify(fast.strands.slice(0, 3)), `faceDrips / planDrips: within ${STONES_MAX} (${lay.total}), the same lay as the room's`);
}
console.log("check:scene-infill — all good");
