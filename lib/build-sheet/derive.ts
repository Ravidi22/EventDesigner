// THE MANUFACTURING DRAWING'S DATA — a catalog row read as a list of things to MAKE (2026-12-05; the
// user: "it need to be exported for an נגר / רתך / מפעל… everything they need to create it, like an
// architect will produce"; then "the sizes should be on the shapes… like an IKEA product PDF with the
// actual products and sizes" — spec docs/superpowers/specs/2026-12-05-build-sheet-real-drawing-design.md).
//
// The geometry is the item's 3D BUILD (./solids.ts over `itemScene`) — the one the client sees, so a
// chair built by its category's recipe is its seat, legs and bent rings, not a block, and a row drawn
// in the item editor is its drawn shapes. Solids of the same part, kind and size are ONE PART with a
// quantity, lettered A, B, C… (a letter beside "400" is never read as one more size). What the build
// does not know — the stock, the finish by code, the joint, the hardware — is the build spec
// (./spec.ts); a part that says nothing gets a stock DERIVED from its material and size, and the sheet
// marks it "לאישור".
//
// Quantities are for ONE item. There is no price, cost or supplier anywhere in here (`check:costs`).
// Nothing the sheet prints uses the long dash (Ravid, 2026-12-05).
//
// PURE. Run: npm run check:build-sheet
import { isMaterial, MATERIAL_LABEL, type Material } from "@/lib/catalog/material";
import { resolveFinish, statedFinish } from "@/lib/catalog/finish";
import { MODEL_CATEGORIES, storedModel } from "@/lib/catalog/item-model";
import { finishedPart, modelGroups } from "@/lib/catalog/model-groups";
import { finishWords } from "@/lib/catalog/finish-edit";
import { formOf, partsOf, ROOT, type PartKey } from "@/lib/catalog/part-registry";
import { cleanForms, formWords, SECTION_LABEL, shellKeyOfPiece, type PartForm, type RodSection } from "@/lib/catalog/part-forms";
import { cleanArrange } from "@/lib/catalog/arrange";
import { cleanCustomStones, STONE_LABEL, strandWords, type ColourSequence, type StoneShape, type Strand } from "@/lib/catalog/stones";
import { colourName } from "@/lib/catalog/strand-edit";
import type { Product } from "@/lib/catalog/types";
import { symbolOf, type SymbolKind } from "@/lib/catalog/symbols";
import { itemScene } from "@/lib/scene/item-scene";
import { barStock } from "@/lib/scene/bar-line";
import { FLAT_THICKNESS } from "@/lib/scene/sweep";
import { NON_VISUAL_PART_KEYS } from "@/lib/scene/parity-keys";
import { radiusAt } from "@/lib/scene/part-forms";
import { endRadii } from "@/lib/scene/shell-copies";
import { STONE_LINK_MM } from "@/lib/scene/stone-parts";
import type { MaterialRef, Part } from "@/lib/scene/types";
import { resolveFootprint, sampledBounds } from "@/lib/studio/footprint";
import type { EdgeCurve, Point } from "@/lib/studio/hall";
import { asRectangle, cornerAngles, sidesOf, simplified, type Corner, type Side } from "./angles";
import { boundsOf, viewOf } from "./project";
import { flatOutline, grounded, solidsOf, type Solid, type V3 } from "./solids";
import { buildSpecOf, cleanBuildSpec, DEFAULT_TOLERANCE, type BuildSpec, type Hardware, type PartBuild } from "./spec";
import { stockDefaultOf, TRADE_LABEL, type Trade } from "./stock";

/** An outline the cutter reads: its sides and corners. */
export interface PartPiece {
  kind: "rect" | "circle" | "ellipse" | "polygon";
  aMm: number;
  bMm: number;
  outline: Point[];
  curves: (EdgeCurve | null)[];
  sides: Side[];
  corners: Corner[];
}

/** What a part card draws and measures, by how the part is made. */
export type PartCard =
  | { kind: "board"; l: number; w: number; t: number }
  | { kind: "block"; l: number; w: number; t: number }
  /** A long thin box: a beam, a rail, a square tube. `w × t` is its section, `l` its cut length. */
  | { kind: "bar"; l: number; w: number; t: number }
  /** `section`: a bent arm's own (the sweep's); absent = round. */
  | { kind: "rod"; dTop: number; dBottom: number; length: number; section?: RodSection }
  | { kind: "disc"; d: number; t: number }
  | { kind: "ring"; centreD: number; tubeD: number }
  /** `ends`: a SHELL's ⌀ at its bottom and its top (W18, read as the editor reads them — endRadii), so
   *  a bell reads "⌀400→⌀220"; absent on a turned part of no shell, and on a globe (its widest is its ⌀). */
  | { kind: "turned"; profile: { r: number; z: number }[]; widthD: number; height: number; ends?: { dBottom: number; dTop: number } }
  | { kind: "ball"; d: number }
  | { kind: "cut"; piece: PartPiece; t: number }
  | { kind: "panel"; piece: PartPiece; t: number; bendDeg: number }
  | { kind: "sheet"; piece: PartPiece }
  | { kind: "mass" };

export type PartKind = PartCard["kind"];

/** What the sheet calls a stone and a link, in place of their primitive's word. */
export const ROLE_LABEL: Record<NonNullable<BuildPart["role"]>, string> = { stone: "אבן", link: "חיבור" };

export const PART_KIND_LABEL: Record<PartKind, string> = {
  board: "לוח",
  block: "בלוק",
  bar: "קורה / פרופיל",
  rod: "מוט / צינור",
  disc: "דיסקית",
  ring: "טבעת כפופה",
  turned: "חלק מחרטה",
  ball: "כדור",
  cut: "חיתוך צורה",
  panel: "חזית",
  sheet: "יריעה",
  mass: "מסה אורגנית",
};

export interface BuildPart {
  /** The typed spec's key: "<piece>:<n>" (seat:1, frame:2) or "shape:<n>". */
  key: string;
  /** A, B, C… — the balloon on every drawing. */
  letter: string;
  name: string;
  kind: PartKind;
  card: PartCard;
  /** A strung piece's stone, or the link between two stones (ruling T9-d): named and stocked as what it
   *  is, never by its primitive ("חזית"). Absent = a part like any other. */
  role?: "stone" | "link";
  /** The part's form in words (`formWords`: "S · מרובע · 14 ← 8 מ״מ", "בלוסטר"); absent when it has none. */
  form?: string;
  qty: number;
  /** Its solids (indices into the sheet's `solids`), one per copy. */
  solids: number[];
  /** The lean of its first copy off upright (a splayed leg), degrees; 0 = upright or flat. */
  leanDeg: number;
  /** Where its first copy stands: its bottom and its top, mm from the floor. */
  zMm: number;
  topMm: number;
  material?: Material;
  materialWord: string;
  trade: Trade;
  tradeWord: string;
  stock: string;
  /** The stock was derived, not typed: the sheet says "לאישור". */
  stockIsDefault: boolean;
  how?: string;
  finish: string;
  finishCode?: string;
  colour?: string;
  joint?: string;
  note?: string;
}

