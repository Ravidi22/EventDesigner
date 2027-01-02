// npm run check:scene-light — an event's hall is lit as one (lib/scene/light-plan.ts, ./room-light.ts, ./ceiling-rig.tsx):
// where the light falls, that a product by itself has none of it, and that three still has the anchors it is written into.
import { ShaderLib } from "three";
import { buildScene } from "@/lib/scene/build";
import { FIXTURE_PRODUCTS, fixtureInput } from "@/lib/scene/fixture";
import { itemScene } from "@/lib/scene/item-scene";
import type { EmitterNode, Scene } from "@/lib/scene/types";
import { ceilingRig, RIG_MIN_MM } from "./ceiling-rig";
import { HALL_LIGHT, roofsOf, roomLevelsAt } from "./light-rig";
import { bakeRoomLight, type RoomLightMap, withRoomLight } from "./room-light";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const at = (m: RoomLightMap, x: number, y: number, high = false): number[] => {
  const i = Math.floor(((x - m.x) / m.widthMm) * m.w);
  const j = Math.floor(((y - m.y) / m.heightMm) * m.h) + (high ? m.h : 0);
  return [...m.data.slice((j * m.w + i) * 4, (j * m.w + i) * 4 + 4)];
};

const scene = buildScene(fixtureInput(false));
assert((scene.pools ?? []).length > 0, "an event's tables are lit places");
assert(FIXTURE_PRODUCTS.slice(0, 5).every((p) => itemScene(p).scene.pools === undefined), "a product by itself is lit as it was");

const square = (x: number, y: number, half: number) => [{ x: x - half, y: y - half }, { x: x + half, y: y - half }, { x: x + half, y: y + half }, { x: x - half, y: y + half }];
const flame = (x: number, y: number, z: number, radiusMm = 10, strength = 1): EmitterNode => ({ kind: "emitter", id: `${x}-${y}`, at: { x, y, z }, colour: "#ffd9a0", radiusMm, strength }) as EmitterNode;
const room = (nodes: EmitterNode[], pools = [{ outline: square(5000, 5000, 900), spillMm: 700, strength: 1 }]): Pick<Scene, "bounds" | "pools" | "nodes"> => ({ bounds: { minX: 0, minY: 0, maxX: 20000, maxY: 20000, widthMm: 20000, heightMm: 20000 } as Scene["bounds"], pools, nodes });
const roof = [{ outline: square(10000, 10000, 10000), ceilingMm: 6000 }];

const m = bakeRoomLight(room([flame(5000, 5000, 850)]), roof);
assert(at(m, 5000, 5000)[3] > 0.95 && at(m, 5000, 6400)[3] > 0.5, "a table has the key whole, its chairs most of it");
assert(at(m, 10000, 10000)[3] === 0, "the way between has none");
const [r, g, b] = at(m, 5000, 5000);
assert(r > g && g > b && b > 0, "a candle is amber");
assert(at(m, 5900, 5000)[0] < r / 4 && at(m, 7000, 5000)[0] === 0, "…and is over within an arm or two");
const crowd = bakeRoomLight(room(Array.from({ length: 400 }, (_, i) => flame(4500 + (i % 20) * 50, 4500 + Math.floor(i / 20) * 50, 850))), roof);
assert(Math.max(...at(crowd, 5000, 5000).slice(0, 3)) <= 5, "four hundred candles burn nothing white");
assert(at(m, 200, 10000, true)[3] > 0 || at(m, 200, 9000, true)[3] > 0, "the walls are lit");
assert(at(m, 10000, 10000, true)[3] === 0, "…the middle of the room is not by them");

const rig = ceilingRig(roof, room([]).pools!);
assert(rig.trusses.length > 0 && rig.lamps.length > 0 && rig.lamps.every((l) => l.at[1] < 6 && l.to[1] < l.at[1]), "the lamps hang under the ceiling and aim down");
assert(ceilingRig([{ ...roof[0], ceilingMm: RIG_MIN_MM - 1 }], room([]).pools!).lamps.length === 0, "a low ceiling has none");
assert(roofsOf(scene).length > 0, "the fixture has a hall");

for (const shader of [ShaderLib.standard, ShaderLib.physical]) {
  const lit = withRoomLight(shader.fragmentShader);
  assert(lit !== null && lit.includes("directLight.color *= roomKey") && lit.includes("iblIrradiance *= roomFill"), "three still has the anchors of its lights");
}
for (const mood of ["day", "evening", "night"] as const) {
  const sky = roomLevelsAt(mood, 0);
  assert(sky.between === 1 && sky.betweenFill === 1 && Math.abs(roomLevelsAt(mood, 1).between - HALL_LIGHT[mood].levels.between) < 1e-9, `${mood}: the sun and the moon ask no map, a roof does`);
}
assert(roomLevelsAt("studio", 1).warm === 0, "the photo studio is as it was");
