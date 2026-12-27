// The admin console's cross-business reads (EVE-41, spec §3 "/admin pages"). A PLAIN module: it reads
// ACROSS businesses on purpose and trusts its caller — only lib/admin/actions.ts calls it, after
// requireOperator(). Never "use server", never imported by a component.
//
// Every count is ONE grouped query per column over the page's businesses, joined in memory by id —
// never a query per row. "Drew a hall" (D2) is a venue whose structure has at least one wall, counted
// in SQL (WALLS below). Storage is not here: it is the bucket's listing, counted when the drawer asks
// (D3, ./actions.ts fetchStorage).
import { and, count, desc, eq, gte, ilike, inArray, isNotNull, isNull, max, or, sql, type SQL } from "drizzle-orm";
import {
  accessRequests,
  adminViews,
  authAccounts,
  billingDocuments,
  designDocuments,
  eventClients,
  events,
  organizationClosures,
  organizations,
  products,
  users,
  venueStructures,
  venues,
} from "@/lib/db/schema";
import type { Database } from "@/lib/audit/write";
import type { OrgKind } from "@/lib/auth/kinds";
import type { Session } from "@/lib/auth/session";
import { LIST_CAP, SINCE_DAYS, stateOf, viewMinutes, type BusinessFilter, type PeopleFilter } from "./rules";
import type { BusinessDetail, BusinessRow, BusinessesView, PersonRow, ViewRow } from "./types";
import { isOperator } from "@/lib/access/gate";

/** The walls in a structure, 0 for anything malformed — the SQL form of "drew a hall". */
const WALLS = sql<number>`case when jsonb_typeof(${venueStructures.structure}->'walls') = 'array' then jsonb_array_length(${venueStructures.structure}->'walls') else 0 end`;

const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

/** `%text%` for ILIKE, with the pattern's own wildcards taken literally. */
const like = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const ROLES = new Set(["owner", "designer", "crew"]);

/** Counts per business for one table: organization id → n. */
async function countBy(database: Database, table: typeof venues | typeof events | typeof products | typeof billingDocuments, ids: string[]) {
  if (ids.length === 0) return new Map<string, number>();
  const rows = await database
    .select({ id: table.organizationId, n: count() })
    .from(table)
    .where(inArray(table.organizationId, ids))
    .groupBy(table.organizationId);
  return new Map(rows.map((r) => [r.id, Number(r.n)]));
}

interface OrgHead {
  id: string;
  name: string;
  kind: OrgKind;
  createdAt: Date;
  closedAt: Date | null;
}

