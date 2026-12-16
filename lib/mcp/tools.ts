// The tools an AI app may call at /api/mcp (EVE-117) — a FIXED registry (DECIDE-9): nothing here is
// built from what a request asks for, and every tool is a thin wrapper over the app's own lib/
// functions, so every rule they enforce holds for the AI too. Tool descriptions are English (the AI
// reads them); everything a person reads stays Hebrew (DECIDE-10).
//
// ⚠ SERVER ONLY. Runs inside runAsAiConnection (lib/auth/acting-person.ts): currentActor() here IS
// the person who approved the connection.
import * as z from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { currentActor } from "@/lib/db/org";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { readLiveProducts } from "./catalog-read";
import { categoriesFor, searchProducts, summarize } from "./catalog-view";

export const SERVER_INSTRUCTIONS = [
  "Eve is a Hebrew, right-to-left studio app for event designers and their suppliers.",
  "You act as the person who connected you, in their business's catalog only: products and categories.",
  "Names, categories and shades are Hebrew; keep them in Hebrew unless the person asks otherwise.",
  "Every size is in centimetres. Prices are in Israeli shekels (₪); `price` is what the client pays, `costPrice` what the business pays.",
  // Nothing about creating products until a tool can (step 4): clients show instructions verbatim and
  // let them steer the plan (PR #52 review).
].join(" ");

const json = (value: unknown): CallToolResult => ({ content: [{ type: "text", text: JSON.stringify(value) }] });

/** Every tool, the scope it needs, and how it registers. Read tools need catalog:read. */
export const TOOL_SCOPES = {
  list_categories: "catalog:read",
  search_catalog: "catalog:read",
} as const;
export type ToolName = keyof typeof TOOL_SCOPES;

const SEARCH_MAX = 50;

function register(server: McpServer, name: ToolName): void {
  switch (name) {
    case "list_categories":
      server.registerTool(
        name,
        {
          title: "List catalog categories",
          description:
            "The catalog's categories: id, Hebrew label, group, shape (round = diameter, box = width × depth, both), whether a height is needed, count fields, the price unit, and whether a new product may be created in it. Call before creating products.",
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async () => {
          const { organizationKind } = await currentActor();
          return json({ categories: categoriesFor(organizationKind === "supplier") });
        },
      );
      return;
    case "search_catalog":
      server.registerTool(
        name,
        {
          title: "Search the catalog",
          description:
            "Find products in the business's catalog by words (name, spec, category, shade) and/or a category id. Returns id, name, category, size in cm, price, shades and whether it has a photo. Archived products are left out. Use it to avoid duplicates and to find a product to edit.",
          inputSchema: {
            query: z.string().max(200).optional().describe("Words to match, in Hebrew or as written in the catalog. Empty = everything."),
            category: z.string().max(60).optional().describe("A category id from list_categories."),
            limit: z.number().int().min(1).max(SEARCH_MAX).optional().describe(`How many to return (default 25, at most ${SEARCH_MAX}).`),
          },
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async ({ query, category, limit }) => {
          const actor = await currentActor();
          const found = searchProducts(await readLiveProducts({ category }), query, category);
          const seesMoney = ROLE_CAPABILITIES[actor.role].money;
          return json({ total: found.length, products: found.slice(0, limit ?? 25).map((p) => summarize(p, seesMoney)) });
        },
      );
      return;
  }
}

/** A server for one request, with the tools the token's scopes allow — nothing else is listed. */
export function buildMcpServer(scopes: readonly string[]): McpServer {
  const server = new McpServer({ name: "eve", version: "1.0.0" }, { instructions: SERVER_INSTRUCTIONS });
  for (const name of Object.keys(TOOL_SCOPES) as ToolName[]) {
    if (scopes.includes(TOOL_SCOPES[name])) register(server, name);
  }
  return server;
}
