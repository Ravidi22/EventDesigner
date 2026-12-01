// npm run check:event-link — the self-check of ./event-link.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { followLink, type LinkState } from "./event-link";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const list = (...ids: string[]) => ids.map((id) => ({ id }));
const start: LinkState = { linked: undefined, waiting: null };

// A link to an event the list already has opens it.
{
  const step = followLink(start, "a", list("a", "b"));
  assert(step?.open === "a", "a listed event opens");
  assert(followLink(step!.state, "a", list("a", "b")) === null, "settles: the same link again changes nothing");
}

// THE CASE (review of 2026-12-01): the link is a prop and arrives at once, the list rides in the page's
// promise and is still the one on screen — an event created since the tab loaded is not in it yet.
// It must open when the fresh list lands.
{
  const stale = list("a");
  const first = followLink(start, "new", stale);
  assert(first !== null && first.open === null, "not in the list on screen: nothing opens yet");
  assert(followLink(first!.state, "new", stale) === null, "the same stale list again: still waiting, no churn");
  const fresh = followLink(first!.state, "new", list("a", "new"));
  assert(fresh?.open === "new", "the fresh list has it: it opens");
  assert(followLink(fresh!.state, "new", list("a", "new", "c")) === null, "opened once — a later list does not reopen it");
}

// A link whose event is not in the fresh list either (deleted since) is given up — a later list that
// happens to hold it does not open it out of the blue.
{
  const first = followLink(start, "gone", list("a"));
  const next = followLink(first!.state, "gone", list("a", "b"));
  assert(next !== null && next.open === null, "not in the fresh list: given up");
  assert(followLink(next!.state, "gone", list("gone")) === null, "given up stays given up");
}

// The link taken off the address (a drawer it opened was closed): nothing opens, a wait is dropped.
{
  const first = followLink(start, "new", list("a"));
  const off = followLink(first!.state, undefined, list("a"));
  assert(off !== null && off.open === null && off.state.waiting === null, "link removed: the wait is dropped");
  assert(followLink(off!.state, undefined, list("a", "new")) === null, "and the fresh list opens nothing");
}

// A second link while the first still waits replaces it.
{
  const first = followLink(start, "x", list("a"));
  const second = followLink(first!.state, "y", list("a"));
  const fresh = followLink(second!.state, "y", list("a", "x", "y"));
  assert(fresh?.open === "y", "the newer link is the one that opens");
}

console.log("event-link: ok");
