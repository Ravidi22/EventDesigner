// Every table the schema has, and what the account lifecycle does with it (EVE-22, EVE-51; spec §4).
//
// ONE registry for the export and the erase: which rows are the business's (`reach`), which of their
// columns may leave in an export (`export`), and what the erase does to them (`erase`).
// `check:account-tables` fails when the schema gains a table this file does not classify — the erase
// never deletes by guessing, and a new table cannot silently stay behind after a business is erased
// or be missing from its export. The operator script scripts/delete-organization.ts keeps its own
// run-time discovery; it is the operator's tool, not the app's.

/** Which rows are the business's.
 *  - "org": `organization_id` is the business.
 *  - "self": the organisations table itself (its id).
 *  - "global": nobody's (rate limits, verification tokens).
 *  - orgColumns: any of these columns is the business (a grant names grantor and grantee).
 *  - via: "<parent table>.<this table's column>" — rows whose parent row is the business's.
 *  - user: rows of the business's people, by this column. */
export type Reach =
  | "org"
  | "self"
  | "global"
  | { orgColumns: readonly string[] }
  | { via: string }
  | { user: string };

/** What an export carries: every column, every column but some, or nothing (and why). */
export type ExportRule = "all" | { omit: readonly string[] } | { skip: string };

/** What the erase does (spec §5.4).
 *  - "delete": every row of the business goes, explicitly, in ERASE_ORDER.
 *  - "cascade": goes with a parent the erase deletes outright, by its ON DELETE CASCADE key.
 *  - "retain-billing": kept until retention is over (§5.5).
 *  - "retain-event": an event a kept document names stays as a skeleton; the rest go.
 *  - "retain-design": a sealed drawing an order names stays; the rest go.
 *  - "retain-venue": a venue another business's event stands in stays (with its structure and
 *    zones); the rest go.
 *  - skip: the erase leaves it (and why). */
export type EraseRule =
  | "delete"
  | "cascade"
  | "retain-billing"
  | "retain-event"
  | "retain-design"
  | "retain-venue"
  | { skip: string };

export interface TableRule {
  reach: Reach;
  export: ExportRule;
  erase: EraseRule;
}

const org = (erase: EraseRule = "delete", exp: ExportRule = "all"): TableRule => ({ reach: "org", export: exp, erase });
const viaEvent = (column = "event_id"): TableRule => ({ reach: { via: `events.${column}` }, export: "all", erase: "delete" });

