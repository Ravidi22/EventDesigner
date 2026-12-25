// npm run check:admin — the admin console's pure rules (EVE-41, lib/admin/rules.ts): a business's
// state chip, "drew a hall", the storage figure, and how the lists read a date.
import { daysWaiting, formatBytes, summaryLine, lastSeenLabel, minutesLeft, parseBusinessFilter, parseId, parsePeopleFilter, stateOf, STATE_LABEL, viewedLine, viewMinutes, type BusinessState } from "./rules";

const failures: string[] = [];
const assert = (c: boolean, m: string) => {
  if (!c) failures.push(m);
};

// ── The state chip: closed → disabled → stuck at verification → not drawn → active. ──────────────
const base: Parameters<typeof stateOf>[0] = { kind: "studio", closed: false, ownerVerified: true, everyoneDisabled: false, hallsDrawn: 1 };
const is = (b: Partial<Parameters<typeof stateOf>[0]>, want: BusinessState, what: string) => {
  const got = stateOf({ ...base, ...b });
  assert(got === want, `${what}: ${got}, want ${want}`);
};
is({}, "active", "a verified owner with a drawn hall");
is({ hallsDrawn: 0 }, "not_drawn", "a studio with no drawn hall");
is({ kind: "venue", hallsDrawn: 0 }, "not_drawn", "a venue with no drawn hall");
is({ kind: "supplier", hallsDrawn: 0 }, "active", "a supplier draws no halls, so it is never 'not drawn'");
is({ ownerVerified: false, hallsDrawn: 3 }, "stuck_verification", "an unverified owner with 3 halls is stuck at verification");
is({ ownerVerified: false, kind: "supplier" }, "stuck_verification", "an unverified supplier is stuck too");
is({ everyoneDisabled: true, ownerVerified: false, hallsDrawn: 0 }, "disabled", "everyone disabled wins over unverified and not drawn");
is({ closed: true, everyoneDisabled: true }, "closed", "a closed business whose people are all disabled is closed");
is({ closed: true, hallsDrawn: 0 }, "closed", "closed wins over not drawn");
for (const s of ["active", "not_drawn", "stuck_verification", "disabled", "closed"] as const) assert(!!STATE_LABEL[s], `${s} has a label`);
assert(STATE_LABEL.not_drawn === "טרם שרטט" && STATE_LABEL.stuck_verification === "תקוע באימות", "the board's words");

// ── The line above the table. ────────────────────────────────────────────────────────────────────
assert(summaryLine("week", { signedUp: 8, drew: 5, stuck: 2 }) === "השבוע נרשמו 8 עסקים · 5 כבר שרטטו אולם · 2 תקועים באימות המייל", "the board's sentence");
assert(summaryLine("month", { signedUp: 1, drew: 1, stuck: 1 }) === "החודש נרשם עסק אחד · אחד כבר שרטט אולם · אחד תקוע באימות המייל", "singulars, and the period follows the filter");
assert(summaryLine("ever", { signedUp: 0, drew: 0, stuck: 0 }).startsWith("מאז ומעולם נרשמו 0 עסקים"), "ever");

// ── Bytes. ───────────────────────────────────────────────────────────────────────────────────────
assert(formatBytes(0) === "0 ב׳", `0 → ${formatBytes(0)}`);
assert(formatBytes(512) === "512 ב׳", `512 → ${formatBytes(512)}`);
assert(formatBytes(831_488) === "812 KB", `831488 → ${formatBytes(831_488)}`);
assert(formatBytes(1_468_006) === "1.4 MB", `1468006 → ${formatBytes(1_468_006)}`);
assert(formatBytes(2_254_857_830) === "2.1 GB", `2.1 GB → ${formatBytes(2_254_857_830)}`);
assert(formatBytes(-5) === "0 ב׳" && formatBytes(Number.NaN) === "0 ב׳", "nonsense reads as nothing");

