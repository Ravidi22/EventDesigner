// npm run check:ceiling-cloth — the self-check of ./ceiling-cloth.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Point } from "@/lib/studio/hall";
import type { VenueStructure } from "@/lib/venues/structure";
import { starArms, starArmCount, starRimHeightMm, STAR_RIM_DROP_MM, STAR_WALL_FACE_MM, wallAlong, type RailContext, type RunRail, type StarRail } from "./rail";
import { polygonAreaMm2 } from "./geometry";
import { clothView, runFromStar, starCentreMoved, starClothMm, starFromRun, starRedrawn, starRimMoved, starStands, starWithWalls, starGores, starGoreAreaMm2, starGoreSagMm, starWithClosed, clothPolygons, STAR_GORE_SAG, starTails, starTailsMm, starWithTails } from "./ceiling-cloth";
import { canopyCornerMoved, CLOTH_OPEN_SKY_MM, CLOTH_WIDTH_MM, clothAreaMm2, clothKindOf, clothRuns, defaultClothHeight, endHeightAt, GATHER, gatherOf, isCeilingClothCategory, longestSideDeg, maxSagMm, newCanopy, newRun, newSail, newSwag, redrawnCloth, RUN_SAG_MM, runClothLengthMm, runDrop, runEndHeight, runEndMoved, runGathers, runGatherTicks, runHalfWidth, runLights, runLowestMm, runOutline, runTop, runZ, sagFromPoint, sailCentre, sailIsFree, sailSheet, sailTieHeight, sailTieMoved, snapSwagEnd, snapTie, SWAG_GATHER, swagHandle, swagProfile, swagSagFor, tieCandidates, wavesFor, withSag, type TieContext } from "./ceiling-cloth";

// ponytail: self-check. Run: npm run check:ceiling-cloth
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;

// Which is which: the category, never the rail alone.
const run: RunRail = { type: "run", a: { x: 0, y: 0 }, b: { x: 6000, y: 0 }, heightMm: 3500 };
assert(clothKindOf("ceiling-drapes", run) === "drape" && clothKindOf("led-strips", run) === null && clothKindOf("sails", run) === null, "a run is a drape only in the ceiling-drapes category");
assert(clothKindOf("sails", { type: "sail", ties: [] }) === "sail" && clothKindOf("curtains", { type: "wall", wallId: "w", from: 0, to: 1 }) === null, "a sail is the sails category's");
assert(isCeilingClothCategory("sails") && isCeilingClothCategory("ceiling-drapes") && !isCeilingClothCategory("curtains"), "the two categories");

// Defaults: the hook, else 3 m.
assert(defaultClothHeight({ x: 0, y: 0 }) === CLOTH_OPEN_SKY_MM && defaultClothHeight({ x: 0, y: 0 }, () => 4200) === 4200 && defaultClothHeight({ x: 0, y: 0 }, () => null) === 3000, "a new tie is the roof's height, else 3 m");

// A 6 m run: 4 scallops (1.5 m each), 1.2 m wide, 30 cm of sag — all defaults, none written.
const [r6] = clothRuns(run);
assert(r6.waves === 4 && r6.widthMm === CLOTH_WIDTH_MM && r6.sagMm === RUN_SAG_MM && near(r6.lengthMm, 6000), "a 6 m run: four scallops, 1.2 m wide, 30 cm of sag, by default");
assert(clothRuns(run) === clothRuns(run), "…remembered per rail");
const custom = clothRuns({ ...run, widthMm: 800, waves: 2, sagMm: 500 })[0];
assert(custom.waves === 2 && custom.widthMm === 800 && custom.sagMm === 500, "…or the rail's own");
assert(near(runDrop(r6, 0), 0) && near(runDrop(r6, 1 / 8), 300) && near(runDrop(r6, 1 / 4), 0), "it hangs its sag in the middle of every scallop and none where gathered");
assert(near(runHalfWidth(r6, 1 / 8), 600) && near(runHalfWidth(r6, 0), 600 * GATHER), "…full width mid-scallop, gathered at the ends");
const outline = runOutline(r6);
assert(outline.length === 2 * (4 * 8 + 1) && outline.every((q) => Math.abs(q.y) <= 600 + 1e-6), "the band's outline: both edges, inside the cloth's width");

