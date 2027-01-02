// Data model — the tables behind lib/*/actions.ts.
//
// THE RULE OF THIS FILE: the TypeScript types in lib/*/types.ts are the source of truth, and every
// column here exists to hold one of them. When the two disagree, this file is what's wrong — the
// app has been maintained continuously and the schema had not, which is how it drifted a whole
// product model behind (a PDF-import table that no longer has a feature, an events table missing
// ten of the fields the meeting form collects, and no table at all for the gallery). Each block
// below names the type it carries, so the next drift is visible instead of silent.
//
// ADR-2: every table carries organizationId and every query filters by it. The one deliberate
// exception is venue_grants, which exists to cross that line — see its own note.
//
// Three decisions worth stating, because each one departs from a default:
//
//  1. PRIMARY KEYS ARE UUIDv4, NOT `bigint identity`. Postgres guidance prefers sequential keys
//     (random UUIDs fragment the index), and it is right for tables that grow to millions. It
//     loses here because Eve's ids are minted in the BROWSER: the canvas creates a table, selects
//     it, and lets the designer drag it before any server round-trip has happened
//     (crypto.randomUUID() in studio-screen.tsx). Server-assigned ids would mean a placeholder id
//     and a reconciliation pass on every optimistic edit. The tables this touches top out in the
//     tens of thousands of rows for a studio, where the fragmentation cost is not measurable.
//
//  2. NO GIN INDEXES ON THE BIG JSONB COLUMNS (design_documents.content, venues.plan,
//     venue_structures.structure). GIN pays off when you query INTO a document; every one of these
//     is read and written whole, as one value, by exactly one screen. An index would be write cost
//     with no read to earn it back. If a query ever reaches inside one of them, that is the moment
//     to add the index — not now.
//
//  3. RLS IS NOT DEFINED HERE YET. Row-level security is how ADR-2 actually gets enforced, and its
//     policies key on the signed-in user — which does not exist until auth lands. A policy written
//     against an auth function that isn't wired yet cannot be tested, and an untested RLS policy is
//     a data leak with a false sense of safety. So: policies land WITH auth, in the same change, on
//     these tables. ⚠ Until then the org filter in the server actions is the ONLY tenant boundary,
//     which is precisely the "application-level filtering only" anti-pattern — acceptable strictly
//     because there is one organization and no public signup, and not a day longer.
import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  smallint,
  bigint,
  numeric,
  boolean,
  jsonb,
  date,
  time,
  timestamp,
  primaryKey,
  foreignKey,
  check,
  index,
  unique,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import type { DesignDocumentContent, StageTemplate, TableDesign } from "@/lib/design-document/types";
import type { Composition, FlowerLine, MapAppearance, ResizeSpec } from "@/lib/catalog/types";
import type { VenuePlan } from "@/lib/venues/types";
import type { VenueStructure } from "@/lib/venues/structure";
import type { ZoneSource, ZoneCapacity } from "@/lib/venues/zone";
import type { ElementStyle } from "@/lib/element-style";
import type { MeetingStepId } from "@/lib/meeting/steps";
import type { DocStyleSetting } from "@/lib/documents/style";
import type { CheckpointOffsets } from "@/lib/production/runway";
import type { QuoteLayout } from "@/lib/quotes/layout";
import type { EventContact, EventPerson } from "@/lib/events/people";
import type { SetupDay } from "@/lib/events/setup-day";
import type { ClientMessageKind, ClientMessageRules } from "@/lib/client-messages/rules";
import type { InquiryPick } from "@/lib/inquiries/rules";
import type { SetupRules } from "@/lib/production/setup-rules";
import type { SavedColour } from "@/lib/colour/saved";
import type { NotificationKind, NotificationPayload } from "@/lib/notifications/types";
import type { EmailGroup } from "@/lib/notifications/email-groups";
import type { SceneSettings } from "@/lib/scene/types";
import type { Course, DishTag, PackageCourse, PackageExtra } from "@/lib/menus/types";
import type { ClientAccess, ClientPrices, ClientStart } from "@/lib/client-portal/access";
import type { CommentAnchor, CommentSide } from "@/lib/comments/types";
import type { DaySlot, EventVendor, RunStep, ServiceStyle, SpecialMeal } from "@/lib/hosting/types";
import type { LinkState } from "@/lib/event-links/types";
import type { IssuerSnapshot, PrintedFacts } from "@/lib/account/rules";
import type { AuditAction, AuditPeople } from "@/lib/audit/types";
import type { OrgKind } from "@/lib/auth/kinds";
import type { LibraryData, LibraryKind } from "@/lib/catalog/library";
import type {
  AllocationStatus,
  DocumentCredit,
  DocumentCustomer,
  DocumentIssuer,
  DocumentKind,
  DocumentLine,
  DocumentPayment,
  DocumentStatus,
  DocumentTotals,
  ScheduleItem,
  VatStatus,
} from "@/lib/billing/types";

// ── Enums ──────────────────────────────────────────────────────────────────────────────────────
// Which layer of the room a product lives on (Product.layer).
export const layerEnum = pgEnum("layer", ["table", "floor", "ceiling"]);
// What a price is per (Product.priceUnit) — a drape sold by the running metre is not "one unit".
export const priceUnitEnum = pgEnum("price_unit", ["unit", "m", "m2"]);
// Who may see a catalog item (Product.visibility). `private` is the whole catalog today: the
// column exists so that publishing an item is a per-product decision the designer makes
// deliberately, never a side effect of some other setting.
export const visibilityEnum = pgEnum("product_visibility", ["private", "public"]);
// What a named region of a venue is (lib/venues/zone.ts).
export const zoneKindEnum = pgEnum("zone_kind", ["hall", "canopy", "open", "service"]);
// What kind of entry occupies a day in the diary (lib/appointments/types.ts). The first three are
// sit-downs with a client; the middle four are not — a blocked date, a holiday, a delivery, a
// personal errand — and they carry no client, no phone and no event. They share one enum, and one
// table, because they all answer "what is on the 12th?".
//
// ⚠ APPEND ONLY. Postgres can add a value to an enum but cannot remove one, and the four non-client
// kinds were added in migration 0004 for exactly that reason: reordering this list would generate a
// migration that drops and recreates the type, taking the column's data with it.
export const appointmentKindEnum = pgEnum("appointment_kind", [
  "consultation",
  "followup",
  "walkthrough",
  "other",
  "constraint",
  "vacation",
  "supply",
  "personal",
  // A venue's sitting: the couple tastes the menu before choosing it (lib/hosting).
  "tasting",
]);
export const exportTypeEnum = pgEnum("export_type", ["placement_map", "packing_list", "quote"]);
export const discountTypeEnum = pgEnum("discount_type", ["amount", "percent"]);
// What KIND of stock a catalog item is (Product.stockKind) — the one column the whole procurement
// forecast turns on, because the three kinds want three different reductions over the same data:
//
//   owned      — the studio has it and lays it again at every event. The question is "do I own
//                enough for the busiest day", so the reduction is PEAK CONCURRENT demand across
//                overlapping events, compared to stock_qty. Summing it monthly is meaningless: one
//                30m carpet used at four events is 30m of asset, not 120m of purchasing.
//   consumable — used up. The monthly SUM is exactly the right number: it is what to buy.
//   rented     — brought in per event and returned. Neither summed nor peaked: it is a list of
//                order lines, one per event and date, grouped by supplier.
export const stockKindEnum = pgEnum("stock_kind", ["owned", "consumable", "rented"]);
// Which SIDE of the product an account is on, and the one distinction that is not a role.
//
// A `studio` account is a designer or supplier: they own an organisation and everything in it —
// venues, catalog, events, prices. A `client` account is the couple whose wedding it is. They own
// no organisation at all; they are shown things, by the studio, about their own event.
//
// It is deliberately NOT a value of studioRoleEnum. owner/designer/crew are rungs of one ladder,
// where each can do everything the one below can; a client is not a smaller designer, and modelling
// them as the bottom rung is how "crew can't see prices" quietly becomes the rule that is supposed
// to be keeping a client out of the whole studio.
export const accountKindEnum = pgEnum("account_kind", ["studio", "client"]);
// People. Two ladders, because they answer two different questions: what you are inside this
// studio (lib/team/types.ts), and what you may do to one property (lib/venues/access.ts).
export const studioRoleEnum = pgEnum("studio_role", ["owner", "designer", "crew"]);
export const venueRoleEnum = pgEnum("venue_role", ["viewer", "editor", "manager"]);
export const grantKindEnum = pgEnum("grant_kind", ["member", "guest"]);
// One state, two words in the app: StudioMember calls it "invited", VenueGrant calls it "pending".
// They mean the same thing — invitation sent, not yet accepted — so there is one enum, and the
// mapping layer picks the word its screen uses.
export const inviteStateEnum = pgEnum("invite_state", ["pending", "active"]);
/** What an organisation IS (Organization.kind). A studio designs events; a supplier publishes a
 *  catalog that studios pull from (lib/marketplace/). Same tables, same tenant seam — the kind only
 *  decides which screens exist and which cross-organisation read is allowed. */
export const organizationKindEnum = pgEnum("organization_kind", ["studio", "supplier", "venue"]);
/** The supplier's answer to an order (Order.status, lib/orders/). Typed by the OTHER party, which
 *  is why it is allowed on a screen that otherwise derives everything: "the supplier said yes" is
 *  derivable from nothing, the same reasoning as events.confirmed_at. */
export const orderStatusEnum = pgEnum("order_status", ["sent", "confirmed", "partial", "delivered", "declined"]);
/** A client's standing on one event's sketch (event_clients.role). */
export const clientRoleEnum = pgEnum("client_role", ["viewer", "editor"]);
/** A sketch proposal's life (sketch_proposals): the client is editing it, it waits for the
 *  designer, or the designer has answered. Withdrawing a sent one puts it back to `draft`. */
export const proposalStatusEnum = pgEnum("proposal_status", ["draft", "submitted", "resolved"]);

// ── Column helpers ─────────────────────────────────────────────────────────────────────────────
const orgId = () => uuid("organization_id").notNull();
const id = () => uuid("id").primaryKey().defaultRandom();
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// ── The tenant and its people ──────────────────────────────────────────────────────────────────

export const organizations = pgTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  /** studio (the default, every organisation before 2026-10) or supplier. See organizationKindEnum. */
  kind: organizationKindEnum("kind").notNull().default("studio"),
  createdAt: created(),
});

/** Everyone with an account: the studio's own people (StudioMember, lib/team/types.ts) and the
 *  clients whose events they are designing.
 *
 *  ONE table, not two, because a person has one set of credentials. Two tables would mean two
 *  password columns, two sign-in paths and two places to get a lockout or a reset wrong — and the
 *  day a designer is also somebody else's client, two rows fighting over one email. What differs
 *  between the two kinds is not how they sign in; it is what they are attached to. */
export const users = pgTable(
  "users",
  {
    id: id(),
    /** ⚠ NULL for client accounts, and that is the whole point: a client belongs to no studio.
     *
     *  Note this is the one organizationId in the schema that is nullable — everywhere else it is
     *  the tenant key and NOT NULL. Here it answers "which studio is this person OF", and for a
     *  client the honest answer is none. Which events they may see is a different question, with
     *  its own table (event_clients) — a client of one studio must not become a member of it. */
    organizationId: uuid("organization_id"),
    /** studio (designer/supplier) or client. See accountKindEnum. */
    kind: accountKindEnum("kind").notNull().default("studio"),
    email: text("email").notNull().unique(),
    name: text("name"),
    /** Meaningful only for studio accounts; a client is not a rung on this ladder. */
    role: studioRoleEnum("role").notNull().default("designer"),
    state: inviteStateEnum("state").notNull().default("pending"),
    /** ⚠ LEGACY. Passwords live in auth_accounts now (Better Auth's "credential" row, same scrypt
     *  format); migration 0019 copied every hash there and nothing reads this column any more. It is
     *  kept until that migration has run on Neon, then dropped.
     *
     *  scrypt, salted per user — see lib/auth/password.ts for the encoding.
     *
     *  NULLABLE, and that is the whole difference between the two rows this table holds: someone
     *  who signed up has a hash, someone who was INVITED is a real row with a real email and no
     *  password until they accept. A NOT NULL column would force an invitation to invent a
     *  credential nobody chose, which is a credential that can be guessed. */
    passwordHash: text("password_hash"),
    /** The invitation, when this row is one.
     *
     *  ⚠ A HASH of the token, never the token — same rule as sessions, for the same reason: this
     *  link IS an account, so a leaked database dump must not be a way to walk into a studio. The
     *  consequence is deliberate and visible in the UI: the link can be SHOWN once, when it is
     *  minted. A designer who loses it generates a new one, which invalidates the old.
     *
     *  Cleared on acceptance, so a used link stops working — the row keeps no memory of it. */
    inviteTokenHash: text("invite_token_hash"),
    /** Invitations expire. An address that was invited and never joined must not stay claimable
     *  forever, because the row also blocks that address from signing up on its own. */
    inviteExpiresAt: timestamp("invite_expires_at", { withTimezone: true }),
    /** The day they joined the studio, as the settings list prints it — a calendar date, not the
     *  instant the row was written, which is what createdAt already says. */
    joinedAt: date("joined_at"),
    /** Whether the person proved they own `email` (Better Auth, lib/auth/auth.ts). An invitation
     *  link proves it, so does Google; a plain sign-up proves it by clicking the verification mail. */
    emailVerified: boolean("email_verified").notNull().default(false),
    /** A profile picture URL, when a provider supplied one. Better Auth's core user field. */
    image: text("image"),
    /** Whether sign-in asks for an authenticator-app code after the password (Better Auth's
     *  twoFactor plugin, lib/auth/auth.ts). Set only once the first code was typed back, so a setup
     *  abandoned halfway leaves it false. Migration 0031 must reach production BEFORE the code that
     *  reads it: Better Auth reads whole users rows. */
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    /** Set when an Eve operator disabled this person (EVE-41, lib/admin/): sign-in is refused and
     *  every session and AI token is ended. Null = enabled. Migration 0042 must reach production
     *  BEFORE the code that reads it: Better Auth reads whole users rows. */
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    /** The operator's own note on the disable; shown only in /admin, never sent to the person. */
    disabledReason: text("disabled_reason"),
    /** The last time this person was seen, written by Better Auth's session hooks (≈ once a day per
     *  device). Stored, not derived: sessions are deleted at sign-out, so their dates would forget. */
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("users_org_idx").on(t.organizationId),
    // The join screen's only lookup: one token, one row.
    uniqueIndex("users_invite_token_key").on(t.inviteTokenHash),
  ],
);


