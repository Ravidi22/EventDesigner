"use client";

import { useRouter } from "next/navigation";
import { PageTabs } from "@/components/page-tabs";

// /billing's two tabs (2026-12-03, the "Billing" board): לגבייה — who owes the studio and what is
// next to issue (the default) — and יומן חודשי, the accountant's month of documents. Each is its own
// read, so a tab is a route (`?tab=ledger`), not state.
export type BillingTab = "collect" | "ledger";

export function BillingRail({ tab, count }: { tab: BillingTab; count?: number }) {
  const router = useRouter();
  return (
    <PageTabs
      label="חשבונות"
      value={tab}
      options={[
        { id: "collect", label: "לגבייה", count },
        { id: "ledger", label: "יומן חודשי" },
      ]}
      onChange={(t) => router.push(t === "ledger" ? "/billing?tab=ledger" : "/billing")}
    />
  );
}
