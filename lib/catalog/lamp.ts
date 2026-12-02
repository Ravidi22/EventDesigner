// A lamp's construction beyond its turned body (2026-11-25, the supplier gaps round 4 — spec §6): Sami's
// lamps are box shades and hexagons, fringed and trimmed and pleated, floor lamps with an arc or three
// heads, wall lamps, totems of stacked globes, bare bulbs on a stand. One field, `MapAppearance.lamp`,
// the ChandelierSpec pattern: ABSENT = the lamp it always was, to the digit; `lampPatch` stores only
// what differs. The 3D builds it (lib/scene/items.ts lampBody); the plan keeps the shade seen from
// above.
import type { MapAppearance } from "./types";

export type LampArms = "tree" | "side" | "arc";

export interface LampSpec {
  /** 4, 6 or 8: the shade (and a turned base) is that polygon, flat-faced; absent = round. */
  sides?: number;
  /** Strands round the shade's lower rim, `lengthMm` long, in their own colour (else the trim's,
   *  else the shade's). */
  fringe?: { lengthMm: number; colour?: string };
  /** A band of colour at the shade's top and bottom rims (#rrggbb). */
  trim?: string;
  /** The shade pleated (a plissé shade). */
  pleats?: boolean;
  /** 2–12 heads, each a smaller copy of the shade on its own arm. */
  heads?: number;
  /** How the heads are carried: round the stem (tree), one arm out to the side, or an arc over. */
  arms?: LampArms;
  /** "wall": a wall lamp — a backplate at its back (−y), its arm out, hung `mountMm` above the floor. */
  mount?: "wall";
  mountMm?: number;
  /** 2–6 shades (or globes) stacked up the stem — a totem. */
  stack?: number;
  /** No shade: the bulb on its socket IS the lamp. */
  bare?: boolean;
  /** "tripod": three leaning legs from the shade's foot to the floor in place of the stem and foot
   *  (the hard pass of 2026-11-26 — Sami's tripod floor lamps). Absent = the stem on its foot. */
  base?: "tripod";
}

export const LAMP_SIDES = [0, 4, 6, 8] as const;
export const LAMP_SIDES_LABEL: Record<number, string> = { 0: "עגול", 4: "מרובע", 6: "משושה", 8: "מתומן" };
export const LAMP_ARMS: LampArms[] = ["tree", "side", "arc"];
export const LAMP_ARMS_LABEL: Record<LampArms, string> = { tree: "סביב העמוד", side: "זרוע לצד", arc: "קשת" };
export const WALL_MOUNT_MM = 1600;
export const FRINGE_MM = 60;

const HEX = /^#[0-9a-fA-F]{6}$/;
const int = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : undefined);

/** The row's lamp spec, cleaned; undefined when it says nothing. */
export function lampSpecOf(appearance: Pick<MapAppearance, "lamp"> | undefined): LampSpec | undefined {
  const raw = appearance?.lamp as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== "object") return undefined;
  const out: LampSpec = {};
  if (raw.sides === 4 || raw.sides === 6 || raw.sides === 8) out.sides = raw.sides;
  const f = raw.fringe as Record<string, unknown> | undefined;
  if (f && typeof f === "object") {
    const lengthMm = int(f.lengthMm, 10, 600) ?? FRINGE_MM;
    out.fringe = { lengthMm, ...(typeof f.colour === "string" && HEX.test(f.colour) ? { colour: f.colour.toLowerCase() } : {}) };
  }
  if (typeof raw.trim === "string" && HEX.test(raw.trim)) out.trim = raw.trim.toLowerCase();
  if (raw.pleats === true) out.pleats = true;
  const heads = int(raw.heads, 1, 12);
  if (heads && heads > 1) out.heads = heads;
  if (raw.arms === "side" || raw.arms === "arc") out.arms = raw.arms;
  if (raw.mount === "wall") {
    out.mount = "wall";
    const m = int(raw.mountMm, 300, 3000);
    if (m !== undefined && m !== WALL_MOUNT_MM) out.mountMm = m;
  }
  const stack = int(raw.stack, 1, 6);
  if (stack && stack > 1) out.stack = stack;
  if (raw.bare === true) out.bare = true;
  if (raw.base === "tripod") out.base = "tripod";
  return Object.keys(out).length ? out : undefined;
}

/** The spec with `patch` applied; every default (round, no fringe, one head, tree arms, on a table,
 *  one shade, a shade) dropped. Empty = undefined. */
export function lampPatch(current: LampSpec | undefined, patch: Partial<LampSpec>): LampSpec | undefined {
  return lampSpecOf({ lamp: { ...(current ?? {}), ...patch } as MapAppearance["lamp"] });
}

/** Where a wall lamp hangs: its own mount height, else the default. */
export const mountOf = (spec: LampSpec | undefined): number => (spec?.mount === "wall" ? (spec.mountMm ?? WALL_MOUNT_MM) : 0);
