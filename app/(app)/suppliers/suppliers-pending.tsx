"use client";

import { PAGE_GUTTER } from "@/components/page-gutter";
import { ToOrderPending } from "./to-order-tab";
import { SuppliersRail } from "./suppliers-rail";

// /suppliers' loading view: the rail (./suppliers-rail.tsx) over להזמין's skeleton.

const noop = () => {};

/** /suppliers' `loading.tsx`: the rail and the default tab's pending view — no read. */
export function SuppliersPending() {
  return (
    <div className={PAGE_GUTTER} inert aria-busy="true">
      <ToOrderPending rail={<SuppliersRail tab="order" onTab={noop} />} />
      <span className="sr-only">טוען את הספקים…</span>
    </div>
  );
}
