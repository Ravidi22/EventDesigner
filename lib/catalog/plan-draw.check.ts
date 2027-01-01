// npm run check:plan-draw — the self-check of ./plan-draw.ts and the chair and lamp drawings it feeds
// (components/item-symbol.tsx), kept beside it so it never ships in the browser bundle (EVE-159).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ItemSymbol, SeatChair } from "@/components/item-symbol";
import { itemBody } from "@/lib/scene/items";
import type { ItemContext } from "@/lib/scene/item-context";
import type { Part } from "@/lib/scene/types";
import type { Footprint } from "@/lib/studio/footprint";
import { CHAIR_MODELS, type ChairModel } from "./chair";
import type { LampForm } from "./lamp";
import { CHAIR_STYLES, type ChairStyle } from "./symbols";
import {
  CHAIR_DESIGN_ON_PLAN,
  CHAIR_PICTURES,
  FORMS_DRAWN,
  GLASS_ON_PLAN,
  LAMP_SPEC_ON_PLAN,
  MODEL_PICTURE,
  PIECES_ON_PLAN,
  ROUND_SEAT_MODELS,
  STYLE_PICTURE,
  chairDrawOf,
  chairPictureOf,
  chairPicturesComplete,
  lampDrawOf,
  lampFormView,
  type ChairDraw,
  type ChairPicture,
  type LampDraw,
} from "./plan-draw";
import type { MapAppearance, Product } from "./types";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

// ── every style and model has its drawing, the stated one ────────────────────────────────────────
// The table itself, pinned: a new style or model is refused until it is given a drawing here — it
// cannot fall back to "dining" unseen (Record<…> already refuses one left out of plan-draw.ts).
const STYLES_AS: Record<ChairStyle, ChairPicture> = {
  dining: "dining",
  chiavari: "chiavari",
  crossback: "crossback",
  ghost: "ghost",
  folding: "folding",
  armchair: "armchair",
  stool: "stool",
  bench: "bench",
  // The five open backs: a thin rail between two posts from above, the chiavari's top view (the shared
  // drawing stated in plan-draw.ts STYLE_PICTURE).
  ring: "chiavari",
  loops: "chiavari",
  napoleon: "chiavari",
  lattice: "chiavari",
  scroll: "chiavari",
  bentwood: "bentwood",
  wishbone: "wishbone",
  bolster: "bolster",
  pad: "pad",
};
for (const s of CHAIR_STYLES) assert(STYLE_PICTURE[s] === STYLES_AS[s], `style ${s} is drawn as ${STYLES_AS[s]} (got ${STYLE_PICTURE[s]})`);
assert(Object.keys(STYLE_PICTURE).length === CHAIR_STYLES.length && chairPicturesComplete(), "every style and every model has its drawing");
const MODELS_AS: Record<ChairModel, ChairPicture> = {
  chiavari: "chiavari",
  "chiavari-cane": "chiavari",
  wash: "chiavari",
  ixim: "chiavari",
  napoleon: "chiavari",
  venezia: "chiavari",
  chanel: "chiavari",
  vienna: "chiavari",
  diamond: "chiavari",
  "art-deco": "chiavari",
  nairobi: "chiavari",
  safari: "chiavari",
  "bistro-paris": "chiavari",
  romeo: "chiavari",
  australian: "bentwood",
  "cross-light": "crossback",
  vegas: "dining",
  viking: "wishbone",
  belmond: "pad",
  "saint-tropez": "chiavari",
  madonna: "bolster",
  "bamboo-folding": "folding",
  versailles: "folding",
};
for (const m of CHAIR_MODELS) assert(MODEL_PICTURE[m] === MODELS_AS[m], `model ${m} is drawn as ${MODELS_AS[m]} (got ${MODEL_PICTURE[m]})`);
// Every drawing is one some style is: a model never needs a drawing no style has.
for (const p of CHAIR_PICTURES) assert(CHAIR_STYLES.some((s) => STYLE_PICTURE[s] === p), `the drawing ${p} is some style's`);

