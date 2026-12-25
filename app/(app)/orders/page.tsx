import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireOrgKind } from "@/lib/auth/guard";
import { fetchIncomingOrders } from "@/lib/orders/actions";
import { FirstSteps } from "@/components/first-steps";
import { firstStepsOf } from "@/lib/onboarding/reads";
import { OrdersScreen } from "./orders-screen";

export const metadata: Metadata = { title: "Orders" };

// A supplier's inbox. A designer's orders are the ones they SENT, and they live under ספקים ורכש.
// Read on the server and NOT waited for (spec 2026-11-29 §3.6): the rows stream in after the shell.
export default async function OrdersPage() {
  const session = await requireOrgKind(["studio", "supplier"]);
  if (session.organizationKind !== "supplier") redirect("/suppliers");
  const data = fetchIncomingOrders();
  const firstSteps = await firstStepsOf(session);
  return (
    <>
      {/* A supplier's home is this page, so its first steps stand here (the dashboard's do there). */}
      {firstSteps && (
        <div className="px-8 pt-6">
          <FirstSteps list={firstSteps} />
        </div>
      )}
      <OrdersScreen data={data} />
    </>
  );
}
