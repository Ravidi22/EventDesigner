// npm run check:scene-stones — one stone's primitives (./stone-parts.ts), measured as the build sheet
// measures a build (lib/build-sheet/solids.ts `solidsOf` → `grounded`), except the k9: a `blob` is a
// lumped ball whose real surface solidsOf only sketches, so its bounds are read from the primitive's own
// fields (`blobBox` — the viewer's own icosahedron and lump field; check:scene-geometry holds it to three).
// Plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 2.
import { grounded, solidsOf, type Solid } from "@/lib/build-sheet/solids";
import { STONE_SHAPES, STONE_SHAPE_KEYS, type CustomStone, type Stone, type StoneShape } from "@/lib/catalog/stones";
import { selfIntersects } from "@/lib/studio/geometry";
import { normalizeScene, sceneHash } from "./parity";
import { STONE_LINK_MM, blobBox, capFits, insetOutline, stoneParts } from "./stone-parts";
import type { MaterialRef, Part, Scene, Vec3 } from "./types";

let failed = 0;
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.error("FAIL", msg);
  } else console.log("ok  ", msg);
};
const near = (a: number, b: number, tol = 0.5) => Math.abs(a - b) <= tol;
const f1 = (n: number) => n.toFixed(2);

const CRYSTAL: MaterialRef = { colour: "#f4f6ff", kind: "crystal" };
const HANG: Vec3 = { x: 120, y: -40, z: 1500 };
/** A leaf drawn about its hang point, its top AT the hang point: 30 wide, 60 long → aspect 0.5. */
const LEAF: CustomStone = {
  id: "leaf",
  name: "עלה",
  outline: [{ x: 0, y: 0 }, { x: 15, y: -20 }, { x: 0, y: -60 }, { x: -15, y: -20 }],
  thicknessMm: 6,
  facet: "polished",
  hang: "top",
};
const FLAT_LEAF: CustomStone = { ...LEAF, id: "flat", facet: "flat" };
const CUSTOM: readonly CustomStone[] = [LEAF, FLAT_LEAF];

const stoneOf = (shape: StoneShape, sizeMm: number, customId?: string): Stone => (shape === "custom" ? { shape, sizeMm, customId: customId ?? "leaf" } : { shape, sizeMm });

const sceneOf = (parts: Part[]): Scene => ({
  nodes: [{ kind: "body", id: "s", parts, material: CRYSTAL, instances: [{ at: { x: 0, y: 0, z: 0 }, rotationDeg: 0 }], tag: { type: "item" } }],
  bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1, widthMm: 1, heightMm: 1 } as Scene["bounds"],
  roofedMm: null,
  stats: { bodies: 1, instances: 1, emitters: 0 },
});

type Box = { min: Vec3; max: Vec3 };
const union = (boxes: Box[]): Box => ({
  min: { x: Math.min(...boxes.map((b) => b.min.x)), y: Math.min(...boxes.map((b) => b.min.y)), z: Math.min(...boxes.map((b) => b.min.z)) },
  max: { x: Math.max(...boxes.map((b) => b.max.x)), y: Math.max(...boxes.map((b) => b.max.y)), z: Math.max(...boxes.map((b) => b.max.z)) },
});
/** A stone's box in the body's frame: a blob's from its fields, every other part as the build sheet reads it. */
function boxOf(parts: Part[]): Box {
  const boxes: Box[] = [];
  const rest: Part[] = [];
  for (const p of parts) {
    if (p.shape === "blob") boxes.push(blobBox(p));
    else rest.push(p);
  }
  if (rest.length) boxes.push(...solidsOf(sceneOf(rest)).map((s: Solid) => s.box));
  return union(boxes);
}
/** The same box grounded, as the build sheet reads a build (z from 0, centred on its plan box). */
function groundedSize(parts: Part[]): { w: number; d: number; h: number } {
  const blob = parts.find((p) => p.shape === "blob");
  if (blob) {
    const b = boxOf(parts);
    return { w: b.max.x - b.min.x, d: b.max.y - b.min.y, h: b.max.z - b.min.z };
  }
  const g = union(grounded(solidsOf(sceneOf(parts))).map((s) => s.box));
  assert(near(g.min.z, 0, 1e-6), "grounded stands on z 0");
  return { w: g.max.x - g.min.x, d: g.max.y - g.min.y, h: g.max.z - g.min.z };
}
const finiteDeep = (v: unknown): boolean =>
  typeof v === "number" ? Number.isFinite(v) : Array.isArray(v) ? v.every(finiteDeep) : v && typeof v === "object" ? Object.values(v).every(finiteDeep) : true;

