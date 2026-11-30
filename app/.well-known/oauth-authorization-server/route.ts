import { authorizationServer } from "@/lib/mcp/oauth";
import { siteOrigin } from "@/lib/mcp/server";

/**
 * How an MCP client signs in (RFC 8414): Supabase Auth's endpoints, with
 * registration through glyn.dev's gatekeeper (lib/mcp/oauth.ts).
 */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(authorizationServer(siteOrigin()), {
    headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" },
  });
}
