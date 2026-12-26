// Throwing a stored file away, and only once nothing names it (EVE-198).
//
// A file is not one row's own. "שכפול" copies a product with its photograph's URL and every shade's,
// the gallery's slot photo becomes its product's photo too (app/(app)/gallery/presentation-builder.tsx),
// and then two rows name ONE object. The clean-up every re-upload needs (removeReplacedFile: without
// it the bill grows on its own) deleted the object a save replaced without asking who else showed
// it, so replacing the original's photo took the copy's with it, and the copy kept a URL to nothing.
//
// So a delete asks first, in ONE query, whether any row of THIS business still names the key
// (`fileStillNamed`): a product (its photo, or anywhere in its look: a texture, a pattern), a shade,
// a gallery photo, a library entry, and every other column that holds an upload (the letterhead,
// a venue's logo, a sketch's photo, a billing entity's logo, a dish, and the letterhead an issued
// document froze at issue, its logo among it). Only a key nothing names is deleted. Anything else
// KEEPS the file: a row that names it, a query that failed, a lock that would not come, an
// operator's read-only view. A leaked file costs cents; a deleted one still in use is a broken photo
// on a client's quote. Another business's row never counts: every key starts with its own business
// (./keys.ts), and the query is scoped by it. One exception, a venue: its logo may be a guest
// manager's file on the owner's row (setVenueLogo), so a venue is matched by the key alone.
//
// THE RACE. A copy saved at the moment the original's photo is replaced is in a transaction the
// check cannot see yet (READ COMMITTED), so the check would answer "nothing names it" and the copy
// would then commit a URL to a deleted object. Closed by one advisory lock per business, two modes:
//   - every write that can name a file that ALREADY exists (a product's save or import, a gallery
//     photo's) takes it SHARED first thing in its transaction (`holdFiles`), so saves never wait for
//     each other;
//   - the delete takes it EXCLUSIVE around the check AND the delete (`removeUnnamedFile`): it waits
//     for every such write in flight to commit, then reads on a snapshot taken after the lock, and
//     no new one can commit until the object is gone.
// A write naming a file it just uploaded needs no lock (attach_photo, a fresh key no row can name).
//
// THE STALE LIST. A copy made from a list read BEFORE the delete and saved after it (another tab,
// another member of the studio) names a key that is already gone, and no lock can see that: the
// delete ended before the copy's transaction began. So the catalog's save asks the STORE, under the
// shared lock, whether each key the row names for the first time is still there (`goneFiles`): a
// delete either ended before the lock came, and the store says so, or waits for the save to commit
// and then sees its row. A key that is gone is left out of the row (lib/catalog/product-write.ts).
//
// NOT READ: an event's drawing, a saved sketch and a client's proposal (design_documents,
// sketch_templates.content, sketch_proposals). They name only a cloth's or a rug's picture, which no
// path deletes (a look's pictures are never removed on replace), and reading every version of every
// drawing on each delete would hold the lock for as long as that takes. An issued quote names its
// photos by id (QuoteLayout.photos: a gallery photo's or a product's), read live, never by URL; a
// closure's issuer (organization_closures) is written by the erase, which ends the business.
//
// ⚠ SERVER ONLY. Not a "use server" module: it exports helpers, not endpoints. The lock and the query
// trust the organisation they are handed, so a caller passes the session's, never a request's.
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Database } from "@/lib/audit/write";
import {
  billingDocuments,
  galleryImages,
  legalEntities,
  libraryItems,
  menuDishes,
  products,
  productVariants,
  sketchTemplates,
  studioSettings,
  venues,
} from "@/lib/db/schema";
import { fileDriver } from "./driver";
import { orgOfKey } from "./keys";
import { replacedKey } from "./owned";

/** The advisory-lock class of a business's stored files (the first key of the two-argument form;
 *  the library's is 8152, lib/catalog/library-actions.ts). */
const FILES_LOCK_CLASS = 8153;

/** How long the delete itself may take while it holds the lock: every catalog save of the business
 *  waits behind it. A store slower than this leaves the file (and the save goes on). */
const REMOVE_DEADLINE_MS = 10_000;

/** How long a save waits for the store to say whether a key is still there (`goneFiles`): it asks
 *  inside its transaction, under the shared lock. A store slower than this counts the file as there. */
const LOOKUP_DEADLINE_MS = 5_000;

/**
 * Take the business's files lock SHARED, for the rest of `tx`. First thing in a transaction that can
 * write a URL to a file that already exists, so a delete of that file waits for it to commit and then
 * sees its row (see the note at the top). Shared holders never wait for each other.
 *
 * RELIES ON READ COMMITTED (the default): never call it in a transaction opened at repeatable read.
 */