// ── the drawings, rendered: one per drawing, and the shared ones the same ───────────────────────────
const markup = (el: ReactElement) => renderToStaticMarkup(createElement("svg", null, el));
const CHAIR_BOX = { kind: "rect" as const, widthMm: 460, depthMm: 520 };
const chairSvg = (style: ChairStyle, chair?: ChairDraw, extra: Record<string, unknown> = {}) => markup(createElement(ItemSymbol, { kind: "chair", footprint: CHAIR_BOX, count: 1, chairStyle: style, chair, tone: "#d9c7a3", ...extra }));
const seatSvg = (style: ChairStyle, chair?: ChairDraw, extra: Record<string, unknown> = {}) => markup(createElement(SeatChair, { widthMm: 460, depthMm: 520, style, chair, tone: "#d9c7a3", ...extra }));
const shapes = (svg: string) => (svg.match(/<(path|rect|circle|ellipse|line|polygon|polyline)\b/g) ?? []).length;
for (const draw of [chairSvg, seatSvg]) {
  for (const a of CHAIR_STYLES)
    for (const b of CHAIR_STYLES) {
      const same = draw(a) === draw(b);
      assert(same === (STYLE_PICTURE[a] === STYLE_PICTURE[b]), `${a} and ${b} are drawn ${same ? "alike" : "apart"}, as their drawings ${STYLE_PICTURE[a]} and ${STYLE_PICTURE[b]} say`);
    }
}
// A model's drawing is the style's that draws it: a ניירובי filed as bentwood is a chiavari from above.
for (const m of CHAIR_MODELS) {
  const row = product("chairs", { symbolStyle: "bentwood", chair: { model: m } });
  const d = chairDrawOf(row);
  const as = CHAIR_STYLES.find((s) => STYLE_PICTURE[s] === MODEL_PICTURE[m])!;
  assert(chairPictureOf("bentwood", d) === MODEL_PICTURE[m], `model ${m} on a bentwood row is drawn as ${MODEL_PICTURE[m]}`);
  if (d?.round) assert(ROUND_SEAT_MODELS.has(m) && chairSvg("bentwood", d) !== chairSvg(as), `model ${m}: the ${as} drawing on its own round seat`);
  else assert(chairSvg("bentwood", d) === chairSvg(as), `model ${m} draws exactly the ${as} style's drawing`);
}

// ── cheap: a room holds hundreds of chairs ──────────────────────────────────────────────────────
const BUDGET = 8;
for (const s of CHAIR_STYLES) {
  for (const d of [undefined, { cushion: true as const, cushionColour: "#ffffff" }, { round: true as const, cushion: true as const }]) {
    assert(shapes(chairSvg(s, d)) <= BUDGET && shapes(seatSvg(s, d)) <= BUDGET, `${s} is drawn in at most ${BUDGET} shapes (${shapes(seatSvg(s, d))})`);
  }
}

