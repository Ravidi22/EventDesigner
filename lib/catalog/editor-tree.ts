// THE ITEM EDITOR'S TREE AND VIEWS (Plan 2, direction B — the user's Claude Design board B1): the
// views the editor shows, and the PARTS TREE at its start — the item (the root), the parts its picture
// builds with their slots, then the shapes it is drawn of — each row with the swatch it is built in,
// whether it inherits, is not built in this design, or differs in the shade looked at. What is
// selected is one part (the root by default) or some shapes; the panel's header names it.
//
// Pure: no React, no three. Run: npm run check:editor-tree
import type { SymbolKind } from "./symbols";
import type { Product, ShapePart } from "./types";
import { SHAPE_LABEL } from "./types";
import { MATERIAL_TONE, type Material } from "./material";
import { CATEGORY_BY_ID } from "./categories";
import { drawnPattern, ownFinish, resolveFinish, type Finish, type Pattern } from "./finish";
import { differsInShade, shapeFinishAt } from "./finish-edit";
import { offeredParts } from "./part-fields";
import { definiteOf, formOf, parentOf, ROOT, type FormKind, type PartKey } from "./part-registry";
import { formWords } from "./part-forms";
import type { ItemModel } from "./item-model";
import { designFinish, modelFinish, type ModelGroup } from "./model-groups";
import { treeLevelsWords } from "./arrange";
import { drawnPieces } from "./shape-list";
import type { MaterialRef } from "@/lib/scene/types";
import { flowerLineLabel } from "./flower-library";
import { STEMS_PIECE, stemsLineKey } from "./stem-tools";

/** The editor's view tabs: the item in its room, its plan, its front, its side. */
export type EditorView = "3d" | "plan" | "front" | "side";

/** The pictures whose look is their body, not their outline — a chair, a lamp, a chandelier, a
 *  candlestick, a vase: from above they are a circle, so the editor opens on the room (DECIDE 13). */
const OPENS_IN_3D: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["chair", "lamp", "chandelier", "candlestick", "vase"]);

/** The view the editor opens on: the room for the pieces above, the plan for everything else — and
 *  always the plan for a stretch row (a drape, a rug), which has no shapes and shows its preview. */
export function defaultView(symbol: SymbolKind | null, stretch: boolean): EditorView {
  return !stretch && symbol && OPENS_IN_3D.has(symbol) ? "3d" : "plan";
}

// ── The selection ────────────────────────────────────────────────────────────────────────────────

/** What the editor has selected: one part of the item (the root, `ROOT`, is the default) — or some
 *  shapes, which only the plan / חזית canvases and the tree's shape rows select. */
export type EditorSelection = { kind: "part"; key: PartKey } | { kind: "shapes"; ids: string[] };
export const ROOT_SELECTION: EditorSelection = { kind: "part", key: ROOT };

// ── The tree ─────────────────────────────────────────────────────────────────────────────────────

/** The id of the "צורות" row; a shape row's id is `shape:<its id>`. */
export const SHAPES_ROW = "shapes";
export const shapeRowId = (id: string) => `shape:${id}`;

export interface TreeRow {
  id: string;
  kind: "root" | "part" | "slot" | "shapes" | "shape";
  key?: PartKey;
  shapeId?: string;
  label: string;
  depth: 0 | 1 | 2;
  /** What it is built in — its swatch. Null = nothing to show (the "צורות" heading). */
  look: { colour?: string; pattern?: Pattern; material?: Material } | null;
  /** The part it takes its finish from, by name — only a named part (never the root), and only while
   *  it states nothing of its own at any level. */
  inheritsFrom?: string;
  /** …and its name with the definite article ("כמו הגוף והרגל"). */
  inheritsFromDefinite?: string;
  /** A part's or slot's name with the definite article (part-registry.ts definiteOf). */
  definite?: string;
  /** The room did not build it in this design (a cushion on a chair without one). */
  absent?: boolean;
  /** It has a finish of its own in the shade looked at. */
  differs?: boolean;
  note?: string;
  /** A part's KIND of shape (part-registry.ts formOf) — its glyph at the row's end. */
  form?: FormKind;
  /** The shape it was given ("בלוסטר", "משלכם · 7 נקודות") — only once a form is stored. */
  formWords?: string;
  badge?: string;
  collapsible?: boolean;
}

