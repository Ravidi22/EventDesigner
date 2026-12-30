// A place setting at every seat of a table: charger, plate, a folded napkin, a water glass and a
// wine glass, a knife and a fork. Seen on plan A in a browser (2026-10-23): a dressed table with
// no settings reads as a table nobody is coming to; the eye looks for the plates before it looks
// at the flowers.
//
// ⚠ ILLUSTRATION, NOT INVENTORY. Nothing here is in the design document or the catalog: these are
// not counted, quoted, packed or ordered — a venue supplies its own dishes, and a designer who
// rents chargers places them as catalog items like any other. That is why the setting is generic
// (white plate, champagne charger, silver), why it is one switch on the event's camera work
// (SceneSettings.tableware — on unless switched off), and why it lives here and not in items.ts.
//
// WHERE a setting goes is measured, not assumed (Ravid, 2026-10-24: "make sure plates on table
// doesn't go over each other"). A fixed reach from the chair put two chargers on top of each other
// round a stadium table's end and across a corner, and glasses into the vase in the middle. So each
// setting is laid off the table's REAL edge along the diner's line of sight (`laySettings`): the
// charger a hand in from the edge, the whole setting kept on the top, clear of the centrepieces,
// clear of its neighbours — shrunk (to S_MIN at most) only as far as that takes, and left out
// where even the smallest one has no room. `npm run check:tableware` holds the cases.
//
// One geometry for every seat in the room: a single instanced body however many guests.
import type { Point } from "@/lib/studio/hall";
import { pointInPolygon } from "@/lib/venues/faces";
import type { SceneCollector, InstanceRequest } from "./collect";
import { pieceProfile } from "@/lib/catalog/piece-look";
import { headingDeg, turn } from "./frame";
import { glossMaterial, metalMaterial, clothMaterial } from "./materials";
import { cutleryParts, drinkingGlass, napkinParts, rounded, underneath } from "./table-pieces";
import { type MaterialRef, type Part, transform, vec3 } from "./types";

/** The charger's radius, and how far its near rim stands in from the table's edge. */
export const CHARGER_R_MM = 158;
// A hand-span in from the edge, as the sketch lays a designed setting (place-setting.ts EDGE_MM, EVE-132:
// "the current placement is a bit far from the edge").
export const EDGE_GAP_MM = 15;
/** The smallest a setting is drawn to fit (a side plate's size); below it the seat gets none. */
export const S_MIN = 0.6;
/** Below this scale a setting that could stand larger without its glasses drops them. */
export const GLASSES_FROM = 0.8;

/** Champagne, matte: a glossy charger mirrored the dark floor and read grey (2026-10-23). */
const CHARGER: MaterialRef = { colour: "#d8c7a2", kind: "matte" };
const PLATE = glossMaterial("#fbfbfa");
const NAPKIN = clothMaterial("#f6f3ee");
const SILVER = metalMaterial("#cfcfd4");

/** A piece laid at `x`, `y`, `z` of the setting. Its head points away from the diner, who sits at −y. */
const laid = (parts: Part[], x: number, y: number, z: number): Part[] =>
  parts.map((p) => {
    // The pieces are built with the diner at +y (./table-pieces.ts): turned half round here.
    if (p.shape === "sheet") return { ...p, at: vec3(x, y, z), rows: p.rows.map((row) => row.map((q) => vec3(-q.x, -q.y, q.z))) };
    return { ...p, at: vec3(x - p.at.x, y - p.at.y, z + p.at.z) };
  });
const turned = (profile: { r: number; z: number }[], x: number, y: number, z: number, segments: number, material: MaterialRef): Part => ({ shape: "lathe", profile: rounded(profile, segments > 30 ? 1 : 2), at: vec3(x, y, z), segments, material });
const PLATE_LOOK = { kind: "plate", shape: "round", rim: "plain", band: "none", pattern: "none", finish: "gloss" } as const;

/** One setting in its own frame: the diner at −y, the table's middle at +y, the table top at z 0 —
 *  the pieces a designed setting is laid with (./table-pieces.ts), in white and silver. */
