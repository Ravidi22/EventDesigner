"use server";
// The inquiry form (lib/inquiries): `sendInquiry` is the one action here that a stranger may call; every other
// export is the studio's. An inquiry is a person's name, phone and wishes, and its draft has prices: owners and
// designers only (moneyActor), and the form itself is the OWNER's to publish.
import { createHash, randomInt } from "node:crypto";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { appOrigin } from "@/lib/app-url";
import { refuseBots } from "@/lib/bot-check/refuse";
import { clientIpOf } from "@/lib/bot-check/rules";
import { israelDay } from "@/lib/client-messages/rules";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/db/org";
import { revalidateEvents, revalidateInquiries } from "@/lib/db/revalidate";
import { inquiries, inquiryForms, products, quoteDrafts, studioSettings } from "@/lib/db/schema";
import { spendWindow } from "@/lib/db/spend-window";
import { writeEvent } from "@/lib/events/event-write";
import { notify, studioRecipients } from "@/lib/notifications/write";
import { DEFAULT_LAYOUT, normalizeLayout } from "@/lib/quotes/layout";
import { seedEventDocument } from "@/lib/studio/sketch-actions";
import { moneyActor } from "@/lib/team/role-guard";
import { readItems } from "./items";
import { liveForm } from "./public-read";
import {
  CODE_ALPHABET,
  PER_FORM_HOUR,
  PER_SENDER_HOUR,
  cleanForm,
  cleanInquiry,
  cleanQuantities,
  draftExtras,
  isId,
  suggestedQuantity,
  type DraftLine,
  type Inquiry,
  type InquiryField,
  type InquiryFormSettings,
} from "./rules";

// ── A stranger's ────────────────────────────────────────────────────────────────────────────────

export type SendResult = { ok: true } | { error: string; errors?: Partial<Record<InquiryField, string>> };

const GONE = "הטופס הזה כבר לא פעיל. פנו ישירות לסטודיו.";
const TOO_MANY = "נשלחו מכאן יותר מדי פניות. נסו שוב בעוד שעה, או התקשרו לסטודיו.";

/** None outside a request (lib/db/verify-inquiries.ts), where there is no sender and the form's own limit holds. */
async function senderIp(): Promise<string | undefined> {
  try {
    const incoming = await headers();
    return clientIpOf(incoming.get("x-forwarded-for"), incoming.get("x-real-ip"));
  } catch {
    return undefined;
  }
}

/** PUBLIC. `trap` is a field no person sees: a script that fills it is told its inquiry was sent. */
export async function sendInquiry(code: string, value: unknown, guard: { botToken?: string; trap?: string } = {}): Promise<SendResult> {
  const form = await liveForm(code);
  if (!form) return { error: GONE };
  const said = guard && typeof guard === "object" ? guard : {};
  if (said.trap) return { ok: true };
  const cleaned = cleanInquiry(value, israelDay(new Date()));
  if ("errors" in cleaned) return { error: "חסרים פרטים בטופס", errors: cleaned.errors };
  const refused = await refuseBots(said.botToken, "inquiry");
  if (refused) return { error: refused };

  // The sender first: one address at its limit must not use up the form's.
  const ip = await senderIp();
  const digest = (v: string) => createHash("sha256").update(v).digest("hex").slice(0, 40);
  if (ip && "retryAfter" in (await spendWindow(`inquiry:from:${digest(`${form.organizationId} ${ip}`)}`, 3600, PER_SENDER_HOUR))) return { error: TOO_MANY };
  if ("retryAfter" in (await spendWindow(`inquiry:form:${digest(form.organizationId)}`, 3600, PER_FORM_HOUR))) return { error: TOO_MANY };

  const { input } = cleaned;
  // Only what stands on THIS form can be marked.
  const items = await readItems(form.organizationId, form.productIds.filter((id) => input.productIds.includes(id)));
  await db()
    .insert(inquiries)
    .values({
      organizationId: form.organizationId,
      name: input.name,
      phone: input.phone,
      email: input.email,
      eventType: input.eventType,
      eventDate: input.date || null,
      guests: input.guests,
      place: input.place,
      message: input.message,
      picks: items.map((i) => ({ productId: i.id, name: i.name })),
    });
  await notify(await studioRecipients(form.organizationId), {
    kind: "inquiry.received",
    organizationId: form.organizationId,
    eventId: null,
    payload: { actorName: input.name, changes: items.length, ...(input.date ? { dueDate: input.date } : {}) },
  });
  return { ok: true };
}

