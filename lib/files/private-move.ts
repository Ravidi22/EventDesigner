// Moving the private kinds out of the public bucket — the rule half of `npm run files:private`
// (EVE-55). Copy, read back, compare the bytes, and only then, and only when asked, delete the public
// copy. Rows are not touched: a row's key is the same in either bucket (./driver.ts reads the private
// one first). Run again at any time; what is already across is left alone.
import { ALLOWED_TYPES, isPrivateKey } from "./keys";
import type { R2Bucket } from "./driver";

type Bucket = Pick<R2Bucket, "listPages" | "read" | "write" | "remove">;

export interface MoveReport {
  /** Private objects found in the public bucket. */
  found: string[];
  /** Written to the private bucket now, and read back the same. */
  copied: string[];
  /** Already there, the same bytes. */
  there: string[];
  /** Deleted from the public bucket. */
  deleted: string[];
  /** Left as they were, with the reason. */
  failed: { key: string; why: string }[];
}

const same = (a: Uint8Array, b: Uint8Array | null) => !!b && Buffer.compare(a, b) === 0;

/** `apply` false reads only the list. `deletePublic` deletes a public copy only after this run has
 *  read the same bytes out of the private bucket. */
export async function movePrivateFiles(from: Bucket, to: Bucket, opts: { apply: boolean; deletePublic: boolean }): Promise<MoveReport> {
  const report: MoveReport = { found: [], copied: [], there: [], deleted: [], failed: [] };
  for await (const page of from.listPages("")) report.found.push(...page.keys.filter(isPrivateKey));
  if (!opts.apply) return report;

  for (const key of report.found) {
    try {
      const type = Object.entries(ALLOWED_TYPES).find(([, ext]) => key.endsWith(`.${ext}`))?.[0];
      if (!type) throw new Error("not a type this app stores");
      const bytes = await from.read(key);
      if (!bytes) throw new Error("gone from the public bucket meanwhile");
      const already = await to.read(key);
      if (already) {
        if (!same(bytes, already)) throw new Error("the private bucket holds DIFFERENT bytes under this key");
        report.there.push(key);
      } else {
        await to.write(key, type, bytes);
        if (!same(bytes, await to.read(key))) throw new Error("what was written did not read back the same");
        report.copied.push(key);
      }
      if (opts.deletePublic) {
        await from.remove(key);
        report.deleted.push(key);
      }
    } catch (e) {
      report.failed.push({ key, why: e instanceof Error ? e.message : String(e) });
    }
  }
  return report;
}
