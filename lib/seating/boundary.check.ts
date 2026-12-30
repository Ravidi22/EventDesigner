// npm run check:guest-boundary — the self-check of ./boundary.ts, kept beside it so it never ships in the browser bundle.
import { NOTIFICATION_ICON } from "@/lib/notifications/groups";
import { KIND_SIDE, notificationHref, notificationText, type NotificationKind } from "@/lib/notifications/types";
import { shownViews, viewOnTable } from "@/app/(app)/outputs/outputs-pending";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { importsOf, onlyCounts, pathToNames, pathToReaders, readsGuestTables, scanGuestBoundary, type Files } from "./boundary";

let failed = false;
const check = (ok: boolean, what: string) => {
  if (!ok) {
    failed = true;
    console.error(`FAIL: ${what}`);
  }
};
// Every way of writing an import is seen, and followed.
const wants = (source: string, spec: string) => importsOf(source).includes(spec);
check(wants('import { readList } from "@/lib/seating/reads";', "@/lib/seating/reads") && wants('import * as seating from "../seating/actions";', "../seating/actions"), "a named import and a whole one");
check(wants('export { x } from "./b";', "./b") && wants('import "./c";', "./c") && wants('const x = await import("./d");', "./d") && wants('const y = require("./e")', "./e"), "…a re-export, a side effect, a lazy one, a require");
check(wants('import {\n  a,\n  type B,\n} from "./f";', "./f"), "…and one over several lines with a value in it");
check(!wants('import type { Guest } from "./g";', "./g") && !wants('import { type Guest, type Group } from "./g";', "./g") && !wants('// import { a } from "./g";', "./g"), "types alone are gone when the code runs, and a comment is not an import");
{
  const tree: Record<string, string> = {
    "app/v/page.tsx": 'import { room } from "@/lib/room";',
    "lib/room.ts": 'import * as deep from "./deep";',
    "lib/deep.ts": 'export { readList } from "./seating/reads";',
    "lib/seating/reads.ts": "",
    "app/v/plan.tsx": 'import { useSeated } from "@/components/seating/use-seated"; import { seatingUnits } from "@/lib/seating/units";',
    "components/seating/use-seated.ts": 'import { fetchSeatedCounts } from "@/lib/seating/actions";',
    "lib/seating/actions.ts": "",
    "lib/seating/units.ts": "",
  };
  const files: Files = {
    read: (p) => tree[p] ?? "",
    find: (from, spec) => {
      const base = spec.startsWith("@/") ? spec.slice(2) : posix.join(posix.dirname(from), spec);
      return [`${base}.ts`, `${base}.tsx`].find((p) => p in tree) ?? null;
    },
  };
  check(pathToNames("app/v/page.tsx", files)?.join() === "app/v/page.tsx,lib/room.ts,lib/deep.ts,lib/seating/reads.ts", "a name three modules away is found, with the way to it");
  check(pathToNames("app/v/plan.tsx", files) === null, "the counts, let through by name, are not a name");
}
check(readsGuestTables('import { events, guests } from "@/lib/db/schema";') && !readsGuestTables('import { events } from "@/lib/db/schema"; const guests = 1;'), "the tables are caught by their import");
check(readsGuestTables('import * as schema from "../db/schema"; db().select().from(schema.guests)') && !readsGuestTables('import * as schema from "../db/schema"; schema.events'), "…and through the whole schema");

check(onlyCounts('import { fetchSeatedCounts } from "@/lib/seating/actions";') && !onlyCounts('import { fetchSeatedCounts, fetchGuestList } from "@/lib/seating/actions";') && !onlyCounts('import * as a from "@/lib/seating/actions";'), "a module let through for its counts is held to them");
check(!onlyCounts('const { fetchGuestList } = await import("@/lib/seating/actions");') && !onlyCounts('import { fetchGuestList } from "../seating/actions";'), "…by a lazy import and a relative one too");
check(!onlyCounts('export { fetchGuestList } from "@/lib/seating/actions";'), "…nor by handing them on");
// A module let through as drawing alone may take the shapes of a sheet, and has no way to a reader, not
// even through a module that is itself let through.
{
  const DRAWN = "components/seating/sheets/seating-sheets.tsx";
  const wayFrom = (source: string) =>
    pathToReaders(DRAWN, {
      read: (p) => (p === DRAWN ? source : p.endsWith("use-seating-doc.ts") ? 'import { fetchGuestList } from "@/lib/seating/actions";' : ""),
      find: (_from, spec) => (spec.startsWith("@/") ? `${spec.slice(2)}.ts` : null),
    });
  check(wayFrom('import { mealsLine } from "@/lib/seating/sheets";') === null, "the sheets draw what they are handed");
  check(
    !!wayFrom('import { fetchSeatedCounts } from "@/lib/seating/actions";') && !!wayFrom('const r = await import("@/lib/seating/reads");') && !!wayFrom('import { useSeatingDoc } from "@/app/(app)/outputs/use-seating-doc";'),
    "…and are held to it: no action, no lazy read, no reader let through elsewhere",
  );
}
// The outputs screen closes a client meeting too (app/meeting): there its reader is handed no event.
check(readFileSync("app/(app)/outputs/outputs-screen.tsx", "utf8").includes("useSeatingDoc(meeting || client ? undefined : event?.id"), "no guest list is read in a client meeting, nor in תצוגת לקוח");
const offers = (...at: Parameters<typeof shownViews>) => shownViews(...at).some((v) => v.id === "seating");
check(offers(false, true, false) && !offers(false, true, true) && !offers(true, true) && !offers(true, true, false), "the seating document is offered on the designer's own screen alone");
check(viewOnTable("seating", true, true) === "quote" && viewOnTable("seating", true, false) === "map" && viewOnTable("seating", false, true) === "seating" && viewOnTable("packing", true, true) === "packing", "turning תצוגת לקוח on over it shows another document");

const { leaks, missing, scanned } = scanGuestBoundary(process.cwd());
for (const l of leaks) console.error(`FAIL: ${l.file} - ${l.why}`);
check(leaks.length === 0, "no surface that has no use for a guest's name can reach one");
check(missing.length === 0, `every area on the list exists (${missing.join(", ")})`);

// The bell: what the seating lines say, to whom, and where they open.
const kinds: NotificationKind[] = ["seating.imported", "seating.sent", "seating.ready", "seating.locked", "seating.unlocked"];
for (const kind of kinds) {
  const full = notificationText({ kind, payload: { actorName: "דנה", eventLabel: "מיכל ודניאל", changes: 240 } });
  const bare = notificationText({ kind, payload: {} });
  check(!/undefined|null/.test(JSON.stringify([full.title, bare.title])), `${kind} reads right with nothing known`);
  check(!!NOTIFICATION_ICON[kind] && !!KIND_SIDE[kind], `${kind} has a glyph and one side`);
  const href = notificationHref({ kind, eventId: "e1", payload: {} });
  check(href === { studio: "/seating?event=e1", venue: "/bookings/e1/seating", client: "/client/events/e1?tab=seating" }[KIND_SIDE[kind]], `${kind} opens on its own side (${href})`);
}
check(notificationText({ kind: "seating.imported", payload: { actorName: "דנה", changes: 240 } }).title === "דנה: נוספו 240 רשומות לרשימת האורחים", "an import says how many, never who");
if (failed) process.exit(1);
console.log(`guest boundary self-check passed (${scanned} files)`);
