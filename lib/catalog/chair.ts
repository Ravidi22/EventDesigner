// A chair's construction beyond its style (2026-11-25, the supplier gaps — spec §3 and §7): the
// cushion on its seat (round 1), and later its seat height, seat shape, skirt, legs and fabric.
//
// `MapAppearance.chair`, the ChandelierSpec pattern: ABSENT = the chair its style always drew, to
// the digit; `chairDesignPatch` stores only what differs from the answers below. The cushion's
// colour and material are the `cushion` PIECE's (lib/catalog/pieces.ts); the cushion is there only
// when the design asks for one.
import type { MapAppearance } from "./types";
import { isMain } from "../self-check";

export type ChairCushion = "none" | "seat" | "seat-back";

export interface ChairDesign {
  cushion?: ChairCushion;
}

export const CHAIR_CUSHIONS: ChairCushion[] = ["none", "seat", "seat-back"];
export const CHAIR_CUSHION_LABEL: Record<ChairCushion, string> = { none: "בלי כרית", seat: "כרית מושב", "seat-back": "מושב וגב" };

const isCushion = (v: unknown): v is ChairCushion => typeof v === "string" && (CHAIR_CUSHIONS as string[]).includes(v);

/** The row's chair design, cleaned; undefined when it says nothing. */
export function chairDesignOf(appearance: Pick<MapAppearance, "chair"> | undefined): ChairDesign | undefined {
  const raw = appearance?.chair as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== "object") return undefined;
  const out: ChairDesign = {};
  if (isCushion(raw.cushion)) out.cushion = raw.cushion;
  return Object.keys(out).length ? out : undefined;
}

/** Which cushion a chair wears: the design's, else none. */
export const cushionOf = (design: ChairDesign | undefined): ChairCushion => design?.cushion ?? "none";

/** The design with `patch` applied; a field equal to its default is dropped. Empty = undefined. */
export function chairDesignPatch(current: ChairDesign | undefined, patch: Partial<ChairDesign>): ChairDesign | undefined {
  const next: ChairDesign = { ...(current ?? {}), ...patch };
  if (next.cushion === "none" || next.cushion === undefined) delete next.cushion;
  return Object.keys(next).length ? next : undefined;
}

// Self-check. Run: npx tsx lib/catalog/chair.ts
if (isMain(import.meta.url)) {
  const assert = (c: boolean, m: string) => {
    if (!c) throw new Error("FAIL: " + m);
  };
  assert(chairDesignOf(undefined) === undefined && chairDesignOf({ chair: { cushion: "pillow" } }) === undefined, "nothing, or nothing known, is no design");
  assert(chairDesignOf({ chair: { cushion: "seat-back" } })?.cushion === "seat-back", "a cushion on the seat and the back");
  assert(cushionOf(undefined) === "none" && cushionOf({ cushion: "seat" }) === "seat", "a cushion only when the design asks for one");
  assert(chairDesignPatch({ cushion: "seat" }, { cushion: "none" }) === undefined, "back to none stores nothing");
  console.log("chair self-check passed");
}
