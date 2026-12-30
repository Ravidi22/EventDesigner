// Leaving with something no save keeps: warned once, never held. Run: npm run check:leave-guard
import { readFileSync } from "node:fs";
import { LEAVE_AGAIN_MS, LEAVE_DOUBLE_MS, leaveGuard, mayLeave } from "./leave-guard";

function assert(ok: boolean, what: string) {
  if (!ok) throw new Error(`leave-guard: ${what}`);
}

let clock = 1_000_000;
let warned = 0;
const fresh = () => {
  warned = 0;
  return leaveGuard(() => warned++, () => ({ origin: "https://eve.test", pathname: "/studio" }), () => clock);
};
/** A click on a link to `href`; answers whether it was stopped. */
const click = (guard: ReturnType<typeof leaveGuard>, href: string, more: Partial<MouseEvent> & { to?: string; download?: boolean } = {}) => {
  const url = new URL(href, "https://eve.test/studio");
  const link = { protocol: url.protocol, origin: url.origin, pathname: url.pathname, target: more.to ?? "", hasAttribute: (n: string) => n === "download" && !!more.download };
  let stopped = 0;
  guard.onClick({ defaultPrevented: false, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...more, target: { closest: () => link } as unknown as Element, preventDefault: () => stopped++, stopPropagation: () => stopped++ });
  assert(stopped === 0 || stopped === 2, "a stopped click reaches neither the browser nor the router");
  return stopped > 0;
};
const unloads = (guard: ReturnType<typeof leaveGuard>) => {
  let asked = false;
  guard.onUnload({ preventDefault: () => (asked = true), returnValue: undefined });
  return asked;
};

// A link.
let g = fresh();
assert(click(g, "/dashboard") && warned === 1, "the first click out is stopped and said");
clock += LEAVE_DOUBLE_MS - 1;
assert(click(g, "/dashboard") && warned === 1, "the second click of a double click is no answer, and is not said twice");
clock += 2;
assert(!click(g, "/catalog"), "the next click leaves, by any link");
clock += LEAVE_AGAIN_MS;
assert(click(g, "/dashboard") && warned === 2, "after a while it is said again, for the same shape");
clock += 3000;
assert(!click(g, "/dashboard"), "…and the click after that leaves again: nobody is held");

// What does not leave is not asked, and does not use the warning up.
g = fresh();
for (const [href, more] of [["mailto:a@b.test", {}], ["tel:123", {}], ["/studio?x=1", {}], ["/outputs", { to: "_blank" }], ["/outputs", { ctrlKey: true }], ["/a.csv", { download: true }]] as const)
  assert(!click(g, href, more) && warned === 0, `${href} ${JSON.stringify(more)} does not leave the screen`);
assert(click(g, "https://other.test/studio"), "another site's page of the same path does");

// The tab.
g = fresh();
assert(unloads(g), "closing the tab asks");
click(g, "/dashboard");
clock += 1000;
assert(unloads(g), "…after a warning too");
assert(g.mayLeave() && !unloads(g), "an exit just let through is not asked about a second time");
clock += 5000;
assert(unloads(g), "…but closing the tab later is");

// The exits that are no link, each asking before it does anything.
assert(mayLeave(), "nothing held, nothing asked");
const src = (path: string) => readFileSync(path, "utf8").replaceAll("\r", "");
for (const [what, path, wiring] of [
  ["a drawn shape that waits holds the studio", "app/(app)/studio/studio-screen.tsx", /if \(!areaDraft\) return;\s*return holdLeaving\(/],
  ["adding a venue", "components/app-shell.tsx", /onAdd=\{\(\) => \{\s*if \(!mayLeave\(\)\) return;/],
  ["signing out", "components/app-shell.tsx", /const leave = async \(\) => \{\s*if \(!mayLeave\(\)\) return;/],
  ["a notification in the bell", "components/notification-bell.tsx", /const follow = \(n: AppNotification\) => \{\s*(\/\/[^\n]*\s*)*if \(!mayLeave\(\)\)/],
  ["a link of the notifications", "components/notifications-sheet.tsx", /const go = \(href: string\) => \{\s*onClose\(\);\s*if \(!mayLeave\(\)\) return;/],
  ["a proposal opened from them", "components/notifications-sheet.tsx", /const review = [^\n]*\{\s*if \(!mayLeave\(\)\)/],
  ["a meeting's stages", "app/meeting/meeting-screen.tsx", /\(action: \(\) => void\) => \{\s*if \(!mayLeave\(\)\) return;/],
] as const) assert(wiring.test(src(path)), `${what}: asks mayLeave() first`);
console.log("leave-guard self-check passed");