assert(STONE_LINK_MM === 1.5, "the link's radius is 1.5 mm");

// ── every shape at 14, 38 and 80 mm: its size along z, its width and depth, its top at the hang point ──
for (const shape of STONE_SHAPE_KEYS) {
  for (const size of [14, 38, 80]) {
    const parts = stoneParts(stoneOf(shape, size), HANG, 0, 0, CRYSTAL, CUSTOM, 7);
    const tag = `${shape} ${size}`;
    assert(parts.length >= 1 && parts.length <= 2, `${tag}: ${parts.length} part(s), at most 2`);
    assert(finiteDeep(parts), `${tag}: every number finite`);
    assert(parts.every((p) => p.stone?.shape === shape && p.stone.sizeMm === size), `${tag}: every part carries its stone`);
    assert(parts.every((p) => p.material === CRYSTAL), `${tag}: every part in the stone's material`);
    const def = STONE_SHAPES[shape];
    const wantW = shape === "custom" ? size * 0.5 : (def.width ?? 0) * size;
    const wantD = shape === "custom" ? LEAF.thicknessMm : (def.depth ?? 0) * size;
    const s = groundedSize(parts);
    // A k9 is a lumped ball: one radius across, so its width and depth are its MEAN across (each within 15 %).
    if (shape === "k9") {
      assert(near((s.w + s.d) / 2, wantW), `${tag}: across ${f1((s.w + s.d) / 2)} ≈ ${f1(wantW)} (mean of ${f1(s.w)} and ${f1(s.d)})`);
      assert(Math.abs(s.w - wantW) <= 0.15 * wantW && Math.abs(s.d - wantD) <= 0.15 * wantD, `${tag}: each of width ${f1(s.w)} and depth ${f1(s.d)} within 15 % of ${f1(wantW)}`);
    } else {
      assert(near(s.w, wantW), `${tag}: width ${f1(s.w)} ≈ ${f1(wantW)}`);
      assert(near(s.d, wantD), `${tag}: depth ${f1(s.d)} ≈ ${f1(wantD)}`);
    }
    assert(near(s.h, size), `${tag}: height ${f1(s.h)} ≈ ${size}`);
    const raw = boxOf(parts);
    assert(near(raw.max.z, HANG.z), `${tag}: its top ${f1(raw.max.z)} at the hang point ${HANG.z}`);
  }
}

