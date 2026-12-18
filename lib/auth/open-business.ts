// Opening a business — its organisation, settings row, owner, base catalog, a venue's first venue,
// and whatever was addressed to the owner's email before the business existed.
//
// A PLAIN module, not "use server": it opens a business for the person it is HANDED, and that must
// never be an endpoint. Two callers decide who that is first:
//   - completeOnboarding (lib/auth/actions.ts) — the signed-in person at /welcome;
//   - approveAccess / setWaitlistOpen (lib/access/actions.ts) — an operator letting a waiting person
//     in (docs/superpowers/specs/2026-12-04-waitlist-design.md), with the answers /welcome recorded.
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { installStandardCatalog } from "@/lib/catalog/standard/install";
import { adoptVenueGrants, openFirstVenue } from "@/lib/venues/granted";
import { adoptLinkInvites } from "@/lib/event-links/sync";
import { revalidateSettings } from "@/lib/db/revalidate";
import { organizations, studioSettings, users } from "@/lib/db/schema";
import { SINGLE_ORG_ID } from "@/lib/db/org";
import { ORG_HOME, type OrgKind } from "./kinds";
import { withBellOpen } from "@/lib/notifications/types";
import { homeOf } from "./home";

/** The three answers /welcome asks, already checked. */
export interface BusinessAnswers {
  studioName: string;
  phone: string;
  orgKind: OrgKind;
}

/** Who the business is for: a studio account with no organisation yet. */
export interface BusinessOwner {
  userId: string;
  email: string;
  name: string | null;
}

/** Today, as the SERVER's calendar day. `toISOString().slice(0,10)` would be the UTC day, which is
 *  yesterday for anyone signing up after 9pm in Israel. */
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Open the business. `opened` false = the person already had one (another tab, an earlier
 *  approval): nothing was written, `home` is where they belong. */
export async function openBusiness(
  owner: BusinessOwner,
  answers: BusinessAnswers,
): Promise<{ opened: boolean; home: string; venueId?: string }> {
  const { studioName, phone, orgKind } = answers;
  const organizationId = await claimOrganization(studioName, orgKind);
  const database = db();
  // Conditional on "still has no organisation", so two tabs pressing המשך (or an approval racing
  // the switch) cannot attach one person to two studios: the second update matches nothing.
  const [claimed] = await database
    .update(users)
    .set({ organizationId, role: "owner", joinedAt: today() })
    .where(and(eq(users.id, owner.userId), sql`${users.organizationId} is null`))
    .returning({ id: users.id });
  if (!claimed) return { opened: false, home: await homeOf(owner.userId) };

  await database
    .update(studioSettings)
    .set({ ownerName: owner.name ?? "", phone })
    .where(eq(studioSettings.organizationId, organizationId));

  // BEST-EFFORT: the studio is real, and refusing someone their studio over a shelf of furniture
  // is the wrong trade. `npm run catalog:standard` is the retry, and it is idempotent.
  // A supplier gets none of it: the base tables are a DESIGNER's shelf (every hall's 1.80 round),
  // and a supplier's catalog is what they sell, published row by row.
  if (orgKind === "studio") {
    try {
      await installStandardCatalog(organizationId);
    } catch (error) {
      console.error("standard catalog install failed for", organizationId, error);
    }
  }
  // A hall's business IS its place: the name it gave is its first venue's, open and selected on
  // arrival (the welcome screen sets it active). Best-effort like the catalog — the switcher's
  // "מתחם חדש" is the retry.
  let venueId: string | undefined;
  if (orgKind === "venue") {
    try {
      venueId = await openFirstVenue(organizationId, studioName);
    } catch (error) {
      console.error("first venue failed for", organizationId, error);
    }
  }
  // What was handed to this ADDRESS before it had a business is its business's now: a venue shared
  // with it as a guest (lib/venues/granted.ts), and — for a designer — an evening a venue named it
  // the designer of (lib/event-links/sync.ts). Best-effort, like the catalog above.
  let invited = 0;
  try {
    await adoptVenueGrants(owner.email, owner.userId, organizationId);
    if (orgKind === "studio") invited = await adoptLinkInvites(owner.email, organizationId);
  } catch (error) {
    console.error("adopting invitations failed for", organizationId, error);
  }
  revalidateSettings();
  // A hall's invitation brought this person here (EVE-45): land on it — the bell's sheet, opened,
  // is where an invitation is accepted (components/notifications-sheet.tsx).
  const home = invited > 0 ? withBellOpen(ORG_HOME[orgKind]) : ORG_HOME[orgKind];
  return { opened: true, home, venueId };
}

/**
 * The organisation the new studio will own.
 *
 * Normally: a brand-new one, with its settings row.
 *
 * THE EXCEPTION, and it is a migration convenience with an expiry date: before sign-up existed,
 * every row in this database belonged to one placeholder organisation. So the FIRST account adopts
 * that placeholder — the data that existed before there were accounts belongs to the first account.
 * Three conditions, all required: the well-known placeholder id, no users in it yet, and not
 * production, where that row should never have been seeded.
 */
async function claimOrganization(studioName: string, kind: OrgKind): Promise<string> {
  const database = db();

  if (process.env.NODE_ENV !== "production") {
    const [placeholder] = await database
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, SINGLE_ORG_ID))
      .limit(1);
    if (placeholder) {
      const [{ count }] = await database
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.organizationId, SINGLE_ORG_ID));
      if (count === 0) {
        await database.update(organizations).set({ name: studioName, kind }).where(eq(organizations.id, SINGLE_ORG_ID));
        await database
          .insert(studioSettings)
          .values({ organizationId: SINGLE_ORG_ID, businessName: studioName })
          .onConflictDoUpdate({ target: studioSettings.organizationId, set: { businessName: studioName } });
        return SINGLE_ORG_ID;
      }
    }
  }

  const [org] = await database.insert(organizations).values({ name: studioName, kind }).returning({ id: organizations.id });
  await database.insert(studioSettings).values({ organizationId: org.id, businessName: studioName });
  return org.id;
}
