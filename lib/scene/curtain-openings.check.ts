// npm run check:scene-curtain-openings — the venue curtain where it meets an opening, in the room
// (spec docs/superpowers/specs/2026-12-21-curtain-at-openings-design.md §3–§4). Its own file: the
// fixture primes the catalog, which nothing a page imports may do.
import { buildScene } from "./build";
import { fixtureInput } from "./fixture";
import { DOOR_HEIGHT_MM, type BodyNode, type Part, type SceneInput } from "./types";
import { DOOR_CLEAR_MM, HEADER_CLEAR_MM, curtainPatch, newCurtain, type CurtainAt } from "@/lib/venues/curtain";
import type { StructureEntrance, StructureFeature } from "@/lib/venues/structure";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;

// The fixture's hall: 4 m ceiling; its bottom wall n3 (20 m, 12 m) → n4 (0, 12 m) holds a 1.8 m
// double door at x = 10 m. The curtain hangs the whole wall on the hall's side (y < 12 m).
const base = fixtureInput(true);
const cloth = newCurtain(base.structure, "w-bot-a", { x: 10000, y: 11000 });
assert(!!cloth, "a curtain hangs on the hall's bottom wall");
const curtain = { ...cloth!, id: "f-curtain" } as StructureFeature;
const gapLo = 10000 - 900 - DOOR_CLEAR_MM;
const gapHi = 10000 + 900 + DOOR_CLEAR_MM;
const CLEAR = DOOR_HEIGHT_MM + HEADER_CLEAR_MM;

function inputWith(mode: CurtainAt, door: Partial<StructureEntrance> = {}): SceneInput {
  const structure = {
    ...base.structure,
    entrances: base.structure.entrances.map((e) => (e.id === "d1" ? { ...e, ...door, ...(mode === "covered" ? {} : { curtainAt: mode }) } : e)),
    features: [...base.structure.features, curtain],
  };
  return { ...base, structure };
}
const curtainNodes = (input: SceneInput) => buildScene(input).nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.id === "f-curtain");
const ribbons = (nodes: BodyNode[]) => nodes.flatMap((n) => n.parts).filter((q): q is Extract<Part, { shape: "ribbon" }> => q.shape === "ribbon");
const rods = (nodes: BodyNode[]) => nodes.flatMap((n) => n.parts).filter((q): q is Extract<Part, { shape: "cylinder" }> => q.shape === "cylinder");
const sheets = (nodes: BodyNode[]) => nodes.flatMap((n) => n.parts).filter((q): q is Extract<Part, { shape: "sheet" }> => q.shape === "sheet");
/** Do the rods, laid end to end, run unbroken across the gap? A cylinder lies from its `at` along its
 *  heading for `h` mm; on this wall every one runs along x. */
const rodCovers = (nodes: BodyNode[], lo: number, hi: number) => {
  const spans = rods(nodes)
    .map((r) => {
      const heading = ((r.rotDeg ?? 0) + 90) * (Math.PI / 180);
      const x1 = r.at.x + Math.cos(heading) * r.h;
      return [Math.min(r.at.x, x1), Math.max(r.at.x, x1)] as const;
    })
    .sort((a, b) => a[0] - b[0]);
  // Walk the union of the rods from the gap's start: any hole before its end breaks it.
  let reach = lo;
  for (const [a, b] of spans) {
    if (b <= reach) continue;
    if (a > reach + 1) return false;
    reach = b;
    if (reach >= hi - 1) return true;
  }
  return reach >= hi - 1;
};

// COVERED: one cloth the whole wall, nothing in a gap.
const covered = curtainNodes(inputWith("covered"));
assert(ribbons(covered).length === 1 && ribbons(covered)[0].h === 4000, "covered: one ribbon over the door, the hall's full 4 m");

// PARTED: two pieces, bare between, no rod across the gap.
const parted = curtainNodes(inputWith("parted"));
assert(ribbons(parted).length === 2 && sheets(parted).length === 0, "parted: two pieces, nothing across the gap");
assert(!rodCovers(parted, gapLo, gapHi), "parted: the rod is broken at the gap");
// The legacy flag still parts it.
assert(ribbons(curtainNodes(inputWith("covered", { curtainClear: true }))).length === 2, "a door stored with the old curtainClear still parts the curtain");