// ── the facets: cut = a chamfer 0.45 of the depth, 1 segment; polished 0.3, 3 segments; flat none ──
{
  const oct = stoneParts(stoneOf("octagon", 38), HANG, 0, 0, CRYSTAL, CUSTOM, 0)[0];
  assert(oct.shape === "panel" && !!oct.bevel && near(oct.bevel.mm, 0.45 * 19, 1e-6) && oct.bevel.segments === 1, `an octagon is cut: a bevel of 0.45 × its depth, 1 segment (${oct.shape === "panel" ? JSON.stringify(oct.bevel) : oct.shape})`);
  // Every built-in cut shape takes the asked chamfer whole, at every size (its outline is cut to fit it).
  for (const shape of ["octagon", "pear", "drop", "square", "star"] as const) {
    for (const size of [14, 38, 80]) {
      const p = stoneParts(stoneOf(shape, size), HANG, 0, 0, CRYSTAL, CUSTOM, 0)[0];
      const want = 0.45 * (STONE_SHAPES[shape].depth ?? 0) * size;
      assert(p.shape === "panel" && !!p.bevel && near(p.bevel.mm, want, 1e-6), `${shape} ${size}: the whole cut chamfer, ${f1(want)} mm (${p.shape === "panel" ? f1(p.bevel?.mm ?? 0) : ""})`);
    }
  }
  const leaf = stoneParts(stoneOf("custom", 38, "leaf"), HANG, 0, 0, CRYSTAL, CUSTOM, 0)[0];
  assert(leaf.shape === "panel" && !!leaf.bevel && leaf.bevel.segments === 3 && leaf.bevel.mm <= 0.3 * 6 + 1e-9 && leaf.bevel.mm > 0, `a polished drawn stone: a bevel of at most 0.3 × its thickness, 3 segments (${leaf.shape === "panel" ? JSON.stringify(leaf.bevel) : ""})`);
  const flat = stoneParts(stoneOf("custom", 38, "flat"), HANG, 0, 0, CRYSTAL, CUSTOM, 0)[0];
  assert(flat.shape === "panel" && flat.bevel === undefined, "a flat drawn stone has no bevel");
  for (const shape of ["sphere", "cylinder", "blob"] as const) {
    const p = STONE_SHAPE_KEYS.map((k) => stoneParts(stoneOf(k, 38), HANG, 0, 0, CRYSTAL, CUSTOM, 0)[0]).filter((q) => q.shape === shape);
    assert(p.length > 0 && p.every((q) => !("bevel" in q)), `a ${shape} stone has no bevel`);
  }
  // A bevel never turns the cap inside out: the star's (sharp points) is cut back until its inset cap is simple.
  for (const shape of STONE_SHAPE_KEYS) {
    for (const size of [14, 80]) {
      const p = stoneParts(stoneOf(shape, size), HANG, 0, 0, CRYSTAL, CUSTOM, 0)[0];
      if (p.shape !== "panel" || !p.bevel) continue;
      assert(2 * p.bevel.mm < p.thicknessMm, `${shape} ${size}: the bevel leaves a core (${f1(p.bevel.mm)} of ${f1(p.thicknessMm)})`);
      const cap = insetOutline(p.face[0].outline, p.bevel.mm);
      assert(!!cap && !selfIntersects(cap) && capFits(p.face[0].outline, p.bevel.mm), `${shape} ${size}: its inset cap is a simple outline inside the face`);
    }
  }
  const star = stoneParts(stoneOf("star", 38), HANG, 0, 0, CRYSTAL, CUSTOM, 0)[0];
  // Three moves a sharp point in by at most √2 of the bevel, so even the star's points keep a cap at the
  // asked depth; a thin drawn stone is cut back (below). check:scene-geometry turns no cap triangle over.
  assert(star.shape === "panel" && !!star.bevel && star.bevel.mm <= 0.45 * 0.4 * 38 + 1e-9 && capFits(star.face[0].outline, star.bevel.mm), `the star's bevel fits its face (${star.shape === "panel" ? f1(star.bevel?.mm ?? 0) : ""})`);
  // A sliver drawn 4 mm wide and 60 long, cut, 20 thick: the asked 9 mm chamfer would pass through it.
  const sliver: CustomStone = { ...LEAF, id: "sliver", outline: [{ x: 0, y: 0 }, { x: 2, y: -30 }, { x: 0, y: -60 }, { x: -2, y: -30 }], thicknessMm: 20, facet: "cut" };
  const sl = stoneParts(stoneOf("custom", 60, "sliver"), HANG, 0, 0, CRYSTAL, [sliver], 0)[0];
  assert(!capFits(sl.shape === "panel" ? sl.face[0].outline : [], 0.45 * 20), "a sliver's cap at the asked 0.45 × thickness would turn over");
  assert(sl.shape === "panel" && (!sl.bevel || (sl.bevel.mm < 0.45 * 20 && capFits(sl.face[0].outline, sl.bevel.mm))), `a sliver's bevel is cut back until it fits (${sl.shape === "panel" ? f1(sl.bevel?.mm ?? 0) : ""})`);
}

// ── turnDeg turns the face on the plan ──
{
  const s = groundedSize(stoneParts(stoneOf("drop", 80), HANG, 90, 0, CRYSTAL, CUSTOM, 0));
  assert(near(s.w, 0.35 * 80) && near(s.d, 0.5 * 80) && near(s.h, 80), `turned 90°, a drop's width lies along y (${f1(s.w)} × ${f1(s.d)} × ${f1(s.h)})`);
}