/** The rows of these businesses, with their counts, their owner and their state. */
async function rowsFor(database: Database, orgs: OrgHead[]): Promise<BusinessRow[]> {
  const ids = orgs.map((o) => o.id);
  if (ids.length === 0) return [];
  const [people, halls, drawn, eventCounts, productCounts] = await Promise.all([
    database
      .select({
        id: users.id,
        organizationId: users.organizationId,
        name: users.name,
        email: users.email,
        role: users.role,
        state: users.state,
        verified: users.emailVerified,
        disabledAt: users.disabledAt,
        lastSeenAt: users.lastSeenAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(and(inArray(users.organizationId, ids), eq(users.kind, "studio")))
      .orderBy(users.createdAt),
    countBy(database, venues, ids),
    database
      .select({ id: venueStructures.organizationId, n: count() })
      .from(venueStructures)
      .where(and(inArray(venueStructures.organizationId, ids), sql`${WALLS} > 0`))
      .groupBy(venueStructures.organizationId)
      .then((rows) => new Map(rows.map((r) => [r.id, Number(r.n)]))),
    countBy(database, events, ids),
    countBy(database, products, ids),
  ]);
  const byOrg = new Map<string, typeof people>();
  for (const p of people) {
    const list = byOrg.get(p.organizationId!) ?? [];
    list.push(p);
    byOrg.set(p.organizationId!, list);
  }
  return orgs.map((o) => {
    const members = (byOrg.get(o.id) ?? []).filter((p) => p.state === "active");
    // The oldest active owner: the one who opened the business.
    const owner = members.find((p) => p.role === "owner") ?? null;
    const seen = members.reduce<Date | null>((m, p) => (p.lastSeenAt && (!m || p.lastSeenAt > m) ? p.lastSeenAt : m), null);
    const hallsDrawn = drawn.get(o.id) ?? 0;
    return {
      id: o.id,
      name: o.name,
      kind: o.kind,
      owner: owner ? { id: owner.id, name: owner.name, email: owner.email } : null,
      signedUpAt: o.createdAt.toISOString(),
      lastSeenAt: iso(seen),
      halls: halls.get(o.id) ?? 0,
      hallsDrawn,
      events: eventCounts.get(o.id) ?? 0,
      products: productCounts.get(o.id) ?? 0,
      state: stateOf({
        kind: o.kind,
        closed: !!o.closedAt,
        // No owner row at all is not "stuck": there is nobody whose mail is waiting.
        ownerVerified: owner ? owner.verified : true,
        everyoneDisabled: members.length > 0 && members.every((p) => !!p.disabledAt),
        hallsDrawn,
      }),
    };
  });
}

const ORG_HEAD = {
  id: organizations.id,
  name: organizations.name,
  kind: organizations.kind,
  createdAt: organizations.createdAt,
  closedAt: organizationClosures.closedAt,
};

/** The עסקים tab: newest sign-up first, at most LIST_CAP. */
export async function businessesView(database: Database, filter: BusinessFilter, now: Date = new Date()): Promise<BusinessesView> {
  const conditions: (SQL | undefined)[] = [];
  if (filter.since !== "ever") conditions.push(gte(organizations.createdAt, new Date(now.getTime() - SINCE_DAYS[filter.since] * 86_400_000)));
  if (filter.kind) conditions.push(eq(organizations.kind, filter.kind));
  if (filter.search) {
    const p = like(filter.search);
    conditions.push(
      or(
        ilike(organizations.name, p),
        sql`exists (select 1 from ${users} where ${users.organizationId} = ${organizations.id} and (${users.email} ilike ${p} or ${users.name} ilike ${p}))`,
      ),
    );
  }
  const heads = await database
    .select(ORG_HEAD)
    .from(organizations)
    .leftJoin(organizationClosures, eq(organizationClosures.organizationId, organizations.id))
    .where(and(...conditions))
    .orderBy(desc(organizations.createdAt), desc(organizations.id))
    .limit(LIST_CAP + 1);
  const rows = await rowsFor(database, heads.slice(0, LIST_CAP));
  return {
    rows,
    summary: {
      signedUp: rows.length,
      drew: rows.filter((r) => r.hallsDrawn > 0).length,
      stuck: rows.filter((r) => r.state === "stuck_verification").length,
    },
    capped: heads.length > LIST_CAP,
  };
}

/** People rows for a WHERE, newest first. */
async function peopleWhere(database: Database, where: SQL | undefined, operatorUserId: string, limit: number): Promise<PersonRow[]> {
  const rows = await database
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      kind: users.kind,
      role: users.role,
      state: users.state,
      verified: users.emailVerified,
      lastSeenAt: users.lastSeenAt,
      disabledAt: users.disabledAt,
      disabledReason: users.disabledReason,
      createdAt: users.createdAt,
      organizationId: users.organizationId,
      orgName: organizations.name,
    })
    .from(users)
    .leftJoin(organizations, eq(organizations.id, users.organizationId))
    .where(where)
    .orderBy(desc(users.createdAt), desc(users.id))
    .limit(limit);
  const ids = rows.map((r) => r.id);
  const clientIds = rows.filter((r) => r.kind === "client").map((r) => r.id);
  const orgIds = [...new Set(rows.filter((r) => r.kind === "studio" && r.role === "owner" && r.organizationId).map((r) => r.organizationId!))];
  const [google, shared, owners] = await Promise.all([
    ids.length
      ? database
          .selectDistinct({ userId: authAccounts.userId })
          .from(authAccounts)
          .where(and(inArray(authAccounts.userId, ids), eq(authAccounts.providerId, "google")))
          .then((r) => new Set(r.map((x) => x.userId)))
      : new Set<string>(),
    clientIds.length
      ? database
          .select({ userId: eventClients.userId, n: count() })
          .from(eventClients)
          .where(inArray(eventClients.userId, clientIds))
          .groupBy(eventClients.userId)
          .then((r) => new Map(r.map((x) => [x.userId, Number(x.n)])))
      : new Map<string, number>(),
    orgIds.length
      ? database
          .select({ organizationId: users.organizationId, n: count() })
          .from(users)
          .where(and(inArray(users.organizationId, orgIds), eq(users.kind, "studio"), eq(users.role, "owner"), eq(users.state, "active")))
          .groupBy(users.organizationId)
          .then((r) => new Map(r.map((x) => [x.organizationId!, Number(x.n)])))
      : new Map<string, number>(),
  ]);
  return rows.map((r) => {
    const studio = r.kind === "studio";
    return {
      id: r.id,
      name: r.name,
      email: r.email,
      kind: studio ? "studio" : "client",
      business: studio && r.organizationId && r.orgName ? { id: r.organizationId, name: r.orgName } : null,
      role: studio && ROLES.has(r.role) ? (r.role as Session["role"]) : null,
      invited: r.state !== "active",
      clientEvents: shared.get(r.id) ?? 0,
      signedUpAt: r.createdAt.toISOString(),
      verified: r.verified,
      google: google.has(r.id),
      lastSeenAt: iso(r.lastSeenAt),
      disabledAt: iso(r.disabledAt),
      disabledReason: r.disabledReason,
      onlyOwner: studio && r.role === "owner" && !!r.organizationId && (owners.get(r.organizationId) ?? 0) === 1,
      isSelf: r.id === operatorUserId,
      isOperator: isOperator(r.email),
    };
  });
}

