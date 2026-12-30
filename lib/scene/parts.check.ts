// npm run check:scene-parts — every part the converted recipes build knows which part of its item it is
// (lib/catalog/part-registry.ts), kept beside them so it never ships in the browser bundle (EVE-54).
//
// One item in a room of its own (./item-scene.ts) for every chair style × {plain, a cushion on the
// seat and back, a filled back, a skirt}, every lamp style × {plain, tripod, wall, arc, fringe, trim}
// and more, every chandelier style, every candlestick style, every vessel form: every Part of the
// item's bodies carries a `piece`, and that piece is one the registry lists for its kind and style
// (or a slot of one, or a tier and its stones on a tiered chandelier). Then the tags are held to the
// materials the recipes build today — a tag is where a finish will be read, so a seat-coloured part
// tagged "frame" would be repainted the frame's colour the day finishes arrive.
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { CANDLE_STYLES, CHAIR_STYLES, SYMBOL_STYLES, type ChairStyle, type SymbolKind } from "@/lib/catalog/symbols";
import { partsOf, tierKey } from "@/lib/catalog/part-registry";
import type { ChairDesign } from "@/lib/catalog/chair";
import { chairFinishesOf, chairLookOf, chairParts, WAX } from "./items";
import { CANDLE_SLEEVE, CRYSTAL } from "./overhead";
import { itemScene } from "./item-scene";
import type { BodyNode, Part } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

type Dims = Product["dimensions"];
const row = (category: string, name: string, dimensions: Dims, appearance: Partial<MapAppearance>, extra: Partial<Product> = {}): Product => ({
  id: `parts-${category}-${name}`,
  name,
  category,
  layer: category === "chandeliers" ? "ceiling" : "floor",
  dimensions,
  categoryFields: {},
  styleTags: [],
  variants: [],
  appearance: { content: "none", ...appearance } as MapAppearance,
  ...extra,
});

/** Every part of the item's bodies (the room's ground is not the item's). */
const itemParts = (p: Product): Part[] =>
  itemScene(p)
    .scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact")
    .flatMap((n) => n.parts);

/** The keys a part of `kind` in `style` may carry. */
function allowed(kind: SymbolKind, style?: string): (piece: string) => boolean {
  const defs = partsOf(kind, style);
  const keys = new Set(defs.flatMap((d) => [d.key, ...(d.slots ?? []).map((s) => s.key)]));
  const tiered = defs.some((d) => d.list === "tiers");
  return (piece) => keys.has(piece) || (tiered && /^tier:\d+(\.stones)?$/.test(piece));
}

/** Every row's parts carry an allowed piece; the pieces seen, for the caller to look at. */
function holds(kind: SymbolKind, label: string, p: Product, style?: string): Map<string, Part[]> {
  const parts = itemParts(p);
  assert(parts.length > 0, `${label}: built`);
  const ok = allowed(kind, style);
  const bad = parts.filter((q) => !q.piece || !ok(q.piece));
  if (bad.length) throw new Error(`FAIL: ${label}: ${bad.length} of ${parts.length} parts carry no registered piece — ${[...new Set(bad.map((q) => `${q.shape}:${q.piece ?? "∅"}`))].join(", ")}`);
  const by = new Map<string, Part[]>();
  for (const q of parts) by.set(q.piece!, [...(by.get(q.piece!) ?? []), q]);
  return by;
}

// ── chairs ──────────────────────────────────────────────────────────────────────────────────────
const CHAIR_DESIGNS: Record<string, MapAppearance["chair"]> = {
  plain: undefined,
  "cushion seat-back": { cushion: "seat-back" },
  backPanel: { backPanel: true },
  skirt: { skirt: "scalloped" },
  "round seat, cross legs": { seat: "round", legs: "cross", seatMm: 760 },
};
let chairs = 0;
for (const style of CHAIR_STYLES)
  for (const [name, chair] of Object.entries(CHAIR_DESIGNS)) {
    holds("chair", `chair ${style} · ${name}`, row("chairs", `${style}-${name}`, { widthMm: 450, depthMm: 500, heightMm: 900 }, { shape: "rect", symbolStyle: style, ...(chair ? { chair } : {}) }));
    chairs++;
  }
