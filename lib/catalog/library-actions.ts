"use server";
// The library, in Postgres (library_items) — what a business keeps to use again on any item: a
// finish, a part's form, a drawn stone, a free shape (part shapes Plan 8, lib/catalog/library.ts).
// Using an entry COPIES its data into the row, so nothing here is ever read by an item, the build,
// the quote or the outputs.
//
// Same rules as every other action module: every export is a public POST endpoint, so every one
// starts with the caller's organisation and scopes every statement by it, and nothing trusts an id
// or a `data` it was handed. Reads are the whole business's (`currentOrg()`); writes are whoever may
// edit the catalog (`ROLE_CAPABILITIES[role].catalog`, ruling L9) and THROW for anyone else — an
// authorization failure is not something the person can fix. A bad name, data that cleans to
// nothing or a full library answer `{ error }`.
//
// Files (ruling L7): an entry keeps only URLs this business owns (`ownedFileUrl`), on save AND on
// read. Deleting an entry never deletes a file — the rows that used it name the same URL.
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentActor, currentOrg } from "@/lib/db/org";
import { libraryItems } from "@/lib/db/schema";
import { ownedFileUrl } from "@/lib/files/owned";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { cleanLibraryData, cleanLibraryName, LIBRARY_FULL, LIBRARY_MAX, mapLibraryFiles, type LibraryData, type LibraryItem } from "./library";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** The advisory-lock class of the library (the first key of the two-argument form). */
const LIBRARY_LOCK_CLASS = 8152;

const NO_NAME = "לפריט שמור צריך שם";
const NOT_STORABLE = "אי אפשר לשמור את זה בספרייה";

/** The organisation of someone who may change the library; throws for anyone else (crew). */
async function editorOrg(): Promise<string> {
  const { organizationId, role } = await currentActor();
  if (!ROLE_CAPABILITIES[role]?.catalog) throw new Error("only a member who edits the catalog may change the library");
  return organizationId;
}

/** The entry as it may be stored or returned: clean AND naming only this business's files; null when
 *  nothing is left. Cleaned again after the files are mapped — a finish that was only another
 *  business's photo is empty once the photo goes, and an empty entry is no entry (it would take a
 *  slot under LIBRARY_MAX and never be listed). */
function ownedData(raw: unknown, organizationId: string): LibraryData | null {
  const cleaned = cleanLibraryData(raw);
  return cleaned && cleanLibraryData(mapLibraryFiles(cleaned, (url) => ownedFileUrl(url, organizationId)));
}

/** The business's whole library, newest first. Each `data` is cleaned again on the way out: a row
 *  that no longer cleans (a kind this build does not know, a hand-edited jsonb) is left out. */
async function libraryOf(organizationId: string): Promise<LibraryItem[]> {
  const rows = await db()
    .select({ id: libraryItems.id, name: libraryItems.name, data: libraryItems.data, createdAt: libraryItems.createdAt })
    .from(libraryItems)
    .where(eq(libraryItems.organizationId, organizationId))
    .orderBy(desc(libraryItems.createdAt));
  const out: LibraryItem[] = [];
  for (const r of rows) {
    const data = ownedData(r.data, organizationId);
    if (!data) continue;
    // `data.kind` is the truth; the `kind` column is a copy of it for the index.
    out.push({ ...data, id: r.id, name: r.name, createdAt: r.createdAt.getTime() });
  }
  return out;
}

/** The library, every kind together — every member of the business reads it. */
export async function fetchLibrary(): Promise<LibraryItem[]> {
  return libraryOf(await currentOrg());
}

/** Save one entry under a name; the fresh list, or why it was not saved. */
export async function saveLibraryItem(input: { name: unknown; data: unknown }): Promise<LibraryItem[] | { error: string }> {
  const organizationId = await editorOrg();
  const name = cleanLibraryName(input?.name);
  if (!name) return { error: NO_NAME };
  const data = ownedData(input?.data, organizationId);
  if (!data) return { error: NOT_STORABLE };
  // Count and insert under one per-business advisory lock: two saves at once can no longer both
  // see 399 and both insert (released when the transaction ends). RELIES ON READ COMMITTED (the
  // default): the count takes its snapshot AFTER the lock — never open this at repeatable read.
  // Two-argument form: its own keyspace (LIBRARY_LOCK_CLASS), apart from any other advisory lock.
  const full = await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${LIBRARY_LOCK_CLASS}, hashtext(${organizationId}))`);
    const [{ n }] = await tx
      .select({ n: sql<number>`count(*)` })
      .from(libraryItems)
      .where(eq(libraryItems.organizationId, organizationId));
    if (Number(n) >= LIBRARY_MAX) return true;
    await tx.insert(libraryItems).values({ organizationId, kind: data.kind, name, data });
    return false;
  });
  if (full) return { error: LIBRARY_FULL };
  return libraryOf(organizationId);
}

/** A new name for one entry. An entry that is gone (deleted in another tab) answers with the fresh
 *  list, not an error. */
export async function renameLibraryItem(id: unknown, name: unknown): Promise<LibraryItem[] | { error: string }> {
  const organizationId = await editorOrg();
  if (!isId(id)) throw new Error("id must be a uuid");
  const clean = cleanLibraryName(name);
  if (!clean) return { error: NO_NAME };
  await db()
    .update(libraryItems)
    .set({ name: clean, updatedAt: new Date() })
    .where(and(eq(libraryItems.id, id), eq(libraryItems.organizationId, organizationId)));
  return libraryOf(organizationId);
}

/** Remove one entry. Never removes a file it names: the items that used it name the same URL (L7). */
export async function deleteLibraryItem(id: unknown): Promise<LibraryItem[]> {
  const organizationId = await editorOrg();
  if (!isId(id)) throw new Error("id must be a uuid");
  await db()
    .delete(libraryItems)
    .where(and(eq(libraryItems.id, id), eq(libraryItems.organizationId, organizationId)));
  return libraryOf(organizationId);
}
