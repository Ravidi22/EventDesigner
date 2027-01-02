// npm run check:build-sheet: the manufacturing drawing's data (./solids.ts, ./project.ts, ./derive.ts, ./angles.ts, ./spec.ts, ./stock.ts).
import type { Product } from "@/lib/catalog/types";
import { cornerAngles, sidesOf, asRectangle } from "./angles";
import { buildSheetOf, cardWords, explodedOffsets, rodLabel, stockWords, stoneOrder, stoneTotals, stoneWords, type PartCard } from "./derive";
import { viewOf } from "./project";
import { signatureOf } from "./derive";
import { solidsOf, type Solid } from "./solids";
import type { Part, Scene } from "@/lib/scene/types";
import { cleanBuildSpec, withBuildSpec, withPartBuild } from "./spec";
import { MATERIALS } from "@/lib/catalog/material";
import { STOCK_DEFAULTS } from "./stock";
import { formWords, type RodSection } from "@/lib/catalog/part-forms";
import type { MapAppearance } from "@/lib/catalog/types";
import { strandWords, type CustomStone, type Strand } from "@/lib/catalog/stones";
import { itemScene } from "@/lib/scene/item-scene";
import { itemBodies } from "./solids";
import { parityRows } from "@/scripts/scene-parity-core";
import { cleanPart } from "@/lib/catalog/item-model";
import { DRUM_SHADE } from "@/lib/catalog/item-model.sample";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

// ── angles ────────────────────────────────────────────────────────────────────────────────────────
const sq = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }];
assert(cornerAngles(sq).every((c) => c.deg === 90) && cornerAngles(sq).length === 4, "a rectangle has four 90° corners");
assert(cornerAngles([...sq].reverse()).every((c) => c.deg === 90), "…whichever way it winds");
const tri = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }];
const ta = cornerAngles(tri).map((c) => c.deg).sort((a, b) => a - b);
assert(ta[0] === 45 && ta[1] === 45 && ta[2] === 90, `a right isoceles triangle is 45/45/90 (${ta.join("/")})`);
const withMid = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }];
assert(cornerAngles(withMid).length === 4, "a point in the middle of a side is not a corner");
const ell = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 50, y: 100 }, { x: 50, y: 50 }, { x: 0, y: 50 }];
assert(cornerAngles(ell).some((c) => c.deg === 270), "an L has one reflex corner (270°)");
assert(Math.abs(sidesOf(tri)[1].chordMm - 141.4) < 0.1, "a triangle's hypotenuse is 141.4");
const rect = asRectangle(withMid);
assert(!!rect && rect.aMm === 100 && rect.bMm === 60, "a rectangle with a midpoint still reads 100 × 60");
const bow = sidesOf(sq, [{ c1: { x: 30, y: -30 }, c2: { x: 70, y: -30 } }, null, null, null]);
assert(!!bow[0].arcMm && !!bow[0].riseMm && bow[0].arcMm > 100 && (bow[0].riseMm ?? 0) > 20, "a bowed side has an arc longer than its chord and a rise");
assert(cornerAngles(sq, [{ c1: { x: 30, y: -30 }, c2: { x: 70, y: -30 } }, null, null, null]).length === 2, "the corners a curve leaves have no one angle");

// ── a table drawn in the editor: a top, four legs by a repeat, a triangular shelf ──────────────────
const table: Product = {
  id: "11111111-aaaa-bbbb-cccc-000000000001",
  name: "שולחן בדיקה",
  category: "other",
  layer: "floor",
  dimensions: { widthMm: 1200, depthMm: 600, heightMm: 750 },
  categoryFields: {},
  styleTags: [],
  variants: [{ id: "v1", name: "אלון", swatch: "#a87b52" }],
  appearance: {
    shape: "rect",
    content: "none",
    material: "wood",
    parts: [
      { id: "leg", shape: "rect", widthMm: 50, depthMm: 50, x: 0, y: 0, rotation: 0, zMm: 0, heightMm: 700, repeat: { along: "corners" }, material: "metal" },
      { id: "shelf", shape: "custom", outline: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 0, y: 400 }], widthMm: 400, depthMm: 400, x: 0, y: 0, rotation: 0, zMm: 200, heightMm: 18 },
    ],
  },
};
const sheet = buildSheetOf(table);
assert(sheet.parts.length === 3, `three parts (${sheet.parts.map((p) => p.letter + ":" + p.kind).join(", ")})`);
assert(sheet.overall.widthMm === 1200 && sheet.overall.depthMm === 600 && sheet.overall.heightMm === 750, `overall ${sheet.overall.widthMm} × ${sheet.overall.depthMm} × ${sheet.overall.heightMm}`);
const [top, leg, shelf] = sheet.parts;
assert(top.letter === "A" && leg.letter === "B" && shelf.letter === "C", "parts are lettered A, B, C in build order");
assert(top.material === "wood" && leg.material === "metal", "the base is wood, the legs metal");
assert(leg.qty === 4 && leg.card.kind === "bar" && leg.card.l === 700 && leg.card.w === 50, `the four legs are ONE part: a 50×50 bar 700 long (${JSON.stringify(leg.card)})`);
assert(leg.stockIsDefault && leg.stock.includes("50×50"), `the legs' stock is derived and marked (${leg.stock})`);
assert(shelf.card.kind === "cut" && shelf.card.piece.corners.map((c) => c.deg).sort((a, b) => a - b).join() === "45,45,90" && shelf.card.t === 18, "the shelf is an 18 cut triangle, 45/45/90");
assert(shelf.zMm === 200, "the shelf stands at 200");
assert(sheet.levels.includes(218), `the shelf's top is a level (${sheet.levels.join(", ")})`);
const legFront = sheet.spacings.find((p) => p.view === "front" && p.letter === "B");
assert(!!legFront && Math.round(legFront.b - legFront.a) === 1150, "the legs stand 1150 apart, centre to centre, across the front");
assert(sheet.cut.some((l) => l.group === "linear" && l.qty === 4 && l.amount === 2.8), "the cut list has 2.8 m of the legs' profile");
for (const v of ["front", "side", "top", "iso"] as const) assert(viewOf(v, sheet.solids).length === sheet.solids.length, `the ${v} view draws every solid`);
assert(sheet.shade === "אלון", "the shade is named");

// typed answers win and stop being assumptions
const typed = withBuildSpec(table.appearance!, withPartBuild({ hardware: [{ name: "בורג", size: "4×30", qty: 8 }] }, "shape:2", { stock: "פרופיל ברזל 40×40×2", finishCode: "RAL 9005 מט", joint: "ריתוך" }));
const sheet2 = buildSheetOf({ ...table, appearance: typed });
assert(sheet2.parts[1].stock === "פרופיל ברזל 40×40×2" && !sheet2.parts[1].stockIsDefault && sheet2.parts[1].joint === "ריתוך", "a typed stock and joint are used and are no longer defaults");
assert(sheet2.parts[1].finish.includes("RAL 9005"), "the finish code is printed");
assert(sheet2.hardware.length === 1 && sheet2.hardware[0].qty === 8, "the hardware list reaches the sheet");
assert(cleanBuildSpec({ parts: { x: { stock: "   ", thicknessMm: -4 } }, hardware: [{ name: "", qty: 3 }, { name: "x", qty: -1 }], code: 5 }) === undefined, "junk is cleaned to nothing");
assert(withBuildSpec(typed, undefined).build === undefined, "an empty spec removes the key");