/** Who accepted which version of the terms and the privacy policy, and when (EVE-9; `LEGAL_VERSION`,
 *  lib/legal/status.ts). Written by `signUp` through `termsAcceptance` — and only once the texts are
 *  published: nobody is asked to accept a draft, so the table is empty until then.
 *
 *  ⚠ Its OWN table, never columns on `users`: Better Auth reads and returns whole `users` rows, so a
 *  column added there must exist in the database before the code that declares it deploys, or every
 *  sign-in fails. Kept apart, this code deploys safely before its migration and the table is needed
 *  only from go-live. A row per acceptance, so accepting a later version adds a row and keeps the
 *  earlier one. */
export const legalAcceptances = pgTable(
  "legal_acceptances",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("legal_acceptances_user_version_key").on(t.userId, t.version)],
);

/** A business that asked to be opened while the waitlist holds (lib/access/, spec
 *  docs/superpowers/specs/2026-12-04-waitlist-design.md): the three answers /welcome asked, kept
 *  until an operator approves and lib/auth/open-business.ts opens the business with them. One per
 *  person; its own table, never columns on `users` (Better Auth reads whole users rows). */
export const accessRequests = pgTable("access_requests", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  studioName: text("studio_name").notNull(),
  phone: text("phone").notNull().default(""),
  /** OrgKind (lib/auth/kinds.ts) — checked when written. */
  orgKind: text("org_kind").$type<OrgKind>().notNull(),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  /** Set when the business was opened. No FK on the approver: an operator may be erased. */
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  approvedBy: uuid("approved_by"),
});

/** Which notification emails a person turned OFF (EVE-36; lib/notifications/email-groups.ts). No row
 *  = every group on. Its own table, never a column on `users` (Better Auth reads whole users rows),
 *  and per PERSON: two designers of one studio choose for themselves. */
export const notificationSettings = pgTable("notification_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** EmailGroup ids — checked when written (`isEmailGroup`). */
  emailOff: text("email_off").array().$type<EmailGroup[]>().notNull().default([]),
  updatedAt: updated(),
});

/** The platform's own switches — nobody's business. One row, id 1 (lib/access/gate.ts). */
export const platformSettings = pgTable("platform_settings", {
  id: integer("id").primaryKey(),
  /** The operator's "פתוח לכולם": an armed environment (ACCESS_WAITLIST=on) lets everyone in. */
  waitlistOpen: boolean("waitlist_open").notNull().default(false),
  changedAt: timestamp("changed_at", { withTimezone: true }),
  changedBy: uuid("changed_by"),
});

// ── Better Auth (lib/auth/auth.ts) ─────────────────────────────────────────────────────────────
// Who is signed in, and how they prove it. Better Auth owns these four tables; `users` above is
// its "user" model too, mapped field by field, so a person is still ONE row and every foreign key in
// this schema still points at users.id. Roles, tenancy and venue grants stay in our own tables —
// Better Auth answers "who", nothing else (docs/02, ADR-10).

/** A signed-in browser. The cookie carries this token SIGNED with BETTER_AUTH_SECRET, and only a
 *  validly signed cookie is ever looked up, so a database dump alone cannot be replayed as a login
 *  without that secret, which lives with the deployment, never in the database. Revoking is still
 *  deleting a row. */
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId)],
);

/** How a person signs in: a password ("credential", the scrypt hash in `password`, lib/auth/password.ts)
 *  or a Google account. One person, several rows. */
export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The provider's id for the person (Google's "sub"); the user's own id for "credential". */
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("auth_accounts_user_idx").on(t.userId),
    uniqueIndex("auth_accounts_provider_key").on(t.providerId, t.accountId),
  ],
);

/** One-time values: email verification and password-reset tokens, Google sign-in state.
 *  `identifier` is stored HASHED (verification.storeIdentifier in lib/auth/auth.ts), so a dump
 *  holds no usable reset link. */
export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("auth_verifications_identifier_idx").on(t.identifier)],
);

/** A person's second step (Better Auth's twoFactor plugin): the authenticator app's secret and the
 *  backup codes, both ENCRYPTED with the auth secret. One row per person; it goes with them. A row
 *  with `verified` false is a setup whose first code was never typed back while users.two_factor_enabled
 *  is false, and the MAILED code (EVE-218, lib/auth/email-code.ts) while it is true. */
export const authTwoFactors = pgTable(
  "auth_two_factors",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    verified: boolean("verified").notNull().default(true),
    /** Wrong codes in a row; past the plugin's limit the account is locked for a while. */
    failedVerificationCount: integer("failed_verification_count").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [uniqueIndex("auth_two_factors_user_key").on(t.userId)],
);

/** Rate-limit counters for the sign-in, sign-up and reset endpoints. In the database because on
 *  Vercel every request may land on a different instance: an in-memory counter limits nothing. */
