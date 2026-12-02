// `/dashboard?event=<id>` opens that event's drawer — a notification's group header, "פתיחת האירוע".
//
// The link and the list it is looked up in do not arrive together. The page streams (spec 2026-11-29
// §3.6): the link is a plain prop and is here at once, while the events ride in the page's read and the
// screen keeps the list it has until the new one lands. An event created since this tab loaded is not
// in the list on screen — so a link that finds nothing WAITS for the next list, and is looked up once
// more there: opened if the fresh list has it, given up if not (it was deleted since). Never longer — a
// later list that happens to hold it must not open a drawer out of the blue.
//
// Used during render (React's pattern for state that follows a prop): `null` means nothing changed,
// so the render settles.

export interface LinkState {
  /** The link last seen. */
  linked: string | undefined;
  /** A link the list on screen did not have, and the list it was looked up in. */
  waiting: { id: string; list: readonly { id: string }[] } | null;
}

export function followLink(
  state: LinkState,
  link: string | undefined,
  list: readonly { id: string }[],
): { state: LinkState; open: string | null } | null {
  if (link !== state.linked) {
    if (!link) return { state: { linked: link, waiting: null }, open: null };
    if (list.some((e) => e.id === link)) return { state: { linked: link, waiting: null }, open: link };
    return { state: { linked: link, waiting: { id: link, list } }, open: null };
  }
  const waiting = state.waiting;
  if (!waiting || list === waiting.list) return null;
  return { state: { linked: link, waiting: null }, open: list.some((e) => e.id === waiting.id) ? waiting.id : null };
}
