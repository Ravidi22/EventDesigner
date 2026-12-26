// View as (EVE-41, spec §3, DECIDE 1a): an operator sees the REAL app as a business's owner sees it,
// read-only, for at most VIEW_MINUTES, one view at a time.
//
// A PLAIN module: it takes ids and trusts them. Only lib/auth/session.ts (resolving a live view, after
// it has checked the person is an operator) and lib/admin/actions.ts (opening and ending one, after
// requireOperator()) call it. Never "use server".
//
// A LIVE VIEW IS A ROW. The browser's cookie (VIEW_COOKIE) only names it: the row must belong to the
// signed-in operator, be unended and unexpired, or the cookie means nothing and the person is
// themselves. Writing the row and the business's audit line ("צוות Eve צפה בעסק", DECIDE 2a) happen
// in one transaction, so there is never a view the business cannot see in its log.
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import { adminViews, organizationClosures, organizations, users } from "@/lib/db/schema";
import { recordAudit, type Database } from "@/lib/audit/write";
import type { OrgKind } from "@/lib/auth/kinds";
import { VIEW_MINUTES } from "./rules";

export { VIEW_MINUTES };

/** The httpOnly cookie that names the operator's live view. */
export const VIEW_COOKIE = "eve.viewAs";

export interface LiveView {
  viewId: string;
  organizationId: string;
  orgName: string;
  orgKind: OrgKind;
  endsAt: Date;
  /** Who the business is shown as: its oldest active owner (DECIDE 11). */
  ownerId: string;
}

/** The person a view shows the business as: the oldest active owner. None = nothing to show. An owner
 *  an operator disabled is not active (PR #118 review): the view skips to the next, or refuses. */
async function ownerOf(database: Database, organizationId: string): Promise<string | null> {
  const [row] = await database
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.organizationId, organizationId),
        eq(users.role, "owner"),
        eq(users.state, "active"),
        eq(users.kind, "studio"),
        isNull(users.disabledAt),
      ),
    )
    .orderBy(asc(users.createdAt), asc(users.id))
    .limit(1);
  return row?.id ?? null;
}

/** The operator's live view named by `viewId`, or null: not theirs, ended, expired, or a business
 *  with no owner left to show it as. */
export async function liveView(database: Database, operatorUserId: string, viewId: string, now: Date = new Date()): Promise<LiveView | null> {
  const [row] = await database
    .select({ id: adminViews.id, organizationId: adminViews.organizationId, endsAt: adminViews.endsAt, name: organizations.name, kind: organizations.kind })
    .from(adminViews)
    .innerJoin(organizations, eq(organizations.id, adminViews.organizationId))
    .where(and(eq(adminViews.id, viewId), eq(adminViews.operatorUserId, operatorUserId), isNull(adminViews.endedAt), gt(adminViews.endsAt, now)))
    .limit(1);
  if (!row) return null;
  const ownerId = await ownerOf(database, row.organizationId);
  if (!ownerId) return null;
  return { viewId: row.id, organizationId: row.organizationId, orgName: row.name, orgKind: row.kind ?? "studio", endsAt: row.endsAt, ownerId };
}

/** Why a business cannot be viewed, or null. The operator's own business is never offered (DECIDE 13):
 *  they are already in it. A closed business has nothing the operator would look at that its closure
 *  page does not say, and its people are locked out of it too. */
export async function viewRefusal(database: Database, operatorOrgId: string | null, organizationId: string): Promise<string | null> {
  if (organizationId === operatorOrgId) return "זה העסק שלך, אין צורך בצפייה.";
  const [org] = await database
    .select({ id: organizations.id, closedAt: organizationClosures.closedAt })
    .from(organizations)
    .leftJoin(organizationClosures, eq(organizationClosures.organizationId, organizations.id))
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (!org) return "העסק לא נמצא.";
  if (org.closedAt) return "העסק סגור, ולכן אין בו צפייה.";
  if (!(await ownerOf(database, organizationId))) return "לעסק אין בעלים פעיל להציג אותו דרכו.";
  return null;
}

/** Open a view: end the operator's earlier views, write the row and the business's audit line. ONE
 *  LIVE VIEW PER OPERATOR, atomically (PR #118 review): the transaction first locks the operator's own
 *  users row, so a second startView at the same moment waits, then ends what the first opened. No
 *  index in 0042 needed for it. */
export async function openView(
  database: Database,
  operator: { userId: string; organizationId: string | null },
  organizationId: string,
  now: Date = new Date(),
): Promise<{ viewId: string; endsAt: Date; orgKind: OrgKind } | { error: string }> {
  const refused = await viewRefusal(database, operator.organizationId, organizationId);
  if (refused) return { error: refused };
  const [org] = await database.select({ kind: organizations.kind }).from(organizations).where(eq(organizations.id, organizationId)).limit(1);
  const orgKind: OrgKind = org?.kind ?? "studio";
  return database.transaction(async (tx) => {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, operator.userId)).for("update");
    // One view at a time (D4): opening a second ends the first. A view that ran out unended is stamped
    // at its own end, so the יומן צפייה keeps how long it really lasted (viewMinutes).
    await tx
      .update(adminViews)
      .set({ endedAt: sql`least(${adminViews.endsAt}, ${now.toISOString()}::timestamptz)` })
      .where(and(eq(adminViews.operatorUserId, operator.userId), isNull(adminViews.endedAt)));
    const endsAt = new Date(now.getTime() + VIEW_MINUTES * 60_000);
    const [view] = await tx.insert(adminViews).values({ operatorUserId: operator.userId, organizationId, startedAt: now, endsAt }).returning({ id: adminViews.id });
    await recordAudit(tx, { organizationId, actorUserId: null, action: "admin.viewed", summary: "צוות Eve צפה בעסק", people: {}, details: { viewId: view.id } });
    return { viewId: view.id, endsAt, orgKind };
  });
}

/** End the operator's view now. Ending one that is already over changes nothing. */
export async function closeView(database: Database, operatorUserId: string, viewId: string, now: Date = new Date()): Promise<void> {
  await database
    .update(adminViews)
    .set({ endedAt: now })
    .where(and(eq(adminViews.id, viewId), eq(adminViews.operatorUserId, operatorUserId), isNull(adminViews.endedAt)));
}
