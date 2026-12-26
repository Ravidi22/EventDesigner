// Crew and the catalog, against a real Postgres on this machine (EVE-182):
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_crew npm run db:verify:crew-catalog
//
// Ravid, 2026-12-25: crew sees no price anywhere and writes no catalog row — except the stock count,
// which crew may still change — and crew may delete events. With REAL owner, designer and crew users,
// through the REAL actions:
//
//   1. what crew is handed carries no price and no cost: the catalog (fetchProducts, which every page
//      crew opens reads), the marketplace and a copy's source, a venue's menu, a supplier's inbox;
//   2. every catalog, marketplace, supplier and sourcing write refuses crew BY A THROW (one of the
//      role guards' own), and the database is as it was;
//   3. crew's one catalog write, the stock count, works and writes that column alone — and a
//      designer's drawer left open on the row does not write its old count back (EVE-192); a
//      supplier's catalog keeps no count, so a supplier's own row is refused one;
//   4. crew deletes an event, and the billing-documents refusal is the same for every role;
//   5. the positive control: every refused write works for a designer and for the owner, and both
//      read the prices.
//
// ⚠ IN THROWAWAY ORGANISATIONS, created and deleted here (a studio, a supplier, a venue). Local
// databases only (lib/db/isolation/env.ts, imported FIRST: no mail, no bucket, no calendar); CI's
// isolation job runs it against the Postgres that job starts on localhost.
import { refusal } from "@/lib/db/isolation/env";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { actAsOrgForScript } from "@/lib/db/org";

const ORG = randomUUID();
const SUPPLIER_ORG = randomUUID();
const VENUE_ORG = randomUUID();
actAsOrgForScript(ORG);

