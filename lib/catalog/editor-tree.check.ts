// npm run check:editor-tree — the self-check of ./editor-tree.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { breadcrumb, defaultView, editorTree, type TreeRow } from "./editor-tree";
import { definiteOf } from "./part-registry";
import { ROOT } from "./part-registry";
import type { MapAppearance, Product, ShapePart } from "./types";
import { shapesOf } from "./shape-list";
import { parityRows } from "@/scripts/scene-parity-core";
import { itemScene } from "@/lib/scene/item-scene";
import { builtPieces, pieceLooks } from "@/lib/scene/pieces";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

// — Which view the editor opens on (DECIDE 13) —
assert(defaultView("chair", false) === "3d", "a chair opens on its 3D");
for (const k of ["lamp", "chandelier", "candlestick", "vase"] as const) assert(defaultView(k, false) === "3d", `a ${k} opens on its 3D`);
assert(defaultView("bar", false) === "plan", "a bar opens on its plan");
assert(defaultView(null, false) === "plan", "an item with no picture opens on its plan");
assert(defaultView("lamp", true) === "plan", "a stretch row opens on its plan, whatever its picture");

// — The tree —
const row = (name: string, category: string, appearance: MapAppearance, variants: Product["variants"] = []): Product =>
  ({ id: "p", name, category, layer: "floor", dimensions: { widthMm: 450, depthMm: 520, heightMm: 920 }, appearance, variants }) as unknown as Product;
const base: ShapePart = { id: "s1", shape: "rect", widthMm: 450, depthMm: 520 } as ShapePart;
const open = new Set([ROOT, "shapes"]);
const stripes = { kind: "stripes" as const, colours: ["#ffffff", "#1f3a5f", "#c9a227"] as `#${string}`[], widthsMm: [30, 30, 10], direction: "around" as const };

const santropez = row(
  "כיסא סן טרופז",
  "chairs",
  { shape: "rect", content: "none", symbolStyle: "dining", shadeFinishes: { striped: { seat: { pattern: stripes } } } } as MapAppearance,
  [
    { id: "white", name: "לבן", swatch: "#ffffff" },
    { id: "striped", name: "פסים", swatch: "#1f3a5f" },
  ],
);
const built = new Set(["frame", "legs", "seat", "back"]);
const chair = editorTree({ product: santropez, symbol: "chair", style: "dining", shapes: [base], shade: "striped", built, looks: null, open });
const labels = chair.map((r) => r.label);
const at = (rows: TreeRow[], label: string) => rows.find((r) => r.label === label)!;
assert(labels[0] === "כיסא סן טרופז" && chair[0].kind === "root" && chair[0].depth === 0, "the root comes first, named after the row");
assert(labels.slice(1, 5).join(",") === "מסגרת,רגליים,מושב,גב", "then the chair's parts in registry order");
assert(chair[chair.length - 2].label === "צורות" && chair[chair.length - 2].collapsible === true && chair[chair.length - 2].note === "1", "צורות comes last, with its count");
assert(chair[chair.length - 1].kind === "shape" && chair[chair.length - 1].badge === "בסיס" && chair[chair.length - 1].depth === 2, "its first shape is the base, at depth 2");
assert(at(chair, "רגליים").inheritsFrom === "מסגרת", "the legs inherit from the frame");
assert(at(chair, "מושב").inheritsFrom === undefined, "the seat, under the root, inherits from no named part");
assert(at(chair, "כרית").absent === true && at(chair, "מושב").absent !== true, "a part the room did not build is absent");
assert(at(chair, "מושב").differs === true && at(chair, "גב").differs !== true, "in the striped shade the seat differs");
assert(at(chair, "מושב").look?.pattern?.kind === "stripes", "…and wears its stripes");
const closed = editorTree({ product: santropez, symbol: "chair", style: "dining", shapes: [base], shade: null, built: null, looks: null, open: new Set([ROOT]) });
assert(closed[closed.length - 1].label === "צורות", "a closed צורות hides its shapes");
assert(!closed.some((r) => r.differs), "with no shade shown nothing differs");
assert(editorTree({ product: santropez, symbol: "chair", shapes: [base], shade: null, built: null, looks: null, open: new Set() }).length === 1, "a closed root hides everything under it");

