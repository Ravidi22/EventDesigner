// npm run check:item-parity — the 3D parity guard in CI (item editor plan 1): every seeded supplier
// row in every shade and every base-library item builds the one-item scene it built when the baseline
// was written (scripts/data/parity/item-scenes.json), and none of them throws or builds nothing.
// A change that is MEANT to move rows re-writes the baseline in the same commit
// (`npx tsx scripts/scene-parity.ts --write`) and says which rows moved and why. What is hashed and
// how is ./scene-parity-core.ts.
import { builtSomething, buildParity, compareParity, EMPTY, readBaseline, type ParityRow } from "./scene-parity-core";
import type { Scene } from "@/lib/scene/types";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`check:item-parity FAILED — ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

// ── the comparison itself ─────────────────────────────────────────────────────────────────────────
// A row that fails to build fails the comparison even when the baseline failed the same way; an
// empty one too; a moved, new or gone row is moved.
const row = (hash: string): ParityRow => ({ name: "r", hash });
{
  const same = compareParity({ a: row("h1") }, { a: row("h1") });
  assert(same.moved === 0 && same.failed === 0 && same.lines.length === 0, "an unchanged row passes and prints nothing");
  const broken = compareParity({ a: row("FAIL boom") }, { a: row("FAIL boom") });
  assert(broken.failed === 1 && broken.lines[0].startsWith("FAIL  a") && broken.lines[0].includes("boom"), "a row failing identically in both runs is printed and failed, never 'unchanged'");
  const empty = compareParity({ a: row(EMPTY) }, { a: row(EMPTY) });
  assert(empty.failed === 1 && empty.lines[0].includes("built nothing"), "a row that builds nothing but the room is a failure");
  const moved = compareParity({ a: row("h1"), b: row("h2") }, { a: row("h9"), c: row("h3") });
  assert(moved.moved === 3 && moved.lines.join("|") === "MOVED a r|GONE  b r|NEW   c r", "moved, gone and new rows are each listed and counted");
  const room: Scene = { nodes: [{ kind: "body", id: "g", parts: [{ shape: "box", w: 1, d: 1, h: 1, at: { x: 0, y: 0, z: 0 } }], material: { colour: "#ffffff", kind: "matte" }, instances: [{ at: { x: 0, y: 0, z: 0 }, rotationDeg: 0 }], tag: { type: "ground" } }], bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1, widthMm: 1, heightMm: 1 }, roofedMm: null, stats: { bodies: 1, instances: 1, emitters: 0 } };
  assert(!builtSomething(room), "a scene of the room alone (its ground) built nothing");
  assert(builtSomething({ ...room, nodes: [...room.nodes, { ...(room.nodes[0] as Extract<Scene["nodes"][number], { kind: "body" }>), id: "i", tag: { type: "item" } }] }), "a scene with the item's body in it built something");
}

// ── the catalog against its baseline ──────────────────────────────────────────────────────────────
const started = Date.now();
const now = buildParity();
const report = compareParity(readBaseline(), now);
for (const line of report.lines) console.log(line);
const shaded = Object.keys(now).filter((k) => k.includes("@")).length;
console.log(`  ${report.compared} scenes (${shaded} supplier shades, ${report.compared - shaded} base items and unshaded rows) built and hashed in ${Date.now() - started} ms`);
assert(report.failed === 0, `every row builds (${report.failed} failed)`);
assert(report.moved === 0, `no row moved from the baseline (${report.moved} moved — if that was meant, re-write it: npx tsx scripts/scene-parity.ts --write)`);
