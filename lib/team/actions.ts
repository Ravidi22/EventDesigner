"use server";
// The studio's people, in Postgres.
//
// There is no `team` table: a studio member IS a `users` row with `kind = 'studio'` and an
// organizationId. That was already true — sign-up writes one — and the old localStorage list was a
// second, parallel set of people that agreed with the real accounts only by coincidence. It didn't:
// the account screen edited a fixture named "member-daniel" while the signed-in person sat in the
// database untouched.
//
// EVERY EXPORT HERE IS A PUBLIC POST ENDPOINT (see lib/catalog/actions.ts). So every one starts with
// currentActor(), scopes every statement by the organisation, and — because this file is the one
// that hands out access to the business itself — checks the caller's ROLE before it writes.
import { and, asc, count, eq, gte, isNotNull, isNull, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentActor } from "@/lib/db/org";
import { revalidateSettings } from "@/lib/db/revalidate";
import { eventCrew, events, organizations, studioSettings, users, venueGrants } from "@/lib/db/schema";
import { STUDIO_TIMEZONE } from "@/lib/google/types";
import { INVITE_TTL_DAYS, hashInviteToken, invitePath, mintInviteToken } from "@/lib/auth/invite-token";
import { currentSession } from "@/lib/auth/session";
import { emailConfig } from "@/lib/email/config";
import { sendEmail } from "@/lib/email/send";
import { invitationEmail } from "@/lib/email/templates";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { personToken } from "@/lib/audit/render";
import { eraseMember } from "@/lib/account/member";
import { dropAiConnections } from "@/lib/ai-connections/revoke";
import { isOperator } from "@/lib/access/gate";
import {
  canManagePeople,
  isStudioRole,
  ROLE_CAPABILITIES,
  STUDIO_ROLE_LABEL,
  type InviteResult,
  type MemberLoad,
  type StudioMember,
  type StudioRole,
} from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function assertId(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`${field} must be a uuid`);
}

/** The row shape the screens use. `state` is the database's word for it and `status` is the
 *  screen's; the enum comment in lib/db/schema.ts explains why there is only one column. */
function toMember(row: {
  id: string;
  name: string | null;
  email: string;
  role: StudioRole;
  state: "pending" | "active";
  joinedAt: string | null;
  inviteExpiresAt?: Date | null;
}): StudioMember {
  return {
    id: row.id,
    // An invited person who has not signed up yet may have no name — their address is the only
    // thing anyone knows about them, so it stands in rather than an empty avatar.
    name: row.name?.trim() || row.email.split("@")[0],
    email: row.email,
    role: row.role,
    status: row.state === "active" ? "active" : "invited",
    joinedAt: row.joinedAt ?? "",
    // When the current link went out — its expiry less the life every link is minted with.
    ...(row.state !== "active" && row.inviteExpiresAt
      ? { invitedAt: new Date(row.inviteExpiresAt.getTime() - INVITE_TTL_DAYS * 86_400_000).toISOString(), inviteExpired: row.inviteExpiresAt.getTime() < Date.now() }
      : {}),
  };
}

const MEMBER_COLUMNS = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
  state: users.state,
  joinedAt: users.joinedAt,
  inviteExpiresAt: users.inviteExpiresAt,
} as const;

/** Everyone who works in this studio, oldest first.
 *
 *  `kind = 'studio'` is not decoration: clients live in this table too (one person, one set of
 *  credentials — see the users comment in the schema), and a client of this studio must never
 *  appear in its staff list. */
async function membersOf(organizationId: string): Promise<StudioMember[]> {
  const rows = await db()
    .select(MEMBER_COLUMNS)
    .from(users)
    .where(and(eq(users.organizationId, organizationId), eq(users.kind, "studio")))
    .orderBy(asc(users.createdAt));
  return rows.map(toMember);
}

export async function fetchMembers(): Promise<StudioMember[]> {
  const { organizationId } = await currentActor();
  return membersOf(organizationId);
}

/** What the team list says beside each person (2026-12-03, the user's "Settings" board 5c): how many
 *  of the studio's venues they were granted, and how loaded they are — setups this week (Sunday to
 *  Saturday, the studio's calendar) and events this month, both read off event_crew, the one record
 *  of who is on an event. Keyed by user id; a person with nothing has no entry. No money, no client:
 *  counts only, so it is every member's to read, like the list itself. */
