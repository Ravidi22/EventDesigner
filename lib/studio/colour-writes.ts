// A studio colour field's writes (EVE-186): one drag in the colour picker is ONE undo step, on the
// sketch as on /halls (EVE-167, lib/venues/colour-writes.ts).
//
// The picker (components/colour-picker.tsx) sends a drag across its square or hue bar as `onLive` on
// every move and ONE `onCommit` at the end, and a one-shot pick as `onChange`. Before this, the
// studio's table look, a contour's colours and an aisle's runner passed only `onChange`, so the
// picker sent each move there and one drag was dozens of Ctrl+Z.
//
// The three ways into the drawing's history are built HERE, from studio-screen's own history
// (`designWrites`), and the screen only passes them through: it hands the inspector what the factory
// returns, and every colour field in the inspector spreads `colourWrites` / `styleWrites`
// (lib/colour/live-writes.ts) over it with one of the writers below. So which history call a frame
// makes is decided in one place the check drives: check:studio-colour-writes replays drags through
// the factory over the real reducer (lib/design-document/actions.ts), and reads every colour control
// the studio renders for its live path and every studio file for the pass-through.
import type { PlanWrites } from "@/lib/colour/live-writes";
import type { ElementStyle, StyleChange } from "@/lib/element-style";
import type { Border } from "@/lib/catalog/border";
import type { ClothPart } from "@/lib/catalog/cloth";
import { dispatchAll, gestureEnd, gestureFrame, type Action } from "@/lib/design-document/actions";
import { closeGesture, type DesignHistory } from "./sketch-history";

export type { DesignHistory } from "./sketch-history";

/** What one edit of a studio colour field is: the actions of ONE step (several tables, a block's
 *  cloths), run together. */
export type DesignEdit = readonly Action[];

/** What a drag's frames are written ONTO: each action's kind and the ids it names, never its values
 *  (every frame of one drag names the same things with a new colour). The ids as a SET, sorted: Ctrl+A
 *  rebuilds a selection shift-clicked as t3, t1, t2 in the document's order, and the same tables are
 *  the same targets (#149 review). */
function targetsOf(actions: DesignEdit): string {
  return JSON.stringify(actions.map((a) => [a.type, "ids" in a ? [...a.ids].sort() : "id" in a ? a.id : null]));
}

/** The drawing's colour edits: a pick is ONE entry (several actions as one, `dispatchAll`), a drag's
 *  frames go through `gestureFrame` (the first opens ONE entry even when it changes nothing, every
 *  later one rewrites it), its end through `gestureEnd` (the entry dropped if the drag changed
 *  nothing). The autosave waits for the edits to stop (lib/studio/save-queue.ts), so a drag is one
 *  write, after it.
 *
 *  A frame written onto OTHER things than the step it would amend (EVE-197: the selection changed
 *  mid-drag, Ctrl+A with the picker's square held, so the look is now every table's) first closes that
 *  step, as any edit does (`closeGesture`), and opens its own: one Ctrl+Z no longer takes back both
 *  selections' colours. Keyed by the frames' targets, not by the selection, so a canvas drag (which
 *  shares the flag, and whose Alt-copy selects the copies mid-gesture) is not touched. */
export function designWrites(hist: DesignHistory): PlanWrites<DesignEdit> {
  /** The targets of the drag that opened the step, while one is open. */
  let liveTargets: string | null = null;
  return {
    apply: (actions) => {
      liveTargets = null;
      const end = closeGesture(hist);
      hist.update((h) => hist.tidy(dispatchAll(end(h), actions)));
    },
    live: (actions) => {
      const targets = targetsOf(actions);
      const end = hist.gesture.current && targets !== liveTargets ? closeGesture(hist) : (h: Parameters<typeof gestureEnd>[0]) => h;
      const open = hist.gesture.current;
      hist.gesture.current = true;
      liveTargets = targets;
      hist.update((h) => gestureFrame(end(h), actions, open));
    },
    settle: () => {
      liveTargets = null;
      hist.gesture.current = false;
      hist.update((h) => hist.tidy(gestureEnd(h)));
    },
  };
}

/** A table's look, or one look over several tables (a block's, a multi-selection's): one step. Only
 *  what the edit CHANGED is written (StyleFields hands it beside the style it shows, EVE-187), onto
 *  each table's own style (`patchTableStyles`, EVE-193): the style shown is what the tables SHARE, so
 *  writing it to every table, as this did, gave each the first table's whole look. For one table the
 *  two are the same. */
export const tablesStyleWrite =
  (ids: readonly string[]) =>
  (_shown: ElementStyle | undefined, change: StyleChange): DesignEdit => [{ type: "patchTableStyles", ids: [...ids], change }];

/** A placement's contour (Placement.border, lib/catalog/border.ts), or a block's cloths' at once. */
export const borderWrite =
  (ids: string[]) =>
  (border: Border | null | undefined): DesignEdit => [{ type: "setPlacementBorder", ids, border }];

/** An aisle's answers (Placement.aisle): the runner's colour among them. */
export type AislePatch = Extract<Action, { type: "setPlacementAisle" }>["patch"];
export const aisleWrite =
  (ids: string[]) =>
  (patch: AislePatch): DesignEdit => [{ type: "setPlacementAisle", ids, patch }];

/** A cloth part's colour (EVE-130, lib/catalog/cloth.ts), on one cloth or a block's cloths at once —
 *  or a gathered top's second one (`field`). */
export const clothColourWrite =
  (ids: string[], part: ClothPart, field: "colour" | "colour2" = "colour") =>
  (colour: string): DesignEdit => [{ type: "setPlacementCloth", ids, part, patch: { [field]: colour } }];
