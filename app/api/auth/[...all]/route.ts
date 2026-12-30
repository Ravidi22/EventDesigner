// Better Auth's endpoints, as a BROWSER may reach them: the links Better Auth mails or redirects to —
// the email confirmation, the reset link, its error page — and nothing else (lib/auth/public-routes.ts,
// an allow-list). Everything the app itself asks of Better Auth (sign-in and sign-up, the reset form,
// delete-account, Google's sign-in callback) goes in-process, through lib/auth/auth-call.ts or
// app/api/google/callback, past the server action's own rules; from outside it is not found here
// (PR #4 review, PR #5's re-review).
import { auth, AUTH_BASE_PATH } from "@/lib/auth/auth";
import { knowTodaysScopes } from "@/lib/auth/oauth-clients";
import { disabledLanding, refusedPublicly } from "@/lib/auth/public-routes";

async function handle(request: Request): Promise<Response> {
  if (refusedPublicly(request.url, request.method)) return new Response(null, { status: 404 });
  const url = new URL(request.url);
  if (url.pathname === `${AUTH_BASE_PATH}/oauth2/authorize`) await knowTodaysScopes(url.searchParams.get("client_id"));
  const response = await auth().handler(request);
  // A disabled person following a mailed link (EVE-41): the sign-in page says so, not a JSON 403.
  if (request.method.toUpperCase() === "GET" && response.status === 403) {
    const code = ((await response.clone().json().catch(() => null)) as { code?: unknown } | null)?.code;
    const to = disabledLanding(request.method, response.status, code);
    if (to) return new Response(null, { status: 302, headers: { location: to } });
  }
  return response;
}

export const GET = handle;
export const POST = handle;
