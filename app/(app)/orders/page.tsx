import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireOrgKind } from "@/lib/auth/guard";
import { fetchIncomingOrders } from "@/lib/orders/actions";
import { OrdersScreen } from "./orders-screen";

export const metadata: Metadata = { title: "הזמנות · Eve" };

// A supplier's inbox. A designer's orders are the ones they SENT, and they live under ספקים ורכש.
// Read on the server and NOT waited for (spec 2026-11-29 §3.6): the rows stream in after the shell.
export default async function OrdersPage() {
  const session = await requireOrgKind(["studio", "supplier"]);
  if (session.organizationKind !== "supplier") redirect("/suppliers?tab=orders");
  return <OrdersScreen data={fetchIncomingOrders()} />;
}
