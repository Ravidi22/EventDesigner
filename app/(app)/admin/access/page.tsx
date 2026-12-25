import type { Metadata } from "next";
import { fetchAccessAdmin } from "@/lib/access/actions";
import { operatorPage } from "../guard";
import { AccessScreen } from "./access-screen";

export const metadata: Metadata = { title: "Waitlist" };

// The operator's desk (lib/access/, spec docs/superpowers/specs/2026-12-04-waitlist-design.md): who
// is waiting to open a business, the approve button, and the switch that opens Eve to everyone.
// Anyone who is not on OPERATOR_EMAILS gets the same 404 as a page that does not exist. Since EVE-41 it
// is the רשימת המתנה tab of /admin (../layout.tsx), at the same address.
export default async function AccessPage() {
  await operatorPage();
  return <AccessScreen initial={await fetchAccessAdmin()} />;
}
