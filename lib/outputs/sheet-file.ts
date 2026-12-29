// A sheet sent as a file: the order things happen in, and when to stop.
//
// Making the file takes seconds, and the screen stays usable meanwhile: another document can be opened,
// a reserve typed, the paper changed. The file is photographed off the page, so any of those puts the
// wrong page in it, or half of each (PR #224 review). Whatever changed, the file is dropped.

/** `changed`: the page is no longer the one that was asked for. `unrecorded`: the export log refused, so
 *  the sheet's number is not its own. `empty`: there was no page to photograph. */
export class SheetFileStopped extends Error {
  constructor(readonly why: "changed" | "unrecorded" | "empty") {
    super(`sheet file stopped: ${why}`);
  }
}

/** Everything the pages show, as one string to compare. The same facts in another order are the same page:
 *  the reserves come back from the server in whatever order the database gives them. */
export function pagesKey(parts: readonly unknown[]): string {
  return JSON.stringify(parts, (_, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  );
}

/** `now`: what is on the pages, as an object replaced on every change: put back is still changed.
 *  `record`: writes the export and puts its number on the pages. */
export async function makeSheetFile<Page, Made>(steps: {
  now: () => unknown;
  record: () => Promise<unknown>;
  pages: () => Page[];
  build: (pages: Page[]) => Promise<Made>;
}): Promise<Made> {
  const asked = steps.now();
  const still = () => {
    if (steps.now() !== asked) throw new SheetFileStopped("changed");
  };
  try {
    await steps.record();
  } catch (e) {
    console.error("export not recorded", e);
    throw new SheetFileStopped("unrecorded");
  }
  still();
  const pages = steps.pages();
  if (pages.length === 0) throw new SheetFileStopped("empty");
  try {
    const made = await steps.build(pages);
    still();
    return made;
  } catch (e) {
    // A page taken away while it was photographed fails in ways of its own; the change is the reason.
    still();
    throw e;
  }
}
