// npm run check:guest-boundary — the self-check of ./boundary.ts, kept beside it so it never ships in the browser bundle.
import { NOTIFICATION_ICON } from "@/lib/notifications/groups";
import { KIND_SIDE, notificationHref, notificationText, type NotificationKind } from "@/lib/notifications/types";
import { LIST_IMPORT, scanGuestBoundary, TABLE_IMPORT } from "./boundary";

let failed = false;
const check = (ok: boolean, what: string) => {
  if (!ok) {
    failed = true;
    console.error(`FAIL: ${what}`);
  }
};
check(LIST_IMPORT.test('import { readList } from "@/lib/seating/reads";') && LIST_IMPORT.test('import { x } from "../seating/../../lib/seating/actions"'), "an import of the list is caught");
check(LIST_IMPORT.test('import { SeatingScreen } from "@/components/seating/seating-screen";') && LIST_IMPORT.test('const x = await import("@/lib/seating/reads")'), "…a screen of it, and a lazy one");
check(!LIST_IMPORT.test('import { seatingUnits } from "@/lib/seating/units";'), "a count of people is not a name");
check(TABLE_IMPORT.test('import { events, guests } from "@/lib/db/schema";') && !TABLE_IMPORT.test('import { events } from "@/lib/db/schema"; const guests = 1;'), "the tables are caught by their import");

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
