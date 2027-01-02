// A fire trough's look (bug round 2026-11-21 §5.4; Ravid: "on תעלת אש I want to change the look —
// it should also have white stones round it"): the candlestick style "fire" (שולחן אש). A LOW body
// (never the row's full height as one block), the burner a dark slot with its flames along it, and
// white pebbles — in the trough round the burner, as a frame round the trough on the table, or both.
//
// What burns in it (2027-01-02, Alik's photograph: "the תעלת אש should look like that"): a LONG trough
// is a low white wooden box of mixed river stones with a close row of candles in clear glasses down its
// middle (`flame` "candles", the default); "burner" is the gas slot it was before. A round one is
// always a burner's bowl.
//
// `MapAppearance.fire` = FireSpec; every field absent = the answer in `fireDefaults`. ONE layout for
// the plan and the room (fireLayout, in the trough's own frame: x along it, its middle at 0).
import type { MapAppearance } from "./types";

export type FireStones = "inside" | "frame" | "both" | "none";

export type FireFlame = "candles" | "burner";

export interface FireSpec {
  flame?: FireFlame;
  stones?: FireStones;
  stoneColour?: string;
  stoneSizeMm?: number;
  /** A glass wind screen round the burner (a candle has its own glass). */
  guard?: boolean;
  bodyHeightMm?: number;
}

export const FIRE_DEFAULTS = { stones: "inside" as FireStones, stoneColour: "#F2F0EA", stoneSizeMm: 25, guard: false, bodyHeightMm: 120 };
/** A candle trough's own: a 9 cm box, stones of every size round 5 cm — and no ONE colour: with none
 *  said they are a mix (STONE_MIX). */
const CANDLE_DEFAULTS = { stones: "inside" as FireStones, stoneColour: undefined, stoneSizeMm: 50, guard: false, bodyHeightMm: 90 };
export const fireFlameOf = (spec: FireSpec | undefined, round: boolean): FireFlame => (round ? "burner" : (spec?.flame ?? "candles"));
export const fireDefaults = (flame: FireFlame): { stones: FireStones; stoneColour: string | undefined; stoneSizeMm: number; guard: boolean; bodyHeightMm: number } => (flame === "candles" ? CANDLE_DEFAULTS : FIRE_DEFAULTS);
export const FIRE_FLAMES: FireFlame[] = ["candles", "burner"];
export const FIRE_FLAME_LABEL: Record<FireFlame, string> = { candles: "נרות בכוסות", burner: "מבער" };
export const FIRE_STONES: FireStones[] = ["inside", "frame", "both", "none"];
export const FIRE_STONES_LABEL: Record<FireStones, string> = { inside: "סביב האש", frame: "מסגרת סביב התעלה", both: "בשניהם", none: "בלי אבנים" };

export function fireSpecOf(appearance: Pick<MapAppearance, "fire"> | undefined): FireSpec | undefined {
  const f = appearance?.fire as FireSpec | undefined;
  return f && typeof f === "object" && Object.keys(f).length ? f : undefined;
}

/** The spec with `patch` applied; a field equal to its default is not stored; nothing left = undefined. */
export function firePatch(cur: FireSpec | undefined, patch: { [K in keyof FireSpec]?: FireSpec[K] | null }, round = false): FireSpec | undefined {
  const next: FireSpec = { ...cur };
  const defaults: Record<string, unknown> = { flame: "candles", ...fireDefaults(fireFlameOf({ flame: patch.flame === undefined ? cur?.flame : (patch.flame ?? undefined) }, round)) };
  for (const [k, v] of Object.entries(patch) as [keyof FireSpec, unknown][]) {
    if (v === null || v === undefined || v === defaults[k]) delete next[k];
    else (next as Record<string, unknown>)[k] = v;
  }
  return Object.keys(next).length ? next : undefined;
}

