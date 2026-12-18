// THE PART REGISTRY — which parts each picture builds, what they are called, and which part each one
// inherits from (2026-11-29, the item editor round; spec docs/superpowers/specs/
// 2026-11-29-item-editor-parts-and-finishes-design.md §2.1–2.2, DECIDEs 2, 24, 27).
//
// An item is a tree of parts: the ROOT is the item itself (`item`), under it the parts its
// category's picture builds — a chair's seat and legs, a lamp's shade, a chandelier's arms and each
// of its tiers. Every Part the 3D recipes build (lib/scene) carries one of these keys as its
// `piece`, so a finish can be set on it and the editor can pick it by clicking the model. A key is a
// stable path: `seat`, a slot of a part `shade.inside`, a list item `tier:<id>` and its stones
// `tier:<id>.stones`.
//
// Pure: no React, no three. Run: npm run check:part-registry
import type { SymbolKind } from "./symbols";
import { TIERED_STYLES } from "./chandelier";

export type PartKey = string;
/** The kind of shape a part is (spec 2026-12-08-part-shapes §1): a body of revolution (`turned`), a rod
 *  or bar along a path (`rod`), a flat piece (`cut`), a thin wall (`shell`). It decides the part's
 *  "צורה" group and the part-mode tool — never the product. */
export type FormKind = "turned" | "rod" | "cut" | "shell";
/** The item itself — the whole item, every part's last parent. */
export const ROOT: PartKey = "item";

export interface PartDef {
  key: PartKey;
  label: string;
  /** Its name with the definite article, where that is not "ה" + the label — a construct or a
   *  phrase ("מילוי הגב", "הגוף והרגל"). Read through `definiteOf`. */
  definite?: string;
  /** The part it inherits from (DECIDE 24); absent = the root. */
  parent?: PartKey;
  /** Its surfaces, each finished apart — a slot's key is `<part>.<slot>` (`shade.inside`). */
  slots?: { key: string; label: string; definite?: string }[];
  /** A part whose children are added, removed and reordered — a chandelier's tiers. */
  list?: "tiers";
  /** The kind of shape the part is (spec 2026-12-08 §1) — what its צורה group and part mode edit.
   *  Absent = its shape is not edited (a bulb, flowers, a tier as a whole). DERIVED, never stored on a
   *  row. */
  form?: FormKind;
  /** The picture builds it many times (arms, cups, candles): edited once, every copy follows. */
  repeats?: true;
  /** It sits on the END of a part of this key (a candle on an arm): when that part's line is reshaped
   *  and its end moves, this part moves with it (spec DECIDE 14). Derived, never stored. */
  rides?: PartKey;
  /** Its runs are read from their HIGHER end (plan 2026-12-16 part shapes 7, G8): a chair's leg starts
   *  where it meets the seat and ends at its foot, so a line drawn for it keeps the seat where it is and
   *  swings the foot. Absent = as the recipe chains it (an arm from the column out). Derived, never stored. */
  from?: "top";
}

/** A tier's key. Until tiers get ids of their own (plan 3) the recipes use the tier's index in
 *  `chandelierTiers` as its id: `tier:0` is the lowest. */
export const tierKey = (id: string): PartKey => `tier:${id}`;

/** "הגב", "מילוי הגב", "הגוף והרגל" — a part's (or a slot's) name with the definite article, for a
 *  sentence about it: its own `definite` when the label is a phrase, else "ה" + a single word. The one
 *  rule the editor's tree, its breadcrumb and the finish card's "כמו …" read. */
export const definiteOf = (p: { label: string; definite?: string }): string => p.definite ?? (p.label.startsWith("ה") ? p.label : `ה${p.label}`);

const slots = (part: string, ...pairs: [string, string][]) => pairs.map(([slot, label]) => ({ key: `${part}.${slot}`, label }));

const CHAIR: PartDef[] = [
  { key: "frame", label: "מסגרת", form: "rod" },
  { key: "legs", label: "רגליים", parent: "frame", form: "rod", repeats: true, from: "top" },
  { key: "seat", label: "מושב", form: "cut" },
  { key: "back", label: "גב", parent: "seat", form: "cut" },
  // When the design fills the back (ChairDesign.backPanel): a cane panel, a disc in a ring.
  { key: "backPanel", label: "מילוי הגב", definite: "מילוי הגב", parent: "seat", form: "cut" },
  { key: "cushion", label: "כרית", form: "cut" },
  { key: "skirt", label: "חצאית", parent: "seat", form: "shell" },
];

