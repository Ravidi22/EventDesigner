// THE MANUFACTURING DRAWING'S DATA — a catalog row read as a list of things to MAKE (2026-12-05; the
// user: "it need to be exported for an נגר / רתך / מפעל, they need to have angles, sizes, material and
// more… everything they need to create it, like an architect will produce").
//
// Everything geometric is DERIVED from the element model (lib/element — the one reader every drawing
// shares): each part's real outline, its height and its z, the copies a repeat lays, a panel's face and
// thickness, a turned part's profile in millimetres, every side's length and every corner's angle. What
// the model does not know — the stock, the finish by code, the joint — is the build spec (./spec.ts);
// a part that says nothing is built from its material's default (./stock.ts) and the line says so.
//
// Quantities are for ONE item. There is no price, cost or supplier anywhere in here (`check:costs`).
//
// PURE. Run: npm run check:build-sheet
import { isMaterial, MATERIAL_LABEL, type Material } from "@/lib/catalog/material";
import { cleanFinish, type Finish } from "@/lib/catalog/finish";
import { finishWords } from "@/lib/catalog/finish-edit";
import { SHAPE_LABEL, type Product, type ShapePart } from "@/lib/catalog/types";
import { shapesOf } from "@/lib/catalog/shape-list";
import { definitionOf, hasOwnBody } from "@/lib/element/adapter";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { symbolOf } from "@/lib/catalog/symbols";
import { asShapePart, elementGeometry, type ResolvedPart } from "@/lib/element/geometry";
import { frontFace, sampledBounds, type BuiltOutline } from "@/lib/studio/footprint";
import type { EdgeCurve, Point } from "@/lib/studio/hall";
import { asRectangle, cornerAngles, sidesOf, simplified, type Corner, type Side } from "./angles";
import { buildSpecOf, DEFAULT_TOLERANCE, type BuildSpec, type PartBuild } from "./spec";
import { stockDefaultOf, TRADE_LABEL, type Trade } from "./stock";

/** What the cutter reads off ONE piece of a part. */
export interface PartPiece {
  kind: "rect" | "circle" | "ellipse" | "polygon";
  /** The piece's box, mm: a rectangle's two sides, a circle's diameter twice, a polygon's extent. */
  aMm: number;
  bMm: number;
  /** The outline as a drawing walks it (collinear points out), centred on its own box. */
  outline: Point[];
  curves: (EdgeCurve | null)[];
  sides: Side[];
  corners: Corner[];
}

/** How the part is made, in the workshop's terms. */
export type PartKind = "solid" | "sheet" | "panel" | "turned" | "outline";

export const PART_KIND_LABEL: Record<PartKind, string> = {
  solid: "גוף",
  sheet: "יריעה שטוחה",
  panel: "לוח",
  turned: "חלק מחרטה",
  outline: "קו מתאר בלבד",
};

export interface BuildPart {
  id: string;
  /** 1-based, the number on the drawing's balloon. */
  no: number;
  /** "מלבן", "עיגול", "צורה חופשית" … */
  shape: string;
  kind: PartKind;
  piece: PartPiece;
  /** Copies of this part in ONE item (a repeat lays several; else 1). */
  qty: number;
  /** A shape drawn as several outlines (a hollow band cut open) is still ONE part — this counts them. */
  outlines: number;
  /** Where it stands: its centre in the item's frame (mm from the item's middle) and its bottom. */
  at: { x: number; y: number };
  zMm: number;
  heightMm: number;
  /** A sheet's or a panel's thickness, mm. */
  thicknessMm?: number;
  /** A hollow shape's band, mm. */
  bandMm?: number;
  /** A turned part's side profile in mm: radius off the axis and height from its bottom. */
  profile?: { rMm: number; zMm: number }[];
  turnDeg: number;
  material?: Material;
  materialWord: string;
  trade: Trade;
  tradeWord: string;
  stock: string;
  /** The stock is the material's default, not something typed. */
  stockIsDefault: boolean;
  how?: string;
  /** The finish, in words — and its code when typed. */
  finish: string;
  finishCode?: string;
  colour?: string;
  joint?: string;
  note?: string;
}

/** One part as a box in the front or the side view: its extent across, its bottom and its rise. */
export interface ViewBox {
  no: number;
  a0: number;
  a1: number;
  z: number;
  h: number;
  /** A turned part's silhouette as fractions of its radius and height. */
  profile?: { r: number; z: number }[];
  outlineOnly: boolean;
}

