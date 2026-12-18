// npm run check:part-registry — the self-check of ./part-registry.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { PARTED_KINDS, ROOT, everyPartOf, formOf, fromTopAny, fromTopOf, parentOf, partsOf, ridesOf, tierKey, type FormKind } from "./part-registry";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

assert(partsOf("chair").map((p) => p.key).join() === "frame,legs,seat,back,backPanel,cushion,skirt", "a chair's parts");
assert(parentOf("chair", "back") === "seat" && parentOf("chair", "legs") === "frame" && parentOf("chair", "seat") === "item", "a chair's parents");
assert(parentOf("chair", "skirt") === "seat" && parentOf("chair", "backPanel") === "seat" && parentOf("chair", "cushion") === ROOT, "…the skirt and the filled back are the seat's, the cushion the item's");
assert(partsOf("lamp").find((p) => p.key === "shade")!.slots!.map((s) => s.key).join() === "shade.outside,shade.inside", "a shade has two slots");
assert(parentOf("lamp", "shade.inside") === "shade", "a slot's parent is its part");
assert(partsOf("lamp").map((p) => p.key).join() === "base,stem,shade,trim,fringe,bulb,finial,arm", "a lamp's parts — the stem after its base (plan 7, G2)");
assert(parentOf("lamp", "stem") === "base" && formOf("lamp", "stem") === "turned", "a lamp's stem is its base's, and turned: a finish stored on the base reaches it");
// R4 (the controller, 2026-11-29): there is no "classic" chandelier — "arms" is the default, tiered style.
assert(partsOf("chandelier", "arms").some((p) => p.key === "tiers") && !partsOf("chandelier", "spiral").some((p) => p.key === "tiers"), "only tiered styles list tiers");
assert(partsOf("chandelier").some((p) => p.key === "tiers"), "no style is the default style: arms, tiered");
assert(partsOf("chandelier", "spiral").some((p) => p.key === "crystal"), "every chandelier has its crystal");
assert(partsOf("chandelier", "pendants").some((p) => p.key === "globes") && !partsOf("chandelier", "arms").some((p) => p.key === "globes"), "pendants have globes, nothing else does");
assert(partsOf("chandelier", "drums").some((p) => p.key === "drum") && !partsOf("chandelier", "prisms").some((p) => p.key === "drum"), "drums have their drum");
assert(parentOf("chandelier", "tier:a3.stones") === "crystal" && parentOf("chandelier", "tier:a3") === "tiers", "tier parents");
assert(parentOf("chandelier", tierKey("0")) === "tiers" && tierKey("0") === "tier:0", "a tier's key is its id (its index, until ids are minted)");
assert(parentOf("chandelier", "globes") === "shade" && parentOf("chandelier", "armShades") === "shade" && parentOf("chandelier", "drum") === "shade", "globes, arm shades and drums inherit the shade");
assert(parentOf("chandelier", "arms") === "frame" && parentOf("candlestick", "arms") === "frame", "arms inherit the frame");
assert(partsOf("candlestick").map((p) => p.key).join() === "frame,base,neck,body,finial,cup,arms,candles,guards,drops,shades", "a candlestick's parts: the frame split into base, neck, body and cup (spec 2026-12-08), and the finial it may add (plan 6b, L13)");
assert(["base", "neck", "body", "finial", "cup", "arms"].every((k) => parentOf("candlestick", k) === "frame"), "…each of them the frame's, so a finish stored on the frame reaches them");
assert(partsOf("vase").map((p) => p.key).join() === "body,foot,rim,handles" && parentOf("vase", "body.inside") === "body", "a vessel's parts, its body inside and out");
assert(parentOf("vase", "foot") === "body.outside" && formOf("vase", "foot") === "turned", "a vase's foot is cut out of its body's outside, and turned: a finish on the outside reaches it (plan 7, G11)");
assert(parentOf("vase", "handles") === "body" && parentOf("vase", "body") === "item" && parentOf("vase", "rim") === "item", "a jar's handles are its body's; the body and the rim the item's");
assert(partsOf("sofa").length === 0 && parentOf("sofa", "item") === undefined, "an unconverted kind has only its root");
assert(partsOf(undefined).length === 0 && parentOf("chair", ROOT) === undefined, "no kind, no parts; the root has no parent");
assert(partsOf("chair").every((p) => p.label.length > 0) && partsOf("chandelier", "pendants").every((p) => p.label.length > 0), "every part has its label");

