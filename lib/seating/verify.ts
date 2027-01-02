// A guest list from all three sides, against a real LOCAL Postgres (EVE-213, spec §7):
//
//   npm run db:verify:seating
//
// A studio draws three tables, shares the event with an editor and a viewer, and is linked to a hall →
// the editor pastes a mixed Hebrew list and imports it whole → seats a category that half fits, and one
// party too many → the drawing's counts follow → the viewer, the crew, another studio, an unlinked hall
// and another event's guest are refused, and the crew gets counts with no name → the designer removes a
// table and its guests are without one → the lock refuses the client and not the studio → the linked hall
// reads → who the bell told, and that it named no guest → the export holds the list → the list is
// deleted, with a line in the log → the event is deleted and nothing is left.
//
// Builds THROWAWAY organisations and deletes them in a `finally`.
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { and, eq, inArray, sql } from "drizzle-orm";
import { exportData } from "@/lib/account/export";
import { actAsUserForScript } from "@/lib/auth/session";
import { fetchClientSketch, saveProposal, startProposal, submitProposal, withdrawProposal } from "@/lib/client-portal/actions";
import { db } from "@/lib/db";
import { auditLog, eventClients, eventLinks, events, eventSeating, guestGroups, guests, notifications, organizations, sketchProposals, users } from "@/lib/db/schema";
import { diffDocuments } from "@/lib/design-document/delta";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { deleteEvent, fetchEvent } from "@/lib/events/actions";
import { fetchSubmittedProposal } from "@/lib/proposals/actions";
import { saveDocument } from "@/lib/studio/actions";
import {
  addGroup,
  addGuest,
  applyGuestCount,
  clearGuestList,
  deleteGroup,
  deleteGuests,
  exportGuestsCsv,
  fetchHallMeals,
  fetchGuestList,
  fetchSeatedCounts,
  fetchSeating,
  fetchSeatingPlan,
  fetchSeatingStamp,
  importGuests,
  lockSeating,
  reorderGroups,
  saveGroup,
  saveGuest,
  seatGuests,
  sendSeating,
  splitGuest,
  unlockSeating,
} from "./actions";
import { importRows, previewRows, type PreviewRow } from "./import-plan";
import { parseGuestList } from "./parse";
import { mealsOf } from "./sheets";
import { people } from "./types";
import { seatedByUnit, seatingUnits, unitIndex } from "./units";
import { canEditSeating } from "./view";
import { withoutValues } from "./write";

const host = new URL(process.env.DATABASE_URL ?? "postgres://none").hostname;
if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
  console.error(`db:verify:seating builds and deletes businesses, so it runs on a LOCAL database only (this one is ${host}). See .claude/skills/local-postgres.`);
  process.exit(1);
}

let failures = 0;
function check(label: string, ok: boolean, detail: unknown = "") {
  if (ok) console.log(`  ok   ${label}`);
  else {
    failures++;
    console.error(`  FAIL ${label}${detail === "" ? "" : ` - ${JSON.stringify(detail)}`}`);
  }
}
const throws = async (run: () => Promise<unknown>): Promise<boolean> => {
  try {
    await run();
    return false;
  } catch {
    return true;
  }
};
function ok<T extends object>(r: T, what: string): Exclude<T, { error: string }> {
  if ("error" in r) throw new Error(`${what}: ${(r as { error: string }).error}`);
  return r as Exclude<T, { error: string }>;
}
const errorOf = (r: object): string => ("error" in r ? String((r as { error: unknown }).error) : "");

const PASTE = [
  "[28/12/2026, 10:15:03] רותי: *צד הכלה*",
  "*חברים מהעבודה*",
  "דני ורותי לוי (2)",
  "משפחת כהן - 5",
  "David Cohen x2",
  "אבי מזרחי 050-1234567",
  "*צד החתן*",
  "משפחה:",
  "סבתא רחל",
  "משפחת ביטון 4",
].join("\n");
const rowsOf = (rows: PreviewRow[]) => importRows(rows);

