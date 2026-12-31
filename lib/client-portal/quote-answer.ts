// Where a quote stands with its client: may it be approved here, and if not, why (EVE-74). PURE, so the
// page, the write and the check read one rule.
import { israelDay } from "@/lib/client-messages/rules";
import type { ClientRole } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The newest approval of an event's quote (quote_approvals), whichever issue it was given to. */
export interface QuoteApproval {
  /** Of the issue that was approved: what tells it from one sent later. */
  issuedAt: number;
  at: number;
  total: number;
  /** Null once that person's account is gone. */
  by: string | null;
}

export type QuoteAnswer =
  /** The button. `earlier`: when a former quote of this event was approved here. */
  | { state: "open"; earlier?: number }
  | { state: "approved"; at: number; by: string | null }
  /** The studio recorded the yes itself, on the phone or by an order. */
  | { state: "studio"; at: number }
  | { state: "expired" }
  /** They only look (event_clients.role). */
  | { state: "viewer" }
  /** The event is over, or the studio closed it. Never said which. */
  | { state: "closed" };

/** An approval stands while the event it confirmed is still confirmed since. `reopenEvent` clears the stamp,
 *  and a yes recorded after that is a newer one: the row stays as history and counts for nothing. */
export const approvalStands = (approval: QuoteApproval | null, confirmedAt: number | null | undefined): approval is QuoteApproval =>
  !!approval && !!confirmedAt && approval.at >= confirmedAt;

export function quoteAnswer(q: {
  now: Date;
  issuedAt: number;
  /** studio_settings.quote_validity_days, as the page prints it. 0 = no end. */
  validDays: number;
  /** yyyy-mm-dd, or "" / null before one is set. */
  eventDate: string | null;
  confirmedAt: number | null;
  lost: boolean;
  approval: QuoteApproval | null;
  role: ClientRole;
}): QuoteAnswer {
  const today = israelDay(q.now);
  if (q.lost) return { state: "closed" };
  const stands = approvalStands(q.approval, q.confirmedAt) ? q.approval : null;
  if (stands?.issuedAt === q.issuedAt) return { state: "approved", at: stands.at, by: stands.by };
  // A yes older than this issue was said to another quote.
  if (q.confirmedAt && q.confirmedAt >= q.issuedAt) return { state: "studio", at: q.confirmedAt };
  if (q.eventDate && q.eventDate < today) return { state: "closed" };
  // The whole of the last day counts: the page prints a date, not an hour.
  if (q.validDays > 0 && israelDay(new Date(q.issuedAt + q.validDays * DAY_MS)) < today) return { state: "expired" };
  if (q.role !== "editor") return { state: "viewer" };
  return { state: "open", ...(stands ? { earlier: stands.at } : {}) };
}
