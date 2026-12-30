// The home page's hall: the hall of the film above it (public/events/01/hall.webp), built as a 3D room in the
// colours a visitor chose. Its shell is the app's own (lib/scene/build.ts, a dark hall); what stands in it is
// modelled from the picture (./pieces.ts). Its pictures (./choices.ts) are taken from this same room.
//
// Every place is said as the camera sees it: metres to its right, metres ahead of it (./views.ts EYE).
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { VenueStructure } from "@/lib/venues/structure";
import type { Zone } from "@/lib/venues/zone";
import { eventPlan } from "@/lib/events/plan";
import { withResolved } from "@/lib/studio/catalog-resolver";
import type { Product } from "@/lib/catalog/types";
import { buildScene } from "@/lib/scene/build";
import type { Scene, SceneNode, SceneSettings, Transform } from "@/lib/scene/types";
import * as P from "./pieces";
import type { HallChoice } from "./choices";
import { seeded } from "./random";
import { EYE } from "./views";
const W = 27000, D = 21000, H = 9500;
const at = (x: number, d: number, z = 0, rot = 0, s = 1): Transform => P.T(EYE.x + x * 1000, EYE.y - d * 1000, z, rot, s);
const xy = (x: number, d: number) => ({ x: EYE.x + x * 1000, y: EYE.y - d * 1000 });

const CLOTHS: Record<HallChoice["drape"], { drape: string; cloth: string; floor: string }> = {
  brown: { drape: "#412a20", cloth: "#4b3934", floor: "#382823" },
  navy: { drape: "#1b3060", cloth: "#1f2c50", floor: "#101a33" },
  cream: { drape: "#d9c9b2", cloth: "#d8c8b2", floor: "#6d5a49" },
};
const HEADS: Record<HallChoice["flower"], string[]> = { white: ["#f3f6ff", "#f4f3ea"], pink: ["#ecb9d0", "#f8e6ee"], wine: ["#4a0d1c", "#651a2c"] };

export const HALL_SETTINGS: SceneSettings = { mood: "night", viewpoints: [], tour: null, tableware: false, darkHall: true };