// Fairy lights: none unless the rail says; one every 25 cm along a lit run, inside its cloth, with
// the cloth's drop under each.
assert(!r6.lights && runLights(r6).length === 0, "a run has no lights unless asked");
const lit = clothRuns({ ...run, lights: true })[0];
const lights = runLights(lit);
assert(lit.lights && lights.length === 24 && lights.every((q) => q.x > 0 && q.x < 6000 && Math.abs(q.y) <= runHalfWidth(lit, q.x / 6000) + 1e-6), `a lit 6 m run: twenty-four lights along it, inside the cloth (${lights.length})`);
assert(lights.some((q) => q.y > 1) && lights.some((q) => q.y < -1) && near(lights[0].dropMm, runDrop(lit, lights[0].x / 6000)), "…wandering across the cloth, each with the cloth's drop under it");
assert(runGatherTicks(r6).length === 5 && runGathers(r6)[2].x === 3000, "five gathers on four scallops — the ends and three between");
assert(wavesFor(700) === 1 && wavesFor(10000, 3) === 3, "never fewer than one scallop");

// ONE SWAG, point to point: a single scallop, its depth 12% of its length and written; each end at
// its own height; the lowest point and the cloth's own length walked.
const swag = newSwag({ x: 0, y: 0 }, { x: 6000, y: 0 }, 3500);
const [sw] = clothRuns(swag);
assert(swag.waves === 1 && swag.sagMm === 720 && swag.heightBMm === undefined && sw.waves === 1 && sw.sagMm === 720, `a new swag is one scallop, 12% of its length deep (${swag.sagMm})`);
assert(swagSagFor(1000) === 200 && swagSagFor(30000) === 1500, "…never under 20 cm nor over 1.5 m to start with");
assert(runLowestMm(sw) === 2780 && near(runZ(sw, 0), 3500) && near(runZ(sw, 0.5), 2780), "a level swag hangs lowest at its middle");
assert(runClothLengthMm(sw) > 6150 && runClothLengthMm(sw) < 6300 && near(runClothLengthMm(clothRuns({ ...swag, sagMm: 0 })[0]), 6000), `the cloth along its curve is longer than its line (${runClothLengthMm(sw)})`);
const tilted = newSwag({ x: 0, y: 0 }, { x: 6000, y: 0 }, 4000, 2600);
const [tl] = clothRuns(tilted);
assert(tilted.heightBMm === 2600 && near(runTop(tl, 0), 4000) && near(runTop(tl, 1), 2600) && near(runTop(tl, 0.5), 3300), "an end at its own height: the line runs from one to the other");
assert(runLowestMm(tl) < 2600 - 100 && runLowestMm(tl) > 2600 - 720, `…and its low point is past its middle, under its low end (${runLowestMm(tl)})`);
assert(clothRuns(newCanopy([{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 4000 }, { x: 0, y: 4000 }], 3800)).every((q) => q.heightBMm === undefined), "a canopy's runs are level");
const lowered = runEndHeight(swag, 1, 2800);
assert(lowered.heightMm === 3500 && lowered.heightBMm === 2800 && runEndHeight(lowered, 1, 3500).heightBMm === undefined, "an end's height is typed on its own; B back at A's is level again");
const raisedA = runEndHeight(swag, 0, 4200);
assert(raisedA.heightMm === 4200 && raisedA.heightBMm === 3500, "…and A raised leaves B where it was");
// The handle: at the middle, out from the line by the depth, on the screen's lower side; dragged, it
// sets the depth in whole centimetres, nothing behind the line, never to the floor.
const hd = swagHandle(sw);
assert(near(hd.base.x, 3000) && near(hd.at.y, 720) && hd.n.y === 1, "the depth's handle stands at the middle, its depth out from the line");
assert(swagHandle(clothRuns(newSwag({ x: 6000, y: 0 }, { x: 0, y: 0 }, 3500))[0]).n.y === 1 && swagHandle(clothRuns(newSwag({ x: 0, y: 0 }, { x: 0, y: 5000 }, 3500))[0]).n.x === 1, "…on the same side whichever way the swag was drawn");
assert(sagFromPoint(sw, { x: 3000, y: 1004 }) === 1000 && sagFromPoint(sw, { x: 100, y: 1004 }) === 1000 && sagFromPoint(sw, { x: 3000, y: -400 }) === 0, "dragged out it deepens by how far out it is; behind the line is taut");
assert(sagFromPoint(sw, { x: 3000, y: 9000 }) === 3300 && maxSagMm(sw) === 3300, "…and never nearer the floor than 20 cm");
assert(withSag(swag, 1000).sagMm === 1000 && withSag(swag, 0).sagMm === 0, "a depth set by hand is written, zero too");
assert(clothRuns(runEndHeight(withSag(swag, 3000), 1, 2200))[0].sagMm === 2000, "an end lowered after a deep curve was set: the cloth still stops 20 cm off the floor");
const prof = swagProfile(sw);
assert(prof.length === 17 && near(prof[8].y, 720) && near(prof[0].y, 0), "its profile is folded onto the plan: the curve the cloth makes from the side");
assert(swagHandle(r6).s === 0.375 && near(swagHandle(r6).base.x, 2250), "a run of several scallops holds its depth on a middle one");
assert(near(runHalfWidth(sw, 0), 600 * SWAG_GATHER) && near(runHalfWidth(sw, 0.5), 600) && gatherOf(r6) === GATHER, "one swag is bunched at the two points it hangs from; a scalloped run is gathered as it was");
assert(runOutline(sw).length === 2 * 25 && runGatherTicks(sw).length === 2, "…its edge one long curve, a tick at each end");
assert(endHeightAt({ x: 6000, y: 0 }, [null, tilted]) === 2600 && endHeightAt({ x: 0, y: 0 }, [tilted]) === 4000 && endHeightAt({ x: 3000, y: 0 }, [tilted]) === undefined, "a swag drawn from another's end hangs from the same hook, at its height");
const againSwag = redrawnCloth(tilted, newRun({ x: 0, y: 0 }, { x: 3000, y: 0 }, 3000));
assert(againSwag.heightBMm === 2600 && againSwag.waves === 1 && againSwag.sagMm === 720, "a swag drawn again keeps both its heights and its curve");

