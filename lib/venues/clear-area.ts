// "אין שולחנות כאן": an area kept clear of tables (EVE-212, spec 2026-12-28 §2.3). Two places hold one:
// a venue's own (FeatureKind "clear", drawn on /halls, there for every event) and one event's
// (DesignDocumentContent.clearAreas, drawn in its sketch). Both carry a REASON, which is what the plan
// writes on them and what a warning says. It is information, not a thing: never in 3D, never counted,
// quoted or packed, never an obstacle to a drag - the sketch warns and the template generator obeys
// (lib/studio/keep-out.ts).

import type { Point } from "@/lib/studio/hall";

export const CLEAR_REASONS = ["dance", "service", "exit", "access", "other"] as const;
export type ClearReason = (typeof CLEAR_REASONS)[number];

export const CLEAR_REASON_LABEL: Record<ClearReason, string> = {
  dance: "רחבת ריקודים",
  service: "מעבר שירות",
  exit: "יציאת חירום",
  access: "מעבר נגיש",
  other: "בלי שולחנות",
};

/** An event's own clear area, in the drawing. World millimetres. */
export interface ClearArea {
  id: string;
  outline: Point[];
  reason: ClearReason;
}

export const isClearReason = (v: unknown): v is ClearReason => CLEAR_REASONS.includes(v as ClearReason);

/** The reason, with a fallback for a row saved without one. */
export const clearReasonOf = (f: { clear?: ClearReason }): ClearReason => (isClearReason(f.clear) ? f.clear : "other");
