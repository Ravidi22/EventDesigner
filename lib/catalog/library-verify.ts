// npm run db:verify:library — the library's actions against a real Postgres (part shapes Plan 8,
// lib/catalog/library-actions.ts): who in ONE business may change it, the limit, and the files an
// entry may name. The isolation test (npm run db:verify:isolation) only acts as OTHER businesses, so
// A's own crew needs this.
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:<port>/<db> npm run db:verify:library
//
// The host, port and database are whatever DATABASE_URL names — a throwaway local Postgres (the
// `local-postgres` skill), never the one in .env.local.
// Local databases only (lib/db/isolation/env.ts): it creates a business with an owner and a crew
// member, and deletes them at the end whatever happened.
import { refusal } from "@/lib/db/isolation/env";
import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "@/lib/db";
import { libraryItems, organizations, users } from "@/lib/db/schema";
import { actAsUserForScript } from "@/lib/auth/session";
import { buildKey } from "@/lib/files/keys";
import { deleteLibraryItem, fetchLibrary, renameLibraryItem, saveLibraryItem } from "./library-actions";
import { LIBRARY_FULL, LIBRARY_MAX, type LibraryItem } from "./library";

const TAG = "(בדיקת ספרייה)";

let failures = 0;
const check = (ok: boolean, what: string, detail = "") => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}${!ok && detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
};

/** The call's answer, or the error it threw. */
async function attempt<T>(run: () => Promise<T>): Promise<T | Error> {
  try {
    return await run();
  } catch (e) {
    return e instanceof Error ? e : new Error(String(e));
  }
}

const isList = (r: unknown): r is LibraryItem[] => Array.isArray(r);
/** Thrown by the role check itself, not by something on the way to it. */
const refusedByRole = (r: unknown) => r instanceof Error && r.message.includes("edits the catalog");
const show = (r: unknown) => (r instanceof Error ? `threw: ${r.message}` : JSON.stringify(r)?.slice(0, 200));

/** Removes this script's businesses and their people — an earlier run's too. Never throws. */
async function cleanup(): Promise<void> {
  try {
    const orgs = (await db().select({ id: organizations.id }).from(organizations).where(like(organizations.name, `%${TAG}%`))).map((o) => o.id);
    if (!orgs.length) return;
    await db().delete(libraryItems).where(inArray(libraryItems.organizationId, orgs));
    await db().delete(users).where(inArray(users.organizationId, orgs));
    await db().delete(organizations).where(inArray(organizations.id, orgs));
  } catch (e) {
    console.error("cleanup failed:", e);
  }
}

