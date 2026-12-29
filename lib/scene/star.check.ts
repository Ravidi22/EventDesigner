// npm run check:scene-star — a star tent in the room (spec docs/superpowers/specs/2026-12-25-star-
// tent-and-rod-ties-design.md §4). Its own file: the fixture primes the catalog, which nothing a page
// imports may do.
import { buildScene } from "./build";
import { fixtureInput } from "./fixture";
import type { BodyNode, Part, SceneInput } from "./types";
import type { Placement } from "@/lib/design-document/types";
import type { StarRail } from "@/lib/studio/rail";
import { clothRuns, runLights, starGores } from "@/lib/studio/ceiling-cloth";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

// The fixture's hall has a 4 m ceiling; the star hangs from 3.9 m over (6, 6) m, 8 arms of 3 m.
const base = fixtureInput(true);
const STAR: StarRail = { type: "star", centre: { x: 6000, y: 6000 }, rimMm: 3000, arms: 8, turnDeg: 0, heightMm: 3900 };
const withStar = (rail: StarRail): SceneInput => {
  const p: Placement = { id: "p-star", variantId: "v-drape-ivory", layer: "ceiling", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, rail };
  return { ...base, doc: { ...base.doc, placements: [...base.doc.placements, p] } };
};
const starOf = (input: SceneInput) => {
  const scene = buildScene(input);
  const bodies = scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.id === "p-star");
  return { scene, parts: bodies.flatMap((b) => b.parts) };
};
type Of<S extends Part["shape"]> = Extract<Part, { shape: S }>;
const of = <S extends Part["shape"]>(parts: Part[], shape: S) => parts.filter((q): q is Of<S> => q.shape === shape);

// OPEN: a swag sheet per arm, and ONE rosette at the centre, at its height.
{
  const { parts } = starOf(withStar(STAR));
  assert(of(parts, "sheet").length === 8, `open: a swag per arm (${of(parts, "sheet").length})`);
  const tori = of(parts, "torus");
  assert(tori.length === 1 && tori[0].at.x === 6000 && tori[0].at.y === 6000 && tori[0].at.z < 3900 && tori[0].at.z > 3500, "one rosette, over the centre, just under its height");
  assert(of(parts, "sphere").length === 1, "…its knot, and no lights unless asked");
  // Every sheet starts at the centre's height and ends at the rim's (80 cm lower).
  for (const s of of(parts, "sheet")) {
    const zs = s.rows.flat().map((v) => v.z);
    assert(Math.max(...zs) <= 3900 + 1 && Math.max(...zs) > 3800, "each arm hangs from the centre's height");
  }
}

// Twelve arms, twelve swags.
assert(of(starOf(withStar({ ...STAR, arms: 12 })).parts, "sheet").length === 12, "twelve arms, twelve swags");

// Lights woven in: one bulb per runLights point on every arm, each a glow.
{
  const lit: StarRail = { ...STAR, lights: true };
  const { parts } = starOf(withStar(lit));
  const want = clothRuns(lit).reduce((n, r) => n + runLights(r).length, 0);
  assert(want > 0 && of(parts, "sphere").length === want + 1, `lights: a bulb per point on every arm (+ the knot) — ${of(parts, "sphere").length} vs ${want + 1}`);
}

// CLOSED: a gore sheet per pair of arms, a seam down every arm, no swags; each gore sags to its own
// depth at its middle, its edges on the centre and the rim.
{
  const tent: StarRail = { ...STAR, closed: true };
  const { parts } = starOf(withStar(tent));
  const sheets = of(parts, "sheet");
  assert(sheets.length === 8 && of(parts, "cylinder").length === 8, `closed: eight gores and eight seams (${sheets.length}, ${of(parts, "cylinder").length})`);
  const g0 = starGores(tent)[0];
  const zs = sheets[0].rows.flat().map((v) => v.z);
  const mean = (g0.heights[0] + g0.heights[1] + g0.heights[2]) / 3;
  assert(Math.max(...zs) <= 3900 + 1 && near(Math.min(...zs), Math.min(3100, mean - g0.sagMm), 60), `each gore hangs from the centre down to the rim and sags at its middle (${Math.round(Math.min(...zs))})`);
  assert(of(parts, "torus").length === 1, "the rosette over a closed star too");
  const lit: StarRail = { ...tent, lights: true };
  const want = clothRuns(lit).reduce((n, r) => n + runLights(r).length, 0);
  assert(want > 0 && of(starOf(withStar(lit)).parts, "sphere").length === want + 1, "closed, its lights still run down every arm");
}

