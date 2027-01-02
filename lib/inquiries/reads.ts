// The studio's inquiries as its screens read them. PLAIN, never "use server": the organisation is TRUSTED, and
// whoever calls has already asked that the person sees money (moneyActor, or the page's own session).
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { inquiries } from "@/lib/db/schema";
import { readItems } from "./items";
import { suggestedQuantity, type DraftLine, type Inquiry } from "./rules";

type Row = typeof inquiries.$inferSelect;

/** The rows with each pick as the quote would count it today. */
export async function withLines(organizationId: string, rows: readonly Row[]): Promise<Inquiry[]> {
  const items = new Map((await readItems(organizationId, [...new Set(rows.flatMap((r) => r.picks.map((p) => p.productId)))])).map((i) => [i.id, i]));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    email: r.email,
    eventType: r.eventType,
    date: r.eventDate ?? "",
    guests: r.guests,
    place: r.place,
    message: r.message,
    createdAt: r.createdAt.toISOString(),
    eventId: r.eventId,
    closed: r.closedAt !== null,
    lines: r.picks.map((p): DraftLine => {
      const i = items.get(p.productId);
      return { productId: p.productId, name: p.name, image: i?.image ?? null, price: i?.price ?? null, unit: i?.unit ?? "unit", quantity: i ? suggestedQuantity(i, r.guests) : 1 };
    }),
  }));
}

const LIST_MAX = 300;

/** Newest first. `waiting`: only the ones nobody opened or set aside yet, which is what the dashboard shows. */
export async function readInquiries(organizationId: string, { waiting = false } = {}): Promise<Inquiry[]> {
  const mine = eq(inquiries.organizationId, organizationId);
  const rows = await db()
    .select()
    .from(inquiries)
    .where(waiting ? and(mine, isNull(inquiries.eventId), isNull(inquiries.closedAt)) : mine)
    .orderBy(desc(inquiries.createdAt))
    .limit(LIST_MAX);
  return withLines(organizationId, rows);
}
