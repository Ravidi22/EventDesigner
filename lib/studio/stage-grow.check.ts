// npm run check:stage-grow — the self-check of ./stage-grow.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Point } from "@/lib/design-document/types";
import { mergeStages, stageAreaMm2, stageFromArea, stageOutlineInRoom, toRoom, type DeckLookup, type StagePlacement } from "@/lib/design-document/stage";
import type { DeckType } from "./stage-fill";
import { closeJoined, flatCurved } from "./joins";
import { stageTarget } from "./sketch-joins";
import { growStage } from "./stage-grow";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const decks: Record<string, DeckType> = {
  sheet40: { id: "sheet40", widthMm: 2000, depthMm: 1000, heightMm: 400 },
  sheet60: { id: "sheet60", widthMm: 2000, depthMm: 1000, heightMm: 600 },
};
const deckOf: DeckLookup = (id) => decks[id];
const place = (id: string, area: Point[], front: number, deck: string, heightMm: number): StagePlacement => {
  const s = stageFromArea(area, front);
  return { id, variantId: deck, layer: "floor" as const, quantity: 1, scale: 1, position: s.position, rotation: s.rotation, stage: { outline: s.outline, front: s.front, decks: [deck], heightMm } };
};
const box = (pts: readonly Point[]) => {
  const xs = pts.map((q) => Math.round(q.x));
  const ys = pts.map((q) => Math.round(q.y));
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

// A 6×4 stage at 40 cm, its front along the bottom (y = 4000), with a flight in the middle of its
// east side and one on its front.
const A = place("A", [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 4000 }, { x: 0, y: 4000 }], 2, "sheet40", 400);
const sideOf = (p: StagePlacement, mid: Point) => {
  const room = stageOutlineInRoom(p);
  return room.findIndex((a, i) => {
    const b = room[(i + 1) % room.length];
    return Math.hypot((a.x + b.x) / 2 - mid.x, (a.y + b.y) / 2 - mid.y) < 1;
  });
};
const east = sideOf(A, { x: 6000, y: 2000 });
assert(east >= 0, "the fixture finds the east side");
A.stage.stairs = [
  { id: "eastFlight", edge: east, t: 0.5, widthMm: 1000 },
  { id: "frontFlight", edge: A.stage.front, t: 0.5, widthMm: 1000 },
];

// The stage tool draws a 2 m bay off the east side, closed along it in three clicks (EVE-205): on the
// side, out, out, and back on the side. The close is the bay alone: the stage is not in it.
const targets = [stageTarget(A)!];
const close = closeJoined(targets, [{ x: 6000, y: 1000 }, { x: 8000, y: 1000 }, { x: 8000, y: 3000 }, { x: 6000, y: 3000 }])!;
assert(!!close && close.refusal === null && close.on.id === "A", "a drawing off a stage closes along it");
const bay = flatCurved(close).outline;
const bb = box(bay);
assert(bb.minX === 6000 && bb.maxX === 8000 && bb.minY === 1000 && bb.maxY === 3000, "…NEW: the 2×2 bay, flush against the stage");

// The piece as the fill tool would build it: its own decks and height, which a grow does not keep.
const piece = place("preview", bay, 0, "sheet60", 600);
const grown = growStage(A, piece, deckOf)!;
assert(!!grown, "הרחבת הבמה: the stage and the bay make one stage");
const G: StagePlacement = { ...A, stage: grown.stage, position: grown.position, rotation: grown.rotation, mirrored: false };
assert(Math.abs(stageAreaMm2(grown.stage, deckOf) - 28e6) < 1e3, `…of both areas (got ${stageAreaMm2(grown.stage, deckOf)})`);
const gb = box(stageOutlineInRoom(G));
assert(gb.minX === 0 && gb.maxX === 8000 && gb.minY === 0 && gb.maxY === 4000, "…standing where the two stood");
assert(grown.stage.heightMm === 400 && !grown.stage.levels?.length, "…at the started stage's height, no level raised for the piece");
assert(grown.stage.decks.length === 1 && grown.stage.decks[0] === "sheet40", "…on the started stage's decks");
// The seam swallows the flight that stood where the bay now is; the front's stays.
assert(grown.swallowed.length === 1 && grown.swallowed[0].id === "eastFlight", "the flight on the covered stretch is named as swallowed");
assert((grown.stage.stairs ?? []).some((it) => it.id === "frontFlight"), "…the front's flight stays");
// The grow IS mergeStages (spec §9): the same outline as merging the stage with the piece at its height.
const same = mergeStages([A, { ...piece, stage: { ...piece.stage, decks: A.stage.decks, heightMm: 400, stairs: [] } }], deckOf)!;
assert(JSON.stringify(same.stage.outline) === JSON.stringify(grown.stage.outline) && same.position.x === grown.position.x, "the grow is mergeStages with the started stage first");