/** One pebble, in the trough's frame: its middle and radius. */
export interface Pebble {
  x: number;
  y: number;
  r: number;
  /** A river stone's (the candle trough's): which of STONE_FORMS it is, its own colour, how it lies —
   *  turned on the plan, leaning — and how far its underside is over the trough's floor or the table. */
  form?: number;
  colour?: string;
  deg?: number;
  tiltDeg?: number;
  z?: number;
}

/** The river stones a trough is filled with: half-lengths along, across and up, in shares of the stone
 *  size. No two alike, so a heap never reads as one stone stamped. */
export const STONE_FORMS: readonly { a: number; b: number; c: number }[] = [
  { a: 0.68, b: 0.5, c: 0.36 },
  { a: 0.6, b: 0.42, c: 0.34 },
  { a: 0.5, b: 0.42, c: 0.3 },
  { a: 0.44, b: 0.31, c: 0.26 },
  { a: 0.33, b: 0.25, c: 0.2 },
  { a: 0.25, b: 0.2, c: 0.15 },
];
/** Their colours in the photograph — mostly white, then cream, warm grey and sand — and how many of each. */
const STONE_MIX: readonly { colour: string; share: number }[] = [
  { colour: "#f5f2ec", share: 0.46 },
  { colour: "#dfd8cb", share: 0.2 },
  { colour: "#aaa498", share: 0.19 },
  { colour: "#bca888", share: 0.15 },
];

/** The paint of a candle trough whose row says no colour: white, in the plan and in the room. */
export const TROUGH_PAINT = "#f3f0ea";
/** The box's boards, and a candle's glass: a 6.8 cm votive, 7.4 cm tall, one every 8.4 cm. */
export const TROUGH_BOARD_MM = 12;
export const CUP = { r: 34, h: 74, pitch: 84 } as const;

export interface FireLayout {
  bodyH: number;
  /** The burner slot: half its length and half its width (a round trough: its radius in `half`). */
  slot: { halfL: number; halfD: number };
  /** The frame band's width past the trough's edge (0 = no frame). */
  frameMm: number;
  stones: Pebble[];
  colour: string;
  guard: boolean;
  flame: FireFlame;
  /** The candles' glasses down the middle, their feet at `z` (a burner has none), and their radius. */
  cups: { x: number; z: number }[];
  cupR: number;
}

/** A small, repeatable jitter: the same trough lays the same stones every time. */
const jitter = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v); // 0…1
};

/** The trough `L` long and `D` deep (a round one: `L` = `D` = its diameter) laid out: its body, the
 *  burner slot (the old drawing's: 0.4 D wide, L − 0.6 D long; a round one 0.36 of it), the pebbles
 *  packed on a jittered grid of their own size in the regions the spec asks for. */
