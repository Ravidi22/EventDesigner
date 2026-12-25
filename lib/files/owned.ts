// The two things every "a row points at an uploaded image" column has to do, in one place.
//
// It was written once, inside lib/gallery/actions.ts, and then the catalog and the letterhead grew
// the same column. Three copies of a tenant check is a tenant check that will one day exist in two
// — the same reasoning that put assertEventOwned in lib/events/ownership.ts.
//
// ⚠ SERVER ONLY. Not a "use server" module: it exports helpers, not endpoints, and is imported by
// the action modules that are.
import { fileDriver, keyFromUrl } from "./driver";
import { issuedFileUrl, kindOfKey, orgOfKey, type FileKind } from "./keys";

/**
 * The URL AS IT IS STORED if it names an object THIS studio uploaded, otherwise null — and, given
 * `kinds`, one uploaded AS one of them.
 *
 * Every part matters. `issuedFileUrl` takes only the shapes this app issues, from the URL's first
 * character — the local route's path or a configured public base, never a stranger's address with
 * our path inside it (PR #128 review) — and `orgOfKey` proves the tenant prefix. Without both, a
 * caller could point a row at another studio's object, or at any address on the internet, and the
 * screen would render it. `kinds` keeps a column to its own files: a gallery photo stored as the
 * letterhead's logo would be DELETED as "replaced" the day the logo changes (removeReplacedFile).
 *
 * What comes back is not always what was handed in: the local route as an absolute http(s) URL
 * (`http://localhost:3000/api/files/<key>`, whatever the host) comes back as the relative
 * `/api/files/<key>`, so the host is never stored and the row keeps its file. A caller stores THIS,
 * never the URL it was given.
 *
 * Anything unrecognised is null. Most columns DROP it rather than reject the save: those fields are
 * optional, and a picture is not worth failing a save over, so a designer who had pasted an external
 * link before uploads existed loses the link on their next save of that row — the correct end state
 * for a field that is now an uploader. The letterhead's logo and signature are the exception: only
 * saveLetterheadImage writes them, and it THROWS on a URL this answers null for, so a pasted link the
 * studio already has stays until the studio uploads a picture in its place (saveSettings never
 * writes them at all, EVE-173).
 */
export function ownedFileUrl(url: unknown, organizationId: string, kinds?: readonly FileKind[]): string | null {
  if (typeof url !== "string" || url === "") return null;
  const issued = issuedFileUrl(url);
  if (!issued || orgOfKey(issued.key) !== organizationId) return null;
  if (kinds) {
    const kind = kindOfKey(issued.key);
    if (!kind || !kinds.includes(kind)) return null;
  }
  return issued.url;
}

/**
 * The key of the object a write made stale, or null when there is nothing to delete: no previous
 * URL, one that is not this studio's, or one naming the SAME object as the new URL.
 *
 * Compared by KEY, never by the strings: `ownedFileUrl` stores an absolute local URL as its
 * relative path, so a row that held `http://localhost:3000/api/files/<key>` is saved again with
 * `/api/files/<key>`, two strings for one file, and comparing them would delete the file the row
 * still names.
 */
export function replacedKey(previous: string | null | undefined, next: string | null | undefined, organizationId: string): string | null {
  if (!previous) return null;
  const stale = keyFromUrl(previous);
  if (!stale || orgOfKey(stale) !== organizationId) return null;
  if (next && keyFromUrl(next) === stale) return null;
  return stale;
}

/**
 * Delete the object a replaced URL used to name.
 *
 * Without this every re-upload leaves an object nothing references, on a bill nobody is watching —
 * and storage is the one cost in this architecture that grows on its own.
 *
 * BEST EFFORT, on purpose. The row already points at the new file, which is the part that matters.
 * A failed delete leaves one orphan; throwing here would report a save that plainly succeeded as
 * having failed.
 *
 * ⚠ Call it AFTER the write, with the value read BEFORE it — an upsert's RETURNING gives back the
 * new row, so the old URL has to be fetched while it is still the current one.
 */
export async function removeReplacedFile(
  previous: string | null | undefined,
  next: string | null,
  organizationId: string,
): Promise<void> {
  const stale = replacedKey(previous, next, organizationId);
  if (!stale) return;
  try {
    await fileDriver().remove(stale);
  } catch {
    // orphaned; see above
  }
}