export const authRateLimits = pgTable("auth_rate_limits", {
  id: id(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  /** Milliseconds since the epoch, as Better Auth writes it. */
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ── AI connections (EVE-117): Better Auth's oauth-provider plugin ──
// An AI app (claude.ai, ChatGPT, Gemini) signs a person in through OAuth and then acts AS them at
// /api/mcp only. The shapes are the plugin's own (@better-auth/oauth-provider 1.7.30, its `schema`),
// mapped in lib/auth/auth.ts; the JS keys must stay the plugin's field names. `reference_id` is the
// BUSINESS the person approved the app for (lib/auth/oauth.ts consentReferenceId) — a person belongs
// to exactly one, so it is their users.organization_id at the time of approval.

/** An AI app that registered itself (RFC 7591 dynamic registration). Not any business's: one row
 *  serves every person who connects that app. */
export const oauthClients = pgTable("oauth_clients", {
  id: id(),
  clientId: text("client_id").notNull().unique(),
  /** Hashed (storeClientSecret default); a public client (PKCE, no secret) has none. */
  clientSecret: text("client_secret"),
  clientDiscoveryId: text("client_discovery_id"),
  disabled: boolean("disabled").default(false),
  skipConsent: boolean("skip_consent"),
  enableEndSession: boolean("enable_end_session"),
  subjectType: text("subject_type"),
  scopes: text("scopes").array(),
  clientCredentialsScopes: text("client_credentials_scopes").array().default([]),
  /** Set only for a client a signed-in person created (we allow none — registration is open). */
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  name: text("name"),
  uri: text("uri"),
  icon: text("icon"),
  contacts: text("contacts").array(),
  tos: text("tos"),
  policy: text("policy"),
  softwareId: text("software_id"),
  softwareVersion: text("software_version"),
  softwareStatement: text("software_statement"),
  redirectUris: text("redirect_uris").array().notNull(),
  postLogoutRedirectUris: text("post_logout_redirect_uris").array(),
  backchannelLogoutUri: text("backchannel_logout_uri"),
  backchannelLogoutSessionRequired: boolean("backchannel_logout_session_required"),
  tokenEndpointAuthMethod: text("token_endpoint_auth_method"),
  applicationType: text("application_type"),
  jwks: text("jwks"),
  jwksUri: text("jwks_uri"),
  grantTypes: text("grant_types").array(),
  responseTypes: text("response_types").array(),
  requirePKCE: boolean("require_pkce"),
  dpopBoundAccessTokens: boolean("dpop_bound_access_tokens").default(false),
  referenceId: text("reference_id"),
  metadata: jsonb("metadata"),
});

/** A protected resource tokens are issued for (RFC 8707) — /api/mcp. Seeded by the plugin. */
export const oauthResources = pgTable("oauth_resources", {
  id: id(),
  identifier: text("identifier").notNull().unique(),
  name: text("name").notNull(),
  accessTokenTtl: integer("access_token_ttl"),
  refreshTokenTtl: integer("refresh_token_ttl"),
  signingAlgorithm: text("signing_algorithm"),
  signingKeyId: text("signing_key_id"),
  allowedScopes: text("allowed_scopes").array(),
  customClaims: jsonb("custom_claims"),
  dpopBoundAccessTokensRequired: boolean("dpop_bound_access_tokens_required").default(false),
  disabled: boolean("disabled").default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  policyVersion: integer("policy_version").default(1),
  metadata: jsonb("metadata"),
});

/** Which clients may ask for which resource — authoritative only with enforcePerClientResources. */
export const oauthClientResources = pgTable(
  "oauth_client_resources",
  {
    id: id(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    resourceId: text("resource_id").notNull(),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [
    // Named by hand: the generated name is 64 characters, past Postgres's 63, and a truncated name
    // would no longer match the snapshot.
    foreignKey({ name: "oauth_client_resources_resource_fk", columns: [t.resourceId], foreignColumns: [oauthResources.identifier] }).onDelete("cascade"),
    uniqueIndex("oauth_client_resources_pair_key").on(t.clientId, t.resourceId),
    index("oauth_client_resources_resource_idx").on(t.resourceId),
  ],
);

/** A refresh token (opaque, stored HASHED). With `offline_access` it outlives the browser session
 *  that approved it; "נתק" deletes the consent and revokes these. */
export const oauthRefreshTokens = pgTable(
  "oauth_refresh_tokens",
  {
    id: id(),
    token: text("token").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => authSessions.id, { onDelete: "set null" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: created(),
    revoked: timestamp("revoked", { withTimezone: true }),
    rotatedAt: timestamp("rotated_at", { withTimezone: true }),
    rotationReplayResponse: text("rotation_replay_response"),
    rotationReplayExpiresAt: timestamp("rotation_replay_expires_at", { withTimezone: true }),
    authTime: timestamp("auth_time", { withTimezone: true }),
    confirmation: jsonb("confirmation"),
    scopes: text("scopes").array().notNull(),
  },
  (t) => [
    index("oauth_refresh_tokens_client_idx").on(t.clientId),
    index("oauth_refresh_tokens_session_idx").on(t.sessionId),
    index("oauth_refresh_tokens_user_idx").on(t.userId),
    index("oauth_refresh_tokens_code_idx").on(t.authorizationCodeId),
  ],
);

/** An access token (opaque, stored HASHED; the JWT plugin is off — lib/auth/oauth.ts). About an hour;
 *  /api/mcp looks it up on every call, so revoking takes effect at once. */
export const oauthAccessTokens = pgTable(
  "oauth_access_tokens",
  {
    id: id(),
    token: text("token").unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => authSessions.id, { onDelete: "set null" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    refreshId: uuid("refresh_id").references(() => oauthRefreshTokens.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: created(),
    revoked: timestamp("revoked", { withTimezone: true }),
    confirmation: jsonb("confirmation"),
    scopes: text("scopes").array().notNull(),
  },
  (t) => [
    index("oauth_access_tokens_client_idx").on(t.clientId),
    index("oauth_access_tokens_session_idx").on(t.sessionId),
    index("oauth_access_tokens_user_idx").on(t.userId),
    index("oauth_access_tokens_code_idx").on(t.authorizationCodeId),
    index("oauth_access_tokens_refresh_idx").on(t.refreshId),
  ],
);

/** "Person X let app Y into business Z's catalog" — the row Settings › חיבורי AI lists. */
export const oauthConsents = pgTable(
  "oauth_consents",
  {
    id: id(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    scopes: text("scopes").array().notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("oauth_consents_client_idx").on(t.clientId), index("oauth_consents_user_idx").on(t.userId)],
);

/** Single-use `private_key_jwt` assertion ids. The row id is the plugin's DIGEST, not a uuid. */
export const oauthClientAssertions = pgTable("oauth_client_assertions", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** BusinessSettings (lib/settings/types.ts) + the configured meeting flow
 *  (lib/meeting/steps.ts). Both are written by lib/settings/actions.ts — see the note there on why
 *  one module owns both halves. One row per organization, so the organization id IS the key: a studio
 *  has one letterhead and one meeting shape, and a table that can hold two of either invites the
 *  question of which one is live. */
export const studioSettings = pgTable("studio_settings", {
  organizationId: uuid("organization_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  businessName: text("business_name").notNull().default(""),
  ownerName: text("owner_name").notNull().default(""),
  phone: text("phone").notNull().default(""),
  address: text("address").notNull().default(""),
  logoUrl: text("logo_url"),
  /** ע.מ / ח.פ. A quote from a business with no registration number on it is an offer from an
   *  Instagram handle — the one field a client's accountant looks for first. */
  businessNumber: text("business_number").notNull().default(""),
  email: text("email").notNull().default(""),
  /** The studio's Instagram handle, printed on the quote's letterhead beside the phone and email. */
  instagram: text("instagram").notNull().default(""),
  /** Whether catalog prices and the quote's typed price already INCLUDE VAT (the quote then prints
   *  the VAT inside the total) or exclude it (the quote adds it on top). Israeli studios quoting
   *  private clients quote VAT-inclusive, hence the default. */
  pricesIncludeVat: boolean("prices_include_vat").notNull().default(true),
  /** The studio's signature as an uploaded image, printed over the studio's line on the quote. */
  signatureUrl: text("signature_url"),
  /** Print בס״ד at the top of every page of the quote. */
  showBsd: boolean("show_bsd").notNull().default(false),
  /** Whether a table's place setting gets its line on the quote (EVE-132). Off = the pieces are
   *  still packed and ordered, only the quote leaves the line out (the venue's own china, say). */
  quotePlaceSettings: boolean("quote_place_settings").notNull().default(true),
  /** How long an issued quote holds its price. Without it the price is open forever. */
  quoteValidityDays: integer("quote_validity_days").notNull().default(14),
  /** Payment schedule, cancellation, what is excluded — free text, one line per clause, printed
   *  at the foot of every quote. Free text rather than columns because the clauses themselves
   *  differ per studio and none of them is ever queried into. */
  quoteTerms: text("quote_terms").notNull().default(""),
  /** 0.18 = 18%. numeric, never float — this multiplies money. */
  vatRate: numeric("vat_rate", { precision: 5, scale: 4 }).notNull().default("0.18"),
  currency: text("currency").notNull().default("₪"),
  /** The studio's standing with VAT (VatStatus, lib/billing/types.ts): exempt | licensed | company.
   *  Read by every billing document — a עוסק פטור may never print "חשבונית מס", so the kinds the
   *  app offers follow from this. Text, not an enum: three words that may grow a fourth (a
   *  non-profit) without a migration. */
  vatStatus: text("vat_status").$type<VatStatus>().notNull().default("licensed"),
  /** Bank, branch, account — printed on a payment request so the client can transfer. Free text:
   *  "בנק הפועלים · סניף 612 · חשבון 123456" is how a designer writes it and nothing queries it. */
  bankDetails: text("bank_details").notNull().default(""),
  /** How the studio's documents look (DocStyleSetting, lib/documents/style.ts): the direction —
   *  הזמנה · לוקבוק · סטודיו — and only the settings changed from it. Null = never opened, read as
   *  the default direction. Rewritten whole by Settings → מיתוג מסמכים, never queried into. */
  docStyle: jsonb("doc_style").$type<DocStyleSetting>(),
  /** The stages this studio's meeting has, in order (MeetingStepId[]). Ordered and rewritten
   *  whole by the settings screen, never queried into — an array column says exactly that. */
  meetingFlow: text("meeting_flow").array().$type<MeetingStepId[]>().notNull().default([]),
  /** How many days BEFORE an event each production checkpoint is due (CheckpointOffsets,
   *  lib/production/runway.ts). Per studio, because a designer who books six months out and one who
   *  books six weeks out do not share a schedule.
   *
   *  jsonb rather than six integer columns: it is a small keyed record, rewritten whole by the
   *  settings screen and never queried into — the same argument meetingFlow makes for its array,
   *  and adding a seventh checkpoint should not be a migration. Nullable = "never configured",
   *  which normalizeOffsets() reads as the defaults. */
  checkpointOffsets: jsonb("checkpoint_offsets").$type<CheckpointOffsets>(),
  /** The setup day's studio rules (SetupRules, lib/production/setup-rules.ts): the usual hours and
   *  truck a new setup day starts from, and how long a client, a supplier, an unsent order and a
   *  crewless event wait before "למי לחזור היום" names them. jsonb for checkpointOffsets' reason; null =
   *  never set, read as the defaults. Written only by saveSetupRules. */
  setupRules: jsonb("setup_rules").$type<SetupRules>(),
  /** Above how many mm a stage's open sides need a railing (lib/design-document/stage.ts,
   *  railingRuns). NULL = the rule is OFF, which is the default: a safety threshold is the studio's
   *  to state — it differs by country, venue and insurer — and an app that guessed one would be
   *  either nagging or wrong. The stage's front is never railed whatever this says. */
  stageRailingAboveMm: integer("stage_railing_above_mm"),
  /** The crew's STAIR MODULE: the height of one step and the depth of one tread, mm — what every new
   *  stage's flights are built in (StageBuild.riserMm / treadMm; lib/design-document/stage.ts
   *  stairStepOf). NULL = the comfortable defaults (≤18cm risers, 28cm treads). A stage keeps the
   *  step it was made with, so changing these never redraws a plan already issued. */
  stageStairRiserMm: integer("stage_stair_riser_mm"),
  stageStairTreadMm: integer("stage_stair_tread_mm"),
  /** What a client may do in a newly shared event (ClientAccess, lib/client-portal/access.ts), set by
   *  "שמירה כברירת מחדל". Seeds an event's row on its first share and is never applied again. */
  clientAccessDefault: jsonb("client_access_default").$type<ClientAccess>(),
  /** The studio's saved stages (StageTemplate[], lib/design-document/types.ts) — a shape, its
   *  levels and edges, its finishes, placed again from the stage tool. jsonb for the reason
   *  checkpointOffsets is: a short list rewritten whole and never queried into. Null = none saved. */
  stageTemplates: jsonb("stage_templates").$type<StageTemplate[]>(),
  /** LEGACY: the studio's saved table designs (TableDesign[]) from before they were TABLE SETS in the
   *  catalog. Adopted into `products` and set to null on the studio's next catalog read
   *  (lib/catalog/actions.ts adoptTableDesigns); nothing writes it any more. The column can be
   *  dropped once every environment has been read past that point. */
  tableDesigns: jsonb("table_designs").$type<TableDesign[]>(),
  /** The studio's SAVED colours (SavedColour[], lib/colour/saved.ts) — the colour picker's "שמורים"
   *  row, shared by everyone in the business (EVE-142). jsonb for checkpointOffsets' reason: a short
   *  list (≤40) rewritten whole by lib/colour/actions.ts, never queried into. Null = none saved. */
  savedColours: jsonb("saved_colours").$type<SavedColour[]>(),
  /** The automatic messages to this studio's clients (ClientMessageRules, lib/client-messages/rules.ts):
   *  which are on, after how many days, and since when. ⚠ Null = never set = ALL OFF, and it stays so until
   *  the studio's owner turns one on. Written only by setClientMessage. */
  clientMessages: jsonb("client_messages").$type<ClientMessageRules>(),
  /** A SUPPLIER's own yes: its photographs may stand on studios' public inquiry forms (lib/inquiries). Off
   *  until the supplier's owner turns it on; until then a copied row is shown there without its photo. */
  photosOnForms: boolean("photos_on_forms").notNull().default(false),
  updatedAt: updated(),
});

// Access to one venue, granted by the studio that drew its plan (VenueGrant, lib/venues/access.ts).
//
// The one table in this file that is NOT scoped to a single organization, and deliberately: its
// entire purpose is to cross the boundary ADR-2 draws everywhere else. A venue is a physical
// property, so two studios can legitimately work the same hall off the same plan — grantor and
// grantee are therefore separate columns, and the RLS policy for venues will read this table
// rather than the plain organizationId check that governs everything else.
//
// What a grant conveys is decided by `kind`, not by role: a `guest` gets the plan and anonymous
// availability, never the events, clients or prices at that venue. The authority for that rule is
// grantScope() in lib/venues/access.ts; this table only records which side of it a row is on.
export const venueGrants = pgTable(
  "venue_grants",
  {
    id: id(),
    venueId: uuid("venue_id")
      .notNull()
      .references(() => venues.id, { onDelete: "cascade" }),
    /** The studio that owns the plan and issued the grant. */
    grantorOrgId: uuid("grantor_org_id").notNull(),
    /** Null until an invited address becomes an account (phase 3). */
    granteeOrgId: uuid("grantee_org_id"),
    granteeUserId: uuid("grantee_user_id").references(() => users.id, { onDelete: "cascade" }),
    granteeEmail: text("grantee_email").notNull(),
    granteeName: text("grantee_name"),
    kind: grantKindEnum("kind").notNull(),
    role: venueRoleEnum("role").notNull().default("viewer"),
    state: inviteStateEnum("state").notNull().default("pending"),
    invitedAt: date("invited_at"),
    createdAt: created(),
  },
  (t) => [
    index("venue_grants_venue_idx").on(t.venueId),
    index("venue_grants_grantor_idx").on(t.grantorOrgId),
    index("venue_grants_grantee_org_idx").on(t.granteeOrgId),
    index("venue_grants_grantee_user_idx").on(t.granteeUserId),
    // One person, one grant per venue — re-inviting updates the row instead of stacking a second.
    uniqueIndex("venue_grants_venue_email_key").on(t.venueId, t.granteeEmail),
  ],
);

// ── Catalog ────────────────────────────────────────────────────────────────────────────────────

/** Product (lib/catalog/types.ts). Dimensions stay flat columns rather than a nested jsonb blob:
 *  height is required for phase-2 3D (R-3) and a NOT NULL column is how you actually enforce that,
 *  and "every product taller than 2m" is a query someone will eventually write. */
export const products = pgTable(
  "products",
  {
    id: id(),
    organizationId: orgId(),
    name: text("name").notNull(),
    imageUrl: text("image_url"),
    layer: layerEnum("layer").notNull(),
    category: text("category").notNull(), // CategoryDef id
    // Dimensions, in millimetres. A stretch product (a drape, a carpet) carries no width or depth —
    // it is cut to whatever it must cover, so its size belongs to the placement, not the catalog.
    diameterMm: integer("diameter_mm"),
    widthMm: integer("width_mm"),
    depthMm: integer("depth_mm"),
    heightMm: integer("height_mm").notNull(),
    /** Structured fields exist ONLY where they multiply quantities (candle arms, standard seats);
     *  every other trait is free text in `spec`. */
    categoryFields: jsonb("category_fields")
      .$type<Record<string, string | number>>()
      .notNull()
      .default({}),
    spec: text("spec"),
    /** What the CLIENT reads under the item's name in a quote ("כולל: …"). Its own column and never
     *  `spec`, which holds sizes, supplier codes and the studio's own notes. NULL = nothing said. */
    quoteIncludes: text("quote_includes"),
    /** The flower spec of an arrangement — rows of { name, qty } (FlowerLine), for the categories
     *  that take one. JSON rather than a child table because it is only ever read whole, with its
     *  product, and nobody queries "every arrangement with peonies"; a florist's order is reduced
     *  from the drawings, not from this column. NULL = no spec. */
    flowers: jsonb("flowers").$type<FlowerLine[]>(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }),
    priceUnit: priceUnitEnum("price_unit").notNull().default("unit"),
    styleTags: text("style_tags").array().notNull().default([]),
    /** How the item draws on the plan; absent means "derive it from the dimensions above". */
    appearance: jsonb("appearance").$type<MapAppearance>(),
    /** F-4.5: a product that is placed in any event is archived, never deleted — a design document
     *  must never point at nothing. */
    archived: boolean("archived").notNull().default(false),
    /** Private (the default) means this item exists only in its own studio's catalog. Public means
     *  other studios may see it.
     *
     *  DEFAULTS CLOSED, and the default is enforced here rather than in the app: a product that
     *  somehow arrives without an opinion about who may see it must not become visible to strangers
     *  because of a missing field. Publishing is always an explicit act.
     *
     *  ONE cross-organisation read exists, and it is lib/marketplace/actions.ts: a SUPPLIER
     *  organisation's public rows are what every studio browses. A studio's own public rows (the
     *  base library) cross nothing — the marketplace query filters on organizations.kind. Nobody
     *  ever PLACES another organisation's row: adding from the marketplace COPIES it (below), so
     *  the owner archiving theirs changes no design. */
    visibility: visibilityEnum("visibility").notNull().default("private"),
    /** Where a copied row came from (lib/marketplace/): the supplier's product and organisation.
     *  Provenance only — the copy is this studio's, with its own price, drawing and variants, and
     *  nothing ever writes into it from the source. `synced_at` is when the cost was last taken
     *  from the source, so the drawer can say "הספק עדכן את המחיר" by comparing it to the source's
     *  updated_at. NULL on everything that was not copied from a supplier. */
    sourceProductId: uuid("source_product_id"),
    sourceOrgId: uuid("source_org_id"),
    syncedAt: timestamp("synced_at", { withTimezone: true }),

    /** How far the plan may stretch this item, and in what module (see ResizeSpec). NULL = a thing
     *  of one size, which is most of a catalog. JSON rather than four columns because it is only
     *  ever read whole, by the canvas, and nobody queries "every product that stretches past 6m". */
    resize: jsonb("resize").$type<ResizeSpec>(),
    /** The clear floor this item needs around it, in mm — the studio's safety-distance warning.
     *  NULL = no rule, which is not the same as 0 and must not be collapsed into it. */
    clearanceMm: integer("clearance_mm"),
    /** A COMPOSITE item's parts as they stand together — a fragment of a drawing in the item's own
     *  frame (Composition, lib/catalog/types.ts). JSON for the reason `appearance` is: it is only ever
     *  read whole, with its row, and placing the item copies it into a design document, where its
     *  pieces become ordinary tables and placements. NULL on every ordinary row. */
    composition: jsonb("composition").$type<Composition>(),

    // ── Procurement (lib/suppliers/) ───────────────────────────────────────────────────────────
    /** Who this item is bought or rented from. ONE supplier, not a join table: a many-to-many with
     *  a price per supplier buys exactly one thing — supplier comparison — that nobody has asked
     *  for, and costs a second place for cost to live. Expenses may name any supplier freely, so
     *  buying a batch from someone else is already expressible without this column moving. */
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    /** What the STUDIO pays, as opposed to `unitPrice`, which is what the CLIENT pays.
     *
     *  ⚠ INTERNAL. This is the first cost number in the product and it must never reach /present,
     *  the client portal, a quote or a packing list. `npm run check:costs` asserts that line the
     *  same way check:access asserts the guest one. Per `priceUnit`, like unitPrice — a drape's
     *  cost is per metre because that is how it is bought. */
    costPrice: numeric("cost_price", { precision: 12, scale: 2 }),
    /** owned / consumable / rented — see stockKindEnum. Seeded from the category's default on
     *  create, then owned by the product: a studio that rents its chairs must be able to say so
     *  without the category disagreeing, so this is a stored value and not a lookup. */
    stockKind: stockKindEnum("stock_kind").notNull().default("owned"),
    /** How many the studio owns. Meaningful only when stockKind = 'owned', and NULLABLE on purpose:
     *  a count is only useful while someone keeps it true (R-7), so an owned product without one
     *  shows demand and claims no shortfall rather than inventing a confident wrong number. */
    stockQty: integer("stock_qty"),
    /** The unit the SUPPLIER sells in ("גבעולים", "מטרים") when it differs from the unit the plan
     *  measures in. A florist prices stems; the plan places centrepieces. */
    orderUnit: text("order_unit"),
    /** Order-units per placed unit — 7 stems per centrepiece. NULL means 1, which is right for most
     *  of the catalog. Generalises the `arms` multiplier the packing list already applies. */
    orderFactor: numeric("order_factor", { precision: 10, scale: 3 }),
    /** פחת — whole percent ordered on top of what the plan counts, on a consumable (Product.spareRate).
     *  A rule about the product like `order_factor`, never a usage figure: procurement stays derived.
     *  NULL = the category's default (cut flowers 10%), else none. */
    spareRate: integer("spare_rate"),

    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("products_org_idx").on(t.organizationId),
    // "What do I buy from this supplier?" — the supplier card's own count, and the join the
    // procurement list makes for every row it groups.
    index("products_supplier_idx").on(t.supplierId),
    // The catalog screen's default read is "this org's live products" — the partial index serves it
    // without carrying the archived rows nobody lists.
    index("products_org_live_idx")
      .on(t.organizationId, t.category)
      .where(sql`${t.archived} = false`),
    // "Is this marketplace item already in my catalog" — one lookup per card on /marketplace.
    index("products_source_idx").on(t.organizationId, t.sourceProductId),
  ],
);

/** Variant (lib/catalog/types.ts) — a shade or version. Every placement references a VARIANT, not
 *  a product, so the packing list and quote separate "מפה זהב ×40" from "מפה שמנת ×12". */
export const productVariants = pgTable(
  "product_variants",
  {
    id: id(),
    organizationId: orgId(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull(), // "זהב", "שמנת"
    /** The actual colour, for the picker and the plan. Absent = a version that isn't a colour. */
    swatch: text("swatch"),
    imageUrl: text("image_url"),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }), // inherits the product when null
    archived: boolean("archived").notNull().default(false),
    /** The order the designer put them in; the first is the default a drop lands on. */
    position: integer("position").notNull().default(0),
    createdAt: created(),
  },
  (t) => [
    index("variants_org_idx").on(t.organizationId),
    // FK columns are not indexed automatically, and this one is joined on every catalog read.
    index("variants_product_idx").on(t.productId, t.position),
  ],
);

// ── The property ───────────────────────────────────────────────────────────────────────────────

/** Venue (lib/venues/types.ts). One site plan per venue: a single millimetre plane every zone on
 *  the property is drawn in, plus the calibration measured off it once. */
export const venues = pgTable(
  "venues",
  {
    id: id(),
    organizationId: orgId(),
    name: text("name").notNull(),
    logoUrl: text("logo_url"),
    /** mmPerUnit, the property line, and the placed plan underlay. */
    plan: jsonb("plan").$type<VenuePlan>().notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("venues_org_idx").on(t.organizationId)],
);

/** The venue's ONE wall graph — nodes, walls, doors, fixed features (lib/venues/structure.ts).
 *  One row per venue, held whole: it is read and written as a unit by the plan editor, and the
 *  graph's whole value is that a wall shared by two rooms exists exactly once inside it. */
export const venueStructures = pgTable(
  "venue_structures",
  {
    venueId: uuid("venue_id")
      .primaryKey()
      .references(() => venues.id, { onDelete: "cascade" }),
    organizationId: orgId(),
    structure: jsonb("structure").$type<VenueStructure>().notNull(),
    updatedAt: updated(),
  },
  (t) => [index("venue_structures_org_idx").on(t.organizationId)],
);

/** Zone (lib/venues/zone.ts) — a named region of that structure. Carries no geometry of its own
 *  beyond the anchor or freehand boundary in `source`: the region is re-derived from the walls, so
 *  a wall that moves reshapes the zone instead of leaving a stale copy behind. */
export const zones = pgTable(
  "zones",
  {
    id: id(),
    organizationId: orgId(),
    venueId: uuid("venue_id")
      .notNull()
      .references(() => venues.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: zoneKindEnum("kind").notNull(),
    source: jsonb("source").$type<ZoneSource>().notNull(),
    ceilingHeightMm: integer("ceiling_height_mm").notNull().default(0), // 0 = open to the sky
    capacity: jsonb("capacity").$type<ZoneCapacity>(),
    style: jsonb("style").$type<ElementStyle>(),
    /** What the zone's floor is laid in (SurfaceMaterial — grass, paving, tile…), drawn as a texture
     *  across its whole region. Null = no surface, the kind's tint alone. Plain text, not an enum:
     *  the materials are an app vocabulary that grows, and a value this build does not know reads as
     *  null (toZone). */
    surface: text("surface"),
    /** The zone's colour in the calendar, a key of ZONE_COLOURS (lib/venues/zone-colour.ts). Null =
     *  automatic. Not `style`, which is its tint on the plan. */
    colour: text("colour"),
    createdAt: created(),
  },
  (t) => [index("zones_venue_idx").on(t.venueId), index("zones_org_idx").on(t.organizationId)],
);

// ── Events ─────────────────────────────────────────────────────────────────────────────────────

/** EventSummary (lib/events/types.ts). Status is DERIVED from `step` — the furthest stage the
 *  meeting flow reached — so there is no status column and no second state machine to keep honest.
 *
 *  `eventDate` is a `date`, not a timestamptz: a wedding on 09/08/2026 is that calendar day
 *  everywhere, and storing it as an instant would let a timezone move the wedding. */
export const events = pgTable(
  "events",
  {
    id: id(),
    organizationId: orgId(),
    clientName: text("client_name").notNull(),
    phone: text("phone").notNull().default(""),
    /** The primary contact's own name, when it differs from clientName (the couple). */
    contactName: text("contact_name"),
    /** A second contact, if the couple gave one — a parent, a planner. */
    contact2Name: text("contact2_name"),
    contact2Phone: text("contact2_phone"),
    /** The clients (name, phone, ת.ז each) and the other people to call (name, role, phone) as lists
     *  (lib/events/people.ts, 2026-11-30). Null = saved before the lists: the four single columns above
     *  are read instead (`peopleOf`), and every save writes them back from the lists. Personal data:
     *  the account erase clears both on a kept event (lib/account/rules.ts skeletonPatch). */
    clients: jsonb("clients").$type<EventPerson[]>(),
    contacts: jsonb("contacts").$type<EventContact[]>(),
    /** The client as an INVOICE names them (lib/billing): the legal name when it differs from the
     *  couple's ("משה ורחל כהן" is the event; "כהן אירועים בע״מ" pays), the address a tax invoice
     *  must carry (ניהול ספרים s.9(א)(4)) and the ת.ז / ח.פ a business client needs. Asked once,
     *  when the order is issued, and kept so every later invoice needs no asking. Null = not yet
     *  given; the order dialog falls back to clientName. */
    billingName: text("billing_name"),
    billingAddress: text("billing_address"),
    billingNumber: text("billing_number"),
    eventDate: date("event_date"),
    startTime: time("start_time"),
    // ⚠ `meeting_date` used to live here — one nullable date, i.e. exactly one scheduled meeting per
    // event, ever. It moved out to its own table; see `appointments` below for why.
    venueId: uuid("venue_id").references(() => venues.id, { onDelete: "restrict" }),
    /** The zones' names, joined — denormalised for lists, headers and the quote, which need a label
     *  without loading the venue plan. Rewritten whenever the selection changes. */
    zonesLabel: text("zones_label").notNull().default(""),
    guests: integer("guests").notNull().default(0),
    /** Furthest meeting stage reached: an index into the studio's CONFIGURED flow
     *  (studio_settings.meetingFlow), not into a fixed list. Always clamped on read. */
    step: integer("step").notNull().default(0),
    quoteSentAt: timestamp("quote_sent_at", { withTimezone: true }),
    /** THE CLIENT SAID YES.
     *
     *  The fact this data model was missing entirely, and its absence was not a gap — it was
     *  producing wrong output. `quote_sent_at` records that a PRICE LEFT THE STUDIO, which is a
     *  different fact and always was, and it was the only terminal state an event had. So
     *  procurement, whose own file argues "a first meeting is not a reason to buy flowers", was
     *  reading a sent quote as a commitment and telling the studio to buy stock for events no
     *  client had agreed to. lib/suppliers/actions.ts reads THIS column now.
     *
     *  It is also the one thing on the production runway that a person types, and it earns that:
     *  "the client said yes" is not derivable from anything in here. Everything else on that
     *  screen is a row that already exists (lib/production/runway.ts). */
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    /** The client said no, or went quiet. Recorded rather than deleted, and separate from
     *  `archived`: archiving is a filing decision the designer makes about a FINISHED event, while
     *  this is an outcome. Keeping it is what lets an event leave the runway without leaving the
     *  record — the quote that lost is the only evidence of what was offered and at what price. */
    lostAt: timestamp("lost_at", { withTimezone: true }),
    /** Load-in day, when the truck arrives before the event day. Absent = same day.
     *
     *  An event is a WINDOW, not a day, and this column is what makes collision detection honest:
     *  two events whose dates differ by two days can still want the same chuppah and the same pair
     *  of hands at the same hour, and comparing `event_date` alone would call that clear. */
    setupDate: date("setup_date"),
    /** The setup day's logistics (2026-12-03, the user's "Production" board — the user chose to type
     *  them): when the truck loads and where from, when the crew reaches the venue, when it is
     *  struck, who carries it, who to ask for on site. The ONE typed fact about the day, kept to the
     *  times a person decides; the day itself is `setupDate`, the event's start `startTime`. Written
     *  only by saveSetupDay (lib/events/actions.ts) — never by a whole-event save. Null = not set. */
    setupDay: jsonb("setup_day").$type<SetupDay>(),
    /** גווני האירוע — variant NAMES from the studio's catalog, in the designer's order of
     *  preference. An item placed for this event wears the first of them it stocks
     *  (lib/catalog/shades.ts). Names, not variant ids: one shade spans every product that has it. */
    shades: text("shades").array().notNull().default([]),
    /** סוג האירוע — חתונה, בר מצווה… (EVENT_TYPES, lib/events/types.ts). Free text so a studio's
     *  own word survives; "" = not said. Printed on the quote's cover and title. */
    eventType: text("event_type").notNull().default(""),
    archived: boolean("archived").notNull().default(false),
    createdAt: created(),
  },
  (t) => [
    index("events_org_idx").on(t.organizationId),
    index("events_venue_idx").on(t.venueId),
    // The dashboard and the production runway both read "this org's live events, soonest first".
    index("events_org_date_idx").on(t.organizationId, t.eventDate),
  ],
);

/** The zones an event occupies, in the designer's own order — the ceremony's חופה and the hall it
 *  opens off are one event.
 *
 *  ⚠ CHANGED FROM the previous `events.zoneIds jsonb` column, whose note argued a join table "would
 *  need its own position column to say the same thing". It says two more things that turned out to
 *  matter: a foreign key, so a deleted zone cannot leave a dangling id inside a JSON array; and the
 *  reverse lookup — "which events stand on this zone?" — which the venue editor needs before it
 *  lets someone delete a region that four events are booked into. */
export const eventZones = pgTable(
  "event_zones",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    zoneId: uuid("zone_id")
      .notNull()
      .references(() => zones.id, { onDelete: "restrict" }),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.zoneId] }),
    index("event_zones_zone_idx").on(t.zoneId),
  ],
);

/** Which client accounts may see which event.
 *
 *  This is the whole permission model for the client side, and it is a table rather than a column on
 *  either end for two reasons. A wedding has more than one client — the couple, sometimes a parent
 *  paying for it — and each of them signs in as themselves. And an event is shared DELIBERATELY, by
 *  the designer, at a moment of their choosing: a client seeing a plan is a decision, not a
 *  consequence of the record existing. A row here is that decision, and deleting it is how it is
 *  taken back.
 *
 *  ⚠ It does NOT make the client a member of the studio. It grants sight of one event and nothing
 *  else — never the catalog, never the studio's other clients, and never the internal columns of
 *  this event. What may be rendered for a client stays the /present rule: no prices, no costs, no
 *  quantities on hand.
 */
export const eventClients = pgTable(
  "event_clients",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** When it was shared. There is no separate createdAt: the row IS the sharing. */
    sharedAt: created(),
    /** What this person may do with the event's sketch: `editor` proposes changes (a sketch
     *  proposal, below), `viewer` only looks — the parent paying for it who should see the plan but
     *  not move the tables. Per PERSON, because the couple is two logins and the answer differs. */
    role: clientRoleEnum("role").notNull().default("editor"),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.userId] }),
    // "which events may this person see" is the only read the client side ever does.
    index("event_clients_user_idx").on(t.userId),
  ],
);

/** Appointment (lib/appointments/types.ts) — a meeting with a client, on the calendar.
 *
 *  ⚠ NAMED `appointments`, NOT `meetings`, while every string on screen still says "פגישה". The word
 *  "meeting" was already spent: lib/meeting/ and /meeting are the guided MEETING FLOW, the stages a
 *  designer walks a client through. A `lib/meetings/` sitting one character from `lib/meeting/` is a
 *  mis-import waiting to happen, so the scheduled thing takes a different word in code and keeps the
 *  Hebrew one in the UI.
 *
 *  ⚠ REPLACES `events.meeting_date` (migration 0001, which copies every non-null one in here before
 *  dropping it). That column held one date on the event row, which is one meeting per event for the
 *  life of the event — and docs/01 §מצב פגישה says the opposite in as many words: "פגישה שנייה
 *  ושינויים הם חלק מהתהליך, לא חריגה ממנו". It also could not exist before its event did, so the
 *  first meeting — the one where you find out whether there is an event at all — had nowhere to go.
 */
export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    organizationId: orgId(),
    /** The event this is about — NULL while the couple is still a prospect. That is the whole point
     *  of the table: a meeting may precede its event, or never acquire one. */
    eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
    /** Who it is with, as typed. Denormalised on purpose — same trade as events.zonesLabel: a
     *  prospect has no event to read a name off, and the calendar wants a label without a join. */
    clientName: text("client_name").notNull().default(""),
    phone: text("phone").notNull().default(""),
    /** Which property this concerns — the dashboard scopes to one at a time. NULL means "not tied to
     *  a property yet", and such a meeting shows on EVERY venue's calendar rather than on none;
     *  a prospect meeting that is invisible everywhere is worse than one that is visible twice.
     *  `set null` on delete, not `restrict` like events.venue_id: a property with ten years of past
     *  meetings against it should still be deletable, and losing the association is not losing the
     *  meeting. */
    venueId: uuid("venue_id").references(() => venues.id, { onDelete: "set null" }),
    /** A `date` plus a `time`, never a timestamptz — the same reasoning as events.event_date. A
     *  meeting at 17:00 is at 17:00 in the room where it happens; an instant lets a timezone move it. */
    date: date("date").notNull(),
    startTime: time("start_time"),
    durationMin: integer("duration_min").notNull().default(60),
    kind: appointmentKindEnum("kind").notNull().default("consultation"),
    note: text("note").notNull().default(""),
    /** It was actually held. NOT derived from the date being past: a meeting that was booked and
     *  never happened is a different fact from one that has come and gone, and only the designer
     *  knows which. */
    done: boolean("done").notNull().default(false),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    // The one read the dashboard does: this studio's meetings, in date order.
    index("appointments_org_date_idx").on(t.organizationId, t.date),
    index("appointments_event_idx").on(t.eventId),
    index("appointments_venue_idx").on(t.venueId),
  ],
);