const crumb = breadcrumb(chair, { kind: "part", key: "seat" });
assert([crumb.title, crumb.sub].filter(Boolean).join(" · ") === "כיסא סן טרופז › מושב · הגימור עובר גם אל: הגב", "the seat's breadcrumb names its heirs");
// Construct-state names are the registry's own definite forms, never "ה" + a phrase (the final review).
assert(definiteOf({ label: "גב" }) === "הגב" && definiteOf({ label: "מילוי הגב", definite: "מילוי הגב" }) === "מילוי הגב" && definiteOf({ label: "גוף ורגל", definite: "הגוף והרגל" }) === "הגוף והרגל", "definiteOf: a word takes ה, a phrase its own form");
assert(at(chair, "רגליים").inheritsFromDefinite === "המסגרת" && at(chair, "מושב").definite === "המושב", "a row carries its definite name and its parent's");
const candle = editorTree({ product: row("פמוט", "candlesticks", { shape: "circle", content: "none" } as MapAppearance), symbol: "candlestick", shapes: [base], shade: null, built: null, looks: null, open });
const arms = candle.find((r) => r.key === "arms")!;
assert(!!arms, "a candlestick lists its arms");
{
  assert(arms.inheritsFromDefinite === "הגוף והרגל", "a candlestick's arms are \"כמו הגוף והרגל\", never \"הגוף ורגל\"");
  const frameCrumb = breadcrumb(candle, { kind: "part", key: "frame" });
  assert(frameCrumb.sub === "הגימור עובר גם אל: הבסיס, הצוואר, הגוף, הקישוט העליון, כוס הנר, הזרועות", "a candlestick frame's heirs, gender-free — its base, neck, body, finial (plan 6b) and cup (2026-12-08) and its arms");
  // A frame whose every piece is one of its named parts (a ring candlestick) is still built: its parts are.
  const ringBuilt = new Set(["base", "neck", "body", "cup", "arms", "candles"]);
  const ring = editorTree({ product: row("פמוט", "candlesticks", { shape: "circle", content: "none" } as MapAppearance), symbol: "candlestick", shapes: [base], shade: null, built: ringBuilt, looks: null, open });
  assert(ring.find((r) => r.key === "frame")?.absent !== true && ring.find((r) => r.key === "guards")?.absent === true, "a frame built only as its named parts is not ללא; a guard never built is");
  // …and wears their look: the room tags no piece "frame" any more, so its swatch is its first part's (PR #29 review).
  const gold = { colour: "#c8a24a" } as NonNullable<Parameters<typeof editorTree>[0]["looks"]> extends ReadonlyMap<string, infer R> ? R : never;
  const ringLooks = new Map([["base", gold], ["arms", { colour: "#222222" } as typeof gold]]);
  const ringLooked = editorTree({ product: row("פמוט", "candlesticks", { shape: "circle", content: "none" } as MapAppearance), symbol: "candlestick", shapes: [base], shade: null, built: ringBuilt, looks: ringLooks, open });
  assert(ringLooked.find((r) => r.key === "frame")?.look?.colour === "#c8a24a", `a frame built only as its parts takes the first one's swatch (${ringLooked.find((r) => r.key === "frame")?.look?.colour})`);
  // Each part says what KIND of shape it is; the shape it was given only once one is stored (Plan 1 Task 5).
  const order = candle.map((r) => r.key ?? r.label).join(" · ");
  assert(order === "item · frame · base · neck · body · finial · cup · arms · candles · guards · drops · shades · צורות · מלבן", `a candlestick's rows, in order (${order})`);
  const kinds = (rows: TreeRow[]) => rows.filter((r) => r.kind === "part").map((r) => `${r.key}:${r.form ?? "-"}`).join(" ");
  assert(kinds(candle) === "frame:- base:turned neck:turned body:turned finial:turned cup:turned arms:rod candles:turned guards:shell drops:cut shades:shell", `every part's kind (${kinds(candle)})`);
  assert(candle.every((r) => r.formWords === undefined), "no row has a form's words before a form is stored");
  const shaped = editorTree({
    product: row("פמוט", "candlesticks", { shape: "circle", content: "none", forms: { body: { preset: "baluster" }, cup: { profile: [{ r: 0.5, z: 0 }, { r: 1, z: 0.6 }, { r: 0.8, z: 1 }] } } } as MapAppearance),
    symbol: "candlestick",
    shapes: [base],
    shade: null,
    built: null,
    looks: null,
    open,
  });
  const words = (k: string) => shaped.find((r) => r.key === k)?.formWords;
  assert(words("body") === "בלוסטר" && words("cup") === "משלכם · 3 נקודות" && words("neck") === undefined, `a stored form is worded on its row — a preset by its name, a drawn one by its points (${words("body")}, ${words("cup")})`);
  // The arms (a rod) likewise: nothing until a form is stored, then the line it was given.
  const armsRow = (forms?: Record<string, unknown>) =>
    editorTree({ product: row("פמוט", "candlesticks", { shape: "circle", content: "none", ...(forms ? { forms } : {}) } as MapAppearance), symbol: "candlestick", shapes: [base], shade: null, built: null, looks: null, open }).find((r) => r.key === "arms")!;
  assert(armsRow().form === "rod" && armsRow().formWords === undefined, "the arms row is a rod and reads nothing until a form is set");
  assert(armsRow({ arms: { preset: "s" } }).formWords === "S", `…then "S" (${armsRow({ arms: { preset: "s" } }).formWords})`);
  const drawnArms = armsRow({ arms: { path: [{ x: 0, y: 0 }, { x: 0.5, y: 0.2 }, { x: 1, y: 0 }], section: "rope", thickMm: [14, 8] } }).formWords;
  assert(drawnArms === "משלכם · 3 נקודות · חבל · \u206714 ← 8 מ״מ\u2069", `…and a drawn line its points, section and thickness (${drawnArms})`);
  // Arranged (סידור, plan 2026-12-16 L11): the levels after the line — and alone with no line.
  const levelled = (forms?: Record<string, unknown>) =>
    editorTree({ product: row("פמוט", "candlesticks", { shape: "circle", content: "none", ...(forms ? { forms } : {}), arrange: { arms: { levels: [{ id: "0", count: 4 }, { id: "1", count: 4 }] } } } as MapAppearance), symbol: "candlestick", shapes: [base], shade: null, built: null, looks: null, open }).find((r) => r.key === "arms")!.formWords;
  assert(levelled({ arms: { preset: "s" } }) === "S · שתי קומות" && levelled() === "שתי קומות", `an arranged part says its levels after its shape (${levelled({ arms: { preset: "s" } })})`);
}
const allHeirs = breadcrumb(chair.map((r) => (r.key === "cushion" ? { ...r, absent: false, inheritsFrom: "מושב" } : r)), { kind: "part", key: "seat" });
assert(allHeirs.sub === "הגימור עובר גם אל: הגב, הכרית", "several heirs are listed with commas");
const shapeCrumb = breadcrumb(chair, { kind: "shapes", ids: ["s1"] });
assert(`${shapeCrumb.title} · ${shapeCrumb.sub}` === "צורה שצוירה · מלבן", "a drawn shape's breadcrumb");

