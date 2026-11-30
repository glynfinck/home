import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

/**
 * Service-role client — bypasses RLS. Server-only. The database grants the
 * browser's roles nothing (migration 20261201000000_api_only), so this is how
 * the app does all of its work once it has decided the caller may: admin
 * actions and /mcp after the admin check (lib/actions/guard.ts,
 * lib/ops/context.ts), a reader's own comments (lib/comments.ts), counters,
 * download logging and signed URLs.
 */
export function createAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