export async function holdFiles(tx: Database, organizationId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock_shared(${FILES_LOCK_CLASS}, hashtext(${organizationId}))`);
}

/** Whether any row of this business still names `key`, in one query. Substring, not equality: a row
 *  holds a URL around the key (a relative path, or a public base that may have moved, ./rebase.ts),
 *  and a look holds it deep in its jsonb. `strpos`, never LIKE: a key holds no wildcard, but a
 *  pattern built from data is one to avoid. A false "named" only keeps a file. */
export async function fileStillNamed(tx: Database, organizationId: string, key: string): Promise<boolean> {
  const has = (column: unknown) => sql`strpos(${column}, ${key}) > 0`;
  const [row] = await tx.execute<{ named: boolean }>(sql`select (
    exists (select 1 from ${products} where ${products.organizationId} = ${organizationId} and (${has(products.imageUrl)} or ${has(sql`${products.appearance}::text`)}))
    or exists (select 1 from ${productVariants} where ${productVariants.organizationId} = ${organizationId} and ${has(productVariants.imageUrl)})
    or exists (select 1 from ${galleryImages} where ${galleryImages.organizationId} = ${organizationId} and ${has(galleryImages.imageUrl)})
    or exists (select 1 from ${libraryItems} where ${libraryItems.organizationId} = ${organizationId} and ${has(sql`${libraryItems.data}::text`)})
    or exists (select 1 from ${studioSettings} where ${studioSettings.organizationId} = ${organizationId} and (${has(studioSettings.logoUrl)} or ${has(studioSettings.signatureUrl)}))
    or exists (select 1 from ${venues} where ${has(venues.logoUrl)})
    or exists (select 1 from ${sketchTemplates} where ${sketchTemplates.organizationId} = ${organizationId} and ${has(sketchTemplates.photoUrl)})
    or exists (select 1 from ${legalEntities} where ${legalEntities.organizationId} = ${organizationId} and ${has(legalEntities.logoUrl)})
    or exists (select 1 from ${menuDishes} where ${menuDishes.organizationId} = ${organizationId} and ${has(menuDishes.imageUrl)})
    or exists (select 1 from ${billingDocuments} where ${billingDocuments.organizationId} = ${organizationId} and ${has(sql`${billingDocuments.issuer}::text`)})
  ) as named`);
  return row?.named !== false;
}

/**
 * Which of `keys` the store no longer holds, asked of the store itself (see THE STALE LIST at the
 * top). Only under `holdFiles`, inside the transaction that will write the row naming them: a delete
 * then either ended before the lock came, and the store says the key is gone, or waits for that
 * write to commit and sees it. Every key is asked at once.
 *
 * A key is gone only when the store SAYS it is: a lookup that fails or takes longer than
 * LOOKUP_DEADLINE_MS counts the file as there, as every other doubt in this module keeps a file.
 */
export async function goneFiles(keys: readonly string[]): Promise<Set<string>> {
  const driver = fileDriver();
  const answers = await Promise.all(
    [...new Set(keys)].map(async (key) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<true>((resolve) => {
        timer = setTimeout(() => resolve(true), LOOKUP_DEADLINE_MS);
      });
      try {
        return { key, there: await Promise.race([driver.exists(key), deadline]) };
      } catch {
        return { key, there: true };
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  return new Set(answers.filter((a) => !a.there).map((a) => a.key));
}

/**
 * Delete the stored object `key` if, and only if, no row of `organizationId` names it. Answers
 * whether it was deleted. Never throws: whatever goes wrong keeps the file (see the note at the top).
 *
 * ⚠ Never from inside a transaction that holds the files lock SHARED (`holdFiles`): this one waits
 * for every shared holder to end, its own caller's too. Call it AFTER the write has committed.
 */
export async function removeUnnamedFile(key: string, organizationId: string): Promise<boolean> {
  // Only this business's own files: the prefix is the tenant boundary.
  if (orgOfKey(key) !== organizationId) return false;
  try {
    return await db().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${FILES_LOCK_CLASS}, hashtext(${organizationId}))`);
      if (await fileStillNamed(tx, organizationId, key)) return false;
      // Still under the lock: no write can name the key between the answer above and the delete.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("the store did not answer")), REMOVE_DEADLINE_MS);
      });
      try {
        await Promise.race([fileDriver().remove(key), deadline]);
      } finally {
        clearTimeout(timer);
      }
      return true;
    });
  } catch {
    // Kept: an orphan at worst.
    return false;
  }
}

/**
 * Delete the object a replaced URL used to name, unless another row still shows it.
 *
 * Without this every re-upload leaves an object nothing references, on a bill nobody is watching, and
 * storage is the one cost in this architecture that grows on its own. With it alone (before EVE-198),
 * a duplicate's photo went with its original's.
 *
 * BEST EFFORT, on purpose. The row already points at the new file, which is the part that matters. A
 * failed delete leaves one orphan; throwing here would report a save that plainly succeeded as having
 * failed.
 *
 * ⚠ Call it AFTER the write has committed, with the value read BEFORE it: an upsert's RETURNING gives
 * back the new row, so the old URL has to be fetched while it is still the current one.
 */
export async function removeReplacedFile(
  previous: string | null | undefined,
  next: string | null,
  organizationId: string,
): Promise<void> {
  const stale = replacedKey(previous, next, organizationId);
  if (stale) await removeUnnamedFile(stale, organizationId);
}