/** DesignDocumentContent (lib/design-document/types.ts) — the heart of the system (ADR-4).
 *  Placements live as JSONB because the canvas reads and writes them as one value.
 *
 *  ⚠ A VERSION IS NOT A SAVE. The comment here used to say "each save is a new row", and that is
 *  what the schema was built for — but the studio autosaves on a 500ms debounce with no save button
 *  (F-3.5), so a row per save is a row every half-second a designer is dragging. An evening's work
 *  would be thousands of copies of a document that is tens of kilobytes each, which is a bill and a
 *  backup problem rather than history anybody asked for.
 *
 *  So a row is minted when something PINS it, and `sealed` is that mark:
 *
 *    • autosave UPDATES the current unsealed row in place — the working drawing, one row per event;
 *    • issuing a quote or producing an export SEALS it (lib/studio/actions.ts `sealDocument`),
 *      freezing that content forever and pinning the output's `document_version` to it;
 *    • the next edit after a seal opens version + 1, because the sealed row may never move again.
 *
 *  That is what F-6.4 and F-7.4 actually need: a quote compares two integers, and the drawing it was
 *  made from is still on disk to compare against. Versions therefore count issued outputs, not
 *  keystrokes. */
export const designDocuments = pgTable(
  "design_documents",
  {
    id: id(),
    organizationId: orgId(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(1),
    content: jsonb("content").$type<DesignDocumentContent>().notNull(),
    /** Pinned by an output, and immutable from then on — see the note above. */
    sealed: boolean("sealed").notNull().default(false),
    createdAt: created(),
    /** When the drawing last changed. `createdAt` stops meaning that the moment autosave updates a
     *  row in place, and "when was this last touched" is the one a designer would ask for. */
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("design_documents_org_idx").on(t.organizationId),
    // "the current document for this event" = the highest version, which is the only read the
    // studio ever does on open.
    uniqueIndex("design_documents_event_version_key").on(t.eventId, t.version),
  ],
);

/** A sketch saved to be started from again (lib/studio/sketch-actions.ts): a whole design document
 *  under the studio's own name for it — "חתונה 300 באולם הגדול" — chosen when an event is opened, or
 *  loaded into one already drawn. Its own table rather than a jsonb list on studio_settings (the
 *  way stage templates are kept): a sketch is a whole document, hundreds of placements, and a list
 *  of forty of them rewritten whole on every save is the storage bill design_documents was built to
 *  avoid. `venueId` is the property it was drawn in — its coordinates are that venue's millimetres,
 *  and what hung on its walls is dropped when the sketch is loaded somewhere else. Set null on
 *  delete: the sketch outlives the venue, as a drawing. */
export const sketchTemplates = pgTable(
  "sketch_templates",
  {
    id: id(),
    organizationId: orgId(),
    name: text("name").notNull(),
    venueId: uuid("venue_id").references(() => venues.id, { onDelete: "set null" }),
    content: jsonb("content").$type<DesignDocumentContent>().notNull(),
    /** A photograph of the real event — the card's cover in the meeting's סקיצת פתיחה. */
    photoUrl: text("photo_url"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("sketch_templates_org_idx").on(t.organizationId)],
);

/** The library (part shapes Plan 8, lib/catalog/library-actions.ts): what a business keeps to use
 *  again on any item — a finish, a part's form, a drawn stone, a free shape — under its own name.
 *  Per organisation, studio or supplier. Using an entry COPIES its data into the product row, never
 *  links it (spec 2026-12-08 DECIDE 12): renaming or deleting an entry never changes an item that
 *  already used it, and nothing here is read by the build, the quote or the outputs. Its own table
 *  rather than a jsonb list on studio_settings: that row is rewritten whole on every save, and a copy
 *  of it goes stale (the doc_style lesson, spec 2026-11-29 §2.9). `data` is stored as
 *  `cleanLibraryData` leaves it, and is cleaned again on read. */
export const libraryItems = pgTable(
  "library_items",
  {
    id: id(),
    organizationId: orgId(),
    kind: text("kind").$type<LibraryKind>().notNull(),
    name: text("name").notNull(),
    data: jsonb("data").$type<LibraryData>().notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("library_items_org_kind_idx").on(t.organizationId, t.kind)],
);

// ── Gallery ────────────────────────────────────────────────────────────────────────────────────

/** GalleryImage (lib/gallery/types.ts) — a PHOTO, linked to exactly ONE catalog product. A product
 *  can have many photos, from different events; that link is the bridge into the studio rail.
 *  `imageUrl` is null until file storage exists; `tone` is the placeholder tile standing in for it
 *  and can be dropped once real files land. */
export const galleryImages = pgTable(
  "gallery_images",
  {
    id: id(),
    organizationId: orgId(),
    name: text("name").notNull(),
    description: text("description"),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    imageUrl: text("image_url"),
    tone: text("tone"),
    createdAt: created(),
  },
  (t) => [
    index("gallery_images_org_idx").on(t.organizationId),
    index("gallery_images_product_idx").on(t.productId),
  ],
);

/** Presentation (lib/gallery/types.ts) — a curated, manually ordered series shown to a client. */
export const presentations = pgTable(
  "presentations",
  {
    id: id(),
    organizationId: orgId(),
    name: text("name").notNull(), // "חופה קלאסית בזהב"
    createdAt: created(),
  },
  (t) => [index("presentations_org_idx").on(t.organizationId)],
);

/** The photos in a presentation, in the order the designer set (F-2.1). A join table rather than an
 *  id array: a photo appears in several presentations, and deleting one has to know where it is
 *  showing. */
export const presentationImages = pgTable(
  "presentation_images",
  {
    presentationId: uuid("presentation_id")
      .notNull()
      .references(() => presentations.id, { onDelete: "cascade" }),
    imageId: uuid("image_id")
      .notNull()
      .references(() => galleryImages.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.presentationId, t.imageId] }),
    index("presentation_images_image_idx").on(t.imageId),
  ],
);