// A canopy over a 6 × 4 m area, runs along x 1.2 m apart, carries its width to every run.
const area: Point[] = [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 4000 }, { x: 0, y: 4000 }];
const canopy = newCanopy(area, 3800);
assert(canopy.directionDeg === 0 && canopy.spacingMm === CLOTH_WIDTH_MM && canopy.widthMm === undefined, "a new canopy runs along its longest side, a width apart, its width the default");
assert(longestSideDeg([{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 8000 }, { x: 0, y: 8000 }]) === 90, "…down the plan when that is the long side");
const runs = clothRuns(canopy);
assert(runs.length === 3 && runs.every((r) => near(r.lengthMm, 6000) && r.heightMm === 3800 && r.waves === 4), "three 6 m runs across a 4 m depth at 1.2 m — at its height, four scallops each");
assert(near(clothAreaMm2(canopy)!, 3 * 6000 * 1200), "…its cloth is the runs × the width");
const moved = canopyCornerMoved(canopy, 2, { x: 8000.4, y: 4000 });
assert(moved.outline[2].x === 8000 && canopy.outline[2].x === 6000, "a corner moved, whole millimetres, the old rail untouched");
assert(runEndMoved(run, 1, { x: 7000, y: 10 }).b.x === 7000 && runEndMoved(run, 0, { x: -5, y: 0 }).a.x === -5, "a run's ends move one at a time");
// Drawn again: what was typed stays — onto a run, and a run's width onto a canopy's spacing.
const typedRun: RunRail = { ...run, heightMm: 4100, widthMm: 900, sagMm: 500, waves: 2 };
const again = redrawnCloth(typedRun, newRun({ x: 0, y: 0 }, { x: 3000, y: 0 }, 3000));
assert(again.heightMm === 4100 && again.widthMm === 900 && again.sagMm === 500 && again.waves === 2 && again.b.x === 3000, "a run drawn again keeps its height, width, sag and scallops");
const asArea = redrawnCloth(typedRun, newCanopy(area, 3000));
assert(asArea.type === "canopy" && asArea.heightMm === 4100 && asArea.spacingMm === 900 && asArea.widthMm === 900, "…drawn again as an area, its width is the runs' spacing");

