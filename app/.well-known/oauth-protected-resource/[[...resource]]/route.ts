// GET /.well-known/oauth-protected-resource[/api/mcp] — the protected-resource metadata (RFC 9728)
// for Eve's MCP endpoint (EVE-117). An AI app that calls /api/mcp without a token is answered 401
// with a pointer here; this says which authorization server signs people in for it and which scopes
// exist. RFC 9728 puts it at /.well-known/oauth-protected-resource/api/mcp; some clients look at the
// bare root, so both answer. Public (proxy.ts lists /.well-known).
import { authOrigin, AUTH_BASE_PATH } from "@/lib/auth/auth";
import { MCP_PATH, mcpResource, OAUTH_SCOPES } from "@/lib/auth/oauth";

const RESOURCE_PATH = MCP_PATH.split("/").filter(Boolean);

export async function GET(_request: Request, ctx: { params: Promise<{ resource?: string[] }> }): Promise<Response> {
  const { resource = [] } = await ctx.params;
  const known = resource.length === 0 || resource.join("/") === RESOURCE_PATH.join("/");
  if (!known) return new Response(null, { status: 404 });
  const origin = authOrigin();
  return Response.json(
    {
      resource: mcpResource(origin),
      authorization_servers: [`${origin}${AUTH_BASE_PATH}`],
      scopes_supported: [...OAUTH_SCOPES],
      bearer_methods_supported: ["header"],
      resource_name: "Eve",
    },
    { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=3600" } },
  );
}