/** The אנשים tab: everyone, clients included, newest first, at most LIST_CAP. */
export async function peopleView(database: Database, filter: PeopleFilter, operatorUserId: string): Promise<PersonRow[]> {
  const conditions: (SQL | undefined)[] = [];
  if (filter.who === "studio") conditions.push(eq(users.kind, "studio"));
  if (filter.who === "client") conditions.push(eq(users.kind, "client"));
  // Signed up and never clicked the link: an invitation never accepted is not "waiting to verify".
  if (filter.who === "unverified") conditions.push(and(eq(users.emailVerified, false), eq(users.state, "active")));
  if (filter.who === "disabled") conditions.push(isNotNull(users.disabledAt));
  if (filter.search) {
    const p = like(filter.search);
    conditions.push(or(ilike(users.email, p), ilike(users.name, p), ilike(organizations.name, p)));
  }
  return peopleWhere(database, and(...conditions), operatorUserId, LIST_CAP);
}

/** The business drawer: its row, its people, its halls, its documents. Null for no such business. */
export async function businessDetail(database: Database, organizationId: string, operator: Session): Promise<BusinessDetail | null> {
  const [head] = await database
    .select(ORG_HEAD)
    .from(organizations)
    .leftJoin(organizationClosures, eq(organizationClosures.organizationId, organizations.id))
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (!head) return null;
  const [[business], people, hallsList, [docs], [design]] = await Promise.all([
    rowsFor(database, [head]),
    peopleWhere(database, and(eq(users.organizationId, organizationId), eq(users.kind, "studio")), operator.userId, 200),
    database
      .select({ id: venues.id, name: venues.name, walls: WALLS, updatedAt: venueStructures.updatedAt })
      .from(venues)
      .leftJoin(venueStructures, eq(venueStructures.venueId, venues.id))
      .where(eq(venues.organizationId, organizationId))
      .orderBy(desc(venueStructures.updatedAt), venues.name),
    database.select({ n: count() }).from(billingDocuments).where(eq(billingDocuments.organizationId, organizationId)),
    database.select({ at: max(designDocuments.updatedAt) }).from(designDocuments).where(eq(designDocuments.organizationId, organizationId)),
  ]);
  return {
    business,
    // The owner first, then the team as they joined.
    people: [...people].sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner") || a.signedUpAt.localeCompare(b.signedUpAt)),
    hallsList: hallsList.map((h) => ({ id: h.id, name: h.name, walls: Number(h.walls ?? 0), updatedAt: iso(h.updatedAt) })),
    billingDocuments: Number(docs?.n ?? 0),
    lastDesignAt: design?.at ? new Date(design.at).toISOString() : null,
    isOperatorsOwn: organizationId === operator.organizationId,
  };
}

/** The יומן צפייה tab: every view-as by every operator, newest first, the last VIEWS_SHOWN. */
export const VIEWS_SHOWN = 200;
export async function viewsList(database: Database, now: Date = new Date()): Promise<ViewRow[]> {
  const rows = await database
    .select({
      id: adminViews.id,
      startedAt: adminViews.startedAt,
      endsAt: adminViews.endsAt,
      endedAt: adminViews.endedAt,
      operatorName: users.name,
      operatorEmail: users.email,
      orgId: organizations.id,
      orgName: organizations.name,
    })
    .from(adminViews)
    .innerJoin(users, eq(users.id, adminViews.operatorUserId))
    .innerJoin(organizations, eq(organizations.id, adminViews.organizationId))
    .orderBy(desc(adminViews.startedAt), desc(adminViews.id))
    .limit(VIEWS_SHOWN);
  return rows.map((r) => ({
    id: r.id,
    operator: { name: r.operatorName || null, email: r.operatorEmail },
    business: { id: r.orgId, name: r.orgName },
    startedAt: r.startedAt.toISOString(),
    minutes: viewMinutes(r, now),
  }));
}

/** How many wait on the waitlist — the רשימת המתנה tab's count. */
export async function waitingCount(database: Database): Promise<number> {
  const [row] = await database.select({ n: count() }).from(accessRequests).where(isNull(accessRequests.approvedAt));
  return Number(row?.n ?? 0);
}