export function fireLayout(L: number, D: number, round: boolean, spec: FireSpec | undefined): FireLayout {
  if (fireFlameOf(spec, round) === "candles") return candleTrough(L, D, spec);
  const stones = spec?.stones ?? FIRE_DEFAULTS.stones;
  const size = Math.max(8, spec?.stoneSizeMm ?? FIRE_DEFAULTS.stoneSizeMm);
  const slot = round ? { halfL: L * 0.36, halfD: L * 0.36 } : { halfL: Math.max(D * 0.2, (L - D * 0.6) / 2), halfD: D * 0.2 };
  const frameMm = stones === "frame" || stones === "both" ? Math.round(size * 3) : 0;
  const rim = Math.min(15, D * 0.05);
  const inTrough = (x: number, y: number) => (round ? Math.hypot(x, y) <= L / 2 - rim : Math.abs(x) <= L / 2 - rim && Math.abs(y) <= D / 2 - rim);
  const inSlot = (x: number, y: number) => (round ? Math.hypot(x, y) <= slot.halfL + size * 0.4 : Math.abs(x) <= slot.halfL + size * 0.4 && Math.abs(y) <= slot.halfD + size * 0.4);
  const onTrough = (x: number, y: number) => (round ? Math.hypot(x, y) <= L / 2 + size * 0.3 : Math.abs(x) <= L / 2 + size * 0.3 && Math.abs(y) <= D / 2 + size * 0.3);
  const inFrame = (x: number, y: number) => (round ? Math.hypot(x, y) <= L / 2 + frameMm : Math.abs(x) <= L / 2 + frameMm && Math.abs(y) <= D / 2 + frameMm);
  const out: Pebble[] = [];
  const pitch = size * 0.95;
  const reach = L / 2 + frameMm + size;
  const reachY = (round ? L : D) / 2 + frameMm + size;
  let i = 0;
  for (let gy = -reachY; gy <= reachY; gy += pitch * 0.87)
    for (let gx = -reach; gx <= reach; gx += pitch) {
      i++;
      const x = gx + (Math.round(gy / (pitch * 0.87)) % 2 ? pitch / 2 : 0) + (jitter(i, 1) - 0.5) * size * 0.35;
      const y = gy + (jitter(i, 2) - 0.5) * size * 0.35;
      const inside = (stones === "inside" || stones === "both") && inTrough(x, y) && !inSlot(x, y);
      const frame = frameMm > 0 && inFrame(x, y) && !onTrough(x, y);
      if (inside || frame) out.push({ x, y, r: (size / 2) * (0.78 + 0.4 * jitter(i, 3)) });
    }
  return {
    bodyH: Math.max(30, spec?.bodyHeightMm ?? FIRE_DEFAULTS.bodyHeightMm),
    slot,
    frameMm,
    stones: out,
    colour: spec?.stoneColour ?? FIRE_DEFAULTS.stoneColour,
    guard: spec?.guard ?? FIRE_DEFAULTS.guard,
    flame: "burner",
    cups: [],
    cupR: 0,
  };
}

/** Laid once per size and look: the plan asks on every draw. */
const laidTroughs = new Map<string, FireLayout>();
const LAID_MAX = 40;

