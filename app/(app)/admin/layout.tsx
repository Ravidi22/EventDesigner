import type { ReactNode } from "react";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { db } from "@/lib/db";
import { waitingCount } from "@/lib/admin/reads";
import { AdminFrame } from "./admin-frame";
import { operatorPage } from "./guard";

// /admin — Eve's own desk (EVE-41, spec docs/superpowers/specs/2026-12-24-admin-console-design.md):
// עסקים · אנשים · רשימת המתנה, one route each. OPERATOR ONLY (OPERATOR_EMAILS): anyone else gets the
// same 404 as a page that does not exist. Each page checks again itself (./guard.ts).
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await operatorPage();
  // Read only after the gate: the count is the platform's, not any business's.
  const waiting = await waitingCount(db());
  return (
    <AdminFrame waiting={waiting}>
      <div className={`${PAGE_GUTTER} flex flex-col gap-4`}>{children}</div>
    </AdminFrame>
  );
}
