import "server-only";

import { createHash } from "node:crypto";

import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

// What an MCP client can't undo waits for Glyn (migration
// 20261130120000_mcp_approvals). Only the server reaches the table, with the
// service role, after its own checks; modelled on Jonz's api_approvals.

/** How long a request waits for an answer, and an approval for the client's retry. */
export const APPROVAL_TTL_MS = 15 * 60_000;

export const approvalUrl = (origin: string, id: string) => `${origin}/approve/${id}`;

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

/** The request's fingerprint: its operation and checked input, key order fixed. */
export function requestHash(operation: string, input: unknown): string {
  return createHash("sha256").update(`${operation}\n${stableJson(input)}`).digest("hex");
}

type Ask = { operation: string; input: unknown; userId: string; clientId: string | null };

/**
 * Uses Glyn's approval of exactly this request, once. Returns a release
 * that puts it back unused, for when the operation then fails.
 */
export async function useApproval({ operation, input, userId }: Ask) {
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { data: found } = await db
    .from("mcp_approvals")
    .select("id")
    .eq("user_id", userId)
    .eq("request_hash", requestHash(operation, input))
    .not("approved_at", "is", null)
    .is("used_at", null)
    .gt("expires_at", now)
    .order("approved_at")
    .limit(1)
    .maybeSingle();
  if (!found) return null;
  // The `used_at is null` guard makes two retries racing for one approval
  // safe: only one update matches.
  const { data: used } = await db
    .from("mcp_approvals")
    .update({ used_at: now })
    .eq("id", found.id)
    .is("used_at", null)
    .select("id")
    .maybeSingle();
  if (!used) return null;
  return async () => {
    await db.from("mcp_approvals").update({ used_at: null }).eq("id", found.id);
  };
}

/** The waiting request for this exact call, or a new one; `declined` if Glyn already said no to it. */
export async function askApproval({ operation, input, userId, clientId }: Ask) {
  const db = createAdminClient();
  const now = Date.now();
  const hash = requestHash(operation, input);
  const { data: latest, error } = await db
    .from("mcp_approvals")
    .select("id, declined_at")
    .eq("user_id", userId)
    .eq("request_hash", hash)
    .is("approved_at", null)
    .gt("expires_at", new Date(now).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (latest?.declined_at) return { declined: true as const };
  if (latest) return { id: latest.id };
  const { data, error: insertError } = await db
    .from("mcp_approvals")
    .insert({
      user_id: userId,
      operation,
      request_hash: hash,
      input: input as Json,
      client_id: clientId?.slice(0, 100) ?? null,
      expires_at: new Date(now + APPROVAL_TTL_MS).toISOString(),
    })
    .select("id")
    .single();
  if (insertError) throw insertError;
  // Old rows go as new ones arrive: nothing needs them after a day.
  await db.from("mcp_approvals").delete().lt("created_at", new Date(now - 86_400_000).toISOString());
  return { id: data.id };
}
