// A door's leaf as a real door is made (EVE-135, 2026-12-20): a slab, or stiles and rails round raised
// panels or glass, and a handle on both faces. Pure, and in the LEAF's own frame, so the shape can be
// checked without a room (`check:scene-door`); lib/scene/envelope.ts doorBodies hangs it on its jamb.
//
// The frame: `t` runs along the leaf from its hinge edge (0) to its free edge (`leafW`); `z` up from
// the floor; `f` across the leaf's thickness from its middle plane, either face — a piece `depth`
// thick centred on `f`. The look is lib/venues/door-look.ts's (`doorLookOf`), the one reader.

import type { DoorLeafStyle, DoorLook } from "@/lib/venues/door-look";
import { isGlazedLeaf } from "@/lib/venues/door-look";
import { metalMaterial } from "./materials";
import { DOOR_LEAF_MM, type MaterialRef } from "./types";

/** One box of a leaf, in the leaf's frame. `glass` is a pane (drawn in glass, casting no shadow),
 *  `handle` is hardware (in the handle's metal); `solid` is the leaf's own finish. */
export interface LeafPiece {
  kind: "solid" | "glass" | "handle";
  t0: number;
  t1: number;
  z0: number;
  z1: number;
  depth: number;
  /** The piece's middle across the leaf's thickness, from the leaf's middle plane. */
  f: number;
  bevelMm?: number;
}

/** Stiles and rails: a stile's width is this share of the leaf, held between the two bounds. */
const STILE_SHARE = 0.14;
const STILE_MIN_MM = 60;
const STILE_MAX_MM = 120;
export const TOP_RAIL_MM = 120;
export const BOTTOM_RAIL_MM = 220;
/** The lock rail — where a panel door's two rows of panels meet, and a half-glazed leaf's glass
 *  starts — at this height (held under half the leaf on a low gate). */
export const LOCK_RAIL_Z_MM = 950;
const LOCK_RAIL_MM = 150;
/** A raised panel stands this far proud of each face of the slab, its edge rounded this much. */
const PANEL_PROUD_MM = 10;
const PANEL_BEVEL_MM = 10;
/** A leaf this wide or more carries two columns of panels. */
const TWO_COLUMNS_MM = 750;
/** A pane, down the middle of the leaf's thickness. */
const PANE_MM = 12;
/** The handle: at this height, this far in from the free edge. */
export const HANDLE_Z_MM = 1000;
const HANDLE_IN_MM = 65;
/** A leaf narrower than this is a slab alone — no frame of stiles, no handle (a sliver of a door
 *  clipped off the end of its wall). */
export const DETAIL_MIN_MM = 300;

/** Brushed steel: every handle and pull bar, whatever the leaf is finished in. */
export const HANDLE_MATERIAL: MaterialRef = { ...metalMaterial("#c8c3b8"), shine: "satin" };

const stileOf = (leafW: number) => Math.max(STILE_MIN_MM, Math.min(STILE_MAX_MM, leafW * STILE_SHARE));

/** The leaf's boxes, `leafW` wide and `h` high. A FLUSH leaf is exactly one slab (the first piece,
 *  whatever the style); the rest are added in front of it or replace its middle with glass. */