/** One line of the cut list. */
export interface CutLine {
  group: "sheet" | "linear" | "piece" | "mass";
  stock: string;
  trade: Trade;
  tradeWord: string;
  /** The letters it feeds. */
  letters: string[];
  qty: number;
  /** m² of flat stock, or metres of linear stock — net, no waste. */
  amount?: number;
  unit?: "מ״ר" | "מ׳";
}

/** A dimension the overview draws between two copies of a part: centre to centre at their foot. */
export interface Spacing {
  view: "front" | "side";
  a: number;
  b: number;
  z: number;
  letter: string;
}

/** One line of the stones list (plan 2026-12-11-part-shapes-4-cut Task 9): the stones of one tier of one
 *  shape, size, colour (and a drawn stone's name and hang hole), counted off the BUILT parts' `stone`
 *  tags. `tier` null = the piece's own crystal (a candlestick's drops). */
export interface StoneLine {
  tier: number | null;
  shape: StoneShape;
  /** A drawn stone's name. */
  name?: string;
  sizeMm: number;
  colour?: string;
  /** The colour in words (ruling T9-e): the crystal tone's name ("ענבר"), else its place in the strand's
   *  colour sequence ("צבע 2") — never a bare code. Present whenever `colour` is. */
  colourName?: string;
  /** A drawn stone's hang hole. */
  hang?: "top" | "both";
  count: number;
}

/** The order the stones list is read in: tier by tier (the piece's own crystal last), then shape · size · colour. */
export function stoneOrder(a: Omit<StoneLine, "count">, b: Omit<StoneLine, "count">): number {
  const ta = a.tier ?? Infinity;
  const tb = b.tier ?? Infinity;
  if (ta !== tb) return ta < tb ? -1 : 1;
  return sameStoneOrder(a, b);
}

/** Shape (the picker's order, a drawn stone by its name) · size · colour · hang. */
function sameStoneOrder(a: Omit<StoneLine, "count" | "tier">, b: Omit<StoneLine, "count" | "tier">): number {
  const sa = STONE_KEYS.indexOf(a.shape);
  const sb = STONE_KEYS.indexOf(b.shape);
  if (sa !== sb) return sa - sb;
  if ((a.name ?? "") !== (b.name ?? "")) return (a.name ?? "") < (b.name ?? "") ? -1 : 1;
  if (a.sizeMm !== b.sizeMm) return a.sizeMm - b.sizeMm;
  if ((a.colour ?? "") !== (b.colour ?? "")) return (a.colour ?? "") < (b.colour ?? "") ? -1 : 1;
  return (a.hang ?? "") < (b.hang ?? "") ? -1 : (a.hang ?? "") > (b.hang ?? "") ? 1 : 0;
}
const STONE_KEYS = Object.keys(STONE_LABEL) as StoneShape[];

/** The total to order: the stones of every tier summed by shape, size, colour, name and hang hole. */
export function stoneTotals(lines: readonly StoneLine[]): Omit<StoneLine, "tier">[] {
  const out = new Map<string, Omit<StoneLine, "tier">>();
  for (const l of lines) {
    const k = [l.shape, l.name ?? "", l.sizeMm, l.colour ?? "", l.hang ?? ""].join("|");
    const t = out.get(k);
    if (t) t.count += l.count;
    else out.set(k, { shape: l.shape, ...(l.name ? { name: l.name } : {}), sizeMm: l.sizeMm, ...(l.colour ? { colour: l.colour } : {}), ...(l.colourName ? { colourName: l.colourName } : {}), ...(l.hang ? { hang: l.hang } : {}), count: l.count });
  }
  return [...out.values()].sort(sameStoneOrder);
}

/** A stone's colour in words (ruling T9-e): the crystal tone it is (strand-edit.ts `colourName`), else
 *  "צבע N" by its first place in `seq` (the strand's colour sequence), else "צבע". */
export function stoneColourName(hex: string, seq: ColourSequence | undefined): string {
  const named = colourName(hex);
  if (!named.includes("#")) return named;
  const i = seq && seq.kind !== "one" ? seq.colours.findIndex((c) => c.toLowerCase() === hex.toLowerCase()) : -1;
  return i >= 0 ? `צבע ${i + 1}` : "צבע";
}

/** A stone's hang hole in the workshop's words. */
export const STONE_HANG_LABEL: Record<"top" | "both", string> = { top: "למעלה", both: "שני קצוות" };

/** A stone in words: a drawn stone by its name, its size and its hang hole ("עלה 30 מ״מ · נקב: שני
 *  קצוות"), any other by its shape's word and size ("מתומן 14 מ״מ"). The size in an isolate. */
export function stoneWords(l: Pick<StoneLine, "shape" | "name" | "sizeMm" | "hang">): string {
  const word = l.shape === "custom" ? (l.name ?? STONE_LABEL.custom) : STONE_LABEL[l.shape];
  const size = `${word} ${num(String(l.sizeMm))} מ״מ`;
  return l.hang ? `${size} · נקב: ${STONE_HANG_LABEL[l.hang]}` : size;
}