const LAMP: PartDef[] = [
  { key: "base", label: "בסיס", form: "turned" },
  // The slim column from the foot up to the shade (plan 2026-12-16 part shapes 7, G2): the base's, so a
  // finish stored on the base reaches it. Built apart where the recipe builds it as its own primitive;
  // split out of a traced base's one lathe only where the row asks something of it (lib/scene/lamps.ts).
  { key: "stem", label: "גבעול", parent: "base", form: "turned" },
  { key: "shade", label: "אהיל", slots: slots("shade", ["outside", "חוץ"], ["inside", "פנים"]), form: "shell" },
  { key: "trim", label: "קנט" },
  { key: "fringe", label: "פרנזים" },
  { key: "bulb", label: "נורה", form: "turned" },
  { key: "finial", label: "קישוט עליון", definite: "הקישוט העליון", form: "turned" },
  // A wall lamp's arm, an arc's, a side arm, a tree lamp's arms to its heads.
  { key: "arm", label: "זרוע", form: "rod" },
];

// The frame is split into the parts a designer names (spec 2026-12-08 §2, DECIDE 8): the foot, the
// collar where the arms meet the body (a candelabrum's hub — a single candlestick has none, P5), the
// stem or turned body, and the cup under each candle. `frame` stays their parent and keeps what is none
// of them (a bar, a tray, a lantern's posts), so a finish stored on it before still reaches them all.
const CANDLESTICK: PartDef[] = [
  { key: "frame", label: "גוף ורגל", definite: "הגוף והרגל" },
  { key: "base", label: "בסיס", parent: "frame", form: "turned" },
  { key: "neck", label: "צוואר", parent: "frame", form: "turned" },
  { key: "body", label: "גוף", parent: "frame", form: "turned" },
  // Built only when the row ADDS it (plan 2026-12-16 part shapes 6b, L13 — ADDED_ONLY): a knop on top of
  // the turned axis, the centre candle standing on it.
  { key: "finial", label: "קישוט עליון", definite: "הקישוט העליון", parent: "frame", form: "turned" },
  { key: "cup", label: "כוס נר", definite: "כוס הנר", parent: "frame", form: "turned", repeats: true, rides: "arms" },
  { key: "arms", label: "זרועות", parent: "frame", form: "rod", repeats: true },
  { key: "candles", label: "נרות", form: "turned", repeats: true, rides: "arms" },
  { key: "guards", label: "מגן רוח", definite: "מגן הרוח", form: "shell", repeats: true, rides: "arms" },
  // Drops ride the arms too (ruling R11, DECIDE 14): the rider rule is geometric, so only a chain that
  // hangs AT an arm's end (a tiered piece's "full" drops) follows it; drops between the arms stay.
  { key: "drops", label: "טיפות", form: "cut", repeats: true, rides: "arms" },
  { key: "shades", label: "אהילונים", form: "shell", repeats: true, rides: "arms" },
];

const VASE: PartDef[] = [
  { key: "body", label: "גוף", slots: slots("body", ["outside", "חוץ"], ["inside", "פנים"]), form: "turned" },
  // The solid under the inner floor (plan 2026-12-16 part shapes 7, G11): built where the vessel has one
  // and the row asks something of it (lib/scene/items.ts vaseBody). It is cut out of the body's OUTSIDE,
  // so that is its parent — a finish on the outside reaches it, as it did while they were one lathe.
  { key: "foot", label: "רגל", parent: "body.outside", form: "turned" },
  { key: "rim", label: "שפה", form: "turned" },
  // A jar's handles are its body's: the body's finish reaches them, an outside's stays on its wall.
  { key: "handles", label: "ידיות", parent: "body", form: "rod", repeats: true },
];

/** A chandelier's parts depend on its style (DECIDE 27): only the tiered styles have a list of tiers;
 *  every style has its crystal (all its stones); pendants have globes and drums their drum, both
 *  under the shade, as the arm shades are. An absent style is the default one, "arms". */
