// npm run check:catalog-read-error — the self-check of ./read-error.ts (EVE-54: beside it, never in the bundle).
import { CATALOG_READ_FAILED, offersReadRetry } from "./read-error";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

assert(offersReadRetry(CATALOG_READ_FAILED), "a failed read is retried by reading again");
assert(!offersReadRetry(null), "no error, no button");
assert(!offersReadRetry("השמירה נכשלה — השינויים לא נשמרו. נסו שוב."), "a failed save is not retried by a reload (review of PR #7)");
assert(!offersReadRetry("הייבוא נכשל"), "nor a failed import");
assert(!offersReadRetry("לא ניתן למחוק פריט מובנה"), "nor a refused delete");

console.log("check:catalog-read-error ok");
