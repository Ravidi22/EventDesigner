// POST /api/mcp — Eve's MCP endpoint (EVE-117 step 3): the ONE place an AI app's token is honoured
// (DECIDE-9). Streamable HTTP, stateless, JSON answers: each POST is one self-contained exchange, so
// any server instance can take any call and nothing is kept between them.
//
// Every call:
//   1. A bearer token, checked by the OAuth provider itself (lib/auth/mcp-token.ts): active, not
//      revoked, its app not disabled. None or a dead one → 401 with the RFC 9728 pointer to
//      /.well-known/oauth-protected-resource/api/mcp, which is how the app learns to sign in.
//   2. Run AS the person the token belongs to (lib/auth/acting-person.ts): currentSession() reads
//      them from their row, so their role, their business and its closed state apply — and someone
//      who left that business, crew, or a closed business is refused (403), as on the approval page.
//   3. At most MCP_LIMITS.calls a minute per connection (lib/mcp/rate-limit.ts) → 429 past it.
//   4. A server with only the tools the token's scopes allow (lib/mcp/tools.ts).
//
// Public in proxy.ts: an AI app has no cookie. Server actions never read this token — a cookie is
// still the only way into them — so a leaked AI token cannot close a business or reach events.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { auth, authOrigin } from "@/lib/auth/auth";
import { runAsAiConnection } from "@/lib/auth/acting-person";
import { currentSession } from "@/lib/auth/session";
import { mcpResource, OAUTH_SCOPES } from "@/lib/auth/oauth";
import { connectRefusal } from "@/lib/ai-connections/rules";
import { buildMcpServer } from "@/lib/mcp/tools";
import { spendLimit } from "@/lib/mcp/rate-limit";

const NO_STORE = { "Cache-Control": "no-store" };

function challenge(error?: "invalid_token"): Response {
  const origin = authOrigin();
  const parts = [
    `resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp"`,
    // The scopes an app should ask for, offline_access INCLUDED: MCP clients take this hint first
    // (the SDK client asked for exactly it), and without offline_access the connection would end
    // with the browser session that approved it (lib/auth/oauth.ts).
    `scope="${OAUTH_SCOPES.join(" ")}"`,
    ...(error ? [`error="${error}"`] : []),
  ];
  return Response.json(
    { error: error ?? "unauthorized" },
    { status: 401, headers: { ...NO_STORE, "WWW-Authenticate": `Bearer ${parts.join(", ")}` } },
  );
}

/** The longest token checkMcpToken takes (its body schema): anything longer is not one of ours. */
const MAX_BEARER = 4096;

/** The bearer token; "" for one that cannot be ours (too long); null for none. */
function bearerOf(request: Request): string | null {
  const match = /^Bearer\s+([^\s]+)\s*$/i.exec(request.headers.get("authorization") ?? "");
  if (!match) return null;
  return match[1].length > MAX_BEARER ? "" : match[1];
}

// The longest call is attach_photo: a wait for the redraw (REDRAW_WAIT_MS) + the download
// (FETCH_DEADLINE_MS) + the redraw (REDRAW_TIMEOUT_SECONDS) + the store's PUT (STORE_DEADLINE_MS),
// about 75 s. Said here, not left to the platform's default, so a killed function never leaves a
// stored file unwritten and the app gets the Hebrew "busy" rather than a dropped connection.
// check:remote-image holds the sum under this.
export const maxDuration = 120;

export async function POST(request: Request): Promise<Response> {
  const bearer = bearerOf(request);
  if (bearer === null) return challenge();
  if (!bearer) return challenge("invalid_token");
  // The check throws on a body it refuses or a database error: either way the token is not good, and
  // the app hears 401 rather than a bare 500 (PR #52 review).
  const check = await auth()
    .api.checkMcpToken({ body: { token: bearer } })
    .catch((): { active: false } => ({ active: false }));
  if (!check.active) return challenge("invalid_token");
  const { token } = check;
  // The token must have been issued FOR this resource (RFC 8707, the MCP authorization spec): one that
  // names no audience is refused too. Every client is registered with /api/mcp as its default resource,
  // so a real connection always names it (PR #52 review).
  if (!token.audience.includes(mcpResource(authOrigin()))) return challenge("invalid_token");

  return runAsAiConnection(
    { userId: token.userId, organizationId: token.organizationId, clientId: token.clientId, scopes: token.scopes },
    async () => {
      const session = await currentSession();
      const refusal = session ? connectRefusal(session) : "החיבור כבר לא פעיל — החשבון לא שייך עוד לעסק.";
      if (refusal) return Response.json({ error: "access_denied", error_description: refusal }, { status: 403, headers: NO_STORE });
      const limit = await spendLimit("calls", token);
      if ("retryAfter" in limit) {
        return Response.json(
          { error: "rate_limited", error_description: `יותר מדי בקשות בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` },
          { status: 429, headers: { ...NO_STORE, "Retry-After": String(limit.retryAfter) } },
        );
      }

      const server = buildMcpServer(token.scopes, session?.organizationKind ?? null);
      const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      await server.connect(transport);
      try {
        return await transport.handleRequest(request);
      } finally {
        await server.close();
      }
    },
  );
}

/** Stateless: no stream to open (GET) and no session to end (DELETE). */
const notHere = () => new Response(null, { status: 405, headers: { ...NO_STORE, Allow: "POST" } });
export const GET = notHere;
export const DELETE = notHere;
