// npm run check:scene-arrange-rows — סידור over EVERY row (plan
// docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md Task 6): each parity row with a part its style
// lays in levels (lib/catalog/arrange.ts arrangeableParts), parametric and bespoke alike, takes each edit
// the card offers on it — a level added and removed, a count up and down, a height +10 cm, the turn, a ⌀
// +20 %, the other layout, a level's own form — and every one changes the build (no field offered that
// does nothing), keeps it finite and within 4× its old size, lays the arms its levels count, keeps a flame
// on every arm that had one, and strings no more than STONES_MAX stones. A bespoke model with levels
// yields to its style's recipe (the Bridge Rule, L7); with none it is as it was (`check:item-parity`).
import { parityRows } from "@/scripts/scene-parity-core";
import { ARRANGE_LEVELS_MAX, arrangeableParts, levelFieldsOf, styleLayout, type Arrangement, type LevelSpec } from "@/lib/catalog/arrange";
import { STONES_MAX } from "@/lib/catalog/strand-layout";
import { drawStyleOf, symbolOf } from "@/lib/catalog/symbols";
import type { Product } from "@/lib/catalog/types";
import { resolveFootprint } from "@/lib/studio/footprint";
import { itemScene } from "./item-scene";
import { sceneHash } from "./parity";
import { levelViews, type LevelView } from "./pieces";
import { typedLevelHeights } from "./level-heights";
import type { Part, Scene } from "./types";

const started = Date.now();
let failed = 0;
const fail = (what: string) => {
  failed++;
  console.error(`  FAIL ${what}`);
};
const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

const partsOf = (s: Scene): Part[] => s.nodes.flatMap((n) => (n.kind === "body" ? n.parts : []));
const flames = (s: Scene) => s.nodes.filter((n) => n.kind === "emitter").length;
const runsOf = (s: Scene, key: string) => new Set(partsOf(s).filter((p) => p.piece === key && p.run !== undefined).map((p) => p.run!)).size;
const stones = (s: Scene) => partsOf(s).filter((p) => p.stone).length;
/** Every number the scene holds is finite (JSON writes NaN and ±Infinity as null). */
const finite = (s: Scene) => !JSON.stringify(s.nodes).includes("null");
const far = (v: { x: number; y: number; z: number }) => Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
/** The scene's extent: the largest |coordinate| any part stands at, mm — a cut bead's is where it hangs
 *  (./gems.ts: one shape, an instance a bead). */
const extent = (s: Scene) => s.nodes.reduce((m, n) => (n.kind === "body" ? [...n.parts, ...n.instances].reduce((q, p) => Math.max(q, far(p.at)), m) : m), 1);

const PEAR = { run: [{ stone: { shape: "pear" as const, sizeMm: 38 }, count: 1 }], gapMm: 2 };

/** The edits the card offers on part `key` of a row whose levels build as `views` (bottom first). */
function editsOf(part: ReturnType<typeof arrangeableParts>[number], kind: string, style: string | undefined, views: readonly LevelView[]): [string, Arrangement][] {
  const minted: LevelSpec[] = views.map((v) => ({ id: v.id })).sort((a, b) => Number(a.id) - Number(b.id));
  const m = minted.length;
  const last = minted[m - 1];
  const lastView = views.find((v) => v.id === last.id)!;
  const fields = levelFieldsOf(part, styleLayout(kind as never, style));
  const at = (spec: Partial<LevelSpec>): LevelSpec[] => minted.map((l, j) => (j === m - 1 ? { ...l, ...spec } : l));
  const out: [string, Arrangement][] = [];
  if (fields.includes("count") || fields.includes("height")) {
    if (m < ARRANGE_LEVELS_MAX) out.push(["a level added", { levels: [...minted, { id: String(Math.max(...minted.map((l) => Number(l.id))) + 1) }] }]);
    if (m > 1) out.push(["a level removed", { levels: minted.slice(0, -1) }]);
  }
  if (fields.includes("count")) {
    const c = lastView.count ?? 6;
    out.push(["count +1", { levels: at({ count: c + 1 }) }]);
    if (c > 1) out.push(["count −1", { levels: at({ count: c - 1 }) }]);
  }
  if (fields.includes("height")) out.push(["height +10 cm", { levels: at({ heightMm: Math.max(0, Math.round(lastView.z)) + 100 }) }]);
  if (fields.includes("turn")) out.push(["turned", { levels: at({ turn: "half" }) }], ["turned back", { levels: at({ turn: "same" }) }]);
  if (fields.includes("diameter") && lastView.r > 1) out.push(["⌀ +20 %", { levels: at({ diameterMm: Math.round(lastView.r * 2 * 1.2) }) }]);
  for (const layout of part.layouts) if (layout !== styleLayout(kind as never, style)) out.push([`laid as a ${layout}`, { layout }]);
  if (fields.includes("form")) out.push(["its own form", { levels: at({ form: part.key === "arms" ? { preset: "s" } : { strand: PEAR } }) }]);
  return out;
}

