import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

/**
 * Service-role client — bypasses RLS. Server-only, used exclusively where a
 * privileged operation is genuinely required: signing research-PDF URLs, and
 * the admin MCP (/mcp) once it has confirmed the caller is the admin, plus
 * its approval rows (lib/mcp/approvals.ts).
 */
export function createAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