// ── what a row says beyond its style ────────────────────────────────────────────────────────────
function product(category: string, appearance: Record<string, unknown>, extra: Partial<Product> = {}): Product {
  return { id: `row-${category}-${JSON.stringify(appearance).length}`, category, name: "x", variants: [], appearance: { shape: "rect", ...appearance } as MapAppearance, ...extra } as unknown as Product;
}
assert(chairDrawOf(product("chairs", {})) === undefined && chairDrawOf(product("chairs", { symbolStyle: "wishbone" })) === undefined, "a row that says nothing beyond its style: nothing to draw beyond it");
assert(chairDrawOf(product("lamps", { chair: { model: "viking" } })) === undefined && lampDrawOf(product("chairs", { lamp: { heads: 3 } })) === undefined, "only a chair has a chair's drawing, only a lamp a lamp's");
{
  const row = product("chairs", { symbolStyle: "bentwood", chair: { model: "nairobi" } });
  assert(chairDrawOf(row) === chairDrawOf(row) && chairDrawOf(row, "s1") === chairDrawOf(row, "s1"), "one object per row and shade: the memo holds");
  assert(chairDrawOf(row)?.picture === "chiavari" && !chairDrawOf(row)?.round, "ניירובי (a bentwood row, a square-seated model): the chiavari, no round seat");
}
assert(chairDrawOf(product("chairs", { symbolStyle: "chiavari", chair: { model: "chiavari" } })) === undefined, "a model drawn as its own style adds nothing");
assert(chairDrawOf(product("chairs", { chair: { model: "romeo" } }))?.round === true && chairDrawOf(product("chairs", { chair: { model: "romeo" } }))?.picture === "chiavari", "רומיאו: a chiavari's rail behind its own round seat");
// סן טרופז: its round back disc stands edge-on between two posts inside the seat's circle (lib/scene/
// chairs.ts) — the same rail over a round seat, not the pad lying across a seat's back.
{
  const d = chairDrawOf(product("chairs", { symbolStyle: "pad", chair: { model: "saint-tropez" } }));
  assert(d?.round === true && d.picture === "chiavari" && chairSvg("pad", d) === chairSvg("dining", chairDrawOf(product("chairs", { chair: { model: "romeo" } }))), "סן טרופז: drawn as רומיאו is, a chiavari's rail behind its round seat");
}
assert(chairDrawOf(product("chairs", { chair: { model: "chanel", seat: "round" } }))?.round === undefined, "a model builds its own seat: the field's round seat is not its");
assert(chairDrawOf(product("chairs", { chair: { seat: "round" } }))?.round === true && chairDrawOf(product("chairs", { symbolStyle: "folding", chair: { seat: "round" } })) === undefined, "a round seat on a drawing the room lays round; never on slats");
{
  const row = product("chairs", { symbolStyle: "chiavari", chair: { cushion: "seat" }, pieces: { cushion: { colour: "#FFFFFF" }, frame: { colour: "#C9A24A" } }, shadePieces: { black: { cushion: { colour: "#111111" } } } });
  const own = chairDrawOf(row, row.id)!;
  const black = chairDrawOf(row, "black")!;
  assert(own.cushion === true && own.cushionColour === "#ffffff" && own.frame === "#c9a24a" && black.cushionColour === "#111111" && black.frame === "#c9a24a", "a gold chiavari with a white cushion, the black shade's cushion black");
  // On screen the pieces' colours; on paper none of them — the sheet's one fill, as before.
  const screen = chairSvg("chiavari", own);
  assert(screen.includes("#ffffff") && screen.includes("#c9a24a"), "on screen the cushion and the frame in their colours");
  const printed = chairSvg("chiavari", own, { print: true, tone: "#eeeeee" });
  const printedPlain = chairSvg("chiavari", { cushion: true }, { print: true, tone: "#eeeeee" });
  assert(printed === printedPlain && !printed.includes("#c9a24a"), "on paper the pieces' colours are not drawn");
  assert(seatSvg("chiavari", own) !== seatSvg("chiavari") && seatSvg("chiavari", own, { print: true }) === seatSvg("chiavari", { cushion: true }, { print: true }), "a table's chairs the same");
}
{
  // A chair on a ROUND outline is drawn as a pouf: in its seat's colour (its cushion's, where it has
  // one) on screen, and the sheet's one fill on paper, as every chair.
  const ROUND = { kind: "circle" as const, diameterMm: 460 };
  const pouf = (chair?: ChairDraw, extra: Record<string, unknown> = {}) => markup(createElement(ItemSymbol, { kind: "chair", footprint: ROUND, count: 1, chairStyle: "dining", chair, tone: "#d9c7a3", ...extra }));
  assert(pouf({ seat: "#1f3a5f" }).includes("#1f3a5f") && pouf({ seat: "#1f3a5f", cushion: true, cushionColour: "#ffffff" }).includes("#ffffff"), "a round chair in its seat's colour, its cushion's over it");
  assert(pouf({ seat: "#1f3a5f" }, { print: true }) === pouf(undefined, { print: true }), "…never on paper");
}