export function settingParts(): Part[] {
  const charger = pieceProfile({ ...PLATE_LOOK, role: "charger" }, { R: CHARGER_R_MM, H: 16 })!;
  const plate = pieceProfile({ ...PLATE_LOOK, role: "dinner" }, { R: 132, H: 22 })!;
  const well = charger[charger.length - 1].z;
  return [
    turned(charger, 0, 0, 0, 36, CHARGER),
    turned(plate, 0, 0, well, 36, PLATE),
    ...laid(napkinParts("flat", 100, 150, 12, NAPKIN, false), 0, -4, well + plate[plate.length - 1].z),
    underneath(2 * CHARGER_R_MM, 2 * CHARGER_R_MM),
  ];
}

/** …and what lies beside the plates, nothing on it: the cutlery and, but for a `bare` place, two glasses. */
export function besideParts(bare = false): Part[] {
  const glass = drinkingGlass();
  return [
    ...laid(cutleryParts("knife", "classic", 22, 225, SILVER), 182, 0, 0),
    ...laid(cutleryParts("fork", "classic", 25, 205, SILVER), -184, 0, 0),
    // A water glass and a wine glass, up and to the diner's right.
    ...(bare ? [] : [
    turned(pieceProfile({ kind: "glass", form: "water", band: "none" }, { R: 40, H: 175 })!, 120, 215, 0, 24, glass),
    turned(pieceProfile({ kind: "glass", form: "wine", band: "none" }, { R: 37, H: 190 })!, 200, 160, 0, 24, glass),
    ]),
  ];
}

// The setting as the fit reads it, in its own frame at full size: two discs it must keep to itself
// (the charger with the cutlery beside it; the two glasses) and the points that must stay on the top.
export const CORE = { c: { x: 0, y: 0 }, r: 205 };
const GLASSES = { c: { x: 160, y: 190 }, r: 88 };
const RIM: Point[] = [
  { x: 0, y: -CHARGER_R_MM },
  { x: -112, y: -112 },
  { x: 112, y: -112 },
  { x: -196, y: -100 },
  { x: 193, y: -107 },
  { x: -196, y: 100 },
  { x: 193, y: 107 },
  { x: 120, y: 255 },
  { x: 236, y: 160 },
];

/** A seat as the fit needs it: the chair's place in the room and the unit direction it faces. */
export interface SettingSeat {
  at: Point;
  facing: Point;
}

/** What stands on the top and must keep its floor — a vase's foot, a candlestick's base: a box
 *  `hw` × `hd` half-sizes about `c`, turned `rotationDeg`, or a disc of radius `hw` when `round`. */
export interface Keepout {
  c: Point;
  hw: number;
  hd: number;
  rotationDeg: number;
  round?: boolean;
}

interface Disc {
  c: Point;
  r: number;
}

/** Where one setting goes: its middle in the room, its turn (its +y along the diner's facing) and
 *  its planar scale. */
export interface SettingPlace {
  x: number;
  y: number;
  rotationDeg: number;
  scale: number;
  /** Drawn without its glasses: only the glasses had no room (a narrow top's centrepiece). */
  bare: boolean;
}

/** The nearest crossing of the ray from `o` along `u` with any edge of `polys`, as a distance. */
function rayHit(o: Point, u: Point, polys: readonly Point[][]): number | null {
  let best: number | null = null;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const den = u.x * ey - u.y * ex;
      if (Math.abs(den) < 1e-9) continue;
      const wx = a.x - o.x;
      const wy = a.y - o.y;
      const t = (wx * ey - wy * ex) / den;
      const s = (wx * u.y - wy * u.x) / den;
      if (t > 1e-6 && s >= -1e-9 && s <= 1 + 1e-9 && (best === null || t < best)) best = t;
    }
  }
  return best;
}

interface Slot {
  edge: Point;
  facing: Point;
  rotationDeg: number;
  /** How far the setting has slid along the edge, away from a neighbour it met (to the diner's
   *  left is +, along the facing turned a quarter clockwise). */
  shift: number;
}

