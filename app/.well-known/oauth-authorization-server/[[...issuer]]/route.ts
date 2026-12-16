// GET /.well-known/oauth-authorization-server[/api/auth] — Eve's OAuth server metadata (RFC 8414), so
// an AI app that was handed /api/mcp can find where to register, sign the person in and get a token
// (EVE-117, lib/auth/oauth.ts). The issuer is `<origin>/api/auth` (Better Auth's base path), and
// RFC 8414 puts its metadata at /.well-known/oauth-authorization-server/api/auth; some clients look
// at the bare root instead, so both answer the same document. Any other path is not found.
// The bare-root answer is a LENIENT FALLBACK: RFC 8414 §3.3 says the issuer must match where the
// metadata was fetched, so a strict client accepts only the /api/auth one. Do not "fix" the issuer to
// the bare origin to satisfy the root — every token, and the protected-resource metadata, names
// <origin>/api/auth.
//
// Public (proxy.ts lists /.well-known): the AI app asks before anybody is signed in. The document
// is the plugin's own (getOAuthServerConfig, server-only — nothing outside reaches it through
// /api/auth, lib/auth/public-routes.ts).
import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";
import { auth, AUTH_BASE_PATH } from "@/lib/auth/auth";

const ISSUER_PATH = AUTH_BASE_PATH.split("/").filter(Boolean);

export async function GET(request: Request, ctx: { params: Promise<{ issuer?: string[] }> }): Promise<Response> {
  const { issuer = [] } = await ctx.params;
  const known = issuer.length === 0 || issuer.join("/") === ISSUER_PATH.join("/");
  if (!known) return new Response(null, { status: 404 });
  return oauthProviderAuthServerMetadata(auth(), { headers: { "Access-Control-Allow-Origin": "*" } })(request);
}