holds("chair", "a round chair turned to its own profile (a pouf)", row("chairs", "pouf", { diameterMm: 450, heightMm: 450 }, { shape: "circle", revolve: [{ r: 0.8, z: 0 }, { r: 1, z: 0.5 }, { r: 0.9, z: 1 }] }));
assert(chairs === CHAIR_STYLES.length * 5, `every chair style × every design (${chairs})`);

// The tags follow the materials the chair is built in today: in a look whose seat, frame and cushion
// are three colours, the seat, back and filled back are the seat's, the frame and legs the frame's, a
// cushion the cushion's — a ghost is one clear shell, a skirt the cushion's or the seat's.
const SEAT = "#aa1111";
const FRAME = "#11aa11";
const CUSHION = "#1111aa";
const looks = { seat: { colour: SEAT }, frame: { colour: FRAME }, cushion: { colour: CUSHION } };
const WANT: Record<string, string> = { seat: SEAT, back: SEAT, backPanel: SEAT, frame: FRAME, legs: FRAME, cushion: CUSHION };
/** A measured chair's bolt where two slats cross, and the black glide under a leg: their own stuff whatever the frame is. */
const BOLT = (q: Part) => (q.shape === "sphere" && q.r <= 6 && q.material?.kind === "metal") || (q.shape === "cylinder" && q.at.z === 0 && q.h <= 6 && q.material?.colour === "#1a1a1a");
for (const style of CHAIR_STYLES) {
  if (style === "ghost") continue;
  for (const [name, chair] of Object.entries(CHAIR_DESIGNS)) {
    const L = chairLookOf("#888888", undefined, chairFinishesOf({ pieces: looks } as unknown as MapAppearance), { cushion: "seat-back", ...(chair ?? {}) } as ChairDesign);
    const { parts, material } = chairParts(style as ChairStyle, 450, 500, 900, L);
    const off = parts.filter((q) => q.piece && q.piece !== "skirt" && (q.material ?? material).colour !== WANT[q.piece] && !BOLT(q));
    if (off.length) throw new Error(`FAIL: chair ${style} · ${name}: ${off.map((q) => `${q.shape} tagged ${q.piece} is ${(q.material ?? material).colour}`).join("; ")}`);
  }
}
assert(true, "every chair part is tagged as the material it is built in (seat, back, filled back · frame, legs · cushion)");

// ── lamps ───────────────────────────────────────────────────────────────────────────────────────
const LAMP_SPECS: Record<string, MapAppearance["lamp"]> = {
  plain: undefined,
  tripod: { base: "tripod" },
  wall: { mount: "wall" },
  arc: { arms: "arc" },
  side: { arms: "side" },
  fringe: { fringe: { lengthMm: 80, colour: "#c9a24a" } },
  trim: { trim: "#c9a24a" },
  "three heads": { heads: 3 },
  "a totem of two": { stack: 2 },
  bare: { bare: true },
  "hexagon, pleated": { sides: 6, pleats: true },
};
for (const style of SYMBOL_STYLES.lamp!.styles)
  for (const [name, lamp] of Object.entries(LAMP_SPECS)) {
    const dims: Dims = lamp?.arms ? { widthMm: 1400, depthMm: 400, heightMm: 1800 } : { widthMm: 400, depthMm: 400, heightMm: 600 };
    holds("lamp", `lamp ${style} · ${name}`, row("lamps", `${style}-${name}`, dims, { shape: lamp?.arms ? "rect" : "circle", symbolStyle: style, ...(lamp ? { lamp } : {}) }));
  }
holds("lamp", "an open shade (a cage)", row("lamps", "cage", { widthMm: 400, depthMm: 400, heightMm: 600 }, { shape: "circle", pieces: { shade: { open: true } } }));
const owned = holds("lamp", "a lamp turned to its own profile, a base under its neck", row("lamps", "own", { widthMm: 400, depthMm: 400, heightMm: 600 }, { shape: "circle", revolve: [{ r: 0.4, z: 0 }, { r: 0.1, z: 0.1 }, { r: 0.08, z: 0.5 }, { r: 0.7, z: 0.55 }, { r: 0.4, z: 1 }] }));
assert(!!owned.get("base")?.length && !!owned.get("shade.outside")?.length, "…its base and its shade apart");
const lit = holds("lamp", "a lamp", row("lamps", "lit", { widthMm: 400, depthMm: 400, heightMm: 600 }, { shape: "circle", lamp: { trim: "#c9a24a", fringe: { lengthMm: 80 } } }));
assert(["shade.outside", "base", "trim", "fringe"].every((k) => lit.get(k)?.length), "a lamp's shade (outside), base, trim and fringe are each their own part");