// A lamp: the trim and fringe sit under the shade.
const lamp = editorTree({ product: row("מנורת שולחן", "lamps", { shape: "circle", content: "none" } as MapAppearance), symbol: "lamp", shapes: [base], shade: null, built: null, looks: null, open });
const li = lamp.findIndex((r) => r.key === "trim");
const si = lamp.findIndex((r) => r.key === "shade");
assert(lamp[li].depth === 2 && si >= 0 && si < li && lamp.slice(si + 1, li).every((r) => r.depth === 2), "the lamp's trim sits at depth 2 under its shade");
// …and its stem (גבעול) one step in, right under its base (plan 2026-12-16 part shapes 7, Task 5).
{
  const bi = lamp.findIndex((r) => r.key === "base");
  const ti = lamp.findIndex((r) => r.key === "stem");
  assert(bi >= 0 && ti === bi + 1 && lamp[bi].depth === 1 && lamp[ti].depth === 2 && lamp[ti].label === "גבעול", "the lamp's גבעול sits at depth 2 right under its בסיס");
}
// …and its shade is a shell (Plan 5): its glyph, and its form worded on its row once one is stored.
{
  const shadeRow = (forms?: Record<string, unknown>) =>
    editorTree({ product: row("מנורת שולחן", "lamps", { shape: "circle", content: "none", ...(forms ? { forms } : {}) } as MapAppearance), symbol: "lamp", shapes: [base], shade: null, built: null, looks: null, open }).find((r) => r.key === "shade")!;
  assert(shadeRow().form === "shell" && shadeRow().formWords === undefined, "the lamp's shade row is a shell and reads nothing until a form is set");
  const hex = shadeRow({ shade: { preset: "bell", sides: 6, wallMm: 3, bottomOpen: false } }).formWords;
  assert(hex === "פעמון · משושה · דופן 3 מ״מ · סגור למטה", `…then its tile, sides, wall and ends (${hex})`);
}

