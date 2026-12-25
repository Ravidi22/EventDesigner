// The check /api/mcp makes on an AI app's token (EVE-117 step 3), as a SERVER-ONLY Better Auth
// endpoint: Better Auth's router never mounts one (better-call skips SERVER_ONLY), so it is reachable
// only in-process through auth().api.checkMcpToken — and the public route refuses its path anyway.
//
// It is the oauth-provider's OWN check (requireActiveAccessToken): the hashed lookup, expiry, a
// revoked token, a disabled client, a resource the token was not issued for. We add nothing to it
// but the business (the namespaced claim lib/auth/oauth.ts stamps from the consent's reference).
import * as z from "zod";
import { createAuthEndpoint } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { getOAuthProviderApi, type oauthProvider } from "@better-auth/oauth-provider";
import { BUSINESS_CLAIM } from "./oauth";

type OAuthProviderOptions = Parameters<typeof oauthProvider>[0];

/** What a token is good for, once the provider has said it is active. */
export interface McpToken {
  userId: string;
  /** The business the person approved the app for (the consent's reference). */
  organizationId: string;
  clientId: string;
  scopes: string[];
  /** The resources the token was issued for (RFC 8707); empty when the app named none. */
  audience: string[];
}

export type McpTokenCheck = { active: true; token: McpToken } | { active: false };

const asList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? [v] : []);

/** The plugin, handed the SAME options object the oauth-provider was built with. */
export function mcpTokenPlugin(options: OAuthProviderOptions) {
  return {
    id: "eve-mcp-token",
    endpoints: {
      checkMcpToken: createAuthEndpoint(
        "/eve/mcp-token",
        { method: "POST", body: z.object({ token: z.string().min(1).max(4096) }), metadata: { SERVER_ONLY: true } },
        async (ctx): Promise<McpTokenCheck> => {
          let payload: Record<string, unknown>;
          try {
            payload = (await getOAuthProviderApi(ctx, options).requireActiveAccessToken(ctx.body.token)) as Record<string, unknown>;
          } catch {
            return { active: false };
          }
          const userId = typeof payload.sub === "string" ? payload.sub : "";
          const organizationId = typeof payload[BUSINESS_CLAIM] === "string" ? (payload[BUSINESS_CLAIM] as string) : "";
          const clientId = typeof payload.client_id === "string" ? payload.client_id : "";
          if (!userId || !organizationId || !clientId) return { active: false };
          return {
            active: true,
            token: {
              userId,
              organizationId,
              clientId,
              scopes: typeof payload.scope === "string" ? payload.scope.split(" ").filter(Boolean) : [],
              audience: asList(payload.aud),
            },
          };
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}