// ── chandeliers ─────────────────────────────────────────────────────────────────────────────────
const CHANDELIER_SPECS: Record<string, MapAppearance["chandelier"]> = {
  plain: undefined,
  strands: { crystals: "strands" },
  garlands: { crystals: "garlands" },
  "arm shades": { armShades: true },
  "tube shades": { armShades: "tube" },
  "three tiers": { tiers: 3 },
};
// The recipe's own crystal, or the same crystal cut stone by stone (./gems.ts).
const crystalOf = (q: Part) => q.material === CRYSTAL || !!q.material?.cut;
for (const style of SYMBOL_STYLES.chandelier!.styles)
  for (const [name, spec] of Object.entries(CHANDELIER_SPECS)) {
    const by = holds("chandelier", `chandelier ${style} · ${name}`, row("chandeliers", `${style}-${name}`, style === "linear" ? { widthMm: 1200, depthMm: 300, heightMm: 600 } : { diameterMm: 800, heightMm: 700 }, { shape: style === "linear" ? "rect" : "circle", symbolStyle: style, ...(spec ? { chandelier: spec } : {}) }), style);
    // Cut glass is the crystal — every stone, and nothing but stones (the crystal's re-dress reads it).
    const stones = [...by.entries()].filter(([k]) => k === "crystal" || k.endsWith(".stones")).flatMap(([, v]) => v);
    const all = [...by.values()].flat();
    if (!all.filter(crystalOf).every((q) => stones.includes(q)) || !stones.every(crystalOf)) throw new Error(`FAIL: chandelier ${style} · ${name}: the crystal's parts are not the cut glass`);
    // A candle's sleeve is a candle, and the only cylinder that is (the arm shades find it so).
    const sleeves = all.filter((q) => q.shape === "cylinder" && q.material?.colour === CANDLE_SLEEVE && q.material.kind === "matte");
    const candleCyls: Part[] = (by.get("candles") ?? []).filter((q) => q.shape === "cylinder");
    if (sleeves.length !== candleCyls.length || !sleeves.every((q) => candleCyls.includes(q))) throw new Error(`FAIL: chandelier ${style} · ${name}: the candles' cylinders are not the sleeves`);
    // A light is never the frame.
    if ((by.get("frame") ?? []).some((q) => q.material?.kind === "emissive")) throw new Error(`FAIL: chandelier ${style} · ${name}: a light tagged frame`);
  }
assert(true, "every chandelier style: its stones are its cut glass, its candles' cylinders its sleeves, no light is the frame");
const tiered = holds("chandelier", "a crystal chandelier of three tiers hung with strands", row("chandeliers", "tiers", { diameterMm: 800, heightMm: 900 }, { shape: "circle", symbolStyle: "crystal", chandelier: { tiers: 3, crystals: "strands" } }), "crystal");
assert([0, 1, 2].every((k) => tiered.get(tierKey(String(k)))?.length && tiered.get(`${tierKey(String(k))}.stones`)?.length), "…each tier its ring and its own stones");
const spiral = holds("chandelier", "a spiral", row("chandeliers", "spiral", { diameterMm: 800, heightMm: 900 }, { shape: "circle", symbolStyle: "spiral" }), "spiral");
assert(!!spiral.get("crystal")?.length && ![...spiral.keys()].some((k) => k.startsWith("tier:")), "…a spiral's beads are its crystal, no tier");
const pendants = holds("chandelier", "five pendants", row("chandeliers", "pendants", { diameterMm: 800, heightMm: 900 }, { shape: "circle", symbolStyle: "pendants" }, { categoryFields: { arms: 5 } }), "pendants");
assert(!!pendants.get("globes")?.length && !pendants.has("crystal"), "…pendants are globes, no stones");
const drums = holds("chandelier", "drums", row("chandeliers", "drums", { diameterMm: 800, heightMm: 900 }, { shape: "circle", symbolStyle: "drums", lamp: { fringe: { lengthMm: 60 } } }), "drums");
assert(!!drums.get("drum")?.length, "…drums are their drum");

