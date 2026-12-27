import type { Metadata } from "next";
import { fetchPeople } from "@/lib/admin/actions";
import { parsePeopleFilter } from "@/lib/admin/rules";
import { operatorPage } from "../guard";
import { PeopleScreen } from "./people-screen";

export const metadata: Metadata = { title: "Admin people" };

// אנשים (EVE-41): everyone with an account, clients included — who signed up, who is stuck at the
// verification mail, who is disabled. The filter is in the URL (?who=&q=).
export default async function AdminPeoplePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await operatorPage();
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const filter = parsePeopleFilter({ who: one(q.who), search: one(q.q) });
  return <PeopleScreen initialFilter={filter} initial={await fetchPeople(filter)} />;
}