/** תיק האירוע — the photos the client ♥'d during a meeting (F-2.3). The products behind them are
 *  derived from this and pinned to the top of the studio's catalog rail. A row per like, so the
 *  toggle is an insert or a delete rather than a read-modify-write of a JSON array while a client
 *  is watching. */
export const eventLikedImages = pgTable(
  "event_liked_images",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    imageId: uuid("image_id")
      .notNull()
      .references(() => galleryImages.id, { onDelete: "cascade" }),
    likedAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.imageId] }),
    index("event_liked_images_image_idx").on(t.imageId),
  ],
);

// ── Outputs ────────────────────────────────────────────────────────────────────────────────────

/** F-6.3: the manual spare quantity a designer adds to a packing-list row before printing. Stored
 *  so the "no hand-corrections" success metric covers reserves too, instead of them being added in
 *  pen on the printed page.
 *
 *  ⚠ `variant_id` HAS NO FOREIGN KEY, and that is not an oversight. Throughout the app a
 *  "variantId" is a variant's id OR — for a product with no variants — the PRODUCT's own id: the
 *  implicit default a drop lands on (`defaultVariantId`, lib/studio/catalog-resolver.ts). A
 *  reference to product_variants would therefore reject a spare on any un-varianted product, which
 *  is most of a real catalog. A key that can name a row in either of two tables cannot be a foreign
 *  key, so it is a plain uuid, resolved the same way every placement in a design document is.
 *  issued_quotes.hidden_variant_ids holds the same kind of id, for the same reason. */
export const packingSpares = pgTable(
  "packing_spares",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id").notNull(),
    quantity: integer("quantity").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.variantId] }),
    index("packing_spares_variant_idx").on(t.variantId),
  ],
);

/** A produced output (F-6.4): map / packing list / quote, pinned to the document version it was
 *  made from, and numbered per event so the crew can tell whether the sheet in their hand is the
 *  current one. */
export const exports = pgTable(
  "exports",
  {
    id: id(),
    organizationId: orgId(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    designDocumentId: uuid("design_document_id").references(() => designDocuments.id, {
      onDelete: "set null",
    }),
    type: exportTypeEnum("type").notNull(),
    /** The running export number for this event — what gets printed on the sheet. */
    number: integer("number").notNull(),
    documentVersion: integer("document_version").notNull(),
    fileUrl: text("file_url"),
    createdAt: created(),
  },
  (t) => [
    index("exports_org_idx").on(t.organizationId),
    index("exports_document_idx").on(t.designDocumentId),
    uniqueIndex("exports_event_number_key").on(t.eventId, t.number),
  ],
);

/** IssuedQuote (lib/quotes/actions.ts) — F-7.4: a quote locks to the design-document version it was
 *  produced from, so a later edit lights the "העיצוב השתנה מאז ההצעה האחרונה" indicator.
 *
 *  One row per event, matching what the app does: re-issuing overwrites. The mock compared
 *  serialised JSON to detect a change; it compares two integers now — and because issuing SEALS the
 *  document version it names, the drawing the client was shown is still on disk to be compared
 *  against, which the string snapshot could never manage. */
export const issuedQuotes = pgTable(
  "issued_quotes",
  {
    eventId: uuid("event_id")
      .primaryKey()
      .references(() => events.id, { onDelete: "cascade" }),
    organizationId: orgId(),
    designDocumentId: uuid("design_document_id").references(() => designDocuments.id, {
      onDelete: "set null",
    }),
    documentVersion: integer("document_version").notNull(),
    discountType: discountTypeEnum("discount_type").notNull().default("amount"),
    discountValue: numeric("discount_value", { precision: 12, scale: 2 }).notNull().default("0"),
    /** Rows the designer hid, and categories collapsed to one line, before showing the client. */
    hiddenVariantIds: uuid("hidden_variant_ids").array().notNull().default([]),
    mergedCategoryIds: text("merged_category_ids").array().notNull().default([]),
    total: numeric("total", { precision: 12, scale: 2 }).notNull(),
    /** The designer's choices the client was shown (QuoteLayout, lib/quotes/layout.ts) — price mode,
     *  typed price, gifts, titles, notes, photos, order. Null on quotes issued before it existed. */
    layout: jsonb("layout").$type<QuoteLayout>(),
    issuedAt: created(),
  },
  (t) => [
    index("issued_quotes_org_idx").on(t.organizationId),
    index("issued_quotes_document_idx").on(t.designDocumentId),
  ],
);

/** A client's approval of an issued quote, given in their own area (EVE-74). One row per approval: issuing
 *  again overwrites `issued_quotes`, so what was agreed to is kept here (the total, the drawing's sealed
 *  version and the layout as it was sent).
 *
 *  ⚠ The event's answer is `events.confirmed_at`, never this table; `approvalStands`
 *  (lib/client-portal/quote-answer.ts) says whether a row still counts. */
export const quoteApprovals = pgTable(
  "quote_approvals",
  {
    id: id(),
    organizationId: orgId(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Null once that person's account is gone. No name is kept beside it. */
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    /** Which issue: `issued_quotes.issued_at` as it was. */
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull(),
    documentVersion: integer("document_version").notNull(),
    total: numeric("total", { precision: 12, scale: 2 }).notNull(),
    layout: jsonb("layout").$type<QuoteLayout>(),
    /** When it was approved. */
    createdAt: created(),
  },
  (t) => [index("quote_approvals_event_idx").on(t.eventId, t.createdAt), index("quote_approvals_org_idx").on(t.organizationId)],
);

/** An event whose automatic messages the studio stopped (EVE-233): the row IS the stop. Apart from `events`,
 *  so that no whole-event save can bring the messages back. */
export const clientMessageStops = pgTable("client_message_stops", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),
  organizationId: orgId(),
  createdAt: created(),
});