function candleTrough(L: number, D: number, spec: FireSpec | undefined): FireLayout {
  const d = CANDLE_DEFAULTS;
  const stones = spec?.stones ?? d.stones;
  const size = Math.max(8, spec?.stoneSizeMm ?? d.stoneSizeMm);
  const bodyH = Math.max(30, spec?.bodyHeightMm ?? d.bodyHeightMm);
  const key = [L, D, stones, size, bodyH, spec?.stoneColour].join("|");
  const hit = laidTroughs.get(key);
  if (hit) return hit;
  const inL = L / 2 - TROUGH_BOARD_MM;
  const inD = D / 2 - TROUGH_BOARD_MM;
  const cupR = Math.max(8, Math.min(CUP.r, inD * 0.8));
  const pitch = CUP.pitch * (cupR / CUP.r);
  // From one end's stones to the other's: the glasses stand close, never touching.
  const run = Math.max(0, 2 * (inL - cupR * 1.9));
  const n = Math.max(1, Math.floor(run / pitch) + 1);
  // Sunk in the stones, their rims well over the box's.
  const cupZ = Math.max(TROUGH_BOARD_MM, bodyH - CUP.h * 0.42);
  const cups = Array.from({ length: n }, (_, i) => ({ x: n === 1 ? 0 : -run / 2 + (i * run) / (n - 1), z: cupZ + (jitter(i, 7) - 0.5) * 5 }));
  const colourAt = (i: number): string => {
    if (spec?.stoneColour) return spec.stoneColour;
    let v = jitter(i, 11);
    return STONE_MIX.find((m) => (v -= m.share) < 0)?.colour ?? STONE_MIX[0].colour;
  };
  const frameMm = stones === "frame" || stones === "both" ? Math.round(size * 1.6) : 0;
  const out: Pebble[] = [];
  // Big ones first, then what fits between them: each tried where a repeatable throw lands it, kept where
  // it lies against its neighbours and not in them.
  const cell = size * 1.4;
  const near = new Map<string, Pebble[]>();
  const cellOf = (v: number) => Math.floor(v / cell);
  const fits = (x: number, y: number, r: number, close: number) => {
    for (let cx = cellOf(x) - 1; cx <= cellOf(x) + 1; cx++) for (let cy = cellOf(y) - 1; cy <= cellOf(y) + 1; cy++) for (const o of near.get(`${cx}:${cy}`) ?? []) if (Math.hypot(o.x - x, o.y - y) < (o.r + r) * close) return false;
    return true;
  };
  let seed = 0;
  const heap = (halfL: number, halfD: number, area: number, free: (x: number, y: number, r: number) => boolean, zOf: (c: number, x: number, y: number) => number) => {
    STONE_FORMS.forEach((f, form) => {
      const r = ((f.a + f.b) / 2) * size;
      const throws = Math.min(6000, Math.round((area / (r * r)) * (form < 3 ? 4 : 14)));
      for (let t = 0; t < throws; t++) {
        const i = ++seed;
        const x = (jitter(i, 1) * 2 - 1) * halfL;
        const y = (jitter(i, 2) * 2 - 1) * halfD;
        if (!free(x, y, r) || !fits(x, y, r, 0.76)) continue;
        const p: Pebble = { x, y, r, form, colour: colourAt(i), deg: Math.round(jitter(i, 3) * 360), tiltDeg: Math.round((jitter(i, 4) - 0.5) * 44), z: zOf(f.c * size, x, y) + (jitter(i, 5) - 0.5) * size * 0.16 };
        out.push(p);
        const at = `${cellOf(x)}:${cellOf(y)}`;
        near.set(at, [...(near.get(at) ?? []), p]);
      }
    });
  };
  const clear = (x: number, y: number, r: number) => cups.every((c) => Math.hypot(c.x - x, y) >= cupR + r * 0.84);
  if (stones === "inside" || stones === "both")
    heap(inL, inD, 4 * inL * inD, (x, y, r) => Math.abs(x) <= inL - r * 0.8 && Math.abs(y) <= inD - r * 0.8 && clear(x, y, r), (c, _x, y) => bodyH - c * 1.25 + size * 0.14 * (1 - Math.abs(y) / inD));
  // What shows between them is more stones: a sparse course of the middling ones under the heap.
  if (out.length) {
    const under = STONE_FORMS[1];
    const step = under.a * size * 1.7;
    const [nx, ny] = [Math.max(1, Math.round((2 * inL) / step)), Math.max(1, Math.round((2 * inD) / step))];
    const course: Pebble[] = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = ++seed;
        const [x, y] = [-inL + ((i + 0.5) * 2 * inL) / nx, -inD + ((j + 0.5) * 2 * inD) / ny];
        if (!cups.some((c) => Math.hypot(c.x - x, y) < cupR + size * 0.2)) course.push({ x, y, r: ((under.a + under.b) / 2) * size, form: 1, colour: colourAt(k), deg: Math.round(jitter(k, 3) * 360), tiltDeg: 0, z: bodyH - under.c * size * 2.5 });
      }
    // Under the others, on the plan as in the box.
    out.unshift(...course);
  }
  if (frameMm) heap(L / 2 + frameMm, D / 2 + frameMm, 4 * (L / 2 + D / 2 + frameMm) * frameMm * 2, (x, y, r) => Math.abs(x) >= L / 2 + r * 0.9 || Math.abs(y) >= D / 2 + r * 0.9, () => 0);
  const lay: FireLayout = { bodyH, slot: { halfL: run / 2 + cupR, halfD: cupR }, frameMm, stones: out, colour: spec?.stoneColour ?? STONE_MIX[0].colour, guard: false, flame: "candles", cups, cupR };
  if (laidTroughs.size >= LAID_MAX) laidTroughs.delete(laidTroughs.keys().next().value as string);
  laidTroughs.set(key, lay);
  return lay;
}
