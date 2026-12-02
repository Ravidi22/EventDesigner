// npm run check:finish — the self-check of ./finish.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { MapAppearance } from "./types";
import { cleanFinish, drawnPattern, finishesFor, ownFinish, partKeysOf, PATTERN_DARKER, PATTERN_TONE, remapShadeKeys, resolveFinish, resolveIn, statedFinish, withFinish, withShadeFinish, type Finish, type Pattern, type PatternColour } from "./finish";
import { materialOf } from "./material";
import { piecesOf } from "./pieces";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
type Stripes = Extract<Pattern, { kind: "stripes" }>;

// — The brief's cases (Review Focus 1–3 and 5) —
const a = { finishes: { frame: { colour: "#C9A24A", material: "metal" } }, shadeFinishes: { black: { seat: { colour: "#111111" } } } } as unknown as MapAppearance;
assert(resolveFinish(a, "chair", "legs").colour === "#c9a24a", "legs inherit the frame");
assert(resolveFinish(a, "chair", "back", "black").colour === "#111111", "the back inherits the shade's seat");
assert(resolveFinish(a, "chair", "seat", "gone").colour === undefined, "an unknown shade id is ignored");
// precedence: a shape-level row value beats a root-level shade value (today's shape > shade rule)
assert(resolveFinish({ finishes: { seat: { material: "velvet" } }, shadeMaterials: { v: "metal" } } as unknown as MapAppearance, "chair", "seat", "v").material === "velvet", "part row beats root shade");
// clamps
const s = cleanFinish({ pattern: { kind: "stripes", colours: ["#111111", "#222222", "#333333", "#444444", "#555555", "#666666", "#777777"], widthsMm: [1, -4, 9999], direction: "along" } })!;
assert(s.pattern!.kind === "stripes" && (s.pattern as Stripes).colours.length === 6 && (s.pattern as Stripes).widthsMm.every((w: number) => w >= 2 && w <= 500), "6 colours at most, widths 2–500");
assert(cleanFinish({ pattern: { kind: "image", url: "", tileMm: 300, rotationDeg: 0 } }) === undefined, "an image with no url is nothing");
// legacy + new together: the new wins field by field
const both = { pieces: { seat: { colour: "#aaaaaa", material: "velvet" } }, finishes: { seat: { colour: "#bbbbbb" } } } as unknown as MapAppearance;
const r = resolveFinish(both, "chair", "seat");
assert(r.colour === "#bbbbbb" && r.material === "velvet", "new over old, old fills the rest");
assert(resolveFinish({ chair: { pattern: "stripes", patternColour: "#E8B23A" } } as unknown as MapAppearance, "chair", "back").pattern?.kind === "stripes", "the chair's old pattern reaches the back");
assert(Object.keys(finishesFor(undefined, "chair")).length === 0, "nothing set = nothing resolved");
const moved = remapShadeKeys({ shadeFinishes: { old: { seat: { colour: "#111111" } }, lost: {} } } as unknown as MapAppearance, { old: "new" });
assert(!!moved.shadeFinishes!.new && !("old" in moved.shadeFinishes!) && !("lost" in moved.shadeFinishes!), "shade keys remapped, unknown ones dropped");

// — Resolution: field by field, a pattern whole, the shade before the row at every level —
const stripes = { kind: "stripes", colours: ["#ffffff", "#1a2b3c"], widthsMm: [30, 30], direction: "around" };
const layered = {
  finishes: { item: { material: "wood", shine: "satin" }, seat: { pattern: stripes, colour: "#eeeeee" } },
  shadeFinishes: { navy: { seat: { pattern: { kind: "boucle" } }, item: { colour: "#000080" } } },
} as unknown as MapAppearance;
const navySeat = resolveFinish(layered, "chair", "seat", "navy");
assert(navySeat.pattern?.kind === "boucle" && navySeat.colour === "#eeeeee", "a shade's pattern is its own whole; the row's seat colour beats the shade's root colour");
assert(navySeat.material === "wood" && navySeat.shine === "satin", "material and shine come down from the root");
const rowSeat = resolveFinish(layered, "chair", "seat");
assert(rowSeat.pattern?.kind === "stripes" && (rowSeat.pattern as Stripes).direction === "around", "no shade: the row's stripes");
assert(resolveFinish(layered, "chair", "cushion", "navy").colour === "#000080", "a part with nothing of its own takes the shade's root");
assert(resolveFinish(layered, "chair", "item", "navy").pattern === undefined, "a pattern never climbs DOWN the tree to the root");