/** The automatic messages that went to clients (EVE-233), one row per event, message and address.
 *
 *  ⚠ WRITTEN BEFORE THE SEND, and unique: a timer may call the job twice, and the second finds the row.
 *  `subject_key` is what the message was about (the day the quote was sent, or the event's date), so a new
 *  quote or a moved event is followed up again and the same one never is. */
export const clientMessageLog = pgTable(
  "client_message_log",
  {
    id: id(),
    organizationId: orgId(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    kind: text("kind").$type<ClientMessageKind>().notNull(),
    subjectKey: text("subject_key").notNull(),
    email: text("email").notNull(),
    createdAt: created(),
    /** Null while the send is under way, and for good if the job died in the middle of it: whether that one
     *  arrived is not known, so it is not sent again. A send that failed takes its row back. */
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("client_message_log_once_key").on(t.eventId, t.kind, t.subjectKey, t.email),
    index("client_message_log_org_idx").on(t.organizationId),
  ],
);

/** The quote being WORKED ON (QuoteLayout, lib/quotes/layout.ts), one per event, autosaved from the
 *  quote screen. Apart from issued_quotes on purpose: a row there means a quote went to the client,
 *  and procurement and the runway read it as such — a draft must never look like one. Issuing copies
 *  this layout into the issued row. */
export const quoteDrafts = pgTable("quote_drafts", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),
  organizationId: orgId(),
  layout: jsonb("layout").$type<QuoteLayout>().notNull(),
  updatedAt: updated(),
});

// ── Suppliers and what they cost ───────────────────────────────────────────────────────────────

/** Supplier (lib/suppliers/types.ts) — who the studio buys from.
 *
 *  Deliberately NOT a contact-management record: name, one contact person, one phone, what they
 *  supply, a note. No addresses, no second contact, no tags, no activity. The studio's own people
 *  are `users` and its clients are `event_clients`; this is the third kind of person in the product
 *  and it earns the fewest fields of the three, because everything it is for is answered by "what
 *  do I buy from them and what do I owe them". */
export const suppliers = pgTable(
  "suppliers",
  {
    id: id(),
    organizationId: orgId(),
    name: text("name").notNull(),
    contactName: text("contact_name"),
    phone: text("phone"),
    /** Free text — what they supply. Not a category list: a florist who also does drapes is one
     *  sentence, and forcing it into the catalog's taxonomy would be a taxonomy for the wrong
     *  thing (what the studio SELLS, not what a supplier stocks). */
    supplies: text("supplies"),
    note: text("note"),
    /** The supplier's OWN organisation, when they have an account (organizations.kind = supplier).
     *  Set by the marketplace the first time a studio adds one of their items; an order to a linked
     *  supplier lands in their inbox, an order to an unlinked one is shared by hand. */
    linkedOrgId: uuid("linked_org_id").references(() => organizations.id, { onDelete: "set null" }),
    /** Archived, never deleted, for the same reason as a product: an expense must not lose who it
     *  was paid to, and a supplier who stops trading is still part of last year's costs. */
    archived: boolean("archived").notNull().default(false),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("suppliers_org_idx").on(t.organizationId),
    uniqueIndex("suppliers_org_linked_key").on(t.organizationId, t.linkedOrgId),
    index("suppliers_org_live_idx")
      .on(t.organizationId, t.name)
      .where(sql`${t.archived} = false`),
  ],
);

/** Expense (lib/suppliers/types.ts) — money paid to a supplier.
 *
 *  Scope, stated here because this is the table that would otherwise grow forever: it answers TWO
 *  questions and no others — what did this event cost me, and what do I owe this supplier. It is
 *  not bookkeeping. No invoice number, no VAT breakdown, no receipt, no payment reconciliation, no
 *  aged debt. The studio has an accountant and this is not their system; a column added here to be
 *  "nearly" an accounting record is worse than none, because it invites a reconciliation nobody can
 *  finish. */
export const expenses = pgTable(
  "expenses",
  {
    id: id(),
    organizationId: orgId(),
    /** RESTRICT, not cascade: deleting a supplier must not silently delete what was paid to them.
     *  The screen archives instead, and archiving keeps the history readable. */
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    /** ⚠ NULLABLE ON PURPOSE, the same way appointments.event_id is: a bulk purchase of 500 candles
     *  belongs to no event, and forcing one would make the designer invent a fake booking to record
     *  a real cost. `set null` rather than cascade for the same reason — a deleted event must not
     *  take the money that was spent on it out of the year's totals. */
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    /** Which catalog item this was for, when it was for one.
     *
     *  ⚠ NO FOREIGN KEY, and it is the same reason written on packing_spares: a "variantId" is a
     *  PRODUCT's id whenever that product has no variants, so a key into product_variants would
     *  reject an expense against most of a real catalog. Resolved the way every placement is. */
    variantId: uuid("variant_id"),
    description: text("description").notNull().default(""),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    /** The date the money was spent, which is not the date the row was written — a receipt gets
     *  typed in a week late and still belongs to the week it happened. */
    spentAt: date("spent_at").notNull(),
    paid: boolean("paid").notNull().default(false),
    createdAt: created(),
  },
  (t) => [
    // The ledger's own read: this studio's expenses over a date window, newest first.
    index("expenses_org_date_idx").on(t.organizationId, t.spentAt),
    index("expenses_supplier_idx").on(t.supplierId),
    // "What did this event cost?" — the margin line on the event drawer and the outputs screen.
    index("expenses_event_idx").on(t.eventId),
  ],
);

// ── Google Calendar (lib/google/) ──────────────────────────────────────────────────────────────

/** One designer's connected Google account (GoogleConnection, lib/google/types.ts).
 *
 *  ⚠ KEYED BY USER, NOT BY ORGANIZATION, and it is the one table here where that is the point. The
 *  diary is studio-wide, but a Google account belongs to a PERSON: the owner and a designer in the
 *  same studio each connect their own, each gets the studio's meetings in their own calendar, and
 *  disconnecting one must not disconnect the other. organizationId rides along anyway, because
 *  every query in this app filters by it (ADR-2) and because a member who moves studios must not
 *  drag a connection into the new one — the row is scoped by both, always.
 *
 *  CASCADE FROM users: when an account is deleted the tokens must go with it. There is nothing to
 *  preserve — a refresh token outliving the person it belonged to is a liability, not a record. */
export const googleConnections = pgTable(
  "google_connections",
  {
    id: id(),
    organizationId: orgId(),
    /** UNIQUE: one Google account per user. Connecting a second replaces the first rather than
     *  accumulating, because "which calendar do my meetings go to" has to have one answer. */
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Which Google account this is, so the settings screen can say so. Google's, not ours — a
     *  designer whose Eve login is one address and whose business calendar is another needs to see
     *  which one they actually authorised. */
    googleEmail: text("google_email").notNull(),
    /** The refresh token, SEALED — see lib/google/secret-box.ts for the threat this closes and the
     *  one it does not. Never selected into anything that crosses to a client component. */
    refreshToken: text("refresh_token").notNull(),
    /** The current access token and its expiry, cached so that a page render does not spend a round
     *  trip to Google's token endpoint refreshing something that is still valid for 40 minutes.
     *  Sealed as well: it is shorter-lived than the refresh token and just as usable while it
     *  lasts. Both nullable — a fresh connection has not minted one yet. */
    accessToken: text("access_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    /** The calendar THIS APP created inside that account, and the only one it ever writes to. Its
     *  name is stored alongside the id purely so settings can name it without a round trip. */
    calendarId: text("calendar_id").notNull(),
    calendarName: text("calendar_name").notNull().default(""),
    /** The two directions, independently switchable. Both default on — someone who has just gone
     *  through a consent screen has said what they want. */
    pushEnabled: boolean("push_enabled").notNull().default(true),
    pullEnabled: boolean("pull_enabled").notNull().default(true),
    lastPushAt: timestamp("last_push_at", { withTimezone: true }),
    /** The most recent failure, in Hebrew, or NULL when the last attempt succeeded.
     *
     *  A COLUMN RATHER THAN A LOG LINE because the person who needs it is the designer, not an
     *  operator: a revoked token shows up as "my meetings stopped appearing", and the only place
     *  they will look is the settings screen. Cleared on the next success. */
    lastError: text("last_error"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("google_connections_user_key").on(t.userId),
    index("google_connections_org_idx").on(t.organizationId),
  ],
);

/** Which Google event an appointment became, in one person's calendar.
 *
 *  ⚠ THE PAIR IS THE KEY, not the appointment. One appointment pushed to three connected members is
 *  three different Google events with three different ids, and a table keyed on appointmentId alone
 *  would let the third push overwrite the second's id — after which the second member's calendar
 *  holds an event nothing can ever update or delete again. That row is unreachable: not in the app,
 *  which no longer knows its id, and not by the designer, who will not think to go looking for it.
 *
 *  This is the entire reason the table exists. Without it, editing a meeting would create a second
 *  Google event beside the stale one instead of moving it, and deleting a meeting would leave the
 *  Google copy behind forever.
 *
 *  CASCADE FROM BOTH SIDES: deleting the appointment or the connection makes the mapping
 *  meaningless. Note that the appointment cascade fires BEFORE the remote event can be deleted, so
 *  lib/google/actions.ts reads the link first and removes the remote copy after — see
 *  `deleteAppointment` there. */
export const googleEventLinks = pgTable(
  "google_event_links",
  {
    id: id(),
    organizationId: orgId(),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => googleConnections.id, { onDelete: "cascade" }),
    appointmentId: uuid("appointment_id")
      .notNull()
      .references(() => appointments.id, { onDelete: "cascade" }),
    /** Google's id for the event in that person's calendar. */
    googleEventId: text("google_event_id").notNull(),
    /** A fingerprint of what was last pushed (lib/google/actions.ts `fingerprint`).
     *
     *  Saves the round trip that dominates this feature's cost: the diary re-pushes on every write
     *  to any appointment, and most writes change one meeting while the others are byte-identical
     *  to what Google already holds. Comparing a hash locally is free; PATCHing forty unchanged
     *  events is forty requests against a quota. */
    contentHash: text("content_hash").notNull().default(""),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("google_event_links_pair_key").on(t.connectionId, t.appointmentId),
    index("google_event_links_appointment_idx").on(t.appointmentId),
  ],
);

// ── Orders (lib/orders/) ─────────────────────────────────────────────────────────────────────────

/** A procurement group, SENT. A snapshot of the lines at the moment the designer pressed שליחה —
 *  the forecast keeps moving under it, and the supplier has to see what was actually asked.
 *
 *  Two organisations meet on this row: `organization_id` is the studio that ordered (the tenant,
 *  as everywhere), `supplier_org_id` the supplier's own organisation when they have one. The
 *  supplier's inbox is the one query in the app that reads rows of another tenant by THAT column,
 *  and it reads only orders addressed to it (lib/orders/actions.ts, fetchIncomingOrders). */
export const orders = pgTable(
  "orders",
  {
    id: id(),
    organizationId: orgId(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    supplierOrgId: uuid("supplier_org_id").references(() => organizations.id, { onDelete: "set null" }),
    /** The window the lines were reduced over. An order covers several events; an event's own
     *  readiness is read back by date (lib/production). */
    windowFrom: date("window_from").notNull(),
    windowTo: date("window_to").notNull(),
    status: orderStatusEnum("status").notNull().default("sent"),
    note: text("note").notNull().default(""),
    /** The supplier's reply, in their words. */
    reply: text("reply").notNull().default(""),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
  },
  (t) => [
    index("orders_org_idx").on(t.organizationId, t.sentAt),
    index("orders_supplier_org_idx").on(t.supplierOrgId, t.sentAt),
    index("orders_window_idx").on(t.organizationId, t.windowFrom, t.windowTo),
  ],
);

export const orderLines = pgTable(
  "order_lines",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    /** The studio's variant — kept so readiness can match the line back to a drawing. Not a foreign
     *  key, for the reason packing_spares has none: an un-varianted product's "variantId" is the
     *  product's id. */
    variantId: uuid("variant_id").notNull(),
    description: text("description").notNull(),
    quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull(),
    unitLabel: text("unit_label").notNull(),
    /** Per order unit, the studio's cost at the moment of sending. NULL = unknown. */
    unitCost: numeric("unit_cost", { precision: 12, scale: 2 }),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("order_lines_order_idx").on(t.orderId)],
);

// ── Crew (lib/production/) ───────────────────────────────────────────────────────────────────────

/** Who is on the truck. The one TYPED fact on the production runway beside confirmed_at, and it
 *  earns it the same way: an assignment is a decision, derivable from nothing. A crew member's
 *  runway shows only the events they are on; a collision between two events is named after the
 *  person both of them want. */
export const eventCrew = pgTable(
  "event_crew",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    organizationId: orgId(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId] }), index("event_crew_user_idx").on(t.organizationId, t.userId)],
);