export async function fetchTeamLoad(): Promise<Record<string, MemberLoad>> {
  const { organizationId } = await currentActor();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: STUDIO_TIMEZONE });
  const at = new Date(`${today}T12:00:00Z`);
  const shift = (days: number) => new Date(at.getTime() + days * 86_400_000).toISOString().slice(0, 10);
  const weekFrom = shift(-at.getUTCDay());
  const weekTo = shift(6 - at.getUTCDay());
  const monthFrom = `${today.slice(0, 7)}-01`;
  const monthTo = `${today.slice(0, 7)}-31`;
  const from = weekFrom < monthFrom ? weekFrom : monthFrom;
  const to = weekTo > monthTo ? weekTo : monthTo;

  const [grants, crew] = await Promise.all([
    db()
      .select({ userId: venueGrants.granteeUserId, n: count() })
      .from(venueGrants)
      .where(and(eq(venueGrants.grantorOrgId, organizationId), eq(venueGrants.kind, "member"), isNotNull(venueGrants.granteeUserId)))
      .groupBy(venueGrants.granteeUserId),
    db()
      .select({ userId: eventCrew.userId, date: events.eventDate, setupDate: events.setupDate })
      .from(eventCrew)
      .innerJoin(events, and(eq(events.id, eventCrew.eventId), eq(events.organizationId, organizationId)))
      .where(and(eq(eventCrew.organizationId, organizationId), isNull(events.lostAt), gte(events.eventDate, from), lte(events.eventDate, to))),
  ]);

  const out: Record<string, MemberLoad> = {};
  const of = (id: string) => (out[id] ??= { venues: 0, setupsThisWeek: 0, eventsThisMonth: 0 });
  for (const g of grants) if (g.userId) of(g.userId).venues = Number(g.n);
  for (const c of crew) {
    if (!c.date) continue;
    const setup = c.setupDate ?? c.date;
    if (setup >= weekFrom && setup <= weekTo) of(c.userId).setupsThisWeek += 1;
    if (c.date >= monthFrom && c.date <= monthTo) of(c.userId).eventsThisMonth += 1;
  }
  return out;
}

/** The signed-in person's own row — what "החשבון שלי" edits.
 *
 *  Returns null in a script, where there is no person. Callers in the app can treat that as
 *  impossible; they got here through a route guard. */
export async function fetchCurrentMember(): Promise<StudioMember | null> {
  const { organizationId, userId } = await currentActor();
  if (!userId) return null;
  const [row] = await db()
    .select(MEMBER_COLUMNS)
    .from(users)
    .where(and(eq(users.id, userId), eq(users.organizationId, organizationId)))
    .limit(1);
  return row ? toMember(row) : null;
}

/**
 * Invite someone into the studio.
 *
 * The row is real and the password is NULL — that nullable column is the whole difference between
 * an invitation and an account (see the schema note). They become active by setting a password,
 * which is sign-up's job, not this file's.
 */
export async function inviteMember(
  name: string,
  email: string,
  role: StudioRole,
): Promise<InviteResult> {
  const actor = await currentActor();
  if (!canManagePeople(actor.role)) throw new Error("only the owner can invite people");

  const address = String(email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(address)) {
    return { error: "כתובת אימייל לא תקינה", members: await membersOf(actor.organizationId) };
  }
  if (!isStudioRole(role)) throw new Error("role must be owner | designer | crew");
  // Inviting a second owner is not a thing this screen does: ownership transfer is a different
  // operation with different consequences (billing, the last-owner rule below), and letting it
  // happen through the invite form is how a studio ends up with two people who can remove each
  // other.
  if (role === "owner") throw new Error("a studio has one owner");

  const database = db();
  // One email, one account, across every studio — the unique index says so. A person who already
  // has an account somewhere cannot be invited into a second one by writing a row; that is a
  // membership feature (a user in two organisations) this schema does not have yet, and quietly
  // failing here is better than quietly moving them.
  const [existing] = await database
    .select({ id: users.id, organizationId: users.organizationId })
    .from(users)
    .where(eq(users.email, address))
    .limit(1);
  // An address on OPERATOR_EMAILS is never invited either (PR #112 review): the link comes back to the
  // inviter, and claiming it marks the address verified. It is answered EXACTLY as an address that
  // has an account elsewhere (PR #112 re-review): a refusal no other address gets would tell the
  // inviter the address is special.
  if (existing || isOperator(address)) {
    return {
      error:
        existing?.organizationId === actor.organizationId
          ? "האדם הזה כבר בצוות"
          : "כתובת האימייל הזאת כבר משויכת לחשבון אחר",
      members: await membersOf(actor.organizationId),
    };
  }

  const invite = mintInviteToken();
  // The invitation and its audit row are one transaction (lib/audit/write.ts; PR #5 review).
  await database.transaction(async (tx) => {
    const [invited] = await tx.insert(users).values({
      organizationId: actor.organizationId,
      kind: "studio",
      email: address,
      name: String(name ?? "").trim() || null,
      role,
      state: "pending",
      passwordHash: null,
      inviteTokenHash: invite.tokenHash,
      inviteExpiresAt: invite.expiresAt,
      // Set when they accept, not when they are asked — this column is the day they JOINED.
      joinedAt: null,
    }).returning({ id: users.id });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: "member.invited",
      target: { kind: "user", id: invited.id },
      summary: `הזמנה לצוות: ${personToken(invited.id)} · ${STUDIO_ROLE_LABEL[role]}`,
      people: await peopleOf(tx, [actor.userId, invited.id]),
    });
  });

  revalidateSettings();
  return { members: await membersOf(actor.organizationId), link: invitePath(invite.token) };
}