// ── kinds (spec 2026-12-08 §1, board S6) ──────────────────────────────────────────────────────────
const KINDS: [Parameters<typeof partsOf>[0], string | undefined, Record<string, FormKind | undefined>][] = [
  ["chair", undefined, { frame: "rod", legs: "rod", seat: "cut", back: "cut", backPanel: "cut", cushion: "cut", skirt: "shell" }],
  ["lamp", undefined, { base: "turned", stem: "turned", shade: "shell", trim: undefined, fringe: undefined, bulb: "turned", finial: "turned", arm: "rod" }],
  ["vase", undefined, { body: "turned", foot: "turned", rim: "turned", handles: "rod" }],
  ["candlestick", undefined, { frame: undefined, base: "turned", neck: "turned", body: "turned", finial: "turned", cup: "turned", arms: "rod", candles: "turned", guards: "shell", drops: "cut", shades: "shell" }],
  ["chandelier", "arms", { frame: undefined, column: "turned", crown: "turned", chain: undefined, arms: "rod", bobeches: "turned", candles: "turned", bulb: undefined, shade: undefined, armShades: "shell", tiers: undefined, crystal: "cut" }],
  ["chandelier", "drums", { drum: "shell" }],
  ["chandelier", "pendants", { globes: "shell" }],
  ["chandelier", "floral", { flowers: undefined }],
];
for (const [kind, style, forms] of KINDS) {
  const listed = partsOf(kind, style).map((p) => p.key);
  for (const [key, form] of Object.entries(forms)) assert(listed.includes(key) && formOf(kind, key, style) === form, `${kind}${style ? "/" + style : ""} ${key}: ${form ?? "no kind"}`);
}
// Every part of the five products has its kind given above (or none, said above) — nothing unlisted.
for (const [kind, style, forms] of KINDS.filter(([k, s]) => k !== "chandelier" || s === "arms")) for (const p of partsOf(kind, style)) assert(p.key in forms, `${kind} ${p.key} is in the kinds table`);
const repeated = (kind: Parameters<typeof partsOf>[0], style?: string) => partsOf(kind, style).filter((p) => p.repeats).map((p) => p.key).join();
assert(repeated("candlestick") === "cup,arms,candles,guards,drops,shades" && repeated("chandelier", "arms") === "arms,bobeches,candles,armShades,crystal", "the parts built many times repeat: cups, arms, candles, guards, drops, shades, bobeches, crystal");
assert(partsOf("chandelier", "arms").map((p) => p.key).slice(0, 6).join() === "frame,column,crown,chain,arms,bobeches", "a chandelier's new parts come after the frame, the bobeches after the arms");
assert(parentOf("chandelier", "column") === "frame" && parentOf("chandelier", "crown") === "frame" && parentOf("chandelier", "chain") === "frame", "the column, the crown and the chain are the frame's");
assert(parentOf("chandelier", "bobeches") === "arms" && parentOf("candlestick", "body") === "frame", "a drip pan is the arms' (as it was built), a candlestick's body the frame's");
assert(formOf("chandelier", "bobeches", "spiral") === "turned", "a chandelier's part keeps its kind whatever the style lists");
assert(formOf("chandelier", tierKey("0")) === undefined && formOf("chandelier", "tier:0.stones") === undefined, "a tier and its stones have no kind");
assert(formOf("candlestick", "nope") === undefined && formOf("sofa", "body") === undefined && formOf("lamp", "shade.inside") === undefined, "an unknown key, a kind not converted, a slot: no kind");

// ── what rides an arm (spec DECIDE 14): the parts that sit on the END of a rod ──
const rider = (kind: Parameters<typeof partsOf>[0], key: string) => partsOf(kind, "arms").find((p) => p.key === key)?.rides;
for (const k of ["cup", "candles", "guards", "shades", "drops"]) assert(rider("candlestick", k) === "arms", `candlestick ${k} rides the arms (drops: only those AT an end move — ruling R11)`);
for (const k of ["bobeches", "candles", "armShades", "bulb"]) assert(rider("chandelier", k) === "arms", `chandelier ${k} rides the arms`);
for (const k of ["body", "base", "neck", "frame", "arms"]) assert(rider("candlestick", k) === undefined, `candlestick ${k} rides nothing`);
for (const k of ["drops", "crystal", "column", "crown", "chain", "frame", "arms", "shade"]) assert(rider("chandelier", k) === undefined && rider("chandelier", k) !== "arms", `chandelier ${k} rides nothing`);
assert(ridesOf("candlestick", "cup") === "arms" && ridesOf("chandelier", "bulb", "pendants") === "arms" && ridesOf("chandelier", "armShades") === "arms" && ridesOf("candlestick", "drops") === "arms" && ridesOf("chandelier", "crystal") === undefined && ridesOf("candlestick", "body") === undefined && ridesOf("lamp", "arm") === undefined, "ridesOf reads PartDef.rides, a chandelier's whatever the style lists");
// ── read from the top (PartDef.from, plan 2026-12-16 part shapes 7, G8) ──
// `fromTopAny` is kind-agnostic (the scene's readers have no kind in hand): it is exact only while a key
// read from the top in one kind is read so in EVERY kind that names it. Today that is `legs`, a chair's
// alone; a tripod lamp or a table that names `legs` must say `from: "top"` too, or take another key.
const topKeys = PARTED_KINDS.flatMap((kind) => everyPartOf(kind).filter((p) => p.from === "top").map((p) => `${kind}/${p.key}`));
assert(topKeys.join() === "chair/legs", `the one part read from the top is a chair's legs (${topKeys.join() || "none"})`);
const disagree = PARTED_KINDS.flatMap((kind) => everyPartOf(kind).filter((p) => fromTopOf(kind, p.key) !== fromTopAny(p.key)).map((p) => `${kind}/${p.key}`));
assert(disagree.length === 0, `…and every kind that names a key agrees with fromTopAny on it${disagree.length ? ` (${disagree.join(", ")})` : ""}`);
assert(fromTopOf("chair", "legs") && !fromTopOf("lamp", "arm") && !fromTopOf("candlestick", "arms") && !fromTopOf(undefined, "legs"), "…fromTopOf reads the kind: a chair's legs yes, an arm no, no kind no");
console.log("check:part-registry ok");
