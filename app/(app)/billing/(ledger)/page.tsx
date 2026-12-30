import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireHost } from "@/lib/auth/guard";
import { fetchCollections, fetchLedger } from "@/lib/billing/actions";
import { billingOpen } from "@/lib/billing/billing-open";
import { ledgerMonth } from "@/lib/billing/rules";
import { BillingScreen } from "../billing-screen";
import { CollectScreen } from "../collect-screen";

export const metadata: Metadata = { title: "Billing" };

// חשבונות — the studio's own books: every billing document (lib/billing) over a month, with the
// month's totals and the export the accountant asks for.
//
// Owners and designers only. A crew member sees the work and never a price (ROLE_CAPABILITIES),
// and this screen is nothing but prices — so the role is checked HERE, on the server, not hidden
// with a class: fetchLedger refuses the crew role too.
//
// The ledger is read and NOT waited for (spec 2026-11-29 §3.6); the month is worked out here, before
// the read, by the rule fetchLedger reads too (ledgerMonth), so the month bar is real at once. In the
// (ledger) route group with its loading.tsx, so that boundary covers this page and not ./[id].
export default async function BillingPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const session = await requireHost();
  if (session.role === "crew") redirect("/dashboard");
  const params = await searchParams;
  // Two tabs (the "Billing" board): לגבייה by default, the month's ledger at ?tab=ledger.
  const tab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  // Not open yet (lib/billing/billing-open.ts): nothing to collect or issue, so the ledger alone - the books
  // of a business that issued before. No row in the sidebar leads here.
  if (tab !== "ledger" && billingOpen()) return <CollectScreen data={fetchCollections()} />;
  const asked = Array.isArray(params.month) ? params.month[0] : params.month;
  const month = ledgerMonth(asked, new Date().toISOString().slice(0, 10));
  return <BillingScreen data={fetchLedger(month)} month={month} />;
}