// ── a chair built by its RECIPE: no shapes of its own, yet every part with its real size ──────────
const chair: Product = {
  id: "11111111-aaaa-bbbb-cccc-000000000009",
  name: "כיסא בנטווד",
  category: "chairs",
  layer: "floor",
  dimensions: { widthMm: 450, depthMm: 520, heightMm: 880 },
  categoryFields: {},
  styleTags: [],
  variants: [{ id: "v1", name: "אגוז", swatch: "#8a5a2b" }],
  appearance: { shape: "rect", content: "none", symbolStyle: "bentwood" },
};
const cs = buildSheetOf(chair);
const byKey = new Map(cs.parts.map((p) => [p.key, p]));
const seat = byKey.get("seat:1");
const legs = byKey.get("legs:1");
assert(!!seat && seat.card.kind === "turned" && seat.card.widthD === 370 && Math.abs(seat.zMm + seat.card.height - 440) <= 3, `the stuffed seat is turned, 370 across, its top at 440 (${seat && cardWords(seat.card)})`);
assert(!!legs && legs.qty === 4 && legs.card.kind === "rod" && Math.abs(legs.card.length - 408.6) < 0.2, "four splayed legs, one part, 409 along the leg");
assert(cs.parts.filter((p) => p.card.kind === "ring").length === 1, "the foot ring is a bent ring");
assert(cs.parts.filter((p) => p.key.startsWith("frame:") && p.card.kind === "rod" && p.card.length > 800 && p.zMm > 400).length === 2, "the back's two hoops are rods cut to their bent length");
assert(cs.levels.some((z) => z > 430 && z <= 443), `the seat's top is a level (${cs.levels.join(", ")})`);
assert(Math.abs(cs.overall.heightMm - 880) <= 3, "the chair is 880 high: a splayed leg is cut flat at its foot, not rounded under the floor");
assert(!!cs.topPart && cs.topPart.round, "the seat is dimensioned as a round on the plan");
assert(explodedOffsets(cs).some((o) => !!o && o.z > 0), "the exploded view lifts the seat");
assert(cs.assumptions.some((a) => a.includes("לא הוגדר חומר")), "a part with no material asks for one");

// no price or cost word reaches the data, and nothing printed carries the long dash (the cost field is
// spelt cost[P]rice: lib/build-sheet is scanned by check:costs, which refuses the identifier itself)
const json = JSON.stringify({ ...sheet, ...sheet2, cs: cs.parts, cut: cs.cut, as: cs.assumptions });
assert(!/unitPrice|cost[P]rice|supplier|מחיר|עלות/.test(json), "no price, cost or supplier in the sheet");
assert(!json.includes("\u2014"), "no long dash in anything the sheet prints");

// every material has a stock
assert(MATERIALS.every((m) => !!STOCK_DEFAULTS[m]?.stock), "every material has a default stock");

// a turned part carries its profile in mm
const vase: Product = {
  ...table,
  id: "22222222-aaaa-bbbb-cccc-000000000002",
  name: "אגרטל",
  category: "other",
  dimensions: { diameterMm: 200, heightMm: 400 },
  appearance: { shape: "circle", content: "none", material: "ceramic", revolve: [{ r: 0.5, z: 0 }, { r: 1, z: 0.5 }, { r: 0.4, z: 1 }] },
};
const vp = buildSheetOf(vase).parts.find((p) => p.card.kind === "turned");
assert(!!vp && vp.card.kind === "turned" && vp.card.widthD === 200 && vp.card.height === 400, `a turned part: ⌀200 × 400 (${vp && cardWords(vp.card)})`);

// ── a bent arm (a sweep): its solids hold the whole line, its card is a rod of the line's length ───
{
  const path = [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 60 }, { x: 200, y: 0, z: 0 }];
  const sweepPart: Part = { shape: "sweep", path, r: [10, 4], section: "round", at: { x: 50, y: -20, z: 300 } };
  const scene = {
    nodes: [{ kind: "body", tag: { type: "arm" }, material: { colour: "#c9a24a", kind: "metal" }, parts: [sweepPart], instances: [{ at: { x: 0, y: 0, z: 0 } }] }],
  } as unknown as Scene;
  const sol = solidsOf(scene);
  assert(sol.length === 1 && sol[0].hulls.length === path.length - 1, "a sweep is one hull per segment");
  const bx = sol[0].box;
  const R = 10;
  // Its ends are closed FLAT across the line, as the room closes them: past an end only by r × the
  // slope's share — the end at (200, 0, 0), r 4, its line falling 60 in 100.
  const lean = 60 / Math.hypot(100, 60);
  assert(
    path.every((p) => p.x + 50 >= bx.min.x - 1e-6 && p.x + 50 <= bx.max.x + 1e-6 && p.y - 20 >= bx.min.y - 1e-6 && p.y - 20 <= bx.max.y + 1e-6 && p.z + 300 >= bx.min.z - 1e-6 && p.z + 300 <= bx.max.z + 1e-6) &&
      bx.min.x <= 50 - R * lean + 0.1 && Math.abs(bx.max.x - (250 + 4 * lean)) < 0.1 && bx.max.z >= 360 && bx.min.y <= -20 - 4 && bx.max.y >= -20 + 4 && bx.max.y <= -20 + R + 1e-6,
    `the sweep's box holds every path point and the rod's thickness, its ends flat (${JSON.stringify(bx)})`,
  );
  // A leg read from the top: it ends ON the floor, never a ball's r under it (plan 2026-12-16 part shapes 7).
  const leg: Part = { shape: "sweep", path: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -400 }], r: [12, 10], section: "round", at: { x: 0, y: 0, z: 400 } };
  const legBox = solidsOf({ nodes: [{ kind: "body", tag: { type: "chair" }, material: { colour: "#c9a24a", kind: "metal" }, parts: [leg], instances: [{ at: { x: 0, y: 0, z: 0 } }] }] } as unknown as Scene)[0].box;
  assert(Math.abs(legBox.min.z) < 1e-6 && Math.abs(legBox.max.z - 400) < 1e-6 && Math.abs(legBox.max.x - 12) < 1e-6, `an upright swept leg stands from the floor to its top, ${Math.round(legBox.max.z)} mm, its widest r 12 (${JSON.stringify(legBox)})`);
}