// A bar: no parts of its own — the root and its shapes.
// Task 12 fix round: a part counts as built when one of its slots is — a lamp's shade built as its
// outside alone is not "ללא".
const lampBuilt = editorTree({ product: row("מנורת שולחן", "lamps", { shape: "circle", content: "none" } as MapAppearance), symbol: "lamp", shapes: [base], shade: null, built: new Set(["base", "shade.outside"]), looks: null, open });
assert(lampBuilt.find((r) => r.key === "shade")?.absent !== true && lampBuilt.find((r) => r.key === "trim")?.absent === true, "a shade built through its outside is not absent; an unbuilt trim is");
// …and a drawn shape's swatch reads its finish — a marble shape with no colour wears marble's tone.
const marble: ShapePart = { ...base, finish: { material: "marble" } } as ShapePart;
const marbleRow = editorTree({ product: row("בר", "bars", { shape: "rect", content: "none" } as MapAppearance), symbol: "bar", shapes: [marble], shade: null, built: null, looks: null, open }).find((r) => r.kind === "shape")!;
assert(marbleRow.look?.material === "marble" && !!marbleRow.look?.colour, "a marble drawn shape's swatch is marble, in its tone");

const second: ShapePart = { id: "s2", shape: "rect", widthMm: 300, depthMm: 50, repeat: { along: "corners" } } as ShapePart;
const bar = editorTree({ product: row("בר", "bars", { shape: "rect", content: "none" } as MapAppearance), symbol: "bar", shapes: [base, second], shade: null, built: null, looks: null, open });
assert(bar.map((r) => r.kind).join(",") === "root,shapes,shape,shape", "a bar's tree is the root and its shapes");
assert(bar[3].note === "×4", "a repeated shape says how many copies it lays");

