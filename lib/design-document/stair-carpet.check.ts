// npm run check:stair-carpet — the self-check of ./stair-carpet.ts (EVE-126), kept beside it so it never ships in the browser bundle.
import type { Point, StageBuild, StageStair } from "./types";
import type { DeckType } from "../studio/stage-fill";
import { edgeItemShape, stageAreaMm2, stageFromArea, type DeckLookup } from "./stage";
import { flightCarpeted, flightCarpetMm2, stairCarpetMm2, surfaceIsCarpet } from "./stair-carpet";
import { measureTotals } from "./measure";
import type { DesignDocumentContent, Placement } from "./types";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;
const decks: Record<string, DeckType> = { big: { id: "big", widthMm: 2000, depthMm: 1000, heightMm: 600 } };
const deckOf: DeckLookup = (id) => decks[id];
const rect = (x: number, y: number, w: number, h: number): Point[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const s = stageFromArea(rect(0, 0, 6000, 4000), 2);
const flight: StageStair = { id: "f", edge: 0, t: 0.5, widthMm: 2000 };
const bench: StageStair = { id: "b", kind: "bench", edge: 1, t: 0.5, widthMm: 2000 };
const stage: StageBuild = { outline: s.outline, front: s.front, decks: ["big"], surfaceVariant: "rug", stairs: [flight, bench] };

// Which surfaces are carpets: every studio's "שטיח במה" (a stage surface) and a rug; never a hard floor or anything else.
assert(surfaceIsCarpet({ category: "stage-surfaces" }) && surfaceIsCarpet({ category: "rugs", appearance: {} }), "a stage carpet and a rug run down");
assert(!surfaceIsCarpet({ category: "stage-surfaces", appearance: { texture: "wood" } }), "a wooden floor stays on the deck");
assert(!surfaceIsCarpet({ category: "dance-floors" }) && !surfaceIsCarpet(undefined), "a dance floor or nothing stays on the deck (DECIDE 6)");
assert(flightCarpeted(stage, flight, true), "a flight on a carpeted stage is carpeted");
assert(!flightCarpeted(stage, flight, false), "a hard surface stays on the deck");
assert(!flightCarpeted(stage, bench, true), "a banquette is no flight");
assert(!flightCarpeted(stage, { ...flight, bare: true }, true), "a flight set בלי שטיח takes none");
assert(!flightCarpeted({ ...stage, surfaceVariant: undefined }, flight, true), "no surface, no carpet");

// Its treads and its risers: the footprint, plus what it climbs × its width.
const shape = edgeItemShape(stage, flight, deckOf)!;
const mm2 = flightCarpetMm2(stage, flight, deckOf, true);
assert(shape.riseMm === 600 && near(shape.widthMm, 2000), `a 2m flight up a 60cm stage (${shape.widthMm}, ${shape.riseMm})`);
assert(near(mm2, shape.depthMm * 2000 + 600 * 2000, 50), `treads + risers (${mm2} vs ${shape.depthMm * 2000 + 600 * 2000})`);
assert(near(stairCarpetMm2(stage, deckOf, true), mm2), "the stage's stairs are its one flight; the banquette adds nothing");
assert(stairCarpetMm2(stage, deckOf, false) === 0, "a hard surface adds nothing");

// Billed as more of the SAME surface row, by the m².
const p: Placement = { id: "s", variantId: "big", layer: "floor", quantity: 1, scale: 1, position: s.position, rotation: s.rotation, stage } as Placement;
const doc = { tables: [], placements: [p] } as unknown as DesignDocumentContent;
const base = { unitOf: (v: string) => (v === "rug" ? ("m2" as const) : ("unit" as const)), deckOf };
const withStairs = measureTotals(doc, { ...base, isCarpet: (v) => v === "rug" }).get("rug")!;
const deckOnly = measureTotals(doc, base).get("rug")!;
assert(near(deckOnly, stageAreaMm2(stage, deckOf) / 1e6, 0.01), `the deck's m² (${deckOnly})`);
assert(near(withStairs - deckOnly, mm2 / 1e6, 0.02), `…and the flight's on top (${withStairs} − ${deckOnly})`);
const bare = measureTotals({ ...doc, placements: [{ ...p, stage: { ...stage, stairs: [{ ...flight, bare: true }] } }] }, { ...base, isCarpet: () => true }).get("rug")!;
assert(near(bare, deckOnly, 0.001), "a bare flight bills no carpet");
console.log("stair-carpet: ok");
