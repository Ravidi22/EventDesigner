// The public inquiry form against a real LOCAL Postgres:
//
//   npm run db:verify:inquiries
//
// A stranger's inquiry arrives, who reads it, what the limits stop, and the event it is opened as. Builds
// THROWAWAY organisations and deletes them in a `finally`.
import "@/lib/db/isolation/env"; // FIRST: turns every outside service off
import { eq, inArray } from "drizzle-orm";
import { closeBusiness } from "@/lib/account/actions";
import { actAsUserForScript } from "@/lib/auth/session";
import { fetchProducts, saveProduct } from "@/lib/catalog/actions";
import type { Product } from "@/lib/catalog/types";
import { db } from "@/lib/db";
import { refusal } from "@/lib/db/isolation/env";
import { designDocuments, events, inquiries, inquiryForms, notifications, organizations, products, quoteDrafts, studioSettings, users } from "@/lib/db/schema";
import { deleteEvent } from "@/lib/events/actions";
import { closeInquiry, deleteInquiry, fetchInquiries, fetchInquiryForm, openInquiry, saveInquiryForm, savePhotoConsent, sendInquiry } from "@/lib/inquiries/actions";
import { publicForm } from "@/lib/inquiries/public-read";
import { PER_FORM_HOUR } from "@/lib/inquiries/rules";

const refused = refusal(process.env.DATABASE_URL, false);
if (refused) {
  console.error(refused);
  process.exit(1);
}

let failures = 0;
function check(label: string, ok: boolean, detail: unknown = "") {
  if (ok) return console.log(`  ok   ${label}`);
  failures++;
  console.error(`  FAIL ${label}${detail === "" ? "" : ` - ${JSON.stringify(detail)}`}`);
}
const throws = (run: () => Promise<unknown>): Promise<boolean> => run().then(() => false, () => true);