export interface BuildSheet {
  name: string;
  code: string;
  revision: string;
  tolerance: string;
  notes: string;
  overall: { widthMm: number; depthMm: number; heightMm: number };
  solids: Solid[];
  parts: BuildPart[];
  /** Part letter by solid index. */
  letterOf: string[];
  /** The heights that matter, bottom-up (0 and the top included): the tops of the big flat parts. */
  levels: number[];
  spacings: Spacing[];
  /** The biggest flat part seen from above, when it is not the whole item: dimensioned on the plan. */
  topPart?: { letter: string; round: boolean; w: number; d: number; x: number; y: number };
  cut: CutLine[];
  hardware: Hardware[];
  assumptions: string[];
  shade?: string;
  /** The stones a strung piece is hung with, per tier (`StoneLine`, in `stoneOrder`); empty when it has none. */
  stones: StoneLine[];
  /** How they are strung (ruling T9-f): the strand in words (`strandWords`) and its colours ("לסירוגין
   *  ענבר / שקוף", each by `stoneColourName`), once for the piece. Absent with no stones. */
  strand?: { words: string; colours?: string };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r0 = (n: number) => Math.round(n);
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const letterAt = (i: number): string => (i < LETTERS.length ? LETTERS[i] : LETTERS[Math.floor(i / LETTERS.length) - 1] + LETTERS[i % LETTERS.length]);

/** An outline as the cutter reads it. */
function pieceOf(o: { outline: Point[]; edgeCurves?: (EdgeCurve | null | undefined)[] }, hint: "circle" | "ellipse" | "other" = "other"): PartPiece {
  const b = sampledBounds([o as never]);
  const simple = simplified(o.outline, o.edgeCurves);
  const outline = simple.outline.map((p) => ({ x: r1(p.x - b.cx), y: r1(p.y - b.cy) }));
  const curves = simple.curves.map((c) => (c ? { c1: { x: r1(c.c1.x - b.cx), y: r1(c.c1.y - b.cy) }, c2: { x: r1(c.c2.x - b.cx), y: r1(c.c2.y - b.cy) } } : null));
  if (hint === "circle") return { kind: "circle", aMm: r1(b.w), bMm: r1(b.w), outline, curves, sides: [], corners: [] };
  if (hint === "ellipse") return { kind: "ellipse", aMm: r1(b.w), bMm: r1(b.h), outline, curves, sides: [], corners: [] };
  const rect = asRectangle(simple.outline, simple.curves);
  if (rect) return { kind: "rect", aMm: r1(Math.max(rect.aMm, rect.bMm)), bMm: r1(Math.min(rect.aMm, rect.bMm)), outline, curves, sides: sidesOf(simple.outline), corners: cornerAngles(simple.outline) };
  return { kind: "polygon", aMm: r1(b.w), bMm: r1(b.h), outline, curves, sides: sidesOf(simple.outline, simple.curves), corners: cornerAngles(simple.outline, simple.curves) };
}

/** Is this outline a circle or an ellipse (the sampled points all on one)? */
function roundHint(outline: Point[]): "circle" | "ellipse" | "other" {
  if (outline.length < 12) return "other";
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const a = (Math.max(...xs) - Math.min(...xs)) / 2;
  const b = (Math.max(...ys) - Math.min(...ys)) / 2;
  if (a < 1 || b < 1) return "other";
  const off = outline.every((p) => Math.abs(((p.x - cx) / a) ** 2 + ((p.y - cy) / b) ** 2 - 1) < 0.04);
  if (!off) return "other";
  return Math.abs(a - b) < 1 ? "circle" : "ellipse";
}

/** A box by its three sizes: a board (thin and wide), a bar (long and thin), else a block. */
function boxCard(a: number, b: number, c: number): PartCard {
  const [l, w, t] = [a, b, c].map(r1).sort((p, q) => q - p);
  if (t <= 60 && w >= 3 * t) return { kind: "board", l, w, t };
  if (w <= 120 && l >= 4 * w) return { kind: "bar", l, w, t };
  return { kind: "block", l, w, t };
}

/** A strand's link as the workshop reads it, whatever its primitive: a pin or a wire STONE_LINK_MM
 *  thick and as long as it is built (a 1 mm link reads as a "disc" to `cardOf`). */
function linkCard(part: Part): PartCard {
  const length = part.shape === "cylinder" ? part.h : 0;
  return { kind: "rod", dTop: r1(2 * STONE_LINK_MM), dBottom: r1(2 * STONE_LINK_MM), length: r1(length) };
}

/** A shell lathe's ⌀ at its bottom and its top, mm — by the editor's own rule (endRadii: an end that
 *  turns in, a lip or a neck, reads the widest just inside it). An oval or box shade (`scaleY`) is read
 *  across its WIDTH, as a typed ⌀ sizes it (the shell pass scales both ways by it); its depth is that
 *  ⌀ × scaleY and is not printed (PR #55 review). */
function lathEnds(part: Extract<Part, { shape: "lathe" }>): { dBottom: number; dTop: number } {
  const zs = part.profile.map((p) => p.z + part.at.z);
  const z0 = Math.min(...zs);
  const h = Math.max(1e-6, Math.max(...zs) - z0);
  const ends = endRadii((t) => radiusAt(part, z0 + t * h));
  return { dBottom: r1(2 * ends.bottom), dTop: r1(2 * ends.top) };
}

/** What a primitive is to the workshop. */
function cardOf(part: Part): PartCard {
  switch (part.shape) {
    case "box":
      return boxCard(part.w, part.d, part.h);
    case "cylinder": {
      const d = 2 * Math.max(part.rTop, part.rBottom);
      if (part.h < d / 2) return { kind: "disc", d: r1(d), t: r1(part.h) };
      return { kind: "rod", dTop: r1(2 * part.rTop), dBottom: r1(2 * part.rBottom), length: r1(part.h) };
    }
    case "torus":
      return { kind: "ring", centreD: r1(2 * part.r), tubeD: r1(2 * part.tube) };
    case "lathe": {
      const maxR = Math.max(...part.profile.map((p) => p.r), 0);
      const z0 = Math.min(...part.profile.map((p) => p.z));
      const z1 = Math.max(...part.profile.map((p) => p.z));
      return { kind: "turned", profile: part.profile.map((p) => ({ r: r1(p.r), z: r1(p.z - z0) })), widthD: r1(2 * maxR), height: r1(z1 - z0) };
    }
    case "sphere":
      return { kind: "ball", d: r1(2 * part.r) };
    case "extrude": {
      const loop = flatOutline(part.outline);
      const piece = pieceOf(part.outline, roundHint(loop));
      // A drawn rectangle stood up is a board, a bar or a block like any box.
      if (piece.kind === "rect" && !(part.holes?.length)) return boxCard(piece.aMm, piece.bMm, part.h);
      return { kind: "cut", piece, t: r1(part.h) };
    }
    case "panel": {
      const o = part.face[0];
      return o ? { kind: "panel", piece: { ...pieceOf(o, roundHint(flatOutline(o))), aMm: r1(part.widthMm), bMm: r1(part.faceHeightMm) }, t: r1(part.thicknessMm), bendDeg: r1(part.bendDeg) } : { kind: "mass" };
    }
    case "plane":
      return { kind: "sheet", piece: pieceOf(part.outline, roundHint(flatOutline(part.outline))) };
    case "sweep": {
      // A bent arm is a rod cut to its developed length: the line's own, start thickness to end.
      let length = 0;
      for (let i = 1; i < part.path.length; i++) length += Math.hypot(part.path[i].x - part.path[i - 1].x, part.path[i].y - part.path[i - 1].y, part.path[i].z - part.path[i - 1].z);
      return { kind: "rod", dTop: r1(2 * part.r[1]), dBottom: r1(2 * part.r[0]), length: r1(length), ...(part.section !== "round" ? { section: part.section } : {}) };
    }
    case "tube": {
      // A measured chair's rod (lib/scene/chairs.ts), the same: its thickness where it starts and ends.
      if (part.closed) return { kind: "mass" };
      let length = 0;
      for (let i = 1; i < part.points.length; i++) length += Math.hypot(part.points[i].x - part.points[i - 1].x, part.points[i].y - part.points[i - 1].y, part.points[i].z - part.points[i - 1].z);
      const thick = (i: number) => r1(2 * (part.radii?.[i] ?? part.r));
      return { kind: "rod", dTop: thick(part.points.length - 1), dBottom: thick(0), length: r1(length) };
    }
    case "sheet": {
      // A bent or tapered bar drawn as a skin (lib/scene/bar-line.ts); any other skin is cloth.
      const bar = barStock(part);
      return bar ? { kind: "bar", l: r1(bar.l), w: r1(bar.w), t: r1(bar.t) } : { kind: "mass" };
    }
    default:
      return { kind: "mass" };
  }
}

/** The size of a part in one line a cutter reads: "⌀28 → ⌀22 × 400". Numbers left to right inside
 *  Hebrew (LRI…PDI). */
const LRI = "⁦";
const PDI = "⁩";
const num = (t: string) => LRI + t + PDI;

/** What a rod's SECTION changes on the sheet, in ONE table (R16). `d` is the card's dTop / dBottom, which
 *  is 2r for every section (lib/scene/sweep.ts): a round rod's diameter, a square rod's SIDE, a flat
 *  rod's WIDTH (its thickness FLAT_THICKNESS × r — 0.3 of that), a rope's or an ornate rod's envelope.
 *  `lead` is the Hebrew qualifier that stands before the figure, `fig` the figure itself, `stock` the
 *  workshop's word for the stock, `stockFig` its figure. */
const ROD_WORDS: Record<RodSection, { lead: string; fig: (d: number) => string; stock: string; stockFig: (d: number) => string }> = {
  round: { lead: "", fig: (d) => `⌀${d}`, stock: "מוט עגול", stockFig: (d) => `⌀${d}` },
  square: { lead: "צלע", fig: (d) => `${d}`, stock: "מוט מרובע", stockFig: (d) => num(`${d}×${d}`) },
  flat: { lead: "", fig: (d) => `${d}×${r1(FLAT_THICKNESS * d / 2)}`, stock: "פס שטוח", stockFig: (d) => num(`${d}×${r1(FLAT_THICKNESS * d / 2)}`) },
  rope: { lead: "", fig: (d) => `⌀${d}`, stock: "מוט חבל", stockFig: (d) => `⌀${d}` },
  ornate: { lead: "", fig: (d) => `⌀${d}`, stock: "מוט מעוטר", stockFig: (d) => `⌀${d}` },
};

/** A rod's figure at one end, as the drawing labels it: "⌀10", "צלע 14", "10×3". */
export function rodLabel(section: RodSection | undefined, d: number): string {
  const w = ROD_WORDS[section ?? "round"];
  return w.lead ? `${w.lead} ${w.fig(d)}` : w.fig(d);
}

export function cardWords(c: PartCard): string {
  switch (c.kind) {
    case "board":
    case "block":
      return num(`${c.l} × ${c.w} × ${c.t}`);
    case "bar":
      return `${num(`${c.w}×${c.t}`)}, אורך ${num(String(c.l))}`;
    case "rod": {
      // The section's word and qualifier stand outside the isolate; the figures (a taper: start→end) inside.
      const w = ROD_WORDS[c.section ?? "round"];
      const fig = c.dTop === c.dBottom ? w.fig(c.dTop) : `${w.fig(c.dBottom)}→${w.fig(c.dTop)}`;
      const size = num(`${fig} × ${c.length}`);
      const words = [c.section ? SECTION_LABEL[c.section] : "", w.lead].filter(Boolean);
      return words.length ? `${words.join(" ")} ${size}` : size;
    }
    case "disc":
      return num(`⌀${c.d} × ${c.t}`);
    case "ring":
      return `${num(`⌀${c.centreD}`)} בציר, צינור ${num(`⌀${c.tubeD}`)}`;
    case "turned":
      // A shell that is not one ⌀ top to bottom: its foot's → its top's, as a tapered rod reads.
      return c.ends && c.ends.dBottom !== c.ends.dTop ? num(`⌀${c.ends.dBottom}→⌀${c.ends.dTop} × ${c.height}`) : num(`⌀${c.widthD} × ${c.height}`);
    case "ball":
      return num(`⌀${c.d}`);
    case "cut":
    case "panel":
      return num(`${c.piece.kind === "circle" ? `⌀${c.piece.aMm}` : `${c.piece.aMm} × ${c.piece.bMm}`} × ${c.t}`);
    case "sheet":
      return num(c.piece.kind === "circle" ? `⌀${c.piece.aMm}` : `${c.piece.aMm} × ${c.piece.bMm}`);
    case "mass":
      return "";
  }
}

/** What an organic mass is, in the florist's and the seamstress's words. */
const MASS_NAME: Partial<Record<Part["shape"], string>> = {
  bloom: "ראשי פרחים",
  blob: "מסת עלווה",
  frond: "עלים",
  leaves: "עלווה",
  drape: "בד נופל",
  ribbon: "רצועת בד",
  sheet: "יריעת בד",
};

/** Two primitives are the same part when they are the same piece, kind and size. */
export function signatureOf(s: Solid): string {
  const p = s.part;
  if (s.organic) return `${s.piece ?? "-"}|${p.shape}|${p.shape === "bloom" ? p.form : ""}`;
  // The keys that are never geometry (lib/scene/parity-keys.ts NON_VISUAL_PART_KEYS: run, asBuilt, tie,
  // stackR…) stay out too: every arm of a chandelier would be its own part by its `run`.
  const omit = new Set(["at", "rotDeg", "material", "segments", "seed", "piece", "phiStartDeg", "relief", ...NON_VISUAL_PART_KEYS]);
  const norm = (x: unknown): unknown => {
    if (typeof x === "number") return Math.round(x * 2) / 2;
    // A drawn outline is in the body's frame: compare it centred on its own box.
    if (x && typeof x === "object" && Array.isArray((x as { outline?: unknown }).outline)) {
      const o = x as { outline: Point[]; edgeCurves?: unknown };
      const xs = o.outline.map((p) => p.x);
      const ys = o.outline.map((p) => p.y);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const shift = (p: Point) => ({ x: p.x - cx, y: p.y - cy });
      const curves = Array.isArray(o.edgeCurves) ? (o.edgeCurves as (EdgeCurve | null)[]).map((c) => (c ? { c1: shift(c.c1), c2: shift(c.c2) } : null)) : undefined;
      return norm({ centred: o.outline.map(shift), curves });
    }
    if (Array.isArray(x)) return x.map(norm);
    if (x && typeof x === "object") return Object.fromEntries(Object.entries(x as Record<string, unknown>).filter(([k]) => !omit.has(k)).map(([k, v]) => [k, norm(v)]));
    return x;
  };
  // A sweep's path has its plan bearing baked into x and y (it has no `rotDeg`), so six identical arms
  // would never group: sign it by what a turn or a mirror on the plan leaves alone.
  if (p.shape === "sweep") return `${s.piece ?? "-"}|${JSON.stringify(norm({ ...p, path: undefined, profile: sweepProfile(p.path) }))}`;
  if (p.shape === "tube" && !p.closed) return `${s.piece ?? "-"}|${JSON.stringify(norm({ ...p, points: undefined, profile: sweepProfile(p.points) }))}`;
  // A bar drawn as a skin: by its stock, so a pair made left and right is one part ×2.
  if (p.shape === "sheet") return `${s.piece ?? "-"}|bar|${JSON.stringify(norm(barStock(p)))}`;
  return `${s.piece ?? "-"}|${JSON.stringify(norm(p))}`;
}

/** A sweep's line as the workshop bends it: each point's distance along its chord (start to end on the
 *  plan) and height above the start, and its distance off the chord with the first bend taken as positive
 *  — unchanged by turning the arm on the plan or mirroring it. */
function sweepProfile(path: { x: number; y: number; z: number }[]): { along: number; up: number; off: number }[] {
  const a = path[0];
  const b = path[path.length - 1];
  const cx = b.x - a.x;
  const cy = b.y - a.y;
  const cl = Math.hypot(cx, cy);
  const pts = path.map((q) => {
    const dx = q.x - a.x;
    const dy = q.y - a.y;
    // A chord with no run on the plan (a vertical arm): the plan distance from the start, unsigned.
    return cl > 1e-6 ? { along: (dx * cx + dy * cy) / cl, up: q.z - a.z, off: (dx * cy - dy * cx) / cl } : { along: Math.hypot(dx, dy), up: q.z - a.z, off: 0 };
  });
  const first = pts.find((q) => Math.abs(q.off) > 0.5);
  const flip = first && first.off < 0 ? -1 : 1;
  // Zero off the chord is zero whichever way it is signed (not -0 in the JSON).
  return pts.map((q) => ({ along: q.along, up: q.up, off: q.off * flip + 0 }));
}

/** The material a 3D look plainly is, when the finish says nothing. */
function materialOfLook(m: MaterialRef): Material | undefined {
  if (m.kind === "metal") return "metal";
  if (m.kind === "crystal") return "crystal";
  if (m.kind === "glass") return "glass-clear";
  if (m.texture === "marble") return "marble";
  if (m.texture === "wood" || m.texture === "timber") return "wood";
  return undefined;
}

/** The workshop's stock for a part, derived from its material and its size. */
function derivedStock(card: PartCard, material: string): string {
  // No material yet: the size alone ("מוט עגול ⌀28"), the assumption list asks for it.
  const materialWord = material ? material : "";
  const tidy = (t: string) => t.replace(/\s+/g, " ").replace(" ,", ",").trim();
  return tidy(stockWords(card, materialWord));
}
export function stockWords(card: PartCard, materialWord: string): string {
  switch (card.kind) {
    case "board":
      return `לוח ${materialWord} ${card.t} מ״מ`;
    case "block":
      return `בלוק ${materialWord}`;
    case "bar":
      return `פרופיל ${materialWord} ${card.w}×${card.t}`;
    case "rod": {
      const w = ROD_WORDS[card.section ?? "round"];
      return `${w.stock} ${materialWord} ${w.stockFig(Math.max(card.dTop, card.dBottom))}`;
    }
    case "disc":
      return `לוח ${materialWord} ${card.t} מ״מ, חיתוך עגול`;
    case "ring":
      return `צינור ${materialWord} ⌀${card.tubeD}, כיפוף`;
    case "turned":
      return `${materialWord}, חריטה`;
    case "ball":
      return `כדור ${materialWord} ⌀${card.d}`;
    case "cut":
    case "panel":
      return card.t <= 60 ? `לוח ${materialWord} ${card.t} מ״מ` : `גוש ${materialWord}, גובה ${card.t}`;
    case "sheet":
      return materialWord || "יריעה";
    case "mass":
      return "";
  }
}

/** The lean of a part off upright: a box's or a cylinder's tilt, a ring's. */
const leanOf = (p: Part): number => ("tiltDeg" in p && p.tiltDeg ? Math.abs(p.tiltDeg) : 0);

export interface BuildOptions {
  /** The shade the colours are read from — a variant id. Absent = the first live shade. */
  shadeId?: string;
  /** A spec not yet saved (the dialog's draft) — read in place of the row's own. */
  spec?: BuildSpec;
}

const CLOTHS = new Set<Material>(["velvet", "linen", "leather", "paper"]);

/** The whole sheet's data for one catalog row. */
export function buildSheetOf(product: Product, options: BuildOptions = {}): BuildSheet {
  const a = product.appearance;
  const spec: BuildSpec = options.spec ?? buildSpecOf(a);
  const live = product.variants.filter((v) => !v.archived);
  const shade = live.find((v) => v.id === options.shadeId) ?? live[0];
  const kind: SymbolKind | undefined = symbolOf(product, resolveFootprint(product)) ?? undefined;
  const style = a?.symbolStyle;
  // A part's name; a face of it (a shade's `shade.outside`, a body's `body.inside` — a slot) its part's,
  // and "אהיל · פנים" where both its faces are on the sheet.
  const labels = new Map<string, string>();
  const faceLabels = new Map<string, string>();
  for (const p of partsOf(kind, style)) {
    labels.set(p.key, p.label);
    for (const s of p.slots ?? []) {
      labels.set(s.key, p.label);
      faceLabels.set(s.key, `${p.label} · ${s.label}`);
    }
  }
  // A design made of parts (lib/catalog/item-model.ts): its own parts, by the names the editor lists them
  // under, each in the material it is made of.
  const model = MODEL_CATEGORIES.has(product.category) ? storedModel(a) : undefined;
  const madeOf = new Map<string, Material>();
  for (const g of model ? modelGroups(model, product.category) : []) {
    labels.set(g.key, g.label);
    const m = finishedPart(g.lead, g, statedFinish(a, g.key, shade?.id)).material;
    if (m) madeOf.set(g.key, m);
  }
  const custom = cleanCustomStones(a?.stones) ?? [];
  const forms = cleanForms(kind, a?.forms, custom);

  const solids = grounded(solidsOf(itemScene(product, shade?.id).scene));

  // The item's own material and colour — what a part with nothing of its own is.
  const rootFinish = resolveFinish(a, kind, ROOT, shade?.id, style);
  const itemMaterial: Material | undefined = (isMaterial(rootFinish.material) ? rootFinish.material : undefined) ?? (isMaterial(a?.material) ? (a!.material as Material) : undefined);
  const itemColour = shade?.swatch ?? rootFinish.colour ?? a?.style?.fill;

  // A strung piece's stones and the links between them (ruling T9-d): a stone is one part per shape · size
  // (· name · hang hole) whatever its tier or colour, so the parts list adds up to the stones page; a link
  // is a part the build TAGGED a link (Part.link, ruling T9-b: never found by its geometry), one part per
  // length across the tiers.
  const isLink = (s: Solid) => s.part.link === true && !s.part.stone;
  const groupOf = (s: Solid): string => {
    const t = s.part.stone;
    if (t) return `stone|${t.shape}|${t.name ?? ""}|${t.sizeMm}|${t.hang ?? ""}`;
    return isLink(s) ? `link|${signatureOf({ ...s, piece: undefined })}` : signatureOf(s);
  };

  // Group the solids into parts, in build order.
  const groups: { sig: string; solids: number[] }[] = [];
  const bySig = new Map<string, number>();
  solids.forEach((s, i) => {
    const sig = groupOf(s);
    const at = bySig.get(sig);
    if (at === undefined) {
      bySig.set(sig, groups.length);
      groups.push({ sig, solids: [i] });
    } else groups[at].solids.push(i);
  });
  // Made parts first, the organic mass after them.
  // (A lumped k9 stone is made — bought — not a mass.)
  const massy = (s: Solid) => s.organic && !s.part.stone;
  groups.sort((p, q) => Number(massy(solids[p.solids[0]])) - Number(massy(solids[q.solids[0]])));

  // סידור (plan 2026-12-16 part shapes 6, Task 9): a group of ONE level's arms, on a part laid in two or
  // more, is that level's ("זרועות · קומה 2"), numbered from the bottom by order (L10); its form is the
  // level's own where it has one. Arms of several levels built alike stay one part, unnumbered.
  const arranged = cleanArrange(kind, style, a?.arrange, custom, a);
  const levelOfGroup = (g: { solids: number[] }): { no: number; form?: PartForm } | null => {
    const piece = solids[g.solids[0]].piece;
    const list = piece ? arranged?.[piece]?.levels : undefined;
    if (!list?.length) return null;
    const ids = new Set(g.solids.map((i) => {
      const run = solids[i].part.run;
      const c = run ? run.indexOf(":") : -1;
      return c > 0 ? run!.slice(0, c) : null;
    }));
    const id = ids.size === 1 ? [...ids][0] : null;
    const j = id === null ? -1 : list.findIndex((l) => l.id === id);
    if (j < 0) return null;
    return { no: list.length > 1 ? j + 1 : 0, ...(list[j].form ? { form: list[j].form } : {}) };
  };
  const assumptions: string[] = [];
  const perPiece = new Map<string, number>();
  const pieceGroups = new Map<string, number>();
  for (const g of groups) {
    const k = solids[g.solids[0]].piece ?? "shape";
    pieceGroups.set(k, (pieceGroups.get(k) ?? 0) + 1);
  }
  const facesOf = new Map<string, number>();
  for (const k of pieceGroups.keys()) if (faceLabels.has(k)) facesOf.set(k.split(".")[0], (facesOf.get(k.split(".")[0]) ?? 0) + 1);
  const labelOf = (piece: string) => ((facesOf.get(piece.split(".")[0]) ?? 0) > 1 ? faceLabels.get(piece) : undefined) ?? labels.get(piece);
  const letterOf: string[] = [];
  const parts: BuildPart[] = groups.map((g, gi) => {
    const first = solids[g.solids[0]];
    const pieceKey = first.piece ?? "shape";
    const n = (perPiece.get(pieceKey) ?? 0) + 1;
    perPiece.set(pieceKey, n);
    const key = `${pieceKey}:${n}`;
    const letter = letterAt(gi);
    for (const i of g.solids) letterOf[i] = letter;
    const tag = first.part.stone;
    const role: BuildPart["role"] = tag ? "stone" : isLink(first) ? "link" : undefined;
    // A shell's piece is read by its shell key (a lamp's `shade.outside` / `shade.inside` are its `shade`):
    // its form in words (W18), and a turned card its ⌀ at each end — a globe's widest is its ⌀ alone.
    const shellKey = first.piece ? shellKeyOfPiece(first.piece) : undefined;
    const shell = shellKey && formOf(kind, shellKey) === "shell" ? shellKey : undefined;
    // A vessel's outside IS its body (plan 2026-12-16 part shapes 7, G12): its form is the body's, and the
    // workshop is told its wall.
    const vessel = first.part.vesselAsBuilt;
    const formKey = shell ?? (vessel ? "body" : first.piece);
    const plain = cardOf(first.part);
    const built: PartCard = shell && shell !== "globes" && plain.kind === "turned" && first.part.shape === "lathe" ? { ...plain, ends: lathEnds(first.part) } : plain;
    // A k9 is a lumped ball: the workshop reads it as a ball of its size. A link is a pin or a wire
    // whatever its primitive reads as (a 1 mm link is a "disc"): a rod of its thickness and length.
    const card: PartCard = tag && built.kind === "mass" ? { kind: "ball", d: tag.sizeMm } : role === "link" ? linkCard(first.part) : built;
    const kindWord = PART_KIND_LABEL[card.kind];
    const label = first.piece ? labelOf(first.piece) : undefined;
    // A design's cloth wall is a sheet round its wires, not a thing turned on a lathe.
    const made = first.piece ? madeOf.get(first.piece) : undefined;
    const clothWall = !!made && card.kind === "turned" && CLOTHS.has(made);
    const own = clothWall ? "יריעה" : card.kind === "mass" ? MASS_NAME[first.part.shape] ?? kindWord : kindWord;
    const lv = tag || role ? null : levelOfGroup(g);
    const baseName = tag ? `${ROLE_LABEL.stone} · ${stoneWords(tag)}` : role === "link" ? "חוליית חיבור בין אבנים" : label ? ((pieceGroups.get(pieceKey) ?? 1) > 1 ? `${label}, ${own}` : label) : own;
    const name = lv?.no ? `${baseName} · קומה ${lv.no}` : baseName;
    const typed: PartBuild = spec.parts?.[key] ?? {};
    const shapeText = tag ? "הכמות לפי קומה וצבע: בעמוד האבנים" : role ? null : formKey ? formWords(kind, formKey as PartKey, lv?.form ?? forms?.[formKey], { sheet: true, custom }) : null;
    const formText = vessel ? [shapeText, `דופן ${r1(vessel.wallMm)} מ״מ`].filter(Boolean).join(" · ") : shapeText;

    const finish = first.piece && role !== "link" ? resolveFinish(a, kind, first.piece as PartKey, shade?.id, style) : {};
    // A link is a metal pin or wire (its stock "לאישור"), never the crystal its piece is finished in.
    const material: Material | undefined = role === "link" ? "metal" : (isMaterial(finish.material) ? finish.material : undefined) ?? made ?? materialOfLook(first.material) ?? itemMaterial;
    const materialWord = material ? MATERIAL_LABEL[material] : "לא הוגדר";
    const def = stockDefaultOf(material);
    // A stone is bought as it is; a link is a pin or a wire of its thickness, the workshop's to confirm.
    const roleStock = tag ? `אבן מוכנה: ${stoneWords(tag)}` : role === "link" ? `פין או חוט חיבור ⌀${r1(2 * STONE_LINK_MM)}` : undefined;
    const cloth = clothWall && material ? `יריעת ${MATERIAL_LABEL[material]}` : undefined;
    const stock = typed.stock ?? roleStock ?? cloth ?? (card.kind === "mass" ? "" : derivedStock(card, material ? MATERIAL_LABEL[material] : ""));
    const stockIsDefault = !typed.stock && card.kind !== "mass" && !tag;
    const colour = finish.colour ?? first.material.colour ?? itemColour;
    const finishText = [Object.keys(finish).length ? finishWords(finish) : "", typed.finishCode ?? ""].filter(Boolean).join(" · ");
    if (tag) {
      // A bought stone asks nothing of the workshop.
    } else if (card.kind !== "mass" && !material) assumptions.push(`חלק ${letter} (${name}): לא הוגדר חומר. יש להגדיר לפני ייצור.`);
    else if (stockIsDefault && material) assumptions.push(`חלק ${letter}: חומר הגלם נגזר מהחומר והמידה (${stock}). לאשר מול הסדנה.`);
    return {
      key,
      letter,
      name,
      kind: card.kind,
      card,
      ...(role ? { role } : {}),
      ...(formText ? { form: formText } : {}),
      qty: g.solids.length,
      solids: g.solids,
      leanDeg: r1(leanOf(first.part)),
      zMm: r0(first.box.min.z),
      topMm: r0(first.box.max.z),
      ...(material ? { material } : {}),
      materialWord,
      trade: def.trade,
      tradeWord: TRADE_LABEL[def.trade],
      stock,
      stockIsDefault,
      ...(def.how && card.kind !== "mass" && !tag ? { how: def.how } : {}),
      finish: finishText,
      ...(typed.finishCode ? { finishCode: typed.finishCode } : {}),
      ...(colour ? { colour } : {}),
      ...(typed.joint ? { joint: typed.joint } : {}),
      ...(typed.note ? { note: typed.note } : {}),
    };
  });

  // The item's box.
  let W = 0, D = 0, H = 0;
  for (const s of solids) {
    W = Math.max(W, 2 * Math.abs(s.box.min.x), 2 * Math.abs(s.box.max.x));
    D = Math.max(D, 2 * Math.abs(s.box.min.y), 2 * Math.abs(s.box.max.y));
    H = Math.max(H, s.box.max.z);
  }
  if (!solids.length) {
    W = product.dimensions.widthMm ?? 0;
    D = product.dimensions.depthMm ?? product.dimensions.widthMm ?? 0;
    H = product.dimensions.heightMm ?? 0;
    assumptions.unshift("לפריט אין גוף בתלת־ממד, ולכן אין שרטוט. יש להוסיף לו צורות בעורך הפריט.");
  }

  // The heights that matter: the tops of the big flat things (a seat, a tabletop, a shelf).
  const topArea = (i: number) => {
    const sil = viewOf("top", solids, { only: [i] });
    const b = boundsOf(sil);
    return (b.maxX - b.minX) * (b.maxY - b.minY);
  };
  const levelSet = new Set<number>([0, r0(H)]);
  let biggest: { i: number; area: number } | null = null;
  solids.forEach((s, i) => {
    if (s.organic) return;
    const h = s.box.max.z - s.box.min.z;
    const ar = topArea(i);
    if (ar >= 0.15 * W * D && h <= 0.25 * H) {
      levelSet.add(r0(s.box.max.z));
      // Dimensioned on the plan only when nothing stands over it (a shelf under a top is not seen). A rod
      // hides nothing: a seat shows through the hoop of its back.
      const seen = !solids.some((o, j) => j !== i && !o.organic && cardOf(o.part).kind !== "rod" && o.box.max.z > s.box.max.z + 1 && o.box.min.x < s.box.max.x && o.box.max.x > s.box.min.x && o.box.min.y < s.box.max.y && o.box.max.y > s.box.min.y);
      if (seen && (!biggest || ar > biggest.area)) biggest = { i, area: ar };
    }
  });
  const levels = [...levelSet].sort((p, q) => p - q).filter((z, i, all) => i === 0 || z - all[i - 1] > 15);

  // The biggest flat part on the plan, when it is smaller than the whole item.
  let topPart: BuildSheet["topPart"];
  const big = biggest as { i: number; area: number } | null;
  if (big) {
    const s = solids[big.i];
    const w = s.box.max.x - s.box.min.x;
    const d = s.box.max.y - s.box.min.y;
    const c = cardOf(s.part);
    const round = c.kind === "disc" || (c.kind === "cut" && c.piece.kind === "circle") || (c.kind === "turned");
    if (w < W - 5 || d < D - 5) topPart = { letter: letterOf[big.i], round, w: r0(w), d: r0(d), x: (s.box.min.x + s.box.max.x) / 2, y: (s.box.min.y + s.box.max.y) / 2 };
  }

  // How far apart the copies of a part stand (legs): the outermost two, centre to centre, at their foot.
  const spacings: Spacing[] = [];
  for (const p of parts) {
    if (p.qty < 2 || p.kind === "mass" || spacings.length >= 2) continue;
    const cs = p.solids.map((i) => solids[i]).map((s) => ({ x: (s.box.min.x + s.box.max.x) / 2, y: (s.box.min.y + s.box.max.y) / 2, z: s.box.min.z }));
    const xs = cs.map((c) => c.x);
    const ys = cs.map((c) => c.y);
    const z = Math.min(...cs.map((c) => c.z));
    if (Math.max(...xs) - Math.min(...xs) > 20) spacings.push({ view: "front", a: Math.min(...xs), b: Math.max(...xs), z, letter: p.letter });
    if (Math.max(...ys) - Math.min(...ys) > 20) spacings.push({ view: "side", a: Math.min(...ys), b: Math.max(...ys), z, letter: p.letter });
  }

  // The cut list.
  const cut = new Map<string, CutLine>();
  for (const p of parts) {
    const c = p.card;
    const group: CutLine["group"] = p.role === "stone" ? "piece" : c.kind === "mass" ? "mass" : c.kind === "board" || c.kind === "cut" || c.kind === "panel" || c.kind === "sheet" || c.kind === "disc" ? "sheet" : c.kind === "rod" || c.kind === "ring" || c.kind === "bar" ? "linear" : "piece";
    const stockWord = c.kind === "mass" ? p.name : p.stock;
    const k = `${group}|${stockWord}|${group === "piece" ? p.letter : ""}`;
    const line = cut.get(k) ?? { group, stock: stockWord, trade: p.trade, tradeWord: p.tradeWord, letters: [], qty: 0 };
    line.letters.push(p.letter);
    line.qty += p.qty;
    let amount: number | undefined;
    if (p.role === "stone") amount = undefined;
    else if (c.kind === "board") amount = (c.l * c.w) / 1e6;
    else if (c.kind === "cut" || c.kind === "panel" || c.kind === "sheet") amount = (Math.abs(polyArea(c.piece.outline)) || c.piece.aMm * c.piece.bMm) / 1e6;
    else if (c.kind === "disc") amount = (Math.PI * (c.d / 2) ** 2) / 1e6;
    else if (c.kind === "rod") amount = c.length / 1000;
    else if (c.kind === "bar") amount = c.l / 1000;
    else if (c.kind === "ring") amount = (Math.PI * c.centreD) / 1000;
    if (amount !== undefined) {
      line.amount = Math.round(((line.amount ?? 0) + amount * p.qty) * 1000) / 1000;
      line.unit = group === "sheet" ? "מ״ר" : "מ׳";
    }
    cut.set(k, line);
  }
  const ORDER: CutLine["group"][] = ["sheet", "linear", "piece", "mass"];

  // The strand the stones are hung on (the part that takes one: a chandelier's crystal, a candlestick's drops).
  const strung: Strand | undefined = Object.values(forms ?? {}).find((f) => f.strand)?.strand;
  // The stones: every solid the build tagged a stone (one per stone, per instance), counted.
  const stoneLines = new Map<string, StoneLine>();
  for (const s of solids) {
    const t = s.part.stone;
    if (!t) continue;
    const line: StoneLine = { tier: t.tier ?? null, shape: t.shape, ...(t.name ? { name: t.name } : {}), sizeMm: t.sizeMm, ...(t.colour ? { colour: t.colour, colourName: stoneColourName(t.colour, strung?.colours) } : {}), ...(t.hang ? { hang: t.hang } : {}), count: 0 };
    const k = [line.tier ?? "-", line.shape, line.name ?? "", line.sizeMm, line.colour ?? "", line.hang ?? ""].join("|");
    const known = stoneLines.get(k);
    if (known) known.count++;
    else stoneLines.set(k, { ...line, count: 1 });
  }
  const cutLines = [...cut.values()].sort((p, q) => ORDER.indexOf(p.group) - ORDER.indexOf(q.group));

  return {
    name: product.name,
    code: spec.code ?? product.id.slice(0, 8).toUpperCase(),
    revision: spec.revision ?? "A",
    tolerance: spec.tolerance ?? DEFAULT_TOLERANCE,
    notes: spec.notes ?? "",
    overall: { widthMm: r0(W), depthMm: r0(D), heightMm: r0(H) },
    solids,
    parts,
    letterOf,
    levels,
    spacings,
    ...(topPart ? { topPart } : {}),
    cut: cutLines,
    hardware: cleanBuildSpec(spec)?.hardware ?? [],
    assumptions,
    ...(shade ? { shade: shade.name } : {}),
    stones: [...stoneLines.values()].sort(stoneOrder),
    ...(stoneLines.size && strung ? { strand: strandLine(strung, custom) } : {}),
  };
}

/** The strand in words for the stones page: `strandWords`, and its colour sequence by name. */
function strandLine(s: Strand, custom: Parameters<typeof strandWords>[1]): NonNullable<BuildSheet["strand"]> {
  const c = s.colours;
  if (!c || c.kind === "one") return { words: strandWords(s, custom) };
  const how = c.kind === "alternate" ? "לסירוגין" : c.kind === "bands" ? "פסים" : "ערבוב";
  return { words: strandWords(s, custom), colours: `${how} ${c.colours.map((h) => stoneColourName(h, c)).join(" / ")}` };
}

function polyArea(pts: Point[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    s += p.x * q.y - q.x * p.y;
  }
  return s / 2;
}

/** The exploded view's offsets: every PART pushed out from the item's middle, its copies together
 *  (four legs keep their places, an X made of ten blocks stays an X), the vertical spread more than
 *  the plan's, so a seat lifts off its legs as on an assembly sheet. */
export function explodedOffsets(sheet: BuildSheet, factor = 0.45): (V3 | undefined)[] {
  const { widthMm: W, depthMm: D, heightMm: H } = sheet.overall;
  const out: (V3 | undefined)[] = sheet.solids.map(() => undefined);
  for (const part of sheet.parts) {
    if (part.kind === "mass") continue;
    const ss = part.solids.map((i) => sheet.solids[i]);
    const c = {
      x: ss.reduce((t, s) => t + (s.box.min.x + s.box.max.x) / 2, 0) / ss.length,
      y: ss.reduce((t, s) => t + (s.box.min.y + s.box.max.y) / 2, 0) / ss.length,
      z: ss.reduce((t, s) => t + (s.box.min.z + s.box.max.z) / 2, 0) / ss.length,
    };
    const o = { x: c.x * factor, y: c.y * factor, z: (c.z - H / 2) * factor * 1.6 };
    // A part standing in the middle of the plan still moves a little aside, so it is not hidden.
    if (W && D && Math.abs(c.x) < 0.05 * W && Math.abs(c.y) < 0.05 * D && Math.abs(o.z) < 0.05 * H) o.z += 0.08 * H;
    for (const i of part.solids) out[i] = o;
  }
  return out;
}