// ── The client side (lib/client-portal/, lib/proposals/, lib/notifications/) ────────────────────

/** A client's changes to an event's sketch, waiting for the designer (docs/superpowers/specs/
 *  2026-10-16-client-side-design.md).
 *
 *  A COPY, never a write into design_documents. The designer's drawing feeds the quote, the packing
 *  list, procurement and the runway; a client moving a table in it would reprice the event with
 *  nobody having decided anything. So the client edits `content` here, forked from `base` — the
 *  drawing as it stood when they began — and the designer approves the difference
 *  (lib/design-document/delta.ts), which is a three-way merge onto whatever the drawing is by then.
 *
 *  `base` is stored, not referenced: the working design_documents row is updated in place by
 *  autosave, so the version number alone cannot say what the client saw.
 *
 *  `content` is never what the browser sent. Every save is re-derived on the server as
 *  merge(base, base, sent, allowed), so a field a client may not change cannot be in this row.
 *
 *  One OPEN proposal per event (draft or submitted — the partial unique index): the couple shares
 *  one, and `revision` turns two phones saving at once into a refused write rather than a lost one.
 *  Resolved rows are kept: they are the record of what was asked and what was agreed. */
export const sketchProposals = pgTable(
  "sketch_proposals",
  {
    id: id(),
    organizationId: orgId(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    status: proposalStatusEnum("status").notNull().default("draft"),
    base: jsonb("base").$type<DesignDocumentContent>().notNull(),
    /** design_documents.version of the base — for the record ("based on version 3"). */
    baseVersion: integer("base_version").notNull(),
    /** design_documents.updated_at of the base. A newer one means the designer has moved on and an
     *  open draft is rebased when the client next opens it. Null = the event had no drawing yet. */
    baseUpdatedAt: timestamp("base_updated_at", { withTimezone: true }),
    content: jsonb("content").$type<DesignDocumentContent>().notNull(),
    revision: integer("revision").notNull().default(0),
    /** The client's message with it. */
    note: text("note").notNull().default(""),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    submittedBy: uuid("submitted_by").references(() => users.id, { onDelete: "set null" }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    /** The designer's answer to the client. */
    reply: text("reply").notNull().default(""),
    /** Change keys (delta.ts `table:<id>`) the designer took, and the ones they did not. */
    accepted: text("accepted").array().notNull().default([]),
    rejected: text("rejected").array().notNull().default([]),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("sketch_proposals_org_idx").on(t.organizationId),
    index("sketch_proposals_event_idx").on(t.eventId, t.createdAt),
    uniqueIndex("sketch_proposals_open_key")
      .on(t.eventId)
      .where(sql`${t.status} in ('draft', 'submitted')`),
  ],
);

// ── Seating (EVE-213, docs/superpowers/specs/2026-12-28-seating-design.md §2) ───────────────────
//
// GUEST NAMES ARE PERSONAL DATA of people who never signed up for anything, so they are rows of their
// own and never in the design document's jsonb: sealing a version or forking a proposal would copy
// every name with the drawing. Read and written only by lib/seating/, which proves who is asking
// (lib/seating/access.ts) — `check:guest-boundary` holds the rest of the app away from them.

/** The header of an event's guest list: one row, made by the first write. `revision` goes up with
 *  every write of the list, in its transaction, and is what the open screens poll. */
export const eventSeating = pgTable("event_seating", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),
  organizationId: orgId(),
  /** The event's two sides, named ("צד הכלה", "צד החתן"). Empty = not named yet. */
  sideLabels: text("side_labels").array().notNull().default([]),
  /** The studio's lock. Null = the client may still edit. */
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  lockedBy: uuid("locked_by").references(() => users.id, { onDelete: "set null" }),
  revision: integer("revision").notNull().default(0),
  updatedAt: updated(),
});