// ── candlesticks ────────────────────────────────────────────────────────────────────────────────
const CANDLE_SPECS: Record<string, MapAppearance["candles"]> = {
  plain: undefined,
  "drops, shades": { drops: "full", shades: true },
  "tulip guards": { guard: "tulip" },
  "glass guards, s-arms": { guard: "cylinder", armShape: "s" },
  hadorit: { kind: "hadorit" },
  floating: { kind: "floating" },
  led: { kind: "led" },
};
for (const style of CANDLE_STYLES)
  for (const [name, candles] of Object.entries(CANDLE_SPECS)) {
    const long = style === "row" || style === "rods";
    const by = holds("candlestick", `candlestick ${style} · ${name}`, row("candlesticks", `${style}-${name}`, long ? { widthMm: 800, depthMm: 150, heightMm: 450 } : { diameterMm: 350, heightMm: 600 }, { shape: long ? "rect" : "circle", symbolStyle: style, ...(candles ? { candles } : {}) }, { categoryFields: { arms: 7 } }));
    // The white wax is the candles (the candles' colour and shades re-dress it by its tag).
    const all = [...by.values()].flat();
    const wax = all.filter((q) => q.material?.colour === WAX);
    if (!wax.every((q) => q.piece === "candles")) throw new Error(`FAIL: candlestick ${style} · ${name}: white wax not tagged candles`);
    const candleCyls: Part[] = (by.get("candles") ?? []).filter((q) => q.shape === "cylinder");
    if (!candleCyls.every((q) => wax.includes(q) || q.material?.colour === "#f3eadb")) throw new Error(`FAIL: candlestick ${style} · ${name}: a candles cylinder that is no wax`);
  }
assert(true, "every candlestick style: its white wax is its candles, its candles' cylinders wax");
const turned = holds("candlestick", "a candlestick turned to its own profile", row("candlesticks", "turned", { diameterMm: 200, heightMm: 400 }, { shape: "circle", symbolStyle: "ring", revolve: [{ r: 1, z: 0 }, { r: 0.3, z: 0.2 }, { r: 0.4, z: 1 }] }, { categoryFields: { arms: 5 } }));
assert(!!turned.get("body")?.length && !!turned.get("arms")?.length && !!turned.get("candles")?.length, "…its body (its own part since 2026-12-08), arms and candles");

// ── vessels ─────────────────────────────────────────────────────────────────────────────────────
for (const style of SYMBOL_STYLES.vase!.styles) {
  const by = holds("vase", `vessel ${style}`, row("vases", `vase-${style}`, { diameterMm: 250, heightMm: 400 }, { shape: "circle", symbolStyle: style }));
  assert(!!by.get("body.outside")?.length, `…a ${style}'s body outside`);
}
holds("vase", "a plinth (by its name)", row("vases", "פודיום 60×45", { widthMm: 450, depthMm: 450, heightMm: 600 }, { shape: "rect" }));
holds("vase", "a round plinth", row("vases", "פודיום עגול", { diameterMm: 450, heightMm: 600 }, { shape: "circle" }));
const urn = holds("vase", "an urn", row("vases", "urn", { diameterMm: 300, heightMm: 500 }, { shape: "circle", symbolStyle: "urn" }));
assert(!!urn.get("handles")?.length && !!urn.get("body.inside")?.length, "…an urn's handles and its inside");
const rimmed = holds("vase", "a glass vase with a gold rim", row("vases", "rimmed", { diameterMm: 250, heightMm: 400 }, { shape: "circle", glass: { relief: "ribbed", rimBand: "#c9a24a" } }));
assert(!!rimmed.get("rim")?.length, "…its gold band is its rim");
const ownVase = holds("vase", "a vessel turned to its own profile", row("vases", "own", { diameterMm: 250, heightMm: 400 }, { shape: "circle", revolve: [{ r: 0.5, z: 0 }, { r: 1, z: 0.5 }, { r: 0.6, z: 1 }] }));
assert(!!ownVase.get("body.inside")?.length, "…hollow: its inside");

console.log("check:scene-parts ok");
