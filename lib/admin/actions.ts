"use server";
// The admin console's server actions (EVE-41, spec docs/superpowers/specs/2026-12-24-admin-console-design.md).
//
// OPERATOR ONLY, every one: each starts with requireOperator() (./operator.ts), which THROWS for anyone
// else — these are public POST endpoints like every "use server" export, and they read ACROSS
// businesses on purpose. Everything a browser hands in is `unknown` until ./rules.ts parses it: ids
// must be uuids, searches are trimmed to 80 characters. A correctable failure is `{ error }`.
//
// The reads are ./reads.ts and the writes ./people.ts, both plain; this file only gates and parses.
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { callAuth } from "@/lib/auth/auth-call";
import { emailEnabled } from "@/lib/email/config";
import { fileDriver } from "@/lib/files/driver";
import { requireOperator } from "./operator";
import { disablePersonRow, recordResend, restorePersonRow } from "./people";
import { businessDetail, businessesView, peopleView } from "./reads";
import { parseBusinessFilter, parseId, parsePeopleFilter, reasonOf } from "./rules";
import type { BusinessDetail, BusinessesView, PersonRow, StorageUse } from "./types";

type Result = { ok: true } | { error: string };

const field = (input: unknown, name: string): unknown => (input && typeof input === "object" ? (input as Record<string, unknown>)[name] : undefined);

/** The עסקים tab. */
export async function fetchBusinesses(filter: unknown): Promise<BusinessesView> {
  await requireOperator();
  return businessesView(db(), parseBusinessFilter(filter));
}

/** One business's drawer. */
export async function fetchBusiness(input: unknown): Promise<BusinessDetail | { error: string }> {
  const operator = await requireOperator();
  const id = parseId(field(input, "id"));
  if (!id) return { error: "העסק לא נמצא" };
  return (await businessDetail(db(), id, operator)) ?? { error: "העסק לא נמצא" };
}

/** A business's files and their bytes, counted from the bucket when the drawer asks (D3). */
export async function fetchStorage(input: unknown): Promise<StorageUse | { error: string }> {
  await requireOperator();
  const id = parseId(field(input, "id"));
  if (!id) return { error: "העסק לא נמצא" };
  try {
    // The tenant boundary of every stored key is `<organizationId>/` (lib/files/keys.ts).
    return await fileDriver().usage(`${id}/`);
  } catch (e) {
    console.error("counting a business's storage failed", e);
    return { error: "לא ניתן לחשב את האחסון כרגע. נסו שוב." };
  }
}

/** The אנשים tab. */
export async function fetchPeople(filter: unknown): Promise<PersonRow[]> {
  const operator = await requireOperator();
  return peopleView(db(), parsePeopleFilter(filter), operator.userId);
}

/** Stop one person: every session and AI connection ends, sign-in answers "החשבון הושבת". */
export async function disablePerson(input: unknown): Promise<Result> {
  const operator = await requireOperator();
  const userId = parseId(field(input, "userId"));
  if (!userId) return { error: "החשבון לא נמצא" };
  return disablePersonRow(db(), operator.userId, userId, reasonOf(field(input, "reason")));
}

/** Let a disabled person back in. Nothing was deleted, so nothing comes back but the sign-in. */
export async function restorePerson(input: unknown): Promise<Result> {
  await requireOperator();
  const userId = parseId(field(input, "userId"));
  if (!userId) return { error: "החשבון לא נמצא" };
  return restorePersonRow(db(), userId);
}

/** Send the verification mail again — Better Auth's own, through its router (callAuth), so its rate
 *  limit applies. Without the operator's cookie: with one, Better Auth would only ever send to the
 *  operator's own address. */
export async function resendVerification(input: unknown): Promise<Result> {
  await requireOperator();
  const userId = parseId(field(input, "userId"));
  if (!userId) return { error: "החשבון לא נמצא" };
  const [person] = await db()
    .select({ email: users.email, verified: users.emailVerified, state: users.state, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!person) return { error: "החשבון לא נמצא" };
  if (person.verified) return { error: "כתובת המייל כבר אומתה" };
  // Its link would sign them in, which a disabled account is refused (PR #112 review).
  if (person.disabledAt) return { error: "החשבון מושבת. החזירו אותו קודם, ואז שלחו שוב." };
  if (person.state !== "active") return { error: "זו הזמנה שעוד לא התקבלה. אין כתובת לאמת." };
  // Mail off here (no provider): Better Auth would answer "sent" and nothing would leave.
  if (!emailEnabled()) return { error: "שליחת מיילים כבויה בסביבה הזו, ולכן לא נשלח דבר." };
  const sent = await callAuth("/send-verification-email", { email: person.email, callbackURL: "/welcome" }, { anonymous: true });
  if (!sent.ok) return { error: sent.status === 429 ? "יותר מדי שליחות בדקה. נסו שוב בעוד דקה." : "השליחה נכשלה. נסו שוב." };
  await recordResend(db(), userId);
  return { ok: true };
}