/** Parts the tree draws one step in under another — a lamp's trim and fringe hem its shade (board B2), its
 *  stem rises out of its base (plan 2026-12-16 part shapes 7, G2: the stem's parent is the base), a vase's
 *  foot stands under its body (G11: cut out of the body's outside). */
const UNDER: Partial<Record<SymbolKind, Record<PartKey, PartKey>>> = { lamp: { trim: "shade", fringe: "shade", stem: "base" }, vase: { foot: "body" } };

/** A shape's name in the tree — its kind's ("מלבן"), a hand-drawn one's "צורה חופשית" / "קווים". */
export const shapeLabel = (s: ShapePart): string => (s.shape === "custom" ? (s.open ? "קווים" : "צורה חופשית") : SHAPE_LABEL[s.shape]);

const isEmpty = (f: Finish) => Object.keys(f).length === 0;

/** A finish as a swatch: its colour (else `tone` — the shade's swatch, a shape's fill — else its
 *  material's own tone, as the room builds it), its drawn pattern, its material. */
function lookOfFinish(f: Finish, tone: string | undefined): TreeRow["look"] {
  const look = { colour: f.colour ?? tone ?? (f.material ? MATERIAL_TONE[f.material] : undefined), pattern: drawnPattern(f.pattern), material: f.material };
  return look.colour || look.pattern || look.material ? look : null;
}

/** A built part's swatch: the colour and pattern the room drew it in, the material it was finished in. */
function lookOfRef(ref: MaterialRef, f: Finish): TreeRow["look"] {
  // The room-only patterns (a basket weave, twisted cord, a lattice, pierced metal, a bistro twill, a shade's cloth print or velvet, a fringe) are no finish's: the swatch shows the finish's own.
  const p = ref.pattern;
  const pattern = p && p.kind !== "basket" && p.kind !== "cord" && p.kind !== "lattice" && p.kind !== "pierced" && p.kind !== "twill" && p.kind !== "linen" && p.kind !== "floral" && p.kind !== "crinkle" && p.kind !== "velvet" && p.kind !== "fringe" ? p : drawnPattern(f.pattern);
  return { colour: ref.colour, pattern, material: f.material };
}

/**
 * The editor's tree for a row as it is being edited: the root, the parts its picture builds (with
 * their slots, and a lamp's trim and fringe under its shade), then "צורות" and its shapes — unless
 * the row is a stretch category (a drape, a rug: no shapes). `shade` is the shade looked at (null =
 * "כל הגוונים"), `built` / `looks` what the room built in it (null = not built yet), `open` the ids
 * of the collapsible rows that are open (the root, "צורות").
 */