export function hallScene(choice: HallChoice): Scene {
  const o = { ...CLOTHS[choice.drape], flower: HEADS[choice.flower], lamp: choice.light };
  // The floor covering is a rug from wall to wall. It is this room's own row, never the visitor's catalog's.
  const rug = { id: "home-hall-floor", name: "", category: "rugs", layer: "floor", dimensions: { widthMm: 3000, depthMm: 2000, heightMm: 0 }, categoryFields: {}, styleTags: [], variants: [{ id: "home-hall-floor", name: "", swatch: o.floor }] } as unknown as Product;
  const doc = { calibration: { mmPerUnit: 1 }, tables: [], placements: [{ id: "f", variantId: "home-hall-floor", layer: "floor", quantity: 1, position: { x: W / 2, y: D / 2 }, rotation: 0, scale: 1, sizeMm: { widthMm: W - 100, depthMm: D - 100 } }] } as unknown as DesignDocumentContent;
  const structure: VenueStructure = { nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: W, y: 0 }, { id: "c", x: W, y: D }, { id: "d", x: 0, y: D }], walls: [{ id: "n", a: "a", b: "b", kind: "wall" }, { id: "e", a: "b", b: "c", kind: "wall" }, { id: "s", a: "c", b: "d", kind: "wall" }, { id: "w", a: "d", b: "a", kind: "wall" }], entrances: [], features: [] };
  const zones: Zone[] = [{ id: "z", venueId: "v", name: "אולם", kind: "hall", source: { type: "face", anchor: { x: W / 2, y: D / 2 } }, ceilingHeightMm: H, createdAt: 0 }];
  const plan = eventPlan({ venueId: "v", zoneIds: ["z"] }, { structure, zones, mmPerUnit: 1, access: "granted" });
  const scene = withResolved([rug], () => buildScene({ doc, plan, structure: plan.structure, settings: HALL_SETTINGS, author: false }));
  const n: SceneNode[] = [];
  const add = (_part: string, nodes: () => SceneNode[]) => n.push(...nodes());
  add("lights", () => {
    const g = [at(-5.7, 9.4, 3150), at(2.75, 14.6, 3250), at(9.6, 11.4, 3400)], b = [at(-2.65, 13.2, 3050)];
    return o.lamp === "bowls" ? P.bowlChandelier([...g, ...b]) : o.lamp === "grand" ? P.grandChandelier([...g, ...b]) : [...P.grandChandelier(g), ...P.bowlChandelier(b)];
  });
  add("drapes", () => {
    const g = (id: string, a: [number, number], b: [number, number], tieZ: number, tie: number, s: number) => P.gatheredDrape(id, xy(...a), xy(...b), H, tieZ, tie, o.drape, s);
    return [
      ...P.backdrop([{ x: 250, y: D }, { x: 250, y: 250 }, { x: W - 250, y: 250 }, { x: W - 250, y: D }], H, o.drape),
      ...g("d1", [-11.4, 7.5], [-8.6, 12.6], 1500, 0.55, 1), ...g("d2", [-8.4, 12.4], [-3.4, 16.2], 2300, 0.62, 2), ...g("d3", [-3.6, 17.6], [-0.9, 17.8], 1500, 0.5, 3),
      ...g("d4", [-1.4, 16.6], [2.4, 16.8], 2500, 0.55, 4), ...g("d5", [1.9, 17.2], [5.6, 16.6], 1900, 0.4, 5), ...g("d6", [5.7, 16.4], [9, 15.2], 1500, 0.55, 6), ...g("d7", [8.9, 14.6], [12.4, 11.2], 1500, 0.5, 7),
    ];
  });
  add("ring", () => P.ceilingRing(EYE.x + 1300, EYE.y - 10600, 2300, 7600, 5150, 9300, o.drape));
  add("stage", () => {
    const X = (x: number) => EYE.x + x * 1000, Y = (d: number) => EYE.y - d * 1000, b: [number, number, number, number, number, number][] = [];
    b.push([X(1.6), Y(9.6), 7600, 6600, 0, 600]);
    [400, 200].forEach((h, i) => b.push([X(2.6), Y(6.3 - i * 0.42) + 210, 4400, 420, 0, h]));
    b.push([X(-1.2), Y(15.2), 9000, 2600, 0, 1150]);
    [950, 750].forEach((h, i) => b.push([X(-2.4), Y(13.9 - i * 0.45) + 225, 2300, 450, 0, h]));
    return P.slab("stage", o.floor, b);
  });
  add("tables", () => [
    ...P.drapedTable("near", 3000, 1500, false, o.cloth, [at(-2.42, 5.75, 0, 32)]),
    ...P.drapedTable("round", 1800, 1800, true, o.cloth, [at(-5.9, 8.4), at(-8.2, 11.2), at(5.8, 11.5), at(8.6, 9.6), at(3.6, 13)]),
    ...P.coveredChair(o.cloth, [...[[-1.93, 3.9], [-2.82, 4.42], [-3.7, 4.97]].map(([x, d]) => at(x, d, 0, 32 + 180)), at(-4.9, 7.5, 0, 200), at(-6.4, 7.2, 0, 160), at(5, 10.3, 0, 190), at(6.6, 10.4, 0, 170), at(8, 8.5, 0, 190)]),
  ]);
  add("table-top", () => {
    const c = Math.cos((32 * Math.PI) / 180), s = Math.sin((32 * Math.PI) / 180), on = (u: number, v: number, z = 764, r = 0, k = 1) => P.T(EYE.x - 2420 + u * c - v * s, EYE.y - 5750 + u * s + v * c, z, r, k);
    const far = [[-5.9, 8.4], [5.8, 11.5], [8.6, 9.6], [3.6, 13], [-8.2, 11.2]] as const;
    return [
      ...P.tallGlass("tg1", 1020, [on(-1050, 80), on(420, -330), on(930, 330), ...far.map(([x, d]) => at(x - 0.25, d, 764)), at(-4.3, 13.2, 1150), at(0.2, 14.4, 1150), at(-5, 14, 1150)]),
      ...P.tallGlass("tg2", 860, [on(-820, -240), on(150, 260), on(780, 80), ...far.map(([x, d]) => at(x + 0.1, d + 0.15, 764)), at(-4.6, 13.6, 1150), at(0.5, 14, 1150)]),
      ...P.tallGlass("tg3", 720, [on(-900, 200), on(250, -60), on(1080, -150), ...far.map(([x, d]) => at(x - 0.1, d - 0.2, 764))]),
      ...P.callaVase("cv1", 6, 330, [on(-330, 60), ...far.map(([x, d]) => at(x + 0.35, d - 0.1, 764))]),
      ...P.callaVase("cv2", 4, 270, [on(110, -60, 764, 40), on(860, -260, 764, 90), at(-0.75, 5.6, 0, 20), at(5.4, 6.6, 600)]),
      ...P.pillar("pt", 190, true, [on(-560, 330), on(-420, 420), on(520, 300), on(640, 420), ...far.map(([x, d]) => at(x, d - 0.4, 764))]),
    ];
  });
  add("flowers", () => {
    const r = seeded(21), heads: Transform[][] = o.flower.map(() => []), fog: Transform[] = [];
    const bank = (path: [number, number, number][], wide: number, count: number, big: number) => {
      for (let i = 0; i < count; i++) {
        const t = r() * (path.length - 1), k = Math.min(path.length - 2, Math.floor(t)), f = t - k, p = path[k], q = path[k + 1], side = (r() * 2 - 1) * wide, top = p[2] + (q[2] - p[2]) * f;
        const z = top * (1 - Math.pow(Math.abs(side) / wide, 1.7) * 0.85) * (0.8 + r() * 0.25), s = big * (0.42 + r() * 0.5);
        const w = at(p[0] + (q[0] - p[0]) * f + side, p[1] + (q[1] - p[1]) * f + (r() - 0.5) * wide, Math.max(80, z), r() * 360, s);
        if (i % 3 === 1) w.scale = 60 + r() * 45;
        if (i % 5 === 4) fog.push({ ...w, scale: 1.1 }); else heads[i % o.flower.length].push(w);
      }
    };
    bank([[-0.15, 2.75, 420], [0.45, 3.3, 950], [0.75, 4.4, 1000], [0.5, 5.6, 900]], 0.7, 210, 240);
    heads[0].push(at(0.5, 3.15, 1290, 10, 268), at(-0.12, 2.95, 960, 60, 235)); heads[o.flower.length - 1].push(at(0.62, 2.72, 900, 120, 250), at(1.02, 3.2, 980, 200, 205));
    bank([[4.9, 4.7, 350], [4.8, 5.7, 850], [4.9, 7, 1050], [5.2, 8.4, 900]], 0.8, 190, 240);
    heads[0].push(at(4.55, 6, 1250, 0, 290)); 
    bank([[-1, 12.6, 900], [-0.5, 13.8, 2000], [0.6, 13, 1300], [2.2, 12.8, 1250], [3.8, 12.6, 1000]], 0.65, 260, 230);
    bank([[-3.7, 12.6, 1000], [-4, 14, 2150], [-5.2, 13.2, 1500], [-7, 12, 1150]], 0.65, 260, 230);
    return [...heads.flatMap((h, i) => P.hydrangeas(`hy${i}`, o.flower[i], h)), ...P.gyps("gy", fog), ...P.callaStems("cs", [at(1.25, 3.4, 560, 30), at(0.05, 4.3, 850, 140), at(4.1, 6.3, 900, 60), at(5.5, 6, 850, 200), at(4.4, 7.4, 950, 10), at(3.4, 12.7, 1000, 30), at(1.2, 12.8, 1100, 70)])];
  });
  add("candles", () => [
    ...P.pillar("pc", 170, true, [at(1.35, 3.15), at(1.5, 3.05), at(4.05, 5.35), at(4.2, 5.25), at(3.85, 5.85, 400), at(3.7, 5.95, 400), at(3.45, 6.6, 600), at(3.55, 6.75, 600), at(3.35, 6.8, 600), ...Array.from({ length: 11 }, (_, i) => at(5.1 - i * 0.16, 7.6 + i * 0.5, 600)), at(-0.45, 6.6, 600), at(-0.62, 6.7, 600), at(-0.3, 6.75, 600)]),
    ...P.pillar("pb", 150, false, [...Array.from({ length: 6 }, (_, i) => at(-3.35 + (i % 2) * 0.12, 13.35 + Math.floor(i / 2) * 0.42, [750, 950, 1150][Math.floor(i / 2)])), ...Array.from({ length: 6 }, (_, i) => at(-1.45 - (i % 2) * 0.12, 13.35 + Math.floor(i / 2) * 0.42, [750, 950, 1150][Math.floor(i / 2)])), ...Array.from({ length: 12 }, (_, i) => at(-1 + i * 0.36, 12.35 - (i % 3) * 0.08, 600))]),
  ]);
  return { ...scene, nodes: [...scene.nodes, ...n] };
}
