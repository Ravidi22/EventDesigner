// npm run check:scene-curtain-ties — a curtain tied on its rod, and a rod at the ceiling, in the room
// (spec docs/superpowers/specs/2026-12-25-star-tent-and-rod-ties-design.md §4). Its own file: the
// fixture primes the catalog, which nothing a page imports may do.
import { buildScene } from "./build";
import { fixtureInput } from "./fixture";
import type { BodyNode, Part, SceneInput } from "./types";
import { curtainLines, curtainLookPatch, newRailCurtain } from "@/lib/venues/curtain";
import type { StructureFeature } from "@/lib/venues/structure";
import { tieGatherMm, tieHeightMm, tiesCount, type CurtainTie, type TieAt, type TieLook } from "@/lib/studio/curtain-tie";
import { ROD_ABOVE_MM, railOver, rodCeilingClearanceMm, type RodRail } from "@/lib/studio/rail";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;

// The user's example: in the fixture's hall (4 m ceiling) a 3 m rod straight out from the west wall
// (x = 0) at y = 6 m — fixed to the wall by a bracket, hung from the ceiling, its height the
// ceiling's.
const base = fixtureInput(true);
const X0 = 60;
const L = 3000;
const rail: RodRail = { type: "rod", points: [{ x: X0, y: 6000 }, { x: X0 + L, y: 6000 }], heightMm: 2400, toCeiling: true, hung: true };
const made = newRailCurtain(base.structure, rail);
assert(!!made, "a curtain hangs on the rod");
const TOP = 4000 - rodCeilingClearanceMm(rail);

function inputWith(tie: CurtainTie | null, dropMm?: number): SceneInput {
  const f = { ...made!, id: "f-rod" } as StructureFeature;
  const curtain = { ...f, ...curtainLookPatch(f, { tie, ...(dropMm ? { dropMm } : {}) }) } as StructureFeature;
  return { ...base, structure: { ...base.structure, features: [...base.structure.features, curtain] } };
}
const partsOf = (input: SceneInput): Part[] =>
  buildScene(input)
    .nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.id === "f-rod")
    .flatMap((n) => n.parts);
type Of<S extends Part["shape"]> = Extract<Part, { shape: S }>;
const of = <S extends Part["shape"]>(parts: Part[], shape: S) => parts.filter((q): q is Of<S> => q.shape === shape);

// THE ROD AT THE CEILING, untied: one ribbon, the rod just under the roof, no posts, its hangers, its bracket.
{
  const parts = partsOf(inputWith(null));
  const ribbons = of(parts, "ribbon");
  assert(ribbons.length === 1 && near(ribbons[0].h, TOP), `untied: one ribbon from just under the ceiling (${ribbons[0]?.h} vs ${TOP})`);
  const rods = of(parts, "cylinder").filter((c) => c.tiltDeg === 90);
  assert(rods.length === 1 && near(rods[0].at.z, TOP + ROD_ABOVE_MM), "the rod lies just under the ceiling");
  const hangers = of(parts, "cylinder").filter((c) => !c.tiltDeg);
  assert(hangers.length === 2 && hangers.every((h) => near(h.at.z + h.h, 4000)), `a hung rod: hangers up to the ceiling (${hangers.length})`);
  const boxes = of(parts, "box");
  assert(!boxes.some((b) => b.at.z === 0 && b.h > 1000), "a hung rod stands on no post");
  assert(boxes.filter((b) => near(b.at.x, X0) && b.w === 70).length === 1, "its wall end sits in a bracket");
}

// HUNG AT A TYPED HEIGHT near the hall's 4 m ceiling (re-review of #200): never a post, and a hanger
// only as long as the gap over the rod — none where there is no gap. The plan's marks say the same.
{
  const typed = (heightMm: number, x = X0) => {
    const r: RodRail = { type: "rod", points: [{ x, y: 6000 }, { x: x + L, y: 6000 }], heightMm, hung: true };
    const f = { ...newRailCurtain(base.structure, r)!, id: "f-rod" } as StructureFeature;
    const input: SceneInput = { ...base, structure: { ...base.structure, features: [...base.structure.features, f] } };
    const parts = partsOf(input);
    const line = curtainLines(input.structure, f, railOver(input.structure, input.plan.all))[0];
    return {
      posts: of(parts, "box").filter((b) => b.at.z === 0).length,
      hangers: of(parts, "cylinder").filter((c) => !c.tiltDeg),
      drawn: { posts: line.posts?.length ?? 0, hangers: line.hangers?.length ?? 0 },
    };
  };
  const cases: [heightMm: number, hangers: number, gapMm: number, drawnHangers: number][] = [
    [3940, 2, 15, 2],
    [3950, 2, 5, 2],
    [3956, 0, 0, 2],
    [4000, 0, 0, 2],
    [4100, 0, 0, 0],
  ];
  for (const [heightMm, count, gapMm, drawnHangers] of cases) {
    const t = typed(heightMm);
    assert(t.posts === t.drawn.posts, `hung at ${heightMm}: the room and the plan agree on the posts (${t.posts} / ${t.drawn.posts})`);
    if (heightMm <= 4000) assert(t.posts === 0, `hung at ${heightMm}: no post (${t.posts})`);
    else assert(t.posts > 0, `hung at ${heightMm}, over the roof: posts`);
    assert(t.hangers.length === count && t.hangers.every((c) => near(c.h, gapMm) && c.h > 0), `hung at ${heightMm}: ${count} hangers of ${gapMm} mm (${t.hangers.map((c) => c.h)})`);
    assert(t.drawn.hangers === drawnHangers, `hung at ${heightMm}: the plan marks ${drawnHangers} hangers (${t.drawn.hangers})`);
  }
  const sky = typed(4000, 60000);
  assert(sky.posts > 0 && sky.posts === sky.drawn.posts && sky.hangers.length === 0 && sky.drawn.hangers === 0, `hung under open sky: posts (${sky.posts} / ${sky.drawn.posts})`);
}