function chandelierParts(style: string | undefined): PartDef[] {
  const s = style ?? "arms";
  const tiered = (TIERED_STYLES as readonly string[]).includes(s);
  return [
    { key: "frame", label: "מסגרת" },
    // The frame split into the parts a designer names (spec 2026-12-08 §2): the turned column the arms
    // come out of, the crown on top, the chain to the ceiling; what is none of them (a plate, the
    // spokes, a hoop's cables) stays the frame's.
    { key: "column", label: "עמוד מרכזי", definite: "העמוד המרכזי", parent: "frame", form: "turned" },
    { key: "crown", label: "כתר", parent: "frame", form: "turned" },
    // Arranged, not shaped (Plan 5): no form.
    { key: "chain", label: "שרשרת", parent: "frame" },
    { key: "arms", label: "זרועות", parent: "frame", form: "rod", repeats: true },
    // The drip pan at every arm's end was built as the arms' — and still inherits them.
    { key: "bobeches", label: "צלחות טפטוף", definite: "צלחות הטפטוף", parent: "arms", form: "turned", repeats: true, rides: "arms" },
    { key: "candles", label: "נרות", form: "turned", repeats: true, rides: "arms" },
    // The lights that are not candles: a sputnik's and a cascade's lamps, a pendant's Edison bulb,
    // the LED strip in a hoop.
    { key: "bulb", label: "נורה", rides: "arms" },
    { key: "shade", label: "אהיל" },
    { key: "armShades", label: "אהילונים", parent: "shade", form: "shell", repeats: true, rides: "arms" },
    ...(s === "drums" ? [{ key: "drum", label: "תוף", parent: "shade", form: "shell" as const }] : []),
    ...(s === "pendants" ? [{ key: "globes", label: "גלובוסים", parent: "shade", form: "shell" as const }] : []),
    // The floral hoop's greenery and blooms.
    ...(s === "floral" ? [{ key: "flowers", label: "פרחים" }] : []),
    ...(tiered ? [{ key: "tiers", label: "קומות", list: "tiers" as const }] : []),
    { key: "crystal", label: "קריסטל", form: "cut", repeats: true },
  ];
}

/** The parts the picture of `kind` builds, in the order the editor lists them — [] for a kind not
 *  converted yet (it has its root alone). */
export function partsOf(kind: SymbolKind | undefined, style?: string): PartDef[] {
  switch (kind) {
    case "chair":
      return CHAIR;
    case "lamp":
      return LAMP;
    case "chandelier":
      return chandelierParts(style);
    case "candlestick":
      return CANDLESTICK;
    case "vase":
      return VASE;
    default:
      return [];
  }
}

const TIER_STONES = /^tier:[^.]+\.stones$/;
const TIER = /^tier:[^.]+$/;

/** The part `key` inherits its finish from (DECIDE 24/27): a tier's stones from the crystal, a tier
 *  from the tiers, a slot from its part, a registered part from its declared parent, anything else
 *  from the root — and the root from nothing. */
export function parentOf(kind: SymbolKind | undefined, key: PartKey, style?: string): PartKey | undefined {
  if (key === ROOT) return undefined;
  if (TIER_STONES.test(key)) return "crystal";
  if (TIER.test(key)) return "tiers";
  const dot = key.lastIndexOf(".");
  if (dot > 0) return key.slice(0, dot);
  // A chandelier's part keeps its parent whatever the style lists (a drum is the shade's on any
  // style): looked up among every style's parts.
  const defs = kind === "chandelier" ? [...partsOf(kind, style), ...EVERY_CHANDELIER_PART] : partsOf(kind, style);
  return defs.find((p) => p.key === key)?.parent ?? ROOT;
}

/** The kind of shape part `key` of a picture of `kind` is (PartDef.form) — undefined for a part whose
 *  shape is not edited, a tier, a slot, or a key the kind does not have. A chandelier's part keeps its
 *  kind whatever the style lists, as its parent does. */
export function formOf(kind: SymbolKind | undefined, key: PartKey, style?: string): FormKind | undefined {
  const defs = kind === "chandelier" ? [...partsOf(kind, style), ...EVERY_CHANDELIER_PART] : partsOf(kind, style);
  return defs.find((p) => p.key === key)?.form;
}

