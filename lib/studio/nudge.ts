// THE ARROW STEP. One rule for every arrow on the sketch — the focused table's own handler, the
// focused item's, and the page-level one that steps whatever is selected (studio-screen): 10cm,
// Shift 50cm, Alt 1cm for setting a thing exactly. In SCREEN direction (← is −x on the plan), never
// reading direction: a plan is a picture, and the plan view never turns.
//
// Pure; self-checked: `npm run check:nudge`.

const STEP_MM = 100;
const BIG_MM = 500;
const FINE_MM = 10;

/** Whether a key went to a CONTROL whose own arrows move inside it — a popover (role=dialog), a list,
 *  a menu, a radio row, a select, a slider — so the plan's selection behind it must not move. A
 *  field or a <dialog> is `isTypingTarget`'s / the studio's own guard. */
export function arrowsOwnedByControl(target: { closest?: (selector: string) => unknown } | null | undefined): boolean {
  return !!target?.closest?.("[role='dialog'], [role='listbox'], [role='menu'], [role='radiogroup'], [role='slider'], [role='combobox'], select");
}

/** The step an arrow key asks for, in plan mm — or null for any other key. Alt (fine) wins over
 *  Shift (big). */
export function arrowDelta(e: { key: string; shiftKey: boolean; altKey: boolean }): { dx: number; dy: number } | null {
  const step = e.altKey ? FINE_MM : e.shiftKey ? BIG_MM : STEP_MM;
  switch (e.key) {
    case "ArrowLeft":
      return { dx: -step, dy: 0 };
    case "ArrowRight":
      return { dx: step, dy: 0 };
    case "ArrowUp":
      return { dx: 0, dy: -step };
    case "ArrowDown":
      return { dx: 0, dy: step };
    default:
      return null;
  }
}
