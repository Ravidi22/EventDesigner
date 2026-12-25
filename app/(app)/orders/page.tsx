import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireOrgKind } from "@/lib/auth/guard";
import { fetchIncomingOrders } from "@/lib/orders/actions";
import { FirstStepsCard } from "@/components/first-steps";
import { readFirstSteps } from "@/lib/onboarding/reads";
import { OrdersScreen } from "./orders-screen";

export const metadata: Metadata = { title: "Orders" };

// A supplier's inbox. A designer's orders are the ones they SENT, and they live under ספקים ורכש.
// Read on the server and NOT waited for (spec 2026-11-29 §3.6): the rows stream in after the shell.
export default async function OrdersPage() {
  const session = await requireOrgKind(["studio", "supplier"]);
  if (session.organizationKind !== "supplier") redirect("/suppliers");
  // A supplier's home is this screen, so its first steps stand here (EVE-37).
  const firstSteps = await readFirstSteps(session);
  return <OrdersScreen data={fetchIncomingOrders()} notice={firstSteps ? <FirstStepsCard steps={firstSteps} dismissible /> : undefined} />;
}