export const ACCOUNT_TABLES: Record<string, TableRule> = {
  // ── the business and its people ──
  organizations: { reach: "self", export: "all", erase: { skip: "the tombstone - lib/account/erase.ts" } },
  organization_closures: org({ skip: "the tombstone - lib/account/erase.ts" }),
  studio_settings: org(),
  // disabled_reason: the operator's own note on a disable (EVE-41), "נראית רק כאן, לא נשלחת".
  users: org("delete", { omit: ["password_hash", "invite_token_hash", "invite_expires_at", "disabled_reason"] }),
  legal_acceptances: { reach: { user: "user_id" }, export: "all", erase: "cascade" },
  access_requests: { reach: { user: "user_id" }, export: "all", erase: "cascade" },
  notification_settings: { reach: { user: "user_id" }, export: "all", erase: "cascade" },
  platform_settings: { reach: "global", export: { skip: "not the business's" }, erase: { skip: "not the business's" } },
  auth_sessions: { reach: { user: "user_id" }, export: { skip: "sessions" }, erase: "cascade" },
  auth_accounts: { reach: { user: "user_id" }, export: { skip: "credentials" }, erase: "cascade" },
  auth_two_factors: { reach: { user: "user_id" }, export: { skip: "credentials" }, erase: "cascade" },
  auth_verifications: { reach: "global", export: { skip: "not the business's" }, erase: { skip: "not the business's" } },
  auth_rate_limits: { reach: "global", export: { skip: "not the business's" }, erase: { skip: "not the business's" } },
  // AI connections (EVE-117, lib/auth/oauth.ts). The apps themselves are nobody's; a person's
  // approvals and tokens go with them. The export says which apps were let in — never a token.
  oauth_clients: { reach: "global", export: { skip: "not the business's" }, erase: { skip: "not the business's" } },
  oauth_resources: { reach: "global", export: { skip: "not the business's" }, erase: { skip: "not the business's" } },
  oauth_client_resources: { reach: "global", export: { skip: "not the business's" }, erase: { skip: "not the business's" } },
  oauth_client_assertions: { reach: "global", export: { skip: "not the business's" }, erase: { skip: "not the business's" } },
  oauth_consents: { reach: { user: "user_id" }, export: "all", erase: "cascade" },
  oauth_access_tokens: { reach: { user: "user_id" }, export: { skip: "credentials" }, erase: "cascade" },
  oauth_refresh_tokens: { reach: { user: "user_id" }, export: { skip: "credentials" }, erase: "cascade" },
  audit_log: org(),
  admin_views: org("delete", { skip: "the platform's own record of support views" }),
  notifications: org(),
  google_connections: org("delete", { omit: ["refresh_token", "access_token", "access_token_expires_at"] }),
  google_event_links: org(),

  // ── events and everything that hangs off one ──
  events: org("retain-event"),
  event_clients: viaEvent(),
  event_zones: viaEvent(),
  event_liked_images: viaEvent(),
  packing_spares: viaEvent(),
  // The rows of the business's own bookings (a venue). A link where the business is the DESIGNER is the
  // venue's row: it only loses its studio_event_id (ON DELETE SET NULL) and reads as ended.
  event_links: viaEvent("venue_event_id"),
  event_crew: org(),
  event_hosting: org(),
  event_scenes: org(),
  scene_links: org("delete", { omit: ["token_hash"] }),
  sketch_proposals: org(),
  sketch_comments: org(),
  event_client_access: org(),
  // EVE-213. Guests' names are the business's data about its event, so they are in its export. They
  // are never kept: an event whose skeleton stays for its billing records keeps no name (ERASE_ORDER).
  event_seating: org(),
  guest_groups: org(),
  guests: org(),
  design_documents: org("retain-design"),
  quote_drafts: org(),
  inquiry_forms: org(),
  // People who wrote to the business from its public form: its data, in its export, gone with it.
  inquiries: org(),
  issued_quotes: org(),
  quote_approvals: org(),
  client_message_stops: org(),
  client_message_log: org(),
  exports: org(),
  appointments: org(),

  // ── money ──
  billing_documents: org("retain-billing"),
  document_counters: org(),
  // EVE-136. Retained documents print their own frozen `issuer`, so the entities themselves go with
  // the business; the per-venue choice goes with the entity or the venue (both cascade).
  legal_entities: org(),
  venue_billing_entities: org(),
  expenses: org(),
  orders: org(),
  order_lines: { reach: { via: "orders.order_id" }, export: "all", erase: "cascade" },
  suppliers: org(),

  // ── catalog, gallery, menus ──
  products: org(),
  product_variants: org(),
  gallery_images: org(),
  presentations: org(),
  presentation_images: { reach: { via: "presentations.presentation_id" }, export: "all", erase: "cascade" },
  sketch_templates: org(),
  library_items: org(),
  menu_dishes: org(),
  menu_packages: org(),

  // ── places ──
  venues: org("retain-venue"),
  venue_structures: org("retain-venue"),
  zones: org("retain-venue"),
  // Grants on the business's venues (it is the grantor) and grants it holds on other businesses'
  // venues (the grantee) — both go: nobody may edit a venue that stays, and the business is gone.
  venue_grants: { reach: { orgColumns: ["grantor_org_id", "grantee_org_id"] }, export: "all", erase: "delete" },
};

/** The tables the erase deletes from, children before parents (`check:account-tables` holds it to
 *  every foreign key). Never relies on session_replication_role: the billing trigger and every key
 *  stay on. */
export const ERASE_ORDER: readonly string[] = [
  "google_event_links",
  "google_connections",
  "notifications",
  "audit_log",
  "admin_views",
  "event_clients",
  "event_liked_images",
  "event_zones",
  "packing_spares",
  "event_crew",
  "event_hosting",
  "event_scenes",
  "event_links",
  "scene_links",
  "sketch_comments",
  "event_client_access",
  "sketch_proposals",
  "guests",
  "guest_groups",
  "event_seating",
  "quote_drafts",
  "inquiries",
  "inquiry_forms",
  "issued_quotes",
  "quote_approvals",
  "client_message_stops",
  "client_message_log",
  "exports",
  "appointments",
  "expenses",
  "orders",
  "document_counters",
  "venue_billing_entities",
  "legal_entities",
  "design_documents",
  "events",
  "presentations",
  "gallery_images",
  "product_variants",
  "products",
  "suppliers",
  "sketch_templates",
  "library_items",
  "menu_packages",
  "menu_dishes",
  "venue_grants",
  "zones",
  "venue_structures",
  "venues",
  "studio_settings",
  "users",
];

/** A column that signs somebody in or proves a link: never exported, whatever the registry says. */
export function isSecretColumn(name: string): boolean {
  return /(^|_)(password|token|secret)(_|$)/.test(name);
}

/** The columns of `table` an export carries, by its rule. Does NOT strip secrets on its own —
 *  `check:account-tables` fails if a rule lets one through, so the registry has to say so. */
export function exportedColumns(table: string, columns: readonly string[]): string[] {
  const rule = ACCOUNT_TABLES[table]?.export;
  if (!rule || (typeof rule === "object" && "skip" in rule)) return [];
  if (rule === "all") return [...columns];
  const omit = new Set(rule.omit);
  return columns.filter((c) => !omit.has(c));
}
