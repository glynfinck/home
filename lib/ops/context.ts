import "server-only";

import { createClient } from "@supabase/supabase-js";

import { OpError, type OpContext } from "@/lib/ops/define";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The context for an MCP client's bearer token, in the `connector` role (a Supabase OAuth access
 * token issued to the app). Auth confirms the token, and the person must be
 * the admin; then the operations run with the service role. The token itself
 * can't do admin work: is_admin() answers false for any token carrying a
 * client_id (migration 20261130120000), so an app reaches the admin only
 * through /mcp, where deletes wait for approval. Null when the token is no good.
 */
export async function adminFromToken(token: string): Promise<OpContext | null> {
  const auth = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const {
    data: { user },
    error,
  } = await auth.auth.getUser(token);
  if (error || !user) return null;

  const supabase = createAdminClient();
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile?.is_admin) throw new OpError("This account isn't the site's admin");
  return { supabase, user, role: "connector" };
}