import { db } from "@/lib/db";
import { actAsUserForScript } from "@/lib/auth/session";
import { auditLog, billingDocuments, events, menuDishes, menuPackages, orderLines, orders, organizations, productVariants, products, studioSettings, suppliers, users } from "@/lib/db/schema";
import type { Product } from "@/lib/catalog/types";
import { toProductRow, toVariantRows } from "@/lib/catalog/db-mapping";
import { fetchProducts, importProducts, installStageBasics, installStageParts, removeProduct, saveProduct, saveStockCount } from "@/lib/catalog/actions";
import { acceptSourcePrice, addToCatalog, fetchMarketShops, fetchMarketplace, fetchSourceStatus } from "@/lib/marketplace/actions";
import { assignSupplier, assignSupplierMany, fetchSuppliers, removeSupplier, saveSupplier, setSourcing } from "@/lib/suppliers/actions";
import { fetchMenu, saveMenuPackage } from "@/lib/menus/actions";
import { fetchIncomingOrders } from "@/lib/orders/actions";
import { deleteEvent, saveEvent } from "@/lib/events/actions";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ok   ${label}`);
  else {
    failures++;
    console.error(`  FAIL ${label}${detail ? ` - ${detail}` : ""}`);
  }
}
const isError = (v: unknown): v is { error: string } => !!v && typeof v === "object" && "error" in v;

/** Every key anywhere in the value whose name says money — `priceUnit` excepted (what a price is per,
 *  no figure). */
function moneyKeys(value: unknown, at = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => moneyKeys(v, `${at}[${i}]`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) => [...(/price|cost/i.test(k) && k !== "priceUnit" ? [`${at}.${k}`] : []), ...moneyKeys(v, `${at}.${k}`)]);
}

/** The role guards' own refusals (lib/team/role-guard.ts; lib/hosting/guard.ts for a venue's write).
 *  Anything else that throws — a bad id, a broken query — must not keep a check green. */
const ROLE_REFUSED = /^(not allowed: this role does not edit the catalog|not allowed: this role does not handle the money)$/;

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

async function main() {
  const why = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (why) {
    console.error(why);
    process.exit(2);
  }
  const database = db();
  await database.insert(organizations).values([
    { id: ORG, name: "בדיקת צוות (זמני)", kind: "studio" },
    { id: SUPPLIER_ORG, name: "ספק בדיקת צוות (זמני)", kind: "supplier" },
    { id: VENUE_ORG, name: "אולם בדיקת צוות (זמני)", kind: "venue" },
  ]);
  await database.insert(studioSettings).values([{ organizationId: ORG, businessName: "סטודיו בדיקה" }, { organizationId: SUPPLIER_ORG, businessName: "ספק בדיקה" }]);
  console.log(`orgs ${ORG} (studio), ${SUPPLIER_ORG} (supplier), ${VENUE_ORG} (venue) created`);

  const person = async (org: string, role: "owner" | "designer" | "crew") => {
    const id = randomUUID();
    await database.insert(users).values({ id, email: `crew-verify-${id}@example.test`, name: `בדיקת צוות ${role}`, kind: "studio", organizationId: org, role, state: "active", emailVerified: true });
    return id;
  };
  const owner = await person(ORG, "owner");
  const designer = await person(ORG, "designer");
  const crew = await person(ORG, "crew");
  const supplierOwner = await person(SUPPLIER_ORG, "owner");
  const supplierCrew = await person(SUPPLIER_ORG, "crew");
  const venueOwner = await person(VENUE_ORG, "owner");
  const venueCrew = await person(VENUE_ORG, "crew");

  /** The call's answer as this person, or the Error it threw. */
  const as = async (userId: string, work: () => Promise<unknown>): Promise<unknown> => {
    actAsUserForScript(userId);
    try {
      return await work();
    } catch (e) {
      return e instanceof Error ? e : new Error(String(e));
    } finally {
      actAsUserForScript(null);
    }
  };
  const said = (out: unknown) => (out instanceof Error ? out.message : JSON.stringify(out)?.slice(0, 300));
  const refused = (out: unknown) => out instanceof Error && ROLE_REFUSED.test(out.message);
  const worked = (out: unknown) => !(out instanceof Error) && !isError(out);

  try {
    // ── The seed, as the studio's script owner ───────────────────────────────────────────────────
    const cloth = product("מפת קטיפה (בדיקת צוות)", {
      unitPrice: 45,
      costPrice: 18,
      priceUnit: "unit",
      stockQty: 40,
      variants: [{ id: randomUUID(), name: "זהב", swatch: "#c9a227", unitPrice: 50 }],
    } as Partial<Product>);
    const rented = product("כיסא שכור (בדיקת צוות)", { category: "chairs", layer: "floor", stockKind: "rented", unitPrice: 12, costPrice: 6 } as Partial<Product>);
    for (const p of [cloth, rented]) {
      const saved = await saveProduct(p);
      if (isError(saved)) throw new Error(saved.error);
    }
    const supplierId = randomUUID();
    await saveSupplier({ id: supplierId, name: "ספק מקומי (בדיקת צוות)" });
    const eventId = randomUUID();
    const saved = await saveEvent({ id: eventId, clientName: "לקוח בדיקת צוות", phone: "050-0000000", date: "2027-06-01", zoneIds: [], zonesLabel: "", guests: 100, step: 0, createdAt: Date.now() } as never);
    if (isError(saved)) throw new Error(saved.error);

    // A supplier's PUBLISHED rows (the marketplace reads them by kind, visibility and archive).
    const published = [product("אגרטל זכוכית (בדיקת צוות)", { category: "vases", layer: "table", unitPrice: 30, visibility: "public" } as Partial<Product>), product("פמוט זהב (בדיקת צוות)", { category: "vases", layer: "table", unitPrice: 22, visibility: "public" } as Partial<Product>)];
    for (const p of published) {
      await database.insert(products).values(toProductRow(p, SUPPLIER_ORG));
      const rows = toVariantRows(p, SUPPLIER_ORG);
      if (rows.length) await database.insert(productVariants).values(rows);
    }

    // ── 1. What crew is handed ───────────────────────────────────────────────────────────────────
    actAsOrgForScript(""); // people from here: the script business would answer for them (currentActor)
    // A venue's package, priced (as the venue's owner, through the action).
    const pkgId = randomUUID();
    const pkgSaved = await as(venueOwner, () =>
      saveMenuPackage({ id: pkgId, name: "חבילת זהב", description: "", priceAdult: 320, priceChild: 160, priceVendor: 120, minGuests: 200, courses: [], extras: [{ id: "x1", name: "בר", price: 45, per: "guest" }] }),
    );
    check("the venue's owner prices a package (the seed)", Array.isArray(pkgSaved), said(pkgSaved));

    console.log("crew reads no money (EVE-182)");
    const crewCatalog = await as(crew, () => fetchProducts());
    const crewCloth = Array.isArray(crewCatalog) ? (crewCatalog as Product[]).find((p) => p.id === cloth.id) : undefined;
    check("crew reads the catalog, its rows and their stock counts", !!crewCloth && crewCloth.stockQty === 40 && crewCloth.variants.length === 1, said(crewCatalog));
    check("…with no price or cost anywhere on any row (fetchProducts: every page crew opens)", Array.isArray(crewCatalog) && moneyKeys(crewCatalog).length === 0, moneyKeys(crewCatalog).slice(0, 5).join(", "));
    for (const [who, id] of [["a designer", designer], ["the owner", owner]] as const) {
      const list = await as(id, () => fetchProducts());
      const row = Array.isArray(list) ? (list as Product[]).find((p) => p.id === cloth.id) : undefined;
      check(`${who} still reads the price, the cost and a shade's price`, row?.unitPrice === 45 && row.costPrice === 18 && row.variants[0]?.unitPrice === 50, said(row));
    }

    // The marketplace: the designer copies one row (the positive control of addToCatalog, below), so
    // a copy's source status can be asked as crew.
    const copy = await as(designer, () => addToCatalog(published[0].id));
    const copyId = copy && typeof copy === "object" && "productId" in copy ? (copy as { productId: string }).productId : "";
    check("a designer copies a supplier's row into the catalog", !!copyId, said(copy));
    const crewMarket = await as(crew, () => fetchMarketplace(SUPPLIER_ORG));
    check("crew's marketplace read carries no supplier price", Array.isArray(crewMarket) && (crewMarket as unknown[]).length === 2 && moneyKeys(crewMarket).length === 0, said(crewMarket));
    const crewShops = await as(crew, () => fetchMarketShops());
    check("…nor do the shop fronts", Array.isArray(crewShops) && moneyKeys(crewShops).length === 0, moneyKeys(crewShops).slice(0, 5).join(", "));
    const designerMarket = await as(designer, () => fetchMarketplace(SUPPLIER_ORG));
    check("a designer still reads the supplier's price", Array.isArray(designerMarket) && (designerMarket as { wholesalePrice?: number }[]).some((i) => i.wholesalePrice === 30), said(designerMarket));
    const crewSource = await as(crew, () => fetchSourceStatus(copyId));
    check("a copy's source status for crew: where it came from, never the price", !!crewSource && !(crewSource instanceof Error) && moneyKeys(crewSource).length === 0 && (crewSource as { supplierName: string }).supplierName !== "", said(crewSource));
    const designerSource = await as(designer, () => fetchSourceStatus(copyId));
    check("…and with the price for a designer", (designerSource as { wholesalePrice?: number } | null)?.wholesalePrice === 30, said(designerSource));

    // A venue's crew: the menu, priceless.
    const crewMenu = await as(venueCrew, () => fetchMenu());
    const crewPkg = (crewMenu as { packages?: { id: string; priceAdult: number; priceChild: number; priceVendor: number; minGuests: number; extras: { price: number; name: string }[] }[] }).packages?.find((p) => p.id === pkgId);
    check(
      "a venue's crew reads the package's courses and minimum, every price 0",
      !!crewPkg && crewPkg.priceAdult === 0 && crewPkg.priceChild === 0 && crewPkg.priceVendor === 0 && crewPkg.extras.every((x) => x.price === 0) && crewPkg.minGuests === 200 && crewPkg.extras[0]?.name === "בר",
      said(crewMenu),
    );
    const ownerMenu = await as(venueOwner, () => fetchMenu());
    check("…and the venue's owner the prices", (ownerMenu as { packages: { id: string; priceAdult: number }[] }).packages.find((p) => p.id === pkgId)?.priceAdult === 320, said(ownerMenu));

    // A supplier's crew: its inbox, with no unit cost on a line.
    const [linked] = await database.select({ id: suppliers.id }).from(suppliers).where(and(eq(suppliers.organizationId, ORG), eq(suppliers.linkedOrgId, SUPPLIER_ORG)));
    const orderId = randomUUID();
    await database.insert(orders).values({ id: orderId, organizationId: ORG, supplierId: linked.id, supplierOrgId: SUPPLIER_ORG, windowFrom: "2027-06-01", windowTo: "2027-06-01" });
    await database.insert(orderLines).values({ orderId, variantId: copyId, description: "אגרטל זכוכית", quantity: "12", unitLabel: "יח׳", unitCost: "30.00" });
    const crewInbox = await as(supplierCrew, () => fetchIncomingOrders());
    const crewOrder = Array.isArray(crewInbox) ? (crewInbox as { id: string; lines: unknown[] }[]).find((o) => o.id === orderId) : undefined;
    check("a supplier's crew reads its orders and their lines, never a unit cost", !!crewOrder && crewOrder.lines.length === 1 && moneyKeys(crewOrder).length === 0, said(crewInbox));
    const ownerInbox = await as(supplierOwner, () => fetchIncomingOrders());
    const ownerOrder = Array.isArray(ownerInbox) ? (ownerInbox as { id: string; lines: { unitCost?: number }[] }[]).find((o) => o.id === orderId) : undefined;
    check("…and the supplier's owner the price they quoted", ownerOrder?.lines[0]?.unitCost === 30, said(ownerInbox));

    // ── 2. Every catalog, marketplace, supplier and sourcing write refuses crew ──────────────────
    console.log("crew writes no catalog row (EVE-182)");
    const snapshot = async () =>
      JSON.stringify([
        await database.select().from(products).where(eq(products.organizationId, ORG)).orderBy(products.id),
        await database.select().from(productVariants).where(eq(productVariants.organizationId, ORG)).orderBy(productVariants.id),
        await database.select().from(suppliers).where(eq(suppliers.organizationId, ORG)).orderBy(suppliers.id),
      ]);
    const before = await snapshot();
    const spareSupplier = randomUUID();
    const writes: [string, () => Promise<unknown>][] = [
      ["saveProduct", () => saveProduct({ ...cloth, name: "crew was here", unitPrice: 1 })],
      ["importProducts", () => importProducts([product("crew import")])],
      ["removeProduct", () => removeProduct(rented.id)],
      ["installStageBasics", () => installStageBasics()],
      ["installStageParts", () => installStageParts()],
      ["addToCatalog", () => addToCatalog(published[1].id)],
      ["acceptSourcePrice", () => acceptSourcePrice(copyId)],
      ["assignSupplier", () => assignSupplier(cloth.id, supplierId)],
      ["assignSupplierMany", () => assignSupplierMany([cloth.id, rented.id], supplierId)],
      ["setSourcing", () => setSourcing([cloth.id], { stockKind: "consumable" })],
      ["saveSupplier", () => saveSupplier({ id: spareSupplier, name: "crew's supplier" })],
      ["removeSupplier", () => removeSupplier(supplierId)],
    ];
    for (const [name, call] of writes) {
      const out = await as(crew, call);
      check(`crew is refused ${name}, by the role's throw`, refused(out), said(out));
    }
    check("…and the catalog and the suppliers are exactly as they were", (await snapshot()) === before);

    // ── 3. The stock count: crew's one catalog write ─────────────────────────────────────────────
    console.log("crew counts the stock (EVE-182)");
    const [rowBefore] = await database.select().from(products).where(eq(products.id, cloth.id));
    const counted = await as(crew, () => saveStockCount(cloth.id, 52));
    const [rowAfter] = await database.select().from(products).where(eq(products.id, cloth.id));
    check("crew saves a stock count", !!counted && !(counted instanceof Error) && !isError(counted) && rowAfter.stockQty === 52, said(counted));
    const { stockQty: _a, updatedAt: _b, ...restBefore } = rowBefore;
    const { stockQty: _c, updatedAt: _d, ...restAfter } = rowAfter;
    check("…which writes that column and nothing else", JSON.stringify(restBefore) === JSON.stringify(restAfter));
    check("…and answers with the catalog, priceless", isList((counted as { products?: unknown }).products) && moneyKeys(counted).length === 0, moneyKeys(counted).slice(0, 5).join(", "));
    // A third argument is no way in: the action reads two.
    const smuggled = await as(crew, () => (saveStockCount as unknown as (...a: unknown[]) => Promise<unknown>)(cloth.id, 53, { unitPrice: 1, name: "crew" }));
    const [rowSmuggled] = await database.select().from(products).where(eq(products.id, cloth.id));
    check("…a request that adds fields changes only the count", worked(smuggled) && rowSmuggled.stockQty === 53 && rowSmuggled.unitPrice === rowBefore.unitPrice && rowSmuggled.name === rowBefore.name, said(smuggled));
    const fraction = await as(crew, () => saveStockCount(cloth.id, 2.5));
    check("a count that is not whole is answered `{ error }`, in words", isError(fraction) && fraction.error.includes("שלם"), said(fraction));
    const notOwned = await as(crew, () => saveStockCount(rented.id, 5));
    check("a rented row keeps no count: refused", notOwned instanceof Error, said(notOwned));
    const cleared = await as(crew, () => saveStockCount(cloth.id, null));
    const [rowCleared] = await database.select({ stockQty: products.stockQty }).from(products).where(eq(products.id, cloth.id));
    check("…and null is \"לא נספר\"", worked(cleared) && rowCleared.stockQty === null, said(cleared));
    for (const [who, id] of [["a designer", designer], ["the owner", owner]] as const) {
      const out = await as(id, () => saveStockCount(cloth.id, 40));
      check(`${who} counts the stock too`, worked(out), said(out));
    }

    // A drawer left open on the row (EVE-192): it holds the count it was opened with, and a save of
    // another field must not write that count back over the one crew saved in the meantime.
    console.log("a drawer left open keeps crew's count (EVE-192)");
    const opened = await as(designer, () => fetchProducts());
    const stale = isList(opened) ? (opened as Product[]).find((p) => p.id === cloth.id) : undefined;
    check("the designer's drawer opens on the row, counted 40", stale?.stockQty === 40, said(stale));
    if (stale) {
      const recount = await as(crew, () => saveStockCount(cloth.id, 15));
      check("crew counts 15 while that drawer is open", worked(recount), said(recount));
      const renamed = await as(designer, () => saveProduct({ ...stale, name: "מפת קטיפה (שם חדש)" }));
      const [afterRename] = await database.select({ stockQty: products.stockQty, name: products.name }).from(products).where(eq(products.id, cloth.id));
      check("the stale drawer saves another field: the name lands, and the count stays crew's 15", worked(renamed) && afterRename.name === "מפת קטיפה (שם חדש)" && afterRename.stockQty === 15, said({ renamed, afterRename }));
      const typed = await as(designer, () => saveProduct({ ...stale, name: "מפת קטיפה (שם חדש)", stockQty: 60 }, { stockChanged: true }));
      const [afterTyped] = await database.select({ stockQty: products.stockQty }).from(products).where(eq(products.id, cloth.id));
      check("…and a drawer whose count WAS changed writes it", worked(typed) && afterTyped.stockQty === 60, said({ typed, afterTyped }));
      const fresh = product("מפה חדשה (בדיקת צוות)", { stockQty: 7 } as Partial<Product>);
      const created = await as(designer, () => saveProduct(fresh));
      const [freshRow] = await database.select({ stockQty: products.stockQty }).from(products).where(eq(products.id, fresh.id));
      check("…while a NEW row is stored with its count, whatever the save says", worked(created) && freshRow?.stockQty === 7, said({ created, freshRow }));
      const odd = await as(designer, () => (saveProduct as unknown as (...a: unknown[]) => Promise<unknown>)({ ...stale, stockQty: 61 }, { stockChanged: "yes" }));
      check("a save whose options are no options is refused by a throw", odd instanceof Error, said(odd));
    }

    // A supplier's catalog keeps no count (keepsStockCount, ./stock-dialog.tsx), and the action says so
    // too (EVE-192): its own owned row is refused, for the owner as for crew, and the row is as it was.
    console.log("a supplier keeps no stock count (EVE-192)");
    for (const [who, id] of [["a supplier's owner", supplierOwner], ["a supplier's crew", supplierCrew]] as const) {
      const out = await as(id, () => saveStockCount(published[0].id, 9));
      const [row] = await database.select({ stockQty: products.stockQty }).from(products).where(eq(products.id, published[0].id));
      check(`${who} is refused a count on the supplier's own row, by a throw`, out instanceof Error && /only a studio's catalog keeps a stock count/.test(out.message) && row.stockQty === null, said({ out, row }));
    }
    // …nor a VENUE's (EVE-196): the action asks whether the business is a studio, not whether it is a
    // supplier, so a venue's own owned row is refused the same way, for its owner as for its crew.
    console.log("a venue keeps no stock count either (EVE-196)");
    const hallRow = product("שולחן של האולם (בדיקת צוות)", { stockKind: "owned" } as Partial<Product>);
    await database.insert(products).values(toProductRow(hallRow, VENUE_ORG));
    for (const [who, id] of [["a venue's owner", venueOwner], ["a venue's crew", venueCrew]] as const) {
      const out = await as(id, () => saveStockCount(hallRow.id, 9));
      const [row] = await database.select({ stockQty: products.stockQty }).from(products).where(eq(products.id, hallRow.id));
      check(`${who} is refused a count on the venue's own row, by a throw`, out instanceof Error && /only a studio's catalog keeps a stock count/.test(out.message) && row.stockQty === null, said({ out, row }));
    }

    // Who asks comes before what is asked (EVE-196), as in every other action: a signed-out count of 2.5
    // is refused by a throw, never answered with the Hebrew `{ error }` a signed-in person can correct.
    // (Signed out here = no person at all: the script's stand-in for a request with no cookie.)
    console.log("a signed-out count is refused before it is read (EVE-196)");
    const [beforeOut] = await database.select({ stockQty: products.stockQty }).from(products).where(eq(products.id, cloth.id));
    for (const count of [2.5, -1, 12] as const) {
      let out: unknown;
      try {
        out = await saveStockCount(cloth.id, count);
      } catch (e) {
        out = e instanceof Error ? e : new Error(String(e));
      }
      check(`a signed-out count of ${count} is refused by a throw, not answered with { error }`, out instanceof Error, said(out));
    }
    const [afterOut] = await database.select({ stockQty: products.stockQty }).from(products).where(eq(products.id, cloth.id));
    check("…and the count is as it was", afterOut.stockQty === beforeOut.stockQty, said({ beforeOut, afterOut }));

    // ── 4. Crew deletes events; the books still refuse ───────────────────────────────────────────
    console.log("crew deletes events (Ravid, 2026-12-25)");
    const deleted = await as(crew, () => deleteEvent(eventId));
    const [gone] = await database.select({ id: events.id }).from(events).where(eq(events.id, eventId));
    check("crew deletes an event", Array.isArray(deleted) && !gone, said(deleted));
    // An event with a billing document: refused for crew AND the owner, with the same sentence.
    const bookedId = randomUUID();
    const booked = await as(owner, () => saveEvent({ id: bookedId, clientName: "לקוח עם ספרים", phone: "050-0000001", date: "2027-07-01", zoneIds: [], zonesLabel: "", guests: 80, step: 0, createdAt: Date.now() } as never));
    check("an event to keep in the books (the seed)", Array.isArray(booked), said(booked));
    // Written straight in, not issued: what deleteEvent asks is only whether one exists.
    await database.insert(billingDocuments).values({
      organizationId: ORG,
      eventId: bookedId,
      kind: "order",
      series: "order",
      number: 1,
      documentDate: "2027-01-01",
      customer: { name: "לקוח עם ספרים", address: "" },
      lines: [],
      totals: { net: 100, vat: 0, gross: 100 },
      contentHash: "verify-crew",
    } as never);
    for (const [who, id] of [["crew", crew], ["the owner", owner]] as const) {
      const out = await as(id, () => deleteEvent(bookedId));
      check(`${who} is refused deleting an event with billing documents, in words`, isError(out) && out.error.includes("מסמכי חיוב"), said(out));
    }

    // ── 5. The positive control: every refused write works for a designer and for the owner ─────
    console.log("designers and owners still edit the catalog");
    for (const [who, id] of [["a designer", designer], ["the owner", owner]] as const) {
      const fresh = product(`פריט של ${who}`, { unitPrice: 10 } as Partial<Product>);
      const freshSupplier = randomUUID();
      const control: [string, () => Promise<unknown>, (out: unknown) => boolean][] = [
        ["saveProduct", () => saveProduct({ ...cloth, name: `מפת קטיפה (${who})` }), (out) => worked(out)],
        ["importProducts", () => importProducts([fresh]), (out) => isList(out) && (out as Product[]).some((p) => p.id === fresh.id)],
        ["removeProduct", () => removeProduct(fresh.id), (out) => worked(out) && !(out as { products: Product[] }).products.some((p) => p.id === fresh.id)],
        ["installStageBasics", () => installStageBasics(), (out) => isList(out)],
        ["installStageParts", () => installStageParts(), (out) => isList(out)],
        ["addToCatalog", () => addToCatalog(published[1].id), (out) => worked(out) && typeof (out as { productId?: unknown }).productId === "string"],
        ["acceptSourcePrice", () => acceptSourcePrice(copyId), (out) => isList(out)],
        ["assignSupplier", () => assignSupplier(cloth.id, supplierId), (out) => worked(out)],
        ["assignSupplierMany", () => assignSupplierMany([cloth.id, rented.id], supplierId), (out) => worked(out)],
        ["setSourcing", () => setSourcing([cloth.id], { stockKind: "owned" }), (out) => worked(out)],
        ["saveSupplier", () => saveSupplier({ id: freshSupplier, name: `ספק של ${who}` }), (out) => isList(out)],
        ["removeSupplier", () => removeSupplier(freshSupplier), (out) => worked(out)],
      ];
      for (const [name, call, ok] of control) {
        const out = await as(id, call);
        check(`${who} still calls ${name}`, ok(out), said(out));
      }
    }
    const [assigned] = await database.select({ supplierId: products.supplierId }).from(products).where(eq(products.id, cloth.id));
    check("…and their writes landed (the row names the supplier)", assigned.supplierId === supplierId);
    const crewSuppliers = await as(crew, () => fetchSuppliers());
    check("crew still reads the suppliers' names (a product's sheet names one)", isList(crewSuppliers) && (crewSuppliers as { id: string }[]).some((s) => s.id === supplierId), said(crewSuppliers));
  } finally {
    actAsUserForScript(null);
    actAsOrgForScript(ORG);
    const orgs = [ORG, SUPPLIER_ORG, VENUE_ORG];
    await database.delete(billingDocuments).where(eq(billingDocuments.organizationId, ORG));
    await database.delete(orders).where(eq(orders.organizationId, ORG));
    await database.delete(products).where(inArray(products.organizationId, orgs));
    await database.delete(productVariants).where(inArray(productVariants.organizationId, orgs));
    await database.delete(suppliers).where(eq(suppliers.organizationId, ORG));
    await database.delete(events).where(eq(events.organizationId, ORG));
    await database.delete(menuPackages).where(eq(menuPackages.organizationId, VENUE_ORG));
    await database.delete(menuDishes).where(eq(menuDishes.organizationId, VENUE_ORG));
    await database.delete(studioSettings).where(inArray(studioSettings.organizationId, orgs));
    await database.delete(users).where(inArray(users.organizationId, orgs));
    // audit_log has no foreign key (a record outlives its people): its rows go by hand.
    await database.delete(auditLog).where(inArray(auditLog.organizationId, orgs));
    await database.delete(organizations).where(inArray(organizations.id, orgs));
    console.log("orgs removed");
  }

  if (failures) {
    console.error(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("\ncrew catalog verify passed");
  process.exit(0);
}

function isList(v: unknown): v is unknown[] {
  return Array.isArray(v);
}

main().catch((err) => {
  console.error("crew catalog verify failed:", err);
  process.exit(1);
});