// ── rollDeg 90 lays the hanging axis level, about the hang point ──
for (const shape of ["octagon", "drop", "prism", "ball", "custom"] as const) {
  const parts = stoneParts(stoneOf(shape, 80), HANG, 0, 90, CRYSTAL, CUSTOM, 0);
  const b = boxOf(parts);
  const across = shape === "custom" ? 40 : (STONE_SHAPES[shape].width ?? 0) * 80;
  assert(near(b.max.x - b.min.x, 80) && near(b.max.z - b.min.z, across), `${shape} rolled 90°: its long axis level (${f1(b.max.x - b.min.x)} across, ${f1(b.max.z - b.min.z)} high)`);
  assert(near(b.min.x, HANG.x) && near((b.min.z + b.max.z) / 2, HANG.z), `${shape} rolled 90°: it swings about its hang point, its foot toward +x (x from ${f1(b.min.x)}, mid z ${f1((b.min.z + b.max.z) / 2)})`);
}
{
  const oct = groundedSize(stoneParts(stoneOf("octagon", 80), HANG, 0, 90, CRYSTAL, CUSTOM, 0));
  assert(near(oct.w, 80) && near(oct.h, 80) && near(oct.d, 40), `an octagon rolled 90° keeps its face in the face's plane (${f1(oct.w)} × ${f1(oct.d)} × ${f1(oct.h)})`);
  const half = boxOf(stoneParts(stoneOf("drop", 80), HANG, 0, 45, CRYSTAL, CUSTOM, 0));
  assert(half.max.x > HANG.x + 30 && half.max.z <= HANG.z + 15, "a drop rolled 45° swings its foot out toward +x");
  // A prism's hexagon turns as one with its roll: upright and rolled the least, the same turn on the plan.
  type Cyl = Extract<Part, { shape: "cylinder" }>;
  const [up] = stoneParts(stoneOf("prism", 80), HANG, 30, 0, CRYSTAL, CUSTOM, 0) as Cyl[];
  const [eps] = stoneParts(stoneOf("prism", 80), HANG, 30, 1e-6, CRYSTAL, CUSTOM, 0) as Cyl[];
  assert(up.shape === "cylinder" && up.rotDeg === eps.rotDeg && up.rotDeg === 120 && (up.tiltDeg ?? 0) === 0, `a prism upright and rolled 1e-6°: one turn (${up.rotDeg}°, ${eps.rotDeg}°) — its hexagon never jumps`);
}

// ── a custom stone: its outline's aspect, its own thickness ──
{
  const s = groundedSize(stoneParts(stoneOf("custom", 38, "leaf"), HANG, 0, 0, CRYSTAL, CUSTOM, 0));
  assert(near(s.w, 19) && near(s.h, 38) && near(s.d, 6), `a drawn leaf at 38: 19 × 38, 6 thick (${f1(s.w)} × ${f1(s.h)}, ${f1(s.d)})`);
  const wide: CustomStone = { ...LEAF, id: "wide", outline: [{ x: -40, y: 0 }, { x: 40, y: 0 }, { x: 0, y: -20 }], thicknessMm: 12 };
  const w = groundedSize(stoneParts(stoneOf("custom", 30, "wide"), HANG, 0, 0, CRYSTAL, [wide], 0));
  assert(near(w.w, 120) && near(w.h, 30) && near(w.d, 12), `a wide drawn stone keeps its 4:1 (${f1(w.w)} × ${f1(w.h)}, ${f1(w.d)})`);
  const name = stoneParts(stoneOf("custom", 30, "leaf"), HANG, 0, 0, CRYSTAL, CUSTOM, 0)[0].stone;
  assert(name?.shape === "custom" && name.name === "עלה", "a drawn stone's part carries its name");
  const lost = stoneParts({ shape: "custom", sizeMm: 30, customId: "gone" }, HANG, 0, 0, CRYSTAL, CUSTOM, 0);
  const oct = stoneParts(stoneOf("octagon", 30), HANG, 0, 0, CRYSTAL, CUSTOM, 0);
  assert(JSON.stringify(lost) === JSON.stringify(oct), "a drawn stone the row no longer holds is built as an octagon of its size");
}

// ── seed changes a k9 and nothing else ──
for (const shape of STONE_SHAPE_KEYS) {
  const a = JSON.stringify(stoneParts(stoneOf(shape, 38), HANG, 30, 10, CRYSTAL, CUSTOM, 1));
  const b = JSON.stringify(stoneParts(stoneOf(shape, 38), HANG, 30, 10, CRYSTAL, CUSTOM, 2));
  assert(shape === "k9" ? a !== b : a === b, shape === "k9" ? "a k9 differs by its seed" : `a ${shape} ignores the seed`);
}

// ── `stone` is not geometry: the parity guard strips it ──
{
  const parts = STONE_SHAPE_KEYS.flatMap((k) => stoneParts(stoneOf(k, 38), HANG, 0, 0, CRYSTAL, CUSTOM, 3));
  const bare = parts.map((p) => {
    const { stone: _stone, ...rest } = p;
    return rest as Part;
  });
  assert(sceneHash(sceneOf(parts)) === sceneHash(sceneOf(bare)), "a stone tag changes no parity hash");
  assert(!normalizeScene(sceneOf(parts)).includes("\"stone\""), "no stone key survives normalising");
}

if (failed) {
  console.error(`check:scene-stones — ${failed} failed`);
  process.exit(1);
}
console.log("check:scene-stones — ok");