// HEADER: the two pieces, and a band across the gap from the rod down to the clear box.
const header = curtainNodes(inputWith("header"));
const headerBands = ribbons(header).filter((r) => r.h < 4000);
assert(ribbons(header).length === 3 && headerBands.length === 1, "header: the two pieces and one band across the gap");
const band = headerBands[0];
assert(near(band.at.z, CLEAR) && near(band.at.z + band.h, 4000), `header: the band hangs from the rod to 5 cm over the door (${band.at.z}..${band.at.z + band.h})`);
const bandXs = band.path.map((q) => q.x);
assert(near(Math.min(...bandXs), gapLo) && near(Math.max(...bandXs), gapHi), "header: the band spans exactly the gap");
assert(rodCovers(header, gapLo, gapHi), "header: the rod runs unbroken across the gap");

// A window: its own head, and a ויטרינה to the ceiling leaves no room for a band.
const win = curtainNodes(inputWith("header", { kind: "window", sillMm: 900, headMm: 2400 }));
const winBand = ribbons(win).find((r) => r.h < 4000);
assert(!!winBand && near(winBand.at.z, 2400 + HEADER_CLEAR_MM), "header over a window: from its head + 5 cm");
const vitrine = curtainNodes(inputWith("header", { kind: "window" }));
assert(ribbons(vitrine).length === 2 && rodCovers(vitrine, gapLo, gapHi), "header over a ויטרינה to the ceiling: no band, the rod alone across");

// TIED: the two pieces, a gathered cloth from each end, two holdbacks, the rod unbroken — and NO
// cloth inside the clear box (the gap's width, floor to the door's head + 5 cm).
const tied = curtainNodes(inputWith("tied"));
const tiedSheets = sheets(tied);
assert(ribbons(tied).length === 2 && tiedSheets.length === 2, "tied: the two pieces and a gathered cloth from each end");
assert(rodCovers(tied, gapLo, gapHi), "tied: the rod runs unbroken across the gap");
const verts = tiedSheets.flatMap((sh) => sh.rows.flat());
assert(verts.every((v) => v.z >= CLEAR - 1e-6 || v.x <= gapLo + 1 || v.x >= gapHi - 1), "tied: no cloth inside the opening's clear box");
const topRow = tiedSheets.map((sh) => sh.rows[0]);
assert(topRow.every((row) => row.every((v) => near(v.z, 4000))), "tied: each cloth hangs from the rod");
const reachesMiddle = (row: { x: number }[]) => row.some((v) => near(v.x, 10000, 2));
assert(topRow.length === 2 && topRow.every(reachesMiddle), "tied: at the rod the two cloths meet in the gap's middle — closed at the top");
assert(verts.some((v) => v.z < 1 && v.x <= gapLo + 1) && verts.some((v) => v.z < 1 && v.x >= gapHi - 1), "tied: each falls to the floor beside the gap");
assert(verts.every((v) => v.y < 12000), "tied: the cloth is on the hall's side of the wall");
const holdbacks = tied.flatMap((n) => n.parts).filter((q) => q.shape === "box" && near(q.at.z, 4000 / 3 - 25, 2));
assert(holdbacks.length === 2, `tied: a holdback each side at a third of the height (${holdbacks.length})`);

