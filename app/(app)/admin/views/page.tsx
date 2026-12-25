import type { Metadata } from "next";
import { fetchViews } from "@/lib/admin/actions";
import { operatorPage } from "../guard";
import { ViewsScreen } from "./views-screen";

export const metadata: Metadata = { title: "Admin views" };

// יומן צפייה (EVE-41, DECIDE 2a): every view-as by every operator, across businesses: who looked, at
// which business, when, and for how long. Each business also reads its own views in its own log.
export default async function AdminViewsPage() {
  await operatorPage();
  return <ViewsScreen rows={await fetchViews()} />;
}