// — Legacy reads —
const legacy = {
  material: "ceramic",
  shadeMaterials: { gold: "metal" },
  pieces: { seat: { colour: "#AAAAAA" }, cushion: { colour: "#ffffff", material: "velvet" }, shade: { open: true, material: "rattan" } },
  shadePieces: { gold: { seat: { colour: "#C9A24A" } } },
} as unknown as MapAppearance;
assert(resolveFinish(legacy, "chair", "seat", "gold").colour === "#c9a24a", "a shade's old piece beats the row's old piece");
assert(resolveFinish(legacy, "chair", "back").colour === "#aaaaaa", "the old seat piece colours the back (it inherits the seat)");
assert(resolveFinish(legacy, "chair", "seat", "gold").material === "metal" && resolveFinish(legacy, "chair", "seat").material === "ceramic", "shadeMaterials → the shade's item.material; material → the row's");
assert(resolveFinish(legacy, "chandelier", "globes", undefined, "pendants").open === true, "an open shade reaches the globes under it");
assert(resolveFinish(legacy, "lamp", "shade.inside").material === "rattan", "a slot inherits its part");
for (const v of [undefined, "gold", "white"]) assert(resolveFinish(legacy, "chair", "item", v).material === materialOf(legacy, v), `the root's material is materialOf's (${v ?? "no shade"})`);
// Fix round 1 (the task review): the FIRST SHAPE's own material (`baseMaterial`) is the most
// specific old answer — materialOf(a, v, 0), what the chair and table recipes compute today — so it
// is read at the root ahead of the shade's and the row's, for every combination of the three.
for (const base of [undefined, "wood"])
  for (const shade of [undefined, "metal"])
    for (const row of [undefined, "ceramic"]) {
      const m = { ...(base ? { baseMaterial: base } : {}), ...(shade ? { shadeMaterials: { v: shade } } : {}), ...(row ? { material: row } : {}) } as unknown as MapAppearance;
      for (const v of [undefined, "v", "other"])
        assert(resolveFinish(m, "chair", "item", v).material === materialOf(m, v, 0) && resolveFinish(m, "chair", "seat", v).material === materialOf(m, v, 0), `the root's material is materialOf(a, v, 0)'s — base ${base ?? "–"}, shade ${shade ?? "–"}, row ${row ?? "–"}, ${v ?? "no shade"}`);
    }
const probe = { baseMaterial: "wood", shadeMaterials: { v: "metal" }, material: "ceramic" } as unknown as MapAppearance;
assert(resolveFinish(probe, "chair", "item", "v").material === "wood", "the reviewer's probe: the first shape's wood over the shade's metal");
assert(resolveFinish({ ...probe, finishes: { item: { material: "velvet" } } } as unknown as MapAppearance, "chair", "item", "v").material === "velvet" && resolveFinish({ ...probe, shadeFinishes: { v: { item: { material: "leather" } } } } as unknown as MapAppearance, "chair", "item", "v").material === "leather", "a new root field, the row's or the shade's, still wins over every old one");
// Plan 2 task 12: the editor writes the first shape's finish (`baseFinish` / `baseShadeFinishes`)
// where it wrote `baseMaterial` — its MATERIAL is the root's at the same place (a bar finished in
// marble is built in marble), the shade's over the row's, both over the old baseMaterial; its colour,
// shine and pattern stay the shape's; a root finish still wins.
const shaped = { ...probe, baseFinish: { material: "marble", shine: "gloss", colour: "#123456" }, baseShadeFinishes: { v: { material: "stone" } } } as unknown as MapAppearance;
assert(resolveFinish(shaped, "bar", "item").material === "marble" && resolveFinish(shaped, "bar", "item", "v").material === "stone", "the first shape's finish material is the root's — the shade's over the row's, over baseMaterial");
assert(resolveFinish(shaped, "bar", "item").shine === undefined && resolveFinish(shaped, "bar", "item").colour === undefined, "…its shine and colour stay the shape's");
assert(resolveFinish({ ...shaped, finishes: { item: { material: "wood" } } } as unknown as MapAppearance, "bar", "item", "v").material === "wood", "…and a root finish still wins");
// At one level the NEW fields come first (the shade's, then the row's), then the old ones.
assert(resolveFinish({ shadePieces: { v: { seat: { colour: "#111111" } } }, finishes: { seat: { colour: "#222222" } } } as unknown as MapAppearance, "chair", "seat", "v").colour === "#222222", "a new row field beats an old shade field at the same level");

