// The audit log's vocabulary (EVE-52; spec §5.9). Shared by the writer, the reader and the screen.

/** Every sensitive action the log records. A new one needs a group and a writer (`check:audit`). */
export type AuditAction =
  | "member.invited"
  | "member.role_changed"
  | "member.removed"
  | "member.self_deleted"
  | "client.access_granted"
  | "client.access_revoked"
  | "venue.grant_changed"
  | "venue.deleted"
  | "billing.issued"
  | "billing.cancelled"
  | "billing.credited"
  | "billing.original_marked"
  | "billing.entity_changed"
  | "quote.emailed"
  | "quote.approved"
  | "event.deleted"
  | "seating.cleared"
  | "product.deleted"
  | "export.downloaded"
  | "business.closed"
  | "business.reopened"
  | "security.password_changed"
  | "security.2fa_on"
  | "security.2fa_off"
  | "security.email_changed"
  | "ai.connected"
  | "ai.disconnected"
  | "ai.products_created"
  | "ai.product_updated"
  | "ai.supplier_saved"
  | "ai.event_created"
  | "ai.event_updated"
  | "ai.design_changed"
  | "ai.seating_changed"
  | "ai.client_access_changed"
  | "ai.quote_draft_saved"
  | "ai.meeting_saved"
  | "ai.sketch_saved"
  | "ai.sourcing_changed"
  | "admin.viewed"
  | "admin.verification_resent"
  | "admin.person_disabled"
  | "admin.person_restored";

/** Every action, in the order the screen's groups list them. */
export const AUDIT_ACTIONS: readonly AuditAction[] = [
  "member.invited",
  "member.role_changed",
  "member.removed",
  "member.self_deleted",
  "client.access_granted",
  "client.access_revoked",
  "venue.grant_changed",
  "venue.deleted",
  "billing.issued",
  "billing.cancelled",
  "billing.credited",
  "billing.original_marked",
  "billing.entity_changed",
  "quote.emailed",
  "quote.approved",
  "event.deleted",
  "seating.cleared",
  "product.deleted",
  "export.downloaded",
  "business.closed",
  "business.reopened",
  "security.password_changed",
  "security.2fa_on",
  "security.2fa_off",
  "security.email_changed",
  "ai.connected",
  "ai.disconnected",
  "ai.products_created",
  "ai.product_updated",
  "ai.supplier_saved",
  "ai.event_created",
  "ai.event_updated",
  "ai.design_changed",
  "ai.seating_changed",
  "ai.client_access_changed",
  "ai.quote_draft_saved",
  "ai.meeting_saved",
  "ai.sketch_saved",
  "ai.sourcing_changed",
  "admin.viewed",
  "admin.verification_resent",
  "admin.person_disabled",
  "admin.person_restored",
];

/** The screen's filter chips (spec §5.9). */
export type AuditGroup = "people" | "places" | "documents" | "deletions" | "account" | "ai" | "eve";

export const AUDIT_GROUP: Record<AuditAction, AuditGroup> = {
  "member.invited": "people",
  "member.role_changed": "people",
  "member.removed": "people",
  "member.self_deleted": "people",
  "client.access_granted": "people",
  "client.access_revoked": "people",
  "venue.grant_changed": "places",
  "venue.deleted": "places",
  "billing.issued": "documents",
  "billing.cancelled": "documents",
  "billing.credited": "documents",
  "billing.original_marked": "documents",
  // EVE-136: a legal entity added, edited or removed, or a venue moved onto one — whose name, number
  // and bank account the next document prints. Also every series' start (setCounterStart): an
  // entity's, and the business's own against the organisation (EVE-162).
  "billing.entity_changed": "documents",
  "quote.emailed": "documents",
  // EVE-74: by the client, in their own area.
  "quote.approved": "documents",
  "event.deleted": "deletions",
  // EVE-213: a whole guest list, by the studio or by the client. How many, never who.
  "seating.cleared": "deletions",
  "product.deleted": "deletions",
  "export.downloaded": "account",
  "business.closed": "account",
  "business.reopened": "account",
  "security.password_changed": "account",
  "security.2fa_on": "account",
  "security.2fa_off": "account",
  "security.email_changed": "account",
  // AI connections (EVE-117): one row per approval and per tool call that wrote, never per product.
  // Their own chip (PR #53 review): what an AI did to the catalog is not a password change.
  "ai.connected": "ai",
  "ai.disconnected": "ai",
  "ai.products_created": "ai",
  "ai.product_updated": "ai",
  "ai.supplier_saved": "ai",
  "ai.event_created": "ai",
  "ai.event_updated": "ai",
  "ai.design_changed": "ai",
  "ai.seating_changed": "ai",
  "ai.client_access_changed": "ai",
  "ai.quote_draft_saved": "ai",
  "ai.meeting_saved": "ai",
  "ai.sketch_saved": "ai",
  "ai.sourcing_changed": "ai",
  // Eve's own team acting on the business (EVE-41): written with actorUserId null, the line says who.
  "admin.viewed": "eve",
  "admin.verification_resent": "eve",
  "admin.person_disabled": "eve",
  "admin.person_restored": "eve",
};

export const AUDIT_GROUP_LABEL: Record<AuditGroup, string> = {
  people: "אנשים",
  places: "מקומות",
  documents: "מסמכים",
  deletions: "מחיקות",
  account: "חשבון",
  ai: "חיבורי AI",
  eve: "צוות Eve",
};

/** The people a row's line names, as they were when it was written. A person is never written into
 *  `summary` by name — only as a `{{p:<id>}}` token — so deleting them is one wipe of `name` here. */
export type AuditPeople = Record<string, { name: string | null; kind: "member" | "client" }>;

/** What a writer hands `recordAudit` (lib/audit/write.ts). */
export interface AuditEntry {
  organizationId: string;
  /** Null for a script. */
  actorUserId: string | null;
  action: AuditAction;
  target?: { kind: string; id: string };
  /** The Hebrew line; a person only as `personToken(id)` (./render.ts), never by name. */
  summary: string;
  /** Every person the line names, the actor included, as they are now. */
  people: AuditPeople;
  details?: Record<string, unknown>;
}

/** One row as the owner's screen draws it. */
export interface AuditRow {
  id: string;
  at: string;
  action: AuditAction;
  group: AuditGroup;
  actor: string;
  line: string;
}
