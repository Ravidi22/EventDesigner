"use server";
// Which notification emails the signed-in person receives (EVE-36) — settings › התראות במייל.
//
// Scoped by the PERSON and nothing else, like the bell's own reads (./actions.ts): a switch is a fact
// about the one who flips it, so no id is ever taken from the browser and there is nobody else's row
// to reach. The group is checked against the closed list before it is stored.
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentSession } from "@/lib/auth/session";
import { notificationSettings } from "@/lib/db/schema";
import { emailEnabled } from "@/lib/email/config";
import { emailGroupsFor, isEmailGroup, type EmailGroup } from "./email-groups";

export interface EmailSettings {
  /** The switches this person's business has any use for, in screen order. */
  groups: EmailGroup[];
  /** Of those, the ones turned off. */
  off: EmailGroup[];
  /** Whether this deployment sends mail at all — the screen says so when it does not. */
  mailOn: boolean;
}

async function me() {
  const session = await currentSession();
  if (!session) throw new Error("not signed in");
  return session;
}

async function offOf(userId: string): Promise<EmailGroup[]> {
  const [row] = await db().select({ off: notificationSettings.emailOff }).from(notificationSettings).where(eq(notificationSettings.userId, userId)).limit(1);
  return (row?.off ?? []).filter(isEmailGroup);
}

export async function fetchEmailSettings(): Promise<EmailSettings> {
  const session = await me();
  const groups = session.kind === "client" ? (["proposals"] as EmailGroup[]) : emailGroupsFor(session.organizationKind ?? "studio");
  const off = await offOf(session.userId);
  return { groups, off: off.filter((g) => groups.includes(g)), mailOn: emailEnabled() };
}

/** Turn one group on or off for the caller. */
export async function setEmailGroup(group: EmailGroup, on: boolean): Promise<EmailSettings> {
  if (!isEmailGroup(group)) throw new Error("unknown email group");
  if (typeof on !== "boolean") throw new Error("on must be a boolean");
  const session = await me();
  const before = await offOf(session.userId);
  const off = on ? before.filter((g) => g !== group) : [...new Set([...before, group])];
  await db()
    .insert(notificationSettings)
    .values({ userId: session.userId, emailOff: off })
    .onConflictDoUpdate({ target: notificationSettings.userId, set: { emailOff: off, updatedAt: new Date() } });
  return fetchEmailSettings();
}
