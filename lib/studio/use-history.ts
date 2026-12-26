import { useCallback, useEffect, useRef, useState } from "react";
import { isShortcut, isTypingTarget } from "@/lib/keyboard";

// A generic snapshot undo stack, for state that isn't an outline.
//
// lib/studio/use-outline-editor.ts already owns history for the hall's outline + doors + fixtures,
// but it is welded to that one shape of state. The venue plan's history has to cover a wall *graph*
// and the zone list together — one Ctrl+Z should take back "I named that room" exactly as readily as
// "I dragged that wall", and the two are constantly interleaved — so it needs its own. The honest
// way to share is a stack that knows nothing about what it holds.

const MAX_HISTORY = 50;

export interface Stack<T> {
  past: T[];
  present: T;
  future: T[];
}

export interface History<T> {
  present: T;
  /** A discrete edit — pushes the previous state and opens a fresh entry. */
  set: (next: T | ((prev: T) => T)) => void;
  /** A continuing gesture (a drag): the first call pushes, every later one overwrites, so fifty
   *  pointermoves collapse into one undo step. `commit` closes it. */
  amend: (next: T | ((prev: T) => T)) => void;
  commit: () => void;
  /** Takes an open gesture back as if it never began — a drag that ended where it started, or that every
   *  move was refused: its step is dropped and the redo list it cleared comes back. Nothing when none is open. */
  cancel: () => void;
  /** Swaps the timeline out wholesale — a venue switch, not an edit. History does not survive it,
   *  by design: undoing across two different properties would be nonsense. */
  reset: (next: T) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

const apply = <T,>(next: T | ((prev: T) => T), prev: T): T =>
  typeof next === "function" ? (next as (p: T) => T)(prev) : next;
const push = <T,>(past: T[], present: T) => [...past, present].slice(-MAX_HISTORY);

/** One thing done to the history, as data: what each writer below does to the stack (EVE-167 —
 *  check:colour-writes replays a colour drag through these, so it drives the hook's own rules). */
export type HistoryOp<T> =
  | { type: "set"; next: T | ((prev: T) => T) }
  | { type: "amend"; next: T | ((prev: T) => T) }
  | { type: "commit" }
  | { type: "undo" }
  | { type: "redo" };

/** The stack after one op. `wasOpen` is whether a gesture was open BEFORE it; the hook reads that
 *  outside its updater (see `amend`), so it is handed in, never kept by the updater. */
export function stackAfter<T>(s: Stack<T>, op: HistoryOp<T>, wasOpen: boolean): Stack<T> {
  switch (op.type) {
    case "set":
      return { past: push(s.past, s.present), present: apply(op.next, s.present), future: [] };
    case "amend":
      return wasOpen ? { ...s, present: apply(op.next, s.present) } : { past: push(s.past, s.present), present: apply(op.next, s.present), future: [] };
    case "commit":
      return s;
    case "undo":
      return s.past.length === 0 ? s : { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future] };
    case "redo":
      return s.future.length === 0 ? s : { past: push(s.past, s.present), present: s.future[0], future: s.future.slice(1) };
  }
}

/** Whether a gesture is open after an op: an amend opens one (or keeps it open), anything else closes it. */
export const gestureOpenAfter = (op: HistoryOp<unknown>["type"]): boolean => op === "amend";

export function useHistory<T>(initial: T | (() => T), opts: { keyboard?: boolean } = {}): History<T> {
  const [stack, setStack] = useState<Stack<T>>(() => ({
    past: [],
    present: typeof initial === "function" ? (initial as () => T)() : initial,
    future: [],
  }));
  // Whether a gesture is open. A ref rather than state: it is read and written within a single
  // pointermove and must not wait for a render to take effect.
  const open = useRef(false);
  // The stack as it stood when the open gesture began — what `cancel` puts back.
  const before = useRef<Stack<T> | null>(null);

  const set = useCallback((next: T | ((prev: T) => T)) => {
    open.current = gestureOpenAfter("set");
    setStack((s) => stackAfter(s, { type: "set", next }, false));
  }, []);

  const amend = useCallback((next: T | ((prev: T) => T)) => {
    // The flag flips outside the updater: React may invoke an updater twice, and the second run
    // must not see a gesture the first one opened and conclude it has already pushed.
    const wasOpen = open.current;
    open.current = gestureOpenAfter("amend");
    setStack((s) => {
      if (!wasOpen) before.current = s;
      return stackAfter(s, { type: "amend", next }, wasOpen);
    });
  }, []);

  const commit = useCallback(() => {
    open.current = gestureOpenAfter("commit");
  }, []);

  const cancel = useCallback(() => {
    if (!open.current) return;
    open.current = false;
    // Read in the updater: queued after the gesture's own, it sees the stack that one saved.
    setStack((s) => before.current ?? s);
  }, []);

  const reset = useCallback((next: T) => {
    open.current = false;
    setStack({ past: [], present: next, future: [] });
  }, []);

  const undo = useCallback(() => {
    open.current = gestureOpenAfter("undo");
    setStack((s) => stackAfter(s, { type: "undo" }, false));
  }, []);

  const redo = useCallback(() => {
    open.current = gestureOpenAfter("redo");
    setStack((s) => stackAfter(s, { type: "redo" }, false));
  }, []);

  // Ctrl/Cmd+Z and Ctrl+Y / Ctrl+Shift+Z, matching the outline editor's own bindings so the two
  // editors don't disagree about what undo's shortcut is.
  const keyboard = opts.keyboard ?? false;
  useEffect(() => {
    if (!keyboard) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || isTypingTarget()) return;
      if (e.defaultPrevented) return; // a drawing tool took it (Ctrl+Z = its last point, lib/studio/draw-keys.ts)
      // By the physical key (lib/keyboard.ts isShortcut): on a Hebrew layout Ctrl+Z arrived as
      // Ctrl+"ז" and undo silently stopped working the moment the designer typed a client's name.
      if (isShortcut(e, "z") && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (isShortcut(e, "y") || (isShortcut(e, "z") && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyboard, undo, redo]);

  return {
    present: stack.present,
    set,
    amend,
    commit,
    cancel,
    reset,
    undo,
    redo,
    canUndo: stack.past.length > 0,
    canRedo: stack.future.length > 0,
  };
}
