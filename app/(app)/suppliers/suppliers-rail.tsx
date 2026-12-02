"use client";

import { useRouter } from "next/navigation";
import { PageTabs } from "@/components/page-tabs";

// /suppliers' tabs — also drawn on /marketplace, so its own small file (no tab's code comes with it).
//
// THREE TABS, not four (2026-12-03, the user's claude.ai/design board "Suppliers", 2a/2b): להזמין
// is the old רכש and הזמנות as one list — a supplier's card moves through לשלוח → ממתין → אושר, so
// the forecast and the order are the same object; הספקים שלי is the old ספקים and הוצאות as a list
// with a panel; גילוי ספקים is the marketplace (/marketplace), which wears the same rail, so a
// supplier found there becomes one of yours in the same place.

export type SuppliersTab = "order" | "suppliers" | "discover";

/** `?tab=` — the old tab names still land where their content went. */
export function tabOf(value: string | undefined): Exclude<SuppliersTab, "discover"> {
  return value === "suppliers" || value === "expenses" ? "suppliers" : "order";
}

/** The rail. On /suppliers it switches the tab in place; on /marketplace (and for גילוי ספקים
 *  everywhere) it navigates. */
export function SuppliersRail({
  tab,
  onTab,
  orderCount,
}: {
  tab: SuppliersTab;
  onTab?: (t: Exclude<SuppliersTab, "discover">) => void;
  /** Cards still to send — the להזמין tab's count; absent until it is known. */
  orderCount?: number;
}) {
  const router = useRouter();
  return (
    <PageTabs
      label="ספקים ורכש"
      value={tab}
      options={[
        { id: "order", label: "להזמין", count: orderCount },
        { id: "suppliers", label: "הספקים שלי" },
        { id: "discover", label: "גילוי ספקים" },
      ]}
      onChange={(t) => {
        if (t === "discover") router.push("/marketplace");
        else if (onTab) onTab(t);
        else router.push(`/suppliers?tab=${t}`);
      }}
    />
  );
}
