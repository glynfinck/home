import { handleMcp } from "@/lib/mcp/server";

/**
 * /mcp: the site's admin for MCP clients such as Claude (lib/mcp/server.ts).
 * Stateless Streamable HTTP; Node, not the edge, for the chart compiler.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = handleMcp;
export const GET = handleMcp;
export const DELETE = handleMcp;
