// Leaving a screen that holds something no save keeps (today: a flower area drawn before the studio has a mix
// to fill it with). The FIRST try to leave says what would be lost and stops; the next one leaves. Nobody is
// ever held: there is no third time, and nothing to dismiss first.
//
// One place, so an exit is covered by asking it. A link is caught here (the click, before the router sees it)
// and a closing or reloading tab by the browser's own question. An exit that is neither, a button that calls
// the router or signs out, asks `mayLeave()` before it does ANYTHING, a venue created or a session ended
// included. The browser's Back is not caught: stopping it means faking history. Run: npm run check:leave-guard

/** A second try this long after the warning leaves; later than that it is a new try, and warned again. */
export const LEAVE_AGAIN_MS = 20_000;
/** The second click of a double click is not an answer to words nobody has read yet. */
export const LEAVE_DOUBLE_MS = 500;
/** An exit just let through may load a whole page: the browser is not made to ask about it again. */
const LET_THROUGH_MS = 3000;

type Here = { origin: string; pathname: string };
type LinkClick = Pick<MouseEvent, "target" | "defaultPrevented" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey" | "preventDefault" | "stopPropagation">;

/** The guard's own logic, over the clock and the address it is handed. */
export function leaveGuard(warn: () => void, here: () => Here, now: () => number = Date.now) {
  let warnedAt = -Infinity;
  let throughAt = -Infinity;
  const mayLeave = (): boolean => {
    const since = now() - warnedAt;
    if (since < LEAVE_DOUBLE_MS) return false;
    if (since < LEAVE_AGAIN_MS) {
      throughAt = now();
      return true;
    }
    warnedAt = now();
    warn();
    return false;
  };
  return {
    mayLeave,
    onClick(e: LinkClick) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      // mailto:, tel:, a download and another tab leave this screen where it is.
      if (!a || !/^https?:$/.test(a.protocol) || a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
      if (a.origin === here().origin && a.pathname === here().pathname) return;
      if (mayLeave()) return;
      e.preventDefault();
      e.stopPropagation();
    },
    onUnload(e: Pick<BeforeUnloadEvent, "preventDefault" | "returnValue">) {
      if (now() - throughAt < LET_THROUGH_MS) return;
      e.preventDefault();
      e.returnValue = "";
    },
  };
}

let held: ReturnType<typeof leaveGuard> | null = null;

/** Asked by an exit that is no link, first thing. True when nothing would be lost, or it was already said. */
export const mayLeave = (): boolean => held?.mayLeave() ?? true;

/** Hold this screen's exits until the returned function is called. `warn` says what would be lost. */
export function holdLeaving(warn: () => void): () => void {
  const guard = leaveGuard(warn, () => window.location);
  held = guard;
  window.addEventListener("click", guard.onClick, true);
  window.addEventListener("beforeunload", guard.onUnload);
  return () => {
    if (held === guard) held = null;
    window.removeEventListener("click", guard.onClick, true);
    window.removeEventListener("beforeunload", guard.onUnload);
  };
}