// A chandelier whose arms are reshaped (withForms) derives without throwing, and its arms still GROUP: the
// keys that are not geometry (run, asBuilt, tie) and a sweep's plan bearing must not make each arm a part.
{
  const chand = (tiers: number, forms?: Record<string, { preset: string }>): Product => ({
    ...table,
    id: "11111111-aaaa-bbbb-cccc-00000000000b",
    name: "נברשת",
    category: "chandeliers",
    layer: "ceiling",
    dimensions: { diameterMm: 900, heightMm: 900 },
    categoryFields: { arms: 6 },
    appearance: { shape: "circle", content: "none", symbolStyle: "arms", chandelier: { tiers, crystals: "strands" }, ...(forms ? { forms } : {}) },
  });
  const arms = (p: Product) => buildSheetOf(p).parts.filter((q) => q.key.startsWith("arms"));
  const one = arms(chand(1));
  assert(one.length === 3 && one.every((q) => q.qty === 6), `six arms with no form: three rods of qty 6, never one part each (${one.map((q) => q.key + "x" + q.qty).join(", ")})`);
  const oneS = arms(chand(1, { arms: { preset: "s" } }));
  assert(oneS.length === 1 && oneS[0].qty === 6 && oneS[0].card.kind === "rod" && oneS[0].card.length > 0, `six S arms: ONE part, qty 6, a rod (${oneS.map((q) => q.key + "x" + q.qty).join(", ")})`);
  const oneStraight = arms(chand(1, { arms: { preset: "straight" } }));
  assert(oneStraight.length === 1 && oneStraight[0].qty === 6, "six straight arms: ONE part, qty 6");
  assert(oneS[0].card.kind === "rod" && oneStraight[0].card.kind === "rod" && oneS[0].card.length > oneStraight[0].card.length, `a bent arm is cut longer than its chord (${oneS[0].card.kind === "rod" ? oneS[0].card.length : "?"} against ${oneStraight[0].card.kind === "rod" ? oneStraight[0].card.length : "?"})`);
  // The 6-arm, 3-tier chandelier: 23 parts with no form — what the base branch (origin/feat/2026-12-08-part-shapes,
  // before the rod pass) derives for the same row, run in a temporary worktree on 2026-12-11.
  const plain3 = buildSheetOf(chand(3));
  assert(plain3.parts.length === 22, `the 3-tier chandelier has the base branch's 23 parts, a teardrop's ball and cone now one pear (${plain3.parts.length})`);
  const s3 = buildSheetOf(chand(3, { arms: { preset: "s" } }));
  const arm3 = s3.parts.filter((q) => q.key.startsWith("arms"));
  assert(arm3.length === 3 && arm3.map((q) => q.qty).sort().join() === "4,5,6", `…and with S arms one rod group per tier (${arm3.map((q) => q.key + "x" + q.qty).join(", ")})`);
  const garland = (b: typeof plain3) => b.parts.find((q) => q.key === "crystal:2");
  assert(!!garland(plain3) && garland(plain3)!.qty === garland(s3)!.qty && garland(s3)!.qty > 1, `the garland crystals group as before, one part (${garland(s3)?.qty})`);
  assert(s3.parts.length === 16, `the S-armed chandelier has 16 parts (its drops one pear each) (${s3.parts.length})`);
  // Turned on the plan or mirrored, an arm is the same part.
  const mk = (sign: number, theta: number): Solid[] => {
    const path = [{ x: 0, y: 0, z: 0 }, { x: 60, y: 10 * sign, z: 40 }, { x: 120, y: 0, z: 0 }].map((q) => ({ x: q.x * Math.cos(theta) - q.y * Math.sin(theta), y: q.x * Math.sin(theta) + q.y * Math.cos(theta), z: q.z }));
    const part: Part = { shape: "sweep", path, r: [6, 4], section: "round", at: { x: 0, y: 0, z: 0 } };
    return solidsOf({ nodes: [{ kind: "body", tag: { type: "arm" }, material: { colour: "#c9a24a", kind: "metal" }, parts: [part], instances: [{ at: { x: 0, y: 0, z: 0 } }] }] } as unknown as Scene);
  };
  assert(signatureOf(mk(1, 0)[0]) === signatureOf(mk(1, 1.1)[0]) && signatureOf(mk(1, 0)[0]) === signatureOf(mk(-1, 2.5)[0]), "a sweep turned or mirrored on the plan has the same signature");
}

// ── a part says its FORM, and an arm its section (plan 2026-12-11-part-shapes-3-sizes, Task 7, S8) ───
{
  const candle = (forms?: Record<string, unknown>): Product => ({
    ...table,
    id: "11111111-aaaa-bbbb-cccc-00000000000c",
    name: "פמוט",
    category: "candlesticks",
    layer: "table",
    dimensions: { diameterMm: 400, heightMm: 500 },
    categoryFields: { arms: 5 },
    appearance: { shape: "circle", content: "none", symbolStyle: "ring", ...(forms ? { forms } : {}) } as unknown as MapAppearance,
  });
  const armsForm = { preset: "s", section: "square", thickMm: [14, 8] };
  const sq = buildSheetOf(candle({ arms: armsForm }));
  const armPart = sq.parts.find((p) => p.key.startsWith("arms"));
  const want = formWords("candlestick", "arms", armsForm as never);
  assert(!!want && armPart?.form === want, `the arms part's form is formWords exactly (${armPart?.form})`);
  assert(!!armPart && armPart.card.kind === "rod" && armPart.card.section === "square", "the arm's card carries the sweep's own section");
  assert(!!armPart && cardWords(armPart.card).replace(/[\u2066\u2067\u2069]/g, "").startsWith("מרובע "), `a square arm's card words begin "מרובע" (${armPart && cardWords(armPart.card)})`);
  const roundArm = buildSheetOf(candle({ arms: { preset: "s", section: "round" } })).parts.find((p) => p.key.startsWith("arms"));
  assert(!!roundArm && roundArm.card.kind === "rod" && roundArm.card.section === undefined && !cardWords(roundArm.card).includes("עגול"), "a round arm names no section (absent = round)");
  const bal = buildSheetOf(candle({ body: { preset: "baluster" } }));
  assert(bal.parts.find((p) => p.key.startsWith("body"))?.form === "בלוסטר", "forms.body = baluster: the body part's form is \"בלוסטר\"");
  const none = buildSheetOf(candle());
  assert(none.parts.every((p) => !("form" in p)), "a row with no forms: no part has a form");
  assert(buildSheetOf(candle({ body: { preset: "nope" } })).parts.every((p) => !("form" in p)), "a form that says nothing is absent, never an empty string");
  const json2 = JSON.stringify(sq.parts.concat(bal.parts));
  assert(!/unitPrice|cost[P]rice|supplier|מחיר|עלות/.test(json2) && !json2.includes("\u2014"), "the form words carry no price, cost or long dash");
}

