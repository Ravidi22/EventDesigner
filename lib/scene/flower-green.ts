// The GREENS of a full arrangement: what shows between its flowers, and how much of it. A mix that is a third
// ivy and eucalyptus is a third leaves, spilling out from under the flowers onto the cloth (a real wreath round
// candles, 2027-01-02); a mix of flowers alone is closed over by them. And the two stems that leave the round: a
// grass arching out of its top, and amaranthus hanging from its foot.
//
// Pure. Run: npm run check:flower-green
import { lineColours, type FlowerDrawSpec } from "@/lib/catalog/flower-draw";
import { FLOWER_KIND_BY_ID } from "@/lib/catalog/flower-kinds";
import { PLANT_BY_ID } from "@/lib/catalog/flower-library";
import type { Surface } from "./flower-pack";
import { rng } from "./petals";
import { SPRIG_PLANTS, STEM_PLANTS } from "./plant-mesh";
import { type Transform, transform, vec3 } from "./types";

export interface GreenLine {
  plant: string;
  qty: number;
  col: string;
}

type Spec = Pick<FlowerDrawSpec, "lines" | "shade">;
const plantOf = (l: Spec["lines"][number]) => (l.plant ? PLANT_BY_ID[l.plant] : undefined);
const linesOf = (spec: Spec, want: (l: Spec["lines"][number]) => boolean): GreenLine[] => {
  const cols = lineColours(spec.lines, spec.shade);
  return spec.lines.flatMap((l, i) => (l.plant && l.qty > 0 && want(l) ? [{ plant: l.plant, qty: l.qty, col: cols[i].col }] : []));
};

/** A tall grass, a plume: it stands out of the top, where a leaf lies among the flowers. */
const arches = (l: Spec["lines"][number]) => plantOf(l)?.structure === "blade" && STEM_PLANTS.has(l.plant!);
/** An אשכול נשפך: it hangs. */
const hangs = (l: Spec["lines"][number]) => plantOf(l)?.structure === "drape";
export const plumesOf = (spec: Spec): GreenLine[] => linesOf(spec, arches);
export const drapesOf = (spec: Spec): GreenLine[] => linesOf(spec, hangs);
export const leavesOf = (spec: Spec): GreenLine[] => linesOf(spec, (l) => FLOWER_KIND_BY_ID[l.kind].role === "green" && SPRIG_PLANTS.has(l.plant!) && !arches(l));

/** Under this share of the stems the greens are a touch between flowers, as they always were. */
const LEAFY_FROM = 0.18;
/** How much of the surface is left to the flowers, from the leaves' share of the stems: 1 = all of it. */
export function flowersShare(spec: Spec): number {
  const all = spec.lines.reduce((n, l) => n + Math.max(0, l.qty), 0);
  const green = leavesOf(spec).reduce((n, l) => n + l.qty, 0);
  const g = all ? green / all : 0;
  return g <= LEAFY_FROM ? 1 : Math.max(0.52, 1 - 1.3 * g);
}

/** A sprig among the flowers is this long, give or take a quarter, and covers this much of its own square. */
const SPRIG_MM = 155;
const SPRIG_COVERS = 0.16;
const SPRIGS_MAX = 320;
/** Every third sprig stands out through the flowers instead of lying along them, this far from the surface. */
const OUT_DEG = 72;

export interface Sprig {
  plant: string;
  col: string;
  /** Picks one of the sprig's versions. */
  turn: number;
  len: number;
  at: Transform;
}

/** The leaves over a surface, as many as it leaves to them: each lies along it, mostly outward. */
export function sprigsOver(spec: Spec, surface: Surface, seed: number): Sprig[] {
  const full = flowersShare(spec);
  const lines = leavesOf(spec);
  if (full >= 1 || !lines.length) return [];
  // Cut to the piece: a small bowl's leaves are short.
  const cut = Math.round(Math.min(SPRIG_MM, Math.sqrt(surface.area) * 0.42));
  const n = Math.min(SPRIGS_MAX, Math.ceil((surface.area * (1 - full) * 2) / (cut * cut * SPRIG_COVERS)));
  const total = lines.reduce((t, l) => t + l.qty, 0);
  const rnd = rng(seed + 17);
  return Array.from({ length: n }, (_, i) => {
    let pick = ((i * 0.618034 + 0.31) % 1) * total;
    const line = lines.find((l) => (pick -= l.qty) < 0) ?? lines[0];
    let q = surface.at((i + rnd()) / n, (i * 0.7548776662 + rnd() * 0.1) % 1);
    // Every other one low on its side, where the leaves spill out from under the flowers.
    for (let k = 0; i % 2 && k < 2; k++) {
      const low = surface.at(rnd(), rnd());
      if (low.tilt > q.tilt) q = low;
    }
    const turn = (rnd() - 0.5) * 2.4;
    const len = Math.round(cut * (0.75 + 0.5 * rnd()));
    // Along the surface, outward and down it: a sprig grows along its own +x.
    const at: Transform = { ...transform(vec3(q.x, q.y, q.z), (q.th * 180) / Math.PI - 90), tiltDeg: Math.round((i % 3 ? Math.min(110, q.tilt * 0.9) : q.tilt - OUT_DEG + 30 * rnd()) * 10) / 10, spinDeg: Math.round(((turn + Math.PI / 2) * 1800) / Math.PI) / 10 };
    return { plant: line.plant, col: line.col, turn: i + turn, len, at };
  });
}
