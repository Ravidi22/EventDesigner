// npm run check:plan-draw — the self-check of ./plan-draw.ts and the chair and lamp drawings it feeds
// (components/item-symbol.tsx), kept beside it so it never ships in the browser bundle (EVE-159).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ItemSymbol, SeatChair } from "@/components/item-symbol";
import { CHAIR_MODELS, type ChairModel } from "./chair";
import { CHAIR_STYLES, type ChairStyle } from "./symbols";
import {
  CHAIR_DESIGN_ON_PLAN,
  CHAIR_PICTURES,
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
  "saint-tropez": "pad",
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

// ── lamps ─────────────────────────────────────────────────────────────────────────────────────────
{
  const L = (lamp: Record<string, unknown>, more: Record<string, unknown> = {}) => lampDrawOf(product("lamps", { lamp, ...more }));
  assert(L({}) === undefined && L({ stack: 3 }) === undefined && L({ base: "tripod" }) === undefined && L({ form: "double-empire" }) === undefined && L({ fringe: { colour: "#ffffff" }, pleats: true }) === undefined, "a totem, a tripod, a bespoke form alone, a fringe and pleats: the style's own shade");
  assert(L({ sides: 6 })?.sides === 6 && L({ sides: 5 }) === undefined, "a shade of 4, 6 or 8 flat faces");
  assert(L({ heads: 5 })?.heads === 5 && L({ heads: 1 }) === undefined, "heads, two and more");
  assert(L({ arms: "arc" })?.arms === "arc" && L({ arms: "side" })?.arms === "side" && L({ arms: "tree" }) === undefined, "an arm out to one side, an arc over");
  assert(L({ mount: "wall" })?.wall === true && L({ bare: true })?.bare === true, "a wall lamp, a bare bulb");
  assert(L({ heads: 11, form: "bulb-wall" }) === undefined && L({ form: "x" }, { pieces: { shade: { colour: "#1F3A5F", open: true } } }) === undefined, "a bespoke form builds its own: its flags and finishes are not its top view");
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

console.log("check:plan-draw OK");