let rowsSeen = 0;
let edits = 0;
const bespoke: string[] = [];
for (const { key, product } of parityRows()) {
  const kind = symbolOf(product, resolveFootprint(product));
  if (kind !== "chandelier" && kind !== "candlestick") continue;
  const style = drawStyleOf(product);
  const parts = arrangeableParts(kind, style, product.appearance).filter((p) => !p.mirrors);
  if (!parts.length) continue;
  const before = itemScene(product).scene;
  const hash0 = sceneHash(before);
  const size0 = extent(before);
  const lit0 = flames(before);
  const isBespoke = !!(product.appearance?.lamp as { form?: unknown } | undefined)?.form;
  for (const part of parts) {
    // A bespoke model lays no levels of its own: its levels are its style recipe's, which it yields to
    // once arranged (L7) — read off that recipe, one level minted.
    const subject: Product = isBespoke ? { ...product, appearance: { ...product.appearance!, arrange: { [part.key]: { levels: [{ id: "0" }] } } } } : product;
    const raw = levelViews(isBespoke ? itemScene(subject).scene : before, part.key, style);
    if (!raw.length) continue; // one candle, a row: the build lays no levels of this part
    // The card's heights are in the frame they are typed in (./level-heights.ts).
    const views = part.fields.includes("height") ? typedLevelHeights(subject, part.key, style, raw) : raw;
    rowsSeen++;
    if (isBespoke) bespoke.push(`${key} ${part.key}`);
    const runs0 = runsOf(before, part.key);
    // The card's grey IS the build: every level's height, as the card reads it, typed back leaves every
    // level where it stood (a readout a strand, a cup or an arm's rise could drag would move the piece).
    if (part.fields.includes("height")) {
      const typedBack = levelViews(itemScene({ ...product, appearance: { ...product.appearance!, arrange: { [part.key]: { levels: views.map((v) => ({ id: v.id, heightMm: Math.round(v.z) })) } } } }).scene, part.key, style);
      const moved = raw.findIndex((v, j) => !typedBack[j] || Math.abs(typedBack[j].z - v.z) > 1);
      if (moved >= 0) fail(`${key} ${part.key}: level ${moved + 1}'s height typed back as read (${Math.round(views[moved].z)} mm) moves it ${Math.round((typedBack[moved]?.z ?? NaN) - raw[moved].z)} mm`);
      edits++;
    }
    const pairs = editsOf(part, kind, style, views);
    let turnedOnce = false;
    for (const [what, a] of pairs) {
      edits++;
      const p: Product = { ...product, appearance: { ...product.appearance!, arrange: { [part.key]: a } } };
      let s: Scene;
      try {
        s = itemScene(p).scene;
      } catch (e) {
        fail(`${key} ${part.key}: ${what} threw — ${(e as Error).message}`);
        continue;
      }
      const changed = sceneHash(s) !== hash0;
      if (what.startsWith("turned")) {
        // The flip is one of the two: whichever the level is not already at.
        if (changed) turnedOnce = true;
        if (what === "turned back" && !turnedOnce) fail(`${key} ${part.key}: neither turn changes the build`);
      } else if (!changed) fail(`${key} ${part.key}: ${what} changes nothing`);
      if (!finite(s)) fail(`${key} ${part.key}: ${what} builds a NaN or an infinity`);
      if (extent(s) > 4 * size0) fail(`${key} ${part.key}: ${what} grows past 4× (${Math.round(size0)} → ${Math.round(extent(s))} mm)`);
      if (stones(s) > STONES_MAX) fail(`${key} ${part.key}: ${what} strings ${stones(s)} stones`);
      if (part.key === "arms") {
        const after = levelViews(s, "arms");
        const sum = after.reduce((t, v) => t + (v.count ?? 0), 0);
        if (sum !== runsOf(s, "arms")) fail(`${key}: ${what} lays ${runsOf(s, "arms")} arm runs for levels counting ${sum}`);
        // Every arm that carried a flame still does (a bare candelabrum carries none).
        if (lit0 >= runs0 && flames(s) < sum) fail(`${key}: ${what} — ${sum} arms, only ${flames(s)} flames`);
      }
    }
  }
}

if (failed) {
  console.error(`check:scene-arrange-rows — ${failed} failed`);
  process.exit(1);
}
assert(rowsSeen > 20, `${rowsSeen} rows' parts laid in levels, ${edits} edits — every one changes the build, finite, within 4×, its arms counted and lit, ≤ ${STONES_MAX} stones`);
assert(bespoke.length > 0, `…bespoke chandeliers among them yield to their style's recipe (${bespoke.length}: ${bespoke.slice(0, 4).join(", ")}…)`);
console.log(`check:scene-arrange-rows — ok (${Date.now() - started} ms)`);