// Ties: a corner of a building beats the wall it stands against; a wall within reach; a post.
const structure: VenueStructure = {
  nodes: [
    { id: "n0", x: 0, y: 0 },
    { id: "n1", x: 10000, y: 0 },
    { id: "n2", x: 10000, y: 8000 },
  ],
  walls: [
    { id: "w", a: "n0", b: "n1", kind: "wall" },
    { id: "k", a: "n1", b: "n2", kind: "edge" },
  ],
  entrances: [],
  features: [
    { id: "b", kind: "structure", label: "מבנה", x: 3000, y: 2000, widthMm: 2000, depthMm: 2000, heightMm: 3500, shape: "rect", rotationDeg: 0 },
    { id: "low", kind: "stage", label: "במה", x: 7000, y: 5000, widthMm: 2000, depthMm: 1000, heightMm: 400, shape: "rect", rotationDeg: 0 },
    { id: "tree", kind: "plant", label: "עץ", x: 8000, y: 2000, widthMm: 3000, depthMm: 3000, heightMm: 5000, shape: "circle", rotationDeg: 0 },
  ],
};
const candidates = tieCandidates(structure.features);
assert(candidates.map((c) => c.id).join(",") === "b", "the building may be tied to; a 40 cm stage and a tree's crown may not");
const tctx: TieContext = { structure, candidates };
const corner = snapTie({ x: 2050, y: 1030 }, tctx, 150);
assert(corner.to.kind === "feature" && corner.to.featureId === "b" && corner.p.x === 2000 && corner.p.y === 1000, "a click by the building's corner ties to that corner");
const onWall = snapTie({ x: 6000, y: 120 }, tctx, 150);
assert(onWall.to.kind === "wall" && onWall.to.wallId === "w" && near(onWall.to.t, 0.6, 1e-4) && onWall.p.y === 0, "a click by the wall ties to it, on its line");
assert(snapTie({ x: 9950, y: 4000 }, tctx, 150).to.kind === "post", "an edge (a kerb) is no wall to tie to — a post");
assert(snapTie({ x: 6000, y: 3000 }, tctx, 150).to.kind === "post" && snapTie({ x: 6000, y: 120 }, tctx, 150, true).to.kind === "post", "open ground is a post, and so is anything with Alt held");

// EVE-155: a tie is snapJoin's — a wall's middle and its ends are join points of the wall; a thing
// offers a tie its corners only (no tie stores a side), and the marker is handed the hit.
const atMiddle = snapTie({ x: 5060, y: 90 }, tctx, 150);
assert(atMiddle.to.kind === "wall" && atMiddle.to.wallId === "w" && atMiddle.to.t === 0.5 && atMiddle.p.x === 5000 && atMiddle.p.y === 0, "a tie by a wall's middle lands on it, t 0.5");
assert(atMiddle.hit?.mark === "middle", "…and says so, for the marker");
const atNode = snapTie({ x: 60, y: 70 }, tctx, 150);
assert(atNode.to.kind === "wall" && atNode.to.t === 0 && atNode.p.x === 0 && atNode.p.y === 0, "a tie by a wall's end is ON the end, t 0");
assert(snapTie({ x: 3000, y: 1060 }, tctx, 150).to.kind === "post", "a tie by a building's side middle is not tied to it: a post (Q2)");
assert(snapTie({ x: 2050, y: 1030 }, tctx, 150).hit?.mark === "corner", "a tie on a corner hands its hit");
// A thing's corner in reach is tied before a wall's end, even a nearer one (the order before EVE-155;
// PR #160 review).
const byNodeStructure: VenueStructure = {
  ...structure,
  features: [{ id: "c", kind: "structure", label: "מבנה", x: 1100, y: 1100, widthMm: 2000, depthMm: 2000, heightMm: 3500, shape: "rect", rotationDeg: 0 }],
};
const byNode = snapTie({ x: 40, y: 40 }, { structure: byNodeStructure, candidates: tieCandidates(byNodeStructure.features) }, 150);
assert(byNode.to.kind === "feature" && byNode.to.featureId === "c" && byNode.p.x === 100 && byNode.p.y === 100, "a building's corner beats a nearer wall end");

// A swag's end: another swag's end first, then a thing's middle or corner, then a wall, else itself.
const others = [{ x: 5000, y: 5000 }];
assert(snapSwagEnd({ x: 5060, y: 4950 }, tctx, others, 150).p.x === 5000 && snapSwagEnd({ x: 5060, y: 4950 }, tctx, others, 150).tied, "an end by another swag's end shares its point");
const onMid = snapSwagEnd({ x: 3040, y: 1980 }, tctx, others, 150);
assert(onMid.tied && onMid.p.x === 3000 && onMid.p.y === 2000, "…by a thing's middle it goes to the middle");
assert(snapSwagEnd({ x: 2050, y: 1030 }, tctx, others, 150).p.x === 2000 && snapSwagEnd({ x: 6000, y: 120 }, tctx, others, 150).p.y === 0, "…to its corner, or onto a wall's line");
const onSideMid = snapSwagEnd({ x: 3040, y: 1060 }, tctx, others, 150);
assert(onSideMid.tied && onSideMid.p.x === 3000 && onSideMid.p.y === 1000 && onSideMid.hit?.mark === "middle", "…by a building's side middle, on it (EVE-155)");
const onSide = snapSwagEnd({ x: 3600, y: 1040 }, tctx, others, 150);
assert(onSide.tied && onSide.p.x === 3600 && onSide.p.y === 1000, "…anywhere along its side, on the side");
const loose = snapSwagEnd({ x: 6000.4, y: 3000 }, tctx, others, 150);
assert(!loose.tied && loose.p.x === 6000 && !snapSwagEnd({ x: 5060, y: 4950 }, tctx, others, 150, true).tied, "open air is where it is, and so is anything with Alt held");

