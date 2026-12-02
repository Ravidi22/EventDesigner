import type { Metadata } from "next";
import { requireOrgKind } from "@/lib/auth/guard";
import { fetchMenu } from "@/lib/menus/actions";
import { MenusScreen } from "./menus-screen";

export const metadata: Metadata = { title: "תפריטים · Eve" };

// A venue's dishes and packages (lib/menus), read here on the server — and NOT waited for (spec
// 2026-11-29 §3.6): the screen draws its bar at once and the cards when the menu lands.
export default async function MenusPage() {
  await requireOrgKind(["venue"]);
  return <MenusScreen data={fetchMenu()} />;
}