export function editorTree(input: {
  product: Product;
  symbol: SymbolKind | null;
  style?: string;
  shapes: readonly ShapePart[];
  shade: string | null;
  built: ReadonlySet<PartKey> | null;
  looks: ReadonlyMap<PartKey, MaterialRef> | null;
  open: ReadonlySet<string>;
}): TreeRow[] {
  const { product, symbol, style, shapes, shade, built, looks, open } = input;
  const kind = symbol ?? undefined;
  const appearance = product.appearance;
  const live = product.variants.filter((v) => !v.archived);
  // The shade every swatch is read in: the one looked at, else the one the room shows under "כל הגוונים".
  const lookShade = shade ?? live[0]?.id;
  const tone = live.find((v) => v.id === lookShade)?.swatch ?? appearance?.style?.fill;
  const levels = [undefined, ...live.map((v) => v.id)];

  const parts = offeredParts(kind, style, product.category);
  const defs = new Map<PartKey, { label: string; definite?: string }>(parts.flatMap((p) => [[p.key, p] as const, ...(p.slots ?? []).map((s) => [s.key, s] as const)]));
  const partRow = (key: PartKey, label: string, rowKind: "part" | "slot", depth: 1 | 2): TreeRow => {
    const resolved = resolveFinish(appearance, kind, key, lookShade, style);
    const parent = parentOf(kind, key, style);
    const states = levels.some((v) => !isEmpty(ownFinish(appearance, kind, key, v, style)));
    // A slot is built as its part until it says something of its own (a lamp shade's lining).
    const slotOf = rowKind === "slot" ? parentOf(kind, key, style) : undefined;
    // A part counts as built when it or anything under it (a slot, a tier's stones, a part whose parent
    // it is) is — a lamp's shade is built as its outside and inside, a candlestick's frame as its base,
    // neck, body and cups (2026-12-08) — and a slot when its part is.
    const under = (b: PartKey): boolean => {
      for (let k = parentOf(kind, b, style); k !== undefined && k !== ROOT; k = parentOf(kind, k, style)) if (k === key) return true;
      return false;
    };
    // Its swatch: how the room built it — or, for a part built only as the parts under it (a
    // candlestick's frame is its base, neck, body and cups), the first of those.
    const ref = looks?.get(key) ?? (looks ? [...looks].find(([b]) => under(b))?.[1] : undefined);
    const form = formOf(kind, key, style);
    // A chair's cushion has no shape of its own: it takes the seat's (C10).
    const shapeWords = kind === "chair" && key === "cushion" ? (appearance?.forms?.seat ? "כצורת המושב" : null) : formWords(kind, key, appearance?.forms?.[key]);
    // An arranged part says its levels after its shape (סידור, plan 2026-12-16 L11): "S · שתי קומות".
    const levelWords = treeLevelsWords(appearance?.arrange, key, kind, style, appearance);
    const words = [shapeWords, levelWords].filter((w): w is string => !!w).join(" · ") || null;
    const absent = !!built && !built.has(key) && !(slotOf && built.has(slotOf)) && ![...built].some((b) => b.startsWith(`${key}.`) || under(b));
    return {
      id: key,
      kind: rowKind,
      key,
      label,
      definite: definiteOf(defs.get(key) ?? { label }),
      depth,
      look: ref ? lookOfRef(ref, resolved) : lookOfFinish(resolved, tone),
      ...(form ? { form } : {}),
      ...(words ? { formWords: words } : {}),
      ...(parent !== undefined && parent !== ROOT && !states && defs.has(parent) ? { inheritsFrom: defs.get(parent)!.label, inheritsFromDefinite: definiteOf(defs.get(parent)!) } : {}),
      ...(absent ? { absent: true, note: "ללא" } : {}),
      ...(shade !== null && differsInShade(appearance, key, shade) ? { differs: true } : {}),
    };
  };

  const rootOpen = open.has(ROOT);
  const rows: TreeRow[] = [
    {
      id: ROOT,
      kind: "root",
      key: ROOT,
      label: product.name.trim() || "פריט חדש",
      depth: 0,
      look: lookOfFinish(resolveFinish(appearance, kind, ROOT, lookShade, style), tone),
      collapsible: true,
      ...(shade !== null && differsInShade(appearance, ROOT, shade) ? { differs: true } : {}),
    },
  ];
  if (!rootOpen) return rows;

  // A STRUCTURED arrangement (spec 2026-12-15-flower-library, step 4): "סידור הפרחים" — the stems, what
  // a click on them in the room picks — and under it a row per line with its count of stems; each opens
  // part mode on its stems. A flower line carries no finish: the swatch is the line's colour.
  const st = appearance?.arrangement?.structure;
  if (st && (kind === "flowers" || kind === "centerpiece")) {
    const counts = new Map<string, number>();
    for (const s of st.stems) counts.set(s.line, (counts.get(s.line) ?? 0) + 1);
    rows.push({ id: STEMS_PIECE, kind: "part", key: STEMS_PIECE, label: "סידור הפרחים", definite: "סידור הפרחים", depth: 1, look: tone ? { colour: tone } : null, note: String(st.stems.length) });
    for (const l of product.flowers ?? []) {
      if (!l.name.trim()) continue;
      const n = counts.get(l.id) ?? 0;
      rows.push({ id: stemsLineKey(l.id), kind: "part", key: stemsLineKey(l.id), label: flowerLineLabel(l), depth: 2, look: { colour: l.colour ?? tone }, note: `×${n}`, ...(n ? {} : { absent: true }) });
    }
  }

  const under = (kind && UNDER[kind]) ?? {};
  for (const p of parts) {
    rows.push(partRow(p.key, p.label, "part", under[p.key] ? 2 : 1));
    for (const s of p.slots ?? []) rows.push(partRow(s.key, s.label, "slot", 2));
  }

  if (CATEGORY_BY_ID[product.category]?.sizing === "stretch") return rows;
  rows.push({ id: SHAPES_ROW, kind: "shapes", label: "צורות", depth: 1, look: null, note: String(shapes.length), collapsible: true });
  if (!open.has(SHAPES_ROW)) return rows;
  const first = shapes[0];
  const alone = first ? drawnPieces([first]).length : 0;
  shapes.forEach((s, i) => {
    const own: Finish = { ...shapeFinishAt(s, { shade: null }), ...(lookShade ? shapeFinishAt(s, { shade: lookShade }) : {}) };
    const copies = i > 0 && s.repeat && first ? drawnPieces([first, s]).length - alone : 0;
    rows.push({
      id: shapeRowId(s.id),
      kind: "shape",
      shapeId: s.id,
      label: shapeLabel(s),
      depth: 2,
      look: lookOfFinish(own, s.style?.fill),
      ...(i === 0 ? { badge: "בסיס" } : {}),
      ...(copies > 0 ? { note: `×${copies}` } : {}),
      ...(shade !== null && !isEmpty(shapeFinishAt(s, { shade })) ? { differs: true } : {}),
    });
  });
  return rows;
}