// ── every section is named for what it is: a side, a width × thickness, an envelope (R16) ──────────
{
  const strip = (t: string) => t.replace(/[\u2066\u2067\u2069]/g, "");
  const rod = (section: RodSection | undefined, dTop = 10, dBottom = 10): PartCard => ({ kind: "rod", dTop, dBottom, length: 157.1, ...(section ? { section } : {}) });
  const words = (c: PartCard) => strip(cardWords(c));
  const stock = (c: PartCard) => strip(stockWords(c, "מתכת"));
  assert(words(rod(undefined)) === "⌀10 × 157.1" && stock(rod(undefined)) === "מוט עגול מתכת ⌀10", "round: as it was, ⌀10 × 157.1 and מוט עגול מתכת ⌀10");
  assert(words(rod("square")) === "מרובע צלע 10 × 157.1" && stock(rod("square")) === "מוט מרובע מתכת 10×10", `square: a SIDE and a square stock (${words(rod("square"))} / ${stock(rod("square"))})`);
  assert(words(rod("flat")) === "שטוח 10×3 × 157.1" && stock(rod("flat")) === "פס שטוח מתכת 10×3", `flat: width × thickness, thickness = 0.6 of r = 0.3 of the width (${words(rod("flat"))} / ${stock(rod("flat"))})`);
  assert(words(rod("rope")) === "חבל ⌀10 × 157.1" && stock(rod("rope")) === "מוט חבל מתכת ⌀10", "rope: the envelope with the word");
  assert(words(rod("ornate")) === "מעוטר ⌀10 × 157.1" && stock(rod("ornate")) === "מוט מעוטר מתכת ⌀10", "ornate: the envelope with the word");
  assert(words(rod("square", 14, 8)) === "מרובע צלע 8→14 × 157.1" && words(rod("flat", 14, 8)) === "שטוח 8×2.4→14×4.2 × 157.1" && words(rod(undefined, 14, 8)) === "⌀8→⌀14 × 157.1", "a taper keeps the notation, applied to the section's own measure (start→end as the sheet always had it)");
  assert(stock(rod("flat", 14, 8)) === "פס שטוח מתכת 14×4.2", "the stock of a taper is its widest end");
  assert(rodLabel(undefined, 10) === "⌀10" && rodLabel("square", 14) === "צלע 14" && rodLabel("flat", 10) === "10×3" && rodLabel("rope", 10) === "⌀10", "the drawing's end labels follow the section");
  // Every printed pair is held in an isolate, and nothing uses the long dash.
  const printed = (["round", "square", "flat", "rope", "ornate"] as const).flatMap((sec) => [cardWords(rod(sec, 14, 8)), stockWords(rod(sec), "מתכת")]);
  assert(printed.every((t) => !t.includes("\u2014")), "no long dash in any section's words");
  assert(cardWords(rod("flat")).includes("\u2066") && stockWords(rod("flat"), "מתכת").includes("\u2066") && stockWords(rod("square"), "מתכת").includes("\u2066"), "a pair of numbers is inside a bidi isolate");
  // The arm on the sheet: the derived stock says it too, and two arms that differ only by section stay two parts.
  const candle2 = (section: string): Product => ({
    ...table,
    id: "11111111-aaaa-bbbb-cccc-00000000000d",
    name: "פמוט",
    category: "candlesticks",
    layer: "table",
    dimensions: { diameterMm: 400, heightMm: 500 },
    categoryFields: { arms: 5 },
    appearance: { shape: "circle", content: "none", symbolStyle: "ring", material: "metal", forms: { arms: { preset: "s", section } } } as unknown as MapAppearance,
  });
  const armOf = (section: string) => buildSheetOf(candle2(section)).parts.find((p) => p.key.startsWith("arms"))!;
  assert(armOf("flat").stock.startsWith("פס שטוח") && armOf("square").stock.startsWith("מוט מרובע") && armOf("rope").stock.startsWith("מוט חבל"), `the arm's derived stock follows its section (${armOf("flat").stock} / ${armOf("square").stock})`);
  const sweepSolid = (section: "round" | "square" | "flat"): Solid => {
    const part: Part = { shape: "sweep", path: [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 40 }, { x: 200, y: 0, z: 0 }], r: [6, 4], section, at: { x: 0, y: 0, z: 0 } };
    return solidsOf({ nodes: [{ kind: "body", tag: { type: "arm" }, material: { colour: "#c9a24a", kind: "metal" }, parts: [part], instances: [{ at: { x: 0, y: 0, z: 0 } }] }] } as unknown as Scene)[0];
  };
  const sigs = new Set((["round", "square", "flat"] as const).map((sec) => signatureOf(sweepSolid(sec))));
  assert(sigs.size === 3, "two arms that differ only by section have different signatures (stay two groups)");
}

