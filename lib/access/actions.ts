"use server";
// The operator's waitlist screen (/admin/access, spec docs/superpowers/specs/2026-12-04-waitlist-design.md).
//
// OPERATOR ONLY: every action asks `operatorOf(currentSession())` first and throws otherwise — this
// is the platform's own desk, not any business's, so it reads across businesses ON PURPOSE (who is
// waiting) and opens a business FOR someone else (openBusiness, with the answers they gave /welcome).
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { accessRequests, platformSettings, users } from "@/lib/db/schema";
import { currentSession, type Session } from "@/lib/auth/session";
import { openBusiness } from "@/lib/auth/open-business";
import type { OrgKind } from "@/lib/auth/kinds";
import { appOrigin } from "@/lib/app-url";
import { armed, operatorOf, waitlistOpened } from "./gate";
import { approvedWhatsapp } from "./rules";
import { sendEmail } from "@/lib/email/send";
import { sendLater } from "@/lib/email/send-later";
import { accessApprovedEmail } from "@/lib/email/templates";

async function requireOperator(): Promise<Session> {
  const session = await currentSession();
  if (!operatorOf(session)) throw new Error("not an operator");
  return session;
}

export interface AccessRow {
  userId: string;
  name: string;
  email: string;
  studioName: string;
  orgKind: OrgKind;
  phone: string;
  /** ISO. */
  requestedAt: string;
  /** ISO, or null while waiting. */
  approvedAt: string | null;
  /** The approval message as a WhatsApp link, when the person gave a phone. */
  whatsapp: string | null;
}

export interface AccessAdmin {
  /** ACCESS_WAITLIST arms the gate in this environment. */
  armed: boolean;
  /** The operator's switch, "פתוח לכולם". */
  open: boolean;
  waiting: AccessRow[];
  /** The last people let in, newest first. */
  approved: AccessRow[];
}

const APPROVED_SHOWN = 30;

export async function fetchAccessAdmin(): Promise<AccessAdmin> {
  await requireOperator();
  const database = db();
  const columns = {
    userId: accessRequests.userId,
    name: users.name,
    email: users.email,
    studioName: accessRequests.studioName,
    orgKind: accessRequests.orgKind,
    phone: accessRequests.phone,
    requestedAt: accessRequests.requestedAt,
    approvedAt: accessRequests.approvedAt,
  };
  const [waiting, approved, open] = await Promise.all([
    database
      .select(columns)
      .from(accessRequests)
      .innerJoin(users, eq(users.id, accessRequests.userId))
      .where(isNull(accessRequests.approvedAt))
      .orderBy(accessRequests.requestedAt),
    database
      .select(columns)
      .from(accessRequests)
      .innerJoin(users, eq(users.id, accessRequests.userId))
      .where(isNotNull(accessRequests.approvedAt))
      .orderBy(desc(accessRequests.approvedAt))
      .limit(APPROVED_SHOWN),
    waitlistOpened(),
  ]);
  const origin = appOrigin();
  const row = (r: (typeof waiting)[number]): AccessRow => ({
    userId: r.userId,
    name: r.name ?? "",
    email: r.email,
    studioName: r.studioName,
    orgKind: r.orgKind,
    phone: r.phone,
    requestedAt: r.requestedAt.toISOString(),
    approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
    whatsapp: approvedWhatsapp(r.phone, r.studioName, origin),
  });
  return { armed: armed(), open, waiting: waiting.map(row), approved: approved.map(row) };
}

/** Let one person in: open their business with the answers they gave, and mark the request. */
async function approveOne(userId: string, operatorId: string): Promise<boolean> {
  const database = db();
  const [r] = await database
    .select({
      userId: accessRequests.userId,
      studioName: accessRequests.studioName,
      phone: accessRequests.phone,
      orgKind: accessRequests.orgKind,
      approvedAt: accessRequests.approvedAt,
      email: users.email,
      name: users.name,
      kind: users.kind,
      state: users.state,
    })
    .from(accessRequests)
    .innerJoin(users, eq(users.id, accessRequests.userId))
    .where(eq(accessRequests.userId, userId))
    .limit(1);
  if (!r || r.approvedAt) return false;
  if (r.kind !== "studio" || r.state !== "active") return false;
  await openBusiness({ userId: r.userId, email: r.email, name: r.name }, { studioName: r.studioName, phone: r.phone, orgKind: r.orgKind });
  await database
    .update(accessRequests)
    .set({ approvedAt: new Date(), approvedBy: operatorId })
    .where(and(eq(accessRequests.userId, userId), isNull(accessRequests.approvedAt)));
  // They hear by mail (dropped by sendEmail while mail is off), and the screen's WhatsApp link
  // (approvedWhatsapp) and the waiting card's "בדיקה שוב" still work beside it (spec DECIDE-3).
  const url = `${appOrigin() ?? "http://localhost:3000"}/login`;
  sendLater(() => sendEmail({ to: r.email, ...accessApprovedEmail({ studioName: r.studioName, url }) }));
  return true;
}

export async function approveAccess(userId: string): Promise<{ ok: true } | { error: string }> {
  const operator = await requireOperator();
  if (typeof userId !== "string" || !userId) return { error: "בקשה לא נמצאה" };
  const done = await approveOne(userId, operator.userId);
  revalidatePath("/admin/access");
  return done ? { ok: true } : { error: "הבקשה כבר אושרה או שהחשבון לא קיים" };
}

/** The switch. Opening it approves everyone still waiting (spec DECIDE-2); closing it holds new
 *  businesses again and touches nobody already in. */
export async function setWaitlistOpen(open: boolean): Promise<{ ok: true; approved: number }> {
  const operator = await requireOperator();
  const value = open === true;
  const database = db();
  await database
    .insert(platformSettings)
    .values({ id: 1, waitlistOpen: value, changedAt: new Date(), changedBy: operator.userId })
    .onConflictDoUpdate({ target: platformSettings.id, set: { waitlistOpen: value, changedAt: new Date(), changedBy: operator.userId } });
  let approved = 0;
  if (value) {
    const waiting = await database.select({ userId: accessRequests.userId }).from(accessRequests).where(isNull(accessRequests.approvedAt));
    for (const w of waiting) {
      try {
        if (await approveOne(w.userId, operator.userId)) approved++;
      } catch (e) {
        console.error("opening the waitlist: approving", w.userId, "failed", e);
      }
    }
  }
  revalidatePath("/admin/access");
  return { ok: true, approved };
}
