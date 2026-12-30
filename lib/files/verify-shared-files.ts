// A stored file that two rows name, against a real Postgres on this machine (EVE-198):
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_test npm run db:verify:shared-files
//
// "שכפול" copies a product with its photo's URL and every shade's, and a gallery slot's photo becomes
// its product's photo too: two rows name ONE object. Replacing the photo on one of them deleted the
// object (removeReplacedFile) while the other still showed it, a broken picture from then on. With
// real files on the local driver, through the real actions:
//
//   1. a copy's photo survives a new photo on its original, and the original's a new photo on the
//      copy; the file goes once no row names it;
//   2. the same for a shade's photo, replaced the way an AI app sets one (writePhoto, attach_photo);
//   3. a gallery photo that became its product's: a new photo on either keeps the other's;
//   4. every column the delete reads names a file it keeps (a product's look, a library entry, the
//      letterhead, a venue's logo, a sketch's photo, a billing entity's logo, a dish, an issued
//      document's frozen letterhead), through removeUnnamedFile, the guarded delete every path ends
//      in; a file no row names goes; and an issued invoice keeps its logo when the letterhead's is
//      replaced (saveLetterheadImage);
//   5. another business's row naming the key does not keep it (keys carry the business, and the
//      query is scoped by it), except a venue's logo: a guest manager's logo on the owner's venue
//      is kept, whoever's row it is;
//   6. a copy saved AT THE MOMENT the original's photo is replaced: the delete waits for the copy's
//      transaction, then sees it, and keeps the file;
//   7. a copy built from a list read BEFORE the original's photo was replaced and deleted (another
//      tab): the save checks the store under the files lock and leaves the gone photos out, the
//      copy's and its shades', says so, and a stale save of the original keeps the photo it has, one
//      another save put there while the store was asked included.
//
// ⚠ IN THROWAWAY ORGANISATIONS, created and deleted here, and files of their own under .uploads/.
// Local databases only (lib/db/isolation/env.ts, imported FIRST: no mail, no bucket, so the local
// file driver); CI's isolation job runs it against the Postgres that job starts on localhost.
import { refusal } from "@/lib/db/isolation/env";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { inArray } from "drizzle-orm";
import { actAsOrgForScript } from "@/lib/db/org";

const ORG = randomUUID();
const OTHER = randomUUID();
actAsOrgForScript(ORG);