const chairOf = (chair: Record<string, unknown>, pieces?: Record<string, unknown>) => ({ chair, ...(pieces ? { pieces } : {}) }) as unknown as MapAppearance;
const oldStripes = resolveFinish(chairOf({ pattern: "stripes", patternColour: "#E8B23A" }), "chair", "seat").pattern as Stripes;
assert(oldStripes.colours[0] === PATTERN_TONE && oldStripes.colours[1] === "#e8b23a" && oldStripes.widthsMm.join() === "45,45" && oldStripes.direction === "along", "old stripes: the part's tone, then the pattern colour, 45 mm each, along");
const darkStripes = resolveFinish(chairOf({ pattern: "stripes" }, { seat: { colour: "#336699" } }), "chair", "back").pattern as Stripes;
assert(darkStripes.colours[0] === "#336699" && darkStripes.colours[1] === PATTERN_DARKER, "a seat with a colour of its own puts it first; no pattern colour = a darker cut");
const chevron = resolveFinish(chairOf({ pattern: "chevron" }), "chair", "seat").pattern;
assert(chevron?.kind === "chevron" && chevron.sizeMm === 60 && chevron.colours[1] === PATTERN_DARKER, "old chevron: 60 mm, a darker cut");
const cane = resolveFinish(chairOf({ pattern: "cane", patternColour: "#3B2A1A" }), "chair", "seat").pattern;
assert(cane?.kind === "cane" && cane.colour === "#3b2a1a", "old cane keeps its colour");
assert(resolveFinish(chairOf({ pattern: "boucle" }), "chair", "seat").pattern?.kind === "boucle", "old bouclé");
assert(resolveFinish(chairOf({ pattern: "stripes" }), "lamp", "seat").pattern === undefined, "the chair's pattern is a chair's");
assert(resolveFinish({ chair: { pattern: "stripes" }, finishes: { seat: { pattern: { kind: "cane" } } } } as unknown as MapAppearance, "chair", "seat").pattern?.kind === "cane", "a new pattern beats the old one whole");

// Task 9: a candlestick's small shades were the old `shade` piece (CandleSpec.shades — Sami's
// candelabra with cream cones); its part is `shades` now, which reads it, the shade's over the row's.
const candleShades = { pieces: { shade: { material: "velvet", colour: "#EDE3CF" } }, shadePieces: { black: { shade: { colour: "#111111" } } } } as unknown as MapAppearance;
assert(resolveFinish(candleShades, "candlestick", "shades").material === "velvet" && resolveFinish(candleShades, "candlestick", "shades").colour === "#ede3cf", "a candlestick's old shade piece is its shades' finish");
assert(resolveFinish(candleShades, "candlestick", "shades", "black").colour === "#111111" && resolveFinish(candleShades, "candlestick", "shades", "black").material === "velvet", "…the shade's old piece over the row's");
assert(ownFinish(candleShades, "candlestick", "shades").material === "velvet" && finishesFor(candleShades, "candlestick").shades?.material === "velvet", "…read as the part's own level, and resolved with the rest");
assert(resolveFinish(candleShades, "lamp", "shades").material === undefined && resolveFinish(candleShades, "chandelier", "armShades").material === "velvet", "…a candlestick's alone (a chandelier's arm shades read the shade piece through their parent)");

