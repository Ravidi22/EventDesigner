// What a door LOOKS like — its leaf, its finish, its colour (EVE-135, 2026-12-20).
//
// Ravid's evaluation round asked for doors "that look like real doors (frame, leaf / leaves, handle,
// glass or solid), configured on the venue in /halls". The opening itself (where it stands, how wide,
// single or double, in or out, which jamb) was already the entrance's; this is the rest: how the leaf
// is made and what it is finished in. ONE reader (`doorLookOf`) for every surface — the 3D room builds
// the leaf from it (lib/scene/envelope.ts doorBodies) and the plan draws its symbol from it
// (components/door-symbol.tsx) — so /halls, the sketch, the printed map and the room never disagree.
//
// Every field is OPTIONAL and absent means the default, so the venues drawn before this round read as
// a plain wooden flush door without anything being rewritten: the structure is a JSON column with no
// per-field validation on save, so the reader is also what keeps a stray value from reaching the room.

import type { StructureEntrance } from "./structure";

/** How the leaf is made: חלקה (one flush slab), פאנלים (a classic door, raised panels in a frame),
 *  זכוכית (a glazed leaf — glass between thin stiles and rails, an event hall's front door), חצי
 *  זכוכית (solid to the lock rail, glazed above). */
export const DOOR_LEAF_STYLES = ["flush", "panel", "glass", "halfGlass"] as const;
export type DoorLeafStyle = (typeof DOOR_LEAF_STYLES)[number];

/** What the leaf and its frame are finished in. */
export const DOOR_FINISHES = ["wood", "painted", "metal"] as const;
export type DoorFinish = (typeof DOOR_FINISHES)[number];

export const DOOR_LEAF_STYLE_LABEL: Record<DoorLeafStyle, string> = {
  flush: "חלקה",
  panel: "פאנלים",
  glass: "זכוכית",
  halfGlass: "חצי זכוכית",
};

export const DOOR_FINISH_LABEL: Record<DoorFinish, string> = {
  wood: "עץ",
  painted: "צבע",
  metal: "מתכת",
};

/** Each finish's own tone, worn until the designer picks a colour. Wood is the leaf's tone from before
 *  this round (lib/scene/materials.ts ENVELOPE.doorLeaf), so an untouched venue keeps its colour. */
export const DOOR_FINISH_TONE: Record<DoorFinish, string> = {
  wood: "#b8a48a",
  painted: "#f1eee8",
  metal: "#5d6166",
};

/** A door's look, every field resolved. */
export interface DoorLook {
  leafStyle: DoorLeafStyle;
  finish: DoorFinish;
  /** A 6-digit hex: the designer's colour, else the finish's tone. */
  colour: string;
  /** Whether `colour` is the designer's (false = the finish's own tone). */
  colourSet: boolean;
}

const HEX = /^#[0-9a-f]{6}$/i;

const isLeafStyle = (v: unknown): v is DoorLeafStyle => typeof v === "string" && (DOOR_LEAF_STYLES as readonly string[]).includes(v);
const isFinish = (v: unknown): v is DoorFinish => typeof v === "string" && (DOOR_FINISHES as readonly string[]).includes(v);

/** THE reader of a door's look: absent or unknown fields read as the defaults (a flush wooden leaf in
 *  the wood's tone), a colour that is not a 6-digit hex as no colour. */
export function doorLookOf(e: Pick<StructureEntrance, "leafStyle" | "finish" | "colour">): DoorLook {
  const leafStyle = isLeafStyle(e.leafStyle) ? e.leafStyle : "flush";
  const finish = isFinish(e.finish) ? e.finish : "wood";
  const own = typeof e.colour === "string" && HEX.test(e.colour) ? e.colour.toLowerCase() : null;
  return { leafStyle, finish, colour: own ?? DOOR_FINISH_TONE[finish], colourSet: own !== null };
}

/** Whether the leaf carries glass — the plan draws a glazing line through it, and its handle is a
 *  pull bar rather than a lever. */
export function isGlazedLeaf(style: DoorLeafStyle): boolean {
  return style === "glass" || style === "halfGlass";
}

/** The patch that changes a door's look, in the stored shape: a default is written as ABSENT (so a
 *  door set back to a plain wooden leaf stores nothing), and a new FINISH drops the colour picked for
 *  the old one — a walnut tone carried onto a metal door is a mistake nobody meant, as a surface's
 *  tint is dropped with its material (lib/venues/face-surfaces.ts surfaceMaterialPatch). A colour
 *  equal to the finish's own tone is stored as absent too. */
export function doorLookPatch(
  current: Pick<StructureEntrance, "leafStyle" | "finish" | "colour">,
  change: { leafStyle?: DoorLeafStyle; finish?: DoorFinish; colour?: string | null },
): Pick<StructureEntrance, "leafStyle" | "finish" | "colour"> {
  const now = doorLookOf(current);
  const leafStyle = change.leafStyle ?? now.leafStyle;
  const finish = change.finish ?? now.finish;
  const finishChanged = finish !== now.finish;
  let colour: string | undefined;
  if (change.colour !== undefined) colour = change.colour && HEX.test(change.colour) ? change.colour.toLowerCase() : undefined;
  else colour = finishChanged || !now.colourSet ? undefined : now.colour;
  if (colour === DOOR_FINISH_TONE[finish]) colour = undefined;
  return {
    leafStyle: leafStyle === "flush" ? undefined : leafStyle,
    finish: finish === "wood" ? undefined : finish,
    colour,
  };
}

/** The look in words — the door bar's group summary ("זכוכית · עץ"). */
export function doorLookWords(e: Pick<StructureEntrance, "leafStyle" | "finish" | "colour">): string {
  const look = doorLookOf(e);
  return `${DOOR_LEAF_STYLE_LABEL[look.leafStyle]} · ${DOOR_FINISH_LABEL[look.finish]}`;
}
