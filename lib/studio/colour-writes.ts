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
import type { ElementStyle } from "@/lib/element-style";
import type { Border } from "@/lib/catalog/border";
import type { ClothPart } from "@/lib/catalog/cloth";
import { dispatchAll, gestureEnd, gestureFrame, type Action, type History } from "@/lib/design-document/actions";

/** What one edit of a studio colour field is: the actions of ONE step (several tables, a block's
 *  cloths), run together. */
export type DesignEdit = readonly Action[];

/** The part of studio-screen's history the writes use. `update` is its `setHistory` (an updater runs
 *  later, at render). `gesture` is its `gestureOpen`: whether a gesture's entry is open, shared with
 *  the sketch's own drags (`act`, `drag`, `endDrag`, `batch`) and decided BEFORE `update` is called,
 *  never inside the updater. `tidy` is what an edit's end settles (`prunePerches`). */
export interface DesignHistory {
  update: (next: (h: History) => History) => void;
  gesture: { current: boolean };
  tidy: (h: History) => History;
}

/** The drawing's colour edits: a pick is ONE entry (several actions as one, `dispatchAll`), a drag's
 *  frames go through `gestureFrame` (the first opens ONE entry even when it changes nothing, every
 *  later one rewrites it), its end through `gestureEnd` (the entry dropped if the drag changed
 *  nothing). The autosave waits for the edits to stop (lib/studio/save-queue.ts), so a drag is one
 *  write, after it. */
export function designWrites(hist: DesignHistory): PlanWrites<DesignEdit> {
  return {
    apply: (actions) => {
      hist.gesture.current = false;
      hist.update((h) => hist.tidy(dispatchAll(h, actions)));
    },
    live: (actions) => {
      const open = hist.gesture.current;
      hist.gesture.current = true;
      hist.update((h) => gestureFrame(h, actions, open));
    },
    settle: () => {
      hist.gesture.current = false;
      hist.update((h) => hist.tidy(gestureEnd(h)));
    },
  };
}

/** A table's look, or one look over several tables (a block's, a multi-selection's): one step. */
export const tablesStyleWrite =
  (ids: readonly string[]) =>
  (style: ElementStyle | undefined): DesignEdit =>
    ids.map((id) => ({ type: "styleTable", id, style }));

/** A placement's contour (Placement.border, lib/catalog/border.ts), or a block's cloths' at once. */
export const borderWrite =
  (ids: string[]) =>
  (border: Border | null | undefined): DesignEdit => [{ type: "setPlacementBorder", ids, border }];

/** An aisle's answers (Placement.aisle): the runner's colour among them. */
export type AislePatch = Extract<Action, { type: "setPlacementAisle" }>["patch"];
export const aisleWrite =
  (ids: string[]) =>
  (patch: AislePatch): DesignEdit => [{ type: "setPlacementAisle", ids, patch }];

/** A cloth part's colour (EVE-130, lib/catalog/cloth.ts), on one cloth or a block's cloths at once. */
export const clothColourWrite =
  (ids: string[], part: ClothPart) =>
  (colour: string): DesignEdit => [{ type: "setPlacementCloth", ids, part, patch: { colour } }];