// ── Dates as the tables read them. ───────────────────────────────────────────────────────────────
const now = new Date("2026-12-25T12:00:00+02:00");
assert(lastSeenLabel(null, now) === "אף פעם", "never seen");
assert(lastSeenLabel(new Date(now.getTime() - 20_000).toISOString(), now) === "עכשיו", "seconds ago is now");
assert(lastSeenLabel(new Date(now.getTime() - 60_000).toISOString(), now) === "לפני דקה", "a minute ago");
assert(lastSeenLabel(new Date(now.getTime() - 25 * 60_000).toISOString(), now) === "לפני 25 דק׳", "minutes under the hour");
assert(lastSeenLabel(new Date(now.getTime() - 59 * 60_000).toISOString(), now) === "לפני 59 דק׳", "59 minutes is still minutes");
assert(lastSeenLabel(new Date(now.getTime() - 60 * 60_000).toISOString(), now) === "לפני שעה", "60 minutes is an hour ago");
assert(lastSeenLabel(new Date(now.getTime() - 119 * 60_000).toISOString(), now) === "לפני שעה", "119 minutes is an hour ago");
assert(lastSeenLabel(new Date(now.getTime() - 120 * 60_000).toISOString(), now) === "היום", "two hours ago, the same day, is today");
assert(lastSeenLabel("2026-12-25T07:00:00+02:00", now) === "היום", "earlier today");
assert(lastSeenLabel("2026-12-24T20:00:00+02:00", now) === "אתמול", "yesterday");
assert(lastSeenLabel("2026-12-22T09:00:00+02:00", now) === "לפני 3 ימים", "three days ago");
assert(lastSeenLabel("2026-11-02T09:00:00+02:00", now) === "2.11", "older is a day.month");
assert(daysWaiting("2026-12-21T12:00:00+02:00", now) === 4, "waiting four days");
assert(daysWaiting("2026-12-25T11:00:00+02:00", now) === 0, "waiting since today");

// ── Input from a browser. ────────────────────────────────────────────────────────────────────────
const U = "6f1c2a40-1b9e-4c3d-9a55-0e2b7c8d9f10";
assert(parseId(U) === U && parseId(U.toUpperCase()) === U, "a uuid, lowercased");
assert(parseId("../x") === null && parseId(42) === null && parseId(null) === null && parseId(`${U} `) === null, "anything else is null");
assert(JSON.stringify(parseBusinessFilter(null)) === JSON.stringify({ since: "week", kind: null, search: "" }), "no filter: this week, every kind");
assert(parseBusinessFilter({ since: "ever", kind: "venue", search: "  x  " }).search === "x", "search is trimmed");
assert(parseBusinessFilter({ since: "forever", kind: "bank" }).since === "week" && parseBusinessFilter({ kind: "bank" }).kind === null, "unknown values fall back");
assert(parseBusinessFilter({ search: "a".repeat(200) }).search.length === 80, "search is cut to 80");
assert(parsePeopleFilter({ who: "disabled" }).who === "disabled" && parsePeopleFilter({ who: "x" }).who === "all", "the people filter");

// ── View as: how long, the business's line, the band's countdown. ────────────────────────────────
const at = (m: number) => new Date(now.getTime() + m * 60_000);
assert(viewMinutes({ startedAt: now, endsAt: at(30), endedAt: at(18) }, at(40)) === 18, "ended after 18 minutes");
assert(viewMinutes({ startedAt: now, endsAt: at(30), endedAt: null }, at(10)) === null, "still live");
assert(viewMinutes({ startedAt: now, endsAt: at(30), endedAt: null }, at(45)) === 30, "never ended: it lasted until its end");
assert(viewMinutes({ startedAt: now, endsAt: at(30), endedAt: at(0.1) }, at(1)) === 1, "a glance is one minute, never 0");
assert(viewedLine(18) === "צוות Eve צפה בעסק למשך 18 דק׳, לקריאה בלבד. שום דבר לא שונה.", "the OwnerLog line");
assert(viewedLine(1).includes("דקה אחת") && viewedLine(null).includes("עכשיו"), "one minute, and a live view");
assert(minutesLeft(at(24).toISOString(), at(0)) === 24 && minutesLeft(at(23.2), at(0)) === 24, "minutes left round up");
assert(minutesLeft(at(-1), at(0)) === 0, "never below zero");

if (failures.length) {
  for (const f of failures) console.error(`FAIL: ${f}`);
  process.exit(1);
}
console.log("check:admin — ok");