/** GuestGroup (lib/seating/types.ts) — a category of guests ("חברים מהעבודה"). */
export const guestGroups = pgTable(
  "guest_groups",
  {
    id: id(),
    organizationId: orgId(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** 1 | 2 = one of the event's sides; null = shared. */
    side: smallint("side").$type<1 | 2>(),
    position: integer("position").notNull().default(0),
    createdAt: created(),
  },
  (t) => [
    index("guest_groups_org_idx").on(t.organizationId),
    index("guest_groups_event_idx").on(t.eventId, t.position),
    check("guest_groups_side_check", sql`${t.side} in (1, 2)`),
  ],
);

/** Guest (lib/seating/types.ts) — a PARTY: one line of the list, for one person or several.
 *  `seat_at` names a table or a banquette of the designer's current drawing. Not a foreign key: the
 *  drawing is jsonb, and a table that is deleted leaves its guests "orphaned", derived on read. */
export const guests = pgTable(
  "guests",
  {
    id: id(),
    organizationId: orgId(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    groupId: uuid("group_id").references(() => guestGroups.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    /** People in the party. */
    count: smallint("count").notNull().default(1),
    seatAt: text("seat_at"),
    meal: text("meal").$type<SpecialMeal>(),
    note: text("note").notNull().default(""),
    /** As lib/seating/contacts.ts `normalPhone` writes it; "" = none. ⚠ Somebody who never signed up: read
     *  only for the studio's makers and the event's own editors (lib/seating/access.ts `phones`). */
    phone: text("phone").notNull().default(""),
    position: integer("position").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("guests_org_idx").on(t.organizationId),
    // Deleting a category sets its guests' `group_id` to null, by `group_id` alone.
    index("guests_group_idx").on(t.groupId),
    index("guests_event_group_idx").on(t.eventId, t.groupId, t.position),
    index("guests_event_seat_idx").on(t.eventId, t.seatAt),
    check("guests_count_check", sql`${t.count} between 1 and 30`),
  ],
);

// ── What a client may do (EVE-212, the same spec, §2.1) ─────────────────────────────────────────

/** ClientAccess (lib/client-portal/access.ts), one row per event. No row = tables only, no prices. */
export const eventClientAccess = pgTable(
  "event_client_access",
  {
    eventId: uuid("event_id")
      .primaryKey()
      .references(() => events.id, { onDelete: "cascade" }),
    organizationId: orgId(),
    openCategories: text("open_categories").array().notNull().default([]),
    openItems: uuid("open_items").array().notNull().default([]),
    closedItems: uuid("closed_items").array().notNull().default([]),
    prices: text("prices").$type<ClientPrices>().notNull().default("off"),
    start: jsonb("start").$type<ClientStart>(),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: updated(),
  },
  (t) => [index("event_client_access_org_idx").on(t.organizationId), check("event_client_access_prices_check", sql`${t.prices} in ('off', 'quote', 'items')`)],
);

// ── Comments on the sketch (EVE-212, docs/superpowers/specs/2026-12-28-client-side-phase-2-design.md §2.2) ──

/** A message pinned to a spot of the event's sketch, or a reply in its thread (lib/comments/). Never part
 *  of the drawing: a comment is about it. `thread_id` null = this row IS the thread, and holds its pin
 *  and whether it is resolved. The pin's number is its place among the event's threads, never stored,
 *  so a row is emptied when its author deletes it and never removed. */
export const sketchComments = pgTable(
  "sketch_comments",
  {
    id: id(),
    organizationId: orgId(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id").references((): AnyPgColumn => sketchComments.id, { onDelete: "cascade" }),
    anchor: jsonb("anchor").$type<CommentAnchor>(),
    body: text("body").notNull(),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    /** Which side wrote it: a fact that outlives the author's account. */
    authorSide: text("author_side").$type<CommentSide>().notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [
    index("sketch_comments_org_idx").on(t.organizationId),
    index("sketch_comments_event_idx").on(t.eventId, t.createdAt),
    index("sketch_comments_thread_idx").on(t.threadId),
    check("sketch_comments_side_check", sql`${t.authorSide} in ('studio', 'client')`),
    check("sketch_comments_pin_check", sql`(${t.threadId} is null) = (${t.anchor} is not null)`),
  ],
);

/** The bell (lib/notifications/). One row per RECIPIENT, written when the thing happens.
 *
 *  `organizationId` is the studio whose event it is about — for a client recipient too, who has no
 *  organisation of their own. It keeps ADR-2's "every table carries organizationId" true and lets a
 *  studio's data be removed whole; the READ scope is the recipient (`user_id`), never the org. */
export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    organizationId: orgId(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
    /** NotificationKind (lib/notifications/types.ts). Text, not an enum: new kinds are expected. */
    kind: text("kind").$type<NotificationKind>().notNull(),
    payload: jsonb("payload").$type<NotificationPayload>().notNull().default({}),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

// ── The 3D scene (docs/superpowers/specs/2026-10-23-3d-scene-design.md §7) ─────────────────────

/** Everything about an event's 3D view that is NOT the drawing: the designer's viewpoints, the
 *  guided tour and the mood (SceneSettings, lib/scene/types.ts). One row per event, written only
 *  when the designer saves camera work — the scene itself is derived from the design document on
 *  every read and is never stored. */
export const eventScenes = pgTable("event_scenes", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),
  organizationId: orgId(),
  settings: jsonb("settings").$type<SceneSettings>().notNull(),
  updatedAt: updated(),
});

/** The no-login link a client forwards to family (F-9.2): the token is shown once and only its
 *  hash is kept, compared with `gt(expiresAt, now)` like an invitation (lib/auth/invite-token.ts).
 *  One live link per event — minting a new one revokes the old (DECIDE 4). */
export const sceneLinks = pgTable(
  "scene_links",
  {
    id: id(),
    organizationId: orgId(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    openedCount: integer("opened_count").notNull().default(0),
    lastOpenedAt: timestamp("last_opened_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [uniqueIndex("scene_links_token_key").on(t.tokenHash), index("scene_links_event_idx").on(t.eventId)],
);

// ── Billing documents (lib/billing/) ───────────────────────────────────────────────────────────

/** The next number of each document series, per studio.
 *
 *  A document's number is taken from here with `SELECT … FOR UPDATE` inside the SAME transaction
 *  that inserts the document (lib/billing/actions.ts) — the only way "no gaps, no duplicates"
 *  (ניהול ספרים s.18) survives two designers issuing at once. A failed issue rolls the counter
 *  back with the row; a number is never handed out and then not stored.
 *
 *  `series` is the document kind (one sequence per kind, continuing forever — DECIDE 5 in the
 *  spec), per ISSUER since EVE-136: `kind` for the business's own details, `kind@<legal entity id>`
 *  for one of its legal entities, each a taxpayer with its own books (lib/billing/entities.ts
 *  seriesOf). A studio moving from another program types its next number once, on the settings screen,
 *  while the series is still unused. */
export const documentCounters = pgTable(
  "document_counters",
  {
    organizationId: orgId(),
    series: text("series").notNull(),
    next: integer("next").notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.organizationId, t.series] })],
);

/** LegalEntity (lib/billing/entities.ts, EVE-136) — a legal identity, other than the organisation's
 *  own (studio_settings), that this business issues documents under: a partnership, a company. Its
 *  documents run in their own series (`<kind>@<id>`), because each entity is its own taxpayer.
 *
 *  Never deleted once a document names it (lib/billing/entity-actions.ts refuses): the documents
 *  carry their own frozen copy of it (`billing_documents.issuer`), but the series is the entity's
 *  for as long as the books are kept. */
export const legalEntities = pgTable(
  "legal_entities",
  {
    id: id(),
    organizationId: orgId(),
    name: text("name").notNull(),
    /** VatStatus — exempt | licensed | partnership | company. Text, as on studio_settings. */
    vatStatus: text("vat_status").$type<VatStatus>().notNull().default("licensed"),
    /** ע.מ / ח.פ / מספר שותפות, digits only. Unique within the business (an entity is one taxpayer). */
    number: text("number").notNull(),
    address: text("address").notNull().default(""),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    logoUrl: text("logo_url"),
    bankDetails: text("bank_details").notNull().default(""),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("legal_entities_org_number_key").on(t.organizationId, t.number),
    // The target of venue_billing_entities' composite key (EVE-163): `id` is unique alone, so this
    // only names the pair the foreign key points at.
    unique("legal_entities_org_id_key").on(t.organizationId, t.id),
  ],
);

/** Which entity this business bills an event at a venue under (EVE-136). Keyed by the ISSUING
 *  organisation and the venue — not a column on `venues`, because every business may open every
 *  venue and an entity on the venue row would print its owner's ח.פ on a guest studio's invoice. No
 *  row = the organisation's own details.
 *
 *  The entity is the ISSUING organisation's own, in the database too (EVE-163, migration 0043): the
 *  key is (organization_id, entity_id) → legal_entities (organization_id, id), so no write, the
 *  action's or any other, maps a venue to another business's entity. `setVenueEntity` still checks
 *  it first, to answer in words. ON DELETE CASCADE, as the single-column key had it. */
export const venueBillingEntities = pgTable(
  "venue_billing_entities",
  {
    organizationId: orgId(),
    venueId: uuid("venue_id")
      .notNull()
      .references(() => venues.id, { onDelete: "cascade" }),
    entityId: uuid("entity_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.venueId] }),
    index("venue_billing_entities_entity_idx").on(t.entityId),
    foreignKey({ name: "venue_billing_entities_entity_fk", columns: [t.organizationId, t.entityId], foreignColumns: [legalEntities.organizationId, legalEntities.id] }).onDelete("cascade"),
  ],
);

/** BillingDocument (lib/billing/types.ts) — הזמנה, דרישת תשלום, חשבונית מס, קבלה, חשבונית מס-קבלה,
 *  חשבונית זיכוי.
 *
 *  ⚠ WRITTEN ONCE. A fiscal document may not change after it has a number (ניהול ספרים s.18, s.23א),
 *  so every figure, line, name and address is COPIED in at issue and a trigger
 *  (billing_documents_frozen, migration 0023) refuses an UPDATE to any column but the few the law
 *  lets move after issue: the allocation number, the original/sent/cancelled stamps and their
 *  details, and the superseding link. A mistake is a NEW document — a credit note, a new order.
 *
 *  ⚠ NEVER DELETED. `event_id` is `restrict`, not cascade: an event with documents cannot be
 *  deleted (the drawer archives it instead), because the documents are the studio's books for seven
 *  years (s.25(ג)) and an event is not.
 *
 *  jsonb for the customer, lines, totals, schedule, payment and credit: each is a small record
 *  written whole and never queried into — the same argument every other jsonb column here makes —
 *  and freezing them is simpler as blobs than as twenty columns. `numeric` would be the choice if
 *  any of them were summed in SQL; the ledger sums `totals.gross` in JS over one month's rows. */
export const billingDocuments = pgTable(
  "billing_documents",
  {
    id: id(),
    organizationId: orgId(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "restrict" }),
    kind: text("kind").$type<DocumentKind>().notNull(),
    series: text("series").notNull(),
    number: integer("number").notNull(),
    status: text("status").$type<DocumentStatus>().notNull().default("issued"),
    issuedAt: created(),
    issuedBy: uuid("issued_by").references(() => users.id, { onDelete: "set null" }),
    /** The date printed. A `date`, like event_date: a document is dated a calendar day. */
    documentDate: date("document_date").notNull(),
    /** The document this one is against (a receipt its invoice, a credit its invoice, an invoice
     *  its order, a superseding order the one it replaces). Self-reference, so no inline
     *  `references` — Drizzle cannot express a self FK in the column builder without a cycle. */
    followsId: uuid("follows_id"),
    /** Orders only: the sealed drawing agreed on. */
    designDocumentId: uuid("design_document_id").references(() => designDocuments.id, { onDelete: "set null" }),
    documentVersion: integer("document_version"),
    customer: jsonb("customer").$type<DocumentCustomer>().notNull(),
    lines: jsonb("lines").$type<DocumentLine[]>().notNull(),
    totals: jsonb("totals").$type<DocumentTotals>().notNull(),
    schedule: jsonb("schedule").$type<ScheduleItem[]>(),
    payment: jsonb("payment").$type<DocumentPayment>(),
    credit: jsonb("credit").$type<DocumentCredit>(),
    /** The seller as printed (DocumentIssuer, EVE-136): the organisation's own details or one of its
     *  legal entities, copied at issue and frozen with the rest. Null = issued before the column; the
     *  page then reads the live settings, as it always did. */
    issuer: jsonb("issuer").$type<DocumentIssuer>(),
    allocationNumber: text("allocation_number"),
    allocationStatus: text("allocation_status").$type<AllocationStatus>().notNull().default("n/a"),
    note: text("note").notNull().default(""),
    originalAt: timestamp("original_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    sentTo: text("sent_to"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    supersededById: uuid("superseded_by_id"),
    contentHash: text("content_hash").notNull(),
  },
  (t) => [
    uniqueIndex("billing_documents_number_key").on(t.organizationId, t.series, t.number),
    // The ledger: this studio's documents over a month, newest first.
    index("billing_documents_org_date_idx").on(t.organizationId, t.documentDate),
    // The event drawer: everything about one event's money.
    index("billing_documents_event_idx").on(t.eventId),
  ],
);

// ── Venue owners (docs/superpowers/specs/2026-10-30-venue-owners-design.md) ────────────────────

/** Dish (lib/menus/types.ts) — what a venue's kitchen makes, on a course, tagged for the questions a
 *  tasting asks. Its own rows, not catalog products: a dish has no footprint, no stock kind, no
 *  place on a plan, and the products table is built around all three. */
export const menuDishes = pgTable(
  "menu_dishes",
  {
    id: id(),
    organizationId: orgId(),
    name: text("name").notNull(),
    course: text("course").$type<Course>().notNull(),
    description: text("description").notNull().default(""),
    tags: text("tags").array().$type<DishTag[]>().notNull().default([]),
    imageUrl: text("image_url"),
    position: integer("position").notNull().default(0),
    archived: boolean("archived").notNull().default(false),
    createdAt: created(),
  },
  (t) => [index("menu_dishes_org_idx").on(t.organizationId)],
);

/** MenuPackage (lib/menus/types.ts) — what a venue sells: prices per adult / child / vendor meal, a
 *  minimum, its courses as "choose N of these dishes" and its priced extras. The courses and extras
 *  are jsonb: small lists written whole with the package and never queried into. */
export const menuPackages = pgTable(
  "menu_packages",
  {
    id: id(),
    organizationId: orgId(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    priceAdult: numeric("price_adult", { precision: 12, scale: 2 }).notNull().default("0"),
    priceChild: numeric("price_child", { precision: 12, scale: 2 }).notNull().default("0"),
    priceVendor: numeric("price_vendor", { precision: 12, scale: 2 }).notNull().default("0"),
    minGuests: integer("min_guests").notNull().default(0),
    courses: jsonb("courses").$type<PackageCourse[]>().notNull().default([]),
    extras: jsonb("extras").$type<PackageExtra[]>().notNull().default([]),
    archived: boolean("archived").notNull().default(false),
    createdAt: created(),
  },
  (t) => [index("menu_packages_org_idx").on(t.organizationId)],
);

/** EventHosting (lib/hosting/types.ts) — the venue's side of one of its own events, 1:1 on the
 *  event. A venue's booking IS an `events` row (so billing, the diary and the client portal work
 *  unchanged); what only a hall asks lives here. */
export const eventHosting = pgTable("event_hosting", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),
  organizationId: orgId(),
  slot: text("slot").$type<DaySlot>().notNull().default("evening"),
  holdUntil: date("hold_until"),
  guaranteedMin: integer("guaranteed_min"),
  finalGuests: integer("final_guests"),
  finalClosedAt: timestamp("final_closed_at", { withTimezone: true }),
  children: integer("children").notNull().default(0),
  vendorMeals: integer("vendor_meals").notNull().default(0),
  specialMeals: jsonb("special_meals").$type<Partial<Record<SpecialMeal, number>>>().notNull().default({}),
  specialNote: text("special_note").notNull().default(""),
  serviceStyle: text("service_style").$type<ServiceStyle>(),
  runOfShow: jsonb("run_of_show").$type<RunStep[]>().notNull().default([]),
  packageId: uuid("package_id").references(() => menuPackages.id, { onDelete: "set null" }),
  menuChoices: jsonb("menu_choices").$type<Record<string, string[]>>().notNull().default({}),
  extraIds: jsonb("extra_ids").$type<string[]>().notNull().default([]),
  kitchenNotes: text("kitchen_notes").notNull().default(""),
  floorNotes: text("floor_notes").notNull().default(""),
  vendors: jsonb("vendors").$type<EventVendor[]>().notNull().default([]),
  onSiteName: text("on_site_name").notNull().default(""),
  onSitePhone: text("on_site_phone").notNull().default(""),
  updatedAt: updated(),
});

/** EventLink (lib/event-links/types.ts) — one evening, two businesses: the venue's booking and the
 *  designer's event, each an `events` row in its own organisation, joined here and nowhere else.
 *
 *  The venue invites (by the designer's address); the designer accepts onto an event of theirs or a
 *  new one. `studio_event_id` is null until then. One designer per booking: a second invitation
 *  replaces a declined or ended one rather than stacking beside it. lib/event-links/ is the only
 *  module that reads across the join, through named columns (`check:event-links`). */
export const eventLinks = pgTable(
  "event_links",
  {
    id: id(),
    venueEventId: uuid("venue_event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    venueOrgId: uuid("venue_org_id").notNull(),
    /** The designer's studio. Null while the address belongs to nobody yet. */
    studioOrgId: uuid("studio_org_id"),
    studioEventId: uuid("studio_event_id").references(() => events.id, { onDelete: "set null" }),
    invitedEmail: text("invited_email").notNull(),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    state: text("state").$type<LinkState>().notNull().default("pending"),
    createdAt: created(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("event_links_venue_event_key").on(t.venueEventId),
    index("event_links_studio_event_idx").on(t.studioEventId),
    index("event_links_studio_org_idx").on(t.studioOrgId),
    index("event_links_email_idx").on(t.invitedEmail),
  ],
);

// ── The account lifecycle (docs/superpowers/specs/2026-11-27-account-lifecycle-design.md) ──────────

/** A business that was closed (lib/account/). One row from the owner's close until nothing of the
 *  business is left: `erased_at` null = still in its grace period and reopenable; set = erased, and
 *  the row is the tombstone the RETAINED billing records hang on until `retain_until`.
 *
 *  Its own table, not columns on `organizations`: the lifecycle lives together, and the organisation
 *  row every screen reads stays as it was. Every request reads it (lib/auth/session.ts), so its
 *  migration reaches production before the code that reads it. */
export const organizationClosures = pgTable("organization_closures", {
  organizationId: uuid("organization_id").primaryKey(),
  /** The business's name when it closed — what an ownerless venue shows as its owner after erase. */
  name: text("name").notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true }).notNull(),
  /** Who closed it. No FK: the person is erased with the business, the row outlives them. */
  closedBy: uuid("closed_by"),
  eraseAfter: timestamp("erase_after", { withTimezone: true }).notNull(),
  erasedAt: timestamp("erased_at", { withTimezone: true }),
  /** Every object under the business's file prefix but the KEEP list is gone (lib/account/erase.ts). */
  filesErasedAt: timestamp("files_erased_at", { withTimezone: true }),
  /** The day after which the retained billing documents may go (lib/account/rules.ts). */
  retainUntil: date("retain_until"),
  /** What the retained documents' page read from studio_settings, written at erase. */
  issuer: jsonb("issuer").$type<IssuerSnapshot>(),
  /** Per retained event id: the venue name and zones label its documents print. */
  printed: jsonb("printed").$type<Record<string, PrintedFacts>>(),
});

/** Who did what, for the actions a business owner must be able to look back on (EVE-52, lib/audit/).
 *  A person appears in `summary` only as a `{{p:<id>}}` token and in `people` by name, so erasing a
 *  person is one wipe of their name here and the row still says what was done. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    organizationId: orgId(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    /** No FK: a person may be erased, their actions stay (their name is wiped from `people`). Null =
     *  a script or the system. */
    actorUserId: uuid("actor_user_id"),
    action: text("action").$type<AuditAction>().notNull(),
    targetKind: text("target_kind"),
    targetId: text("target_id"),
    /** The Hebrew line, people as `{{p:<id>}}` tokens (lib/audit/render.ts fills them). */
    summary: text("summary").notNull(),
    people: jsonb("people").$type<AuditPeople>().notNull().default({}),
    details: jsonb("details").$type<Record<string, unknown>>(),
  },
  (t) => [index("audit_log_org_at_idx").on(t.organizationId, t.at.desc())],
);

/** One support view of a business by an Eve operator (EVE-41, lib/admin/): the `eve.viewAs` cookie
 *  names a row, a row is live until `endsAt` or `endedAt`, and the יומן צפייה tab and the business's
 *  audit line read the duration from here. Erased with the business. */
export const adminViews = pgTable(
  "admin_views",
  {
    id: id(),
    /** Who looked. No foreign key, as audit_log's actor: an operator's account may be erased, the
     *  record of the views they made stays (PR #112 review). */
    operatorUserId: uuid("operator_user_id").notNull(),
    /** The business that was looked at; erased with it (ERASE_ORDER). */
    organizationId: orgId(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    /** Null while the view is live; set when it was ended before `endsAt`. */
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [index("admin_views_operator_ended_idx").on(t.operatorUserId, t.endedAt)],
);

/** A studio's public inquiry form (lib/inquiries): what a couple picks from at /inquiry/<code>. No row, or
 *  `enabled` false = no page answers there. One per studio. */
export const inquiryForms = pgTable("inquiry_forms", {
  organizationId: uuid("organization_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  /** The address's last part. Random, not secret: it is meant to stand on the studio's website. */
  code: text("code").notNull().unique(),
  enabled: boolean("enabled").notNull().default(false),
  /** Whether the CLIENT prices are shown beside the items. Never a cost. */
  showPrices: boolean("show_prices").notNull().default(false),
  /** The studio's own words above the items. */
  intro: text("intro").notNull().default(""),
  /** The catalog rows on the form, in the studio's order. Ids and no FK: an archived or deleted row is
   *  simply not shown (lib/inquiries/public-read.ts). */
  productIds: uuid("product_ids").array().notNull().default([]),
  updatedAt: updated(),
});

/** What a stranger sent through that form. Personal data of someone with no account: read only by the
 *  studio's owner and designers, and deleted by them. */
export const inquiries = pgTable(
  "inquiries",
  {
    id: id(),
    organizationId: orgId(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email").notNull().default(""),
    eventType: text("event_type").notNull().default(""),
    eventDate: date("event_date"),
    guests: integer("guests").notNull().default(0),
    /** Where it will be, in their words. */
    place: text("place").notNull().default(""),
    message: text("message").notNull().default(""),
    /** What they marked (InquiryPick[]): the row's id and its name as it stood on the form. */
    picks: jsonb("picks").$type<InquiryPick[]>().notNull().default([]),
    /** The event it was opened as. Null again if that event is deleted. */
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    /** Set aside by the studio as not relevant. */
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [
    index("inquiries_org_idx").on(t.organizationId, t.createdAt),
    index("inquiries_event_idx").on(t.eventId),
  ],
);