// ── the stones counted per tier, shape, size and colour; a cut part in the sheet's words (plan
//    2026-12-11-part-shapes-4-cut, Task 9) ─────────────────────────────────────────────────────────
{
  const strip = (t: string) => t.replace(/[⁦-⁩]/g, "");
  const LEAF: CustomStone = { id: "leaf", name: "עלה", outline: [{ x: 0, y: 0 }, { x: 8, y: -12 }, { x: 0, y: -30 }, { x: -8, y: -12 }], thicknessMm: 4, facet: "flat", hang: "both" };
  const DISC: CustomStone = { id: "disc", name: "מטבע", outline: [{ x: -6, y: 0 }, { x: 6, y: 0 }, { x: 6, y: -12 }, { x: -6, y: -12 }], thicknessMm: 3, facet: "polished", hang: "top" };
  const strand: Strand = {
    run: [
      { stone: { shape: "octagon", sizeMm: 14 }, count: 3 },
      { stone: { shape: "custom", sizeMm: 30, customId: "leaf" }, count: 1 },
      { stone: { shape: "custom", sizeMm: 12, customId: "disc" }, count: 1 },
    ],
    end: { shape: "pear", sizeMm: 38 },
    colours: { kind: "alternate", colours: ["#ffffff", "#3355ff"] },
  };
  const chand3 = (forms?: Record<string, unknown>): Product => ({
    ...table,
    id: "11111111-aaaa-bbbb-cccc-00000000000e",
    name: "נברשת שלוש קומות",
    category: "chandeliers",
    layer: "ceiling",
    dimensions: { diameterMm: 900, heightMm: 900 },
    categoryFields: { arms: 6 },
    appearance: { shape: "circle", content: "none", symbolStyle: "arms", chandelier: { tiers: 3, crystals: "strands" }, stones: [LEAF, DISC], ...(forms ? { forms } : {}) } as unknown as MapAppearance,
  });
  const strung = chand3({ crystal: { strand } });
  const sheet = buildSheetOf(strung);
  // The stones the BUILD made: every part tagged `stone`, once per instance of its body.
  const tags = itemBodies(itemScene(strung).scene).flatMap((b) => b.instances.flatMap(() => b.parts.flatMap((p) => (p.stone ? [p.stone] : []))));
  const keyOf = (s: { tier?: number | null; shape: string; name?: string; sizeMm: number; colour?: string; hang?: string }) => [s.tier ?? "-", s.shape, s.name ?? "", s.sizeMm, s.colour ?? "", s.hang ?? ""].join("|");
  const built = new Map<string, number>();
  for (const t of tags) built.set(keyOf(t), (built.get(keyOf(t)) ?? 0) + 1);
  assert(tags.length > 0 && sheet.stones.length === built.size && sheet.stones.every((r) => built.get(keyOf(r)) === r.count), `the sheet's rows are the built stones, per tier, shape, size and colour (${sheet.stones.length} rows, ${tags.length} stones)`);
  const tiers = [...new Set(sheet.stones.map((r) => r.tier))];
  assert(tiers.length === 3 && tiers.every((t) => typeof t === "number"), `three tiers, each with its stones (${tiers.join(", ")})`);
  for (const t of tiers) {
    const want = tags.filter((s) => (s.tier ?? null) === t).length;
    const got = sheet.stones.filter((r) => r.tier === t).reduce((n, r) => n + r.count, 0);
    assert(want > 0 && got === want, `tier ${t}: ${got} stones, as built`);
  }
  assert(sheet.stones.every((r, i, all) => i === 0 || stoneOrder(all[i - 1], r) <= 0), "the rows run tier by tier, then shape · size · colour");
  const totals = stoneTotals(sheet.stones);
  const sumKey = (r: { shape: string; name?: string; sizeMm: number; colour?: string; hang?: string }) => [r.shape, r.name ?? "", r.sizeMm, r.colour ?? "", r.hang ?? ""].join("|");
  assert(totals.every((t) => t.count === sheet.stones.filter((r) => sumKey(r) === sumKey(t)).reduce((n, r) => n + r.count, 0)) && new Set(totals.map(sumKey)).size === totals.length, "each total is the sum of its rows over the tiers");
  assert(totals.reduce((n, t) => n + t.count, 0) === tags.length, `the totals add up to every stone built (${tags.length})`);
  assert(totals.some((t) => t.colour === "#ffffff") && totals.some((t) => t.colour === "#3355ff"), "a colour sequence splits the stones by colour");
  // T9-e: a colour is named, never a bare code — the crystal tone's name, else its place in the sequence.
  assert(sheet.stones.every((r) => !r.colour || (!!r.colourName && !r.colourName.includes("#"))), "every coloured stone has a name, and no name is a code");
  assert(totals.find((t) => t.colour === "#ffffff")?.colourName === "שקוף" && totals.find((t) => t.colour === "#3355ff")?.colourName === "צבע 2", `a crystal tone by its name ("שקוף"), any other by its place in the sequence ("צבע 2") (${totals.map((t) => t.colourName).join(", ")})`);
  // T9-f: the strand, once, in words.
  assert(sheet.strand?.words === strandWords(strand, [LEAF, DISC]) && sheet.strand?.colours === "לסירוגין שקוף / צבע 2", `the strand in words, and its colours (${sheet.strand?.colours})`);
  // T9-d: on the parts list a stone is named by its stone, one part per shape · size across the tiers and
  // colours, so its count is the stones page's total; the links are named as links.
  const stoneParts = sheet.parts.filter((p) => p.role === "stone");
  assert(stoneParts.length > 0 && stoneParts.every((p) => strip(p.name).startsWith("אבן · ") && !p.name.includes("חזית")), `the stone parts are named by their stone (${stoneParts.map((p) => strip(p.name)).join(" / ")})`);
  assert(stoneParts.some((p) => strip(p.name) === "אבן · מתומן 14 מ״מ"), "…\"אבן · מתומן 14 מ״מ\"");
  const totalOf = (shape: string, name: string | undefined, size: number) => totals.filter((t) => t.shape === shape && t.name === name && t.sizeMm === size).reduce((n, t) => n + t.count, 0);
  assert(
    stoneParts.every((p) => {
      const t = sheet.solids[p.solids[0]].part.stone!;
      return p.qty === totalOf(t.shape, t.name, t.sizeMm);
    }) && stoneParts.reduce((n, p) => n + p.qty, 0) === tags.length,
    `each stone part's count is the stones page's total for it, and together they are every stone (${stoneParts.map((p) => p.qty).join(" + ")} = ${tags.length})`,
  );
  assert(stoneParts.every((p) => !p.stockIsDefault && p.stock.startsWith("אבן מוכנה") && !sheet.assumptions.some((a) => a.includes(`חלק ${p.letter}:`) || a.includes(`חלק ${p.letter} (`))), "a stone is bought as it is: its stock says so and asks nothing");
  assert(sheet.cut.every((l) => !l.letters.some((x) => stoneParts.some((p) => p.letter === x)) || (l.group === "piece" && l.amount === undefined)), "on the cut list a stone is a finished piece, never m² of sheet");
  const links = sheet.parts.filter((p) => p.role === "link");
  assert(links.length > 0 && links.every((p) => p.name === "חוליית חיבור בין אבנים" && p.stock.startsWith("פין או חוט חיבור")), `the links between the stones are named as links (${links.map((p) => `${p.name} ×${p.qty}`).join(", ")})`);
  assert(new Set(links.map((p) => cardWords(p.card))).size === links.length, "one link part per length, across the tiers");
  // I-3 (final review): a link is found by its TAG, named and stocked by its role whatever its primitive
  // reads as, a metal pin or wire to confirm, never the crystal its piece is finished in; none at a gap of 0.
  const gapped = (gapMm: number) => buildSheetOf(chand3({ crystal: { strand: { run: [{ stone: { shape: "octagon", sizeMm: 14 }, count: 3 }], end: { shape: "pear", sizeMm: 38 }, gapMm } } }));
  const touching = gapped(0);
  assert(touching.parts.every((p) => p.role !== "link") && touching.cut.every((l) => !l.stock.includes("חיבור")), "a gap of 0: the stones touch, no link part and no link stock");
  const oneMm = gapped(1);
  const pin = oneMm.parts.filter((p) => p.role === "link");
  assert(pin.length === 1 && pin[0].kind === "rod" && pin[0].card.kind === "rod" && pin[0].card.length === 1 && strip(pin[0].stock) === "פין או חוט חיבור ⌀3" && pin[0].stockIsDefault, `a gap of 1 mm: the 1 mm link is a pin ⌀3 × 1 to confirm, never a "disc" (${pin.map((p) => `${strip(cardWords(p.card))} · ${strip(p.stock)}`).join(", ")})`);
  assert([...links, ...pin].every((p) => p.material === "metal" && p.materialWord === "מתכת" && p.tradeWord !== "זגגות" && !p.finish.includes("קריסטל")), `a link's material is metal, never the crystal (${pin.map((p) => `${p.materialWord} · ${p.tradeWord}`).join(", ")})`);
  assert(oneMm.cut.every((l) => !/לוח קריסטל 1 מ״מ/.test(strip(l.stock))) && oneMm.cut.some((l) => l.group === "linear" && strip(l.stock) === "פין או חוט חיבור ⌀3"), "…on the cut list a linear pin, never a 1 mm crystal sheet");
  const leaf = sheet.stones.find((r) => r.shape === "custom" && r.name === "עלה");
  const disc = sheet.stones.find((r) => r.shape === "custom" && r.name === "מטבע");
  assert(!!leaf && leaf.hang === "both" && !!disc && disc.hang === "top", "a drawn stone carries its name and its hang hole");
  assert(strip(stoneWords(leaf!)).includes("עלה") && strip(stoneWords(leaf!)).includes("נקב: שני קצוות") && strip(stoneWords(disc!)).includes("נקב: למעלה"), `…and says them: "${strip(stoneWords(leaf!))}", "${strip(stoneWords(disc!))}"`);
  const oct = sheet.stones.find((r) => r.shape === "octagon")!;
  assert(strip(stoneWords(oct)) === "מתומן 14 מ״מ" && !stoneWords(oct).includes("נקב"), `a stone of the gallery: its word and size, no hang hole (${strip(stoneWords(oct))})`);
  assert(stoneWords(oct).includes("⁦"), "its size is in an isolate");
  const stoneJson = JSON.stringify({ stones: sheet.stones, totals, words: sheet.stones.map(stoneWords) });
  assert(!/unitPrice|cost[P]rice|supplier|price|cost|מחיר|עלות/i.test(stoneJson) && !stoneJson.includes("—"), "no price, cost or long dash among the stones");
  // A candlestick's drops: stones of no tier, the piece's own.
  const drops = buildSheetOf({
    ...table,
    id: "11111111-aaaa-bbbb-cccc-00000000000f",
    name: "פמוט",
    category: "candlesticks",
    layer: "table",
    dimensions: { diameterMm: 400, heightMm: 500 },
    categoryFields: { arms: 5 },
    appearance: { shape: "circle", content: "none", symbolStyle: "ring", candles: { drops: "full" }, forms: { drops: { strand: { run: [{ stone: { shape: "drop", sizeMm: 20 }, count: 2 }] } } } } as unknown as MapAppearance,
  });
  assert(drops.stones.length > 0 && drops.stones.every((r) => r.tier === null), `a candlestick's drops are the piece's own (tier null) (${drops.stones.length} rows)`);
  // An unstrung piece: no stones section, as today.
  const unstrung = buildSheetOf(chand3());
  assert(unstrung.stones.length === 0 && unstrung.strand === undefined && unstrung.parts.every((p) => !p.role), "an unstrung chandelier: no stones, no strand line, no stone or link parts");
  assert(buildSheetOf(table).stones.length === 0 && buildSheetOf(chair).stones.length === 0, "a table and a chair: no stones");

  // formWords: the sheet reads a cut part in full, the tree and the card keep the short words.
  const back = { preset: "medallion", edge: "rounded" as const, thicknessMm: 40, openings: [{ outline: [{ x: 0.4, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.6, y: 0.6 }, { x: 0.4, y: 0.6 }], fill: "cane" as const }] };
  assert(formWords("chair", "back", back, { sheet: true }) === "מדליון · מעוגל · עובי 4 ס״מ · פתח: קש", `a chair back on the sheet: "מדליון · מעוגל · עובי 4 ס״מ · פתח: קש" (${formWords("chair", "back", back, { sheet: true })})`);
  assert(formWords("chair", "back", back) === "מדליון · מעוגל · פתח אחד", `…and in the tree, as before (${formWords("chair", "back", back)})`);
  assert(formWords("chair", "back", { ...back, thicknessMm: 45 }, { sheet: true }) === "מדליון · מעוגל · עובי 4.5 ס״מ · פתח: קש", "a thickness not whole in cm: one decimal");
  const hole = (x: number, fill: "empty" | "cane") => ({ outline: [{ x, y: 0.3 }, { x: x + 0.1, y: 0.3 }, { x: x + 0.1, y: 0.6 }, { x, y: 0.6 }], fill });
  const three = { preset: "medallion", openings: [hole(0.2, "cane"), hole(0.45, "empty"), hole(0.7, "cane")] };
  assert(formWords("chair", "back", three, { sheet: true }) === "מדליון · 3 פתחים: קש ⁦×2⁩, ריק", `several openings: "3 פתחים: קש ×2, ריק" (${formWords("chair", "back", three, { sheet: true })})`);
  const twoCane = { preset: "medallion", openings: [hole(0.2, "cane"), hole(0.6, "cane")] };
  assert(formWords("chair", "back", twoCane, { sheet: true }) === "מדליון · 2 פתחים: קש", `two of one fill: "2 פתחים: קש" (${formWords("chair", "back", twoCane, { sheet: true })})`);
  assert(formWords("chandelier", "crystal", { strand }, { sheet: true, custom: [LEAF, DISC] }) === strandWords(strand, [LEAF, DISC]), "a strand on the sheet reads strandWords");
  assert(formWords("chandelier", "crystal", { strand }) === null, "…and the tree's crystal row stays as it was");
  // A chair whose back is cut: the sheet's part says it in full.
  const cutChair = buildSheetOf({ ...chair, id: "11111111-aaaa-bbbb-cccc-000000000010", appearance: { shape: "rect", content: "none", symbolStyle: "dining", forms: { back } } as unknown as MapAppearance });
  const backPart = cutChair.parts.find((p) => p.key.startsWith("back"));
  assert(backPart?.form === "מדליון · מעוגל · עובי 4 ס״מ · פתח: קש", `the chair's back part reads the sheet's words (${backPart?.form})`);
  assert(cutChair.stones.length === 0, "…and the chair has no stones");
  // I-6 (final review): a holed back is drawn with its openings — each one's front and back rim, as an
  // extruded seat's holes are; the front view shows them over the slab.
  const ladder = buildSheetOf({ ...chair, id: "11111111-aaaa-bbbb-cccc-000000000011", appearance: { shape: "rect", content: "none", symbolStyle: "dining", forms: { back: { preset: "ladder" } } } as unknown as MapAppearance });
  const ladderBack = ladder.parts.find((p) => p.key.startsWith("back"))!;
  const slab = ladder.solids[ladderBack.solids[0]];
  const holes = slab.part.shape === "panel" ? (slab.part.holes?.length ?? 0) : 0;
  assert(holes === 4 && slab.rims.length === 2 + 2 * holes, `a ladder back's four slots are drawn: ${slab.rims.length} rims (the slab's 2 and each slot's front and back)`);
  const seen = viewOf("front", ladder.solids, { only: [ladderBack.solids[0]] })[0];
  assert(seen.rims.length === 1 + holes, `…and seen from the front, its outline and its ${holes} slots (${seen.rims.length} loops)`);
  const box = (pts: { x: number; y: number }[]) => ({ minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)), minY: Math.min(...pts.map((p) => p.y)), maxY: Math.max(...pts.map((p) => p.y)) });
  const outer = box(seen.rims[0].pts);
  assert(seen.rims.slice(1).every((r) => { const b = box(r.pts); return b.minX > outer.minX && b.maxX < outer.maxX && b.minY > outer.minY && b.maxY < outer.maxY; }), "…every slot inside the back's outline");
}

