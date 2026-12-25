// The drawing's history as the studio writes it (EVE-189): every way an edit, a gesture, an undo or a
// fresh drawing reaches studio-screen's history, and the one gesture flag they share.
//
// `act` is a discrete edit: one thing done once, one entry on the undo stack. `drag` is a frame of a
// gesture still happening: the FIRST frame opens an entry and every frame after it amends that same
// one, so a table dragged the length of the hall is one Ctrl+Z rather than the hundred it used to be
// (each of which held a whole copy of the document). `endDrag` closes it: the canvas calls it on
// pointerup, once per press that actually moved something. `batch` is several actions that are ONE
// thing the designer did (a paste, a multi-delete). The colour picker's drags reach the same history
// and the same flag through `designWrites` (lib/studio/colour-writes.ts).
//
// Whether the entry is already open is decided BEFORE `update` is called, never inside the updater:
// an updater runs at render time, and a gesture that dispatches two actions in one frame (a carpet
// corner: resize, then re-centre) would otherwise see the flag already set by the time the first of
// them ran, and amend into the previous, unrelated edit.
//
// EVE-189: whatever ends a gesture closes it here, the same way (`closeGesture`): an edit, a batch, a
// pick, the canvas's release, Ctrl+Z, Ctrl+Y and a drawing read afresh. Ctrl+Z and Ctrl+Y used to
// leave the flag open, so the frames after them amended the entry UNDER the one just undone: move a
// table, start a colour drag, Ctrl+Z, keep dragging, release, and one Ctrl+Z took back both the move
// and the colour (a drag on the canvas the same). And a closing edit used to leave behind the entry a
// picker drag opened on the colour already there, a step that undid nothing.
//
// They are built here, from the screen's history, so check:studio-colour-writes replays them over the
// real reducer: studio-screen only builds them once and calls them.
import { amend, apply, dispatch, gestureEnd, redo, undo, type Action, type History } from "@/lib/design-document/actions";
import { dropOrphanPerches } from "@/lib/design-document/perch";

/** The part of studio-screen's history the writes use. `update` is its `setHistory` (an updater runs
 *  later, at render). `gesture` is its `gestureOpen`: whether a gesture's entry is open, shared by the
 *  sketch's own drags and the colour picker's, and decided BEFORE `update` is called, never inside
 *  the updater. `tidy` is what an edit's end settles (`prunePerches`). */
export interface DesignHistory {
  update: (next: (h: History) => History) => void;
  gesture: { current: boolean };
  tidy: (h: History) => History;
}

const same = (h: History) => h;

/** Ends the gesture that is open, if one is: the flag drops at once (outside any updater), and what it
 *  returns is the updater to run FIRST over the history: `gestureEnd`, which drops the entry the
 *  gesture opened when nothing ever changed it (a picker drag whose first frame was the colour already
 *  there, `gestureFrame`). With no gesture open it changes nothing. Every way in that ends a gesture
 *  goes through it, here and in `designWrites`. */
export function closeGesture(hist: Pick<DesignHistory, "gesture">): (h: History) => History {
  const open = hist.gesture.current;
  hist.gesture.current = false;
  return open ? gestureEnd : same;
}

/** The sketch's ways into its history. Stable for as long as `hist` is: the screen builds them once. */
export function sketchEdits(hist: DesignHistory) {
  return {
    /** A discrete edit: one entry, after the gesture it ends. */
    act: (a: Action) => {
      const end = closeGesture(hist);
      hist.update((h) => hist.tidy(dispatch(end(h), a)));
    },
    /** A frame of a gesture on the canvas: the first opens the entry, every later one amends it. */
    drag: (a: Action) => {
      const open = hist.gesture.current;
      hist.gesture.current = true;
      hist.update((h) => (open ? amend(h, a) : dispatch(h, a)));
    },
    /** The canvas gesture's end. What a drag cut away for good is settled once it ends: a frame may
     *  drop a neighbour banquette and the next give it back, so its dressing is judged only now
     *  (lib/design-document/perch.ts). */
    endDrag: () => {
      const end = closeGesture(hist);
      hist.update((h) => hist.tidy(end(h)));
    },
    /** Several actions that are ONE thing the designer did: every action run over the document first,
     *  and ONE entry pushed if anything changed. Opening the entry with the first action's dispatch
     *  folded the whole batch into the PREVIOUS edit whenever that first action happened to change
     *  nothing (a copy onto a table already wearing it, a ceiling-only design): one Ctrl+Z then took
     *  back both, or, on an empty history, nothing did. */
    batch: (actions: readonly Action[]) => {
      if (actions.length === 0) return;
      const end = closeGesture(hist);
      hist.update((was) => {
        const h = end(was);
        const next = dropOrphanPerches(actions.reduce((doc, a) => apply(doc, a), h.present));
        return next === h.present ? h : { present: next, past: [...h.past, h.present], future: [] };
      });
    },
    /** Ctrl+Z, and the strip's undo. It ends the gesture first, so a frame that comes after it opens a
     *  NEW step instead of amending the one under the step it took back. */
    undo: () => {
      const end = closeGesture(hist);
      hist.update((h) => undo(end(h)));
    },
    /** Ctrl+Y / Ctrl+Shift+Z, and the strip's redo: the same. */
    redo: () => {
      const end = closeGesture(hist);
      hist.update((h) => redo(end(h)));
    },
    /** A drawing read afresh (the restore, the venue's default layout): a new history, not an edit. A
     *  gesture still running then opens a step on it with its next frame. */
    reset: (next: History) => {
      closeGesture(hist);
      hist.update(() => next);
    },
  };
}

export type SketchEdits = ReturnType<typeof sketchEdits>;