const NO_OPEN_INVITE = "אין הזמנה פתוחה לאדם הזה";

/**
 * A fresh link for someone who is still pending.
 *
 * Both uses are the same operation: the designer lost the link, or the fortnight ran out. Minting a
 * new token INVALIDATES the previous one — there is one hash per row — which is the honest
 * behaviour for a credential and means a link forwarded to the wrong person can be revoked by
 * generating another.
 */
export async function regenerateInvite(id: string): Promise<InviteResult> {
  assertId(id, "id");
  const actor = await currentActor();
  if (!canManagePeople(actor.role)) throw new Error("only the owner can invite people");

  // A pending row may predate the address being listed: no fresh link for it either (inviteMember),
  // answered as for a person who has already joined (below), word for word.
  const [pendingRow] = await db()
    .select({ email: users.email })
    .from(users)
    .where(and(eq(users.id, id), eq(users.organizationId, actor.organizationId)))
    .limit(1);
  if (isOperator(pendingRow?.email)) return { error: NO_OPEN_INVITE, members: await membersOf(actor.organizationId) };

  const invite = mintInviteToken();
  const [row] = await db()
    .update(users)
    .set({ inviteTokenHash: invite.tokenHash, inviteExpiresAt: invite.expiresAt })
    .where(
      and(
        eq(users.id, id),
        eq(users.organizationId, actor.organizationId),
        eq(users.kind, "studio"),
        // Only a pending row. Re-issuing a link for someone who already joined would hand out a
        // way to set their password without knowing the old one.
        eq(users.state, "pending"),
      ),
    )
    .returning({ id: users.id });

  const members = await membersOf(actor.organizationId);
  if (!row) return { error: NO_OPEN_INVITE, members };
  revalidateSettings();
  return { members, link: invitePath(invite.token) };
}

/**
 * Mail an invitation link that was just minted to the person it was minted for.
 *
 * The token comes back FROM THE SCREEN, because the server kept only its hash (see inviteMember).
 * That makes the token the input to distrust: the call proves it holds the live link by hashing it
 * and matching the pending row of this studio — so the server never mails a link it did not mint,
 * to an address it did not choose. Whoever could call this could only send a pending member their
 * own invitation, which the owner already holds.
 *
 * A mail failure comes back as { error } for the screen to show; the invitation stands either way,
 * and the link is still on screen to copy or send by WhatsApp.
 */
