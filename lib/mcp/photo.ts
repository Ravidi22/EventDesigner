// attach_photo (EVE-117 step 5): a public picture's address → a redrawn copy in the business's own
// files → the product's (or one shade's) photo. PLAIN, server only; ./tools.ts registers it.
//
// The order is the safety: the download is guarded (lib/files/remote-image.ts — no internal address,
// no redirect to one, bytes judged by what they are), the picture is DRAWN AGAIN before anything is
// stored (lib/files/clean-image.ts — no metadata, no GPS, capped size and memory, one at a time), the
// key is minted here under the person's business (`buildKey`), and only the ONE photo column is
// written (`writePhoto` — a row read before a slow download is never written back whole). A write that
// fails takes the new file back.
import { writePhoto } from "@/lib/catalog/product-write";
import { appNameOf } from "@/lib/ai-connections/audit";
import { auditText } from "@/lib/audit/render";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { buildKey } from "@/lib/files/keys";
import { cleanImage } from "@/lib/files/clean-image";
import { fetchRemoteImage, type RemoteImage } from "@/lib/files/remote-image";
import { putFile, removeStored } from "@/lib/files/store";
import { readProduct } from "./catalog-read";
import { editRefusal } from "./product-input";
import { summarize, type ProductSummary } from "./catalog-view";

export interface PhotoWriter {
  organizationId: string;
  userId: string;
  clientId: string;
  seesMoney: boolean;
}

export interface PhotoRequest {
  productId: string;
  imageUrl: string;
  /** A shade's id (search_catalog) — the photo is that shade's; absent = the product's own. */
  shadeId?: string;
}

const FAILED = "השמירה נכשלה. נסו שוב בעוד רגע.";
const GONE = "המוצר (או הגוון) כבר לא בקטלוג — אולי הועבר לארכיון בינתיים.";

/** Where a photo came from, for the audit — without its query, which may carry someone's signed token. */
const sourceOf = (raw: string): string => {
  try {
    const u = new URL(raw);
    return (u.origin + u.pathname).slice(0, 512);
  } catch {
    return "";
  }
};

export async function attachPhoto(
  input: PhotoRequest,
  w: PhotoWriter,
  /** The network, handed in so a test can give bytes instead. */
  fetchImage: (url: string) => Promise<RemoteImage> = fetchRemoteImage,
): Promise<{ updated: ProductSummary | null; photo: { width: number; height: number; shade?: string } } | { error: string }> {
  // A first look, so nothing is downloaded for a product that is not this business's to change. The
  // write below checks again, under a lock: this read is only to fail fast.
  const before = await readProduct(input.productId);
  if (!before) return { error: "אין בקטלוג מוצר עם המזהה הזה — חפשו אותו ב־search_catalog." };
  // The same rows update_product refuses: archived, composite and aisle rows are Eve's alone.
  const refusal = editRefusal(before);
  if (refusal) return { error: refusal };
  const shade = input.shadeId ? before.variants.find((v) => v.id === input.shadeId) : undefined;
  if (input.shadeId && (!shade || shade.archived)) return { error: `ל"${before.name}" אין גוון עם המזהה הזה — הגוונים מופיעים ב־search_catalog.` };

  const downloaded = await fetchImage(input.imageUrl);
  if ("error" in downloaded) return { error: downloaded.error };
  const clean = await cleanImage(downloaded.bytes, downloaded.contentType, "product");
  if ("error" in clean) return clean;

  const key = buildKey(w.organizationId, "product", clean.contentType);
  let url: string;
  try {
    url = await putFile(key, clean.contentType, clean.bytes);
  } catch (error) {
    console.error("[mcp] attach_photo could not store:", (error as Error)?.name);
    return { error: FAILED };
  }

  try {
    const written = await writePhoto({ productId: input.productId, ...(input.shadeId ? { shadeId: input.shadeId } : {}) }, url, async (tx, row) => {
      const app = await appNameOf(tx, w.clientId);
      await recordAudit(tx, {
        organizationId: w.organizationId,
        actorUserId: w.userId,
        action: "ai.product_updated",
        target: { kind: "product", id: input.productId },
        summary: row.shadeName !== undefined ? `דרך ${app}: תמונה לגוון ״${auditText(row.shadeName)}״ של ״${auditText(row.productName)}״` : `דרך ${app}: תמונה ל״${auditText(row.productName)}״`,
        people: await peopleOf(tx, [w.userId]),
        details: { clientId: w.clientId, app, changed: ["photo"], ...(input.shadeId ? { shadeId: input.shadeId } : {}), source: sourceOf(input.imageUrl) },
      });
    });
    if (!written) {
      await removeStored(key);
      return { error: GONE };
    }
  } catch (error) {
    await removeStored(key);
    console.error("[mcp] attach_photo could not save:", (error as Error)?.name);
    return { error: FAILED };
  }
  const after = await readProduct(input.productId);
  return { updated: after ? summarize(after, { seesMoney: w.seesMoney }) : null, photo: { width: clean.width, height: clean.height, ...(shade ? { shade: shade.name } : {}) } };
}
