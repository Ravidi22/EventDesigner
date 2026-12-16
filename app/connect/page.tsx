import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AUTH_BASE_PATH } from "@/lib/auth/auth";
import { currentSession } from "@/lib/auth/session";
import { reconnectLogin } from "@/lib/ai-connections/login";
import { authorizeQuery } from "@/lib/ai-connections/rules";

export const metadata: Metadata = { title: "Connect", robots: { index: false } };

type Search = Record<string, string | string[] | undefined>;

function toParams(search: Search): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, v);
  }
  return params;
}

// Where Better Auth's OAuth provider sends a signed-out person who is connecting an AI app (EVE-117,
// lib/auth/oauth.ts loginPage). It is not a page anybody sees:
//   - signed out: proxy.ts sends them to /login with this address as `next`; a cookie whose session
//     is gone gets past the proxy, so the line below sends them to /login?expired=1&next=… (the proxy
//     bounces a cookie-carrying /login to /dashboard unless `expired` is there — PR #50 review);
//   - signed in (back from /login): the authorization the AI app asked for runs again, now with a
//     session, and lands on the approval page (/connect/consent).
// The plugin's signing parameters are taken off; /oauth2/authorize validates the client and its
// return address itself and signs afresh, so nothing here is trusted that a direct visit could not send.
export default async function ConnectPage({ searchParams }: { searchParams: Promise<Search> }) {
  const signed = toParams(await searchParams);
  if (!(await currentSession())) redirect(reconnectLogin(String(signed)));
  const query = authorizeQuery(signed);
  if (!query.get("client_id")) redirect("/dashboard");
  redirect(`${AUTH_BASE_PATH}/oauth2/authorize?${query}`);
}