// A flight the whole length of the east side is not gone but cut in two round the bay (homeItem):
// still named, as the seam takes its middle.
const fullEast: StagePlacement = { ...A, stage: { ...A.stage, stairs: [{ id: "longFlight", edge: east, t: 0.5, widthMm: 4000 }] } };
const g3 = growStage(fullEast, piece, deckOf)!;
const halves = (g3.stage.stairs ?? []).filter((it) => it.id.split("~")[0] === "longFlight");
assert(halves.length === 2 && halves.every((it) => Math.abs(it.widthMm - 1000) <= 1), `…a flight along the whole side is cut in two, 1 m each (got ${JSON.stringify(halves.map((it) => it.widthMm))})`);
assert(g3.swallowed.length === 1 && g3.swallowed[0].id === "longFlight", "…and named as what the seam takes");
// A flight away from the bay is carried whole, and named by nobody.
const clear: StagePlacement = { ...A, stage: { ...A.stage, stairs: [{ id: "northEast", edge: east, t: 0.1, widthMm: 600 }] } };
assert(growStage(clear, piece, deckOf)!.swallowed.length === 0, "…a flight clear of the bay is not named");

// A level on the started stage comes along; a piece apart from it grows nothing.
const withLevel: StagePlacement = { ...A, stage: { ...A.stage, stairs: [], levels: [{ id: "riser", outline: [{ x: -3000, y: -2000 }, { x: -1000, y: -2000 }, { x: -1000, y: 0 }, { x: -3000, y: 0 }], heightMm: 600 }] } };
const g2 = growStage(withLevel, piece, deckOf)!;
assert(g2.stage.levels?.length === 1 && g2.stage.levels[0].id === "riser" && g2.stage.levels[0].heightMm === 600, "the started stage's level is kept, at its height");
// …and where it stood in the room, though the grown stage has a frame of its own (review, 2026-12-27).
const lvlRoom = (p: StagePlacement) => box(p.stage.levels![0].outline.map((q) => toRoom(p, q)));
assert(JSON.stringify(lvlRoom({ ...withLevel, stage: g2.stage, position: g2.position, rotation: g2.rotation, mirrored: false })) === JSON.stringify(lvlRoom(withLevel)), "…standing where it stood in the room");

// A stage turned off the room's axes (30°): the bay closed along it, rounded to the mm as the canvas
// rounds it and laid as the fill tool lays it, still grows it to both areas, at its height.
const turn = (q: Point): Point => ({ x: 1000 + q.x * Math.cos(Math.PI / 6) - q.y * Math.sin(Math.PI / 6), y: 2000 + q.x * Math.sin(Math.PI / 6) + q.y * Math.cos(Math.PI / 6) });
const T = place("T", [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 4000 }, { x: 0, y: 4000 }].map(turn), 2, "sheet40", 400);
const tClose = closeJoined([stageTarget(T)!], [{ x: 6000, y: 1000 }, { x: 8000, y: 1000 }, { x: 8000, y: 3000 }, { x: 6000, y: 3000 }].map(turn))!;
assert(!!tClose && tClose.refusal === null, "a drawing off a turned stage closes along it");
const tBay = flatCurved(tClose).outline.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y) }));
const tGrown = growStage(T, place("preview", tBay, 0, "sheet60", 600), deckOf);
assert(!!tGrown && Math.abs(stageAreaMm2(tGrown.stage, deckOf) - 28e6) < 2e4 && tGrown.stage.heightMm === 400 && !tGrown.stage.levels?.length, `…and grows it, turned too (got ${tGrown ? stageAreaMm2(tGrown.stage, deckOf) : null})`);
const far = place("far", [{ x: 9000, y: 0 }, { x: 11000, y: 0 }, { x: 11000, y: 2000 }, { x: 9000, y: 2000 }], 0, "sheet40", 400);
assert(growStage(A, far, deckOf) === null, "a piece that does not touch the stage grows nothing");

console.log("stage-grow: ok");
