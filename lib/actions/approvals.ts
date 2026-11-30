"use server";

import { requireAdmin } from "@/lib/actions/guard";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Glyn's answer to an MCP client's request that can't be undone
 * (lib/mcp/approvals.ts), from glyn.dev/approve/<id>. Only his own session
 * may answer: a token issued to an app (it carries `client_id`) is refused,
 * so an app can't approve its own request.
 */
export async function answerApproval(
  id: string,
  approve: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  let user;
  try {
    const admin = await requireAdmin();
    user = admin.user;
    const { data } = await admin.supabase.auth.getClaims();
    if (data?.claims && "client_id" in data.claims && data.claims.client_id) {
      return { ok: false, error: "An app can't answer this. Open the page yourself." };
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Not authorized" };
  }
  const now = new Date().toISOString();
  const { data, error } = await createAdminClient()
    .from("mcp_approvals")
    .update(approve ? { approved_at: now } : { declined_at: now })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("approved_at", null)
    .is("declined_at", null)
    .gt("expires_at", now)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: "This request has expired or was already answered." };
  return { ok: true };
}