// ── The studio's ────────────────────────────────────────────────────────────────────────────────

async function studioActor(): Promise<Actor> {
  const actor = await moneyActor();
  if (actor.organizationKind !== "studio") throw new Error("only a studio has an inquiry form");
  return actor;
}

const urlOf = (code: string): string => {
  const path = `/inquiry/${code}`;
  const origin = appOrigin();
  return origin ? origin + path : path;
};

async function readForm(organizationId: string): Promise<InquiryFormSettings> {
  const [row] = await db().select().from(inquiryForms).where(eq(inquiryForms.organizationId, organizationId)).limit(1);
  return row
    ? { enabled: row.enabled, showPrices: row.showPrices, intro: row.intro, productIds: row.productIds, url: urlOf(row.code) }
    : { enabled: false, showPrices: false, intro: "", productIds: [], url: null };
}

export interface FormView {
  form: InquiryFormSettings;
  /** Of the business's rows, the ones whose photo the form leaves out: a supplier's, who has not agreed. */
  photosHeld: string[];
}

export async function fetchInquiryForm(): Promise<FormView> {
  const { organizationId } = await studioActor();
  const [form, copied] = await Promise.all([
    readForm(organizationId),
    db()
      .select({ id: products.id, yes: studioSettings.photosOnForms, sourceOrgId: products.sourceOrgId })
      .from(products)
      .leftJoin(studioSettings, eq(studioSettings.organizationId, products.sourceOrgId))
      .where(eq(products.organizationId, organizationId)),
  ]);
  return { form, photosHeld: copied.filter((p) => p.sourceOrgId !== null && p.yes !== true).map((p) => p.id) };
}

const newCode = () => Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

/** The OWNER's alone: it puts the business's catalog, and its prices, in front of anyone. */
export async function saveInquiryForm(value: unknown): Promise<InquiryFormSettings | { error: string }> {
  const { organizationId, role } = await studioActor();
  if (role !== "owner") throw new Error("not allowed: only the owner publishes the inquiry form");
  const clean = cleanForm(value);
  const own = new Set(
    clean.productIds.length
      ? (await db().select({ id: products.id }).from(products).where(and(eq(products.organizationId, organizationId), eq(products.archived, false), inArray(products.id, clean.productIds)))).map((r) => r.id)
      : [],
  );
  const set = { ...clean, productIds: clean.productIds.filter((id) => own.has(id)) };
  if (set.enabled && !set.productIds.length) return { error: "בחרו לפחות פריט אחד לפני שמפעילים את הטופס" };
  await db()
    .insert(inquiryForms)
    .values({ organizationId, code: newCode(), ...set })
    .onConflictDoUpdate({ target: inquiryForms.organizationId, set: { ...set, updatedAt: new Date() } });
  return readForm(organizationId);
}

type Row = typeof inquiries.$inferSelect;