// A sail of three: the wall, the building's corner, a post — 3 m each by default.
const sail = newSail([onWall, corner, snapTie({ x: 6000, y: 6000 }, tctx, 150)], () => defaultClothHeight({ x: 0, y: 0 }));
assert(sail.ties.length === 3 && sail.ties.every((t) => t.heightMm === 3000) && sail.sagMm === undefined, "a new sail: its ties at 3 m, the sag left to the 8% default");
const ctx: RailContext = { structure };
const sheet = sailSheet(sail, ctx)!;
assert(!!sheet && sheet.posts.length === 1 && near(sheet.polygon[1].x, 2000) && sheet.sagMm > 0, "it resolves: one post of its own, tied to the building's corner, sagging");
assert(sailSheet(sail, ctx) === sheet, "…remembered while nothing it is tied to moves");
const shifted: VenueStructure = { ...structure, features: structure.features.map((f) => (f.id === "b" ? { ...f, x: 3500 } : f)) };
const carried = sailSheet(sail, { structure: shifted })!;
assert(carried !== sheet && near(carried.polygon[1].x, 2500), "the building moved: the tied corner goes with it");
assert(near(clothAreaMm2(sail, ctx)!, sheet.areaMm2) && near(clothAreaMm2(sail)!, Math.abs(polygonAreaMm2(sail.ties.map((t) => t.p)))), "a sail bills its polygon — in the room, or off its points as placed");
assert(clothAreaMm2({ type: "wall", wallId: "w", from: 0, to: 1 }) === undefined, "a curtain has no cloth area here");
const raised = sailTieHeight(sail, 2, 2456.4);
assert(raised.ties[2].heightMm === 2456 && sail.ties[2].heightMm === 3000, "a tie's height is typed on its own");
const retied = sailTieMoved(sail, 2, snapTie({ x: 4000, y: 80 }, tctx, 150));
assert(retied.ties[2].to?.kind === "wall" && retied.ties[2].heightMm === 3000, "a post dragged to the wall ties to it, its height kept");
assert(!sailIsFree(sail) && sailIsFree({ type: "sail", ties: [{ p: { x: 0, y: 0 }, heightMm: 3000, to: { kind: "post" } }, { p: { x: 1, y: 0 }, heightMm: 3000 }] }), "a sail tied to nothing in the room is free to copy");
const gone = sailSheet({ ...sail }, { structure: { ...structure, walls: [] } });
assert(gone === null, "a sail whose wall is gone resolves to nothing");
assert(near(sailCentre(sail, sheet)!.x, (sheet.polygon[0].x + sheet.polygon[1].x + sheet.polygon[2].x) / 3), "its middle is its corners' centroid");
// A STAR TENT (spec 2026-12-25 §1C, §4): its arms are swags — the count, even bearings from the
// turn, the centre and rim heights, the rim's default.
{
  const star: StarRail = { type: "star", centre: { x: 5000, y: 5000 }, rimMm: 4000, arms: 8, turnDeg: 30, heightMm: 4200 };
  const arms = starArms(star);
  assert(arms.length === 8 && arms.every((a) => a.a === star.centre && a.waves === 1), "eight arms, each a swag from the centre");
  const bearing = (a: RunRail) => (((Math.atan2(a.b.y - a.a.y, a.b.x - a.a.x) * 180) / Math.PI) + 360) % 360;
  assert(arms.every((a, k) => near(bearing(a), (30 + 45 * k) % 360, 0.1)), "evenly turned from the first arm's bearing");
  assert(arms.every((a) => near(Math.hypot(a.b.x - 5000, a.b.y - 5000), 4000, 1)), "each ends on the rim's circle");
  assert(starRimHeightMm(star) === 4200 - STAR_RIM_DROP_MM && arms[0].heightBMm === 3400 && starRimHeightMm({ ...star, rimHeightMm: 3000 }) === 3000, "the rim 80 cm under the centre unless typed");
  assert(starArmCount({ arms: 1 }) === 3 && starArmCount({ arms: 99 }) === 24, "3 to 24 arms");
  assert(clothKindOf("ceiling-drapes", star) === "drape" && clothKindOf("sails", star) === null, "a star is a ceiling drape's");
  const runs = clothRuns(star);
  assert(runs.length === 8 && runs.every((r) => r.sagMm === swagSagFor(4000) && r.waves === 1 && r.heightBMm === 3400), "its runs are its arms, each as deep as a new swag of its length");
  const view = clothView("ceiling-drapes", star, { structure });
  assert(view?.runs === runs && !!view.rosette && view.rosette.centre === star.centre && near(view.rosette.rMm, 300), "the view reads its arms and the rosette (half the 1.2 m cloth, as a diameter)");
  assert(near(clothView("ceiling-drapes", { ...star, widthMm: 3000 }, { structure })!.rosette!.rMm, 450) && near(clothView("ceiling-drapes", { ...star, widthMm: 200 }, { structure })!.rosette!.rMm, 150), "the rosette is 30 to 90 cm across");
  assert(near(clothAreaMm2(star) ?? 0, 8 * 4000 * CLOTH_WIDTH_MM, 8 * CLOTH_WIDTH_MM), "its cloth: eight arms × the width");
  // In place, and back: the swag→star→run conversions keep depth, width and lights.
  const swag: RunRail = { ...newSwag({ x: 0, y: 0 }, { x: 3000, y: 0 }, 4000, 3200), sagMm: 600, widthMm: 900, lights: true };
  const fromSwag = starFromRun(swag);
  assert(fromSwag.centre.x === 0 && fromSwag.rimMm === 3000 && fromSwag.turnDeg === 0 && fromSwag.arms === 8 && fromSwag.rimHeightMm === 3200 && fromSwag.sagMm === 600 && fromSwag.widthMm === 900 && fromSwag.lights === true, "אוהל כוכב: the swag's start the centre, its length the radius, B's height the rim's; depth, width, lights kept");
  assert(!("rimHeightMm" in starFromRun(newSwag({ x: 0, y: 0 }, { x: 3000, y: 0 }, 4000))), "a level swag leaves the rim to its default");
  const back = runFromStar(fromSwag);
  assert(back.type === "run" && back.b.x === 3000 && back.heightBMm === 3200 && back.sagMm === 600 && back.widthMm === 900 && back.lights === true && back.waves === 1, "קו אחד: its first arm, with what was typed");
  const again = starRedrawn({ ...fromSwag, arms: 12 }, newSwag({ x: 100, y: 100 }, { x: 100, y: 5100 }, 2000));
  assert(again.centre.x === 100 && again.rimMm === 5000 && again.turnDeg === 90 && again.arms === 12 && again.heightMm === 4000 && again.sagMm === 600, "drawn again: a new centre, radius and turn; its count, heights and depth kept");
  assert(redrawnCloth(fromSwag, newCanopy([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 4000 }], 3000)).widthMm === 900, "a star drawn again as an area keeps its cloth");
  // The grips: the centre carries the star; arm 0's end its radius and turn (Shift: the radius alone).
  assert(starCentreMoved(fromSwag, { x: 10, y: 20 }).centre.x === 10, "the centre grip moves it");
  const rimmed = starRimMoved(fromSwag, { x: 0, y: 2000 });
  assert(rimmed.rimMm === 2000 && rimmed.turnDeg === 90, "arm 0's end: radius and turn together");
  const kept = starRimMoved(fromSwag, { x: 0, y: 2000 }, true);
  assert(kept.rimMm === 2000 && kept.turnDeg === 0, "…Shift keeps the turn");
  assert(starClothMm(fromSwag) > 8 * 3000, "the cloth to cut follows the curves — more than the arms' plan length");
}