export function doorLeafPieces(style: DoorLeafStyle, leafW: number, h: number): LeafPiece[] {
  const solid = (t0: number, t1: number, z0: number, z1: number, depth = DOOR_LEAF_MM, bevelMm?: number): LeafPiece => ({ kind: "solid", t0, t1, z0, z1, depth, f: 0, ...(bevelMm ? { bevelMm } : {}) });
  if (leafW < DETAIL_MIN_MM || style === "flush") return [solid(0, leafW, 0, h, DOOR_LEAF_MM, 2), ...handle(style, leafW, h)];

  const S = stileOf(leafW);
  const top = Math.min(TOP_RAIL_MM, h * 0.08);
  const bottom = Math.min(BOTTOM_RAIL_MM, h * 0.12);
  const lock = Math.min(LOCK_RAIL_Z_MM, h * 0.45);
  const out: LeafPiece[] = [];

  if (style === "panel") {
    // The slab, and raised panels proud of both faces: two rows (under and over the lock rail), two
    // columns on a wide leaf. The slab between them reads as the stiles and rails.
    out.push(solid(0, leafW, 0, h, DOOR_LEAF_MM, 2));
    const columns = leafW >= TWO_COLUMNS_MM ? 2 : 1;
    const mullion = S * 0.8;
    const span = (leafW - 2 * S - (columns - 1) * mullion) / columns;
    const rows: [number, number][] = [
      [bottom, lock - LOCK_RAIL_MM / 2],
      [lock + LOCK_RAIL_MM / 2, h - top],
    ];
    for (const [z0, z1] of rows) {
      if (z1 - z0 < 2 * PANEL_BEVEL_MM) continue;
      for (let c = 0; c < columns; c++) {
        const t0 = S + c * (span + mullion);
        out.push(solid(t0, t0 + span, z0, z1, DOOR_LEAF_MM + 2 * PANEL_PROUD_MM, PANEL_BEVEL_MM));
      }
    }
    return [...out, ...handle(style, leafW, h)];
  }

  // A glazed leaf: two stiles the full height, a top rail, and under the glass either a bottom rail
  // (glass) or a solid infill to the lock rail (half glass).
  const glassFrom = style === "glass" ? bottom : lock;
  out.push(solid(0, S, 0, h), solid(leafW - S, leafW, 0, h), solid(S, leafW - S, h - top, h), solid(S, leafW - S, 0, glassFrom));
  if (h - top - glassFrom > 0) out.push({ kind: "glass", t0: S, t1: leafW - S, z0: glassFrom, z1: h - top, depth: PANE_MM, f: 0 });
  return [...out, ...handle(style, leafW, h)];
}

/** The hardware, on both faces: a lever on its rose for a solid leaf, a tall pull bar on two stand-offs
 *  for a glazed one (an event hall's glass door is pushed and pulled, not turned). None on a sliver. */
function handle(style: DoorLeafStyle, leafW: number, h: number): LeafPiece[] {
  if (leafW < DETAIL_MIN_MM) return [];
  // Fixed to the STILE at the free edge, which is the bare slab on every style (a panel leaf's raised
  // panels end short of it), so the hardware sits on the slab's face. The lever stands clear of the panels.
  const face = DOOR_LEAF_MM / 2;
  const out: LeafPiece[] = [];
  const box = (t: number, w: number, z0: number, hh: number, f: number, depth: number, bevelMm?: number): LeafPiece => ({ kind: "handle", t0: t - w / 2, t1: t + w / 2, z0, z1: z0 + hh, depth, f, ...(bevelMm ? { bevelMm } : {}) });
  if (isGlazedLeaf(style)) {
    const t = leafW - stileOf(leafW) / 2;
    const z = Math.min(HANDLE_Z_MM, h * 0.48);
    const len = Math.min(600, h * 0.3);
    for (const sgn of [1, -1]) {
      out.push(box(t, 24, z - len / 2, len, sgn * (face + 55), 24, 6));
      for (const dz of [-len / 2 + 60, len / 2 - 60]) out.push(box(t, 16, z + dz - 8, 16, sgn * (face + 22), 44));
    }
    return out;
  }
  const t = leafW - HANDLE_IN_MM;
  const z = Math.min(HANDLE_Z_MM, h * 0.48);
  for (const sgn of [1, -1]) {
    out.push(box(t, 52, z - 26, 52, sgn * (face + 4), 8, 3)); // the rose
    out.push(box(t, 16, z - 8, 16, sgn * (face + 26), 44)); // the spindle out to the lever
    // The lever, pointing back toward the hinge.
    out.push({ kind: "handle", t0: t - 125, t1: t + 8, z0: z - 9, z1: z + 9, depth: 16, f: sgn * (face + 48 + 8), bevelMm: 4 });
  }
  return out;
}

/** The leaf's material — its frame wears the same: wood in its grain, paint in a satin coat, metal. */
export function doorLeafMaterial(look: Pick<DoorLook, "finish" | "colour">): MaterialRef {
  switch (look.finish) {
    case "painted":
      return { colour: look.colour, kind: "matte", shine: "satin" };
    case "metal":
      return { ...metalMaterial(look.colour), shine: "satin" };
    default:
      return { colour: look.colour, kind: "matte", texture: "wood" };
  }
}