// — ownFinish: one level, no walk (fix round 1) —
const own = { finishes: { seat: { colour: "#336699" }, item: { material: "metal" } }, pieces: { seat: { material: "velvet" } } } as unknown as MapAppearance;
assert(Object.keys(ownFinish(own, "chair", "cushion")).length === 0, "a cushion with nothing of its own owns nothing, whatever the seat and the item say");
assert(ownFinish(own, "chair", "seat").colour === "#336699" && ownFinish(own, "chair", "seat").material === "velvet", "the seat's own: new over old, the old filling the rest");
assert(ownFinish(own, "chair", "item").material === "metal" && !ownFinish(own, "chair", "item").colour, "the root's own is the root's alone");
// — statedFinish: one level, the NEW fields alone (ruling R17) —
const stated = { lamp: { trim: "#aa0000" }, finishes: { trim: { material: "velvet" } }, shadeFinishes: { gold: { trim: { colour: "#c9a24a" } } } } as unknown as MapAppearance;
assert(ownFinish(stated, "lamp", "trim").colour === "#aa0000" && statedFinish(stated, "trim").colour === undefined && statedFinish(stated, "trim").material === "velvet", "the trim's own level reads the old lamp trim colour; its stated finish never does");
assert(statedFinish(stated, "trim", "gold").colour === "#c9a24a" && statedFinish(stated, "trim", "gold").material === "velvet" && Object.keys(statedFinish({ lamp: { trim: "#aa0000" } } as unknown as MapAppearance, "trim")).length === 0, "…the shade's over the row's; nothing stated, nothing");
for (const v of [undefined, "gold", "white"]) {
  const today = piecesOf(legacy, v)?.seat;
  const mine = ownFinish(legacy, "chair", "seat", v);
  assert(mine.colour === today?.colour && mine.material === today?.material && mine.open === today?.open, `the seat's own reads pieces.seat + shadePieces[v].seat as piecesOf does (${v ?? "no shade"})`);
}
const fringe = { lamp: { trim: "#C9A24A", fringe: { lengthMm: 80 } } } as unknown as MapAppearance;
assert(ownFinish(fringe, "lamp", "fringe").colour === undefined && ownFinish(fringe, "lamp", "trim").colour === "#c9a24a", "a fringe with no colour of its own owns none (the recipe falls back to the trim)");
const ownStripes = ownFinish(chairOf({ pattern: "stripes" }, { seat: { colour: "#336699" } }), "chair", "seat").pattern as Stripes;
assert(ownStripes.colours[0] === "#336699", "the part's own colour stands in for the tone there too");
// The two words are in the TYPE: a consumer of a pattern colour must handle them.
const colours: PatternColour[] = [PATTERN_TONE, PATTERN_DARKER, "#c9a24a"];
// @ts-expect-error — a colour word that is neither a hex nor one of the two is no pattern colour.
const notOne: PatternColour = "red";
assert(colours.length === 3 && typeof notOne === "string", "a pattern colour is a hex or one of the two words (and the type says so)");

const glassy = { glass: { relief: "ribbed", rimBand: "#C9A24A" } } as unknown as MapAppearance;
assert(resolveFinish(glassy, "vase", "body.outside").relief?.relief === "ribbed" && resolveFinish(glassy, "vase", "item").relief?.rimBand === "#c9a24a", "the row's glass is the root's relief, reaching every part");
const lamp = { lamp: { trim: "#C9A24A", fringe: { lengthMm: 80, colour: "#7A3B4A" } } } as unknown as MapAppearance;
assert(resolveFinish(lamp, "lamp", "trim").colour === "#c9a24a" && resolveFinish(lamp, "lamp", "fringe").colour === "#7a3b4a", "a lamp's trim and fringe colours");
assert(resolveFinish(lamp, "lamp", "shade").colour === undefined, "…and nothing else of the lamp");