async function main() {
  const database = db();
  const id = () => crypto.randomUUID();
  const stamp = Date.now();
  const [studio, other, supplier] = [id(), id(), id()];
  const day = `${new Date().getFullYear() + 1}-05-12`;
  const orgs = [studio, other, supplier];
  const [owner, designer, crew, stranger, maker] = [id(), id(), id(), id(), id()];
  await database.insert(organizations).values([{ id: studio, name: "אירית עיצובים", kind: "studio" }, { id: other, name: "סטודיו אחר", kind: "studio" }, { id: supplier, name: "ספק", kind: "supplier" }]);
  const person = (uid: string, org: string, who: string, role: "owner" | "designer" | "crew") => ({ id: uid, organizationId: org, kind: "studio" as const, email: `verify-inquiries-${who}-${stamp}@example.test`, name: who, role, state: "active" as const });
  await database.insert(users).values([person(owner, studio, "owner", "owner"), person(designer, studio, "designer", "designer"), person(crew, studio, "crew", "crew"), person(stranger, other, "stranger", "owner"), person(maker, supplier, "maker", "owner")]);

  try {
    actAsUserForScript(owner);
    const product = (name: string, over: Partial<Product>): Product => ({ id: id(), name, category: "chairs", layer: "floor", dimensions: { widthMm: 400, depthMm: 400, heightMm: 900 }, categoryFields: {}, styleTags: [], variants: [], ...over }) as Product;
    const chair = product("כיסא קיארי", { unitPrice: 25, costPrice: 7, stockQty: 311 } as Partial<Product>);
    const lamp = product("נברשת", { category: "chandeliers", layer: "ceiling", unitPrice: 900 } as Partial<Product>);
    const hidden = product("לא בטופס", { unitPrice: 5 } as Partial<Product>);
    for (const p of [chair, lamp, hidden]) {
      const r = await saveProduct(p);
      if (r && "error" in r) throw new Error(String(r.error));
    }
    // The lamp was taken from the supplier, photo and all.
    const photo = `/api/files/${studio}/product/${id()}.jpg`;
    await database.update(products).set({ sourceOrgId: supplier, imageUrl: photo }).where(eq(products.id, lamp.id));

    // ── the form ──
    check("no form was made: nothing is on", (await fetchInquiryForm()).form.enabled === false && (await fetchInquiryForm()).form.url === null);
    check("a form with nothing on it cannot be turned on", "error" in (await saveInquiryForm({ enabled: true, productIds: [] })));
    const form = { enabled: true, showPrices: false, intro: "שלום", productIds: [lamp.id, chair.id] };
    const saved = await saveInquiryForm(form);
    if ("error" in saved) throw new Error(saved.error);
    const code = saved.url!.split("/").pop()!;
    const shown = await publicForm(code);
    check("it answers at its address, in the studio's order", shown?.items.map((i) => i.name).join() === "נברשת,כיסא קיארי", shown);
    const text = JSON.stringify(shown);
    check("no price, cost, count or business id leaves with it", !/900|25|311|costPrice|stock/i.test(text.replace(/[0-9a-f-]{36}/g, "")) && !orgs.some((o) => text.includes(o)), shown);
    check("the supplier's photo is not shown: nobody said it may be", shown?.items[0].image === null);
    actAsUserForScript(maker);
    await savePhotoConsent(true);
    check("…the supplier says yes, and it is", ((await publicForm(code))?.items[0].image ?? "").includes(studio));
    check("a studio cannot say it for them", (actAsUserForScript(owner), await throws(() => savePhotoConsent(true))));
    await saveInquiryForm({ ...form, showPrices: true });
    check("prices on: the client's price", (await publicForm(code))?.items[0].price === 900);
    check("…the address is the same one", ((await saveInquiryForm({ ...form, showPrices: true })) as { url: string }).url === saved.url);
    actAsUserForScript(designer);
    check("a designer reads the form and cannot publish it", (await fetchInquiryForm()).form.enabled && (await throws(() => saveInquiryForm(form))));
    actAsUserForScript(crew);
    check("crew reads neither the form nor the inquiries", (await throws(() => fetchInquiryForm())) && (await throws(() => fetchInquiries())));

    // ── a stranger sends it ──
    actAsUserForScript(null);
    const couple = { name: "נועה ואיתי", phone: "050-1234567", email: "noa@example.test", eventType: "חתונה", date: day, guests: 200, place: "חיפה", message: "אוהבים לבן", productIds: [chair.id, lamp.id, hidden.id] };
    const first = await sendInquiry(code, couple);
    check("sent, with nobody signed in", "ok" in first, first);
    check("a field left empty is named", (((await sendInquiry(code, { ...couple, phone: "" })) as { errors?: { phone?: string } }).errors?.phone ?? "") !== "");
    check("a script that fills the hidden field hears 'sent'", "ok" in (await sendInquiry(code, couple, { trap: "http://x" })));
    check("an address that is none says so", "error" in (await sendInquiry("zzzzzzzzzz", couple)) && "error" in (await sendInquiry({ $ne: 1 } as never, couple)));
    const rows = await database.select().from(inquiries).where(eq(inquiries.organizationId, studio));
    check("one arrived, and only one", rows.length === 1, rows.length);
    check("…with the items of the form, and not one that is not on it", rows[0].picks.map((p) => p.productId).sort().join() === [chair.id, lamp.id].sort().join(), rows[0].picks);
    const told = await database.select().from(notifications).where(eq(notifications.organizationId, studio));
    check("the owner and the designer are told, and crew is not", told.map((n) => n.userId).sort().join() === [owner, designer].sort().join(), told.length);

    // ── the studio reads and opens it ──
    actAsUserForScript(designer);
    const [inquiry] = await fetchInquiries();
    const chairs = inquiry.lines.find((l) => l.productId === chair.id)!;
    check("it reads as a draft: a chair a guest at today's price", chairs.quantity === 200 && chairs.price === 25, chairs);
    actAsUserForScript(stranger);
    check("another studio sees none of it", (await fetchInquiries()).length === 0 && (await throws(() => openInquiry(inquiry.id, {}))) && (await throws(() => deleteInquiry(inquiry.id))) && (await throws(() => closeInquiry(inquiry.id, true))));
    actAsUserForScript(designer);
    await closeInquiry(inquiry.id, true);
    check("set aside", (await fetchInquiries())[0].closed);
    const opened = await Promise.all([openInquiry(inquiry.id, { [chair.id]: 210 }), openInquiry(inquiry.id, { [chair.id]: 210 })]);
    const mine = await database.select().from(events).where(eq(events.organizationId, studio));
    check("opened by two at once: one event", mine.length === 1 && opened[0].eventId === opened[1].eventId, mine.length);
    const event = mine[0];
    check("…it has what they wrote", event.clientName === "נועה ואיתי" && event.guests === 200 && event.eventDate === day && event.eventType === "חתונה" && !event.confirmedAt, event);
    const [draft] = await database.select().from(quoteDrafts).where(eq(quoteDrafts.eventId, event.id));
    const line = draft.layout.extras.find((e) => e.productId === chair.id);
    check("…and its draft quote, by the count the designer typed", draft.layout.extras.length === 2 && line?.price === 210 * 25 && !!line.label.includes("210"), draft.layout.extras);
    check("…and a drawing to issue it on", (await database.select().from(designDocuments).where(eq(designDocuments.eventId, event.id))).length === 1);
    check("the inquiry points at it, and is set aside no more", (await fetchInquiries())[0].eventId === event.id && !(await fetchInquiries())[0].closed);
    actAsUserForScript(owner);
    await deleteEvent(event.id);
    check("the event deleted: the inquiry waits again", (await fetchInquiries())[0].eventId === null);
    await deleteInquiry(inquiry.id);
    check("the inquiry deleted for good", (await database.select().from(inquiries).where(eq(inquiries.organizationId, studio))).length === 0);

    // ── what stops it ──
    actAsUserForScript(null);
    let sent = 0;
    for (let i = 0; i < PER_FORM_HOUR + 3; i++) if ("ok" in (await sendInquiry(code, { ...couple, name: `זוג ${i}` }))) sent++;
    check("a flood stops at the form's hour", sent < PER_FORM_HOUR + 1 && sent >= PER_FORM_HOUR - 2, sent);
    actAsUserForScript(owner);
    const chairRow = (await fetchProducts()).find((p) => p.id === chair.id)!;
    await database.update(products).set({ archived: true }).where(eq(products.id, chairRow.id));
    check("an item taken out of the catalog leaves the form", (await publicForm(code))?.items.length === 1);
    await saveInquiryForm({ ...form, enabled: false });
    check("turned off: nothing answers, and nothing is taken", (await publicForm(code)) === null && "error" in (await sendInquiry(code, couple)));
    await saveInquiryForm({ ...form, productIds: [lamp.id] });
    check("…on again at the same address", (await publicForm(code)) !== null);
    const closed = await closeBusiness({ confirmName: "אירית עיצובים" });
    if ("error" in closed) throw new Error(closed.error);
    check("the business closed: nothing answers", (await publicForm(code)) === null && "error" in (await sendInquiry(code, couple)));
  } finally {
    actAsUserForScript(null);
    for (const t of [notifications, quoteDrafts, designDocuments, inquiries, inquiryForms, events, products, studioSettings, users]) await database.delete(t).where(inArray(t.organizationId, orgs)).catch((e) => console.error(String(e)));
    await database.delete(organizations).where(inArray(organizations.id, orgs));
  }
  console.log(failures ? `\n${failures} failed` : "\nall good");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
