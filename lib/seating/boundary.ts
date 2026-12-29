// Where a guest's name may never go, asserted rather than remembered (EVE-213, spec §6): the static twin
// of lib/suppliers/cost-boundary.ts. Two lines, both walked by `npm run check:guest-boundary`:
//
//   1. the guest tables are read and written in lib/seating alone (the account's export and erase reach
//      them by name, through lib/account/tables.ts);
//   2. nothing that is shared, projected or handed to a crew may import the list, or a screen of it.
//
// A count of people at a table is not a name: `lib/seating/units.ts` and `types.ts` are pure and free.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** Surfaces with no use for a name: the 3D and its links, the client's screen in a meeting, the crew's
 *  sheets and runway, the plan the hall is shown, the quote and the books, the bell. */
export const NAMELESS = [
  "lib/scene",
  "components/scene",
  "app/(app)/scene",
  "app/v",
  "app/present",
  "app/meeting",
  "lib/meeting",
  "lib/outputs",
  "app/(app)/outputs/placement-map.tsx",
  "app/(app)/outputs/load-in-sheet.tsx",
  "app/(app)/outputs/packing-list.tsx",
  "app/(app)/outputs/crew-doc.tsx",
  "app/(app)/outputs/set-cover.tsx",
  "app/(app)/outputs/table-detail.tsx",
  "app/(app)/outputs/place-setting-card.tsx",
  "app/(app)/outputs/quote.tsx",
  "app/(app)/outputs/quote-document.tsx",
  "lib/production",
  "app/(app)/production",
  "lib/design-document",
  "lib/quotes",
  "lib/billing",
  "lib/notifications",
  "lib/email",
  "lib/event-links/hall-pass.ts",
];

export const LIST_IMPORT = /from\s+["'][^"']*(?:lib\/seating\/(?:reads|actions|write|view|sheets|input|import-plan)|components\/seating(?:\/[^"']*)?)["']|import\(\s*["'][^"']*(?:lib|components)\/seating/;
export const TABLE_IMPORT = /import\s*\{[^}]*\b(?:guests|guestGroups|eventSeating)\b[^}]*\}\s*from\s*["'][^"']*db\/schema["']/;

function walk(path: string, out: string[] = []): string[] {
  const stat = statSync(path, { throwIfNoEntry: false });
  if (!stat) return out;
  if (stat.isFile()) {
    if (/\.tsx?$/.test(path)) out.push(path);
    return out;
  }
  for (const entry of readdirSync(path)) if (entry !== "node_modules") walk(join(path, entry), out);
  return out;
}

export interface Leak {
  file: string;
  why: string;
}

export function scanGuestBoundary(root: string): { leaks: Leak[]; missing: string[]; scanned: number } {
  const leaks: Leak[] = [];
  const name = (file: string) => relative(root, file).split(sep).join("/");
  let scanned = 0;
  for (const area of NAMELESS)
    for (const file of walk(join(root, area))) {
      scanned += 1;
      if (LIST_IMPORT.test(readFileSync(file, "utf8"))) leaks.push({ file: name(file), why: "imports the guest list" });
    }
  for (const area of ["lib", "app", "components"])
    for (const file of walk(join(root, area))) {
      const path = name(file);
      if (/^lib\/(seating|db)\//.test(path)) continue;
      if (TABLE_IMPORT.test(readFileSync(file, "utf8"))) leaks.push({ file: path, why: "reads the guest tables outside lib/seating" });
    }
  return { leaks, missing: NAMELESS.filter((a) => !statSync(join(root, a), { throwIfNoEntry: false })), scanned };
}