import { db } from "@/lib/db";
import { auditLog, billingDocuments, events, galleryImages, legalEntities, libraryItems, menuDishes, organizations, productVariants, products, sketchTemplates, studioSettings, venues } from "@/lib/db/schema";
import type { Product } from "@/lib/catalog/types";
import { toProductRow } from "@/lib/catalog/db-mapping";
import { productCopy } from "@/lib/catalog/product-copy";
import { saveProduct } from "@/lib/catalog/actions";
import { writePhoto, writeProduct } from "@/lib/catalog/product-write";
import { saveImage } from "@/lib/gallery/actions";
import { saveLetterheadImage } from "@/lib/settings/actions";
import { removeUnnamedFile } from "@/lib/files/release";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ok   ${label}`);
  else {
    failures++;
    console.error(`  FAIL ${label}${detail ? ` - ${detail}` : ""}`);
  }
}
const isError = (v: unknown): v is { error: string } => !!v && typeof v === "object" && "error" in v;

/** A stored file of `org`'s, on the local driver: its key, the URL a row holds, where it is on disk. */
type Stored = { key: string; url: string; path: string };
const made: Stored[] = [];
function file(org = ORG, kind = "product"): Stored {
  const key = `${org}/${kind}/${randomUUID()}.jpg`;
  const path = resolve(process.cwd(), ".uploads", key);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  const f = { key, url: `/api/files/${key}`, path };
  made.push(f);
  return f;
}
const alive = (f: Stored) => existsSync(f.path);

const product = (name: string, extra: Partial<Product> = {}): Product =>
  ({
    id: randomUUID(),
    name,
    category: "tablecloths",
    layer: "table",
    dimensions: { widthMm: 3200, depthMm: 3200, heightMm: 5 },
    styleTags: [],
    variants: [],
    ...extra,
  }) as Product;
async function save(p: Product) {
  const out = await saveProduct(p);
  if (isError(out)) throw new Error(out.error);
}
/** The catalog's "שכפול", as the card menu saves it. */
const duplicate = async (p: Product) => {
  const copy = productCopy(p, randomUUID(), () => randomUUID());
  await save(copy);
  return copy;
};

async function main() {
  const why = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (why) {
    console.error(why);
    process.exit(2);
  }
  const database = db();
  const orgs = [ORG, OTHER];
  await database.insert(organizations).values([
    { id: ORG, name: "בדיקת קבצים משותפים (זמני)", kind: "studio" },
    { id: OTHER, name: "עסק אחר, בדיקת קבצים (זמני)", kind: "studio" },
  ]);
  await database.insert(studioSettings).values(orgs.map((organizationId) => ({ organizationId, businessName: "סטודיו בדיקה" })));
  console.log(`orgs ${ORG}, ${OTHER} created`);

  try {
    // ── 1. A copy and its original ───────────────────────────────────────────────────────────────
    console.log("a duplicate keeps its photo");
    const a = file();
    const original = product("מפה עם תמונה (בדיקה)", { imageUrl: a.url });
    await save(original);
    const copy = await duplicate(original);
    check("the copy names the original's photo (the duplicate shares it)", copy.imageUrl === a.url);
    const b = file();
    await save({ ...original, imageUrl: b.url });
    check("a new photo on the ORIGINAL: the copy's photo is still there", alive(a));
    const c = file();
    await save({ ...copy, imageUrl: c.url });
    check("…and once the copy has one of its own too, nothing names it and it goes", !alive(a));
    check("…while the original's new photo stays", alive(b) && alive(c));

    const d = file();
    const second = product("מפה שנייה (בדיקה)", { imageUrl: d.url });
    await save(second);
    const secondCopy = await duplicate(second);
    const e = file();
    await save({ ...secondCopy, imageUrl: e.url });
    check("a new photo on the COPY: the original's photo is still there", alive(d));
    const f = file();
    await save({ ...second, imageUrl: f.url });
    check("…and gone once the original has a new one", !alive(d) && alive(e) && alive(f));

    // ── 2. A shade's photo ───────────────────────────────────────────────────────────────────────
    console.log("a duplicate keeps its shades' photos");
    const sa = file();
    const shaded = product("מפה בגוונים (בדיקה)", { variants: [{ id: randomUUID(), name: "זהב", swatch: "#c9a227", imageUrl: sa.url }] } as Partial<Product>);
    await save(shaded);
    const shadedCopy = await duplicate(shaded);
    check("the copy's shade names the original shade's photo", shadedCopy.variants[0]?.imageUrl === sa.url);
    const sb = file();
    const set = await writePhoto({ productId: shaded.id, shadeId: shaded.variants[0].id }, sb.url);
    check("a new photo on the original's shade (attach_photo): the copy's shade keeps its photo", !!set && alive(sa));
    const sc = file();
    await writePhoto({ productId: shadedCopy.id, shadeId: shadedCopy.variants[0].id }, sc.url);
    check("…and once the copy's shade has its own, the old one goes", !alive(sa) && alive(sb) && alive(sc));
    const pa = file();
    await save({ ...shaded, variants: [{ ...shaded.variants[0], imageUrl: sb.url }], imageUrl: pa.url });
    const shadedCopy2 = await duplicate({ ...shaded, imageUrl: pa.url });
    const pb = file();
    await writePhoto({ productId: shaded.id }, pb.url);
    check("a new product photo set by attach_photo: the copy's photo is still there", alive(pa) && shadedCopy2.imageUrl === pa.url);

    // ── 3. The gallery's slot photo, become its product's ────────────────────────────────────────
    console.log("a gallery photo that became its product's");
    const k = file(ORG, "gallery");
    const linked = product("מפה עם תמונת גלריה (בדיקה)");
    await save(linked);
    const imageId = randomUUID();
    await saveImage({ id: imageId, name: "תמונה מאירוע", productId: linked.id, imageUrl: k.url } as never);
    // presentation-builder.tsx's sync: the slot's photo saved as the product's, which had none.
    await save({ ...linked, imageUrl: k.url });
    const l = file();
    await save({ ...linked, imageUrl: l.url });
    check("a new photo on the product: the gallery's photo is still there", alive(k));
    const m = file(ORG, "gallery");
    await saveImage({ id: imageId, name: "תמונה מאירוע", productId: linked.id, imageUrl: m.url } as never);
    check("…and gone once the gallery photo is replaced too", !alive(k) && alive(l) && alive(m));
    const n = file(ORG, "gallery");
    const linked2 = product("מפה שנייה עם תמונת גלריה (בדיקה)");
    await save(linked2);
    const imageId2 = randomUUID();
    await saveImage({ id: imageId2, name: "תמונה שנייה", productId: linked2.id, imageUrl: n.url } as never);
    await save({ ...linked2, imageUrl: n.url });
    await saveImage({ id: imageId2, name: "תמונה שנייה", productId: linked2.id, imageUrl: file(ORG, "gallery").url } as never);
    check("a new photo on the gallery slot: the product's photo (the same file) is still there", alive(n));

    // ── 4. Every column the delete reads ─────────────────────────────────────────────────────────
    console.log("every column that names a file keeps it");
    const [event] = await database.insert(events).values({ organizationId: ORG, clientName: "אירוע (בדיקה)" }).returning({ id: events.id });
    let docNumber = 0;
    /** An issued document, its letterhead frozen at issue (DocumentIssuer, issuerFromEntity) with `logo`. */
    const issued = (logo: string) =>
      database.insert(billingDocuments).values({
        organizationId: ORG,
        eventId: event.id,
        kind: "tax_invoice_receipt",
        series: "בדיקה",
        number: ++docNumber,
        documentDate: "2026-12-26",
        customer: { name: "לקוח (בדיקה)" } as never,
        lines: [] as never,
        totals: {} as never,
        issuer: { name: "סטודיו בדיקה", vatStatus: "licensed", number: "000000018", address: "", phone: "", email: "", logoUrl: logo, bankDetails: "" },
        contentHash: randomUUID(),
      });
    const named: [string, (f: Stored) => Promise<unknown>][] = [
      ["a product's look (a texture's picture)", (x) => database.insert(products).values({ ...toProductRow(product("מפה עם טקסטורה (בדיקה)"), ORG), appearance: { textureImage: { url: x.url, fit: "tile" } } as never })],
      ["a library entry", (x) => database.insert(libraryItems).values({ organizationId: ORG, kind: "finish", name: "גימור (בדיקה)", data: { kind: "finish", finish: { pattern: { kind: "image", url: x.url } } } as never })],
      ["the letterhead's logo", (x) => database.update(studioSettings).set({ logoUrl: x.url }).where(inArray(studioSettings.organizationId, [ORG]))],
      ["the letterhead's signature", (x) => database.update(studioSettings).set({ signatureUrl: x.url }).where(inArray(studioSettings.organizationId, [ORG]))],
      ["a venue's logo", (x) => database.insert(venues).values({ organizationId: ORG, name: "אולם (בדיקה)", logoUrl: x.url, plan: {} as never })],
      ["a sketch's photo", (x) => database.insert(sketchTemplates).values({ organizationId: ORG, name: "סקיצה (בדיקה)", content: {} as never, photoUrl: x.url })],
      ["a billing entity's logo", (x) => database.insert(legalEntities).values({ organizationId: ORG, name: "ישות (בדיקה)", number: String(Date.now()).slice(-9), logoUrl: x.url })],
      ["a dish's picture", (x) => database.insert(menuDishes).values({ organizationId: ORG, name: "מנה (בדיקה)", course: "first" as never, imageUrl: x.url })],
      ["a gallery photo", (x) => database.insert(galleryImages).values({ organizationId: ORG, name: "תמונה (בדיקה)", imageUrl: x.url })],
      ["a product's photo", (x) => database.insert(products).values({ ...toProductRow(product("מפה (בדיקה)"), ORG), imageUrl: x.url })],
      ["an issued document's frozen letterhead", (x) => issued(x.url)],
    ];
    for (const [what, name] of named) {
      const x = file();
      await name(x);
      await removeUnnamedFile(x.key, ORG);
      check(`the delete keeps a file ${what} names`, alive(x));
    }
    const loose = file();
    await removeUnnamedFile(loose.key, ORG);
    check("…and deletes one no row names", !alive(loose));

    // The report (#154 review): an invoice issued with logo L, then a new logo on the letterhead.
    const logo = file(ORG, "logo");
    await saveLetterheadImage("logo", logo.url);
    await issued(logo.url);
    await saveLetterheadImage("logo", file(ORG, "logo").url);
    check("a new logo on the letterhead: the invoice issued with the old one still prints it", alive(logo));

    // ── 5. Another business's row ────────────────────────────────────────────────────────────────
    console.log("another business's row does not count");
    const z = file();
    const mine = product("מפה (בדיקה, שלי)", { imageUrl: z.url });
    await save(mine);
    // Written straight in, the way an old row could hold it: a save through the app drops a URL that
    // is not the saving business's own (ownedFileUrl).
    await database.insert(products).values({ ...toProductRow(product("מפה של עסק אחר (בדיקה)"), OTHER), imageUrl: z.url });
    await save({ ...mine, imageUrl: file().url });
    check("a new photo on our row: the file goes, though another business's row names the same key", !alive(z));
    // A guest manager's logo on the owner's venue (setVenueLogo): the row is the OWNER's, the file the
    // manager's. A venue is matched by the key alone.
    const v = file(ORG, "logo");
    await database.insert(venues).values({ organizationId: OTHER, name: "אולם של עסק אחר (בדיקה)", logoUrl: v.url, plan: {} as never });
    await removeUnnamedFile(v.key, ORG);
    check("…but a venue of another business showing our logo (a guest manager's) keeps it", alive(v));

    // ── 6. A copy saved while the original's photo is replaced ───────────────────────────────────
    console.log("a copy saved at the same moment");
    const h = file();
    const racing = product("מפה במירוץ (בדיקה)", { imageUrl: h.url });
    await save(racing);
    const racingCopy = productCopy(racing, randomUUID(), () => randomUUID());
    let entered!: () => void;
    const inside = new Promise<void>((r) => (entered = r));
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    // The copy's save, held inside its transaction (its row written, not yet committed).
    const copySaved = writeProduct(racingCopy, async () => {
      entered();
      await gate;
    });
    await inside;
    let replaced = false;
    const replace = saveProduct({ ...racing, imageUrl: file().url }).then((out) => {
      replaced = true;
      return out;
    });
    await new Promise((r) => setTimeout(r, 1500));
    const waited = !replaced;
    open();
    const [copyOut, replaceOut] = await Promise.all([copySaved, replace]);
    check("both saves land", !isError(copyOut) && !isError(replaceOut), JSON.stringify([copyOut, replaceOut]));
    check("the replace's delete waits for the copy's transaction in flight", waited);
    check("…then sees the copy, and keeps the photo it names", alive(h));

    // ── 7. A copy made from a list read before the delete ────────────────────────────────────────
    console.log("a copy built from a list read before the photo was replaced");
    const rowOf = async (id: string) => {
      const [row] = await database.select({ imageUrl: products.imageUrl, appearance: products.appearance }).from(products).where(inArray(products.id, [id]));
      const shades = await database.select({ imageUrl: productVariants.imageUrl }).from(productVariants).where(inArray(productVariants.productId, [id]));
      return { ...row, shades: shades.map((s) => s.imageUrl) };
    };
    const noteOf = (out: unknown) => (out && typeof out === "object" && "note" in out && typeof out.note === "string" ? out.note : null);
    const p1 = file();
    const s1 = file();
    const listed = product("מפה ברשימה ישנה (בדיקה)", { imageUrl: p1.url, variants: [{ id: randomUUID(), name: "כסף", swatch: "#c0c0c0", imageUrl: s1.url }] } as Partial<Product>);
    await save(listed);
    // This tab's "שכפול" builds the copy from the list it read; meanwhile another tab gives the original
    // a new photo and its shade a new one, and the old files go (nothing else names them yet).
    const staleCopy = productCopy(listed, randomUUID(), () => randomUUID());
    await save({ ...listed, imageUrl: file().url });
    await writePhoto({ productId: listed.id, shadeId: listed.variants[0].id }, file().url);
    check("(the other tab's new photos took the old files)", !alive(p1) && !alive(s1));
    const staleCopyOut = await saveProduct(staleCopy);
    const copyRow = await rowOf(staleCopy.id);
    check("the copy is saved", !isError(staleCopyOut) && copyRow.imageUrl !== undefined, JSON.stringify(staleCopyOut).slice(0, 200));
    check("…without the photo that is gone, its own or its shade's", copyRow.imageUrl === null && copyRow.shades.length === 1 && copyRow.shades[0] === null, JSON.stringify(copyRow));
    check("…and the save says so", /2 תמונות/.test(noteOf(staleCopyOut) ?? ""), String(noteOf(staleCopyOut)));

    // The same tab, still holding the original as it read it, saves a new name on it.
    const t1 = file();
    const twoTabs = product("מפה בשני חלונות (בדיקה)", { imageUrl: t1.url });
    await save(twoTabs);
    const t2 = file();
    await save({ ...twoTabs, imageUrl: t2.url });
    const staleOut = await saveProduct({ ...twoTabs, name: "מפה בשני חלונות, שם חדש (בדיקה)" });
    const staleRow = await rowOf(twoTabs.id);
    check("a stale save of the original keeps the photo the row has, not the one that is gone", staleRow.imageUrl === t2.url && alive(t2), JSON.stringify(staleRow));
    check("…and says the current photo stayed", /נשארה התמונה הנוכחית/.test(noteOf(staleOut) ?? ""), String(noteOf(staleOut)));

    // The same stale save, with the other tab's save of a NEW photo still in flight when it comes: it asks
    // the store, waits for the row, and puts back what the row holds THEN, never what it read before.
    const t0 = file();
    rmSync(t0.path, { force: true });
    const during = async (sent: Partial<Product>) => {
      const before = file();
      const row = product("מפה בשתי שמירות (בדיקה)", { imageUrl: before.url });
      await save(row);
      const newer = file();
      let out!: Promise<unknown>;
      let waited = true;
      await database.transaction(async (tx) => {
        await tx.update(products).set({ imageUrl: newer.url }).where(inArray(products.id, [row.id]));
        out = saveProduct({ ...row, ...sent }).then((answer) => {
          waited = false;
          return answer;
        });
        await new Promise((r) => setTimeout(r, 1000));
        check("(the save waits for the row)", waited);
      });
      return { newer, answer: await out, row: await rowOf(row.id) };
    };
    const late = await during({ imageUrl: t0.url });
    check("a photo saved while the store was asked stays: the older one is not put back over it", late.row.imageUrl === late.newer.url && alive(late.newer), JSON.stringify(late.row));
    check("…and the save says the current photo stayed", /נשארה התמונה הנוכחית/.test(noteOf(late.answer) ?? ""), String(noteOf(late.answer)));
    const own = file();
    const over = await during({ imageUrl: own.url });
    check("…a photo of its own replaces it, and the one it replaced goes from the store", over.row.imageUrl === own.url && alive(own) && !alive(over.newer), JSON.stringify(over.row));

    // A picture inside the look, gone the same way (removed here by hand: no path deletes one today).
    const tex = file();
    rmSync(tex.path, { force: true });
    const looked = product("מפה עם טקסטורה שנמחקה (בדיקה)", { appearance: { textureImage: { url: tex.url, fit: "tile" } } } as Partial<Product>);
    const lookOut = await saveProduct(looked);
    const lookRow = await rowOf(looked.id);
    check("a look's picture that is gone is left out of the look", !isError(lookOut) && !JSON.stringify(lookRow.appearance ?? {}).includes(tex.key), JSON.stringify(lookRow.appearance));

    const fresh = file();
    const uploaded = product("מפה עם תמונה חדשה (בדיקה)", { imageUrl: fresh.url });
    const freshOut = await saveProduct(uploaded);
    check("a photo just uploaded is saved, and nothing is said", (await rowOf(uploaded.id)).imageUrl === fresh.url && noteOf(freshOut) === null, String(noteOf(freshOut)));
  } finally {
    actAsOrgForScript(ORG);
    // Before their event and the venues (both RESTRICT); an issued document takes no UPDATE, a DELETE it does.
    await database.delete(billingDocuments).where(inArray(billingDocuments.organizationId, orgs));
    await database.delete(events).where(inArray(events.organizationId, orgs));
    await database.delete(galleryImages).where(inArray(galleryImages.organizationId, orgs));
    await database.delete(productVariants).where(inArray(productVariants.organizationId, orgs));
    await database.delete(products).where(inArray(products.organizationId, orgs));
    await database.delete(libraryItems).where(inArray(libraryItems.organizationId, orgs));
    await database.delete(sketchTemplates).where(inArray(sketchTemplates.organizationId, orgs));
    await database.delete(venues).where(inArray(venues.organizationId, orgs));
    await database.delete(legalEntities).where(inArray(legalEntities.organizationId, orgs));
    await database.delete(menuDishes).where(inArray(menuDishes.organizationId, orgs));
    await database.delete(studioSettings).where(inArray(studioSettings.organizationId, orgs));
    // audit_log has no foreign key (a record outlives its people): its rows go by hand.
    await database.delete(auditLog).where(inArray(auditLog.organizationId, orgs));
    await database.delete(organizations).where(inArray(organizations.id, orgs));
    for (const f of made) if (existsSync(f.path)) rmSync(f.path, { force: true });
    console.log("orgs and files removed");
  }

  if (failures) {
    console.error(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("\nshared files verify passed");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