// ── lamps ─────────────────────────────────────────────────────────────────────────────────────────
{
  const L = (lamp: Record<string, unknown>, more: Record<string, unknown> = {}) => lampDrawOf(product("lamps", { lamp, ...more }));
  assert(L({}) === undefined && L({ stack: 3 }) === undefined && L({ base: "tripod" }) === undefined && L({ form: "palm-tree" }) === undefined && L({ fringe: { colour: "#ffffff" }, pleats: true }) === undefined, "a totem, a tripod, a bespoke form alone, a fringe and pleats: the style's own shade");
  assert(L({ sides: 6 })?.sides === 6 && L({ sides: 5 }) === undefined, "a shade of 4, 6 or 8 flat faces");
  assert(L({ heads: 5 })?.heads === 5 && L({ heads: 1 }) === undefined, "heads, two and more");
  assert(L({ arms: "arc" })?.arms === "arc" && L({ arms: "side" })?.arms === "side" && L({ arms: "tree" }) === undefined, "an arm out to one side, an arc over");
  assert(L({ mount: "wall" })?.wall === true && L({ bare: true })?.bare === true, "a wall lamp, a bare bulb");
  assert(L({ heads: 11, form: "vianna-totem" }) === undefined && L({ form: "x" }, { pieces: { shade: { colour: "#1F3A5F", open: true } } }) === undefined, "a bespoke form builds its own: its flags and finishes are not its top view");
  assert(JSON.stringify(L({ form: "bulb-wall", variant: "v", heads: 11, sides: 6, bare: true, arms: "arc" }, { pieces: { shade: { colour: "#1F3A5F", open: true } } })) === JSON.stringify({ form: "bulb-wall", variant: "v", heads: 11 }), "…and one laid out from above (FORM_VIEWS) hands over its form, its variant and its count alone");
  assert(JSON.stringify(L({ form: "wall-coach", mount: "wall", heads: 2 })) === JSON.stringify({ wall: true }), "…but a wall form hangs on the wall behind it: its plate");
  assert(L({}, { pieces: { shade: { open: true } } })?.open === true, "an open cage");
  const coloured = L({}, { pieces: { shade: { colour: "#1F3A5F" }, base: { colour: "#C9A24A" } } })!;
  assert(coloured.shade === "#1f3a5f" && coloured.base === "#c9a24a", "the shade's and the base's own colours");

  const BOX = { kind: "circle" as const, diameterMm: 400 };
  const lampSvg = (lamp?: LampDraw, extra: Record<string, unknown> = {}) => markup(createElement(ItemSymbol, { kind: "lamp", footprint: BOX, count: 1, lamp, tone: "#f4ede0", ...extra }));
  const all: [string, LampDraw | undefined][] = [
    ["plain", undefined],
    ["hexagon", { sides: 6 }],
    ["square", { sides: 4 }],
    ["octagon", { sides: 8 }],
    ["heads", { heads: 5 }],
    ["three heads", { heads: 3 }],
    ["arm", { arms: "side" }],
    ["wall", { wall: true }],
    ["wall heads", { wall: true, heads: 2 }],
    ["bare", { bare: true }],
    ["open", { open: true }],
  ];
  for (const [a, x] of all) for (const [b, y] of all) if (a !== b) assert(lampSvg(x) !== lampSvg(y), `the ${a} lamp and the ${b} lamp are drawn apart`);
  // An arc and a side arm stand the same from above: the foot at one end, the shade at the other.
  assert(lampSvg({ arms: "arc" }) === lampSvg({ arms: "side" }), "an arc and a side arm share their top view");
  assert(lampSvg({ heads: 5 }).match(/<g transform="translate/g)?.length === 5, "five heads, five shades");
  // Each head in the lamp's style, as the room turns it: the style picker's tiles still differ.
  const styled = (drawStyle: string) => lampSvg({ heads: 3 }, { drawStyle });
  assert(new Set(["empire", "drum", "mushroom", "globe"].map(styled)).size === 4, "three heads in each style are drawn apart");
  assert((lampSvg({ sides: 6 }).match(/<polygon/g)?.length ?? 0) >= 2, "a hexagonal shade's rims are hexagons");
  // On paper: the colours dropped, the construction kept.
  assert(lampSvg(coloured).includes("#1f3a5f") && lampSvg(coloured, { print: true }) === lampSvg({}, { print: true }), "the shade's colour on screen, never on paper");
  assert(lampSvg({ wall: true, base: "#c9a24a" }, { print: true }) === lampSvg({ wall: true }, { print: true }), "a wall plate's colour never on paper either");
  // …nor the base where it shows: a bare bulb's foot, an arm's foot (each drawn in `base`).
  for (const [what, d] of [["a bare bulb", { bare: true }], ["an arm", { arms: "side" }]] as const) {
    assert(lampSvg({ ...d, base: "#c9a24a" }).includes("#c9a24a"), `${what}'s base in its colour on screen`);
    assert(lampSvg({ ...d, base: "#c9a24a" }, { print: true }) === lampSvg(d, { print: true }), `${what}'s base never on paper`);
  }
}

// ── a bespoke form from above is the room's own layout (FORM_VIEWS ↔ lib/scene/lamps.ts) ────────
// Every form the plan lays out is BUILT here in the room at its row's own size, and the two are held
// together: each head where the room hangs or stands one and as wide (a lantern by its roof, a bulb
// by its glass), each foot and leg where the room stands it — and no head the room builds is left
// off the plan. A figure changed on one side alone fails here.
{
  type Ext = { x0: number; x1: number; y0: number; y1: number };
  const around = (x: number, y: number, rx: number, ry: number): Ext => ({ x0: x - rx, x1: x + rx, y0: y - ry, y1: y + ry });
  const extOf = (p: Part): Ext => {
    switch (p.shape) {
      case "lathe": {
        const r = Math.max(...p.profile.map((q) => q.r));
        return around(p.at.x, p.at.y, r, r * (p.scaleY ?? 1));
      }
      case "sphere":
        return around(p.at.x, p.at.y, p.r, p.r);
      case "box":
        assert(!p.rotDeg && !p.tiltDeg, "a box seen square from above");
        return around(p.at.x, p.at.y, p.w / 2, p.d / 2);
      case "cylinder":
        assert(!p.tiltDeg, "a cylinder standing up");
        return around(p.at.x, p.at.y, Math.max(p.rTop, p.rBottom), Math.max(p.rTop, p.rBottom));
      case "torus":
        assert(!p.tiltDeg, "a ring lying flat");
        return around(p.at.x, p.at.y, p.r + p.tube, p.r + p.tube);
      case "tube": {
        assert(!p.rotDeg, "a tube unturned");
        const xs = p.points.map((q) => q.x + p.at.x);
        const ys = p.points.map((q) => q.y + p.at.y);
        return { x0: Math.min(...xs) - p.r, x1: Math.max(...xs) + p.r, y0: Math.min(...ys) - p.r, y1: Math.max(...ys) + p.r };
      }
      default:
        throw new Error(`FAIL: a ${p.shape} part's top view is not measured here`);
    }
  };
  const union = (es: Ext[]): Ext => es.reduce((u, e) => ({ x0: Math.min(u.x0, e.x0), x1: Math.max(u.x1, e.x1), y0: Math.min(u.y0, e.y0), y1: Math.max(u.y1, e.y1) }));
  const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
  // Sami's rows, each at its own size (scripts/data/suppliers/sami.ts, sami-classified.json).
  const circle = (cm: number): Footprint => ({ kind: "circle", diameterMm: cm * 10 });
  const rect = (w: number, d: number): Footprint => ({ kind: "rect", widthMm: w * 10, depthMm: d * 10 });
  const CASES: [LampForm, string | undefined, Footprint, number, Record<string, unknown>?][] = [
    ["rope-arc", undefined, rect(180, 80), 3300],
    ["rope-arc", "gold-candy", rect(180, 80), 3300],
    ["rope-arc", "arco", rect(180, 40), 2000],
    ["gooseneck-globes", undefined, rect(100, 40), 1800],
    ["moroccan-stand", undefined, rect(110, 50), 1800],
    ["shepherd-twin", undefined, circle(95), 1250],
    ["shepherd-twin", "tiffany", circle(70), 1000],
    ["double-empire", undefined, rect(130, 50), 1800],
    ["branching-tripod", undefined, circle(75), 1600],
    ["standing-chandelier", undefined, circle(100), 1950, { heads: 13 }],
    ["hanging-arm", undefined, circle(45), 700],
    ["double-rod-bridge", undefined, circle(40), 1600],
    ["bulb-wall", undefined, rect(120, 30), 2000, { heads: 11 }],
    ["wall-candelabra", undefined, rect(40, 25), 400, { mount: "wall" }],
    ["wall-candelabra", "black-c", rect(40, 25), 400, { mount: "wall" }],
    ["wall-candelabra", "white-c", rect(25, 20), 330, { mount: "wall" }],
    ["street-post", undefined, circle(80), 2800],
    ["street-post", "parisian", circle(85), 2800],
    ["street-post", "five", circle(180), 4300],
    ["street-post", "single", circle(40), 2900],
    ["street-post", "cobra", rect(170, 40), 4100],
  ];
  for (const f of FORMS_DRAWN) assert(CASES.some((c) => c[0] === f), `the form ${f} is built in the room here`);
  const BOX = (fp: Footprint) => (fp.kind === "circle" ? { w: fp.diameterMm, d: fp.diameterMm } : fp.kind === "rect" ? { w: fp.widthMm, d: fp.depthMm } : { w: 0, d: 0 });
  for (const [form, variant, footprint, heightMm, more = {}] of CASES) {
    const name = form + (variant ? "/" + variant : "");
    const { w, d } = BOX(footprint);
    const spec = { form, ...(variant ? { variant } : {}), ...more };
    const ctx = { product: undefined, resolved: undefined, footprint, widthMm: w, depthMm: d, heightMm, tone: "#f4ede0", count: 1, author: false, lamp: spec } as unknown as ItemContext;
    const body = itemBody("lamp", ctx);
    // Its copies too (a basket's stones), each where it is stood.
    const built = [...body.parts, ...body.instanced.flatMap((r) => r.parts.map((p) => ({ ...p, at: { x: p.at.x + r.at.at.x, y: p.at.y + r.at.at.y, z: p.at.z + r.at.at.z } })))];
    const view = lampFormView(form, variant, more.heads as number | undefined, w, d, footprint.kind === "circle");
    assert(!!view && view.heads.length > 0, `${name}: laid out from above`);
    if (!view) continue;
    // The room's heads: its shades — or its bulbs and candles where the plan draws a bulb.
    const bulbs = view.heads.some((q) => q.as === "bulb");
    const heads = built.filter((p) => p.piece === (bulbs ? "bulb" : "shade.outside"));
    const mine = view.heads.map(() => [] as Ext[]);
    for (const p of heads) {
      const e = extOf(p);
      const c = { x: (e.x0 + e.x1) / 2, y: (e.y0 + e.y1) / 2 };
      const k = view.heads.reduce((best, q, i) => (Math.hypot(q.x - c.x, q.y - c.y) < Math.hypot(view.heads[best].x - c.x, view.heads[best].y - c.y) ? i : best), 0);
      mine[k].push(e);
    }
    view.heads.forEach((q, i) => {
      assert(mine[i].length > 0, `${name}: the room builds head ${i} where the plan draws it (${Math.round(q.x)}, ${Math.round(q.y)})`);
      if (!mine[i].length) return;
      const u = union(mine[i]);
      // A lantern from above is its roof (addCarriageLantern: 1.05 × its size, its glass 0.94 ×).
      const k = q.as === "lantern" ? 1.05 / 0.94 : 1;
      const tol = Math.max(3, q.r * 0.04);
      const rx = ((u.x1 - u.x0) / 2) * k;
      const ry = ((u.y1 - u.y0) / 2) * k;
      assert(near((u.x0 + u.x1) / 2, q.x, tol) && near((u.y0 + u.y1) / 2, q.y, tol), `${name}: head ${i} at the room's (${Math.round((u.x0 + u.x1) / 2)}, ${Math.round((u.y0 + u.y1) / 2)}), the plan's (${Math.round(q.x)}, ${Math.round(q.y)})`);
      assert(near(rx, q.r, tol) && near(ry, q.ry ?? q.r, tol), `${name}: head ${i} as wide as the room's (${Math.round(rx)} × ${Math.round(ry)}), the plan's ${Math.round(q.r)} × ${Math.round(q.ry ?? q.r)}`);
    });
    // The foot: the first thing the room stands (its base), where it stands it and as big.
    const base = built.find((p) => p.piece === "base");
    if (view.foot) {
      assert(!!base, `${name}: the room stands a foot`);
      const e = extOf(base!);
      const f = view.foot;
      const tol = Math.max(3, f.r * 0.03);
      assert(near((e.x0 + e.x1) / 2, f.x, tol) && near((e.y0 + e.y1) / 2, f.y, tol) && near((e.x1 - e.x0) / 2, f.r, tol) && near((e.y1 - e.y0) / 2, f.ry ?? f.r, tol), `${name}: the foot is the room's (${Math.round((e.x1 - e.x0) / 2)} × ${Math.round((e.y1 - e.y0) / 2)} at ${Math.round((e.x0 + e.x1) / 2)}), the plan's ${Math.round(f.r)} × ${Math.round(f.ry ?? f.r)} at ${Math.round(f.x)}`);
      assert(!!f.block === (base!.shape === "box"), `${name}: a block foot where the room's is a block`);
    }
    // A tripod's legs: each where the room plants one.
    if (view.legs) {
      const feet = built.filter((p): p is Extract<Part, { shape: "tube" }> => p.piece === "base" && p.shape === "tube").map((p) => p.points[0]);
      assert(feet.length === view.legs.length && view.legs.every((l) => feet.some((q) => near(q.x, l.x, 2) && near(q.y, l.y, 2))), `${name}: the legs stand where the room plants them`);
    }
    // Drawn: one group per head, and never the style's lone shade.
    const fpSvg = (lamp?: LampDraw) => markup(createElement(ItemSymbol, { kind: "lamp", footprint, count: 1, lamp, tone: "#f4ede0" }));
    const draw = lampDrawOf(product("lamps", { lamp: spec }))!;
    assert(draw?.form === form && draw.variant === variant, `${name}: the row hands over its form`);
    const svg = fpSvg(draw);
    assert((svg.match(/<g transform="translate/g)?.length ?? 0) === view.heads.length && svg !== fpSvg(undefined) && svg !== fpSvg(draw.wall ? { wall: true } : {}), `${name}: drawn as laid out, ${view.heads.length} heads, not the one shade`);
  }
  // A form the plan does not lay out keeps the style's one shade (and a wall form its plate).
  assert(lampDrawOf(product("lamps", { lamp: { form: "palm-tree" } })) === undefined && lampFormView("palm-tree", undefined, undefined, 2200, 2200, true) === undefined, "a palm tree: the style's one shade");
}

// ── what is not drawn, and why ─────────────────────────────────────────────────────────────────
for (const [k, v] of Object.entries({ ...LAMP_SPEC_ON_PLAN, ...CHAIR_DESIGN_ON_PLAN })) assert(v === true || (typeof v === "string" && v.length > 20), `${k}: drawn, or the reason it is not`);
for (const [k, v] of Object.entries(GLASS_ON_PLAN)) assert(typeof v === "string" && v.length > 20, `glass ${k}: the reason it is not drawn`);
assert(PIECES_ON_PLAN.chair === true && PIECES_ON_PLAN.lamp === true && typeof PIECES_ON_PLAN.chandelier === "string" && typeof PIECES_ON_PLAN.candlestick === "string", "pieces: a chair's and a lamp's drawn, a chandelier's and a candlestick's dropped with the reason");

// ── every reader hands the drawing over ──────────────────────────────────────────────────────────
// The studio canvas, /halls, the printed map, the crew card and the client's sketch all draw through
// these elements: one that draws a row's chair or lamp and forgets its construction would draw the
// style's drawing alone. A site that means the style's drawing says so (`chair={undefined}`).
function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (p.endsWith(".tsx") && !p.includes(".check.")) out.push(p);
  }
  return out;
}
function elements(src: string, tag: string): string[] {
  const out: string[] = [];
  for (let i = src.indexOf(`<${tag}`); i >= 0; i = src.indexOf(`<${tag}`, i + 1)) {
    if (/\w/.test(src[i + tag.length + 1] ?? "")) continue;
    let depth = 0;
    let j = i;
    for (; j < src.length; j++) {
      const ch = src[j];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (depth === 0 && ch === ">") break;
    }
    out.push(src.slice(i, j + 1));
  }
  return out;
}
let readers = 0;
for (const f of [...files("app"), ...files("components")]) {
  const src = readFileSync(f, "utf8");
  for (const el of elements(src, "ItemSymbol")) {
    // A literal style (the landing page's drawn chairs) is a drawing with no row behind it.
    if (/chairStyle=\{/.test(el)) {
      readers++;
      assert(el.includes("chair="), `${f}: an ItemSymbol drawing a chair's style hands over its construction (chair=)`);
    }
    if (el.includes("chandelier=")) assert(el.includes("lamp="), `${f}: an ItemSymbol drawing a row's picture hands over a lamp's construction (lamp=)`);
  }
  for (const el of elements(src, "SeatChair")) if (el.includes("style=")) assert(el.includes("chair="), `${f}: a table's chair in its style hands over its construction (chair=)`);
  for (const el of elements(src, "ChairRowsDrawing")) if (el.includes("chairStyle=") && el.includes("product")) assert(el.includes("draw="), `${f}: a block of a row's chairs hands over its construction`);
}
assert(readers >= 8, `the readers were found (${readers})`);

// …and each hands over the SHADE: a row's colours are a shade's (`shadePieces`), so a call without one
// draws the row's own shade under every placement. Every call names one; the readers of a placement
// (the canvas, the printed map, /halls) name the placement's own.
function callArgs(src: string, fn: string): string[][] {
  const out: string[][] = [];
  for (let i = src.indexOf(`${fn}(`); i >= 0; i = src.indexOf(`${fn}(`, i + 1)) {
    if (/\w/.test(src[i - 1] ?? "") || /function\s+$/.test(src.slice(Math.max(0, i - 12), i))) continue;
    const args: string[] = [];
    let depth = 0;
    let from = i + fn.length + 1;
    for (let j = from; j < src.length; j++) {
      const ch = src[j];
      if (ch === "(" || ch === "{" || ch === "[") depth++;
      else if ((ch === ")" || ch === "}" || ch === "]") && depth > 0) depth--;
      else if (ch === "," && depth === 0) {
        args.push(src.slice(from, j).trim());
        from = j + 1;
      } else if (ch === ")" && depth === 0) {
        args.push(src.slice(from, j).trim());
        break;
      }
    }
    out.push(args.filter((x) => x.length > 0));
  }
  return out;
}
function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sources(p, out);
    else if (/\.tsx?$/.test(p) && !p.includes(".check.")) out.push(p);
  }
  return out;
}
const PLACEMENT_READERS = ["canvas-stage.tsx", "placement-map.tsx", "placed-piece.tsx"];
let calls = 0;
for (const f of [...sources("app"), ...sources("components"), ...sources("lib")]) {
  if (f.replace(/\\/g, "/").endsWith("lib/catalog/plan-draw.ts")) continue;
  const src = readFileSync(f, "utf8");
  for (const fn of ["chairDrawOf", "lampDrawOf"])
    for (const args of callArgs(src, fn)) {
      calls++;
      assert(args.length === 2, `${f}: ${fn}(${args.join(", ")}) names the shade it draws`);
      if (PLACEMENT_READERS.some((r) => f.endsWith(r))) assert(/\.variantId$/.test(args[1] ?? ""), `${f}: ${fn}(${args.join(", ")}) draws the placement's own shade`);
    }
}
assert(calls >= 16, `the calls were found (${calls})`);

console.log("check:plan-draw OK");