async function run(): Promise<void> {
  const stamp = Date.now();
  const org = randomUUID();
  const otherOrg = randomUUID();
  const owner = randomUUID();
  const crew = randomUUID();
  await db().insert(organizations).values({ id: org, name: `סטודיו ${TAG}`, kind: "studio" });
  const person = (id: string, who: string, role: "owner" | "crew") =>
    ({ id, organizationId: org, kind: "studio" as const, email: `library-${who}-${stamp}@example.test`, name: who, role, state: "active" as const });
  await db().insert(users).values([person(owner, "owner", "owner"), person(crew, "crew", "crew")]);

  const finish = (colour: string, url?: string) => ({
    kind: "finish",
    finish: { colour, ...(url ? { pattern: { kind: "image", url, tileMm: 300, rotationDeg: 0 } } : {}) },
  });

  // ── the owner saves one, so the crew has something to read and to try to change ──
  actAsUserForScript(owner);
  const first = await attempt(() => saveLibraryItem({ name: "  זהב מוברש  ", data: finish("#c9a227") }));
  check(isList(first) && first.length === 1 && first[0].name === "זהב מוברש" && first[0].kind === "finish", "the owner saves a finish (name trimmed)", show(first));
  const itemId = isList(first) ? first[0].id : randomUUID();

  // ── the crew reads, and every write THROWS (ruling L9, Review Focus 5) ──
  actAsUserForScript(crew);
  const crewRead = await attempt(() => fetchLibrary());
  check(isList(crewRead) && crewRead.some((i) => i.id === itemId), "the crew reads the library", show(crewRead));
  const crewSave = await attempt(() => saveLibraryItem({ name: "צוות", data: finish("#111111") }));
  check(refusedByRole(crewSave), "the crew's save throws", show(crewSave));
  const crewRename = await attempt(() => renameLibraryItem(itemId, "צוות"));
  check(refusedByRole(crewRename), "the crew's rename throws", show(crewRename));
  const crewDelete = await attempt(() => deleteLibraryItem(itemId));
  check(refusedByRole(crewDelete), "the crew's delete throws", show(crewDelete));
  const [still] = await db().select({ name: libraryItems.name }).from(libraryItems).where(eq(libraryItems.id, itemId));
  check(still?.name === "זהב מוברש", "the entry is as the owner left it", JSON.stringify(still));
  check((await db().select({ id: libraryItems.id }).from(libraryItems).where(eq(libraryItems.organizationId, org))).length === 1, "the crew added nothing");

  // ── the owner's own calls work; refusals the person can fix are { error } ──
  actAsUserForScript(owner);
  const noName = await attempt(() => saveLibraryItem({ name: "   ", data: finish("#111111") }));
  check(!isList(noName) && !(noName instanceof Error) && noName.error === "לפריט שמור צריך שם", "a save with no name answers { error }", show(noName));
  const nothing = await attempt(() => saveLibraryItem({ name: "ריק", data: { kind: "finish", finish: {} } }));
  check(!isList(nothing) && !(nothing instanceof Error) && nothing.error === "אי אפשר לשמור את זה בספרייה", "data that cleans to nothing answers { error }", show(nothing));

  // ── files: only this business's own (ruling L7, Review Focus 4) ──
  const foreignUrl = `https://eve.example.test/api/files/${buildKey(otherOrg, "product", "image/jpeg")}`;
  const ownUrl = `/api/files/${buildKey(org, "product", "image/jpeg")}`;
  const foreign = await attempt(() => saveLibraryItem({ name: "בד של אחרים", data: finish("#222222", foreignUrl) }));
  const foreignItem = isList(foreign) ? foreign.find((i) => i.name === "בד של אחרים") : undefined;
  check(foreignItem?.kind === "finish" && foreignItem.finish.colour === "#222222" && !foreignItem.finish.pattern, "another business's photo is dropped from the answer", show(foreign));
  const [foreignRow] = foreignItem ? await db().select({ data: libraryItems.data }).from(libraryItems).where(eq(libraryItems.id, foreignItem.id)) : [];
  check(!!foreignRow && !JSON.stringify(foreignRow.data).includes(otherOrg), "…and is not stored", JSON.stringify(foreignRow));
  const own = await attempt(() => saveLibraryItem({ name: "בד שלנו", data: finish("#333333", ownUrl) }));
  const ownItem = isList(own) ? own.find((i) => i.name === "בד שלנו") : undefined;
  check(ownItem?.kind === "finish" && ownItem.finish.pattern?.kind === "image" && ownItem.finish.pattern.url === ownUrl, "the business's own photo is kept", show(own));
  // A row written around the action (a hand-edited jsonb) is cleaned on READ as well.
  const planted = randomUUID();
  await db().insert(libraryItems).values({ id: planted, organizationId: org, kind: "finish", name: "שתול", data: finish("#444444", foreignUrl) as never });
  const plantedRead = await fetchLibrary();
  const plantedItem = plantedRead.find((i) => i.id === planted);
  check(plantedItem?.kind === "finish" && !plantedItem.finish.pattern, "a stored foreign photo is dropped on read", show(plantedItem));
  const junk = randomUUID();
  await db().insert(libraryItems).values({ id: junk, organizationId: org, kind: "finish", name: "זבל", data: { kind: "nope" } as never });
  check(!(await fetchLibrary()).some((i) => i.id === junk), "a row that cleans to nothing is left out of the list");
  // A finish that is ONLY another business's photo is nothing once the photo goes: refused on save,
  // left out on read — never an invisible row that takes a slot under the limit.
  const onlyForeign = { kind: "finish", finish: { pattern: { kind: "image", url: foreignUrl, tileMm: 300, rotationDeg: 0 } } };
  const rowsBefore = (await db().select({ id: libraryItems.id }).from(libraryItems).where(eq(libraryItems.organizationId, org))).length;
  const onlyPhoto = await attempt(() => saveLibraryItem({ name: "רק בד של אחרים", data: onlyForeign }));
  check(!isList(onlyPhoto) && !(onlyPhoto instanceof Error) && onlyPhoto.error === "אי אפשר לשמור את זה בספרייה", "a finish that is only another business's photo answers { error }", show(onlyPhoto));
  const rowsAfter = (await db().select({ id: libraryItems.id }).from(libraryItems).where(eq(libraryItems.organizationId, org))).length;
  check(rowsAfter === rowsBefore, "…and stores no row", `${rowsBefore} → ${rowsAfter}`);
  const plantedPhoto = randomUUID();
  await db().insert(libraryItems).values({ id: plantedPhoto, organizationId: org, kind: "finish", name: "שתול רק בד", data: onlyForeign as never });
  check(!(await fetchLibrary()).some((i) => i.id === plantedPhoto), "a stored finish that is only another business's photo is left out on read");
  await db().delete(libraryItems).where(inArray(libraryItems.id, [planted, junk, plantedPhoto]));

  // ── rename and delete: the owner's work, and a stale id answers the list (Review Focus 3) ──
  const renamed = await attempt(() => renameLibraryItem(itemId, "זהב ישן"));
  check(isList(renamed) && renamed.find((i) => i.id === itemId)?.name === "זהב ישן", "the owner renames", show(renamed));
  const badName = await attempt(() => renameLibraryItem(itemId, ""));
  check(!isList(badName) && !(badName instanceof Error) && badName.error === "לפריט שמור צריך שם", "a rename to nothing answers { error }", show(badName));
  const badId = await attempt(() => renameLibraryItem("not-a-uuid", "x"));
  check(badId instanceof Error, "a rename of a non-uuid throws", show(badId));
  const staleRename = await attempt(() => renameLibraryItem(randomUUID(), "x"));
  check(isList(staleRename) && staleRename.length === 3, "a rename of an unknown id answers the list", show(staleRename));
  const staleDelete = await attempt(() => deleteLibraryItem(randomUUID()));
  check(isList(staleDelete) && staleDelete.length === 3, "a delete of an unknown id answers the list", show(staleDelete));
  const deleted = await attempt(() => deleteLibraryItem(itemId));
  check(isList(deleted) && deleted.length === 2 && !deleted.some((i) => i.id === itemId), "the owner deletes", show(deleted));

  // ── the limit (Q6) ──
  const have = (await fetchLibrary()).length;
  await db()
    .insert(libraryItems)
    .values(Array.from({ length: LIBRARY_MAX - have }, (_, i) => ({ organizationId: org, kind: "finish" as const, name: `מילוי ${i}`, data: { kind: "finish" as const, finish: { colour: "#555555" } } })));
  check((await fetchLibrary()).length === LIBRARY_MAX, `the library holds ${LIBRARY_MAX}`);
  const full = await attempt(() => saveLibraryItem({ name: "אחד יותר מדי", data: finish("#666666") }));
  check(!isList(full) && !(full instanceof Error) && full.error === LIBRARY_FULL, "a save into a full library answers LIBRARY_FULL", show(full));
  check((await db().select({ id: libraryItems.id }).from(libraryItems).where(eq(libraryItems.organizationId, org))).length === LIBRARY_MAX, "…and adds nothing");

  // ── two saves at once at one below the limit: exactly one lands ──
  const [{ id: dropId }] = await db().select({ id: libraryItems.id }).from(libraryItems).where(eq(libraryItems.organizationId, org)).limit(1);
  await db().delete(libraryItems).where(eq(libraryItems.id, dropId));
  const both = await Promise.all([1, 2].map((n) => attempt(() => saveLibraryItem({ name: `מרוץ ${n}`, data: finish(n === 1 ? "#777777" : "#888888") }))));
  const landed = both.filter((r) => isList(r)).length;
  check(landed === 1 && both.filter((r) => !isList(r) && !(r instanceof Error) && r.error === LIBRARY_FULL).length === 1, "two saves at 399: one lands, one answers LIBRARY_FULL", show(both));
  check((await db().select({ id: libraryItems.id }).from(libraryItems).where(eq(libraryItems.organizationId, org))).length === LIBRARY_MAX, "…and the library holds exactly the limit");
}

async function main() {
  const why = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (why) {
    console.error(why);
    process.exit(2);
  }
  await cleanup();
  try {
    await run();
  } catch (e) {
    failures++;
    console.error("  FAIL the run stopped:", e);
  } finally {
    actAsUserForScript(null);
    await cleanup();
  }
  console.log(failures ? `\ndb:verify:library — ${failures} failed` : "\ndb:verify:library — ok");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
