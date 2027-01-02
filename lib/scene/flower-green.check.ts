// npm run check:flower-green — the self-check of ./flower-green.ts and of what it dresses, kept beside them so
// it never ships in the browser bundle.
import { drapesOf, flowersShare, leavesOf, plumesOf, sprigsOver } from "./flower-green";
import { revolved, trailing } from "./flower-pack";
import { flowerBuild } from "./flowers";
import { edgeAlong } from "./tables";
import type { FlowerDrawSpec } from "@/lib/catalog/flower-draw";
import type { NodeTag } from "./types";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const tag: NodeTag = { type: "flowers", id: "f" };
const rose = { kind: "rose" as const, plant: "rose", qty: 60 };
const ivy = (qty: number) => ({ kind: "green" as const, plant: "ivy", qty });
const spec = (lines: FlowerDrawSpec["lines"], more: Partial<FlowerDrawSpec> = {}): FlowerDrawSpec => ({ form: "dome", w: 700, h: 700, lines, seed: 5, shade: "#e8bcce", ...more });

// How much is left to the flowers.
assert(flowersShare(spec([rose])) === 1 && flowersShare(spec([rose, ivy(6)])) === 1, "flowers alone, or with a touch of green, close over it all");
const third = flowersShare(spec([rose, ivy(30)]));
const half = flowersShare(spec([rose, ivy(60)]));
assert(third < 0.8 && half < third && half >= 0.45, `the more leaves in the mix, the less is left to the flowers (${third.toFixed(2)}, ${half.toFixed(2)})`);

const ball = revolved(Array.from({ length: 25 }, (_, i) => ({ r: 300 * Math.sin((Math.PI * i) / 24), z: 300 - 300 * Math.cos((Math.PI * i) / 24) })));
const sprigs = sprigsOver(spec([rose, ivy(30)]), ball, 3);
assert(sprigs.length > 40 && sprigs.length <= 320 && sprigs.every((s) => s.plant === "ivy" && s.len > 100), `its leaves lie over it (${sprigs.length})`);
assert(sprigsOver(spec([rose]), ball, 3).length === 0, "no greens, no leaves");
assert(JSON.stringify(sprigsOver(spec([rose, ivy(30)]), ball, 3)) === JSON.stringify(sprigs), "the same seed, the same leaves");

// A grass stands out of the top, an amaranthus hangs over the vase; neither is packed among the flowers.
const grass = { kind: "green" as const, plant: "pennisetum", qty: 12, colour: "#7a5563" };
const amaranth = { kind: "filler" as const, plant: "amaranthus", qty: 6, colour: "#a9b84a" };
const mixed = spec([grass, rose, ivy(20), amaranth]);
assert(plumesOf(mixed).length === 1 && drapesOf(mixed).length === 1 && leavesOf(mixed).every((l) => l.plant === "ivy"), "each green is read by how it grows");
const built = flowerBuild(mixed, 600, tag);
const plumes = built.instanced.filter((r) => r.key.startsWith("plume:"));
const cords = built.instanced.filter((r) => r.key.startsWith("flower:amaranthus:"));
assert(plumes.length === 24 && plumes.every((r) => r.at.at.z > 300 && (r.at.tiltDeg ?? 0) < 50), "the grasses rise from its upper half");
assert(cords.length === 5 && cords.every((r) => r.at.at.z < 300) && cords.every((r) => Math.hypot(r.at.at.x, r.at.at.y) > 120), "a few bunches of cords hang at its rim, from its lower half");
assert(built.parts.every((p) => p.material?.kind !== "leaves" || p.material.colour !== "#7a5563") && built.material.colour !== "#7a5563", "its leaves are its leaves' green, not the grass's purple");

// What falls: out over the edge, down, and along the floor, looking up, out and up again.
const fall = trailing([{ x: -200, z: 0, w: 150, h: 100 }, { x: 0, z: 0, w: 150, h: 100 }, { x: 20, z: -60, w: 150, h: 100 }, { x: 20, z: -150, w: 150, h: 100 }, { x: 20, z: -560, w: 150, h: 100 }, { x: 20, z: -700, w: 150, h: 100 }, { x: 300, z: -740, w: 150, h: 60 }], 0);
const spots = Array.from({ length: 400 }, (_, i) => fall.at((i + 0.5) / 400, 0.5));
assert(spots[5].tilt < 20 && spots[5].z > 80, "on the table it looks up");
const hung = spots.filter((s) => s.z < -200 && s.z > -500);
assert(hung.length > 40 && hung.every((s) => s.x > 100 && Math.abs(s.tilt - 90) < 30 && Math.abs(s.th) < 0.2), "hanging, it stands off the cloth and looks out");
const gap = Math.max(...spots.slice(1).map((s, i) => Math.hypot(s.x - spots[i].x, s.z - spots[i].z)));
assert(gap < 60, `nothing is torn at the edge (${gap.toFixed(0)})`);
const back = trailing([{ x: 0, z: 0, w: 100, h: 50 }, { x: 0, z: -500, w: 100, h: 50 }], Math.PI).at(0.5, 0.5);
assert(back.x < -45 && Math.abs(Math.cos(back.th) + 1) < 1e-3, "turned about, it falls off the other end");

// The edge it falls from is the table's, and two tables pushed together have none between them.
const table = (x: number) => [{ x: x - 900, y: -450 }, { x: x + 900, y: -450 }, { x: x + 900, y: 450 }, { x: x - 900, y: 450 }];
assert(Math.abs(edgeAlong({ x: 300, y: 0 }, { x: 1, y: 0 }, [table(0)]) - 600) <= 10, "from where it lies to the table's end");
assert(Math.abs(edgeAlong({ x: 300, y: 0 }, { x: 1, y: 0 }, [table(0), table(1820)]) - 2420) <= 10, "a block is one table");
const far = flowerBuild(spec([rose], { form: "runner", w: 800, h: 400, fall: "end" }), 250, tag, { dropMm: 750, edges: { start: 400, end: 1300 } }).instanced.filter((r) => r.key.startsWith("flower:"));
assert(far.filter((r) => r.at.at.z < -60).every((r) => r.at.at.x > 1300) && far.some((r) => r.at.at.x > 700 && r.at.at.x < 1200 && r.at.at.z > 0), "set back from the edge, it goes on along the table and only then down");
console.log("flower green ok");