// ── a shell on the sheet: its form in words, its ⌀ at each end (plan 2026-12-15-part-shapes-5-shells,
// Task 8, W18) ───────────────────────────────────────────────────────────────────────────────────
{
  const lamp = (forms?: Record<string, unknown>): Product => ({
    ...table,
    id: "11111111-aaaa-bbbb-cccc-000000000020",
    name: "מנורה",
    category: "lamps",
    layer: "table",
    dimensions: { diameterMm: 400, heightMm: 600 },
    appearance: { shape: "circle", content: "none", ...(forms ? { forms } : {}) } as unknown as MapAppearance,
  });
  const bare = (s: string) => s.replace(/[⁦-⁩]/g, "");
  const shadeOf = (p: Product) => buildSheetOf(p).parts.filter((x) => x.key.startsWith("shade."));
  const bell = { preset: "bell", sides: 6, wallMm: 3, bottomOpen: false };
  const want = formWords("lamp", "shade", bell as never);
  const shades = shadeOf(lamp({ shade: bell }));
  assert(shades.length > 0, `a lamp's shade is on the sheet (${shades.map((p) => p.key).join(", ")})`);
  assert(!!want && shades.every((p) => p.form === want), `…each face of it says the shade's form in W18's words: "${want}" (${shades.map((p) => p.form).join(" / ")})`);
  // A face (a slot) is named by its part — "אהיל", not its primitive's word; both faces, each its own.
  const names = shades.map((p) => p.name);
  assert(shades.length === 1 ? names[0] === "אהיל" : names.every((n) => n.startsWith("אהיל · ")), `the shade's part is named "אהיל" (${names.join(" / ")})`);
  const outside = shades.find((p) => p.key.startsWith("shade.outside")) ?? shades[0];
  const words = bare(cardWords(outside.card));
  assert(outside.card.kind === "turned" && /^⌀\d+(\.\d)?→⌀\d+(\.\d)? × \d+/.test(words), `a bell's card reads its ⌀ at the bottom → at the top, then its height: "${words}"`);
  const ends = outside.card.kind === "turned" ? outside.card.ends : undefined;
  assert(!!ends && ends.dBottom > ends.dTop, `…wider at the foot than at the top (${ends?.dBottom} → ${ends?.dTop})`);
  const drum = shadeOf(lamp({ shade: { preset: "drum" } })).find((p) => p.key.startsWith("shade.outside"));
  assert(!!drum && !bare(cardWords(drum.card)).includes("→"), `a drum is one ⌀: "${drum && bare(cardWords(drum.card))}"`);
  // A turned part that is no shell keeps its "⌀ × h".
  const turnedNoShell = buildSheetOf(lamp({ shade: bell })).parts.filter((p) => p.card.kind === "turned" && !p.key.startsWith("shade."));
  assert(turnedNoShell.every((p) => p.card.kind === "turned" && !p.card.ends), `a turned part of no shell carries no ends (${turnedNoShell.map((p) => p.key).join(", ") || "none"})`);
  // No price on the sheet.
  assert(!/₪|מחיר|עלות/.test(JSON.stringify(buildSheetOf(lamp({ shade: bell })).parts)), "the shell's parts say no price");
}