// The real row (כיס-אות's San Tropez), built by the room in a striped shade: the tree reads what was built.
const real = parityRows().find((r) => r.key === "kiss/saint-tropez")!.product;
const stripedShade = real.variants.find((v) => (real.appearance?.shadeFinishes?.[v.id] as { seat?: { pattern?: { kind?: string } } } | undefined)?.seat?.pattern?.kind === "stripes")!;
const scene = itemScene(real, stripedShade.id).scene;
const realTree = editorTree({ product: real, symbol: "chair", style: real.appearance?.symbolStyle, shapes: shapesOf(real), shade: stripedShade.id, built: builtPieces(scene), looks: pieceLooks(scene), open });
assert(realTree.map((r) => r.label).slice(0, 5).join(",") === "כיסא סן טרופז,מסגרת,רגליים,מושב,גב", "the real San Tropez's tree starts root, מסגרת, רגליים, מושב, גב");
const realSeat = realTree.find((r) => r.key === "seat")!;
assert(realSeat.differs === true && realSeat.look?.pattern?.kind === "stripes", "…its seat differs in the striped shade and is drawn striped, as the room built it");
assert(realTree.find((r) => r.key === "cushion")?.absent === true, "…and it builds no cushion");
// A chair's seat and back in words (Plan 4 Task 8), and the cushion, which takes the seat's shape (C10).
{
  const rowsWith = (forms?: MapAppearance["forms"]) =>
    editorTree({ product: row("כיסא", "chairs", { shape: "rect", content: "none", symbolStyle: "dining", ...(forms ? { forms } : {}) } as MapAppearance), symbol: "chair", style: "dining", shapes: [base], shade: null, built: null, looks: null, open });
  const words = (forms: MapAppearance["forms"] | undefined, k: string) => rowsWith(forms).find((r) => r.key === k)?.formWords;
  assert(words(undefined, "cushion") === undefined && words(undefined, "seat") === undefined, "no form: neither the seat nor the cushion reads anything");
  const forms = { seat: { preset: "round", openings: [], edge: "rounded" as const }, back: { preset: "medallion", openings: [{ outline: [{ x: 0.4, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.6, y: 0.6 }, { x: 0.4, y: 0.6 }], fill: "cane" as const }] } };
  assert(words(forms, "seat") === "עגול · מעוגל", `a round seat, edge rounded: "עגול · מעוגל" (${words(forms, "seat")})`);
  assert(words(forms, "back") === "מדליון · פתח אחד", `a medallion back with an opening: "מדליון · פתח אחד" (${words(forms, "back")})`);
  assert(words(forms, "cushion") === "כצורת המושב", "the cushion, once the seat has a shape: \"כצורת המושב\"");
}
// — A structured arrangement (flower library step 4): "סידור הפרחים", a row per line, its count —
{
  const bouquet = {
    ...row("כיפה", "flower-arrangements", {
      arrangement: {
        structure: {
          base: { kind: "foam", shape: "dome", wMm: 200, dMm: 200, hMm: 80 },
          stems: [
            { id: "s0", line: "l1", at: [0, 0, 80], az: 0, tilt: 0, cutMm: 300, spin: 0 },
            { id: "s1", line: "l1", at: [20, 0, 78], az: 0, tilt: 20, cutMm: 300, spin: 0 },
          ],
        },
      },
    } as MapAppearance),
    flowers: [
      { id: "l1", name: "ורד", qty: 2, colour: "#ffffff" },
      { id: "l2", name: "אקליפטוס", qty: 6 },
      { id: "l3", name: " ", qty: 1 },
    ],
  } as Product;
  const t = editorTree({ product: bouquet, symbol: "flowers", shapes: [], shade: null, built: null, looks: null, open });
  const arr = t.find((r) => r.key === "stems");
  assert(!!arr && arr.label === "סידור הפרחים" && arr.note === "2" && arr.depth === 1, "a structured arrangement: one part, its stems counted");
  const lines = t.filter((r) => r.key?.startsWith("stems:"));
  assert(lines.length === 2 && lines[0].label === "ורד" && lines[0].note === "×2" && lines[0].look?.colour === "#ffffff" && lines[0].depth === 2, "…a row per named line, its stems and its colour");
  assert(lines[1].note === "×0" && lines[1].absent === true, "…a line with no stems yet shows as not built");
  const auto = editorTree({ product: { ...bouquet, appearance: {} as MapAppearance }, symbol: "flowers", shapes: [], shade: null, built: null, looks: null, open });
  assert(!auto.some((r) => r.key?.startsWith("stems")), "an automatic arrangement has no such rows");
}
console.log("editor-tree: all ok");