/** The tree of a row whose 3D an AI app designed (./model-groups.ts): the item and the design's own
 *  parts — none of its picture's, which that room does not build, and no shapes: they are the plan's. */
export function modelTree(input: { product: Product; model: ItemModel; groups: readonly ModelGroup[]; shade: string | null; open: ReadonlySet<string> }): TreeRow[] {
  const { product, model, groups, shade, open } = input;
  const live = product.variants.filter((v) => !v.archived);
  const lookShade = shade ?? live[0]?.id;
  const tone = live.find((v) => v.id === lookShade)?.swatch ?? product.appearance?.style?.fill;
  const root: TreeRow = { id: ROOT, kind: "root", key: ROOT, label: product.name.trim() || "פריט חדש", depth: 0, look: tone ? { colour: tone } : null, collapsible: true };
  if (!open.has(ROOT)) return [root];
  return [
    root,
    ...groups.map(
      (g): TreeRow => ({
        id: g.key,
        kind: "part",
        key: g.key,
        label: g.label,
        definite: g.label,
        depth: g.sewnTo && groups.some((x) => x.label === g.sewnTo) ? 2 : 1,
        look: lookOfFinish({ ...designFinish(g), ...modelFinish(product, model, g, lookShade) }, tone),
        ...(shade !== null && differsInShade(product.appearance, g.key, shade) ? { differs: true } : {}),
      }),
    ),
  ];
}

/**
 * The part panel's header for a selection: a part's `title` is the path to it ("כיסא סן טרופז ›
 * מושב") and its `sub` names the parts that inherit from it ("הגימור עובר גם אל: הגב, החצאית" — worded with no
 * gender, since the part and its heirs may be either) — so the designer knows
 * what an edit here reaches; the root is its own name; a drawn shape is "צורה שצוירה" and its kind.
 */
export function breadcrumb(rows: readonly TreeRow[], selection: EditorSelection): { title: string; sub: string } {
  const root = rows[0]?.label ?? "פריט חדש";
  if (selection.kind === "shapes") {
    if (selection.ids.length !== 1) return { title: `${selection.ids.length} צורות נבחרו`, sub: "" };
    const row = rows.find((r) => r.kind === "shape" && r.shapeId === selection.ids[0]);
    return { title: "צורה שצוירה", sub: row?.label ?? "" };
  }
  if (selection.key === ROOT) return { title: root, sub: "" };
  const row = rows.find((r) => r.key === selection.key && (r.kind === "part" || r.kind === "slot"));
  if (!row) return { title: root, sub: "" };
  // A slot's path goes through its part.
  const part = row.kind === "slot" ? rows.find((r) => r.kind === "part" && selection.key.startsWith(`${r.key}.`)) : undefined;
  const title = [root, part?.label, row.label].filter(Boolean).join(" › ");
  const heirs = rows.filter((r) => r.inheritsFrom === row.label && !r.absent && r.key !== row.key).map((r) => r.definite ?? definiteOf(r));
  return { title, sub: heirs.length ? `הגימור עובר גם אל: ${heirs.join(", ")}` : "" };
}
