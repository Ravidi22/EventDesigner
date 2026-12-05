// npm run check:build-sheet — the manufacturing drawing's data (./derive.ts, ./angles.ts, ./spec.ts, ./stock.ts).
import type { Product } from "@/lib/catalog/types";
import { cornerAngles, sidesOf, asRectangle } from "./angles";
import { buildSheetOf, partSizeWords } from "./derive";
import { cleanBuildSpec, withBuildSpec, withPartBuild } from "./spec";
import { MATERIALS } from "@/lib/catalog/material";
import { STOCK_DEFAULTS } from "./stock";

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

// ── a table: a 120×60 top (18 plywood sheet), four legs by a repeat, a triangular shelf ───────────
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
assert(sheet.parts.length === 3, `three parts (${sheet.parts.length})`);
assert(sheet.overall.widthMm === 1200 && sheet.overall.heightMm === 750, `overall ${sheet.overall.widthMm} × ${sheet.overall.depthMm} × ${sheet.overall.heightMm}`);
const [top, leg, shelf] = sheet.parts;
assert(top.piece.kind === "rect" && top.piece.aMm === 1200 && top.piece.bMm === 600, "the top is a 1200 × 600 rectangle");
assert(top.material === "wood" && top.stockIsDefault && top.stock.includes("18"), "the top is wood, on the default 18 mm stock, marked a default");
assert(leg.material === "metal" && leg.trade === "metalwork", "the legs are metal, for the metalworker");
assert(leg.qty === 4, `the repeat's four legs are one part, qty 4 (${leg.qty})`);
assert(shelf.piece.kind === "polygon" && shelf.piece.corners.length === 3, "the shelf is a triangle with three corners");
assert(shelf.zMm === 200 && shelf.heightMm === 18, "the shelf stands at 200 and is 18 thick");
assert(shelf.piece.corners.map((c) => c.deg).sort((a, b) => a - b).join() === "45,45,90", "its angles are 45, 45, 90");
assert(sheet.assumptions.length >= 2 && sheet.assumptions.some((s) => s.includes("ברירת מחדל")), "the defaults are listed as assumptions");
assert(partSizeWords(top).includes("1200 × 600") && partSizeWords(top).includes("750"), `size words: ${partSizeWords(top)}`);
assert(sheet.elevations.front.filter((b) => b.no === leg.no).length === 4, "a repeat's four legs are four boxes in the front view");
assert(sheet.elevations.front.filter((b) => b.no === leg.no).some((b) => b.a0 < -500) && sheet.elevations.front.filter((b) => b.no === leg.no).some((b) => b.a1 > 500), "…standing at the corners, not at the middle");
assert(sheet.stock.some((s) => s.trade === "metalwork" && s.qty === 4), "the stock list counts the four legs");
assert(sheet.elevations.front.length === 6, `the front view has a box per part and per copy (${sheet.elevations.front.length})`);
assert(sheet.assumptions.some((s) => s.includes("מצויר לפי סוג")) === false, "an item with its own parts carries no recipe note");
assert(sheet.shade === "אלון" && top.colour === "#a87b52", "the colour is the shade's swatch");

// typed answers win and stop being assumptions
const typed = withBuildSpec(table.appearance!, withPartBuild({}, "base", { stock: "אורן 25 מ״מ", finishCode: "לכה שקופה", joint: "דיבלים" }));
const sheet2 = buildSheetOf({ ...table, appearance: typed });
assert(sheet2.parts[0].stock === "אורן 25 מ״מ" && !sheet2.parts[0].stockIsDefault && sheet2.parts[0].joint === "דיבלים", "a typed stock and joint are used and are no longer defaults");
assert(sheet2.parts[0].finish.includes("לכה שקופה") && sheet2.parts[0].finishCode === "לכה שקופה", "the finish code is printed");
assert(cleanBuildSpec({ parts: { x: { stock: "   ", thicknessMm: -4 } }, code: 5 }) === undefined, "junk is cleaned to nothing");
assert(withBuildSpec(typed, undefined).build === undefined, "an empty spec removes the key");

// no price or cost word reaches the data
const json = JSON.stringify({ ...sheet, ...sheet2 });
assert(!/unitPrice|costPrice|supplier|מחיר|עלות/.test(json), "no price, cost or supplier in the sheet");

// every material has a stock
assert(MATERIALS.every((m) => !!STOCK_DEFAULTS[m]?.stock), "every material has a default stock");

// a turned part carries its profile in mm
const vase: Product = {
  ...table,
  id: "22222222-aaaa-bbbb-cccc-000000000002",
  name: "אגרטל",
  dimensions: { diameterMm: 200, heightMm: 400 },
  appearance: { shape: "circle", content: "none", material: "ceramic", revolve: [{ r: 0.5, z: 0 }, { r: 1, z: 0.5 }, { r: 0.4, z: 1 }] },
};
const v = buildSheetOf(vase).parts[0];
assert(v.kind === "turned" && v.piece.kind === "circle" && v.piece.aMm === 200 && v.profile?.length === 3 && v.profile[1].rMm === 100 && v.profile[1].zMm === 200, "a turned part: ⌀200, profile in mm");

console.log("build-sheet: all ok");
