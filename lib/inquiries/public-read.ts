// What /inquiry/<code> shows a stranger. PLAIN, never "use server": the page awaits it, and the send action
// (./actions.ts) asks `liveForm` the same question. A closed business, a form turned off and a code that
// never existed all answer null, so the page says one thing for all of them.
import { and, eq } from "drizzle-orm";
import { notClosed } from "@/lib/account/closure";
import { db } from "@/lib/db";
import { inquiryForms, organizations, studioSettings } from "@/lib/db/schema";
import { readItems, type ReadItem } from "./items";
import { CODE_RE, type FormItem, type PublicForm } from "./rules";

export async function liveForm(code: unknown) {
  if (typeof code !== "string" || !CODE_RE.test(code)) return null;
  const [row] = await db()
    .select({
      organizationId: inquiryForms.organizationId,
      showPrices: inquiryForms.showPrices,
      intro: inquiryForms.intro,
      productIds: inquiryForms.productIds,
      orgName: organizations.name,
      businessName: studioSettings.businessName,
      phone: studioSettings.phone,
      logoUrl: studioSettings.logoUrl,
    })
    .from(inquiryForms)
    .innerJoin(organizations, eq(organizations.id, inquiryForms.organizationId))
    .leftJoin(studioSettings, eq(studioSettings.organizationId, inquiryForms.organizationId))
    .where(and(eq(inquiryForms.code, code), eq(inquiryForms.enabled, true), eq(organizations.kind, "studio"), notClosed(inquiryForms.organizationId)))
    .limit(1);
  return row ?? null;
}

/** One item for the public: nothing leaves that is not named here. */
export function publicItem(i: ReadItem, showPrices: boolean): FormItem {
  return {
    id: i.id,
    name: i.name,
    group: i.group,
    image: i.photoHeld ? null : i.image,
    ...(showPrices && i.low !== null ? { price: i.low, unit: i.unit, ...(i.high !== i.low ? { from: true as const } : {}) } : {}),
  };
}

export async function publicForm(code: unknown): Promise<PublicForm | null> {
  const row = await liveForm(code);
  if (!row) return null;
  const items = await readItems(row.organizationId, row.productIds);
  return {
    studioName: row.businessName?.trim() || row.orgName,
    logo: row.logoUrl,
    phone: row.phone ?? "",
    intro: row.intro,
    items: items.map((i) => publicItem(i, row.showPrices)),
  };
}
