import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

import type { Database } from "@/types/database";

/**
 * Cookie-bound Supabase client for Server Components, Server Actions and
 * Route Handlers, carrying the caller's session. Used for auth only: the
 * database grants a session's role nothing (migration 20261201000000_api_only).
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component — session refresh is handled by
            // the proxy, so it is safe to ignore write failures here.
          }
        },
      },
    },
  );
}

/** Any Supabase client typed against this database: a cookie session, a bearer token, or the service role. */
export type DbClient = SupabaseClient<Database>;
