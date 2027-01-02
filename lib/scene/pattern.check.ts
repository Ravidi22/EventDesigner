// npm run check:scene-pattern — the self-check of ./pattern.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { PATTERN_DARKER, PATTERN_TONE } from "@/lib/catalog/finish";
import { TWILL_OVER, TWILL_PERIOD, darkerOf, fitAround, fittedIn, fittedPart, fittedRound, patternAngle, patternColour, patternRepeat, stripeBands, tint, twillOver, twillSpan } from "./pattern";
import { type MaterialRef, type Part, vec3 } from "./types";
import { dressedIn, saysSurface, surfaceIn } from "./item-context";

let failed = 0;
const assert = (ok: unknown, msg: string) => {
  if (!ok) {
    failed++;
    console.error("FAIL", msg);
  } else console.log("ok  ", msg);
};

// — The brief's cases —
const st = { kind: "stripes", colours: ["#2f3e6b", "#f1e9d8", "#c9a24a"], widthsMm: [30, 10, 10], direction: "along" } as const;
assert(patternRepeat(st).wMm === 50, "a repeat is the sum of the widths");
assert(stripeBands(st).map((b) => `${b.fromMm}-${b.toMm}`).join() === "0-30,30-40,40-50", "bands in order");
assert(patternAngle(st) === 0 && patternAngle({ ...st, direction: "around" }) === 90, "along is the texture unturned (lines along v), around a quarter turn");
const fit = fitAround(st, 1000) as typeof st;
// (an initial 0: `as const` widths are a tuple of literals, and a reduce without one must return 10 | 30)
assert(Math.abs(1000 / fit.widthsMm.reduce((a, b) => a + b, 0) - Math.round(1000 / 50)) < 1e-9, "a whole number of repeats round");
assert(patternRepeat({ kind: "cane" }).wMm === 24, "today's weaves keep their size");

// — Every kind's repeat: today's WEAVE_MM for the weaves, the brief's for the new ones —
const rep = (p: Parameters<typeof patternRepeat>[0]) => `${patternRepeat(p).wMm}x${patternRepeat(p).hMm}`;
assert(rep(st) === "50x50", "stripes: square, the sum of the widths");
assert(rep({ kind: "stripes", colours: [PATTERN_TONE, PATTERN_DARKER], widthsMm: [45, 45], direction: "along" }) === "90x90", "the chair's old stripes: today's 90 mm repeat");
assert(rep({ kind: "checks", colours: ["#000000", "#ffffff"], sizeMm: 40 }) === "80x80", "checks: two squares each way");
assert(rep({ kind: "chevron", colours: [PATTERN_TONE, PATTERN_DARKER], sizeMm: 60, direction: "along" }) === "60x40", "chevron: today's 60 × 40");
assert(rep({ kind: "dots", colours: ["#ffffff", "#000000"], dotMm: 8, gapMm: 20 }) === "28x28", "dots: a dot and its gap");
assert(rep({ kind: "boucle" }) === "96x96" && rep({ kind: "basket" }) === "32x32" && rep({ kind: "basket", colour: "#112233" }) === "32x32", "bouclé 96, basket 32");
assert(rep({ kind: "image", url: "/api/files/a.jpg", tileMm: 300, rotationDeg: 15 }) === "300x300", "a fabric photo repeats at its tile size");