// TIED, every way: closed at the rod, gathered to the bunch at the tie, down to the floor.
const W = tieGatherMm(L);
for (const at of ["start", "end", "both", "middle"] as TieAt[]) {
  const tie: CurtainTie = { at, heightMm: 1200 };
  const parts = partsOf(inputWith(tie));
  const sheets = of(parts, "sheet");
  assert(of(parts, "ribbon").length === 0, `${at}: the plain ribbon gives way to the tied cloth`);
  assert(sheets.length === (at === "both" ? 2 : 1), `${at}: one cloth, two for both sides`);
  // At the rod: the cloths together cover the rod end to end.
  const topXs = sheets.flatMap((s) => s.rows[0].map((v) => v.x));
  assert(near(Math.min(...topXs), X0, 2) && near(Math.max(...topXs), X0 + L, 2), `${at}: closed at the rod over its whole length`);
  assert(sheets.every((s) => near(s.rows[0][0].z, TOP)), `${at}: its top is the rod's`);
  // Never past the rod's ends.
  const allXs = sheets.flatMap((s) => s.rows.flatMap((r) => r.map((v) => v.x)));
  assert(Math.min(...allXs) >= X0 - 2 && Math.max(...allXs) <= X0 + L + 2, `${at}: no cloth past the rod's ends`);
  // At the tie each cloth is gathered to the bunch.
  const H = tieHeightMm(tie, TOP, 0);
  for (const s of sheets) {
    const row = s.rows.find((r) => near(r[0].z, H));
    assert(!!row, `${at}: a row at the tie`);
    const xs = row!.map((v) => v.x);
    assert(Math.max(...xs) - Math.min(...xs) <= W + 1, `${at}: gathered to ${W} at the tie (${Math.round(Math.max(...xs) - Math.min(...xs))})`);
    assert(near(s.rows[s.rows.length - 1][0].z, 0), `${at}: down to the floor`);
  }
  // One tie part per tie — the cloth's own band by default.
  const bands = of(parts, "box").filter((b) => near(b.at.z, H - 40));
  assert(bands.length === tiesCount(tie), `${at}: one band per tie (${bands.length})`);
}

// A short curtain's hem: the cloth stops at its drop.
{
  const parts = partsOf(inputWith({ at: "start", heightMm: 2500 }, 1800));
  const sheet = of(parts, "sheet")[0];
  assert(near(sheet.rows[sheet.rows.length - 1][0].z, TOP - 1800), "a short curtain stops at its drop");
}

// The look changes the part: brass a holdback, rope a cord and a tassel.
const looks: [TieLook | undefined, (p: Part[]) => number][] = [
  [undefined, (p) => of(p, "box").filter((b) => b.h === 80).length],
  ["brass", (p) => of(p, "box").filter((b) => b.h === 50).length],
  ["rope", (p) => of(p, "torus").length],
];
for (const [look, count] of looks) {
  const parts = partsOf(inputWith({ at: "both", heightMm: 1200, ...(look ? { look } : {}) }));
  assert(count(parts) === 2, `${look ?? "cloth"}: one tie part at each of both ties`);
  if (look === "rope") assert(of(parts, "cylinder").filter((c) => c.rBottom > c.rTop).length === 2, "rope: a tassel at each");
  if (look !== undefined) assert(of(parts, "box").filter((b) => b.h === 80).length === 0, `${look}: no cloth band beside it`);
}

// OUTDOORS, a wall holds a rod only when it reaches it (review of #200): a 2.4 m rod at a 1 m garden
// wall (no height typed — the default) stands on a post there; at a wall typed 2.6 m, a bracket.
{
  const yard = (heightMm?: number): SceneInput => {
    const structure = {
      ...base.structure,
      nodes: [...base.structure.nodes, { id: "y0", x: 60000, y: 0 }, { id: "y1", x: 60000, y: 8000 }],
      walls: [...base.structure.walls, { id: "yard", a: "y0", b: "y1", kind: "wall" as const, ...(heightMm ? { heightMm } : {}) }],
    };
    const low: RodRail = { type: "rod", points: [{ x: 60060, y: 4000 }, { x: 63000, y: 4000 }], heightMm: 2400 };
    const f = { ...newRailCurtain(structure, low)!, id: "f-rod" } as StructureFeature;
    return { ...base, structure: { ...structure, features: [...structure.features, f] } };
  };
  const heldAtWall = (input: SceneInput) => {
    const boxes = of(partsOf(input), "box").filter((b) => near(b.at.x, 60060));
    return { posts: boxes.filter((b) => b.at.z === 0).length, brackets: boxes.filter((b) => b.w === 70).length };
  };
  const garden = heldAtWall(yard());
  assert(garden.posts === 1 && garden.brackets === 0, `a 2.4 m rod at a garden wall stands on its post, no bracket in the air over the wall (${JSON.stringify(garden)})`);
  const short = heldAtWall(yard(2000));
  assert(short.posts === 1 && short.brackets === 0, "…and at a wall typed lower than the rod");
  const tall = heldAtWall(yard(2600));
  assert(tall.posts === 0 && tall.brackets === 1, `a wall that reaches the rod holds it by a bracket (${JSON.stringify(tall)})`);
}
console.log("scene curtain-ties self-check passed");
