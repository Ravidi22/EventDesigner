// Which first steps this business has done (EVE-37), PLAIN: never "use server". The organisation is
// TRUSTED: the pages hand in the session's own.
//
// One row of EXISTS questions about the work itself. The sample never answers one (a studio that only
// opened it has drawn nothing), and neither does a base catalog row as it was installed.
import { and, eq, gt, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, issuedQuotes, menuPackages, organizations, products, studioSettings, venueGrants, venueStructures } from "@/lib/db/schema";
import type { OrgKind } from "@/lib/auth/kinds";
import type { Session } from "@/lib/auth/session";
import { STANDARD_ITEMS } from "@/lib/catalog/standard/items";
import { standardProductId } from "@/lib/catalog/standard/id";
import { sampleIds } from "./sample-id";
import { sampleState } from "./sample-write";
import { newSince, progress, type FirstSteps, type StepId, type StepsDone } from "./steps";

/** A venue with walls that this business works in: its own, one on its list, or one its event stands in.
 *  Picking the hall its owner already drew IS the step (everybody sees the same venue). */
const drawnVenue = (org: string, sampleVenue: string, sampleEvent: string): SQL => sql`exists (
  select 1 from ${venueStructures} s
  where s.venue_id <> ${sampleVenue}::uuid
    and jsonb_array_length(coalesce(s.structure -> 'walls', '[]'::jsonb)) > 0
    and (
      s.organization_id = ${org}::uuid
      or exists (select 1 from ${venueGrants} g where g.venue_id = s.venue_id and g.grantee_org_id = ${org}::uuid and g.state = 'active')
      or exists (select 1 from ${events} e where e.venue_id = s.venue_id and e.organization_id = ${org}::uuid and e.id <> ${sampleEvent}::uuid)
    )
)`;

function questions(kind: OrgKind, org: string): Partial<Record<StepId, SQL>> {
  const { venueId, eventId } = sampleIds(org);
  const anEvent = sql`exists (select 1 from ${events} e where e.organization_id = ${org}::uuid and e.id <> ${eventId}::uuid)`;
  if (kind === "supplier")
    return {
      items: sql`exists (select 1 from ${products} p where p.organization_id = ${org}::uuid and not p.archived)`,
      publish: sql`exists (select 1 from ${products} p where p.organization_id = ${org}::uuid and not p.archived and p.visibility = 'public')`,
      details: sql`exists (select 1 from ${studioSettings} s where s.organization_id = ${org}::uuid and btrim(s.phone) <> '')`,
    };
  if (kind === "venue")
    return {
      venue: drawnVenue(org, venueId, eventId),
      menu: sql`exists (select 1 from ${menuPackages} m where m.organization_id = ${org}::uuid)`,
      booking: anEvent,
    };
  const base = STANDARD_ITEMS.map((i) => sql`${standardProductId(org, i.key)}::uuid`);
  return {
    venue: drawnVenue(org, venueId, eventId),
    catalog: sql`exists (select 1 from ${products} p where p.organization_id = ${org}::uuid and (p.unit_price is not null or p.id not in (${sql.join(base, sql`, `)})))`,
    event: anEvent,
    quote: sql`exists (select 1 from ${issuedQuotes} q where q.organization_id = ${org}::uuid and q.event_id <> ${eventId}::uuid)`,
  };
}

/** Null for a business that is no longer new, and then none of the questions is asked: this runs on every
 *  opening of the home page, for every business there is. */
export async function stepsDone(organizationId: string, kind: OrgKind): Promise<StepsDone | null> {
  const asked = Object.entries(questions(kind, organizationId)) as [StepId, SQL][];
  const [row] = await db()
    .select({ id: organizations.id, ...Object.fromEntries(asked.map(([id, q]) => [id, sql<boolean>`${q}`])) })
    .from(organizations)
    .where(and(eq(organizations.id, organizationId), gt(organizations.createdAt, newSince())))
    .limit(1);
  if (!row) return null;
  const answers = row as Record<string, unknown>;
  return Object.fromEntries(asked.map(([id]) => [id, answers[id] === true]));
}

/** What the home page and the settings' help show, or null when there is nothing left to say: every step done, the
 *  business no longer new, or a member the steps are not for. NEVER THROWS: a checklist that could not be
 *  read costs itself, not the page round it. */
export async function readFirstSteps(session: Session): Promise<FirstSteps | null> {
  const { organizationId, organizationKind, role } = session;
  if (session.kind !== "studio" || !organizationId || role === "crew") return null;
  const kind = organizationKind ?? "studio";
  try {
    const done = await stepsDone(organizationId, kind);
    if (!done || progress(kind, done).next === null) return null;
    if (kind !== "studio") return { kind, done, sample: null, sampleVenueId: null };
    const { ids, venue, event } = await sampleState(organizationId);
    return { kind, done, sample: event ? { eventId: ids.eventId, venueId: ids.venueId } : null, sampleVenueId: venue ? ids.venueId : null };
  } catch (err) {
    console.error("first steps not read", err);
    return null;
  }
}
