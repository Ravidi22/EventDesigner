// Which catalog error the screen offers to retry. The handle has ONE error line for the read and for
// every write (save, delete, import), and "נסו שוב" reads the catalog again — so it belongs only to a
// failed READ (spec 2026-11-29 §3.4). Under a failed save it read as "save it again" and did not.

/** The words of a failed read — useCatalog's, wherever a read fails. */
export const CATALOG_READ_FAILED = "לא ניתן לטעון את הקטלוג";

/** Is this error one that reading the catalog again answers? */
export function offersReadRetry(error: string | null): boolean {
  return error === CATALOG_READ_FAILED;
}

/** What the catalog page draws under its bar. */
export type CatalogBody = "pending" | "first-run" | "read-failed" | "no-results" | "list";

/** Only a failed READ with nothing on screen empties the body. Every other error — a refused save, a
 *  failed import or delete — is about that act, and the catalog's own picture stays: an empty catalog
 *  keeps its first-run screen under the error line (PR #7 review), a full one its list. */
export function catalogBody(s: { ready: boolean; error: string | null; visible: number; filtered: number }): CatalogBody {
  if (!s.ready) return "pending";
  if (s.visible === 0) return offersReadRetry(s.error) ? "read-failed" : "first-run";
  return s.filtered === 0 ? "no-results" : "list";
}