/** A setting may slide this far along its edge, a step at a time, before it is shrunk instead. */
const MAX_SLIDE_MM = 120;
const SLIDE_STEP_MM = 20;
/** The furthest any part of a setting's discs stands from its seat's edge point, with a millimetre
 *  to spare: slid all the way, stood in by a full charger, its furthest disc at full size. */
export const REACH_MM = MAX_SLIDE_MM + CHARGER_R_MM + EDGE_GAP_MM + Math.max(Math.hypot(CORE.c.x, CORE.c.y) + CORE.r, Math.hypot(GLASSES.c.x, GLASSES.c.y) + GLASSES.r) + 1;

/** The setting at scale `s` in slot `q` — with its glasses, or `bare` without — its middle, the
 *  discs it keeps to itself and the room point of a frame point. */
export function placed(q: Slot, s: number, bare = false) {
  const inset = CHARGER_R_MM * s + EDGE_GAP_MM;
  const centre = { x: q.edge.x - q.facing.y * q.shift + q.facing.x * inset, y: q.edge.y + q.facing.x * q.shift + q.facing.y * inset };
  // The turn's cosine and sine, once per placing rather than per point: `turn` of the unit x is
  // exactly (cos, sin), so every point below lands where `turn` would put it, to the last bit.
  const { x: cos, y: sin } = turn({ x: 1, y: 0 }, q.rotationDeg);
  const room = (p: Point): Point => {
    const px = p.x * s;
    const py = p.y * s;
    return { x: centre.x + (px * cos - py * sin), y: centre.y + (px * sin + py * cos) };
  };
  const discs: Disc[] = [{ c: room(CORE.c), r: CORE.r * s }];
  if (!bare) discs.push({ c: room(GLASSES.c), r: GLASSES.r * s });
  return { centre, discs, room };
}

const discsMeet = (a: Disc, b: Disc) => Math.hypot(a.c.x - b.c.x, a.c.y - b.c.y) < a.r + b.r;

/** A disc against a keep-out box (or disc): the nearest point of the box to the disc's middle. */
export function hitsKeepout(d: Disc, k: Keepout): boolean {
  if (k.round) return Math.hypot(d.c.x - k.c.x, d.c.y - k.c.y) < d.r + k.hw;
  const local = turn({ x: d.c.x - k.c.x, y: d.c.y - k.c.y }, -k.rotationDeg);
  const nx = Math.max(-k.hw, Math.min(k.hw, local.x));
  const ny = Math.max(-k.hd, Math.min(k.hd, local.y));
  return Math.hypot(local.x - nx, local.y - ny) < d.r;
}

/** The glasses' own rim points, which a bare setting does not have. */
const GLASS_RIM = RIM.slice(-2);
const BARE_RIM = RIM.slice(0, -2);

/** The setting fits on its own at scale `s`: every rim point on the top, no disc in a keep-out. */
function fitsAlone(q: Slot, s: number, tops: readonly Point[][], keepouts: readonly Keepout[], bare: boolean): boolean {
  const { discs, room } = placed(q, s, bare);
  const rim = bare ? BARE_RIM : RIM;
  if (!rim.every((p) => tops.some((poly) => pointInPolygon(room(p), poly as Point[])))) return false;
  return !discs.some((d) => keepouts.some((k) => hitsKeepout(d, k)));
}

/**
 * One place per seat (null where none fits), for the seats of ONE ring round the top `tops` (the
 * table's or the block's outlines, in the room). Each seat's setting stands off the edge its diner
 * faces; it takes the largest scale (1 down to S_MIN) at which it is wholly on the top and clear of
 * `keepouts`; then neighbours that still meet — a round end, a corner — shrink together, and a
 * setting that meets a kept one even at S_MIN is left out.
 */
