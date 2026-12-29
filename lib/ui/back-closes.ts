"use client";

import { useEffect, useRef, type RefObject } from "react";

// THE BACK GESTURE CLOSES A PHONE'S SHEET (EVE-215, EVE-217). While any sheet is up the history holds ONE
// entry of the same address on top of the page's own, and Back pops it: the topmost sheet closes. Closed
// any other way, the entry is taken off again.
//
// ONE PLACE DECIDES, from two facts: is a sheet up, and does the history stand on our entry. A sheet that
// opens, closes or goes with its screen only says so, and `settle` puts the history right a tick later.
// When every sheet pushed and popped an entry of its own, a screen swapped for another in one commit (the
// outputs' quote) had the old one and the new one both go back, and the second left the page.
//
// That also takes care of an entry left behind: a screen left by a link with its sheet up keeps it under
// the new page, and coming Back to it steps straight off.

const ENTRY = "eveSheet";

interface Sheet {
  close: () => void;
  /** Its own <dialog>, when it is one: any other modal up is over it. */
  dialog: () => Element | null;
}

/** The sheets that are up, the topmost last. */
const sheets: Sheet[] = [];
/** A history.back() of ours that has not landed. A second one before it would leave the page. */
let leaving = false;
let leavingTimer: number | undefined;
let queued: number | undefined;

const onEntry = () => !!(window.history.state as Record<string, unknown> | null)?.[ENTRY];

function settle() {
  queued = undefined;
  if (leaving) return; // its popstate settles again
  if (sheets.length > 0 && !onEntry()) window.history.pushState({ ...window.history.state, [ENTRY]: true }, "");
  else if (sheets.length === 0 && onEntry()) {
    leaving = true;
    // Should the popstate never come, the next sheet must still have its Back.
    leavingTimer = window.setTimeout(() => (leaving = false), 1000);
    window.history.back();
  }
}
/** A tick late: a commit that takes one sheet away and brings another is one change, and so is React's
 *  double mount in development. */
const settleSoon = () => {
  queued ??= window.setTimeout(settle, 0);
};

/** A modal <dialog> open over the sheet (a question asked from inside it). */
function dialogOver(sheet: Sheet | undefined): HTMLDialogElement | undefined {
  const own = sheet?.dialog();
  return [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].filter((d) => d !== own && d.matches(":modal")).at(-1);
}

function onPop() {
  if (leaving) {
    leaving = false;
    window.clearTimeout(leavingTimer);
  } else if (sheets.length > 0 && !onEntry()) {
    // The user's own Back. A dialog over the sheet takes it, as it would Escape (it may refuse), and the
    // sheet stays up under it: hidden, it would take the dialog with it and leave the page inert.
    const over = dialogOver(sheets.at(-1));
    if (over) {
      if (over.dispatchEvent(new Event("cancel", { cancelable: true }))) over.close();
    } else sheets.pop()?.close();
  }
  settleSoon();
}

let listening = false;

/** Back closes what is open. `dialog`: the sheet's own <dialog>, when it is one. */
export function useBackCloses(open: boolean, close: () => void, dialog?: RefObject<Element | null>) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!listening) {
      listening = true; // for the life of the page: an entry can outlast the screen that made it
      window.addEventListener("popstate", onPop);
    }
    settleSoon();
    if (!open) return;
    const sheet: Sheet = { close: () => latest.current(), dialog: () => dialog?.current ?? null };
    sheets.push(sheet);
    return () => {
      const at = sheets.indexOf(sheet);
      if (at >= 0) sheets.splice(at, 1);
      settleSoon();
    };
  }, [open, dialog]);
}