export async function emailInvite(memberId: string, token: string): Promise<{ ok: true } | { error: string }> {
  assertId(memberId, "memberId");
  const actor = await currentActor();
  if (!canManagePeople(actor.role)) throw new Error("only the owner can invite people");
  const config = emailConfig();
  if (!config) return { error: "שליחת מיילים לא מוגדרת בשרת" };
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{20,200}$/.test(token)) throw new Error("bad token");

  const database = db();
  const [row] = await database
    .select({ email: users.email, inviteTokenHash: users.inviteTokenHash, inviteExpiresAt: users.inviteExpiresAt })
    .from(users)
    .where(
      and(
        eq(users.id, memberId),
        eq(users.organizationId, actor.organizationId),
        eq(users.kind, "studio"),
        eq(users.state, "pending"),
      ),
    )
    .limit(1);
  if (!row || row.inviteTokenHash !== hashInviteToken(token) || !row.inviteExpiresAt || row.inviteExpiresAt < new Date()) {
    return { error: "הקישור הזה כבר לא בתוקף. הנפיקו קישור חדש ונסו שוב." };
  }

  const [studio] = await database
    .select({ businessName: studioSettings.businessName, orgName: organizations.name })
    .from(organizations)
    .leftJoin(studioSettings, eq(studioSettings.organizationId, organizations.id))
    .where(eq(organizations.id, actor.organizationId))
    .limit(1);
  const studioName = studio?.businessName?.trim() || studio?.orgName?.trim() || "";
  const me = await currentSession();

  const message = invitationEmail({
    studioName,
    inviterName: me?.name,
    url: `${config.appUrl}${invitePath(token)}`,
    expiresInDays: INVITE_TTL_DAYS,
  });
  const sent = await sendEmail({ to: row.email, ...message, fromName: studioName || "Eve", replyTo: me?.email });
  return sent.ok ? { ok: true } : { error: "המייל לא נשלח. אפשר להעתיק את הקישור או לשלוח בוואטסאפ." };
}

/** Change what someone is inside the studio. Owner only, and never your own row: a lone owner who
 *  demotes themselves locks the studio's people screen for everybody, permanently. */
export async function setMemberRole(id: string, role: StudioRole): Promise<StudioMember[]> {
  assertId(id, "id");
  if (!isStudioRole(role) || role === "owner") throw new Error("role must be designer | crew");
  const actor = await currentActor();
  if (!canManagePeople(actor.role)) throw new Error("only the owner can change roles");
  if (id === actor.userId) throw new Error("you cannot change your own role");

  await db().transaction(async (tx) => {
    const [before] = await tx
      .select({ role: users.role })
      .from(users)
      .where(and(eq(users.id, id), eq(users.organizationId, actor.organizationId), eq(users.kind, "studio")));
    if (!before || before.role === role) return;
    await tx
      .update(users)
      .set({ role })
      .where(and(eq(users.id, id), eq(users.organizationId, actor.organizationId), eq(users.kind, "studio")));
    // A role without the catalog cannot hold an AI connection to it (lib/ai-connections/revoke.ts).
    if (!ROLE_CAPABILITIES[role].catalog) await dropAiConnections(tx, id, actor.organizationId);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: "member.role_changed",
      target: { kind: "user", id },
      summary: `תפקיד: ${personToken(id)} · ${STUDIO_ROLE_LABEL[before.role]} ← ${STUDIO_ROLE_LABEL[role]}`,
      people: await peopleOf(tx, [actor.userId, id]),
    });
  });
  revalidateSettings();
  return membersOf(actor.organizationId);
}

/**
 * Remove someone from the studio.
 *
 * Their venue grants go with them, and this function does NOT sweep them by hand — the foreign key
 * on venue_grants.grantee_user_id is ON DELETE CASCADE, so the database does it in the same
 * statement. (The old localStorage version made the caller do it, and warned that a silent cascade
 * across a seam is how orphans appear. Inside one database it is the opposite: the FK is the only
 * version that cannot be forgotten by a second caller.)
 */
export async function removeMember(id: string): Promise<StudioMember[]> {
  assertId(id, "id");
  const actor = await currentActor();
  if (!canManagePeople(actor.role)) throw new Error("only the owner can remove people");
  if (id === actor.userId) throw new Error("you cannot remove yourself");

  if (!actor.userId) throw new Error("not signed in");
  await eraseMember(actor.organizationId, id, actor.userId);
  revalidateSettings();
  return membersOf(actor.organizationId);
}

/** Rename yourself. Separate from setMemberRole on purpose: everyone may edit their own name, and
 *  nobody but the owner may touch anyone's role — one function that did both would have to decide
 *  which rule applies per field. */
export async function updateMyName(name: string): Promise<StudioMember | null> {
  const { organizationId, userId } = await currentActor();
  if (!userId) throw new Error("not signed in");
  const trimmed = String(name ?? "").trim();
  if (!trimmed) throw new Error("name is required");

  await db()
    .update(users)
    .set({ name: trimmed })
    .where(and(eq(users.id, userId), eq(users.organizationId, organizationId)));
  revalidateSettings();
  return fetchCurrentMember();
}
