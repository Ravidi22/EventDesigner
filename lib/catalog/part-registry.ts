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
  { key: "frame", label: "מסגרת" },
  { key: "legs", label: "רגליים", parent: "frame" },
  { key: "seat", label: "מושב" },
  { key: "back", label: "גב", parent: "seat" },
  // When the design fills the back (ChairDesign.backPanel): a cane panel, a disc in a ring.
  { key: "backPanel", label: "מילוי הגב", definite: "מילוי הגב", parent: "seat" },
  { key: "cushion", label: "כרית" },
  { key: "skirt", label: "חצאית", parent: "seat" },
];

const LAMP: PartDef[] = [
  { key: "base", label: "בסיס" },
  { key: "shade", label: "אהיל", slots: slots("shade", ["outside", "חוץ"], ["inside", "פנים"]) },
  { key: "trim", label: "קנט" },
  { key: "fringe", label: "פרנזים" },
  { key: "bulb", label: "נורה" },
  { key: "finial", label: "קישוט עליון", definite: "הקישוט העליון" },
  // A wall lamp's arm, an arc's, a side arm, a tree lamp's arms to its heads.
  { key: "arm", label: "זרוע" },
];

const CANDLESTICK: PartDef[] = [
  { key: "frame", label: "גוף ורגל", definite: "הגוף והרגל" },
  { key: "arms", label: "זרועות", parent: "frame" },
  { key: "candles", label: "נרות" },
  { key: "guards", label: "מגן רוח", definite: "מגן הרוח" },
  { key: "drops", label: "טיפות" },
  { key: "shades", label: "אהילונים" },
];

const VASE: PartDef[] = [
  { key: "body", label: "גוף", slots: slots("body", ["outside", "חוץ"], ["inside", "פנים"]) },
  { key: "rim", label: "שפה" },
  // A jar's handles are its body's: the body's finish reaches them, an outside's stays on its wall.
  { key: "handles", label: "ידיות", parent: "body" },
];

/** A chandelier's parts depend on its style (DECIDE 27): only the tiered styles have a list of tiers;
 *  every style has its crystal (all its stones); pendants have globes and drums their drum, both
 *  under the shade, as the arm shades are. An absent style is the default one, "arms". */
function chandelierParts(style: string | undefined): PartDef[] {
  const s = style ?? "arms";
  const tiered = (TIERED_STYLES as readonly string[]).includes(s);
  return [
    { key: "frame", label: "מסגרת" },
    { key: "arms", label: "זרועות", parent: "frame" },
    { key: "candles", label: "נרות" },
    // The lights that are not candles: a sputnik's and a cascade's lamps, a pendant's Edison bulb,
    // the LED strip in a hoop.
    { key: "bulb", label: "נורה" },
    { key: "shade", label: "אהיל" },
    { key: "armShades", label: "אהילונים", parent: "shade" },
    ...(s === "drums" ? [{ key: "drum", label: "תוף", parent: "shade" }] : []),
    ...(s === "pendants" ? [{ key: "globes", label: "גלובוסים", parent: "shade" }] : []),
    // The floral hoop's greenery and blooms.
    ...(s === "floral" ? [{ key: "flowers", label: "פרחים" }] : []),
    ...(tiered ? [{ key: "tiers", label: "קומות", list: "tiers" as const }] : []),
    { key: "crystal", label: "קריסטל" },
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

/** Every part a chandelier of some style has. */
const EVERY_CHANDELIER_PART: PartDef[] = (["arms", "drums", "pendants", "floral"] as const).flatMap((s) => chandelierParts(s));
