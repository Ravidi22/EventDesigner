import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireDesigner } from "@/lib/auth/guard";
import { fetchInquiries, fetchInquiryForm } from "@/lib/inquiries/actions";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { InquiriesScreen } from "./inquiries-screen";

export const metadata: Metadata = { title: "Inquiries" };

// פניות: what couples sent from the studio's public form (lib/inquiries), and the form itself. Names, phones
// and priced drafts, so owners and designers only; the actions refuse crew too (moneyActor).
export default async function InquiriesPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const session = await requireDesigner();
  if (!ROLE_CAPABILITIES[session.role].money) redirect("/dashboard");
  const [{ tab }, inquiries, form] = await Promise.all([searchParams, fetchInquiries(), fetchInquiryForm()]);
  return <InquiriesScreen initial={inquiries} form={form} owner={session.role === "owner"} initialTab={tab === "form" ? "form" : "list"} />;
}