// ── סידור on the sheet (plan 2026-12-16 part shapes 6, Task 9) ─────────────────────────────────────
{
  const row = parityRows().find((r) => r.key === "sami/15598")!.product; // an arms chandelier, two tiers
  const arranged = (arrange: MapAppearance["arrange"]): Product => ({ ...row, appearance: { ...row.appearance!, arrange } });
  const plain = buildSheetOf(row).parts.filter((p) => p.key.startsWith("arms:"));
  assert(plain.length > 0 && plain.every((p) => !p.name.includes("קומה")), `an unarranged piece's arms carry no level (${plain.map((p) => p.name).join(" / ")})`);
  const sheet = buildSheetOf(arranged({ arms: { levels: [{ id: "0" }, { id: "1", count: 4, form: { preset: "s" } }] } }));
  const arms = sheet.parts.filter((p) => p.key.startsWith("arms:"));
  const top = arms.find((p) => p.name.endsWith("קומה 2"));
  assert(!!top && top.qty === 4 && !!top.form?.startsWith("S"), `level 2's own S arms are a part of their own: "${top?.name}" · ${top?.form} · ×${top?.qty}`);
  assert(arms.some((p) => p.name.endsWith("קומה 1") && !p.form?.startsWith("S")), `…level 1's keep the part's form (${arms.map((p) => `${p.name}: ${p.form ?? "—"}`).join(" / ")})`);
  const one = buildSheetOf(arranged({ arms: { levels: [{ id: "0", form: { preset: "s" } }] } })).parts.filter((p) => p.key.startsWith("arms:"));
  assert(one.length > 0 && one.every((p) => !p.name.includes("קומה")) && one.some((p) => p.form?.startsWith("S")), `one level is no level to number — its own form still read (${one.map((p) => `${p.name}: ${p.form}`).join(" / ")})`);
  assert(!/₪|מחיר|עלות/.test(JSON.stringify(sheet.parts)), "the levels' parts say no price");
}
// ── the lamp (plan 2026-12-16 part shapes 7, Task 5): a traced lamp's stem, reshaped and sized, is a turned
//    part of its own, "גבעול ⌀ × h"; a wall lamp's S arm is a rod card with its words ──
{
  const traced = parityRows().find((r) => r.key === "sami/16914")!.product;
  const withA = (p: Product, a: object): Product => ({ ...p, appearance: { ...p.appearance!, ...a } as MapAppearance });
  const plain = buildSheetOf(traced).parts;
  assert(!plain.some((p) => p.name.startsWith("גבעול")), "a traced lamp that asks nothing of its stem: no stem part, its base one lathe as it always was");
  const stemForm = { preset: "baluster" };
  const stemmed = buildSheetOf(withA(traced, { forms: { stem: stemForm }, sizes: { stem: { heightMm: 300 } } })).parts;
  const stem = stemmed.filter((p) => p.name.startsWith("גבעול"));
  const stemWant = formWords("lamp", "stem", stemForm as never);
  assert(stem.length === 1 && stem[0].card.kind === "turned" && Math.abs(stem[0].card.height - 300) <= 1, `a stem made a baluster and typed 300 mm: ONE turned part "גבעול", 300 high (${stem.map((p) => `${p.name}: ${cardWords(p.card)}`).join(" / ")})`);
  assert(!!stemWant && stem[0].form === stemWant, `…its form in words (${stem[0].form})`);
  assert(stemmed.some((p) => p.name.startsWith("בסיס") && p.card.kind === "turned"), "…and the foot under it is the base's turned part still");

  const armForm = { preset: "s", section: "square", thickMm: [16, 8] };
  const wall = withA(traced, { lamp: { ...(traced.appearance?.lamp ?? {}), mount: "wall", heads: 1 }, forms: { arm: armForm } });
  const arm = buildSheetOf(wall).parts.filter((p) => p.name.startsWith("זרוע"));
  const armWant = formWords("lamp", "arm", armForm as never);
  assert(arm.length === 1 && arm[0].card.kind === "rod" && arm[0].card.section === "square", `a wall lamp's S arm: ONE rod part "זרוע", its section the sweep's (${arm.map((p) => `${p.name}: ${cardWords(p.card)}`).join(" / ")})`);
  assert(!!armWant && arm[0].form === armWant, `…its form in words (${arm[0].form})`);
  assert(!/₪|מחיר|עלות|unitPrice|cost[P]rice|supplier/.test(JSON.stringify(stemmed.concat(arm))) && !JSON.stringify(stemmed.concat(arm)).includes("—"), "the lamp's parts say no price, cost or long dash");
}
// ── a chair's legs (plan 2026-12-16 part shapes 7, Task 11): reshaped, they are bent rods — a line
//    per rake, the front pair and the rear ──
{
  const withA = (p: Product, a: object): Product => ({ ...p, appearance: { ...p.appearance!, ...a } as MapAppearance });
  const sabre = { preset: "sabre" };
  const sabreWords = formWords("chair", "legs", sabre as never);
  const dining = { id: "sheet-chair", name: "כיסא", category: "chairs", layer: "floor", dimensions: { widthMm: 450, depthMm: 500, heightMm: 900 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "rect", content: "none", symbolStyle: "dining" } as unknown as MapAppearance } as Product;
  const plainLegs = buildSheetOf(dining).parts.filter((p) => p.key.startsWith("legs"));
  const legs = buildSheetOf(withA(dining, { forms: { legs: sabre }, sizes: { legs: { reachMm: 60 } } })).parts.filter((p) => p.key.startsWith("legs"));
  const card = legs[0]?.card;
  assert(legs.length === 2 && legs.every((p) => p.qty === 2 && p.form === sabreWords) && card?.kind === "rod" && !!sabreWords && legs[0].form === sabreWords, `a dining chair, its legs sabre and splayed 6 cm: bent rods, ×2 in front and ×2 behind (its rear legs rake), "${sabreWords}" (${legs.map((p) => `${p.name}: ${p.form} ×${p.qty} ${cardWords(p.card)}`).join(" / ")})`);
  assert(card?.kind === "rod" && plainLegs.length === 2 && plainLegs[0].card.kind === "rod" && card.length > plainLegs[0].card.length, `…longer than the straight leg it was (${cardWords(plainLegs[0].card)} → ${cardWords(card)})`);
  const kiss = parityRows().find((r) => r.key === "kiss/chiavari")!.product;
  const kissLegs = buildSheetOf(withA(kiss, { forms: { legs: sabre }, sizes: { legs: { reachMm: 40 } } })).parts.filter((p) => p.key.startsWith("legs"));
  const lengths = kissLegs.map((p) => (p.card.kind === "rod" ? p.card.length : NaN));
  assert(kissLegs.length === 2 && kissLegs.every((p) => p.qty === 2 && p.card.kind === "rod" && p.form === sabreWords) && Math.max(...lengths) - Math.min(...lengths) < 3, `kiss/chiavari, sabre and splayed 4 cm: two bent rods ×2 — its rear legs rake back further than its front ones as built (${kissLegs.map((p) => `${p.form} ×${p.qty} ${cardWords(p.card)}`).join(" / ")})`);
  assert(!/₪|מחיר|עלות|unitPrice|cost[P]rice|supplier/.test(JSON.stringify(legs.concat(kissLegs))) && !JSON.stringify(legs.concat(kissLegs)).includes("—"), "the legs say no price, cost or long dash");
}
// ── a vase (plan 2026-12-16 part shapes 7, Task 16): its body's form and its wall, its foot, its handles ×2 ──
{
  const dsj = parityRows().find((r) => r.key === "decor/DSJ0231")!.product;
  const plain = buildSheetOf(dsj).parts;
  const outside = plain.find((p) => p.name === "גוף · חוץ");
  assert(!!outside && outside.card.kind === "turned" && /^דופן [\d.]+ מ״מ$/.test(outside.form ?? ""), `a vessel's outside says its wall (${outside?.form})`);
  const reshaped: Product = { ...dsj, appearance: { ...dsj.appearance!, forms: { body: { preset: "urn" }, foot: { preset: "step" } } } };
  const parts = buildSheetOf(reshaped).parts;
  const body = parts.find((p) => p.name === "גוף · חוץ");
  const foot = parts.find((p) => p.name === "רגל");
  assert(!!body && body.form === `אמפורה · ${outside!.form}` && body.card.kind === "turned", `a reshaped vessel: its body's form and its wall (${body?.form}, ${body && cardWords(body.card)})`);
  assert(!!foot && foot.form === "מדרגה" && foot.card.kind === "turned" && foot.qty === 1, `…and its foot, a part of its own: "רגל", its form (${foot?.form}, ${foot && cardWords(foot.card)})`);
  const urn: Product = { ...table, id: "22222222-aaaa-bbbb-cccc-000000000007", name: "כד", category: "vases", dimensions: { diameterMm: 250, heightMm: 400 }, appearance: { shape: "circle", content: "none", symbolStyle: "urn", forms: { handles: { preset: "ear" } } } as MapAppearance };
  const handles = buildSheetOf(urn).parts.find((p) => p.name === "ידיות");
  assert(!!handles && handles.qty === 2 && handles.card.kind === "rod" && handles.form === "אוזן", `a jar's handles in אוזן: one rod ×2 (${handles && `${handles.form} ×${handles.qty} ${cardWords(handles.card)}`})`);
  assert(!/₪|מחיר|עלות|unitPrice|cost[P]rice|supplier/.test(JSON.stringify(parts)) && !JSON.stringify(parts).includes("—"), "the vase says no price, cost or long dash");
}
// ── a design made of parts (an AI's, 2027-01-02): its own parts by name, in their own material ──
{
  const shade: Product = { ...table, id: "22222222-aaaa-bbbb-cccc-000000000008", name: "אהיל תוף", category: "chandeliers", layer: "ceiling", dimensions: { diameterMm: 950, heightMm: 540 }, appearance: { shape: "circle", content: "none", model: { sizeCm: { width: 95, depth: 95, height: 54 }, parts: DRUM_SHADE.map((p) => cleanPart(p)!) } } as MapAppearance };
  const parts = buildSheetOf(shade).parts;
  const cloth = parts.find((p) => p.name === "אהיל");
  assert(cloth?.material === "velvet" && cloth.stock === "יריעת קטיפה / בד", `a design's wall is named and cut of its cloth (${cloth?.name}, ${cloth?.stock})`);
  assert(parts.every((p) => /שוליים|בטנה|שלד|נורה|כבל|אהיל/.test(p.name)) && parts.filter((p) => p.name.startsWith("שלד")).every((p) => p.material === "metal"), `…and every other part by the name the editor lists it under (${parts.map((p) => p.name).join(" / ")})`);
}

console.log("build-sheet: all ok");
