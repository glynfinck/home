/**
 * The apps allowed to connect to /mcp, by their OAuth client id, from
 * MCP_CLIENT_IDS (comma-separated; client ids aren't secret). The consent
 * page won't let you allow any other app, and /mcp refuses a token issued to
 * one. Unset means any registered app may ask, which is how the local stack
 * and the tests run (they register a client of their own each time).
 */
export function allowedClientIds(env: string | undefined = process.env.MCP_CLIENT_IDS): string[] | null {
  const ids = (env ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return ids.length > 0 ? ids : null;
}

/** Whether a token or a consent request from `clientId` may go ahead. */
export function clientAllowed(clientId: string | null, allowed: string[] | null = allowedClientIds()): boolean {
  if (!allowed) return true;
  return clientId !== null && allowed.includes(clientId);
}