// A SHORT curtain tied back (PR #100 review): its tied cloth stops at the same hem as the pieces
// either side, never longer, and has no holdback below the hem. A 600 drop off the 4 m top ends
// at 3.4 m, over the door's clear box; a 2000 drop ends at 2.0 m, under it and over the tie at 1.33 m.
for (const dropMm of [600, 2000]) {
  const hem = 4000 - dropMm;
  const short = { ...curtain, curtain: { ...curtain.curtain!, dropMm } } as StructureFeature;
  const input = inputWith("tied");
  const nodes = curtainNodes({ ...input, structure: { ...input.structure, features: [...base.structure.features, short] } });
  const cloth = sheets(nodes).flatMap((sh) => sh.rows.flat());
  assert(ribbons(nodes).every((r) => near(r.at.z, hem)), `a ${dropMm} drop: the pieces hang to its hem (${hem})`);
  assert(cloth.length > 0 && cloth.every((v) => v.z >= hem - 1e-6), `a ${dropMm} drop tied: the tied cloth stops at the hem too (lowest ${Math.min(...cloth.map((v) => v.z))})`);
  assert(cloth.every((v) => v.z >= CLEAR - 1e-6 || v.x <= gapLo + 1 || v.x >= gapHi - 1), `a ${dropMm} drop tied: still nothing in the clear box`);
  const backs = nodes.flatMap((n) => n.parts).filter((q) => q.shape === "box" && q.material?.kind === "metal");
  assert(backs.every((q) => q.at.z >= hem - 1e-6), `a ${dropMm} drop tied: no holdback hangs below the cloth`);
}

// A curtain that ENDS at the door (its stretch n3 → halfway, x 20 m → 10 m) clips the gap: on that end
// no piece stands beside it, so the tied cloth gathers no further than the curtain reaches and has no
// holdback there — nothing pokes past the curtain's end into the next wall (PR #100 review).
{
  const half = { ...curtain, ...curtainPatch(base.structure, curtain, { from: 0, to: 0.5 }) } as StructureFeature;
  const input = inputWith("tied");
  const nodes = curtainNodes({ ...input, structure: { ...input.structure, features: [...base.structure.features, half] } });
  const cloth = sheets(nodes).flatMap((sh) => sh.rows.flat());
  assert(cloth.length > 0 && cloth.every((v) => v.x >= 10000 - 1), `a gap clipped at the curtain's end: no tied cloth past the end (min x ${Math.min(...cloth.map((v) => v.x))})`);
  const backs = nodes.flatMap((n) => n.parts).filter((q) => q.shape === "box" && q.material?.kind === "metal");
  assert(backs.length === 1 && backs[0].at.x > 10000, `…one holdback, on the side a piece stands (${backs.length})`);
}

// A WINDOW just before the door (head 1.5 m, 20 cm from the door's jamb): their clearances touch, so
// they share ONE gap — and its cloth keeps out of BOTH clear boxes, the door's too (PR #100 review:
// the merged gap read only the first opening, so a header band hung down to 1.55 m across the door).
// From n3, the window lies at 7750…9050 mm padded, the door at 8950…11050: x 12250 → 8950 together.
const withWindow = (mode: CurtainAt, doorMode: CurtainAt = mode): SceneInput => {
  const input = inputWith(doorMode);
  const win: StructureEntrance = { id: "v1", wallId: "w-bot-a", distanceMm: 8400, widthMm: 1000, swingInward: false, doubleDoor: false, kind: "window", sillMm: 900, headMm: 1500, curtainAt: mode === "covered" ? undefined : mode };
  return { ...input, structure: { ...input.structure, entrances: [...input.structure.entrances, win] } };
};
const [pairLo, pairHi] = [8950, 12250];
const pairHeader = ribbons(curtainNodes(withWindow("header"))).filter((r) => r.h < 4000);
assert(pairHeader.length === 1 && near(pairHeader[0].at.z, CLEAR), `a window and a door in one header gap: the band stops over the DOOR's head + 5 cm (${pairHeader[0]?.at.z})`);
assert(near(Math.min(...pairHeader[0].path.map((q) => q.x)), pairLo) && near(Math.max(...pairHeader[0].path.map((q) => q.x)), pairHi), "…across the whole shared gap");
const pairTied = sheets(curtainNodes(withWindow("tied"))).flatMap((sh) => sh.rows.flat());
assert(pairTied.length > 0 && pairTied.every((v) => v.z >= CLEAR - 1e-6 || v.x <= pairLo + 1 || v.x >= pairHi - 1), "…tied: no cloth in the shared gap under the door's head + 5 cm");
const headerThenParted = curtainNodes(withWindow("header", "parted"));
assert(ribbons(headerThenParted).length === 2 && sheets(headerThenParted).length === 0 && !rodCovers(headerThenParted, pairLo, pairHi), "a header window beside a PARTED door: the shared gap is parted, the door's choice kept");

console.log("curtain at openings ok");
