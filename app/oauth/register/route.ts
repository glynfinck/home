import { registerClient } from "@/lib/mcp/oauth";

/**
 * Registers an MCP client such as Claude (RFC 7591), through glyn.dev's
 * gatekeeper rather than Supabase's open registration (lib/mcp/oauth.ts).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "cache-control": "no-store",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: cors });
}

export async function POST(request: Request) {
  let input: unknown;
  try {
    const text = await request.text();
    if (text.length > 16 * 1024) throw new Error("too big");
    input = JSON.parse(text);
  } catch {
    return Response.json({ error: "invalid_client_metadata", error_description: "Send the registration as JSON" }, { status: 400, headers: cors });
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return Response.json({ error: "invalid_client_metadata", error_description: "Send the registration as JSON" }, { status: 400, headers: cors });
  }
  try {
    const { status, body } = await registerClient(input);
    return Response.json(body, { status, headers: cors });
  } catch (error) {
    console.error("[oauth/register]", error);
    return Response.json({ error: "server_error", error_description: "Couldn't register the app" }, { status: 500, headers: cors });
  }
}