// TAILS: a tied strip at every arm's end, reaching the floor, one cloth band round each bunch.
{
  const { parts } = starOf(withStar({ ...STAR, tails: { tieMm: 1000 } }));
  const sheets = of(parts, "sheet");
  const floor = sheets.filter((q) => Math.min(...q.rows.flat().map((v) => v.z)) < 1);
  assert(sheets.length === 16 && floor.length === 8, `eight swags and eight tails, the tails to the floor (${sheets.length}, ${floor.length})`);
  const ties = of(parts, "box").filter((q) => q.h === 80);
  assert(ties.length === 8 && ties.every((q) => near(q.at.z, 1000 - 40, 1)), "one tie round each tail's bunch, at the typed height");
}

// "עד הקירות" in the hall (0..20 × 0..12 m): from (6, 6) m the arm along −x ends on the west wall's
// face, 6 m off — no longer the 3 m circle.
{
  const { parts } = starOf(withStar({ ...STAR, toWalls: true, arms: 4, turnDeg: 180 }));
  const xs = of(parts, "sheet").flatMap((q) => q.rows.flat().map((v) => v.x));
  assert(Math.min(...xs) < 200 && Math.min(...xs) > 0, `the west arm reaches the wall's face (${Math.round(Math.min(...xs))})`);
  assert(of(parts, "cylinder").length === 0, "indoors under the ceiling: no posts, no pole");
}

// The terrace's pergola is a roof: an end under it stands on nothing of its own.
{
  const { parts } = starOf(withStar({ ...STAR, centre: { x: 25000, y: 6000 }, rimMm: 2500, arms: 6, heightMm: 3000 }));
  assert(of(parts, "cylinder").length === 6, `the end under the pergola has no post (${of(parts, "cylinder").length})`);
}

// OUTDOORS, on the open terrace (20..30 m, kerbs, no roof), clear of its pergola: a post under every
// end, a pole under the centre — the pole to the centre's height, the posts to the rim's.
{
  const out: StarRail = { ...STAR, centre: { x: 26000, y: 8500 }, rimMm: 2000, arms: 6, heightMm: 3000 };
  const { parts } = starOf(withStar(out));
  const cyls = of(parts, "cylinder");
  const pole = cyls.filter((c) => c.at.x === 26000 && c.at.y === 8500);
  assert(cyls.length === 7 && pole.length === 1, `six posts and a centre pole (${cyls.length})`);
  assert(pole[0].h === 3000 + 60 && cyls.filter((c) => c !== pole[0]).every((c) => c.h === 3000 - 800 + 60 && c.at.z === 0), "the pole to the centre's height, each post to the rim's, from the ground");
  assert(pole[0].rBottom > cyls.find((c) => c !== pole[0])!.rBottom, "the pole is thicker than a post");
}

// OUTDOORS to a wall lower than its rim: the arm still ends there, on a post (review of #200); a wall
// that reaches the rim holds it.
{
  const yard = (heightMm?: number): SceneInput => {
    const input = withStar({ ...STAR, centre: { x: 64000, y: 4000 }, toWalls: true, arms: 4, turnDeg: 180 });
    return {
      ...input,
      structure: {
        ...input.structure,
        nodes: [...input.structure.nodes, { id: "y0", x: 60000, y: 0 }, { id: "y1", x: 60000, y: 8000 }],
        walls: [...input.structure.walls, { id: "yard", a: "y0", b: "y1", kind: "wall" as const, ...(heightMm ? { heightMm } : {}) }],
      },
    };
  };
  const postsAtWall = (input: SceneInput) => of(starOf(input).parts, "cylinder").filter((c) => near(c.at.x, 60100, 1)).length;
  assert(postsAtWall(yard()) === 1, "an arm over a 1 m garden wall ends on a post");
  assert(postsAtWall(yard(3200)) === 0, "a wall as tall as the rim (3.1 m) holds the arm");
}
console.log("scene star self-check passed");
