// Which catalog error the screen offers to retry. The handle has ONE error line for the read and for
// every write (save, delete, import), and "נסו שוב" reads the catalog again — so it belongs only to a
// failed READ (spec 2026-11-29 §3.4). Under a failed save it read as "save it again" and did not.

/** The words of a failed read — useCatalog's, wherever a read fails. */
export const CATALOG_READ_FAILED = "לא ניתן לטעון את הקטלוג";

/** Is this error one that reading the catalog again answers? */
export function offersReadRetry(error: string | null): boolean {
  return error === CATALOG_READ_FAILED;
}
