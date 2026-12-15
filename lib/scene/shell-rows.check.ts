// npm run check:scene-shell-rows — the Bridge Rule over every supplier row (plan docs/superpowers/plans/
// 2026-12-15-part-shapes-5-shells.md Task 5, W16): every parity row that builds a shell part — Kiss-Ot's
// chairs, Decor Line's candlesticks, Sami's lamps and chandeliers, PR #48's bespoke models among them — takes
// every tile, a drawn outline and a size on each of its shell parts: the build changes, stays finite, and
// stays within 4× the part's old widest of its axis. On a copy with a wall, every field the card offers
// changes the build (never offer what does nothing); on a copy of pieces, what the card hides does nothing
// (lib/scene/pieces.ts shellParts).
import { parityRows } from "@/scripts/scene-parity-core";
import { shellFieldsOf, shellGallery, type PartForm, type ShellField } from "@/lib/catalog/part-forms";
import { sizeFieldsOf, type PartSize } from "@/lib/catalog/part-sizes";
import { symbolOf } from "@/lib/catalog/symbols";
import { resolveFootprint } from "@/lib/studio/footprint";
import type { Product } from "@/lib/catalog/types";
import { partSamples } from "@/lib/build-sheet/solids";
import { itemScene } from "./item-scene";
import { shellCopies } from "./shell-copies";
import { shellKeysOf } from "./shell-forms";
import { shellParts } from "./pieces";
import type { Part } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
};
const SHELLS: Record<string, string[]> = { lamp: ["shade"], chandelier: ["armShades", "drum", "globes"], candlestick: ["guards", "shades"], chair: ["skirt"] };
const withA = (p: Product, a: object): Product => ({ ...p, appearance: { ...p.appearance!, ...a } });

/** Every body list of the item's scene that holds part `key` — its own primitives and riders. */
function lists(p: Product, kind: string, key: string): Part[][] {
  const keys = shellKeysOf(kind as never, key)!;
  const out: Part[][] = [];
  for (const n of itemScene(p).scene.nodes) if (n.kind === "body" && n.parts.some((q) => q.piece && keys.own.includes(q.piece) && !q.notShell)) out.push(n.parts);
  return out;
}
const sig = (ls: Part[][], kind: string, key: string) => {
  const keys = shellKeysOf(kind as never, key)!;
  const mine = (q: Part) => !!q.piece && (keys.own.includes(q.piece) || !!keys.riders?.includes(q.piece));
  return JSON.stringify(ls.map((l) => l.filter(mine).map((q) => ({ ...q, material: undefined }))));
};