/** The part whose END part `key` of a picture of `kind` sits on (PartDef.rides — a candle on an arm),
 *  read as `formOf` reads a part's kind: undefined for a part that rides nothing. */
export function ridesOf(kind: SymbolKind | undefined, key: PartKey, style?: string): PartKey | undefined {
  const defs = kind === "chandelier" ? [...partsOf(kind, style), ...EVERY_CHANDELIER_PART] : partsOf(kind, style);
  return defs.find((p) => p.key === key)?.rides;
}

/** The kinds whose pictures list parts (`partsOf`'s cases) — every one `fromTopAny` asks. */
export const PARTED_KINDS: readonly SymbolKind[] = ["chair", "lamp", "chandelier", "candlestick", "vase"];

/** Every part the picture of `kind` may list, whatever its style — what `fromTopAny` and its check read. */
export const everyPartOf = (kind: SymbolKind): PartDef[] => (kind === "chandelier" ? [...partsOf(kind), ...EVERY_CHANDELIER_PART] : partsOf(kind));

/** Whether a run of part `key` of a picture of `kind` is read from its higher end (PartDef.from — a
 *  chair's legs), read as `formOf` reads a part's kind. Where the kind is in hand (the sizes, the editor,
 *  the rod pass's turn and line) ask this; `fromTopAny` is for the scene's readers that lack it. */
export function fromTopOf(kind: SymbolKind | undefined, key: PartKey, style?: string): boolean {
  const defs = kind === "chandelier" ? [...partsOf(kind, style), ...EVERY_CHANDELIER_PART] : partsOf(kind, style);
  return defs.find((p) => p.key === key)?.from === "top";
}

const fromTop = new Map<PartKey, boolean>();
/** Whether a run of part `key` is read from its higher end (PartDef.from) in any picture that names it.
 *  A scene does not say what it is a picture of, and a part key means one thing in every picture that
 *  names it, so every parted kind is asked, once per key (as lib/scene/pieces.ts `ridesAny` asks).
 *  `check:part-registry` holds that true: a key read from the top in one kind is read so in every kind
 *  that names it (today `legs`, a chair's alone). */
export function fromTopAny(key: PartKey): boolean {
  let top = fromTop.get(key);
  if (top === undefined) {
    top = PARTED_KINDS.some((kind) => everyPartOf(kind).some((p) => p.key === key && p.from === "top"));
    fromTop.set(key, top);
  }
  return top;
}

/** Whether the picture of `kind` builds part `key` many times (PartDef.repeats — cups, arms, candles),
 *  read as `formOf` reads a part's kind. A part that does not repeat and stands on the item's axis is
 *  its SPINE (lib/scene/part-sizes.ts). */
export function repeatsOf(kind: SymbolKind | undefined, key: PartKey, style?: string): boolean {
  const defs = kind === "chandelier" ? [...partsOf(kind, style), ...EVERY_CHANDELIER_PART] : partsOf(kind, style);
  return !!defs.find((p) => p.key === key)?.repeats;
}

/** The parts a picture builds ONLY when the row adds them (plan 2026-12-16 part shapes 6b, L13 —
 *  `MapAppearance.addedParts`): no panel's switch builds them. Every other part a style lacks is added by
 *  its switch (lib/catalog/added-parts.ts). */
const ADDED_ONLY: Partial<Record<SymbolKind, readonly PartKey[]>> = { candlestick: ["finial"] };

/** The parts of `kind` a row may list in `addedParts` — [] for a kind with none. */
export function addedOnlyOf(kind: SymbolKind | undefined): readonly PartKey[] {
  return (kind && ADDED_ONLY[kind]) || [];
}

/** `addedParts` as a browser sent it, cleaned (plan 6b): only the parts `kind` builds when added, each
 *  once, in the registry's order; nothing = undefined. A part a switch adds (a guard, a cushion) is the
 *  switch's to store, never this list's. */
export function cleanAddedParts(kind: SymbolKind | undefined, raw: unknown): PartKey[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = addedOnlyOf(kind).filter((k) => raw.includes(k));
  return out.length ? out : undefined;
}

/** Every part a chandelier of some style has. */
const EVERY_CHANDELIER_PART: PartDef[] = (["arms", "drums", "pendants", "floral"] as const).flatMap((s) => chandelierParts(s));
