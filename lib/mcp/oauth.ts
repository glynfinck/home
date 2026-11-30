import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

// Claude signs in to /mcp through Supabase Auth's OAuth 2.1 server, but
// registers itself here, on glyn.dev, not with Supabase. Supabase's own
// public registration stays off (it would let anyone add any app); this
// gatekeeper only takes apps that send the person back to Claude or to their
// own computer, reuses an entry it already made rather than adding another,
// and creates the entry itself with the service role.

const OAUTH_SCOPES = ["openid", "email", "profile", "offline_access"] as const;

/** Where Claude (claude.ai and claude.com) finishes a connector's sign-in. */
const CLAUDE_CALLBACKS = new Set([
  "https://claude.ai/api/mcp/auth_callback",
  "https://claude.com/api/mcp/auth_callback",
]);

const supabaseAuth = () => `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "")}/auth/v1`;

/**
 * Whether a sign-in may end at `uri`: Claude's own callback, or this
 * computer (Claude Code and other local apps listen on a loopback port; a
 * code sent there only ever reaches the machine of the person signing in).
 */
export function callbackAllowed(uri: string): boolean {
  if (CLAUDE_CALLBACKS.has(uri)) return true;
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return false;
  }
  return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && !url.username && !url.password;
}

/**
 * The authorization server metadata (RFC 8414) for glyn.dev: Supabase's
 * sign-in and token endpoints, with registration here.
 */
export function authorizationServer(origin: string) {
  const auth = supabaseAuth();
  return {
    issuer: origin,
    authorization_endpoint: `${auth}/oauth/authorize`,
    token_endpoint: `${auth}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    jwks_uri: `${auth}/.well-known/jwks.json`,
    scopes_supported: [...OAUTH_SCOPES],
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_basic", "client_secret_post"],
    code_challenge_methods_supported: ["S256"],
  };
}

type Registration = {
  client_name?: unknown;
  client_uri?: unknown;
  redirect_uris?: unknown;
  token_endpoint_auth_method?: unknown;
};

export type RegisterAnswer = { status: number; body: Record<string, unknown> };

const refuse = (description: string, error = "invalid_client_metadata", status = 400): RegisterAnswer => ({
  status,
  body: { error, error_description: description },
});

/** New entries per hour, at most, so nobody can flood the list. */
const NEW_PER_HOUR = 10;

/** One app's registration (RFC 7591), checked and made with the service role. */
export async function registerClient(input: Registration): Promise<RegisterAnswer> {
  const uris = Array.isArray(input.redirect_uris) ? input.redirect_uris : [];
  if (uris.length === 0 || uris.length > 5 || !uris.every((u): u is string => typeof u === "string")) {
    return refuse("redirect_uris must list between 1 and 5 addresses", "invalid_redirect_uri");
  }
  if (!uris.every(callbackAllowed)) {
    return refuse("glyn.dev only connects Claude, or an app on your own computer", "invalid_redirect_uri");
  }
  const method = input.token_endpoint_auth_method ?? "client_secret_basic";
  if (method !== "none" && method !== "client_secret_basic" && method !== "client_secret_post") {
    return refuse("token_endpoint_auth_method must be none, client_secret_basic or client_secret_post");
  }
  const name =
    typeof input.client_name === "string" && input.client_name.trim()
      ? input.client_name.trim().slice(0, 80)
      : "MCP client";
  const clientUri =
    typeof input.client_uri === "string" && /^https:\/\/[^\s]{1,200}$/.test(input.client_uri) ? input.client_uri : undefined;

  const oauth = createAdminClient().auth.admin.oauth;
  const { data: listed, error: listError } = await oauth.listClients({ perPage: 1000 });
  if (listError) throw listError;
  const existing = listed.clients ?? [];
  const sorted = [...uris].sort().join(" ");

  // A public app has no secret to hand back, so the same app asking again gets
  // the entry it already has: nothing new to clutter the list.
  if (method === "none") {
    const same = existing.find(
      (c) =>
        c.client_type === "public" &&
        c.client_name === name &&
        [...c.redirect_uris].sort().join(" ") === sorted,
    );
    if (same) return { status: 201, body: describe(same) };
  }
  const hourAgo = Date.now() - 60 * 60 * 1000;
  if (existing.filter((c) => Date.parse(c.created_at) > hourAgo).length >= NEW_PER_HOUR) {
    return refuse("Too many new apps this hour. Try again later.", "temporarily_unavailable", 429);
  }

  const { data: created, error } = await oauth.createClient({
    client_name: name,
    client_uri: clientUri,
    redirect_uris: uris,
    token_endpoint_auth_method: method,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  });
  if (error || !created) throw error ?? new Error("no client came back");
  return { status: 201, body: describe(created) };
}

function describe(client: {
  client_id: string;
  client_secret?: string;
  client_name: string;
  client_uri?: string;
  redirect_uris: string[];
  token_endpoint_auth_method: string;
  grant_types: string[];
  response_types: string[];
  created_at: string;
}) {
  return {
    client_id: client.client_id,
    ...(client.client_secret ? { client_secret: client.client_secret, client_secret_expires_at: 0 } : {}),
    client_id_issued_at: Math.floor(Date.parse(client.created_at) / 1000),
    client_name: client.client_name,
    ...(client.client_uri ? { client_uri: client.client_uri } : {}),
    redirect_uris: client.redirect_uris,
    token_endpoint_auth_method: client.token_endpoint_auth_method,
    grant_types: client.grant_types,
    response_types: client.response_types,
  };
}