export interface StockLine {
  stock: string;
  trade: Trade;
  tradeWord: string;
  qty: number;
  /** The flat area of its sheet and panel parts, m² — absent when none of them is one. */
  areaM2?: number;
}

export interface BuildSheet {
  name: string;
  code: string;
  revision: string;
  tolerance: string;
  notes: string;
  /** The item's box: its footprint's width and depth, and its top. */
  overall: { widthMm: number; depthMm: number; heightMm: number };
  parts: BuildPart[];
  stock: StockLine[];
  /** What the sheet assumes, said plainly — printed on it. */
  assumptions: string[];
  /** The front and side views: a box per part (a repeat's copies each), in the item's frame. */
  elevations: { front: ViewBox[]; side: ViewBox[] };
  /** The plan view's outlines as SVG paths in the item's frame (centred on its box), bottom-up. */
  plan: { d: string; open?: boolean; no: number }[];
  /** The shade the colours are read from, when the item has shades. */
  shade?: string;
}

const round = (n: number) => Math.round(n * 10) / 10;
const centred = (pts: Point[], cx: number, cy: number): Point[] => pts.map((p) => ({ x: round(p.x - cx), y: round(p.y - cy) }));

/** One built outline as a piece. */
function pieceOf(o: BuiltOutline, kindHint: "circle" | "ellipse" | "other"): PartPiece {
  const b = sampledBounds([o]);
  const simple = simplified(o.outline, o.edgeCurves);
  const outline = centred(simple.outline, b.cx, b.cy);
  const curves = simple.curves.map((c) => (c ? { c1: { x: round(c.c1.x), y: round(c.c1.y) }, c2: { x: round(c.c2.x), y: round(c.c2.y) } } : null));
  if (kindHint === "circle") return { kind: "circle", aMm: round(b.w), bMm: round(b.w), outline, curves, sides: [], corners: [] };
  if (kindHint === "ellipse") return { kind: "ellipse", aMm: round(b.w), bMm: round(b.h), outline, curves, sides: [], corners: [] };
  const rect = asRectangle(simple.outline, simple.curves);
  if (rect) {
    const aMm = round(Math.max(rect.aMm, rect.bMm));
    const bMm = round(Math.min(rect.aMm, rect.bMm));
    return { kind: "rect", aMm, bMm, outline, curves, sides: sidesOf(simple.outline), corners: cornerAngles(simple.outline) };
  }
  return { kind: "polygon", aMm: round(b.w), bMm: round(b.h), outline, curves, sides: sidesOf(simple.outline, simple.curves), corners: cornerAngles(simple.outline, simple.curves) };
}

const shapeWord = (s: ShapePart | undefined, index: number, fallback: string): string => {
  if (!s) return fallback;
  if (s.shape === "custom") return s.open ? "קווים" : "צורה חופשית";
  return SHAPE_LABEL[s.shape] ?? fallback + String(index);
};

/** The material a part is built in: its own finish's, its own material word, else the item's. */
function materialFor(resolved: ResolvedPart, finish: Finish | undefined, itemMaterial: Material | undefined): Material | undefined {
  const own = finish?.material ?? (isMaterial(resolved.part.material) ? resolved.part.material : undefined);
  return own ?? itemMaterial;
}

export interface BuildOptions {
  /** The shade the colours are read from — a variant id. Absent = the first live shade. */
  shadeId?: string;
  /** A spec not yet saved (the dialog's draft) — read in place of the row's own. */
  spec?: BuildSpec;
}