async function main() {
  const database = db();
  const stamp = Date.now();
  const id = () => crypto.randomUUID();
  const [studio, other, hall, hallB] = [id(), id(), id(), id()];
  const [owner, designer, crew, stranger, hallUser, hallBUser, editor, viewer] = [id(), id(), id(), id(), id(), id(), id(), id()];
  const [eventId, second, booking, bookingB] = [id(), id(), id(), id()];
  const mail = (who: string) => `verify-seating-${who}-${stamp}@example.test`;
  await database.insert(organizations).values([
    { id: studio, name: "סטודיו בדיקת הושבה", kind: "studio" },
    { id: other, name: "סטודיו אחר", kind: "studio" },
    { id: hall, name: "אולם בדיקת הושבה", kind: "venue" },
    { id: hallB, name: "אולם אחר", kind: "venue" },
  ]);
  const person = (uid: string, org: string, who: string, role: "owner" | "designer" | "crew") => ({ id: uid, organizationId: org, kind: "studio" as const, email: mail(who), name: who, role, state: "active" as const });
  await database.insert(users).values([person(owner, studio, "owner", "owner"), person(designer, studio, "designer", "designer"), person(crew, studio, "crew", "crew"), person(stranger, other, "stranger", "owner"), person(hallUser, hall, "hall", "owner"), person(hallBUser, hallB, "hall-b", "owner")]);
  await database.insert(users).values([editor, viewer].map((uid, i) => ({ id: uid, kind: "client" as const, email: mail(i ? "viewer" : "editor"), name: i ? "צופה" : "עורכת", state: "active" as const })) as never);

  try {
    const base = { eventDate: "2027-06-01", guests: 120 };
    await database.insert(events).values([
      { id: eventId, organizationId: studio, clientName: "מיכל ודניאל", ...base },
      { id: second, organizationId: studio, clientName: "אירוע שני", ...base },
      { id: booking, organizationId: hall, clientName: "ערב באולם", ...base },
      { id: bookingB, organizationId: hallB, clientName: "ערב באולם אחר", ...base },
    ] as never);
    await database.insert(eventClients).values([
      { eventId, userId: editor, role: "editor" },
      { eventId, userId: viewer, role: "viewer" },
    ] as never);
    actAsUserForScript(owner);
    const table = (tid: string, number: number, extra = {}) => ({ id: tid, type: "שולחן", number, position: { x: number * 3000, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10, seated: 3, ...extra });
    const drawing = { calibration: { mmPerUnit: 1 }, tables: [table("t1", 1), table("t2", 2, { groupId: "g" }), table("t3", 3, { groupId: "g" })], groups: [{ id: "g", number: 2 }], placements: [] } as unknown as DesignDocumentContent;
    await saveDocument(eventId, drawing);
    await saveDocument(second, drawing);

    // ── the client pastes ──
    actAsUserForScript(editor);
    check("an event starts with no list", (await fetchSeating(eventId)).list.guests.length === 0);
    const parsed = parseGuestList(PASTE);
    const done = ok(await importGuests(eventId, rowsOf(previewRows(parsed.rows, []))), "import");
    const list = await fetchGuestList(eventId);
    check("the whole paste is on the list", done.added === 6 && list.guests.length === 6 && people(list.guests) === 15, { done, people: people(list.guests), rows: parsed.rows });
    check("its sides and categories with it", JSON.stringify([list.sideLabels, list.groups.map((g) => [g.name, g.side])]) === JSON.stringify([["צד הכלה", "צד החתן"], [["חברים מהעבודה", 1], ["משפחה", 2]]]), [list.sideLabels, list.groups]);
    check("a phone beside a name is the guest's phone", list.guests.find((g) => g.name === "אבי מזרחי")?.phone === "050-1234567" && list.guests.filter((g) => g.phone).length === 1, list.guests.map((g) => [g.name, g.phone]));
    const again = previewRows(parseGuestList(PASTE).rows, list.guests);
    check("the same paste again adds nobody", again.every((r) => r.act === "skip"));
    const taken = ok(await importGuests(eventId, rowsOf(previewRows(parseGuestList("סבתא רחל (2)").rows, list.guests).map((r) => ({ ...r, act: "update" as const })))), "update");
    check("…and an update takes the count, keeping the category", taken.added === 0 && taken.updated === 1 && (await fetchGuestList(eventId)).guests.some((g) => g.name === "סבתא רחל" && g.count === 2 && !!g.groupId));
    const bad = await importGuests(eventId, [{ name: "טוב", count: 1, group: null, side: null, meal: null, note: "", update: null }, { name: "רע", count: 99, group: null, side: null, meal: null, note: "", update: null }]);
    // ── the same list, twice: a retry, and two people side by side ──
    const sent = importRows(previewRows([{ id: id(), name: "אורי גל", count: 2, counted: true, group: null, side: null, meal: null, note: "טל׳ 050-1234567", phone: "", line: 1 }], []));
    const first = ok(await importGuests(eventId, sent), "import a line");
    const retry = ok(await importGuests(eventId, sent), "…again, its answer lost");
    const twin = ok(await importGuests(eventId, sent.map((r) => ({ ...r, id: id(), name: "אורי  גל" }))), "…and from another phone");
    check("an import sent twice, or by two people, lands once", first.added === 1 && retry.added === 0 && retry.already === 1 && twin.added === 0 && twin.already === 1 && first.skipped.length === 0 && retry.skipped[0] === sent[0].id && twin.skipped.length === 1 && (await fetchGuestList(eventId)).guests.length === 7, { first, retry, twin });
    const uri = (await fetchGuestList(eventId)).guests.find((g) => g.name === "אורי גל")!;
    check("a note keeps no phone", uri.note === "");
    check("a phone that is none is refused, and one typed plainly is kept in one form", !!errorOf(await saveGuest(eventId, uri.id, { phone: "12" })) && (ok(await saveGuest(eventId, uri.id, { phone: "0521112233" }), "a phone"), (await fetchGuestList(eventId)).guests.find((g) => g.id === uri.id)?.phone === "052-1112233"));
    ok(await importGuests(eventId, [{ ...sent[0], id: id(), again: true }]), "another of the same name, asked for");
    const both = (await fetchGuestList(eventId)).guests.filter((g) => g.name === "אורי גל");
    check("…and one the person asked for is added", both.length === 2);
    // An update whose line says no number and stands under a heading changes neither.
    ok(await importGuests(eventId, importRows(previewRows(parseGuestList("חדשה:\nסבתא רחל\nדני ורותי לוי").rows.map((r) => ({ ...r, choice: "update" as const })), (await fetchGuestList(eventId)).guests))), "a bare update");
    const same = await fetchGuestList(eventId);
    check("an update without a number keeps the count, and a heading does not move the party", same.guests.find((g) => g.name === "סבתא רחל")?.count === 2 && !same.groups.some((g) => g.name === "חדשה"));

    // Updates go as one statement: every party takes its own line's facts, and what a line does not say stays.
    const line = { group: null, side: null, meal: null, note: "" };
    const [rachel, dani] = ["סבתא רחל", "דני ורותי לוי"].map((name) => same.guests.find((g) => g.name === name)!);
    const mixed = ok(await importGuests(eventId, [{ ...line, name: rachel.name, count: 4, note: "ליד הדלת", update: rachel.id }, { ...line, name: dani.name, count: null, meal: "vegan", update: dani.id }, { ...line, name: rachel.name, count: null, meal: "other", update: rachel.id }]), "three lines, two parties");
    const facts = (await fetchGuestList(eventId)).guests;
    const [rachelNow, daniNow] = [rachel, dani].map((g) => facts.find((x) => x.id === g.id)!);
    check("many updates each reach their own party, and two lines for one party are both kept", mixed.updated === 2 && rachelNow.count === 4 && rachelNow.note === "ליד הדלת" && rachelNow.meal === "other" && rachelNow.groupId === rachel.groupId && daniNow.count === dani.count && daniNow.meal === "vegan" && daniNow.note === dani.note && facts.length === same.guests.length, [mixed, rachelNow, daniNow]);
    check("one that is gone refuses them all", !!errorOf(await importGuests(eventId, [{ ...line, name: rachel.name, count: 9, update: rachel.id }, { ...line, name: "איננו", count: 1, update: id() }])) && (await fetchGuestList(eventId)).guests.find((g) => g.id === rachel.id)?.count === 4);
    ok(await saveGuest(eventId, rachel.id, { count: rachel.count, note: rachel.note, meal: rachel.meal }), "put back");
    ok(await saveGuest(eventId, dani.id, { meal: dani.meal }), "put back");
    const crowd = Array.from({ length: 101 }, (_, i) => ({ ...line, name: `אורח ${i}`, count: 1, group: `קבוצה ${i}`, update: null }));
    check("more categories than an event may have are refused, and none is made", errorOf(await importGuests(eventId, crowd)).includes("100") && (await fetchGuestList(eventId)).groups.length === same.groups.length);

    // ── two screens on one party, and one that was deleted ──
    ok(await saveGuest(eventId, uri.id, { count: 5 }), "the count from one screen");
    ok(await saveGuest(eventId, uri.id, { note: "ליד הבמה" }), "the note from another");
    const merged = (await fetchGuestList(eventId)).guests.find((g) => g.id === uri.id);
    check("two corrections of one party are both kept", merged?.count === 5 && merged.note === "ליד הבמה");
    ok(await deleteGuests(eventId, both.map((g) => g.id)), "delete them");
    check("an edit does not bring a deleted party back", errorOf(await saveGuest(eventId, uri.id, { count: 3 })) === "הרשומה כבר לא קיימת" && errorOf(await saveGroup(eventId, id(), { name: "רוח" })) === "הקבוצה כבר לא קיימת" && (await fetchGuestList(eventId)).guests.length === 6);
    const leak = await database.insert(guests).values({ organizationId: studio, eventId, name: "שם סודי", count: 99 }).then(() => null, (e: unknown) => e);
    const told = withoutValues(leak);
    check("a failed write says its code and no name", String(leak).includes("שם סודי") && told instanceof Error && told.message.includes("23514") && !`${told.message}${told.stack}${String(told.cause ?? "")}`.includes("סודי"));

    check("an import with one bad line writes none of it", !!errorOf(bad) && (await fetchGuestList(eventId)).guests.length === 6);

    // ── seating ──
    const work = list.groups[0];
    const family = list.groups[1];
    const of = async (gid: string) => (await fetchGuestList(eventId)).guests.filter((g) => g.groupId === gid);
    const lone = id();
    ok(await addGuest(eventId, { id: lone, name: "משפחת אלון", count: 3, groupId: family.id }), "add");
    ok(await addGuest(eventId, { id: lone, name: "משפחת אלון", count: 3, groupId: family.id }), "the same add, sent again");
    ok(await seatGuests(eventId, [lone], "t1"), "seat");
    const some = ok(await seatGuests(eventId, (await of(work.id)).map((g) => g.id), "t1"), "seat a category");
    check("a category that does not fit seats who fits, in list order, and says who is left", some.seated.length === 2 && some.left.length === 2, some);
    const counts = await fetchSeatedCounts(eventId);
    check("the table holds the sum of its parties", counts.byRef.t1 === 10 && counts.people === 19, counts);
    const units = unitIndex(seatingUnits(drawing, () => null));
    ok(await seatGuests(eventId, [(await of(family.id))[0].id], "t3"), "seat at a block");
    check("a party at a block sits at its first table's reference", (await fetchSeatedCounts(eventId)).byRef.t2 === 2 && seatedByUnit((await fetchGuestList(eventId)).guests, units).get("g") === 2);
    ok(await seatGuests(eventId, some.left.slice(0, 1), "t1"), "one party over");
    check("one party is let in over the seats", ((await fetchSeatedCounts(eventId)).byRef.t1 ?? 0) > 10);
    check("a table that is not in the drawing is refused", !!errorOf(await seatGuests(eventId, [lone], "nowhere")));
    const half = id();
    ok(await splitGuest(eventId, lone, 1, half), "split");
    const parts = (await fetchGuestList(eventId)).guests.filter((g) => g.id === lone || g.id === half);
    check("a split keeps the people and leaves the new line without a table", people(parts) === 3 && parts.find((g) => g.id === half)?.seatAt === null && parts.find((g) => g.id === lone)?.seatAt === "t1");
    check("a name is one category's", !!errorOf(await addGroup(eventId, { id: id(), name: " חברים  מהעבודה ", side: null })));
    ok(await reorderGroups(eventId, [family.id]), "reorder");
    check("categories keep the order they are given", (await fetchGuestList(eventId)).groups[0].id === family.id);
    ok(await deleteGroup(eventId, family.id), "delete a category");
    check("a category goes and its parties stay", (await fetchGuestList(eventId)).guests.filter((g) => !g.groupId).length === 4);
    const plan = await fetchSeatingPlan(eventId);
    check("the plan is the designer's own, with no price", plan?.content.tables.length === 3 && !/unitPrice":[1-9]|"cost[A-Z]/.test(JSON.stringify(plan)));

    // ── a client's proposal does not type over the list ──
    const draft = ok(await startProposal(eventId), "proposal");
    const typed = { ...draft.content, tables: draft.content.tables.map((t) => (t.id === "t1" ? { ...t, seated: 9, seats: 12 } : t)) };
    ok(await saveProposal(eventId, typed, draft.revision), "save proposal");
    const kept = (await fetchClientSketch(eventId)).proposal!;
    check("a proposal keeps its other changes and drops the typed occupancy", kept.content.tables[0].seats === 12 && kept.content.tables[0].seated === 3 && diffDocuments(kept.base, kept.content).length === 1, kept.content.tables[0]);
    // …nor by a draft that was stored before there was a list, through the other doors.
    const store = (more: Partial<typeof sketchProposals.$inferInsert> = {}) => database.update(sketchProposals).set({ content: typed, ...more }).where(eq(sketchProposals.eventId, eventId));
    const t1Of = (d: DesignDocumentContent | undefined) => [d?.tables[0].seated, d?.tables[0].seats].join();
    await store();
    const sentTyped = await submitProposal(eventId, "", kept.revision);
    const cleaned = (await fetchClientSketch(eventId)).proposal!;
    check("sending one takes the number out, says so and sends nothing", !!errorOf(sentTyped) && cleaned.status === "draft" && t1Of(cleaned.content) === "3,12", [sentTyped, cleaned.content.tables[0]]);
    await store({ baseUpdatedAt: new Date(0) });
    const rebased = (await fetchClientSketch(eventId)).proposal!;
    check("one carried onto a newer drawing loses it", rebased.revision > cleaned.revision && t1Of(rebased.content) === "3,12", rebased.content.tables[0]);
    ok(await submitProposal(eventId, "", rebased.revision), "send the proposal");
    await store();
    actAsUserForScript(designer);
    const reviewed = await fetchSubmittedProposal(eventId);
    check("the studio reviews one without it", t1Of(reviewed?.content) === "3,12" && reviewed?.trimmed === true, reviewed?.content.tables[0]);
    actAsUserForScript(editor);
    ok(await withdrawProposal(eventId), "take it back");

    // ── who may not ──
    // A phone is for whoever invites: the studio's makers and the client who edits. Everyone else reads none.
    const noPhone = async () => {
      // The ids are left out of the look: one is random, and ten digits in a row turn up in some.
      const none = (list: Awaited<ReturnType<typeof fetchGuestList>>) => !/\d{3}-?\d{7}/.test(JSON.stringify(list, (key, v) => (key === "id" || key.endsWith("Id") ? undefined : v)));
      const v = await fetchSeating(eventId);
      return !v.phones && none(v.list) && none(await fetchGuestList(eventId));
    };
    actAsUserForScript(editor);
    check("a client who edits reads the phones", !(await noPhone()));
    actAsUserForScript(designer);
    check("…and a designer", !(await noPhone()) && (await exportGuestsCsv(eventId)).includes("050-1234567"));
    actAsUserForScript(viewer);
    check("a viewer reads no phone, on the screen or in the sheet", (await noPhone()) && !/1234567|טלפון/.test(await exportGuestsCsv(eventId)));
    check("a viewer reads and cannot write", !canEditSeating(await fetchSeating(eventId)) && (await throws(() => seatGuests(eventId, [lone], null))) && (await throws(() => clearGuestList(eventId, 19))));
    actAsUserForScript(crew);
    const bare = await fetchSeatedCounts(eventId);
    check("crew gets counts, and no name", bare.people === 19 && !/לוי|כהן|אלון/.test(JSON.stringify(bare)));
    check("…and is refused the list, the sheet and every write", (await throws(() => fetchSeating(eventId))) && (await throws(() => fetchGuestList(eventId))) && (await throws(() => exportGuestsCsv(eventId))) && (await throws(() => deleteGuests(eventId, [lone]))) && (await throws(() => lockSeating(eventId))));
    for (const [who, uid] of [["another studio", stranger], ["a hall with no link", hallUser]] as const) {
      actAsUserForScript(uid);
      check(`${who} is refused`, (await throws(() => fetchSeating(eventId))) && (await throws(() => fetchSeatedCounts(eventId))) && (await fetchSeatingStamp(eventId)) === null && (await throws(() => seatGuests(eventId, [lone], null))) && (await throws(() => clearGuestList(eventId, 19))));
    }
    actAsUserForScript(designer);
    check("a guest of one event is not reached through another", !!errorOf(await seatGuests(second, [lone], "t1")) && (await throws(() => addGuest(second, { id: lone, name: "זר", count: 1, groupId: null }))) && !!errorOf(await saveGuest(second, lone, { name: "זר" })) && !!errorOf(await addGuest(second, { id: id(), name: "זר", count: 1, groupId: work.id })));
    check("…and that event still has no list", (await fetchSeatedCounts(second)).parties === 0 && (await fetchGuestList(eventId)).guests.some((g) => g.id === lone && g.name === "משפחת אלון"));

    // ── the designer removes a table ──
    await saveDocument(eventId, { ...drawing, tables: drawing.tables.slice(1) } as DesignDocumentContent);
    const after = await fetchGuestList(eventId);
    const now = unitIndex(seatingUnits({ ...drawing, tables: drawing.tables.slice(1) } as DesignDocumentContent, () => null));
    check("the guests of a removed table keep pointing at it, and count as without one", after.guests.some((g) => g.seatAt === "t1") && [...seatedByUnit(after.guests, now).values()].reduce((a, b) => a + b, 0) === 2);

    // ── the lock ──
    ok(await lockSeating(eventId), "lock");
    actAsUserForScript(editor);
    check("a locked list refuses the client, in words", errorOf(await seatGuests(eventId, [lone], null)).includes("ננעלה") && errorOf(await clearGuestList(eventId, 19)).includes("ננעלה") && !canEditSeating(await fetchSeating(eventId)));
    check("a client cannot unlock", await throws(() => unlockSeating(eventId)));
    actAsUserForScript(designer);
    check("…and not the studio", !errorOf(await seatGuests(eventId, [lone], null)));
    check("a locked list is not sent", errorOf(await sendSeating(eventId)).includes("ננעלה"));
    ok(await unlockSeating(eventId), "unlock");

    // ── the count ──
    ok(await applyGuestCount(eventId), "apply the count");
    check("the event's count is the list's when asked", (await fetchEvent(eventId))?.guests === 19);

    // ── the hall ──
    await database.insert(eventLinks).values({ venueEventId: booking, venueOrgId: hall, studioOrgId: studio, studioEventId: eventId, invitedEmail: mail("owner"), state: "active", acceptedAt: new Date() });
    actAsUserForScript(hallUser);
    const seen = await fetchSeating(eventId);
    check("the linked hall reads the list and changes nothing", seen.side === "venue" && seen.list.guests.length === 8 && !canEditSeating(seen) && !seen.canManage && (await throws(() => seatGuests(eventId, [lone], null))) && (await throws(() => lockSeating(eventId))));
    check("…without a phone", (await noPhone()) && !/1234567|טלפון/.test(await exportGuestsCsv(eventId)));
    const meals = await fetchHallMeals(booking);
    check("…and its booking is told the meals: portions by kind, and no name", !!meals && JSON.stringify(meals) === JSON.stringify(mealsOf(seen.list.guests)) && Object.values(meals).every((n) => typeof n === "number"));
    actAsUserForScript(hallBUser);
    check("another hall does not", (await throws(() => fetchSeating(eventId))) && (await fetchHallMeals(booking)) === null);
    actAsUserForScript(designer);
    check("a linked event's count is the hall's", !!errorOf(await applyGuestCount(eventId)));

    // ── the bell ──
    actAsUserForScript(editor);
    // The hall's notice alone fails: the sender hears of it, and the next press tells the hall.
    await database.execute(sql.raw(`create function seating_no_ready() returns trigger language plpgsql as $$ begin if new.kind = 'seating.ready' then raise exception 'refused by db:verify:seating'; end if; return new; end $$`));
    await database.execute(sql.raw("create trigger seating_no_ready before insert on notifications for each row execute function seating_no_ready()"));
    const sentOnce = ok(await sendSeating(eventId), "send");
    await database.execute(sql.raw("drop trigger seating_no_ready on notifications"));
    await database.execute(sql.raw("drop function seating_no_ready()"));
    const sentTwice = ok(await sendSeating(eventId), "…and again, at once");
    const sentAgain = ok(await sendSeating(eventId), "…and once more");
    check("the second send says the studio was not told again", sentOnce.told === true && sentTwice.told === false);
    check("a hall that was not told is said, told by the next send, and then left alone", sentOnce.hall === "failed" && sentTwice.hall === "told" && sentAgain.hall === "lately", [sentOnce.hall, sentTwice.hall, sentAgain.hall]);
    const rung = await database.select().from(notifications).where(inArray(notifications.organizationId, [studio, hall]));
    const to = (kind: string) => rung.filter((n) => n.kind === kind).map((n) => n.userId).sort();
    check("an import and a send ring for the owner and the designer, never the crew, and a second send at once rings nobody", [[...new Set(to("seating.imported"))], to("seating.sent")].every((l) => JSON.stringify(l) === JSON.stringify([owner, designer].sort())), rung.map((n) => [n.kind, n.userId]));
    check("the hall's bell names its own booking", rung.some((n) => n.kind === "seating.ready" && n.userId === hallUser && n.eventId === booking));
    check("the lock rings for the event's clients", JSON.stringify(to("seating.locked")) === JSON.stringify([editor, viewer].sort()));
    check("no notification names a guest", !/לוי|כהן|אלון|ביטון|רחל/.test(JSON.stringify(rung.map((n) => n.payload))));

    // ── leaving ──
    const csv = await exportGuestsCsv(eventId);
    check("the sheet opens in Excel with every party", csv.startsWith("\uFEFFשם,כמות") && csv.trim().split("\r\n").length === 9, csv);
    const exported = JSON.stringify(await exportData(studio));
    check("the business's export holds the list", exported.includes("משפחת אלון") && exported.includes("חברים מהעבודה"));
    const before = (await fetchGuestList(eventId)).revision;
    check("a clear with the wrong number is refused", !!errorOf(await clearGuestList(eventId, 5)));
    actAsUserForScript(owner);
    ok(await lockSeating(eventId), "lock before the clear");
    ok(await clearGuestList(eventId, 19), "clear");
    actAsUserForScript(editor);
    const left = async () => (await Promise.all([database.select().from(guests).where(eq(guests.organizationId, studio)), database.select().from(guestGroups).where(eq(guestGroups.organizationId, studio)), database.select().from(eventSeating).where(and(eq(eventSeating.organizationId, studio), eq(eventSeating.eventId, eventId)))])).reduce((n, r) => n + r.length, 0);
    const bareList = await fetchGuestList(eventId);
    check("nothing of the list is left, its sides and its lock included", (await left()) === 1 && bareList.guests.length === 0 && bareList.groups.length === 0 && bareList.sideLabels.length === 0 && bareList.lockedAt === null, bareList);
    check("…but its revision only rises, so an open screen lets go of the names", bareList.revision > before, [before, bareList.revision]);
    const log = await database.select().from(auditLog).where(and(eq(auditLog.organizationId, studio), eq(auditLog.action, "seating.cleared")));
    check("…and the log says how many, by whom, and names no guest", log.length === 1 && log[0].summary.includes("19") && log[0].actorUserId === owner && !/לוי|כהן|אלון/.test(JSON.stringify(log[0])));
    ok(await importGuests(eventId, rowsOf(previewRows(parsed.rows, []))), "import again");
    actAsUserForScript(owner);
    await database.delete(eventLinks).where(eq(eventLinks.venueEventId, booking));
    ok(await deleteEvent(eventId), "delete the event");
    check("a deleted event takes its guests with it", (await left()) === 0);
  } finally {
    actAsUserForScript(null);
    const orgs = [studio, other, hall, hallB];
    await database.delete(eventLinks).where(inArray(eventLinks.venueOrgId, orgs));
    await database.delete(auditLog).where(inArray(auditLog.organizationId, orgs));
    await database.delete(events).where(inArray(events.organizationId, orgs));
    await database.delete(users).where(inArray(users.organizationId, orgs));
    await database.delete(users).where(inArray(users.id, [editor, viewer]));
    await database.delete(organizations).where(inArray(organizations.id, orgs));
  }
  console.log(failures ? `\n${failures} failures` : "\nseating verified");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