// — finishesFor —
const lampMetal = finishesFor({ material: "metal" } as unknown as MapAppearance, "lamp");
assert(lampMetal.item?.material === "metal" && lampMetal["shade.inside"]?.material === "metal" && lampMetal.arm?.material === "metal", "the root's material reaches every registered part and slot");
const tiered = finishesFor({ finishes: { "tier:0.stones": { colour: "#ff0000" } } } as unknown as MapAppearance, "chandelier", undefined, "arms");
assert(tiered["tier:0.stones"]?.colour === "#ff0000" && !tiered.crystal, "a stored tier key is listed; it gives nothing to its parent");
// Task 9: the keys finishesFor resolves are ONE list (partKeysOf) — the root, every part and slot of
// the kind in its style, and the tier keys stored on the row or in the shade (a recipe's own levels
// are read over the same list, so a tier's stones say something of their own).
const tierRow = { finishes: { "tier:1.stones": { colour: "#d9a441" } }, shadeFinishes: { v: { "tier:2": { colour: "#aa0000" } } } } as unknown as MapAppearance;
const keysArms = partKeysOf(tierRow, "chandelier", "v", "arms");
assert(keysArms[0] === "item" && keysArms.includes("crystal") && keysArms.includes("tier:1.stones") && keysArms.includes("tier:2"), "partKeysOf: the root, the parts, the stored tier keys — the row's and the shade's");
assert(!partKeysOf(tierRow, "chandelier", undefined, "arms").includes("tier:2") && !partKeysOf(tierRow, "chandelier", "v", "spiral").some((k) => k.startsWith("tier:")), "…another shade's tier keys are not listed, and a style with no tiers lists none");
assert(Object.keys(finishesFor(tierRow, "chandelier", "v", "arms")).every((k) => keysArms.includes(k)), "…and finishesFor resolves no key outside it");
assert(Object.keys(finishesFor({ shape: "circle", content: "none" } as MapAppearance, "chair")).length === 0, "an appearance with nothing set resolves nothing");

// — resolveIn: a part read off a RECORD (task 7 fix round 1) — the one walk a recipe uses, the
// model's own: a record by hand reads up the tree, and finishesFor's record reads back as resolveFinish.
const sparse = { seat: { pattern: { kind: "stripes", colours: [PATTERN_TONE, "#000000"], widthsMm: [30, 30], direction: "along" } as Pattern, colour: "#336699" }, back: { colour: "#ff0000" }, item: { material: "metal" as const } };
const backIn = resolveIn(sparse, "chair", "back");
assert(backIn.colour === "#ff0000" && backIn.material === "metal" && (backIn.pattern as Stripes).colours.join() === "#ff0000,#000000", "a sparse record: the back's own colour, the seat's stripes (their tone its own colour), the root's metal");
assert(resolveIn(sparse, "chair", "legs").material === "metal" && resolveIn(sparse, "chair", "legs").colour === undefined, "…a part missing from it is what its parent is, up to the root");
assert(Object.keys(resolveIn(undefined, "chair", "seat")).length === 0, "no record, nothing");
const fixtures = [layered, legacy, a, both, own, glassy, lamp, chairOf({ pattern: "chevron", patternColour: "#E8B23A" }, { seat: { colour: "#336699" } })];
/** A finish as text, its keys sorted (field order is no difference). */
const text = (f: Finish): string => JSON.stringify(f, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v));
for (const [kind, style] of [["chair"], ["lamp"], ["chandelier", "arms"], ["candlestick"], ["vase"]] as const)
  for (const fx of fixtures)
    for (const v of [undefined, "navy", "gold", "black"]) {
      const record = finishesFor(fx, kind, v, style);
      for (const key of Object.keys(record)) if (text(resolveIn(record, kind, key, style)) !== text(resolveFinish(fx, kind, key, v, style))) throw new Error(`FAIL: resolveIn over finishesFor ≠ resolveFinish: ${kind} ${key} ${v}`);
    }