/** The whole sheet's data for one catalog row. */
export function buildSheetOf(product: Product, options: BuildOptions = {}): BuildSheet {
  const a = product.appearance;
  const spec: BuildSpec = options.spec ?? buildSpecOf(a);
  const def = definitionOf(product);
  const geo = elementGeometry(def);
  const live = product.variants.filter((v) => !v.archived);
  const shade = live.find((v) => v.id === options.shadeId) ?? live[0];
  const shapes = shapesOf(product);
  const heightMm = product.dimensions.heightMm ?? 0;

  // The item's own finish and material — the root the parts inherit from.
  const itemFinish = cleanFinish(shade ? a?.shadeFinishes?.[shade.id]?.item : undefined) ?? cleanFinish(a?.finishes?.item);
  const itemMaterial = itemFinish?.material ?? (shade && isMaterial(a?.shadeMaterials?.[shade.id]) ? (a!.shadeMaterials![shade.id] as Material) : undefined) ?? (isMaterial(a?.material) ? a!.material as Material : undefined);
  const itemColour = shade?.swatch ?? itemFinish?.colour ?? a?.style?.fill;

  const assumptions: string[] = [];
  const parts: BuildPart[] = [];
  let no = 0;
  const noByIndex = new Map<number, number>();
  const front: ViewBox[] = [];
  const side: ViewBox[] = [];
  geo.parts.forEach((resolved, index) => {
    const p = resolved.part;
    const typed: PartBuild = spec.parts?.[p.id] ?? {};
    const finish = cleanFinish(shade ? p.shadeFinishes?.[shade.id] : undefined) ?? p.finish;
    const material = materialFor(resolved, finish, itemMaterial);
    const def0 = stockDefaultOf(material);
    const stock = typed.stock ?? def0.stock;
    const stockIsDefault = !typed.stock;
    const shape = shapeWord(shapes[index], index, "צורה");
    const op = p.op;
    const kind: PartKind = op.kind === "none" ? "outline" : op.kind === "sheet" ? "sheet" : op.kind === "panel" ? "panel" : op.kind === "revolve" ? "turned" : "solid";
    if (resolved.pieces.length === 0) return;
    no += 1;
    noByIndex.set(index, no);

    // The piece the cutter reads: a panel's FACE (what is sawn), else the part's plan outline.
    let piece: PartPiece;
    let partHeight = resolved.heightMm;
    let thicknessMm: number | undefined;
    const hint = p.profile.shape === "circle" ? "circle" : p.profile.shape === "ellipse" ? "ellipse" : "other";
    if (op.kind === "panel") {
      const face = frontFace(p.profile.shape, asShapePart(p));
      piece = pieceOf(face.pieces[0] ?? resolved.pieces[0], hint);
      partHeight = round(face.h);
      thicknessMm = op.thicknessMm;
      piece = { ...piece, aMm: round(face.w), bMm: round(face.h) };
    } else {
      piece = pieceOf(resolved.pieces[0], hint);
    }
    if (kind === "sheet") thicknessMm = typed.thicknessMm ?? def0.thicknessMm;
    if (typed.thicknessMm && kind !== "sheet") thicknessMm = typed.thicknessMm;

    const repeated = !!p.repeat && resolved.pieces.length > 1;
    const qty = repeated ? resolved.pieces.length : 1;
    {
      const rise = kind === "sheet" ? (thicknessMm ?? 18) : partHeight;
      const groups = repeated ? resolved.pieces.map((o) => [o]) : [resolved.pieces];
      for (const g of groups) {
        const gb = sampledBounds(g);
        const base = { no, z: round(resolved.zMm), h: round(rise), outlineOnly: kind === "outline", ...(op.kind === "revolve" ? { profile: op.profile } : {}) };
        front.push({ ...base, a0: round(gb.minX), a1: round(gb.maxX) });
        side.push({ ...base, a0: round(gb.minY), a1: round(gb.maxY) });
      }
    }
    const bounds = sampledBounds(resolved.pieces);
    const profile =
      op.kind === "revolve"
        ? op.profile.map((pt) => ({ rMm: round((pt.r * piece.aMm) / 2), zMm: round(pt.z * partHeight) }))
        : undefined;

    const shadeWord = !finish && !p.colour && shade ? `גוון ${shade.name}` : "";
    const finishText = [finish ? finishWords(finish) : "", shadeWord, typed.finishCode ?? ""].filter(Boolean).join(" · ");
    const colour = p.colour ?? finish?.colour ?? itemColour;
    const how = def0.how;

    if (!material) assumptions.push(`חלק ${no} (${shape}): לא הוגדר חומר — יש להגדיר לפני ייצור.`);
    else if (stockIsDefault && kind !== "outline") assumptions.push(`חלק ${no}: חומר־גלם בברירת מחדל (${def0.stock}) — לאשר מול הסדנה.`);
    if (kind === "outline") assumptions.push(`חלק ${no}: קו מתאר בלבד — לא נבנה, מסמן את תחום הפריט.`);

    parts.push({
      id: p.id,
      no,
      shape,
      kind,
      piece,
      qty,
      outlines: resolved.pieces.length,
      at: { x: round(bounds.cx), y: round(bounds.cy) },
      zMm: round(resolved.zMm),
      heightMm: round(partHeight),
      ...(thicknessMm ? { thicknessMm } : {}),
      ...(p.profile.hollow ? { bandMm: round(p.profile.hollow.bandMm) } : {}),
      ...(profile ? { profile } : {}),
      turnDeg: round(p.rotation || 0),
      ...(material ? { material } : {}),
      materialWord: material ? MATERIAL_LABEL[material] : "לא הוגדר",
      trade: def0.trade,
      tradeWord: TRADE_LABEL[def0.trade],
      stock,
      stockIsDefault,
      ...(how ? { how } : {}),
      finish: finishText,
      ...(typed.finishCode ? { finishCode: typed.finishCode } : {}),
      ...(colour ? { colour } : {}),
      ...(typed.joint ? { joint: typed.joint } : {}),
      ...(typed.note ? { note: typed.note } : {}),
    });
  });

  // An item drawn as its CATEGORY (a table, a chair, a lamp) is built by a recipe in the room and by the
  // workshop from whatever it needs: its parts here are only what the shapes say, so say that.
  const kindLabel = CATEGORY_BY_ID[product.category]?.label;
  if (symbolOf(product, geo.footprint) && !hasOwnBody(product) && (a?.parts?.length ?? 0) === 0) {
    assumptions.unshift(`${kindLabel ? kindLabel + ": " : ""}הפריט מצויר לפי סוג הפריט — השרטוט מציג את תחומו וגובהו כגוש אחד. פירוט הרכיבים (רגליים, מושב, אהיל…) אינו בשרטוט; כדי שיופיע כאן יש להוסיף חלקים בעורך הפריט.`);
  }

  // The stock list: every stock, how many parts cut from it and, for flat stock, how much of it.
  const byStock = new Map<string, StockLine>();
  for (const part of parts) {
    if (part.kind === "outline") continue;
    const line = byStock.get(part.stock) ?? { stock: part.stock, trade: part.trade, tradeWord: part.tradeWord, qty: 0 };
    line.qty += part.qty;
    if (part.kind === "sheet" || part.kind === "panel") line.areaM2 = Math.round(((line.areaM2 ?? 0) + (part.piece.aMm * part.piece.bMm * part.qty) / 1e6) * 1000) / 1000;
    byStock.set(part.stock, line);
  }

  return {
    name: product.name,
    code: spec.code ?? product.id.slice(0, 8).toUpperCase(),
    revision: spec.revision ?? "A",
    tolerance: spec.tolerance ?? DEFAULT_TOLERANCE,
    notes: spec.notes ?? "",
    overall: { widthMm: round(geo.box.w), depthMm: round(geo.box.h), heightMm: round(Math.max(geo.topMm, heightMm)) },
    parts,
    stock: [...byStock.values()],
    assumptions,
    plan: geo.plan.flatMap((pl) => (noByIndex.has(pl.part) ? [{ d: pl.d, ...(pl.open ? { open: true as const } : {}), no: noByIndex.get(pl.part)! }] : [])),
    elevations: { front, side },
    ...(shade ? { shade: shade.name } : {}),
  };
}

/** A part's measurements as one line a cutter reads — "120 × 60 · גובה 75 · מ־0". */
const LRI = "\u2066";
const PDI = "\u2069";
/** Numbers read left to right even inside Hebrew (the project's LRI…PDI rule: a range prints 1–5 as 5–1). */
const num = (t: string) => LRI + t + PDI;

/** A part's measurements as one line a cutter reads — "1200 × 600 · גובה 75". */
export function partSizeWords(part: BuildPart): string {
  const { piece } = part;
  const flat = part.kind === "sheet" || part.kind === "panel";
  const t = part.thicknessMm ? ` × ${part.thicknessMm}` : "";
  const base = piece.kind === "circle" ? `⌀ ${piece.aMm}` : `${piece.aMm} × ${piece.bMm}`;
  if (flat) return num(`${base}${t}`);
  return `${num(base)} · גובה ${num(String(part.heightMm))}`;
}