export function laySettings(seats: readonly SettingSeat[], tops: readonly Point[][], keepouts: readonly Keepout[]): (SettingPlace | null)[] {
  const slots: (Slot | null)[] = seats.map((seat) => {
    const L = Math.hypot(seat.facing.x, seat.facing.y) || 1;
    const facing = { x: seat.facing.x / L, y: seat.facing.y / L };
    const t = rayHit(seat.at, facing, tops);
    if (t === null) return null;
    const edge = { x: seat.at.x + facing.x * t, y: seat.at.y + facing.y * t };
    return { edge, facing, rotationDeg: headingDeg({ x: 0, y: 0 }, facing) - 90, shift: 0 };
  });
  // The largest scale that fits on its own. The glasses go first: a setting keeps them while it
  // stays at GLASSES_FROM or larger, and otherwise drops them if it is then drawn bigger — a plate
  // shrunk to two thirds to keep two glasses reads worse than the plate without them.
  const bare = slots.map(() => false);
  const largest = (q: Slot, without: boolean): number | null => {
    for (let s = 1; s >= S_MIN - 1e-9; s -= 0.04) if (fitsAlone(q, s, tops, keepouts, without)) return s;
    return null;
  };
  const scale = slots.map((q, i) => {
    if (!q) return 0;
    const full = largest(q, false);
    if (full !== null && full >= GLASSES_FROM) return full;
    const plain = largest(q, true);
    if (plain !== null && (full === null || plain > full)) {
      bare[i] = true;
      return plain;
    }
    return full ?? S_MIN;
  });
  // Each seat's setting as it now stands, placed again only when its slot, scale or bareness
  // changed: the rounds below ask for every pair's discs, and placing them afresh for each ask was
  // three quarters of a large hall's build (2026-12-11, EVE-116).
  const memo: ({ q: Slot; s: number; bare: boolean; at: ReturnType<typeof placed> } | null)[] = slots.map(() => null);
  const at = (i: number) => {
    const q = slots[i]!;
    const m = memo[i];
    if (m && m.q === q && m.s === scale[i] && m.bare === bare[i]) return m.at;
    const fresh = placed(q, scale[i], bare[i]);
    memo[i] = { q, s: scale[i], bare: bare[i], at: fresh };
    return fresh;
  };
  // Neighbours that meet shrink together, a little each round, until they clear or bottom out.
  const meets = (i: number, j: number) => {
    const a = at(i).discs;
    const b = at(j).discs;
    return a.some((x) => b.some((y) => discsMeet(x, y)));
  };
  // The seats whose settings could ever touch: a setting never strays more than REACH_MM from its
  // edge point (slid at most MAX_SLIDE_MM, stood in at most a charger and a gap, its discs at full
  // size), so two edge points further apart than twice that can neither meet nor stand in each
  // other. Asking only these pairs — in the same order — changes no answer; a long block's ring of
  // forty asked every pair forty rounds over (2026-12-11, EVE-116).
  const near: number[][] = slots.map((qi, i) => {
    const out: number[] = [];
    if (!qi) return out;
    for (let k = 0; k < slots.length; k++) {
      const qk = slots[k];
      if (k !== i && qk && Math.hypot(qi.edge.x - qk.edge.x, qi.edge.y - qk.edge.y) <= 2 * REACH_MM) out.push(k);
    }
    return out;
  });
  // How deep a setting at `q` (scale and bareness of slot `a`) stands in every other setting.
  const depthIn = (a: number, q: Slot): number => {
    const mine = q === slots[a] ? at(a).discs : placed(q, scale[a], bare[a]).discs;
    let sum = 0;
    for (const k of near[a]) {
      for (const x of mine) for (const y of at(k).discs) sum += Math.max(0, x.r + y.r - Math.hypot(x.c.x - y.c.x, x.c.y - y.c.y));
    }
    return sum;
  };
  // A setting that meets a neighbour first slides along its own edge away from it (a corner's two
  // settings each step back from the corner) — only while it still fits there on its own and the
  // slide leaves it standing less deep in the others altogether: a setting caught between two
  // (round a crowded rim, at the end of a table between both sides) gains nothing by sliding, and
  // the ring shrinks instead.
  const slide = (a: number, b: number): boolean => {
    const q = slots[a]!;
    const ca = at(a).centre;
    const cb = at(b).centre;
    const along = (ca.x - cb.x) * -q.facing.y + (ca.y - cb.y) * q.facing.x;
    const next = q.shift + (along >= 0 ? SLIDE_STEP_MM : -SLIDE_STEP_MM);
    if (Math.abs(next) > MAX_SLIDE_MM) return false;
    const trial = { ...q, shift: next };
    if (!fitsAlone(trial, scale[a], tops, keepouts, bare[a])) return false;
    if (depthIn(a, trial) > depthIn(a, q) - 1) return false;
    slots[a] = trial;
    return true;
  };
  for (let round = 0; round < 40; round++) {
    let moved = false;
    for (let i = 0; i < slots.length; i++) {
      if (!slots[i]) continue;
      for (const j of near[i]) {
        if (j <= i || !meets(i, j)) continue;
        const slid = slide(j, i);
        if (slide(i, j) || slid) {
          moved = true;
          continue;
        }
        if (scale[i] > S_MIN || scale[j] > S_MIN) {
          scale[i] = Math.max(S_MIN, scale[i] * 0.95);
          scale[j] = Math.max(S_MIN, scale[j] * 0.95);
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  const kept: boolean[] = slots.map((q) => !!q);
  for (let j = 0; j < slots.length; j++) {
    if (!kept[j]) continue;
    for (const i of near[j]) {
      if (i >= j) break;
      if (kept[i] && meets(i, j)) {
        kept[j] = false;
        break;
      }
    }
  }
  return slots.map((q, i) => {
    if (!q || !kept[i]) return null;
    const { centre } = at(i);
    return { x: centre.x, y: centre.y, rotationDeg: q.rotationDeg, scale: scale[i], bare: bare[i] };
  });
}

const REQUEST: Omit<InstanceRequest, "at"> = {
  key: "tableware:setting",
  parts: settingParts(),
  material: PLATE,
  tag: { type: "tableware", label: "כלי שולחן להמחשה" },
  castShadow: false,
};
const LOOSE_TAG: InstanceRequest["tag"] = { ...REQUEST.tag, loose: true };
const BESIDE: Omit<InstanceRequest, "at"> = { ...REQUEST, key: "tableware:beside", parts: besideParts(), material: SILVER, tag: LOOSE_TAG };
/** …without the two glasses. */
const BARE_BESIDE: Omit<InstanceRequest, "at"> = { ...BESIDE, key: "tableware:beside:bare", parts: besideParts(true) };

/** The room is cut into squares this wide, the settings of each one body that hides past
 *  SETTINGS_LOD_MM from the camera: from across a hall a plate is a pixel, and six hundred of them
 *  were a quarter of plan A's triangles (2026-10-24). A few more draw calls, none drawn far off. */
export const SETTINGS_CELL_MM = 12000;
/** 22 m until EVE-228: a hall over twenty metres opened with bare tables. A far setting is drawn in a far
 *  form now (components/scene/scene-forms.ts), so it is seen from across any hall. */
export const SETTINGS_LOD_MM = 40000;

/** The settings of one ring, laid by `laySettings`, on a top `topZ` above the venue floor. */
export function placeSettings(seats: readonly SettingSeat[], tops: readonly Point[][], keepouts: readonly Keepout[], topZ: number | ((at: Point) => number), out: SceneCollector): number {
  let n = 0;
  for (const place of laySettings(seats, tops, keepouts)) {
    if (!place) continue;
    // A block whose tables stand at different heights (EVE-203) hands the top under each place.
    const z = typeof topZ === "number" ? topZ : topZ(place);
    const cell = `${Math.floor(place.x / SETTINGS_CELL_MM)}_${Math.floor(place.y / SETTINGS_CELL_MM)}`;
    for (const base of [REQUEST, place.bare ? BARE_BESIDE : BESIDE]) out.instance({ ...base, key: `${base.key}:${cell}`, lod: { tier: "near", beyondMm: SETTINGS_LOD_MM }, at: transform(vec3(place.x, place.y, z), place.rotationDeg, false, place.scale) });
    n++;
  }
  return n;
}
