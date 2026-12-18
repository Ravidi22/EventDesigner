// npm run check:rod-form-layout — ./rod-form-layout.ts: rod part mode's drawing arithmetic (the fit with
// the start at the right, the screen ↔ arm frame mapping, the thick → thin band, the copies from above).
import { itemScene } from "@/lib/scene/item-scene";
import { rodParts } from "@/lib/scene/pieces";
import { rodPathOf } from "@/lib/catalog/part-forms";
import { chordFrame } from "@/lib/catalog/rod-path";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { bandPath, copiesFigure, fitRod, fromScreen, inRing, reachTextAt, sizedArmFrame, startLabelAt, tenthCm, textWidth, toScreen, wholeCm, type FitBox } from "./rod-form-layout";

const assert = (ok: unknown, what: string) => {
  if (!ok) {
    console.error(`check:rod-form-layout FAILED — ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

const box: FitBox = { w: 600, h: 560, start: 100, end: 90, top: 110, bottom: 80 };

// ── the fit: start at the right, reach to the left, up up, inside the margins ──
{
  const l = fitRod([{ x: 300, z: 0 }, { x: 300, z: 120 }], box);
  const s = toScreen(l, { x: 0, z: 0 });
  const e = toScreen(l, { x: 300, z: 120 });
  assert(s.x > e.x, `the start is to the right of the end (${s.x.toFixed(1)} > ${e.x.toFixed(1)})`);
  assert(e.y < s.y, "an end that rises is drawn higher");
  assert(near(s.x, box.w - box.start, 1e-6) && near(e.x, box.end, 1e-6), `a wide arm fills the width between the margins (${s.x.toFixed(1)}, ${e.x.toFixed(1)})`);
  const back = fromScreen(l, e);
  assert(near(back.x, 300, 1e-9) && near(back.z, 120, 1e-9), "fromScreen undoes toScreen");
  // A level straight arm keeps its proportions: one scale both ways, not stretched to the box's height.
  const flat = fitRod([{ x: 400, z: 0 }], box);
  assert(near(flat.k, (box.w - box.start - box.end) / 400), `a level arm is fitted by its reach (${flat.k.toFixed(3)} px/mm)`);
  // Everything fitted lies inside the inner box.
  const pts = [{ x: -40, z: -80 }, { x: 260, z: 200 }];
  const l2 = fitRod(pts, box);
  const inside = [{ x: 0, z: 0 }, ...pts].every((p) => {
    const q = toScreen(l2, p);
    return q.x >= box.end - 1e-6 && q.x <= box.w - box.start + 1e-6 && q.y >= box.top - 1e-6 && q.y <= box.h - box.bottom + 1e-6;
  });
  assert(inside, "every fitted point (the start too) lies inside the margins");
  // A zero arm does not divide by zero.
  const zero = fitRod([], box);
  assert(Number.isFinite(zero.k) && Number.isFinite(zero.sx0) && Number.isFinite(zero.sy0), "an arm of no length still fits");
}

// ── the band: as wide as asked at each end, closed ──
{
  const d = bandPath([{ x: 0, y: 0 }, { x: 100, y: 0 }], 20, 6);
  const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  // M left0 L left1 L right1 L right0 Z → (0,10) (100,3) (100,-3) (0,-10)
  assert(d.startsWith("M") && d.endsWith("Z"), "the band is one closed path");
  assert(near(Math.abs(nums[1] - nums[7]), 20, 0.11) && near(Math.abs(nums[3] - nums[5]), 6, 0.11), `20 wide at the start, 6 at the end (${d})`);
  assert(bandPath([{ x: 5, y: 5 }, { x: 5, y: 5 }], 10, 10) === "", "a line of one point draws nothing");
}

// ── the copies from above ──
{
  const eight = Array.from({ length: 8 }, (_, i) => ({ bearingDeg: i * 45, reach: 300 }));
  const f = copiesFigure(eight, 150);
  assert(f.lines.length === 8, "a line per copy");
  const r = f.lines.map((q) => Math.hypot(q.x2 - f.c, q.y2 - f.c));
  assert(r.every((v) => near(v, r[0], 1e-9)) && r[0] < f.c, `equal arms reach equally, inside the figure (${r[0].toFixed(1)} < ${f.c})`);
  assert(near(f.lines[2].x2, f.c, 1e-9) && f.lines[2].y2 > f.c, "a bearing of 90° points down the screen, as plan +y does");
  const mixed = copiesFigure([{ bearingDeg: 0, reach: 300 }, { bearingDeg: 180, reach: 100 }], 150);
  const [a, b] = mixed.lines.map((q) => Math.hypot(q.x2 - q.x1, q.y2 - q.y1));
  assert(near(a / b, 3, 1e-9), "a shorter copy is drawn shorter in proportion");
  assert(copiesFigure([], 150).lines.length === 0, "no copies, no lines");
  // One copy is drawn too (Plan 3 Task 9: "זרוע אחת"), and an upright one (reach 0 — a fan of one) is a
  // dot on the ring, never nothing.
  const one = copiesFigure([{ bearingDeg: 0, reach: 300 }], 150);
  assert(one.lines.length === 1 && one.lines[0].x2 > one.c, "one copy draws one line, out along its bearing");
  const upright = copiesFigure([{ bearingDeg: 0, reach: 0 }], 150);
  const u = upright.lines[0];
  assert(upright.lines.length === 1 && [u.x1, u.y1, u.x2, u.y2].every(Number.isFinite) && near(Math.hypot(u.x2 - upright.c, u.y2 - upright.c), upright.inner, 1e-9), "an upright copy (reach 0) is a dot on the inner ring — finite, drawn");
  assert(inRing(eight), "eight copies spread round stand in a ring");
  assert(!inRing([0, 180, 0, 180, 0].map((bearingDeg) => ({ bearingDeg }))), "a fan in one plane is not a ring");
  assert(!inRing([{ bearingDeg: 0 }, { bearingDeg: 120 }]), "two copies are never a ring");
  assert(!inRing([0, 30, 60, 90].map((bearingDeg) => ({ bearingDeg }))), "copies bunched on one side are not a ring");
  assert(inRing([-120, 0, 120].map((bearingDeg) => ({ bearingDeg }))), "negative bearings are read round the circle");
}

// ── the start's words: beside the start, away from the arm, inside the drawing (Plan 3 Task 9) ──
{
  const B = { w: 600, h: 560 };
  const W = 170;
  /** The words' span on screen: under the drawing's `direction: rtl`, "start" runs LEFT from x, "end" right. */
  const span = (l: { x: number; anchor: "start" | "end" }) => (l.anchor === "start" ? [l.x - W, l.x] : [l.x, l.x + W]);
  const inside = (l: { x: number; y: number; anchor: "start" | "end" }) => {
    const [a, b] = span(l);
    return a >= -1e-9 && b <= B.w + 1e-9 && l.y >= 0 && l.y <= B.h;
  };
  // A start at the RIGHT edge, the arm reaching left (the usual): the words would run off the right.
  const right = startLabelAt({ x: 590, y: 300 }, -1, B, W);
  assert(inside(right), `a start at the right edge keeps its words inside (${span(right).map((v) => v.toFixed(1)).join("…")})`);
  // A start at the LEFT edge, the arm reaching right (a backward arm, x < 0): the words would run off the left.
  const left = startLabelAt({ x: 10, y: 300 }, 1, B, W);
  assert(inside(left), `a start at the left edge keeps its words inside (${span(left).map((v) => v.toFixed(1)).join("…")})`);
  // With room, the words sit on the side AWAY from the arm.
  const midL = span(startLabelAt({ x: 300, y: 300 }, -1, B, W));
  assert(midL[0] >= 300, `an arm reaching left: the words run right of the start (${midL[0].toFixed(1)} ≥ 300)`);
  const midR = span(startLabelAt({ x: 300, y: 300 }, 1, B, W));
  assert(midR[1] <= 300, `an arm reaching right: the words run left of the start (${midR[1].toFixed(1)} ≤ 300)`);
  // Below the drawing's foot, the words come back up into it.
  assert(inside(startLabelAt({ x: 300, y: 900 }, -1, B, W)), "a start row below the drawing is held inside it");
  // Words wider than the drawing still start inside it.
  const wide = startLabelAt({ x: 300, y: 300 }, -1, { w: 100, h: 560 }, W);
  assert(wide.anchor === "start" ? wide.x <= 100 : wide.x >= 0, "words wider than the drawing start at its edge");
}

// ── the reach's figure: on its line when it fits, else beyond the outer end (Plan 3 Task 9) ──
{
  const W = 90;
  const on = reachTextAt(500, 100, W);
  assert(!on.outside && near(on.x, 300), "a long reach: the figure in the middle of its line");
  assert(!reachTextAt(500, 500 - (W + 8), W).outside, "a line exactly the figure + 8 px long still holds it");
  const short = reachTextAt(300, 280, W);
  assert(short.outside && short.x < 280, `a short reach (an arm reaching left): outside, beyond its end (${short.x} < 280)`);
  assert(reachTextAt(300, 300 - (W + 7.9), W).outside, "a line shorter than the figure + 8 px: outside");
  const back = reachTextAt(100, 130, W);
  assert(back.outside && back.x > 130, "a short backward reach (to the right): outside, beyond its end on the right");
  const zero = reachTextAt(300, 300, W);
  assert(zero.outside && zero.x < 300 && Number.isFinite(zero.x), "no reach (an upright arm): outside, to the left as an arm reaches");
}

// ── part mode draws the SIZED arm (ruling R22): its drawn end is the end the room built ──
{
  const row = (category: string, dims: Product["dimensions"], arms: number, appearance: Record<string, unknown>): Product =>
    ({ id: "layout-row", name: "x", category, layer: category === "chandeliers" ? "ceiling" : "table", dimensions: dims, categoryFields: { arms }, styleTags: [], variants: [], appearance: { shape: "circle", content: "none", ...appearance } as unknown as MapAppearance }) as Product;
  const cases: [string, Product][] = [
    ["a ring candlestick, reach 25 / rise 8", row("candlesticks", { diameterMm: 400, heightMm: 500 }, 5, { symbolStyle: "ring", sizes: { arms: { reachMm: 250, riseMm: 80 } } })],
    ["…its reach alone typed", row("candlesticks", { diameterMm: 400, heightMm: 500 }, 5, { symbolStyle: "ring", sizes: { arms: { reachMm: 220 } } })],
    ["…a drawn arm with a reach typed", row("candlesticks", { diameterMm: 400, heightMm: 500 }, 5, { symbolStyle: "ring", forms: { arms: { path: [{ x: 0, y: 0 }, { x: 0.5, y: 0.2 }, { x: 1.2, y: 0.3 }] } }, sizes: { arms: { reachMm: 260 } } })],
    ["a classic chandelier, reach 50 / rise −6", row("chandeliers", { diameterMm: 1000, heightMm: 800 }, 8, { symbolStyle: "arms", sizes: { arms: { reachMm: 500, riseMm: -60 } } })],
    ["…the same with nothing typed", row("chandeliers", { diameterMm: 1000, heightMm: 800 }, 8, { symbolStyle: "arms" })],
  ];
  for (const [what, p] of cases) {
    const view = rodParts(itemScene(p).scene).runs.get("arms")!;
    const path = rodPathOf(p.category === "chandeliers" ? "chandelier" : "candlestick", "arms", p.appearance?.forms?.arms) ?? view.builtPath;
    const last = path.points[path.points.length - 1];
    const f = sizedArmFrame(view.len, view.rise, last, p.appearance?.sizes?.arms);
    const drawn = f.toArm(last);
    const plain = chordFrame(view.len, view.rise).toArm(last);
    console.log(`  ${what}: drawn end ${drawn.x.toFixed(1)} / ${drawn.z.toFixed(1)}, room ${view.end.x.toFixed(1)} / ${view.end.z.toFixed(1)} (unsized frame ${plain.x.toFixed(1)} / ${plain.z.toFixed(1)})`);
    assert(near(drawn.x, view.end.x, 0.5) && near(drawn.z, view.end.z, 0.5), `${what}: the drawn end is the end the room built`);
    const mid = path.points[Math.floor(path.points.length / 2)];
    const back = f.toChord(f.toArm(mid));
    assert(near(back.x, mid.x, 1e-9) && near(back.y, mid.y, 1e-9), "…and a pointer maps back to the stored line exactly");
  }
}

// ── a chair's legs (plan 2026-12-16 part shapes 7): a splay is a SHEAR — the drawn foot is the room's ──
{
  const chair = (style: string, appearance: Record<string, unknown>): Product =>
    ({ id: "layout-chair", name: "x", category: "chairs", layer: "floor", dimensions: { widthMm: 450, depthMm: 500, heightMm: 900 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "rect", content: "none", symbolStyle: style, ...appearance } as unknown as MapAppearance }) as Product;
  const cases: [string, Product][] = [
    ["dining legs splayed 6 cm", chair("dining", { sizes: { legs: { reachMm: 60 } } })],
    ["chiavari legs, sabre, splayed 4 cm", chair("chiavari", { forms: { legs: { preset: "sabre" } }, sizes: { legs: { reachMm: 40 } } })],
    ["nairobi (built splayed) set upright (0)", chair("dining", { chair: { model: "nairobi" }, sizes: { legs: { reachMm: 0 } } })],
  ];
  for (const [what, p] of cases) {
    const view = rodParts(itemScene(p).scene).runs.get("legs")!;
    const path = rodPathOf("chair", "legs", p.appearance?.forms?.legs) ?? view.builtPath;
    const last = path.points[path.points.length - 1];
    const f = sizedArmFrame(view.len, view.rise, last, p.appearance?.sizes?.legs, true);
    const drawn = f.toArm(last);
    console.log(`  ${what}: drawn foot ${drawn.x.toFixed(1)} / ${drawn.z.toFixed(1)}, room ${view.end.x.toFixed(1)} / ${view.end.z.toFixed(1)}, turn [${f.turn.map((t) => t.toFixed(3))}]`);
    assert(near(drawn.x, view.end.x, 0.5) && near(drawn.z, view.end.z, 0.5), `${what}: the drawn foot is the foot the room built — out to the splay, on the floor`);
    const mid = path.points[Math.floor(path.points.length / 2)];
    const back = f.toChord(f.toArm(mid));
    assert(near(back.x, mid.x, 1e-9) && near(back.y, mid.y, 1e-9), "…and a pointer maps back to the stored line exactly");
  }
}

assert(textWidth("שלוחה 12 ס״מ", 13) >= 60 && textWidth("", 13) === 0, "a text's width is estimated from its length and size");

assert(wholeCm(1234) === 123 && tenthCm(1234) === 123.4 && tenthCm(-55) === -5.5, "ס״מ: whole and to one decimal");

console.log("check:rod-form-layout — ok");