// — The words: resolved against the surface's colour, never handed on (ruling R13) —
assert(tint("#ffffff", "#000000", 0.5) === "#808080", "tint: halfway to black");
assert(darkerOf("#ffffff") === tint("#ffffff", "#000000", 0.35), "darker is today's weave cut: 35% toward black");
assert(patternColour(PATTERN_TONE, "#c9a24a") === "#c9a24a", "tone = the surface's own colour");
assert(patternColour(PATTERN_DARKER, "#c9a24a") === darkerOf("#c9a24a"), "darker = the darker cut of it");
assert(patternColour("#112233", "#c9a24a") === "#112233", "a colour is itself");
const legacy = { kind: "stripes", colours: [PATTERN_TONE, PATTERN_DARKER], widthsMm: [45, 45], direction: "along" } as const;
const bands = stripeBands(legacy, "#8b2d3a");
assert(bands.length === 2 && bands[0].colour === "#8b2d3a" && bands[1].colour === darkerOf("#8b2d3a") && bands.every((b) => /^#[0-9a-f]{6}$/.test(b.colour)), "the old stripes: the seat's colour and its darker cut, hex only");
assert(stripeBands({ kind: "checks", colours: ["#000000", "#ffffff"], sizeMm: 40 }).length === 0, "only stripes have bands");
assert(stripeBands(st).map((b) => b.colour).join() === st.colours.join(), "a stripe's own colours are kept");

// — Direction —
assert(patternAngle({ ...st, direction: 30 }) === 30, "a number is degrees turned from along");
assert(patternAngle({ kind: "chevron", colours: ["#000000", "#ffffff"], sizeMm: 60, direction: "around" }) === 90, "a chevron turns like a stripe");
assert(patternAngle({ kind: "image", url: "/a.jpg", tileMm: 300, rotationDeg: 45 }) === 45, "a photo turns by its own rotation");
assert(patternAngle({ kind: "cane" }) === 0 && patternAngle({ kind: "checks", colours: ["#000000", "#ffffff"], sizeMm: 40 }) === 0, "a weave and checks have no direction");

// — fitAround: a whole number of repeats round a turned part —
const odd = fitAround({ kind: "stripes", colours: ["#000000", "#ffffff"], widthsMm: [30, 40], direction: "along" }, 1000);
const oddW = odd.kind === "stripes" ? odd.widthsMm.reduce((a, b) => a + b) : 0;
assert(Math.abs(1000 / oddW - Math.round(1000 / oddW)) < 1e-9 && Math.round(1000 / oddW) === 14, "a 70 mm repeat round 1 m is 14 repeats of 71.4 mm");
assert(odd.kind === "stripes" && Math.abs(odd.widthsMm[0] / odd.widthsMm[1] - 30 / 40) < 1e-9, "the widths keep their proportions");
const tiny = fitAround({ kind: "stripes", colours: ["#000000", "#ffffff"], widthsMm: [400, 400], direction: "along" }, 300);
assert(tiny.kind === "stripes" && Math.abs(tiny.widthsMm[0] + tiny.widthsMm[1] - 300) < 1e-9, "a repeat wider than the part goes round once");
const around = { kind: "stripes", colours: ["#000000", "#ffffff"], widthsMm: [30, 40], direction: "around" } as const;
assert(fitAround(around, 1000) === around, "bands round a part need no fitting");
const angled = { kind: "stripes", colours: ["#000000", "#ffffff"], widthsMm: [30, 40], direction: 30 } as const;
assert(fitAround(angled, 1000) === angled, "an angle is a flat part's, never fitted");
const chev = fitAround({ kind: "chevron", colours: ["#000000", "#ffffff"], sizeMm: 70, direction: "along" }, 1000);
assert(chev.kind === "chevron" && Math.abs(1000 / chev.sizeMm - 14) < 1e-9, "a chevron along a turned part fits too");
const dots = { kind: "dots", colours: ["#ffffff", "#000000"], dotMm: 8, gapMm: 20 } as const;
assert(fitAround(dots, 1000) === dots, "dots are not fitted");
assert(fitAround(st, 0) === st && fitAround(st, Number.NaN) === st, "no circumference, nothing to fit");

// — fittedRound: a lathe surface's pattern fitted round its widest circle —
const gores: MaterialRef = { colour: "#ffffff", kind: "fabric", pattern: { kind: "stripes", colours: ["#000000", "#ffffff"], widthsMm: [30, 30], direction: "along" } };
const drum = [{ r: 150, z: 0 }, { r: 200, z: 300 }, { r: 120, z: 400 }];
const onDrum = fittedRound(gores, drum);
const goreW = onDrum.pattern?.kind === "stripes" ? onDrum.pattern.widthsMm[0] + onDrum.pattern.widthsMm[1] : 0;
assert(onDrum !== gores && Math.abs((2 * Math.PI * 200) / goreW - Math.round((2 * Math.PI * 200) / goreW)) < 1e-9, "a lathe's gores fitted round its WIDEST circle (2π·200)");
assert(gores.pattern?.kind === "stripes" && gores.pattern.widthsMm[0] === 30, "…the ref handed in untouched");
const plainRef: MaterialRef = { colour: "#ffffff", kind: "fabric" };
const woven: MaterialRef = { colour: "#c9a66b", kind: "fabric", pattern: { kind: "basket" } };
assert(fittedRound(plainRef, drum) === plainRef && fittedRound(woven, drum) === woven, "no pattern, or one that is not fitted: the same ref back");

// — fittedPart: the ONE "fit a turned part's pattern round it" (a lamp's shade, a candlestick's body, a
//   chandelier's column, a vessel's body all go through it) —
const turnedPart: Part = { shape: "lathe", profile: drum, at: vec3(0, 0, 0), material: gores, piece: "body.outside" };
const fittedP = fittedPart(turnedPart);
assert(fittedP !== turnedPart && fittedP.shape === "lathe" && JSON.stringify(fittedP.material) === JSON.stringify(onDrum) && fittedP.piece === "body.outside", "a turned part wears its pattern fitted round its widest circle, its piece kept");
assert(turnedPart.material === gores, "…the part handed in untouched");
const flat: Part = { shape: "box", w: 100, d: 100, h: 100, at: vec3(0, 0, 0), material: gores };
const bare: Part = { shape: "lathe", profile: drum, at: vec3(0, 0, 0) };
const plainTurned: Part = { ...bare, material: plainRef };
const wovenTurned: Part = { ...bare, material: woven };
assert(fittedPart(flat) === flat && fittedPart(bare) === bare && fittedPart(plainTurned) === plainTurned && fittedPart(wovenTurned) === wovenTurned, "a flat part, a part with no surface of its own, no pattern or one never fitted: the same part back");

// — fittedIn: a part fitted as it is DRAWN — in its own surface, else in the build's it would wear —
const inBuild = fittedIn(bare, gores);
assert(inBuild !== bare && JSON.stringify(inBuild.material) === JSON.stringify(onDrum) && bare.material === undefined, "a turned part drawn in the build's striped surface carries it, fitted round it");
assert(fittedIn(bare, plainRef) === bare && fittedIn(flat, plainRef) === flat && fittedIn({ ...bare, piece: "x" }, woven).material === undefined, "…nothing to fit in the build's surface: the same part back, still drawn in it");
assert(JSON.stringify(fittedIn(turnedPart, plainRef).material) === JSON.stringify(onDrum), "…a surface of its own is fitted as fittedPart fits it, whatever the build's");

// — PLAIN (controller ruling R20): a finish that says "no pattern" is a surface drawn in none —
{
  const PLAIN = { kind: "plain" } as const;
  const striped: MaterialRef = { colour: "#2f3e6b", kind: "fabric", pattern: { ...st, colours: [...st.colours], widthsMm: [...st.widthsMm] } };
  const dressed = dressedIn(striped, { pattern: PLAIN });
  assert(!("pattern" in dressed) && dressed.colour === "#2f3e6b" && dressed.kind === "fabric" && "pattern" in striped, "dressedIn: a plain finish takes the surface's stripes away (no pattern key left), the rest of it kept, the ref handed in untouched");
  assert(!("pattern" in dressedIn({ colour: "#ffffff", kind: "matte" }, { pattern: PLAIN, shine: "gloss" })) && dressedIn({ colour: "#ffffff", kind: "matte" }, { pattern: PLAIN, shine: "gloss" }).shine === "gloss", "…on a plain surface it adds no pattern, and its shine still comes");
  const own = surfaceIn(striped, { pattern: PLAIN });
  assert(!("pattern" in own) && own.colour === striped.colour, "surfaceIn: a part that says only 'plain' is the build's surface without its pattern");
  assert(saysSurface({ pattern: PLAIN }), "…plain says something of the surface (a skirt that says it is a skirt of its own)");
  const coloured = surfaceIn(striped, { pattern: PLAIN, material: "velvet", colour: "#111111" });
  assert(!("pattern" in coloured) && coloured.colour === "#111111", "…with a material and a colour: that material in that colour, no pattern");
  assert(fittedRound(dressed, drum) === dressed && fittedIn(bare, dressed) === bare, "nothing to fit round a turned part in a plain surface: the same ref and part back");
  // A surface can never carry plain: the texture path (components/scene/scene-materials.ts) only ever
  // sees a pattern it draws.
  // @ts-expect-error — plain is no ScenePattern.
  const never: MaterialRef = { colour: "#ffffff", kind: "fabric", pattern: PLAIN };
  assert(!!never, "plain is refused as a surface's pattern by its type");
}

// — A bistro twill (Ravid's RV1, Kiss 003) —
{
  const tw = { kind: "twill", colours: ["#1e1e1e", "#f4f2ee"], rowMm: 8.4, unitMm: 6.9, spanMm: 462 } as const;
  const span = twillSpan(tw);
  const cells = Math.round(span / tw.unitMm);
  assert(span >= tw.spanMm && Math.abs(span / (2 * tw.unitMm) - Math.round(span / (2 * tw.unitMm))) < 1e-9 && cells % 2 === 0, "a twill's span: at least the asked, a whole number of warp pairs");
  const rep = patternRepeat(tw);
  assert(rep.wMm === span && Math.abs(rep.hMm - tw.rowMm * TWILL_PERIOD) < 1e-9 && patternAngle(tw) === 0, "…its repeat: the span across, a period of rows along, never turned");
  const row = (r: number) => Array.from({ length: cells }, (_, c) => twillOver(c, r, cells));
  assert(row(0).every((v, c) => v === row(0)[cells - 1 - c]), "…mirrored about the span's middle (and so about u = 0)");
  assert(row(0).slice(0, TWILL_OVER).every(Boolean) && !row(0)[TWILL_OVER] && row(1).slice(0, TWILL_OVER - 1).every(Boolean) && !row(1)[TWILL_OVER - 1], "…the float at the mirror line narrows a warp a row going down: the V points down the canvas (low v)");
  assert(row(TWILL_PERIOD).every((v, c) => v === row(0)[c]) && row(-1).every((v, c) => v === row(TWILL_PERIOD - 1)[c]), "…and repeats every TWILL_PERIOD rows, either way");
}

// — What only a scene part names: a chair's own cane, cord and split rattan (2027-01-02) —
{
  assert(patternRepeat({ kind: "cane", pitchMm: 16 }).wMm === 32 && patternRepeat({ kind: "cane" }).wMm === 24, "a cane repeats over two of its holes, at its own pitch or the usual one");
  assert(patternRepeat({ kind: "cord", mm: 4 }).wMm === 24 && patternRepeat({ kind: "basket", fine: true }).wMm > patternRepeat({ kind: "basket" }).wMm, "cord repeats over six, and split rattan over a wider field than a coarse basket");
}

console.log(failed ? `\n${failed} FAILED` : "\nscene pattern ok");
process.exit(failed ? 1 : 0);
