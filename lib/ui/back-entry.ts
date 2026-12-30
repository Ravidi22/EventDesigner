// THE ONE HISTORY ENTRY UNDER A PHONE'S SHEETS (EVE-217): when to push it, when to step off it, and whose
// a popstate is. Apart from the hook (./back-closes.ts) so it can be driven without a browser
// (./back-entry.check.ts).
//
// Are we standing on the entry? Two answers, because neither is enough alone. The MARK in history.state
// outlasts everything but Next, which rewrites the state without it when a server action refreshes the
// page (a product saved from the catalog sheet). The FLAG remembers that we pushed, and where: any popstate
// or another address ends it, so it can never ask for a second step back.

export interface BackPort {
  /** Does the current entry carry our mark? */
  marked: () => boolean;
  /** The current address. */
  path: () => string;
  /** Put a marked entry of the same address on top. */
  push: () => void;
  /** Take one step back; it lands later, as a popstate. */
  back: () => void;
  /** Is any sheet up? */
  up: () => boolean;
  /** The user's own Back: close the topmost sheet, or what is open over it. */
  closeTop: () => void;
}

export function backEntry(port: BackPort) {
  /** Where we pushed the entry we stand on. */
  let pushedAt: string | null = null;
  /** A step back of ours that has not landed. A second one before it would leave the page. */
  let leaving = false;

  return {
    /** Put the history right. True when it took a step back. */
    settle: (): boolean => {
      if (leaving) return false; // its popstate settles again
      if (pushedAt !== port.path()) pushedAt = null;
      const ours = pushedAt !== null || port.marked();
      if (port.up() === ours) return false;
      if (!ours) {
        port.push();
        pushedAt = port.path();
        return false;
      }
      pushedAt = null;
      leaving = true;
      port.back();
      return true;
    },
    /** A popstate. The caller settles after it. */
    popped: () => {
      pushedAt = null;
      if (leaving) leaving = false;
      else if (port.up() && !port.marked()) port.closeTop();
    },
    /** The popstate never came: the next sheet must still have its Back. */
    giveUp: () => {
      leaving = false;
    },
  };
}
