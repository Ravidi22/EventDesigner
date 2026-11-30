// npm run check:catalog-read-error — the self-check of ./read-error.ts (EVE-54: beside it, never in the bundle).
import { CATALOG_READ_FAILED, catalogBody, offersReadRetry } from "./read-error";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

assert(offersReadRetry(CATALOG_READ_FAILED), "a failed read is retried by reading again");
assert(!offersReadRetry(null), "no error, no button");
assert(!offersReadRetry("השמירה נכשלה — השינויים לא נשמרו. נסו שוב."), "a failed save is not retried by a reload (review of PR #7)");
assert(!offersReadRetry("הייבוא נכשל"), "nor a failed import");
assert(!offersReadRetry("לא ניתן למחוק פריט מובנה"), "nor a refused delete");

// What the page body shows under the bar. Only a failed READ empties it: any other error is about a
// save, an import or a delete, and leaves the catalog's own picture where it was (PR #7 review: an
// empty catalog with a refused save lost its first-run screen and showed a blank body).
const body = (ready: boolean, error: string | null, visible: number, filtered = visible) =>
  catalogBody({ ready, error, visible, filtered });
assert(body(false, null, 0) === "pending", "not read yet is the skeleton, never the first-run screen");
assert(body(true, null, 0) === "first-run", "read and empty is the first-run screen");
assert(body(true, CATALOG_READ_FAILED, 0) === "read-failed", "a failed read with nothing to show is the error alone");
assert(body(true, "השמירה נכשלה — השינויים לא נשמרו. נסו שוב.", 0) === "first-run", "a refused save on an empty catalog keeps the first-run screen");
assert(body(true, "הייבוא נכשל", 0) === "first-run", "so does a failed import");
assert(body(true, CATALOG_READ_FAILED, 12) === "list", "a reload that failed leaves the list already on screen");
assert(body(true, "המחיקה נכשלה", 12) === "list", "a refused delete leaves the list");
assert(body(true, null, 12, 0) === "no-results", "a filter that matches nothing says so");
assert(body(true, null, 12, 3) === "list", "a filter that matches some shows them");

console.log("check:catalog-read-error ok");
