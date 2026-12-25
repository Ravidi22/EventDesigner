import type { Metadata } from "next";
import { fetchBusinesses } from "@/lib/admin/actions";
import { parseBusinessFilter } from "@/lib/admin/rules";
import { BusinessesScreen } from "./businesses-screen";
import { operatorPage } from "./guard";

export const metadata: Metadata = { title: "Admin" };

// עסקים (EVE-41): every business, newest sign-up first — the tab that answers "who signed up this
// week, and did they draw a hall?". The filter is in the URL (?since=&kind=&q=), so a link to it
// opens the same list.
export default async function AdminBusinessesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await operatorPage();
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const filter = parseBusinessFilter({ since: one(q.since), kind: one(q.kind), search: one(q.q) });
  return <BusinessesScreen initialFilter={filter} initial={await fetchBusinesses(filter)} />;
}