/** The rows with each pick as the quote would count it today. */
async function withLines(organizationId: string, rows: readonly Row[]): Promise<Inquiry[]> {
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

export async function fetchInquiries(): Promise<Inquiry[]> {
  const { organizationId } = await studioActor();
  const rows = await db().select().from(inquiries).where(eq(inquiries.organizationId, organizationId)).orderBy(desc(inquiries.createdAt)).limit(LIST_MAX);
  return withLines(organizationId, rows);
}

const ownInquiry = (organizationId: string, id: string) => and(eq(inquiries.id, id), eq(inquiries.organizationId, organizationId));

/** Set aside as not relevant, or brought back. */
export async function closeInquiry(id: string, closed: boolean): Promise<void> {
  const { organizationId } = await studioActor();
  if (!isId(id)) throw new Error("id must be a uuid");
  const done = await db()
    .update(inquiries)
    .set({ closedAt: closed === true ? new Date() : null })
    .where(ownInquiry(organizationId, id))
    .returning({ id: inquiries.id });
  if (!done.length) throw new Error("inquiry not found");
  revalidateInquiries();
}

/** For good: the person's details go with it. An event it was opened as stays. */
export async function deleteInquiry(id: string): Promise<void> {
  const { organizationId } = await studioActor();
  if (!isId(id)) throw new Error("id must be a uuid");
  const done = await db().delete(inquiries).where(ownInquiry(organizationId, id)).returning({ id: inquiries.id });
  if (!done.length) throw new Error("inquiry not found");
  revalidateInquiries();
}

/** Open it as an event whose draft quote holds the picks. The event, its draft and the inquiry's link to it are
 *  ONE transaction: pressed twice, or by two designers at once, it is one event. */
export async function openInquiry(id: string, quantities: unknown): Promise<{ eventId: string }> {
  const { organizationId } = await studioActor();
  if (!isId(id)) throw new Error("id must be a uuid");
  const [row] = await db().select().from(inquiries).where(ownInquiry(organizationId, id)).limit(1);
  if (!row) throw new Error("inquiry not found");
  if (row.eventId) return { eventId: row.eventId };

  const [inquiry] = await withLines(organizationId, [row]);
  const typed = cleanQuantities(quantities);
  const lines = inquiry.lines.map((l) => ({ ...l, quantity: typed.get(l.productId) ?? l.quantity }));
  const eventId = crypto.randomUUID();
  const layout = normalizeLayout({ ...DEFAULT_LAYOUT, extras: draftExtras(lines, () => crypto.randomUUID().slice(0, 8)) });
  const TAKEN = "already opened";
  try {
    await writeEvent(
      organizationId,
      {
        id: eventId,
        clientName: row.name,
        phone: row.phone,
        clients: [{ id: crypto.randomUUID(), name: row.name, phone: row.phone, ...(row.email ? { email: row.email } : {}) }],
        contacts: [],
        date: row.eventDate ?? "",
        zoneIds: [],
        zonesLabel: "",
        guests: row.guests,
        eventType: row.eventType || undefined,
        step: 0,
        createdAt: Date.now(),
      },
      async (tx) => {
        const won = await tx
          .update(inquiries)
          .set({ eventId, closedAt: null })
          .where(and(ownInquiry(organizationId, id), isNull(inquiries.eventId)))
          .returning({ id: inquiries.id });
        if (!won.length) throw new Error(TAKEN);
        await tx.insert(quoteDrafts).values({ eventId, organizationId, layout });
      },
    );
  } catch (e) {
    if (!(e instanceof Error && e.message === TAKEN)) throw e;
    const [now] = await db().select({ eventId: inquiries.eventId }).from(inquiries).where(ownInquiry(organizationId, id)).limit(1);
    if (!now?.eventId) throw new Error("inquiry not found");
    return { eventId: now.eventId };
  }
  // The empty drawing a new event starts with: issuing the quote seals one.
  await seedEventDocument(eventId, undefined, 1);
  revalidateEvents();
  revalidateInquiries();
  return { eventId };
}

// ── A supplier's ────────────────────────────────────────────────────────────────────────────────

async function supplierActor(): Promise<Actor> {
  const actor = await moneyActor();
  if (actor.organizationKind !== "supplier") throw new Error("only a supplier answers for its photographs");
  return actor;
}

export async function fetchPhotoConsent(): Promise<boolean> {
  const { organizationId } = await supplierActor();
  const [row] = await db().select({ yes: studioSettings.photosOnForms }).from(studioSettings).where(eq(studioSettings.organizationId, organizationId)).limit(1);
  return row?.yes ?? false;
}

/** Whether the photographs of its published items may stand on the public forms of studios that took them. */
export async function savePhotoConsent(yes: boolean): Promise<boolean> {
  const { organizationId, role } = await supplierActor();
  if (role !== "owner") throw new Error("not allowed: only the owner answers for the photographs");
  if (typeof yes !== "boolean") throw new Error("yes must be a boolean");
  await db()
    .insert(studioSettings)
    .values({ organizationId, photosOnForms: yes })
    .onConflictDoUpdate({ target: studioSettings.organizationId, set: { photosOnForms: yes, updatedAt: new Date() } });
  return yes;
}