assert(true, "resolveIn over finishesFor's record is resolveFinish, every part of five kinds × eight rows × four shades");

// — Cleaning —
assert(cleanFinish(undefined) === undefined && cleanFinish({}) === undefined && cleanFinish({ colour: "red", material: "unobtainium", shine: "wet", open: 1 }) === undefined, "nothing valid = nothing");
const c = cleanFinish({ colour: "#ABCDEF", shine: "gloss", open: true, relief: { relief: "smooth", lustre: true } })!;
assert(c.colour === "#abcdef" && c.shine === "gloss" && c.open === true && c.relief?.lustre === true && !c.relief.relief, "colour lowercased, relief cleaned as a GlassSpec");
assert(cleanFinish({ material: "linen" })?.material === "linen" && cleanFinish({ material: "leather" })?.material === "leather" && cleanFinish({ material: "paper" })?.material === "paper", "the three new materials");
assert(cleanFinish({ pattern: { kind: "stripes", colours: ["#111111"], widthsMm: [10] } }) === undefined, "a stripe needs two colours");
const angled = cleanFinish({ pattern: { kind: "stripes", colours: ["#111111", PATTERN_TONE, "nope", PATTERN_DARKER], widthsMm: [20], direction: -30 } })!.pattern as Stripes;
assert(angled.colours.join() === `#111111,${PATTERN_TONE},${PATTERN_DARKER}` && angled.widthsMm.join() === "20,20,20" && angled.direction === 330, "a sentinel colour survives, a bad one is dropped, widths fill to the colours, an angle is 0–360");
assert(cleanFinish({ pattern: { kind: "checks", colours: ["#111111"], sizeMm: 40 } }) === undefined, "checks need two colours");
const dots = cleanFinish({ pattern: { kind: "dots", colours: ["#FFFFFF", "#000000"], dotMm: 0, gapMm: 99999 } })!.pattern;
assert(dots?.kind === "dots" && dots.dotMm === 2 && dots.gapMm <= 500 && dots.colours[0] === "#ffffff", "dots clamped");
const img = cleanFinish({ pattern: { kind: "image", url: " /api/files/x.png ", tileMm: 1, rotationDeg: 450 } })!.pattern;
assert(img?.kind === "image" && img.url === "/api/files/x.png" && img.tileMm === 20 && img.rotationDeg === 90, "an image's tile and turn clamped");
assert(cleanFinish({ pattern: { kind: "plaid" } }) === undefined, "an unknown pattern is nothing");

