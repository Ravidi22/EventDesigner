// npm run check:scene-wash — a dark hall and its up-lights (./wash.ts): what they change and what they leave.
import { buildScene } from "./build";
import { fixtureInput } from "./fixture";
import { ENVELOPE } from "./materials";
import type { MaterialRef, Scene } from "./types";
import { LAMP_EVERY_MM, washAlong } from "./wash";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const build = (extra: object): Scene => {
  const input = fixtureInput(false);
  return buildScene({ ...input, settings: { ...input.settings, ...extra } });
};
const bodies = (s: Scene) => s.nodes.flatMap((n) => (n.kind === "body" ? [n] : []));
const colours = (s: Scene, type: string) => new Map(bodies(s).flatMap((b) => (b.tag.type === type ? [[b.id, b.material.colour] as const] : [])));
const refs = (s: Scene) => bodies(s).flatMap((b) => [b.material, ...b.parts.flatMap((p) => (p.material ? [p.material] : []))].map((m) => ({ id: b.id, m })));
const washedRefs = (s: Scene) => refs(s).filter((r) => r.m.wash);
const bare = (s: Scene) => JSON.stringify(s, (k, v) => (k === "wash" ? undefined : v));

const plain = build({});
const lit = build({ upLights: true });
const dark = build({ darkHall: true });

assert(washedRefs(plain).length === 0, "no up-lights unless asked for");
assert(washedRefs(lit).length > 0 && washedRefs(lit).every((r) => r.m.kind === "fabric"), "asked for: the cloths alone, never a rod or its brass");
for (const id of ["p-curtain", "p-rod-curtain", "p-swag", "p-sail"]) assert(washedRefs(lit).some((r) => r.id.includes(id)), `…${id} among them`);
assert(!washedRefs(lit).some((r) => /cloth|runner|rug/.test(r.id)), "…and no table's cloth or rug");
assert(bare(lit) === bare(plain), "nothing else in the room changes: no light is added, so nothing recompiles and a phone has it too");

const [before, after] = [colours(plain, "wall"), colours(dark, "wall")];
assert(["w-top-a", "w-left", "w-bot-a", "w-shared"].every((w) => after.get(`wall:${w}`) === ENVELOPE.dark), "a dark hall: the walls round it are dark");
assert(["w-top-b", "w-right"].every((w) => after.get(`wall:${w}`) === before.get(`wall:${w}`)), "…the terrace's kerbs are as they were");
assert([...colours(dark, "ceiling").values()].every((c) => c === ENVELOPE.dark), "…and the ceiling is dark");

const line = (w: MaterialRef["wash"]) => (w?.kind === "line" ? w : null);
const tied = line(washAlong([{ x: 1000, y: 500 }, { x: 5000, y: 500 }]));
assert(tied !== null && tied.everyMm === 4000 && tied.atMm === 3000, "a 4 m curtain has one lamp, under its middle");
const long = line(washAlong([{ x: 0, y: 20_000 }, { x: 0, y: 0 }]));
assert(long !== null && Math.abs(long.everyMm - LAMP_EVERY_MM) < 200 && long.y === -1, "a long one has them evenly, along its own line whichever way it was drawn");
assert(washAlong([{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 3000 }]).kind === "even" && washAlong([]).kind === "even", "a bend has no one line of lamps: its cloth is lit evenly");
console.log("scene-wash self-check passed");
