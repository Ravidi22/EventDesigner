import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireDesigner } from "@/lib/auth/guard";
import { fetchInquiries } from "@/lib/inquiries/actions";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { InquiriesScreen } from "./inquiries-screen";

export const metadata: Metadata = { title: "Inquiries" };

// פניות: what couples sent from the studio's public form (lib/inquiries). Names, phones and priced drafts, so
// owners and designers only; the actions refuse crew too (moneyActor). The form itself is a settings section.
export default async function InquiriesPage() {
  const session = await requireDesigner();
  if (!ROLE_CAPABILITIES[session.role].money) redirect("/dashboard");
  return <InquiriesScreen initial={await fetchInquiries()} />;
}