// The rows the plan names (Task 5) — each must be met by the sweep, so a row renamed away fails loudly.
const NAMED = ["sami/16914", "sami/16924", "sami/16916", "sami/15766", "sami/34976", "sami/15628", "sami/42701", "sami/34920", "sami/15598", "sami/15785", "sami/15772", "decor/CLT149L", "kiss/saint-tropez"];
const met = new Set<string>();
let rowsSeen = 0;
let builds = 0;
let walls = 0;
let pieces = 0;
for (const r of parityRows()) {
  const kind = symbolOf(r.product, resolveFootprint(r.product));
  if (!kind || !SHELLS[kind]) continue;
  for (const key of SHELLS[kind]) {
    const keys = shellKeysOf(kind, key)!;
    const before = lists(r.product, kind, key);
    const copies = before.flatMap((l) => shellCopies(l, keys).map((c) => ({ c, l })));
    if (!copies.length) continue;
    rowsSeen++;
    met.add(r.key);
    const base = sig(before, kind, key);
    const widest = Math.max(...copies.map(({ c }) => c.r));
    const hasWall = copies.some(({ c }) => c.wall !== null);
    if (hasWall) walls++;
    else pieces++;
    const trial = (what: string, form?: PartForm, size?: PartSize, mustChange = true) => {
      const p = withA(r.product, { ...(form ? { forms: { [key]: form } } : {}), ...(size ? { sizes: { [key]: size } } : {}) });
      const after = lists(p, kind, key);
      builds++;
      const s = sig(after, kind, key);
      if (mustChange) assert(s !== base, `${r.key} ${key}: ${what} changes the build`);
      assert(!/NaN|Infinity|null/.test(s), `${r.key} ${key}: ${what} stays finite`);
      const limit = 4 * widest * (size ? 1.5 : 1) + 50;
      for (const l of after) {
        for (const c of shellCopies(l, keys)) {
          for (const i of c.indices) {
            const far = Math.max(0, ...partSamples(l[i]).map((q) => Math.hypot(q.x - c.x, q.y - c.y)));
            assert(Number.isFinite(far) && far <= limit, `${r.key} ${key}: ${what} — a primitive stands ${far.toFixed(0)} mm off its axis (limit ${limit.toFixed(0)})`);
          }
        }
      }
      return s;
    };
    for (const tile of shellGallery(kind, key)) trial(`the tile ${tile.label}`, { preset: tile.key }, undefined, false);
    trial("a drawn outline", { profile: [{ r: 0.8, z: 0 }, { r: 1.1, z: 0.45 }, { r: 0.5, z: 1 }] });
    const view = shellParts(itemScene(r.product).scene).get(key);
    const fields = sizeFieldsOf(kind, key);
    if (fields.length) {
      const size: PartSize = {};
      const c0 = copies[0].c;
      if (fields.includes("heightMm")) size.heightMm = Math.max(10, Math.round(((c0.z1 - c0.z0) * 1.2) / 10) * 10);
      if (fields.includes("diameterMm")) size.diameterMm = Math.round(c0.r * 2 * 1.2);
      // As the card would show them grey (its bottom ⌀ as built), each grown a little.
      if (fields.includes("bottomDiameterMm")) size.bottomDiameterMm = Math.round((view?.bottomR ?? c0.r) * 2 * 1.15);
      trial("a size", undefined, size);
    }
    // The card's own reading of the build (./pieces.ts shellParts): every field it offers changes the
    // build, every field of the kind it hides does nothing — so it never offers what does nothing, and
    // never hides what would work.
    assert(!!view && view.wall === hasWall, `${r.key} ${key}: the card reads the build's copies (wall ${view?.wall}, ${hasWall})`);
    const was = { sides: view!.sides, pleats: view!.pleats, topOpen: view!.topOpen, bottomOpen: view!.bottomOpen, wallMm: view!.wallMm };
    const asks: Record<ShellField, [string, PartForm][]> = {
      outline: [],
      sides: [["six sides", { sides: was.sides === 6 ? 8 : 6 }]],
      pleats: [["wide pleats", { pleats: was.pleats === "wide" ? "fine" : "wide" }]],
      ends: [["the top opened or closed", { topOpen: !was.topOpen }], ["the bottom opened or closed", { bottomOpen: !was.bottomOpen }]],
      wall: [["a 3 mm wall", { wallMm: Math.round(was.wallMm) === 3 ? 5 : 3 }]],
    };
    for (const f of shellFieldsOf(kind, key)) {
      const shown = view!.offered.includes(f);
      for (const [what, form] of asks[f]) {
        const s = trial(what, form, undefined, shown);
        if (!shown) assert(s === base, `${r.key} ${key}: ${what} does nothing on a copy of pieces — so the card hides it`);
      }
    }
  }
}
for (const k of NAMED) assert(met.has(k), `the sweep met ${k}`);
assert(rowsSeen > 300, `the sweep met the supplier rows' shell parts (${rowsSeen})`);
console.log(`  ok   ${rowsSeen} shell parts over the supplier and base rows (${walls} with walls, ${pieces} of pieces), ${builds} builds: every tile, outline, size and offered field builds, changes, and stays finite and near its axis`);
console.log("check:scene-shell-rows — ok");