// — PLAIN: the explicit "no pattern here" (controller ruling R20) — kept, resolved as a value, never drawn —
const PLAIN: Pattern = { kind: "plain" };
assert(JSON.stringify(cleanFinish({ pattern: { kind: "plain", colours: ["#111111", "#222222"], widthsMm: [9] } })) === JSON.stringify({ pattern: PLAIN }), "the cleaner keeps plain, and only its kind");
assert(withFinish(undefined, "skirt", { pattern: PLAIN })?.skirt !== undefined, "a finish that says only 'plain' says something — it is stored");
const plainSkirt = { finishes: { seat: { pattern: stripes }, skirt: { pattern: PLAIN } } } as unknown as MapAppearance;
assert(resolveFinish(plainSkirt, "chair", "skirt").pattern?.kind === "plain", "a plain skirt under a striped seat stops the walk: the skirt is plain");
assert(resolveFinish(plainSkirt, "chair", "back").pattern?.kind === "stripes", "…the back, which says nothing, still inherits the seat's stripes");
const shadePlain = { finishes: { skirt: { pattern: stripes } }, shadeFinishes: { v: { skirt: { pattern: PLAIN } } } } as unknown as MapAppearance;
assert(resolveFinish(shadePlain, "chair", "skirt", "v").pattern?.kind === "plain" && resolveFinish(shadePlain, "chair", "skirt").pattern?.kind === "stripes", "a shade's plain beats the row's stripes on the same part (the shade before the row); the row alone keeps them");
const rowPlainShadeStripes = { finishes: { skirt: { pattern: PLAIN } }, shadeFinishes: { v: { seat: { pattern: stripes } } } } as unknown as MapAppearance;
assert(resolveFinish(rowPlainShadeStripes, "chair", "skirt", "v").pattern?.kind === "plain", "a part's own plain beats a parent's stripes, even the shade's (the part's level first)");
const plainOverWeave = { chair: { pattern: "stripes" }, shadeFinishes: { v: { seat: { pattern: PLAIN } } } } as unknown as MapAppearance;
assert(resolveFinish(plainOverWeave, "chair", "seat", "v").pattern?.kind === "plain" && resolveFinish(plainOverWeave, "chair", "back", "v").pattern?.kind === "plain", "a plain seat in a shade stops the old weave too — seat and back");
const plainWithColour = resolveFinish({ finishes: { seat: { colour: "#123456", pattern: PLAIN } } } as unknown as MapAppearance, "chair", "seat");
assert(plainWithColour.colour === "#123456" && plainWithColour.pattern?.kind === "plain", "a plain part keeps its colour; the tone settling leaves plain as it is");
assert(resolveIn({ seat: { pattern: stripes as Pattern }, skirt: { pattern: PLAIN } }, "chair", "skirt").pattern?.kind === "plain" && ownFinish(plainSkirt, "chair", "skirt").pattern?.kind === "plain" && statedFinish(plainSkirt, "skirt").pattern?.kind === "plain", "resolveIn, ownFinish and statedFinish read plain as a value too");
assert(drawnPattern(PLAIN) === undefined && drawnPattern(undefined) === undefined && drawnPattern(stripes as Pattern) === (stripes as Pattern), "drawnPattern: plain and none draw nothing; any other pattern is itself");

// — Patches —
assert((withFinish(undefined, "seat", { colour: "#ABCDEF" })?.seat as { colour?: string } | undefined)?.colour === "#abcdef", "a finish set, cleaned");
assert(withFinish({ seat: { colour: "#111111" } }, "seat", null) === undefined && withFinish({ seat: { colour: "#111111" } }, "seat", {}) === undefined, "cleared, or set to nothing, = gone; empty = undefined");
assert(withFinish({ seat: { colour: "#111111" } }, "frame", { colour: "#222222" })?.seat !== undefined, "another part's finish is kept");
const sh = withShadeFinish(undefined, "v1", "seat", { material: "leather" });
assert((sh?.v1?.seat as { material: string }).material === "leather" && withShadeFinish(sh, "v1", "seat", null) === undefined, "a shade's finish set and cleared");

// — Remapping a copy's shade ids —
const copyMe = {
  shape: "circle",
  content: "none",
  shadeMaterials: { a: "metal", z: "wood" },
  shadePieces: { a: { seat: { colour: "#111111" } } },
  baseShadeFinishes: { a: { colour: "#222222" } },
  parts: [{ id: "p", shape: "rect", x: 0, y: 0, rotation: 0, shadeFinishes: { a: { colour: "#333333" }, z: {} } }],
} as unknown as MapAppearance;
const copied = remapShadeKeys(copyMe, { a: "A" });
assert(copied.shadeMaterials?.A === "metal" && !copied.shadeMaterials?.z && !!copied.shadePieces?.A && !!copied.baseShadeFinishes?.A, "every shade-keyed map follows the copy");
assert(!!copied.parts?.[0].shadeFinishes?.A && !copied.parts?.[0].shadeFinishes?.z && copied.parts?.[0].id === "p", "…a shape's too");
assert(!("shadeMaterials" in remapShadeKeys({ shape: "circle", content: "none", shadeMaterials: { z: "wood" } } as MapAppearance, {})), "a map left empty is gone");
assert(copyMe.shadeMaterials?.a === "metal", "the source is untouched");

console.log("check:finish ok");
