// What the admin console's reads hand the screens (EVE-41). Dates are ISO strings: these cross the
// server-action boundary.
import type { OrgKind } from "@/lib/auth/kinds";
import type { Session } from "@/lib/auth/session";
import type { BusinessState } from "./rules";

export interface BusinessRow {
  id: string;
  name: string;
  kind: OrgKind;
  owner: { id: string; name: string | null; email: string } | null;
  signedUpAt: string;
  /** The latest of its people's last_seen_at; null = nobody was ever seen. */
  lastSeenAt: string | null;
  /** Venues, and of them the ones with at least one wall ("drew a hall", D2). */
  halls: number;
  hallsDrawn: number;
  events: number;
  products: number;
  state: BusinessState;
}

export interface BusinessesView {
  rows: BusinessRow[];
  /** "השבוע נרשמו 8 עסקים · 5 כבר שרטטו אולם · 2 תקועים באימות המייל" — over the rows shown. */
  summary: { signedUp: number; drew: number; stuck: number };
  /** More matched than LIST_CAP; the screen says "מוצגים 500 הראשונים". */
  capped: boolean;
}

export interface PersonRow {
  id: string;
  name: string | null;
  email: string;
  kind: "studio" | "client";
  business: { id: string; name: string } | null;
  role: Session["role"] | null;
  /** An invitation never accepted ("הזמנה ממתינה"). */
  invited: boolean;
  /** For a client: the events they were shared on. */
  clientEvents: number;
  signedUpAt: string;
  verified: boolean;
  /** Signs in with Google (the verification column reads "Google"). */
  google: boolean;
  lastSeenAt: string | null;
  disabledAt: string | null;
  disabledReason: string | null;
  /** The only owner of their business — the disable dialog warns that the business stops with them. */
  onlyOwner: boolean;
  /** The operator's own account: no disable, no view-as. */
  isSelf: boolean;
  /** An address on OPERATOR_EMAILS: operators are managed in that list, so no operator disables
   *  another here (PR #112 review). */
  isOperator: boolean;
}

export interface BusinessDetail {
  business: BusinessRow;
  people: PersonRow[];
  hallsList: { id: string; name: string; walls: number; updatedAt: string | null }[];
  billingDocuments: number;
  /** When a drawing of any of its events last changed. */
  lastDesignAt: string | null;
  /** The operator's own business: no view-as is offered (spec DECIDE 13). */
  isOperatorsOwn: boolean;
}

/** One view-as in the יומן צפייה tab: who looked, at which business, when, and for how long. */
export interface ViewRow {
  id: string;
  operator: { name: string | null; email: string };
  business: { id: string; name: string };
  startedAt: string;
  /** Whole minutes; null while the view is live. */
  minutes: number | null;
}

export interface StorageUse {
  files: number;
  bytes: number;
}
