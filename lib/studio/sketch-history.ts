// The drawing's history as the studio writes it (EVE-189): every way an edit, a gesture, an undo or a
// fresh drawing reaches studio-screen's history, and the one gesture flag they share.
//
// `act` is a discrete edit: one thing done once, one entry on the undo stack. `drag` is a frame of a
// gesture still happening: the FIRST frame opens an entry and every frame after it amends that same
// one, so a table dragged the length of the hall is one Ctrl+Z rather than the hundred it used to be
// (each of which held a whole copy of the document). `endDrag` closes it: the canvas calls it on
// pointerup, once per press that actually moved something, with what the release settles. `batch`
// is several actions that are ONE thing the designer did (a paste, a multi-delete). The colour
// picker's drags reach the same history and the same flag through `designWrites`
// (lib/studio/colour-writes.ts).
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
// They are built here, from the screen's history, so check:studio-colour-writes and check:sketch-history
// replay them over the real reducer: a screen only builds them once and calls them.
//
// EVE-194: the same fault was in the two other screens that draw on the studio's canvas, the
// composition editor (app/(app)/catalog/composition-editor.tsx) and the client's sketch
// (app/client/events/[id]/client-sketch.tsx), each with a history and a gesture flag of its own and a
// Ctrl+Z that never closed it. Both are built on `sketchEdits` now, with nothing to tidy (`noTidy`),
// and check:studio-colour-writes reads off all three that none reaches the reducer's undo / redo or
// writes its gesture flag itself. This module is the client's too: it imports the reducer only.
import { apply, dispatch, gestureEnd, gestureFrame, redo, undo, type Action, type History } from "@/lib/design-document/actions";
import type { DesignDocumentContent } from "@/lib/design-document/types";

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

/** A screen's `tidy` when an edit's end settles nothing (the composition editor, the client's sketch). */
export const noTidy = same;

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

/**
 * What a gesture's release settles (the studio's restack, a stage's edge items, a hung item's table):
 * it amends `h`. `before` is the drawing as it stood before the gesture, when the gesture has a step
 * of its own to settle into; undefined when it has none, and what it settles is then a step of its own.
 */
export type Settle = (h: History, before: DesignDocumentContent | undefined) => History;

/**
 * A release as history, in ONE update (`endDrag`): the gesture closed, and what it settles folded into
 * its step. While a gesture is open the top of `past` is the entry its first frame opened (`drag` and
 * the picker's `live` both open it with `gestureFrame`, even on a frame that changes nothing), so the
 * gesture has a step of its own exactly when that entry is not the drawing as it is now. With one, the
 * settle amends it and is handed the drawing from before the gesture. With none (EVE-194: a Ctrl+Z
 * mid-drag closed it and nothing moved after; or no frame changed anything, and `gestureEnd` drops the
 * empty entry), the settle is a step of its own, or nothing at all when it changes nothing: it used
 * to fold into the step UNDER the one just taken back, and clear the redo list on the way. Decided
 * here, inside the update, from the history itself: the screen never reads a step of it.
 */
export function released(h: History, open: boolean, tidy: (h: History) => History, settle?: Settle): History {
  const before = open ? h.past[h.past.length - 1] : undefined;
  const own = before !== undefined && before !== h.present;
  const ended = tidy(open ? gestureEnd(h) : h);
  if (!settle) return ended;
  if (own) return tidy(settle(ended, before));
  const next = tidy(settle(ended, undefined));
  return next.present === ended.present ? ended : { present: next.present, past: [...ended.past, ended.present], future: [] };
}

/** The sketch's ways into its history. Stable for as long as `hist` is: the screen builds them once. */
export function sketchEdits(hist: DesignHistory) {
  return {
    /** A discrete edit: one entry, after the gesture it ends. */
    act: (a: Action) => {
      const end = closeGesture(hist);
      hist.update((h) => hist.tidy(dispatch(end(h), a)));
    },
    /** A frame of a gesture on the canvas: the first opens the entry, every later one amends it. The
     *  first opens it even when it changes nothing (`gestureFrame`, as the picker's first frame does):
     *  it used to be `dispatch`, which pushes nothing for a frame that changes nothing, so a drag whose
     *  first frame landed where the thing already stood amended every later frame into the edit
     *  BEFORE the drag. Whether a frame changes anything is known only inside the updater, and the
     *  flag is decided before it. The release drops the entry again if nothing ever changed it. */
    drag: (a: Action) => {
      const open = hist.gesture.current;
      hist.gesture.current = true;
      hist.update((h) => gestureFrame(h, [a], open));
    },
    /** The canvas gesture's end, with what its release settles (`settle`, `released`). What a drag cut
     *  away for good is settled once it ends: a frame may drop a neighbour banquette and the next give
     *  it back, so its dressing is judged only now (lib/design-document/perch.ts). Answers whether a
     *  gesture was open: false when a Ctrl+Z, a Ctrl+Y, an edit or a fresh drawing already closed it. */
    endDrag: (settle?: Settle): boolean => {
      const open = hist.gesture.current;
      closeGesture(hist); // the flag drops now; `released` ends the gesture's entry once it has read it
      hist.update((h) => released(h, open, hist.tidy, settle));
      return open;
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
        // Settled as an edit's end is (`tidy`: the studio's perches), before the one entry is pushed.
        const next = hist.tidy({ ...h, present: actions.reduce((doc, a) => apply(doc, a), h.present) }).present;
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
