// The up-lights at the foot of the curtains (SceneSettings.upLights): lamps on the floor that wash the cloth
// from below, as a draped hall is lit. They are NOT lights in the room — a light more is a recompile, and a
// phone has none (components/scene/device.ts) — but a mark on the cloth's material (types.ts ClothWash) that
// says where the lamps stand; the viewer draws the pool of light on the cloth itself (scene-materials.ts).
// Pure. Run: npm run check:scene-wash
import type { Point } from "@/lib/studio/hall";
import type { ItemBuild } from "./collect";
import type { ClothWash, MaterialRef } from "./types";

/** About this far between two lamps along a curtain. */
export const LAMP_EVERY_MM = 2800;
/** A run whose ends are nearer than this share of its length is bent: no one line of lamps lies under it. */
const STRAIGHT = 0.98;
/** How much of the walls' light a bend's cloth gets, and the cloth in the air. */
const BEND_SHARE = 0.4;
const AIR_SHARE = 0.16;

/** The lamps under a curtain hung along `path`: a whole number of them, evenly spaced and half a gap in from
 *  its ends, so a tied curtain of a usual width has one under its middle. */
export function washAlong(path: readonly Point[]): ClothWash {
  let length = 0;
  for (let i = 1; i < path.length; i++) length += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  const [a, b] = [path[0], path[path.length - 1]];
  const chord = path.length < 2 ? 0 : Math.hypot(b.x - a.x, b.y - a.y);
  if (chord < 1 || chord < length * STRAIGHT) return { kind: "even", share: BEND_SHARE };
  const [x, y] = [(b.x - a.x) / chord, (b.y - a.y) / chord];
  const everyMm = chord / Math.max(1, Math.round(chord / LAMP_EVERY_MM));
  const round = (n: number, to: number) => Math.round(n * to) / to;
  return { kind: "line", x: round(x, 1e4), y: round(y, 1e4), atMm: Math.round(a.x * x + a.y * y + everyMm / 2), everyMm: Math.round(everyMm) };
}

/** `build` with every cloth of it lit: a curtain along its `path`, or (no path) the cloth in the air. Its rod,
 *  its brass and its posts are as they were. */
export function washed(build: ItemBuild, path?: readonly Point[]): ItemBuild {
  const wash: ClothWash = path ? washAlong(path) : { kind: "even", share: AIR_SHARE };
  const lit = (m: MaterialRef): MaterialRef => (m.kind === "fabric" ? { ...m, wash } : m);
  return { ...build, material: lit(build.material), parts: build.parts.map((p) => (p.material ? { ...p, material: lit(p.material) } : p)) };
}