// The star's REACH (spec 2026-12-25 step 5). "עד הקירות": each arm ends on the first WALL face along
// its bearing — an edge (a kerb) is passed over — and keeps to the circle where no wall stands.
{
  // Centre (5000, 3000); arm 0 points at the wall along y = 0 (3 m away), arm 1 at the kerb x = 10 m.
  const star: StarRail = { type: "star", centre: { x: 5000, y: 3000 }, rimMm: 2000, arms: 4, turnDeg: 270, heightMm: 4000, toWalls: true };
  const arms = starArms(star, structure);
  assert(arms[0].b.x === 5000 && arms[0].b.y === 3000 - (3000 - STAR_WALL_FACE_MM), `arm 0 ends on the wall's face, not its line (${arms[0].b.x},${arms[0].b.y})`);
  assert(arms[1].b.x === 7000 && arms[2].b.y === 5000 && arms[3].b.x === 3000, "a kerb is no wall, and an arm with none ahead keeps the circle");
  assert(starArms(star, structure) === arms && starArms(star) !== arms && starArms(star)[0].b.y === 1000, "remembered per structure; with no walls to read, the circle");
  const plain: StarRail = { ...star, toWalls: undefined };
  assert(starArms(plain, structure) === starArms(plain), "a star on its circle never reads the walls");
  assert(wallAlong(structure, { x: 5000, y: 3000 }, { x: 0, y: 1 }) === null && wallAlong(structure, { x: 5000, y: 3000 }, { x: 0, y: -1 }) === 3000, "the ray finds the wall ahead, never the one behind");
  const view = clothView("ceiling-drapes", star, { structure });
  assert(view?.runs[0].b.y === STAR_WALL_FACE_MM && near(clothAreaMm2(star, { structure }) ?? 0, (2900 + 2000 * 3) * CLOTH_WIDTH_MM, 4 * CLOTH_WIDTH_MM), "the view and the cloth read the arms as they reach the walls");
  // Its grip turns it only; the switch keeps the circle it had; a redraw keeps the switch.
  const turned = starRimMoved(star, { x: 9000, y: 3000 });
  assert(turned.turnDeg === 0 && turned.rimMm === 2000, "with עד הקירות, arm 0's grip is the turn alone");
  assert(!("toWalls" in starWithWalls(star, false)) && starWithWalls(star, false).rimMm === 2000 && starWithWalls(plain, true).toWalls === true, "the switch on and off, the circle kept");
  assert(starRedrawn(star, newSwag({ x: 0, y: 0 }, { x: 0, y: 3000 }, 4000)).toWalls === true, "a star drawn again keeps עד הקירות");
  assert(runFromStar(star, structure).b.y === STAR_WALL_FACE_MM, "קו אחד keeps the arm as it reached the wall");
  // OUTDOORS (the sail's rule): a post under every open-sky end that is not at a wall, a pole under an
  // unroofed centre; under a roof, nothing.
  const open = starStands(star, structure, () => null);
  assert(open.filter((st) => !st.pole).length === 3 && !open.some((st) => !st.pole && st.at === arms[0].b), "three posts: the end at the wall stands on it");
  assert(open.filter((st) => st.pole).length === 1 && open.find((st) => st.pole)!.heightMm === 4000 && open.find((st) => !st.pole)!.heightMm === 4000 - STAR_RIM_DROP_MM, "one pole to the centre's height; posts to the rim's");
  assert(starStands(star, structure, () => 4500).length === 0, "under a roof it stands on nothing");
  const half = starStands(star, structure, (p) => (p.x <= 5000 ? 4500 : null));
  assert(!half.some((st) => st.pole) && half.length === 1, "a roofed centre has no pole; only the unroofed ends stand");
}
// A CLOSED star (spec 2026-12-25 step 6): a gore between every two neighbouring arms — the centre and
// their two ends, at their heights — sagging like a sail; the arms straight seams, no swags.
{
  const open: StarRail = { type: "star", centre: { x: 5000, y: 5000 }, rimMm: 4000, arms: 8, turnDeg: 0, heightMm: 4200 };
  const tent: StarRail = { ...open, closed: true };
  assert(starGores(open).length === 0, "an open star has no gores");
  const gores = starGores(tent);
  const arms = starArms(tent);
  assert(gores.length === 8 && gores.every((g, k) => g.polygon[0] === tent.centre && g.polygon[1] === arms[k].b && g.polygon[2] === arms[(k + 1) % 8].b), "eight gores, each the centre and two neighbouring ends, the last back to arm 0");
  assert(gores.every((g) => g.heights[0] === 4200 && g.heights[1] === 3400 && g.heights[2] === 3400), "…at the centre's height and the rim's");
  assert(gores[0].sagMm === Math.round(4000 * STAR_GORE_SAG) && starGoreSagMm(tent) === gores[0].sagMm, "the default sag is a sail's: 8% of the gore's longest side");
  assert(starGores({ ...tent, sagMm: 500 })[0].sagMm === 500 && starGores({ ...tent, heightMm: 1200, rimHeightMm: 1000, sagMm: 5000 })[0].sagMm === Math.floor((1200 + 2000) / 3 - 200), "a typed sag, never nearer the floor than a swag may come");
  assert(starGores(tent) === gores, "remembered per rail");
  assert(clothRuns(tent).every((r) => r.sagMm === 0) && clothRuns(open).every((r) => r.sagMm > 0), "a closed star's arms are straight seams");
  const view = clothView("ceiling-drapes", tent, { structure })!;
  assert(view.tent?.gores === gores && view.tent.rim.length === 8 && view.tent.rim[3] === arms[3].b && !clothView("ceiling-drapes", open, { structure })!.tent, "the view carries the tent and its rim; an open star has none");
  assert(clothPolygons(view).length === 1 && clothPolygons(view)[0].length === 8, "a tent is hit and measured by its rim, one outline");
  // Level, it is the octagon's area (the ends are whole mm); tilted from the centre down to the rim, more.
  const level = starGoreAreaMm2(starGores({ ...tent, rimHeightMm: 4200 }));
  assert(near(level, 8 * 0.5 * 4000 * 4000 * Math.SQRT1_2, 20_000) && starGoreAreaMm2(gores) > level, "the tent's cloth: the octagon level, more when it slopes");
  // The look: a change drops the depth typed for the other look; the same look changes nothing.
  assert(starWithClosed({ ...open, sagMm: 600 }, true).closed === true && !("sagMm" in starWithClosed({ ...open, sagMm: 600 }, true)) && starWithClosed(tent, true) === tent && !("closed" in starWithClosed(tent, false)), "פתוח · סגור");
  assert(starRedrawn(tent, newSwag({ x: 0, y: 0 }, { x: 3000, y: 0 }, 4000)).closed === true, "a closed star drawn again stays closed");
  assert(near(clothAreaMm2(tent) ?? 0, clothAreaMm2(open) ?? 0, 1), "closed or open, its billed cloth is the same (DECIDE 13)");
}
// TAILS (spec 2026-12-25 step 7): at every arm's end a strip half the cloth's width, square to the arm
// (along the wall's face, a hand off it, where it ends on one), rim to floor, tied in the middle.
{
  const star: StarRail = { type: "star", centre: { x: 5000, y: 5000 }, rimMm: 4000, arms: 8, turnDeg: 0, heightMm: 4200 };
  assert(starTails(star).length === 0, "no tails unless asked");
  const tailed: StarRail = { ...star, tails: { tieMm: 1000 } };
  const tails = starTails(tailed);
  const t0 = tails[0];
  assert(tails.length === 8 && t0.path[0].x === 9000 && t0.path[1].x === 9000 && Math.abs(t0.path[1].y - t0.path[0].y) === CLOTH_WIDTH_MM / 2 && t0.path[0].y + t0.path[1].y === 10000, "eight tails, each across its arm's end, half the cloth wide");
  assert(t0.topMm === 3400 && t0.tie.at === "middle" && t0.tie.heightMm === 1000, "from the rim to the floor, tied in the middle at the typed height");
  assert(starTails({ ...star, tails: { tieMm: 99_999 } })[0].tie.heightMm === 3400 - 300, "the tie held where a tied curtain's may be");
  assert(starTails(tailed) === tails, "remembered per rail");
  // On a wall: along its face, held off it.
  const walled: StarRail = { type: "star", centre: { x: 5000, y: 3000 }, rimMm: 2000, arms: 4, turnDeg: 270, heightMm: 4000, toWalls: true, tails: { tieMm: 1000 } };
  const w0 = starTails(walled, structure)[0];
  assert(w0.path[0].y === w0.path[1].y && w0.path[0].y === STAR_WALL_FACE_MM + 60 && Math.abs(w0.path[1].x - w0.path[0].x) === CLOTH_WIDTH_MM / 2, `a tail on a wall lies along its face, a hand off it (${JSON.stringify(w0.path)})`);
  // The switch: on at a third of the rim's height (a tied curtain's default), off with no key.
  assert(starWithTails(star, true).tails?.tieMm === 1100 && !("tails" in starWithTails(tailed, false)) && starWithTails(tailed, true).tails?.tieMm === 1000, "זנבות on and off, a typed height kept");
  assert(starTailsMm(tailed) === 8 * 3400 && near(starClothMm(tailed), starClothMm(star) + 8 * 3400, 1), "the cloth to cut counts every tail's drop");
  assert(starRedrawn(tailed, newSwag({ x: 0, y: 0 }, { x: 3000, y: 0 }, 4000)).tails?.tieMm === 1000, "a star drawn again keeps its tails");
  assert(clothView("ceiling-drapes", tailed, { structure })!.tails === starTails(tailed, structure) && !clothView("ceiling-drapes", star, { structure })!.tails, "the view carries them");
  assert(near(clothAreaMm2(tailed) ?? 0, clothAreaMm2(star) ?? 0, 1), "tails add nothing to what is billed (DECIDE 13)");
}
console.log("ceiling-cloth self-check passed");
